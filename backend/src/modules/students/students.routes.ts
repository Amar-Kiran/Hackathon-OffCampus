import { Router } from 'express';
import { z } from 'zod';
import { getDataMode, prisma } from '../../config/prisma';
import { demoStore } from '../../data/demoStore';
import { asyncHandler } from '../../middleware/errorHandler';
import { validateBody } from '../../middleware/validate';
import { sendSuccess } from '../../utils/apiResponse';
import { NotFoundError, ForbiddenError } from '../../utils/errors';

const router = Router();

const updateStudentSchema = z.object({
  fullName: z.string().min(2).max(100).optional(),
  phone: z.string().max(30).optional(),
  hostelBlock: z.string().max(80).optional(),
  hostelRoom: z.string().max(30).optional(),
  guardianName: z.string().max(100).optional(),
  guardianPhone: z.string().max(30).optional(),
  bloodGroup: z.string().max(10).optional(),
  address: z.string().max(300).optional(),
});

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const search = String(req.query.search || '').trim().toLowerCase();
    const departmentId = String(req.query.departmentId || '').trim();

    if (getDataMode() === 'demo-fallback') {
      let items = demoStore.studentProfiles.map((sp) => demoStore.hydrateStudent(sp));
      if (departmentId) items = items.filter((s) => s.departmentId === departmentId);
      if (search) {
        items = items.filter(
          (s) =>
            s.user?.fullName.toLowerCase().includes(search) ||
            s.studentId.toLowerCase().includes(search) ||
            s.user?.email.toLowerCase().includes(search)
        );
      }
      return sendSuccess(res, items);
    }

    const students = await prisma.studentProfile.findMany({
      where: {
        ...(departmentId ? { departmentId } : {}),
        ...(search
          ? {
              OR: [
                { studentId: { contains: search, mode: 'insensitive' } },
                { user: { fullName: { contains: search, mode: 'insensitive' } } },
                { user: { email: { contains: search, mode: 'insensitive' } } },
              ],
            }
          : {}),
      },
      include: {
        user: { select: { id: true, fullName: true, email: true, phone: true, role: true, avatarUrl: true } },
        department: true,
        enrollments: { include: { class: true, section: true } },
      },
      orderBy: { studentId: 'asc' },
    });
    return sendSuccess(res, students);
  })
);

router.get(
  '/:id',
  asyncHandler(async (req, res) => {
    const { id } = req.params;
    if (getDataMode() === 'demo-fallback') {
      const sp = demoStore.studentProfiles.find((s) => s.id === id || s.studentId === id);
      if (!sp) throw new NotFoundError('Student not found');
      if (req.user?.role === 'STUDENT' && sp.userId !== req.user.id) {
        throw new ForbiddenError('You can only view your own student profile.');
      }
      return sendSuccess(res, demoStore.hydrateStudent(sp));
    }
    const student = await prisma.studentProfile.findFirst({
      where: { OR: [{ id }, { studentId: id }] },
      include: {
        user: { select: { id: true, fullName: true, email: true, phone: true, role: true, avatarUrl: true } },
        department: true,
        enrollments: { include: { class: true, section: true } },
      },
    });
    if (!student) throw new NotFoundError('Student not found');
    if (req.user?.role === 'STUDENT' && student.userId !== req.user.id) {
      throw new ForbiddenError('You can only view your own student profile.');
    }
    return sendSuccess(res, student);
  })
);

router.get(
  '/:id/dashboard',
  asyncHandler(async (req, res) => {
    const { id } = req.params;
    if (req.user?.role === 'STUDENT' && req.user.studentProfileId !== id) {
      throw new ForbiddenError('You can only view your own dashboard.');
    }

    if (getDataMode() === 'demo-fallback') {
      const sp = demoStore.studentProfiles.find((s) => s.id === id) || demoStore.studentProfiles[0];
      if (!sp) throw new NotFoundError('Student not found');
      const attendance = demoStore.getStudentAttendanceSummary(sp.id);
      const myOutpasses = demoStore.outpasses.filter((o) => o.studentProfileId === sp.id);
      const myComplaints = demoStore.complaints.filter((c) => c.studentProfileId === sp.id);
      const upcomingEvents = demoStore.events
        .filter((e) => e.status === 'PUBLISHED')
        .sort((a, b) => new Date(a.eventDate).getTime() - new Date(b.eventDate).getTime())
        .slice(0, 4)
        .map((e) => ({
          ...e,
          registrationCount: demoStore.eventRegistrations.filter((r) => r.eventId === e.id && r.status === 'REGISTERED').length,
          isRegistered: demoStore.eventRegistrations.some((r) => r.eventId === e.id && r.userId === sp.userId && r.status === 'REGISTERED'),
        }));
      const announcements = demoStore.announcements
        .filter((a) => !a.targetRoles?.length || a.targetRoles.includes('STUDENT'))
        .sort((a, b) => new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime())
        .slice(0, 5);

      return sendSuccess(res, {
        student: demoStore.hydrateStudent(sp),
        dashboardContent: demoStore.dashboardContent,
        banners: demoStore.banners.filter((b) => b.isActive && (!b.targetRole || b.targetRole === 'STUDENT')),
        attendance,
        outpassSummary: {
          pending: myOutpasses.filter((o) => o.status === 'PENDING').length,
          approved: myOutpasses.filter((o) => o.status === 'APPROVED').length,
          total: myOutpasses.length,
          latest: myOutpasses.slice(0, 3),
        },
        complaintSummary: {
          open: myComplaints.filter((c) => !['RESOLVED', 'REJECTED'].includes(c.status)).length,
          resolved: myComplaints.filter((c) => c.status === 'RESOLVED').length,
          total: myComplaints.length,
          latest: myComplaints.slice(0, 3),
        },
        upcomingEvents,
        announcements,
        upcomingExams: demoStore.examSchedules
          .filter((es) => es.isPublished)
          .slice(0, 3)
          .map((es) => ({
            ...es,
            subject: demoStore.subjects.find((s) => s.id === es.subjectId),
          })),
      });
    }

    const student = await prisma.studentProfile.findUnique({
      where: { id },
      include: {
        user: { select: { id: true, fullName: true, email: true, phone: true, role: true, avatarUrl: true } },
        department: true,
        enrollments: { include: { class: true, section: true } },
      },
    });
    if (!student) throw new NotFoundError('Student not found');

    const sectionId = student.enrollments[0]?.sectionId;
    const [sessions, records, outpasses, complaints, events, announcements, examSchedules, dashboardContent, banners, thresholdRow] =
      await Promise.all([
        prisma.attendanceSession.findMany({
          where: { ...(sectionId ? { sectionId } : {}), status: 'CLOSED' },
          include: { subject: true },
        }),
        prisma.attendanceRecord.findMany({
          where: { studentProfileId: id },
          include: { session: { include: { subject: true } } },
        }),
        prisma.outpassRequest.findMany({ where: { studentProfileId: id, deletedAt: null }, orderBy: { createdAt: 'desc' } }),
        prisma.complaint.findMany({ where: { studentProfileId: id }, orderBy: { submittedAt: 'desc' } }),
        prisma.event.findMany({
          where: { status: 'PUBLISHED' },
          orderBy: { eventDate: 'asc' },
          take: 4,
          include: {
            registrations: {
              where: { status: 'REGISTERED' },
              select: { userId: true },
            },
          },
        }),
        prisma.announcement.findMany({
          where: { OR: [{ targetRoles: { isEmpty: true } }, { targetRoles: { has: 'STUDENT' } }] },
          orderBy: { publishedAt: 'desc' },
          take: 5,
        }),
        prisma.examSchedule.findMany({
          where: { isPublished: true },
          include: { subject: true },
          orderBy: { examDate: 'asc' },
          take: 3,
        }),
        prisma.dashboardContent.findUnique({ where: { key: 'main' } }),
        prisma.campusBanner.findMany({
          where: { isActive: true, OR: [{ targetRole: null }, { targetRole: 'STUDENT' }] },
          orderBy: { sortOrder: 'asc' },
        }),
        prisma.platformSetting.findUnique({ where: { key: 'attendance_threshold_pct' } }),
      ]);

    const recMap = new Map(records.map((r) => [r.sessionId, r]));
    const subjectStats = new Map<string, { subjectId: string; code: string; name: string; total: number; present: number; absent: number }>();
    for (const s of sessions) {
      const rec = recMap.get(s.id);
      const present = rec?.status === 'PRESENT';
      const entry = subjectStats.get(s.subjectId) || {
        subjectId: s.subjectId,
        code: s.subject.code,
        name: s.subject.name,
        total: 0,
        present: 0,
        absent: 0,
      };
      entry.total += 1;
      if (present) entry.present += 1;
      else entry.absent += 1;
      subjectStats.set(s.subjectId, entry);
    }
    const parsedTh = thresholdRow ? Number(thresholdRow.value) : 75;
    const thresholdPct = Number.isFinite(parsedTh) && parsedTh >= 1 ? Math.min(100, parsedTh) : 75;

    const subjects = Array.from(subjectStats.values()).map((st) => {
      const percentage = st.total > 0 ? Math.round((st.present / st.total) * 1000) / 10 : 0;
      return { ...st, percentage, shortage: percentage < thresholdPct };
    });
    const totalSessions = subjects.reduce((acc, s) => acc + s.total, 0);
    const totalPresent = subjects.reduce((acc, s) => acc + s.present, 0);
    const overallPercentage = totalSessions > 0 ? Math.round((totalPresent / totalSessions) * 1000) / 10 : 0;

    return sendSuccess(res, {
      student,
      dashboardContent,
      banners,
      attendance: {
        thresholdPct,
        overallPercentage,
        totalSessions,
        totalPresent,
        totalAbsent: totalSessions - totalPresent,
        hasShortage: overallPercentage < thresholdPct || subjects.some((s) => s.shortage),
        subjects,
      },
      outpassSummary: {
        pending: outpasses.filter((o) => o.status === 'PENDING').length,
        approved: outpasses.filter((o) => o.status === 'APPROVED' || o.status === 'EXITED').length,
        total: outpasses.length,
        latest: outpasses.slice(0, 3),
      },
      complaintSummary: {
        open: complaints.filter((c) => !['RESOLVED', 'REJECTED'].includes(c.status)).length,
        resolved: complaints.filter((c) => c.status === 'RESOLVED').length,
        total: complaints.length,
        latest: complaints.slice(0, 3),
      },
      upcomingEvents: events.map(({ registrations, ...e }) => ({
        ...e,
        registrationCount: registrations.length,
        isRegistered: registrations.some((r) => r.userId === student.userId),
      })),
      announcements,
      upcomingExams: examSchedules,
    });
  })
);

router.put(
  '/:id',
  validateBody(updateStudentSchema),
  asyncHandler(async (req, res) => {
    const { id } = req.params;
    if (req.user?.role === 'STUDENT' && req.user.studentProfileId !== id) {
      throw new ForbiddenError('You can only update your own student profile.');
    }
    const { fullName, phone, ...profileFields } = req.body;

    if (getDataMode() === 'demo-fallback') {
      const sp = demoStore.studentProfiles.find((s) => s.id === id);
      if (!sp) throw new NotFoundError('Student not found');
      Object.assign(sp, profileFields);
      const user = demoStore.users.find((u) => u.id === sp.userId);
      if (user) {
        if (fullName !== undefined) user.fullName = fullName;
        if (phone !== undefined) user.phone = phone;
      }
      return sendSuccess(res, demoStore.hydrateStudent(sp), { message: 'Student profile updated.' });
    }

    const existing = await prisma.studentProfile.findUnique({ where: { id } });
    if (!existing) throw new NotFoundError('Student not found');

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
      return tx.studentProfile.update({
        where: { id },
        data: profileFields,
        include: {
          user: { select: { id: true, fullName: true, email: true, phone: true, role: true, avatarUrl: true } },
          department: true,
          enrollments: { include: { class: true, section: true } },
        },
      });
    });

    return sendSuccess(res, updated, { message: 'Student profile updated.' });
  })
);

export default router;
