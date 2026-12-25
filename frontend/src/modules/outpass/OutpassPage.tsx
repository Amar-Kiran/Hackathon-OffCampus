import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, QrCode, CheckCircle2, XCircle, ShieldCheck, Search, Trash2 } from 'lucide-react';
import { useRole } from '@/context/RoleContext';
import { api, extractErrorMessage } from '@/services/api';
import { useToast } from '@/components/shared/Toast';
import { EmptyState, ErrorState, LoadingState, PageHeader, StatusBadge } from '@/components/shared/Common';
import { Button, Card, Input, Label, Modal, Select, Textarea } from '@/components/ui/Primitives';
import { formatDateTime } from '@/utils/format';
import { OutpassItem } from '@/types';

export function OutpassPage({ mode }: { mode: 'student' | 'warden' | 'admin' }) {
  const { persona } = useRole();
  const queryClient = useQueryClient();
  const { notify } = useToast();

  const [statusFilter, setStatusFilter] = useState('');
  const [search, setSearch] = useState('');
  const [createOpen, setCreateOpen] = useState(false);
  const [selectedPass, setSelectedPass] = useState<OutpassItem | null>(null);
  const [rejectTarget, setRejectTarget] = useState<OutpassItem | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [revokeTarget, setRevokeTarget] = useState<OutpassItem | null>(null);
  const [revokeReason, setRevokeReason] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<OutpassItem | null>(null);
  const [deleteReason, setDeleteReason] = useState('');
  const [includeArchived, setIncludeArchived] = useState(false);
  const [approveRemarks, setApproveRemarks] = useState('');

  const [form, setForm] = useState({
    reason: '',
    destination: '',
    departureAt: '',
    expectedReturnAt: '',
    remarks: '',
  });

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

  const createMutation = useMutation({
    mutationFn: async () =>
      (
        await api.post('/outpasses', {
          studentProfileId: persona?.profileId || 'stu-1',
          ...form,
        })
      ).data,
    onSuccess: (res) => {
      notify(res.message || 'Outpass request submitted!', 'success');
      setCreateOpen(false);
      setForm({ reason: '', destination: '', departureAt: '', expectedReturnAt: '', remarks: '' });
      queryClient.invalidateQueries({ queryKey: ['outpasses'] });
    },
    onError: (err) => notify(extractErrorMessage(err), 'error'),
  });

  const approveMutation = useMutation({
    mutationFn: async (id: string) =>
      (
        await api.post(`/outpasses/${id}/approve`, {
          approverUserId: persona?.userId,
          remarks: approveRemarks || 'Approved by Warden.',
        })
      ).data,
    onSuccess: (res) => {
      notify(res.message || 'Outpass approved & digital QR issued!', 'success');
      setApproveRemarks('');
      queryClient.invalidateQueries({ queryKey: ['outpasses'] });
      queryClient.invalidateQueries({ queryKey: ['warden-dashboard'] });
    },
    onError: (err) => notify(extractErrorMessage(err), 'error'),
  });

  const rejectMutation = useMutation({
    mutationFn: async () => {
      if (!rejectTarget) return;
      return (
        await api.post(`/outpasses/${rejectTarget.id}/reject`, {
          approverUserId: persona?.userId,
          reason: rejectReason,
        })
      ).data;
    },
    onSuccess: (res) => {
      notify(res?.message || 'Outpass rejected.', 'info');
      setRejectTarget(null);
      setRejectReason('');
      queryClient.invalidateQueries({ queryKey: ['outpasses'] });
      queryClient.invalidateQueries({ queryKey: ['warden-dashboard'] });
    },
    onError: (err) => notify(extractErrorMessage(err), 'error'),
  });

  const cancelMutation = useMutation({
    mutationFn: async (id: string) => (await api.post(`/outpasses/${id}/cancel`)).data,
    onSuccess: () => {
      notify('Outpass request cancelled.', 'info');
      queryClient.invalidateQueries({ queryKey: ['outpasses'] });
    },
    onError: (err) => notify(extractErrorMessage(err), 'error'),
  });

  const revokeMutation = useMutation({
    mutationFn: async () => {
      if (!revokeTarget) return;
      return (
        await api.post(`/admin/outpasses/${revokeTarget.id}/revoke`, {
          reason: revokeReason,
        })
      ).data;
    },
    onSuccess: (res) => {
      notify(res?.message || 'Outpass revoked and QR invalidated.', 'info');
      setRevokeTarget(null);
      setRevokeReason('');
      queryClient.invalidateQueries({ queryKey: ['outpasses'] });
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
      queryClient.invalidateQueries({ queryKey: ['outpasses'] });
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
            ? 'Submit outpass requests, track approvals, and open your verified digital QR pass.'
            : 'Review student requests, approve or reject with mandatory reason, and inspect digital passes.'
        }
        actions={
          mode === 'student' ? (
            <Button onClick={() => setCreateOpen(true)}>
              <Plus className="h-4 w-4" /> New Outpass Request
            </Button>
          ) : undefined
        }
      />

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
          <Select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="w-44">
            <option value="">All Statuses</option>
            <option value="PENDING">Pending</option>
            <option value="APPROVED">Approved (OUT-SCAN)</option>
            <option value="EXITED">Exited Campus (IN-SCAN)</option>
            <option value="RETURNED">Returned to Campus</option>
            <option value="REJECTED">Rejected</option>
            <option value="CANCELLED">Cancelled</option>
          </Select>
          {mode === 'admin' && (
            <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-600">
              <input
                type="checkbox"
                checked={includeArchived}
                onChange={(e) => setIncludeArchived(e.target.checked)}
              />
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
            <Card key={op.id} className="flex flex-col justify-between p-5">
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-xs font-bold text-navy-700">{op.outpassCode}</p>
                    <h3 className="mt-0.5 text-base font-bold text-slate-900">{op.destination}</h3>
                  </div>
                  <StatusBadge status={op.status} />
                </div>

                {mode !== 'student' && op.student && (
                  <p className="mt-2 rounded-lg bg-slate-50 px-3 py-1.5 text-xs text-slate-700">
                    <strong>{op.student.user?.fullName}</strong> ({op.student.studentId}) · {op.student.department?.code} Year {op.student.year} · Hostel: {op.student.hostelBlock || '—'} {op.student.hostelRoom || ''}
                  </p>
                )}

                <p className="mt-3 text-xs text-slate-700">
                  <strong>Reason:</strong> {op.reason}
                </p>
                <div className="mt-2 grid grid-cols-2 gap-2 text-xs text-slate-500">
                  <div>
                    <span className="font-semibold text-slate-700">Departure:</span>
                    <br />
                    {formatDateTime(op.departureAt)}
                  </div>
                  <div>
                    <span className="font-semibold text-slate-700">Expected Return:</span>
                    <br />
                    {formatDateTime(op.expectedReturnAt)}
                  </div>
                </div>
                {op.status === 'PENDING' && (
                  <p className="mt-2 rounded-lg border border-amber-100 bg-amber-50/70 px-3 py-1.5 text-xs font-medium text-amber-800">
                    Pending Approval — Waiting for Warden review.
                  </p>
                )}
                {op.status === 'APPROVED' && op.isExpired && (
                  <p className="mt-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700">
                    Expired — Outpass validity period has ended without exit scan.
                  </p>
                )}
                {op.status === 'APPROVED' && !op.isExpired && (
                  <p className="mt-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-800">
                    Approved — <strong>OUT-SCAN QR</strong> available for leaving campus.
                  </p>
                )}
                {op.status === 'EXITED' && (
                  <p className="mt-2 rounded-lg border border-sky-200 bg-sky-50 px-3 py-1.5 text-xs font-semibold text-sky-900">
                    Exited Campus – Awaiting Return ({formatDateTime(op.exitedAt)}) · <strong>IN-SCAN QR</strong> available.
                  </p>
                )}
                {(op.status === 'RETURNED' || op.status === 'COMPLETED') && (
                  <p className="mt-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-800">
                    Returned to Campus — Exit: {formatDateTime(op.exitedAt)} · Return: {formatDateTime(op.returnedAt)}
                  </p>
                )}
                {op.remarks && (
                  <p className="mt-2 rounded-lg border border-slate-100 bg-slate-50 px-3 py-2 text-xs text-slate-600">
                    <strong>Remarks:</strong> {op.remarks}
                  </p>
                )}
              </div>

              <div className="mt-4 flex flex-wrap gap-2 border-t border-slate-100 pt-3">
                {op.status === 'APPROVED' && !op.isExpired && op.activeQrStage === 'OUT_SCAN' && (
                  <Button size="sm" onClick={() => setSelectedPass(op)}>
                    <QrCode className="h-3.5 w-3.5" /> Show OUT-SCAN QR (Exit)
                  </Button>
                )}
                {op.status === 'EXITED' && op.activeQrStage === 'IN_SCAN' && (
                  <Button size="sm" variant="success" onClick={() => setSelectedPass(op)}>
                    <QrCode className="h-3.5 w-3.5" /> Show IN-SCAN QR (Return)
                  </Button>
                )}
                {mode === 'student' && op.status === 'PENDING' && (
                  <Button size="sm" variant="outline" onClick={() => cancelMutation.mutate(op.id)}>
                    Cancel Request
                  </Button>
                )}
                {mode === 'admin' && (op.status === 'APPROVED' || op.status === 'EXITED') && (
                  <Button
                    size="sm"
                    variant="danger"
                    onClick={() => {
                      setRevokeTarget(op);
                      setRevokeReason('');
                    }}
                  >
                    <XCircle className="h-3.5 w-3.5" /> Revoke Pass
                  </Button>
                )}
                {(mode === 'admin' || (mode === 'student' && ['PENDING', 'CANCELLED', 'REJECTED'].includes(op.status))) && !(op as any).deletedAt && (
                  <Button
                    size="sm"
                    variant="ghost"
                    className="text-rose-600 hover:bg-rose-50"
                    onClick={() => {
                      setDeleteTarget(op);
                      setDeleteReason('');
                    }}
                  >
                    <Trash2 className="h-3.5 w-3.5" /> Delete
                  </Button>
                )}
                {(op as any).deletedAt && (
                  <span className="rounded bg-slate-100 px-2 py-1 text-[11px] font-semibold text-slate-500">
                    Archived
                  </span>
                )}
                {mode !== 'student' && op.status === 'PENDING' && (
                  <>
                    <Button
                      size="sm"
                      variant="success"
                      disabled={approveMutation.isPending}
                      onClick={() => approveMutation.mutate(op.id)}
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" /> Approve
                    </Button>
                    <Button
                      size="sm"
                      variant="danger"
                      onClick={() => {
                        setRejectTarget(op);
                        setRejectReason('');
                      }}
                    >
                      <XCircle className="h-3.5 w-3.5" /> Reject
                    </Button>
                  </>
                )}
              </div>
            </Card>
          ))}
        </div>
      )}

      {/* New Outpass Modal */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Submit Outpass Request"
        subtitle="Expected return date/time must be later than departure time."
      >
        <div className="space-y-4">
          <div>
            <Label>Destination *</Label>
            <Input
              value={form.destination}
              onChange={(e) => setForm({ ...form, destination: e.target.value })}
              placeholder="e.g., Home — City Center"
            />
          </div>
          <div>
            <Label>Reason for Leave *</Label>
            <Textarea
              rows={2}
              value={form.reason}
              onChange={(e) => setForm({ ...form, reason: e.target.value })}
              placeholder="Describe the purpose of your outpass..."
            />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <Label>Departure Date & Time *</Label>
              <Input
                type="datetime-local"
                value={form.departureAt}
                onChange={(e) => setForm({ ...form, departureAt: e.target.value })}
              />
            </div>
            <div>
              <Label>Expected Return Date & Time *</Label>
              <Input
                type="datetime-local"
                value={form.expectedReturnAt}
                onChange={(e) => setForm({ ...form, expectedReturnAt: e.target.value })}
              />
            </div>
          </div>
          <div>
            <Label>Additional Remarks</Label>
            <Input
              value={form.remarks}
              onChange={(e) => setForm({ ...form, remarks: e.target.value })}
              placeholder="Optional contact notes or travel info"
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setCreateOpen(false)}>Cancel</Button>
            <Button disabled={createMutation.isPending} onClick={() => createMutation.mutate()}>
              {createMutation.isPending ? 'Submitting...' : 'Submit Request'}
            </Button>
          </div>
        </div>
      </Modal>

      {/* Reject Reason Modal */}
      <Modal
        open={Boolean(rejectTarget)}
        onClose={() => setRejectTarget(null)}
        title="Reject Outpass Request"
        subtitle={rejectTarget ? `${rejectTarget.outpassCode} — Reason is mandatory` : undefined}
      >
        <div className="space-y-4">
          <div>
            <Label>Rejection Reason *</Label>
            <Textarea
              rows={3}
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              placeholder="Provide a clear explanation for rejecting this outpass..."
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setRejectTarget(null)}>Cancel</Button>
            <Button
              variant="danger"
              disabled={rejectReason.trim().length < 5 || rejectMutation.isPending}
              onClick={() => rejectMutation.mutate()}
            >
              Confirm Rejection
            </Button>
          </div>
        </div>
      </Modal>

      {/* Admin Revoke Modal */}
      <Modal
        open={Boolean(revokeTarget)}
        onClose={() => setRevokeTarget(null)}
        title="Revoke Outpass & Invalidate QR"
        subtitle={revokeTarget ? `${revokeTarget.outpassCode} — Active QR will be invalidated immediately` : undefined}
      >
        <div className="space-y-4">
          <div>
            <Label>Mandatory Revocation Reason *</Label>
            <Textarea
              rows={3}
              value={revokeReason}
              onChange={(e) => setRevokeReason(e.target.value)}
              placeholder="Explain why this approved outpass is being revoked..."
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setRevokeTarget(null)}>Cancel</Button>
            <Button
              variant="danger"
              disabled={revokeReason.trim().length < 5 || revokeMutation.isPending}
              onClick={() => revokeMutation.mutate()}
            >
              Confirm Revocation
            </Button>
          </div>
        </div>
      </Modal>

      {/* Safe Delete / Archive Confirmation Modal */}
      <Modal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Delete / Archive Outpass?"
        subtitle={
          deleteTarget
            ? `${deleteTarget.outpassCode} — Audit & gate verification records are safely preserved`
            : undefined
        }
      >
        <div className="space-y-4">
          <p className="text-xs text-slate-600">
            This will safely archive the outpass and invalidate any active QR code while retaining approval and Security Guard verification history for auditing.
          </p>
          <div>
            <Label>Reason (Optional)</Label>
            <Input
              value={deleteReason}
              onChange={(e) => setDeleteReason(e.target.value)}
              placeholder="e.g., Duplicate request or cancelled plan"
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setDeleteTarget(null)}>Cancel</Button>
            <Button
              variant="danger"
              disabled={deleteMutation.isPending}
              onClick={() => deleteMutation.mutate()}
            >
              <Trash2 className="h-3.5 w-3.5" /> Confirm Archive
            </Button>
          </div>
        </div>
      </Modal>

      {/* Two-Stage Digital Outpass QR Modal */}
      <Modal
        open={Boolean(selectedPass)}
        onClose={() => setSelectedPass(null)}
        title={
          selectedPass?.activeQrStage === 'IN_SCAN'
            ? 'IN-SCAN QR — Show When Returning'
            : 'OUT-SCAN QR — Show When Leaving'
        }
        subtitle={selectedPass?.outpassCode}
      >
        {selectedPass && (
          <div className="space-y-4 text-center">
            {selectedPass.activeQrStage === 'IN_SCAN' ? (
              <div className="inline-flex items-center gap-1.5 rounded-full border border-sky-200 bg-sky-50 px-3 py-1 text-xs font-bold text-sky-800">
                <ShieldCheck className="h-4 w-4" /> IN-SCAN QR — Show this when returning to campus
              </div>
            ) : (
              <div className="inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-xs font-bold text-amber-800">
                <ShieldCheck className="h-4 w-4" /> OUT-SCAN QR — Show this when leaving campus
              </div>
            )}

            {(selectedPass.returnQrDataUrl || selectedPass.exitQrDataUrl) && (
              <div className="mx-auto w-fit rounded-2xl border-2 border-navy-200 bg-slate-50 p-3">
                <img
                  src={
                    selectedPass.activeQrStage === 'IN_SCAN'
                      ? selectedPass.returnQrDataUrl || ''
                      : selectedPass.exitQrDataUrl || ''
                  }
                  alt={selectedPass.activeQrStage === 'IN_SCAN' ? 'IN-SCAN QR' : 'OUT-SCAN QR'}
                  className="h-52 w-52"
                />
              </div>
            )}

            <p className="text-[11px] font-medium text-slate-500">
              {selectedPass.activeQrStage === 'IN_SCAN'
                ? 'One-time return token. Your OUT-SCAN QR is already invalidated. Once scanned at the gate, this pass completes.'
                : 'One-time exit token. Once scanned by Security Guard, this QR becomes invalid and a separate IN-SCAN QR is generated automatically.'}
            </p>

            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-left text-xs space-y-1.5">
              <p><strong>Outpass ID:</strong> {selectedPass.outpassCode}</p>
              <p><strong>Student:</strong> {selectedPass.student?.user?.fullName} ({selectedPass.student?.studentId})</p>
              <p><strong>Destination:</strong> {selectedPass.destination}</p>
              <p><strong>Reason:</strong> {selectedPass.reason}</p>
              <p><strong>Approved Departure:</strong> {formatDateTime(selectedPass.departureAt)}</p>
              <p><strong>Expected Return:</strong> {formatDateTime(selectedPass.expectedReturnAt)}</p>
              {selectedPass.exitedAt && (
                <p><strong>Actual Exit Time:</strong> {formatDateTime(selectedPass.exitedAt)}</p>
              )}
              <p><strong>Approved By:</strong> {selectedPass.approvals?.[0]?.approverName || 'Chief Warden'}</p>
              {selectedPass.activeStageToken && (
                <p className="pt-1 text-[11px] text-slate-500 break-all">
                  <strong>Active One-Time Token (no-camera test):</strong> <code>{selectedPass.activeStageToken}</code>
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
  const { persona } = useRole();
  const { notify } = useToast();
  const [input, setInput] = useState('');
  const [result, setResult] = useState<any>(null);

  const verifyMutation = useMutation({
    mutationFn: async () =>
      (
        await api.post('/outpasses/verify', {
          codeOrToken: input.trim(),
          verifiedByUserId: persona?.userId,
        })
      ).data.data,
    onSuccess: (data) => {
      setResult(data);
      notify(data.message, data.valid ? 'success' : 'error');
    },
    onError: (err) => {
      setResult(null);
      notify(extractErrorMessage(err), 'error');
    },
  });

  return (
    <div className="space-y-6">
      <PageHeader
        title="Verify Digital Outpass"
        description="Enter an Outpass ID (e.g. OP-2026-0038) or verification token to confirm exit clearance."
      />
      <Card className="max-w-2xl p-6">
        <Label htmlFor="outpass-verify-input">Outpass ID or QR Verification Token</Label>
        <div className="flex flex-col gap-2 sm:flex-row">
          <Input
            id="outpass-verify-input"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="e.g., OP-2026-0038 or opv_..."
          />
          <Button disabled={!input.trim() || verifyMutation.isPending} onClick={() => verifyMutation.mutate()}>
            <ShieldCheck className="h-4 w-4" /> Verify Pass
          </Button>
        </div>
        <p className="mt-2 text-xs text-slate-500">
          Demo tip: Try verifying <code>OP-2026-0038</code> (Approved) or <code>OP-2026-0035</code> (Rejected).
        </p>

        {result && (
          <div
            className={`mt-5 rounded-xl border p-4 ${
              result.valid ? 'border-emerald-200 bg-emerald-50/70' : 'border-rose-200 bg-rose-50/70'
            }`}
          >
            <div className="flex items-center gap-2 text-sm font-bold">
              {result.valid ? (
                <CheckCircle2 className="h-5 w-5 text-emerald-600" />
              ) : (
                <XCircle className="h-5 w-5 text-rose-600" />
              )}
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
