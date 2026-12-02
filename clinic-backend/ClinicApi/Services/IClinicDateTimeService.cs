using System;

namespace ClinicApi.Services
{
    public interface IClinicDateTimeService
    {
        string TimeZoneId { get; }
        string TimeZoneAbbreviation(DateTime utcDateTime);
        DateTime ToClinicTime(DateTime utcDateTime);
        DateTime FromClinicTimeToUtc(DateTime clinicDateTime);
        string FormatDate(DateTime utcDateTime);
        string FormatTime(DateTime utcDateTime);
    }
}
