using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading.Tasks;
using ClinicApi.Data.Repositories;
using ClinicApi.Models.DTOs.Notifications;
using ClinicApi.Models.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;

namespace ClinicApi.Services.Implementations
{
    public class NotificationOrchestrator : INotificationOrchestrator
    {
        private readonly IRepository<NotificationTopic> _topicRepository;
        private readonly IRepository<NotificationTemplate> _templateRepository;
        private readonly IRepository<Notification> _notificationRepository;
        private readonly IRepository<NotificationRecipient> _recipientRepository;
        private readonly IRepository<Appointment> _appointmentRepository;
        private readonly IAudienceResolver _audienceResolver;
        private readonly ILogger<NotificationOrchestrator> _logger;
        private readonly IClinicDateTimeService _clinicDateTime;

        public NotificationOrchestrator(
            IRepository<NotificationTopic> topicRepository,
            IRepository<NotificationTemplate> templateRepository,
            IRepository<Notification> notificationRepository,
            IRepository<NotificationRecipient> recipientRepository,
            IRepository<Appointment> appointmentRepository,
            IAudienceResolver audienceResolver,
            ILogger<NotificationOrchestrator> logger,
            IClinicDateTimeService? clinicDateTime = null)
        {
            _topicRepository = topicRepository;
            _templateRepository = templateRepository;
            _notificationRepository = notificationRepository;
            _recipientRepository = recipientRepository;
            _appointmentRepository = appointmentRepository;
            _audienceResolver = audienceResolver;
            _logger = logger;
            _clinicDateTime = clinicDateTime ?? new ClinicDateTimeService();
        }

        public async Task<CampaignPreviewResponse> PreviewAsync(DispatchNotificationRequest request)
        {
            var (topic, template) = await ResolveTopicAndTemplateAsync(request);
            var resolution = await _audienceResolver.ResolvePersonsAsync(
                request.person_ids, request.channel, request.topic_code);
            var payload = await BuildPayloadAsync(request);
            var previewRecipient = resolution.recipients.FirstOrDefault(r => r.is_eligible)
                ?? resolution.recipients.FirstOrDefault();

            EmailPreviewContent? emailPreview = null;
            if (previewRecipient != null)
            {
                var mergeData = NotificationTemplateRenderer.BuildRecipientMergeData(
                    payload,
                    previewRecipient.name,
                    previewRecipient.contact_value);
                var rendered = NotificationTemplateRenderer.Render(
                    template.subject_template,
                    template.body_html,
                    template.body_text,
                    mergeData);

                emailPreview = new EmailPreviewContent
                {
                    template_code = template.code,
                    subject = rendered.Subject,
                    html = rendered.Html,
                    text = rendered.Text,
                    sample_recipient_name = previewRecipient.name,
                    sample_recipient_contact = previewRecipient.contact_value,
                    unresolved_placeholders = rendered.UnresolvedPlaceholders
                };
            }

            return new CampaignPreviewResponse
            {
                matched_count = resolution.matched_count,
                eligible_count = resolution.eligible_count,
                excluded_count = resolution.excluded_count,
                exclusions = resolution.exclusions,
                sample = resolution.recipients.Take(10).Select(r => new PreviewRecipient
                {
                    person_id = r.person_id,
                    name = r.name,
                    contact = r.contact_value,
                    status = r.is_eligible ? "Eligible" : r.exclusion_reason ?? "Excluded"
                }).ToList(),
                email_preview = emailPreview
            };
        }

        public async Task<DispatchNotificationResponse> DispatchAsync(DispatchNotificationRequest request)
        {
            // 1. Validate topic and resolve template.
            var (topic, template) = await ResolveTopicAndTemplateAsync(request);

            // 3. Idempotency check
            if (!string.IsNullOrEmpty(request.idempotency_key))
            {
                var existing = await _notificationRepository.GetAll()
                    .Include(n => n.recipients)
                    .Where(n => n.created_by == request.idempotency_key
                        && n.topic_id == topic.id
                        && (request.campaign_id == null || n.campaign_id == request.campaign_id))
                    .ToListAsync();

                if (existing.Count > 0)
                {
                    var existingRecipients = existing.SelectMany(n => n.recipients).ToList();
                    _logger.LogInformation("Idempotency hit for key {Key}, returning {Count} existing notification(s)",
                        request.idempotency_key, existing.Count);
                    return new DispatchNotificationResponse
                    {
                        notification_id = existing[0].id,
                        requested_count = request.person_ids.Count,
                        eligible_count = existingRecipients.Count(r => r.delivery_status != "Suppressed"),
                        excluded_count = existingRecipients.Count(r => r.delivery_status == "Suppressed"),
                        status = existing.All(n => n.status == existing[0].status) ? existing[0].status : "Mixed"
                    };
                }
            }

            // 4. Resolve recipients with preference/suppression checks
            var resolution = await _audienceResolver.ResolvePersonsAsync(
                request.person_ids, request.channel, request.topic_code);

            var eligible = resolution.recipients.Where(r => r.is_eligible).ToList();
            var payload = await BuildPayloadAsync(request);

            // 5. Create one notification per recipient so personalized template values
            // such as patient_name are not shared across a campaign.
            var notificationIds = new List<Guid>();
            foreach (var recipient in resolution.recipients)
            {
                var mergeData = NotificationTemplateRenderer.BuildRecipientMergeData(
                    payload,
                    recipient.name,
                    recipient.contact_value);
                var rendered = NotificationTemplateRenderer.Render(
                    template.subject_template,
                    template.body_html,
                    template.body_text,
                    mergeData);

                if (recipient.is_eligible && rendered.UnresolvedPlaceholders.Count > 0)
                {
                    throw new InvalidOperationException(
                        $"Template '{template.code}' has unresolved merge fields: {string.Join(", ", rendered.UnresolvedPlaceholders)}");
                }

                var notification = new Notification
                {
                    id = Guid.NewGuid(),
                    topic_id = topic.id,
                    template_id = template.id,
                    campaign_id = request.campaign_id,
                    appointment_id = request.appointment_id,
                    channel = request.channel,
                    provider = template.provider,
                    status = recipient.is_eligible ? "Queued" : "Cancelled",
                    subject_rendered = rendered.Subject,
                    body_rendered_text = rendered.Text,
                    body_rendered_html = rendered.Html,
                    scheduled_for = request.scheduled_for,
                    created_at = DateTime.UtcNow,
                    updated_at = DateTime.UtcNow,
                    created_by = request.idempotency_key ?? request.initiated_by
                };

                await _notificationRepository.AddAsync(notification);
                notificationIds.Add(notification.id);

                var notificationRecipient = new NotificationRecipient
                {
                    id = Guid.NewGuid(),
                    notification_id = notification.id,
                    person_id = recipient.person_id,
                    contact_method_id = recipient.contact_method_id,
                    recipient_address = recipient.contact_value ?? "",
                    recipient_type = "Primary",
                    delivery_status = recipient.is_eligible ? "Queued" : "Suppressed",
                    failure_reason = recipient.exclusion_reason,
                    created_at = DateTime.UtcNow,
                    updated_at = DateTime.UtcNow,
                    created_by = request.initiated_by
                };
                await _recipientRepository.AddAsync(notificationRecipient);
            }

            await _notificationRepository.SaveChangesAsync();
            await _recipientRepository.SaveChangesAsync();

            _logger.LogInformation(
                "Dispatched {NotificationCount} notification(s): {Eligible} eligible, {Excluded} excluded, topic={TopicCode}, channel={Channel}",
                notificationIds.Count, eligible.Count, resolution.excluded_count, request.topic_code, request.channel);

            return new DispatchNotificationResponse
            {
                notification_id = notificationIds.Count > 0 ? notificationIds[0] : null,
                requested_count = resolution.matched_count,
                eligible_count = resolution.eligible_count,
                excluded_count = resolution.excluded_count,
                status = eligible.Count > 0 ? "Queued" : "Cancelled",
                exclusions = resolution.exclusions.Count > 0 ? resolution.exclusions : null
            };
        }

        private async Task<(NotificationTopic Topic, NotificationTemplate Template)> ResolveTopicAndTemplateAsync(
            DispatchNotificationRequest request)
        {
            var topicCandidates = NotificationTopicAliases.Candidates(request.topic_code);
            var topic = await _topicRepository.GetAll()
                .FirstOrDefaultAsync(t => topicCandidates.Contains(t.code));
            if (topic == null)
                throw new KeyNotFoundException($"NotificationTopic with code '{request.topic_code}' not found");
            if (!topic.is_active)
                throw new InvalidOperationException($"NotificationTopic '{request.topic_code}' is not active");

            NotificationTemplate? template = null;
            if (!string.IsNullOrEmpty(request.template_code))
            {
                template = await _templateRepository.GetAll()
                    .FirstOrDefaultAsync(t => t.code == request.template_code);
                if (template == null)
                    throw new KeyNotFoundException($"NotificationTemplate with code '{request.template_code}' not found");
            }
            else
            {
                template = await _templateRepository.GetAll()
                    .FirstOrDefaultAsync(t => t.topic_id == topic.id
                        && t.channel == request.channel
                        && t.is_active);
            }

            if (template == null)
                throw new InvalidOperationException($"No active {request.channel} template found for topic '{request.topic_code}'");

            return (topic, template);
        }

        private async Task<Dictionary<string, string>> BuildPayloadAsync(DispatchNotificationRequest request)
        {
            var payload = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
            if (request.payload != null)
            {
                foreach (var kvp in request.payload)
                {
                    payload[kvp.Key] = kvp.Value;
                }
            }

            if (request.scheduled_for.HasValue)
            {
                payload.TryAdd("scheduled_date", _clinicDateTime.FormatDate(request.scheduled_for.Value));
                payload.TryAdd("scheduled_time", _clinicDateTime.FormatTime(request.scheduled_for.Value));
                payload.TryAdd("scheduled_time_zone", _clinicDateTime.TimeZoneAbbreviation(request.scheduled_for.Value));
            }

            if (!request.appointment_id.HasValue)
            {
                return payload;
            }

            var appointment = await _appointmentRepository.GetAll()
                .Include(a => a.patient)
                    .ThenInclude(p => p!.Person)
                .Include(a => a.staff)
                    .ThenInclude(s => s!.person)
                .FirstOrDefaultAsync(a => a.id == request.appointment_id.Value);

            if (appointment == null)
            {
                return payload;
            }

            payload.TryAdd("appointment_date", _clinicDateTime.FormatDate(appointment.appointment_start_time));
            payload.TryAdd("appointment_time", _clinicDateTime.FormatTime(appointment.appointment_start_time));
            payload.TryAdd("appointment_time_zone", _clinicDateTime.TimeZoneAbbreviation(appointment.appointment_start_time));

            var patientPerson = appointment.patient?.Person;
            var patientName = $"{patientPerson?.first_name} {patientPerson?.last_name}".Trim();
            if (!string.IsNullOrWhiteSpace(patientName))
            {
                payload.TryAdd("patient_name", patientName);
            }

            var staffPerson = appointment.staff?.person;
            var staffName = $"{staffPerson?.first_name} {staffPerson?.last_name}".Trim();
            if (!string.IsNullOrWhiteSpace(staffName))
            {
                payload.TryAdd("staff_name", staffName);
            }

            return payload;
        }
    }
}
