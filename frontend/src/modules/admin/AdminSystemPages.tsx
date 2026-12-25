import React, { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Download, Save, Settings2, History } from 'lucide-react';
import { api, extractErrorMessage } from '@/services/api';
import { useRole } from '@/context/RoleContext';
import { useToast } from '@/components/shared/Toast';
import { LoadingState, PageHeader, StatCard, StatusBadge } from '@/components/shared/Common';
import { ChangePasswordCard } from '@/components/shared/ChangePasswordCard';
import { ProfilePictureUploader } from '@/components/shared/ProfilePictureUploader';
import { Button, Card, Input, Label } from '@/components/ui/Primitives';
import { formatDateTime, humanizeEnum } from '@/utils/format';

export function AdminReportsPage() {
  const q = useQuery({ queryKey: ['admin-reports'], queryFn: async () => (await api.get('/admin/reports')).data.data });
  if (q.isLoading) return <LoadingState message="Loading platform analytics..." />;
  const { counts, outpassesByStatus, complaintsByStatus } = q.data || { counts: {}, outpassesByStatus: {}, complaintsByStatus: {} };

  const exportSummary = () => {
    const rows = Object.entries(counts).map(([k, v]) => `${k},${v}`);
    const blob = new Blob([`Metric,Count\n${rows.join('\n')}`], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = 'campus360-platform-report.csv'; a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <PageHeader title="Reports and Analytics" description="Cross-module operational totals and exportable CSV summaries." actions={<Button variant="outline" onClick={exportSummary}><Download className="h-4 w-4" /> Export CSV Summary</Button>} />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {Object.entries(counts).map(([key, val]) => (
          <StatCard key={key} label={humanizeEnum(key)} value={String(val)} icon={Download} tone="navy" />
        ))}
      </div>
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
    onSuccess: (res) => { notify(res.message || 'Settings saved!', 'success'); qc.invalidateQueries({ queryKey: ['admin-settings'] }); },
    onError: (e) => notify(extractErrorMessage(e), 'error'),
  });

  if (q.isLoading) return <LoadingState message="Loading platform settings..." />;
  return (
    <div className="space-y-6">
      <PageHeader title="Platform Settings" description="Configure institution branding, academic year, attendance thresholds, outpass rules, and contact information." actions={<Button onClick={() => saveMut.mutate()} disabled={saveMut.isPending}><Save className="h-4 w-4" /> Save All Settings</Button>} />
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
