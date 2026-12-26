export type UserRole = 'STUDENT' | 'TEACHER' | 'ADMIN' | 'WARDEN' | 'SECURITY_GUARD';

export interface ApiResponse<T> {
  success: boolean;
  message?: string;
  data: T;
  error?: string;
  details?: Array<{ field: string; message: string }>;
}

export interface HealthInfo {
  status: string;
  service: string;
  dataMode: 'postgresql' | 'demo-fallback';
  database: string;
  storage: 'supabase' | 'local-fallback';
  authMode: string;
  serverTime: string;
}

export interface DashboardContent {
  id: string;
  key: string;
  campusName: string;
  tagline: string;
  heroTitle: string;
  heroSubtitle: string;
  heroImageUrl: string;
  primaryAccent: string;
  tickerMessage?: string | null;
}

export interface UserSummary {
  id: string;
  fullName: string;
  email: string;
  phone?: string;
  role: UserRole;
  avatarUrl?: string | null;
}

export interface Department {
  id: string;
  code: string;
  name: string;
  description?: string;
  building?: string;
  headName?: string;
  email?: string;
  phone?: string;
}

export interface StudentRecord {
  id: string;
  userId: string;
  studentId: string;
  rollNumber?: string;
  departmentId: string;
  year: number;
  semester: number;
  hostelBlock?: string;
  hostelRoom?: string;
  guardianName?: string;
  guardianPhone?: string;
  bloodGroup?: string;
  address?: string;
  user?: UserSummary;
  department?: Department;
  enrollments?: Array<{
    id: string;
    classId: string;
    sectionId: string;
    academicYear: string;
    class?: { id: string; name: string; year: number; semester: number };
    section?: { id: string; name: string; room?: string };
  }>;
}

export interface TeacherRecord {
  id: string;
  userId: string;
  employeeId: string;
  departmentId: string;
  designation: string;
  officeRoom?: string;
  specialization?: string;
  user?: UserSummary;
  department?: Department;
  assignments?: Array<{
    id: string;
    subjectId: string;
    sectionId: string;
    academicYear: string;
    subject?: { id: string; code: string; name: string; credits: number };
    section?: { id: string; name: string; room?: string; class?: { id: string; name: string } };
  }>;
}

export interface Announcement {
  id: string;
  title: string;
  description: string;
  category: string;
  priority: 'NORMAL' | 'IMPORTANT' | 'URGENT';
  issuingBody: string;
  departmentId?: string | null;
  targetRoles: UserRole[];
  publishedAt: string;
  attachments?: Array<{ id: string; fileName: string; fileUrl: string }>;
}

export interface CampusEvent {
  id: string;
  title: string;
  description: string;
  posterUrl?: string | null;
  eventDate: string;
  startTime: string;
  endTime: string;
  venue: string;
  organizer: string;
  category: string;
  registrationInfo?: string | null;
  registrationDeadline?: string | null;
  maxParticipants?: number | null;
  status: 'DRAFT' | 'PUBLISHED' | 'CANCELLED' | 'COMPLETED';
  registrationCount: number;
  isRegistered?: boolean;
}

export interface OutpassItem {
  id: string;
  outpassCode: string;
  studentProfileId: string;
  reason: string;
  destination: string;
  departureAt: string;
  expectedReturnAt: string;
  exitedAt?: string | null;
  returnedAt?: string | null;
  actualReturnAt?: string | null;
  remarks?: string | null;
  status: 'PENDING' | 'APPROVED' | 'EXITED' | 'RETURNED' | 'REJECTED' | 'COMPLETED' | 'CANCELLED';
  isExpired?: boolean;
  isEmergency?: boolean;
  emergencyReason?: string | null;
  isOverdue?: boolean;
  overdueSince?: string | null;
  isLateReturn?: boolean;
  lateMinutes?: number | null;
  exitGate?: string | null;
  returnGate?: string | null;
  exitMethod?: 'QR' | 'MANUAL' | 'ASSISTED_RETURN' | 'ADMIN_CORRECTION' | null;
  returnMethod?: 'QR' | 'MANUAL' | 'ASSISTED_RETURN' | 'ADMIN_CORRECTION' | null;
  reapprovalRequired?: boolean;
  revokedAt?: string | null;
  revokeReason?: string | null;
  investigationRemarks?: string | null;
  deletedAt?: string | null;
  version?: number;
  activeQrStage?: 'OUT_SCAN' | 'IN_SCAN' | 'NONE';
  exitQrDataUrl?: string | null;
  returnQrDataUrl?: string | null;
  activeStageToken?: string | null;
  verificationToken?: string | null;
  qrDataUrl?: string | null;
  createdAt: string;
  student?: StudentRecord;
  approvals?: Array<{ id: string; decision: string; isEmergency?: boolean; isAlternate?: boolean; remarks?: string; decidedAt: string; approverName?: string }>;
}

export interface ComplaintItem {
  id: string;
  complaintCode: string;
  studentProfileId: string;
  title: string;
  description: string;
  category: string;
  location: string;
  status: 'SUBMITTED' | 'PENDING' | 'ASSIGNED' | 'IN_PROGRESS' | 'RESOLVED' | 'REJECTED';
  rejectionReason?: string | null;
  resolutionNotes?: string | null;
  assignedDepartmentId?: string | null;
  assignedDepartment?: Department | null;
  submittedAt: string;
  resolvedAt?: string | null;
  student?: StudentRecord;
  attachments?: Array<{ id: string; fileName: string; fileUrl: string }>;
  updates?: Array<{ id: string; actorName: string; actorRole: string; status: string; message: string; createdAt: string }>;
}
