# Date/Time Localization Architecture

## Goals
- Store all backend instants in UTC using PostgreSQL `TIMESTAMPTZ` and UTC `DateTime` values.
- Let the clinic choose the frontend presentation time zone from US Eastern, Central, Mountain, and Pacific time.
- Display frontend-facing dates in Nepali Bikram Sambat for this release.
- Convert all appointment/reminder/follow-up email merge fields into the clinic-selected time zone before rendering.
- Keep date/calendar logic behind app-owned adapters so later calendars or a persisted settings API do not require another sweep through every page.

## Source Of Truth
- Backend persistence remains UTC. API request/response instants should be ISO-8601 UTC strings.
- Clinic presentation settings should become backend persisted data in a `clinic_setting` table:
  - `id`
  - `date_calendar` (`bikram-sambat` for now)
  - `time_zone_id` (IANA values: `America/New_York`, `America/Chicago`, `America/Denver`, `America/Los_Angeles`)
  - `updated_at`, `updated_by`
- Phase 1 stores the same shape in portal `localStorage` so the UI can be migrated incrementally before the backend settings endpoint exists. The backend formatter is config/default-backed in this phase and should be connected to persisted settings in Phase 3.

## Frontend Boundary
- All UTC values from the API are formatted through `src/lib/clinic-time.js`.
- All appointment-like form values entered as `datetime-local` are treated as clinic-local wall time and converted to UTC ISO before API writes.
- Calendar grouping uses the clinic time zone date key, not the browser machine date key.
- Bikram Sambat conversion is isolated to the clinic-time adapter. The current converter covers BS years 2000-2090; dates outside that range fall back instead of crashing.

## Backend Boundary
- Controllers should continue accepting UTC ISO strings for machine clients.
- The future settings endpoint should expose the clinic settings DTO and reject unsupported time zones/calendars.
- Email rendering must build merge fields through a `IClinicDateTimeService` service:
  - Input: UTC `DateTime`/`DateTimeOffset`.
  - Output: local clinic date/time strings for `appointment_date`, `appointment_time`, `scheduled_for`, follow-up dates, and campaign previews.
  - Time zone handling should use IANA IDs on Linux deployments and Windows fallbacks for local development.
- Notification preview and dispatch paths must share the same formatter so previewed emails match sent emails.

## Phased Rollout
1. Portal foundation:
   - Add clinic settings provider and Settings UI.
   - Add UTC-to-clinic and clinic-to-UTC helpers.
   - Migrate appointment dashboard/list/detail/create/reschedule and notification preview inputs first.
2. Full portal sweep:
   - Replace remaining direct `toLocaleDateString`, `toLocaleTimeString`, and `new Date(...).toISOString()` write conversions in billing, patients, documents, reports, dental history, and `/me`.
   - Introduce reusable date display/input components to prevent regressions.
3. Backend persisted settings:
   - Add `clinic_setting` entity, migration, service, controller, DTO validation, and seed/default row.
   - Portal settings reads/writes that endpoint, with localStorage as a temporary fallback only.
4. Notification/email correctness:
   - Expand backend clinic date/time formatting to all reminder/follow-up/campaign merge fields.
   - Add tests for all four US zones, including DST transition dates.
   - Decide whether patient-facing emails should also render Bikram Sambat dates from the backend or receive pre-rendered localized values from the portal.
5. QA and guardrails:
   - Lint/build portal and build API.
   - Add focused tests for date grouping, input-to-UTC conversion, backend email merge fields, and settings validation.
   - Remove fallback/local-only settings once the backend endpoint is production-deployed.
