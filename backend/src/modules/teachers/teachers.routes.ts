import { Router } from 'express';
import { z } from 'zod';
import { getDataMode, prisma } from '../../config/prisma';
import { demoStore } from '../../data/demoStore';
import { asyncHandler } from '../../middleware/errorHandler';
import { validateBody } from '../../middleware/validate';
import { sendSuccess } from '../../utils/apiResponse';
import { NotFoundError, ForbiddenError } from '../../utils/errors';

const router = Router();

const updateTeacherSchema = z.object({
  fullName: z.string().min(2).max(100).optional(),
  phone: z.string().max(30).optional(),
  designation: z.string().max(80).optional(),
  officeRoom: z.string().max(40).optional(),
  specialization: z.string().max(150).optional(),
});

router.get(
  '/',
  asyncHandler(async (_req, res) => {
    if (getDataMode() === 'demo-fallback') {
      return sendSuccess(
        res,
        demoStore.teacherProfiles.map((tp) => demoStore.hydrateTeacher(tp))
      );
    }
    const teachers = await prisma.teacherProfile.findMany({
      include: {
        user: { select: { id: true, fullName: true, email: true, phone: true, role: true, avatarUrl: true } },
        department: true,
        assignments: { include: { subject: true, section: { include: { class: true } } } },
      },
      orderBy: { employeeId: 'asc' },
    });
    return sendSuccess(res, teachers);
  })
);

router.get(
  '/:id/dashboard',
  asyncHandler(async (req, res) => {
    const { id } = req.params;
    if (req.user?.role === 'TEACHER' && req.user.teacherProfileId !== id) {
      throw new ForbiddenError('You can only view your own teacher dashboard.');
    }

    if (getDataMode() === 'demo-fallback') {
      const tp = demoStore.teacherProfiles.find((t) => t.id === id) || demoStore.teacherProfiles[0];
      if (!tp) throw new NotFoundError('Teacher not found');
      const teacher = demoStore.hydrateTeacher(tp);
      const mySessions = demoStore.attendanceSessions
        .filter((s) => s.teacherProfileId === tp.id)
        .sort((a, b) => new Date(b.startedAt).getTime() - new Date(a.startedAt).getTime())
        .map((s) => ({
          ...s,
          subject: demoStore.subjects.find((sub) => sub.id === s.subjectId),
          section: demoStore.sections.find((sec) => sec.id === s.sectionId),
          presentCount: demoStore.attendanceRecords.filter((r) => r.sessionId === s.id && r.status === 'PRESENT').length,
          totalEnrolled: demoStore.enrollments.filter((e) => e.sectionId === s.sectionId).length,
        }));
      const announcements = demoStore.announcements
        .filter((a) => !a.targetRoles?.length || a.targetRoles.includes('TEACHER'))
        .sort((a, b) => new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime())
        .slice(0, 5);
      const events = demoStore.events.filter((e) => e.status === 'PUBLISHED').slice(0, 4);

      return sendSuccess(res, {
        teacher,
        dashboardContent: demoStore.dashboardContent,
        banners: demoStore.banners.filter((b) => b.isActive && (!b.targetRole || b.targetRole === 'TEACHER')),
        stats: {
          assignedSubjects: teacher.assignments.length,
          totalSessions: mySessions.length,
          activeSessions: mySessions.filter((s) => s.status === 'ACTIVE').length,
          marksEntries: demoStore.marks.filter((m) => m.updatedById === tp.id).length,
        },
        recentSessions: mySessions.slice(0, 5),
        announcements,
        events,
      });
    }

    const teacher = await prisma.teacherProfile.findUnique({
      where: { id },
      include: {
        user: { select: { id: true, fullName: true, email: true, phone: true, role: true, avatarUrl: true } },
        department: true,
        assignments: { include: { subject: true, section: { include: { class: true } } } },
      },
    });
    if (!teacher) throw new NotFoundError('Teacher not found');

    const [sessions, announcements, events, marksEntries, dashboardContent, banners] = await Promise.all([
      prisma.attendanceSession.findMany({
        where: { teacherProfileId: id },
        include: {
          subject: true,
          section: { include: { _count: { select: { enrollments: true } } } },
          records: true,
        },
        orderBy: { startedAt: 'desc' },
        take: 10,
      }),
      prisma.announcement.findMany({
        where: { OR: [{ targetRoles: { isEmpty: true } }, { targetRoles: { has: 'TEACHER' } }] },
        orderBy: { publishedAt: 'desc' },
        take: 5,
      }),
      prisma.event.findMany({ where: { status: 'PUBLISHED' }, orderBy: { eventDate: 'asc' }, take: 4 }),
      prisma.marksRecord.count({ where: { updatedById: id } }),
      prisma.dashboardContent.findUnique({ where: { key: 'main' } }),
      prisma.campusBanner.findMany({
        where: { isActive: true, OR: [{ targetRole: null }, { targetRole: 'TEACHER' }] },
        orderBy: { sortOrder: 'asc' },
      }),
    ]);

    return sendSuccess(res, {
      teacher,
      dashboardContent,
      banners,
      stats: {
        assignedSubjects: teacher.assignments.length,
        totalSessions: sessions.length,
        activeSessions: sessions.filter((s) => s.status === 'ACTIVE').length,
        marksEntries,
      },
      recentSessions: sessions.slice(0, 5).map((s) => ({
        ...s,
        presentCount: s.records.filter((r) => r.status === 'PRESENT').length,
        totalEnrolled: s.section._count.enrollments,
      })),
      announcements,
      events,
    });
  })
);

router.put(
  '/:id',
  validateBody(updateTeacherSchema),
  asyncHandler(async (req, res) => {
    const { id } = req.params;
    if (req.user?.role === 'TEACHER' && req.user.teacherProfileId !== id) {
      throw new ForbiddenError('You can only update your own teacher profile.');
    }
    const { fullName, phone, ...profileFields } = req.body;

    if (getDataMode() === 'demo-fallback') {
      const tp = demoStore.teacherProfiles.find((t) => t.id === id);
      if (!tp) throw new NotFoundError('Teacher not found');
      Object.assign(tp, profileFields);
      const user = demoStore.users.find((u) => u.id === tp.userId);
      if (user) {
        if (fullName !== undefined) user.fullName = fullName;
        if (phone !== undefined) user.phone = phone;
      }
      return sendSuccess(res, demoStore.hydrateTeacher(tp), { message: 'Teacher profile updated.' });
    }

    const existing = await prisma.teacherProfile.findUnique({ where: { id } });
    if (!existing) throw new NotFoundError('Teacher not found');

    const updated = await prisma.$transaction(async (tx) => {
      if (fullName !== undefined || phone !== undefined) {
        await tx.user.update({
          where: { id: existing.userId },
          data: {
            ...(fullName !== undefined ? { fullName } : {}),
            ...(phone !== undefined ? { phone } : {}),
          },
        });
      }
      return tx.teacherProfile.update({
        where: { id },
        data: profileFields,
        include: {
          user: { select: { id: true, fullName: true, email: true, phone: true, role: true, avatarUrl: true } },
          department: true,
          assignments: { include: { subject: true, section: { include: { class: true } } } },
        },
      });
    });
    return sendSuccess(res, updated, { message: 'Teacher profile updated.' });
  })
);

export default router;
