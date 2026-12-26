import NepaliDateModule from "nepali-date-converter";

const NepaliDate = NepaliDateModule.default || NepaliDateModule;

export const CLINIC_SETTINGS_STORAGE_KEY = "belladent.clinicSettings.v1";

export const DATE_CALENDARS = [
  {
    value: "bikram-sambat",
    label: "Nepali Bikram Sambat",
    shortLabel: "BS",
  },
];

export const CLINIC_TIME_ZONES = [
  {
    value: "Asia/Kathmandu",
    label: "Nepal Time",
    shortLabel: "NPT",
    longLabel: "Nepal Time (UTC+5:45)",
  },
  {
    value: "America/New_York",
    label: "Eastern Time",
    shortLabel: "EST",
    longLabel: "Eastern Time (EST/EDT)",
  },
  {
    value: "America/Chicago",
    label: "Central Time",
    shortLabel: "CST",
    longLabel: "Central Time (CST/CDT)",
  },
  {
    value: "America/Denver",
    label: "Mountain Time",
    shortLabel: "MST",
    longLabel: "Mountain Time (MST/MDT)",
  },
  {
    value: "America/Los_Angeles",
    label: "Pacific Time",
    shortLabel: "PST",
    longLabel: "Pacific Time (PST/PDT)",
  },
];

export const DEFAULT_CLINIC_SETTINGS = {
  dateCalendar: "bikram-sambat",
  timeZone: "Asia/Kathmandu",
};

const TIME_ZONE_VALUES = new Set(CLINIC_TIME_ZONES.map((zone) => zone.value));
const CALENDAR_VALUES = new Set(DATE_CALENDARS.map((calendar) => calendar.value));

const dateTimeFormatters = new Map();

export function normalizeClinicSettings(value = {}) {
  return {
    dateCalendar: CALENDAR_VALUES.has(value.dateCalendar)
      ? value.dateCalendar
      : DEFAULT_CLINIC_SETTINGS.dateCalendar,
    timeZone: TIME_ZONE_VALUES.has(value.timeZone)
      ? value.timeZone
      : DEFAULT_CLINIC_SETTINGS.timeZone,
  };
}

export function getClinicTimeZone(value) {
  return CLINIC_TIME_ZONES.find((zone) => zone.value === value) || CLINIC_TIME_ZONES[0];
}

export function parseClinicDate(value) {
  if (!value) return null;
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value;
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function pad(value) {
  return String(value).padStart(2, "0");
}

function getFormatter(locale, options) {
  const key = JSON.stringify([locale, options]);
  if (!dateTimeFormatters.has(key)) {
    dateTimeFormatters.set(key, new Intl.DateTimeFormat(locale, options));
  }
  return dateTimeFormatters.get(key);
}

export function getZonedParts(value, timeZone = DEFAULT_CLINIC_SETTINGS.timeZone) {
  const date = parseClinicDate(value);
  if (!date) return null;

  const formatter = getFormatter("en-US", {
    timeZone,
    calendar: "gregory",
    numberingSystem: "latn",
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });

  const parts = Object.fromEntries(
    formatter
      .formatToParts(date)
      .filter((part) => part.type !== "literal")
      .map((part) => [part.type, Number(part.value)])
  );

  return {
    year: parts.year,
    month: parts.month,
    day: parts.day,
    hour: parts.hour,
    minute: parts.minute,
    second: parts.second,
  };
}

export function getClinicDateKey(value, settings = DEFAULT_CLINIC_SETTINGS) {
  const normalized = normalizeClinicSettings(settings);
  const parts = getZonedParts(value, normalized.timeZone);
  if (!parts) return "";
  return `${parts.year}-${pad(parts.month)}-${pad(parts.day)}`;
}

export function getClinicDateTimeInputValue(value, settings = DEFAULT_CLINIC_SETTINGS) {
  const normalized = normalizeClinicSettings(settings);
  const parts = getZonedParts(value, normalized.timeZone);
  if (!parts) return "";
  return `${parts.year}-${pad(parts.month)}-${pad(parts.day)}T${pad(parts.hour)}:${pad(parts.minute)}`;
}

export function getClinicTodayDateKey(settings = DEFAULT_CLINIC_SETTINGS) {
  return getClinicDateKey(new Date(), settings);
}

function parseYmd(value) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value || ""));
  if (!match) return null;
  const [, year, month, day] = match;
  return {
    year: Number(year),
    month: Number(month),
    day: Number(day),
  };
}

function parseDateTimeLocal(value) {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(String(value || ""));
  if (!match) return null;
  const [, year, month, day, hour, minute] = match;
  return {
    year: Number(year),
    month: Number(month),
    day: Number(day),
    hour: Number(hour),
    minute: Number(minute),
  };
}

function bsDateFromAdParts(parts) {
  if (!parts) return null;
  try {
    return NepaliDate.fromAD(new Date(parts.year, parts.month - 1, parts.day));
  } catch {
    return null;
  }
}

function formatBsDate(bsDate, style = "medium") {
  if (!bsDate) return "";
  if (style === "numeric") return `${bsDate.format("YYYY-MM-DD")} BS`;
  if (style === "short") return `${bsDate.format("D MMM YYYY")} BS`;
  return `${bsDate.format("DD MMMM YYYY")} BS`;
}

export function formatClinicDate(value, settings = DEFAULT_CLINIC_SETTINGS, options = {}) {
  const normalized = normalizeClinicSettings(settings);
  const fallback = options.fallback ?? "-";
  const parts = getZonedParts(value, normalized.timeZone);
  if (!parts) return fallback;

  if (normalized.dateCalendar === "bikram-sambat") {
    return formatBsDate(bsDateFromAdParts(parts), options.style) || fallback;
  }

  const date = parseClinicDate(value);
  return date
    ? getFormatter("en-US", {
        timeZone: normalized.timeZone,
        month: "short",
        day: "numeric",
        year: "numeric",
      }).format(date)
    : fallback;
}

export function formatClinicDateFromYmd(value, settings = DEFAULT_CLINIC_SETTINGS, options = {}) {
  const normalized = normalizeClinicSettings(settings);
  const fallback = options.fallback ?? "-";
  const parts = parseYmd(value);
  if (!parts) return fallback;

  if (normalized.dateCalendar === "bikram-sambat") {
    return formatBsDate(bsDateFromAdParts(parts), options.style) || fallback;
  }

  const date = new Date(parts.year, parts.month - 1, parts.day);
  return date.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

export function getDateOnlyKey(value) {
  if (!value) return "";
  if (typeof value === "string") {
    const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value);
    if (match) return `${match[1]}-${match[2]}-${match[3]}`;
  }

  const date = parseClinicDate(value);
  if (!date) return "";
  return `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}`;
}

export function formatClinicDateOnly(value, settings = DEFAULT_CLINIC_SETTINGS, options = {}) {
  const key = getDateOnlyKey(value);
  return key ? formatClinicDateFromYmd(key, settings, options) : (options.fallback ?? "-");
}

export function dateOnlyInputToUtcIso(value) {
  const key = getDateOnlyKey(value);
  return key ? `${key}T00:00:00.000Z` : null;
}

export function formatClinicWeekdayFromYmd(value, options = {}) {
  const parts = parseYmd(value);
  if (!parts) return "";
  const date = new Date(parts.year, parts.month - 1, parts.day);
  return date.toLocaleDateString("en-US", { weekday: options.style === "long" ? "long" : "short" });
}

export function formatClinicTime(value, settings = DEFAULT_CLINIC_SETTINGS, options = {}) {
  const normalized = normalizeClinicSettings(settings);
  const date = parseClinicDate(value);
  if (!date) return options.fallback ?? "-";
  return getFormatter("en-US", {
    timeZone: normalized.timeZone,
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
    ...(options.timeZoneName ? { timeZoneName: options.timeZoneName } : {}),
  }).format(date);
}

export function formatClinicDateTime(value, settings = DEFAULT_CLINIC_SETTINGS, options = {}) {
  const fallback = options.fallback ?? "-";
  const date = parseClinicDate(value);
  if (!date) return fallback;
  const dateText = formatClinicDate(date, settings, { style: options.dateStyle, fallback });
  const timeText = formatClinicTime(date, settings, {
    timeZoneName: options.timeZoneName ?? "short",
    fallback,
  });
  return `${dateText}, ${timeText}`;
}

function getTimeZoneOffsetMs(date, timeZone) {
  const parts = getZonedParts(date, timeZone);
  if (!parts) return 0;
  const asUtc = Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute, parts.second || 0);
  return asUtc - date.getTime();
}

export function zonedDateTimeToUtcDate(parts, timeZone = DEFAULT_CLINIC_SETTINGS.timeZone) {
  if (!parts) return null;
  let utcMs = Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour || 0, parts.minute || 0, 0, 0);

  for (let index = 0; index < 4; index += 1) {
    const offsetMs = getTimeZoneOffsetMs(new Date(utcMs), timeZone);
    const nextUtcMs = Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour || 0, parts.minute || 0, 0, 0) - offsetMs;
    if (Math.abs(nextUtcMs - utcMs) < 1000) break;
    utcMs = nextUtcMs;
  }

  return new Date(utcMs);
}

export function clinicDateTimeInputToUtcIso(value, settings = DEFAULT_CLINIC_SETTINGS) {
  const normalized = normalizeClinicSettings(settings);
  const parts = parseDateTimeLocal(value);
  const utcDate = zonedDateTimeToUtcDate(parts, normalized.timeZone);
  return utcDate ? utcDate.toISOString() : null;
}

export function addDaysToYmd(value, days) {
  const parts = parseYmd(value);
  if (!parts) return "";
  const date = new Date(parts.year, parts.month - 1, parts.day);
  date.setDate(date.getDate() + days);
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function startOfWeekYmd(value) {
  const parts = parseYmd(value);
  if (!parts) return getClinicTodayDateKey();
  const date = new Date(parts.year, parts.month - 1, parts.day);
  const diff = (date.getDay() + 6) % 7;
  date.setDate(date.getDate() - diff);
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}
