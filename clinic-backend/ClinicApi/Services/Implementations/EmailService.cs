using System;
using System.Net;
using System.Net.Mail;
using System.Net.Mime;
using System.Threading.Tasks;
using Amazon;
using Amazon.SimpleEmail;
using Amazon.SimpleEmail.Model;
using ClinicApi.Models.AppSettings;
using ClinicApi.Models.DTOs.Notifications;
using ClinicApi.Services;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Logging;

namespace ClinicApi.Services.Implementations
{
    public class EmailService : IEmailService
    {
        private readonly IConfiguration _configuration;
        private readonly EmailSettings _emailSettings;
        private readonly ILogger<EmailService> _logger;

        public EmailService(IConfiguration configuration, ILogger<EmailService> logger)
        {
            _configuration = configuration;
            _logger = logger;
            _emailSettings = _configuration.GetSection("EmailSettings").Get<EmailSettings>() ?? new EmailSettings();
        }

        public async Task SendEmailAsync(string to, string subject, string body)
        {
            var result = await TrySendEmailAsync(to, subject, body);
            if (!result.Success)
            {
                _logger.LogWarning("SendEmailAsync failed to {To}: {Error}", to, result.ErrorMessage);
            }
        }

        public async Task<EmailSendResult> TrySendEmailAsync(string to, string subject, string htmlBody, string? textBody = null)
        {
            var settings = GetEffectiveSettings();

            // Prefer SMTP if configured. Mailtrap test credentials and production SMTP
            // credentials both flow through the same EmailSettings/SMTP env keys.
            if (!string.IsNullOrWhiteSpace(settings.SmtpHost))
            {
                var configError = ValidateSmtpSettings(settings);
                if (configError != null)
                {
                    return EmailSendResult.Fail(configError);
                }

                try
                {
                    using var client = new SmtpClient(settings.SmtpHost!, settings.SmtpPort > 0 ? settings.SmtpPort : 587)
                    {
                        Credentials = new NetworkCredential(settings.SmtpUser, settings.SmtpPass),
                        EnableSsl = settings.SmtpEnableSsl
                    };
                    using var message = new MailMessage
                    {
                        From = new MailAddress(settings.From!, settings.FromName),
                        Subject = subject,
                        Body = htmlBody,
                        IsBodyHtml = true
                    };
                    message.To.Add(to);

                    if (!string.IsNullOrWhiteSpace(textBody))
                    {
                        message.AlternateViews.Add(AlternateView.CreateAlternateViewFromString(textBody, null, MediaTypeNames.Text.Plain));
                    }
                    message.AlternateViews.Add(AlternateView.CreateAlternateViewFromString(htmlBody, null, MediaTypeNames.Text.Html));

                    await client.SendMailAsync(message);
                    return EmailSendResult.Ok($"smtp-{Guid.NewGuid():N}");
                }
                catch (Exception ex)
                {
                    _logger.LogError(ex, "TrySendEmailAsync SMTP failed to {To}", to);
                    return EmailSendResult.Fail(ex.Message);
                }
            }

            try
            {
                if (string.IsNullOrWhiteSpace(settings.From) || IsPlaceholder(settings.From))
                {
                    return EmailSendResult.Fail("EmailSettings:From is not configured");
                }

                var region = string.IsNullOrWhiteSpace(settings.Region) ? "us-east-1" : settings.Region;
                using var ses = new AmazonSimpleEmailServiceClient(RegionEndpoint.GetBySystemName(region!));
                var body = new Body { Html = new Content { Charset = "UTF-8", Data = htmlBody } };
                if (!string.IsNullOrWhiteSpace(textBody))
                    body.Text = new Content { Charset = "UTF-8", Data = textBody };

                var sendRequest = new SendEmailRequest
                {
                    Source = FormatFrom(settings),
                    Destination = new Destination { ToAddresses = new System.Collections.Generic.List<string> { to } },
                    Message = new Amazon.SimpleEmail.Model.Message
                    {
                        Subject = new Content(subject),
                        Body = body
                    }
                };
                var response = await ses.SendEmailAsync(sendRequest);
                return EmailSendResult.Ok(response.MessageId);
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "TrySendEmailAsync SES API failed to {To}", to);
                return EmailSendResult.Fail(ex.Message);
            }
        }

        private EmailSettings GetEffectiveSettings()
        {
            var settings = new EmailSettings
            {
                Region = FirstConfigured(_configuration["AWS_REGION"], _configuration["AWS_DEFAULT_REGION"], _emailSettings.Region),
                SmtpHost = FirstConfigured(_configuration["SMTP_HOST"], _configuration["MAILTRAP_HOST"], _emailSettings.SmtpHost),
                SmtpUser = FirstConfigured(_configuration["SMTP_USERNAME"], _configuration["SMTP_USER"], _configuration["MAILTRAP_USERNAME"], _emailSettings.SmtpUser),
                SmtpPass = FirstConfigured(_configuration["SMTP_PASSWORD"], _configuration["SMTP_PASS"], _configuration["MAILTRAP_PASSWORD"], _emailSettings.SmtpPass),
                From = FirstConfigured(_configuration["SMTP_FROM"], _configuration["EMAIL_FROM"], _configuration["MAILTRAP_FROM"], _emailSettings.From),
                FromName = FirstConfigured(_configuration["SMTP_FROM_NAME"], _configuration["EMAIL_FROM_NAME"], _emailSettings.FromName),
                SmtpPort = ParsePort(_configuration["SMTP_PORT"], _configuration["MAILTRAP_PORT"]) is var envPort && envPort > 0
                    ? envPort
                    : _emailSettings.SmtpPort,
                SmtpEnableSsl = _emailSettings.SmtpEnableSsl
            };

            if (bool.TryParse(_configuration["SMTP_ENABLE_SSL"], out var envSsl))
            {
                settings.SmtpEnableSsl = envSsl;
            }

            if (settings.SmtpPort <= 0)
            {
                settings.SmtpPort = 587;
            }

            return settings;
        }

        private static string? ValidateSmtpSettings(EmailSettings settings)
        {
            if (string.IsNullOrWhiteSpace(settings.From) || IsPlaceholder(settings.From))
                return "EmailSettings:From is not configured";
            if (string.IsNullOrWhiteSpace(settings.SmtpUser) || IsPlaceholder(settings.SmtpUser))
                return "SMTP username is not configured";
            if (string.IsNullOrWhiteSpace(settings.SmtpPass) || IsPlaceholder(settings.SmtpPass))
                return "SMTP password is not configured";
            return null;
        }

        private static string FormatFrom(EmailSettings settings)
        {
            return string.IsNullOrWhiteSpace(settings.FromName)
                ? settings.From!
                : new MailAddress(settings.From!, settings.FromName).ToString();
        }

        private static int ParsePort(params string?[] values)
        {
            foreach (var value in values)
            {
                if (int.TryParse(value, out var port) && port > 0)
                    return port;
            }
            return 0;
        }

        private static string? FirstConfigured(params string?[] values)
        {
            foreach (var value in values)
            {
                if (!string.IsNullOrWhiteSpace(value) && !IsPlaceholder(value))
                    return value;
            }
            return null;
        }

        private static bool IsPlaceholder(string? value)
        {
            if (string.IsNullOrWhiteSpace(value))
                return false;

            var normalized = value.Trim();
            return normalized.StartsWith("YOUR_", StringComparison.OrdinalIgnoreCase)
                || normalized.Contains("yourdomain", StringComparison.OrdinalIgnoreCase);
        }
    }
}
