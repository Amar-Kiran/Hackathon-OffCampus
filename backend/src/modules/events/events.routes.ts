import { Router } from 'express';
import { z } from 'zod';
import { getDataMode, prisma } from '../../config/prisma';
import { demoStore } from '../../data/demoStore';
import { requireRoles } from '../../middleware/auth';
import { asyncHandler } from '../../middleware/errorHandler';
import { validateBody } from '../../middleware/validate';
import { sendSuccess } from '../../utils/apiResponse';
import { AppError, ConflictError, NotFoundError } from '../../utils/errors';
import { createNotificationsForRoles } from '../notifications/notifications.service';

const router = Router();

const eventSchema = z.object({
  title: z.string().min(3).max(160),
  description: z.string().min(10).max(2000),
  posterUrl: z.string().max(500).optional().nullable(),
  eventDate: z.string().min(1),
  startTime: z.string().min(1),
  endTime: z.string().min(1),
  venue: z.string().min(2).max(200),
  organizer: z.string().min(2).max(160),
  category: z.string().max(60).optional(),
  registrationInfo: z.string().max(500).optional().nullable(),
  registrationDeadline: z.string().optional().nullable(),
  maxParticipants: z.coerce.number().int().positive().optional().nullable(),
  status: z.enum(['DRAFT', 'PUBLISHED', 'CANCELLED', 'COMPLETED']).optional(),
});

const registerSchema = z.object({
  userId: z.string().min(1).optional(),
  participantName: z.string().trim().min(2, 'Full name is required (min 2 characters).').max(120),
  studentIdCode: z.string().trim().min(2, 'Student ID / Roll Number is required.').max(60),
  department: z.string().trim().min(2, 'Department is required.').max(100),
  year: z.string().trim().min(1, 'Year / Class is required.').max(60),
  email: z.string().trim().email('A valid email address is required.'),
  phone: z.string().trim().min(7, 'A valid contact phone number is required.').max(30),
  notes: z.string().trim().max(400).optional(),
});

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const userId =
      req.user?.role === 'ADMIN'
        ? String(req.query.userId || req.user.id).trim()
        : req.user?.id || String(req.query.userId || '').trim();
    const status = String(req.query.status || '').trim();

    if (getDataMode() === 'demo-fallback') {
      let events = [...demoStore.events];
      if (status) events = events.filter((e) => e.status === status);
      const data = events
        .sort((a, b) => new Date(a.eventDate).getTime() - new Date(b.eventDate).getTime())
        .map((e) => {
          const regs = demoStore.eventRegistrations.filter((r) => r.eventId === e.id && r.status === 'REGISTERED');
          return {
            ...e,
            registrationCount: regs.length,
            isRegistered: userId ? regs.some((r) => r.userId === userId) : false,
          };
        });
      return sendSuccess(res, data);
    }

    const events = await prisma.event.findMany({
      where: { ...(status ? { status: status as any } : {}) },
      include: {
        registrations: {
          where: { status: 'REGISTERED' },
          select: { userId: true },
        },
      },
      orderBy: { eventDate: 'asc' },
    });
    return sendSuccess(
      res,
      events.map(({ registrations, ...e }) => ({
        ...e,
        registrationCount: registrations.length,
        isRegistered: userId ? registrations.some((r) => r.userId === userId) : false,
      }))
    );
  })
);

router.post(
  '/',
  requireRoles('ADMIN'),
  validateBody(eventSchema),
  asyncHandler(async (req, res) => {
    const payload = req.body;
    if (getDataMode() === 'demo-fallback') {
      const event = {
        id: demoStore.makeId('evt'),
        ...payload,
        category: payload.category || 'Campus',
        status: payload.status || 'PUBLISHED',
        posterUrl: payload.posterUrl || null,
        registrationDeadline: payload.registrationDeadline || null,
        maxParticipants: payload.maxParticipants || null,
      };
      demoStore.events.unshift(event);
      return sendSuccess(res, { ...event, registrationCount: 0, isRegistered: false }, { statusCode: 201, message: 'Event published.' });
    }
    const event = await prisma.event.create({
      data: {
        ...payload,
        eventDate: new Date(payload.eventDate),
        registrationDeadline: payload.registrationDeadline ? new Date(payload.registrationDeadline) : null,
      },
    });
    await createNotificationsForRoles(['STUDENT', 'TEACHER'], {
      title: `New Event: ${event.title}`,
      message: `${event.venue} · Register before deadline.`,
      category: 'EVENT',
      module: 'events',
    });
    return sendSuccess(res, { ...event, registrationCount: 0, isRegistered: false }, { statusCode: 201, message: 'Event published.' });
  })
);

router.put(
  '/:id',
  requireRoles('ADMIN'),
  validateBody(eventSchema.partial()),
  asyncHandler(async (req, res) => {
    const { id } = req.params;
    if (getDataMode() === 'demo-fallback') {
      const e = demoStore.events.find((x) => x.id === id);
      if (!e) throw new NotFoundError('Event not found.');
      Object.assign(e, req.body);
      return sendSuccess(res, e, { message: 'Event updated.' });
    }
    const data = { ...req.body } as any;
    if (data.eventDate) data.eventDate = new Date(data.eventDate);
    if (data.registrationDeadline) data.registrationDeadline = new Date(data.registrationDeadline);
    const updated = await prisma.event.update({ where: { id }, data });
    return sendSuccess(res, updated, { message: 'Event updated.' });
  })
);

router.delete(
  '/:id',
  requireRoles('ADMIN'),
  asyncHandler(async (req, res) => {
    const { id } = req.params;
    if (getDataMode() === 'demo-fallback') {
      demoStore.events = demoStore.events.filter((e) => e.id !== id);
      return sendSuccess(res, { id }, { message: 'Event deleted.' });
    }
    await prisma.event.delete({ where: { id } });
    return sendSuccess(res, { id }, { message: 'Event deleted.' });
  })
);

// Admin: view registered students for a specific event (with search & filters)
router.get(
  '/:id/registrations',
  requireRoles('ADMIN'),
  asyncHandler(async (req, res) => {
    const { id } = req.params;
    const search = String(req.query.search || '').trim().toLowerCase();
    const department = String(req.query.department || '').trim().toLowerCase();
    const year = String(req.query.year || '').trim().toLowerCase();

    if (getDataMode() === 'demo-fallback') {
      const event = demoStore.events.find((e) => e.id === id);
      if (!event) throw new NotFoundError('Event not found.');
      const regs = demoStore.eventRegistrations
        .filter((r) => r.eventId === id && r.status === 'REGISTERED')
        .map((r: any) => {
          const u = demoStore.users.find((x) => x.id === r.userId);
          const sp = demoStore.studentProfiles.find((s) => s.userId === r.userId);
          const dept = sp ? demoStore.departments.find((d) => d.id === sp.departmentId) : null;
          return {
            id: r.id,
            eventId: r.eventId,
            userId: r.userId,
            participantName: r.participantName || u?.fullName || 'Student',
            studentIdCode: r.studentIdCode || sp?.studentId || '—',
            department: r.department || dept?.code || '—',
            year: r.year || (sp ? `Year ${sp.year}` : '—'),
            email: r.email || u?.email || '—',
            phone: r.phone || u?.phone || '—',
            notes: r.notes || '',
            status: r.status,
            registeredAt: r.registeredAt,
          };
        })
        .filter((r) => {
          if (search && !`${r.participantName} ${r.studentIdCode} ${r.email}`.toLowerCase().includes(search)) return false;
          if (department && !r.department.toLowerCase().includes(department)) return false;
          if (year && !r.year.toLowerCase().includes(year)) return false;
          return true;
        });
      return sendSuccess(res, { event, totalCount: regs.length, registrations: regs });
    }

    const event = await prisma.event.findUnique({ where: { id } });
    if (!event) throw new NotFoundError('Event not found.');
    const rawRegs = await prisma.eventRegistration.findMany({
      where: { eventId: id, status: 'REGISTERED' },
      include: {
        user: {
          select: {
            id: true,
            fullName: true,
            email: true,
            phone: true,
            studentProfile: {
              select: {
                studentId: true,
                year: true,
                department: { select: { code: true, name: true } },
                enrollments: { include: { class: { select: { name: true } } }, take: 1 },
              },
            },
          },
        },
      },
      orderBy: { registeredAt: 'desc' },
    });

    const registrations = rawRegs
      .map((r) => ({
        id: r.id,
        eventId: r.eventId,
        userId: r.userId,
        participantName: r.participantName || r.user.fullName,
        studentIdCode: r.studentIdCode || r.user.studentProfile?.studentId || '—',
        department: r.department || r.user.studentProfile?.department?.code || '—',
        year: r.year || r.user.studentProfile?.enrollments?.[0]?.class?.name || (r.user.studentProfile?.year ? `Year ${r.user.studentProfile.year}` : '—'),
        email: r.email || r.user.email,
        phone: r.phone || r.user.phone || '—',
        notes: r.notes || '',
        status: r.status,
        registeredAt: r.registeredAt,
      }))
      .filter((r) => {
        if (search && !`${r.participantName} ${r.studentIdCode} ${r.email}`.toLowerCase().includes(search)) return false;
        if (department && !r.department.toLowerCase().includes(department)) return false;
        if (year && !r.year.toLowerCase().includes(year)) return false;
        return true;
      });

    return sendSuccess(res, { event, totalCount: rawRegs.length, filteredCount: registrations.length, registrations });
  })
);

router.post(
  '/:id/register',
  validateBody(registerSchema),
  asyncHandler(async (req, res) => {
    const { id } = req.params;
    const userId = req.user?.role === 'ADMIN' && req.body.userId ? req.body.userId : req.user!.id;
    const { participantName, studentIdCode, department, year, email, phone, notes } = req.body;

    if (getDataMode() === 'demo-fallback') {
      const event = demoStore.events.find((e) => e.id === id);
      if (!event) throw new NotFoundError('Event not found.');
      if (event.status !== 'PUBLISHED') throw new AppError('Registrations are closed for this event.', 400);
      if (event.registrationDeadline && Date.now() > new Date(event.registrationDeadline).getTime()) {
        throw new AppError('The registration deadline for this event has passed.', 400);
      }
      const existing = demoStore.eventRegistrations.find(
        (r) => r.eventId === id && r.userId === userId && r.status === 'REGISTERED'
      );
      if (existing) throw new ConflictError('You are already registered for this event.');

      const regCount = demoStore.eventRegistrations.filter((r) => r.eventId === id && r.status === 'REGISTERED').length;
      if (event.maxParticipants && regCount >= event.maxParticipants) {
        throw new AppError('This event has reached maximum capacity.', 400);
      }

      const reg = {
        id: demoStore.makeId('ereg'),
        eventId: id,
        userId,
        participantName,
        studentIdCode,
        department,
        year,
        email,
        phone,
        notes: notes || null,
        status: 'REGISTERED' as const,
        registeredAt: new Date().toISOString(),
      };
      demoStore.eventRegistrations.push(reg);
      return sendSuccess(res, reg, { statusCode: 201, message: `Registered for ${event.title}!` });
    }

    const reg = await prisma.$transaction(async (tx) => {
      const event = await tx.event.findUnique({
        where: { id },
        include: { registrations: { where: { status: 'REGISTERED' } } },
      });
      if (!event) throw new NotFoundError('Event not found.');
      if (event.status !== 'PUBLISHED') throw new AppError('Registrations are closed for this event.', 400);
      if (event.registrationDeadline && Date.now() > event.registrationDeadline.getTime()) {
        throw new AppError('The registration deadline for this event has passed.', 400);
      }
      const existing = event.registrations.find((r) => r.userId === userId);
      if (existing) throw new ConflictError('You are already registered for this event.');
      if (event.maxParticipants && event.registrations.length >= event.maxParticipants) {
        throw new AppError('This event has reached maximum capacity.', 400);
      }
      const created = await tx.eventRegistration.create({
        data: {
          eventId: id,
          userId,
          participantName,
          studentIdCode,
          department,
          year,
          email: email.toLowerCase(),
          phone,
          notes: notes || null,
          status: 'REGISTERED',
        },
      });
      return { created, eventTitle: event.title };
    });
    return sendSuccess(res, reg.created, { statusCode: 201, message: `Registered for ${reg.eventTitle}!` });
  })
);

router.delete(
  '/:id/register',
  asyncHandler(async (req, res) => {
    const { id } = req.params;
    const userId =
      req.user?.role === 'ADMIN' && req.query.userId
        ? String(req.query.userId).trim()
        : req.user!.id;
    if (!userId) throw new AppError('userId is required.', 400);

    if (getDataMode() === 'demo-fallback') {
      demoStore.eventRegistrations = demoStore.eventRegistrations.filter(
        (r) => !(r.eventId === id && r.userId === userId)
      );
      return sendSuccess(res, { eventId: id, userId }, { message: 'Registration cancelled.' });
    }
    await prisma.eventRegistration.deleteMany({ where: { eventId: id, userId } });
    return sendSuccess(res, { eventId: id, userId }, { message: 'Registration cancelled.' });
  })
);

export default router;
