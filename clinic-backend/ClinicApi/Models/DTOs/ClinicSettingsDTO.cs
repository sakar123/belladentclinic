using System;

namespace ClinicApi.Models.DTOs
{
    public class ClinicSettingsDTO
    {
        public Guid id { get; set; }
        public string setting_key { get; set; } = "default";
        public string date_calendar { get; set; } = "bikram-sambat";
        public string time_zone_id { get; set; } = "America/Chicago";
        public DateTime updated_at { get; set; }
        public string? updated_by { get; set; }
    }
}

