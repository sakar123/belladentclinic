using System;
using System.Collections.Generic;

namespace ClinicApi.Models.DTOs.Notifications
{
    public class CampaignPreviewResponse
    {
        public int matched_count { get; set; }
        public int eligible_count { get; set; }
        public int excluded_count { get; set; }
        public Dictionary<string, int> exclusions { get; set; } = new();
        public List<PreviewRecipient> sample { get; set; } = new();
        public EmailPreviewContent? email_preview { get; set; }
    }

    public class PreviewRecipient
    {
        public Guid person_id { get; set; }
        public string name { get; set; } = string.Empty;
        public string? contact { get; set; }
        public string status { get; set; } = string.Empty; // Eligible, NoActiveContact, OptedOut, Suppressed, PreferenceDisabled
    }

    public class EmailPreviewContent
    {
        public string? template_code { get; set; }
        public string subject { get; set; } = string.Empty;
        public string html { get; set; } = string.Empty;
        public string text { get; set; } = string.Empty;
        public string? sample_recipient_name { get; set; }
        public string? sample_recipient_contact { get; set; }
        public List<string> unresolved_placeholders { get; set; } = new();
    }
}
