import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Search, History } from 'lucide-react';
import { api, extractErrorMessage } from '@/services/api';
import { EmptyState, ErrorState, LoadingState, PageHeader, StatusBadge } from '@/components/shared/Common';
import { Card, Input, Select } from '@/components/ui/Primitives';
import { formatDateTime } from '@/utils/format';

export function OutpassVerificationHistoryPage({ mode = 'guard' }: { mode?: 'guard' | 'admin' }) {
  const [date, setDate] = useState('');
  const [studentId, setStudentId] = useState('');
  const [outpassCode, setOutpassCode] = useState('');
  const [verificationType, setVerificationType] = useState('');
  const [verificationStatus, setVerificationStatus] = useState('');
  const [guardId, setGuardId] = useState('');

  const guardsQuery = useQuery({
    queryKey: ['security-guards'],
    queryFn: async () => (await api.get('/security-guard/guards')).data.data,
    enabled: mode === 'admin',
  });

  const historyQuery = useQuery({
    queryKey: ['outpass-verifications', mode, date, studentId, outpassCode, verificationType, verificationStatus, guardId],
    queryFn: async () => {
      const p = new URLSearchParams();
      if (date) p.set('date', date);
      if (studentId) p.set('studentId', studentId);
      if (outpassCode) p.set('outpassCode', outpassCode);
      if (verificationType) p.set('verificationType', verificationType);
      if (verificationStatus) p.set('verificationStatus', verificationStatus);
      if (guardId) p.set('guardId', guardId);
      const endpoint = mode === 'admin' ? '/admin/outpass-verifications' : '/security-guard/verification-history';
      return (await api.get(`${endpoint}?${p.toString()}`)).data.data;
    },
  });

  if (historyQuery.isLoading) return <LoadingState message="Loading gate verification history..." />;
  if (historyQuery.error) return <ErrorState message={extractErrorMessage(historyQuery.error)} />;

  const items = historyQuery.data || [];

  return (
    <div className="space-y-6">
      <PageHeader
        title={mode === 'admin' ? 'Security Gate Verification Audit' : 'Verification History'}
        description={
          mode === 'admin'
            ? 'Complete audit trail of student exits and returns verified by Security Guards across campus gates.'
            : 'View and filter all recorded campus gate exit and return verifications.'
        }
      />

      <Card className="p-4">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <div className="relative">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <Input
              value={outpassCode}
              onChange={(e) => setOutpassCode(e.target.value)}
              placeholder="Outpass ID..."
              className="pl-9"
            />
          </div>
          <Input
            value={studentId}
            onChange={(e) => setStudentId(e.target.value)}
            placeholder="Student ID or name..."
          />
          <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          <Select value={verificationType} onChange={(e) => setVerificationType(e.target.value)}>
            <option value="">All Types</option>
            <option value="EXIT">Exit</option>
            <option value="RETURN">Return</option>
          </Select>
          {mode === 'admin' ? (
            <Select value={guardId} onChange={(e) => setGuardId(e.target.value)}>
              <option value="">All Guards</option>
              {(guardsQuery.data || []).map((g: any) => (
                <option key={g.id} value={g.id}>
                  {g.user?.fullName} ({g.guardId})
                </option>
              ))}
            </Select>
          ) : (
            <Select value={verificationStatus} onChange={(e) => setVerificationStatus(e.target.value)}>
              <option value="">All Results</option>
              <option value="VALID">Valid (QR)</option>
              <option value="MANUAL_VERIFIED">Manual Verified</option>
              <option value="LATE_RETURN">Late Return</option>
              <option value="EXPIRED">Expired</option>
              <option value="REVOKED">Revoked</option>
              <option value="EARLY_EXIT">Early Exit Blocked</option>
              <option value="REJECTED">Rejected</option>
              <option value="ALREADY_EXITED">Already Exited</option>
              <option value="ALREADY_RETURNED">Already Returned</option>
              <option value="NO_EXIT_FOUND">No Exit Found</option>
              <option value="INVALID">Invalid</option>
            </Select>
          )}
        </div>
      </Card>

      {items.length === 0 ? (
        <EmptyState title="No verification records found" description="Adjust filters or verify an outpass at the gate." />
      ) : (
        <Card className="p-5">
          <div className="mb-3 flex items-center gap-2 text-xs font-bold text-slate-500">
            <History className="h-4 w-4 text-navy-700" /> {items.length} record(s)
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 text-slate-500">
                <tr>
                  <th className="py-2 pr-3 font-semibold">Outpass ID</th>
                  <th className="py-2 pr-3 font-semibold">Student</th>
                  <th className="py-2 pr-3 font-semibold">Destination</th>
                  <th className="py-2 pr-3 font-semibold">Type</th>
                  <th className="py-2 pr-3 font-semibold">Result</th>
                  <th className="py-2 pr-3 font-semibold">Method / Gate</th>
                  <th className="py-2 pr-3 font-semibold">Security Guard</th>
                  <th className="py-2 pr-3 font-semibold">Verified At</th>
                  <th className="py-2 font-semibold">Notes</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {items.map((v: any) => (
                  <tr key={v.id}>
                    <td className="py-3 pr-3 font-bold text-navy-900">{v.outpass?.outpassCode || '—'}</td>
                    <td className="py-3 pr-3">
                      <p className="font-semibold text-slate-900">{v.student?.user?.fullName || '—'}</p>
                      <p className="text-[11px] text-slate-400">{v.student?.studentId}</p>
                    </td>
                    <td className="py-3 pr-3 text-slate-600">{v.outpass?.destination || '—'}</td>
                    <td className="py-3 pr-3"><StatusBadge status={v.verificationType} /></td>
                    <td className="py-3 pr-3">
                      <span
                        className={`rounded px-2 py-0.5 text-[10px] font-bold ${
                          v.verificationStatus === 'VALID' || v.verificationStatus === 'MANUAL_VERIFIED'
                            ? 'bg-emerald-100 text-emerald-800'
                            : v.verificationStatus === 'LATE_RETURN'
                            ? 'bg-amber-100 text-amber-800'
                            : 'bg-rose-100 text-rose-800'
                        }`}
                      >
                        {v.verificationStatus}
                      </span>
                      {v.lateMinutes ? (
                        <span className="ml-1 text-[10px] font-bold text-amber-700">+{v.lateMinutes}m</span>
                      ) : null}
                    </td>
                    <td className="py-3 pr-3 text-slate-600">
                      <p className="font-semibold text-slate-800">{v.verificationMethod || 'QR'}</p>
                      <p className="text-[11px] text-slate-400">{v.gateLocation || v.guard?.gateLocation || '—'}</p>
                    </td>
                    <td className="py-3 pr-3">
                      <p className="font-semibold text-slate-800">{v.verifiedByName}</p>
                      {v.guard?.guardId && <p className="text-[11px] text-slate-400">{v.guard.guardId} · {v.guard.gateLocation}</p>}
                    </td>
                    <td className="py-3 pr-3 text-slate-500 whitespace-nowrap">{formatDateTime(v.verifiedAt)}</td>
                    <td className="py-3 text-slate-600">{v.notes || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </div>
  );
}
