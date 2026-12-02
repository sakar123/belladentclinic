using System;
using System.Collections.Generic;
using System.Linq;
using System.Text.RegularExpressions;

namespace ClinicApi.Services.Implementations
{
    internal sealed record RenderedNotificationContent(
        string Subject,
        string Html,
        string Text,
        List<string> UnresolvedPlaceholders);

    internal static partial class NotificationTemplateRenderer
    {
        public static RenderedNotificationContent Render(
            string? subjectTemplate,
            string? htmlTemplate,
            string? textTemplate,
            IReadOnlyDictionary<string, string?> mergeData)
        {
            var subject = RenderString(subjectTemplate ?? string.Empty, mergeData);
            var html = RenderString(htmlTemplate ?? string.Empty, mergeData);
            var text = RenderString(textTemplate ?? string.Empty, mergeData);
            var unresolved = GetUnresolvedPlaceholders(subject, html, text);

            return new RenderedNotificationContent(subject, html, text, unresolved);
        }

        public static Dictionary<string, string?> BuildRecipientMergeData(
            IReadOnlyDictionary<string, string>? payload,
            string? recipientName = null,
            string? recipientContact = null)
        {
            var data = new Dictionary<string, string?>(StringComparer.OrdinalIgnoreCase);

            if (payload != null)
            {
                foreach (var item in payload)
                {
                    data[item.Key] = item.Value;
                }
            }

            if (!string.IsNullOrWhiteSpace(recipientName))
            {
                data.TryAdd("recipient_name", recipientName);
                data.TryAdd("person_name", recipientName);
                data.TryAdd("patient_name", recipientName);
                data.TryAdd("staff_name", recipientName);
            }

            if (!string.IsNullOrWhiteSpace(recipientContact))
            {
                data.TryAdd("recipient_contact", recipientContact);
                data.TryAdd("email", recipientContact);
            }

            data.TryAdd("clinic_name", "BellaDent Dental Clinic");
            return data;
        }

        private static string RenderString(string template, IReadOnlyDictionary<string, string?> mergeData)
        {
            if (string.IsNullOrEmpty(template))
            {
                return string.Empty;
            }

            return PlaceholderRegex().Replace(template, match =>
            {
                var key = match.Groups["key"].Value.Trim();
                return mergeData.TryGetValue(key, out var value) && value != null ? value : match.Value;
            });
        }

        private static List<string> GetUnresolvedPlaceholders(params string[] values)
        {
            return values
                .Where(v => !string.IsNullOrEmpty(v))
                .SelectMany(v => PlaceholderRegex().Matches(v).Select(m => m.Groups["key"].Value.Trim()))
                .Where(v => !string.IsNullOrWhiteSpace(v))
                .Distinct(StringComparer.OrdinalIgnoreCase)
                .OrderBy(v => v)
                .ToList();
        }

        [GeneratedRegex(@"\{\{\s*(?<key>[A-Za-z0-9_.-]+)\s*\}\}", RegexOptions.Compiled)]
        private static partial Regex PlaceholderRegex();
    }
}
