import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Loader2 } from 'lucide-react';
import { getDashboardPathForRole, RoleProvider, useRole } from '@/context/RoleContext';
import { ToastProvider } from '@/components/shared/Toast';
import { ErrorBoundary } from '@/components/shared/ErrorBoundary';
import { DashboardLayout } from '@/layouts/DashboardLayout';
import { LoginPage } from '@/pages/LoginPage';
import { StudentDashboard } from '@/modules/student/StudentDashboard';
import { TeacherDashboard } from '@/modules/teacher/TeacherDashboard';
import { AdminDashboard } from '@/modules/admin/AdminDashboard';
import { AdminUsersPage } from '@/modules/admin/AdminUsersPage';
import { AdminStudentsPage, AdminTeachersPage, AdminWardensPage, AdminGuardsPage } from '@/modules/admin/AdminPeoplePages';
import { AdminDepartmentsPage, AdminClassesPage, AdminSubjectsPage, AdminMarksPage } from '@/modules/admin/AdminAcademicsPages';
import { AdminReportsPage, AdminActivityLogsPage, AdminSettingsPage, AdminProfilePage } from '@/modules/admin/AdminSystemPages';
import { WardenDashboard } from '@/modules/warden/WardenDashboard';
import { StudentAttendancePage } from '@/modules/attendance/StudentAttendancePage';
import { TeacherAttendancePage } from '@/modules/attendance/TeacherAttendancePage';
import { AdminAttendancePage } from '@/modules/attendance/AdminAttendancePage';
import { OutpassPage, WardenVerifyOutpassPage } from '@/modules/outpass/OutpassPage';
import { OutpassMonitoringPage } from '@/modules/outpass/OutpassMonitoringPage';
import { ComplaintsPage } from '@/modules/complaints/ComplaintsPage';
import { EventsPage } from '@/modules/events/EventsPage';
import { AnnouncementsPage } from '@/modules/announcements/AnnouncementsPage';
import { StudentMarksPage, TeacherMarksPage } from '@/modules/marks/MarksPage';
import { ExamSchedulesPage } from '@/modules/exams/ExamSchedulesPage';
import { CampusServicesPage } from '@/modules/campus-services/CampusServicesPage';
import { StudentProfilePage, TeacherProfilePage, WardenProfilePage } from '@/modules/profiles/ProfilesPage';
import { AdminRecordsPage } from '@/modules/admin/AdminRecordsPage';
import { AdminContentPage } from '@/modules/admin/AdminContentPage';
import { SecurityGuardDashboard } from '@/modules/security-guard/SecurityGuardDashboard';
import { SecurityGuardScanPage } from '@/modules/security-guard/SecurityGuardScanPage';
import { OutpassVerificationHistoryPage } from '@/modules/security-guard/SecurityGuardHistoryPage';
import { SecurityGuardOutpassesPage } from '@/modules/security-guard/SecurityGuardOutpassesPage';
import { SecurityGuardProfilePage } from '@/modules/security-guard/SecurityGuardProfilePage';
import { UserRole } from '@/types';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      refetchOnWindowFocus: false,
      retry: 1,
    },
  },
});

function FullPageLoader() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-slate-50 text-slate-500">
      <Loader2 className="h-8 w-8 animate-spin text-navy-900" />
      <p className="mt-3 text-sm font-medium">Checking session...</p>
    </div>
  );
}

function LoginEntry() {
  const { isAuthenticated, isLoading, role } = useRole();
  if (isLoading) return <FullPageLoader />;
  if (isAuthenticated && role) return <Navigate to={getDashboardPathForRole(role)} replace />;
  return <LoginPage />;
}

/**
 * AUTHENTICATED & ROLE-PROTECTED ROUTE WRAPPER
 * Redirects unauthenticated visitors to /login and prevents cross-role portal access.
 */
function ProtectedPortal({ expectedRole }: { expectedRole: UserRole }) {
  const { isAuthenticated, isLoading, role } = useRole();
  if (isLoading) return <FullPageLoader />;
  if (!isAuthenticated || !role) return <Navigate to="/login" replace />;
  if (role !== expectedRole) return <Navigate to={getDashboardPathForRole(role)} replace />;
  return <DashboardLayout />;
}

export default function App() {
  return (
    <ErrorBoundary scope="Application">
      <QueryClientProvider client={queryClient}>
        <RoleProvider>
          <ToastProvider>
            <BrowserRouter>
            <Routes>
              {/* Login is the mandatory application entry point */}
              <Route path="/" element={<LoginEntry />} />
              <Route path="/login" element={<LoginEntry />} />

              {/* STUDENT PORTAL */}
              <Route path="/student" element={<ProtectedPortal expectedRole="STUDENT" />}>
                <Route index element={<StudentDashboard />} />
                <Route path="complaints" element={<ComplaintsPage mode="student" />} />
                <Route path="outpass" element={<OutpassPage mode="student" />} />
                <Route path="announcements" element={<AnnouncementsPage role="STUDENT" />} />
                <Route path="events" element={<EventsPage mode="student" />} />
                <Route path="services" element={<CampusServicesPage />} />
                <Route path="attendance" element={<StudentAttendancePage />} />
                <Route path="marks" element={<StudentMarksPage />} />
                <Route path="exams" element={<ExamSchedulesPage />} />
                <Route path="profile" element={<StudentProfilePage />} />
              </Route>

              {/* TEACHER PORTAL */}
              <Route path="/teacher" element={<ProtectedPortal expectedRole="TEACHER" />}>
                <Route index element={<TeacherDashboard />} />
                <Route path="attendance" element={<TeacherAttendancePage />} />
                <Route path="updates" element={<AnnouncementsPage role="TEACHER" canCreate />} />
                <Route path="events" element={<EventsPage mode="teacher" />} />
                <Route path="marks" element={<TeacherMarksPage />} />
                <Route path="profile" element={<TeacherProfilePage />} />
              </Route>

              {/* ADMIN PORTAL (Complete Super Admin Control) */}
              <Route path="/admin" element={<ProtectedPortal expectedRole="ADMIN" />}>
                <Route index element={<AdminDashboard />} />
                <Route path="records" element={<AdminRecordsPage />} />
                <Route path="users" element={<AdminUsersPage />} />
                <Route path="students" element={<AdminStudentsPage />} />
                <Route path="teachers" element={<AdminTeachersPage />} />
                <Route path="wardens" element={<AdminWardensPage />} />
                <Route path="guards" element={<AdminGuardsPage />} />
                <Route path="departments" element={<AdminDepartmentsPage />} />
                <Route path="classes" element={<AdminClassesPage />} />
                <Route path="subjects" element={<AdminSubjectsPage />} />
                <Route path="attendance" element={<AdminAttendancePage />} />
                <Route path="marks" element={<AdminMarksPage />} />
                <Route path="outpasses" element={<OutpassPage mode="admin" />} />
                <Route path="outpass-monitoring" element={<OutpassMonitoringPage />} />
                <Route path="verifications" element={<OutpassVerificationHistoryPage mode="admin" />} />
                <Route path="complaints" element={<ComplaintsPage mode="admin" />} />
                <Route path="events" element={<EventsPage mode="admin" />} />
                <Route path="announcements" element={<AnnouncementsPage role="ADMIN" canManage />} />
                <Route path="exams" element={<ExamSchedulesPage canManage />} />
                <Route path="campus" element={<CampusServicesPage canManage initialTab="map" />} />
                <Route path="services" element={<CampusServicesPage canManage initialTab="services" />} />
                <Route path="directory" element={<CampusServicesPage canManage initialTab="directory" />} />
                <Route path="lost-found" element={<CampusServicesPage canManage initialTab="lostfound" />} />
                <Route path="emergency" element={<CampusServicesPage canManage initialTab="emergency" />} />
                <Route path="content" element={<AdminContentPage />} />
                <Route path="reports" element={<AdminReportsPage />} />
                <Route path="activity-logs" element={<AdminActivityLogsPage />} />
                <Route path="settings" element={<AdminSettingsPage />} />
                <Route path="profile" element={<AdminProfilePage />} />
              </Route>

              {/* WARDEN PORTAL */}
              <Route path="/warden" element={<ProtectedPortal expectedRole="WARDEN" />}>
                <Route index element={<WardenDashboard />} />
                <Route path="outpasses" element={<OutpassPage mode="warden" />} />
                <Route path="monitoring" element={<OutpassMonitoringPage />} />
                <Route path="verify" element={<WardenVerifyOutpassPage />} />
                <Route path="complaints" element={<ComplaintsPage mode="warden" />} />
                <Route path="announcements" element={<Navigate to="/warden" replace />} />
                <Route path="events" element={<Navigate to="/warden" replace />} />
                <Route path="profile" element={<WardenProfilePage />} />
              </Route>

              {/* SECURITY GUARD PORTAL */}
              <Route path="/security-guard" element={<ProtectedPortal expectedRole="SECURITY_GUARD" />}>
                <Route index element={<SecurityGuardDashboard />} />
                <Route path="scan" element={<SecurityGuardScanPage />} />
                <Route path="history" element={<OutpassVerificationHistoryPage mode="guard" />} />
                <Route path="outpasses" element={<SecurityGuardOutpassesPage />} />
                <Route path="profile" element={<SecurityGuardProfilePage />} />
              </Route>

              <Route path="*" element={<Navigate to="/login" replace />} />
            </Routes>
          </BrowserRouter>
        </ToastProvider>
      </RoleProvider>
    </QueryClientProvider>
    </ErrorBoundary>
  );
}
