import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Plus,
  QrCode,
  CheckCircle2,
  XCircle,
  ShieldCheck,
  Search,
  Trash2,
  Pencil,
  RotateCw,
  Siren,
  History,
  AlertTriangle,
  FilePenLine,
} from 'lucide-react';
import { useRole } from '@/context/RoleContext';
import { api, extractErrorMessage } from '@/services/api';
import { useToast } from '@/components/shared/Toast';
import { EmptyState, ErrorState, LoadingState, PageHeader, StatusBadge } from '@/components/shared/Common';
import { Button, Card, Input, Label, Modal, Select, Textarea } from '@/components/ui/Primitives';
import { formatDateTime } from '@/utils/format';
import { OutpassItem, StudentRecord } from '@/types';

function makeKey(prefix: string) {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function toDatetimeLocal(iso?: string) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function OutpassPage({ mode }: { mode: 'student' | 'warden' | 'admin' }) {
  const { persona } = useRole();
  const queryClient = useQueryClient();
  const { notify } = useToast();

  const [statusFilter, setStatusFilter] = useState('');
  const [search, setSearch] = useState('');
  const [includeArchived, setIncludeArchived] = useState(false);

  const [createOpen, setCreateOpen] = useState(false);
  const [createIdemKey, setCreateIdemKey] = useState(() => makeKey('op'));
  const [editTarget, setEditTarget] = useState<OutpassItem | null>(null);
  const [selectedPass, setSelectedPass] = useState<OutpassItem | null>(null);
  const [rejectTarget, setRejectTarget] = useState<OutpassItem | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [cancelTarget, setCancelTarget] = useState<OutpassItem | null>(null);
  const [cancelReason, setCancelReason] = useState('');
  const [revokeTarget, setRevokeTarget] = useState<OutpassItem | null>(null);
  const [revokeReason, setRevokeReason] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<OutpassItem | null>(null);
  const [deleteReason, setDeleteReason] = useState('');
  const [approveRemarks, setApproveRemarks] = useState('');

  const [emergencyOpen, setEmergencyOpen] = useState(false);
  const [emgForm, setEmgForm] = useState({
    studentProfileId: '',
    destination: '',
    reason: '',
    expectedReturnAt: '',
    emergencyReason: '',
    exceptionType: 'MEDICAL_EMERGENCY',
  });

  const [historyTarget, setHistoryTarget] = useState<OutpassItem | null>(null);
  const [investTarget, setInvestTarget] = useState<OutpassItem | null>(null);
  const [investRemarks, setInvestRemarks] = useState('');
  const [corrTarget, setCorrTarget] = useState<OutpassItem | null>(null);
  const [corrForm, setCorrForm] = useState({
    correctionType: 'ASSISTED_RETURN_RECORD',
    newValue: 'COMPLETED',
    reason: '',
    gateLocation: 'Main Campus Gate',
    markCompleted: true,
  });

  const [form, setForm] = useState({
    reason: '',
    destination: '',
    departureAt: '',
    expectedReturnAt: '',
    remarks: '',
  });
  const [formError, setFormError] = useState<string | null>(null);

  const queryKey = ['outpasses', mode, persona?.profileId, statusFilter, search, includeArchived];
  const { data, isLoading, error, refetch } = useQuery({
    queryKey,
    queryFn: async () => {
      const params = new URLSearchParams();
      if (mode === 'student' && persona?.profileId) params.set('studentProfileId', persona.profileId);
      if (statusFilter) params.set('status', statusFilter);
      if (search) params.set('search', search);
      if (mode === 'admin' && includeArchived) params.set('includeArchived', 'true');
      return (await api.get(`/outpasses?${params.toString()}`)).data.data as OutpassItem[];
    },
  });

  // Always check unfiltered student outpasses so filtering to REJECTED/CANCELLED
  // never falsely re-enables the Apply button while another active pass exists.
  const policyQuery = useQuery({
    queryKey: ['outpass-policy'],
    queryFn: async () => (await api.get('/outpasses/policy')).data.data as {
      todayDate?: string;
      institutionTimezone?: string;
      maxDurationHours?: number;
    },
  });
  const serverToday = policyQuery.data?.todayDate || new Date().toISOString().slice(0, 10);
  const instTz = policyQuery.data?.institutionTimezone || 'Asia/Kolkata';

  const activeCheckQuery = useQuery({
    queryKey: ['student-active-outpass', persona?.profileId],
    enabled: mode === 'student' && Boolean(persona?.profileId),
    queryFn: async () =>
      (await api.get(`/outpasses?studentProfileId=${persona!.profileId}`)).data.data as OutpassItem[],
  });
  const activeOutpass =
    mode === 'student'
      ? (activeCheckQuery.data || data || []).find(
          (o) => !o.deletedAt && ['PENDING', 'APPROVED', 'EXITED'].includes(o.status)
        ) || null
      : null;

  const { data: students } = useQuery({
    queryKey: ['students-for-emergency'],
    enabled: mode !== 'student' && emergencyOpen,
    queryFn: async () => (await api.get('/students')).data.data as StudentRecord[],
  });

  const { data: historyData, isLoading: historyLoading } = useQuery({
    queryKey: ['outpass-history', historyTarget?.id],
    enabled: Boolean(historyTarget?.id),
    queryFn: async () => (await api.get(`/outpasses/${historyTarget!.id}/history`)).data.data,
  });

  const invalidateAll = () => {
    queryClient.invalidateQueries({ queryKey: ['outpasses'] });
    queryClient.invalidateQueries({ queryKey: ['student-active-outpass'] });
    queryClient.invalidateQueries({ queryKey: ['warden-dashboard'] });
    queryClient.invalidateQueries({ queryKey: ['outpass-monitoring'] });
    queryClient.invalidateQueries({ queryKey: ['outpass-history'] });
  };

  const validateDatesLocal = () => {
    if (!form.destination.trim() || form.destination.trim().length < 2) {
      return 'Destination must be at least 2 characters.';
    }
    if (!form.reason.trim() || form.reason.trim().length < 5) {
      return 'Reason must be at least 5 characters.';
    }
    if (!form.departureAt || !form.expectedReturnAt) {
      return 'Both departure and expected return date/time are required.';
    }
    const dep = new Date(form.departureAt).getTime();
    const ret = new Date(form.expectedReturnAt).getTime();
    if (Number.isNaN(dep) || Number.isNaN(ret)) return 'Invalid departure or return date/time.';
    if (form.departureAt.slice(0, 10) !== serverToday) {
      return `Departure date must be today (${serverToday}, ${instTz}). Past and future departure dates are not permitted.`;
    }
    if (ret <= dep) return 'Expected return time must be strictly after departure time.';
    if (dep < Date.now() - 5 * 60_000) return 'Departure date/time cannot be in the past.';
    return null;
  };

  const createMutation = useMutation({
    mutationFn: async () => {
      const localErr = validateDatesLocal();
      if (localErr) throw new Error(localErr);
      return (
        await api.post('/outpasses', {
          studentProfileId: persona?.profileId || 'stu-1',
          destination: form.destination.trim(),
          reason: form.reason.trim(),
          departureAt: new Date(form.departureAt).toISOString(),
          expectedReturnAt: new Date(form.expectedReturnAt).toISOString(),
          remarks: form.remarks.trim() || undefined,
          idempotencyKey: createIdemKey,
        })
      ).data;
    },
    onSuccess: (res) => {
      notify(res.message || 'Outpass request submitted!', 'success');
      setCreateOpen(false);
      setFormError(null);
      setForm({ reason: '', destination: '', departureAt: '', expectedReturnAt: '', remarks: '' });
      setCreateIdemKey(makeKey('op'));
      invalidateAll();
    },
    onError: (err) => {
      const msg = extractErrorMessage(err);
      setFormError(msg);
      notify(msg, 'error');
    },
  });

  const editMutation = useMutation({
    mutationFn: async () => {
      if (!editTarget) return;
      const localErr = validateDatesLocal();
      if (localErr) throw new Error(localErr);
      return (
        await api.put(`/outpasses/${editTarget.id}`, {
          destination: form.destination.trim(),
          reason: form.reason.trim(),
          departureAt: new Date(form.departureAt).toISOString(),
          expectedReturnAt: new Date(form.expectedReturnAt).toISOString(),
          remarks: form.remarks.trim() || undefined,
        })
      ).data;
    },
    onSuccess: (res) => {
      notify(res?.message || 'Outpass updated!', 'info');
      setEditTarget(null);
      setFormError(null);
      invalidateAll();
    },
    onError: (err) => {
      const msg = extractErrorMessage(err);
      setFormError(msg);
      notify(msg, 'error');
    },
  });

  const approveMutation = useMutation({
    mutationFn: async (id: string) =>
      (await api.post(`/outpasses/${id}/approve`, { remarks: approveRemarks || 'Approved by Warden.' })).data,
    onSuccess: (res) => {
      notify(res.message || 'Outpass approved & OUT-SCAN QR issued!', 'success');
      setApproveRemarks('');
      invalidateAll();
    },
    onError: (err) => notify(extractErrorMessage(err), 'error'),
  });

  const rotateQrMutation = useMutation({
    mutationFn: async (id: string) =>
      (await api.post(`/outpasses/${id}/rotate-qr`, { reason: 'Staff rotated QR token for security.' })).data,
    onSuccess: (res) => {
      notify(res.message || 'QR rotated.', 'info');
      invalidateAll();
    },
    onError: (err) => notify(extractErrorMessage(err), 'error'),
  });

  const emergencyMutation = useMutation({
    mutationFn: async () =>
      (
        await api.post('/outpasses/emergency-approve', {
          ...emgForm,
          expectedReturnAt: new Date(emgForm.expectedReturnAt).toISOString(),
        })
      ).data,
    onSuccess: (res) => {
      notify(res.message || 'Emergency outpass approved!', 'success');
      setEmergencyOpen(false);
      setEmgForm({
        studentProfileId: '',
        destination: '',
        reason: '',
        expectedReturnAt: '',
        emergencyReason: '',
        exceptionType: 'MEDICAL_EMERGENCY',
      });
      invalidateAll();
    },
    onError: (err) => notify(extractErrorMessage(err), 'error'),
  });

  const rejectMutation = useMutation({
    mutationFn: async () => {
      if (!rejectTarget) return;
      return (await api.post(`/outpasses/${rejectTarget.id}/reject`, { reason: rejectReason })).data;
    },
    onSuccess: (res) => {
      notify(res?.message || 'Outpass rejected.', 'info');
      setRejectTarget(null);
      setRejectReason('');
      invalidateAll();
    },
    onError: (err) => notify(extractErrorMessage(err), 'error'),
  });

  const cancelMutation = useMutation({
    mutationFn: async () => {
      if (!cancelTarget) return;
      return (
        await api.post(`/outpasses/${cancelTarget.id}/cancel`, {
          reason: cancelReason.trim() || 'Cancelled via Campus360 portal.',
        })
      ).data;
    },
    onSuccess: (res) => {
      notify(res?.message || 'Outpass cancelled and active QR invalidated.', 'info');
      setCancelTarget(null);
      setCancelReason('');
      invalidateAll();
    },
    onError: (err) => notify(extractErrorMessage(err), 'error'),
  });

  const revokeMutation = useMutation({
    mutationFn: async () => {
      if (!revokeTarget) return;
      return (await api.post(`/outpasses/${revokeTarget.id}/revoke`, { reason: revokeReason })).data;
    },
    onSuccess: (res) => {
      notify(res?.message || 'Outpass revoked and QR invalidated.', 'info');
      setRevokeTarget(null);
      setRevokeReason('');
      invalidateAll();
    },
    onError: (err) => notify(extractErrorMessage(err), 'error'),
  });

  const investigationMutation = useMutation({
    mutationFn: async () => {
      if (!investTarget) return;
      return (await api.post(`/outpasses/${investTarget.id}/investigation`, { remarks: investRemarks })).data;
    },
    onSuccess: () => {
      notify('Investigation remark saved.', 'success');
      setInvestTarget(null);
      setInvestRemarks('');
      invalidateAll();
    },
    onError: (err) => notify(extractErrorMessage(err), 'error'),
  });

  const correctionMutation = useMutation({
    mutationFn: async () => {
      if (!corrTarget) return;
      return (await api.post(`/outpasses/${corrTarget.id}/corrections`, corrForm)).data;
    },
    onSuccess: (res) => {
      notify(res?.message || 'Correction recorded.', 'success');
      setCorrTarget(null);
      setCorrForm({ correctionType: 'ASSISTED_RETURN_RECORD', newValue: 'COMPLETED', reason: '', gateLocation: 'Main Campus Gate', markCompleted: true });
      invalidateAll();
    },
    onError: (err) => notify(extractErrorMessage(err), 'error'),
  });

  const deleteMutation = useMutation({
    mutationFn: async () => {
      if (!deleteTarget) return;
      return (
        await api.delete(`/outpasses/${deleteTarget.id}`, {
          data: { reason: deleteReason || 'Archived via UI' },
        })
      ).data;
    },
    onSuccess: (res) => {
      notify(res?.message || 'Outpass archived safely (audit history preserved).', 'info');
      setDeleteTarget(null);
      setDeleteReason('');
      invalidateAll();
    },
    onError: (err) => notify(extractErrorMessage(err), 'error'),
  });

  if (isLoading) return <LoadingState message="Loading outpass requests..." />;
  if (error) return <ErrorState message={extractErrorMessage(error)} onRetry={refetch} />;

  const items = data || [];

  return (
    <div className="space-y-6">
      <PageHeader
        title={mode === 'student' ? 'Digital Outpass' : mode === 'warden' ? 'Outpass Approval Queue' : 'Outpass Oversight'}
        description={
          mode === 'student'
            ? 'Submit outpass requests, track two-stage QR status, edit pending passes, or cancel safely before exit.'
            : 'Review requests, issue emergency passes, revoke/rotate QRs, inspect full audit timelines, and record controlled corrections.'
        }
        actions={
          mode === 'student' ? (
            <Button
              disabled={Boolean(activeOutpass)}
              title={
                activeOutpass
                  ? `Active outpass ${activeOutpass.outpassCode} (${activeOutpass.status}) must be resolved first.`
                  : 'Submit a new outpass request'
              }
              onClick={() => {
                if (activeOutpass) return;
                const now = new Date();
                const dep = new Date(now.getTime() + 30 * 60_000);
                const ret = new Date(now.getTime() + 4 * 60 * 60_000);
                const pad = (n: number) => String(n).padStart(2, '0');
                const depTime = `${pad(dep.getHours())}:${pad(dep.getMinutes())}`;
                const retLocal = `${ret.getFullYear()}-${pad(ret.getMonth() + 1)}-${pad(ret.getDate())}T${pad(ret.getHours())}:${pad(ret.getMinutes())}`;
                setForm({
                  reason: '',
                  destination: '',
                  departureAt: `${serverToday}T${depTime}`,
                  expectedReturnAt: retLocal,
                  remarks: '',
                });
                setFormError(null);
                setCreateIdemKey(makeKey('op'));
                setCreateOpen(true);
              }}
            >
              <Plus className="h-4 w-4" /> New Outpass Request
            </Button>
          ) : (
            <Button variant="danger" onClick={() => setEmergencyOpen(true)}>
              <Siren className="h-4 w-4" /> Emergency Outpass
            </Button>
          )
        }
      />

      {mode === 'student' && activeOutpass && (
        <div className="flex items-start gap-3 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs text-amber-950">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
          <div>
            <p className="font-bold">
              Active Outpass Exists: {activeOutpass.outpassCode} ({activeOutpass.status})
            </p>
            <p className="mt-0.5 text-amber-800">
              You cannot apply for another outpass while a Pending, Approved, or Exited request is unresolved.
              Once it is Rejected, Cancelled, or Completed, the <strong>New Outpass Request</strong> button will be enabled again.
            </p>
          </div>
        </div>
      )}

      {/* Filters */}
      <Card className="p-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative min-w-[220px] flex-1">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by Outpass ID, destination, or student..."
              className="pl-9"
            />
          </div>
          <Select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="w-48">
            <option value="">All Statuses</option>
            <option value="PENDING">Pending</option>
            <option value="APPROVED">Approved (OUT-SCAN)</option>
            <option value="EXITED">Exited Campus (IN-SCAN)</option>
            <option value="OVERDUE">Overdue Only</option>
            <option value="COMPLETED">Completed / Returned</option>
            <option value="REJECTED">Rejected</option>
            <option value="CANCELLED">Cancelled</option>
          </Select>
          {mode === 'admin' && (
            <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-600">
              <input type="checkbox" checked={includeArchived} onChange={(e) => setIncludeArchived(e.target.checked)} />
              Show Archived
            </label>
          )}
        </div>
      </Card>

      {items.length === 0 ? (
        <EmptyState
          title="No outpass requests found"
          description={mode === 'student' ? 'Click "New Outpass Request" to submit one.' : 'No requests match your current filter.'}
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {items.map((op) => (
            <Card key={op.id} className={`flex flex-col justify-between p-5 ${op.isOverdue ? 'border-2 border-rose-300' : ''}`}>
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <p className="text-xs font-bold text-navy-700">{op.outpassCode}</p>
                      {op.isEmergency && (
                        <span className="rounded bg-rose-100 px-1.5 py-0.5 text-[10px] font-bold text-rose-700">
                          EMERGENCY
                        </span>
                      )}
                      {op.isOverdue && (
                        <span className="inline-flex items-center gap-0.5 rounded bg-rose-600 px-1.5 py-0.5 text-[10px] font-bold text-white">
                          <AlertTriangle className="h-3 w-3" /> OVERDUE
                        </span>
                      )}
                      {op.reapprovalRequired && op.status === 'PENDING' && (
                        <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-800">
                          REAPPROVAL
                        </span>
                      )}
                    </div>
                    <h3 className="mt-0.5 text-base font-bold text-slate-900">{op.destination}</h3>
                  </div>
                  <StatusBadge status={op.status} />
                </div>

                {mode !== 'student' && op.student && (
                  <p className="mt-2 rounded-lg bg-slate-50 px-3 py-1.5 text-xs text-slate-700">
                    <strong>{op.student.user?.fullName}</strong> ({op.student.studentId}) · {op.student.department?.code} Year {op.student.year}
                  </p>
                )}

                <p className="mt-3 text-xs text-slate-700">
                  <strong>Reason:</strong> {op.reason}
                </p>
                <div className="mt-2 grid grid-cols-2 gap-2 text-xs text-slate-500">
                  <div>
                    <span className="font-semibold text-slate-700">Departure:</span><br />
                    {formatDateTime(op.departureAt)}
                  </div>
                  <div>
                    <span className="font-semibold text-slate-700">Expected Return:</span><br />
                    {formatDateTime(op.expectedReturnAt)}
                  </div>
                </div>

                {op.status === 'APPROVED' && op.isExpired && (
                  <p className="mt-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700">
                    Expired — validity period ended without exit scan.
                  </p>
                )}
                {op.status === 'APPROVED' && !op.isExpired && mode === 'student' && op.exitQrDataUrl && (
                  <p className="mt-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-800">
                    Approved — <strong>OUT-SCAN QR</strong> ready for campus exit.
                  </p>
                )}
                {op.status === 'APPROVED' && !op.isExpired && mode !== 'student' && (
                  <p className="mt-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-800">
                    Approved — QR pass issued to student. Security Guard verifies exit &amp; return at the gate.
                  </p>
                )}
                {op.status === 'APPROVED' && !op.isExpired && !op.exitQrDataUrl && !op.deletedAt && mode === 'student' && (
                  <p className="mt-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-800">
                    Approved — QR needs regeneration. Ask Warden/Admin to click Rotate QR.
                  </p>
                )}
                {op.status === 'EXITED' && (
                  <p className="mt-2 rounded-lg border border-sky-200 bg-sky-50 px-3 py-1.5 text-xs font-semibold text-sky-900">
                    Exited ({op.exitGate || 'Gate'} · {op.exitMethod || 'QR'}) at {formatDateTime(op.exitedAt)}
                    {mode === 'student' ? <> · <strong>IN-SCAN QR</strong> active.</> : ' · Awaiting return scan at gate.'}
                  </p>
                )}
                {(op.status === 'RETURNED' || op.status === 'COMPLETED') && (
                  <p className="mt-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-800">
                    Completed — Exit: {formatDateTime(op.exitedAt)} · Return: {formatDateTime(op.returnedAt)}
                    {op.isLateReturn && <span className="ml-1 text-amber-700">(+{op.lateMinutes}m late)</span>}
                  </p>
                )}
                {op.investigationRemarks && (
                  <p className="mt-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs text-amber-900">
                    <strong>Investigation:</strong> {op.investigationRemarks}
                  </p>
                )}
                {op.remarks && (
                  <p className="mt-2 rounded-lg border border-slate-100 bg-slate-50 px-3 py-2 text-xs text-slate-600">
                    <strong>Remarks:</strong> {op.remarks}
                  </p>
                )}
              </div>

              <div className="mt-4 flex flex-wrap gap-1.5 border-t border-slate-100 pt-3">
                {/* Active QR codes are displayed ONLY to the Student owner (never in Warden/Admin approval views) */}
                {mode === 'student' && op.status === 'APPROVED' && !op.isExpired && op.activeQrStage === 'OUT_SCAN' && (
                  <Button size="sm" onClick={() => setSelectedPass(op)}>
                    <QrCode className="h-3.5 w-3.5" /> Show OUT-SCAN QR
                  </Button>
                )}
                {mode === 'student' && op.status === 'EXITED' && op.activeQrStage === 'IN_SCAN' && (
                  <Button size="sm" variant="success" onClick={() => setSelectedPass(op)}>
                    <QrCode className="h-3.5 w-3.5" /> Show IN-SCAN QR
                  </Button>
                )}
                {mode === 'student' && (op.status === 'PENDING' || (op.status === 'APPROVED' && !op.exitedAt && !op.isExpired)) && !op.deletedAt && (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setForm({
                        destination: op.destination,
                        reason: op.reason,
                        departureAt: toDatetimeLocal(op.departureAt),
                        expectedReturnAt: toDatetimeLocal(op.expectedReturnAt),
                        remarks: op.remarks || '',
                      });
                      setFormError(null);
                      setEditTarget(op);
                    }}
                  >
                    <Pencil className="h-3.5 w-3.5" /> Edit
                  </Button>
                )}
                {mode === 'student' && (op.status === 'PENDING' || (op.status === 'APPROVED' && !op.exitedAt && !op.isExpired)) && !op.deletedAt && (
                  <Button size="sm" variant="outline" onClick={() => { setCancelTarget(op); setCancelReason(''); }}>
                    Cancel
                  </Button>
                )}
                {mode !== 'student' && !op.deletedAt && ((op.status === 'APPROVED' && !op.isExpired) || op.status === 'EXITED') && (
                  <Button size="sm" variant="outline" disabled={rotateQrMutation.isPending} onClick={() => rotateQrMutation.mutate(op.id)}>
                    <RotateCw className="h-3.5 w-3.5" /> Rotate QR
                  </Button>
                )}
                {mode !== 'student' && !op.deletedAt && ((op.status === 'APPROVED' && !op.isExpired) || op.status === 'EXITED') && (
                  <Button size="sm" variant="danger" onClick={() => { setRevokeTarget(op); setRevokeReason(''); }}>
                    <XCircle className="h-3.5 w-3.5" /> Revoke
                  </Button>
                )}
                {mode !== 'student' && op.status === 'EXITED' && (
                  <Button size="sm" variant="outline" onClick={() => { setInvestTarget(op); setInvestRemarks(op.investigationRemarks || ''); }}>
                    <AlertTriangle className="h-3.5 w-3.5" /> Note
                  </Button>
                )}
                {mode !== 'student' && op.status === 'EXITED' && (
                  <Button size="sm" variant="secondary" onClick={() => setCorrTarget(op)}>
                    <FilePenLine className="h-3.5 w-3.5" /> Assisted Return
                  </Button>
                )}
                <Button size="sm" variant="ghost" onClick={() => setHistoryTarget(op)}>
                  <History className="h-3.5 w-3.5" /> Timeline
                </Button>
                {(mode === 'admin' || (mode === 'student' && ['PENDING', 'CANCELLED', 'REJECTED'].includes(op.status))) && !op.deletedAt && (
                  <Button
                    size="sm"
                    variant="ghost"
                    className="text-rose-600 hover:bg-rose-50"
                    onClick={() => { setDeleteTarget(op); setDeleteReason(''); }}
                  >
                    <Trash2 className="h-3.5 w-3.5" /> Archive
                  </Button>
                )}
                {op.deletedAt && (
                  <span className="rounded bg-slate-100 px-2 py-1 text-[11px] font-semibold text-slate-500">Archived</span>
                )}
                {mode !== 'student' && op.status === 'PENDING' && !op.deletedAt && (
                  <>
                    <Button size="sm" variant="success" disabled={approveMutation.isPending} onClick={() => approveMutation.mutate(op.id)}>
                      <CheckCircle2 className="h-3.5 w-3.5" /> Approve
                    </Button>
                    <Button size="sm" variant="danger" onClick={() => { setRejectTarget(op); setRejectReason(''); }}>
                      <XCircle className="h-3.5 w-3.5" /> Reject
                    </Button>
                  </>
                )}
              </div>
            </Card>
          ))}
        </div>
      )}

      {/* Create / Edit Modal */}
      <Modal
        open={createOpen || Boolean(editTarget)}
        onClose={() => { setCreateOpen(false); setEditTarget(null); setFormError(null); }}
        title={editTarget ? `Edit Outpass (${editTarget.outpassCode})` : 'Submit Outpass Request'}
        subtitle={
          editTarget?.status === 'APPROVED'
            ? 'WARNING: Changing approved details invalidates your current QR and requires Warden reapproval.'
            : 'Departure must not be in the past; expected return must be after departure.'
        }
      >
        <div className="space-y-4">
          {formError && <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700">{formError}</p>}
          <div>
            <Label>Destination *</Label>
            <Input value={form.destination} onChange={(e) => setForm({ ...form, destination: e.target.value })} placeholder="e.g., Home — City Center" />
          </div>
          <div>
            <Label>Reason for Leave *</Label>
            <Textarea rows={2} value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value })} placeholder="Describe the purpose of your outpass..." />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <Label>Departure Date & Time (Today Only: {serverToday}) *</Label>
              <Input
                type="datetime-local"
                min={`${serverToday}T00:00`}
                max={`${serverToday}T23:59`}
                value={form.departureAt}
                onChange={(e) => setForm({ ...form, departureAt: e.target.value })}
              />
              <p className="mt-1 text-[10px] text-slate-500">Same-day departures only ({instTz})</p>
            </div>
            <div>
              <Label>Expected Return Date & Time *</Label>
              <Input
                type="datetime-local"
                min={form.departureAt || `${serverToday}T00:00`}
                value={form.expectedReturnAt}
                onChange={(e) => setForm({ ...form, expectedReturnAt: e.target.value })}
              />
            </div>
          </div>
          <div>
            <Label>Additional Remarks</Label>
            <Input value={form.remarks} onChange={(e) => setForm({ ...form, remarks: e.target.value })} placeholder="Optional contact notes or travel info" />
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => { setCreateOpen(false); setEditTarget(null); }}>Cancel</Button>
            <Button
              disabled={createMutation.isPending || editMutation.isPending || (!editTarget && mode === 'student' && Boolean(activeOutpass))}
              onClick={() => (editTarget ? editMutation.mutate() : createMutation.mutate())}
            >
              {editTarget
                ? editMutation.isPending ? 'Saving...' : 'Save Changes'
                : createMutation.isPending ? 'Submitting...' : 'Submit Request'}
            </Button>
          </div>
        </div>
      </Modal>

      {/* Emergency Approval Modal (Warden / Admin) */}
      <Modal
        open={emergencyOpen}
        onClose={() => setEmergencyOpen(false)}
        title="Emergency Outpass Approval"
        subtitle="Issues an immediate audited OUT-SCAN QR with mandatory emergency justification."
      >
        <div className="space-y-3">
          <div>
            <Label>Student *</Label>
            <Select value={emgForm.studentProfileId} onChange={(e) => setEmgForm({ ...emgForm, studentProfileId: e.target.value })}>
              <option value="">Select student...</option>
              {(students || []).map((s) => (
                <option key={s.id} value={s.id}>{s.user?.fullName} ({s.studentId})</option>
              ))}
            </Select>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <Label>Exception Type *</Label>
              <Select value={emgForm.exceptionType} onChange={(e) => setEmgForm({ ...emgForm, exceptionType: e.target.value })}>
                <option value="MEDICAL_EMERGENCY">Medical Emergency</option>
                <option value="WARDEN_UNAVAILABLE">Warden Unavailable (Alternate)</option>
                <option value="OTHER">Other Urgent Emergency</option>
              </Select>
            </div>
            <div>
              <Label>Expected Return *</Label>
              <Input type="datetime-local" value={emgForm.expectedReturnAt} onChange={(e) => setEmgForm({ ...emgForm, expectedReturnAt: e.target.value })} />
            </div>
          </div>
          <div>
            <Label>Destination *</Label>
            <Input value={emgForm.destination} onChange={(e) => setEmgForm({ ...emgForm, destination: e.target.value })} placeholder="Hospital / Home / Location" />
          </div>
          <div>
            <Label>Reason *</Label>
            <Input value={emgForm.reason} onChange={(e) => setEmgForm({ ...emgForm, reason: e.target.value })} placeholder="Brief leave reason" />
          </div>
          <div>
            <Label>Mandatory Emergency Justification *</Label>
            <Textarea rows={2} value={emgForm.emergencyReason} onChange={(e) => setEmgForm({ ...emgForm, emergencyReason: e.target.value })} placeholder="Why normal pending queue is bypassed..." />
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setEmergencyOpen(false)}>Cancel</Button>
            <Button
              variant="danger"
              disabled={!emgForm.studentProfileId || !emgForm.destination || emgForm.emergencyReason.trim().length < 5 || !emgForm.expectedReturnAt || emergencyMutation.isPending}
              onClick={() => emergencyMutation.mutate()}
            >
              <Siren className="h-4 w-4" /> Issue Emergency Pass
            </Button>
          </div>
        </div>
      </Modal>

      {/* Cancel Modal */}
      <Modal open={Boolean(cancelTarget)} onClose={() => setCancelTarget(null)} title="Cancel Outpass?" subtitle={cancelTarget?.outpassCode}>
        <div className="space-y-4">
          <p className="text-xs text-slate-600">Cancelling an approved outpass immediately invalidates its active OUT-SCAN QR code.</p>
          <div>
            <Label>Reason</Label>
            <Input value={cancelReason} onChange={(e) => setCancelReason(e.target.value)} placeholder="Optional cancellation reason" />
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setCancelTarget(null)}>Keep Outpass</Button>
            <Button variant="danger" disabled={cancelMutation.isPending} onClick={() => cancelMutation.mutate()}>Confirm Cancel</Button>
          </div>
        </div>
      </Modal>

      {/* Reject Reason Modal */}
      <Modal open={Boolean(rejectTarget)} onClose={() => setRejectTarget(null)} title="Reject Outpass Request" subtitle={rejectTarget ? `${rejectTarget.outpassCode} — Reason is mandatory` : undefined}>
        <div className="space-y-4">
          <div>
            <Label>Rejection Reason *</Label>
            <Textarea rows={3} value={rejectReason} onChange={(e) => setRejectReason(e.target.value)} placeholder="Provide a clear explanation..." />
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setRejectTarget(null)}>Cancel</Button>
            <Button variant="danger" disabled={rejectReason.trim().length < 5 || rejectMutation.isPending} onClick={() => rejectMutation.mutate()}>
              Confirm Rejection
            </Button>
          </div>
        </div>
      </Modal>

      {/* Revoke Modal */}
      <Modal open={Boolean(revokeTarget)} onClose={() => setRevokeTarget(null)} title="Revoke Outpass & Invalidate QR" subtitle={revokeTarget?.outpassCode}>
        <div className="space-y-4">
          <p className="text-xs text-slate-600">If the student has not exited yet, the pass is cancelled and QR invalidated immediately. If exited, exit history is preserved.</p>
          <div>
            <Label>Mandatory Revocation Reason *</Label>
            <Textarea rows={3} value={revokeReason} onChange={(e) => setRevokeReason(e.target.value)} />
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setRevokeTarget(null)}>Cancel</Button>
            <Button variant="danger" disabled={revokeReason.trim().length < 5 || revokeMutation.isPending} onClick={() => revokeMutation.mutate()}>
              Confirm Revocation
            </Button>
          </div>
        </div>
      </Modal>

      {/* Investigation Remarks Modal */}
      <Modal open={Boolean(investTarget)} onClose={() => setInvestTarget(null)} title="Add Investigation Remark" subtitle={investTarget?.outpassCode}>
        <div className="space-y-4">
          <Textarea rows={3} value={investRemarks} onChange={(e) => setInvestRemarks(e.target.value)} placeholder="Record phone follow-up, guardian confirmation, or overdue investigation notes..." />
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setInvestTarget(null)}>Cancel</Button>
            <Button disabled={investRemarks.trim().length < 3 || investigationMutation.isPending} onClick={() => investigationMutation.mutate()}>Save Remark</Button>
          </div>
        </div>
      </Modal>

      {/* Additive Correction / Assisted Return Modal */}
      <Modal open={Boolean(corrTarget)} onClose={() => setCorrTarget(null)} title="Authorized Assisted Return / Correction" subtitle={`${corrTarget?.outpassCode} — Original exit record is preserved`}>
        <div className="space-y-3">
          <div>
            <Label>Correction Type</Label>
            <Select value={corrForm.correctionType} onChange={(e) => setCorrForm({ ...corrForm, correctionType: e.target.value })}>
              <option value="ASSISTED_RETURN_RECORD">Assisted / Forgotten Return Record</option>
              {mode === 'admin' && <option value="ACCIDENTAL_EXIT_NOTE">Accidental Exit Note</option>}
              {mode === 'admin' && <option value="RETURN_TIME_CORRECTION">Return Time Correction</option>}
              {mode === 'admin' && <option value="GATE_CORRECTION">Gate Correction</option>}
            </Select>
          </div>
          <div>
            <Label>Gate / Location</Label>
            <Input value={corrForm.gateLocation} onChange={(e) => setCorrForm({ ...corrForm, gateLocation: e.target.value })} />
          </div>
          <div>
            <Label>Mandatory Reason *</Label>
            <Textarea rows={2} value={corrForm.reason} onChange={(e) => setCorrForm({ ...corrForm, reason: e.target.value })} placeholder="Explain why this additive correction is recorded..." />
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setCorrTarget(null)}>Cancel</Button>
            <Button disabled={corrForm.reason.trim().length < 5 || correctionMutation.isPending} onClick={() => correctionMutation.mutate()}>
              Record Correction
            </Button>
          </div>
        </div>
      </Modal>

      {/* Safe Archive Confirmation Modal */}
      <Modal open={Boolean(deleteTarget)} onClose={() => setDeleteTarget(null)} title="Archive Outpass?" subtitle={`${deleteTarget?.outpassCode} — Audit & verification records preserved`}>
        <div className="space-y-4">
          <p className="text-xs text-slate-600">Archives the record and invalidates active QR tokens without deleting gate verification or audit history.</p>
          <Input value={deleteReason} onChange={(e) => setDeleteReason(e.target.value)} placeholder="Optional archive reason" />
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setDeleteTarget(null)}>Cancel</Button>
            <Button variant="danger" disabled={deleteMutation.isPending} onClick={() => deleteMutation.mutate()}>
              <Trash2 className="h-3.5 w-3.5" /> Confirm Archive
            </Button>
          </div>
        </div>
      </Modal>

      {/* Full Audit Timeline Modal */}
      <Modal open={Boolean(historyTarget)} onClose={() => setHistoryTarget(null)} title="Outpass Audit Timeline" subtitle={historyTarget?.outpassCode}>
        {historyLoading ? (
          <LoadingState message="Loading history..." />
        ) : (
          <div className="max-h-[60vh] space-y-4 overflow-y-auto text-xs">
            <div>
              <p className="mb-1.5 font-bold text-slate-900">Gate Verifications ({historyData?.verifications?.length || 0})</p>
              {(historyData?.verifications || []).length === 0 ? (
                <p className="text-slate-500">None recorded yet.</p>
              ) : (
                <div className="space-y-1.5">
                  {historyData.verifications.map((v: any) => (
                    <div key={v.id} className="rounded-lg border border-slate-200 bg-slate-50 p-2">
                      <p className="font-bold">{v.verificationType} · {v.verificationStatus} · {v.verificationMethod}</p>
                      <p className="text-slate-600">{v.gateLocation || 'Main Gate'} · {v.verifiedBy?.fullName || 'Guard'} · {formatDateTime(v.verifiedAt)}</p>
                      {v.notes && <p className="text-slate-500">{v.notes}</p>}
                    </div>
                  ))}
                </div>
              )}
            </div>
            <div>
              <p className="mb-1.5 font-bold text-slate-900">Audit Events ({historyData?.auditLogs?.length || 0})</p>
              {(historyData?.auditLogs || []).length === 0 ? (
                <p className="text-slate-500">No audit entries yet.</p>
              ) : (
                <div className="space-y-1.5">
                  {historyData.auditLogs.map((a: any) => (
                    <div key={a.id} className="rounded-lg border border-slate-200 p-2">
                      <p className="font-bold text-navy-800">{a.action} <span className="font-normal text-slate-500">({a.actorRole || 'SYSTEM'})</span></p>
                      <p className="text-slate-600">{a.previousState || '—'} → {a.newState || '—'} · {formatDateTime(a.createdAt)}</p>
                      {a.reason && <p className="text-slate-500">{a.reason}</p>}
                    </div>
                  ))}
                </div>
              )}
            </div>
            {(historyData?.corrections || []).length > 0 && (
              <div>
                <p className="mb-1.5 font-bold text-amber-800">Additive Corrections ({historyData.corrections.length})</p>
                {historyData.corrections.map((c: any) => (
                  <div key={c.id} className="mb-1.5 rounded-lg border border-amber-200 bg-amber-50 p-2">
                    <p className="font-bold">{c.correctionType}</p>
                    <p>{c.previousValue} → {c.newValue} · {c.reason}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </Modal>

      {/* Two-Stage Digital Outpass QR Modal */}
      <Modal
        open={Boolean(selectedPass)}
        onClose={() => setSelectedPass(null)}
        title={selectedPass?.activeQrStage === 'IN_SCAN' ? 'IN-SCAN QR — Show When Returning' : 'OUT-SCAN QR — Show When Leaving'}
        subtitle={selectedPass?.outpassCode}
      >
        {selectedPass && (
          <div className="space-y-4 text-center">
            <div className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-bold ${
              selectedPass.activeQrStage === 'IN_SCAN'
                ? 'border-sky-200 bg-sky-50 text-sky-800'
                : 'border-amber-200 bg-amber-50 text-amber-800'
            }`}>
              <ShieldCheck className="h-4 w-4" />
              {selectedPass.activeQrStage === 'IN_SCAN' ? 'IN-SCAN QR — Show when returning' : 'OUT-SCAN QR — Show when leaving'}
            </div>

            {(selectedPass.returnQrDataUrl || selectedPass.exitQrDataUrl) && (
              <div className="mx-auto w-fit rounded-2xl border-2 border-navy-200 bg-slate-50 p-3">
                <img
                  src={selectedPass.activeQrStage === 'IN_SCAN' ? selectedPass.returnQrDataUrl || '' : selectedPass.exitQrDataUrl || ''}
                  alt={selectedPass.activeQrStage === 'IN_SCAN' ? 'IN-SCAN QR' : 'OUT-SCAN QR'}
                  className="h-52 w-52"
                />
              </div>
            )}

            <p className="text-[11px] font-medium text-slate-500">
              No sensitive student data is encoded inside this QR. Physical ID verification is enforced at the gate.
            </p>

            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-left text-xs space-y-1.5">
              <p><strong>Outpass ID:</strong> {selectedPass.outpassCode}</p>
              <p><strong>Student:</strong> {selectedPass.student?.user?.fullName} ({selectedPass.student?.studentId})</p>
              <p><strong>Destination:</strong> {selectedPass.destination}</p>
              <p><strong>Approved Departure:</strong> {formatDateTime(selectedPass.departureAt)}</p>
              <p><strong>Expected Return:</strong> {formatDateTime(selectedPass.expectedReturnAt)}</p>
              {selectedPass.activeStageToken && (
                <p className="pt-1 text-[11px] text-slate-500 break-all">
                  <strong>One-Time Token (no-camera test):</strong> <code>{selectedPass.activeStageToken}</code>
                </p>
              )}
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}

export function WardenVerifyOutpassPage() {
  const { notify } = useToast();
  const [input, setInput] = useState('');
  const [result, setResult] = useState<any>(null);

  const verifyMutation = useMutation({
    mutationFn: async () => (await api.post('/outpasses/verify', { codeOrToken: input.trim() })).data.data,
    onSuccess: (data) => { setResult(data); notify(data.message, data.valid ? 'success' : 'error'); },
    onError: (err) => { setResult(null); notify(extractErrorMessage(err), 'error'); },
  });

  return (
    <div className="space-y-6">
      <PageHeader title="Verify Digital Outpass" description="Enter an Outpass ID or QR verification token to inspect travel clearance." />
      <Card className="max-w-2xl p-6">
        <Label htmlFor="outpass-verify-input">Outpass ID or QR Verification Token</Label>
        <div className="flex flex-col gap-2 sm:flex-row">
          <Input id="outpass-verify-input" value={input} onChange={(e) => setInput(e.target.value)} placeholder="e.g., OP-2026-0038" />
          <Button disabled={!input.trim() || verifyMutation.isPending} onClick={() => verifyMutation.mutate()}>
            <ShieldCheck className="h-4 w-4" /> Verify Pass
          </Button>
        </div>
        {result && (
          <div className={`mt-5 rounded-xl border p-4 ${result.valid ? 'border-emerald-200 bg-emerald-50/70' : 'border-rose-200 bg-rose-50/70'}`}>
            <div className="flex items-center gap-2 text-sm font-bold">
              {result.valid ? <CheckCircle2 className="h-5 w-5 text-emerald-600" /> : <XCircle className="h-5 w-5 text-rose-600" />}
              <span className={result.valid ? 'text-emerald-900' : 'text-rose-900'}>{result.message}</span>
            </div>
            {result.outpass && (
              <div className="mt-3 grid gap-1.5 text-xs text-slate-700 sm:grid-cols-2">
                <p><strong>Outpass ID:</strong> {result.outpass.outpassCode}</p>
                <p><strong>Status:</strong> <StatusBadge status={result.outpass.status} /></p>
                <p><strong>Student:</strong> {result.outpass.student?.user?.fullName}</p>
                <p><strong>Student ID:</strong> {result.outpass.student?.studentId}</p>
                <p><strong>Destination:</strong> {result.outpass.destination}</p>
                <p><strong>Return By:</strong> {formatDateTime(result.outpass.expectedReturnAt)}</p>
              </div>
            )}
          </div>
        )}
      </Card>
    </div>
  );
}
