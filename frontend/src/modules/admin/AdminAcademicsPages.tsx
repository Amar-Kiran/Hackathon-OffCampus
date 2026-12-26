import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Plus,
  Trash2,
  Edit3,
  Award,
  ArrowLeft,
  Building2,
  BookOpen,
  Users,
  Layers,
  Search,
  Download,
  AlertTriangle,
} from 'lucide-react';
import { api, extractErrorMessage } from '@/services/api';
import { useToast } from '@/components/shared/Toast';
import { LoadingState, PageHeader } from '@/components/shared/Common';
import { Button, Card, Input, Label, Modal, Select } from '@/components/ui/Primitives';
import { formatDateTime } from '@/utils/format';

/**
 * Reusable dependency-aware deletion modal for Departments, Classes, and Sections.
 */
function DependencyDeleteModal({
  target,
  onClose,
  onDeleted,
}: {
  target: { type: 'departments' | 'classes' | 'sections'; id: string; label: string } | null;
  onClose: () => void;
  onDeleted: () => void;
}) {
  const { notify } = useToast();
  const depsQuery = useQuery({
    queryKey: ['deps', target?.type, target?.id],
    enabled: Boolean(target),
    queryFn: async () => (await api.get(`/admin/${target!.type}/${target!.id}/dependencies`)).data.data,
  });

  const confirmMut = useMutation({
    mutationFn: async () => (await api.delete(`/admin/${target!.type}/${target!.id}?confirm=true`)).data,
    onSuccess: (res) => {
      notify(res.message || 'Deleted successfully.', 'info');
      onClose();
      onDeleted();
    },
    onError: (e) => notify(extractErrorMessage(e), 'error'),
  });

  const deps = depsQuery.data;
  const isSafeArchive = deps?.strategy === 'SAFE_ARCHIVE_WITH_HISTORY';

  return (
    <Modal
      open={Boolean(target)}
      onClose={onClose}
      title={`Delete ${target?.label || ''}?`}
      subtitle={
        isSafeArchive
          ? 'Historical records exist and will be safely preserved.'
          : 'Unreferenced records will be permanently deleted.'
      }
    >
      {depsQuery.isLoading ? (
        <LoadingState message="Checking dependent records..." />
      ) : (
        <div className="space-y-4">
          <div className={`rounded-xl border p-3 text-xs ${isSafeArchive ? 'border-amber-200 bg-amber-50 text-amber-900' : 'border-rose-200 bg-rose-50 text-rose-900'}`}>
            <p className="flex items-center gap-1.5 font-bold">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              {isSafeArchive
                ? 'Safe Archival Mode (Zero Broken History)'
                : 'Permanent Hard Delete'}
            </p>
            <p className="mt-1">
              {isSafeArchive
                ? 'This record has linked students, staff, or historical logs. It will be removed from active lists while preserving all attendance, marks, outpass, and complaint history. Its code/name will be released so you can recreate it later.'
                : 'No historical records are linked. Removing this item will permanently delete it and free its code/name immediately.'}
            </p>
          </div>

          {deps?.counts && (
            <div className="grid grid-cols-2 gap-2 text-xs sm:grid-cols-3">
              {Object.entries(deps.counts).map(([k, v]) => (
                <div key={k} className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
                  <p className="text-[10px] uppercase text-slate-500">{k.replace(/([A-Z])/g, ' $1')}</p>
                  <p className="text-sm font-bold text-slate-900">{String(v)}</p>
                </div>
              ))}
            </div>
          )}

          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={onClose}>Cancel</Button>
            <Button variant="danger" disabled={confirmMut.isPending} onClick={() => confirmMut.mutate()}>
              {confirmMut.isPending ? 'Processing...' : isSafeArchive ? 'Confirm Safe Delete' : 'Confirm Permanent Delete'}
            </Button>
          </div>
        </div>
      )}
    </Modal>
  );
}

/**
 * Unified Department-Based Academic Structure:
 * Clicking any Department opens ONLY that department's Classes, Sections, Subjects & Teachers.
 */
export function AdminDepartmentsPage() {
  const qc = useQueryClient();
  const { notify } = useToast();
  const [selectedDeptId, setSelectedDeptId] = useState<string | null>(null);
  const [deptModal, setDeptModal] = useState<any>(null);
  const [clsModal, setClsModal] = useState<any>(null);
  const [secModal, setSecModal] = useState<any>(null);
  const [subModal, setSubModal] = useState<any>(null);
  const [deleteTarget, setDeleteTarget] = useState<{ type: 'departments' | 'classes' | 'sections'; id: string; label: string } | null>(null);

  const q = useQuery({ queryKey: ['departments'], queryFn: async () => (await api.get('/admin/departments')).data.data });

  const detailQ = useQuery({
    queryKey: ['department-details', selectedDeptId],
    enabled: Boolean(selectedDeptId),
    queryFn: async () => (await api.get(`/admin/departments/${selectedDeptId}/details`)).data.data,
  });

  const refreshAll = () => {
    qc.invalidateQueries({ queryKey: ['departments'] });
    qc.invalidateQueries({ queryKey: ['department-details'] });
    qc.invalidateQueries({ queryKey: ['classes'] });
    qc.invalidateQueries({ queryKey: ['subjects'] });
  };

  const saveDept = useMutation({
    mutationFn: async () =>
      deptModal.id
        ? (await api.put(`/admin/departments/${deptModal.id}`, deptModal)).data
        : (await api.post('/admin/departments', deptModal)).data,
    onSuccess: () => { notify('Department saved.', 'success'); setDeptModal(null); refreshAll(); },
    onError: (e) => notify(extractErrorMessage(e), 'error'),
  });

  const saveCls = useMutation({
    mutationFn: async () =>
      clsModal.id
        ? (await api.put(`/admin/classes/${clsModal.id}`, { name: clsModal.name, year: Number(clsModal.year), semester: Number(clsModal.semester), departmentId: clsModal.departmentId })).data
        : (await api.post('/admin/classes', { name: clsModal.name, year: Number(clsModal.year), semester: Number(clsModal.semester), departmentId: clsModal.departmentId })).data,
    onSuccess: () => { notify('Class saved.', 'success'); setClsModal(null); refreshAll(); },
    onError: (e) => notify(extractErrorMessage(e), 'error'),
  });

  const saveSec = useMutation({
    mutationFn: async () =>
      secModal.id
        ? (await api.put(`/admin/sections/${secModal.id}`, { name: secModal.name, room: secModal.room, classId: secModal.classId })).data
        : (await api.post('/admin/sections', { name: secModal.name, room: secModal.room, classId: secModal.classId })).data,
    onSuccess: () => { notify('Section saved.', 'success'); setSecModal(null); refreshAll(); },
    onError: (e) => notify(extractErrorMessage(e), 'error'),
  });

  const saveSub = useMutation({
    mutationFn: async () =>
      subModal.id
        ? (await api.put(`/admin/subjects/${subModal.id}`, { ...subModal, credits: Number(subModal.credits), semester: Number(subModal.semester) })).data
        : (await api.post('/admin/subjects', { ...subModal, credits: Number(subModal.credits), semester: Number(subModal.semester) })).data,
    onSuccess: () => { notify('Subject saved.', 'success'); setSubModal(null); refreshAll(); },
    onError: (e) => notify(extractErrorMessage(e), 'error'),
  });

  const delSub = useMutation({
    mutationFn: async (id: string) => (await api.delete(`/admin/subjects/${id}`)).data,
    onSuccess: () => { notify('Subject deleted.', 'info'); refreshAll(); },
    onError: (e) => notify(extractErrorMessage(e), 'error'),
  });

  if (q.isLoading) return <LoadingState message="Loading departments..." />;

  // Focused view: inside one selected Department
  if (selectedDeptId) {
    if (detailQ.isLoading) return <LoadingState message="Loading department structure..." />;
    const detail = detailQ.data;
    if (!detail) {
      return (
        <div className="space-y-4">
          <Button variant="outline" onClick={() => setSelectedDeptId(null)}><ArrowLeft className="h-4 w-4" /> Back to Departments</Button>
          <p className="text-sm text-slate-500">Department not found or archived.</p>
        </div>
      );
    }
    const { department, classes = [], subjects = [], teachers = [], studentsCount = 0 } = detail;

    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Button variant="outline" size="sm" onClick={() => setSelectedDeptId(null)}>
              <ArrowLeft className="h-4 w-4" /> All Departments
            </Button>
            <div>
              <h2 className="text-xl font-extrabold text-slate-900">
                <span className="mr-2 rounded bg-navy-900 px-2 py-0.5 text-xs font-bold text-white">{department.code}</span>
                {department.name}
              </h2>
              <p className="text-xs text-slate-500">
                {department.building || 'Campus Block'} · Head: {department.headName || '—'} · {studentsCount} student(s) · {teachers.length} faculty
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="outline" onClick={() => setDeptModal({ ...department })}>
              <Edit3 className="h-3.5 w-3.5" /> Edit Dept
            </Button>
            <Button size="sm" onClick={() => setClsModal({ name: '', year: 1, semester: 1, departmentId: department.id })}>
              <Plus className="h-3.5 w-3.5" /> Add Class
            </Button>
            <Button
              size="sm"
              variant="outline"
              disabled={classes.length === 0}
              onClick={() => setSubModal({ code: '', name: '', credits: 3, semester: 1, departmentId: department.id, classId: classes[0]?.id || '' })}
            >
              <Plus className="h-3.5 w-3.5" /> Add Subject
            </Button>
          </div>
        </div>

        {/* Classes & Sections scoped ONLY to this department */}
        <Card className="p-5">
          <h3 className="mb-3 flex items-center gap-2 text-base font-bold text-slate-900">
            <Layers className="h-4 w-4 text-navy-700" /> Classes & Sections ({classes.length})
          </h3>
          {classes.length === 0 ? (
            <p className="py-4 text-xs text-slate-500">No classes added under {department.code} yet.</p>
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              {classes.map((c: any) => (
                <div key={c.id} className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h4 className="text-sm font-bold text-slate-900">{c.name}</h4>
                      <p className="text-[11px] text-slate-500">Year {c.year} · Semester {c.semester} · {c._count?.enrollments ?? 0} enrolled</p>
                    </div>
                    <div className="flex gap-1">
                      <button
                        onClick={() => setSecModal({ name: '', classId: c.id, room: '' })}
                        className="rounded px-2 py-1 text-[10px] font-bold text-navy-700 hover:bg-navy-50"
                      >
                        + Section
                      </button>
                      <button onClick={() => setClsModal({ id: c.id, name: c.name, year: c.year, semester: c.semester, departmentId: department.id })} className="p-1 text-slate-500 hover:text-navy-900" title="Edit class"><Edit3 className="h-3.5 w-3.5" /></button>
                      <button onClick={() => setDeleteTarget({ type: 'classes', id: c.id, label: `Class "${c.name}"` })} className="p-1 text-rose-500 hover:text-rose-700" title="Delete class"><Trash2 className="h-3.5 w-3.5" /></button>
                    </div>
                  </div>
                  <div className="mt-3 flex flex-wrap gap-2">
                    {(c.sections || []).map((s: any) => (
                      <div key={s.id} className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700">
                        <span>Sec {s.name}{s.room ? ` (${s.room})` : ''}</span>
                        <button onClick={() => setSecModal({ id: s.id, name: s.name, room: s.room || '', classId: c.id })} className="text-slate-400 hover:text-navy-900"><Edit3 className="h-3 w-3" /></button>
                        <button onClick={() => setDeleteTarget({ type: 'sections', id: s.id, label: `Section "${s.name}"` })} className="text-slate-400 hover:text-rose-600"><Trash2 className="h-3 w-3" /></button>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>

        {/* Subjects scoped ONLY to this department */}
        <Card className="p-5">
          <h3 className="mb-3 flex items-center gap-2 text-base font-bold text-slate-900">
            <BookOpen className="h-4 w-4 text-navy-700" /> Department Subjects ({subjects.length})
          </h3>
          {subjects.length === 0 ? (
            <p className="py-4 text-xs text-slate-500">No subjects linked to {department.code}.</p>
          ) : (
            <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
              {subjects.map((s: any) => (
                <div key={s.id} className="rounded-xl border border-slate-200 bg-white p-3 text-xs">
                  <div className="flex items-start justify-between">
                    <p className="font-bold text-navy-900">{s.code} — {s.name}</p>
                    <div className="flex gap-1">
                      <button onClick={() => setSubModal({ ...s })} className="text-slate-400 hover:text-navy-900"><Edit3 className="h-3.5 w-3.5" /></button>
                      <button onClick={() => { if (confirm(`Delete subject ${s.code}?`)) delSub.mutate(s.id); }} className="text-rose-400 hover:text-rose-700"><Trash2 className="h-3.5 w-3.5" /></button>
                    </div>
                  </div>
                  <p className="mt-1 text-slate-500">{s.class?.name} · Sem {s.semester} · {s.credits} credits</p>
                  {s.assignments?.length > 0 && (
                    <p className="mt-1 text-[11px] text-emerald-700">
                      Faculty: {s.assignments.map((a: any) => `${a.teacherProfile?.user?.fullName} (Sec ${a.section?.name})`).join(', ')}
                    </p>
                  )}
                </div>
              ))}
            </div>
          )}
        </Card>

        {/* Assigned Faculty scoped ONLY to this department */}
        <Card className="p-5">
          <h3 className="mb-3 flex items-center gap-2 text-base font-bold text-slate-900">
            <Users className="h-4 w-4 text-navy-700" /> Department Faculty ({teachers.length})
          </h3>
          {teachers.length === 0 ? (
            <p className="py-4 text-xs text-slate-500">No faculty assigned to {department.code}.</p>
          ) : (
            <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
              {teachers.map((t: any) => (
                <div key={t.id} className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs">
                  <p className="font-bold text-slate-900">{t.user?.fullName}</p>
                  <p className="text-[11px] text-slate-500">{t.employeeId} · {t.designation}</p>
                  <p className="mt-1 text-[11px] text-slate-600">
                    {(t.assignments || []).map((a: any) => `${a.subject?.code} (Sec ${a.section?.name})`).join(', ') || 'No subjects assigned'}
                  </p>
                </div>
              ))}
            </div>
          )}
        </Card>

        <Modal open={Boolean(deptModal)} onClose={() => setDeptModal(null)} title="Edit Department">
          {deptModal && (
            <div className="space-y-3">
              <div className="grid gap-3 sm:grid-cols-2">
                <div><Label>Code *</Label><Input value={deptModal.code} onChange={(e) => setDeptModal({ ...deptModal, code: e.target.value })} /></div>
                <div><Label>Name *</Label><Input value={deptModal.name} onChange={(e) => setDeptModal({ ...deptModal, name: e.target.value })} /></div>
                <div><Label>Building</Label><Input value={deptModal.building || ''} onChange={(e) => setDeptModal({ ...deptModal, building: e.target.value })} /></div>
                <div><Label>Head Name</Label><Input value={deptModal.headName || ''} onChange={(e) => setDeptModal({ ...deptModal, headName: e.target.value })} /></div>
                <div><Label>Email</Label><Input value={deptModal.email || ''} onChange={(e) => setDeptModal({ ...deptModal, email: e.target.value })} /></div>
                <div><Label>Phone</Label><Input value={deptModal.phone || ''} onChange={(e) => setDeptModal({ ...deptModal, phone: e.target.value })} /></div>
              </div>
              <div className="flex justify-end gap-2"><Button variant="outline" onClick={() => setDeptModal(null)}>Cancel</Button><Button onClick={() => saveDept.mutate()}>Save</Button></div>
            </div>
          )}
        </Modal>
        <Modal open={Boolean(clsModal)} onClose={() => setClsModal(null)} title={clsModal?.id ? 'Edit Class' : `Add Class to ${department.code}`}>
          {clsModal && (
            <div className="space-y-3">
              <div><Label>Class Name *</Label><Input value={clsModal.name} onChange={(e) => setClsModal({ ...clsModal, name: e.target.value })} placeholder="B.Tech CSE - Year 4" /></div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div><Label>Year</Label><Input type="number" min={1} max={5} value={clsModal.year} onChange={(e) => setClsModal({ ...clsModal, year: Number(e.target.value) })} /></div>
                <div><Label>Semester</Label><Input type="number" min={1} max={10} value={clsModal.semester} onChange={(e) => setClsModal({ ...clsModal, semester: Number(e.target.value) })} /></div>
              </div>
              <div className="flex justify-end gap-2"><Button variant="outline" onClick={() => setClsModal(null)}>Cancel</Button><Button onClick={() => saveCls.mutate()}>Save Class</Button></div>
            </div>
          )}
        </Modal>
        <Modal open={Boolean(secModal)} onClose={() => setSecModal(null)} title={secModal?.id ? 'Edit Section' : 'Add Section'}>
          {secModal && (
            <div className="space-y-3">
              <div><Label>Section Name *</Label><Input value={secModal.name} onChange={(e) => setSecModal({ ...secModal, name: e.target.value })} placeholder="A" /></div>
              <div><Label>Room</Label><Input value={secModal.room || ''} onChange={(e) => setSecModal({ ...secModal, room: e.target.value })} placeholder="Room 301" /></div>
              <div className="flex justify-end gap-2"><Button variant="outline" onClick={() => setSecModal(null)}>Cancel</Button><Button onClick={() => saveSec.mutate()}>Save Section</Button></div>
            </div>
          )}
        </Modal>
        <Modal open={Boolean(subModal)} onClose={() => setSubModal(null)} title={subModal?.id ? 'Edit Subject' : `Add Subject to ${department.code}`}>
          {subModal && (
            <div className="space-y-3">
              <div className="grid gap-3 sm:grid-cols-2">
                <div><Label>Code *</Label><Input value={subModal.code} onChange={(e) => setSubModal({ ...subModal, code: e.target.value })} /></div>
                <div><Label>Name *</Label><Input value={subModal.name} onChange={(e) => setSubModal({ ...subModal, name: e.target.value })} /></div>
                <div><Label>Credits</Label><Input type="number" min={1} max={10} value={subModal.credits} onChange={(e) => setSubModal({ ...subModal, credits: Number(e.target.value) })} /></div>
                <div><Label>Semester</Label><Input type="number" min={1} max={10} value={subModal.semester} onChange={(e) => setSubModal({ ...subModal, semester: Number(e.target.value) })} /></div>
                <div className="sm:col-span-2">
                  <Label>Class</Label>
                  <Select value={subModal.classId} onChange={(e) => setSubModal({ ...subModal, classId: e.target.value })}>
                    {classes.map((c: any) => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </Select>
                </div>
              </div>
              <div className="flex justify-end gap-2"><Button variant="outline" onClick={() => setSubModal(null)}>Cancel</Button><Button onClick={() => saveSub.mutate()}>Save Subject</Button></div>
            </div>
          )}
        </Modal>

        <DependencyDeleteModal
          target={deleteTarget}
          onClose={() => setDeleteTarget(null)}
          onDeleted={() => {
            if (deleteTarget?.type === 'departments') setSelectedDeptId(null);
            refreshAll();
          }}
        />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Departments & Classes"
        description="Click any department to open its dedicated classes, sections, subjects, and faculty management view."
        actions={<Button onClick={() => setDeptModal({ code: '', name: '', building: '', headName: '', email: '', phone: '', description: '' })}><Plus className="h-4 w-4" /> Add Department</Button>}
      />
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {(q.data || []).map((d: any) => (
          <Card key={d.id} className="cursor-pointer p-4 transition-all hover:border-navy-300 hover:shadow-elevated" onClick={() => setSelectedDeptId(d.id)}>
            <div className="flex items-start justify-between">
              <span className="inline-flex items-center gap-1 rounded bg-navy-900 px-2 py-0.5 text-[11px] font-bold text-white">
                <Building2 className="h-3 w-3" /> {d.code}
              </span>
              <div className="flex gap-1" onClick={(e) => e.stopPropagation()}>
                <button onClick={() => setDeptModal({ ...d })} className="rounded p-1 text-slate-500 hover:bg-slate-100 hover:text-navy-900" title="Edit department"><Edit3 className="h-4 w-4" /></button>
                <button onClick={() => setDeleteTarget({ type: 'departments', id: d.id, label: `Department "${d.name}"` })} className="rounded p-1 text-rose-500 hover:bg-rose-50 hover:text-rose-700" title="Delete department"><Trash2 className="h-4 w-4" /></button>
              </div>
            </div>
            <h3 className="mt-2 text-sm font-bold text-slate-900">{d.name}</h3>
            <p className="mt-1 text-xs text-slate-500">{d.building || 'Campus'} · Head: {d.headName || '—'}</p>
            <div className="mt-3 flex flex-wrap gap-2 text-[11px] font-semibold text-slate-600">
              <span className="rounded bg-slate-100 px-2 py-0.5">{d._count?.classes ?? 0} Classes</span>
              <span className="rounded bg-slate-100 px-2 py-0.5">{d._count?.subjects ?? 0} Subjects</span>
              <span className="rounded bg-slate-100 px-2 py-0.5">{d._count?.students ?? 0} Students</span>
              <span className="rounded bg-slate-100 px-2 py-0.5">{d._count?.teachers ?? 0} Faculty</span>
            </div>
            <p className="mt-2 text-[11px] font-bold text-navy-700">Click to manage classes & sections →</p>
          </Card>
        ))}
      </div>

      <Modal open={Boolean(deptModal)} onClose={() => setDeptModal(null)} title={deptModal?.id ? 'Edit Department' : 'Add Department'}>
        {deptModal && (
          <div className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <div><Label>Code *</Label><Input value={deptModal.code} onChange={(e) => setDeptModal({ ...deptModal, code: e.target.value })} /></div>
              <div><Label>Name *</Label><Input value={deptModal.name} onChange={(e) => setDeptModal({ ...deptModal, name: e.target.value })} /></div>
              <div><Label>Building</Label><Input value={deptModal.building || ''} onChange={(e) => setDeptModal({ ...deptModal, building: e.target.value })} /></div>
              <div><Label>Head Name</Label><Input value={deptModal.headName || ''} onChange={(e) => setDeptModal({ ...deptModal, headName: e.target.value })} /></div>
              <div><Label>Email</Label><Input value={deptModal.email || ''} onChange={(e) => setDeptModal({ ...deptModal, email: e.target.value })} /></div>
              <div><Label>Phone</Label><Input value={deptModal.phone || ''} onChange={(e) => setDeptModal({ ...deptModal, phone: e.target.value })} /></div>
            </div>
            <div className="flex justify-end gap-2"><Button variant="outline" onClick={() => setDeptModal(null)}>Cancel</Button><Button onClick={() => saveDept.mutate()}>Save</Button></div>
          </div>
        )}
      </Modal>

      <DependencyDeleteModal target={deleteTarget} onClose={() => setDeleteTarget(null)} onDeleted={refreshAll} />
    </div>
  );
}

/**
 * Legacy route /admin/classes redirects cleanly to the unified Department-based view while staying functional.
 */
export function AdminClassesPage() {
  return <AdminDepartmentsPage />;
}

export function AdminSubjectsPage() {
  const qc = useQueryClient();
  const { notify } = useToast();
  const [search, setSearch] = useState('');
  const [deptFilter, setDeptFilter] = useState('');
  const [subModal, setSubModal] = useState<any>(null);
  const [asgModal, setAsgModal] = useState(false);
  const [asgForm, setAsgForm] = useState({ teacherProfileId: '', subjectId: '', sectionId: '' });

  const subjects = useQuery({ queryKey: ['subjects'], queryFn: async () => (await api.get('/admin/subjects')).data.data });
  const assignments = useQuery({ queryKey: ['assignments'], queryFn: async () => (await api.get('/admin/assignments')).data.data });
  const depts = useQuery({ queryKey: ['departments'], queryFn: async () => (await api.get('/admin/departments')).data.data });
  const classes = useQuery({ queryKey: ['classes'], queryFn: async () => (await api.get('/admin/classes')).data.data });
  const teachers = useQuery({ queryKey: ['teachers'], queryFn: async () => (await api.get('/teachers')).data.data });

  const saveSub = useMutation({
    mutationFn: async () =>
      subModal.id
        ? (await api.put(`/admin/subjects/${subModal.id}`, {
            code: subModal.code,
            name: subModal.name,
            credits: Number(subModal.credits),
            semester: Number(subModal.semester),
            departmentId: subModal.departmentId,
            classId: subModal.classId,
          })).data
        : (await api.post('/admin/subjects', {
            ...subModal,
            credits: Number(subModal.credits),
            semester: Number(subModal.semester),
          })).data,
    onSuccess: () => {
      notify(subModal.id ? 'Subject updated.' : 'Subject added.', 'success');
      setSubModal(null);
      qc.invalidateQueries({ queryKey: ['subjects'] });
    },
    onError: (e) => notify(extractErrorMessage(e), 'error'),
  });

  const delSub = useMutation({
    mutationFn: async (id: string) => (await api.delete(`/admin/subjects/${id}`)).data,
    onSuccess: () => { notify('Subject deleted.', 'info'); qc.invalidateQueries({ queryKey: ['subjects'] }); },
    onError: (e) => notify(extractErrorMessage(e), 'error'),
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

  const exportSubjects = async (format: 'csv' | 'xlsx') => {
    try {
      const params = new URLSearchParams({ format });
      if (deptFilter) params.set('departmentId', deptFilter);
      if (search.trim()) params.set('search', search.trim());
      const res = await api.get(`/admin/exports/subjects?${params.toString()}`, { responseType: 'blob' });
      const url = URL.createObjectURL(res.data);
      const a = document.createElement('a');
      a.href = url;
      a.download = `campus360-subjects.${format}`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      notify(extractErrorMessage(err), 'error');
    }
  };

  if (subjects.isLoading) return <LoadingState message="Loading subjects & assignments..." />;
  const allSections = (classes.data || []).flatMap((c: any) => (c.sections || []).map((s: any) => ({ ...s, className: c.name })));
  const filteredSubjects = (subjects.data || []).filter((s: any) => {
    if (deptFilter && s.departmentId !== deptFilter) return false;
    if (!search.trim()) return true;
    const ql = search.toLowerCase();
    return s.code.toLowerCase().includes(ql) || s.name.toLowerCase().includes(ql);
  });

  return (
    <div className="space-y-6">
      <PageHeader
        title="Subjects and Assignments"
        description="Add, edit, filter, export course subjects, and link faculty members to their assigned sections."
        actions={
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={() => exportSubjects('csv')}><Download className="h-4 w-4" /> CSV</Button>
            <Button variant="outline" onClick={() => exportSubjects('xlsx')}><Download className="h-4 w-4" /> Excel</Button>
            <Button variant="outline" onClick={() => { setAsgForm({ teacherProfileId: teachers.data?.[0]?.id || '', subjectId: subjects.data?.[0]?.id || '', sectionId: allSections[0]?.id || '' }); setAsgModal(true); }}><Plus className="h-4 w-4" /> Assign Teacher</Button>
            <Button onClick={() => setSubModal({ code: '', name: '', credits: 3, semester: 6, departmentId: depts.data?.[0]?.id || '', classId: classes.data?.[0]?.id || '' })}><Plus className="h-4 w-4" /> Add Subject</Button>
          </div>
        }
      />

      <Card className="p-4">
        <div className="flex flex-wrap gap-3">
          <div className="relative min-w-[200px] flex-1">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search subject code or name..." className="pl-9" />
          </div>
          <Select value={deptFilter} onChange={(e) => setDeptFilter(e.target.value)} className="w-56">
            <option value="">All Departments</option>
            {(depts.data || []).map((d: any) => <option key={d.id} value={d.id}>{d.name} ({d.code})</option>)}
          </Select>
        </div>
      </Card>

      <Card className="p-5">
        <h3 className="mb-3 text-sm font-bold text-slate-900">Subjects Catalog ({filteredSubjects.length})</h3>
        <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
          {filteredSubjects.map((s: any) => (
            <div key={s.id} className="flex items-start justify-between rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs">
              <div>
                <p className="font-bold text-navy-900">{s.code} — {s.name}</p>
                <p className="text-slate-500">{s.department?.code} · {s.class?.name || ''} · Sem {s.semester} · {s.credits} credits</p>
              </div>
              <div className="flex gap-1">
                <button
                  onClick={() => setSubModal({ id: s.id, code: s.code, name: s.name, credits: s.credits, semester: s.semester, departmentId: s.departmentId, classId: s.classId })}
                  className="text-slate-500 hover:text-navy-900"
                  title="Edit subject"
                >
                  <Edit3 className="h-3.5 w-3.5" />
                </button>
                <button onClick={() => { if (confirm(`Delete subject ${s.code}?`)) delSub.mutate(s.id); }} className="text-rose-500 hover:text-rose-700" title="Delete subject">
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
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

      <Modal open={Boolean(subModal)} onClose={() => setSubModal(null)} title={subModal?.id ? 'Edit Subject' : 'Add Subject'}>
        {subModal && (
          <div className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <div><Label>Code *</Label><Input value={subModal.code} onChange={(e) => setSubModal({ ...subModal, code: e.target.value })} /></div>
              <div><Label>Name *</Label><Input value={subModal.name} onChange={(e) => setSubModal({ ...subModal, name: e.target.value })} /></div>
              <div><Label>Credits</Label><Input type="number" min={1} max={10} value={subModal.credits} onChange={(e) => setSubModal({ ...subModal, credits: Number(e.target.value) })} /></div>
              <div><Label>Semester</Label><Input type="number" min={1} max={10} value={subModal.semester} onChange={(e) => setSubModal({ ...subModal, semester: Number(e.target.value) })} /></div>
              <div><Label>Department</Label><Select value={subModal.departmentId} onChange={(e) => setSubModal({ ...subModal, departmentId: e.target.value })}>{(depts.data || []).map((d: any) => <option key={d.id} value={d.id}>{d.name}</option>)}</Select></div>
              <div><Label>Class</Label><Select value={subModal.classId} onChange={(e) => setSubModal({ ...subModal, classId: e.target.value })}>{(classes.data || []).map((c: any) => <option key={c.id} value={c.id}>{c.name}</option>)}</Select></div>
            </div>
            <div className="flex justify-end gap-2"><Button variant="outline" onClick={() => setSubModal(null)}>Cancel</Button><Button onClick={() => saveSub.mutate()}>{subModal.id ? 'Save Changes' : 'Add'}</Button></div>
          </div>
        )}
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
  const [valError, setValError] = useState<string | null>(null);

  const marksQ = useQuery({ queryKey: ['admin-all-marks'], queryFn: async () => (await api.get('/marks')).data.data });
  const auditsQ = useQuery({ queryKey: ['admin-marks-audits'], queryFn: async () => (await api.get('/admin/marks-audits')).data.data });

  const validateMarksEdit = (row: any, rsn: string): string | null => {
    const rawObt = String(row?.marksObtained ?? '').trim();
    const rawMax = String(row?.maxMarks ?? '').trim();
    if (rawObt === '') return 'Marks obtained cannot be empty.';
    if (rawMax === '') return 'Maximum marks cannot be empty.';
    const obt = Number(rawObt);
    const max = Number(rawMax);
    if (!Number.isFinite(obt)) return 'Marks obtained must be a valid number.';
    if (!Number.isFinite(max) || max <= 0) return 'Maximum marks must be a positive number greater than 0.';
    if (obt < 0) return 'Marks obtained cannot be negative.';
    if (obt > max) return `Marks obtained (${obt}) cannot exceed maximum marks (${max}).`;
    if (rsn.trim().length < 5) return 'Mandatory reason must be at least 5 characters.';
    return null;
  };

  const saveMut = useMutation({
    mutationFn: async () => {
      const errMsg = validateMarksEdit(editing, reason);
      if (errMsg) throw new Error(errMsg);
      return (
        await api.put(`/admin/marks/${editing.id}`, {
          marksObtained: Number(String(editing.marksObtained).trim()),
          maxMarks: Number(String(editing.maxMarks).trim()),
          reason: reason.trim(),
        })
      ).data;
    },
    onSuccess: () => {
      notify('Marks updated & audited.', 'success');
      setEditing(null);
      setReason('');
      setValError(null);
      qc.invalidateQueries({ queryKey: ['admin-all-marks'] });
      qc.invalidateQueries({ queryKey: ['admin-marks-audits'] });
    },
    onError: (e) => {
      const msg = extractErrorMessage(e);
      setValError(msg);
      notify(msg, 'error');
    },
  });

  if (marksQ.isLoading) return <LoadingState message="Loading marks records..." />;
  const currentError = editing ? validateMarksEdit(editing, reason) : null;

  return (
    <div className="space-y-6">
      <PageHeader title="Marks Management & Audit" description="Oversee all student marks. Every Admin modification validates against assessment max marks and logs a mandatory reason to the audit trail." />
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
                  <td className="py-2.5 text-right">
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => {
                        setEditing({
                          ...m,
                          marksObtained: String(m.marksObtained),
                          maxMarks: String(m.examination?.maxMarks ?? m.maxMarks),
                        });
                        setReason('');
                        setValError(null);
                      }}
                    >
                      <Edit3 className="h-3.5 w-3.5" /> Edit
                    </Button>
                  </td>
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
      <Modal
        open={Boolean(editing)}
        onClose={() => { setEditing(null); setValError(null); }}
        title="Edit Marks Record (Audited)"
        subtitle={editing ? `${editing.student?.fullName} · ${editing.subject?.code} · ${editing.examination?.name}` : undefined}
      >
        {editing && (
          <div className="space-y-3">
            <div className="rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-600">
              Configured Assessment Max Marks: <strong>{editing.examination?.maxMarks ?? editing.maxMarks}</strong>
            </div>
            {(valError || currentError) && (
              <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700">
                {valError || currentError}
              </p>
            )}
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <Label>Marks Obtained *</Label>
                <Input
                  type="number"
                  step="any"
                  min={0}
                  max={Number(editing.maxMarks) > 0 ? Number(editing.maxMarks) : undefined}
                  value={editing.marksObtained}
                  onChange={(e) => { setEditing({ ...editing, marksObtained: e.target.value }); setValError(null); }}
                />
              </div>
              <div>
                <Label>Max Marks *</Label>
                <Input
                  type="number"
                  step="any"
                  min={0.01}
                  value={editing.maxMarks}
                  onChange={(e) => { setEditing({ ...editing, maxMarks: e.target.value }); setValError(null); }}
                />
              </div>
            </div>
            <div>
              <Label>Mandatory Correction Reason *</Label>
              <Input value={reason} onChange={(e) => { setReason(e.target.value); setValError(null); }} placeholder="e.g., Re-evaluation adjustment per exam committee" />
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setEditing(null)}>Cancel</Button>
              <Button disabled={saveMut.isPending || Boolean(currentError)} onClick={() => saveMut.mutate()}>
                {saveMut.isPending ? 'Saving...' : 'Save Audited Edit'}
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
