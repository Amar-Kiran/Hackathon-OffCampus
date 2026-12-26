import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Play, QrCode, UserCheck, StopCircle, Edit3, Copy, History } from 'lucide-react';
import { useRole } from '@/context/RoleContext';
import { api, extractErrorMessage } from '@/services/api';
import { QrCountdownCard } from '@/components/qr/QrComponents';
import { useToast } from '@/components/shared/Toast';
import { EmptyState, LoadingState, PageHeader, StatusBadge } from '@/components/shared/Common';
import { Button, Card, Input, Label, Modal, Select, Textarea } from '@/components/ui/Primitives';
import { formatDateTime } from '@/utils/format';

export function TeacherAttendancePage() {
  const { persona } = useRole();
  const teacherProfileId = persona?.profileId || 'tch-1';
  const queryClient = useQueryClient();
  const { notify } = useToast();

  const [selectedAssignmentId, setSelectedAssignmentId] = useState('');
  const [lectureTopic, setLectureTopic] = useState('');
  const [activeSessionId, setActiveSessionId] = useState<string | null>(null);
  const [classroomQr, setClassroomQr] = useState<any>(null);
  const [individualQr, setIndividualQr] = useState<any>(null);
  const [correctionModal, setCorrectionModal] = useState<{ student: any; status: 'PRESENT' | 'ABSENT' } | null>(null);
  const [correctionReason, setCorrectionReason] = useState('');

  const teacherQuery = useQuery({
    queryKey: ['teacher-dashboard', teacherProfileId],
    queryFn: async () => (await api.get(`/teachers/${teacherProfileId}/dashboard`)).data.data,
  });

  const sessionsQuery = useQuery({
    queryKey: ['teacher-sessions', teacherProfileId],
    queryFn: async () => (await api.get(`/attendance/sessions?teacherProfileId=${teacherProfileId}`)).data.data,
  });

  const liveSessionQuery = useQuery({
    queryKey: ['live-session', activeSessionId],
    queryFn: async () => (await api.get(`/attendance/sessions/${activeSessionId}`)).data.data,
    enabled: Boolean(activeSessionId),
    refetchInterval: 4000,
  });

  const startSessionMutation = useMutation({
    mutationFn: async () => {
      const assignments = teacherQuery.data?.teacher?.assignments || [];
      const chosen = assignments.find((a: any) => a.id === selectedAssignmentId) || assignments[0];
      if (!chosen) throw new Error('No assigned subject selected.');
      return (
        await api.post('/attendance/sessions', {
          teacherProfileId,
          subjectId: chosen.subjectId,
          sectionId: chosen.sectionId,
          lectureTopic: lectureTopic || undefined,
        })
      ).data.data;
    },
    onSuccess: async (session) => {
      notify(`Session ${session.sessionCode} started!`, 'success');
      setActiveSessionId(session.id);
      setLectureTopic('');
      setIndividualQr(null);
      queryClient.invalidateQueries({ queryKey: ['teacher-sessions', teacherProfileId] });
      // Auto-generate initial classroom QR
      const qrRes = await api.post('/attendance/qr/generate', {
        sessionId: session.id,
        teacherProfileId,
      });
      setClassroomQr(qrRes.data.data);
    },
    onError: (err) => notify(extractErrorMessage(err), 'error'),
  });

  const genClassroomQrMutation = useMutation({
    mutationFn: async (sessionId: string) =>
      (await api.post('/attendance/qr/generate', { sessionId, teacherProfileId })).data.data,
    onSuccess: (data) => {
      setClassroomQr(data);
      notify(`Fresh ${data.validitySeconds || 60}-second classroom QR generated.`, 'success');
    },
    onError: (err) => notify(extractErrorMessage(err), 'error'),
  });

  const genIndividualQrMutation = useMutation({
    mutationFn: async (studentProfileId: string) =>
      (
        await api.post('/attendance/individual-qr/generate', {
          sessionId: activeSessionId,
          studentProfileId,
          teacherProfileId,
        })
      ).data.data,
    onSuccess: (data) => {
      setIndividualQr(data);
      notify(`Individual ${data.validitySeconds || 60}s QR generated for ${data.targetStudent?.fullName}.`, 'info');
    },
    onError: (err) => notify(extractErrorMessage(err), 'error'),
  });

  const closeSessionMutation = useMutation({
    mutationFn: async (sessionId: string) => (await api.post(`/attendance/sessions/${sessionId}/close`)).data,
    onSuccess: () => {
      notify('Attendance session closed.', 'success');
      setClassroomQr(null);
      setIndividualQr(null);
      queryClient.invalidateQueries({ queryKey: ['live-session', activeSessionId] });
      queryClient.invalidateQueries({ queryKey: ['teacher-sessions', teacherProfileId] });
    },
    onError: (err) => notify(extractErrorMessage(err), 'error'),
  });

  const correctMutation = useMutation({
    mutationFn: async () => {
      if (!correctionModal || !activeSessionId) return;
      return (
        await api.post('/attendance/records/correct', {
          sessionId: activeSessionId,
          studentProfileId: correctionModal.student.studentProfileId,
          status: correctionModal.status,
          reason: correctionReason,
          actorUserId: persona?.userId,
        })
      ).data;
    },
    onSuccess: () => {
      notify('Attendance corrected and audit trail logged.', 'success');
      setCorrectionModal(null);
      setCorrectionReason('');
      queryClient.invalidateQueries({ queryKey: ['live-session', activeSessionId] });
      queryClient.invalidateQueries({ queryKey: ['teacher-sessions', teacherProfileId] });
    },
    onError: (err) => notify(extractErrorMessage(err), 'error'),
  });

  if (teacherQuery.isLoading || sessionsQuery.isLoading) {
    return <LoadingState message="Loading faculty attendance workspace..." />;
  }

  const assignments = teacherQuery.data?.teacher?.assignments || [];
  const sessions = sessionsQuery.data || [];
  const liveSession = liveSessionQuery.data;

  const copyToken = async (tok: string) => {
    try {
      await navigator.clipboard.writeText(tok);
      notify('QR token copied to clipboard for demo testing.', 'info');
    } catch {
      notify('Copy failed. Token shown on screen.', 'error');
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Faculty Attendance & QR Studio"
        description="Start classroom sessions, display configurable QR codes, issue student-bound individual QRs, and audit corrections."
      />

      {/* Start New Session Card */}
      <Card className="p-5">
        <h3 className="mb-3 text-sm font-bold text-slate-900">Start New Attendance Session</h3>
        <div className="grid gap-3 md:grid-cols-3">
          <div>
            <Label>Assigned Class & Subject</Label>
            <Select
              value={selectedAssignmentId || assignments[0]?.id || ''}
              onChange={(e) => setSelectedAssignmentId(e.target.value)}
            >
              {assignments.map((a: any) => (
                <option key={a.id} value={a.id}>
                  {a.subject?.code} — {a.subject?.name} (Sec {a.section?.name})
                </option>
              ))}
            </Select>
          </div>
          <div>
            <Label>Lecture Topic (Optional)</Label>
            <Input
              value={lectureTopic}
              onChange={(e) => setLectureTopic(e.target.value)}
              placeholder="e.g., Indexing & Query Optimization"
            />
          </div>
          <div className="flex items-end">
            <Button
              onClick={() => startSessionMutation.mutate()}
              disabled={startSessionMutation.isPending || assignments.length === 0}
              className="w-full"
            >
              <Play className="h-4 w-4" />
              {startSessionMutation.isPending ? 'Starting...' : 'Start Session & Generate QR'}
            </Button>
          </div>
        </div>
      </Card>

      {/* Live Session View */}
      {liveSession ? (
        <div className="grid gap-6 lg:grid-cols-5">
          {/* QR Column */}
          <div className="space-y-4 lg:col-span-2">
            <Card className="p-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-xs font-bold text-navy-700">{liveSession.sessionCode}</p>
                  <h3 className="text-base font-bold text-slate-900">{liveSession.subject?.name}</h3>
                  <p className="text-xs text-slate-500">
                    Section {liveSession.section?.name} · {liveSession.lectureTopic}
                  </p>
                </div>
                <StatusBadge status={liveSession.status} />
              </div>

              <div className="mt-4 flex flex-wrap gap-2">
                {liveSession.status === 'ACTIVE' && (
                  <>
                    <Button
                      size="sm"
                      onClick={() => genClassroomQrMutation.mutate(liveSession.id)}
                      disabled={genClassroomQrMutation.isPending}
                    >
                      <QrCode className="h-3.5 w-3.5" /> Classroom QR
                    </Button>
                    <Button
                      size="sm"
                      variant="danger"
                      onClick={() => closeSessionMutation.mutate(liveSession.id)}
                      disabled={closeSessionMutation.isPending}
                    >
                      <StopCircle className="h-3.5 w-3.5" /> Close Session
                    </Button>
                  </>
                )}
              </div>
            </Card>

            {classroomQr && classroomQr.sessionId === liveSession.id && (
              <QrCountdownCard
                qrDataUrl={classroomQr.qrDataUrl}
                expiresAt={classroomQr.expiresAt}
                validitySeconds={classroomQr.validitySeconds}
                title="Classroom Attendance QR"
                subtitle={`${liveSession.subject?.code} · Valid for ${classroomQr.validitySeconds || 60} seconds`}
                onRefresh={() => genClassroomQrMutation.mutate(liveSession.id)}
                refreshing={genClassroomQrMutation.isPending}
                meta={
                  <button
                    type="button"
                    onClick={() => copyToken(classroomQr.token)}
                    className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-200"
                  >
                    <Copy className="h-3 w-3" /> Copy Demo Token
                  </button>
                }
              />
            )}

            {individualQr && individualQr.sessionId === liveSession.id && (
              <QrCountdownCard
                qrDataUrl={individualQr.qrDataUrl}
                expiresAt={individualQr.expiresAt}
                validitySeconds={individualQr.validitySeconds}
                title={`Individual QR: ${individualQr.targetStudent?.fullName}`}
                subtitle={`Bound exclusively to ${individualQr.targetStudent?.studentId} · Single-use (${individualQr.validitySeconds || 60}s)`}
                meta={
                  <button
                    type="button"
                    onClick={() => copyToken(individualQr.token)}
                    className="inline-flex items-center gap-1 rounded-md bg-amber-100 px-2.5 py-1 text-[11px] font-semibold text-amber-800 hover:bg-amber-200"
                  >
                    <Copy className="h-3 w-3" /> Copy Student-Bound Token
                  </button>
                }
              />
            )}
          </div>

          {/* Live Roster Column */}
          <Card className="p-5 lg:col-span-3">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-base font-bold text-slate-900">Live Class Roster</h3>
                <p className="text-xs text-slate-500">Auto-refreshes every 4 seconds during active sessions</p>
              </div>
              <div className="flex gap-2 text-xs font-semibold">
                <span className="rounded-full bg-emerald-100 px-2.5 py-1 text-emerald-800">
                  Present: {liveSession.presentCount}
                </span>
                <span className="rounded-full bg-amber-100 px-2.5 py-1 text-amber-800">
                  Pending: {liveSession.notMarkedCount}
                </span>
                <span className="rounded-full bg-rose-100 px-2.5 py-1 text-rose-700">
                  Absent: {liveSession.absentCount}
                </span>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 text-slate-500">
                  <tr>
                    <th className="py-2 pr-3 font-semibold">Student</th>
                    <th className="py-2 pr-3 font-semibold">Status</th>
                    <th className="py-2 pr-3 font-semibold">Source</th>
                    <th className="py-2 text-right font-semibold">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {liveSession.roster.map((st: any) => (
                    <tr key={st.studentProfileId}>
                      <td className="py-3 pr-3">
                        <p className="font-bold text-slate-900">{st.fullName}</p>
                        <p className="text-[11px] text-slate-500">{st.studentId}</p>
                      </td>
                      <td className="py-3 pr-3">
                        <StatusBadge status={st.attendanceStatus} />
                      </td>
                      <td className="py-3 pr-3">
                        {st.source ? <StatusBadge status={st.source} /> : <span className="text-slate-400">—</span>}
                      </td>
                      <td className="py-3 text-right">
                        <div className="inline-flex flex-wrap justify-end gap-1.5">
                          {liveSession.status === 'ACTIVE' && st.attendanceStatus !== 'PRESENT' && (
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => genIndividualQrMutation.mutate(st.studentProfileId)}
                              title="Generate student-bound single-use 60s QR"
                            >
                              <UserCheck className="h-3.5 w-3.5" /> Individual QR
                            </Button>
                          )}
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => {
                              setCorrectionModal({
                                student: st,
                                status: st.attendanceStatus === 'PRESENT' ? 'ABSENT' : 'PRESENT',
                              });
                              setCorrectionReason('');
                            }}
                          >
                            <Edit3 className="h-3.5 w-3.5" /> Correct
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {liveSession.audits?.length > 0 && (
              <div className="mt-6 border-t border-slate-100 pt-4">
                <h4 className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-500">
                  Session Correction Audit Trail
                </h4>
                <div className="space-y-2">
                  {liveSession.audits.map((a: any) => (
                    <div key={a.id} className="rounded-lg border border-blue-100 bg-blue-50/50 px-3 py-2 text-xs text-slate-700">
                      <strong>{a.actorName}</strong> changed status from{' '}
                      <code>{a.previousStatus || 'NOT_MARKED'}</code> → <code>{a.newStatus}</code>: “{a.reason}”
                    </div>
                  ))}
                </div>
              </div>
            )}
          </Card>
        </div>
      ) : (
        <EmptyState
          title="Select or start a session to monitor live attendance"
          description="Start a new lecture above or click any session from the history below."
        />
      )}

      {/* Session History */}
      <Card className="p-5">
        <h3 className="mb-4 flex items-center gap-2 text-base font-bold text-slate-900">
          <History className="h-4 w-4 text-navy-700" /> Attendance Session History
        </h3>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 text-slate-500">
              <tr>
                <th className="py-2 pr-3 font-semibold">Code</th>
                <th className="py-2 pr-3 font-semibold">Subject</th>
                <th className="py-2 pr-3 font-semibold">Topic</th>
                <th className="py-2 pr-3 font-semibold">Date</th>
                <th className="py-2 pr-3 font-semibold">Present</th>
                <th className="py-2 pr-3 font-semibold">Status</th>
                <th className="py-2 text-right font-semibold">Open</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {sessions.map((s: any) => (
                <tr key={s.id} className={activeSessionId === s.id ? 'bg-navy-50/50' : ''}>
                  <td className="py-2.5 pr-3 font-semibold text-slate-800">{s.sessionCode}</td>
                  <td className="py-2.5 pr-3">{s.subject?.code}</td>
                  <td className="py-2.5 pr-3 text-slate-600">{s.lectureTopic}</td>
                  <td className="py-2.5 pr-3 text-slate-500 whitespace-nowrap">{formatDateTime(s.lectureDate)}</td>
                  <td className="py-2.5 pr-3 font-semibold">
                    {s.presentCount} / {s.totalEnrolled}
                  </td>
                  <td className="py-2.5 pr-3">
                    <StatusBadge status={s.status} />
                  </td>
                  <td className="py-2.5 text-right">
                    <Button size="sm" variant="outline" onClick={() => setActiveSessionId(s.id)}>
                      Inspect
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Mandatory-reason Correction Modal */}
      <Modal
        open={Boolean(correctionModal)}
        onClose={() => setCorrectionModal(null)}
        title="Correct Attendance Record"
        subtitle={
          correctionModal
            ? `${correctionModal.student.fullName} (${correctionModal.student.studentId}) — Logged in Audit Trail`
            : undefined
        }
      >
        {correctionModal && (
          <div className="space-y-4">
            <div>
              <Label>New Status</Label>
              <Select
                value={correctionModal.status}
                onChange={(e) =>
                  setCorrectionModal({
                    ...correctionModal,
                    status: e.target.value as 'PRESENT' | 'ABSENT',
                  })
                }
              >
                <option value="PRESENT">Present (Faculty Corrected)</option>
                <option value="ABSENT">Absent (Faculty Corrected)</option>
              </Select>
            </div>
            <div>
              <Label>Mandatory Reason *</Label>
              <Textarea
                rows={3}
                value={correctionReason}
                onChange={(e) => setCorrectionReason(e.target.value)}
                placeholder="Explain why attendance is being manually updated (min 5 chars)..."
              />
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setCorrectionModal(null)}>
                Cancel
              </Button>
              <Button
                disabled={correctionReason.trim().length < 5 || correctMutation.isPending}
                onClick={() => correctMutation.mutate()}
              >
                Save Correction
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
