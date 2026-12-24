import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { QrCode, AlertTriangle, CheckCircle2, History, ShieldCheck } from 'lucide-react';
import { useRole } from '@/context/RoleContext';
import { api, extractErrorMessage } from '@/services/api';
import { QrCameraScanner } from '@/components/qr/QrComponents';
import { useToast } from '@/components/shared/Toast';
import { ErrorState, LoadingState, PageHeader, StatCard, StatusBadge } from '@/components/shared/Common';
import { Button, Card, Input, Label } from '@/components/ui/Primitives';
import { formatDateTime } from '@/utils/format';

export function StudentAttendancePage() {
  const { persona } = useRole();
  const studentProfileId = persona?.profileId || 'stu-1';
  const queryClient = useQueryClient();
  const { notify } = useToast();

  const [scannerOpen, setScannerOpen] = useState(false);
  const [cameraActive, setCameraActive] = useState(false);
  const [tokenInput, setTokenInput] = useState('');
  const [lastResult, setLastResult] = useState<{ ok: boolean; message: string } | null>(null);

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['student-attendance', studentProfileId],
    queryFn: async () => (await api.get(`/attendance/student/${studentProfileId}`)).data.data,
  });

  const verifyMutation = useMutation({
    mutationFn: async (rawPayload: string) => {
      let endpoint = '/attendance/qr/verify';
      try {
        if (rawPayload.trim().startsWith('{')) {
          const parsed = JSON.parse(rawPayload);
          if (parsed.kind === 'INDIVIDUAL') endpoint = '/attendance/individual-qr/verify';
        } else if (rawPayload.trim().startsWith('ind_')) {
          endpoint = '/attendance/individual-qr/verify';
        }
      } catch {
        // default classroom verify
      }
      const res = await api.post(endpoint, {
        token: rawPayload.trim(),
        studentProfileId,
      });
      return res.data;
    },
    onSuccess: (res) => {
      setLastResult({ ok: true, message: res.message || 'Attendance marked successfully!' });
      notify(res.message || 'Attendance verified!', 'success');
      setTokenInput('');
      queryClient.invalidateQueries({ queryKey: ['student-attendance', studentProfileId] });
      queryClient.invalidateQueries({ queryKey: ['student-dashboard', studentProfileId] });
    },
    onError: (err) => {
      const msg = extractErrorMessage(err, 'QR verification failed.');
      setLastResult({ ok: false, message: msg });
      notify(msg, 'error');
    },
  });

  if (isLoading) return <LoadingState message="Loading attendance summary..." />;
  if (error || !data) return <ErrorState message={extractErrorMessage(error)} onRetry={refetch} />;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Smart Attendance"
        description="Scan your faculty's live 60-second classroom QR or individual QR using the in-app camera."
        actions={
          <Button
            onClick={() => {
              setScannerOpen((v) => !v);
              if (scannerOpen) setCameraActive(false);
            }}
          >
            <QrCode className="h-4 w-4" />
            {scannerOpen ? 'Hide QR Scanner' : 'Scan Attendance QR'}
          </Button>
        }
      />

      {/* Scanner Panel (Camera-Only, NO gallery upload) */}
      {scannerOpen && (
        <Card className="border-navy-200 p-6">
          <div className="grid gap-6 lg:grid-cols-2">
            <div>
              <h3 className="text-base font-bold text-slate-900">In-App Camera Scanner</h3>
              <p className="mb-4 text-xs text-slate-500">
                Point your camera at the QR displayed on the classroom screen or faculty device. Gallery upload is disabled.
              </p>
              <QrCameraScanner
                active={cameraActive}
                onToggle={setCameraActive}
                onScan={(text) => verifyMutation.mutate(text)}
              />
            </div>

            <div className="flex flex-col justify-between gap-4 rounded-xl border border-slate-200 bg-slate-50 p-5">
              <div className="space-y-3">
                <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
                  <ShieldCheck className="h-4 w-4 text-navy-700" />
                  Server-Side Security Verification
                </div>
                <ul className="space-y-1.5 text-xs text-slate-600">
                  <li>• Tokens expire strictly after <strong>60 seconds</strong> (server clock).</li>
                  <li>• Class, section, and enrollment are validated on every scan.</li>
                  <li>• Individual QRs are <strong>student-bound & single-use</strong>.</li>
                  <li>• Duplicate attendance for the same session is rejected.</li>
                </ul>

                {lastResult && (
                  <div
                    className={`rounded-xl border px-3.5 py-2.5 text-xs font-medium ${
                      lastResult.ok
                        ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                        : 'border-rose-200 bg-rose-50 text-rose-800'
                    }`}
                  >
                    {lastResult.ok ? '✓ ' : '✕ '}
                    {lastResult.message}
                  </div>
                )}

                <div className="border-t border-slate-200 pt-3">
                  <Label htmlFor="demo-qr-token">
                    Demo Testing Token Input (for devices without a webcam)
                  </Label>
                  <div className="flex gap-2">
                    <Input
                      id="demo-qr-token"
                      value={tokenInput}
                      onChange={(e) => setTokenInput(e.target.value)}
                      placeholder="Paste copied session QR token..."
                    />
                    <Button
                      variant="secondary"
                      disabled={!tokenInput.trim() || verifyMutation.isPending}
                      onClick={() => verifyMutation.mutate(tokenInput)}
                    >
                      Verify
                    </Button>
                  </div>
                  <p className="mt-1 text-[11px] text-slate-400">
                    Camera scanning prevents gallery image uploads. Note: this demo input is provided strictly to test API verification on desktops without cameras.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </Card>
      )}

      {/* KPIs */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Overall Percentage"
          value={`${data.overallPercentage}%`}
          hint={data.overallPercentage >= 75 ? 'Meets 75% requirement' : 'Below 75% threshold'}
          icon={QrCode}
          tone={data.overallPercentage >= 75 ? 'emerald' : 'rose'}
        />
        <StatCard label="Total Lectures" value={data.totalSessions} icon={History} tone="navy" />
        <StatCard label="Present Count" value={data.totalPresent} icon={CheckCircle2} tone="emerald" />
        <StatCard label="Absent Count" value={data.totalAbsent} icon={AlertTriangle} tone={data.totalAbsent > 0 ? 'amber' : 'emerald'} />
      </div>

      {/* Subject-wise breakdown */}
      <Card className="p-5">
        <h3 className="mb-4 text-base font-bold text-slate-900">Subject-wise Attendance</h3>
        <div className="grid gap-4 md:grid-cols-2">
          {data.subjects.map((sub: any) => (
            <div
              key={sub.subjectId}
              className={`rounded-xl border p-4 ${
                sub.shortage ? 'border-rose-200 bg-rose-50/40' : 'border-slate-200 bg-slate-50/50'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-xs font-bold uppercase text-navy-700">{sub.code}</p>
                  <p className="text-sm font-bold text-slate-900">{sub.name}</p>
                </div>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${
                    sub.shortage ? 'bg-rose-100 text-rose-700' : 'bg-emerald-100 text-emerald-800'
                  }`}
                >
                  {sub.percentage}%
                </span>
              </div>
              <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-slate-200">
                <div
                  className={`h-full rounded-full ${sub.shortage ? 'bg-rose-500' : 'bg-emerald-600'}`}
                  style={{ width: `${Math.min(100, sub.percentage)}%` }}
                />
              </div>
              <div className="mt-2 flex items-center justify-between text-xs text-slate-600">
                <span>
                  Present: <strong>{sub.present}</strong> · Absent: <strong>{sub.absent}</strong> / {sub.total}
                </span>
                {sub.shortage && (
                  <span className="inline-flex items-center gap-1 font-semibold text-rose-700">
                    <AlertTriangle className="h-3.5 w-3.5" /> Shortage
                  </span>
                )}
              </div>
            </div>
          ))}
        </div>
      </Card>

      {/* Date-wise history */}
      <Card className="p-5">
        <h3 className="mb-4 text-base font-bold text-slate-900">Date-wise Attendance History</h3>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 text-slate-500">
              <tr>
                <th className="py-2.5 pr-4 font-semibold">Date & Time</th>
                <th className="py-2.5 pr-4 font-semibold">Subject</th>
                <th className="py-2.5 pr-4 font-semibold">Lecture Topic</th>
                <th className="py-2.5 pr-4 font-semibold">Status</th>
                <th className="py-2.5 font-semibold">Attendance Source</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.history.map((row: any) => (
                <tr key={row.id}>
                  <td className="py-3 pr-4 text-slate-600 whitespace-nowrap">{formatDateTime(row.lectureDate)}</td>
                  <td className="py-3 pr-4 font-semibold text-slate-900">
                    {row.subjectCode} <span className="font-normal text-slate-500">· {row.subjectName}</span>
                  </td>
                  <td className="py-3 pr-4 text-slate-600">{row.lectureTopic}</td>
                  <td className="py-3 pr-4">
                    <StatusBadge status={row.status} />
                  </td>
                  <td className="py-3">
                    <StatusBadge status={row.source} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
