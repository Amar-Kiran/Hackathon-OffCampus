import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Trash2, Edit3, AlertTriangle, Megaphone, Upload } from 'lucide-react';
import { api, extractErrorMessage, uploadCampusFile } from '@/services/api';
import { useRole } from '@/context/RoleContext';
import { useToast } from '@/components/shared/Toast';
import { EmptyState, ErrorState, LoadingState, PageHeader, StatusBadge } from '@/components/shared/Common';
import { Button, Card, Input, Label, Modal, Select, Textarea } from '@/components/ui/Primitives';
import { formatDateTime, humanizeEnum } from '@/utils/format';
import { Announcement, UserRole } from '@/types';

const ANN_CATEGORIES = ['GENERAL', 'ACADEMIC', 'EXAMINATION', 'DEPARTMENT', 'HOSTEL', 'PLACEMENT', 'EMERGENCY'];

export function AnnouncementsPage({
  role,
  canManage = false,
  canCreate = false,
}: {
  role?: UserRole;
  canManage?: boolean;
  canCreate?: boolean;
}) {
  const { persona } = useRole();
  const queryClient = useQueryClient();
  const { notify } = useToast();

  const allowPublish = canManage || canCreate;
  const [categoryFilter, setCategoryFilter] = useState('');
  const [priorityFilter, setPriorityFilter] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);

  const defaultForm = {
    title: '',
    description: '',
    category: 'ACADEMIC',
    priority: 'NORMAL' as 'NORMAL' | 'IMPORTANT' | 'URGENT',
    issuingBody:
      role === 'TEACHER'
        ? `${persona?.displayName || 'Faculty'} (Faculty)`
        : 'Administration Office',
    targetRoles: (role === 'TEACHER'
      ? ['STUDENT', 'TEACHER']
      : ['STUDENT', 'TEACHER', 'ADMIN', 'WARDEN', 'SECURITY_GUARD']) as UserRole[],
    attachment: undefined as { fileName: string; fileUrl: string; mimeType?: string } | undefined,
  };

  const [form, setForm] = useState(defaultForm);

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['announcements', role, categoryFilter, priorityFilter],
    queryFn: async () => {
      const params = new URLSearchParams();
      if (!canManage && role) params.set('role', role);
      if (categoryFilter) params.set('category', categoryFilter);
      if (priorityFilter) params.set('priority', priorityFilter);
      return (await api.get(`/announcements?${params.toString()}`)).data.data as Array<Announcement & { createdById?: string | null }>;
    },
  });

  const saveMutation = useMutation({
    mutationFn: async () => {
      if (editingId) return (await api.put(`/announcements/${editingId}`, form)).data;
      return (await api.post('/announcements', form)).data;
    },
    onSuccess: () => {
      notify(editingId ? 'Announcement updated!' : 'Announcement published & recipients notified!', 'success');
      setModalOpen(false);
      setEditingId(null);
      setForm(defaultForm);
      queryClient.invalidateQueries({ queryKey: ['announcements'] });
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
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

  const handleAttachment = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const uploaded = await uploadCampusFile(file, 'announcements');
      setForm((prev) => ({
        ...prev,
        attachment: { fileName: uploaded.fileName, fileUrl: uploaded.fileUrl, mimeType: uploaded.mimeType },
      }));
      notify(`Attached ${uploaded.fileName}`, 'success');
    } catch (err) {
      notify(extractErrorMessage(err, 'Attachment upload failed.'), 'error');
    } finally {
      setUploading(false);
    }
  };

  if (isLoading) return <LoadingState message="Loading announcements..." />;
  if (error) return <ErrorState message={extractErrorMessage(error)} onRetry={refetch} />;

  const items = data || [];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Announcements & Updates"
        description={
          canManage
            ? 'Publish, edit, and manage targeted campus notices.'
            : canCreate
            ? 'Publish announcements to students and colleagues, and manage your own posts.'
            : 'Official campus notices, examination updates, and urgent alerts.'
        }
        actions={
          allowPublish ? (
            <Button
              onClick={() => {
                setEditingId(null);
                setForm(defaultForm);
                setModalOpen(true);
              }}
            >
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
            const canEditThis = canManage || (canCreate && a.createdById && a.createdById === persona?.userId);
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
                    {a.attachments && a.attachments.length > 0 && (
                      <div className="pt-1 text-xs">
                        {a.attachments.map((att) => (
                          <a
                            key={att.id}
                            href={att.fileUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="mr-3 font-semibold text-navy-700 underline"
                          >
                            📎 {att.fileName}
                          </a>
                        ))}
                      </div>
                    )}
                    <p className="text-xs text-slate-500">
                      Issued by <strong>{a.issuingBody}</strong> · {formatDateTime(a.publishedAt)}
                    </p>
                  </div>
                  {canEditThis && (
                    <div className="flex gap-1">
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => {
                          setEditingId(a.id);
                          setForm({
                            title: a.title,
                            description: a.description,
                            category: a.category,
                            priority: a.priority,
                            issuingBody: a.issuingBody,
                            targetRoles: a.targetRoles?.length ? a.targetRoles : ['STUDENT', 'TEACHER'],
                            attachment: undefined,
                          });
                          setModalOpen(true);
                        }}
                      >
                        <Edit3 className="h-4 w-4" />
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => {
                          if (confirm(`Delete announcement "${a.title}"?`)) deleteMutation.mutate(a.id);
                        }}
                        className="text-rose-600 hover:bg-rose-50"
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  )}
                </div>
              </Card>
            );
          })}
        </div>
      )}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingId ? 'Edit Announcement' : 'Publish Announcement'}
      >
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
          {!editingId && (
            <div>
              <Label>Optional Attachment (Image / PDF)</Label>
              <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-dashed border-slate-300 bg-slate-50 px-4 py-2.5 text-xs text-slate-600 hover:bg-slate-100">
                <Upload className="h-4 w-4 text-navy-700" />
                <span>{uploading ? 'Uploading...' : form.attachment ? `Attached: ${form.attachment.fileName}` : 'Attach file (max 5 MB)'}</span>
                <input type="file" accept="image/*,.pdf" className="hidden" onChange={handleAttachment} />
              </label>
            </div>
          )}
          <div>
            <Label>Target Audience</Label>
            <div className="flex flex-wrap gap-2">
              {(['STUDENT', 'TEACHER', 'ADMIN', 'WARDEN', 'SECURITY_GUARD'] as UserRole[]).map((r) => {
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
                    {humanizeEnum(r)}
                  </button>
                );
              })}
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setModalOpen(false)}>Cancel</Button>
            <Button disabled={saveMutation.isPending || uploading} onClick={() => saveMutation.mutate()}>
              {editingId ? 'Save Changes' : 'Publish'}
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
