"use client";

import { CalendarDays, Clock, RotateCcw } from "lucide-react";
import Button from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useToast } from "@/components/ui/toast";
import {
  DATE_CALENDARS,
  CLINIC_TIME_ZONES,
  getClinicTimeZone,
} from "@/lib/clinic-time";
import { useClinicDateTime, useClinicSettings } from "@/contexts/ClinicSettingsContext";

export default function SettingsPage() {
  const { settings, saveSettings, resetSettings, syncStatus, syncError } = useClinicSettings();
  const clinicDateTime = useClinicDateTime();
  const { notify } = useToast();
  const selectedZone = getClinicTimeZone(settings.timeZone);
  const now = new Date();
  const isSaving = syncStatus === "saving";

  const handleSave = async (patch) => {
    try {
      await saveSettings(patch);
      notify({ title: "Settings saved", description: "Clinic date and time preferences were updated." });
    } catch (error) {
      notify({
        title: "Settings not saved",
        description: error?.info?.message || error?.message || "The local preview was updated, but the API save failed.",
      });
    }
  };

  const handleReset = async () => {
    try {
      await resetSettings();
      notify({ title: "Settings reset", description: "Clinic date and time preferences were restored." });
    } catch (error) {
      notify({
        title: "Reset not saved",
        description: error?.info?.message || error?.message || "The local preview was reset, but the API save failed.",
      });
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Settings</h1>
          <p className="text-sm text-app-muted">Clinic date and time</p>
        </div>
        <Button variant="outline" onClick={handleReset} disabled={isSaving}>
          <RotateCcw size={16} />
          Reset
        </Button>
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[1fr_360px]">
        <Card>
          <CardHeader>
            <CardTitle>Date And Time</CardTitle>
          </CardHeader>
          <CardContent className="space-y-6">
            <div className="space-y-2">
              <div className="text-sm font-medium">Calendar</div>
              <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
                {DATE_CALENDARS.map((calendar) => {
                  const active = settings.dateCalendar === calendar.value;
                  return (
                    <button
                      key={calendar.value}
                      type="button"
                      onClick={() => handleSave({ dateCalendar: calendar.value })}
                      disabled={isSaving}
                      className={`rounded-md border px-4 py-3 text-left transition-colors ${
                        active
                          ? "border-teal-600 bg-teal-50 text-teal-900"
                          : "border-app-border bg-white hover:bg-app-bg"
                      }`}
                    >
                      <div className="flex items-center gap-2 text-sm font-semibold">
                        <CalendarDays size={16} />
                        {calendar.label}
                      </div>
                      <div className="mt-1 text-xs text-app-muted">{calendar.shortLabel}</div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2">
              <div className="text-sm font-medium">Time Zone</div>
              <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
                {CLINIC_TIME_ZONES.map((zone) => {
                  const active = settings.timeZone === zone.value;
                  return (
                    <button
                      key={zone.value}
                      type="button"
                      onClick={() => handleSave({ timeZone: zone.value })}
                      disabled={isSaving}
                      className={`rounded-md border px-4 py-3 text-left transition-colors ${
                        active
                          ? "border-sky-600 bg-sky-50 text-sky-950"
                          : "border-app-border bg-white hover:bg-app-bg"
                      }`}
                    >
                      <div className="flex items-center gap-2 text-sm font-semibold">
                        <Clock size={16} />
                        {zone.shortLabel}
                      </div>
                      <div className="mt-1 text-xs text-app-muted">{zone.longLabel}</div>
                    </button>
                  );
                })}
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Preview</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div>
              <div className="text-xs uppercase tracking-wide text-app-muted">Date</div>
              <div className="mt-1 text-lg font-semibold">{clinicDateTime.formatDate(now)}</div>
            </div>
            <div>
              <div className="text-xs uppercase tracking-wide text-app-muted">Time</div>
              <div className="mt-1 text-lg font-semibold">{clinicDateTime.formatTime(now, { timeZoneName: "short" })}</div>
            </div>
            <div className="rounded-md border border-app-border bg-app-bg p-3 text-sm">
              <div className="font-medium">{selectedZone.longLabel}</div>
              <div className="mt-1 text-app-muted">{selectedZone.value}</div>
            </div>
            <div className="text-xs text-app-muted">
              {syncStatus === "ready" ? "Saved to clinic settings" : null}
              {syncStatus === "loading" ? "Loading clinic settings..." : null}
              {syncStatus === "saving" ? "Saving clinic settings..." : null}
              {syncStatus === "error" ? `Using local fallback${syncError ? "" : "."}` : null}
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
