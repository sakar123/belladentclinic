using System.Threading.Tasks;
using ClinicApi.Models.DTOs.Notifications;

namespace ClinicApi.Services
{
    /// <summary>
    /// Core notification service. Handles validation, recipient resolution,
    /// preference/suppression checks, deduplication, and record creation.
    /// Does NOT send — leaves records queued for a worker.
    /// </summary>
    public interface INotificationOrchestrator
    {
        /// <summary>
        /// Render the exact email content for a dispatch request without creating records.
        /// </summary>
        Task<CampaignPreviewResponse> PreviewAsync(DispatchNotificationRequest request);

        /// <summary>
        /// Dispatch a notification for known person_ids (event-driven pattern).
        /// </summary>
        Task<DispatchNotificationResponse> DispatchAsync(DispatchNotificationRequest request);
    }
}
