namespace ClinicApi.Models.AppSettings
{
    public class ClinicSettings
    {
        public string? ClinicEmail { get; set; }
        public string DateCalendar { get; set; } = "bikram-sambat";
        public const string DefaultTimeZoneId = "Asia/Kathmandu";
        public string TimeZoneId { get; set; } = DefaultTimeZoneId;
    }
}
