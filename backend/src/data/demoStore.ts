import { demoCampusPathways } from './campusVerifiedData';
import {
  demoAnnouncements,
  demoAttendanceAudits,
  demoAttendanceRecords,
  demoAttendanceSessions,
  demoBanners,
  demoCampusBuildings,
  demoCampusLocations,
  demoCampusServices,
  demoClasses,
  demoComplaints,
  demoDashboardContent,
  demoDepartments,
  demoDirectory,
  demoEmergencyContacts,
  demoEnrollments,
  demoEventRegistrations,
  demoEvents,
  demoExaminations,
  demoExamSchedules,
  demoLostFound,
  demoMarks,
  demoOutpassApprovals,
  demoOutpasses,
  demoOutpassVerifications,
  demoSections,
  demoSecurityGuardProfiles,
  demoStudentProfiles,
  demoSubjects,
  demoTeacherAssignments,
  demoTeacherProfiles,
  demoUsers,
} from './demoSeed';
import bcrypt from 'bcryptjs';
import { hashToken } from '../utils/qr';
import { encryptQrToken } from '../utils/crypto';

export interface DemoQRToken {
  id: string;
  tokenHash: string;
  type: 'CLASSROOM' | 'INDIVIDUAL';
  sessionId: string;
  issuedById: string;
  targetStudentId: string | null;
  expiresAt: Date;
  isUsed: boolean;
  usedAt: Date | null;
  createdAt: Date;
}

export interface DemoOutpassVerification {
  id: string;
  outpassRequestId: string;
  studentProfileId: string | null;
  securityGuardProfileId: string | null;
  verifiedByUserId: string;
  verificationType: 'EXIT' | 'RETURN';
  verificationStatus:
    | 'VALID'
    | 'INVALID'
    | 'EXPIRED'
    | 'CANCELLED'
    | 'REJECTED'
    | 'ALREADY_EXITED'
    | 'ALREADY_RETURNED'
    | 'NO_EXIT_FOUND';
  notes: string | null;
  verifiedAt: Date | string;
  createdAt: Date | string;
}

export interface DemoComplaintItem {
  id: string;
  complaintCode: string;
  studentProfileId: string;
  title: string;
  description: string;
  category: string;
  location: string;
  status: string;
  rejectionReason: string | null;
  resolutionNotes: string | null;
  assignedDepartmentId: string | null;
  submittedAt: string;
  resolvedAt: string | null;
  attachments: Array<{ id: string; fileName: string; fileUrl: string; mimeType?: string | null; sizeBytes?: number | null }>;
  updates: Array<{ id: string; actorName: string; actorRole: string; status: string; message: string; createdAt: string }>;
}

const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v));

  const DEMO_CRED_MAP: Record<string, string> = {
    'amar-student@gmail.com': 'amar.student@1',
    'manoj-student@gmail.com': 'manoj.student@2',
    'spandana-student@gmail.com': 'spandana.student@3',
    'kavya-student@gmail.com': 'kavya.student@4',
    'sameera-student@gmail.com': 'sameera.student@5',
    'jahnavi-student@gmail.com': 'jahnavi.student@6',
    'dev-teacher@gmail.com': 'dev.teacher@1',
    'sree-teacher@gmail.com': 'sree.teacher@2',
    'vani-teacher@gmail.com': 'vani.teacher@3',
    'super-admin@gmail.com': 'super.admin@123',
    'one-security@gmail.com': 'one.security@123',
    'one-warden@gmail.com': 'one.warden@123',
  };

const SKIP_DEMO_CRYPTO_ON_BOOT =
  Boolean(process.env.VERCEL) ||
  (process.env.NODE_ENV === 'production' &&
    (process.env.ENABLE_DEMO_FALLBACK || '').toLowerCase() !== 'true');

class DemoStore {
  departments = clone(demoDepartments);
  classes = clone(demoClasses);
  sections = clone(demoSections);
  subjects = clone(demoSubjects);
  users: Array<any> = clone(demoUsers).map((u) => ({
    ...u,
    isActive: true,
    mustChangePassword: false,
    // Skip blocking bcrypt work on production/Vercel cold starts (PostgreSQL is authoritative)
    passwordHash: SKIP_DEMO_CRYPTO_ON_BOOT
      ? null
      : bcrypt.hashSync(DEMO_CRED_MAP[u.email] || 'Campus@360', 10),
    passwordChangedAt: null,
    lastLoginAt: null,
  }));
  accountAuditLogs: Array<any> = [];
  passwordResetTokens: Array<any> = [];
  marksAuditLogs: Array<any> = [];
  notifications: Array<any> = [];
  platformSettings: Array<{ key: string; value: string; category: string; description?: string }> = [
    { key: 'institution_name', value: 'Campus360 Institute of Technology', category: 'branding', description: 'Display name across portals' },
    { key: 'academic_year', value: '2026-27', category: 'academic', description: 'Current active academic year' },
    { key: 'attendance_threshold_pct', value: '75', category: 'attendance', description: 'Minimum attendance percentage before shortage warning' },
    { key: 'qr_validity_seconds', value: '60', category: 'attendance', description: 'Attendance QR token lifetime in seconds' },
    { key: 'outpass_early_grace_min', value: '60', category: 'outpass', description: 'Minutes before departure when OUT-SCAN is permitted' },
    { key: 'outpass_require_return_scan', value: 'true', category: 'outpass', description: 'Require IN-SCAN QR verification on return' },
    { key: 'campus_contact_email', value: 'adminoffice@campus360.demo', category: 'contact', description: 'Official campus support email' },
    { key: 'campus_contact_phone', value: '+91-80-5550-1002', category: 'contact', description: 'Main campus office helpline' },
    { key: 'events_enabled', value: 'true', category: 'modules', description: 'Enable event registrations' },
    { key: 'notifications_banner_enabled', value: 'true', category: 'modules', description: 'Show announcement ticker in hero banners' },
  ];
  studentProfiles: Array<any> = clone(demoStudentProfiles);
  teacherProfiles: Array<any> = clone(demoTeacherProfiles);
  securityGuardProfiles: Array<any> = clone(demoSecurityGuardProfiles);
  enrollments: Array<any> = clone(demoEnrollments);
  teacherAssignments: Array<any> = clone(demoTeacherAssignments);
  examinations: Array<any> = clone(demoExaminations);
  examSchedules: Array<any> = clone(demoExamSchedules);
  marks: Array<any> = clone(demoMarks);
  attendanceSessions: Array<any> = clone(demoAttendanceSessions);
  attendanceTokens: DemoQRToken[] = [];
  attendanceRecords: Array<any> = clone(demoAttendanceRecords);
  attendanceAudits: Array<any> = clone(demoAttendanceAudits);
  outpasses: Array<any> = clone(demoOutpasses).map((op) => {
    const out = { ...op } as any;
    if (op.id === 'op-2') {
      const rawExit = 'out_demo_0038_exit_token_initial';
      out.exitTokenHash = hashToken(rawExit);
      out.exitTokenEnc = SKIP_DEMO_CRYPTO_ON_BOOT ? null : encryptQrToken(rawExit);
      out.exitTokenUsedAt = null;
      out.exitVerifiedAt = null;
      out.exitVerifiedById = null;
      out.returnTokenHash = null;
      out.returnTokenEnc = null;
      out.returnTokenUsedAt = null;
      out.returnVerifiedAt = null;
      out.returnVerifiedById = null;
    } else if (op.id === 'op-6') {
      const rawExit = 'out_demo_0044_exit_consumed';
      const rawRet = 'in_demo_0044_return_token_active';
      out.status = 'EXITED';
      out.exitTokenHash = hashToken(rawExit);
      out.exitTokenEnc = null;
      out.exitTokenUsedAt = op.exitedAt;
      out.exitVerifiedAt = op.exitedAt;
      out.exitVerifiedById = 'usr-grd-1';
      out.returnTokenHash = hashToken(rawRet);
      out.returnTokenEnc = SKIP_DEMO_CRYPTO_ON_BOOT ? null : encryptQrToken(rawRet);
      out.returnTokenUsedAt = null;
      out.returnVerifiedAt = null;
      out.returnVerifiedById = null;
    } else if (op.id === 'op-7') {
      const rawExit = 'out_demo_0030_exit_consumed';
      const rawRet = 'in_demo_0030_return_consumed';
      out.status = 'RETURNED';
      out.exitTokenHash = hashToken(rawExit);
      out.exitTokenEnc = null;
      out.exitTokenUsedAt = op.exitedAt;
      out.exitVerifiedAt = op.exitedAt;
      out.exitVerifiedById = 'usr-grd-1';
      out.returnTokenHash = hashToken(rawRet);
      out.returnTokenEnc = null;
      out.returnTokenUsedAt = op.returnedAt;
      out.returnVerifiedAt = op.returnedAt;
      out.returnVerifiedById = 'usr-grd-2';
    } else if (op.id === 'op-8') {
      const rawExit = 'out_demo_0029_exit_expired';
      out.exitTokenHash = hashToken(rawExit);
      out.exitTokenEnc = SKIP_DEMO_CRYPTO_ON_BOOT ? null : encryptQrToken(rawExit);
      out.exitTokenUsedAt = null;
      out.exitVerifiedAt = null;
      out.exitVerifiedById = null;
      out.returnTokenHash = null;
      out.returnTokenEnc = null;
      out.returnTokenUsedAt = null;
      out.returnVerifiedAt = null;
      out.returnVerifiedById = null;
    }
    return out;
  });
  outpassApprovals: Array<any> = clone(demoOutpassApprovals);
  outpassVerifications: DemoOutpassVerification[] = clone(demoOutpassVerifications);
  complaints: DemoComplaintItem[] = clone(demoComplaints).map((c) => ({
    ...c,
    attachments: [],
  }));
  events: Array<any> = clone(demoEvents);
  eventRegistrations: Array<any> = clone(demoEventRegistrations);
  announcements: Array<any> = clone(demoAnnouncements).map((a) => ({
    ...a,
    targetRoles: [...a.targetRoles],
    attachments: [],
  }));
  campusBuildings: Array<any> = clone(demoCampusBuildings);
  campusLocations: Array<any> = clone(demoCampusLocations);
  campusPathways: Array<any> = clone(demoCampusPathways);
  campusServices: Array<any> = clone(demoCampusServices);
  directory: Array<any> = clone(demoDirectory);
  lostFound: Array<any> = clone(demoLostFound);
  emergencyContacts: Array<any> = clone(demoEmergencyContacts);
  dashboardContent: any = clone(demoDashboardContent);
  banners: Array<any> = clone(demoBanners);

  makeId(prefix: string): string {
    return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
  }

  hydrateStudent(sp: any) {
    const user = this.users.find((u) => u.id === sp.userId);
    const department = this.departments.find((d) => d.id === sp.departmentId);
    const enrollment = this.enrollments.find((e) => e.studentProfileId === sp.id);
    const cls = enrollment ? this.classes.find((c) => c.id === enrollment.classId) : null;
    const section = enrollment ? this.sections.find((s) => s.id === enrollment.sectionId) : null;
    return {
      ...sp,
      user: user ? { id: user.id, fullName: user.fullName, email: user.email, phone: user.phone, role: user.role, avatarUrl: user.avatarUrl || null } : null,
      department: department || null,
      enrollments: enrollment ? [{ ...enrollment, class: cls, section }] : [],
    };
  }

  hydrateGuard(gp: any) {
    const user = this.users.find((u) => u.id === gp.userId);
    return {
      ...gp,
      user: user
        ? { id: user.id, fullName: user.fullName, email: user.email, phone: user.phone, role: user.role, avatarUrl: user.avatarUrl || null }
        : null,
    };
  }

  hydrateTeacher(tp: any) {
    const user = this.users.find((u) => u.id === tp.userId);
    const department = this.departments.find((d) => d.id === tp.departmentId);
    const assignments = this.teacherAssignments
      .filter((a) => a.teacherProfileId === tp.id)
      .map((a) => {
        const subject = this.subjects.find((s) => s.id === a.subjectId);
        const section = this.sections.find((s) => s.id === a.sectionId);
        const cls = section ? this.classes.find((c) => c.id === section.classId) : null;
        return { ...a, subject, section: section ? { ...section, class: cls } : null };
      });
    return {
      ...tp,
      user: user ? { id: user.id, fullName: user.fullName, email: user.email, phone: user.phone, role: user.role, avatarUrl: user.avatarUrl || null } : null,
      department: department || null,
      assignments,
    };
  }

  getStudentAttendanceSummary(studentProfileId: string) {
    const student = this.studentProfiles.find((s) => s.id === studentProfileId);
    const enrollment = this.enrollments.find((e) => e.studentProfileId === studentProfileId);
    const sectionId = enrollment?.sectionId;

    const relevantSessions = this.attendanceSessions.filter(
      (s) => !sectionId || s.sectionId === sectionId
    );
    const myRecords = this.attendanceRecords.filter(
      (r) => r.studentProfileId === studentProfileId
    );
    const recordBySession = new Map<string, any>();
    myRecords.forEach((r) => recordBySession.set(r.sessionId, r));

    const subjectStats = new Map<
      string,
      { subjectId: string; code: string; name: string; total: number; present: number; absent: number }
    >();

    const history: any[] = [];

    for (const ses of relevantSessions) {
      const sub = this.subjects.find((x) => x.id === ses.subjectId);
      const rec = recordBySession.get(ses.id);
      // Only include sessions that either have a record for this student OR are closed
      if (!rec && ses.status === 'ACTIVE') continue;

      const status = rec ? rec.status : 'ABSENT';
      if (sub) {
        const entry = subjectStats.get(sub.id) || {
          subjectId: sub.id,
          code: sub.code,
          name: sub.name,
          total: 0,
          present: 0,
          absent: 0,
        };
        entry.total += 1;
        if (status === 'PRESENT') entry.present += 1;
        else entry.absent += 1;
        subjectStats.set(sub.id, entry);
      }
      history.push({
        id: rec?.id || `implicit-${ses.id}-${studentProfileId}`,
        sessionId: ses.id,
        sessionCode: ses.sessionCode,
        subjectCode: sub?.code || '',
        subjectName: sub?.name || '',
        lectureTopic: ses.lectureTopic || 'Regular Lecture',
        lectureDate: ses.lectureDate,
        markedAt: rec?.markedAt || ses.closedAt || ses.lectureDate,
        status,
        source: rec?.source || 'FACULTY_CORRECTED',
        correctionReason: rec?.correctionReason || null,
      });
    }

    const subjects = Array.from(subjectStats.values()).map((st) => {
      const percentage = st.total > 0 ? Math.round((st.present / st.total) * 1000) / 10 : 0;
      return { ...st, percentage, shortage: percentage < 75 };
    });

    const totalSessions = subjects.reduce((acc, s) => acc + s.total, 0);
    const totalPresent = subjects.reduce((acc, s) => acc + s.present, 0);
    const totalAbsent = totalSessions - totalPresent;
    const overallPercentage =
      totalSessions > 0 ? Math.round((totalPresent / totalSessions) * 1000) / 10 : 0;

    return {
      student: student ? this.hydrateStudent(student) : null,
      overallPercentage,
      totalSessions,
      totalPresent,
      totalAbsent,
      hasShortage: overallPercentage < 75 || subjects.some((s) => s.shortage),
      subjects,
      history: history.sort((a, b) => new Date(b.lectureDate).getTime() - new Date(a.lectureDate).getTime()),
    };
  }
}

export const demoStore = new DemoStore();
