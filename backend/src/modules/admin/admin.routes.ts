import { Router } from 'express';
import { z } from 'zod';
import { getDataMode, prisma } from '../../config/prisma';
import { demoStore } from '../../data/demoStore';
import { asyncHandler } from '../../middleware/errorHandler';
import { validateBody } from '../../middleware/validate';
import { sendSuccess } from '../../utils/apiResponse';
import { hashPassword } from '../../utils/crypto';
import { ConflictError, NotFoundError } from '../../utils/errors';
import { queryVerifications } from '../securityGuard/securityGuard.routes';

const router = Router();

const contentSchema = z.object({
  campusName: z.string().min(2).max(120).optional(),
  tagline: z.string().min(2).max(200).optional(),
  heroTitle: z.string().min(2).max(120).optional(),
  heroSubtitle: z.string().max(400).optional(),
  heroImageUrl: z.string().max(500).optional(),
  primaryAccent: z.string().max(30).optional(),
  tickerMessage: z.string().max(400).optional().nullable(),
});

const bannerSchema = z.object({
  title: z.string().min(2).max(120),
  subtitle: z.string().max(300).optional(),
  imageUrl: z.string().min(1).max(500),
  targetRole: z.enum(['STUDENT', 'TEACHER', 'ADMIN', 'WARDEN', 'SECURITY_GUARD']).optional().nullable(),
  ctaLabel: z.string().max(60).optional(),
  ctaPath: z.string().max(120).optional(),
  isActive: z.boolean().optional(),
  sortOrder: z.coerce.number().int().optional(),
});

const createStudentSchema = z.object({
  fullName: z.string().min(2),
  email: z.string().email(),
  phone: z.string().optional(),
  studentId: z.string().min(3),
  departmentId: z.string().min(1),
  year: z.coerce.number().int().min(1).max(5),
  semester: z.coerce.number().int().min(1).max(10),
  sectionId: z.string().optional(),
  hostelBlock: z.string().optional(),
  hostelRoom: z.string().optional(),
});

const createTeacherSchema = z.object({
  fullName: z.string().min(2),
  email: z.string().email(),
  phone: z.string().optional(),
  employeeId: z.string().min(3),
  departmentId: z.string().min(1),
  designation: z.string().min(2),
  officeRoom: z.string().optional(),
  specialization: z.string().optional(),
});

const createDeptSchema = z.object({
  code: z.string().min(2).max(12),
  name: z.string().min(2).max(120),
  description: z.string().optional(),
  building: z.string().optional(),
  headName: z.string().optional(),
  email: z.string().optional(),
  phone: z.string().optional(),
});

// Admin overview KPIs & charts
router.get(
  '/overview',
  asyncHandler(async (_req, res) => {
    if (getDataMode() === 'demo-fallback') {
      const students = demoStore.studentProfiles;
      const teachers = demoStore.teacherProfiles;
      const totalAtt = demoStore.attendanceRecords.length;
      const presentAtt = demoStore.attendanceRecords.filter((r) => r.status === 'PRESENT').length;
      const regularCount = demoStore.attendanceRecords.filter((r) => r.source === 'REGULAR_QR').length;
      const individualCount = demoStore.attendanceRecords.filter((r) => r.source === 'INDIVIDUAL_QR').length;
      const correctedCount = demoStore.attendanceRecords.filter((r) => r.source === 'FACULTY_CORRECTED').length;

      const complaintsByCategory = demoStore.complaints.reduce<Record<string, number>>((acc, c) => {
        acc[c.category] = (acc[c.category] || 0) + 1;
        return acc;
      }, {});

      return sendSuccess(res, {
        dashboardContent: demoStore.dashboardContent,
        stats: {
          totalStudents: students.length,
          totalTeachers: teachers.length,
          totalDepartments: demoStore.departments.length,
          overallAttendancePct: totalAtt > 0 ? Math.round((presentAtt / totalAtt) * 1000) / 10 : 0,
          pendingComplaints: demoStore.complaints.filter((c) => !['RESOLVED', 'REJECTED'].includes(c.status)).length,
          pendingOutpasses: demoStore.outpasses.filter((o) => o.status === 'PENDING').length,
          upcomingEvents: demoStore.events.filter((e) => e.status === 'PUBLISHED').length,
          totalAnnouncements: demoStore.announcements.length,
        },
        attendanceBreakdown: [
          { name: 'Regular QR', value: regularCount },
          { name: 'Individual QR', value: individualCount },
          { name: 'Faculty Corrected', value: correctedCount },
        ],
        complaintsByCategory: Object.entries(complaintsByCategory).map(([category, count]) => ({
          category,
          count,
        })),
        recentAnnouncements: demoStore.announcements.slice(0, 4),
        upcomingEvents: demoStore.events.filter((e) => e.status === 'PUBLISHED').slice(0, 4),
        pendingOutpasses: demoStore.outpasses
          .filter((o) => o.status === 'PENDING')
          .slice(0, 4)
          .map((o) => ({
            ...o,
            student: demoStore.hydrateStudent(demoStore.studentProfiles.find((s) => s.id === o.studentProfileId) || {}),
          })),
        lowAttendanceStudents: students
          .map((sp) => demoStore.getStudentAttendanceSummary(sp.id))
          .filter((s) => s.totalSessions > 0 && s.overallPercentage < 75)
          .map((s) => ({
            studentProfileId: s.student?.id,
            studentId: s.student?.studentId,
            fullName: s.student?.user?.fullName,
            overallPercentage: s.overallPercentage,
          })),
      });
    }

    const [
      totalStudents,
      totalTeachers,
      totalDepartments,
      allRecords,
      complaints,
      pendingOutpasses,
      upcomingEvents,
      announcements,
      dashboardContent,
    ] = await Promise.all([
      prisma.studentProfile.count(),
      prisma.teacherProfile.count(),
      prisma.department.count(),
      prisma.attendanceRecord.findMany({ select: { status: true, source: true } }),
      prisma.complaint.findMany({ select: { category: true, status: true } }),
      prisma.outpassRequest.findMany({
        where: { status: 'PENDING' },
        include: { studentProfile: { include: { user: true } } },
        take: 4,
      }),
      prisma.event.findMany({ where: { status: 'PUBLISHED' }, orderBy: { eventDate: 'asc' }, take: 4 }),
      prisma.announcement.findMany({ orderBy: { publishedAt: 'desc' }, take: 4 }),
      prisma.dashboardContent.findUnique({ where: { key: 'main' } }),
    ]);

    const presentAtt = allRecords.filter((r) => r.status === 'PRESENT').length;
    const catMap: Record<string, number> = {};
    complaints.forEach((c) => {
      catMap[c.category] = (catMap[c.category] || 0) + 1;
    });

    return sendSuccess(res, {
      dashboardContent,
      stats: {
        totalStudents,
        totalTeachers,
        totalDepartments,
        overallAttendancePct: allRecords.length > 0 ? Math.round((presentAtt / allRecords.length) * 1000) / 10 : 0,
        pendingComplaints: complaints.filter((c) => !['RESOLVED', 'REJECTED'].includes(c.status)).length,
        pendingOutpasses: pendingOutpasses.length,
        upcomingEvents: upcomingEvents.length,
        totalAnnouncements: announcements.length,
      },
      attendanceBreakdown: [
        { name: 'Regular QR', value: allRecords.filter((r) => r.source === 'REGULAR_QR').length },
        { name: 'Individual QR', value: allRecords.filter((r) => r.source === 'INDIVIDUAL_QR').length },
        { name: 'Faculty Corrected', value: allRecords.filter((r) => r.source === 'FACULTY_CORRECTED').length },
      ],
      complaintsByCategory: Object.entries(catMap).map(([category, count]) => ({ category, count })),
      recentAnnouncements: announcements,
      upcomingEvents,
      pendingOutpasses: pendingOutpasses.map((o) => ({ ...o, student: o.studentProfile })),
      lowAttendanceStudents: [],
    });
  })
);

// Dashboard content CMS
router.get(
  '/dashboard-content',
  asyncHandler(async (_req, res) => {
    if (getDataMode() === 'demo-fallback') {
      return sendSuccess(res, demoStore.dashboardContent);
    }
    const content = await prisma.dashboardContent.findUnique({ where: { key: 'main' } });
    return sendSuccess(res, content || demoStore.dashboardContent);
  })
);

router.put(
  '/dashboard-content',
  validateBody(contentSchema),
  asyncHandler(async (req, res) => {
    if (getDataMode() === 'demo-fallback') {
      demoStore.dashboardContent = { ...demoStore.dashboardContent, ...req.body, updatedAt: new Date().toISOString() };
      return sendSuccess(res, demoStore.dashboardContent, { message: 'Dashboard content updated.' });
    }
    const updated = await prisma.dashboardContent.upsert({
      where: { key: 'main' },
      update: req.body,
      create: { key: 'main', ...req.body },
    });
    return sendSuccess(res, updated, { message: 'Dashboard content updated.' });
  })
);

// Banners
router.get(
  '/banners',
  asyncHandler(async (_req, res) => {
    if (getDataMode() === 'demo-fallback') return sendSuccess(res, demoStore.banners);
    return sendSuccess(res, await prisma.campusBanner.findMany({ orderBy: { sortOrder: 'asc' } }));
  })
);

router.post(
  '/banners',
  validateBody(bannerSchema),
  asyncHandler(async (req, res) => {
    if (getDataMode() === 'demo-fallback') {
      const b = { id: demoStore.makeId('bnr'), ...req.body, isActive: req.body.isActive ?? true, sortOrder: req.body.sortOrder ?? 1 };
      demoStore.banners.push(b);
      return sendSuccess(res, b, { statusCode: 201, message: 'Banner created.' });
    }
    const b = await prisma.campusBanner.create({ data: req.body });
    return sendSuccess(res, b, { statusCode: 201, message: 'Banner created.' });
  })
);

router.delete(
  '/banners/:id',
  asyncHandler(async (req, res) => {
    const { id } = req.params;
    if (getDataMode() === 'demo-fallback') {
      demoStore.banners = demoStore.banners.filter((b) => b.id !== id);
      return sendSuccess(res, { id }, { message: 'Banner removed.' });
    }
    await prisma.campusBanner.delete({ where: { id } });
    return sendSuccess(res, { id }, { message: 'Banner removed.' });
  })
);

// Departments, Classes, Sections, Subjects
router.get(
  '/departments',
  asyncHandler(async (_req, res) => {
    if (getDataMode() === 'demo-fallback') return sendSuccess(res, demoStore.departments);
    return sendSuccess(res, await prisma.department.findMany({ orderBy: { name: 'asc' } }));
  })
);

router.post(
  '/departments',
  validateBody(createDeptSchema),
  asyncHandler(async (req, res) => {
    if (getDataMode() === 'demo-fallback') {
      if (demoStore.departments.some((d) => d.code.toLowerCase() === req.body.code.toLowerCase())) {
        throw new ConflictError('Department code already exists.');
      }
      const d = { id: demoStore.makeId('dept'), ...req.body };
      demoStore.departments.push(d);
      return sendSuccess(res, d, { statusCode: 201, message: 'Department created.' });
    }
    const d = await prisma.department.create({ data: req.body });
    return sendSuccess(res, d, { statusCode: 201, message: 'Department created.' });
  })
);

router.get(
  '/classes',
  asyncHandler(async (_req, res) => {
    if (getDataMode() === 'demo-fallback') {
      return sendSuccess(
        res,
        demoStore.classes.map((c) => ({
          ...c,
          department: demoStore.departments.find((d) => d.id === c.departmentId),
          sections: demoStore.sections.filter((s) => s.classId === c.id),
        }))
      );
    }
    return sendSuccess(
      res,
      await prisma.class.findMany({
        include: { department: true, sections: true },
        orderBy: { name: 'asc' },
      })
    );
  })
);

router.get(
  '/subjects',
  asyncHandler(async (_req, res) => {
    if (getDataMode() === 'demo-fallback') {
      return sendSuccess(
        res,
        demoStore.subjects.map((sub) => ({
          ...sub,
          department: demoStore.departments.find((d) => d.id === sub.departmentId),
          class: demoStore.classes.find((c) => c.id === sub.classId),
        }))
      );
    }
    return sendSuccess(
      res,
      await prisma.subject.findMany({
        include: { department: true, class: true },
        orderBy: { code: 'asc' },
      })
    );
  })
);

// Create/delete student
router.post(
  '/students',
  validateBody(createStudentSchema),
  asyncHandler(async (req, res) => {
    const { fullName, email, phone, studentId, departmentId, year, semester, sectionId, hostelBlock, hostelRoom } = req.body;
    if (getDataMode() === 'demo-fallback') {
      if (demoStore.studentProfiles.some((s) => s.studentId === studentId)) {
        throw new ConflictError('Student ID already exists.');
      }
      const user = { id: demoStore.makeId('usr'), fullName, email, phone: phone || '', role: 'STUDENT' as const };
      demoStore.users.push(user);
      const sp = {
        id: demoStore.makeId('stu'),
        userId: user.id,
        studentId,
        rollNumber: studentId,
        departmentId,
        year,
        semester,
        hostelBlock: hostelBlock || 'Day Scholar',
        hostelRoom: hostelRoom || '—',
        guardianName: '',
        guardianPhone: '',
        bloodGroup: '',
        address: '',
      };
      demoStore.studentProfiles.push(sp);
      if (sectionId) {
        const sec = demoStore.sections.find((s) => s.id === sectionId);
        if (sec) {
          demoStore.enrollments.push({
            id: demoStore.makeId('enr'),
            studentProfileId: sp.id,
            classId: sec.classId,
            sectionId: sec.id,
            academicYear: '2026-27',
          });
        }
      }
      return sendSuccess(res, demoStore.hydrateStudent(sp), { statusCode: 201, message: 'Student added.' });
    }

    const created = await prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: { fullName, email, phone, role: 'STUDENT' },
      });
      const sp = await tx.studentProfile.create({
        data: { userId: user.id, studentId, rollNumber: studentId, departmentId, year, semester, hostelBlock, hostelRoom },
        include: { user: true, department: true },
      });
      if (sectionId) {
        const sec = await tx.section.findUnique({ where: { id: sectionId } });
        if (sec) {
          await tx.studentEnrollment.create({
            data: { studentProfileId: sp.id, classId: sec.classId, sectionId: sec.id, academicYear: '2026-27' },
          });
        }
      }
      return sp;
    });
    return sendSuccess(res, created, { statusCode: 201, message: 'Student added.' });
  })
);

router.delete(
  '/students/:id',
  asyncHandler(async (req, res) => {
    const { id } = req.params;
    if (getDataMode() === 'demo-fallback') {
      const sp = demoStore.studentProfiles.find((s) => s.id === id);
      if (!sp) throw new NotFoundError('Student not found.');
      demoStore.studentProfiles = demoStore.studentProfiles.filter((s) => s.id !== id);
      demoStore.users = demoStore.users.filter((u) => u.id !== sp.userId);
      return sendSuccess(res, { id }, { message: 'Student removed.' });
    }
    const sp = await prisma.studentProfile.findUnique({ where: { id } });
    if (!sp) throw new NotFoundError('Student not found.');
    await prisma.user.delete({ where: { id: sp.userId } });
    return sendSuccess(res, { id }, { message: 'Student removed.' });
  })
);

// Create/delete teacher
router.post(
  '/teachers',
  validateBody(createTeacherSchema),
  asyncHandler(async (req, res) => {
    const { fullName, email, phone, employeeId, departmentId, designation, officeRoom, specialization } = req.body;
    if (getDataMode() === 'demo-fallback') {
      if (demoStore.teacherProfiles.some((t) => t.employeeId === employeeId)) {
        throw new ConflictError('Employee ID already exists.');
      }
      const user = { id: demoStore.makeId('usr'), fullName, email, phone: phone || '', role: 'TEACHER' as const };
      demoStore.users.push(user);
      const tp = {
        id: demoStore.makeId('tch'),
        userId: user.id,
        employeeId,
        departmentId,
        designation,
        officeRoom: officeRoom || '',
        specialization: specialization || '',
      };
      demoStore.teacherProfiles.push(tp);
      return sendSuccess(res, demoStore.hydrateTeacher(tp), { statusCode: 201, message: 'Teacher added.' });
    }

    const created = await prisma.$transaction(async (tx) => {
      const user = await tx.user.create({ data: { fullName, email, phone, role: 'TEACHER' } });
      return tx.teacherProfile.create({
        data: { userId: user.id, employeeId, departmentId, designation, officeRoom, specialization },
        include: { user: true, department: true },
      });
    });
    return sendSuccess(res, created, { statusCode: 201, message: 'Teacher added.' });
  })
);

router.delete(
  '/teachers/:id',
  asyncHandler(async (req, res) => {
    const { id } = req.params;
    if (getDataMode() === 'demo-fallback') {
      const tp = demoStore.teacherProfiles.find((t) => t.id === id);
      if (!tp) throw new NotFoundError('Teacher not found.');
      demoStore.teacherProfiles = demoStore.teacherProfiles.filter((t) => t.id !== id);
      demoStore.users = demoStore.users.filter((u) => u.id !== tp.userId);
      return sendSuccess(res, { id }, { message: 'Teacher removed.' });
    }
    const tp = await prisma.teacherProfile.findUnique({ where: { id } });
    if (!tp) throw new NotFoundError('Teacher not found.');
    await prisma.user.delete({ where: { id: tp.userId } });
    return sendSuccess(res, { id }, { message: 'Teacher removed.' });
  })
);

// Admin gate outpass verifications oversight
router.get(
  '/outpass-verifications',
  asyncHandler(async (req, res) => {
    const items = await queryVerifications({
      guardId: String(req.query.guardId || '').trim() || undefined,
      studentId: String(req.query.studentId || '').trim() || undefined,
      outpassCode: String(req.query.outpassCode || '').trim() || undefined,
      verificationType: String(req.query.verificationType || '').trim() || undefined,
      verificationStatus: String(req.query.verificationStatus || '').trim() || undefined,
      date: String(req.query.date || '').trim() || undefined,
    });
    return sendSuccess(res, items);
  })
);

// ---------------------------------------------------------------------------
// Admin User Management & Login Credentials (NO plaintext passwords exposed!)
// ---------------------------------------------------------------------------
const createAccountSchema = z.object({
  fullName: z.string().min(2).max(120),
  email: z.string().email(),
  phone: z.string().max(30).optional(),
  role: z.enum(['STUDENT', 'TEACHER', 'ADMIN', 'WARDEN', 'SECURITY_GUARD']),
  initialPassword: z.string().min(8, 'Initial password must be at least 8 characters.'),
  identifier: z.string().max(40).optional(),
  departmentId: z.string().optional(),
  gateLocation: z.string().optional(),
});

const resetPasswordSchema = z.object({
  newPassword: z.string().min(8, 'New password must be at least 8 characters.'),
  mustChangePassword: z.boolean().optional().default(true),
});

const updateUserSchema = z.object({
  fullName: z.string().min(2).max(120).optional(),
  email: z.string().email().optional(),
  role: z.enum(['STUDENT', 'TEACHER', 'ADMIN', 'WARDEN', 'SECURITY_GUARD']).optional(),
  phone: z.string().max(30).optional(),
});

const accountStatusSchema = z.object({
  isActive: z.boolean(),
});

router.get(
  '/users',
  asyncHandler(async (_req, res) => {
    if (getDataMode() === 'demo-fallback') {
      return sendSuccess(
        res,
        demoStore.users.map(({ passwordHash: _ph, ...u }) => ({
          ...u,
          hasPassword: Boolean(_ph),
        }))
      );
    }
    const users = await prisma.user.findMany({
      select: {
        id: true,
        fullName: true,
        email: true,
        phone: true,
        role: true,
        isActive: true,
        mustChangePassword: true,
        passwordChangedAt: true,
        lastLoginAt: true,
        createdAt: true,
        studentProfile: { select: { studentId: true } },
        teacherProfile: { select: { employeeId: true } },
        securityGuardProfile: { select: { guardId: true, gateLocation: true } },
      },
      orderBy: [{ role: 'asc' }, { fullName: 'asc' }],
    });
    return sendSuccess(res, users);
  })
);

router.post(
  '/users',
  validateBody(createAccountSchema),
  asyncHandler(async (req, res) => {
    const { fullName, email, phone, role, initialPassword, identifier, departmentId, gateLocation } = req.body;
    const normalizedEmail = email.trim().toLowerCase();
    const passwordHash = await hashPassword(initialPassword);

    if (getDataMode() === 'demo-fallback') {
      if (demoStore.users.some((u) => u.email.toLowerCase() === normalizedEmail)) {
        throw new ConflictError('An account with this email already exists.');
      }
      const user = {
        id: demoStore.makeId('usr'),
        fullName,
        email: normalizedEmail,
        phone: phone || '',
        role,
        passwordHash,
        isActive: true,
        mustChangePassword: true,
        passwordChangedAt: null,
        createdAt: new Date().toISOString(),
      };
      demoStore.users.push(user);
      if (role === 'STUDENT') {
        demoStore.studentProfiles.push({
          id: demoStore.makeId('stu'),
          userId: user.id,
          studentId: identifier || `C360-NEW-${Date.now().toString().slice(-4)}`,
          departmentId: departmentId || demoStore.departments[0]?.id || 'dept-cse',
          year: 1,
          semester: 1,
        });
      } else if (role === 'TEACHER') {
        demoStore.teacherProfiles.push({
          id: demoStore.makeId('tch'),
          userId: user.id,
          employeeId: identifier || `EMP-NEW-${Date.now().toString().slice(-4)}`,
          departmentId: departmentId || demoStore.departments[0]?.id || 'dept-cse',
          designation: 'Faculty Member',
        });
      } else if (role === 'SECURITY_GUARD') {
        demoStore.securityGuardProfiles.push({
          id: demoStore.makeId('grd'),
          userId: user.id,
          guardId: identifier || `GRD-${Date.now().toString().slice(-4)}`,
          gateLocation: gateLocation || 'Main Campus Gate',
          shift: 'Day Shift (06:00 – 18:00)',
        });
      }
      const { passwordHash: _ph, ...safe } = user;
      return sendSuccess(res, safe, { statusCode: 201, message: `Account created for ${normalizedEmail}.` });
    }

    const created = await prisma.$transaction(async (tx) => {
      const exists = await tx.user.findUnique({ where: { email: normalizedEmail } });
      if (exists) throw new ConflictError('An account with this email already exists.');
      const user = await tx.user.create({
        data: { fullName, email: normalizedEmail, phone, role, passwordHash, isActive: true, mustChangePassword: true },
        select: { id: true, fullName: true, email: true, phone: true, role: true, isActive: true, mustChangePassword: true, createdAt: true },
      });
      if (role === 'STUDENT') {
        const dept = departmentId || (await tx.department.findFirstOrThrow()).id;
        await tx.studentProfile.create({
          data: {
            userId: user.id,
            studentId: identifier || `C360-${Date.now().toString().slice(-5)}`,
            departmentId: dept,
            year: 1,
            semester: 1,
          },
        });
      } else if (role === 'TEACHER') {
        const dept = departmentId || (await tx.department.findFirstOrThrow()).id;
        await tx.teacherProfile.create({
          data: {
            userId: user.id,
            employeeId: identifier || `EMP-${Date.now().toString().slice(-5)}`,
            departmentId: dept,
            designation: 'Faculty Member',
          },
        });
      } else if (role === 'SECURITY_GUARD') {
        await tx.securityGuardProfile.create({
          data: {
            userId: user.id,
            guardId: identifier || `GRD-${Date.now().toString().slice(-5)}`,
            gateLocation: gateLocation || 'Main Campus Gate',
          },
        });
      }
      return user;
    });
    return sendSuccess(res, created, { statusCode: 201, message: `Account created for ${normalizedEmail}.` });
  })
);

router.patch(
  '/users/:id',
  validateBody(updateUserSchema),
  asyncHandler(async (req, res) => {
    const { id } = req.params;
    const { fullName, email, role, phone } = req.body;
    const normalizedEmail = email ? email.trim().toLowerCase() : undefined;

    if (getDataMode() === 'demo-fallback') {
      const u = demoStore.users.find((x) => x.id === id);
      if (!u) throw new NotFoundError('User account not found.');
      if (normalizedEmail && normalizedEmail !== u.email.toLowerCase()) {
        if (demoStore.users.some((x) => x.id !== id && x.email.toLowerCase() === normalizedEmail)) {
          throw new ConflictError('That email address is already registered to another account.');
        }
        u.email = normalizedEmail;
      }
      if (fullName !== undefined) u.fullName = fullName;
      if (role !== undefined) u.role = role;
      if (phone !== undefined) u.phone = phone;
      demoStore.accountAuditLogs.unshift({
        id: demoStore.makeId('aaud'),
        targetUserId: id,
        actorUserId: req.user?.id || null,
        action: normalizedEmail ? 'EMAIL_CHANGED' : 'ACCOUNT_UPDATED',
        details: `Updated account details (${[fullName && 'name', normalizedEmail && 'email', role && 'role'].filter(Boolean).join(', ')})`,
        createdAt: new Date().toISOString(),
      });
      const { passwordHash: _ph, ...safe } = u;
      return sendSuccess(res, safe, { message: 'Account updated successfully.' });
    }

    const updated = await prisma.$transaction(async (tx) => {
      const existing = await tx.user.findUnique({ where: { id } });
      if (!existing) throw new NotFoundError('User account not found.');
      if (normalizedEmail && normalizedEmail !== existing.email.toLowerCase()) {
        const dup = await tx.user.findUnique({ where: { email: normalizedEmail } });
        if (dup) throw new ConflictError('That email address is already registered to another account.');
      }
      const next = await tx.user.update({
        where: { id },
        data: {
          ...(fullName !== undefined ? { fullName } : {}),
          ...(normalizedEmail !== undefined ? { email: normalizedEmail } : {}),
          ...(role !== undefined ? { role } : {}),
          ...(phone !== undefined ? { phone } : {}),
        },
        select: { id: true, fullName: true, email: true, role: true, phone: true, isActive: true, lastLoginAt: true, passwordChangedAt: true },
      });
      await tx.accountAuditLog.create({
        data: {
          targetUserId: id,
          actorUserId: req.user?.id || null,
          action: normalizedEmail && normalizedEmail !== existing.email ? 'EMAIL_CHANGED' : 'ACCOUNT_UPDATED',
          details: `Admin updated account (${[fullName && 'name', normalizedEmail && 'email', role && 'role'].filter(Boolean).join(', ')})`,
        },
      });
      return next;
    });
    return sendSuccess(res, updated, { message: 'Account updated successfully.' });
  })
);

router.post(
  '/users/:id/reset-password',
  validateBody(resetPasswordSchema),
  asyncHandler(async (req, res) => {
    const { id } = req.params;
    const { newPassword, mustChangePassword } = req.body;
    const passwordHash = await hashPassword(newPassword);
    const now = new Date();
    if (getDataMode() === 'demo-fallback') {
      const u = demoStore.users.find((x) => x.id === id);
      if (!u) throw new NotFoundError('User account not found.');
      u.passwordHash = passwordHash;
      u.passwordChangedAt = now.toISOString();
      u.mustChangePassword = mustChangePassword;
      demoStore.accountAuditLogs.unshift({
        id: demoStore.makeId('aaud'),
        targetUserId: id,
        actorUserId: req.user?.id || null,
        action: 'PASSWORD_RESET',
        details: `Admin reset password for ${u.email}`,
        createdAt: now.toISOString(),
      });
      return sendSuccess(res, { id }, { message: `Password reset for ${u.email}. Previous sessions invalidated.` });
    }
    const u = await prisma.$transaction(async (tx) => {
      const next = await tx.user.update({
        where: { id },
        data: { passwordHash, passwordChangedAt: now, mustChangePassword },
        select: { id: true, email: true },
      });
      await tx.accountAuditLog.create({
        data: {
          targetUserId: id,
          actorUserId: req.user?.id || null,
          action: 'PASSWORD_RESET',
          details: `Admin reset password for ${next.email}`,
        },
      });
      return next;
    });
    return sendSuccess(res, { id: u.id }, { message: `Password reset for ${u.email}. Previous sessions invalidated.` });
  })
);

router.get(
  '/account-audits',
  asyncHandler(async (_req, res) => {
    if (getDataMode() === 'demo-fallback') {
      const logs = demoStore.accountAuditLogs.slice(0, 80).map((l) => ({
        ...l,
        actorName: demoStore.users.find((u) => u.id === l.actorUserId)?.fullName || 'System',
        targetEmail: demoStore.users.find((u) => u.id === l.targetUserId)?.email || '—',
      }));
      return sendSuccess(res, logs);
    }
    const logs = await prisma.accountAuditLog.findMany({
      include: {
        actorUser: { select: { fullName: true } },
        targetUser: { select: { email: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: 80,
    });
    return sendSuccess(
      res,
      logs.map((l) => ({
        ...l,
        actorName: l.actorUser?.fullName || 'System',
        targetEmail: l.targetUser?.email || '—',
      }))
    );
  })
);

router.patch(
  '/users/:id/status',
  validateBody(accountStatusSchema),
  asyncHandler(async (req, res) => {
    const { id } = req.params;
    const { isActive } = req.body;
    if (req.user?.id === id && !isActive) {
      throw new ConflictError('You cannot disable your own active Admin account.');
    }
    if (getDataMode() === 'demo-fallback') {
      const u = demoStore.users.find((x) => x.id === id);
      if (!u) throw new NotFoundError('User account not found.');
      u.isActive = isActive;
      return sendSuccess(res, { id, isActive }, { message: `Account ${isActive ? 'enabled' : 'disabled'}.` });
    }
    const u = await prisma.user.update({
      where: { id },
      data: { isActive },
      select: { id: true, email: true, isActive: true },
    });
    return sendSuccess(res, u, { message: `Account ${u.email} ${isActive ? 'enabled' : 'disabled'}.` });
  })
);

export default router;
