import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  Clock,
  LogOut,
  LogIn,
  RefreshCw,
  Search,
  ShieldAlert,
  Siren,
  CheckCircle2,
  XCircle,
} from 'lucide-react';
import { api, extractErrorMessage } from '@/services/api';
import { useToast } from '@/components/shared/Toast';
import { EmptyState, ErrorState, LoadingState, PageHeader, StatCard, StatusBadge } from '@/components/shared/Common';
import { Button, Card, Input, Select } from '@/components/ui/Primitives';
import { formatDateTime } from '@/utils/format';

export function OutpassMonitoringPage() {
  const qc = useQueryClient();
  const { notify } = useToast();

  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [gate, setGate] = useState('');
  const [method, setMethod] = useState('');
  const [date, setDate] = useState('');

  const params = new URLSearchParams();
  if (search) params.set('search', search);
  if (status) params.set('status', status);
  if (gate) params.set('gate', gate);
  if (method) params.set('method', method);
  if (date) params.set('date', date);

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['outpass-monitoring', search, status, gate, method, date],
    queryFn: async () => (await api.get(`/outpasses/monitoring?${params.toString()}`)).data.data,
    refetchInterval: 30_000,
  });

  const overdueSweep = useMutation({
    mutationFn: async () => (await api.post('/outpasses/run-overdue-check')).data,
    onSuccess: (res) => {
      notify(res.message || 'Overdue check complete.', 'info');
      qc.invalidateQueries({ queryKey: ['outpass-monitoring'] });
      qc.invalidateQueries({ queryKey: ['notifications'] });
    },
    onError: (err) => notify(extractErrorMessage(err), 'error'),
  });

  if (isLoading) return <LoadingState message="Loading live outpass monitoring..." />;
  if (error) return <ErrorState message={extractErrorMessage(error)} onRetry={refetch} />;

  const counts = data?.counts || {};
  const overdueList: any[] = data?.overdueList || [];
  const recentExits: any[] = data?.recentExits || [];
  const recentReturns: any[] = data?.recentReturns || [];
  const failedAttempts: any[] = data?.failedAttempts || [];
  const records: any[] = data?.records || [];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Live Outpass Monitoring"
        description="Real-time database-backed tracking of campus exits, returns, overdue alerts, emergency passes, and failed QR scans."
        actions={
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={() => refetch()}>
              <RefreshCw className="h-4 w-4" /> Refresh
            </Button>
            <Button
              variant="secondary"
              disabled={overdueSweep.isPending}
              onClick={() => overdueSweep.mutate()}
            >
              <AlertTriangle className="h-4 w-4" />
              {overdueSweep.isPending ? 'Scanning...' : 'Run Overdue Check'}
            </Button>
          </div>
        }
      />

      {/* Live KPI Cards */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <StatCard label="Pending Requests" value={counts.pending ?? 0} icon={Clock} tone="amber" />
        <StatCard label="Awaiting Exit" value={counts.awaitingExit ?? 0} icon={CheckCircle2} tone="navy" />
        <StatCard label="Outside Now" value={counts.outsideNow ?? 0} icon={LogOut} tone="sky" />
        <StatCard label="Overdue Students" value={counts.overdue ?? 0} icon={AlertTriangle} tone="rose" />
        <StatCard label="Failed QR Scans" value={counts.failedScans ?? 0} icon={ShieldAlert} tone="rose" />
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Returning Soon (2h)" value={counts.returningSoon ?? 0} icon={Clock} tone="amber" />
        <StatCard label="Completed Passes" value={counts.completed ?? 0} icon={LogIn} tone="emerald" />
        <StatCard label="Emergency Outpasses" value={counts.emergency ?? 0} icon={Siren} tone="rose" />
        <StatCard label="Rejected / Cancelled" value={(counts.rejected ?? 0) + (counts.cancelled ?? 0)} icon={XCircle} tone="navy" />
      </div>

      {/* Prominent Overdue Alerts */}
      {overdueList.length > 0 && (
        <Card className="border-2 border-rose-300 bg-rose-50/70 p-5">
          <div className="mb-3 flex items-center gap-2 text-rose-900">
            <AlertTriangle className="h-5 w-5 text-rose-600" />
            <h3 className="text-base font-extrabold">Overdue Students Requiring Follow-Up ({overdueList.length})</h3>
          </div>
          <div className="grid gap-3 md:grid-cols-2">
            {overdueList.map((o) => (
              <div key={o.id} className="rounded-xl border border-rose-200 bg-white p-3.5 text-xs">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-bold text-slate-900">
                      {o.student?.user?.fullName || 'Student'} ({o.student?.studentId})
                    </p>
                    <p className="text-rose-700 font-semibold">{o.outpassCode} · {o.lateMinutes} min overdue</p>
                  </div>
                  <StatusBadge status="EXITED" />
                </div>
                <p className="mt-1.5 text-slate-600">Destination: <strong>{o.destination}</strong></p>
                <p className="text-slate-500">Expected: {formatDateTime(o.expectedReturnAt)} · Exit Gate: {o.exitGate || '—'}</p>
                {o.investigationRemarks && (
                  <p className="mt-1.5 rounded bg-amber-50 px-2 py-1 text-amber-900">
                    <strong>Note:</strong> {o.investigationRemarks}
                  </p>
                )}
              </div>
            ))}
          </div>
        </Card>
      )}

      {/* Recent Gate Activity + Failed Attempts */}
      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="p-4">
          <h3 className="mb-3 flex items-center gap-1.5 text-sm font-bold text-slate-900">
            <LogOut className="h-4 w-4 text-amber-600" /> Recent Gate Exits
          </h3>
          {recentExits.length === 0 ? (
            <p className="text-xs text-slate-500">No exits recorded yet.</p>
          ) : (
            <div className="space-y-2 text-xs">
              {recentExits.slice(0, 6).map((v) => (
                <div key={v.id} className="rounded-lg border border-slate-100 bg-slate-50 p-2.5">
                  <p className="font-bold text-slate-900">{v.studentProfile?.user?.fullName || v.outpassRequest?.outpassCode}</p>
                  <p className="text-slate-600">{v.outpassRequest?.outpassCode} · {v.gateLocation || 'Main Gate'} · {v.verificationMethod}</p>
                  <p className="text-[11px] text-slate-400">{formatDateTime(v.verifiedAt)}</p>
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card className="p-4">
          <h3 className="mb-3 flex items-center gap-1.5 text-sm font-bold text-slate-900">
            <LogIn className="h-4 w-4 text-emerald-600" /> Recent Gate Returns
          </h3>
          {recentReturns.length === 0 ? (
            <p className="text-xs text-slate-500">No returns recorded yet.</p>
          ) : (
            <div className="space-y-2 text-xs">
              {recentReturns.slice(0, 6).map((v) => (
                <div key={v.id} className="rounded-lg border border-slate-100 bg-slate-50 p-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <p className="font-bold text-slate-900">{v.studentProfile?.user?.fullName || v.outpassRequest?.outpassCode}</p>
                    {v.lateMinutes ? (
                      <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-800">
                        +{v.lateMinutes}m late
                      </span>
                    ) : null}
                  </div>
                  <p className="text-slate-600">{v.outpassRequest?.outpassCode} · {v.gateLocation || 'Main Gate'} · {v.verificationMethod}</p>
                  <p className="text-[11px] text-slate-400">{formatDateTime(v.verifiedAt)}</p>
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card className="p-4">
          <h3 className="mb-3 flex items-center gap-1.5 text-sm font-bold text-rose-800">
            <ShieldAlert className="h-4 w-4 text-rose-600" /> Failed QR Verification Attempts
          </h3>
          {failedAttempts.length === 0 ? (
            <p className="text-xs text-slate-500">No failed verification attempts logged.</p>
          ) : (
            <div className="space-y-2 text-xs">
              {failedAttempts.slice(0, 6).map((v) => (
                <div key={v.id} className="rounded-lg border border-rose-100 bg-rose-50/60 p-2.5">
                  <p className="font-bold text-rose-900">{v.verificationStatus} · {v.outpassRequest?.outpassCode || 'Unknown'}</p>
                  <p className="line-clamp-2 text-rose-800">{v.notes}</p>
                  <p className="text-[11px] text-rose-500">{formatDateTime(v.verifiedAt)}</p>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>

      {/* Filterable Outpass Table */}
      <Card className="p-4 space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-[200px] flex-1">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search student ID, name, outpass ID, destination..."
              className="pl-9"
            />
          </div>
          <Select value={status} onChange={(e) => setStatus(e.target.value)} className="w-40">
            <option value="">All Statuses</option>
            <option value="PENDING">Pending</option>
            <option value="APPROVED">Approved</option>
            <option value="EXITED">Outside (Exited)</option>
            <option value="OVERDUE">Overdue</option>
            <option value="COMPLETED">Completed</option>
            <option value="REJECTED">Rejected</option>
            <option value="CANCELLED">Cancelled</option>
          </Select>
          <Input value={gate} onChange={(e) => setGate(e.target.value)} placeholder="Gate filter..." className="w-36" />
          <Select value={method} onChange={(e) => setMethod(e.target.value)} className="w-36">
            <option value="">All Methods</option>
            <option value="QR">QR Scan</option>
            <option value="MANUAL">Manual</option>
            <option value="ASSISTED_RETURN">Assisted</option>
            <option value="ADMIN_CORRECTION">Correction</option>
          </Select>
          <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="w-40" />
        </div>

        {records.length === 0 ? (
          <EmptyState title="No matching outpasses" description="Adjust filters to inspect other records." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-2 pr-3">Outpass</th>
                  <th className="py-2 pr-3">Student</th>
                  <th className="py-2 pr-3">Destination</th>
                  <th className="py-2 pr-3">Schedule</th>
                  <th className="py-2 pr-3">Gates / Method</th>
                  <th className="py-2">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {records.map((r) => (
                  <tr key={r.id} className={r.isOverdue ? 'bg-rose-50/40' : ''}>
                    <td className="py-2.5 pr-3 font-bold text-navy-800">
                      {r.outpassCode}
                      {r.isEmergency && (
                        <span className="ml-1.5 rounded bg-rose-100 px-1.5 py-0.5 text-[10px] font-bold text-rose-700">
                          EMERGENCY
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 pr-3">
                      <p className="font-semibold text-slate-900">{r.student?.user?.fullName || '—'}</p>
                      <p className="text-[11px] text-slate-500">{r.student?.studentId} · {r.student?.department?.code}</p>
                    </td>
                    <td className="py-2.5 pr-3 text-slate-700">{r.destination}</td>
                    <td className="py-2.5 pr-3 text-[11px] text-slate-600">
                      <p>Out: {formatDateTime(r.departureAt)}</p>
                      <p>Due: {formatDateTime(r.expectedReturnAt)}</p>
                    </td>
                    <td className="py-2.5 pr-3 text-[11px] text-slate-600">
                      <p>Exit: {r.exitGate || '—'} {r.exitMethod ? `(${r.exitMethod})` : ''}</p>
                      <p>Ret: {r.returnGate || '—'} {r.returnMethod ? `(${r.returnMethod})` : ''}</p>
                    </td>
                    <td className="py-2.5">
                      <StatusBadge status={r.status} />
                      {r.isOverdue && <span className="mt-1 block text-[10px] font-bold text-rose-600">OVERDUE</span>}
                      {r.isLateReturn && <span className="mt-1 block text-[10px] font-bold text-amber-700">Late +{r.lateMinutes}m</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
