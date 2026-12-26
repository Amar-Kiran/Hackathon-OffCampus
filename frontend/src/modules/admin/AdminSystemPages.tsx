import React, { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Download, Save, Settings2, History, FileSpreadsheet, FileText } from 'lucide-react';
import { api, extractErrorMessage } from '@/services/api';
import { useRole } from '@/context/RoleContext';
import { useToast } from '@/components/shared/Toast';
import { LoadingState, PageHeader, StatCard, StatusBadge } from '@/components/shared/Common';
import { ChangePasswordCard } from '@/components/shared/ChangePasswordCard';
import { ProfilePictureUploader } from '@/components/shared/ProfilePictureUploader';
import { Button, Card, Input, Label, Select } from '@/components/ui/Primitives';
import { formatDateTime, humanizeEnum } from '@/utils/format';

const EXPORT_MODULES: Array<{ key: string; label: string; group: string; description: string }> = [
  { key: 'students', label: 'Students', group: 'Users', description: 'Student profiles, IDs, departments, classes & hostels' },
  { key: 'teachers', label: 'Teachers', group: 'Users', description: 'Faculty directory, designations & assigned subjects' },
  { key: 'wardens', label: 'Wardens', group: 'Users', description: 'Hostel warden accounts & activity status' },
  { key: 'security-guards', label: 'Security Guards', group: 'Users', description: 'Gate guards, badges, shifts & verification totals' },
  { key: 'departments', label: 'Departments', group: 'Academics', description: 'Active departments with headcount summaries' },
  { key: 'classes', label: 'Classes', group: 'Academics', description: 'Classes, years, semesters & section lists' },
  { key: 'sections', label: 'Sections', group: 'Academics', description: 'Classroom sections, rooms & enrollments' },
  { key: 'subjects', label: 'Subjects', group: 'Academics', description: 'Subject catalog & assigned faculty' },
  { key: 'student-attendance', label: 'Student Attendance', group: 'Attendance', description: 'Session-level student attendance logs & sources' },
  { key: 'attendance-reports', label: 'Attendance Reports', group: 'Attendance', description: 'Per-student summary percentages & shortage flags' },
  { key: 'outpass-records', label: 'Outpass Records', group: 'Operations', description: 'Full outpass lifecycle, gates, exit/return timestamps' },
  { key: 'complaints', label: 'Complaints', group: 'Operations', description: 'Campus & hostel complaints with resolution status' },
  { key: 'events', label: 'Events', group: 'Operations', description: 'Published events, venues, capacity & registrations' },
  { key: 'event-registrations', label: 'Event Registrations', group: 'Operations', description: 'Individual participant registrations across events' },
  { key: 'marks', label: 'Marks', group: 'Records', description: 'Student examination scores, grades & remarks' },
  { key: 'exam-schedules', label: 'Examination Schedules', group: 'Records', description: 'Published & draft exam timetables' },
];

export function AdminReportsPage() {
  const { notify } = useToast();
  const [downloadingKey, setDownloadingKey] = useState<string | null>(null);
  const [deptFilter, setDeptFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [searchFilter, setSearchFilter] = useState('');

  const q = useQuery({ queryKey: ['admin-reports'], queryFn: async () => (await api.get('/admin/reports')).data.data });
  const deptsQ = useQuery({ queryKey: ['departments'], queryFn: async () => (await api.get('/admin/departments')).data.data });

  const downloadDataset = async (dataset: string, format: 'csv' | 'xlsx' | 'pdf') => {
    setDownloadingKey(`${dataset}:${format}`);
    try {
      const params = new URLSearchParams({ format });
      if (deptFilter) params.set('departmentId', deptFilter);
      if (statusFilter) params.set('status', statusFilter);
      if (searchFilter.trim()) params.set('search', searchFilter.trim());
      const res = await api.get(`/admin/exports/${dataset}?${params.toString()}`, { responseType: 'blob' });
      const blobUrl = URL.createObjectURL(res.data);
      const a = document.createElement('a');
      a.href = blobUrl;
      a.download = `campus360-${dataset}.${format}`;
      a.click();
      URL.revokeObjectURL(blobUrl);
      notify(`Downloaded ${dataset} report (${format.toUpperCase()}).`, 'success');
    } catch (err) {
      notify(extractErrorMessage(err, `Failed to export ${dataset}.`), 'error');
    } finally {
      setDownloadingKey(null);
    }
  };

  if (q.isLoading) return <LoadingState message="Loading platform analytics..." />;
  const { counts, outpassesByStatus, complaintsByStatus } = q.data || { counts: {}, outpassesByStatus: {}, complaintsByStatus: {} };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Reports & Analytics"
        description="Real-time operational totals and individual downloadable exports (CSV, Excel, PDF) for all 16 platform datasets."
      />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {Object.entries(counts).map(([key, val]) => (
          <StatCard key={key} label={key.replace(/([A-Z])/g, ' $1').trim()} value={String(val)} icon={Download} tone="navy" />
        ))}
      </div>

      {/* Filters applied to downloads */}
      <Card className="p-4">
        <div className="flex flex-wrap items-end gap-3">
          <div className="min-w-[200px] flex-1">
            <Label>Search Filter (applies to supported exports)</Label>
            <Input value={searchFilter} onChange={(e) => setSearchFilter(e.target.value)} placeholder="Name, ID, email, or code..." />
          </div>
          <div className="w-52">
            <Label>Department Filter</Label>
            <Select value={deptFilter} onChange={(e) => setDeptFilter(e.target.value)}>
              <option value="">All Departments</option>
              {(deptsQ.data || []).map((d: any) => (
                <option key={d.id} value={d.id}>{d.name} ({d.code})</option>
              ))}
            </Select>
          </div>
          <div className="w-44">
            <Label>Status Filter</Label>
            <Input value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} placeholder="e.g. APPROVED" />
          </div>
        </div>
      </Card>

      {/* All 16 Exportable Datasets */}
      <Card className="p-5">
        <h3 className="mb-4 text-base font-bold text-slate-900">Downloadable Platform Datasets (16 Modules)</h3>
        <div className="grid gap-3 md:grid-cols-2">
          {EXPORT_MODULES.map((m) => (
            <div key={m.key} className="flex flex-col justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4 sm:flex-row sm:items-center">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="rounded bg-navy-900 px-1.5 py-0.5 text-[10px] font-bold uppercase text-white">{m.group}</span>
                  <h4 className="text-sm font-bold text-slate-900">{m.label}</h4>
                </div>
                <p className="mt-0.5 text-[11px] text-slate-500">{m.description}</p>
              </div>
              <div className="flex shrink-0 gap-1.5">
                <Button size="sm" variant="outline" disabled={downloadingKey !== null} onClick={() => downloadDataset(m.key, 'csv')}>
                  <Download className="h-3 w-3" /> {downloadingKey === `${m.key}:csv` ? '...' : 'CSV'}
                </Button>
                <Button size="sm" variant="outline" disabled={downloadingKey !== null} onClick={() => downloadDataset(m.key, 'xlsx')}>
                  <FileSpreadsheet className="h-3 w-3" /> {downloadingKey === `${m.key}:xlsx` ? '...' : 'Excel'}
                </Button>
                <Button size="sm" variant="outline" disabled={downloadingKey !== null} onClick={() => downloadDataset(m.key, 'pdf')}>
                  <FileText className="h-3 w-3" /> {downloadingKey === `${m.key}:pdf` ? '...' : 'PDF'}
                </Button>
              </div>
            </div>
          ))}
        </div>
      </Card>

      <div className="grid gap-6 md:grid-cols-2">
        <Card className="p-5">
          <h3 className="mb-3 text-base font-bold text-slate-900">Outpasses by Status</h3>
          <div className="space-y-2">{Object.entries(outpassesByStatus).map(([k, v]) => <div key={k} className="flex items-center justify-between text-xs"><StatusBadge status={k} /><strong>{String(v)}</strong></div>)}</div>
        </Card>
        <Card className="p-5">
          <h3 className="mb-3 text-base font-bold text-slate-900">Complaints by Status</h3>
          <div className="space-y-2">{Object.entries(complaintsByStatus).map(([k, v]) => <div key={k} className="flex items-center justify-between text-xs"><StatusBadge status={k} /><strong>{String(v)}</strong></div>)}</div>
        </Card>
      </div>
    </div>
  );
}

export function AdminActivityLogsPage() {
  const [filter, setFilter] = useState('');
  const q = useQuery({ queryKey: ['admin-activity-logs'], queryFn: async () => (await api.get('/admin/activity-logs')).data.data });
  if (q.isLoading) return <LoadingState message="Loading unified audit logs..." />;
  const items = (q.data || []).filter((l: any) => !filter || l.source === filter);
  return (
    <div className="space-y-6">
      <PageHeader title="Activity Logs" description="Unified audit trail across accounts, attendance corrections, marks edits, and security gate verifications." />
      <div className="flex flex-wrap gap-2">
        {['', 'ACCOUNT', 'ATTENDANCE', 'MARKS', 'GATE'].map((src) => (
          <button key={src || 'ALL'} onClick={() => setFilter(src)} className={`rounded-xl border px-3 py-1.5 text-xs font-bold ${filter === src ? 'border-navy-900 bg-navy-900 text-white' : 'border-slate-200 bg-white text-slate-600'}`}>
            {src || 'ALL'}
          </button>
        ))}
      </div>
      <Card className="p-5">
        <div className="space-y-2">
          {items.map((l: any) => (
            <div key={l.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-100 bg-slate-50 px-3 py-2 text-xs">
              <div className="flex items-center gap-2">
                <History className="h-3.5 w-3.5 text-navy-700" />
                <span className="rounded bg-navy-50 px-2 py-0.5 text-[10px] font-bold text-navy-900">{l.source}</span>
                <strong>{humanizeEnum(l.action)}</strong>
                <span className="text-slate-600">— {l.message}</span>
              </div>
              <span className="text-[11px] text-slate-400">{formatDateTime(l.createdAt)}</span>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}

export function AdminSettingsPage() {
  const qc = useQueryClient();
  const { notify } = useToast();
  const q = useQuery({ queryKey: ['admin-settings'], queryFn: async () => (await api.get('/admin/settings')).data.data });
  const [rows, setRows] = useState<Array<any>>([]);

  useEffect(() => {
    if (q.data) setRows(q.data);
  }, [q.data]);

  const saveMut = useMutation({
    mutationFn: async () => (await api.put('/admin/settings', { settings: rows })).data,
    onSuccess: (res) => { notify(res.message || 'Settings saved!', 'success'); qc.invalidateQueries({ queryKey: ['admin-settings'] }); qc.invalidateQueries({ queryKey: ['outpass-policy'] }); },
    onError: (e) => notify(extractErrorMessage(e), 'error'),
  });

  if (q.isLoading) return <LoadingState message="Loading platform settings..." />;
  return (
    <div className="space-y-6">
      <PageHeader title="Platform Settings" description="Configure institution branding, timezone, attendance thresholds, QR validity seconds, outpass rules, and contact information." actions={<Button onClick={() => saveMut.mutate()} disabled={saveMut.isPending}><Save className="h-4 w-4" /> Save All Settings</Button>} />
      <Card className="p-6">
        <div className="grid gap-4 md:grid-cols-2">
          {rows.map((s, idx) => (
            <div key={s.key}>
              <Label className="flex items-center gap-1.5">
                <Settings2 className="h-3.5 w-3.5 text-navy-700" /> {humanizeEnum(s.key)}
                <span className="ml-auto text-[10px] font-normal uppercase text-slate-400">{s.category}</span>
              </Label>
              <Input value={s.value} onChange={(e) => setRows((prev) => prev.map((x, i) => (i === idx ? { ...x, value: e.target.value } : x)))} />
              {s.description && <p className="mt-1 text-[11px] text-slate-400">{s.description}</p>}
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}

export function AdminProfilePage() {
  const { persona } = useRole();
  return (
    <div className="space-y-6">
      <PageHeader title="Admin Profile & Password Settings" description="Review your Super Admin identity and update your login password securely." />
      <Card className="max-w-3xl p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <ProfilePictureUploader />
          <div className="text-right">
            <h3 className="text-lg font-bold text-slate-900">{persona?.displayName}</h3>
            <p className="text-xs text-slate-500">Super Administrator · Full Platform Control</p>
            <p className="text-xs text-slate-400">{persona?.email}</p>
          </div>
        </div>
      </Card>
      <ChangePasswordCard />
    </div>
  );
}
