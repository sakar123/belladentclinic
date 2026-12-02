"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { api } from "@/lib/api";
import {
  CLINIC_SETTINGS_STORAGE_KEY,
  DEFAULT_CLINIC_SETTINGS,
  addDaysToYmd,
  clinicDateTimeInputToUtcIso,
  dateOnlyInputToUtcIso,
  formatClinicDate,
  formatClinicDateFromYmd,
  formatClinicDateOnly,
  formatClinicDateTime,
  formatClinicTime,
  formatClinicWeekdayFromYmd,
  getClinicDateKey,
  getClinicDateTimeInputValue,
  getClinicTimeZone,
  getClinicTodayDateKey,
  normalizeClinicSettings,
  startOfWeekYmd,
} from "@/lib/clinic-time";

const ClinicSettingsContext = createContext(null);

function persistSettings(settings) {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(CLINIC_SETTINGS_STORAGE_KEY, JSON.stringify(settings));
}

function fromApiSettings(value) {
  return normalizeClinicSettings({
    dateCalendar: value?.date_calendar ?? value?.dateCalendar,
    timeZone: value?.time_zone_id ?? value?.timeZoneId ?? value?.timeZone,
  });
}

function toApiSettings(value) {
  const normalized = normalizeClinicSettings(value);
  return {
    date_calendar: normalized.dateCalendar,
    time_zone_id: normalized.timeZone,
  };
}

export function ClinicSettingsProvider({ children }) {
  const auth = useAuth();
  const [settings, setSettings] = useState(DEFAULT_CLINIC_SETTINGS);
  const [isLoaded, setIsLoaded] = useState(false);
  const [syncStatus, setSyncStatus] = useState("idle");
  const [syncError, setSyncError] = useState(null);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(CLINIC_SETTINGS_STORAGE_KEY);
      if (raw) {
        setSettings(normalizeClinicSettings(JSON.parse(raw)));
      }
    } catch {
      setSettings(DEFAULT_CLINIC_SETTINGS);
    } finally {
      setIsLoaded(true);
    }
  }, []);

  const applySettings = useCallback((nextSettings) => {
    const next = normalizeClinicSettings(nextSettings);
    setSettings(next);
    persistSettings(next);
    return next;
  }, []);

  const updateSettings = useCallback((patch) => {
    setSettings((current) => {
      const next = normalizeClinicSettings({ ...current, ...patch });
      persistSettings(next);
      return next;
    });
  }, []);

  const loadBackendSettings = useCallback(async () => {
    setSyncStatus("loading");
    setSyncError(null);
    try {
      const response = await api.clinicSettings.get();
      const next = applySettings(fromApiSettings(response));
      setSyncStatus("ready");
      return next;
    } catch (error) {
      setSyncStatus("error");
      setSyncError(error);
      return null;
    }
  }, [applySettings]);

  useEffect(() => {
    if (!isLoaded || !auth?.isAuthenticated || !auth?.tokenReady) return;
    loadBackendSettings();
  }, [auth?.isAuthenticated, auth?.tokenReady, isLoaded, loadBackendSettings]);

  const saveSettings = useCallback(async (patch) => {
    const next = applySettings({ ...settings, ...patch });
    setSyncStatus("saving");
    setSyncError(null);
    try {
      const response = await api.clinicSettings.update(toApiSettings(next));
      const saved = applySettings(fromApiSettings(response));
      setSyncStatus("ready");
      return saved;
    } catch (error) {
      setSyncStatus("error");
      setSyncError(error);
      throw error;
    }
  }, [applySettings, settings]);

  const resetSettings = useCallback(() => saveSettings(DEFAULT_CLINIC_SETTINGS), [saveSettings]);

  const value = useMemo(() => ({
    settings,
    isLoaded,
    syncStatus,
    syncError,
    timeZone: getClinicTimeZone(settings.timeZone),
    updateSettings,
    saveSettings,
    loadBackendSettings,
    resetSettings,
  }), [isLoaded, loadBackendSettings, resetSettings, saveSettings, settings, syncError, syncStatus, updateSettings]);

  return (
    <ClinicSettingsContext.Provider value={value}>
      {children}
    </ClinicSettingsContext.Provider>
  );
}

export function useClinicSettings() {
  const context = useContext(ClinicSettingsContext);
  if (!context) {
    throw new Error("useClinicSettings must be used inside ClinicSettingsProvider");
  }
  return context;
}

export function useClinicDateTime() {
  const { settings, timeZone } = useClinicSettings();

  return useMemo(() => ({
    settings,
    timeZone,
    formatDate: (value, options) => formatClinicDate(value, settings, options),
    formatDateFromYmd: (value, options) => formatClinicDateFromYmd(value, settings, options),
    formatDateOnly: (value, options) => formatClinicDateOnly(value, settings, options),
    formatWeekdayFromYmd: (value, options) => formatClinicWeekdayFromYmd(value, options),
    formatTime: (value, options) => formatClinicTime(value, settings, options),
    formatDateTime: (value, options) => formatClinicDateTime(value, settings, options),
    dateKey: (value) => getClinicDateKey(value, settings),
    todayKey: () => getClinicTodayDateKey(settings),
    toDateTimeInputValue: (value) => getClinicDateTimeInputValue(value, settings),
    fromDateTimeInputToUtcIso: (value) => clinicDateTimeInputToUtcIso(value, settings),
    dateOnlyToUtcIso: dateOnlyInputToUtcIso,
    addDaysToYmd,
    startOfWeekYmd,
  }), [settings, timeZone]);
}
