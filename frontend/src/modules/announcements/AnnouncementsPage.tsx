import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Trash2, AlertTriangle, Megaphone } from 'lucide-react';
import { api, extractErrorMessage } from '@/services/api';
import { useToast } from '@/components/shared/Toast';
import { EmptyState, ErrorState, LoadingState, PageHeader, StatusBadge } from '@/components/shared/Common';
import { Button, Card, Input, Label, Modal, Select, Textarea } from '@/components/ui/Primitives';
import { formatDateTime, humanizeEnum } from '@/utils/format';
import { Announcement, UserRole } from '@/types';

const ANN_CATEGORIES = ['GENERAL', 'ACADEMIC', 'EXAMINATION', 'DEPARTMENT', 'HOSTEL', 'PLACEMENT', 'EMERGENCY'];

export function AnnouncementsPage({ role, canManage = false }: { role?: UserRole; canManage?: boolean }) {
  const queryClient = useQueryClient();
  const { notify } = useToast();

  const [categoryFilter, setCategoryFilter] = useState('');
  const [priorityFilter, setPriorityFilter] = useState('');
  const [createOpen, setCreateOpen] = useState(false);

  const [form, setForm] = useState({
    title: '',
    description: '',
    category: 'GENERAL',
    priority: 'NORMAL' as 'NORMAL' | 'IMPORTANT' | 'URGENT',
    issuingBody: 'Administration Office',
    targetRoles: ['STUDENT', 'TEACHER', 'ADMIN', 'WARDEN'] as UserRole[],
  });

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['announcements', role, categoryFilter, priorityFilter],
    queryFn: async () => {
      const params = new URLSearchParams();
      if (!canManage && role) params.set('role', role);
      if (categoryFilter) params.set('category', categoryFilter);
      if (priorityFilter) params.set('priority', priorityFilter);
      return (await api.get(`/announcements?${params.toString()}`)).data.data as Announcement[];
    },
  });

  const createMutation = useMutation({
    mutationFn: async () => (await api.post('/announcements', form)).data,
    onSuccess: () => {
      notify('Announcement published!', 'success');
      setCreateOpen(false);
      setForm({
        title: '', description: '', category: 'GENERAL', priority: 'NORMAL',
        issuingBody: 'Administration Office',
        targetRoles: ['STUDENT', 'TEACHER', 'ADMIN', 'WARDEN'],
      });
      queryClient.invalidateQueries({ queryKey: ['announcements'] });
    },
    onError: (err) => notify(extractErrorMessage(err), 'error'),
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => (await api.delete(`/announcements/${id}`)).data,
    onSuccess: () => {
      notify('Announcement removed.', 'info');
      queryClient.invalidateQueries({ queryKey: ['announcements'] });
    },
    onError: (err) => notify(extractErrorMessage(err), 'error'),
  });

  if (isLoading) return <LoadingState message="Loading announcements..." />;
  if (error) return <ErrorState message={extractErrorMessage(error)} onRetry={refetch} />;

  const items = data || [];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Announcements & Updates"
        description={
          canManage
            ? 'Publish targeted notices with Normal, Important, or Urgent priority.'
            : 'Official campus notices, examination updates, and urgent alerts.'
        }
        actions={
          canManage ? (
            <Button onClick={() => setCreateOpen(true)}>
              <Plus className="h-4 w-4" /> Publish Announcement
            </Button>
          ) : undefined
        }
      />

      <Card className="p-4">
        <div className="flex flex-wrap gap-3">
          <Select value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)} className="w-44">
            <option value="">All Categories</option>
            {ANN_CATEGORIES.map((c) => (
              <option key={c} value={c}>{humanizeEnum(c)}</option>
            ))}
          </Select>
          <Select value={priorityFilter} onChange={(e) => setPriorityFilter(e.target.value)} className="w-40">
            <option value="">All Priorities</option>
            <option value="URGENT">Urgent</option>
            <option value="IMPORTANT">Important</option>
            <option value="NORMAL">Normal</option>
          </Select>
        </div>
      </Card>

      {items.length === 0 ? (
        <EmptyState title="No announcements match your filters" />
      ) : (
        <div className="space-y-3">
          {items.map((a) => {
            const urgent = a.priority === 'URGENT';
            return (
              <Card
                key={a.id}
                className={`p-5 ${urgent ? 'border-l-4 border-l-rose-600 bg-rose-50/40 border-rose-200' : ''}`}
              >
                <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      {urgent ? (
                        <AlertTriangle className="h-4 w-4 text-rose-600" />
                      ) : (
                        <Megaphone className="h-4 w-4 text-navy-700" />
                      )}
                      <StatusBadge status={a.priority} />
                      <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-600">
                        {humanizeEnum(a.category)}
                      </span>
                    </div>
                    <h3 className={`text-base font-bold ${urgent ? 'text-rose-950' : 'text-slate-900'}`}>
                      {a.title}
                    </h3>
                    <p className="text-sm leading-relaxed text-slate-700">{a.description}</p>
                    <p className="text-xs text-slate-500">
                      Issued by <strong>{a.issuingBody}</strong> · {formatDateTime(a.publishedAt)}
                    </p>
                  </div>
                  {canManage && (
                    <Button size="sm" variant="ghost" onClick={() => deleteMutation.mutate(a.id)} className="text-rose-600 hover:bg-rose-50">
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  )}
                </div>
              </Card>
            );
          })}
        </div>
      )}

      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Publish Announcement">
        <div className="space-y-4">
          <div>
            <Label>Title *</Label>
            <Input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
          </div>
          <div>
            <Label>Description *</Label>
            <Textarea rows={3} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <Label>Category</Label>
              <Select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
                {ANN_CATEGORIES.map((c) => (
                  <option key={c} value={c}>{humanizeEnum(c)}</option>
                ))}
              </Select>
            </div>
            <div>
              <Label>Priority</Label>
              <Select value={form.priority} onChange={(e) => setForm({ ...form, priority: e.target.value as any })}>
                <option value="NORMAL">Normal</option>
                <option value="IMPORTANT">Important</option>
                <option value="URGENT">Urgent (Highlighted)</option>
              </Select>
            </div>
          </div>
          <div>
            <Label>Issuing Department / Office *</Label>
            <Input value={form.issuingBody} onChange={(e) => setForm({ ...form, issuingBody: e.target.value })} />
          </div>
          <div>
            <Label>Target Roles</Label>
            <div className="flex flex-wrap gap-2">
              {(['STUDENT', 'TEACHER', 'ADMIN', 'WARDEN'] as UserRole[]).map((r) => {
                const checked = form.targetRoles.includes(r);
                return (
                  <button
                    key={r}
                    type="button"
                    onClick={() =>
                      setForm({
                        ...form,
                        targetRoles: checked
                          ? form.targetRoles.filter((x) => x !== r)
                          : [...form.targetRoles, r],
                      })
                    }
                    className={`rounded-lg border px-3 py-1.5 text-xs font-semibold ${
                      checked ? 'border-navy-900 bg-navy-900 text-white' : 'border-slate-200 bg-white text-slate-600'
                    }`}
                  >
                    {r}
                  </button>
                );
              })}
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setCreateOpen(false)}>Cancel</Button>
            <Button disabled={createMutation.isPending} onClick={() => createMutation.mutate()}>
              Publish
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
