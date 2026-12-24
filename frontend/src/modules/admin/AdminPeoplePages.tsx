import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Edit3, Plus, ShieldCheck, Trash2, Search } from 'lucide-react';
import { api, extractErrorMessage } from '@/services/api';
import { useToast } from '@/components/shared/Toast';
import { LoadingState, PageHeader, StatusBadge } from '@/components/shared/Common';
import { Button, Card, Input, Label, Modal, Select } from '@/components/ui/Primitives';
import { formatDateTime } from '@/utils/format';

export function AdminStudentsPage() {
  const qc = useQueryClient();
  const { notify } = useToast();
  const [search, setSearch] = useState('');
  const [editing, setEditing] = useState<any>(null);
  const [createOpen, setCreateOpen] = useState(false);

  const [form, setForm] = useState({
    fullName: '', email: '', phone: '', studentId: '', departmentId: 'dept-cse',
    year: 3, semester: 6, hostelBlock: 'Day Scholar', hostelRoom: '—', guardianName: '', guardianPhone: '',
  });

  const q = useQuery({ queryKey: ['students'], queryFn: async () => (await api.get('/students')).data.data });
  const depts = useQuery({ queryKey: ['departments'], queryFn: async () => (await api.get('/admin/departments')).data.data });

  const createMut = useMutation({
    mutationFn: async () => (await api.post('/admin/students', form)).data,
    onSuccess: () => { notify('Student created.', 'success'); setCreateOpen(false); qc.invalidateQueries({ queryKey: ['students'] }); },
    onError: (e) => notify(extractErrorMessage(e), 'error'),
  });

  const updateMut = useMutation({
    mutationFn: async () => (await api.put(`/admin/students/${editing.id}`, editing)).data,
    onSuccess: () => { notify('Student updated.', 'success'); setEditing(null); qc.invalidateQueries({ queryKey: ['students'] }); },
    onError: (e) => notify(extractErrorMessage(e), 'error'),
  });

  const delMut = useMutation({
    mutationFn: async (id: string) => (await api.delete(`/admin/students/${id}`)).data,
    onSuccess: () => { notify('Student removed.', 'info'); qc.invalidateQueries({ queryKey: ['students'] }); },
    onError: (e) => notify(extractErrorMessage(e), 'error'),
  });

  if (q.isLoading) return <LoadingState message="Loading students..." />;
  const items = (q.data || []).filter((s: any) =>
    !search.trim() ||
    s.user?.fullName?.toLowerCase().includes(search.toLowerCase()) ||
    s.studentId.toLowerCase().includes(search.toLowerCase()) ||
    s.user?.email?.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Student Management"
        description="Add, edit, search, and manage student accounts, profiles, departments, and hostel assignments."
        actions={<Button onClick={() => setCreateOpen(true)}><Plus className="h-4 w-4" /> Add Student</Button>}
      />
      <Card className="p-4">
        <div className="relative max-w-md">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search student name, ID, or email..." className="pl-9" />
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
                <th className="py-2 text-right font-semibold">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {items.map((s: any) => (
                <tr key={s.id}>
                  <td className="py-3 pr-3 font-bold text-navy-900">{s.studentId}</td>
                  <td className="py-3 pr-3"><p className="font-semibold text-slate-900">{s.user?.fullName}</p><p className="text-[11px] text-slate-500">{s.user?.email}</p></td>
                  <td className="py-3 pr-3">{s.department?.code}</td>
                  <td className="py-3 pr-3">Y{s.year} / S{s.semester}</td>
                  <td className="py-3 pr-3 text-slate-500">{s.hostelBlock} {s.hostelRoom !== '—' ? s.hostelRoom : ''}</td>
                  <td className="py-3 text-right">
                    <div className="inline-flex gap-1">
                      <Button
                        size="sm" variant="ghost"
                        onClick={() => setEditing({
                          id: s.id, fullName: s.user?.fullName || '', email: s.user?.email || '', phone: s.user?.phone || '',
                          studentId: s.studentId, departmentId: s.departmentId, year: s.year, semester: s.semester,
                          hostelBlock: s.hostelBlock || '', hostelRoom: s.hostelRoom || '', guardianName: s.guardianName || '', guardianPhone: s.guardianPhone || '',
                        })}
                      ><Edit3 className="h-3.5 w-3.5" /> Edit</Button>
                      <Button size="sm" variant="ghost" onClick={() => { if (confirm(`Delete student ${s.studentId}?`)) delMut.mutate(s.id); }}>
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

      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Add Student">
        <div className="grid gap-3 sm:grid-cols-2">
          <div><Label>Full Name *</Label><Input value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} /></div>
          <div><Label>Student ID *</Label><Input value={form.studentId} onChange={(e) => setForm({ ...form, studentId: e.target.value })} /></div>
          <div><Label>Email *</Label><Input value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></div>
          <div><Label>Phone</Label><Input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} /></div>
          <div><Label>Department</Label><Select value={form.departmentId} onChange={(e) => setForm({ ...form, departmentId: e.target.value })}>{(depts.data || []).map((d: any) => <option key={d.id} value={d.id}>{d.name}</option>)}</Select></div>
          <div><Label>Hostel Block</Label><Input value={form.hostelBlock} onChange={(e) => setForm({ ...form, hostelBlock: e.target.value })} /></div>
        </div>
        <div className="mt-4 flex justify-end gap-2"><Button variant="outline" onClick={() => setCreateOpen(false)}>Cancel</Button><Button onClick={() => createMut.mutate()}>Create</Button></div>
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
    </div>
  );
}

export function AdminTeachersPage() {
  const qc = useQueryClient();
  const { notify } = useToast();
  const [editing, setEditing] = useState<any>(null);

  const q = useQuery({ queryKey: ['teachers'], queryFn: async () => (await api.get('/teachers')).data.data });
  const depts = useQuery({ queryKey: ['departments'], queryFn: async () => (await api.get('/admin/departments')).data.data });

  const updateMut = useMutation({
    mutationFn: async () => (await api.put(`/admin/teachers/${editing.id}`, editing)).data,
    onSuccess: () => { notify('Teacher updated.', 'success'); setEditing(null); qc.invalidateQueries({ queryKey: ['teachers'] }); },
    onError: (e) => notify(extractErrorMessage(e), 'error'),
  });

  if (q.isLoading) return <LoadingState message="Loading teachers..." />;

  return (
    <div className="space-y-6">
      <PageHeader title="Teacher Management" description="Manage faculty profiles, departments, designations, and subject assignments." />
      <Card className="p-5">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 text-slate-500">
              <tr>
                <th className="py-2 pr-3 font-semibold">Emp ID</th>
                <th className="py-2 pr-3 font-semibold">Name & Email</th>
                <th className="py-2 pr-3 font-semibold">Department</th>
                <th className="py-2 pr-3 font-semibold">Designation</th>
                <th className="py-2 pr-3 font-semibold">Office</th>
                <th className="py-2 pr-3 font-semibold">Subjects</th>
                <th className="py-2 text-right font-semibold">Edit</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {(q.data || []).map((t: any) => (
                <tr key={t.id}>
                  <td className="py-3 pr-3 font-bold text-navy-900">{t.employeeId}</td>
                  <td className="py-3 pr-3"><p className="font-semibold">{t.user?.fullName}</p><p className="text-[11px] text-slate-500">{t.user?.email}</p></td>
                  <td className="py-3 pr-3">{t.department?.code}</td>
                  <td className="py-3 pr-3">{t.designation}</td>
                  <td className="py-3 pr-3 text-slate-500">{t.officeRoom || '—'}</td>
                  <td className="py-3 pr-3">{(t.assignments || []).map((a: any) => a.subject?.code).join(', ') || '—'}</td>
                  <td className="py-3 text-right">
                    <Button size="sm" variant="ghost" onClick={() => setEditing({ id: t.id, fullName: t.user?.fullName || '', email: t.user?.email || '', phone: t.user?.phone || '', employeeId: t.employeeId, departmentId: t.departmentId, designation: t.designation, officeRoom: t.officeRoom || '', specialization: t.specialization || '' })}>
                      <Edit3 className="h-3.5 w-3.5" /> Edit
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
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
    </div>
  );
}

export function AdminWardensPage() {
  const q = useQuery({ queryKey: ['admin-wardens'], queryFn: async () => (await api.get('/admin/wardens')).data.data });
  if (q.isLoading) return <LoadingState message="Loading wardens..." />;
  return (
    <div className="space-y-6">
      <PageHeader title="Warden Management" description="Authorized outpass approvers and hostel welfare personnel. Create or reset accounts in User Management." />
      <div className="grid gap-4 md:grid-cols-2">
        {(q.data || []).map((w: any) => (
          <Card key={w.id} className="p-5">
            <div className="flex items-start justify-between">
              <div>
                <h3 className="text-base font-bold text-slate-900">{w.fullName}</h3>
                <p className="text-xs text-slate-500">{w.email}</p>
                <p className="mt-1 text-xs text-slate-600">Phone: {w.phone || '—'}</p>
                <p className="mt-1 text-[11px] text-slate-400">Last Login: {w.lastLoginAt ? formatDateTime(w.lastLoginAt) : 'Never'}</p>
              </div>
              <StatusBadge status={w.isActive ? 'APPROVED' : 'REJECTED'} />
            </div>
          </Card>
        ))}
      </div>
    </div>
  );
}

export function AdminGuardsPage() {
  const qc = useQueryClient();
  const { notify } = useToast();
  const [editing, setEditing] = useState<any>(null);
  const q = useQuery({ queryKey: ['admin-guards'], queryFn: async () => (await api.get('/admin/security-guards')).data.data });

  const updateMut = useMutation({
    mutationFn: async () => (await api.put(`/admin/security-guards/${editing.id}`, editing)).data,
    onSuccess: () => { notify('Security Guard updated.', 'success'); setEditing(null); qc.invalidateQueries({ queryKey: ['admin-guards'] }); },
    onError: (e) => notify(extractErrorMessage(e), 'error'),
  });

  if (q.isLoading) return <LoadingState message="Loading security guards..." />;
  return (
    <div className="space-y-6">
      <PageHeader title="Security Guard Management" description="Manage gate verification personnel, assigned gates, shifts, and badge details." />
      <div className="grid gap-4 md:grid-cols-2">
        {(q.data || []).map((g: any) => (
          <Card key={g.id} className="p-5">
            <div className="flex items-start justify-between">
              <div>
                <span className="inline-flex items-center gap-1 rounded bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800">
                  <ShieldCheck className="h-3 w-3" /> {g.guardId}
                </span>
                <h3 className="mt-2 text-base font-bold text-slate-900">{g.user?.fullName}</h3>
                <p className="text-xs text-slate-500">{g.user?.email} · {g.user?.phone || '—'}</p>
                <p className="mt-1 text-xs text-slate-700"><strong>Gate:</strong> {g.gateLocation} · <strong>Shift:</strong> {g.shift}</p>
              </div>
              <Button size="sm" variant="outline" onClick={() => setEditing({ id: g.id, fullName: g.user?.fullName || '', phone: g.user?.phone || '', gateLocation: g.gateLocation, shift: g.shift, badgeNumber: g.badgeNumber || '' })}>
                <Edit3 className="h-3.5 w-3.5" /> Edit
              </Button>
            </div>
          </Card>
        ))}
      </div>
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
    </div>
  );
}
