import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Trash2, Edit3, AlertTriangle, Megaphone, Upload, Search, Calendar, ExternalLink } from 'lucide-react';
import { api, extractErrorMessage, uploadCampusFile } from '@/services/api';
import { useRole } from '@/context/RoleContext';
import { useToast } from '@/components/shared/Toast';
import { EmptyState, ErrorState, LoadingState, PageHeader, StatusBadge } from '@/components/shared/Common';
import { Button, Card, Input, Label, Modal, Select, Textarea } from '@/components/ui/Primitives';
import { formatDate, formatDateTime, humanizeEnum } from '@/utils/format';
import { Announcement, UserRole } from '@/types';

const ALL_CATEGORIES = ['GENERAL', 'CLASS', 'ACADEMIC', 'EXAMINATION', 'DEPARTMENT', 'HOSTEL', 'PLACEMENT', 'INTERNSHIP', 'WORKSHOP', 'EMERGENCY'];
const TEACHER_CATEGORIES = ['CLASS', 'ACADEMIC', 'INTERNSHIP', 'WORKSHOP', 'EXAMINATION', 'PLACEMENT', 'GENERAL'];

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

  const isTeacher = role === 'TEACHER';
  const allowPublish = canManage || canCreate;
  const categories = isTeacher ? TEACHER_CATEGORIES : ALL_CATEGORIES;

  const [categoryFilter, setCategoryFilter] = useState('');
  const [priorityFilter, setPriorityFilter] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [includeTeacherPosts, setIncludeTeacherPosts] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);

  const defaultForm = {
    title: '',
    description: '',
    category: isTeacher ? 'CLASS' : 'ACADEMIC',
    priority: 'NORMAL' as 'NORMAL' | 'IMPORTANT' | 'URGENT',
    issuingBody: isTeacher ? `${persona?.displayName || 'Faculty'} (Faculty)` : 'Administration Office',
    departmentId: '',
    targetClassIds: [] as string[],
    relevantDate: '',
    externalLink: '',
    targetRoles: (isTeacher ? ['STUDENT'] : ['STUDENT', 'TEACHER', 'ADMIN', 'SECURITY_GUARD']) as UserRole[],
    attachment: undefined as { fileName: string; fileUrl: string; mimeType?: string } | undefined,
  };

  const [form, setForm] = useState(defaultForm);

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['announcements', role, categoryFilter, priorityFilter, includeTeacherPosts],
    queryFn: async () => {
      const params = new URLSearchParams();
      if (!canManage && role) params.set('role', role);
      if (canManage && includeTeacherPosts) params.set('includeTeacherPosts', 'true');
      if (categoryFilter) params.set('category', categoryFilter);
      if (priorityFilter) params.set('priority', priorityFilter);
      return (await api.get(`/announcements?${params.toString()}`)).data.data as Array<
        Announcement & { createdById?: string | null; relevantDate?: string | null; externalLink?: string | null; targetClassIds?: string[] }
      >;
    },
  });

  const deptsQ = useQuery({
    queryKey: ['announcements-depts'],
    enabled: modalOpen,
    queryFn: async () => (await api.get('/admin/departments')).data.data,
  });

  const classesQ = useQuery({
    queryKey: ['announcements-classes'],
    enabled: modalOpen && isTeacher,
    queryFn: async () => (await api.get('/admin/classes')).data.data,
  });

  const saveMutation = useMutation({
    mutationFn: async () => {
      const payload = {
        ...form,
        departmentId: form.departmentId || null,
        relevantDate: form.relevantDate || null,
        externalLink: form.externalLink.trim() || null,
        targetRoles: isTeacher ? ['STUDENT'] : form.targetRoles,
      };
      if (editingId) return (await api.put(`/announcements/${editingId}`, payload)).data;
      return (await api.post('/announcements', payload)).data;
    },
    onSuccess: () => {
      notify(editingId ? 'Announcement updated!' : 'Announcement published to students & notified!', 'success');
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

  const items = (data || []).filter((a) => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      a.title.toLowerCase().includes(q) ||
      a.description.toLowerCase().includes(q) ||
      (a.issuingBody || '').toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-6">
      <PageHeader
        title="Announcements & Updates"
        description={
          canManage
            ? 'Publish, edit, and manage institutional campus notices.'
            : isTeacher
            ? 'Post class updates, academic notices, internship alerts, and workshop invitations directly to students.'
            : 'Official campus notices, class updates, internships, workshops, and urgent alerts.'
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
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative min-w-[200px] flex-1">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <Input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search announcements by title, details, or issuer..."
              className="pl-9"
            />
          </div>
          <Select value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)} className="w-44">
            <option value="">All Categories</option>
            {ALL_CATEGORIES.map((c) => (
              <option key={c} value={c}>{humanizeEnum(c)}</option>
            ))}
          </Select>
          <Select value={priorityFilter} onChange={(e) => setPriorityFilter(e.target.value)} className="w-40">
            <option value="">All Priorities</option>
            <option value="URGENT">Urgent</option>
            <option value="IMPORTANT">Important</option>
            <option value="NORMAL">Normal</option>
          </Select>
          {canManage && (
            <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-slate-600">
              <input
                type="checkbox"
                checked={includeTeacherPosts}
                onChange={(e) => setIncludeTeacherPosts(e.target.checked)}
                className="rounded border-slate-300"
              />
              Moderate teacher posts
            </label>
          )}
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
                      {urgent ? <AlertTriangle className="h-4 w-4 text-rose-600" /> : <Megaphone className="h-4 w-4 text-navy-700" />}
                      <StatusBadge status={a.priority} />
                      <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-600">
                        {humanizeEnum(a.category)}
                      </span>
                      {a.relevantDate && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-sky-50 px-2.5 py-0.5 text-[11px] font-semibold text-sky-800">
                          <Calendar className="h-3 w-3" /> {formatDate(a.relevantDate)}
                        </span>
                      )}
                    </div>
                    <h3 className={`text-base font-bold ${urgent ? 'text-rose-950' : 'text-slate-900'}`}>{a.title}</h3>
                    <p className="text-sm leading-relaxed text-slate-700">{a.description}</p>
                    <div className="flex flex-wrap items-center gap-3 pt-1 text-xs">
                      {a.externalLink && (
                        <a
                          href={a.externalLink}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 font-semibold text-sky-700 underline"
                        >
                          <ExternalLink className="h-3.5 w-3.5" /> Open Link
                        </a>
                      )}
                      {(a.attachments || []).map((att) => (
                        <a
                          key={att.id}
                          href={att.fileUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="font-semibold text-navy-700 underline"
                        >
                          Attachment: {att.fileName}
                        </a>
                      ))}
                    </div>
                    <p className="text-xs text-slate-500">
                      Issued by <strong>{a.issuingBody}</strong> · {formatDateTime(a.publishedAt)}
                    </p>
                  </div>
                  {canEditThis && (
                    <div className="flex gap-1">
                      <Button
                        size="sm"
                        variant="ghost"
                        aria-label={`Edit announcement ${a.title}`}
                        onClick={() => {
                          setEditingId(a.id);
                          setForm({
                            title: a.title,
                            description: a.description,
                            category: a.category,
                            priority: a.priority,
                            issuingBody: a.issuingBody,
                            departmentId: a.departmentId || '',
                            targetClassIds: a.targetClassIds || [],
                            relevantDate: a.relevantDate ? a.relevantDate.slice(0, 10) : '',
                            externalLink: a.externalLink || '',
                            targetRoles: a.targetRoles?.length ? a.targetRoles : ['STUDENT'],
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
                        aria-label={`Delete announcement ${a.title}`}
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
        subtitle={
          isTeacher
            ? 'Teacher posts are delivered directly to targeted students (not Admin or Warden feeds).'
            : undefined
        }
      >
        <div className="space-y-3">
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
                {categories.map((c) => (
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
            <div>
              <Label>Relevant Date / Deadline</Label>
              <Input type="date" value={form.relevantDate} onChange={(e) => setForm({ ...form, relevantDate: e.target.value })} />
            </div>
            <div>
              <Label>Target Department (Optional)</Label>
              <Select value={form.departmentId} onChange={(e) => setForm({ ...form, departmentId: e.target.value })}>
                <option value="">All Departments</option>
                {(deptsQ.data || []).map((d: any) => (
                  <option key={d.id} value={d.id}>{d.name} ({d.code})</option>
                ))}
              </Select>
            </div>
          </div>

          {isTeacher && (classesQ.data || []).length > 0 && (
            <div>
              <Label>Target Class(es) (leave unchecked for all students in department)</Label>
              <div className="flex flex-wrap gap-2">
                {(classesQ.data || []).map((c: any) => {
                  const selected = form.targetClassIds.includes(c.id);
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() =>
                        setForm({
                          ...form,
                          targetClassIds: selected
                            ? form.targetClassIds.filter((x) => x !== c.id)
                            : [...form.targetClassIds, c.id],
                        })
                      }
                      className={`rounded-lg border px-2.5 py-1 text-xs font-semibold ${
                        selected ? 'border-navy-900 bg-navy-900 text-white' : 'border-slate-200 bg-white text-slate-600'
                      }`}
                    >
                      {c.name}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div>
            <Label>Issuing Department / Faculty *</Label>
            <Input value={form.issuingBody} onChange={(e) => setForm({ ...form, issuingBody: e.target.value })} />
          </div>
          <div>
            <Label>Optional External Link (https://...)</Label>
            <Input
              value={form.externalLink}
              onChange={(e) => setForm({ ...form, externalLink: e.target.value })}
              placeholder="https://example.com/internship-apply"
            />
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

          {!isTeacher && (
            <div>
              <Label>Target Audience</Label>
              <div className="flex flex-wrap gap-2">
                {(['STUDENT', 'TEACHER', 'ADMIN', 'SECURITY_GUARD'] as UserRole[]).map((r) => {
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
          )}

          <div className="flex justify-end gap-2 pt-2">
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
