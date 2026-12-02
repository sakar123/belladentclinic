'use client';

import useSWR, { mutate as swrMutate } from 'swr';
import { api } from '@/lib/api';
import Button from '@/components/ui/button';
import { useRouter, useParams } from 'next/navigation';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { CalendarDays, Clock, User, UserCog, StickyNote, Plus } from 'lucide-react';
import { StatusPill } from '@/components/ui/status-pill';
import Dialog, { DialogBody, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import Input from '@/components/ui/input';
import { useMemo, useState, useEffect } from 'react';
import Empty from '@/components/ui/empty';
import { useToast } from '@/components/ui/toast';
import ClinicalOdontogram from '@/components/odontogram/clinical-odontogram';
import { getAdultToothName, getPrimaryToothName } from '@/components/dental/tooth-data';
import {
  getToothRawNumber,
  inferPermanentNumberingSystem,
  normalizeToChartTooth,
} from '@/components/dental/tooth-numbering';
import { backendToAdvancedToothNumber } from '@/lib/odontogram/tooth-map';
import AddTreatment from '@/components/treatments/add-treatment';
import { useClinicDateTime } from '@/contexts/ClinicSettingsContext';

export default function AppointmentDetailsPage() {
  const router = useRouter();
  const params = useParams();
  const { id } = params;
  const { notify } = useToast();
  const clinicDateTime = useClinicDateTime();

  const { data: appointment, error } = useSWR(id ? `appointments/${id}` : null, () => api.appointment.getById(id));
  const { data: allAppointments } = useSWR('appts-all', () => api.appointment.getAll());
  const { data: services } = useSWR('services', () => api.service.getAll());
  const { data: staff } = useSWR('staff', () => api.staff.getAll());
  const { data: patients } = useSWR('patients', () => api.patient.getAll());
  const { data: statuses } = useSWR('appt-status', () => api.lookup.appointmentStatus.getAll());
  const { data: allTeeth } = useSWR('teeth', () => api.teeth.getAll());
  const { data: toothStatuses } = useSWR('tooth-status', () => api.lookup.toothStatus.getAll());
  const { data: apptTreatments, mutate: mutateApptTreatments } = useSWR('appt-treatments', () => api.treatments.getAll());
  const { data: docTypes } = useSWR('doc-types', () => api.lookup.documentTypes.getAll());
  const { data: documents, mutate: mutateDocs } = useSWR('docs', () => api.document.getAll());

  // UI state (must be declared before any early returns to keep hook order stable)
  // Add treatment drawer
  const [openAdd, setOpenAdd] = useState(false);
  // Inline tooth selection (for the summary/inline selector below)
  const [selectedToothInline, setSelectedToothInline] = useState({ mode: 'adult', tooth: null });
  // Reschedule dialog
  const [openReschedule, setOpenReschedule] = useState(false);
  const [newStaffId, setNewStaffId] = useState('');
  const [newStatusId, setNewStatusId] = useState('');
  const [newStartISO, setNewStartISO] = useState('');
  const [newDuration, setNewDuration] = useState(30);
  // Notes editor (must be declared before early returns to keep hook order stable)
  const [notesDraft, setNotesDraft] = useState('');
  useEffect(() => {
    // Keep local notes in sync even while loading
    if (appointment && typeof appointment.notes !== 'undefined') {
      setNotesDraft(appointment.notes || '');
    }
  }, [appointment]);

  useEffect(() => {
    if (!appointment) return;
    setNewStaffId(appointment.staff?.id || appointment.staff_id || '');
    setNewStatusId(appointment.status?.id || appointment.status_id || '');
    setNewStartISO(clinicDateTime.toDateTimeInputValue(appointment.appointment_start_time));
    setNewDuration(appointment.duration_minutes || 30);
  }, [appointment, clinicDateTime]);

  const handleCancel = async () => {
    const hasTreatments = (apptTreatments || []).some(t => t.appointment_id === appointment.id);
    if (hasTreatments) {
      notify({ title: 'Cannot cancel', description: 'This appointment has treatments. Complete it instead.' });
      return;
    }
    const proceed = confirm('Cancel this appointment? (This will mark it as Cancelled)');
    if (!proceed) return;
    // Prefer status change over deletion to preserve treatments/docs links
    const cancel = (statuses || []).find(s => (s.name || '').toLowerCase() === 'cancelled' || (s.name || '').toLowerCase() === 'canceled');
    if (cancel) {
      await api.appointment.update(id, {
        appointment_start_time: appointment.appointment_start_time,
        duration_minutes: appointment.duration_minutes,
        staff_id: appointment.staff?.id || appointment.staff_id,
        status_id: cancel.id,
        notes: appointment.notes,
        reason_for_visit: appointment.reason_for_visit,
        patient_id: appointment.patient?.id || appointment.patient_id,
      });
      notify({ title: 'Appointment marked as Cancelled' });
      router.push('/appointments');
      return;
    }
    // Fallback: try delete, but handle 409 by showing message
    try {
      await api.appointment.delete(id);
      notify({ title: 'Appointment deleted' });
      router.push('/appointments');
    } catch (e) {
      notify({ title: 'Cannot delete appointment', description: 'This appointment has related records. Please remove treatments/documents first or set status to Cancelled.' });
    }
  };

  if (error) return <div className="text-red-600">Failed to load appointment details.</div>;
  if (!appointment) return <div>Loading...</div>;

  const p = appointment.patient?.person || patients?.find(x => x.id === (appointment.patient?.id || appointment.patient_id))?.person || {};
  const s = appointment.staff?.person || staff?.find(x => x.id === (appointment.staff?.id || appointment.staff_id))?.person || {};


  // tooth selection helpers (for inline chart below)
  const patientId = appointment.patient?.id || appointment.patient_id;
  // (legacy add-treatment modal state removed)

  // (legacy addTreatment modal removed in favor of TreatmentDrawer)

  const sid = appointment.status_id || appointment.status?.id;
  const statusName = (statuses || []).find(st => st.id === sid)?.name || appointment.status?.name || '—';

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Appointment</h1>
          <div className="text-sm text-app-muted">ID: {appointment.id}</div>
          <div className="mt-1 flex items-center gap-2 text-sm">
            <button className="rounded px-1 hover:bg-app-bg" title="Change status" onClick={() => setOpenReschedule(true)}>
              <StatusPill text={statusName} />
            </button>
            <span className="text-app-muted">Patient:</span> <span className="font-medium">{`${p.first_name || ''} ${p.last_name || ''}`.trim() || '—'}</span>
            <span className="text-app-muted">Staff:</span> <span className="font-medium">{`${s.first_name || ''} ${s.last_name || ''}`.trim() || '—'}</span>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Button onClick={() => setOpenReschedule(true)}>Reschedule</Button>
          <Button variant="secondary" onClick={() => setOpenAdd(true)}><Plus size={16} /> Add Treatment</Button>
          <Button onClick={async () => {
            const inProg = (statuses || []).find(s => (s.name || '').toLowerCase().includes('in progress'));
            if (!inProg) return;
            await api.appointment.update(id, {
              appointment_start_time: appointment.appointment_start_time,
              duration_minutes: appointment.duration_minutes,
              staff_id: appointment.staff?.id || appointment.staff_id,
              status_id: inProg.id,
              notes: appointment.notes,
              reason_for_visit: appointment.reason_for_visit,
              patient_id: appointment.patient?.id || appointment.patient_id,
            });
            notify({ title: 'Appointment started' });
          }}>Begin Treatment</Button>
          <Button
            variant="outline"
            disabled={!((apptTreatments||[]).some(t => t.appointment_id === appointment.id))}
            onClick={async () => {
              const completed = (statuses || []).find(s => (s.name || '').toLowerCase() === 'completed');
              if (!completed) return;
              await api.appointment.update(id, {
                appointment_start_time: appointment.appointment_start_time,
                duration_minutes: appointment.duration_minutes,
                staff_id: appointment.staff?.id || appointment.staff_id,
                status_id: completed.id,
                notes: appointment.notes,
                reason_for_visit: appointment.reason_for_visit,
                patient_id: appointment.patient?.id || appointment.patient_id,
              });
              notify({ title: 'Appointment completed' });
            }}
          >Complete</Button>
          <Button
            variant="destructive"
            disabled={(apptTreatments||[]).some(t => t.appointment_id === appointment.id)}
            title={(apptTreatments||[]).some(t => t.appointment_id === appointment.id) ? 'Cannot cancel appointments with treatments' : undefined}
            onClick={handleCancel}
          >Cancel</Button>
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Overview</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-2 text-sm">
              <div className="flex items-center gap-2"><User size={16} className="text-app-muted" /> Patient: <span className="font-medium">{`${p.first_name || ''} ${p.last_name || ''}`.trim()}</span></div>
              <div className="flex items-center gap-2"><UserCog size={16} className="text-app-muted" /> Staff: <span className="font-medium">{`${s.first_name || ''} ${s.last_name || ''}`.trim()}</span></div>
              <div className="flex items-center gap-2"><CalendarDays size={16} className="text-app-muted" /> Date: <span className="font-medium">{clinicDateTime.formatDate(appointment.appointment_start_time)}</span></div>
              <div className="flex items-center gap-2"><Clock size={16} className="text-app-muted" /> Time: <span className="font-medium">{clinicDateTime.formatTime(appointment.appointment_start_time, { timeZoneName: 'short' })}</span></div>
            </div>
            <div className="space-y-2 text-sm">
              <div>Status: <StatusPill text={statusName} /></div>
              <div className="flex items-start gap-2"><StickyNote size={16} className="text-app-muted mt-0.5" /> Reason: <span className="font-medium">{appointment.reason_for_visit || '—'}</span></div>
              <div className="flex items-start gap-2"><StickyNote size={16} className="text-app-muted mt-0.5" /> Notes: <span className="font-medium break-words">{appointment.notes || '—'}</span></div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Quick Notes (appointment notes) */}
      <Card>
        <CardHeader>
          <CardTitle>Notes</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="space-y-2">
            <textarea
              className="w-full min-h-28 rounded-md border border-app-border bg-app-surface px-3 py-2 text-sm"
              placeholder="Add visit notes that will be saved on this appointment"
              value={notesDraft}
              onChange={(e) => setNotesDraft(e.target.value)}
            />
            <div className="flex items-center gap-2">
              <Button
                size="sm"
                onClick={async () => {
                  await api.appointment.update(id, {
                    appointment_start_time: appointment.appointment_start_time,
                    duration_minutes: appointment.duration_minutes,
                    staff_id: appointment.staff?.id || appointment.staff_id,
                    status_id: appointment.status?.id || appointment.status_id,
                    notes: notesDraft,
                    reason_for_visit: appointment.reason_for_visit,
                    patient_id: appointment.patient?.id || appointment.patient_id,
                  });
                  notify({ title: 'Notes saved' });
                  swrMutate(`appointments/${id}`);
                }}
                disabled={(notesDraft || '') === (appointment.notes || '')}
              >
                Save Notes
              </Button>
              {(notesDraft || '') !== (appointment.notes || '') && (
                <Button size="sm" variant="outline" onClick={() => setNotesDraft(appointment.notes || '')}>Discard</Button>
              )}
            </div>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Visit Summary</CardTitle>
        </CardHeader>
        <CardContent>
          <VisitSummary appointment={appointment} allTeeth={allTeeth || []} />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Photos & Files</CardTitle>
        </CardHeader>
        <CardContent>
          <AppointmentFiles appointment={appointment} docTypes={docTypes||[]} documents={documents||[]} allTeeth={allTeeth||[]} onUploaded={() => mutateDocs()} />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Treatments for this appointment</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="mb-4">
            <div className="text-xs text-app-muted mb-1">Select tooth</div>
            <div className="rounded border border-app-border p-2">
              {!openAdd ? (
                <ClinicalOdontogram
                  patientId={appointment.patient?.id || appointment.patient_id}
                  appointmentId={appointment.id}
                  staffId={appointment.staff?.id || appointment.staff_id}
                  mode="appointment"
                  selectionMode="single"
                  selectedTeeth={selectedToothInline.tooth ? [Number(selectedToothInline.tooth)] : []}
                  onSelectionChange={(next) => setSelectedToothInline(prev => ({ ...prev, tooth: (next || [])[0] }))}
                  compact
                  title="Appointment odontogram"
                  onSaved={() => {
                    mutateApptTreatments();
                    swrMutate('treatments');
                    swrMutate('teeth');
                  }}
                />
              ) : (
                <div className="rounded border border-dashed border-app-border bg-app-bg p-4 text-sm text-app-muted">
                  The treatment drawer is using the odontogram picker.
                </div>
              )}
            </div>
            {selectedToothInline.tooth && (
              <div className="mt-2 text-xs">Selected: Tooth #{selectedToothInline.tooth}</div>
            )}
          </div>
          <ServicesForAppointment appointment={appointment} selectedTooth={selectedToothInline} allTeeth={allTeeth || []} toothStatuses={toothStatuses || []} appointmentsList={allAppointments || []} />
        </CardContent>
      </Card>

      {/* Treatment Drawer (replaces old Add Treatment modal) */}
      <AddTreatment
        open={openAdd}
        onClose={() => setOpenAdd(false)}
        appointmentId={appointment.id}
        patientId={patientId}
        staffId={appointment.staff?.id || appointment.staff_id}
        appointmentNotes={appointment.notes || ''}
        services={services || []}
        onSaved={async (created = []) => {
          await Promise.allSettled([
            mutateApptTreatments(),
            swrMutate('treatments'),
          ]);
          if ((created || []).length > 0) {
            const inprog = (statuses || []).find(s => (s.name || '').toLowerCase() === 'in progress' || (s.name || '').toLowerCase() === 'in-progress' || (s.name || '').toLowerCase() === 'inprogress');
            if (inprog) {
              try {
                await api.appointment.update(id, {
                  appointment_start_time: appointment.appointment_start_time,
                  duration_minutes: appointment.duration_minutes,
                  staff_id: appointment.staff?.id || appointment.staff_id,
                  status_id: inprog.id,
                  notes: appointment.notes,
                  reason_for_visit: appointment.reason_for_visit,
                  patient_id: patientId,
                });
              } catch {}
            }
            notify({ title: `Added ${created.length} treatment${created.length === 1 ? '' : 's'}` });
          }
        }}
      />

      {/* Reschedule Dialog */}
      <Dialog open={openReschedule} onClose={() => setOpenReschedule(false)}>
        <DialogHeader><DialogTitle>Reschedule Appointment</DialogTitle></DialogHeader>
        <DialogBody>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <div className="text-xs text-app-muted mb-1">Start ({clinicDateTime.timeZone.shortLabel})</div>
              <Input type="datetime-local" value={newStartISO} onChange={(e) => setNewStartISO(e.target.value)} />
              {newStartISO && (
                <div className="mt-1 text-xs text-app-muted">
                  {clinicDateTime.formatDateTime(clinicDateTime.fromDateTimeInputToUtcIso(newStartISO))}
                </div>
              )}
            </div>
            <div>
              <div className="text-xs text-app-muted mb-1">Duration (min)</div>
              <Input type="number" min="5" step="5" value={newDuration} onChange={(e) => setNewDuration(e.target.value)} />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3 mt-3">
            <div>
              <div className="text-xs text-app-muted mb-1">Staff</div>
              <select className="h-10 w-full rounded-md border border-app-border bg-app-surface px-3 text-sm" value={newStaffId} onChange={(e) => setNewStaffId(e.target.value)}>
                <option value="">Unchanged</option>
                {(staff || []).map(st => (<option key={st.id} value={st.id}>{st.person.first_name} {st.person.last_name}</option>))}
              </select>
            </div>
            <div>
              <div className="text-xs text-app-muted mb-1">Status</div>
              <select className="h-10 w-full rounded-md border border-app-border bg-app-surface px-3 text-sm" value={newStatusId} onChange={(e) => setNewStatusId(e.target.value)}>
                <option value="">Unchanged</option>
                {(statuses || []).map(st => (<option key={st.id} value={st.id}>{st.name}</option>))}
              </select>
            </div>
          </div>
        </DialogBody>
        <DialogFooter>
          <Button variant="outline" onClick={() => setOpenReschedule(false)}>Cancel</Button>
          <Button onClick={async () => {
            await api.appointment.update(id, {
              appointment_start_time: newStartISO ? clinicDateTime.fromDateTimeInputToUtcIso(newStartISO) : appointment.appointment_start_time,
              duration_minutes: Number(newDuration || appointment.duration_minutes),
              staff_id: newStaffId || appointment.staff?.id || appointment.staff_id,
              status_id: newStatusId || appointment.status?.id || appointment.status_id,
              notes: appointment.notes,
              reason_for_visit: appointment.reason_for_visit,
              patient_id: appointment.patient?.id || appointment.patient_id,
            });
            setOpenReschedule(false);
            notify({ title: 'Appointment rescheduled' });
          }}>Save</Button>
        </DialogFooter>
      </Dialog>
    </div>
  );
}

function formatChartToothNumber(chartNumber) {
  return Number(chartNumber);
}

function formatRawToothNumber(rawNumber, numberingSystem) {
  return normalizeToChartTooth(rawNumber, numberingSystem)?.displayNumber ?? Number(rawNumber);
}

function formatRawToothName(rawNumber, numberingSystem) {
  const normalized = normalizeToChartTooth(rawNumber, numberingSystem);
  if (!normalized) return `Tooth ${rawNumber}`;
  return normalized.kind === 'primary'
    ? getPrimaryToothName(normalized.chartNumber)
    : getAdultToothName(normalized.chartNumber);
}

function VisitSummary({ appointment, allTeeth }) {
  const clinicDateTime = useClinicDateTime();
  const { data: treatments } = useSWR('treatments', () => api.treatments.getAll());
  const { data: services } = useSWR('services', () => api.service.getAll());
  const { data: staff } = useSWR('staff-mini', () => api.staff.getAll());
  const { data: patients } = useSWR('patients-mini', () => api.patient.getAll());
  if (!treatments || !services) return <div>Loading…</div>;
  const list = (treatments || []).filter(t => t.appointment_id === appointment.id);
  const patientId = appointment.patient?.id || appointment.patient_id;
  const patientTeeth = (allTeeth || []).filter(t => t.patient_id === patientId);
  const numberingSystem = inferPermanentNumberingSystem(patientTeeth.map(getToothRawNumber));
  const p = appointment.patient?.person || (patients||[]).find(x => x.id === (appointment.patient?.id || appointment.patient_id))?.person || {};
  const s = appointment.staff?.person || (staff||[]).find(x => x.id === (appointment.staff?.id || appointment.staff_id))?.person || {};
  const when = appointment.appointment_start_time || null;
  const rows = list.map(t => {
    const svc = (services||[]).find(sv => sv.id === t.service_id);
    const nums = Array.isArray(t.tooth_numbers) ? t.tooth_numbers : (t.tooth_number ? [t.tooth_number] : []);
    let toothLabel = '';
    if ((t.treatment_scope || '').toLowerCase() === 'fullmouth') {
      toothLabel = 'Full mouth';
    } else if (nums.length > 1) {
      toothLabel = nums.map((n) => `#${formatRawToothNumber(n, numberingSystem)}`).join(', ');
    } else if (nums.length === 1) {
      toothLabel = formatRawToothName(nums[0], numberingSystem);
    } else if ((t.treatment_scope || '').toLowerCase() === 'nontooth') {
      toothLabel = '—';
    }
    return {
      id: t.id,
      service: svc?.name || 'Service',
      cost: Number(svc?.cost || 0),
      toothNumber: nums.length === 1 ? nums[0] : undefined,
      toothName: toothLabel,
      notes: t.notes || ''
    };
  });
  const total = rows.reduce((s, r) => s + r.cost, 0);
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-3 text-sm">
        <div>
          <div className="text-xs text-app-muted">Patient</div>
          <div className="font-medium">{`${p.first_name || ''} ${p.last_name || ''}`.trim() || '—'}</div>
        </div>
        <div className="text-right">
          <div className="text-xs text-app-muted">Staff</div>
          <div className="font-medium">{`${s.first_name || ''} ${s.last_name || ''}`.trim() || '—'}</div>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3 text-sm">
        <div>
          <div className="text-xs text-app-muted">Date</div>
          <div className="font-medium">{when ? clinicDateTime.formatDate(when) : '—'}</div>
        </div>
        <div className="text-right">
          <div className="text-xs text-app-muted">Time</div>
          <div className="font-medium">{when ? clinicDateTime.formatTime(when, { timeZoneName: 'short' }) : '—'}</div>
        </div>
      </div>
      <div className="rounded border border-app-border overflow-hidden">
        <div className="grid grid-cols-12 text-xs font-medium bg-app-bg border-b border-app-border">
          <div className="col-span-6 p-2">Service</div>
          <div className="col-span-4 p-2">Tooth</div>
          <div className="col-span-2 p-2 text-right">Cost (Rs)</div>
        </div>
        {rows.length === 0 && (
          <div className="p-3 text-sm text-app-muted">No treatments recorded for this visit.</div>
        )}
        {rows.map(r => (
          <div key={r.id} className="grid grid-cols-12 text-sm border-b border-app-border last:border-b-0">
            <div className="col-span-6 p-2 truncate">{r.service}{r.notes ? <span className="text-app-muted"> · {r.notes}</span> : null}</div>
            <div className="col-span-4 p-2 truncate">{r.toothName || (r.toothNumber ? `Tooth ${r.toothNumber}` : '—')}</div>
            <div className="col-span-2 p-2 text-right">{r.cost.toLocaleString()}</div>
          </div>
        ))}
        {rows.length > 0 && (
          <div className="grid grid-cols-12 text-sm bg-app-bg">
            <div className="col-span-8 p-2"></div>
            <div className="col-span-2 p-2 font-medium text-right">Total</div>
            <div className="col-span-2 p-2 font-semibold text-right">{total.toLocaleString()}</div>
          </div>
        )}
      </div>
      <div className="flex items-center justify-between">
        <div className="text-xs text-app-muted">Prepared by BellaDent</div>
        <div className="flex items-center gap-2">
          <Button variant="outline" onClick={() => window.print()}>Print</Button>
        </div>
      </div>
    </div>
  );
}

function ServicesForAppointment({ appointment, selectedTooth, allTeeth, toothStatuses, appointmentsList }) {
  const router = useRouter();
  const clinicDateTime = useClinicDateTime();
  const patientId = appointment.patient?.id || appointment.patient_id;
  const { data: services } = useSWR('services', () => api.service.getAll());
  const { data: treatments, mutate } = useSWR('treatments', () => api.treatments.getAll());
  const { data: patientBills, mutate: mutatePatientBills } = useSWR(
    patientId ? `patient-billing-details-${patientId}` : null,
    async () => {
      const summaries = await api.billing.getAll({ patientId });
      return Promise.all((summaries || []).map(async (billing) => {
        if (!billing?.id) return billing;
        try {
          return await api.billing.getById(billing.id);
        } catch {
          return billing;
        }
      }));
    }
  );
  const { notify } = useToast();
  const [selected, setSelected] = useState({});
  const [editing, setEditing] = useState(null);
  const [editServiceId, setEditServiceId] = useState('');
  const [editNotes, setEditNotes] = useState('');
  const [editScope, setEditScope] = useState('NonTooth');
  const [editNumbers, setEditNumbers] = useState([]);
  // Teeth are defined by treatment_scope/tooth_numbers; we keep edit to service + notes here.

  if (!treatments) return <div>Loading…</div>;
  const patientTeeth = (allTeeth || []).filter(t => t.patient_id === patientId);
  const numberingSystem = inferPermanentNumberingSystem(patientTeeth.map(getToothRawNumber));
  const advancedOptions = { primaryUniversal: false };
  const rawToChartNumber = (rawNumber) => backendToAdvancedToothNumber(rawNumber, advancedOptions);
  const chartToBackendToothNumber = (chartNumber) => {
    const existing = patientTeeth.find((tooth) => Number(backendToAdvancedToothNumber(getToothRawNumber(tooth), advancedOptions)) === Number(chartNumber));
    return Number(getToothRawNumber(existing) ?? chartNumber);
  };
  const baseList = (treatments || []).filter(t => t.appointment_id === appointment.id);
  let list = baseList;
  let currentTooth = null;
  if (selectedTooth?.tooth) {
    const nSel = Number(selectedTooth.tooth);
    currentTooth = patientTeeth.find((tooth) => Number(rawToChartNumber(getToothRawNumber(tooth))) === nSel) || null;
    list = baseList.filter(t => {
      const nums = Array.isArray(t.tooth_numbers) ? t.tooth_numbers.map(Number) : (t.tooth_number ? [Number(t.tooth_number)] : []);
      return nums.some((n) => Number(rawToChartNumber(n)) === nSel);
    });
  }
  if (list.length === 0) return <Empty title="No treatments recorded" subtitle="Treatments linked to this appointment will appear here." />;

  const total = list.reduce((sum, t) => sum + Number((services || []).find(s => s.id === t.service_id)?.cost || 0), 0);
  const billDetailsReady = Array.isArray(patientBills);
  const baseTreatmentIds = new Set(baseList.map((treatment) => String(treatment.id)));
  const treatmentBillMap = new Map();
  const detailedBills = patientBills || [];
  detailedBills.forEach((billing) => {
    (billing?.line_items || []).forEach((item) => {
      if (item?.treatment_id) {
        treatmentBillMap.set(String(item.treatment_id), billing);
      }
    });
  });
  const existingAppointmentBills = detailedBills.filter((billing) => (
    (billing?.line_items || []).some((item) => (
      String(item?.appointment_id || '') === String(appointment.id) ||
      (item?.treatment_id && baseTreatmentIds.has(String(item.treatment_id)))
    ))
  ));
  const selectedIds = Object.keys(selected).filter(k => selected[k]);
  const selectedTreatments = selectedIds.length > 0
    ? list.filter((treatment) => selectedIds.includes(String(treatment.id)))
    : [];
  const selectedTreatmentBills = selectedTreatments
    .map((treatment) => treatmentBillMap.get(String(treatment.id)))
    .filter(Boolean);
  const targetBill = existingAppointmentBills[0] || selectedTreatmentBills[0] || null;
  const unbilledSelectedTreatments = selectedTreatments.filter((treatment) => !treatmentBillMap.has(String(treatment.id)));
  const alreadyBilledSelectedCount = selectedTreatments.length - unbilledSelectedTreatments.length;
  const selectedTotal = selectedTreatments.reduce((sum, treatment) => (
    sum + Number((services || []).find(service => service.id === treatment.service_id)?.cost || 0)
  ), 0);
  const billActionLabel = !billDetailsReady
    ? 'Loading bills...'
    : targetBill
      ? unbilledSelectedTreatments.length > 0
        ? 'Add Selected to Bill'
        : 'Open Bill'
      : selectedIds.length > 0
        ? 'Create Bill'
        : 'Select Treatments to Bill';

  const addTreatmentsToBilling = async (billingId, treatmentsToAdd) => {
    for (const treatment of treatmentsToAdd) {
      const svc = (services || []).find(service => service.id === treatment.service_id);
      const unit = Number(svc?.cost || 0);
      const surfaces = String(treatment.surfaces || '').toUpperCase();
      const desc = `${svc?.name || 'Treatment'}${surfaces ? ` (${surfaces})` : ''}`;
      await api.billing.addLineItem(billingId, {
        billing_id: billingId,
        treatment_id: treatment.id,
        service_id: treatment.service_id,
        line_item_type: 'Service',
        description: desc,
        quantity: 1,
        unit_price: unit,
        discount_percentage: 0,
      });
    }
    await api.billing.recalculate(billingId);
  };

  const handleBillingAction = async () => {
    if (!billDetailsReady) return;

    if (selectedTreatments.length === 0) {
      if (targetBill?.id) router.push(`/billing/${targetBill.id}`);
      return;
    }

    if (targetBill?.id) {
      if (unbilledSelectedTreatments.length > 0) {
        await addTreatmentsToBilling(targetBill.id, unbilledSelectedTreatments);
        notify({
          title: 'Bill updated',
          description: `${unbilledSelectedTreatments.length} treatment${unbilledSelectedTreatments.length === 1 ? '' : 's'} added. Previous payments were kept.`,
        });
        mutatePatientBills();
      } else {
        notify({ title: 'Already billed', description: 'Opening the existing bill for this treatment.' });
      }
      router.push(`/billing/${targetBill.id}`);
      return;
    }

    const todayKey = clinicDateTime.todayKey();
    const dueKey = clinicDateTime.addDaysToYmd(todayKey, 30);
    const created = await api.billing.create({
      patient_id: patientId,
      issue_date: clinicDateTime.dateOnlyToUtcIso(todayKey),
      due_date: clinicDateTime.dateOnlyToUtcIso(dueKey),
      total_amount: selectedTotal,
      amount_paid: 0,
      status: 'Open',
      notes: `Appointment ${appointment.id}`,
    });
    if (created?.id) {
      await addTreatmentsToBilling(created.id, selectedTreatments);
      notify({ title: 'Bill created', description: `Rs ${selectedTotal.toLocaleString()}` });
      mutatePatientBills();
      router.push(`/billing/${created.id}`);
    }
  };

  const apptMap = new Map((appointmentsList||[]).map(a => [a.id, a]));
  const history = (selectedTooth?.tooth) ? (treatments||[])
    .filter(t => t.patient_id === (appointment.patient?.id || appointment.patient_id))
    .filter(t => {
      const nums = Array.isArray(t.tooth_numbers) ? t.tooth_numbers.map(Number) : (t.tooth_number ? [Number(t.tooth_number)] : []);
      return nums.some((n) => Number(rawToChartNumber(n)) === Number(selectedTooth.tooth));
    })
    .map(t => ({
      id: t.id,
      service: (services||[]).find(s => s.id === t.service_id)?.name || 'Service',
      when: apptMap.get(t.appointment_id)?.appointment_start_time || null,
      notes: t.notes || ''
    }))
    .sort((a,b) => new Date(a.when||0) - new Date(b.when||0)) : [];

  return (
    <div className="space-y-3">
      {currentTooth && (
        <div className="rounded border border-app-border bg-app-bg px-3 py-2 text-sm">
          Tooth status: <span className="font-medium">{(toothStatuses||[]).find(s => s.id === currentTooth.tooth_status_id)?.name || '—'}</span>
        </div>
      )}
      <div className="rounded border border-app-border bg-white p-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="text-sm">
            <div className="font-medium">Visit total: Rs {total.toLocaleString()}</div>
            <div className="text-xs text-app-muted">
              {targetBill?.id
                ? `Bill already exists${alreadyBilledSelectedCount ? ` · ${alreadyBilledSelectedCount} selected treatment${alreadyBilledSelectedCount === 1 ? '' : 's'} already included` : ''}`
                : selectedIds.length > 0
                  ? `Selected total: Rs ${selectedTotal.toLocaleString()}`
                  : 'Select treatments below to create a bill.'}
            </div>
          </div>
          <div className="flex items-center gap-2">
            {targetBill?.id && (
              <Button size="sm" variant="outline" onClick={() => router.push(`/billing/${targetBill.id}`)}>
                Open Bill
              </Button>
            )}
            <Button
              size="sm"
              variant={targetBill ? 'secondary' : 'outline'}
              disabled={!billDetailsReady || (selectedIds.length === 0 && !targetBill)}
              onClick={handleBillingAction}
            >
              {billActionLabel}
            </Button>
          </div>
        </div>
      </div>
      <div className="divide-y divide-app-border rounded border border-app-border">
        {list.map((t) => {
          const svc = (services || []).find(s => s.id === t.service_id);
          const cost = Number(svc?.cost || 0);
          const checked = !!selected[t.id];
          const billed = treatmentBillMap.get(String(t.id));
          const nums = Array.isArray(t.tooth_numbers) ? t.tooth_numbers : (t.tooth_number ? [t.tooth_number] : []);
          const scope = (t.treatment_scope || '').toLowerCase();
          let coverage = '—';
          if (scope === 'fullmouth') coverage = 'Full mouth';
          else if (nums.length > 1) coverage = `Teeth: ${nums.map((n) => formatRawToothNumber(n, numberingSystem)).join(', ')}`;
          else if (nums.length === 1) coverage = `Tooth ${formatRawToothNumber(nums[0], numberingSystem)}`;
          return (
            <div key={t.id} className="p-3 grid grid-cols-[auto_1fr_auto] items-center gap-3">
              <input type="checkbox" checked={checked} onChange={(e) => setSelected(prev => ({ ...prev, [t.id]: e.target.checked }))} />
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2 text-sm font-medium">
                  <span className="truncate">{svc?.name || `Service ${t.service_id}`}</span>
                  <span className="text-xs text-app-muted">Rs {cost.toLocaleString()}</span>
                  {billed?.id && (
                    <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700">Billed</span>
                  )}
                </div>
                <div className="text-xs text-app-muted truncate">{coverage}{t.notes ? ` · ${t.notes}` : ''}</div>
              </div>
              <div className="flex items-center gap-2">
                <Button size="sm" variant="outline" onClick={() => {
                  setEditing(t);
                  setEditServiceId(t.service_id);
                  setEditNotes(t.notes || '');
                  const ns = Array.isArray(t.tooth_numbers) ? t.tooth_numbers.map(Number) : (t.tooth_number ? [Number(t.tooth_number)] : []);
                  const sc = t.treatment_scope || (ns.length > 1 ? 'MultipleTeeth' : (ns.length === 1 ? 'SingleTooth' : 'NonTooth'));
                  setEditScope(sc);
                  setEditNumbers(ns.map(rawToChartNumber).filter(Boolean));
                }}>Edit</Button>
                <Button size="sm" variant="destructive" onClick={async () => { if (confirm('Delete treatment?')) { await api.treatments.delete(t.id); notify({ title: 'Treatment deleted' }); mutate(); } }}>Delete</Button>
              </div>
            </div>
          );
        })}
      </div>

      {history.length > 0 && (
        <div className="mt-4">
          <div className="text-sm font-medium mb-2">Tooth history</div>
          <div className="space-y-2">
            {history.map(h => (
              <div key={h.id} className="text-xs text-app-muted">
                <span className="font-medium text-app-foreground">{h.service}</span>
                {h.when ? ` · ${clinicDateTime.formatDateTime(h.when)}` : ''}
                {h.notes ? ` · ${h.notes}` : ''}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Edit Treatment Dialog */}
      <Dialog open={!!editing} onClose={() => setEditing(null)}>
        <DialogHeader><DialogTitle>Edit Treatment</DialogTitle></DialogHeader>
        <DialogBody>
          <div className="space-y-3">
            <div>
              <div className="text-xs text-app-muted mb-1">Service</div>
              <select className="h-10 w-full rounded-md border border-app-border bg-app-surface px-3 text-sm" value={editServiceId} onChange={(e) => setEditServiceId(e.target.value)}>
                {(services || []).map(s => (<option key={s.id} value={s.id}>{s.name} — Rs {Number(s.cost||0).toLocaleString()}</option>))}
              </select>
            </div>
            <div>
              <div className="text-xs text-app-muted mb-1">Coverage</div>
              <div className="inline-flex rounded-md border border-app-border bg-app-surface p-1 gap-1">
                {['NonTooth','SingleTooth','MultipleTeeth','FullMouth'].map(opt => (
                  <button key={opt} type="button" className={`px-3 py-1.5 text-sm rounded-sm ${editScope===opt?'bg-white shadow-sm':'text-app-muted'}`} onClick={() => setEditScope(opt)}>{opt}</button>
                ))}
              </div>
            </div>
            {(editScope === 'SingleTooth' || editScope === 'MultipleTeeth') && (
              <div>
                <div className="text-xs text-app-muted mb-1">Select tooth{editScope==='MultipleTeeth'?' (multiple)':''}</div>
                <div className="grid max-h-56 grid-cols-4 gap-2 overflow-auto rounded border border-app-border p-2 sm:grid-cols-6">
                  {patientTeeth.map((tooth) => {
                    const advancedNumber = rawToChartNumber(getToothRawNumber(tooth));
                    if (!advancedNumber) return null;
                    const active = editNumbers.includes(Number(advancedNumber));
                    return (
                      <button
                        key={tooth.id}
                        type="button"
                        className={`rounded border px-2 py-1 text-xs ${active ? 'border-teal-600 bg-teal-600 text-white' : 'border-app-border bg-white hover:bg-app-bg'}`}
                        onClick={() => {
                          setEditNumbers((prev) => {
                            const exists = prev.includes(Number(advancedNumber));
                            if (editScope === 'SingleTooth') return exists ? [] : [Number(advancedNumber)];
                            return exists ? prev.filter((n) => n !== Number(advancedNumber)) : [...prev, Number(advancedNumber)];
                          });
                        }}
                      >
                        #{advancedNumber}
                      </button>
                    );
                  })}
                </div>
                <div className="text-xs text-app-muted mt-2">{editNumbers.length>0 ? `Selected: ${editNumbers.map(formatChartToothNumber).join(', ')}` : 'None selected'}</div>
              </div>
            )}
            <div>
              <div className="text-xs text-app-muted mb-1">Notes</div>
              <Input value={editNotes} onChange={(e) => setEditNotes(e.target.value)} />
            </div>
          </div>
        </DialogBody>
        <DialogFooter>
          <Button variant="outline" onClick={() => setEditing(null)}>Cancel</Button>
          <Button onClick={async () => {
            const base = { id: editing.id, appointment_id: appointment.id, patient_id: appointment.patient?.id || appointment.patient_id, staff_id: appointment.staff?.id || appointment.staff_id, service_id: editServiceId, notes: editNotes, treatment_scope: editScope };
            let payload = base;
            if (editScope === 'SingleTooth' && editNumbers.length === 1) {
              payload = { ...base, tooth_number: chartToBackendToothNumber(editNumbers[0]) };
            } else if (editScope === 'MultipleTeeth' && editNumbers.length > 1) {
              payload = { ...base, tooth_numbers: editNumbers.map(chartToBackendToothNumber) };
            }
            await api.treatments.update(editing.id, payload);
            setEditing(null);
            notify({ title: 'Treatment updated' });
            mutate();
          }}>Save</Button>
        </DialogFooter>
      </Dialog>
    </div>
  );
}

function AppointmentFiles({ appointment, docTypes, documents, allTeeth, onUploaded }) {
  const { notify } = useToast();
  const clinicDateTime = useClinicDateTime();
  const [file, setFile] = useState(null);
  const [desc, setDesc] = useState('');
  const [toothId, setToothId] = useState('');
  const patientId = appointment.patient?.id || appointment.patient_id;
  const imageType = (docTypes||[]).find(d => String(d.name||d.document_type||d.code||'').toLowerCase().includes('image') || String(d.name||'').toLowerCase().includes('photo')) || (docTypes||[])[0];
  const list = (documents||[]).filter(d => d.patient_id === patientId && ((d.description||'').includes(appointment.id) || (d.description||'').toLowerCase().includes('appt')));
  const teethForPatient = (allTeeth || []).filter(t => t.patient_id === patientId);
  return (
    <div className="space-y-3">
      <div className="text-sm text-app-muted">Attach images or files to this visit. Tip: caption includes the appointment ID for easy filtering.</div>
      <div className="grid grid-cols-1 md:grid-cols-4 gap-3 items-end">
        <div>
          <div className="text-xs text-app-muted mb-1">File</div>
          <input type="file" onChange={(e) => setFile(e.target.files?.[0] || null)} />
        </div>
        <div>
          <div className="text-xs text-app-muted mb-1">Tooth (optional)</div>
          <select className="h-10 w-full rounded-md border border-app-border bg-app-surface px-3 text-sm" value={toothId} onChange={(e) => setToothId(e.target.value)}>
            <option value="">None</option>
            {(teethForPatient||[]).map(t => (<option key={t.id} value={t.id}>Tooth #{t.tooth_number}</option>))}
          </select>
        </div>
        <div>
          <div className="text-xs text-app-muted mb-1">Caption</div>
          <Input placeholder={`Appt ${appointment.id} photo`} value={desc} onChange={(e)=>setDesc(e.target.value)} />
        </div>
        <div>
          <Button onClick={async () => {
            if (!file || !imageType) return;
            const form = new FormData();
            form.append('file', file);
            form.append('patient_id', patientId);
            form.append('document_type_id', imageType.id);
            form.append('description', desc || `Appt ${appointment.id} photo`);
            form.append('is_sensitive', 'false');
            if (toothId) form.append('tooth_id', toothId);
            try {
              await api.document.upload(form);
              notify({ title: 'File uploaded' });
              setFile(null); setDesc(''); setToothId('');
              onUploaded?.();
            } catch (e) {
              notify({ title: 'Upload failed', description: String(e) });
            }
          }}>Upload</Button>
        </div>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
        {list.map(d => (
          <div key={d.id} className="p-2 rounded border border-app-border flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="text-xs text-app-muted">{clinicDateTime.formatDateTime(d.upload_date || Date.now())}</div>
              <div className="text-sm font-medium truncate">{d.description}</div>
              <div className="text-xs text-app-muted truncate">{d.document_path?.split('/').pop()}</div>
            </div>
            <Button size="sm" variant="outline" onClick={async () => {
              try {
                const { url } = await api.document.getDownloadUrl(d.id);
                window.open(url, '_blank');
              } catch { notify({ title: 'Download not available' }); }
            }}>View</Button>
          </div>
        ))}
        {list.length === 0 && (<div className="text-sm text-app-muted">No files for this visit yet.</div>)}
      </div>
    </div>
  );
}
