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

const router = Router();

const DEFAULT_SETTINGS = [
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

router.delete(
  '/departments/:id',
  asyncHandler(async (req, res) => {
    const { id } = req.params;
    if (getDataMode() === 'demo-fallback') {
      demoStore.departments = demoStore.departments.filter((d) => d.id !== id);
      return sendSuccess(res, { id }, { message: 'Department deleted.' });
    }
    await prisma.department.delete({ where: { id } });
    return sendSuccess(res, { id }, { message: 'Department deleted.' });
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

router.delete(
  '/classes/:id',
  asyncHandler(async (req, res) => {
    const { id } = req.params;
    if (getDataMode() === 'demo-fallback') {
      demoStore.classes = demoStore.classes.filter((c) => c.id !== id);
      return sendSuccess(res, { id }, { message: 'Class deleted.' });
    }
    await prisma.class.delete({ where: { id } });
    return sendSuccess(res, { id }, { message: 'Class deleted.' });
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

router.delete(
  '/sections/:id',
  asyncHandler(async (req, res) => {
    const { id } = req.params;
    if (getDataMode() === 'demo-fallback') {
      demoStore.sections = demoStore.sections.filter((s) => s.id !== id);
      return sendSuccess(res, { id }, { message: 'Section deleted.' });
    }
    await prisma.section.delete({ where: { id } });
    return sendSuccess(res, { id }, { message: 'Section deleted.' });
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
    const op = await prisma.outpassRequest.update({
      where: { id },
      data: { status: 'CANCELLED', exitTokenEnc: null, returnTokenEnc: null, remarks: `Revoked by Admin: ${reason}` },
    });
    await logAudit(req.user?.id, null, 'OUTPASS_REVOKED', `Revoked ${op.outpassCode}: ${reason}`);
    return sendSuccess(res, op, { message: `Outpass ${op.outpassCode} revoked and active QR invalidated.` });
  })
);

// ---------------------------------------------------------------------------
// Admin Marks Edit + Audit Trail
// ---------------------------------------------------------------------------
router.put(
  '/marks/:id',
  validateBody(z.object({ marksObtained: z.coerce.number().min(0), maxMarks: z.coerce.number().positive(), reason: z.string().min(5, 'Mandatory reason required for marks change.') })),
  asyncHandler(async (req, res) => {
    const { id } = req.params;
    const { marksObtained, maxMarks, reason } = req.body;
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
  validateBody(z.object({ settings: z.array(z.object({ key: z.string(), value: z.string(), category: z.string().optional(), description: z.string().optional() })) })),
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
