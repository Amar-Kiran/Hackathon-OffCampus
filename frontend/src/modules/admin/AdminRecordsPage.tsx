import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Trash2, Users, BookOpenCheck, Building2 } from 'lucide-react';
import { api, extractErrorMessage } from '@/services/api';
import { useToast } from '@/components/shared/Toast';
import { LoadingState, PageHeader } from '@/components/shared/Common';
import { Button, Card, Input, Label, Modal, Select } from '@/components/ui/Primitives';

export function AdminRecordsPage() {
  const queryClient = useQueryClient();
  const { notify } = useToast();
  const [tab, setTab] = useState<'students' | 'teachers' | 'departments'>('students');
  const [modalOpen, setModalOpen] = useState(false);

  const [stuForm, setStuForm] = useState({
    fullName: '', email: '', phone: '', studentId: '', departmentId: 'dept-cse', year: 3, semester: 6, sectionId: 'sec-cse-3a', hostelBlock: 'Day Scholar',
  });
  const [tchForm, setTchForm] = useState({
    fullName: '', email: '', phone: '', employeeId: '', departmentId: 'dept-cse', designation: 'Assistant Professor', officeRoom: '', specialization: '',
  });
  const [deptForm, setDeptForm] = useState({
    code: '', name: '', building: '', headName: '', email: '', phone: '', description: '',
  });

  const studentsQuery = useQuery({ queryKey: ['students'], queryFn: async () => (await api.get('/students')).data.data });
  const teachersQuery = useQuery({ queryKey: ['teachers'], queryFn: async () => (await api.get('/teachers')).data.data });
  const deptsQuery = useQuery({ queryKey: ['departments'], queryFn: async () => (await api.get('/admin/departments')).data.data });
  const subjectsQuery = useQuery({ queryKey: ['subjects'], queryFn: async () => (await api.get('/admin/subjects')).data.data });

  const addStudent = useMutation({
    mutationFn: async () => (await api.post('/admin/students', stuForm)).data,
    onSuccess: () => {
      notify('Student record added.', 'success');
      setModalOpen(false);
      queryClient.invalidateQueries({ queryKey: ['students'] });
      queryClient.invalidateQueries({ queryKey: ['admin-overview'] });
    },
    onError: (err) => notify(extractErrorMessage(err), 'error'),
  });

  const deleteStudent = useMutation({
    mutationFn: async (id: string) => (await api.delete(`/admin/students/${id}`)).data,
    onSuccess: () => {
      notify('Student removed.', 'info');
      queryClient.invalidateQueries({ queryKey: ['students'] });
    },
  });

  const addTeacher = useMutation({
    mutationFn: async () => (await api.post('/admin/teachers', tchForm)).data,
    onSuccess: () => {
      notify('Teacher record added.', 'success');
      setModalOpen(false);
      queryClient.invalidateQueries({ queryKey: ['teachers'] });
    },
    onError: (err) => notify(extractErrorMessage(err), 'error'),
  });

  const deleteTeacher = useMutation({
    mutationFn: async (id: string) => (await api.delete(`/admin/teachers/${id}`)).data,
    onSuccess: () => {
      notify('Teacher removed.', 'info');
      queryClient.invalidateQueries({ queryKey: ['teachers'] });
    },
  });

  const addDept = useMutation({
    mutationFn: async () => (await api.post('/admin/departments', deptForm)).data,
    onSuccess: () => {
      notify('Department created.', 'success');
      setModalOpen(false);
      queryClient.invalidateQueries({ queryKey: ['departments'] });
    },
    onError: (err) => notify(extractErrorMessage(err), 'error'),
  });

  if (studentsQuery.isLoading || teachersQuery.isLoading || deptsQuery.isLoading) {
    return <LoadingState message="Loading campus records..." />;
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Records & Academic Structure"
        description="Manage student profiles, faculty records, departments, and subjects."
        actions={
          <Button onClick={() => setModalOpen(true)}>
            <Plus className="h-4 w-4" />
            Add {tab === 'students' ? 'Student' : tab === 'teachers' ? 'Teacher' : 'Department'}
          </Button>
        }
      />

      <div className="flex flex-wrap gap-2">
        {[
          { id: 'students', label: `Students (${studentsQuery.data?.length || 0})`, icon: Users },
          { id: 'teachers', label: `Teachers (${teachersQuery.data?.length || 0})`, icon: BookOpenCheck },
          { id: 'departments', label: `Departments & Subjects (${deptsQuery.data?.length || 0})`, icon: Building2 },
        ].map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              onClick={() => setTab(t.id as any)}
              className={`inline-flex items-center gap-2 rounded-xl border px-4 py-2 text-xs font-bold ${
                tab === t.id ? 'border-navy-900 bg-navy-900 text-white' : 'border-slate-200 bg-white text-slate-600'
              }`}
            >
              <Icon className="h-4 w-4" /> {t.label}
            </button>
          );
        })}
      </div>

      {tab === 'students' && (
        <Card className="p-5">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 text-slate-500">
                <tr>
                  <th className="py-2 pr-3 font-semibold">Student ID</th>
                  <th className="py-2 pr-3 font-semibold">Name</th>
                  <th className="py-2 pr-3 font-semibold">Department</th>
                  <th className="py-2 pr-3 font-semibold">Year / Sem</th>
                  <th className="py-2 pr-3 font-semibold">Hostel</th>
                  <th className="py-2 text-right font-semibold">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(studentsQuery.data || []).map((s: any) => (
                  <tr key={s.id}>
                    <td className="py-3 pr-3 font-bold text-navy-900">{s.studentId}</td>
                    <td className="py-3 pr-3"><p className="font-semibold">{s.user?.fullName}</p><p className="text-[11px] text-slate-400">{s.user?.email}</p></td>
                    <td className="py-3 pr-3">{s.department?.code}</td>
                    <td className="py-3 pr-3">Y{s.year} / S{s.semester}</td>
                    <td className="py-3 pr-3 text-slate-500">{s.hostelBlock} {s.hostelRoom !== '—' ? s.hostelRoom : ''}</td>
                    <td className="py-3 text-right">
                      <button onClick={() => deleteStudent.mutate(s.id)} className="text-rose-500 hover:text-rose-700"><Trash2 className="h-4 w-4" /></button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {tab === 'teachers' && (
        <Card className="p-5">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 text-slate-500">
                <tr>
                  <th className="py-2 pr-3 font-semibold">Emp ID</th>
                  <th className="py-2 pr-3 font-semibold">Name</th>
                  <th className="py-2 pr-3 font-semibold">Department</th>
                  <th className="py-2 pr-3 font-semibold">Designation</th>
                  <th className="py-2 pr-3 font-semibold">Assigned Subjects</th>
                  <th className="py-2 text-right font-semibold">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(teachersQuery.data || []).map((t: any) => (
                  <tr key={t.id}>
                    <td className="py-3 pr-3 font-bold text-navy-900">{t.employeeId}</td>
                    <td className="py-3 pr-3"><p className="font-semibold">{t.user?.fullName}</p><p className="text-[11px] text-slate-400">{t.user?.email}</p></td>
                    <td className="py-3 pr-3">{t.department?.code}</td>
                    <td className="py-3 pr-3">{t.designation}</td>
                    <td className="py-3 pr-3">{(t.assignments || []).map((a: any) => a.subject?.code).join(', ') || '—'}</td>
                    <td className="py-3 text-right">
                      <button onClick={() => deleteTeacher.mutate(t.id)} className="text-rose-500 hover:text-rose-700"><Trash2 className="h-4 w-4" /></button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {tab === 'departments' && (
        <div className="space-y-6">
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {(deptsQuery.data || []).map((d: any) => (
              <Card key={d.id} className="p-4">
                <span className="rounded bg-navy-900 px-2 py-0.5 text-[11px] font-bold text-white">{d.code}</span>
                <h4 className="mt-2 text-sm font-bold text-slate-900">{d.name}</h4>
                <p className="mt-1 text-xs text-slate-500">{d.building} · Head: {d.headName || '—'}</p>
                <p className="mt-1 text-[11px] text-slate-600">{d.description}</p>
              </Card>
            ))}
          </div>
          <Card className="p-5">
            <h3 className="mb-3 text-sm font-bold text-slate-900">Subjects Catalog ({subjectsQuery.data?.length || 0})</h3>
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {(subjectsQuery.data || []).map((s: any) => (
                <div key={s.id} className="rounded-lg border border-slate-100 bg-slate-50 p-3 text-xs">
                  <p className="font-bold text-navy-900">{s.code} — {s.name}</p>
                  <p className="text-slate-500">{s.department?.code} · Sem {s.semester} · {s.credits} credits</p>
                </div>
              ))}
            </div>
          </Card>
        </div>
      )}

      {/* Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={`Add ${tab === 'students' ? 'Student' : tab === 'teachers' ? 'Teacher' : 'Department'}`}
      >
        {tab === 'students' && (
          <div className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <div><Label>Full Name *</Label><Input value={stuForm.fullName} onChange={(e) => setStuForm({ ...stuForm, fullName: e.target.value })} /></div>
              <div><Label>Student ID *</Label><Input value={stuForm.studentId} onChange={(e) => setStuForm({ ...stuForm, studentId: e.target.value })} placeholder="C360-CS-2399" /></div>
              <div><Label>Email *</Label><Input value={stuForm.email} onChange={(e) => setStuForm({ ...stuForm, email: e.target.value })} /></div>
              <div><Label>Phone</Label><Input value={stuForm.phone} onChange={(e) => setStuForm({ ...stuForm, phone: e.target.value })} /></div>
              <div>
                <Label>Department</Label>
                <Select value={stuForm.departmentId} onChange={(e) => setStuForm({ ...stuForm, departmentId: e.target.value })}>
                  {(deptsQuery.data || []).map((d: any) => <option key={d.id} value={d.id}>{d.name}</option>)}
                </Select>
              </div>
              <div><Label>Hostel Block</Label><Input value={stuForm.hostelBlock} onChange={(e) => setStuForm({ ...stuForm, hostelBlock: e.target.value })} /></div>
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setModalOpen(false)}>Cancel</Button>
              <Button onClick={() => addStudent.mutate()}>Add Student</Button>
            </div>
          </div>
        )}
        {tab === 'teachers' && (
          <div className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <div><Label>Full Name *</Label><Input value={tchForm.fullName} onChange={(e) => setTchForm({ ...tchForm, fullName: e.target.value })} /></div>
              <div><Label>Employee ID *</Label><Input value={tchForm.employeeId} onChange={(e) => setTchForm({ ...tchForm, employeeId: e.target.value })} placeholder="EMP-CSE-199" /></div>
              <div><Label>Email *</Label><Input value={tchForm.email} onChange={(e) => setTchForm({ ...tchForm, email: e.target.value })} /></div>
              <div><Label>Designation *</Label><Input value={tchForm.designation} onChange={(e) => setTchForm({ ...tchForm, designation: e.target.value })} /></div>
              <div>
                <Label>Department</Label>
                <Select value={tchForm.departmentId} onChange={(e) => setTchForm({ ...tchForm, departmentId: e.target.value })}>
                  {(deptsQuery.data || []).map((d: any) => <option key={d.id} value={d.id}>{d.name}</option>)}
                </Select>
              </div>
              <div><Label>Office Room</Label><Input value={tchForm.officeRoom} onChange={(e) => setTchForm({ ...tchForm, officeRoom: e.target.value })} /></div>
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setModalOpen(false)}>Cancel</Button>
              <Button onClick={() => addTeacher.mutate()}>Add Teacher</Button>
            </div>
          </div>
        )}
        {tab === 'departments' && (
          <div className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <div><Label>Code *</Label><Input value={deptForm.code} onChange={(e) => setDeptForm({ ...deptForm, code: e.target.value })} placeholder="AIML" /></div>
              <div><Label>Name *</Label><Input value={deptForm.name} onChange={(e) => setDeptForm({ ...deptForm, name: e.target.value })} /></div>
              <div><Label>Building</Label><Input value={deptForm.building} onChange={(e) => setDeptForm({ ...deptForm, building: e.target.value })} /></div>
              <div><Label>Head Name</Label><Input value={deptForm.headName} onChange={(e) => setDeptForm({ ...deptForm, headName: e.target.value })} /></div>
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setModalOpen(false)}>Cancel</Button>
              <Button onClick={() => addDept.mutate()}>Create Department</Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
