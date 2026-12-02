using System;

namespace ClinicApi.Models.Entities
{
    public class ClinicSetting : BaseAuditableEntity
    {
        public string setting_key { get; set; } = "default";
        public string date_calendar { get; set; } = "bikram-sambat";
        public string time_zone_id { get; set; } = "America/Chicago";
    }
}

