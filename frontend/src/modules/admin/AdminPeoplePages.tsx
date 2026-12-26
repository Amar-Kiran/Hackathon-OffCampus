import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Edit3,
  Plus,
  ShieldCheck,
  Trash2,
  Search,
  Upload,
  Download,
  Copy,
  KeyRound,
  CheckCircle2,
  AlertTriangle,
} from 'lucide-react';
import { api, extractErrorMessage } from '@/services/api';
import { useToast } from '@/components/shared/Toast';
import { LoadingState, PageHeader, StatusBadge } from '@/components/shared/Common';
import { Button, Card, Input, Label, Modal, Select } from '@/components/ui/Primitives';
import { formatDateTime } from '@/utils/format';

function downloadCsvRows(headers: string[], rows: Array<Array<string | number>>, filename: string) {
  const escape = (v: string | number) => {
    const s = String(v ?? '');
    return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const csv = '\uFEFF' + [headers.map(escape).join(','), ...rows.map((r) => r.map(escape).join(','))].join('\r\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

function GeneratedCredentialsBanner({
  creds,
  onClose,
}: {
  creds: Array<{ fullName?: string; studentId?: string; employeeId?: string; guardId?: string; email: string; initialPassword: string }>;
  onClose: () => void;
}) {
  const { notify } = useToast();
  const copyText = async (txt: string) => {
    try {
      await navigator.clipboard.writeText(txt);
      notify('Copied to clipboard.', 'success');
    } catch {
      notify('Copy failed — please copy manually.', 'error');
    }
  };
  const downloadCreds = () => {
    downloadCsvRows(
      ['Name', 'ID', 'Email', 'Initial Password'],
      creds.map((c) => [c.fullName || '', c.studentId || c.employeeId || c.guardId || '', c.email, c.initialPassword]),
      'campus360-generated-credentials.csv'
    );
  };

  return (
    <Modal
      open={creds.length > 0}
      onClose={onClose}
      title="Generated Login Credentials (Shown Once)"
      subtitle="Passwords are stored securely as bcrypt hashes only. Copy or download these initial credentials now."
    >
      <div className="space-y-3">
        <div className="max-h-72 space-y-2 overflow-auto">
          {creds.map((c, idx) => (
            <div key={idx} className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs">
              <p className="font-bold text-slate-900">
                {c.fullName || c.email} {c.studentId || c.employeeId || c.guardId ? `(${c.studentId || c.employeeId || c.guardId})` : ''}
              </p>
              <div className="mt-1.5 flex flex-wrap items-center gap-2">
                <span className="rounded bg-white px-2 py-1 font-mono text-[11px] text-slate-800">{c.email}</span>
                <button type="button" onClick={() => copyText(c.email)} className="text-emerald-700 hover:underline">
                  <Copy className="inline h-3 w-3" /> Copy Email
                </button>
              </div>
              <div className="mt-1.5 flex flex-wrap items-center gap-2">
                <span className="rounded bg-white px-2 py-1 font-mono text-[11px] font-bold text-navy-900">{c.initialPassword}</span>
                <button type="button" onClick={() => copyText(c.initialPassword)} className="text-emerald-700 hover:underline">
                  <Copy className="inline h-3 w-3" /> Copy Password
                </button>
              </div>
            </div>
          ))}
        </div>
        <div className="flex justify-end gap-2 pt-2">
          <Button variant="outline" onClick={downloadCreds}>
            <Download className="h-4 w-4" /> Download Credentials CSV
          </Button>
          <Button onClick={onClose}>Done</Button>
        </div>
      </div>
    </Modal>
  );
}

export function AdminStudentsPage() {
  const qc = useQueryClient();
  const { notify } = useToast();
  const [search, setSearch] = useState('');
  const [deptFilter, setDeptFilter] = useState('');
  const [editing, setEditing] = useState<any>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [shownCreds, setShownCreds] = useState<any[]>([]);

  // Bulk upload state
  const [bulkOpen, setBulkOpen] = useState(false);
  const [bulkFile, setBulkFile] = useState<File | null>(null);
  const [bulkPreview, setBulkPreview] = useState<any>(null);
  const [bulkResult, setBulkResult] = useState<any>(null);
  const [bulkBusy, setBulkBusy] = useState(false);

  const q = useQuery({ queryKey: ['students'], queryFn: async () => (await api.get('/students')).data.data });
  const depts = useQuery({ queryKey: ['departments'], queryFn: async () => (await api.get('/admin/departments')).data.data });
  const classes = useQuery({ queryKey: ['classes'], queryFn: async () => (await api.get('/admin/classes')).data.data });

  const defaultForm = {
    fullName: '',
    email: '',
    phone: '',
    studentId: '',
    departmentId: '',
    sectionId: '',
    year: 1,
    semester: 1,
    hostelBlock: 'Day Scholar',
    hostelRoom: '—',
    guardianName: '',
    guardianPhone: '',
  };
  const [form, setForm] = useState(defaultForm);

  const createMut = useMutation({
    mutationFn: async () => {
      const payload = {
        ...form,
        departmentId: form.departmentId || depts.data?.[0]?.id || '',
        sectionId: form.sectionId || undefined,
      };
      return (await api.post('/admin/students', payload)).data;
    },
    onSuccess: (res) => {
      notify(res.message || 'Student created!', 'success');
      setCreateOpen(false);
      setForm(defaultForm);
      if (res.data?.generatedCredentials) {
        setShownCreds([res.data.generatedCredentials]);
      }
      qc.invalidateQueries({ queryKey: ['students'] });
      qc.invalidateQueries({ queryKey: ['admin-users'] });
    },
    onError: (e) => notify(extractErrorMessage(e), 'error'),
  });

  const updateMut = useMutation({
    mutationFn: async () => (await api.put(`/admin/students/${editing.id}`, editing)).data,
    onSuccess: () => {
      notify('Student updated.', 'success');
      setEditing(null);
      qc.invalidateQueries({ queryKey: ['students'] });
    },
    onError: (e) => notify(extractErrorMessage(e), 'error'),
  });

  const delMut = useMutation({
    mutationFn: async (id: string) => (await api.delete(`/admin/students/${id}`)).data,
    onSuccess: () => {
      notify('Student removed.', 'info');
      qc.invalidateQueries({ queryKey: ['students'] });
    },
    onError: (e) => notify(extractErrorMessage(e), 'error'),
  });

  const toggleStatusMut = useMutation({
    mutationFn: async ({ userId, isActive }: { userId: string; isActive: boolean }) =>
      (await api.patch(`/admin/users/${userId}/status`, { isActive })).data,
    onSuccess: () => {
      notify('Student account status updated.', 'success');
      qc.invalidateQueries({ queryKey: ['students'] });
    },
    onError: (e) => notify(extractErrorMessage(e), 'error'),
  });

  const downloadTemplate = async (format: 'csv' | 'xlsx') => {
    try {
      const res = await api.get(`/admin/students/bulk-template?format=${format}`, { responseType: 'blob' });
      const url = URL.createObjectURL(res.data);
      const a = document.createElement('a');
      a.href = url;
      a.download = `campus360-student-import-template.${format}`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      notify(extractErrorMessage(err), 'error');
    }
  };

  const handleBulkPreview = async (file: File) => {
    setBulkFile(file);
    setBulkResult(null);
    setBulkBusy(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      const res = await api.post('/admin/students/bulk-preview', fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      setBulkPreview(res.data.data);
    } catch (err) {
      setBulkPreview(null);
      notify(extractErrorMessage(err), 'error');
    } finally {
      setBulkBusy(false);
    }
  };

  const handleBulkImport = async () => {
    if (!bulkFile) return;
    setBulkBusy(true);
    try {
      const fd = new FormData();
      fd.append('file', bulkFile);
      const res = await api.post('/admin/students/bulk-import', fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      setBulkResult(res.data.data);
      notify(res.data.message || 'Bulk import completed!', 'success');
      qc.invalidateQueries({ queryKey: ['students'] });
      qc.invalidateQueries({ queryKey: ['admin-users'] });
    } catch (err) {
      notify(extractErrorMessage(err), 'error');
    } finally {
      setBulkBusy(false);
    }
  };

  if (q.isLoading) return <LoadingState message="Loading students..." />;
  const items = (q.data || []).filter((s: any) => {
    if (deptFilter && s.departmentId !== deptFilter) return false;
    if (!search.trim()) return true;
    const ql = search.toLowerCase();
    return (
      s.user?.fullName?.toLowerCase().includes(ql) ||
      s.studentId.toLowerCase().includes(ql) ||
      s.user?.email?.toLowerCase().includes(ql)
    );
  });

  const sectionsForDept = (classes.data || [])
    .filter((c: any) => !form.departmentId || c.departmentId === form.departmentId)
    .flatMap((c: any) => (c.sections || []).map((s: any) => ({ ...s, className: c.name })));

  return (
    <div className="space-y-6">
      <PageHeader
        title="Student Management"
        description="Add students manually or via bulk CSV/Excel upload with automatic unique initial passwords (name.student@seq)."
        actions={
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={() => { setBulkFile(null); setBulkPreview(null); setBulkResult(null); setBulkOpen(true); }}>
              <Upload className="h-4 w-4" /> Bulk Upload
            </Button>
            <Button
              onClick={() => {
                setForm({ ...defaultForm, departmentId: depts.data?.[0]?.id || '' });
                setCreateOpen(true);
              }}
            >
              <Plus className="h-4 w-4" /> Add Student
            </Button>
          </div>
        }
      />

      <Card className="p-4">
        <div className="flex flex-wrap gap-3">
          <div className="relative min-w-[220px] flex-1">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search student name, ID, or email..." className="pl-9" />
          </div>
          <Select value={deptFilter} onChange={(e) => setDeptFilter(e.target.value)} className="w-56">
            <option value="">All Departments</option>
            {(depts.data || []).map((d: any) => (
              <option key={d.id} value={d.id}>{d.name} ({d.code})</option>
            ))}
          </Select>
        </div>
      </Card>

      <Card className="p-5">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 text-slate-500">
              <tr>
                <th className="py-2 pr-3 font-semibold">Student ID</th>
                <th className="py-2 pr-3 font-semibold">Name & Email</th>
                <th className="py-2 pr-3 font-semibold">Department</th>
                <th className="py-2 pr-3 font-semibold">Year/Sem</th>
                <th className="py-2 pr-3 font-semibold">Hostel</th>
                <th className="py-2 pr-3 font-semibold">Status</th>
                <th className="py-2 text-right font-semibold">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {items.map((s: any) => (
                <tr key={s.id}>
                  <td className="py-3 pr-3 font-bold text-navy-900">{s.studentId}</td>
                  <td className="py-3 pr-3">
                    <p className="font-semibold text-slate-900">{s.user?.fullName}</p>
                    <p className="text-[11px] text-slate-500">{s.user?.email}</p>
                  </td>
                  <td className="py-3 pr-3">{s.department?.code}</td>
                  <td className="py-3 pr-3">Y{s.year} / S{s.semester}</td>
                  <td className="py-3 pr-3 text-slate-500">{s.hostelBlock} {s.hostelRoom !== '—' ? s.hostelRoom : ''}</td>
                  <td className="py-3 pr-3">
                    <StatusBadge status={s.user?.isActive === false ? 'REJECTED' : 'APPROVED'} />
                  </td>
                  <td className="py-3 text-right">
                    <div className="inline-flex gap-1">
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() =>
                          setEditing({
                            id: s.id,
                            fullName: s.user?.fullName || '',
                            email: s.user?.email || '',
                            phone: s.user?.phone || '',
                            studentId: s.studentId,
                            departmentId: s.departmentId,
                            year: s.year,
                            semester: s.semester,
                            hostelBlock: s.hostelBlock || '',
                            hostelRoom: s.hostelRoom || '',
                            guardianName: s.guardianName || '',
                            guardianPhone: s.guardianPhone || '',
                          })
                        }
                      >
                        <Edit3 className="h-3.5 w-3.5" /> Edit
                      </Button>
                      {s.user?.id && (
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() =>
                            toggleStatusMut.mutate({ userId: s.user.id, isActive: s.user.isActive === false })
                          }
                        >
                          {s.user?.isActive === false ? 'Enable' : 'Disable'}
                        </Button>
                      )}
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => { if (confirm(`Delete student ${s.studentId}?`)) delMut.mutate(s.id); }}
                      >
                        <Trash2 className="h-3.5 w-3.5 text-rose-600" />
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Manual Create Student Modal */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Add Student Account"
        subtitle="Leave email blank to auto-generate. Initial password is generated automatically as student_name.student@seq."
      >
        <div className="grid gap-3 sm:grid-cols-2">
          <div><Label>Full Name *</Label><Input value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} placeholder="Rahul Kumar" /></div>
          <div><Label>Student ID / Roll No *</Label><Input value={form.studentId} onChange={(e) => setForm({ ...form, studentId: e.target.value })} placeholder="C360-2026-099" /></div>
          <div><Label>Email (optional)</Label><Input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} placeholder="Auto-generated if blank" /></div>
          <div><Label>Phone</Label><Input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} /></div>
          <div>
            <Label>Department *</Label>
            <Select value={form.departmentId} onChange={(e) => setForm({ ...form, departmentId: e.target.value, sectionId: '' })}>
              {(depts.data || []).map((d: any) => <option key={d.id} value={d.id}>{d.name} ({d.code})</option>)}
            </Select>
          </div>
          <div>
            <Label>Class & Section (optional)</Label>
            <Select value={form.sectionId} onChange={(e) => setForm({ ...form, sectionId: e.target.value })}>
              <option value="">Assign later</option>
              {sectionsForDept.map((s: any) => <option key={s.id} value={s.id}>{s.className} — Sec {s.name}</option>)}
            </Select>
          </div>
          <div><Label>Year</Label><Input type="number" min={1} max={5} value={form.year} onChange={(e) => setForm({ ...form, year: Number(e.target.value) })} /></div>
          <div><Label>Semester</Label><Input type="number" min={1} max={10} value={form.semester} onChange={(e) => setForm({ ...form, semester: Number(e.target.value) })} /></div>
          <div><Label>Hostel Block</Label><Input value={form.hostelBlock} onChange={(e) => setForm({ ...form, hostelBlock: e.target.value })} /></div>
          <div><Label>Hostel Room</Label><Input value={form.hostelRoom} onChange={(e) => setForm({ ...form, hostelRoom: e.target.value })} /></div>
        </div>
        <div className="mt-4 flex justify-end gap-2">
          <Button variant="outline" onClick={() => setCreateOpen(false)}>Cancel</Button>
          <Button disabled={createMut.isPending} onClick={() => createMut.mutate()}>
            {createMut.isPending ? 'Creating...' : 'Create Student'}
          </Button>
        </div>
      </Modal>

      {/* Bulk Student Upload Modal */}
      <Modal
        open={bulkOpen}
        onClose={() => setBulkOpen(false)}
        title="Bulk Student Upload (CSV / Excel)"
        subtitle="Download a template, upload student rows, review validation errors, and import valid accounts with auto-generated passwords."
      >
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="outline" onClick={() => downloadTemplate('csv')}>
              <Download className="h-3.5 w-3.5" /> CSV Template
            </Button>
            <Button size="sm" variant="outline" onClick={() => downloadTemplate('xlsx')}>
              <Download className="h-3.5 w-3.5" /> Excel Template (.xlsx)
            </Button>
          </div>

          <label className="flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 px-4 py-6 text-center text-xs text-slate-600 hover:bg-slate-100">
            <Upload className="mb-2 h-6 w-6 text-navy-700" />
            <span className="font-semibold text-slate-900">{bulkFile ? bulkFile.name : 'Choose CSV or Excel (.xlsx) file'}</span>
            <span className="mt-1 text-[11px] text-slate-400">Up to 500 rows per upload</span>
            <input
              type="file"
              accept=".csv,.xlsx,.xls"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void handleBulkPreview(f);
              }}
            />
          </label>

          {bulkBusy && <p className="text-center text-xs font-semibold text-navy-700">Processing file...</p>}

          {bulkPreview && !bulkResult && (
            <div className="space-y-3">
              <div className="grid grid-cols-4 gap-2 text-center text-xs">
                <div className="rounded-lg bg-slate-100 p-2"><strong>{bulkPreview.summary.total}</strong><p className="text-[10px] text-slate-500">Total</p></div>
                <div className="rounded-lg bg-emerald-50 p-2 text-emerald-800"><strong>{bulkPreview.summary.valid}</strong><p className="text-[10px]">Valid</p></div>
                <div className="rounded-lg bg-amber-50 p-2 text-amber-800"><strong>{bulkPreview.summary.duplicate}</strong><p className="text-[10px]">Duplicate</p></div>
                <div className="rounded-lg bg-rose-50 p-2 text-rose-800"><strong>{bulkPreview.summary.invalid}</strong><p className="text-[10px]">Invalid</p></div>
              </div>
              <div className="max-h-60 overflow-auto rounded-lg border border-slate-200">
                <table className="w-full text-left text-[11px]">
                  <thead className="sticky top-0 bg-slate-50 text-slate-600">
                    <tr>
                      <th className="px-2 py-1.5">Row</th>
                      <th className="px-2 py-1.5">Name / ID</th>
                      <th className="px-2 py-1.5">Dept</th>
                      <th className="px-2 py-1.5">Status & Errors</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {bulkPreview.rows.map((r: any) => (
                      <tr key={r.rowNumber}>
                        <td className="px-2 py-1.5">{r.rowNumber}</td>
                        <td className="px-2 py-1.5 font-semibold">{r.fullName} <span className="font-normal text-slate-400">({r.studentId})</span></td>
                        <td className="px-2 py-1.5">{r.departmentCode}</td>
                        <td className="px-2 py-1.5">
                          {r.status === 'VALID' ? (
                            <span className="inline-flex items-center gap-1 font-semibold text-emerald-700"><CheckCircle2 className="h-3 w-3" /> Valid</span>
                          ) : (
                            <span className="text-rose-700"><AlertTriangle className="mr-1 inline h-3 w-3" />{r.errors.join(' ')}</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="flex justify-end gap-2">
                <Button variant="outline" onClick={() => setBulkOpen(false)}>Cancel</Button>
                <Button disabled={bulkBusy || bulkPreview.summary.valid === 0} onClick={handleBulkImport}>
                  Import {bulkPreview.summary.valid} Valid Student(s)
                </Button>
              </div>
            </div>
          )}

          {bulkResult && (
            <div className="space-y-3">
              <div className="grid grid-cols-4 gap-2 text-center text-xs">
                <div className="rounded-lg bg-slate-100 p-2"><strong>{bulkResult.summary.total}</strong><p className="text-[10px]">Total</p></div>
                <div className="rounded-lg bg-emerald-50 p-2 text-emerald-800"><strong>{bulkResult.summary.created}</strong><p className="text-[10px]">Created</p></div>
                <div className="rounded-lg bg-amber-50 p-2 text-amber-800"><strong>{bulkResult.summary.skipped}</strong><p className="text-[10px]">Skipped</p></div>
                <div className="rounded-lg bg-rose-50 p-2 text-rose-800"><strong>{bulkResult.summary.failed}</strong><p className="text-[10px]">Failed</p></div>
              </div>
              {bulkResult.credentials?.length > 0 && (
                <Button
                  className="w-full"
                  onClick={() =>
                    downloadCsvRows(
                      ['Row', 'Full Name', 'Student ID', 'Email', 'Initial Password', 'Department'],
                      bulkResult.credentials.map((c: any) => [c.rowNumber, c.fullName, c.studentId, c.email, c.initialPassword, c.departmentCode]),
                      'campus360-bulk-student-credentials.csv'
                    )
                  }
                >
                  <Download className="h-4 w-4" /> Download Generated Credentials ({bulkResult.credentials.length} accounts)
                </Button>
              )}
              {bulkResult.failures?.length > 0 && (
                <div className="max-h-40 overflow-auto rounded-lg border border-rose-200 bg-rose-50 p-3 text-[11px] text-rose-800">
                  {bulkResult.failures.map((f: any, idx: number) => (
                    <p key={idx}>Row {f.rowNumber} ({f.studentId || f.fullName}): {f.reason}</p>
                  ))}
                </div>
              )}
              <div className="flex justify-end">
                <Button variant="outline" onClick={() => setBulkOpen(false)}>Close</Button>
              </div>
            </div>
          )}
        </div>
      </Modal>

      <Modal open={Boolean(editing)} onClose={() => setEditing(null)} title="Edit Student Record">
        {editing && (
          <div className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <div><Label>Full Name</Label><Input value={editing.fullName} onChange={(e) => setEditing({ ...editing, fullName: e.target.value })} /></div>
              <div><Label>Email</Label><Input value={editing.email} onChange={(e) => setEditing({ ...editing, email: e.target.value })} /></div>
              <div><Label>Phone</Label><Input value={editing.phone} onChange={(e) => setEditing({ ...editing, phone: e.target.value })} /></div>
              <div><Label>Student ID</Label><Input value={editing.studentId} onChange={(e) => setEditing({ ...editing, studentId: e.target.value })} /></div>
              <div><Label>Department</Label><Select value={editing.departmentId} onChange={(e) => setEditing({ ...editing, departmentId: e.target.value })}>{(depts.data || []).map((d: any) => <option key={d.id} value={d.id}>{d.name}</option>)}</Select></div>
              <div><Label>Year</Label><Input type="number" value={editing.year} onChange={(e) => setEditing({ ...editing, year: Number(e.target.value) })} /></div>
              <div><Label>Hostel Block</Label><Input value={editing.hostelBlock} onChange={(e) => setEditing({ ...editing, hostelBlock: e.target.value })} /></div>
              <div><Label>Hostel Room</Label><Input value={editing.hostelRoom} onChange={(e) => setEditing({ ...editing, hostelRoom: e.target.value })} /></div>
              <div><Label>Guardian Name</Label><Input value={editing.guardianName} onChange={(e) => setEditing({ ...editing, guardianName: e.target.value })} /></div>
              <div><Label>Guardian Phone</Label><Input value={editing.guardianPhone} onChange={(e) => setEditing({ ...editing, guardianPhone: e.target.value })} /></div>
            </div>
            <div className="flex justify-end gap-2"><Button variant="outline" onClick={() => setEditing(null)}>Cancel</Button><Button onClick={() => updateMut.mutate()}>Save Changes</Button></div>
          </div>
        )}
      </Modal>

      <GeneratedCredentialsBanner creds={shownCreds} onClose={() => setShownCreds([])} />
    </div>
  );
}

export function AdminTeachersPage() {
  const qc = useQueryClient();
  const { notify } = useToast();
  const [search, setSearch] = useState('');
  const [editing, setEditing] = useState<any>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [shownCreds, setShownCreds] = useState<any[]>([]);
  const [form, setForm] = useState({ fullName: '', email: '', phone: '', employeeId: '', departmentId: '', designation: 'Assistant Professor', officeRoom: '', specialization: '', initialPassword: '' });

  const q = useQuery({ queryKey: ['teachers'], queryFn: async () => (await api.get('/teachers')).data.data });
  const depts = useQuery({ queryKey: ['departments'], queryFn: async () => (await api.get('/admin/departments')).data.data });

  const createMut = useMutation({
    mutationFn: async () =>
      (await api.post('/admin/teachers', { ...form, departmentId: form.departmentId || depts.data?.[0]?.id, initialPassword: form.initialPassword || undefined })).data,
    onSuccess: (res) => {
      notify('Teacher created.', 'success');
      setCreateOpen(false);
      if (res.data?.generatedCredentials) setShownCreds([res.data.generatedCredentials]);
      qc.invalidateQueries({ queryKey: ['teachers'] });
    },
    onError: (e) => notify(extractErrorMessage(e), 'error'),
  });

  const updateMut = useMutation({
    mutationFn: async () => (await api.put(`/admin/teachers/${editing.id}`, editing)).data,
    onSuccess: () => { notify('Teacher updated.', 'success'); setEditing(null); qc.invalidateQueries({ queryKey: ['teachers'] }); },
    onError: (e) => notify(extractErrorMessage(e), 'error'),
  });

  const delMut = useMutation({
    mutationFn: async (id: string) => (await api.delete(`/admin/teachers/${id}`)).data,
    onSuccess: () => { notify('Teacher removed.', 'info'); qc.invalidateQueries({ queryKey: ['teachers'] }); },
    onError: (e) => notify(extractErrorMessage(e), 'error'),
  });

  const toggleStatusMut = useMutation({
    mutationFn: async ({ userId, isActive }: { userId: string; isActive: boolean }) =>
      (await api.patch(`/admin/users/${userId}/status`, { isActive })).data,
    onSuccess: () => { notify('Teacher status updated.', 'success'); qc.invalidateQueries({ queryKey: ['teachers'] }); },
    onError: (e) => notify(extractErrorMessage(e), 'error'),
  });

  if (q.isLoading) return <LoadingState message="Loading teachers..." />;
  const items = (q.data || []).filter((t: any) => !search.trim() || `${t.employeeId} ${t.user?.fullName} ${t.user?.email}`.toLowerCase().includes(search.toLowerCase()));

  return (
    <div className="space-y-6">
      <PageHeader
        title="Teacher Management"
        description="Add, edit, activate/deactivate, and manage faculty profiles and assignments."
        actions={<Button onClick={() => { setForm({ fullName: '', email: '', phone: '', employeeId: '', departmentId: depts.data?.[0]?.id || '', designation: 'Assistant Professor', officeRoom: '', specialization: '', initialPassword: '' }); setCreateOpen(true); }}><Plus className="h-4 w-4" /> Add Teacher</Button>}
      />
      <Card className="p-4">
        <div className="relative max-w-md"><Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" /><Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search teacher name, ID, email..." className="pl-9" /></div>
      </Card>
      <Card className="p-5">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 text-slate-500">
              <tr><th className="py-2 pr-3 font-semibold">Emp ID</th><th className="py-2 pr-3 font-semibold">Name & Email</th><th className="py-2 pr-3 font-semibold">Department</th><th className="py-2 pr-3 font-semibold">Designation</th><th className="py-2 pr-3 font-semibold">Subjects</th><th className="py-2 pr-3 font-semibold">Status</th><th className="py-2 text-right font-semibold">Actions</th></tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {items.map((t: any) => (
                <tr key={t.id}>
                  <td className="py-3 pr-3 font-bold text-navy-900">{t.employeeId}</td>
                  <td className="py-3 pr-3"><p className="font-semibold">{t.user?.fullName}</p><p className="text-[11px] text-slate-500">{t.user?.email}</p></td>
                  <td className="py-3 pr-3">{t.department?.code}</td>
                  <td className="py-3 pr-3">{t.designation}</td>
                  <td className="py-3 pr-3">{(t.assignments || []).map((a: any) => a.subject?.code).join(', ') || '—'}</td>
                  <td className="py-3 pr-3"><StatusBadge status={t.user?.isActive === false ? 'REJECTED' : 'APPROVED'} /></td>
                  <td className="py-3 text-right">
                    <div className="inline-flex gap-1">
                      <Button size="sm" variant="ghost" onClick={() => setEditing({ id: t.id, fullName: t.user?.fullName || '', email: t.user?.email || '', phone: t.user?.phone || '', employeeId: t.employeeId, departmentId: t.departmentId, designation: t.designation, officeRoom: t.officeRoom || '', specialization: t.specialization || '' })}><Edit3 className="h-3.5 w-3.5" /> Edit</Button>
                      {t.user?.id && <Button size="sm" variant="ghost" onClick={() => toggleStatusMut.mutate({ userId: t.user.id, isActive: t.user.isActive === false })}>{t.user?.isActive === false ? 'Enable' : 'Disable'}</Button>}
                      <Button size="sm" variant="ghost" onClick={() => { if (confirm(`Delete teacher ${t.employeeId}?`)) delMut.mutate(t.id); }}><Trash2 className="h-3.5 w-3.5 text-rose-600" /></Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Add Teacher Account">
        <div className="grid gap-3 sm:grid-cols-2">
          <div><Label>Full Name *</Label><Input value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} /></div>
          <div><Label>Employee ID *</Label><Input value={form.employeeId} onChange={(e) => setForm({ ...form, employeeId: e.target.value })} /></div>
          <div><Label>Email *</Label><Input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></div>
          <div><Label>Phone</Label><Input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} /></div>
          <div><Label>Department *</Label><Select value={form.departmentId} onChange={(e) => setForm({ ...form, departmentId: e.target.value })}>{(depts.data || []).map((d: any) => <option key={d.id} value={d.id}>{d.name}</option>)}</Select></div>
          <div><Label>Designation *</Label><Input value={form.designation} onChange={(e) => setForm({ ...form, designation: e.target.value })} /></div>
          <div><Label>Office Room</Label><Input value={form.officeRoom} onChange={(e) => setForm({ ...form, officeRoom: e.target.value })} /></div>
          <div><Label>Initial Password (auto if blank)</Label><Input value={form.initialPassword} onChange={(e) => setForm({ ...form, initialPassword: e.target.value })} placeholder="Min 8 chars" /></div>
        </div>
        <div className="mt-4 flex justify-end gap-2"><Button variant="outline" onClick={() => setCreateOpen(false)}>Cancel</Button><Button disabled={createMut.isPending} onClick={() => createMut.mutate()}>Create Teacher</Button></div>
      </Modal>
      <Modal open={Boolean(editing)} onClose={() => setEditing(null)} title="Edit Teacher Record">
        {editing && (
          <div className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <div><Label>Full Name</Label><Input value={editing.fullName} onChange={(e) => setEditing({ ...editing, fullName: e.target.value })} /></div>
              <div><Label>Email</Label><Input value={editing.email} onChange={(e) => setEditing({ ...editing, email: e.target.value })} /></div>
              <div><Label>Designation</Label><Input value={editing.designation} onChange={(e) => setEditing({ ...editing, designation: e.target.value })} /></div>
              <div><Label>Office Room</Label><Input value={editing.officeRoom} onChange={(e) => setEditing({ ...editing, officeRoom: e.target.value })} /></div>
              <div><Label>Department</Label><Select value={editing.departmentId} onChange={(e) => setEditing({ ...editing, departmentId: e.target.value })}>{(depts.data || []).map((d: any) => <option key={d.id} value={d.id}>{d.name}</option>)}</Select></div>
              <div><Label>Phone</Label><Input value={editing.phone} onChange={(e) => setEditing({ ...editing, phone: e.target.value })} /></div>
              <div className="sm:col-span-2"><Label>Specialization</Label><Input value={editing.specialization} onChange={(e) => setEditing({ ...editing, specialization: e.target.value })} /></div>
            </div>
            <div className="flex justify-end gap-2"><Button variant="outline" onClick={() => setEditing(null)}>Cancel</Button><Button onClick={() => updateMut.mutate()}>Save</Button></div>
          </div>
        )}
      </Modal>
      <GeneratedCredentialsBanner creds={shownCreds} onClose={() => setShownCreds([])} />
    </div>
  );
}

export function AdminWardensPage() {
  const qc = useQueryClient();
  const { notify } = useToast();
  const [search, setSearch] = useState('');
  const [createOpen, setCreateOpen] = useState(false);
  const [editing, setEditing] = useState<any>(null);
  const [shownCreds, setShownCreds] = useState<any[]>([]);
  const [form, setForm] = useState({ fullName: '', email: '', phone: '', initialPassword: '' });

  const q = useQuery({ queryKey: ['admin-wardens'], queryFn: async () => (await api.get('/admin/wardens')).data.data });

  const createMut = useMutation({
    mutationFn: async () => (await api.post('/admin/wardens', { ...form, initialPassword: form.initialPassword || undefined })).data,
    onSuccess: (res) => {
      notify('Warden account created.', 'success');
      setCreateOpen(false);
      setForm({ fullName: '', email: '', phone: '', initialPassword: '' });
      if (res.data?.generatedCredentials) setShownCreds([res.data.generatedCredentials]);
      qc.invalidateQueries({ queryKey: ['admin-wardens'] });
    },
    onError: (e) => notify(extractErrorMessage(e), 'error'),
  });

  const updateMut = useMutation({
    mutationFn: async () => (await api.put(`/admin/wardens/${editing.id}`, editing)).data,
    onSuccess: () => { notify('Warden updated.', 'success'); setEditing(null); qc.invalidateQueries({ queryKey: ['admin-wardens'] }); },
    onError: (e) => notify(extractErrorMessage(e), 'error'),
  });

  const delMut = useMutation({
    mutationFn: async (id: string) => (await api.delete(`/admin/wardens/${id}`)).data,
    onSuccess: (res) => { notify(res.message || 'Warden updated.', 'info'); qc.invalidateQueries({ queryKey: ['admin-wardens'] }); },
    onError: (e) => notify(extractErrorMessage(e), 'error'),
  });

  if (q.isLoading) return <LoadingState message="Loading wardens..." />;
  const items = (q.data || []).filter((w: any) => !search.trim() || `${w.fullName} ${w.email}`.toLowerCase().includes(search.toLowerCase()));

  return (
    <div className="space-y-6">
      <PageHeader
        title="Warden Management"
        description="Add, edit, activate/deactivate, and manage authorized hostel wardens and outpass approvers."
        actions={<Button onClick={() => setCreateOpen(true)}><Plus className="h-4 w-4" /> Add Warden</Button>}
      />
      <Card className="p-4">
        <div className="relative max-w-md"><Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" /><Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search warden name or email..." className="pl-9" /></div>
      </Card>
      <div className="grid gap-4 md:grid-cols-2">
        {items.map((w: any) => (
          <Card key={w.id} className="p-5">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-base font-bold text-slate-900">{w.fullName}</h3>
                <p className="text-xs text-slate-500">{w.email}</p>
                <p className="mt-1 text-xs text-slate-600">Phone: {w.phone || '—'}</p>
                <p className="mt-1 text-[11px] text-slate-400">Last Login: {w.lastLoginAt ? formatDateTime(w.lastLoginAt) : 'Never'}</p>
              </div>
              <StatusBadge status={w.isActive ? 'APPROVED' : 'REJECTED'} />
            </div>
            <div className="mt-3 flex flex-wrap gap-2 border-t border-slate-100 pt-3">
              <Button size="sm" variant="outline" onClick={() => setEditing({ id: w.id, fullName: w.fullName, email: w.email, phone: w.phone || '', isActive: w.isActive })}>
                <Edit3 className="h-3.5 w-3.5" /> Edit
              </Button>
              <Button size="sm" variant="ghost" onClick={() => api.put(`/admin/wardens/${w.id}`, { isActive: !w.isActive }).then(() => { notify('Status updated.', 'success'); qc.invalidateQueries({ queryKey: ['admin-wardens'] }); }).catch((e) => notify(extractErrorMessage(e), 'error'))}>
                <KeyRound className="h-3.5 w-3.5" /> {w.isActive ? 'Deactivate' : 'Activate'}
              </Button>
              <Button size="sm" variant="ghost" className="text-rose-600" onClick={() => { if (confirm(`Remove/deactivate warden ${w.fullName}?`)) delMut.mutate(w.id); }}>
                <Trash2 className="h-3.5 w-3.5" /> Delete
              </Button>
            </div>
          </Card>
        ))}
      </div>
      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Add Warden Account">
        <div className="space-y-3">
          <div><Label>Full Name *</Label><Input value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} /></div>
          <div><Label>Email *</Label><Input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></div>
          <div><Label>Phone</Label><Input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} /></div>
          <div><Label>Initial Password (auto if blank)</Label><Input value={form.initialPassword} onChange={(e) => setForm({ ...form, initialPassword: e.target.value })} placeholder="Min 8 chars" /></div>
          <div className="flex justify-end gap-2"><Button variant="outline" onClick={() => setCreateOpen(false)}>Cancel</Button><Button disabled={createMut.isPending} onClick={() => createMut.mutate()}>Create Warden</Button></div>
        </div>
      </Modal>
      <Modal open={Boolean(editing)} onClose={() => setEditing(null)} title="Edit Warden Account">
        {editing && (
          <div className="space-y-3">
            <div><Label>Full Name</Label><Input value={editing.fullName} onChange={(e) => setEditing({ ...editing, fullName: e.target.value })} /></div>
            <div><Label>Email</Label><Input type="email" value={editing.email} onChange={(e) => setEditing({ ...editing, email: e.target.value })} /></div>
            <div><Label>Phone</Label><Input value={editing.phone} onChange={(e) => setEditing({ ...editing, phone: e.target.value })} /></div>
            <div className="flex justify-end gap-2"><Button variant="outline" onClick={() => setEditing(null)}>Cancel</Button><Button onClick={() => updateMut.mutate()}>Save</Button></div>
          </div>
        )}
      </Modal>
      <GeneratedCredentialsBanner creds={shownCreds} onClose={() => setShownCreds([])} />
    </div>
  );
}

export function AdminGuardsPage() {
  const qc = useQueryClient();
  const { notify } = useToast();
  const [search, setSearch] = useState('');
  const [createOpen, setCreateOpen] = useState(false);
  const [editing, setEditing] = useState<any>(null);
  const [shownCreds, setShownCreds] = useState<any[]>([]);
  const [form, setForm] = useState({ fullName: '', email: '', phone: '', guardId: '', badgeNumber: '', gateLocation: 'Main Campus Gate', shift: 'Day Shift (06:00 – 18:00)', initialPassword: '' });

  const q = useQuery({ queryKey: ['admin-guards'], queryFn: async () => (await api.get('/admin/security-guards')).data.data });

  const createMut = useMutation({
    mutationFn: async () => (await api.post('/admin/security-guards', { ...form, initialPassword: form.initialPassword || undefined })).data,
    onSuccess: (res) => {
      notify('Security Guard account created.', 'success');
      setCreateOpen(false);
      if (res.data?.generatedCredentials) setShownCreds([res.data.generatedCredentials]);
      qc.invalidateQueries({ queryKey: ['admin-guards'] });
    },
    onError: (e) => notify(extractErrorMessage(e), 'error'),
  });

  const updateMut = useMutation({
    mutationFn: async () => (await api.put(`/admin/security-guards/${editing.id}`, editing)).data,
    onSuccess: () => { notify('Security Guard updated.', 'success'); setEditing(null); qc.invalidateQueries({ queryKey: ['admin-guards'] }); },
    onError: (e) => notify(extractErrorMessage(e), 'error'),
  });

  const delMut = useMutation({
    mutationFn: async (id: string) => (await api.delete(`/admin/security-guards/${id}`)).data,
    onSuccess: (res) => { notify(res.message || 'Guard updated.', 'info'); qc.invalidateQueries({ queryKey: ['admin-guards'] }); },
    onError: (e) => notify(extractErrorMessage(e), 'error'),
  });

  const toggleStatusMut = useMutation({
    mutationFn: async ({ userId, isActive }: { userId: string; isActive: boolean }) =>
      (await api.patch(`/admin/users/${userId}/status`, { isActive })).data,
    onSuccess: () => { notify('Guard status updated.', 'success'); qc.invalidateQueries({ queryKey: ['admin-guards'] }); },
    onError: (e) => notify(extractErrorMessage(e), 'error'),
  });

  if (q.isLoading) return <LoadingState message="Loading security guards..." />;
  const items = (q.data || []).filter((g: any) => !search.trim() || `${g.guardId} ${g.user?.fullName} ${g.gateLocation}`.toLowerCase().includes(search.toLowerCase()));

  return (
    <div className="space-y-6">
      <PageHeader
        title="Security Guard Management"
        description="Add, edit, activate/deactivate gate verification personnel, assigned gates, shifts, and badge details."
        actions={<Button onClick={() => { setForm({ fullName: '', email: '', phone: '', guardId: '', badgeNumber: '', gateLocation: 'Main Campus Gate', shift: 'Day Shift (06:00 – 18:00)', initialPassword: '' }); setCreateOpen(true); }}><Plus className="h-4 w-4" /> Add Security Guard</Button>}
      />
      <Card className="p-4">
        <div className="relative max-w-md"><Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" /><Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search guard ID, name, or gate..." className="pl-9" /></div>
      </Card>
      <div className="grid gap-4 md:grid-cols-2">
        {items.map((g: any) => (
          <Card key={g.id} className="p-5">
            <div className="flex items-start justify-between gap-2">
              <div>
                <span className="inline-flex items-center gap-1 rounded bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800">
                  <ShieldCheck className="h-3 w-3" /> {g.guardId}
                </span>
                <h3 className="mt-2 text-base font-bold text-slate-900">{g.user?.fullName}</h3>
                <p className="text-xs text-slate-500">{g.user?.email} · {g.user?.phone || '—'}</p>
                <p className="mt-1 text-xs text-slate-700"><strong>Gate:</strong> {g.gateLocation} · <strong>Shift:</strong> {g.shift}</p>
              </div>
              <StatusBadge status={g.user?.isActive === false ? 'REJECTED' : 'APPROVED'} />
            </div>
            <div className="mt-3 flex flex-wrap gap-2 border-t border-slate-100 pt-3">
              <Button size="sm" variant="outline" onClick={() => setEditing({ id: g.id, fullName: g.user?.fullName || '', phone: g.user?.phone || '', gateLocation: g.gateLocation, shift: g.shift, badgeNumber: g.badgeNumber || '' })}>
                <Edit3 className="h-3.5 w-3.5" /> Edit
              </Button>
              {g.user?.id && (
                <Button size="sm" variant="ghost" onClick={() => toggleStatusMut.mutate({ userId: g.user.id, isActive: g.user.isActive === false })}>
                  {g.user?.isActive === false ? 'Enable' : 'Disable'}
                </Button>
              )}
              <Button size="sm" variant="ghost" className="text-rose-600" onClick={() => { if (confirm(`Remove/deactivate guard ${g.guardId}?`)) delMut.mutate(g.id); }}>
                <Trash2 className="h-3.5 w-3.5" /> Delete
              </Button>
            </div>
          </Card>
        ))}
      </div>
      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Add Security Guard Account">
        <div className="grid gap-3 sm:grid-cols-2">
          <div><Label>Full Name *</Label><Input value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} /></div>
          <div><Label>Guard ID *</Label><Input value={form.guardId} onChange={(e) => setForm({ ...form, guardId: e.target.value })} placeholder="GRD-005" /></div>
          <div><Label>Email *</Label><Input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></div>
          <div><Label>Phone</Label><Input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} /></div>
          <div><Label>Gate Location *</Label><Input value={form.gateLocation} onChange={(e) => setForm({ ...form, gateLocation: e.target.value })} /></div>
          <div><Label>Shift *</Label><Input value={form.shift} onChange={(e) => setForm({ ...form, shift: e.target.value })} /></div>
          <div><Label>Badge Number</Label><Input value={form.badgeNumber} onChange={(e) => setForm({ ...form, badgeNumber: e.target.value })} /></div>
          <div><Label>Initial Password (auto if blank)</Label><Input value={form.initialPassword} onChange={(e) => setForm({ ...form, initialPassword: e.target.value })} /></div>
        </div>
        <div className="mt-4 flex justify-end gap-2"><Button variant="outline" onClick={() => setCreateOpen(false)}>Cancel</Button><Button disabled={createMut.isPending} onClick={() => createMut.mutate()}>Create Guard</Button></div>
      </Modal>
      <Modal open={Boolean(editing)} onClose={() => setEditing(null)} title="Edit Security Guard Assignment">
        {editing && (
          <div className="space-y-3">
            <div><Label>Full Name</Label><Input value={editing.fullName} onChange={(e) => setEditing({ ...editing, fullName: e.target.value })} /></div>
            <div><Label>Phone</Label><Input value={editing.phone} onChange={(e) => setEditing({ ...editing, phone: e.target.value })} /></div>
            <div><Label>Gate Location</Label><Input value={editing.gateLocation} onChange={(e) => setEditing({ ...editing, gateLocation: e.target.value })} /></div>
            <div><Label>Shift</Label><Input value={editing.shift} onChange={(e) => setEditing({ ...editing, shift: e.target.value })} /></div>
            <div className="flex justify-end gap-2"><Button variant="outline" onClick={() => setEditing(null)}>Cancel</Button><Button onClick={() => updateMut.mutate()}>Save</Button></div>
          </div>
        )}
      </Modal>
      <GeneratedCredentialsBanner creds={shownCreds} onClose={() => setShownCreds([])} />
    </div>
  );
}
