import React from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  QrCode,
  FileCheck2,
  MessageSquareWarning,
  CalendarDays,
  Megaphone,
  Award,
  ClipboardList,
  Compass,
  AlertTriangle,
  ArrowRight,
} from 'lucide-react';
import { useRole } from '@/context/RoleContext';
import { api, extractErrorMessage } from '@/services/api';
import {
  CampusHeroBanner,
  ErrorState,
  LoadingState,
  StatCard,
  StatusBadge,
} from '@/components/shared/Common';
import { Card } from '@/components/ui/Primitives';
import { formatDate } from '@/utils/format';

export function StudentDashboard() {
  const { persona } = useRole();
  const studentId = persona?.profileId || 'stu-1';

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['student-dashboard', studentId],
    queryFn: async () => (await api.get(`/students/${studentId}/dashboard`)).data.data,
  });

  if (isLoading) return <LoadingState message="Loading student dashboard..." />;
  if (error || !data || !data.student || !data.attendance || !data.outpassSummary || !data.complaintSummary) {
    return <ErrorState message={extractErrorMessage(error, 'Received unexpected student dashboard data from server.')} onRetry={refetch} />;
  }

  const {
    student,
    dashboardContent,
    attendance,
  } = data;
  const outpassSummary = data.outpassSummary || { pending: 0, approved: 0, total: 0, latest: [] };
  const complaintSummary = data.complaintSummary || { open: 0, resolved: 0, total: 0, latest: [] };
  const attendanceSubjects = Array.isArray(attendance?.subjects) ? attendance.subjects : [];
  const upcomingEvents = Array.isArray(data.upcomingEvents) ? data.upcomingEvents : [];
  const announcements = Array.isArray(data.announcements) ? data.announcements : [];
  const upcomingExams = Array.isArray(data.upcomingExams) ? data.upcomingExams : [];

  return (
    <div className="space-y-6">
      <CampusHeroBanner
        imageUrl={dashboardContent?.heroImageUrl || '/images/campus-hero.jpg'}
        badge={`${student.studentId} · ${student.department?.code || 'CSE'} · Year ${student.year}`}
        title={`Welcome back, ${student.user?.fullName?.split(' ')[0] || 'Student'}`}
        subtitle={dashboardContent?.heroSubtitle || 'Everything on Campus, Connected in One Place.'}
        ticker={dashboardContent?.tickerMessage}
        rightSlot={
          <Link
            to="/student/attendance"
            className="inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2.5 text-sm font-bold text-navy-900 shadow-sm hover:bg-slate-100"
          >
            <QrCode className="h-4 w-4" /> Scan Attendance QR
          </Link>
        }
      />

      {attendance.hasShortage && (
        <div className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
          <div className="flex-1">
            <p className="font-semibold">Attendance Shortage Notice</p>
            <p className="text-xs text-amber-800">
              One or more subjects (or your overall attendance) are below the {attendance.thresholdPct || 75}% threshold. Check your subject-wise breakdown in Attendance.
            </p>
          </div>
          <Link to="/student/attendance" className="text-xs font-bold text-amber-900 underline">
            View details
          </Link>
        </div>
      )}

      {/* KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Overall Attendance"
          value={`${attendance.overallPercentage}%`}
          hint={`${attendance.totalPresent} / ${attendance.totalSessions} lectures attended`}
          icon={QrCode}
          tone={attendance.overallPercentage >= 75 ? 'emerald' : 'amber'}
        />
        <StatCard
          label="Pending Outpasses"
          value={outpassSummary.pending}
          hint={`${outpassSummary.approved} approved digital pass(es)`}
          icon={FileCheck2}
          tone="sky"
        />
        <StatCard
          label="Open Complaints"
          value={complaintSummary.open}
          hint={`${complaintSummary.resolved} resolved total`}
          icon={MessageSquareWarning}
          tone={complaintSummary.open > 0 ? 'amber' : 'emerald'}
        />
        <StatCard
          label="Upcoming Events"
          value={upcomingEvents.length}
          hint="Published campus activities"
          icon={CalendarDays}
          tone="navy"
        />
      </div>

      {/* Quick Access */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {[
          { to: '/student/attendance', label: 'Scan QR Attendance', desc: 'In-app camera check-in', icon: QrCode },
          { to: '/student/outpass', label: 'Request Outpass', desc: 'Submit & view QR pass', icon: FileCheck2 },
          { to: '/student/marks', label: 'View Marks', desc: 'Subject & exam scores', icon: Award },
          { to: '/student/services', label: 'Campus Guide & Map', desc: 'Directory & services', icon: Compass },
        ].map((q) => {
          const Icon = q.icon;
          return (
            <Link
              key={q.to}
              to={q.to}
              className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-card transition-all hover:border-navy-300 hover:shadow-elevated"
            >
              <div className="rounded-lg bg-navy-50 p-2.5 text-navy-800">
                <Icon className="h-5 w-5" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-bold text-slate-900">{q.label}</p>
                <p className="truncate text-xs text-slate-500">{q.desc}</p>
              </div>
              <ArrowRight className="h-4 w-4 text-slate-400" />
            </Link>
          );
        })}
      </div>

      {/* Main Grid */}
      <div className="grid gap-6 lg:grid-cols-3">
        {/* Subject-wise Attendance */}
        <Card className="p-5 lg:col-span-2">
          <div className="mb-4 flex items-center justify-between">
            <h3 className="text-base font-bold text-slate-900">Subject-wise Attendance</h3>
            <Link to="/student/attendance" className="text-xs font-semibold text-navy-700 hover:underline">
              Full history →
            </Link>
          </div>
          <div className="space-y-4">
            {attendanceSubjects.map((sub: any) => (
              <div key={sub.subjectId}>
                <div className="mb-1 flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-800">
                    {sub.code} — {sub.name}
                  </span>
                  <span className={sub.shortage ? 'font-bold text-rose-600' : 'font-semibold text-emerald-700'}>
                    {sub.percentage}% ({sub.present}/{sub.total})
                  </span>
                </div>
                <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                  <div
                    className={`h-full rounded-full ${sub.shortage ? 'bg-rose-500' : 'bg-emerald-600'}`}
                    style={{ width: `${Math.min(100, sub.percentage)}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </Card>

        {/* Latest Announcements */}
        <Card className="p-5">
          <div className="mb-4 flex items-center justify-between">
            <h3 className="flex items-center gap-2 text-base font-bold text-slate-900">
              <Megaphone className="h-4 w-4 text-navy-700" /> Latest Announcements
            </h3>
            <Link to="/student/announcements" className="text-xs font-semibold text-navy-700 hover:underline">
              All
            </Link>
          </div>
          <div className="space-y-3">
            {announcements.slice(0, 4).map((a: any) => (
              <div
                key={a.id}
                className={`rounded-xl border p-3 ${
                  a.priority === 'URGENT' ? 'border-rose-200 bg-rose-50/70' : 'border-slate-100 bg-slate-50/60'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <StatusBadge status={a.priority} />
                  <span className="text-[11px] text-slate-400">{formatDate(a.publishedAt)}</span>
                </div>
                <p className="mt-1.5 text-xs font-bold text-slate-900">{a.title}</p>
                <p className="mt-0.5 line-clamp-2 text-[11px] text-slate-600">{a.description}</p>
              </div>
            ))}
          </div>
        </Card>
      </div>

      {/* Upcoming Events & Exams */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="p-5">
          <div className="mb-4 flex items-center justify-between">
            <h3 className="flex items-center gap-2 text-base font-bold text-slate-900">
              <CalendarDays className="h-4 w-4 text-navy-700" /> Upcoming Events
            </h3>
            <Link to="/student/events" className="text-xs font-semibold text-navy-700 hover:underline">
              Browse all →
            </Link>
          </div>
          <div className="space-y-3">
            {upcomingEvents.slice(0, 3).map((e: any) => (
              <div key={e.id} className="flex items-start justify-between gap-3 rounded-xl border border-slate-100 p-3">
                <div>
                  <p className="text-sm font-bold text-slate-900">{e.title}</p>
                  <p className="mt-0.5 text-xs text-slate-500">
                    {formatDate(e.eventDate)} · {e.startTime}–{e.endTime} · {e.venue}
                  </p>
                </div>
                {e.isRegistered ? <StatusBadge status="REGISTERED" /> : <span className="text-[11px] font-semibold text-navy-700">{e.category}</span>}
              </div>
            ))}
          </div>
        </Card>

        <Card className="p-5">
          <div className="mb-4 flex items-center justify-between">
            <h3 className="flex items-center gap-2 text-base font-bold text-slate-900">
              <ClipboardList className="h-4 w-4 text-navy-700" /> Upcoming Exams
            </h3>
            <Link to="/student/exams" className="text-xs font-semibold text-navy-700 hover:underline">
              Timetable →
            </Link>
          </div>
          <div className="space-y-3">
            {upcomingExams.map((ex: any) => (
              <div key={ex.id} className="flex items-center justify-between gap-3 rounded-xl border border-slate-100 p-3">
                <div>
                  <p className="text-sm font-bold text-slate-900">
                    {ex.subject?.code} — {ex.subject?.name}
                  </p>
                  <p className="mt-0.5 text-xs text-slate-500">
                    {ex.startTime}–{ex.endTime} · {ex.venue}
                  </p>
                </div>
                <span className="rounded-lg bg-navy-50 px-2.5 py-1 text-xs font-bold text-navy-900">
                  {formatDate(ex.examDate)}
                </span>
              </div>
            ))}
          </div>
        </Card>
      </div>
    </div>
  );
}
