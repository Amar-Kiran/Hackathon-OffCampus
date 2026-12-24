import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, MessageSquareWarning, Upload, Search, Send } from 'lucide-react';
import { useRole } from '@/context/RoleContext';
import { api, extractErrorMessage, uploadCampusFile } from '@/services/api';
import { useToast } from '@/components/shared/Toast';
import { EmptyState, ErrorState, LoadingState, PageHeader, StatusBadge } from '@/components/shared/Common';
import { Button, Card, Input, Label, Modal, Select, Textarea } from '@/components/ui/Primitives';
import { formatDateTime, humanizeEnum } from '@/utils/format';
import { ComplaintItem, Department } from '@/types';

const CATEGORIES = [
  'HOSTEL',
  'CLASSROOM',
  'LABORATORY',
  'INFRASTRUCTURE',
  'ELECTRICAL',
  'WATER_SANITATION',
  'TRANSPORT',
  'INTERNET_NETWORK',
  'OTHER',
];

export function ComplaintsPage({ mode }: { mode: 'student' | 'admin' | 'warden' }) {
  const { persona } = useRole();
  const queryClient = useQueryClient();
  const { notify } = useToast();

  const [categoryFilter, setCategoryFilter] = useState(mode === 'warden' ? 'HOSTEL' : '');
  const [statusFilter, setStatusFilter] = useState('');
  const [search, setSearch] = useState('');
  const [createOpen, setCreateOpen] = useState(false);
  const [activeComplaint, setActiveComplaint] = useState<ComplaintItem | null>(null);
  const [uploading, setUploading] = useState(false);

  const [form, setForm] = useState({
    title: '',
    description: '',
    category: 'HOSTEL',
    location: '',
    attachment: undefined as { fileName: string; fileUrl: string; mimeType?: string; sizeBytes?: number } | undefined,
  });

  const [deptToAssign, setDeptToAssign] = useState('');
  const [nextStatus, setNextStatus] = useState('IN_PROGRESS');
  const [statusNote, setStatusNote] = useState('');

  const complaintsQuery = useQuery({
    queryKey: ['complaints', mode, persona?.profileId, categoryFilter, statusFilter, search],
    queryFn: async () => {
      const params = new URLSearchParams();
      if (mode === 'student' && persona?.profileId) params.set('studentProfileId', persona.profileId);
      if (categoryFilter) params.set('category', categoryFilter);
      if (statusFilter) params.set('status', statusFilter);
      if (search) params.set('search', search);
      return (await api.get(`/complaints?${params.toString()}`)).data.data as ComplaintItem[];
    },
  });

  const deptsQuery = useQuery({
    queryKey: ['departments'],
    queryFn: async () => (await api.get('/admin/departments')).data.data as Department[],
  });

  const createMutation = useMutation({
    mutationFn: async () =>
      (
        await api.post('/complaints', {
          studentProfileId: persona?.profileId || 'stu-1',
          ...form,
        })
      ).data,
    onSuccess: (res) => {
      notify(res.message || 'Complaint submitted!', 'success');
      setCreateOpen(false);
      setForm({ title: '', description: '', category: 'HOSTEL', location: '', attachment: undefined });
      queryClient.invalidateQueries({ queryKey: ['complaints'] });
    },
    onError: (err) => notify(extractErrorMessage(err), 'error'),
  });

  const assignMutation = useMutation({
    mutationFn: async () => {
      if (!activeComplaint || !deptToAssign) return;
      return (
        await api.post(`/complaints/${activeComplaint.id}/assign`, {
          departmentId: deptToAssign,
          actorName: persona?.displayName,
        })
      ).data;
    },
    onSuccess: () => {
      notify('Complaint assigned to department.', 'success');
      queryClient.invalidateQueries({ queryKey: ['complaints'] });
      setActiveComplaint(null);
    },
    onError: (err) => notify(extractErrorMessage(err), 'error'),
  });

  const updateStatusMutation = useMutation({
    mutationFn: async () => {
      if (!activeComplaint) return;
      return (
        await api.patch(`/complaints/${activeComplaint.id}/status`, {
          status: nextStatus,
          message: statusNote || undefined,
          rejectionReason: nextStatus === 'REJECTED' ? statusNote : undefined,
          resolutionNotes: nextStatus === 'RESOLVED' ? statusNote : undefined,
          actorName: persona?.displayName,
          actorRole: persona?.role,
        })
      ).data;
    },
    onSuccess: () => {
      notify(`Status updated to ${humanizeEnum(nextStatus)}.`, 'success');
      setStatusNote('');
      queryClient.invalidateQueries({ queryKey: ['complaints'] });
      queryClient.invalidateQueries({ queryKey: ['warden-dashboard'] });
      setActiveComplaint(null);
    },
    onError: (err) => notify(extractErrorMessage(err), 'error'),
  });

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const uploaded = await uploadCampusFile(file, 'complaints');
      setForm((prev) => ({
        ...prev,
        attachment: {
          fileName: uploaded.fileName,
          fileUrl: uploaded.fileUrl,
          mimeType: uploaded.mimeType,
          sizeBytes: uploaded.sizeBytes,
        },
      }));
      notify(`Attached ${uploaded.fileName} (${uploaded.storage}).`, 'success');
    } catch (err) {
      notify(extractErrorMessage(err, 'File upload failed.'), 'error');
    } finally {
      setUploading(false);
    }
  };

  if (complaintsQuery.isLoading) return <LoadingState message="Loading complaints..." />;
  if (complaintsQuery.error) return <ErrorState message={extractErrorMessage(complaintsQuery.error)} />;

  const items = complaintsQuery.data || [];
  const departments = deptsQuery.data || [];

  return (
    <div className="space-y-6">
      <PageHeader
        title={mode === 'student' ? 'My Complaints' : mode === 'warden' ? 'Hostel Complaints' : 'Complaint Management'}
        description={
          mode === 'student'
            ? 'Report campus or hostel issues and track live department responses.'
            : 'Filter complaints, assign to departments, update progress, and record resolutions.'
        }
        actions={
          mode === 'student' ? (
            <Button onClick={() => setCreateOpen(true)}>
              <Plus className="h-4 w-4" /> Submit Complaint
            </Button>
          ) : undefined
        }
      />

      {/* Filters */}
      <Card className="p-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative min-w-[220px] flex-1">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search complaint ID, title, or location..."
              className="pl-9"
            />
          </div>
          <Select value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)} className="w-44">
            <option value="">All Categories</option>
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>{humanizeEnum(c)}</option>
            ))}
          </Select>
          <Select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="w-40">
            <option value="">All Statuses</option>
            {['SUBMITTED', 'PENDING', 'ASSIGNED', 'IN_PROGRESS', 'RESOLVED', 'REJECTED'].map((s) => (
              <option key={s} value={s}>{humanizeEnum(s)}</option>
            ))}
          </Select>
        </div>
      </Card>

      {items.length === 0 ? (
        <EmptyState title="No complaints found" description="Try changing your filters or submit a new complaint." />
      ) : (
        <div className="space-y-3">
          {items.map((c) => (
            <Card key={c.id} className="p-5 transition-shadow hover:shadow-elevated">
              <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded bg-navy-50 px-2 py-0.5 text-xs font-bold text-navy-900">
                      {c.complaintCode}
                    </span>
                    <StatusBadge status={c.status} />
                    <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-600">
                      {humanizeEnum(c.category)}
                    </span>
                  </div>
                  <h3 className="text-base font-bold text-slate-900">{c.title}</h3>
                  <p className="text-xs text-slate-600">{c.description}</p>
                  <p className="text-[11px] text-slate-500">
                    <strong>Location:</strong> {c.location} · <strong>Submitted:</strong> {formatDateTime(c.submittedAt)}
                    {c.assignedDepartment && (
                      <> · <strong>Assigned:</strong> {c.assignedDepartment.name}</>
                    )}
                  </p>
                  {c.rejectionReason && (
                    <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs text-rose-800">
                      <strong>Rejection Reason:</strong> {c.rejectionReason}
                    </p>
                  )}
                  {c.resolutionNotes && (
                    <p className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs text-emerald-800">
                      <strong>Resolution:</strong> {c.resolutionNotes}
                    </p>
                  )}
                </div>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setActiveComplaint(c);
                    setDeptToAssign(c.assignedDepartmentId || departments[0]?.id || '');
                    setNextStatus(c.status === 'SUBMITTED' ? 'IN_PROGRESS' : c.status);
                    setStatusNote('');
                  }}
                >
                  <MessageSquareWarning className="h-3.5 w-3.5" />
                  {mode === 'student' ? 'View Timeline' : 'Manage'}
                </Button>
              </div>
            </Card>
          ))}
        </div>
      )}

      {/* Submit Complaint Modal */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Submit a Complaint"
        subtitle="You will receive a unique complaint tracking ID immediately."
      >
        <div className="space-y-4">
          <div>
            <Label>Title *</Label>
            <Input
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              placeholder="Short summary of the issue"
            />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <Label>Category *</Label>
              <Select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>{humanizeEnum(c)}</option>
                ))}
              </Select>
            </div>
            <div>
              <Label>Location *</Label>
              <Input
                value={form.location}
                onChange={(e) => setForm({ ...form, location: e.target.value })}
                placeholder="e.g., Block H-1, Room 214"
              />
            </div>
          </div>
          <div>
            <Label>Description *</Label>
            <Textarea
              rows={3}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              placeholder="Provide detailed information so the team can resolve this quickly..."
            />
          </div>
          <div>
            <Label>Optional Image / Attachment</Label>
            <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-dashed border-slate-300 bg-slate-50 px-4 py-3 text-xs text-slate-600 hover:bg-slate-100">
              <Upload className="h-4 w-4 text-navy-700" />
              <span>{uploading ? 'Uploading...' : form.attachment ? `Attached: ${form.attachment.fileName}` : 'Choose image or PDF (max 5 MB)'}</span>
              <input type="file" accept="image/*,.pdf" className="hidden" onChange={handleFileChange} />
            </label>
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setCreateOpen(false)}>Cancel</Button>
            <Button disabled={createMutation.isPending || uploading} onClick={() => createMutation.mutate()}>
              {createMutation.isPending ? 'Submitting...' : 'Submit Complaint'}
            </Button>
          </div>
        </div>
      </Modal>

      {/* Timeline & Management Modal */}
      <Modal
        open={Boolean(activeComplaint)}
        onClose={() => setActiveComplaint(null)}
        title={activeComplaint?.title || 'Complaint Details'}
        subtitle={activeComplaint ? `${activeComplaint.complaintCode} · ${humanizeEnum(activeComplaint.category)}` : undefined}
        maxWidth="max-w-2xl"
      >
        {activeComplaint && (
          <div className="space-y-5">
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs space-y-1">
              <p><strong>Location:</strong> {activeComplaint.location}</p>
              <p><strong>Status:</strong> <StatusBadge status={activeComplaint.status} /></p>
              <p className="pt-1 text-slate-700">{activeComplaint.description}</p>
              {activeComplaint.attachments && activeComplaint.attachments.length > 0 && (
                <div className="pt-2">
                  <strong>Attachments:</strong>{' '}
                  {activeComplaint.attachments.map((att) => (
                    <a
                      key={att.id}
                      href={att.fileUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="ml-1 font-semibold text-navy-700 underline"
                    >
                      {att.fileName}
                    </a>
                  ))}
                </div>
              )}
            </div>

            {mode !== 'student' && (
              <div className="grid gap-4 rounded-xl border border-navy-100 bg-navy-50/40 p-4 sm:grid-cols-2">
                {mode === 'admin' && (
                  <div className="space-y-2">
                    <Label>Assign to Department</Label>
                    <Select value={deptToAssign} onChange={(e) => setDeptToAssign(e.target.value)}>
                      {departments.map((d) => (
                        <option key={d.id} value={d.id}>{d.name}</option>
                      ))}
                    </Select>
                    <Button size="sm" onClick={() => assignMutation.mutate()} disabled={assignMutation.isPending}>
                      Assign Department
                    </Button>
                  </div>
                )}
                <div className="space-y-2">
                  <Label>Update Status</Label>
                  <Select value={nextStatus} onChange={(e) => setNextStatus(e.target.value)}>
                    {['PENDING', 'ASSIGNED', 'IN_PROGRESS', 'RESOLVED', 'REJECTED'].map((s) => (
                      <option key={s} value={s}>{humanizeEnum(s)}</option>
                    ))}
                  </Select>
                  <Input
                    value={statusNote}
                    onChange={(e) => setStatusNote(e.target.value)}
                    placeholder={nextStatus === 'REJECTED' ? 'Mandatory rejection explanation...' : 'Progress / resolution note...'}
                  />
                  <Button
                    size="sm"
                    variant={nextStatus === 'REJECTED' ? 'danger' : 'primary'}
                    disabled={updateStatusMutation.isPending}
                    onClick={() => updateStatusMutation.mutate()}
                  >
                    <Send className="h-3.5 w-3.5" /> Update Status
                  </Button>
                </div>
              </div>
            )}

            <div>
              <h4 className="mb-3 text-xs font-bold uppercase tracking-wide text-slate-500">
                Status & Response Timeline
              </h4>
              <div className="space-y-3 border-l-2 border-slate-200 pl-4">
                {(activeComplaint.updates || []).map((u) => (
                  <div key={u.id} className="relative rounded-lg border border-slate-100 bg-white p-3 text-xs">
                    <span className="absolute -left-[21px] top-3 h-2.5 w-2.5 rounded-full bg-navy-700 ring-4 ring-white" />
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-bold text-slate-900">
                        {u.actorName} <span className="font-normal text-slate-400">({u.actorRole})</span>
                      </span>
                      <StatusBadge status={u.status} />
                    </div>
                    <p className="mt-1 text-slate-600">{u.message}</p>
                    <p className="mt-1 text-[10px] text-slate-400">{formatDateTime(u.createdAt)}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
