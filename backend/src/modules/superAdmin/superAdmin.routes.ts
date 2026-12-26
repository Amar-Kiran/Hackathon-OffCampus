import { Router } from 'express';
import { z } from 'zod';
import { getDataMode, prisma } from '../../config/prisma';
import { uploadFile } from '../../config/storage';
import { demoStore } from '../../data/demoStore';
import { asyncHandler } from '../../middleware/errorHandler';
import { uploadMiddleware } from '../../middleware/upload';
import { validateBody } from '../../middleware/validate';
import { computeGrade, sendSuccess } from '../../utils/apiResponse';
import { AppError, ConflictError, NotFoundError } from '../../utils/errors';
import { hashPassword } from '../../utils/crypto';
import { generateDefaultStaffPassword } from '../../utils/credentials';
import { invalidateOutpassPolicyCache } from '../outpass/outpass.service';

const router = Router();

const DEFAULT_SETTINGS = [
  { key: 'institution_name', value: 'Campus360 Institute of Technology', category: 'branding', description: 'Display name across portals' },
  { key: 'institution_timezone', value: 'Asia/Kolkata', category: 'outpass', description: 'IANA timezone used for same-day outpass departure enforcement' },
  { key: 'academic_year', value: '2026-27', category: 'academic', description: 'Current active academic year' },
  { key: 'attendance_threshold_pct', value: '75', category: 'attendance', description: 'Minimum attendance percentage before shortage warning' },
  { key: 'qr_validity_seconds', value: '60', category: 'attendance', description: 'Attendance QR token lifetime in seconds' },
  { key: 'outpass_early_grace_min', value: '60', category: 'outpass', description: 'Minutes before departure when OUT-SCAN is permitted' },
  { key: 'outpass_max_duration_hours', value: '240', category: 'outpass', description: 'Maximum allowed outpass duration in hours' },
  { key: 'outpass_overdue_grace_min', value: '0', category: 'outpass', description: 'Grace period (minutes) after expected return before overdue alert' },
  { key: 'outpass_allow_late_approval', value: 'false', category: 'outpass', description: 'Allow approving pending outpasses after departure time passed' },
  { key: 'outpass_alternate_warden_enabled', value: 'true', category: 'outpass', description: 'Allow alternate Warden/Admin approval when assigned warden is unavailable' },
  { key: 'outpass_require_return_scan', value: 'true', category: 'outpass', description: 'Require IN-SCAN QR verification on return' },
  { key: 'outpass_notify_admin_overdue', value: 'true', category: 'outpass', description: 'Notify Admin personnel when an outpass becomes overdue' },
  { key: 'outpass_rate_limit_max_invalid', value: '15', category: 'outpass', description: 'Max invalid QR scan attempts per window before throttling' },
  { key: 'campus_contact_email', value: 'adminoffice@campus360.demo', category: 'contact', description: 'Official campus support email' },
  { key: 'campus_contact_phone', value: '+91-80-5550-1002', category: 'contact', description: 'Main campus office helpline' },
  { key: 'events_enabled', value: 'true', category: 'modules', description: 'Enable event registrations' },
  { key: 'notifications_banner_enabled', value: 'true', category: 'modules', description: 'Show announcement ticker in hero banners' },
];

async function logAudit(actorUserId: string | undefined, targetUserId: string | null, action: string, details: string) {
  if (getDataMode() === 'demo-fallback') {
    demoStore.accountAuditLogs.unshift({
      id: demoStore.makeId('aaud'),
      actorUserId: actorUserId || null,
      targetUserId,
      action,
      details,
      createdAt: new Date().toISOString(),
    });
    return;
  }
  try {
    await prisma.accountAuditLog.create({
      data: { actorUserId: actorUserId || null, targetUserId, action, details },
    });
  } catch {
    // non-fatal audit log
  }
}

// ---------------------------------------------------------------------------
// Students Full Admin Update
// ---------------------------------------------------------------------------
const updateStudentAdminSchema = z.object({
  fullName: z.string().min(2).max(120).optional(),
  email: z.string().email().optional(),
  phone: z.string().max(30).optional(),
  studentId: z.string().min(2).max(40).optional(),
  departmentId: z.string().min(1).optional(),
  year: z.coerce.number().int().min(1).max(5).optional(),
  semester: z.coerce.number().int().min(1).max(10).optional(),
  hostelBlock: z.string().max(80).optional(),
  hostelRoom: z.string().max(30).optional(),
  guardianName: z.string().max(100).optional(),
  guardianPhone: z.string().max(30).optional(),
  bloodGroup: z.string().max(10).optional(),
  address: z.string().max(300).optional(),
  sectionId: z.string().optional(),
});

router.put(
  '/students/:id',
  validateBody(updateStudentAdminSchema),
  asyncHandler(async (req, res) => {
    const { id } = req.params;
    const { fullName, email, phone, sectionId, ...profileData } = req.body;
    const normEmail = email ? email.trim().toLowerCase() : undefined;

    if (getDataMode() === 'demo-fallback') {
      const sp = demoStore.studentProfiles.find((s) => s.id === id);
      if (!sp) throw new NotFoundError('Student not found.');
      const user = demoStore.users.find((u) => u.id === sp.userId);
      if (user && normEmail && normEmail !== user.email.toLowerCase()) {
        if (demoStore.users.some((u) => u.id !== user.id && u.email.toLowerCase() === normEmail)) {
          throw new ConflictError('Email is already registered to another user.');
        }
        user.email = normEmail;
      }
      if (user) {
        if (fullName !== undefined) user.fullName = fullName;
        if (phone !== undefined) user.phone = phone;
      }
      Object.assign(sp, profileData);
      await logAudit(req.user?.id, sp.userId, 'STUDENT_UPDATED', `Admin updated student profile ${sp.studentId}`);
      return sendSuccess(res, demoStore.hydrateStudent(sp), { message: 'Student record updated.' });
    }

    const updated = await prisma.$transaction(async (tx) => {
      const sp = await tx.studentProfile.findUnique({ where: { id } });
      if (!sp) throw new NotFoundError('Student not found.');
      if (normEmail) {
        const dup = await tx.user.findFirst({ where: { email: normEmail, NOT: { id: sp.userId } } });
        if (dup) throw new ConflictError('Email is already registered to another user.');
      }
      if (fullName !== undefined || normEmail !== undefined || phone !== undefined) {
        await tx.user.update({
          where: { id: sp.userId },
          data: {
            ...(fullName !== undefined ? { fullName } : {}),
            ...(normEmail !== undefined ? { email: normEmail } : {}),
            ...(phone !== undefined ? { phone } : {}),
          },
        });
      }
      const next = await tx.studentProfile.update({
        where: { id },
        data: profileData,
        include: { user: { select: { id: true, fullName: true, email: true, phone: true, isActive: true } }, department: true, enrollments: { include: { class: true, section: true } } },
      });
      if (sectionId) {
        const sec = await tx.section.findUnique({ where: { id: sectionId } });
        if (sec) {
          await tx.studentEnrollment.deleteMany({ where: { studentProfileId: id } });
          await tx.studentEnrollment.create({
            data: { studentProfileId: id, classId: sec.classId, sectionId: sec.id, academicYear: '2026-27' },
          });
        }
      }
      return next;
    });
    await logAudit(req.user?.id, updated.userId, 'STUDENT_UPDATED', `Admin updated student profile ${updated.studentId}`);
    return sendSuccess(res, updated, { message: 'Student record updated.' });
  })
);

// ---------------------------------------------------------------------------
// Teachers Full Admin Update
// ---------------------------------------------------------------------------
const updateTeacherAdminSchema = z.object({
  fullName: z.string().min(2).max(120).optional(),
  email: z.string().email().optional(),
  phone: z.string().max(30).optional(),
  employeeId: z.string().min(2).max(40).optional(),
  departmentId: z.string().min(1).optional(),
  designation: z.string().min(2).max(100).optional(),
  officeRoom: z.string().max(40).optional(),
  specialization: z.string().max(160).optional(),
});

router.put(
  '/teachers/:id',
  validateBody(updateTeacherAdminSchema),
  asyncHandler(async (req, res) => {
    const { id } = req.params;
    const { fullName, email, phone, ...profileData } = req.body;
    const normEmail = email ? email.trim().toLowerCase() : undefined;

    if (getDataMode() === 'demo-fallback') {
      const tp = demoStore.teacherProfiles.find((t) => t.id === id);
      if (!tp) throw new NotFoundError('Teacher not found.');
      const user = demoStore.users.find((u) => u.id === tp.userId);
      if (user) {
        if (normEmail) user.email = normEmail;
        if (fullName !== undefined) user.fullName = fullName;
        if (phone !== undefined) user.phone = phone;
      }
      Object.assign(tp, profileData);
      await logAudit(req.user?.id, tp.userId, 'TEACHER_UPDATED', `Admin updated teacher ${tp.employeeId}`);
      return sendSuccess(res, demoStore.hydrateTeacher(tp), { message: 'Teacher record updated.' });
    }

    const updated = await prisma.$transaction(async (tx) => {
      const tp = await tx.teacherProfile.findUnique({ where: { id } });
      if (!tp) throw new NotFoundError('Teacher not found.');
      if (normEmail) {
        const dup = await tx.user.findFirst({ where: { email: normEmail, NOT: { id: tp.userId } } });
        if (dup) throw new ConflictError('Email is already registered to another user.');
      }
      if (fullName !== undefined || normEmail !== undefined || phone !== undefined) {
        await tx.user.update({
          where: { id: tp.userId },
          data: {
            ...(fullName !== undefined ? { fullName } : {}),
            ...(normEmail !== undefined ? { email: normEmail } : {}),
            ...(phone !== undefined ? { phone } : {}),
          },
        });
      }
      return tx.teacherProfile.update({
        where: { id },
        data: profileData,
        include: { user: { select: { id: true, fullName: true, email: true, phone: true, isActive: true } }, department: true, assignments: { include: { subject: true, section: true } } },
      });
    });
    await logAudit(req.user?.id, updated.userId, 'TEACHER_UPDATED', `Admin updated teacher ${updated.employeeId}`);
    return sendSuccess(res, updated, { message: 'Teacher record updated.' });
  })
);

// ---------------------------------------------------------------------------
// Wardens & Security Guards Lists / Updates
// ---------------------------------------------------------------------------
router.get(
  '/wardens',
  asyncHandler(async (_req, res) => {
    if (getDataMode() === 'demo-fallback') {
      return sendSuccess(
        res,
        demoStore.users.filter((u) => u.role === 'WARDEN').map(({ passwordHash: _ph, ...u }) => u)
      );
    }
    const wardens = await prisma.user.findMany({
      where: { role: 'WARDEN' },
      select: { id: true, fullName: true, email: true, phone: true, isActive: true, lastLoginAt: true, passwordChangedAt: true, createdAt: true },
      orderBy: { fullName: 'asc' },
    });
    return sendSuccess(res, wardens);
  })
);

router.post(
  '/wardens',
  validateBody(
    z.object({
      fullName: z.string().trim().min(2).max(120),
      email: z.string().trim().email(),
      phone: z.string().trim().max(30).optional(),
      initialPassword: z.string().min(8).optional(),
    })
  ),
  asyncHandler(async (req, res) => {
    const { fullName, email, phone, initialPassword } = req.body;
    const normalizedEmail = email.toLowerCase();
    const rawPassword = initialPassword || generateDefaultStaffPassword(fullName, 'WARDEN', Date.now().toString().slice(-4));
    const passwordHash = await hashPassword(rawPassword);

    if (getDataMode() === 'demo-fallback') {
      if (demoStore.users.some((u) => u.email.toLowerCase() === normalizedEmail)) {
        throw new ConflictError('Email is already registered.');
      }
      const user = { id: demoStore.makeId('usr'), fullName, email: normalizedEmail, phone: phone || '', role: 'WARDEN' as const, passwordHash, isActive: true, mustChangePassword: true, createdAt: new Date().toISOString() };
      demoStore.users.push(user);
      const { passwordHash: _ph, ...safe } = user;
      return sendSuccess(res, { ...safe, generatedCredentials: { email: normalizedEmail, initialPassword: rawPassword } }, { statusCode: 201, message: 'Warden account created.' });
    }

    const exists = await prisma.user.findUnique({ where: { email: normalizedEmail } });
    if (exists) throw new ConflictError('Email is already registered to another user.');
    const created = await prisma.user.create({
      data: { fullName, email: normalizedEmail, phone: phone || null, role: 'WARDEN', passwordHash, isActive: true, mustChangePassword: true },
      select: { id: true, fullName: true, email: true, phone: true, role: true, isActive: true, createdAt: true },
    });
    await logAudit(req.user?.id, created.id, 'WARDEN_CREATED', `Created warden account ${normalizedEmail}`);
    return sendSuccess(res, { ...created, generatedCredentials: { email: normalizedEmail, initialPassword: rawPassword } }, { statusCode: 201, message: 'Warden account created.' });
  })
);

router.put(
  '/wardens/:id',
  validateBody(
    z.object({
      fullName: z.string().trim().min(2).max(120).optional(),
      email: z.string().trim().email().optional(),
      phone: z.string().trim().max(30).optional(),
      isActive: z.boolean().optional(),
    })
  ),
  asyncHandler(async (req, res) => {
    const { id } = req.params;
    const { fullName, email, phone, isActive } = req.body;
    const normEmail = email ? email.toLowerCase() : undefined;
    if (getDataMode() === 'demo-fallback') {
      const u = demoStore.users.find((x) => x.id === id && x.role === 'WARDEN');
      if (!u) throw new NotFoundError('Warden not found.');
      if (fullName !== undefined) u.fullName = fullName;
      if (normEmail) u.email = normEmail;
      if (phone !== undefined) u.phone = phone;
      if (isActive !== undefined) u.isActive = isActive;
      const { passwordHash: _ph, ...safe } = u;
      return sendSuccess(res, safe, { message: 'Warden updated.' });
    }
    const existing = await prisma.user.findFirst({ where: { id, role: 'WARDEN' } });
    if (!existing) throw new NotFoundError('Warden not found.');
    if (normEmail && normEmail !== existing.email.toLowerCase()) {
      const dup = await prisma.user.findFirst({ where: { email: normEmail, NOT: { id } } });
      if (dup) throw new ConflictError('Email is already registered to another user.');
    }
    const updated = await prisma.user.update({
      where: { id },
      data: {
        ...(fullName !== undefined ? { fullName } : {}),
        ...(normEmail ? { email: normEmail } : {}),
        ...(phone !== undefined ? { phone } : {}),
        ...(isActive !== undefined ? { isActive } : {}),
      },
      select: { id: true, fullName: true, email: true, phone: true, isActive: true, lastLoginAt: true, createdAt: true },
    });
    await logAudit(req.user?.id, id, 'WARDEN_UPDATED', `Updated warden account ${updated.email}`);
    return sendSuccess(res, updated, { message: 'Warden updated.' });
  })
);

router.delete(
  '/wardens/:id',
  asyncHandler(async (req, res) => {
    const { id } = req.params;
    if (getDataMode() === 'demo-fallback') {
      demoStore.users = demoStore.users.filter((u) => !(u.id === id && u.role === 'WARDEN'));
      return sendSuccess(res, { id }, { message: 'Warden removed.' });
    }
    const existing = await prisma.user.findFirst({ where: { id, role: 'WARDEN' } });
    if (!existing) throw new NotFoundError('Warden not found.');
    const [approvalsCount, verifCount] = await Promise.all([
      prisma.outpassApproval.count({ where: { approverUserId: id } }),
      prisma.outpassVerification.count({ where: { verifiedByUserId: id } }),
    ]);
    if (approvalsCount > 0 || verifCount > 0) {
      await prisma.user.update({ where: { id }, data: { isActive: false } });
      await logAudit(req.user?.id, id, 'WARDEN_DEACTIVATED', `Deactivated warden ${existing.email} to preserve ${approvalsCount} approval records.`);
      return sendSuccess(res, { id, deactivated: true }, { message: `Warden deactivated (preserved ${approvalsCount} historical approval records).` });
    }
    await prisma.user.delete({ where: { id } });
    await logAudit(req.user?.id, null, 'WARDEN_DELETED', `Deleted warden ${existing.email}`);
    return sendSuccess(res, { id }, { message: 'Warden removed.' });
  })
);

router.post(
  '/security-guards',
  validateBody(
    z.object({
      fullName: z.string().trim().min(2).max(120),
      email: z.string().trim().email(),
      phone: z.string().trim().max(30).optional(),
      guardId: z.string().trim().min(2).max(40),
      badgeNumber: z.string().max(40).optional(),
      gateLocation: z.string().trim().min(2).max(120).default('Main Campus Gate'),
      shift: z.string().trim().min(2).max(120).default('Day Shift (06:00 – 18:00)'),
      initialPassword: z.string().min(8).optional(),
    })
  ),
  asyncHandler(async (req, res) => {
    const { fullName, email, phone, guardId, badgeNumber, gateLocation, shift, initialPassword } = req.body;
    const normalizedEmail = email.toLowerCase();
    const rawPassword = initialPassword || generateDefaultStaffPassword(fullName, 'GUARD', guardId.replace(/[^a-zA-Z0-9]/g, '').slice(-4) || Date.now().toString().slice(-4));
    const passwordHash = await hashPassword(rawPassword);

    if (getDataMode() === 'demo-fallback') {
      if (demoStore.users.some((u) => u.email.toLowerCase() === normalizedEmail)) throw new ConflictError('Email is already registered.');
      const user = { id: demoStore.makeId('usr'), fullName, email: normalizedEmail, phone: phone || '', role: 'SECURITY_GUARD' as const, passwordHash, isActive: true, mustChangePassword: true };
      demoStore.users.push(user);
      const gp = { id: demoStore.makeId('grd'), userId: user.id, guardId, badgeNumber: badgeNumber || '', gateLocation, shift };
      demoStore.securityGuardProfiles.push(gp);
      return sendSuccess(res, { ...demoStore.hydrateGuard(gp), generatedCredentials: { email: normalizedEmail, initialPassword: rawPassword, guardId } }, { statusCode: 201, message: 'Security Guard account created.' });
    }

    const created = await prisma.$transaction(async (tx) => {
      if (await tx.user.findUnique({ where: { email: normalizedEmail } })) throw new ConflictError('Email is already registered.');
      if (await tx.securityGuardProfile.findUnique({ where: { guardId } })) throw new ConflictError(`Guard ID "${guardId}" already exists.`);
      const user = await tx.user.create({
        data: { fullName, email: normalizedEmail, phone: phone || null, role: 'SECURITY_GUARD', passwordHash, isActive: true, mustChangePassword: true },
      });
      const gp = await tx.securityGuardProfile.create({
        data: { userId: user.id, guardId, badgeNumber: badgeNumber || null, gateLocation, shift },
        include: { user: { select: { id: true, fullName: true, email: true, phone: true, isActive: true } } },
      });
      await tx.accountAuditLog.create({ data: { actorUserId: req.user?.id || null, targetUserId: user.id, action: 'GUARD_CREATED', details: `Created Security Guard ${guardId} (${normalizedEmail})` } });
      return gp;
    });
    return sendSuccess(res, { ...created, generatedCredentials: { email: normalizedEmail, initialPassword: rawPassword, guardId } }, { statusCode: 201, message: 'Security Guard account created.' });
  })
);

router.delete(
  '/security-guards/:id',
  asyncHandler(async (req, res) => {
    const { id } = req.params;
    if (getDataMode() === 'demo-fallback') {
      const gp = demoStore.securityGuardProfiles.find((g) => g.id === id);
      if (!gp) throw new NotFoundError('Security Guard not found.');
      demoStore.securityGuardProfiles = demoStore.securityGuardProfiles.filter((g) => g.id !== id);
      demoStore.users = demoStore.users.filter((u) => u.id !== gp.userId);
      return sendSuccess(res, { id }, { message: 'Security Guard removed.' });
    }
    const gp = await prisma.securityGuardProfile.findUnique({ where: { id }, include: { user: true } });
    if (!gp) throw new NotFoundError('Security Guard not found.');
    const verifCount = await prisma.outpassVerification.count({ where: { verifiedByUserId: gp.userId } });
    if (verifCount > 0) {
      await prisma.user.update({ where: { id: gp.userId }, data: { isActive: false } });
      await logAudit(req.user?.id, gp.userId, 'GUARD_DEACTIVATED', `Deactivated guard ${gp.guardId} to preserve ${verifCount} gate verification logs.`);
      return sendSuccess(res, { id, deactivated: true }, { message: `Security Guard deactivated (preserved ${verifCount} gate verification records).` });
    }
    await prisma.user.delete({ where: { id: gp.userId } });
    await logAudit(req.user?.id, null, 'GUARD_DELETED', `Deleted guard ${gp.guardId}`);
    return sendSuccess(res, { id }, { message: 'Security Guard removed.' });
  })
);

router.get(
  '/security-guards',
  asyncHandler(async (_req, res) => {
    if (getDataMode() === 'demo-fallback') {
      return sendSuccess(res, demoStore.securityGuardProfiles.map((g) => demoStore.hydrateGuard(g)));
    }
    const guards = await prisma.securityGuardProfile.findMany({
      include: {
        user: { select: { id: true, fullName: true, email: true, phone: true, isActive: true, lastLoginAt: true, passwordChangedAt: true } },
        _count: { select: { verifications: true } },
      },
      orderBy: { guardId: 'asc' },
    });
    return sendSuccess(res, guards);
  })
);

router.put(
  '/security-guards/:id',
  validateBody(
    z.object({
      fullName: z.string().min(2).max(120).optional(),
      phone: z.string().max(30).optional(),
      guardId: z.string().min(2).max(40).optional(),
      badgeNumber: z.string().max(40).optional(),
      gateLocation: z.string().min(2).max(120).optional(),
      shift: z.string().min(2).max(120).optional(),
    })
  ),
  asyncHandler(async (req, res) => {
    const { id } = req.params;
    const { fullName, phone, ...gpData } = req.body;
    if (getDataMode() === 'demo-fallback') {
      const gp = demoStore.securityGuardProfiles.find((g) => g.id === id);
      if (!gp) throw new NotFoundError('Security Guard not found.');
      Object.assign(gp, gpData);
      const user = demoStore.users.find((u) => u.id === gp.userId);
      if (user) {
        if (fullName !== undefined) user.fullName = fullName;
        if (phone !== undefined) user.phone = phone;
      }
      await logAudit(req.user?.id, gp.userId, 'GUARD_UPDATED', `Admin updated Security Guard ${gp.guardId}`);
      return sendSuccess(res, demoStore.hydrateGuard(gp), { message: 'Security Guard updated.' });
    }
    const updated = await prisma.$transaction(async (tx) => {
      const gp = await tx.securityGuardProfile.findUnique({ where: { id } });
      if (!gp) throw new NotFoundError('Security Guard not found.');
      if (fullName !== undefined || phone !== undefined) {
        await tx.user.update({ where: { id: gp.userId }, data: { ...(fullName ? { fullName } : {}), ...(phone !== undefined ? { phone } : {}) } });
      }
      return tx.securityGuardProfile.update({
        where: { id },
        data: gpData,
        include: { user: { select: { id: true, fullName: true, email: true, phone: true, isActive: true } } },
      });
    });
    await logAudit(req.user?.id, updated.userId, 'GUARD_UPDATED', `Admin updated Security Guard ${updated.guardId}`);
    return sendSuccess(res, updated, { message: 'Security Guard updated.' });
  })
);

// ---------------------------------------------------------------------------
// Academic CRUD: Departments, Classes, Sections, Subjects, Teacher Assignments
// ---------------------------------------------------------------------------
router.put(
  '/departments/:id',
  validateBody(
    z.object({
      code: z.string().min(2).max(12).optional(),
      name: z.string().min(2).max(120).optional(),
      building: z.string().optional(),
      headName: z.string().optional(),
      email: z.string().optional(),
      phone: z.string().optional(),
      description: z.string().optional(),
    })
  ),
  asyncHandler(async (req, res) => {
    const { id } = req.params;
    if (getDataMode() === 'demo-fallback') {
      const d = demoStore.departments.find((x) => x.id === id);
      if (!d) throw new NotFoundError('Department not found.');
      Object.assign(d, req.body);
      return sendSuccess(res, d, { message: 'Department updated.' });
    }
    return sendSuccess(res, await prisma.department.update({ where: { id }, data: req.body }), { message: 'Department updated.' });
  })
);

// Department details (scoped strictly to ONE department's classes, sections, subjects, teachers & enrollments)
router.get(
  '/departments/:id/details',
  asyncHandler(async (req, res) => {
    const { id } = req.params;
    if (getDataMode() === 'demo-fallback') {
      const dept = demoStore.departments.find((d) => d.id === id);
      if (!dept) throw new NotFoundError('Department not found.');
      const classes = demoStore.classes
        .filter((c) => c.departmentId === id)
        .map((c) => ({ ...c, sections: demoStore.sections.filter((s) => s.classId === c.id) }));
      const subjects = demoStore.subjects.filter((s) => s.departmentId === id);
      const teachers = demoStore.teacherProfiles.filter((t) => t.departmentId === id).map((t) => demoStore.hydrateTeacher(t));
      const studentsCount = demoStore.studentProfiles.filter((s) => s.departmentId === id).length;
      return sendSuccess(res, { department: dept, classes, subjects, teachers, studentsCount });
    }
    const dept = await prisma.department.findFirst({ where: { id, isArchived: false } });
    if (!dept) throw new NotFoundError('Department not found.');
    const [classes, subjects, teachers, studentsCount] = await Promise.all([
      prisma.class.findMany({
        where: { departmentId: id, isArchived: false },
        include: {
          sections: {
            where: { isArchived: false },
            include: { _count: { select: { enrollments: true, assignments: true } } },
            orderBy: { name: 'asc' },
          },
          _count: { select: { enrollments: true, subjects: true } },
        },
        orderBy: [{ year: 'asc' }, { name: 'asc' }],
      }),
      prisma.subject.findMany({
        where: { departmentId: id },
        include: {
          class: { select: { id: true, name: true } },
          assignments: {
            include: {
              teacherProfile: { include: { user: { select: { fullName: true } } } },
              section: { select: { name: true } },
            },
          },
        },
        orderBy: { code: 'asc' },
      }),
      prisma.teacherProfile.findMany({
        where: { departmentId: id },
        include: {
          user: { select: { id: true, fullName: true, email: true, isActive: true } },
          assignments: { include: { subject: { select: { code: true, name: true } }, section: { select: { name: true } } } },
        },
        orderBy: { employeeId: 'asc' },
      }),
      prisma.studentProfile.count({ where: { departmentId: id } }),
    ]);
    return sendSuccess(res, { department: dept, classes, subjects, teachers, studentsCount });
  })
);

// Dependency preview before deleting a department
router.get(
  '/departments/:id/dependencies',
  asyncHandler(async (req, res) => {
    const { id } = req.params;
    if (getDataMode() === 'demo-fallback') {
      const dept = demoStore.departments.find((d) => d.id === id);
      if (!dept) throw new NotFoundError('Department not found.');
      const classes = demoStore.classes.filter((c) => c.departmentId === id).length;
      const students = demoStore.studentProfiles.filter((s) => s.departmentId === id).length;
      const teachers = demoStore.teacherProfiles.filter((t) => t.departmentId === id).length;
      const subjects = demoStore.subjects.filter((s) => s.departmentId === id).length;
      const hasHistory = students > 0 || teachers > 0;
      return sendSuccess(res, {
        entity: 'DEPARTMENT',
        id,
        name: dept.name,
        code: dept.code,
        counts: { classes, students, teachers, subjects },
        strategy: hasHistory ? 'SAFE_ARCHIVE_WITH_HISTORY' : 'HARD_DELETE',
      });
    }
    const dept = await prisma.department.findFirst({ where: { id, isArchived: false } });
    if (!dept) throw new NotFoundError('Department not found.');
    const [classes, sections, subjects, students, teachers, attendanceSessions, marksRecords, examSchedules, complaintAssignments] = await Promise.all([
      prisma.class.count({ where: { departmentId: id, isArchived: false } }),
      prisma.section.count({ where: { isArchived: false, class: { departmentId: id } } }),
      prisma.subject.count({ where: { departmentId: id } }),
      prisma.studentProfile.count({ where: { departmentId: id } }),
      prisma.teacherProfile.count({ where: { departmentId: id } }),
      prisma.attendanceSession.count({ where: { subject: { departmentId: id } } }),
      prisma.marksRecord.count({ where: { subject: { departmentId: id } } }),
      prisma.examSchedule.count({ where: { departmentId: id } }),
      prisma.complaintAssignment.count({ where: { departmentId: id } }),
    ]);
    const hasHistory = students > 0 || teachers > 0 || attendanceSessions > 0 || marksRecords > 0 || examSchedules > 0 || complaintAssignments > 0;
    return sendSuccess(res, {
      entity: 'DEPARTMENT',
      id,
      name: dept.name,
      code: dept.code,
      counts: { classes, sections, subjects, students, teachers, attendanceSessions, marksRecords, examSchedules, complaintAssignments },
      strategy: hasHistory ? 'SAFE_ARCHIVE_WITH_HISTORY' : 'HARD_DELETE',
    });
  })
);

router.delete(
  '/departments/:id',
  asyncHandler(async (req, res) => {
    const { id } = req.params;
    const confirmed = req.query.confirm === 'true';
    if (getDataMode() === 'demo-fallback') {
      const dept = demoStore.departments.find((d) => d.id === id);
      if (!dept) throw new NotFoundError('Department not found.');
      demoStore.departments = demoStore.departments.filter((d) => d.id !== id);
      await logAudit(req.user?.id, null, 'DEPARTMENT_DELETED', `Deleted department ${dept.code} (${dept.name})`);
      return sendSuccess(res, { id, strategy: 'HARD_DELETE' }, { message: `Department ${dept.name} deleted.` });
    }
    const dept = await prisma.department.findFirst({ where: { id, isArchived: false } });
    if (!dept) throw new NotFoundError('Department not found.');

    const [classes, sections, subjects, students, teachers, attendanceSessions, marksRecords, examSchedules, complaintAssignments] = await Promise.all([
      prisma.class.count({ where: { departmentId: id, isArchived: false } }),
      prisma.section.count({ where: { isArchived: false, class: { departmentId: id } } }),
      prisma.subject.count({ where: { departmentId: id } }),
      prisma.studentProfile.count({ where: { departmentId: id } }),
      prisma.teacherProfile.count({ where: { departmentId: id } }),
      prisma.attendanceSession.count({ where: { subject: { departmentId: id } } }),
      prisma.marksRecord.count({ where: { subject: { departmentId: id } } }),
      prisma.examSchedule.count({ where: { departmentId: id } }),
      prisma.complaintAssignment.count({ where: { departmentId: id } }),
    ]);

    const totalDeps = classes + sections + subjects + students + teachers + attendanceSessions + marksRecords + examSchedules + complaintAssignments;
    if (totalDeps > 0 && !confirmed) {
      throw new ConflictError('Department has dependent records. Preview dependencies and confirm deletion (?confirm=true).');
    }

    const hasHistory = students > 0 || teachers > 0 || attendanceSessions > 0 || marksRecords > 0 || examSchedules > 0 || complaintAssignments > 0;
    const now = new Date();

    if (!hasHistory) {
      await prisma.$transaction(async (tx) => {
        await tx.subject.deleteMany({ where: { departmentId: id } });
        await tx.class.deleteMany({ where: { departmentId: id } });
        await tx.department.delete({ where: { id } });
        await tx.accountAuditLog.create({
          data: {
            actorUserId: req.user?.id || null,
            action: 'DEPARTMENT_DELETED',
            details: `Hard-deleted unreferenced department ${dept.code} (${dept.name}). Removed ${classes} classes, ${sections} sections, ${subjects} subjects.`,
          },
        });
      });
      return sendSuccess(
        res,
        { id, strategy: 'HARD_DELETE', counts: { classes, sections, subjects } },
        { message: `Department "${dept.name}" permanently deleted. Code "${dept.code}" is now free to reuse.` }
      );
    }

    // Safe archival preserving ALL historical records & FKs while freeing unique code/name immediately
    const suffix = `__arch_${Date.now()}`;
    await prisma.$transaction(async (tx) => {
      const deptClasses = await tx.class.findMany({ where: { departmentId: id, isArchived: false } });
      for (const c of deptClasses) {
        await tx.class.update({
          where: { id: c.id },
          data: { isArchived: true, archivedAt: now, originalName: c.originalName || c.name, name: `${c.name}${suffix}` },
        });
        await tx.section.updateMany({
          where: { classId: c.id, isArchived: false },
          data: { isArchived: true, archivedAt: now },
        });
      }
      await tx.department.update({
        where: { id },
        data: {
          isArchived: true,
          archivedAt: now,
          originalCode: dept.originalCode || dept.code,
          originalName: dept.originalName || dept.name,
          code: `${dept.code}${suffix}`,
          name: `${dept.name}${suffix}`,
        },
      });
      await tx.accountAuditLog.create({
        data: {
          actorUserId: req.user?.id || null,
          action: 'DEPARTMENT_DELETED',
          details: `Safely archived department ${dept.code} (${dept.name}) preserving historical data: ${students} students, ${teachers} teachers, ${classes} classes, ${sections} sections, ${subjects} subjects, ${attendanceSessions} sessions, ${marksRecords} marks, ${examSchedules} exams, ${complaintAssignments} complaint links. Original code/name released for reuse.`,
        },
      });
    });

    return sendSuccess(
      res,
      { id, strategy: 'SAFE_ARCHIVE_WITH_HISTORY', counts: { classes, sections, subjects, students, teachers, attendanceSessions, marksRecords, examSchedules, complaintAssignments } },
      { message: `Department "${dept.name}" removed safely (historical records preserved). Code "${dept.code}" can now be reused.` }
    );
  })
);

router.post(
  '/classes',
  validateBody(z.object({ name: z.string().min(2), year: z.coerce.number().int().min(1).max(5), semester: z.coerce.number().int().min(1).max(10), departmentId: z.string().min(1) })),
  asyncHandler(async (req, res) => {
    if (getDataMode() === 'demo-fallback') {
      const c = { id: demoStore.makeId('cls'), ...req.body };
      demoStore.classes.push(c);
      return sendSuccess(res, c, { statusCode: 201, message: 'Class created.' });
    }
    return sendSuccess(res, await prisma.class.create({ data: req.body }), { statusCode: 201, message: 'Class created.' });
  })
);

router.put(
  '/classes/:id',
  validateBody(z.object({ name: z.string().min(2).optional(), year: z.coerce.number().int().min(1).max(5).optional(), semester: z.coerce.number().int().min(1).max(10).optional(), departmentId: z.string().min(1).optional() })),
  asyncHandler(async (req, res) => {
    const { id } = req.params;
    if (getDataMode() === 'demo-fallback') {
      const c = demoStore.classes.find((x) => x.id === id);
      if (!c) throw new NotFoundError('Class not found.');
      Object.assign(c, req.body);
      await logAudit(req.user?.id, null, 'CLASS_UPDATED', `Updated class ${c.name}`);
      return sendSuccess(res, c, { message: 'Class updated successfully.' });
    }
    const updated = await prisma.class.update({ where: { id }, data: req.body, include: { department: true, sections: true } });
    await logAudit(req.user?.id, null, 'CLASS_UPDATED', `Updated class ${updated.name}`);
    return sendSuccess(res, updated, { message: 'Class updated successfully.' });
  })
);

router.get(
  '/classes/:id/dependencies',
  asyncHandler(async (req, res) => {
    const { id } = req.params;
    const cls = await prisma.class.findFirst({ where: { id, isArchived: false } });
    if (!cls) throw new NotFoundError('Class not found.');
    const [sections, subjects, enrollments, examSchedules, attendanceSessions, marksRecords] = await Promise.all([
      prisma.section.count({ where: { classId: id, isArchived: false } }),
      prisma.subject.count({ where: { classId: id } }),
      prisma.studentEnrollment.count({ where: { classId: id } }),
      prisma.examSchedule.count({ where: { classId: id } }),
      prisma.attendanceSession.count({ where: { section: { classId: id } } }),
      prisma.marksRecord.count({ where: { subject: { classId: id } } }),
    ]);
    const hasHistory = enrollments > 0 || examSchedules > 0 || attendanceSessions > 0 || marksRecords > 0;
    return sendSuccess(res, {
      entity: 'CLASS',
      id,
      name: cls.name,
      counts: { sections, subjects, enrollments, examSchedules, attendanceSessions, marksRecords },
      strategy: hasHistory ? 'SAFE_ARCHIVE_WITH_HISTORY' : 'HARD_DELETE',
    });
  })
);

router.delete(
  '/classes/:id',
  asyncHandler(async (req, res) => {
    const { id } = req.params;
    const confirmed = req.query.confirm === 'true';
    if (getDataMode() === 'demo-fallback') {
      demoStore.classes = demoStore.classes.filter((c) => c.id !== id);
      return sendSuccess(res, { id }, { message: 'Class deleted.' });
    }
    const cls = await prisma.class.findFirst({ where: { id, isArchived: false } });
    if (!cls) throw new NotFoundError('Class not found.');
    const [sections, subjects, enrollments, examSchedules, attendanceSessions, marksRecords] = await Promise.all([
      prisma.section.count({ where: { classId: id, isArchived: false } }),
      prisma.subject.count({ where: { classId: id } }),
      prisma.studentEnrollment.count({ where: { classId: id } }),
      prisma.examSchedule.count({ where: { classId: id } }),
      prisma.attendanceSession.count({ where: { section: { classId: id } } }),
      prisma.marksRecord.count({ where: { subject: { classId: id } } }),
    ]);
    if (sections + subjects + enrollments + examSchedules + attendanceSessions + marksRecords > 0 && !confirmed) {
      throw new ConflictError('Class has dependent records. Preview dependencies and confirm deletion (?confirm=true).');
    }
    const hasHistory = enrollments > 0 || examSchedules > 0 || attendanceSessions > 0 || marksRecords > 0;
    if (!hasHistory) {
      await prisma.$transaction(async (tx) => {
        await tx.subject.deleteMany({ where: { classId: id } });
        await tx.class.delete({ where: { id } });
        await tx.accountAuditLog.create({
          data: { actorUserId: req.user?.id || null, action: 'CLASS_DELETED', details: `Hard-deleted class ${cls.name} (${sections} sections, ${subjects} subjects).` },
        });
      });
      return sendSuccess(res, { id, strategy: 'HARD_DELETE' }, { message: `Class "${cls.name}" deleted.` });
    }
    const suffix = `__arch_${Date.now()}`;
    await prisma.$transaction(async (tx) => {
      await tx.section.updateMany({ where: { classId: id, isArchived: false }, data: { isArchived: true, archivedAt: new Date() } });
      await tx.class.update({ where: { id }, data: { isArchived: true, archivedAt: new Date(), originalName: cls.originalName || cls.name, name: `${cls.name}${suffix}` } });
      await tx.accountAuditLog.create({
        data: {
          actorUserId: req.user?.id || null,
          action: 'CLASS_DELETED',
          details: `Safely archived class ${cls.name} preserving ${enrollments} enrollments, ${attendanceSessions} sessions, ${marksRecords} marks, ${examSchedules} exams.`,
        },
      });
    });
    return sendSuccess(res, { id, strategy: 'SAFE_ARCHIVE_WITH_HISTORY' }, { message: `Class "${cls.name}" removed safely (historical records preserved).` });
  })
);

router.post(
  '/sections',
  validateBody(z.object({ name: z.string().min(1).max(20), classId: z.string().min(1), room: z.string().max(40).optional() })),
  asyncHandler(async (req, res) => {
    if (getDataMode() === 'demo-fallback') {
      const s = { id: demoStore.makeId('sec'), ...req.body };
      demoStore.sections.push(s);
      return sendSuccess(res, s, { statusCode: 201, message: 'Section created.' });
    }
    return sendSuccess(res, await prisma.section.create({ data: req.body }), { statusCode: 201, message: 'Section created.' });
  })
);

router.put(
  '/sections/:id',
  validateBody(z.object({ name: z.string().min(1).max(20).optional(), classId: z.string().min(1).optional(), room: z.string().max(40).optional().nullable() })),
  asyncHandler(async (req, res) => {
    const { id } = req.params;
    if (getDataMode() === 'demo-fallback') {
      const s = demoStore.sections.find((x) => x.id === id);
      if (!s) throw new NotFoundError('Section not found.');
      Object.assign(s, req.body);
      await logAudit(req.user?.id, null, 'SECTION_UPDATED', `Updated section ${s.name}`);
      return sendSuccess(res, s, { message: 'Section updated successfully.' });
    }
    const updated = await prisma.section.update({ where: { id }, data: req.body });
    await logAudit(req.user?.id, null, 'SECTION_UPDATED', `Updated section ${updated.name}`);
    return sendSuccess(res, updated, { message: 'Section updated successfully.' });
  })
);

router.get(
  '/sections/:id/dependencies',
  asyncHandler(async (req, res) => {
    const { id } = req.params;
    const sec = await prisma.section.findFirst({ where: { id, isArchived: false } });
    if (!sec) throw new NotFoundError('Section not found.');
    const [enrollments, assignments, sessions] = await Promise.all([
      prisma.studentEnrollment.count({ where: { sectionId: id } }),
      prisma.teacherAssignment.count({ where: { sectionId: id } }),
      prisma.attendanceSession.count({ where: { sectionId: id } }),
    ]);
    return sendSuccess(res, {
      entity: 'SECTION',
      id,
      name: sec.name,
      counts: { enrollments, assignments, attendanceSessions: sessions },
      strategy: enrollments + sessions > 0 ? 'SAFE_ARCHIVE_WITH_HISTORY' : 'HARD_DELETE',
    });
  })
);

router.delete(
  '/sections/:id',
  asyncHandler(async (req, res) => {
    const { id } = req.params;
    const confirmed = req.query.confirm === 'true';
    if (getDataMode() === 'demo-fallback') {
      demoStore.sections = demoStore.sections.filter((s) => s.id !== id);
      return sendSuccess(res, { id }, { message: 'Section deleted.' });
    }
    const sec = await prisma.section.findFirst({ where: { id, isArchived: false } });
    if (!sec) throw new NotFoundError('Section not found.');
    const [enrollments, assignments, sessions] = await Promise.all([
      prisma.studentEnrollment.count({ where: { sectionId: id } }),
      prisma.teacherAssignment.count({ where: { sectionId: id } }),
      prisma.attendanceSession.count({ where: { sectionId: id } }),
    ]);
    if (enrollments + assignments + sessions > 0 && !confirmed) {
      throw new ConflictError('Section has dependent records. Preview dependencies and confirm deletion (?confirm=true).');
    }
    if (enrollments + sessions === 0) {
      await prisma.$transaction(async (tx) => {
        await tx.teacherAssignment.deleteMany({ where: { sectionId: id } });
        await tx.section.delete({ where: { id } });
        await tx.accountAuditLog.create({ data: { actorUserId: req.user?.id || null, action: 'SECTION_DELETED', details: `Hard-deleted section ${sec.name}.` } });
      });
      return sendSuccess(res, { id, strategy: 'HARD_DELETE' }, { message: `Section "${sec.name}" deleted.` });
    }
    const suffix = `__arch_${Date.now()}`;
    await prisma.$transaction(async (tx) => {
      await tx.section.update({ where: { id }, data: { isArchived: true, archivedAt: new Date(), originalName: sec.originalName || sec.name, name: `${sec.name}${suffix}` } });
      await tx.accountAuditLog.create({ data: { actorUserId: req.user?.id || null, action: 'SECTION_DELETED', details: `Safely archived section ${sec.name} preserving ${enrollments} enrollments and ${sessions} attendance sessions.` } });
    });
    return sendSuccess(res, { id, strategy: 'SAFE_ARCHIVE_WITH_HISTORY' }, { message: `Section "${sec.name}" removed safely (historical records preserved).` });
  })
);

router.post(
  '/subjects',
  validateBody(
    z.object({
      code: z.string().min(2).max(20),
      name: z.string().min(2).max(120),
      credits: z.coerce.number().int().min(1).max(10).default(3),
      semester: z.coerce.number().int().min(1).max(10),
      departmentId: z.string().min(1),
      classId: z.string().min(1),
    })
  ),
  asyncHandler(async (req, res) => {
    if (getDataMode() === 'demo-fallback') {
      const sub = { id: demoStore.makeId('sub'), ...req.body };
      demoStore.subjects.push(sub);
      return sendSuccess(res, sub, { statusCode: 201, message: 'Subject added.' });
    }
    return sendSuccess(res, await prisma.subject.create({ data: req.body }), { statusCode: 201, message: 'Subject added.' });
  })
);

router.put(
  '/subjects/:id',
  validateBody(
    z.object({
      code: z.string().trim().min(2).max(20).optional(),
      name: z.string().trim().min(2).max(120).optional(),
      credits: z.coerce.number().int().min(1).max(10).optional(),
      semester: z.coerce.number().int().min(1).max(10).optional(),
      departmentId: z.string().min(1).optional(),
      classId: z.string().min(1).optional(),
    })
  ),
  asyncHandler(async (req, res) => {
    const { id } = req.params;
    if (getDataMode() === 'demo-fallback') {
      const sub = demoStore.subjects.find((x) => x.id === id);
      if (!sub) throw new NotFoundError('Subject not found.');
      Object.assign(sub, req.body);
      await logAudit(req.user?.id, null, 'SUBJECT_UPDATED', `Updated subject ${sub.code}`);
      return sendSuccess(res, sub, { message: 'Subject updated.' });
    }
    const existing = await prisma.subject.findUnique({ where: { id } });
    if (!existing) throw new NotFoundError('Subject not found.');
    if (req.body.code && req.body.code.toLowerCase() !== existing.code.toLowerCase()) {
      const dup = await prisma.subject.findFirst({ where: { code: { equals: req.body.code, mode: 'insensitive' }, NOT: { id } } });
      if (dup) throw new ConflictError(`Subject code "${req.body.code}" already exists.`);
    }
    const updated = await prisma.subject.update({
      where: { id },
      data: req.body,
      include: { department: true, class: true },
    });
    await logAudit(req.user?.id, null, 'SUBJECT_UPDATED', `Updated subject ${updated.code}`);
    return sendSuccess(res, updated, { message: 'Subject updated.' });
  })
);

router.delete(
  '/subjects/:id',
  asyncHandler(async (req, res) => {
    const { id } = req.params;
    if (getDataMode() === 'demo-fallback') {
      demoStore.subjects = demoStore.subjects.filter((s) => s.id !== id);
      return sendSuccess(res, { id }, { message: 'Subject deleted.' });
    }
    await prisma.subject.delete({ where: { id } });
    return sendSuccess(res, { id }, { message: 'Subject deleted.' });
  })
);

router.get(
  '/assignments',
  asyncHandler(async (_req, res) => {
    if (getDataMode() === 'demo-fallback') {
      return sendSuccess(
        res,
        demoStore.teacherAssignments.map((a) => {
          const tp = demoStore.teacherProfiles.find((t) => t.id === a.teacherProfileId);
          const u = tp ? demoStore.users.find((x) => x.id === tp.userId) : null;
          return {
            ...a,
            teacherName: u?.fullName || 'Teacher',
            subject: demoStore.subjects.find((s) => s.id === a.subjectId),
            section: demoStore.sections.find((s) => s.id === a.sectionId),
          };
        })
      );
    }
    const items = await prisma.teacherAssignment.findMany({
      include: { teacherProfile: { include: { user: { select: { fullName: true } } } }, subject: true, section: { include: { class: true } } },
    });
    return sendSuccess(res, items.map((a) => ({ ...a, teacherName: a.teacherProfile.user.fullName })));
  })
);

router.post(
  '/assignments',
  validateBody(z.object({ teacherProfileId: z.string().min(1), subjectId: z.string().min(1), sectionId: z.string().min(1), academicYear: z.string().default('2026-27') })),
  asyncHandler(async (req, res) => {
    if (getDataMode() === 'demo-fallback') {
      const a = { id: demoStore.makeId('asg'), ...req.body };
      demoStore.teacherAssignments.push(a);
      return sendSuccess(res, a, { statusCode: 201, message: 'Teacher assigned to subject/section.' });
    }
    return sendSuccess(res, await prisma.teacherAssignment.create({ data: req.body }), { statusCode: 201, message: 'Teacher assigned.' });
  })
);

router.delete(
  '/assignments/:id',
  asyncHandler(async (req, res) => {
    const { id } = req.params;
    if (getDataMode() === 'demo-fallback') {
      demoStore.teacherAssignments = demoStore.teacherAssignments.filter((a) => a.id !== id);
      return sendSuccess(res, { id }, { message: 'Assignment removed.' });
    }
    await prisma.teacherAssignment.delete({ where: { id } });
    return sendSuccess(res, { id }, { message: 'Assignment removed.' });
  })
);

// ---------------------------------------------------------------------------
// Outpass Revoke (Invalidates active OUT-SCAN & IN-SCAN QR immediately!)
// ---------------------------------------------------------------------------
router.post(
  '/outpasses/:id/revoke',
  validateBody(z.object({ reason: z.string().min(5, 'Mandatory revocation reason required.') })),
  asyncHandler(async (req, res) => {
    const { id } = req.params;
    const { reason } = req.body;
    if (getDataMode() === 'demo-fallback') {
      const op = demoStore.outpasses.find((o) => o.id === id);
      if (!op) throw new NotFoundError('Outpass not found.');
      op.status = 'CANCELLED';
      op.exitTokenEnc = null;
      op.returnTokenEnc = null;
      op.remarks = `Revoked by Admin: ${reason}`;
      await logAudit(req.user?.id, null, 'OUTPASS_REVOKED', `Revoked ${op.outpassCode}: ${reason}`);
      return sendSuccess(res, op, { message: `Outpass ${op.outpassCode} revoked and active QR invalidated.` });
    }
    const existing = await prisma.outpassRequest.findUnique({
      where: { id },
      include: { studentProfile: { select: { userId: true } } },
    });
    if (!existing) throw new NotFoundError('Outpass not found.');
    const now = new Date();
    const exited = Boolean(existing.exitedAt || existing.exitVerifiedAt || existing.status === 'EXITED');
    const op = await prisma.$transaction(async (tx) => {
      const updated = await tx.outpassRequest.update({
        where: { id },
        data: {
          // Never erase exit state if student already exited campus
          status: exited ? existing.status : 'CANCELLED',
          exitTokenEnc: null,
          returnTokenEnc: exited ? existing.returnTokenEnc : null,
          revokedAt: now,
          revokedById: req.user?.id || null,
          revokeReason: reason,
          remarks: `Revoked by Admin: ${reason}`,
          version: { increment: 1 },
        },
      });
      await tx.outpassQRToken.updateMany({
        where: {
          outpassRequestId: id,
          revokedAt: null,
          usedAt: null,
          ...(exited ? { stage: 'OUT_SCAN' } : {}),
        },
        data: { revokedAt: now, revokeReason: `Admin revocation: ${reason}` },
      });
      await tx.outpassStatusHistory.create({
        data: {
          outpassRequestId: id,
          previousStatus: existing.status,
          newStatus: updated.status,
          changedById: req.user?.id || null,
          changedByRole: req.user?.role || 'ADMIN',
          reason: `Admin revocation: ${reason}`,
        },
      });
      await tx.outpassAuditLog.create({
        data: {
          outpassRequestId: id,
          action: exited ? 'OUTPASS_REVOKED_AFTER_EXIT' : 'OUTPASS_REVOKED',
          previousState: existing.status,
          newState: updated.status,
          actorUserId: req.user?.id || null,
          actorRole: req.user?.role || 'ADMIN',
          reason,
        },
      });
      return updated;
    });
    await logAudit(req.user?.id, null, 'OUTPASS_REVOKED', `Revoked ${op.outpassCode}: ${reason}`);
    return sendSuccess(res, op, {
      message: exited
        ? `Revocation logged for ${op.outpassCode}. Recorded exit history has been preserved.`
        : `Outpass ${op.outpassCode} revoked and active QR invalidated.`,
    });
  })
);

// ---------------------------------------------------------------------------
// Admin Marks Edit + Audit Trail
// ---------------------------------------------------------------------------
const strictFiniteNumber = (label: string) =>
  z.preprocess(
    (v) => {
      if (v === '' || v === null || v === undefined) return NaN;
      if (typeof v === 'string' && v.trim() === '') return NaN;
      return Number(v);
    },
    z.number({ invalid_type_error: `${label} must be a valid number.` }).finite(`${label} must be a valid finite number.`)
  );

const adminMarksEditSchema = z
  .object({
    marksObtained: strictFiniteNumber('Marks obtained').refine((n) => n >= 0, {
      message: 'Marks obtained cannot be negative.',
    }),
    maxMarks: strictFiniteNumber('Maximum marks').refine((n) => n > 0, {
      message: 'Maximum marks must be greater than 0.',
    }),
    reason: z.string().trim().min(5, 'Mandatory reason required for marks change (at least 5 characters).').max(400),
  })
  .superRefine((val, ctx) => {
    if (val.marksObtained > val.maxMarks) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['marksObtained'],
        message: `Marks obtained (${val.marksObtained}) cannot exceed maximum marks (${val.maxMarks}).`,
      });
    }
  });

router.put(
  '/marks/:id',
  validateBody(adminMarksEditSchema),
  asyncHandler(async (req, res) => {
    const { id } = req.params;
    const { marksObtained, maxMarks, reason } = req.body;
    if (!Number.isFinite(marksObtained) || !Number.isFinite(maxMarks) || maxMarks <= 0 || marksObtained < 0) {
      throw new AppError('Invalid marks values provided.', 400);
    }
    if (marksObtained > maxMarks) {
      throw new AppError(`Marks obtained (${marksObtained}) cannot exceed maximum marks (${maxMarks}).`, 400);
    }
    const grade = computeGrade((marksObtained / maxMarks) * 100);
    if (getDataMode() === 'demo-fallback') {
      const m = demoStore.marks.find((x) => x.id === id);
      if (!m) throw new NotFoundError('Marks record not found.');
      demoStore.marksAuditLogs.unshift({
        id: demoStore.makeId('maud'),
        marksRecordId: id,
        actorUserId: req.user?.id || null,
        previousMarks: m.marksObtained,
        newMarks: marksObtained,
        reason,
        createdAt: new Date().toISOString(),
      });
      m.marksObtained = marksObtained;
      m.maxMarks = maxMarks;
      m.grade = grade;
      m.remarks = reason;
      return sendSuccess(res, m, { message: 'Marks updated and audit log recorded.' });
    }
    const updated = await prisma.$transaction(async (tx) => {
      const existing = await tx.marksRecord.findUnique({ where: { id } });
      if (!existing) throw new NotFoundError('Marks record not found.');
      await tx.marksAuditLog.create({
        data: { marksRecordId: id, actorUserId: req.user?.id || null, previousMarks: existing.marksObtained, newMarks: marksObtained, reason },
      });
      return tx.marksRecord.update({ where: { id }, data: { marksObtained, maxMarks, grade, remarks: reason } });
    });
    return sendSuccess(res, updated, { message: 'Marks updated and audit log recorded.' });
  })
);

router.get(
  '/marks-audits',
  asyncHandler(async (_req, res) => {
    if (getDataMode() === 'demo-fallback') {
      return sendSuccess(
        res,
        demoStore.marksAuditLogs.map((l) => ({
          ...l,
          actorName: demoStore.users.find((u) => u.id === l.actorUserId)?.fullName || 'Admin',
        }))
      );
    }
    const logs = await prisma.marksAuditLog.findMany({ orderBy: { createdAt: 'desc' }, take: 100 });
    return sendSuccess(res, logs);
  })
);

// ---------------------------------------------------------------------------
// Platform Settings
// ---------------------------------------------------------------------------
router.get(
  '/settings',
  asyncHandler(async (_req, res) => {
    if (getDataMode() === 'demo-fallback') return sendSuccess(res, demoStore.platformSettings);
    const existing = await prisma.platformSetting.findMany({ orderBy: [{ category: 'asc' }, { key: 'asc' }] });
    if (existing.length === 0) {
      await prisma.platformSetting.createMany({ data: DEFAULT_SETTINGS, skipDuplicates: true });
      return sendSuccess(res, await prisma.platformSetting.findMany({ orderBy: [{ category: 'asc' }, { key: 'asc' }] }));
    }
    return sendSuccess(res, existing);
  })
);

router.put(
  '/settings',
  validateBody(
    z.object({
      settings: z.array(
        z.object({
          key: z.string(),
          value: z.string(),
          category: z.string().nullable().optional(),
          description: z.string().nullable().optional(),
        })
      ),
    })
  ),
  asyncHandler(async (req, res) => {
    if (getDataMode() === 'demo-fallback') {
      for (const s of req.body.settings) {
        const found = demoStore.platformSettings.find((x) => x.key === s.key);
        if (found) found.value = s.value;
        else demoStore.platformSettings.push({ key: s.key, value: s.value, category: s.category || 'general', description: s.description });
      }
      await logAudit(req.user?.id, null, 'SETTINGS_UPDATED', `Updated ${req.body.settings.length} platform settings.`);
      return sendSuccess(res, demoStore.platformSettings, { message: 'Platform settings saved.' });
    }
    await prisma.$transaction(
      req.body.settings.map((s: any) =>
        prisma.platformSetting.upsert({
          where: { key: s.key },
          update: { value: s.value },
          create: { key: s.key, value: s.value, category: s.category || 'general', description: s.description || null },
        })
      )
    );
    await logAudit(req.user?.id, null, 'SETTINGS_UPDATED', `Updated ${req.body.settings.length} platform settings.`);
    invalidateOutpassPolicyCache();
    return sendSuccess(res, await prisma.platformSetting.findMany({ orderBy: [{ category: 'asc' }, { key: 'asc' }] }), { message: 'Platform settings saved.' });
  })
);

// ---------------------------------------------------------------------------
// Unified Activity Logs & Reports
// ---------------------------------------------------------------------------
router.get(
  '/activity-logs',
  asyncHandler(async (_req, res) => {
    if (getDataMode() === 'demo-fallback') {
      const combined = [
        ...demoStore.accountAuditLogs.map((a) => ({ id: a.id, source: 'ACCOUNT', action: a.action, message: a.details, createdAt: a.createdAt })),
        ...demoStore.attendanceAudits.map((a) => ({ id: a.id, source: 'ATTENDANCE', action: 'ATTENDANCE_CORRECTED', message: `${a.previousStatus || 'NONE'} -> ${a.newStatus}: ${a.reason}`, createdAt: a.createdAt })),
        ...demoStore.marksAuditLogs.map((a) => ({ id: a.id, source: 'MARKS', action: 'MARKS_EDITED', message: `${a.previousMarks} -> ${a.newMarks}: ${a.reason}`, createdAt: a.createdAt })),
        ...demoStore.outpassVerifications.map((v) => ({ id: v.id, source: 'GATE', action: `GATE_${v.verificationType}`, message: v.notes || v.verificationStatus, createdAt: v.verifiedAt })),
      ].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
      return sendSuccess(res, combined.slice(0, 120));
    }

    const [acc, att, mrk, gate] = await Promise.all([
      prisma.accountAuditLog.findMany({ orderBy: { createdAt: 'desc' }, take: 40 }),
      prisma.attendanceCorrectionAudit.findMany({ orderBy: { createdAt: 'desc' }, take: 30 }),
      prisma.marksAuditLog.findMany({ orderBy: { createdAt: 'desc' }, take: 30 }),
      prisma.outpassVerification.findMany({ orderBy: { verifiedAt: 'desc' }, take: 30 }),
    ]);
    const combined = [
      ...acc.map((a) => ({ id: a.id, source: 'ACCOUNT', action: a.action, message: a.details, createdAt: a.createdAt })),
      ...att.map((a) => ({ id: a.id, source: 'ATTENDANCE', action: 'ATTENDANCE_CORRECTED', message: `${a.previousStatus || 'NONE'} -> ${a.newStatus}: ${a.reason}`, createdAt: a.createdAt })),
      ...mrk.map((a) => ({ id: a.id, source: 'MARKS', action: 'MARKS_EDITED', message: `${a.previousMarks} -> ${a.newMarks}: ${a.reason}`, createdAt: a.createdAt })),
      ...gate.map((v) => ({ id: v.id, source: 'GATE', action: `GATE_${v.verificationType}`, message: v.notes || v.verificationStatus, createdAt: v.verifiedAt })),
    ].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    return sendSuccess(res, combined);
  })
);

router.get(
  '/reports',
  asyncHandler(async (_req, res) => {
    if (getDataMode() === 'demo-fallback') {
      return sendSuccess(res, {
        counts: {
          users: demoStore.users.length,
          students: demoStore.studentProfiles.length,
          teachers: demoStore.teacherProfiles.length,
          departments: demoStore.departments.length,
          subjects: demoStore.subjects.length,
          attendanceRecords: demoStore.attendanceRecords.length,
          outpasses: demoStore.outpasses.length,
          gateVerifications: demoStore.outpassVerifications.length,
          complaints: demoStore.complaints.length,
          events: demoStore.events.length,
          announcements: demoStore.announcements.length,
          marksRecords: demoStore.marks.length,
        },
        outpassesByStatus: demoStore.outpasses.reduce<Record<string, number>>((acc, o) => {
          acc[o.status] = (acc[o.status] || 0) + 1;
          return acc;
        }, {}),
        complaintsByStatus: demoStore.complaints.reduce<Record<string, number>>((acc, c) => {
          acc[c.status] = (acc[c.status] || 0) + 1;
          return acc;
        }, {}),
      });
    }
    const [
      users, students, teachers, departments, subjects,
      attendanceRecords, outpasses, gateVerifications, complaints, events, announcements, marksRecords,
    ] = await Promise.all([
      prisma.user.count(),
      prisma.studentProfile.count(),
      prisma.teacherProfile.count(),
      prisma.department.count(),
      prisma.subject.count(),
      prisma.attendanceRecord.count(),
      prisma.outpassRequest.findMany({ select: { status: true } }),
      prisma.outpassVerification.count(),
      prisma.complaint.findMany({ select: { status: true } }),
      prisma.event.count(),
      prisma.announcement.count(),
      prisma.marksRecord.count(),
    ]);
    return sendSuccess(res, {
      counts: {
        users, students, teachers, departments, subjects,
        attendanceRecords, outpasses: outpasses.length, gateVerifications, complaints: complaints.length, events, announcements, marksRecords,
      },
      outpassesByStatus: outpasses.reduce<Record<string, number>>((acc, o) => {
        acc[o.status] = (acc[o.status] || 0) + 1;
        return acc;
      }, {}),
      complaintsByStatus: complaints.reduce<Record<string, number>>((acc, c) => {
        acc[c.status] = (acc[c.status] || 0) + 1;
        return acc;
      }, {}),
    });
  })
);

// Admin: Upload or remove another user's profile picture
router.post(
  '/users/:id/profile-picture',
  uploadMiddleware.single('file'),
  asyncHandler(async (req, res) => {
    const { id } = req.params;
    if (!req.file || !['image/jpeg', 'image/png', 'image/webp', 'image/gif'].includes(req.file.mimetype)) {
      throw new AppError('Upload a valid image file (JPEG, PNG, WebP, or GIF).', 400);
    }
    const stored = await uploadFile(req.file, 'avatars');
    if (getDataMode() === 'demo-fallback') {
      const u = demoStore.users.find((x) => x.id === id);
      if (!u) throw new NotFoundError('User not found.');
      u.avatarUrl = stored.fileUrl;
      return sendSuccess(res, { id, avatarUrl: stored.fileUrl }, { message: 'Profile picture updated.' });
    }
    const updated = await prisma.user.update({ where: { id }, data: { avatarUrl: stored.fileUrl }, select: { id: true, avatarUrl: true } });
    return sendSuccess(res, updated, { message: 'Profile picture updated.' });
  })
);

router.delete(
  '/users/:id/profile-picture',
  asyncHandler(async (req, res) => {
    const { id } = req.params;
    if (getDataMode() === 'demo-fallback') {
      const u = demoStore.users.find((x) => x.id === id);
      if (!u) throw new NotFoundError('User not found.');
      u.avatarUrl = null;
      return sendSuccess(res, { id, avatarUrl: null }, { message: 'Profile picture removed.' });
    }
    const updated = await prisma.user.update({ where: { id }, data: { avatarUrl: null }, select: { id: true, avatarUrl: true } });
    return sendSuccess(res, updated, { message: 'Profile picture removed.' });
  })
);

export default router;
