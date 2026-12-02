'use client';

import { useEffect, useMemo, useState } from 'react';
import useSWR from 'swr';
import { api } from '@/lib/api';
import { http } from '@/lib/http';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import Input from '@/components/ui/input';
import Button from '@/components/ui/button';
import Badge from '@/components/ui/badge';
import { useToast } from '@/components/ui/toast';
import RecipientSelector from '@/components/notifications/recipient-selector';
import CampaignPreviewCard from '@/components/notifications/campaign-preview-card';
import DeliveryStatsCard from '@/components/notifications/delivery-stats-card';
import TopicSelector from '@/components/notifications/topic-selector';
import AudienceFilterForm from '@/components/notifications/audience-filter-form';
import { useClinicDateTime } from '@/contexts/ClinicSettingsContext';

function getId(value) {
  return value?.id || value?.Id;
}

function getPerson(entity) {
  return entity?.person || entity?.Person || {};
}

function personName(person) {
  return `${person.first_name || person.firstName || ''} ${person.last_name || person.lastName || ''}`.trim();
}

function readAppointmentStart(appointment) {
  return appointment?.appointment_start_time || appointment?.appointmentStartTime;
}

function readPatientId(appointment) {
  return appointment?.patient_id || appointment?.patientId || appointment?.patient?.id;
}

function readStatusId(appointment) {
  return appointment?.status_id || appointment?.statusId || appointment?.status?.id;
}

function readStatusName(status) {
  return status?.name || status?.status_name || status?.statusName || status?.label || '';
}

function readEmbeddedStatusName(appointment) {
  return readStatusName(appointment?.status) || appointment?.status_name || appointment?.statusName || '';
}

function validDate(value) {
  const date = value ? new Date(value) : null;
  return date && !Number.isNaN(date.getTime()) ? date : null;
}

function parsePayloadText(payloadText) {
  if (!payloadText?.trim()) return {};
  const parsed = JSON.parse(payloadText);
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('Payload must be a JSON object.');
  }
  return Object.fromEntries(Object.entries(parsed).map(([key, value]) => [key, value == null ? '' : String(value)]));
}

export default function NotificationsPage() {
  const [tab, setTab] = useState('reminder');
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Notifications</h1>
        <p className="text-sm text-app-muted">Send reminders, mass emails, and view history</p>
      </div>
      <Tabs value={tab} onValueChange={setTab}>
        <TabsList className="mb-4 flex flex-wrap gap-2">
          <TabsTrigger value="reminder">Send Reminder</TabsTrigger>
          <TabsTrigger value="campaign">Campaign</TabsTrigger>
          <TabsTrigger value="quick">Quick Send</TabsTrigger>
          <TabsTrigger value="history">History</TabsTrigger>
        </TabsList>
        <TabsContent value="reminder"><SendReminderTab /></TabsContent>
        <TabsContent value="campaign"><CampaignTab onLaunched={() => setTab('history')} /></TabsContent>
        <TabsContent value="quick"><QuickSendTab /></TabsContent>
        <TabsContent value="history"><HistoryTab /></TabsContent>
      </Tabs>
    </div>
  );
}

function EmailPreviewConfirmDialog({
  open,
  title = 'Email Preview',
  result,
  confirmLabel = 'OK, Send',
  confirming = false,
  onClose,
  onConfirm,
}) {
  if (!open) return null;

  const emailPreview = result?.emailPreview || result?.email_preview || {};
  const unresolved = emailPreview.unresolvedPlaceholders || emailPreview.unresolved_placeholders || [];
  const eligible = Number(result?.eligibleCount ?? result?.eligible_count ?? 0);
  const excluded = Number(result?.excludedCount ?? result?.excluded_count ?? 0);
  const sample = result?.sample || [];
  const disabled = confirming || unresolved.length > 0 || eligible === 0;

  return (
    <div className="fixed inset-0 z-50">
      <button
        type="button"
        aria-label="Close preview"
        className="absolute inset-0 bg-black/40"
        onClick={confirming ? undefined : onClose}
      />
      <div className="absolute inset-0 grid place-items-center p-4">
        <div role="dialog" aria-modal="true" className="flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-lg border border-app-border bg-app-surface shadow-xl">
          <div className="border-b border-app-border px-5 py-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-semibold">{title}</h3>
                <p className="mt-1 text-sm text-app-muted">{eligible} eligible, {excluded} excluded</p>
              </div>
              <Badge variant={unresolved.length ? 'yellow' : 'green'}>
                {unresolved.length ? 'Needs merge data' : 'Ready to send'}
              </Badge>
            </div>
          </div>
          <div className="grid min-h-0 flex-1 grid-cols-1 overflow-auto lg:grid-cols-[320px_minmax(0,1fr)]">
            <div className="border-b border-app-border p-4 lg:border-b-0 lg:border-r">
              <div className="text-xs text-app-muted">Subject</div>
              <div className="mt-1 text-sm font-semibold">{emailPreview.subject || 'No subject'}</div>
              <div className="mt-4 text-xs text-app-muted">Sample recipient</div>
              <div className="mt-1 text-sm">
                {emailPreview.sampleRecipientName || emailPreview.sample_recipient_name || 'No matched recipient'}
                {(emailPreview.sampleRecipientContact || emailPreview.sample_recipient_contact) ? ` - ${emailPreview.sampleRecipientContact || emailPreview.sample_recipient_contact}` : ''}
              </div>
              {unresolved.length > 0 && (
                <div className="mt-4 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
                  Missing merge data: {unresolved.join(', ')}
                </div>
              )}
              {Array.isArray(sample) && sample.length > 0 && (
                <div className="mt-4">
                  <div className="mb-2 text-xs text-app-muted">Recipients</div>
                  <div className="max-h-48 overflow-auto rounded-md border border-app-border">
                    {sample.slice(0, 8).map((recipient, index) => (
                      <div key={recipient.personId || recipient.person_id || index} className="border-b border-app-border px-3 py-2 text-xs last:border-b-0">
                        <div className="font-medium">{recipient.name || 'Unknown'}</div>
                        <div className="text-app-muted">{recipient.contact || recipient.contactValue || recipient.contact_value || 'No contact'} - {recipient.status || 'Unknown'}</div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
              {emailPreview.text && (
                <pre className="mt-4 max-h-40 overflow-auto whitespace-pre-wrap rounded-md bg-app-bg p-3 text-xs text-app-muted">
                  {emailPreview.text}
                </pre>
              )}
            </div>
            <div className="min-h-[480px] bg-white">
              <iframe
                title="Email HTML preview"
                sandbox=""
                className="h-full min-h-[480px] w-full bg-white"
                srcDoc={emailPreview.html || '<p>No HTML body</p>'}
              />
            </div>
          </div>
          <div className="flex items-center justify-end gap-2 border-t border-app-border px-5 py-4">
            <Button type="button" variant="outline" onClick={onClose} disabled={confirming}>Cancel</Button>
            <Button type="button" onClick={onConfirm} disabled={disabled}>
              {confirming ? 'Sending...' : confirmLabel}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}

function SendReminderTab() {
  const { notify } = useToast();
  const clinicDateTime = useClinicDateTime();
  const { data: appointments, error: appointmentsError } = useSWR('appointments-all', () => api.appointment.getAll());
  const { data: patients, error: patientsError } = useSWR('patients-all', () => api.patient.getAll());
  const { data: statuses } = useSWR('appointment-status-all', () => api.lookup.appointmentStatus.getAll());

  // Use local-formatted defaults for datetime-local
  const [start, setStart] = useState(() => clinicDateTime.toDateTimeInputValue(new Date()));
  const [end, setEnd] = useState(() => `${clinicDateTime.addDaysToYmd(clinicDateTime.todayKey(), 3)}T23:59`);
  const [rangeMode, setRangeMode] = useState('upcoming');
  const [statusFilter, setStatusFilter] = useState('all');
  // Debounced effective range
  const [effStart, setEffStart] = useState(start);
  const [effEnd, setEffEnd] = useState(end);
  const [loadingRows, setLoadingRows] = useState(false);
  useEffect(() => {
    setLoadingRows(true);
    const t = setTimeout(() => { setEffStart(start); setEffEnd(end); setLoadingRows(false); }, 500);
    return () => clearTimeout(t);
  }, [start, end]);
  const [selected, setSelected] = useState(new Set());
  const [previewing, setPreviewing] = useState(false);
  const [sending, setSending] = useState(false);
  const [previewDialog, setPreviewDialog] = useState(null);

  const statusOptions = useMemo(() => {
    const map = new Map();
    (statuses || []).forEach((status) => {
      const id = String(getId(status) || '');
      if (id) map.set(id, readStatusName(status) || 'Unknown');
    });
    (appointments || []).forEach((appointment) => {
      const id = String(readStatusId(appointment) || '');
      if (id && !map.has(id)) map.set(id, readEmbeddedStatusName(appointment) || 'Unknown');
    });
    return Array.from(map.entries()).map(([id, name]) => ({ id, name }));
  }, [appointments, statuses]);

  const rows = useMemo(() => {
    if (!appointments || !patients) return [];
    const now = new Date();
    const startDt = rangeMode === 'upcoming' ? now : validDate(clinicDateTime.fromDateTimeInputToUtcIso(effStart));
    const endDt = rangeMode === 'upcoming' ? null : validDate(clinicDateTime.fromDateTimeInputToUtcIso(effEnd));
    const pmap = new Map((patients || []).map(p => [getId(p) || p.patient_id || p.patientId, p]));
    const statusMap = new Map((statuses || []).map(s => [String(getId(s) || ''), readStatusName(s) || 'Unknown']));

    return (appointments || [])
      .filter(a => {
        const when = validDate(readAppointmentStart(a));
        const statusId = String(readStatusId(a) || '');
        if (statusFilter !== 'all' && statusId !== statusFilter) return false;
        if (startDt && (!when || when < startDt)) return false;
        if (endDt && (!when || when > endDt)) return false;
        return true;
      })
      .map(a => {
        const patientId = readPatientId(a);
        const p = pmap.get(patientId) || {};
        const person = getPerson(p);
        const name = personName(person);
        const email = person.email || '';
        const when = validDate(readAppointmentStart(a));
        const reason = a.reason_for_visit || a.reasonForVisit || 'Appointment';
        const statusId = String(readStatusId(a) || '');
        const statusName = statusMap.get(statusId) || readEmbeddedStatusName(a) || 'Unknown';
        const dateCopy = when ? clinicDateTime.formatDateTime(when) : 'No appointment time';
        const appointmentId = a.id || a.Id;
        return {
          id: appointmentId || `${patientId || 'patient'}-${readAppointmentStart(a) || reason}`,
          appointmentId,
          personId: person.id,
          name,
          email,
          context: `${reason} - ${dateCopy} - ${statusName}`,
          payload: {
            patientName: name,
            appointmentDate: when ? clinicDateTime.formatDate(when) : '',
            appointmentTime: when ? clinicDateTime.formatTime(when, { timeZoneName: 'short' }) : '',
          }
        };
      });
  }, [appointments, patients, statuses, effStart, effEnd, rangeMode, statusFilter, clinicDateTime]);

  const onSelectAll = () => setSelected(new Set(rows.filter(r => r.personId).map(r => r.id || r.personId)));
  const onClearAll = () => setSelected(new Set());

  const applyRange = (mode) => {
    setRangeMode(mode);
    const now = new Date();
    const todayKey = clinicDateTime.todayKey();
    if (mode === 'upcoming') {
      setStart(clinicDateTime.toDateTimeInputValue(now));
      return;
    }
    if (mode === 'today') {
      setStart(`${todayKey}T00:00`);
      setEnd(`${todayKey}T23:59`);
    }
    if (mode === 'next7') {
      setStart(clinicDateTime.toDateTimeInputValue(now));
      setEnd(`${clinicDateTime.addDaysToYmd(todayKey, 7)}T23:59`);
    }
    if (mode === 'custom') {
      setRangeMode('custom');
    }
  };

  const selectedRows = () => rows.filter(r => selected.has(r.id || r.personId));

  const buildReminderRequest = (row) => ({
    topicCode: 'APPOINTMENT_REMINDER',
    channel: 'Email',
    personIds: [row.personId],
    appointmentId: row.appointmentId || null,
    initiatedBy: 'portal',
    payload: row.payload || {},
  });

  const preview = async () => {
    const chosen = selectedRows().filter((row) => row.personId);
    if (chosen.length === 0) {
      notify({ title: 'Select at least one recipient with an email contact' });
      return;
    }
    setPreviewing(true);
    try {
      const res = await api.notifications.preview(buildReminderRequest(chosen[0]));
      setPreviewDialog({ result: res, rows: chosen });
    } catch (e) {
      notify({ title: 'Preview failed', description: String(e?.message || e) });
    } finally {
      setPreviewing(false);
    }
  };

  const send = async () => {
    const chosen = previewDialog?.rows || [];
    setSending(true);
    try {
      const requests = chosen
        .filter((row) => row.personId)
        .map((row) => api.notifications.dispatch(buildReminderRequest(row)));
      const results = await Promise.allSettled(requests);
      const queued = results
        .filter((result) => result.status === 'fulfilled')
        .reduce((sum, result) => sum + Number(result.value?.eligibleCount || 0), 0);
      const failed = results.filter((result) => result.status === 'rejected').length;
      setSelected(new Set());
      setPreviewDialog(null);
      notify({
        title: `Reminders queued: ${queued}`,
        description: failed ? `${failed} reminder request failed.` : undefined,
      });
    } catch (e) {
      notify({ title: 'Dispatch failed', description: String(e?.message || e) });
    } finally {
      setSending(false);
    }
  };

  const totalUpcomingAppointments = useMemo(() => {
    const now = new Date();
    return (appointments || []).filter((appointment) => {
      const when = validDate(readAppointmentStart(appointment));
      return when && when >= now;
    }).length;
  }, [appointments]);
  const loadError = appointmentsError || patientsError;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
      <Card className="lg:col-span-2">
        <CardHeader>
          <CardTitle>Appointments</CardTitle>
        </CardHeader>
        <CardContent>
          {loadError && (
            <div className="mb-4 rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">
              Failed to load appointments or patients.
            </div>
          )}
          <div className="mb-3 flex flex-wrap items-center gap-2">
            {[
              ['upcoming', 'Upcoming'],
              ['today', 'Today'],
              ['next7', 'Next 7 days'],
              ['custom', 'Custom'],
            ].map(([value, label]) => (
              <button
                key={value}
                type="button"
                onClick={() => applyRange(value)}
                className={`rounded-md border px-3 py-1.5 text-sm ${rangeMode === value ? 'border-sky-700 bg-sky-700 text-white' : 'border-app-border bg-white text-slate-700 hover:bg-app-bg'}`}
              >
                {label}
              </button>
            ))}
            <select className="h-9 rounded-md border border-app-border bg-app-surface px-3 text-sm" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
              <option value="all">All statuses</option>
              {statusOptions.map((status) => <option key={status.id} value={status.id}>{status.name}</option>)}
            </select>
            <div className="ml-auto text-sm text-app-muted">{rows.length} shown of {totalUpcomingAppointments} upcoming</div>
          </div>
          {rangeMode !== 'upcoming' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4">
              <div>
                <div className="text-xs text-app-muted mb-1">Start ({clinicDateTime.timeZone.shortLabel})</div>
                <Input type="datetime-local" value={start} onChange={(e) => { setRangeMode('custom'); setStart(e.target.value); }} />
              </div>
              <div>
                <div className="text-xs text-app-muted mb-1">End ({clinicDateTime.timeZone.shortLabel})</div>
                <Input type="datetime-local" value={end} onChange={(e) => { setRangeMode('custom'); setEnd(e.target.value); }} />
              </div>
            </div>
          )}
          <RecipientSelector
            rows={rows}
            selectedIds={selected}
            setSelectedIds={setSelected}
            onSelectAll={onSelectAll}
            onClearAll={onClearAll}
            loading={!appointments || !patients || loadingRows}
            emptyMessage="No upcoming appointments match the current filters."
          />
          <div className="mt-4 flex items-center justify-end gap-2">
            <Button onClick={preview} disabled={selected.size === 0 || previewing}>
              {previewing ? 'Previewing...' : 'Preview & Send'}
            </Button>
          </div>
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>Reminder Summary</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-2 gap-3 text-sm">
            <div className="rounded-md border border-app-border p-3">
              <div className="text-xs text-app-muted">Appointments</div>
              <div className="mt-1 text-xl font-semibold">{rows.length}</div>
            </div>
            <div className="rounded-md border border-app-border p-3">
              <div className="text-xs text-app-muted">Selected</div>
              <div className="mt-1 text-xl font-semibold">{selected.size}</div>
            </div>
            <div className="rounded-md border border-app-border p-3">
              <div className="text-xs text-app-muted">With email</div>
              <div className="mt-1 text-xl font-semibold">{rows.filter(r => r.email).length}</div>
            </div>
            <div className="rounded-md border border-app-border p-3">
              <div className="text-xs text-app-muted">Missing contact</div>
              <div className="mt-1 text-xl font-semibold">{rows.filter(r => !r.personId).length}</div>
            </div>
          </div>
        </CardContent>
      </Card>
      <EmailPreviewConfirmDialog
        open={Boolean(previewDialog)}
        title={`Reminder Email Preview${previewDialog?.rows?.length > 1 ? ` - ${previewDialog.rows.length} selected` : ''}`}
        result={previewDialog?.result}
        confirming={sending}
        confirmLabel="OK, Send Reminders"
        onClose={() => setPreviewDialog(null)}
        onConfirm={send}
      />
    </div>
  );
}

function CampaignTab({ onLaunched }) {
  const { notify } = useToast();
  const clinicDateTime = useClinicDateTime();
  const { data: roles } = useSWR('roles-all', () => api.lookup.roles.getAll());
  const { data: specialties } = useSWR('specialties-all', () => api.lookup.specialties.getAll());

  const [audience, setAudience] = useState('Patient');
  const [topicCode, setTopicCode] = useState('');
  const [filters, setFilters] = useState({ hasEmail: true });
  const [previewRes, setPreviewRes] = useState(null);
  const [campaignName, setCampaignName] = useState('New Campaign');
  const [scheduledAt, setScheduledAt] = useState('');
  const [payloadText, setPayloadText] = useState('{\n  "promoDetails": "Complimentary whitening consultation with your next cleaning package."\n}');
  const [launching, setLaunching] = useState(false);

  useEffect(() => {
    setPreviewRes(null);
  }, [audience, topicCode, filters, payloadText]);

  const doPreview = async () => {
    try {
      if (!topicCode) {
        notify({ title: 'Choose a topic first' });
        return;
      }
      const payload = parsePayloadText(payloadText);
      const res = await api.campaigns.preview({
        audienceType: audience,
        channel: 'Email',
        topicCode,
        filters,
        payload,
      });
      setPreviewRes(res);
    } catch (e) {
      setPreviewRes(null);
      notify({ title: 'Preview failed', description: String(e?.message || e) });
    }
  };

  const createAndLaunch = async () => {
    setLaunching(true);
    try {
      const unresolved = previewRes?.emailPreview?.unresolvedPlaceholders || [];
      if (!previewRes) {
        notify({ title: 'Preview required', description: 'Preview the campaign before launching it.' });
        return;
      }
      if (unresolved.length > 0) {
        notify({ title: 'Merge data missing', description: unresolved.join(', ') });
        return;
      }
      const payload = parsePayloadText(payloadText);
      const created = await api.campaigns.create({
        name: campaignName,
        audienceType: audience,
        topicCode,
        channel: 'Email',
        filters,
        payload,
        scheduledAt: scheduledAt ? clinicDateTime.fromDateTimeInputToUtcIso(scheduledAt) : null,
        initiatedBy: 'portal',
      });
      const res = await api.campaigns.launch(created.campaignId || created.id);
      notify({ title: `Campaign launched: ${res.eligibleCount || 0} eligible`, description: res.exclusions ? JSON.stringify(res.exclusions) : undefined });
      onLaunched?.();
    } catch (e) {
      notify({ title: 'Launch failed', description: String(e?.message || e) });
    } finally {
      setLaunching(false);
    }
  };

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle>Audience & Topic</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <div className="text-xs text-app-muted mb-1">Audience</div>
              <select className="w-full rounded-md border border-app-border bg-app-surface px-3 py-2 text-sm" value={audience} onChange={(e) => setAudience(e.target.value)}>
                <option value="Patient">Patient</option>
                <option value="Staff">Staff</option>
              </select>
            </div>
            <div className="md:col-span-2">
              <div className="text-xs text-app-muted mb-1">Topic</div>
              <TopicSelector value={topicCode} onChange={setTopicCode} filterAudience={audience} />
            </div>
          </div>
          <AudienceFilterForm audienceType={audience} filters={filters} setFilters={setFilters} roles={roles || []} specialties={specialties || []} />
          <div>
            <div className="text-xs text-app-muted mb-1">Merge Data (JSON)</div>
            <textarea
              className="min-h-28 w-full rounded-md border border-app-border bg-app-surface px-3 py-2 font-mono text-sm"
              value={payloadText}
              onChange={(e) => setPayloadText(e.target.value)}
            />
          </div>
          <div className="text-right">
            <Button variant="outline" onClick={doPreview}>Preview</Button>
          </div>
        </CardContent>
      </Card>

      {previewRes && (
        <CampaignPreviewCard result={previewRes} />
      )}

      <Card>
        <CardHeader>
          <CardTitle>Review & Launch</CardTitle>
        </CardHeader>
        <CardContent className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="md:col-span-2">
            <div className="text-xs text-app-muted mb-1">Campaign Name</div>
            <Input value={campaignName} onChange={(e) => setCampaignName(e.target.value)} />
          </div>
          <div>
            <div className="text-xs text-app-muted mb-1">Schedule ({clinicDateTime.timeZone.shortLabel})</div>
            <Input type="datetime-local" value={scheduledAt} onChange={(e) => setScheduledAt(e.target.value)} />
            {scheduledAt && (
              <div className="mt-1 text-xs text-app-muted">
                {clinicDateTime.formatDateTime(clinicDateTime.fromDateTimeInputToUtcIso(scheduledAt))}
              </div>
            )}
          </div>
          <div className="md:col-span-3 text-right">
            <Button
              onClick={createAndLaunch}
              disabled={!campaignName || !topicCode || launching || !previewRes || (previewRes.emailPreview?.unresolvedPlaceholders || []).length > 0}
            >
              OK, Create & Launch
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

function QuickSendTab() {
  const { notify } = useToast();
  const { data: patients } = useSWR('patients-all', () => http.get('/Patient'));
  const { data: staff } = useSWR('staff-all', () => http.get('/Staff'));
  const [audience, setAudience] = useState('Patient');
  const [personId, setPersonId] = useState('');
  const [topicCode, setTopicCode] = useState('');
  const [payloadText, setPayloadText] = useState('');
  const [previewing, setPreviewing] = useState(false);
  const [sending, setSending] = useState(false);
  const [previewDialog, setPreviewDialog] = useState(null);

  const options = useMemo(() => {
    const src = audience === 'Patient' ? (patients || []) : (staff || []);
    return src.map(x => {
      const person = (x.person || {});
      const name = `${person.first_name || person.firstName || ''} ${person.last_name || person.lastName || ''}`.trim();
      return { value: person.id, label: `${name || '(no name)'} — ${person.email || 'no email'}` };
    });
  }, [patients, staff, audience]);

  const buildRequest = () => ({
    topicCode,
    channel: 'Email',
    personIds: [personId],
    payload: parsePayloadText(payloadText),
    initiatedBy: 'portal',
  });

  const preview = async () => {
    setPreviewing(true);
    try {
      const request = buildRequest();
      const res = await api.notifications.preview(request);
      setPreviewDialog({ result: res, request });
    } catch (e) {
      notify({ title: 'Preview failed', description: String(e?.message || e) });
    } finally {
      setPreviewing(false);
    }
  };

  const send = async () => {
    setSending(true);
    try {
      const res = await api.notifications.dispatch(previewDialog.request);
      notify({ title: `Queued: ${res.eligibleCount || 0} eligible`, description: res.exclusions ? JSON.stringify(res.exclusions) : undefined });
      setPreviewDialog(null);
    } catch (e) {
      notify({ title: 'Send failed', description: String(e?.message || e) });
    } finally {
      setSending(false);
    }
  };

  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle>One-off Email</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <div className="text-xs text-app-muted mb-1">Audience</div>
              <select className="w-full rounded-md border border-app-border bg-app-surface px-3 py-2 text-sm" value={audience} onChange={(e) => { setAudience(e.target.value); setPersonId(''); setPreviewDialog(null); }}>
                <option value="Patient">Patient</option>
                <option value="Staff">Staff</option>
              </select>
            </div>
            <div className="md:col-span-2">
              <div className="text-xs text-app-muted mb-1">Recipient</div>
              <select className="w-full rounded-md border border-app-border bg-app-surface px-3 py-2 text-sm" value={personId} onChange={(e) => { setPersonId(e.target.value); setPreviewDialog(null); }}>
                <option value="">Select recipient...</option>
                {options.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
              </select>
            </div>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="md:col-span-2">
              <div className="text-xs text-app-muted mb-1">Topic</div>
              <TopicSelector value={topicCode} onChange={(value) => { setTopicCode(value); setPreviewDialog(null); }} />
            </div>
            <div>
              <div className="text-xs text-app-muted mb-1">Payload (JSON)</div>
              <textarea className="min-h-28 w-full rounded-md border border-app-border bg-app-surface px-3 py-2 text-sm" placeholder='{"key":"value"}' value={payloadText} onChange={(e) => { setPayloadText(e.target.value); setPreviewDialog(null); }} />
            </div>
          </div>
          <div className="text-right">
            <Button onClick={preview} disabled={!personId || !topicCode || previewing}>
              {previewing ? 'Previewing...' : 'Preview & Send'}
            </Button>
          </div>
        </CardContent>
      </Card>
      <EmailPreviewConfirmDialog
        open={Boolean(previewDialog)}
        title="One-off Email Preview"
        result={previewDialog?.result}
        confirming={sending}
        confirmLabel="OK, Send Email"
        onClose={() => setPreviewDialog(null)}
        onConfirm={send}
      />
    </>
  );
}

function statProgress(stats = {}) {
  const total = Number(stats.totalToSend ?? stats.eligible ?? 0);
  const sent = Number(stats.successfullySent ?? 0);
  const processed = Number(stats.processed ?? sent + Number(stats.failed ?? 0));
  const percent = Number(stats.progressPercent ?? (total ? (processed * 100) / total : 0));
  return {
    total,
    sent,
    processed,
    percent: Math.min(100, Math.max(0, Number.isFinite(percent) ? percent : 0)),
  };
}

function statusClass(status) {
  const text = String(status || '').toLowerCase();
  if (/complete/.test(text)) return 'text-teal-700';
  if (/partial|running|scheduled/.test(text)) return 'text-amber-700';
  if (/fail|cancel/.test(text)) return 'text-rose-700';
  return 'text-slate-700';
}

function HistoryTab() {
  const clinicDateTime = useClinicDateTime();
  const { data: list, error } = useSWR('campaigns-list', () => api.campaigns.list().catch(() => []), {
    refreshInterval: 4000,
  });
  const [expanded, setExpanded] = useState(null);
  const { data: stats } = useSWR(expanded ? `campaign-stats-${expanded}` : null, () => api.campaigns.stats(expanded), {
    refreshInterval: 2500,
  });

  if (error) return <div className="text-red-600">Failed to load history.</div>;

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle>Campaigns</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="rounded-md border border-app-border overflow-hidden">
            <div className="grid grid-cols-7 gap-2 px-3 py-2 bg-app-bg border-b border-app-border text-sm">
              <div>Name</div>
              <div>Status</div>
              <div>Progress</div>
              <div>Topic</div>
              <div>Channel</div>
              <div>Created</div>
              <div></div>
            </div>
            <div>
              {(list || []).map(c => {
                const statsForRow = c.stats || {};
                const progress = statProgress(statsForRow);
                return (
                  <div key={c.id} className="grid grid-cols-7 gap-2 px-3 py-2 border-b border-app-border text-sm items-center">
                    <div className="font-medium truncate">{c.name}</div>
                    <div className={statusClass(c.status)}>{c.status}</div>
                    <div>
                      <div className="mb-1 text-xs text-app-muted">{progress.sent} of {progress.total}</div>
                      <div className="h-1.5 overflow-hidden rounded-full bg-app-bg">
                        <div className="h-full rounded-full bg-teal-600" style={{ width: `${progress.percent}%` }} />
                      </div>
                    </div>
                    <div className="truncate">{c.topicCode || c.topic_code}</div>
                    <div>{c.channel}</div>
                    <div>{clinicDateTime.formatDateTime(c.createdAt || c.created_at)}</div>
                    <div className="text-right">
                      <Button size="sm" variant="outline" onClick={() => setExpanded(expanded === c.id ? null : c.id)}>{expanded === c.id ? 'Hide' : 'View'}</Button>
                    </div>
                  </div>
                );
              })}
              {(!list || list.length === 0) && (
                <div className="px-3 py-6 text-center text-sm text-app-muted">No campaigns yet.</div>
              )}
            </div>
          </div>
        </CardContent>
      </Card>

      {expanded && stats && (
        <DeliveryStatsCard stats={stats} />
      )}
    </div>
  );
}
