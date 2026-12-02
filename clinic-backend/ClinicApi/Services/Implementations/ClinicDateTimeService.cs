using System;
using System.Collections.Generic;
using System.Globalization;
using System.Linq;
using ClinicApi.Data;
using ClinicApi.Models.AppSettings;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;

namespace ClinicApi.Services.Implementations
{
    public class ClinicDateTimeService : IClinicDateTimeService
    {
        private const string DefaultTimeZoneId = "America/Chicago";

        private static readonly HashSet<string> SupportedTimeZones = new(StringComparer.OrdinalIgnoreCase)
        {
            "America/New_York",
            "America/Chicago",
            "America/Denver",
            "America/Los_Angeles"
        };

        private static readonly Dictionary<string, (string Standard, string Daylight)> Abbreviations = new(StringComparer.OrdinalIgnoreCase)
        {
            ["America/New_York"] = ("EST", "EDT"),
            ["America/Chicago"] = ("CST", "CDT"),
            ["America/Denver"] = ("MST", "MDT"),
            ["America/Los_Angeles"] = ("PST", "PDT")
        };

        private static readonly Dictionary<string, string> WindowsTimeZoneIds = new(StringComparer.OrdinalIgnoreCase)
        {
            ["America/New_York"] = "Eastern Standard Time",
            ["America/Chicago"] = "Central Standard Time",
            ["America/Denver"] = "Mountain Standard Time",
            ["America/Los_Angeles"] = "Pacific Standard Time"
        };

        private readonly DentalClinicContext? _db;
        private readonly ClinicSettings _configDefaults;
        private (string TimeZoneId, TimeZoneInfo TimeZone)? _resolvedSettings;

        public ClinicDateTimeService()
            : this(null, Options.Create(new ClinicSettings()))
        {
        }

        public ClinicDateTimeService(IOptions<ClinicSettings> settings)
            : this(null, settings)
        {
        }

        public ClinicDateTimeService(DentalClinicContext? db, IOptions<ClinicSettings> settings)
        {
            _db = db;
            _configDefaults = settings.Value;
        }

        public string TimeZoneId => ResolveSettings().TimeZoneId;

        public DateTime ToClinicTime(DateTime utcDateTime)
        {
            var settings = ResolveSettings();
            var utc = utcDateTime.Kind == DateTimeKind.Utc
                ? utcDateTime
                : DateTime.SpecifyKind(utcDateTime, DateTimeKind.Utc);
            return TimeZoneInfo.ConvertTimeFromUtc(utc, settings.TimeZone);
        }

        public DateTime FromClinicTimeToUtc(DateTime clinicDateTime)
        {
            var settings = ResolveSettings();
            var local = DateTime.SpecifyKind(clinicDateTime, DateTimeKind.Unspecified);
            return TimeZoneInfo.ConvertTimeToUtc(local, settings.TimeZone);
        }

        public string FormatDate(DateTime utcDateTime)
        {
            return ToClinicTime(utcDateTime).ToString("yyyy-MM-dd", CultureInfo.InvariantCulture);
        }

        public string FormatTime(DateTime utcDateTime)
        {
            var local = ToClinicTime(utcDateTime);
            return $"{local.ToString("h:mm tt", CultureInfo.InvariantCulture)} {TimeZoneAbbreviation(utcDateTime)}";
        }

        public string TimeZoneAbbreviation(DateTime utcDateTime)
        {
            var settings = ResolveSettings();
            if (!Abbreviations.TryGetValue(settings.TimeZoneId, out var labels))
            {
                return settings.TimeZoneId;
            }

            return settings.TimeZone.IsDaylightSavingTime(ToClinicTime(utcDateTime))
                ? labels.Daylight
                : labels.Standard;
        }

        private (string TimeZoneId, TimeZoneInfo TimeZone) ResolveSettings()
        {
            if (_resolvedSettings.HasValue)
            {
                return _resolvedSettings.Value;
            }

            var configuredTimeZoneId = _configDefaults.TimeZoneId;

            try
            {
                var storedTimeZoneId = _db?.ClinicSetting
                    .AsNoTracking()
                    .Where(s => s.setting_key == ClinicSettingsService.DefaultSettingKey)
                    .Select(s => s.time_zone_id)
                    .FirstOrDefault();

                if (!string.IsNullOrWhiteSpace(storedTimeZoneId))
                {
                    configuredTimeZoneId = storedTimeZoneId;
                }
            }
            catch
            {
                // Databases without the clinic_setting migration should still send UTC-safe mail.
            }

            var timeZoneId = SupportedTimeZones.Contains(configuredTimeZoneId)
                ? configuredTimeZoneId
                : DefaultTimeZoneId;

            _resolvedSettings = (timeZoneId, ResolveTimeZone(timeZoneId));
            return _resolvedSettings.Value;
        }

        private static TimeZoneInfo ResolveTimeZone(string timeZoneId)
        {
            try
            {
                return TimeZoneInfo.FindSystemTimeZoneById(timeZoneId);
            }
            catch (TimeZoneNotFoundException)
            {
                return ResolveWindowsFallback(timeZoneId);
            }
            catch (InvalidTimeZoneException)
            {
                return ResolveWindowsFallback(timeZoneId);
            }
        }

        private static TimeZoneInfo ResolveWindowsFallback(string timeZoneId)
        {
            if (!WindowsTimeZoneIds.TryGetValue(timeZoneId, out var windowsId))
            {
                return TimeZoneInfo.Utc;
            }

            try
            {
                return TimeZoneInfo.FindSystemTimeZoneById(windowsId);
            }
            catch
            {
                return TimeZoneInfo.Utc;
            }
        }
    }
}
