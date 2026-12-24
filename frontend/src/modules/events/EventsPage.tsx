import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CalendarDays, MapPin, Users, Plus, Trash2, CheckCircle2, XCircle } from 'lucide-react';
import { useRole } from '@/context/RoleContext';
import { api, extractErrorMessage } from '@/services/api';
import { useToast } from '@/components/shared/Toast';
import { EmptyState, ErrorState, LoadingState, PageHeader, StatusBadge } from '@/components/shared/Common';
import { Button, Card, Input, Label, Modal, Select, Textarea } from '@/components/ui/Primitives';
import { formatDate } from '@/utils/format';
import { CampusEvent } from '@/types';

export function EventsPage({ mode }: { mode: 'student' | 'teacher' | 'admin' }) {
  const { persona } = useRole();
  const queryClient = useQueryClient();
  const { notify } = useToast();
  const [createOpen, setCreateOpen] = useState(false);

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

  const createMutation = useMutation({
    mutationFn: async () => (await api.post('/events', form)).data,
    onSuccess: () => {
      notify('Event published successfully!', 'success');
      setCreateOpen(false);
      setForm({
        title: '', description: '', eventDate: '', startTime: '10:00', endTime: '13:00',
        venue: '', organizer: '', category: 'Technology', registrationInfo: '',
        registrationDeadline: '', maxParticipants: 150,
      });
      queryClient.invalidateQueries({ queryKey: ['events'] });
    },
    onError: (err) => notify(extractErrorMessage(err), 'error'),
  });

  const registerMutation = useMutation({
    mutationFn: async (eventId: string) =>
      (await api.post(`/events/${eventId}/register`, { userId: persona?.userId || 'usr-stu-1' })).data,
    onSuccess: (res) => {
      notify(res.message || 'Registered for event!', 'success');
      queryClient.invalidateQueries({ queryKey: ['events'] });
    },
    onError: (err) => notify(extractErrorMessage(err), 'error'),
  });

  const cancelRegMutation = useMutation({
    mutationFn: async (eventId: string) =>
      (await api.delete(`/events/${eventId}/register?userId=${persona?.userId || 'usr-stu-1'}`)).data,
    onSuccess: () => {
      notify('Event registration cancelled.', 'info');
      queryClient.invalidateQueries({ queryKey: ['events'] });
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

  return (
    <div className="space-y-6">
      <PageHeader
        title="Campus Events"
        description={
          mode === 'admin'
            ? 'Create, publish, and manage campus events and registrations.'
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
                      {e.registrationCount} registered{e.maxParticipants ? ` / ${e.maxParticipants} max` : ''}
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
                      <Button size="sm" onClick={() => registerMutation.mutate(e.id)} disabled={registerMutation.isPending}>
                        <CheckCircle2 className="h-3.5 w-3.5" /> Register Now
                      </Button>
                    )
                  )}
                  {mode === 'admin' && (
                    <Button size="sm" variant="danger" onClick={() => deleteMutation.mutate(e.id)}>
                      <Trash2 className="h-3.5 w-3.5" /> Delete Event
                    </Button>
                  )}
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}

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
