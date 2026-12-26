import React, { useState } from 'react';
import { Link, Navigate, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  LayoutDashboard,
  MessageSquareWarning,
  FileCheck2,
  Megaphone,
  CalendarDays,
  Compass,
  QrCode,
  Award,
  ClipboardList,
  UserCircle2,
  Menu,
  X,
  LogOut,
  Users,
  KeyRound,
  ShieldCheck,
  Shield,
  History,
  Database,
  Bell,
  Building2,
  Image as ImageIcon,
  GraduationCap,
  ChevronDown,
  ChevronRight,
  Settings2,
  BarChart3,
  BookOpen,
  Layers,
  LifeBuoy,
  PackageSearch,
  AlertOctagon,
} from 'lucide-react';
import { useRole } from '@/context/RoleContext';
import { api } from '@/services/api';
import { NotificationBell } from '@/components/shared/NotificationBell';
import { ErrorBoundary } from '@/components/shared/ErrorBoundary';
import { HealthInfo, UserRole } from '@/types';
import { cn } from '@/utils/cn';
import { getInitials } from '@/utils/format';

interface NavItem {
  label: string;
  to: string;
  icon: React.ComponentType<{ className?: string }>;
}

interface NavGroup {
  group: string;
  items: NavItem[];
}

const ADMIN_NAV_GROUPS: NavGroup[] = [
  {
    group: 'Dashboard',
    items: [
      { label: 'Overview', to: '/admin', icon: LayoutDashboard },
      { label: 'Reports & Exports', to: '/admin/reports', icon: BarChart3 },
    ],
  },
  {
    group: 'User Management',
    items: [
      { label: 'User Accounts & Passwords', to: '/admin/users', icon: KeyRound },
      { label: 'Students', to: '/admin/students', icon: GraduationCap },
      { label: 'Teachers', to: '/admin/teachers', icon: Users },
      { label: 'Wardens', to: '/admin/wardens', icon: ShieldCheck },
      { label: 'Security Guards', to: '/admin/guards', icon: Shield },
    ],
  },
  {
    group: 'Academic Management',
    items: [
      { label: 'Departments & Classes', to: '/admin/departments', icon: Building2 },
      { label: 'Subjects & Assignments', to: '/admin/subjects', icon: BookOpen },
    ],
  },
  {
    group: 'Attendance',
    items: [
      { label: 'Attendance Overview', to: '/admin/attendance?tab=overview', icon: QrCode },
      { label: 'Attendance Records', to: '/admin/attendance?tab=records', icon: ClipboardList },
      { label: 'Attendance Reports', to: '/admin/attendance?tab=reports', icon: BarChart3 },
      { label: 'Corrections & Audit', to: '/admin/attendance?tab=audit', icon: History },
    ],
  },
  {
    group: 'Outpass Management',
    items: [
      { label: 'Outpass Requests', to: '/admin/outpasses', icon: FileCheck2 },
      { label: 'Outpass Monitoring', to: '/admin/outpass-monitoring', icon: BarChart3 },
      { label: 'Gate Verifications', to: '/admin/verifications', icon: Shield },
    ],
  },
  {
    group: 'Campus Operations',
    items: [
      { label: 'Complaints', to: '/admin/complaints', icon: MessageSquareWarning },
      { label: 'Announcements', to: '/admin/announcements', icon: Megaphone },
      { label: 'Events', to: '/admin/events', icon: CalendarDays },
      { label: 'Lost & Found', to: '/admin/lost-found', icon: PackageSearch },
    ],
  },
  {
    group: 'Academic Records',
    items: [
      { label: 'Marks Management', to: '/admin/marks', icon: Award },
      { label: 'Exam Schedules', to: '/admin/exams', icon: ClipboardList },
    ],
  },
  {
    group: 'Campus Information',
    items: [
      { label: 'Campus Guide', to: '/admin/campus', icon: Compass },
      { label: 'Campus Services', to: '/admin/services', icon: LifeBuoy },
      { label: 'Department Directory', to: '/admin/directory', icon: Building2 },
      { label: 'Emergency Contacts', to: '/admin/emergency', icon: AlertOctagon },
      { label: 'Content & Banners', to: '/admin/content', icon: ImageIcon },
    ],
  },
  {
    group: 'System Administration',
    items: [
      { label: 'Activity Logs', to: '/admin/activity-logs', icon: History },
      { label: 'System Settings', to: '/admin/settings', icon: Settings2 },
      { label: 'Admin Profile', to: '/admin/profile', icon: UserCircle2 },
    ],
  },
];

const ROLE_NAV: Record<UserRole, NavItem[]> = {
  STUDENT: [
    { label: 'Dashboard', to: '/student', icon: LayoutDashboard },
    { label: 'Complaints', to: '/student/complaints', icon: MessageSquareWarning },
    { label: 'Outpass', to: '/student/outpass', icon: FileCheck2 },
    { label: 'Announcements', to: '/student/announcements', icon: Megaphone },
    { label: 'Events', to: '/student/events', icon: CalendarDays },
    { label: 'Campus Services', to: '/student/services', icon: Compass },
    { label: 'Attendance', to: '/student/attendance', icon: QrCode },
    { label: 'Marks', to: '/student/marks', icon: Award },
    { label: 'Exam Schedules', to: '/student/exams', icon: ClipboardList },
    { label: 'Student Profile', to: '/student/profile', icon: UserCircle2 },
  ],
  TEACHER: [
    { label: 'Dashboard', to: '/teacher', icon: LayoutDashboard },
    { label: 'Attendance', to: '/teacher/attendance', icon: QrCode },
    { label: 'Updates', to: '/teacher/updates', icon: Megaphone },
    { label: 'Events', to: '/teacher/events', icon: CalendarDays },
    { label: 'Marks Updation', to: '/teacher/marks', icon: Award },
    { label: 'Teacher Profile', to: '/teacher/profile', icon: UserCircle2 },
  ],
  ADMIN: [
    { label: 'Dashboard', to: '/admin', icon: LayoutDashboard },
    { label: 'Records & Structure', to: '/admin/records', icon: Users },
    { label: 'Users & Credentials', to: '/admin/users', icon: KeyRound },
    { label: 'Attendance Reports', to: '/admin/attendance', icon: QrCode },
    { label: 'Outpass Oversight', to: '/admin/outpasses', icon: FileCheck2 },
    { label: 'Gate Verifications', to: '/admin/verifications', icon: Shield },
    { label: 'Complaints', to: '/admin/complaints', icon: MessageSquareWarning },
    { label: 'Events', to: '/admin/events', icon: CalendarDays },
    { label: 'Announcements', to: '/admin/announcements', icon: Megaphone },
    { label: 'Exam Schedules', to: '/admin/exams', icon: ClipboardList },
    { label: 'Campus Guide & Dir', to: '/admin/campus', icon: Building2 },
    { label: 'Dashboard Content', to: '/admin/content', icon: ImageIcon },
  ],
  WARDEN: [
    { label: 'Dashboard', to: '/warden', icon: LayoutDashboard },
    { label: 'Outpass Requests', to: '/warden/outpasses', icon: FileCheck2 },
    { label: 'Live Monitoring', to: '/warden/monitoring', icon: BarChart3 },
    { label: 'Outpass Lookup', to: '/warden/verify', icon: ShieldCheck },
    { label: 'Hostel Complaints', to: '/warden/complaints', icon: MessageSquareWarning },
    { label: 'Warden Profile', to: '/warden/profile', icon: UserCircle2 },
  ],
  SECURITY_GUARD: [
    { label: 'Dashboard', to: '/security-guard', icon: LayoutDashboard },
    { label: 'Scan Outpass QR', to: '/security-guard/scan', icon: QrCode },
    { label: 'Verification History', to: '/security-guard/history', icon: History },
    { label: 'Outpass Details', to: '/security-guard/outpasses', icon: FileCheck2 },
    { label: 'Security Guard Profile', to: '/security-guard/profile', icon: UserCircle2 },
  ],
};

const ROLE_LABELS: Record<UserRole, { label: string; color: string }> = {
  STUDENT: { label: 'Student', color: 'bg-sky-100 text-sky-800 border-sky-200' },
  TEACHER: { label: 'Teacher', color: 'bg-indigo-100 text-indigo-800 border-indigo-200' },
  ADMIN: { label: 'Admin', color: 'bg-navy-100 text-navy-900 border-navy-200' },
  WARDEN: { label: 'Warden', color: 'bg-emerald-100 text-emerald-800 border-emerald-200' },
  SECURITY_GUARD: { label: 'Security Guard', color: 'bg-amber-100 text-amber-800 border-amber-200' },
};

export function DashboardLayout() {
  const { role, persona, logout } = useRole();
  const navigate = useNavigate();
  const location = useLocation();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({
    Dashboard: true,
    'User Management': true,
    'Academic Management': false,
    Attendance: true,
    'Outpass Management': true,
    'Campus Operations': false,
    'Academic Records': false,
    'Campus Information': false,
    'System Administration': false,
  });

  const healthQuery = useQuery({
    queryKey: ['system-health'],
    queryFn: async () => (await api.get('/health')).data.data as HealthInfo,
    staleTime: 60_000,
    retry: 1,
  });

  if (!role || !persona) {
    return <Navigate to="/login" replace />;
  }

  const navItems = ROLE_NAV[role] || [];
  const roleBadge = ROLE_LABELS[role] || { label: String(role), color: 'bg-slate-100 text-slate-800 border-slate-200' };
  const isFallbackMode = healthQuery.data?.dataMode === 'demo-fallback';

  const handleLogout = async () => {
    await logout();
    navigate('/login', { replace: true });
  };

  const renderNav = (onClick?: () => void) => {
    if (role === 'ADMIN') {
      return (
        <nav className="flex-1 space-y-2 overflow-y-auto px-3 py-3">
          {ADMIN_NAV_GROUPS.map((grp) => {
            const expanded = openGroups[grp.group] ?? true;
            return (
              <div key={grp.group}>
                <button
                  type="button"
                  onClick={() => setOpenGroups((p) => ({ ...p, [grp.group]: !expanded }))}
                  className="mb-1 flex w-full items-center justify-between px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400 hover:text-slate-700"
                >
                  <span>{grp.group}</span>
                  {expanded ? <ChevronDown className="h-3 w-3" /> : <ChevronRight className="h-3 w-3" />}
                </button>
                {expanded && (
                  <div className="space-y-0.5">
                    {grp.items.map((item) => {
                      const Icon = item.icon;
                      const [targetPath, targetQuery] = item.to.split('?');
                      const activeMatch = targetQuery
                        ? location.pathname === targetPath &&
                          (location.search === `?${targetQuery}` ||
                            (!location.search && targetQuery === 'tab=overview'))
                        : targetPath === '/admin'
                        ? location.pathname === '/admin'
                        : location.pathname === targetPath ||
                          location.pathname.startsWith(`${targetPath}/`);
                      return (
                        <NavLink
                          key={item.to}
                          to={item.to}
                          end={item.to === '/admin'}
                          onClick={onClick}
                          className={() =>
                            cn(
                              'flex items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-medium transition-colors',
                              activeMatch
                                ? 'bg-navy-900 text-white shadow-sm'
                                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                            )
                          }
                        >
                          <Icon className="h-4 w-4 shrink-0" />
                          <span className="truncate">{item.label}</span>
                        </NavLink>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </nav>
      );
    }

    return (
      <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
        {navItems.map((item) => {
          const Icon = item.icon;
          const isRoot = item.to === `/${role === 'SECURITY_GUARD' ? 'security-guard' : role.toLowerCase()}`;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={isRoot}
              onClick={onClick}
              className={({ isActive }) =>
                cn(
                  'flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-colors',
                  isActive
                    ? 'bg-navy-900 text-white shadow-sm'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                )
              }
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span className="truncate">{item.label}</span>
            </NavLink>
          );
        })}
      </nav>
    );
  };

  return (
    <div className="flex min-h-screen bg-slate-50">
      {/* Desktop Sidebar */}
      <aside className="hidden w-64 shrink-0 flex-col border-r border-slate-200 bg-white lg:flex">
        <div className="flex h-16 items-center gap-2.5 border-b border-slate-100 px-5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-navy-900 text-white shadow-sm">
            <GraduationCap className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <p className="truncate text-base font-extrabold tracking-tight text-navy-900">
              Campus<span className="text-sky-600">360</span>
            </p>
            <p className="truncate text-[10px] font-medium text-slate-400">Smart Campus Platform</p>
          </div>
        </div>

        {renderNav()}

        <div className="border-t border-slate-100 p-3">
          <button
            onClick={handleLogout}
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700 transition-colors hover:bg-rose-100"
          >
            <LogOut className="h-3.5 w-3.5" />
            Logout
          </button>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div className="fixed inset-0 bg-slate-950/50" onClick={() => setDrawerOpen(false)} />
          <aside className="fixed inset-y-0 left-0 flex w-72 flex-col bg-white shadow-elevated">
            <div className="flex h-16 items-center justify-between border-b border-slate-100 px-5">
              <div className="flex items-center gap-2.5">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-navy-900 text-white">
                  <GraduationCap className="h-4 w-4" />
                </div>
                <span className="text-base font-extrabold text-navy-900">
                  Campus<span className="text-sky-600">360</span>
                </span>
              </div>
              <button
                onClick={() => setDrawerOpen(false)}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            {renderNav(() => setDrawerOpen(false))}
            <div className="border-t border-slate-100 p-3">
              <button
                onClick={() => {
                  setDrawerOpen(false);
                  void handleLogout();
                }}
                className="flex w-full items-center justify-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700"
              >
                <LogOut className="h-3.5 w-3.5" />
                Logout
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Topbar */}
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-4 border-b border-slate-200 bg-white/95 px-4 backdrop-blur sm:px-6">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setDrawerOpen(true)}
              className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 lg:hidden"
              aria-label="Open navigation"
            >
              <Menu className="h-5 w-5" />
            </button>
            <span
              className={cn(
                'inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold',
                roleBadge.color
              )}
            >
              {roleBadge.label} Portal
            </span>
          </div>

          <div className="flex items-center gap-3">
            <NotificationBell />

            <button
              onClick={handleLogout}
              className="hidden items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-rose-50 hover:text-rose-700 hover:border-rose-200 sm:inline-flex"
            >
              <LogOut className="h-3.5 w-3.5" />
              Logout
            </button>

            <div className="flex items-center gap-2.5 border-l border-slate-200 pl-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-full bg-navy-900 text-xs font-bold text-white">
                {persona.avatarUrl ? (
                  <img src={persona.avatarUrl} alt={persona.displayName} className="h-full w-full object-cover" />
                ) : (
                  getInitials(persona.displayName)
                )}
              </div>
              <div className="hidden text-left md:block">
                <p className="text-xs font-bold leading-tight text-slate-900">{persona.displayName}</p>
                <p className="text-[11px] leading-tight text-slate-500">{persona.subtitle}</p>
              </div>
            </div>
          </div>
        </header>

        {/* Transparent Configuration Status Banner (when PostgreSQL is not yet configured) */}
        {isFallbackMode && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-amber-200 bg-amber-50 px-4 py-2 text-xs text-amber-900 sm:px-6">
            <div className="flex items-center gap-2">
              <Database className="h-3.5 w-3.5 shrink-0 text-amber-700" />
              <span>
                <strong>Demo Preview Mode:</strong> PostgreSQL (<code>DATABASE_URL</code>) is not configured yet. API mutations persist in memory for this session. See <code>config/credentials-guide.md</code> to connect Supabase/PostgreSQL.
              </span>
            </div>
          </div>
        )}

        <main className="mx-auto w-full max-w-[1400px] flex-1 p-4 sm:p-6">
          <ErrorBoundary scope="Portal">
            <Outlet />
          </ErrorBoundary>
        </main>
      </div>
    </div>
  );
}
