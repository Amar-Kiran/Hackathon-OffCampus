import React, { useEffect, useState } from 'react';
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
  WifiOff,
  ClipboardCheck,
  RefreshCw,
} from 'lucide-react';
import { useRole } from '@/context/RoleContext';
import { api, extractErrorMessage } from '@/services/api';
import { QrCameraScanner } from '@/components/qr/QrComponents';
import { useToast } from '@/components/shared/Toast';
import { PageHeader, StatusBadge } from '@/components/shared/Common';
import { Button, Card, Input, Label, Modal, Select, Textarea } from '@/components/ui/Primitives';
import { formatDateTime } from '@/utils/format';

function makeIdemKey(prefix: string) {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

const GATES = ['Main Campus Gate', 'North Gate', 'Hostel Gate', 'South Gate', 'Emergency Gate'];

const EXCEPTION_OPTIONS = [
  { value: 'NO_SMARTPHONE', label: 'No Smartphone' },
  { value: 'DEAD_BATTERY', label: 'Phone Battery Dead' },
  { value: 'LOST_PHONE', label: 'Lost Phone' },
  { value: 'QR_UNREADABLE', label: 'QR Screen Damaged / Unreadable' },
  { value: 'ALTERNATIVE_GATE', label: 'Returned via Alternative Gate' },
  { value: 'ASSISTED_RETURN', label: 'Assisted Return' },
  { value: 'LATE_RETURN', label: 'Late Return' },
  { value: 'MEDICAL_EMERGENCY', label: 'Medical Emergency' },
  { value: 'OTHER', label: 'Other Valid Exception' },
];

export function SecurityGuardScanPage() {
  const { persona } = useRole();
  const queryClient = useQueryClient();
  const { notify } = useToast();

  const [online, setOnline] = useState(typeof navigator !== 'undefined' ? navigator.onLine : true);
  const [cameraActive, setCameraActive] = useState(false);
  const [scanMode, setScanMode] = useState<'AUTO' | 'EXIT' | 'RETURN'>('AUTO');
  const [gateLocation, setGateLocation] = useState('Main Campus Gate');
  const [manualInput, setManualInput] = useState('');
  const [notes, setNotes] = useState('');
  const [verification, setVerification] = useState<any>(null);
  const [verificationMethod, setVerificationMethod] = useState<'QR' | 'MANUAL' | 'ASSISTED_RETURN'>('QR');
  const [exceptionType, setExceptionType] = useState('DEAD_BATTERY');
  const [exceptionReason, setExceptionReason] = useState('');
  const [identityChecked, setIdentityChecked] = useState(false);
  const [confirmAction, setConfirmAction] = useState<'EXIT' | 'RETURN' | null>(null);
  const [confirmIdemKey, setConfirmIdemKey] = useState('');
  const [timeoutStateNotice, setTimeoutStateNotice] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<any>(null);

  useEffect(() => {
    const on = () => setOnline(true);
    const off = () => {
      setOnline(false);
      setCameraActive(false);
    };
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    return () => {
      window.removeEventListener('online', on);
      window.removeEventListener('offline', off);
    };
  }, []);

  const validateMutation = useMutation({
    mutationFn: async ({ qrData, method }: { qrData: string; method: 'QR' | 'MANUAL' }) => {
      if (!online) {
        throw new Error('No internet connection. Offline verification against stale QR data is disabled for security.');
      }
      return {
        data: (
          await api.post('/outpasses/verify-qr', {
            qrData: qrData.trim(),
            expectedType: scanMode,
            gateLocation,
          })
        ).data.data,
        method,
      };
    },
    onSuccess: ({ data, method }) => {
      setReceipt(null);
      setTimeoutStateNotice(null);
      setIdentityChecked(false);
      setVerificationMethod(method);
      setVerification(data);
      setConfirmIdemKey(makeIdemKey('gate'));
      notify(data.message, data.valid ? 'success' : 'error');
    },
    onError: (err) => {
      setVerification(null);
      notify(extractErrorMessage(err, 'Unable to validate outpass QR.'), 'error');
    },
  });

  const confirmMutation = useMutation({
    mutationFn: async (actionType: 'EXIT' | 'RETURN') => {
      if (!online) {
        throw new Error('Connection lost. Do NOT let student proceed unrecorded — reconnect and re-check status.');
      }
      const outpassId = verification?.outpass?.id;
      if (!outpassId) throw new Error('No outpass selected.');
      const endpoint =
        actionType === 'EXIT'
          ? `/outpasses/${outpassId}/verify-exit`
          : `/outpasses/${outpassId}/verify-return`;
      return (
        await api.post(endpoint, {
          gateLocation,
          verificationMethod,
          identityChecked,
          idempotencyKey: confirmIdemKey || makeIdemKey('gate'),
          ...(verificationMethod !== 'QR'
            ? { exceptionType, exceptionReason: exceptionReason.trim() || notes.trim() }
            : {}),
          notes:
            notes.trim() ||
            (actionType === 'EXIT'
              ? `Student identity verified and exit confirmed (${verificationMethod}) at ${gateLocation}.`
              : `Student identity verified and return confirmed (${verificationMethod}) at ${gateLocation}.`),
        })
      ).data;
    },
    onSuccess: (res, actionType) => {
      setConfirmAction(null);
      setVerification(null);
      setTimeoutStateNotice(null);
      setReceipt({ ...res.data, actionType, message: res.message });
      setNotes('');
      setExceptionReason('');
      setManualInput('');
      setIdentityChecked(false);
      notify(res.message || 'Verification recorded!', 'success');
      queryClient.invalidateQueries({ queryKey: ['security-guard-dashboard'] });
      queryClient.invalidateQueries({ queryKey: ['outpass-verifications'] });
      queryClient.invalidateQueries({ queryKey: ['outpasses'] });
      queryClient.invalidateQueries({ queryKey: ['outpass-monitoring'] });
    },
    onError: (err: any) => {
      setConfirmAction(null);
      const msg = extractErrorMessage(err, 'Could not record verification.');
      if (!err?.response || err?.code === 'ECONNABORTED') {
        setTimeoutStateNotice(
          'Network timeout or disconnection occurred. Click "Refresh Outpass State" to verify whether the action was saved before retrying.'
        );
      }
      notify(msg, 'error');
    },
  });

  const refreshOutpassState = async () => {
    const id = verification?.outpass?.id;
    if (!id) return;
    try {
      const fresh = (await api.get(`/outpasses/${id}`)).data.data;
      setTimeoutStateNotice(`Latest server status retrieved: ${fresh.status}.`);
      setVerification((prev: any) => (prev ? { ...prev, outpass: { ...prev.outpass, ...fresh } } : prev));
      if (fresh.status === 'EXITED' && verification.recommendedAction === 'EXIT') {
        setVerification((prev: any) => ({ ...prev, valid: false, recommendedAction: 'NONE', message: 'Exit is already recorded on the server.' }));
      }
      if ((fresh.status === 'COMPLETED' || fresh.status === 'RETURNED') && verification.recommendedAction === 'RETURN') {
        setVerification((prev: any) => ({ ...prev, valid: false, recommendedAction: 'NONE', message: 'Return is already recorded on the server.' }));
      }
    } catch (e) {
      notify(extractErrorMessage(e, 'Unable to reach server.'), 'error');
    }
  };

  const resetAll = () => {
    setCameraActive(false);
    setVerification(null);
    setReceipt(null);
    setConfirmAction(null);
    setTimeoutStateNotice(null);
    setIdentityChecked(false);
    setVerificationMethod('QR');
    setExceptionReason('');
    setNotes('');
    setManualInput('');
  };

  const requiresManualReason = verificationMethod !== 'QR';
  const canOpenConfirm =
    Boolean(verification?.valid && verification?.recommendedAction !== 'NONE') &&
    identityChecked &&
    (!requiresManualReason || exceptionReason.trim().length >= 5) &&
    online;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Scan Outpass QR"
        description="On-demand camera scanner with strict server validation, mandatory student ID verification, and manual exception workflow."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Select value={gateLocation} onChange={(e) => setGateLocation(e.target.value)} className="w-48">
              {GATES.map((g) => (
                <option key={g} value={g}>{g}</option>
              ))}
            </Select>
            {(verification || receipt) && (
              <Button variant="outline" onClick={resetAll}>
                <RotateCcw className="h-4 w-4" /> Scan Next Pass
              </Button>
            )}
          </div>
        }
      />

      {!online && (
        <div className="flex items-center gap-3 rounded-xl border-2 border-rose-300 bg-rose-50 px-4 py-3 text-xs font-semibold text-rose-900">
          <WifiOff className="h-5 w-5 shrink-0 text-rose-600" />
          <div>
            <p className="font-bold">Internet Disconnected — Gate Verification Paused</p>
            <p>Do not rely on stale QR screenshots offline. Wait for connectivity or follow the college paper emergency log &amp; contact the Warden by phone.</p>
          </div>
        </div>
      )}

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
              <p><strong>Method:</strong> {receipt.verification?.verificationMethod || 'QR'}</p>
              <p><strong>Gate:</strong> {receipt.gateLocation}</p>
              <p><strong>Verified At:</strong> {formatDateTime(receipt.verification?.verifiedAt)}</p>
              <p><strong>Verified By:</strong> {receipt.guardName} ({receipt.guardId})</p>
            </div>

            <Button onClick={resetAll} size="lg" className="mt-6">
              <RotateCcw className="h-4 w-4" /> Scan Another Outpass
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
                <p className="text-xs text-slate-500">Camera starts only on demand &amp; shuts off immediately after scan</p>
              </div>
              <div className="w-36">
                <Select
                  value={scanMode}
                  onChange={(e) => {
                    setCameraActive(false);
                    setScanMode(e.target.value as any);
                  }}
                >
                  <option value="AUTO">Auto Detect</option>
                  <option value="EXIT">Exit Only</option>
                  <option value="RETURN">Return Only</option>
                </Select>
              </div>
            </div>

            <QrCameraScanner
              active={cameraActive}
              onToggle={(next) => {
                if (next && !online) {
                  notify('Cannot scan while offline.', 'error');
                  return;
                }
                setCameraActive(next);
              }}
              onScan={(text) => validateMutation.mutate({ qrData: text, method: 'QR' })}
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

            {/* Manual Exception Lookup (No smartphone / Dead battery / Lost phone) */}
            <div className="mt-5 border-t border-slate-200 pt-4">
              <Label htmlFor="guard-outpass-lookup">
                Manual Exception Lookup (Outpass ID / Token — Phone Dead or Missing)
              </Label>
              <div className="flex gap-2">
                <Input
                  id="guard-outpass-lookup"
                  value={manualInput}
                  onChange={(e) => setManualInput(e.target.value)}
                  placeholder="e.g., OP-2026-0038"
                />
                <Button
                  variant="secondary"
                  disabled={!manualInput.trim() || validateMutation.isPending || !online}
                  onClick={() => validateMutation.mutate({ qrData: manualInput, method: 'MANUAL' })}
                >
                  <Search className="h-4 w-4" /> Lookup
                </Button>
              </div>
              <p className="mt-2 text-[11px] text-slate-500">
                Manual lookups require selecting an exception type, mandatory reason, and explicit ID check before confirmation.
              </p>
            </div>
          </Card>

          {/* Right: Validation Result Panel */}
          <Card className="p-5 sm:p-6">
            {timeoutStateNotice && (
              <div className="mb-4 flex items-start justify-between gap-2 rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900">
                <p>{timeoutStateNotice}</p>
                <Button size="sm" variant="outline" onClick={refreshOutpassState}>
                  <RefreshCw className="h-3.5 w-3.5" /> Refresh Outpass State
                </Button>
              </div>
            )}

            {!verification ? (
              <div className="flex h-full min-h-[360px] flex-col items-center justify-center text-center text-slate-500">
                <div className="rounded-2xl bg-slate-100 p-4">
                  <ShieldCheck className="h-10 w-10 text-slate-400" />
                </div>
                <h3 className="mt-4 text-base font-bold text-slate-800">Ready to Verify</h3>
                <p className="mt-1 max-w-xs text-xs text-slate-500">
                  Scan a student&apos;s approved QR code or use Manual Exception Lookup. Scanning never auto-confirms exit or return.
                </p>
              </div>
            ) : (
              <div className="space-y-4">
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
                      {verification.valid
                        ? verification.isLateReturn
                          ? 'VALID — LATE RETURN FLAGGED'
                          : 'VALID OUTPASS'
                        : `INVALID / DENIED (${verification.verificationStatus || 'REJECTED'})`}
                    </p>
                    <p className="mt-0.5 text-xs">{verification.message}</p>
                  </div>
                </div>

                {verification.outpass && (
                  <>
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
                        <p className="text-xs font-bold text-navy-700">
                          {verification.outpass.outpassCode}
                          {verification.outpass.isEmergency && (
                            <span className="ml-1.5 rounded bg-rose-100 px-1.5 py-0.5 text-[10px] font-bold text-rose-700">
                              EMERGENCY
                            </span>
                          )}
                        </p>
                        <h4 className="truncate text-lg font-extrabold text-slate-900">
                          {verification.outpass.student?.user?.fullName || 'Student'}
                        </h4>
                        <p className="text-xs text-slate-600">
                          {verification.outpass.student?.studentId} · {verification.outpass.student?.department?.name} · Year{' '}
                          {verification.outpass.student?.year}
                        </p>
                      </div>
                      <StatusBadge status={verification.outpass.status} />
                    </div>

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
                          {verification.outpass.approver?.fullName || 'Not Approved'}
                        </p>
                      </div>
                      <div>
                        <p className="font-semibold text-slate-500">Exit Record</p>
                        <p className="mt-0.5 text-slate-700">
                          {verification.outpass.exitedAt
                            ? `${formatDateTime(verification.outpass.exitedAt)} (${verification.outpass.exitGate || 'Gate'})`
                            : 'Not yet exited'}
                        </p>
                      </div>
                    </div>

                    {verification.valid && verification.recommendedAction !== 'NONE' && (
                      <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4">
                        <div className="flex items-center justify-between gap-2">
                          <Label className="mb-0">Verification Method</Label>
                          <Select
                            value={verificationMethod}
                            onChange={(e) => setVerificationMethod(e.target.value as any)}
                            className="w-44"
                          >
                            <option value="QR">QR Scan</option>
                            <option value="MANUAL">Manual Exception</option>
                            {verification.recommendedAction === 'RETURN' && (
                              <option value="ASSISTED_RETURN">Assisted Return</option>
                            )}
                          </Select>
                        </div>

                        {requiresManualReason && (
                          <div className="space-y-2 rounded-lg border border-amber-200 bg-amber-50 p-3">
                            <Label>Exception Type *</Label>
                            <Select value={exceptionType} onChange={(e) => setExceptionType(e.target.value)}>
                              {EXCEPTION_OPTIONS.map((o) => (
                                <option key={o.value} value={o.value}>{o.label}</option>
                              ))}
                            </Select>
                            <Label>Mandatory Exception Reason *</Label>
                            <Textarea
                              rows={2}
                              value={exceptionReason}
                              onChange={(e) => setExceptionReason(e.target.value)}
                              placeholder="Explain why manual/assisted verification is being used (min 5 chars)..."
                            />
                          </div>
                        )}

                        <div>
                          <Label>Optional Gate Remarks</Label>
                          <Input
                            value={notes}
                            onChange={(e) => setNotes(e.target.value)}
                            placeholder="e.g., Physical college ID checked at gate"
                          />
                        </div>

                        <label className="flex cursor-pointer items-start gap-2 rounded-lg border border-navy-200 bg-white p-3 text-xs font-semibold text-slate-800">
                          <input
                            type="checkbox"
                            className="mt-0.5 h-4 w-4 accent-navy-800"
                            checked={identityChecked}
                            onChange={(e) => setIdentityChecked(e.target.checked)}
                          />
                          <span className="inline-flex items-start gap-1.5">
                            <ClipboardCheck className="mt-0.5 h-4 w-4 shrink-0 text-navy-700" />
                            I have physically verified the student&apos;s identity (college ID / approved photo check) matches the details above.
                          </span>
                        </label>

                        {verification.recommendedAction === 'EXIT' ? (
                          <Button
                            size="lg"
                            variant="success"
                            disabled={!canOpenConfirm}
                            className="w-full py-3 text-base font-bold"
                            onClick={() => setConfirmAction('EXIT')}
                          >
                            <LogOut className="h-5 w-5" /> Confirm Student Exit
                          </Button>
                        ) : (
                          <Button
                            size="lg"
                            disabled={!canOpenConfirm}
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

      {/* Explicit Confirmation Dialog */}
      <Modal
        open={Boolean(confirmAction)}
        onClose={() => setConfirmAction(null)}
        title={confirmAction === 'EXIT' ? 'Confirm Student Exit?' : 'Confirm Student Return?'}
        subtitle={
          verification?.outpass
            ? `${verification.outpass.student?.user?.fullName} (${verification.outpass.outpassCode}) · ${gateLocation}`
            : undefined
        }
      >
        <div className="space-y-4 text-sm text-slate-700">
          <p>
            Record permanent <strong>{confirmAction === 'EXIT' ? 'campus EXIT' : 'campus RETURN'}</strong> via{' '}
            <strong>{verificationMethod}</strong> at <strong>{gateLocation}</strong> under guard{' '}
            <strong>{persona?.displayName}</strong>?
          </p>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setConfirmAction(null)}>Cancel</Button>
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
