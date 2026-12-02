namespace ClinicApi.Models.AppSettings
{
    public class NotificationWorkerSettings
    {
        public bool Enabled { get; set; } = true;
        public int PollingIntervalSeconds { get; set; } = 10;
        public int BatchSize { get; set; } = 25;
    }
}
