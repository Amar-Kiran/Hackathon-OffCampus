import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Trash2, Edit3, Award } from 'lucide-react';
import { api, extractErrorMessage } from '@/services/api';
import { useToast } from '@/components/shared/Toast';
import { LoadingState, PageHeader } from '@/components/shared/Common';
import { Button, Card, Input, Label, Modal, Select } from '@/components/ui/Primitives';
import { formatDateTime } from '@/utils/format';

export function AdminDepartmentsPage() {
  const qc = useQueryClient();
  const { notify } = useToast();
  const [modal, setModal] = useState<any>(null);
  const q = useQuery({ queryKey: ['departments'], queryFn: async () => (await api.get('/admin/departments')).data.data });

  const saveMut = useMutation({
    mutationFn: async () => modal.id ? (await api.put(`/admin/departments/${modal.id}`, modal)).data : (await api.post('/admin/departments', modal)).data,
    onSuccess: () => { notify('Department saved.', 'success'); setModal(null); qc.invalidateQueries({ queryKey: ['departments'] }); },
    onError: (e) => notify(extractErrorMessage(e), 'error'),
  });
  const delMut = useMutation({
    mutationFn: async (id: string) => (await api.delete(`/admin/departments/${id}`)).data,
    onSuccess: () => { notify('Department deleted.', 'info'); qc.invalidateQueries({ queryKey: ['departments'] }); },
    onError: (e) => notify(extractErrorMessage(e), 'error'),
  });

  if (q.isLoading) return <LoadingState message="Loading departments..." />;
  return (
    <div className="space-y-6">
      <PageHeader title="Department Management" description="Add, edit, or remove academic and operational departments." actions={<Button onClick={() => setModal({ code: '', name: '', building: '', headName: '', email: '', phone: '', description: '' })}><Plus className="h-4 w-4" /> Add Department</Button>} />
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {(q.data || []).map((d: any) => (
          <Card key={d.id} className="p-4">
            <div className="flex items-start justify-between">
              <span className="rounded bg-navy-900 px-2 py-0.5 text-[11px] font-bold text-white">{d.code}</span>
              <div className="flex gap-1">
                <button onClick={() => setModal({ ...d })} className="text-slate-500 hover:text-navy-900"><Edit3 className="h-4 w-4" /></button>
                <button onClick={() => { if (confirm(`Delete ${d.name}?`)) delMut.mutate(d.id); }} className="text-rose-500 hover:text-rose-700"><Trash2 className="h-4 w-4" /></button>
              </div>
            </div>
            <h3 className="mt-2 text-sm font-bold text-slate-900">{d.name}</h3>
            <p className="mt-1 text-xs text-slate-500">{d.building} · Head: {d.headName || '—'}</p>
            <p className="mt-1 text-[11px] text-slate-600">{d.email} {d.phone && `· ${d.phone}`}</p>
          </Card>
        ))}
      </div>
      <Modal open={Boolean(modal)} onClose={() => setModal(null)} title={modal?.id ? 'Edit Department' : 'Add Department'}>
        {modal && (
          <div className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <div><Label>Code *</Label><Input value={modal.code} onChange={(e) => setModal({ ...modal, code: e.target.value })} /></div>
              <div><Label>Name *</Label><Input value={modal.name} onChange={(e) => setModal({ ...modal, name: e.target.value })} /></div>
              <div><Label>Building</Label><Input value={modal.building || ''} onChange={(e) => setModal({ ...modal, building: e.target.value })} /></div>
              <div><Label>Head Name</Label><Input value={modal.headName || ''} onChange={(e) => setModal({ ...modal, headName: e.target.value })} /></div>
              <div><Label>Email</Label><Input value={modal.email || ''} onChange={(e) => setModal({ ...modal, email: e.target.value })} /></div>
              <div><Label>Phone</Label><Input value={modal.phone || ''} onChange={(e) => setModal({ ...modal, phone: e.target.value })} /></div>
            </div>
            <div className="flex justify-end gap-2"><Button variant="outline" onClick={() => setModal(null)}>Cancel</Button><Button onClick={() => saveMut.mutate()}>Save</Button></div>
          </div>
        )}
      </Modal>
    </div>
  );
}

export function AdminClassesPage() {
  const qc = useQueryClient();
  const { notify } = useToast();
  const [clsModal, setClsModal] = useState(false);
  const [secModal, setSecModal] = useState(false);
  const [editCls, setEditCls] = useState<any>(null);
  const [editSec, setEditSec] = useState<any>(null);
  const [clsForm, setClsForm] = useState({ name: '', year: 1, semester: 1, departmentId: 'dept-cse' });
  const [secForm, setSecForm] = useState({ name: 'A', classId: '', room: '' });

  const q = useQuery({ queryKey: ['classes'], queryFn: async () => (await api.get('/admin/classes')).data.data });
  const depts = useQuery({ queryKey: ['departments'], queryFn: async () => (await api.get('/admin/departments')).data.data });

  const addCls = useMutation({
    mutationFn: async () => (await api.post('/admin/classes', clsForm)).data,
    onSuccess: () => { notify('Class created.', 'success'); setClsModal(false); qc.invalidateQueries({ queryKey: ['classes'] }); },
    onError: (e) => notify(extractErrorMessage(e), 'error'),
  });
  const updateCls = useMutation({
    mutationFn: async () => (await api.put(`/admin/classes/${editCls.id}`, { name: editCls.name, year: Number(editCls.year), semester: Number(editCls.semester), departmentId: editCls.departmentId })).data,
    onSuccess: () => { notify('Class updated.', 'success'); setEditCls(null); qc.invalidateQueries({ queryKey: ['classes'] }); },
    onError: (e) => notify(extractErrorMessage(e), 'error'),
  });
  const delCls = useMutation({
    mutationFn: async (id: string) => (await api.delete(`/admin/classes/${id}`)).data,
    onSuccess: () => { notify('Class deleted.', 'info'); qc.invalidateQueries({ queryKey: ['classes'] }); },
    onError: (e) => notify(extractErrorMessage(e), 'error'),
  });
  const addSec = useMutation({
    mutationFn: async () => (await api.post('/admin/sections', secForm)).data,
    onSuccess: () => { notify('Section added.', 'success'); setSecModal(false); qc.invalidateQueries({ queryKey: ['classes'] }); },
    onError: (e) => notify(extractErrorMessage(e), 'error'),
  });
  const updateSec = useMutation({
    mutationFn: async () => (await api.put(`/admin/sections/${editSec.id}`, { name: editSec.name, room: editSec.room, classId: editSec.classId })).data,
    onSuccess: () => { notify('Section updated.', 'success'); setEditSec(null); qc.invalidateQueries({ queryKey: ['classes'] }); },
    onError: (e) => notify(extractErrorMessage(e), 'error'),
  });
  const delSec = useMutation({
    mutationFn: async (id: string) => (await api.delete(`/admin/sections/${id}`)).data,
    onSuccess: () => { notify('Section deleted.', 'info'); qc.invalidateQueries({ queryKey: ['classes'] }); },
    onError: (e) => notify(extractErrorMessage(e), 'error'),
  });

  if (q.isLoading) return <LoadingState message="Loading classes & sections..." />;
  return (
    <div className="space-y-6">
      <PageHeader
        title="Classes and Sections"
        description="Add, edit, and configure academic classes, years, semesters, and classroom sections."
        actions={
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => { setSecForm({ name: 'A', classId: q.data?.[0]?.id || '', room: '' }); setSecModal(true); }}><Plus className="h-4 w-4" /> Add Section</Button>
            <Button onClick={() => setClsModal(true)}><Plus className="h-4 w-4" /> Add Class</Button>
          </div>
        }
      />
      <div className="grid gap-4 md:grid-cols-2">
        {(q.data || []).map((c: any) => (
          <Card key={c.id} className="p-5">
            <div className="flex items-start justify-between gap-2">
              <div>
                <span className="rounded bg-navy-50 px-2 py-0.5 text-[11px] font-bold text-navy-900">{c.department?.code}</span>
                <h3 className="mt-1.5 text-base font-bold text-slate-900">{c.name}</h3>
                <p className="text-xs text-slate-500">Year {c.year} · Semester {c.semester}</p>
              </div>
              <div className="flex gap-1">
                <button
                  onClick={() => setEditCls({ id: c.id, name: c.name, year: c.year, semester: c.semester, departmentId: c.departmentId })}
                  className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-navy-900"
                  title="Edit class"
                >
                  <Edit3 className="h-4 w-4" />
                </button>
                <button
                  onClick={() => { if (confirm(`Delete class "${c.name}"?`)) delCls.mutate(c.id); }}
                  className="rounded-lg p-1.5 text-rose-500 hover:bg-rose-50 hover:text-rose-700"
                  title="Delete class"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              {(c.sections || []).map((s: any) => (
                <div key={s.id} className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-700">
                  <span>Sec {s.name} {s.room && `(${s.room})`}</span>
                  <button
                    type="button"
                    onClick={() => setEditSec({ id: s.id, name: s.name, room: s.room || '', classId: c.id })}
                    className="text-slate-400 hover:text-navy-900"
                    title="Edit section"
                  >
                    <Edit3 className="h-3 w-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() => { if (confirm(`Delete Section ${s.name}?`)) delSec.mutate(s.id); }}
                    className="text-slate-400 hover:text-rose-600"
                    title="Delete section"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>
              ))}
            </div>
          </Card>
        ))}
      </div>
      <Modal open={clsModal} onClose={() => setClsModal(false)} title="Create Class">
        <div className="space-y-3">
          <div><Label>Class Name *</Label><Input value={clsForm.name} onChange={(e) => setClsForm({ ...clsForm, name: e.target.value })} placeholder="B.Tech CSE - Year 4" /></div>
          <div><Label>Department</Label><Select value={clsForm.departmentId} onChange={(e) => setClsForm({ ...clsForm, departmentId: e.target.value })}>{(depts.data || []).map((d: any) => <option key={d.id} value={d.id}>{d.name}</option>)}</Select></div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div><Label>Year</Label><Input type="number" value={clsForm.year} onChange={(e) => setClsForm({ ...clsForm, year: Number(e.target.value) })} /></div>
            <div><Label>Semester</Label><Input type="number" value={clsForm.semester} onChange={(e) => setClsForm({ ...clsForm, semester: Number(e.target.value) })} /></div>
          </div>
          <div className="flex justify-end gap-2"><Button variant="outline" onClick={() => setClsModal(false)}>Cancel</Button><Button onClick={() => addCls.mutate()}>Create</Button></div>
        </div>
      </Modal>
      <Modal open={Boolean(editCls)} onClose={() => setEditCls(null)} title="Edit Class">
        {editCls && (
          <div className="space-y-3">
            <div><Label>Class Name *</Label><Input value={editCls.name} onChange={(e) => setEditCls({ ...editCls, name: e.target.value })} /></div>
            <div><Label>Department</Label><Select value={editCls.departmentId} onChange={(e) => setEditCls({ ...editCls, departmentId: e.target.value })}>{(depts.data || []).map((d: any) => <option key={d.id} value={d.id}>{d.name}</option>)}</Select></div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div><Label>Year</Label><Input type="number" value={editCls.year} onChange={(e) => setEditCls({ ...editCls, year: Number(e.target.value) })} /></div>
              <div><Label>Semester</Label><Input type="number" value={editCls.semester} onChange={(e) => setEditCls({ ...editCls, semester: Number(e.target.value) })} /></div>
            </div>
            <div className="flex justify-end gap-2"><Button variant="outline" onClick={() => setEditCls(null)}>Cancel</Button><Button onClick={() => updateCls.mutate()}>Save Changes</Button></div>
          </div>
        )}
      </Modal>
      <Modal open={secModal} onClose={() => setSecModal(false)} title="Add Section">
        <div className="space-y-3">
          <div><Label>Class</Label><Select value={secForm.classId} onChange={(e) => setSecForm({ ...secForm, classId: e.target.value })}>{(q.data || []).map((c: any) => <option key={c.id} value={c.id}>{c.name}</option>)}</Select></div>
          <div><Label>Section Name *</Label><Input value={secForm.name} onChange={(e) => setSecForm({ ...secForm, name: e.target.value })} /></div>
          <div><Label>Room</Label><Input value={secForm.room} onChange={(e) => setSecForm({ ...secForm, room: e.target.value })} /></div>
          <div className="flex justify-end gap-2"><Button variant="outline" onClick={() => setSecModal(false)}>Cancel</Button><Button onClick={() => addSec.mutate()}>Save</Button></div>
        </div>
      </Modal>
      <Modal open={Boolean(editSec)} onClose={() => setEditSec(null)} title="Edit Section">
        {editSec && (
          <div className="space-y-3">
            <div><Label>Class</Label><Select value={editSec.classId} onChange={(e) => setEditSec({ ...editSec, classId: e.target.value })}>{(q.data || []).map((c: any) => <option key={c.id} value={c.id}>{c.name}</option>)}</Select></div>
            <div><Label>Section Name *</Label><Input value={editSec.name} onChange={(e) => setEditSec({ ...editSec, name: e.target.value })} /></div>
            <div><Label>Room</Label><Input value={editSec.room} onChange={(e) => setEditSec({ ...editSec, room: e.target.value })} /></div>
            <div className="flex justify-end gap-2"><Button variant="outline" onClick={() => setEditSec(null)}>Cancel</Button><Button onClick={() => updateSec.mutate()}>Save Changes</Button></div>
          </div>
        )}
      </Modal>
    </div>
  );
}

export function AdminSubjectsPage() {
  const qc = useQueryClient();
  const { notify } = useToast();
  const [subModal, setSubModal] = useState(false);
  const [asgModal, setAsgModal] = useState(false);
  const [subForm, setSubForm] = useState({ code: '', name: '', credits: 3, semester: 6, departmentId: 'dept-cse', classId: 'cls-cse-3' });
  const [asgForm, setAsgForm] = useState({ teacherProfileId: '', subjectId: '', sectionId: '' });

  const subjects = useQuery({ queryKey: ['subjects'], queryFn: async () => (await api.get('/admin/subjects')).data.data });
  const assignments = useQuery({ queryKey: ['assignments'], queryFn: async () => (await api.get('/admin/assignments')).data.data });
  const depts = useQuery({ queryKey: ['departments'], queryFn: async () => (await api.get('/admin/departments')).data.data });
  const classes = useQuery({ queryKey: ['classes'], queryFn: async () => (await api.get('/admin/classes')).data.data });
  const teachers = useQuery({ queryKey: ['teachers'], queryFn: async () => (await api.get('/teachers')).data.data });

  const addSub = useMutation({
    mutationFn: async () => (await api.post('/admin/subjects', subForm)).data,
    onSuccess: () => { notify('Subject added.', 'success'); setSubModal(false); qc.invalidateQueries({ queryKey: ['subjects'] }); },
    onError: (e) => notify(extractErrorMessage(e), 'error'),
  });
  const delSub = useMutation({
    mutationFn: async (id: string) => (await api.delete(`/admin/subjects/${id}`)).data,
    onSuccess: () => { notify('Subject deleted.', 'info'); qc.invalidateQueries({ queryKey: ['subjects'] }); },
  });
  const addAsg = useMutation({
    mutationFn: async () => (await api.post('/admin/assignments', asgForm)).data,
    onSuccess: () => { notify('Faculty assigned.', 'success'); setAsgModal(false); qc.invalidateQueries({ queryKey: ['assignments'] }); },
    onError: (e) => notify(extractErrorMessage(e), 'error'),
  });
  const delAsg = useMutation({
    mutationFn: async (id: string) => (await api.delete(`/admin/assignments/${id}`)).data,
    onSuccess: () => { notify('Assignment removed.', 'info'); qc.invalidateQueries({ queryKey: ['assignments'] }); },
  });

  if (subjects.isLoading) return <LoadingState message="Loading subjects & assignments..." />;
  const allSections = (classes.data || []).flatMap((c: any) => (c.sections || []).map((s: any) => ({ ...s, className: c.name })));

  return (
    <div className="space-y-6">
      <PageHeader
        title="Subjects and Assignments"
        description="Manage course subjects and link faculty members to their assigned sections."
        actions={
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => { setAsgForm({ teacherProfileId: teachers.data?.[0]?.id || '', subjectId: subjects.data?.[0]?.id || '', sectionId: allSections[0]?.id || '' }); setAsgModal(true); }}><Plus className="h-4 w-4" /> Assign Teacher</Button>
            <Button onClick={() => setSubModal(true)}><Plus className="h-4 w-4" /> Add Subject</Button>
          </div>
        }
      />
      <Card className="p-5">
        <h3 className="mb-3 text-sm font-bold text-slate-900">Subjects Catalog</h3>
        <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
          {(subjects.data || []).map((s: any) => (
            <div key={s.id} className="flex items-start justify-between rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs">
              <div>
                <p className="font-bold text-navy-900">{s.code} — {s.name}</p>
                <p className="text-slate-500">{s.department?.code} · Sem {s.semester} · {s.credits} credits</p>
              </div>
              <button onClick={() => delSub.mutate(s.id)} className="text-rose-500 hover:text-rose-700"><Trash2 className="h-3.5 w-3.5" /></button>
            </div>
          ))}
        </div>
      </Card>
      <Card className="p-5">
        <h3 className="mb-3 text-sm font-bold text-slate-900">Faculty Assignments</h3>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 text-slate-500">
              <tr><th className="py-2 pr-3 font-semibold">Teacher</th><th className="py-2 pr-3 font-semibold">Subject</th><th className="py-2 pr-3 font-semibold">Section</th><th className="py-2 text-right font-semibold">Remove</th></tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {(assignments.data || []).map((a: any) => (
                <tr key={a.id}>
                  <td className="py-2.5 pr-3 font-semibold">{a.teacherName}</td>
                  <td className="py-2.5 pr-3">{a.subject?.code} — {a.subject?.name}</td>
                  <td className="py-2.5 pr-3">Sec {a.section?.name}</td>
                  <td className="py-2.5 text-right"><button onClick={() => delAsg.mutate(a.id)} className="text-rose-500 hover:text-rose-700"><Trash2 className="h-4 w-4" /></button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <Modal open={subModal} onClose={() => setSubModal(false)} title="Add Subject">
        <div className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <div><Label>Code *</Label><Input value={subForm.code} onChange={(e) => setSubForm({ ...subForm, code: e.target.value })} /></div>
            <div><Label>Name *</Label><Input value={subForm.name} onChange={(e) => setSubForm({ ...subForm, name: e.target.value })} /></div>
            <div><Label>Credits</Label><Input type="number" value={subForm.credits} onChange={(e) => setSubForm({ ...subForm, credits: Number(e.target.value) })} /></div>
            <div><Label>Semester</Label><Input type="number" value={subForm.semester} onChange={(e) => setSubForm({ ...subForm, semester: Number(e.target.value) })} /></div>
            <div><Label>Department</Label><Select value={subForm.departmentId} onChange={(e) => setSubForm({ ...subForm, departmentId: e.target.value })}>{(depts.data || []).map((d: any) => <option key={d.id} value={d.id}>{d.name}</option>)}</Select></div>
            <div><Label>Class</Label><Select value={subForm.classId} onChange={(e) => setSubForm({ ...subForm, classId: e.target.value })}>{(classes.data || []).map((c: any) => <option key={c.id} value={c.id}>{c.name}</option>)}</Select></div>
          </div>
          <div className="flex justify-end gap-2"><Button variant="outline" onClick={() => setSubModal(false)}>Cancel</Button><Button onClick={() => addSub.mutate()}>Add</Button></div>
        </div>
      </Modal>
      <Modal open={asgModal} onClose={() => setAsgModal(false)} title="Assign Teacher">
        <div className="space-y-3">
          <div><Label>Teacher</Label><Select value={asgForm.teacherProfileId} onChange={(e) => setAsgForm({ ...asgForm, teacherProfileId: e.target.value })}>{(teachers.data || []).map((t: any) => <option key={t.id} value={t.id}>{t.user?.fullName}</option>)}</Select></div>
          <div><Label>Subject</Label><Select value={asgForm.subjectId} onChange={(e) => setAsgForm({ ...asgForm, subjectId: e.target.value })}>{(subjects.data || []).map((s: any) => <option key={s.id} value={s.id}>{s.code} — {s.name}</option>)}</Select></div>
          <div><Label>Section</Label><Select value={asgForm.sectionId} onChange={(e) => setAsgForm({ ...asgForm, sectionId: e.target.value })}>{allSections.map((s: any) => <option key={s.id} value={s.id}>{s.className} — Sec {s.name}</option>)}</Select></div>
          <div className="flex justify-end gap-2"><Button variant="outline" onClick={() => setAsgModal(false)}>Cancel</Button><Button onClick={() => addAsg.mutate()}>Assign</Button></div>
        </div>
      </Modal>
    </div>
  );
}

export function AdminMarksPage() {
  const qc = useQueryClient();
  const { notify } = useToast();
  const [editing, setEditing] = useState<any>(null);
  const [reason, setReason] = useState('');

  const marksQ = useQuery({ queryKey: ['admin-all-marks'], queryFn: async () => (await api.get('/marks')).data.data });
  const auditsQ = useQuery({ queryKey: ['admin-marks-audits'], queryFn: async () => (await api.get('/admin/marks-audits')).data.data });

  const saveMut = useMutation({
    mutationFn: async () => (await api.put(`/admin/marks/${editing.id}`, { marksObtained: Number(editing.marksObtained), maxMarks: Number(editing.maxMarks), reason })).data,
    onSuccess: () => { notify('Marks updated & audited.', 'success'); setEditing(null); setReason(''); qc.invalidateQueries({ queryKey: ['admin-all-marks'] }); qc.invalidateQueries({ queryKey: ['admin-marks-audits'] }); },
    onError: (e) => notify(extractErrorMessage(e), 'error'),
  });

  if (marksQ.isLoading) return <LoadingState message="Loading marks records..." />;
  return (
    <div className="space-y-6">
      <PageHeader title="Marks Management & Audit" description="Oversee all student marks. Every Admin modification requires a mandatory reason logged to the audit trail." />
      <Card className="p-5">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 text-slate-500">
              <tr><th className="py-2 pr-3 font-semibold">Student</th><th className="py-2 pr-3 font-semibold">Subject</th><th className="py-2 pr-3 font-semibold">Exam</th><th className="py-2 pr-3 font-semibold">Score</th><th className="py-2 pr-3 font-semibold">Grade</th><th className="py-2 text-right font-semibold">Edit</th></tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {(marksQ.data || []).map((m: any) => (
                <tr key={m.id}>
                  <td className="py-2.5 pr-3"><p className="font-semibold">{m.student?.fullName}</p><p className="text-[11px] text-slate-400">{m.student?.studentId}</p></td>
                  <td className="py-2.5 pr-3">{m.subject?.code}</td>
                  <td className="py-2.5 pr-3">{m.examination?.name}</td>
                  <td className="py-2.5 pr-3 font-bold">{m.marksObtained} / {m.maxMarks}</td>
                  <td className="py-2.5 pr-3"><span className="rounded bg-emerald-50 px-2 py-0.5 font-bold text-emerald-700">{m.grade}</span></td>
                  <td className="py-2.5 text-right"><Button size="sm" variant="ghost" onClick={() => { setEditing({ ...m }); setReason(''); }}><Edit3 className="h-3.5 w-3.5" /> Edit</Button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
      {(auditsQ.data || []).length > 0 && (
        <Card className="p-5">
          <h3 className="mb-3 flex items-center gap-2 text-sm font-bold text-slate-900"><Award className="h-4 w-4 text-navy-700" /> Marks Modification Audit Trail</h3>
          <div className="space-y-2">
            {(auditsQ.data || []).map((a: any) => (
              <div key={a.id} className="rounded-lg border border-slate-100 bg-slate-50 px-3 py-2 text-xs">
                <strong>{a.previousMarks} → {a.newMarks}</strong> · Reason: <em>“{a.reason}”</em> <span className="text-slate-400">({formatDateTime(a.createdAt)})</span>
              </div>
            ))}
          </div>
        </Card>
      )}
      <Modal open={Boolean(editing)} onClose={() => setEditing(null)} title="Edit Marks Record (Audited)">
        {editing && (
          <div className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <div><Label>Marks Obtained</Label><Input type="number" value={editing.marksObtained} onChange={(e) => setEditing({ ...editing, marksObtained: e.target.value })} /></div>
              <div><Label>Max Marks</Label><Input type="number" value={editing.maxMarks} onChange={(e) => setEditing({ ...editing, maxMarks: e.target.value })} /></div>
            </div>
            <div><Label>Mandatory Reason *</Label><Input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Explain the marks adjustment..." /></div>
            <div className="flex justify-end gap-2"><Button variant="outline" onClick={() => setEditing(null)}>Cancel</Button><Button disabled={reason.trim().length < 5} onClick={() => saveMut.mutate()}>Save Audited Change</Button></div>
          </div>
        )}
      </Modal>
    </div>
  );
}
