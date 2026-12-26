using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading.Tasks;
using ClinicApi.Data;
using ClinicApi.Data.Repositories;
using ClinicApi.Models.DTOs;
using ClinicApi.Models.DTOs.Notifications;
using ClinicApi.Models.Entities;
using ClinicApi.Mappers;
using Microsoft.Extensions.Logging;
using Microsoft.EntityFrameworkCore;
using System.Globalization;
using System.Security.Cryptography;
using System.Text;

namespace ClinicApi.Services.Implementations
{
    public class AppointmentService : IAppointmentService
    {
        private const string WebBookingSource = "public-booking";
        private static readonly TimeZoneInfo BookingTimeZone = TimeZoneInfo.FindSystemTimeZoneById(Models.AppSettings.ClinicSettings.DefaultTimeZoneId);
        private readonly DentalClinicContext _db;
        private readonly IRepository<Appointment> _appointmentRepository;
        private readonly IRepository<AppointmentStatus> _statusRepository;
        private readonly IRepository<Patient> _patientRepository;
        private readonly IRepository<Staff> _staffRepository;
        private readonly IPatientService _patientService;
        private readonly ILogger<AppointmentService> _logger;
        private readonly INotificationOrchestrator _notificationOrchestrator;
        private readonly IClinicDateTimeService _clinicDateTime;

        public AppointmentService(
            IRepository<Appointment> appointmentRepository,
            IRepository<AppointmentStatus> statusRepository,
            IRepository<Patient> patientRepository,
            IRepository<Staff> staffRepository,
            IPatientService patientService,
            ILogger<AppointmentService> logger,
            INotificationOrchestrator notificationOrchestrator,
            DentalClinicContext db,
            IClinicDateTimeService? clinicDateTime = null)
        {
            _db = db;
            _appointmentRepository = appointmentRepository;
            _statusRepository = statusRepository;
            _patientRepository = patientRepository;
            _staffRepository = staffRepository;
            _patientService = patientService;
            _logger = logger;
            _notificationOrchestrator = notificationOrchestrator;
            _clinicDateTime = clinicDateTime ?? new ClinicDateTimeService();
        }

        public async Task<Appointment> CreateAppointmentFromLandingPageAsync(LandingPageAppointmentRequestDto request)
        {
            if (!DateOnly.TryParseExact(request.Date, "yyyy-MM-dd", CultureInfo.InvariantCulture, DateTimeStyles.None, out var date)
                || !TimeOnly.TryParseExact(request.Time, ["HH:mm", "HH:mm:ss"], CultureInfo.InvariantCulture, DateTimeStyles.None, out var time))
            {
                throw new ArgumentException("Choose a valid preferred date and time.");
            }

            var startTime = TimeZoneInfo.ConvertTimeToUtc(date.ToDateTime(time), BookingTimeZone);
            var email = request.Email.Trim();
            request.Email = email;
            var bookingId = request.SubmissionId is Guid submissionId && submissionId != Guid.Empty
                ? GetWebBookingId(submissionId, email)
                : Guid.NewGuid();

            // Serialize public bookings for this email so patient creation and a replay share one transaction.
            await using var transaction = await _db.Database.BeginTransactionAsync();
            await _db.Database.ExecuteSqlInterpolatedAsync(
                $"SELECT pg_advisory_xact_lock(hashtextextended({WebBookingSource + ":" + email}, 0))");

            var existing = await _appointmentRepository.GetByIdAsync(bookingId);
            if (existing != null)
            {
                if (existing.created_by != WebBookingSource)
                {
                    throw new InvalidOperationException("Could not accept this request. Please contact reception.");
                }

                await transaction.CommitAsync();
                return existing;
            }

            var staff = (await _staffRepository.GetAllAsync()).FirstOrDefault()
                ?? throw new InvalidOperationException("No staff available to assign the appointment to.");
            var pending = await GetPendingStatusAsync();
            var patient = await _patientService.FindOrCreatePatientFromLandingPageAsync(request);
            var appointment = new Appointment
            {
                id = bookingId,
                appointment_start_time = startTime,
                duration_minutes = 30,
                reason_for_visit = request.Message,
                created_by = WebBookingSource,
                patient_id = patient.id,
                staff_id = staff.id,
                status_id = pending.id,
                patient = patient,
                staff = staff,
                status = pending
            };

            await _appointmentRepository.AddAsync(appointment);
            await _appointmentRepository.SaveChangesAsync();
            await transaction.CommitAsync();

            // Reception reviews the preferred time before confirming the appointment.
            return appointment;
        }

        private async Task<AppointmentStatus> GetPendingStatusAsync()
        {
            var pending = await _db.AppointmentStatus.FirstOrDefaultAsync(status => status.name.ToLower() == "pending");
            if (pending != null)
            {
                return pending;
            }

            // Existing databases may lack the Pending lookup. Concurrent requests can safely seed it.
            await _db.Database.ExecuteSqlInterpolatedAsync(
                $"INSERT INTO appointment_status (id, name) VALUES ({Guid.NewGuid()}, 'Pending') ON CONFLICT (name) DO NOTHING");
            return await _db.AppointmentStatus.FirstAsync(status => status.name == "Pending");
        }

        private static Guid GetWebBookingId(Guid submissionId, string email)
        {
            // Give a public form submission its own stable appointment ID across retries and restarts.
            var bytes = SHA256.HashData(Encoding.UTF8.GetBytes($"{WebBookingSource}:{submissionId:D}:{email}"));
            bytes[6] = (byte)((bytes[6] & 0x0F) | 0x80);
            bytes[8] = (byte)((bytes[8] & 0x3F) | 0x80);
            return new Guid(bytes.AsSpan(0, 16), bigEndian: true);
        }

        public async Task<IEnumerable<AppointmentDTO>> GetAllAppointmentsAsync(Guid? patientId = null)
        {
            IEnumerable<Appointment> appointments;
            if (patientId.HasValue)
            {
                appointments = await _appointmentRepository.FindAsync(a => a.patient_id == patientId.Value);
            }
            else
            {
                appointments = await _appointmentRepository.GetAllAsync();
            }
            return appointments.Select(a => a.ToDto()).ToList();
        }

        public async Task<AppointmentDTO> GetAppointmentByIdAsync(Guid id)
        {
            var appointment = await _appointmentRepository.GetByIdAsync(id);
            return appointment?.ToDto();
        }

        public async Task<AppointmentDTO> CreateAppointmentAsync(AppointmentDTO appointmentDto)
        {
            var patient = await _patientRepository.GetAll().Include(p => p.Person).FirstOrDefaultAsync(p => p.id == appointmentDto.patient_id);
            if (patient == null)
                throw new KeyNotFoundException("Patient not found");
            if (!await _staffRepository.ExistsAsync(appointmentDto.staff_id))
                throw new KeyNotFoundException("Staff not found");
            if (!await _statusRepository.ExistsAsync(appointmentDto.status_id))
                throw new KeyNotFoundException("Appointment status not found");

            var appointment = appointmentDto.ToEntity();

            await _appointmentRepository.AddAsync(appointment);
            await _appointmentRepository.SaveChangesAsync();

            // Dispatch appointment confirmation via notification system
            await DispatchAppointmentNotificationAsync(
                "APPOINTMENT_CONFIRMATION",
                patient.person_id,
                appointment);

            return appointment.ToDto();
        }

        public async Task<AppointmentDTO> UpdateAppointmentAsync(Guid id, AppointmentDTO appointmentDto)
        {
            var existingAppointment = await _appointmentRepository.GetByIdAsync(id);
            if (existingAppointment == null)
                throw new KeyNotFoundException("Appointment not found");

            if (existingAppointment.patient_id != appointmentDto.patient_id && !await _patientRepository.ExistsAsync(appointmentDto.patient_id))
                throw new KeyNotFoundException("Patient not found");
            if (existingAppointment.staff_id != appointmentDto.staff_id && !await _staffRepository.ExistsAsync(appointmentDto.staff_id))
                throw new KeyNotFoundException("Staff not found");
            if (existingAppointment.status_id != appointmentDto.status_id && !await _statusRepository.ExistsAsync(appointmentDto.status_id))
                throw new KeyNotFoundException("Appointment status not found");

            existingAppointment.patient_id = appointmentDto.patient_id;
            existingAppointment.staff_id = appointmentDto.staff_id;
            existingAppointment.status_id = appointmentDto.status_id;
            existingAppointment.appointment_start_time = appointmentDto.appointment_start_time;
            existingAppointment.duration_minutes = appointmentDto.duration_minutes;
            existingAppointment.reason_for_visit = appointmentDto.reason_for_visit;
            existingAppointment.notes = appointmentDto.notes;
            existingAppointment.updated_at = DateTime.UtcNow;
            
            await _appointmentRepository.UpdateAsync(existingAppointment);
            await _appointmentRepository.SaveChangesAsync();

            // Dispatch appointment updated notification
            var patient = await _patientRepository.GetByIdAsync(existingAppointment.patient_id);
            if (patient != null)
            {
                await DispatchAppointmentNotificationAsync(
                    "APPOINTMENT_UPDATED",
                    patient.person_id,
                    existingAppointment,
                    $"appt-update-{existingAppointment.id}-{existingAppointment.updated_at.Ticks}");
            }

            return existingAppointment.ToDto();
        }

        public async Task<bool> DeleteAppointmentAsync(Guid id)
        {
            var appointment = await _appointmentRepository.GetByIdAsync(id);
            if (appointment == null)
                return false;

            var patient = await _patientRepository.GetAll().Include(p => p.Person).FirstOrDefaultAsync(p => p.id == appointment.patient_id);

            try
            {
                // Capture info before delete
                var appointmentId = appointment.id;
                var patientPersonId = patient?.person_id;

                await _appointmentRepository.DeleteAsync(appointment);
                await _appointmentRepository.SaveChangesAsync();

                // Dispatch cancellation notification
                if (patientPersonId.HasValue)
                {
                    try
                    {
                        await _notificationOrchestrator.DispatchAsync(new DispatchNotificationRequest
                        {
                            topic_code = "APPOINTMENT_CANCELLED",
                            channel = "Email",
                            person_ids = new List<Guid> { patientPersonId.Value },
                            idempotency_key = $"appt-cancel-{appointmentId}",
                            initiated_by = "system"
                        });
                    }
                    catch (Exception ex)
                    {
                        _logger.LogWarning(ex, "Failed to dispatch cancellation notification for appointment {AppointmentId}", appointmentId);
                    }
                }
            }
            catch (Microsoft.EntityFrameworkCore.DbUpdateException)
            {
                throw new InvalidOperationException("Cannot delete appointment because there are dependent records (e.g., treatments or documents). Remove or reassign dependent records first.");
            }
            return true;
        }

        /// <summary>
        /// Shared helper to dispatch appointment-related notifications through the orchestrator.
        /// Failures are logged but do not bubble up — appointment operations must not fail due to notification issues.
        /// </summary>
        private async Task DispatchAppointmentNotificationAsync(
            string topicCode, Guid personId, Appointment appointment, string? idempotencyKey = null)
        {
            try
            {
                await _notificationOrchestrator.DispatchAsync(new DispatchNotificationRequest
                {
                    topic_code = topicCode,
                    channel = "Email",
                    person_ids = new List<Guid> { personId },
                    appointment_id = appointment.id,
                    idempotency_key = idempotencyKey ?? $"appt-confirm-{appointment.id}",
                    payload = new Dictionary<string, string>
                    {
                        ["appointment_date"] = _clinicDateTime.FormatDate(appointment.appointment_start_time),
                        ["appointment_time"] = _clinicDateTime.FormatTime(appointment.appointment_start_time),
                        ["appointment_time_zone"] = _clinicDateTime.TimeZoneAbbreviation(appointment.appointment_start_time)
                    },
                    initiated_by = "system"
                });
            }
            catch (Exception ex)
            {
                _logger.LogWarning(ex, "Failed to dispatch {TopicCode} notification for appointment {AppointmentId}",
                    topicCode, appointment.id);
            }
        }
    }
}
