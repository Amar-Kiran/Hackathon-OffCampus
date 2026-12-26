import React from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { BookOpen, QrCode, Award, Megaphone, CalendarDays, ArrowRight, Radio } from 'lucide-react';
import { useRole } from '@/context/RoleContext';
import { api, extractErrorMessage } from '@/services/api';
import { CampusHeroBanner, ErrorState, LoadingState, StatCard, StatusBadge } from '@/components/shared/Common';
import { Card } from '@/components/ui/Primitives';
import { formatDate } from '@/utils/format';

export function TeacherDashboard() {
  const { persona } = useRole();
  const teacherId = persona?.profileId || 'tch-1';

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['teacher-dashboard', teacherId],
    queryFn: async () => (await api.get(`/teachers/${teacherId}/dashboard`)).data.data,
  });

  if (isLoading) return <LoadingState message="Loading faculty dashboard..." />;
  if (error || !data || !data.teacher || !data.stats) {
    return <ErrorState message={extractErrorMessage(error, 'Received unexpected faculty dashboard data from server.')} onRetry={refetch} />;
  }

  const { teacher, dashboardContent, stats } = data;
  const assignments = Array.isArray(teacher.assignments) ? teacher.assignments : [];
  const recentSessions = Array.isArray(data.recentSessions) ? data.recentSessions : [];
  const announcements = Array.isArray(data.announcements) ? data.announcements : [];
  const events = Array.isArray(data.events) ? data.events : [];

  return (
    <div className="space-y-6">
      <CampusHeroBanner
        imageUrl={dashboardContent?.heroImageUrl || '/images/campus-hero.jpg'}
        badge={`${teacher.employeeId} · ${teacher.designation}`}
        title={`Welcome, ${teacher.user?.fullName || 'Faculty'}`}
        subtitle="Manage live QR attendance sessions, student-bound exception QRs, and subject marks."
        ticker={dashboardContent?.tickerMessage}
        rightSlot={
          <Link
            to="/teacher/attendance"
            className="inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2.5 text-sm font-bold text-navy-900 shadow-sm hover:bg-slate-100"
          >
            <QrCode className="h-4 w-4" /> Start Attendance QR
          </Link>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Assigned Subjects" value={stats.assignedSubjects} hint="Active this semester" icon={BookOpen} tone="navy" />
        <StatCard label="Live Active Sessions" value={stats.activeSessions} hint="Accepting QR check-ins" icon={Radio} tone={stats.activeSessions > 0 ? 'emerald' : 'sky'} />
        <StatCard label="Total Sessions" value={stats.totalSessions} hint="Recorded lectures" icon={QrCode} tone="sky" />
        <StatCard label="Marks Entries" value={stats.marksEntries} hint="Records updated by you" icon={Award} tone="emerald" />
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="p-5 lg:col-span-2">
          <div className="mb-4 flex items-center justify-between">
            <h3 className="text-base font-bold text-slate-900">Assigned Classes & Subjects</h3>
            <Link to="/teacher/marks" className="text-xs font-semibold text-navy-700 hover:underline">
              Update Marks →
            </Link>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            {assignments.map((a: any) => (
              <div key={a.id} className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
                <span className="rounded-md bg-navy-900 px-2 py-0.5 text-[11px] font-bold text-white">
                  {a.subject?.code}
                </span>
                <p className="mt-2 text-sm font-bold text-slate-900">{a.subject?.name}</p>
                <p className="mt-0.5 text-xs text-slate-500">
                  {a.section?.class?.name} · Section {a.section?.name} · Room {a.section?.room}
                </p>
                <div className="mt-3 flex gap-2">
                  <Link to="/teacher/attendance" className="text-xs font-semibold text-navy-700 hover:underline">
                    Attendance
                  </Link>
                  <span className="text-slate-300">•</span>
                  <Link to="/teacher/marks" className="text-xs font-semibold text-sky-700 hover:underline">
                    Marks
                  </Link>
                </div>
              </div>
            ))}
          </div>

          <div className="mt-6">
            <div className="mb-3 flex items-center justify-between">
              <h4 className="text-sm font-bold text-slate-900">Recent Attendance Sessions</h4>
              <Link to="/teacher/attendance" className="inline-flex items-center gap-1 text-xs font-semibold text-navy-700 hover:underline">
                Manage <ArrowRight className="h-3 w-3" />
              </Link>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 text-slate-500">
                  <tr>
                    <th className="py-2 pr-3 font-semibold">Session</th>
                    <th className="py-2 pr-3 font-semibold">Subject</th>
                    <th className="py-2 pr-3 font-semibold">Date</th>
                    <th className="py-2 pr-3 font-semibold">Present</th>
                    <th className="py-2 font-semibold">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {recentSessions.map((s: any) => (
                    <tr key={s.id}>
                      <td className="py-2.5 pr-3 font-semibold text-slate-800">{s.sessionCode}</td>
                      <td className="py-2.5 pr-3 text-slate-600">{s.subject?.code}</td>
                      <td className="py-2.5 pr-3 text-slate-500">{formatDate(s.lectureDate)}</td>
                      <td className="py-2.5 pr-3 font-semibold text-slate-800">
                        {s.presentCount} / {s.totalEnrolled}
                      </td>
                      <td className="py-2.5">
                        <StatusBadge status={s.status} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </Card>

        <div className="space-y-6">
          <Card className="p-5">
            <h3 className="mb-3 flex items-center gap-2 text-base font-bold text-slate-900">
              <Megaphone className="h-4 w-4 text-navy-700" /> Campus Updates
            </h3>
            <div className="space-y-3">
              {announcements.slice(0, 4).map((a: any) => (
                <div key={a.id} className="rounded-xl border border-slate-100 bg-slate-50/70 p-3">
                  <div className="flex items-center justify-between gap-2">
                    <StatusBadge status={a.priority} />
                    <span className="text-[11px] text-slate-400">{formatDate(a.publishedAt)}</span>
                  </div>
                  <p className="mt-1.5 text-xs font-bold text-slate-900">{a.title}</p>
                </div>
              ))}
            </div>
          </Card>

          <Card className="p-5">
            <h3 className="mb-3 flex items-center gap-2 text-base font-bold text-slate-900">
              <CalendarDays className="h-4 w-4 text-navy-700" /> Upcoming Events
            </h3>
            <div className="space-y-2.5">
              {events.slice(0, 3).map((e: any) => (
                <div key={e.id} className="rounded-lg border border-slate-100 p-2.5">
                  <p className="text-xs font-bold text-slate-900">{e.title}</p>
                  <p className="text-[11px] text-slate-500">
                    {formatDate(e.eventDate)} · {e.venue}
                  </p>
                </div>
              ))}
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}
