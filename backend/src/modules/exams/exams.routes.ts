import { Router } from 'express';
import { z } from 'zod';
import { getDataMode, prisma } from '../../config/prisma';
import { demoStore } from '../../data/demoStore';
import { requireRoles } from '../../middleware/auth';
import { asyncHandler } from '../../middleware/errorHandler';
import { validateBody } from '../../middleware/validate';
import { sendSuccess } from '../../utils/apiResponse';
import { NotFoundError } from '../../utils/errors';
import { createNotificationsForRoles } from '../notifications/notifications.service';

const router = Router();

const scheduleSchema = z.object({
  examName: z.string().min(2).max(160),
  examinationId: z.string().optional().nullable(),
  departmentId: z.string().min(1),
  classId: z.string().min(1),
  subjectId: z.string().min(1),
  examDate: z.string().min(1),
  startTime: z.string().min(1),
  endTime: z.string().min(1),
  venue: z.string().min(2).max(200),
  instructions: z.string().max(400).optional().nullable(),
  isPublished: z.boolean().optional(),
});

router.get(
  '/exams',
  asyncHandler(async (_req, res) => {
    if (getDataMode() === 'demo-fallback') return sendSuccess(res, demoStore.examinations);
    return sendSuccess(res, await prisma.examination.findMany({ orderBy: { name: 'asc' } }));
  })
);

router.get(
  '/exam-schedules',
  asyncHandler(async (req, res) => {
    const departmentId = String(req.query.departmentId || '').trim();
    // Enforce server-side: non-admins can ONLY see published exam schedules
    const publishedOnly = req.user?.role !== 'ADMIN' || req.query.published === 'true';

    if (getDataMode() === 'demo-fallback') {
      let items = demoStore.examSchedules.map((es) => ({
        ...es,
        department: demoStore.departments.find((d) => d.id === es.departmentId),
        class: demoStore.classes.find((c) => c.id === es.classId),
        subject: demoStore.subjects.find((s) => s.id === es.subjectId),
      }));
      if (departmentId) items = items.filter((es) => es.departmentId === departmentId);
      if (publishedOnly) items = items.filter((es) => es.isPublished);
      return sendSuccess(
        res,
        items.sort((a, b) => new Date(a.examDate).getTime() - new Date(b.examDate).getTime())
      );
    }

    const items = await prisma.examSchedule.findMany({
      where: {
        ...(departmentId ? { departmentId } : {}),
        ...(publishedOnly ? { isPublished: true } : {}),
      },
      include: { department: true, class: true, subject: true },
      orderBy: { examDate: 'asc' },
    });
    return sendSuccess(res, items);
  })
);

router.post(
  '/exam-schedules',
  requireRoles('ADMIN'),
  validateBody(scheduleSchema),
  asyncHandler(async (req, res) => {
    if (getDataMode() === 'demo-fallback') {
      const es = {
        id: demoStore.makeId('sch'),
        ...req.body,
        examinationId: req.body.examinationId || null,
        instructions: req.body.instructions || null,
        isPublished: req.body.isPublished ?? true,
      };
      demoStore.examSchedules.push(es);
      return sendSuccess(res, es, { statusCode: 201, message: 'Exam schedule published.' });
    }
    const created = await prisma.examSchedule.create({
      data: { ...req.body, examDate: new Date(req.body.examDate), isPublished: req.body.isPublished ?? true },
      include: { department: true, class: true, subject: true },
    });
    if (created.isPublished) {
      await createNotificationsForRoles(['STUDENT', 'TEACHER'], {
        title: `Exam Schedule Published: ${created.subject.code}`,
        message: `${created.examName} at ${created.venue}.`,
        category: 'EXAM',
        module: 'exams',
      });
    }
    return sendSuccess(res, created, {
      statusCode: 201,
      message: created.isPublished ? 'Exam schedule published.' : 'Exam schedule saved as unpublished draft.',
    });
  })
);

router.patch(
  '/exam-schedules/:id',
  requireRoles('ADMIN'),
  validateBody(scheduleSchema.partial()),
  asyncHandler(async (req, res) => {
    const { id } = req.params;
    if (getDataMode() === 'demo-fallback') {
      const es = demoStore.examSchedules.find((s) => s.id === id);
      if (!es) throw new NotFoundError('Exam schedule not found.');
      Object.assign(es, req.body);
      return sendSuccess(res, es, { message: 'Exam schedule updated.' });
    }
    const data = { ...req.body } as any;
    if (data.examDate) data.examDate = new Date(data.examDate);
    return sendSuccess(res, await prisma.examSchedule.update({ where: { id }, data }), { message: 'Exam schedule updated.' });
  })
);

router.delete(
  '/exam-schedules/:id',
  requireRoles('ADMIN'),
  asyncHandler(async (req, res) => {
    const { id } = req.params;
    if (getDataMode() === 'demo-fallback') {
      const exists = demoStore.examSchedules.some((s) => s.id === id);
      if (!exists) throw new NotFoundError('Exam schedule not found.');
      demoStore.examSchedules = demoStore.examSchedules.filter((s) => s.id !== id);
      return sendSuccess(res, { id }, { message: 'Exam schedule removed.' });
    }
    await prisma.examSchedule.delete({ where: { id } });
    return sendSuccess(res, { id }, { message: 'Exam schedule removed.' });
  })
);

export default router;
