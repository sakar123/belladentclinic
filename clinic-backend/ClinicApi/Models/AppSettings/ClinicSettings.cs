namespace ClinicApi.Models.AppSettings
{
    public class ClinicSettings
    {
        public string? ClinicEmail { get; set; }
        public string DateCalendar { get; set; } = "bikram-sambat";
        public string TimeZoneId { get; set; } = "America/Chicago";
    }
}
