using System;
using System.Collections.Generic;
using System.Threading.Tasks;
using ClinicApi.Data;
using ClinicApi.Models.AppSettings;
using ClinicApi.Models.DTOs;
using ClinicApi.Models.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;

namespace ClinicApi.Services.Implementations
{
    public class ClinicSettingsService : IClinicSettingsService
    {
        public const string DefaultSettingKey = "default";
        public const string SupportedDateCalendar = "bikram-sambat";

        public static readonly HashSet<string> SupportedTimeZones = new(StringComparer.OrdinalIgnoreCase)
        {
            ClinicSettings.DefaultTimeZoneId,
            "America/New_York",
            "America/Chicago",
            "America/Denver",
            "America/Los_Angeles"
        };

        private readonly DentalClinicContext _db;
        private readonly ClinicSettings _configDefaults;

        public ClinicSettingsService(DentalClinicContext db, IOptions<ClinicSettings> configDefaults)
        {
            _db = db;
            _configDefaults = configDefaults.Value;
        }

        public async Task<ClinicSettingsDTO> GetAsync()
        {
            var entity = await GetOrCreateDefaultAsync();
            return ToDto(entity);
        }

        public async Task<ClinicSettingsDTO> UpdateAsync(ClinicSettingsDTO settings, string? updatedBy)
        {
            Validate(settings.date_calendar, settings.time_zone_id);

            var entity = await GetOrCreateDefaultAsync();
            entity.date_calendar = settings.date_calendar;
            entity.time_zone_id = settings.time_zone_id;
            entity.updated_at = DateTime.UtcNow;
            entity.updated_by = updatedBy;

            await _db.SaveChangesAsync();
            return ToDto(entity);
        }

        private async Task<ClinicSetting> GetOrCreateDefaultAsync()
        {
            var entity = await _db.ClinicSetting
                .FirstOrDefaultAsync(s => s.setting_key == DefaultSettingKey);

            if (entity != null)
            {
                return entity;
            }

            entity = new ClinicSetting
            {
                id = Guid.NewGuid(),
                setting_key = DefaultSettingKey,
                date_calendar = string.IsNullOrWhiteSpace(_configDefaults.DateCalendar)
                    ? SupportedDateCalendar
                    : _configDefaults.DateCalendar,
                time_zone_id = SupportedTimeZones.Contains(_configDefaults.TimeZoneId)
                    ? _configDefaults.TimeZoneId
                    : ClinicSettings.DefaultTimeZoneId,
                created_at = DateTime.UtcNow,
                updated_at = DateTime.UtcNow,
                created_by = "system",
                updated_by = "system"
            };

            Validate(entity.date_calendar, entity.time_zone_id);
            await _db.ClinicSetting.AddAsync(entity);
            await _db.SaveChangesAsync();
            return entity;
        }

        private static void Validate(string dateCalendar, string timeZoneId)
        {
            if (!string.Equals(dateCalendar, SupportedDateCalendar, StringComparison.OrdinalIgnoreCase))
            {
                throw new ArgumentException($"Unsupported date calendar '{dateCalendar}'. Supported value: {SupportedDateCalendar}.");
            }

            if (!SupportedTimeZones.Contains(timeZoneId))
            {
                throw new ArgumentException($"Unsupported time zone '{timeZoneId}'.");
            }
        }

        private static ClinicSettingsDTO ToDto(ClinicSetting entity)
        {
            return new ClinicSettingsDTO
            {
                id = entity.id,
                setting_key = entity.setting_key,
                date_calendar = entity.date_calendar,
                time_zone_id = entity.time_zone_id,
                updated_at = entity.updated_at,
                updated_by = entity.updated_by
            };
        }
    }
}

