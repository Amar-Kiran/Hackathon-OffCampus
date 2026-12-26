import React from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  Users,
  BookOpenCheck,
  QrCode,
  MessageSquareWarning,
  FileCheck2,
  CalendarDays,
  Image as ImageIcon,
  AlertTriangle,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  PieChart,
  Pie,
  Cell,
  CartesianGrid,
} from 'recharts';
import { api, extractErrorMessage } from '@/services/api';
import { CampusHeroBanner, ErrorState, LoadingState, StatCard, StatusBadge } from '@/components/shared/Common';
import { Card } from '@/components/ui/Primitives';
import { formatDate, humanizeEnum } from '@/utils/format';

const PIE_COLORS = ['#0f2557', '#0284c7', '#f59e0b'];

export function AdminDashboard() {
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['admin-overview'],
    queryFn: async () => (await api.get('/admin/overview')).data.data,
  });

  if (isLoading) return <LoadingState message="Loading administration overview..." />;
  if (error || !data || !data.stats) {
    return <ErrorState message={extractErrorMessage(error, 'Received unexpected admin overview data from server.')} onRetry={refetch} />;
  }

  const { stats, dashboardContent } = data;
  const attendanceBreakdown = Array.isArray(data.attendanceBreakdown) ? data.attendanceBreakdown : [];
  const complaintsByCategory = Array.isArray(data.complaintsByCategory) ? data.complaintsByCategory : [];
  const recentAnnouncements = Array.isArray(data.recentAnnouncements) ? data.recentAnnouncements : [];
  const lowAttendanceStudents = Array.isArray(data.lowAttendanceStudents) ? data.lowAttendanceStudents : [];

  return (
    <div className="space-y-6">
      <CampusHeroBanner
        imageUrl={dashboardContent?.heroImageUrl || '/images/campus-hero.jpg'}
        badge="Administrator Control Center"
        title={dashboardContent?.campusName || 'Campus360 Institute of Technology'}
        subtitle="Oversee students, faculty, smart attendance audits, complaints, outpasses, events, and portal banners."
        ticker={dashboardContent?.tickerMessage}
        rightSlot={
          <Link
            to="/admin/content"
            className="inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2.5 text-sm font-bold text-navy-900 shadow-sm hover:bg-slate-100"
          >
            <ImageIcon className="h-4 w-4" /> Edit Dashboard Banner
          </Link>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        <StatCard label="Students" value={stats.totalStudents} icon={Users} tone="navy" />
        <StatCard label="Teachers" value={stats.totalTeachers} icon={BookOpenCheck} tone="sky" />
        <StatCard label="Attendance" value={`${stats.overallAttendancePct}%`} icon={QrCode} tone="emerald" />
        <StatCard label="Open Complaints" value={stats.pendingComplaints} icon={MessageSquareWarning} tone="amber" />
        <StatCard label="Pending Outpasses" value={stats.pendingOutpasses} icon={FileCheck2} tone="rose" />
        <StatCard label="Upcoming Events" value={stats.upcomingEvents} icon={CalendarDays} tone="navy" />
      </div>

      {/* Charts Row */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="p-5">
          <h3 className="text-base font-bold text-slate-900">Attendance Verification Sources</h3>
          <p className="mb-4 text-xs text-slate-500">Breakdown of Regular QR, Individual QR, and Faculty Corrections</p>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={attendanceBreakdown} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={85} label>
                  {attendanceBreakdown.map((_: any, idx: number) => (
                    <Cell key={idx} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-2 flex flex-wrap justify-center gap-4 text-xs text-slate-600">
            {attendanceBreakdown.map((item: any, idx: number) => (
              <span key={item.name} className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: PIE_COLORS[idx % PIE_COLORS.length] }} />
                {item.name}: <strong>{item.value}</strong>
              </span>
            ))}
          </div>
        </Card>

        <Card className="p-5">
          <h3 className="text-base font-bold text-slate-900">Complaints by Category</h3>
          <p className="mb-4 text-xs text-slate-500">Current campus issue distribution across departments</p>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={complaintsByCategory.map((c: any) => ({ ...c, label: humanizeEnum(c.category) }))}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="count" fill="#0f2557" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
      </div>

      {/* Bottom Row */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="p-5">
          <div className="mb-4 flex items-center justify-between">
            <h3 className="flex items-center gap-2 text-base font-bold text-slate-900">
              <AlertTriangle className="h-4 w-4 text-amber-600" /> Low Attendance Alerts (&lt;75%)
            </h3>
            <Link to="/admin/attendance" className="text-xs font-semibold text-navy-700 hover:underline">
              Full reports →
            </Link>
          </div>
          {lowAttendanceStudents.length === 0 ? (
            <p className="py-6 text-center text-xs text-slate-500">No students are currently below 75% overall attendance.</p>
          ) : (
            <div className="space-y-2.5">
              {lowAttendanceStudents.map((s: any) => (
                <div key={s.studentProfileId} className="flex items-center justify-between rounded-xl border border-amber-200 bg-amber-50/50 px-4 py-2.5">
                  <div>
                    <p className="text-sm font-bold text-slate-900">{s.fullName}</p>
                    <p className="text-xs text-slate-500">{s.studentId}</p>
                  </div>
                  <span className="rounded-full bg-rose-100 px-3 py-1 text-xs font-bold text-rose-700">
                    {s.overallPercentage}%
                  </span>
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card className="p-5">
          <div className="mb-4 flex items-center justify-between">
            <h3 className="text-base font-bold text-slate-900">Recent Announcements</h3>
            <Link to="/admin/announcements" className="text-xs font-semibold text-navy-700 hover:underline">
              Manage →
            </Link>
          </div>
          <div className="space-y-2.5">
            {recentAnnouncements.map((a: any) => (
              <div key={a.id} className="flex items-start justify-between gap-3 rounded-xl border border-slate-100 bg-slate-50/60 p-3">
                <div>
                  <p className="text-xs font-bold text-slate-900">{a.title}</p>
                  <p className="text-[11px] text-slate-500">{a.issuingBody} · {formatDate(a.publishedAt)}</p>
                </div>
                <StatusBadge status={a.priority} />
              </div>
            ))}
          </div>
        </Card>
      </div>
    </div>
  );
}
