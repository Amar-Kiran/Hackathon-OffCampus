import React, { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  ClipboardList,
  Download,
  FileSpreadsheet,
  History,
  LayoutDashboard,
  Search,
  ShieldCheck,
} from 'lucide-react';
import { api, extractErrorMessage } from '@/services/api';
import { useRole } from '@/context/RoleContext';
import { useToast } from '@/components/shared/Toast';
import { ErrorState, LoadingState, PageHeader, StatCard, StatusBadge } from '@/components/shared/Common';
import { Button, Card, Input, Label, Select, Textarea } from '@/components/ui/Primitives';
import { formatDateTime } from '@/utils/format';

type AttendanceTab = 'overview' | 'records' | 'reports' | 'audit';

const TABS: Array<{ id: AttendanceTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'overview', label: 'Attendance Overview', icon: LayoutDashboard },
  { id: 'records', label: 'Attendance Records', icon: ClipboardList },
  { id: 'reports', label: 'Attendance Reports', icon: BarChart3 },
  { id: 'audit', label: 'Corrections & Audit', icon: History },
];

export function AdminAttendancePage() {
  const { persona } = useRole();
  const qc = useQueryClient();
  const { notify } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();

  const rawTab = searchParams.get('tab') as AttendanceTab | null;
  const activeTab: AttendanceTab =
    rawTab && ['overview', 'records', 'reports', 'audit'].includes(rawTab) ? rawTab : 'overview';

  const setTab = (t: AttendanceTab) => setSearchParams({ tab: t }, { replace: true });

  const [search, setSearch] = useState('');
  const [sourceFilter, setSourceFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');

  // Admin correction form (oversight only — NO session/QR creation controls!)
  const [corrSessionId, setCorrSessionId] = useState('');
  const [corrStudentId, setCorrStudentId] = useState('');
  const [corrStatus, setCorrStatus] = useState<'PRESENT' | 'ABSENT'>('PRESENT');
  const [corrReason, setCorrReason] = useState('');

  const sessionsQuery = useQuery({
    queryKey: ['admin-attendance-sessions'],
    queryFn: async () => (await api.get('/attendance/sessions')).data.data,
  });

  const recordsQuery = useQuery({
    queryKey: ['admin-attendance-records', sourceFilter, statusFilter],
    queryFn: async () => {
      const params = new URLSearchParams();
      if (sourceFilter) params.set('source', sourceFilter);
      if (statusFilter) params.set('status', statusFilter);
      return (await api.get(`/attendance/records?${params.toString()}`)).data.data;
    },
  });

  const allRecordsQuery = useQuery({
    queryKey: ['admin-attendance-records-all'],
    queryFn: async () => (await api.get('/attendance/records')).data.data,
  });

  const lowQuery = useQuery({
    queryKey: ['admin-low-attendance'],
    queryFn: async () => (await api.get('/attendance/reports/low-attendance?threshold=75')).data.data,
  });

  const auditsQuery = useQuery({
    queryKey: ['admin-attendance-audits'],
    queryFn: async () => (await api.get('/attendance/audits')).data.data,
  });

  const studentsQuery = useQuery({
    queryKey: ['students'],
    queryFn: async () => (await api.get('/students')).data.data,
  });

  const correctMutation = useMutation({
    mutationFn: async () =>
      (
        await api.post('/attendance/records/correct', {
          sessionId: corrSessionId,
          studentProfileId: corrStudentId,
          status: corrStatus,
          reason: corrReason.trim(),
          actorUserId: persona?.userId,
        })
      ).data,
    onSuccess: () => {
      notify('Attendance corrected and recorded in the immutable audit trail.', 'success');
      setCorrReason('');
      qc.invalidateQueries({ queryKey: ['admin-attendance-records'] });
      qc.invalidateQueries({ queryKey: ['admin-attendance-records-all'] });
      qc.invalidateQueries({ queryKey: ['admin-low-attendance'] });
      qc.invalidateQueries({ queryKey: ['admin-attendance-audits'] });
      qc.invalidateQueries({ queryKey: ['admin-overview'] });
    },
    onError: (e) => notify(extractErrorMessage(e), 'error'),
  });

  const allRecords: any[] = allRecordsQuery.data || [];
  const filteredRecords: any[] = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (recordsQuery.data || []).filter((r: any) => {
      if (!q) return true;
      return (
        (r.studentName || '').toLowerCase().includes(q) ||
        (r.studentId || '').toLowerCase().includes(q) ||
        (r.subjectCode || '').toLowerCase().includes(q) ||
        (r.sessionCode || '').toLowerCase().includes(q)
      );
    });
  }, [recordsQuery.data, search]);

  const subjectSummary = useMemo(() => {
    const map = new Map<string, { code: string; name: string; total: number; present: number }>();
    for (const r of allRecords) {
      const key = r.subjectCode || 'UNKNOWN';
      const cur = map.get(key) || { code: key, name: r.subjectName || key, total: 0, present: 0 };
      cur.total += 1;
      if (r.status === 'PRESENT') cur.present += 1;
      map.set(key, cur);
    }
    return [...map.values()]
      .map((s) => ({ ...s, pct: s.total ? Math.round((s.present / s.total) * 1000) / 10 : 0 }))
      .sort((a, b) => a.pct - b.pct);
  }, [allRecords]);

  const exportCsv = (rows: any[], filename: string) => {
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
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (recordsQuery.isLoading || allRecordsQuery.isLoading || lowQuery.isLoading || auditsQuery.isLoading) {
    return <LoadingState message="Loading attendance oversight data..." />;
  }
  if (recordsQuery.error) return <ErrorState message={extractErrorMessage(recordsQuery.error)} />;

  const sessions: any[] = sessionsQuery.data || [];
  const lowStudents: any[] = lowQuery.data || [];
  const audits: any[] = auditsQuery.data || [];
  const students: any[] = studentsQuery.data || [];

  const presentTotal = allRecords.filter((r) => r.status === 'PRESENT').length;
  const overallPct = allRecords.length ? Math.round((presentTotal / allRecords.length) * 1000) / 10 : 0;
  const regularCount = allRecords.filter((r) => r.source === 'REGULAR_QR').length;
  const individualCount = allRecords.filter((r) => r.source === 'INDIVIDUAL_QR').length;
  const correctedCount = allRecords.filter((r) => r.source === 'FACULTY_CORRECTED').length;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Attendance Management"
        description="Centralized attendance oversight, records, reports, and audited corrections. Classroom sessions and QR codes are operated exclusively by Teachers."
        actions={
          <Button
            variant="outline"
            onClick={() => exportCsv(filteredRecords, 'campus360-attendance-report.csv')}
            disabled={!filteredRecords.length}
          >
            <Download className="h-4 w-4" /> Export CSV Report
          </Button>
        }
      />

      {/* Clean 4-function navigation tabs */}
      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3">
        {TABS.map((t) => {
          const Icon = t.icon;
          const active = activeTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition-colors ${
                active
                  ? 'bg-navy-900 text-white shadow-sm'
                  : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-slate-900'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {t.label}
            </button>
          );
        })}
      </div>

      {/* 1. ATTENDANCE OVERVIEW */}
      {activeTab === 'overview' && (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard label="Overall Attendance" value={`${overallPct}%`} hint={`${presentTotal} / ${allRecords.length} present`} icon={CheckCircle2} tone="emerald" />
            <StatCard label="Total Sessions" value={sessions.length} hint="Conducted by faculty" icon={ClipboardList} tone="navy" />
            <StatCard label="Below 75% Alerts" value={lowStudents.length} hint="Students needing follow-up" icon={AlertTriangle} tone="rose" />
            <StatCard label="Correction Audits" value={audits.length} hint="Immutable audit entries" icon={History} tone="amber" />
          </div>

          <div className="grid gap-4 md:grid-cols-3">
            <Card className="p-5">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Regular Classroom QR</p>
              <p className="mt-2 text-2xl font-bold text-navy-900">{regularCount}</p>
              <p className="mt-1 text-xs text-slate-500">Standard student scans</p>
            </Card>
            <Card className="p-5">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Individual Student QR</p>
              <p className="mt-2 text-2xl font-bold text-amber-700">{individualCount}</p>
              <p className="mt-1 text-xs text-slate-500">Faculty-assisted exceptions</p>
            </Card>
            <Card className="p-5">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Manual Corrections</p>
              <p className="mt-2 text-2xl font-bold text-sky-700">{correctedCount}</p>
              <p className="mt-1 text-xs text-slate-500">Audited with mandatory reason</p>
            </Card>
          </div>

          <Card className="p-5">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="flex items-center gap-2 text-base font-bold text-slate-900">
                <AlertTriangle className="h-4 w-4 text-rose-600" /> Students Below 75% Attendance
              </h3>
              <button type="button" onClick={() => setTab('reports')} className="text-xs font-semibold text-navy-700 hover:underline">
                View full reports →
              </button>
            </div>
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
                    <p className="mt-2 text-xs text-slate-600">{s.totalPresent} / {s.totalSessions} lectures attended</p>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      )}

      {/* 2. ATTENDANCE RECORDS */}
      {activeTab === 'records' && (
        <Card className="p-5">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <h3 className="flex items-center gap-2 text-base font-bold text-slate-900">
              <FileSpreadsheet className="h-4 w-4 text-navy-700" /> Attendance Records ({filteredRecords.length})
            </h3>
            <div className="flex flex-wrap gap-2">
              <div className="relative min-w-[200px]">
                <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                <Input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search student, subject, session..."
                  className="pl-9"
                />
              </div>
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
                {filteredRecords.map((r: any) => (
                  <tr key={r.id}>
                    <td className="py-2.5 pr-3 font-semibold">{r.sessionCode}</td>
                    <td className="py-2.5 pr-3">{r.studentName} <span className="text-slate-400">({r.studentId})</span></td>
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
      )}

      {/* 3. ATTENDANCE REPORTS */}
      {activeTab === 'reports' && (
        <div className="space-y-6">
          <Card className="p-5">
            <h3 className="mb-4 text-base font-bold text-slate-900">Subject-wise Attendance Summary</h3>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 text-slate-500">
                  <tr>
                    <th className="py-2 pr-3 font-semibold">Subject</th>
                    <th className="py-2 pr-3 font-semibold">Present / Total</th>
                    <th className="py-2 font-semibold">Attendance Rate</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {subjectSummary.map((s) => (
                    <tr key={s.code}>
                      <td className="py-2.5 pr-3 font-bold text-navy-900">{s.code}</td>
                      <td className="py-2.5 pr-3">{s.present} / {s.total}</td>
                      <td className="py-2.5">
                        <span className={`rounded-full px-2.5 py-0.5 font-bold ${s.pct < 75 ? 'bg-rose-100 text-rose-700' : 'bg-emerald-50 text-emerald-700'}`}>
                          {s.pct}%
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>

          <Card className="p-5">
            <h3 className="mb-3 flex items-center gap-2 text-base font-bold text-slate-900">
              <AlertTriangle className="h-4 w-4 text-rose-600" /> Shortage Report (Below 75%)
            </h3>
            {lowStudents.length === 0 ? (
              <p className="text-xs text-slate-500">No students currently below 75% attendance.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-200 text-slate-500">
                    <tr>
                      <th className="py-2 pr-3 font-semibold">Student</th>
                      <th className="py-2 pr-3 font-semibold">Department</th>
                      <th className="py-2 pr-3 font-semibold">Attended</th>
                      <th className="py-2 pr-3 font-semibold">Percentage</th>
                      <th className="py-2 font-semibold">Shortage Subjects</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {lowStudents.map((s: any) => (
                      <tr key={s.studentProfileId}>
                        <td className="py-2.5 pr-3 font-semibold">{s.fullName} <span className="text-slate-400">({s.studentId})</span></td>
                        <td className="py-2.5 pr-3">{s.department}</td>
                        <td className="py-2.5 pr-3">{s.totalPresent} / {s.totalSessions}</td>
                        <td className="py-2.5 pr-3 font-bold text-rose-700">{s.overallPercentage}%</td>
                        <td className="py-2.5 text-rose-700">{s.shortageSubjects?.join(', ') || '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </div>
      )}

      {/* 4. CORRECTIONS & AUDIT */}
      {activeTab === 'audit' && (
        <div className="space-y-6">
          <Card className="p-5">
            <h3 className="mb-1 flex items-center gap-2 text-base font-bold text-slate-900">
              <ShieldCheck className="h-4 w-4 text-navy-700" /> Authorized Admin Attendance Correction
            </h3>
            <p className="mb-4 text-xs text-slate-500">
              Every administrative correction requires a mandatory reason and appends an immutable entry to the audit trail below.
            </p>
            <div className="grid gap-3 md:grid-cols-3">
              <div>
                <Label>Attendance Session *</Label>
                <Select value={corrSessionId} onChange={(e) => setCorrSessionId(e.target.value)}>
                  <option value="">Select session...</option>
                  {sessions.map((s: any) => (
                    <option key={s.id} value={s.id}>
                      {s.sessionCode} — {s.subject?.code} ({s.section?.name})
                    </option>
                  ))}
                </Select>
              </div>
              <div>
                <Label>Student *</Label>
                <Select value={corrStudentId} onChange={(e) => setCorrStudentId(e.target.value)}>
                  <option value="">Select student...</option>
                  {students.map((s: any) => (
                    <option key={s.id} value={s.id}>
                      {s.user?.fullName} ({s.studentId})
                    </option>
                  ))}
                </Select>
              </div>
              <div>
                <Label>Updated Status *</Label>
                <Select value={corrStatus} onChange={(e) => setCorrStatus(e.target.value as 'PRESENT' | 'ABSENT')}>
                  <option value="PRESENT">PRESENT</option>
                  <option value="ABSENT">ABSENT</option>
                </Select>
              </div>
            </div>
            <div className="mt-3">
              <Label>Mandatory Correction Reason (min 5 characters) *</Label>
              <Textarea
                rows={2}
                value={corrReason}
                onChange={(e) => setCorrReason(e.target.value)}
                placeholder="Document why this attendance record is being corrected..."
              />
            </div>
            <div className="mt-3 flex justify-end">
              <Button
                disabled={!corrSessionId || !corrStudentId || corrReason.trim().length < 5 || correctMutation.isPending}
                onClick={() => correctMutation.mutate()}
              >
                {correctMutation.isPending ? 'Saving...' : 'Apply Audited Correction'}
              </Button>
            </div>
          </Card>

          <Card className="p-5">
            <h3 className="mb-4 flex items-center gap-2 text-base font-bold text-slate-900">
              <History className="h-4 w-4 text-navy-700" /> Immutable Attendance Correction Audit Trail ({audits.length})
            </h3>
            {audits.length === 0 ? (
              <p className="text-xs text-slate-500">No attendance corrections have been recorded.</p>
            ) : (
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
            )}
          </Card>
        </div>
      )}
    </div>
  );
}
