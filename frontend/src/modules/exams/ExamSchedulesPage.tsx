import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Trash2, Calendar, Clock, MapPin } from 'lucide-react';
import { api, extractErrorMessage } from '@/services/api';
import { useToast } from '@/components/shared/Toast';
import { EmptyState, ErrorState, LoadingState, PageHeader, StatusBadge } from '@/components/shared/Common';
import { Button, Card, Input, Label, Modal, Select } from '@/components/ui/Primitives';
import { formatDate } from '@/utils/format';

export function ExamSchedulesPage({ canManage = false }: { canManage?: boolean }) {
  const queryClient = useQueryClient();
  const { notify } = useToast();
  const [createOpen, setCreateOpen] = useState(false);

  const [form, setForm] = useState({
    examName: 'End-Semester Examination (Spring 2027)',
    departmentId: 'dept-cse',
    classId: 'cls-cse-3',
    subjectId: 'sub-cs601',
    examDate: '',
    startTime: '09:30',
    endTime: '12:30',
    venue: 'Main Auditorium - Hall A',
    instructions: 'Carry student ID card.',
    isPublished: true,
  });

  const schedulesQuery = useQuery({
    queryKey: ['exam-schedules', canManage],
    queryFn: async () =>
      (await api.get(`/exam-schedules${canManage ? '' : '?published=true'}`)).data.data,
  });

  const deptsQuery = useQuery({ queryKey: ['departments'], queryFn: async () => (await api.get('/admin/departments')).data.data, enabled: canManage });
  const classesQuery = useQuery({ queryKey: ['classes'], queryFn: async () => (await api.get('/admin/classes')).data.data, enabled: canManage });
  const subjectsQuery = useQuery({ queryKey: ['subjects'], queryFn: async () => (await api.get('/admin/subjects')).data.data, enabled: canManage });

  const createMutation = useMutation({
    mutationFn: async () => (await api.post('/exam-schedules', form)).data,
    onSuccess: (res) => {
      notify(res.message || 'Exam schedule saved!', 'success');
      setCreateOpen(false);
      queryClient.invalidateQueries({ queryKey: ['exam-schedules'] });
    },
    onError: (err) => notify(extractErrorMessage(err), 'error'),
  });

  const togglePublishMutation = useMutation({
    mutationFn: async ({ id, isPublished }: { id: string; isPublished: boolean }) =>
      (await api.patch(`/exam-schedules/${id}`, { isPublished })).data,
    onSuccess: (_res, vars) => {
      notify(vars.isPublished ? 'Exam schedule published!' : 'Exam schedule moved to Draft (hidden from students).', 'info');
      queryClient.invalidateQueries({ queryKey: ['exam-schedules'] });
    },
    onError: (err) => notify(extractErrorMessage(err), 'error'),
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => (await api.delete(`/exam-schedules/${id}`)).data,
    onSuccess: () => {
      notify('Exam schedule deleted.', 'info');
      queryClient.invalidateQueries({ queryKey: ['exam-schedules'] });
    },
    onError: (err) => notify(extractErrorMessage(err), 'error'),
  });

  if (schedulesQuery.isLoading) return <LoadingState message="Loading exam schedules..." />;
  if (schedulesQuery.error) return <ErrorState message={extractErrorMessage(schedulesQuery.error)} />;

  const items = schedulesQuery.data || [];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Examination Schedules"
        description={canManage ? 'Create and publish examination timetables across departments.' : 'Published upcoming examination timetable.'}
        actions={
          canManage ? (
            <Button onClick={() => setCreateOpen(true)}>
              <Plus className="h-4 w-4" /> Publish Schedule
            </Button>
          ) : undefined
        }
      />

      {items.length === 0 ? (
        <EmptyState title="No examination schedules published yet" />
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {items.map((es: any) => (
            <Card key={es.id} className="p-5">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="rounded bg-navy-50 px-2 py-0.5 text-[11px] font-bold text-navy-900">
                    {es.subject?.code}
                  </span>
                  <h3 className="mt-1.5 text-base font-bold text-slate-900">{es.subject?.name}</h3>
                  <p className="text-xs text-slate-500">{es.examName} · {es.class?.name}</p>
                </div>
                <StatusBadge status={es.isPublished ? 'PUBLISHED' : 'DRAFT'} />
              </div>
              <div className="mt-4 grid gap-2 text-xs text-slate-700 sm:grid-cols-2">
                <p className="flex items-center gap-1.5">
                  <Calendar className="h-3.5 w-3.5 text-navy-700" /> {formatDate(es.examDate)}
                </p>
                <p className="flex items-center gap-1.5">
                  <Clock className="h-3.5 w-3.5 text-navy-700" /> {es.startTime} – {es.endTime}
                </p>
                <p className="flex items-center gap-1.5 sm:col-span-2">
                  <MapPin className="h-3.5 w-3.5 text-navy-700" /> {es.venue}
                </p>
              </div>
              {es.instructions && (
                <p className="mt-3 rounded-lg bg-slate-50 px-3 py-2 text-[11px] text-slate-600">
                  {es.instructions}
                </p>
              )}
              {canManage && (
                <div className="mt-3 flex justify-end gap-2 border-t border-slate-100 pt-2">
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={togglePublishMutation.isPending}
                    onClick={() => togglePublishMutation.mutate({ id: es.id, isPublished: !es.isPublished })}
                  >
                    {es.isPublished ? 'Unpublish' : 'Publish'}
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => deleteMutation.mutate(es.id)} className="text-rose-600 hover:bg-rose-50">
                    <Trash2 className="h-3.5 w-3.5" /> Remove
                  </Button>
                </div>
              )}
            </Card>
          ))}
        </div>
      )}

      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Publish Exam Schedule">
        <div className="space-y-3">
          <div>
            <Label>Examination Name *</Label>
            <Input value={form.examName} onChange={(e) => setForm({ ...form, examName: e.target.value })} />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <Label>Department</Label>
              <Select value={form.departmentId} onChange={(e) => setForm({ ...form, departmentId: e.target.value })}>
                {(deptsQuery.data || []).map((d: any) => (
                  <option key={d.id} value={d.id}>{d.name}</option>
                ))}
              </Select>
            </div>
            <div>
              <Label>Class</Label>
              <Select value={form.classId} onChange={(e) => setForm({ ...form, classId: e.target.value })}>
                {(classesQuery.data || []).map((c: any) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </Select>
            </div>
            <div>
              <Label>Subject</Label>
              <Select value={form.subjectId} onChange={(e) => setForm({ ...form, subjectId: e.target.value })}>
                {(subjectsQuery.data || []).map((s: any) => (
                  <option key={s.id} value={s.id}>{s.code} — {s.name}</option>
                ))}
              </Select>
            </div>
            <div>
              <Label>Exam Date *</Label>
              <Input type="date" value={form.examDate} onChange={(e) => setForm({ ...form, examDate: e.target.value })} />
            </div>
            <div>
              <Label>Start Time</Label>
              <Input type="time" value={form.startTime} onChange={(e) => setForm({ ...form, startTime: e.target.value })} />
            </div>
            <div>
              <Label>End Time</Label>
              <Input type="time" value={form.endTime} onChange={(e) => setForm({ ...form, endTime: e.target.value })} />
            </div>
          </div>
          <div>
            <Label>Venue / Hall *</Label>
            <Input value={form.venue} onChange={(e) => setForm({ ...form, venue: e.target.value })} />
          </div>
          <div>
            <Label>Instructions</Label>
            <Input value={form.instructions} onChange={(e) => setForm({ ...form, instructions: e.target.value })} />
          </div>
          <label className="flex items-center gap-2 text-xs font-medium text-slate-700">
            <input
              type="checkbox"
              checked={form.isPublished}
              onChange={(e) => setForm({ ...form, isPublished: e.target.checked })}
            />
            Publish immediately (visible to students)
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setCreateOpen(false)}>Cancel</Button>
            <Button onClick={() => createMutation.mutate()} disabled={createMutation.isPending}>
              {form.isPublished ? 'Publish' : 'Save Draft'}
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
