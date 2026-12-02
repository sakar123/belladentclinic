namespace ClinicApi.Models.AppSettings
{
    public class EmailSettings
    {
        public string? Region { get; set; }
        public string? SmtpHost { get; set; }
        public int SmtpPort { get; set; }
        public string? SmtpUser { get; set; }
        public string? SmtpPass { get; set; }
        public bool SmtpEnableSsl { get; set; } = true;
        public string? From { get; set; }
        public string? FromName { get; set; }
    }
}
