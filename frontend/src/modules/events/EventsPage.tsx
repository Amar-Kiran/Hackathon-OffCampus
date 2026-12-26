import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  CalendarDays,
  MapPin,
  Users,
  Plus,
  Trash2,
  CheckCircle2,
  XCircle,
  Download,
  Search,
} from 'lucide-react';
import { useRole } from '@/context/RoleContext';
import { api, extractErrorMessage } from '@/services/api';
import { useToast } from '@/components/shared/Toast';
import { EmptyState, ErrorState, LoadingState, PageHeader, StatusBadge } from '@/components/shared/Common';
import { Button, Card, Input, Label, Modal, Select, Textarea } from '@/components/ui/Primitives';
import { formatDate, formatDateTime } from '@/utils/format';
import { CampusEvent } from '@/types';

async function downloadExport(url: string, fallbackName: string) {
  const res = await api.get(url, { responseType: 'blob' });
  const blobUrl = URL.createObjectURL(res.data);
  const a = document.createElement('a');
  a.href = blobUrl;
  a.download = fallbackName;
  a.click();
  URL.revokeObjectURL(blobUrl);
}

export function EventsPage({ mode }: { mode: 'student' | 'teacher' | 'admin' }) {
  const { persona } = useRole();
  const queryClient = useQueryClient();
  const { notify } = useToast();
  const [createOpen, setCreateOpen] = useState(false);

  // Student manual registration form modal
  const [regTarget, setRegTarget] = useState<CampusEvent | null>(null);
  const [regForm, setRegForm] = useState({
    participantName: '',
    studentIdCode: '',
    department: '',
    year: '',
    email: '',
    phone: '',
    notes: '',
  });
  const [regErrors, setRegErrors] = useState<Record<string, string>>({});

  // Admin registered students viewer modal
  const [viewRegsEvent, setViewRegsEvent] = useState<CampusEvent | null>(null);
  const [regSearch, setRegSearch] = useState('');
  const [regDeptFilter, setRegDeptFilter] = useState('');

  const [form, setForm] = useState({
    title: '',
    description: '',
    eventDate: '',
    startTime: '10:00',
    endTime: '13:00',
    venue: '',
    organizer: '',
    category: 'Technology',
    registrationInfo: '',
    registrationDeadline: '',
    maxParticipants: 150,
  });

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['events', persona?.userId],
    queryFn: async () =>
      (await api.get(`/events?userId=${persona?.userId || ''}`)).data.data as CampusEvent[],
  });

  const studentProfileQuery = useQuery({
    queryKey: ['student-profile-for-event', persona?.profileId],
    enabled: mode === 'student' && Boolean(persona?.profileId),
    queryFn: async () => (await api.get(`/students/${persona!.profileId}`)).data.data,
  });

  const eventRegsQuery = useQuery({
    queryKey: ['event-registrations', viewRegsEvent?.id, regSearch, regDeptFilter],
    enabled: mode === 'admin' && Boolean(viewRegsEvent?.id),
    queryFn: async () => {
      const params = new URLSearchParams();
      if (regSearch.trim()) params.set('search', regSearch.trim());
      if (regDeptFilter.trim()) params.set('department', regDeptFilter.trim());
      return (await api.get(`/events/${viewRegsEvent!.id}/registrations?${params.toString()}`)).data.data;
    },
  });

  const openStudentRegister = (event: CampusEvent) => {
    const sp = studentProfileQuery.data;
    setRegForm({
      participantName: sp?.user?.fullName || persona?.displayName || '',
      studentIdCode: sp?.studentId || '',
      department: sp?.department?.code || '',
      year: sp?.enrollments?.[0]?.class?.name || (sp?.year ? `Year ${sp.year}` : ''),
      email: sp?.user?.email || persona?.email || '',
      phone: sp?.user?.phone || '',
      notes: '',
    });
    setRegErrors({});
    setRegTarget(event);
  };

  const validateRegForm = () => {
    const errs: Record<string, string> = {};
    if (!regForm.participantName.trim() || regForm.participantName.trim().length < 2)
      errs.participantName = 'Full name is required.';
    if (!regForm.studentIdCode.trim()) errs.studentIdCode = 'Student ID / Roll Number is required.';
    if (!regForm.department.trim()) errs.department = 'Department is required.';
    if (!regForm.year.trim()) errs.year = 'Year / Class is required.';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(regForm.email.trim()))
      errs.email = 'Valid email address is required.';
    if (regForm.phone.trim().length < 7) errs.phone = 'Valid phone number (min 7 digits) is required.';
    setRegErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const createMutation = useMutation({
    mutationFn: async () => (await api.post('/events', form)).data,
    onSuccess: () => {
      notify('Event published successfully!', 'success');
      setCreateOpen(false);
      setForm({
        title: '',
        description: '',
        eventDate: '',
        startTime: '10:00',
        endTime: '13:00',
        venue: '',
        organizer: '',
        category: 'Technology',
        registrationInfo: '',
        registrationDeadline: '',
        maxParticipants: 150,
      });
      queryClient.invalidateQueries({ queryKey: ['events'] });
    },
    onError: (err) => notify(extractErrorMessage(err), 'error'),
  });

  const registerMutation = useMutation({
    mutationFn: async () => {
      if (!regTarget) return;
      if (!validateRegForm()) throw new Error('Please fill in all required registration fields correctly.');
      return (
        await api.post(`/events/${regTarget.id}/register`, {
          participantName: regForm.participantName.trim(),
          studentIdCode: regForm.studentIdCode.trim(),
          department: regForm.department.trim(),
          year: regForm.year.trim(),
          email: regForm.email.trim(),
          phone: regForm.phone.trim(),
          notes: regForm.notes.trim() || undefined,
        })
      ).data;
    },
    onSuccess: (res) => {
      notify(res?.message || 'Registered for event!', 'success');
      setRegTarget(null);
      queryClient.invalidateQueries({ queryKey: ['events'] });
      queryClient.invalidateQueries({ queryKey: ['event-registrations'] });
    },
    onError: (err) => notify(extractErrorMessage(err), 'error'),
  });

  const cancelRegMutation = useMutation({
    mutationFn: async (eventId: string) =>
      (await api.delete(`/events/${eventId}/register?userId=${persona?.userId || ''}`)).data,
    onSuccess: () => {
      notify('Event registration cancelled.', 'info');
      queryClient.invalidateQueries({ queryKey: ['events'] });
      queryClient.invalidateQueries({ queryKey: ['event-registrations'] });
    },
    onError: (err) => notify(extractErrorMessage(err), 'error'),
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => (await api.delete(`/events/${id}`)).data,
    onSuccess: () => {
      notify('Event deleted.', 'info');
      queryClient.invalidateQueries({ queryKey: ['events'] });
    },
    onError: (err) => notify(extractErrorMessage(err), 'error'),
  });

  if (isLoading) return <LoadingState message="Loading campus events..." />;
  if (error) return <ErrorState message={extractErrorMessage(error)} onRetry={refetch} />;

  const events = data || [];
  const regsList = eventRegsQuery.data?.registrations || [];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Campus Events"
        description={
          mode === 'admin'
            ? 'Create, publish, inspect registered participants, and export registration lists.'
            : 'Discover workshops, fests, sports tournaments, and placement drives.'
        }
        actions={
          mode === 'admin' ? (
            <Button onClick={() => setCreateOpen(true)}>
              <Plus className="h-4 w-4" /> Create Event
            </Button>
          ) : undefined
        }
      />

      {events.length === 0 ? (
        <EmptyState title="No events scheduled yet" />
      ) : (
        <div className="grid gap-5 md:grid-cols-2">
          {events.map((e) => (
            <Card key={e.id} className="flex flex-col overflow-hidden">
              {e.posterUrl && (
                <img src={e.posterUrl} alt={e.title} className="h-40 w-full object-cover" />
              )}
              <div className="flex flex-1 flex-col justify-between p-5">
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <span className="rounded-full bg-navy-50 px-2.5 py-0.5 text-[11px] font-bold text-navy-900">
                      {e.category}
                    </span>
                    <StatusBadge status={e.isRegistered && mode === 'student' ? 'REGISTERED' : e.status} />
                  </div>
                  <h3 className="mt-2 text-lg font-bold text-slate-900">{e.title}</h3>
                  <p className="mt-1.5 text-xs leading-relaxed text-slate-600">{e.description}</p>
                  <div className="mt-4 space-y-1.5 text-xs text-slate-600">
                    <p className="flex items-center gap-2">
                      <CalendarDays className="h-3.5 w-3.5 text-navy-700" />
                      {formatDate(e.eventDate)} · {e.startTime} – {e.endTime}
                    </p>
                    <p className="flex items-center gap-2">
                      <MapPin className="h-3.5 w-3.5 text-navy-700" />
                      {e.venue} · Organized by {e.organizer}
                    </p>
                    <p className="flex items-center gap-2">
                      <Users className="h-3.5 w-3.5 text-navy-700" />
                      <strong>{e.registrationCount}</strong> registered{e.maxParticipants ? ` / ${e.maxParticipants} max` : ''}
                      {e.registrationDeadline && ` · Deadline: ${formatDate(e.registrationDeadline)}`}
                    </p>
                  </div>
                </div>

                <div className="mt-5 flex flex-wrap gap-2 border-t border-slate-100 pt-3">
                  {mode === 'student' && e.status === 'PUBLISHED' && (
                    e.isRegistered ? (
                      <Button size="sm" variant="outline" onClick={() => cancelRegMutation.mutate(e.id)}>
                        <XCircle className="h-3.5 w-3.5" /> Cancel Registration
                      </Button>
                    ) : (
                      <Button size="sm" onClick={() => openStudentRegister(e)}>
                        <CheckCircle2 className="h-3.5 w-3.5" /> Register Now
                      </Button>
                    )
                  )}
                  {mode === 'admin' && (
                    <>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          setRegSearch('');
                          setRegDeptFilter('');
                          setViewRegsEvent(e);
                        }}
                      >
                        <Users className="h-3.5 w-3.5" /> View Registrations ({e.registrationCount})
                      </Button>
                      <Button size="sm" variant="danger" onClick={() => { if (confirm(`Delete event "${e.title}"?`)) deleteMutation.mutate(e.id); }}>
                        <Trash2 className="h-3.5 w-3.5" /> Delete
                      </Button>
                    </>
                  )}
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}

      {/* Student Manual Event Registration Modal */}
      <Modal
        open={Boolean(regTarget)}
        onClose={() => setRegTarget(null)}
        title={`Register for ${regTarget?.title || 'Event'}`}
        subtitle="Review and complete the registration form below before submitting."
      >
        <div className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <Label>Full Name *</Label>
              <Input value={regForm.participantName} onChange={(e) => setRegForm({ ...regForm, participantName: e.target.value })} />
              {regErrors.participantName && <p className="mt-1 text-[11px] text-rose-600">{regErrors.participantName}</p>}
            </div>
            <div>
              <Label>Student ID / Roll Number *</Label>
              <Input value={regForm.studentIdCode} onChange={(e) => setRegForm({ ...regForm, studentIdCode: e.target.value })} />
              {regErrors.studentIdCode && <p className="mt-1 text-[11px] text-rose-600">{regErrors.studentIdCode}</p>}
            </div>
            <div>
              <Label>Department *</Label>
              <Input value={regForm.department} onChange={(e) => setRegForm({ ...regForm, department: e.target.value })} placeholder="e.g., CSE" />
              {regErrors.department && <p className="mt-1 text-[11px] text-rose-600">{regErrors.department}</p>}
            </div>
            <div>
              <Label>Year / Class *</Label>
              <Input value={regForm.year} onChange={(e) => setRegForm({ ...regForm, year: e.target.value })} placeholder="e.g., Year 3" />
              {regErrors.year && <p className="mt-1 text-[11px] text-rose-600">{regErrors.year}</p>}
            </div>
            <div>
              <Label>Email Address *</Label>
              <Input type="email" value={regForm.email} onChange={(e) => setRegForm({ ...regForm, email: e.target.value })} />
              {regErrors.email && <p className="mt-1 text-[11px] text-rose-600">{regErrors.email}</p>}
            </div>
            <div>
              <Label>Contact Phone *</Label>
              <Input value={regForm.phone} onChange={(e) => setRegForm({ ...regForm, phone: e.target.value })} placeholder="e.g., 9876543210" />
              {regErrors.phone && <p className="mt-1 text-[11px] text-rose-600">{regErrors.phone}</p>}
            </div>
          </div>
          <div>
            <Label>Additional Notes / Team Name (Optional)</Label>
            <Textarea rows={2} value={regForm.notes} onChange={(e) => setRegForm({ ...regForm, notes: e.target.value })} placeholder="Team name, dietary preference, special requirements..." />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setRegTarget(null)}>Cancel</Button>
            <Button disabled={registerMutation.isPending} onClick={() => registerMutation.mutate()}>
              {registerMutation.isPending ? 'Submitting...' : 'Confirm Registration'}
            </Button>
          </div>
        </div>
      </Modal>

      {/* Admin Registered Students Modal */}
      <Modal
        open={Boolean(viewRegsEvent)}
        onClose={() => setViewRegsEvent(null)}
        title={`Registered Students — ${viewRegsEvent?.title || ''}`}
        subtitle={`Total registrations: ${eventRegsQuery.data?.totalCount ?? viewRegsEvent?.registrationCount ?? 0}`}
      >
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative min-w-[180px] flex-1">
              <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
              <Input value={regSearch} onChange={(e) => setRegSearch(e.target.value)} placeholder="Search name, ID, email..." className="pl-8 text-xs" />
            </div>
            <Input value={regDeptFilter} onChange={(e) => setRegDeptFilter(e.target.value)} placeholder="Filter Dept (e.g. CSE)" className="w-36 text-xs" />
            {viewRegsEvent && (
              <>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    downloadExport(
                      `/admin/exports/event-registrations?format=csv&eventId=${viewRegsEvent.id}`,
                      `event-${viewRegsEvent.id}-registrations.csv`
                    ).catch((err) => notify(extractErrorMessage(err), 'error'))
                  }
                >
                  <Download className="h-3.5 w-3.5" /> CSV
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    downloadExport(
                      `/admin/exports/event-registrations?format=xlsx&eventId=${viewRegsEvent.id}`,
                      `event-${viewRegsEvent.id}-registrations.xlsx`
                    ).catch((err) => notify(extractErrorMessage(err), 'error'))
                  }
                >
                  <Download className="h-3.5 w-3.5" /> Excel
                </Button>
              </>
            )}
          </div>

          {eventRegsQuery.isLoading ? (
            <LoadingState message="Loading registered students..." />
          ) : regsList.length === 0 ? (
            <p className="py-6 text-center text-xs text-slate-500">No registrations match your filter.</p>
          ) : (
            <div className="max-h-96 overflow-auto rounded-lg border border-slate-200">
              <table className="w-full text-left text-xs">
                <thead className="sticky top-0 bg-slate-50 text-slate-600">
                  <tr>
                    <th className="px-3 py-2 font-semibold">Student</th>
                    <th className="px-3 py-2 font-semibold">ID</th>
                    <th className="px-3 py-2 font-semibold">Dept / Year</th>
                    <th className="px-3 py-2 font-semibold">Contact</th>
                    <th className="px-3 py-2 font-semibold">Registered</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {regsList.map((r: any) => (
                    <tr key={r.id}>
                      <td className="px-3 py-2 font-semibold text-slate-900">{r.participantName}</td>
                      <td className="px-3 py-2 font-mono text-navy-900">{r.studentIdCode}</td>
                      <td className="px-3 py-2 text-slate-600">{r.department} · {r.year}</td>
                      <td className="px-3 py-2 text-slate-600">
                        <div>{r.email}</div>
                        <div className="text-[10px] text-slate-400">{r.phone}</div>
                      </td>
                      <td className="px-3 py-2 text-slate-500">{formatDateTime(r.registeredAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </Modal>

      {/* Admin Create Event Modal */}
      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Create Campus Event">
        <div className="space-y-3">
          <div>
            <Label>Event Title *</Label>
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
                {['Technology', 'Workshop', 'Sports', 'Cultural', 'Placement', 'Seminar'].map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </Select>
            </div>
            <div>
              <Label>Event Date *</Label>
              <Input type="date" value={form.eventDate} onChange={(e) => setForm({ ...form, eventDate: e.target.value })} />
            </div>
            <div>
              <Label>Start Time</Label>
              <Input type="time" value={form.startTime} onChange={(e) => setForm({ ...form, startTime: e.target.value })} />
            </div>
            <div>
              <Label>End Time</Label>
              <Input type="time" value={form.endTime} onChange={(e) => setForm({ ...form, endTime: e.target.value })} />
            </div>
            <div>
              <Label>Venue *</Label>
              <Input value={form.venue} onChange={(e) => setForm({ ...form, venue: e.target.value })} />
            </div>
            <div>
              <Label>Organizer *</Label>
              <Input value={form.organizer} onChange={(e) => setForm({ ...form, organizer: e.target.value })} />
            </div>
            <div>
              <Label>Registration Deadline</Label>
              <Input type="date" value={form.registrationDeadline} onChange={(e) => setForm({ ...form, registrationDeadline: e.target.value })} />
            </div>
            <div>
              <Label>Max Participants</Label>
              <Input type="number" value={form.maxParticipants} onChange={(e) => setForm({ ...form, maxParticipants: Number(e.target.value) })} />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setCreateOpen(false)}>Cancel</Button>
            <Button onClick={() => createMutation.mutate()} disabled={createMutation.isPending}>
              Publish Event
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
