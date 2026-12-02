using System;
using System.Collections.Generic;
using System.Linq;
using System.Text.Json;
using System.Threading.Tasks;
using ClinicApi.Data.Repositories;
using ClinicApi.Models.DTOs.Notifications;
using ClinicApi.Models.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;

namespace ClinicApi.Services.Implementations
{
    public class CampaignManager : ICampaignManager
    {
        private readonly IRepository<NotificationCampaign> _campaignRepository;
        private readonly IRepository<NotificationTopic> _topicRepository;
        private readonly IRepository<NotificationTemplate> _templateRepository;
        private readonly IRepository<Notification> _notificationRepository;
        private readonly IRepository<NotificationRecipient> _recipientRepository;
        private readonly IAudienceResolver _audienceResolver;
        private readonly INotificationOrchestrator _orchestrator;
        private readonly ILogger<CampaignManager> _logger;

        private static readonly JsonSerializerOptions JsonOptions = new() { PropertyNamingPolicy = JsonNamingPolicy.SnakeCaseLower };
        private static readonly HashSet<string> SuccessStatuses = new(StringComparer.OrdinalIgnoreCase)
        {
            "Sent", "Delivered", "Opened", "Clicked"
        };
        private static readonly HashSet<string> FailureStatuses = new(StringComparer.OrdinalIgnoreCase)
        {
            "Failed", "Bounced", "Complained", "Rejected"
        };

        public CampaignManager(
            IRepository<NotificationCampaign> campaignRepository,
            IRepository<NotificationTopic> topicRepository,
            IRepository<NotificationTemplate> templateRepository,
            IRepository<Notification> notificationRepository,
            IRepository<NotificationRecipient> recipientRepository,
            IAudienceResolver audienceResolver,
            INotificationOrchestrator orchestrator,
            ILogger<CampaignManager> logger)
        {
            _campaignRepository = campaignRepository;
            _topicRepository = topicRepository;
            _templateRepository = templateRepository;
            _notificationRepository = notificationRepository;
            _recipientRepository = recipientRepository;
            _audienceResolver = audienceResolver;
            _orchestrator = orchestrator;
            _logger = logger;
        }

        public async Task<CampaignPreviewResponse> PreviewAsync(CampaignPreviewRequest request)
        {
            var topic = await ResolveTopicAsync(request.topic_code);
            var template = await ResolveTemplateAsync(topic, request.channel, request.template_code);
            if (template == null)
                throw new InvalidOperationException($"No active {request.channel} template found for topic '{request.topic_code}'");

            var resolution = await _audienceResolver.ResolveAudienceAsync(
                request.audience_type, request.channel, topic.code, request.filters);

            var sample = resolution.recipients
                .Take(20)
                .Select(r => new PreviewRecipient
                {
                    person_id = r.person_id,
                    name = r.name,
                    contact = r.contact_value,
                    status = r.is_eligible ? "Eligible" : (r.exclusion_reason ?? "Excluded")
                })
                .ToList();

            var previewRecipient = resolution.recipients.FirstOrDefault(r => r.is_eligible)
                ?? resolution.recipients.FirstOrDefault();
            var mergeData = NotificationTemplateRenderer.BuildRecipientMergeData(
                request.payload,
                previewRecipient?.name,
                previewRecipient?.contact_value);
            var rendered = NotificationTemplateRenderer.Render(
                template.subject_template,
                template.body_html,
                template.body_text,
                mergeData);

            return new CampaignPreviewResponse
            {
                matched_count = resolution.matched_count,
                eligible_count = resolution.eligible_count,
                excluded_count = resolution.excluded_count,
                exclusions = resolution.exclusions,
                sample = sample,
                email_preview = new EmailPreviewContent
                {
                    template_code = template.code,
                    subject = rendered.Subject,
                    html = rendered.Html,
                    text = rendered.Text,
                    sample_recipient_name = previewRecipient?.name,
                    sample_recipient_contact = previewRecipient?.contact_value,
                    unresolved_placeholders = rendered.UnresolvedPlaceholders
                }
            };
        }

        public async Task<CreateCampaignResponse> CreateAsync(CreateCampaignRequest request)
        {
            var topic = await ResolveTopicAsync(request.topic_code);

            var template = await ResolveTemplateAsync(topic, request.channel, request.template_code);
            if (template == null)
                throw new InvalidOperationException($"No active {request.channel} template found for topic '{request.topic_code}'");

            var status = request.scheduled_at.HasValue ? "Scheduled" : "Draft";

            var campaign = new NotificationCampaign
            {
                id = Guid.NewGuid(),
                name = request.name,
                topic_id = topic.id,
                template_id = template?.id,
                channel = request.channel,
                audience_scope = request.audience_type,
                status = status,
                scheduled_at = request.scheduled_at,
                filter_criteria_json = JsonSerializer.Serialize(request.filters, JsonOptions),
                payload_json = request.payload != null && request.payload.Count > 0
                    ? JsonSerializer.Serialize(request.payload, JsonOptions)
                    : null,
                created_at = DateTime.UtcNow,
                updated_at = DateTime.UtcNow,
                created_by = request.initiated_by
            };

            await _campaignRepository.AddAsync(campaign);
            await _campaignRepository.SaveChangesAsync();

            _logger.LogInformation("Created campaign {CampaignId} with name {Name}, status={Status}", campaign.id, campaign.name, status);

            return new CreateCampaignResponse
            {
                campaign_id = campaign.id,
                status = status
            };
        }

        public async Task<DispatchNotificationResponse> LaunchAsync(Guid campaignId)
        {
            var campaign = await _campaignRepository.GetAll()
                .Include(c => c.topic)
                .Include(c => c.template)
                .FirstOrDefaultAsync(c => c.id == campaignId);

            if (campaign == null)
                throw new KeyNotFoundException("Campaign not found");

            if (campaign.status != "Draft" && campaign.status != "Scheduled")
                throw new InvalidOperationException($"Campaign cannot be launched from status '{campaign.status}'");

            // Deserialize saved filter criteria
            var filters = !string.IsNullOrEmpty(campaign.filter_criteria_json)
                ? JsonSerializer.Deserialize<AudienceFilterCriteria>(campaign.filter_criteria_json, JsonOptions)
                  ?? new AudienceFilterCriteria()
                : new AudienceFilterCriteria();

            // Resolve audience
            var resolution = await _audienceResolver.ResolveAudienceAsync(
                campaign.audience_scope, campaign.channel, campaign.topic!.code, filters);

            var eligiblePersonIds = resolution.recipients
                .Where(r => r.is_eligible)
                .Select(r => r.person_id)
                .ToList();

            var now = DateTime.UtcNow;
            var scheduledFor = campaign.scheduled_at.HasValue && campaign.scheduled_at.Value > now
                ? campaign.scheduled_at
                : null;

            // Mark campaign as Running unless it is explicitly queued for future delivery.
            campaign.status = scheduledFor.HasValue ? "Scheduled" : "Running";
            campaign.launched_at = now;
            campaign.updated_at = DateTime.UtcNow;
            await _campaignRepository.UpdateAsync(campaign);
            await _campaignRepository.SaveChangesAsync();

            if (eligiblePersonIds.Count == 0)
            {
                campaign.status = "Completed";
                campaign.completed_at = DateTime.UtcNow;
                campaign.updated_at = DateTime.UtcNow;
                await _campaignRepository.UpdateAsync(campaign);
                await _campaignRepository.SaveChangesAsync();

                return new DispatchNotificationResponse
                {
                    requested_count = resolution.matched_count,
                    eligible_count = 0,
                    excluded_count = resolution.excluded_count,
                    status = "Completed",
                    exclusions = resolution.exclusions.Count > 0 ? resolution.exclusions : null
                };
            }

            // Dispatch through orchestrator
            var dispatchRequest = new DispatchNotificationRequest
            {
                topic_code = campaign.topic!.code,
                channel = campaign.channel,
                person_ids = eligiblePersonIds,
                template_code = campaign.template?.code,
                campaign_id = campaign.id,
                scheduled_for = scheduledFor,
                idempotency_key = $"campaign-launch-{campaign.id}",
                initiated_by = campaign.created_by,
                payload = DeserializePayload(campaign.payload_json)
            };

            DispatchNotificationResponse result;
            try
            {
                result = await _orchestrator.DispatchAsync(dispatchRequest);
            }
            catch
            {
                campaign.status = "Failed";
                campaign.completed_at = DateTime.UtcNow;
                campaign.updated_at = DateTime.UtcNow;
                await _campaignRepository.UpdateAsync(campaign);
                await _campaignRepository.SaveChangesAsync();
                throw;
            }

            _logger.LogInformation("Launched campaign {CampaignId}: {Eligible} eligible, {Excluded} excluded",
                campaignId, result.eligible_count, result.excluded_count);

            return result;
        }

        public async Task<List<CampaignDetailResponse>> ListAsync(int limit = 50)
        {
            limit = Math.Clamp(limit, 1, 200);

            var campaigns = await _campaignRepository.GetAll()
                .Include(c => c.topic)
                .Include(c => c.template)
                .OrderByDescending(c => c.created_at)
                .Take(limit)
                .ToListAsync();

            var results = new List<CampaignDetailResponse>();
            foreach (var campaign in campaigns)
            {
                results.Add(await ToDetailResponseAsync(campaign, includeStats: true));
            }

            return results;
        }

        public async Task<CampaignDetailResponse> GetAsync(Guid campaignId)
        {
            var campaign = await _campaignRepository.GetAll()
                .Include(c => c.topic)
                .Include(c => c.template)
                .FirstOrDefaultAsync(c => c.id == campaignId);

            if (campaign == null)
                throw new KeyNotFoundException("Campaign not found");

            return await ToDetailResponseAsync(campaign, includeStats: true);
        }

        public async Task<CampaignStatsResponse> GetStatsAsync(Guid campaignId)
        {
            var campaign = await _campaignRepository.GetByIdAsync(campaignId);
            if (campaign == null)
                throw new KeyNotFoundException("Campaign not found");

            var stats = await BuildStatsAsync(campaign);
            await SyncCampaignStatusAsync(campaign, stats);
            return stats;
        }

        private async Task<NotificationTopic> ResolveTopicAsync(string topicCode)
        {
            var candidates = NotificationTopicAliases.Candidates(topicCode);
            var topic = await _topicRepository.GetAll()
                .FirstOrDefaultAsync(t => candidates.Contains(t.code));

            return topic ?? throw new KeyNotFoundException($"NotificationTopic with code '{topicCode}' not found");
        }

        private async Task<NotificationTemplate?> ResolveTemplateAsync(
            NotificationTopic topic,
            string channel,
            string? templateCode)
        {
            if (!string.IsNullOrWhiteSpace(templateCode))
            {
                var template = await _templateRepository.GetAll()
                    .FirstOrDefaultAsync(t => t.code == templateCode);
                if (template == null)
                    throw new KeyNotFoundException($"NotificationTemplate with code '{templateCode}' not found");
                return template;
            }

            return await _templateRepository.GetAll()
                .FirstOrDefaultAsync(t => t.topic_id == topic.id
                    && t.channel == channel
                    && t.is_active);
        }

        private static Dictionary<string, string>? DeserializePayload(string? payloadJson)
        {
            if (string.IsNullOrWhiteSpace(payloadJson))
            {
                return null;
            }

            return JsonSerializer.Deserialize<Dictionary<string, string>>(payloadJson, JsonOptions);
        }

        private async Task<CampaignDetailResponse> ToDetailResponseAsync(
            NotificationCampaign campaign,
            bool includeStats)
        {
            return new CampaignDetailResponse
            {
                id = campaign.id,
                name = campaign.name,
                status = campaign.status,
                topic_code = campaign.topic?.code ?? "",
                channel = campaign.channel,
                audience_type = campaign.audience_scope,
                template_code = campaign.template?.code,
                scheduled_at = campaign.scheduled_at,
                launched_at = campaign.launched_at,
                completed_at = campaign.completed_at,
                description = campaign.description,
                created_by = campaign.created_by,
                created_at = campaign.created_at,
                stats = includeStats ? await BuildStatsAsync(campaign) : null
            };
        }

        private async Task<CampaignStatsResponse> BuildStatsAsync(NotificationCampaign campaign)
        {
            var campaignId = campaign.id;

            var notifications = await _notificationRepository.GetAll()
                .Where(n => n.campaign_id == campaignId)
                .Select(n => n.id)
                .ToListAsync();

            // Get all recipients for those notifications
            var recipients = await _recipientRepository.GetAll()
                .Where(r => notifications.Contains(r.notification_id))
                .ToListAsync();

            var targeted = recipients.Count;
            var eligible = recipients.Count(r => r.delivery_status != "Suppressed");
            var excluded = recipients.Count(r => r.delivery_status == "Suppressed");
            var successful = recipients.Count(r => SuccessStatuses.Contains(r.delivery_status));
            var unsuccessful = recipients.Count(r => FailureStatuses.Contains(r.delivery_status));
            var processed = successful + unsuccessful;
            var totalToSend = eligible;
            var isComplete = totalToSend == 0
                ? campaign.status is "Completed" or "Cancelled" or "Failed" or "Partial"
                : processed >= totalToSend;

            return new CampaignStatsResponse
            {
                campaign_id = campaignId,
                status = campaign.status,
                targeted = targeted,
                eligible = eligible,
                excluded = excluded,
                queued = recipients.Count(r => r.delivery_status == "Queued"),
                sent = recipients.Count(r => r.delivery_status == "Sent"),
                delivered = recipients.Count(r => r.delivery_status == "Delivered"),
                bounced = recipients.Count(r => r.delivery_status == "Bounced"),
                complained = recipients.Count(r => r.delivery_status == "Complained"),
                opened = recipients.Count(r => r.delivery_status == "Opened"),
                clicked = recipients.Count(r => r.delivery_status == "Clicked"),
                failed = recipients.Count(r => r.delivery_status == "Failed"),
                rejected = recipients.Count(r => r.delivery_status == "Rejected"),
                total_to_send = totalToSend,
                processed = processed,
                successfully_sent = successful,
                unsuccessful = unsuccessful,
                progress_percent = totalToSend == 0 ? (isComplete ? 100 : 0) : Math.Round(processed * 100.0 / totalToSend, 1),
                is_complete = isComplete
            };
        }

        private async Task SyncCampaignStatusAsync(NotificationCampaign campaign, CampaignStatsResponse stats)
        {
            if (campaign.status == "Draft" || campaign.status == "Cancelled")
            {
                return;
            }

            var desiredStatus = campaign.status;
            DateTime? completedAt = campaign.completed_at;

            if (stats.total_to_send == 0 && campaign.launched_at.HasValue)
            {
                desiredStatus = "Completed";
                completedAt ??= DateTime.UtcNow;
            }
            else if (!stats.is_complete)
            {
                desiredStatus = campaign.scheduled_at.HasValue
                    && campaign.scheduled_at.Value > DateTime.UtcNow
                    && stats.processed == 0
                        ? "Scheduled"
                        : "Running";
            }
            else if (stats.successfully_sent > 0 && stats.unsuccessful == 0)
            {
                desiredStatus = "Completed";
                completedAt ??= DateTime.UtcNow;
            }
            else if (stats.successfully_sent > 0 && stats.unsuccessful > 0)
            {
                desiredStatus = "Partial";
                completedAt ??= DateTime.UtcNow;
            }
            else if (stats.unsuccessful > 0)
            {
                desiredStatus = "Failed";
                completedAt ??= DateTime.UtcNow;
            }

            if (campaign.status == desiredStatus && campaign.completed_at == completedAt)
            {
                return;
            }

            campaign.status = desiredStatus;
            campaign.completed_at = completedAt;
            campaign.updated_at = DateTime.UtcNow;
            await _campaignRepository.UpdateAsync(campaign);
            await _campaignRepository.SaveChangesAsync();
        }
    }
}
