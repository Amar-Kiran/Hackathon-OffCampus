import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { AlertTriangle, Download, FileSpreadsheet, History } from 'lucide-react';
import { api, extractErrorMessage } from '@/services/api';
import { ErrorState, LoadingState, PageHeader, StatusBadge } from '@/components/shared/Common';
import { Button, Card, Select } from '@/components/ui/Primitives';
import { formatDateTime } from '@/utils/format';

export function AdminAttendancePage() {
  const [sourceFilter, setSourceFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');

  const recordsQuery = useQuery({
    queryKey: ['admin-attendance-records', sourceFilter, statusFilter],
    queryFn: async () => {
      const params = new URLSearchParams();
      if (sourceFilter) params.set('source', sourceFilter);
      if (statusFilter) params.set('status', statusFilter);
      return (await api.get(`/attendance/records?${params.toString()}`)).data.data;
    },
  });

  const lowQuery = useQuery({
    queryKey: ['admin-low-attendance'],
    queryFn: async () => (await api.get('/attendance/reports/low-attendance?threshold=75')).data.data,
  });

  const auditsQuery = useQuery({
    queryKey: ['admin-attendance-audits'],
    queryFn: async () => (await api.get('/attendance/audits')).data.data,
  });

  const exportCsv = () => {
    const rows = recordsQuery.data || [];
    if (!rows.length) return;
    const headers = ['SessionCode', 'StudentID', 'StudentName', 'Subject', 'Status', 'Source', 'MarkedAt', 'CorrectionReason'];
    const csv = [
      headers.join(','),
      ...rows.map((r: any) =>
        [
          r.sessionCode,
          r.studentId,
          `"${(r.studentName || '').replace(/"/g, '""')}"`,
          r.subjectCode,
          r.status,
          r.source,
          r.markedAt,
          `"${(r.correctionReason || '').replace(/"/g, '""')}"`,
        ].join(',')
      ),
    ].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `campus360-attendance-report.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (recordsQuery.isLoading || lowQuery.isLoading || auditsQuery.isLoading) {
    return <LoadingState message="Loading attendance reports & audit logs..." />;
  }
  if (recordsQuery.error) return <ErrorState message={extractErrorMessage(recordsQuery.error)} />;

  const records = recordsQuery.data || [];
  const lowStudents = lowQuery.data || [];
  const audits = auditsQuery.data || [];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Attendance Reports & Audit Logs"
        description="Inspect Regular QR, Individual QR, and Faculty-Corrected records with full audit history."
        actions={
          <Button variant="outline" onClick={exportCsv} disabled={!records.length}>
            <Download className="h-4 w-4" /> Export CSV Report
          </Button>
        }
      />

      {/* Low Attendance */}
      <Card className="p-5">
        <h3 className="mb-3 flex items-center gap-2 text-base font-bold text-slate-900">
          <AlertTriangle className="h-4 w-4 text-rose-600" /> Students Below 75% Attendance
        </h3>
        {lowStudents.length === 0 ? (
          <p className="text-xs text-slate-500">All students meet the minimum attendance threshold.</p>
        ) : (
          <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
            {lowStudents.map((s: any) => (
              <div key={s.studentProfileId} className="rounded-xl border border-rose-200 bg-rose-50/50 p-4">
                <div className="flex items-start justify-between">
                  <div>
                    <p className="text-sm font-bold text-slate-900">{s.fullName}</p>
                    <p className="text-xs text-slate-500">{s.studentId} · {s.department}</p>
                  </div>
                  <span className="rounded-full bg-rose-100 px-2.5 py-0.5 text-xs font-bold text-rose-700">
                    {s.overallPercentage}%
                  </span>
                </div>
                <p className="mt-2 text-xs text-slate-600">
                  {s.totalPresent} / {s.totalSessions} lectures attended
                </p>
                {s.shortageSubjects?.length > 0 && (
                  <p className="mt-1 text-[11px] font-medium text-rose-700">
                    Shortage: {s.shortageSubjects.join(', ')}
                  </p>
                )}
              </div>
            ))}
          </div>
        )}
      </Card>

      {/* Filterable Records */}
      <Card className="p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <h3 className="flex items-center gap-2 text-base font-bold text-slate-900">
            <FileSpreadsheet className="h-4 w-4 text-navy-700" /> Attendance Records ({records.length})
          </h3>
          <div className="flex flex-wrap gap-2">
            <Select value={sourceFilter} onChange={(e) => setSourceFilter(e.target.value)} className="w-44">
              <option value="">All Sources</option>
              <option value="REGULAR_QR">Regular QR</option>
              <option value="INDIVIDUAL_QR">Individual QR</option>
              <option value="FACULTY_CORRECTED">Faculty Corrected</option>
            </Select>
            <Select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="w-36">
              <option value="">All Status</option>
              <option value="PRESENT">Present</option>
              <option value="ABSENT">Absent</option>
            </Select>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 text-slate-500">
              <tr>
                <th className="py-2 pr-3 font-semibold">Session</th>
                <th className="py-2 pr-3 font-semibold">Student</th>
                <th className="py-2 pr-3 font-semibold">Subject</th>
                <th className="py-2 pr-3 font-semibold">Status</th>
                <th className="py-2 pr-3 font-semibold">Source</th>
                <th className="py-2 pr-3 font-semibold">Marked At</th>
                <th className="py-2 font-semibold">Reason</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {records.map((r: any) => (
                <tr key={r.id}>
                  <td className="py-2.5 pr-3 font-semibold">{r.sessionCode}</td>
                  <td className="py-2.5 pr-3">
                    {r.studentName} <span className="text-slate-400">({r.studentId})</span>
                  </td>
                  <td className="py-2.5 pr-3">{r.subjectCode}</td>
                  <td className="py-2.5 pr-3"><StatusBadge status={r.status} /></td>
                  <td className="py-2.5 pr-3"><StatusBadge status={r.source} /></td>
                  <td className="py-2.5 pr-3 text-slate-500 whitespace-nowrap">{formatDateTime(r.markedAt)}</td>
                  <td className="py-2.5 text-slate-600">{r.correctionReason || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Audit Trail */}
      <Card className="p-5">
        <h3 className="mb-4 flex items-center gap-2 text-base font-bold text-slate-900">
          <History className="h-4 w-4 text-navy-700" /> Attendance Correction Audit Trail
        </h3>
        <div className="space-y-2.5">
          {audits.map((a: any) => (
            <div key={a.id} className="rounded-xl border border-slate-200 bg-slate-50/60 p-3 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-bold text-slate-900">
                  {a.studentName} ({a.studentId}) · {a.subjectCode} · {a.sessionCode}
                </p>
                <span className="text-slate-500">{formatDateTime(a.createdAt)}</span>
              </div>
              <p className="mt-1 text-slate-700">
                <strong>{a.actorName}</strong> changed status from <code>{a.previousStatus || 'NONE'}</code> →{' '}
                <code>{a.newStatus}</code> — Reason: <em>“{a.reason}”</em>
              </p>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}
