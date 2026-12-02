using System;
using System.Collections.Generic;
using System.Linq;

namespace ClinicApi.Services.Implementations
{
    internal static class NotificationTopicAliases
    {
        private static readonly Dictionary<string, string[]> Aliases = new(StringComparer.OrdinalIgnoreCase)
        {
            ["APPOINTMENT_CONFIRMATION"] = ["APPOINTMENT_CONFIRMATION", "APPT_CONFIRMATION"],
            ["APPT_CONFIRMATION"] = ["APPOINTMENT_CONFIRMATION", "APPT_CONFIRMATION"],
            ["APPOINTMENT_REMINDER"] = ["APPOINTMENT_REMINDER", "APPT_REMINDER"],
            ["APPT_REMINDER"] = ["APPOINTMENT_REMINDER", "APPT_REMINDER"],
            ["APPOINTMENT_CANCELLED"] = ["APPOINTMENT_CANCELLED", "APPT_CANCELLED"],
            ["APPT_CANCELLED"] = ["APPOINTMENT_CANCELLED", "APPT_CANCELLED"],
            ["APPOINTMENT_UPDATED"] = ["APPOINTMENT_UPDATED", "APPT_UPDATED"],
            ["APPT_UPDATED"] = ["APPOINTMENT_UPDATED", "APPT_UPDATED"],
            ["MARKETING_PROMOTION"] = ["MARKETING_PROMOTION", "PROMO_SEASONAL"],
            ["PROMO_SEASONAL"] = ["MARKETING_PROMOTION", "PROMO_SEASONAL"],
            ["WELCOME_NEW_PATIENT"] = ["WELCOME_NEW_PATIENT"],
            ["STAFF_SCHEDULE"] = ["STAFF_SCHEDULE", "STAFF_ALERT"],
            ["STAFF_ALERT"] = ["STAFF_ALERT", "STAFF_SCHEDULE"],
            ["BILLING_INVOICE"] = ["BILLING_INVOICE"],
        };

        public static List<string> Candidates(string code)
        {
            if (string.IsNullOrWhiteSpace(code))
            {
                return [];
            }

            return Aliases.TryGetValue(code.Trim(), out var aliases)
                ? aliases.Distinct(StringComparer.OrdinalIgnoreCase).ToList()
                : [code.Trim()];
        }
    }
}
