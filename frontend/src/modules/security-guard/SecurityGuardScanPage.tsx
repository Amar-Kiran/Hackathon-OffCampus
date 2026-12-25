import React, { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  CheckCircle2,
  XCircle,
  ShieldCheck,
  LogOut,
  LogIn,
  UserCircle2,
  RotateCcw,
  Search,
  AlertTriangle,
} from 'lucide-react';
import { useRole } from '@/context/RoleContext';
import { api, extractErrorMessage } from '@/services/api';
import { QrCameraScanner } from '@/components/qr/QrComponents';
import { useToast } from '@/components/shared/Toast';
import { PageHeader, StatusBadge } from '@/components/shared/Common';
import { Button, Card, Input, Label, Modal, Select } from '@/components/ui/Primitives';
import { formatDateTime } from '@/utils/format';

export function SecurityGuardScanPage() {
  const { persona } = useRole();
  const queryClient = useQueryClient();
  const { notify } = useToast();

  const [cameraActive, setCameraActive] = useState(false);
  const [scanMode, setScanMode] = useState<'AUTO' | 'EXIT' | 'RETURN'>('AUTO');
  const [manualInput, setManualInput] = useState('');
  const [notes, setNotes] = useState('');
  const [verification, setVerification] = useState<any>(null);
  const [confirmAction, setConfirmAction] = useState<'EXIT' | 'RETURN' | null>(null);
  const [receipt, setReceipt] = useState<any>(null);

  const validateMutation = useMutation({
    mutationFn: async (qrData: string) =>
      (
        await api.post('/outpasses/verify-qr', {
          qrData: qrData.trim(),
          expectedType: scanMode,
        })
      ).data.data,
    onSuccess: (data) => {
      setReceipt(null);
      setVerification(data);
      notify(data.message, data.valid ? 'success' : 'error');
    },
    onError: (err) => {
      setVerification(null);
      notify(extractErrorMessage(err, 'Unable to validate outpass QR.'), 'error');
    },
  });

  const confirmMutation = useMutation({
    mutationFn: async (actionType: 'EXIT' | 'RETURN') => {
      const outpassId = verification?.outpass?.id;
      if (!outpassId) throw new Error('No outpass selected.');
      const endpoint =
        actionType === 'EXIT'
          ? `/outpasses/${outpassId}/verify-exit`
          : `/outpasses/${outpassId}/verify-return`;
      return (
        await api.post(endpoint, {
          securityGuardProfileId: persona?.profileId || 'grd-1',
          verifiedByUserId: persona?.userId || 'usr-grd-1',
          notes:
            notes.trim() ||
            (actionType === 'EXIT'
              ? 'Student exit verified at campus gate.'
              : 'Student return verified at campus gate.'),
        })
      ).data;
    },
    onSuccess: (res, actionType) => {
      setConfirmAction(null);
      setVerification(null);
      setReceipt({ ...res.data, actionType, message: res.message });
      setNotes('');
      setManualInput('');
      notify(res.message || 'Verification recorded!', 'success');
      queryClient.invalidateQueries({ queryKey: ['security-guard-dashboard'] });
      queryClient.invalidateQueries({ queryKey: ['outpass-verifications'] });
      queryClient.invalidateQueries({ queryKey: ['outpasses'] });
    },
    onError: (err) => {
      setConfirmAction(null);
      notify(extractErrorMessage(err, 'Could not record verification.'), 'error');
    },
  });

  const resetAll = () => {
    setCameraActive(false);
    setVerification(null);
    setReceipt(null);
    setConfirmAction(null);
    setNotes('');
    setManualInput('');
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Scan Outpass QR"
        description="Use the in-app camera to validate approved digital outpasses and confirm student exits or returns."
        actions={
          (verification || receipt) && (
            <Button variant="outline" onClick={resetAll}>
              <RotateCcw className="h-4 w-4" /> Scan Next Pass
            </Button>
          )
        }
      />

      {/* Prominent Two-Stage Scanner Mode Selector */}
      {!receipt && (
        <div className="grid gap-3 sm:grid-cols-2">
          <button
            type="button"
            onClick={() => {
              setCameraActive(false);
              setScanMode('EXIT');
            }}
            className={`flex items-center justify-between rounded-2xl border-2 p-4 text-left transition-all ${
              scanMode === 'EXIT'
                ? 'border-amber-500 bg-amber-50 shadow-sm'
                : 'border-slate-200 bg-white hover:border-amber-300'
            }`}
          >
            <div>
              <p className="text-xs font-bold uppercase tracking-wide text-amber-700">Stage 1 · Leaving Campus</p>
              <p className="mt-0.5 text-base font-extrabold text-slate-900">Select OUT-SCAN Mode</p>
              <p className="text-xs text-slate-500">Then click Start Scanning below to verify exit</p>
            </div>
            <div className="rounded-xl bg-amber-500 p-3 text-slate-950">
              <LogOut className="h-5 w-5" />
            </div>
          </button>

          <button
            type="button"
            onClick={() => {
              setCameraActive(false);
              setScanMode('RETURN');
            }}
            className={`flex items-center justify-between rounded-2xl border-2 p-4 text-left transition-all ${
              scanMode === 'RETURN'
                ? 'border-emerald-600 bg-emerald-50 shadow-sm'
                : 'border-slate-200 bg-white hover:border-emerald-300'
            }`}
          >
            <div>
              <p className="text-xs font-bold uppercase tracking-wide text-emerald-700">Stage 2 · Returning to Campus</p>
              <p className="mt-0.5 text-base font-extrabold text-slate-900">Select IN-SCAN Mode</p>
              <p className="text-xs text-slate-500">Then click Start Scanning below to verify return</p>
            </div>
            <div className="rounded-xl bg-emerald-600 p-3 text-white">
              <LogIn className="h-5 w-5" />
            </div>
          </button>
        </div>
      )}

      {/* Receipt Confirmation Screen */}
      {receipt && (
        <Card className="border-2 border-emerald-300 bg-emerald-50/70 p-6 sm:p-8">
          <div className="mx-auto max-w-xl text-center">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-emerald-600 text-white shadow-sm">
              <CheckCircle2 className="h-9 w-9" />
            </div>
            <h2 className="mt-4 text-2xl font-extrabold text-emerald-950">
              {receipt.actionType === 'EXIT' ? 'Student Exit Verified' : 'Student Return Verified'}
            </h2>
            <p className="mt-1 text-sm font-medium text-emerald-800">{receipt.message}</p>

            <div className="mt-6 grid gap-3 rounded-xl border border-emerald-200 bg-white p-5 text-left text-xs sm:grid-cols-2">
              <p><strong>Student Name:</strong> {receipt.outpass?.student?.user?.fullName || '—'}</p>
              <p><strong>Student ID:</strong> {receipt.outpass?.student?.studentId || '—'}</p>
              <p><strong>Outpass ID:</strong> {receipt.outpass?.outpassCode}</p>
              <p><strong>Verification Type:</strong> <StatusBadge status={receipt.actionType} /></p>
              <p><strong>Verified At:</strong> {formatDateTime(receipt.verification?.verifiedAt)}</p>
              <p><strong>Verified By:</strong> {receipt.guardName} ({receipt.guardId})</p>
              <p className="sm:col-span-2"><strong>Gate:</strong> {receipt.gateLocation}</p>
            </div>

            <Button onClick={resetAll} size="lg" className="mt-6">
              <QrCodeIcon /> Scan Another Outpass
            </Button>
          </div>
        </Card>
      )}

      {/* Main Scanner + Verification Result Grid */}
      {!receipt && (
        <div className="grid gap-6 lg:grid-cols-2">
          {/* Left: Camera-only Scanner */}
          <Card className="p-5 sm:p-6">
            <div className="mb-4 flex items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-slate-900">Gate Camera Scanner</h3>
                <p className="text-xs text-slate-500">Camera-only live scan (gallery upload disabled)</p>
              </div>
              <div className="w-36">
                <Select value={scanMode} onChange={(e) => setScanMode(e.target.value as any)}>
                  <option value="AUTO">Auto Detect</option>
                  <option value="EXIT">Exit Only</option>
                  <option value="RETURN">Return Only</option>
                </Select>
              </div>
            </div>

            <QrCameraScanner
              active={cameraActive}
              onToggle={setCameraActive}
              onScan={(text) => validateMutation.mutate(text)}
              startLabel={
                verification
                  ? 'Scan Again'
                  : scanMode === 'EXIT'
                  ? 'Start OUT-SCAN Camera'
                  : scanMode === 'RETURN'
                  ? 'Start IN-SCAN Camera'
                  : 'Start Scanning'
              }
            />

            {/* Lookup by Outpass ID / Demo token for desktop testing */}
            <div className="mt-5 border-t border-slate-200 pt-4">
              <Label htmlFor="guard-outpass-lookup">
                Verify by Outpass ID or QR Token (no-camera fallback)
              </Label>
              <div className="flex gap-2">
                <Input
                  id="guard-outpass-lookup"
                  value={manualInput}
                  onChange={(e) => setManualInput(e.target.value)}
                  placeholder="e.g., OP-2026-0038 or OP-2026-0044"
                />
                <Button
                  variant="secondary"
                  disabled={!manualInput.trim() || validateMutation.isPending}
                  onClick={() => validateMutation.mutate(manualInput)}
                >
                  <Search className="h-4 w-4" /> Validate
                </Button>
              </div>
              <p className="mt-2 text-[11px] text-slate-500">
                Demo test IDs: <code>OP-2026-0038</code> (Approved, ready for exit) ·{' '}
                <code>OP-2026-0044</code> (Exited, ready for return) ·{' '}
                <code>OP-2026-0029</code> (Expired) · <code>OP-2026-0035</code> (Rejected)
              </p>
            </div>
          </Card>

          {/* Right: Validation Result Panel */}
          <Card className="p-5 sm:p-6">
            {!verification ? (
              <div className="flex h-full min-h-[360px] flex-col items-center justify-center text-center text-slate-500">
                <div className="rounded-2xl bg-slate-100 p-4">
                  <ShieldCheck className="h-10 w-10 text-slate-400" />
                </div>
                <h3 className="mt-4 text-base font-bold text-slate-800">Ready to Verify</h3>
                <p className="mt-1 max-w-xs text-xs text-slate-500">
                  Scan a student&apos;s approved digital outpass QR code or enter an Outpass ID to inspect student details and authorize exit or return.
                </p>
              </div>
            ) : (
              <div className="space-y-5">
                {/* Status Banner */}
                <div
                  className={`flex items-start gap-3 rounded-xl border-2 p-4 ${
                    verification.valid
                      ? 'border-emerald-300 bg-emerald-50 text-emerald-950'
                      : 'border-rose-300 bg-rose-50 text-rose-950'
                  }`}
                >
                  {verification.valid ? (
                    <CheckCircle2 className="mt-0.5 h-6 w-6 shrink-0 text-emerald-600" />
                  ) : (
                    <XCircle className="mt-0.5 h-6 w-6 shrink-0 text-rose-600" />
                  )}
                  <div>
                    <p className="text-sm font-extrabold">
                      {verification.valid ? 'VALID OUTPASS' : 'INVALID / DENIED'}
                    </p>
                    <p className="mt-0.5 text-xs">{verification.message}</p>
                  </div>
                </div>

                {verification.outpass && (
                  <>
                    {/* Student Header */}
                    <div className="flex items-center gap-4 rounded-xl border border-slate-200 bg-slate-50 p-4">
                      {verification.outpass.student?.user?.avatarUrl ? (
                        <img
                          src={verification.outpass.student.user.avatarUrl}
                          alt="Student"
                          className="h-16 w-16 rounded-xl object-cover"
                        />
                      ) : (
                        <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-xl bg-navy-900 text-white">
                          <UserCircle2 className="h-9 w-9" />
                        </div>
                      )}
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-bold text-navy-700">{verification.outpass.outpassCode}</p>
                        <h4 className="truncate text-lg font-extrabold text-slate-900">
                          {verification.outpass.student?.user?.fullName || 'Student'}
                        </h4>
                        <p className="text-xs text-slate-600">
                          {verification.outpass.student?.studentId} ·{' '}
                          {verification.outpass.student?.department?.name} · Year{' '}
                          {verification.outpass.student?.year}
                        </p>
                      </div>
                      <StatusBadge status={verification.outpass.status} />
                    </div>

                    {/* Details */}
                    <div className="grid gap-3 rounded-xl border border-slate-200 p-4 text-xs sm:grid-cols-2">
                      <div>
                        <p className="font-semibold text-slate-500">Destination</p>
                        <p className="mt-0.5 font-bold text-slate-900">{verification.outpass.destination}</p>
                      </div>
                      <div>
                        <p className="font-semibold text-slate-500">Reason</p>
                        <p className="mt-0.5 font-medium text-slate-800">{verification.outpass.reason}</p>
                      </div>
                      <div>
                        <p className="font-semibold text-slate-500">Approved Departure</p>
                        <p className="mt-0.5 font-medium text-slate-800">{formatDateTime(verification.outpass.departureAt)}</p>
                      </div>
                      <div>
                        <p className="font-semibold text-slate-500">Expected Return</p>
                        <p className="mt-0.5 font-medium text-slate-800">{formatDateTime(verification.outpass.expectedReturnAt)}</p>
                      </div>
                      <div>
                        <p className="font-semibold text-slate-500">Warden / Approver</p>
                        <p className="mt-0.5 font-medium text-slate-800">
                          {verification.outpass.approver?.fullName || 'Pending / Not Approved'}
                        </p>
                      </div>
                      <div>
                        <p className="font-semibold text-slate-500">Gate Activity</p>
                        <p className="mt-0.5 text-slate-700">
                          {verification.outpass.exitedAt
                            ? `Exited: ${formatDateTime(verification.outpass.exitedAt)}`
                            : 'Not yet exited'}
                        </p>
                      </div>
                    </div>

                    {/* Optional Guard Remarks + Action */}
                    {verification.valid && verification.recommendedAction !== 'NONE' && (
                      <div className="space-y-3">
                        <div>
                          <Label>Optional Gate Remarks</Label>
                          <Input
                            value={notes}
                            onChange={(e) => setNotes(e.target.value)}
                            placeholder="e.g., Physical ID checked at Main Gate"
                          />
                        </div>
                        {verification.recommendedAction === 'EXIT' ? (
                          <Button
                            size="lg"
                            variant="success"
                            className="w-full py-3 text-base font-bold"
                            onClick={() => setConfirmAction('EXIT')}
                          >
                            <LogOut className="h-5 w-5" /> Confirm Student Exit
                          </Button>
                        ) : (
                          <Button
                            size="lg"
                            className="w-full py-3 text-base font-bold"
                            onClick={() => setConfirmAction('RETURN')}
                          >
                            <LogIn className="h-5 w-5" /> Confirm Student Return
                          </Button>
                        )}
                      </div>
                    )}

                    {!verification.valid && (
                      <div className="flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50/70 px-3 py-2 text-xs font-semibold text-rose-800">
                        <AlertTriangle className="h-4 w-4 shrink-0" />
                        Exit/Return authorization is blocked for invalid outpasses.
                      </div>
                    )}
                  </>
                )}
              </div>
            )}
          </Card>
        </div>
      )}

      {/* Confirmation Dialog */}
      <Modal
        open={Boolean(confirmAction)}
        onClose={() => setConfirmAction(null)}
        title={confirmAction === 'EXIT' ? 'Confirm Student Exit?' : 'Confirm Student Return?'}
        subtitle={
          verification?.outpass
            ? `${verification.outpass.student?.user?.fullName} (${verification.outpass.outpassCode})`
            : undefined
        }
      >
        <div className="space-y-4 text-sm text-slate-700">
          <p>
            Please confirm that you have verified the student&apos;s identity and wish to permanently record this{' '}
            <strong>{confirmAction === 'EXIT' ? 'campus EXIT' : 'campus RETURN'}</strong> under{' '}
            <strong>{persona?.displayName}</strong>.
          </p>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setConfirmAction(null)}>
              Cancel
            </Button>
            <Button
              variant={confirmAction === 'EXIT' ? 'success' : 'primary'}
              disabled={confirmMutation.isPending}
              onClick={() => confirmAction && confirmMutation.mutate(confirmAction)}
            >
              {confirmMutation.isPending
                ? 'Recording...'
                : confirmAction === 'EXIT'
                ? 'Yes, Record Exit'
                : 'Yes, Record Return'}
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}

function QrCodeIcon() {
  return <RotateCcw className="h-4 w-4" />;
}
