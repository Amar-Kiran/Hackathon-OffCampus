import { Router } from 'express';
import { z } from 'zod';
import { getDataMode, prisma } from '../../config/prisma';
import { demoStore } from '../../data/demoStore';
import { requireRoles } from '../../middleware/auth';
import { asyncHandler } from '../../middleware/errorHandler';
import { validateBody } from '../../middleware/validate';
import { sendSuccess } from '../../utils/apiResponse';
import { ForbiddenError, NotFoundError } from '../../utils/errors';
import { createNotificationsForRoles } from '../notifications/notifications.service';

const router = Router();

const announcementSchema = z.object({
  title: z.string().min(3).max(160),
  description: z.string().min(5).max(2000),
  category: z.enum(['GENERAL', 'ACADEMIC', 'EXAMINATION', 'DEPARTMENT', 'HOSTEL', 'PLACEMENT', 'EMERGENCY']).default('GENERAL'),
  priority: z.enum(['NORMAL', 'IMPORTANT', 'URGENT']).default('NORMAL'),
  issuingBody: z.string().min(2).max(120),
  departmentId: z.string().optional().nullable(),
  targetRoles: z.array(z.enum(['STUDENT', 'TEACHER', 'ADMIN', 'WARDEN', 'SECURITY_GUARD'])).optional(),
  attachment: z
    .object({
      fileName: z.string(),
      fileUrl: z.string(),
      mimeType: z.string().optional(),
    })
    .optional(),
});

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const category = String(req.query.category || '').trim();
    const priority = String(req.query.priority || '').trim();
    const role = String(req.query.role || '').trim().toUpperCase();

    if (getDataMode() === 'demo-fallback') {
      let items = [...demoStore.announcements];
      if (category) items = items.filter((a) => a.category === category);
      if (priority) items = items.filter((a) => a.priority === priority);
      if (role) items = items.filter((a) => !a.targetRoles?.length || a.targetRoles.includes(role));
      return sendSuccess(
        res,
        items.sort((a, b) => new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime())
      );
    }

    const items = await prisma.announcement.findMany({
      where: {
        ...(category ? { category: category as any } : {}),
        ...(priority ? { priority: priority as any } : {}),
        ...(role ? { OR: [{ targetRoles: { isEmpty: true } }, { targetRoles: { has: role as any } }] } : {}),
      },
      include: { attachments: true, department: true },
      orderBy: { publishedAt: 'desc' },
    });
    return sendSuccess(res, items);
  })
);

router.post(
  '/',
  requireRoles('ADMIN', 'TEACHER'),
  validateBody(announcementSchema),
  asyncHandler(async (req, res) => {
    const { attachment, ...data } = req.body;
    const isTeacher = req.user?.role === 'TEACHER';
    const createdById = req.user?.id || null;
    const issuingBody = data.issuingBody || (isTeacher ? `${req.user!.fullName} (Faculty)` : 'Administration Office');
    // Teachers target permitted classroom/academic audiences (or chosen roles excluding ADMIN-only override)
    const targetRoles = data.targetRoles?.length
      ? data.targetRoles
      : ['STUDENT', 'TEACHER', 'ADMIN', 'WARDEN', 'SECURITY_GUARD'];

    let item: any;
    if (getDataMode() === 'demo-fallback') {
      item = {
        id: demoStore.makeId('ann'),
        ...data,
        issuingBody,
        createdById,
        departmentId: data.departmentId || null,
        targetRoles,
        publishedAt: new Date().toISOString(),
        attachments: attachment ? [{ id: demoStore.makeId('att'), ...attachment }] : [],
      };
      demoStore.announcements.unshift(item);
    } else {
      item = await prisma.announcement.create({
        data: {
          ...data,
          issuingBody,
          createdById,
          departmentId: data.departmentId || null,
          targetRoles,
          ...(attachment ? { attachments: { create: [attachment] } } : {}),
        },
        include: { attachments: true },
      });
    }

    await createNotificationsForRoles(
      targetRoles as any,
      {
        title: `${data.priority === 'URGENT' ? 'URGENT: ' : ''}${data.title}`,
        message: `${issuingBody} published a new ${data.category.toLowerCase()} announcement.`,
        category: 'ANNOUNCEMENT',
        module: 'announcements',
      },
      createdById || undefined
    );

    return sendSuccess(res, item, { statusCode: 201, message: 'Announcement published.' });
  })
);

router.put(
  '/:id',
  requireRoles('ADMIN', 'TEACHER'),
  validateBody(announcementSchema.partial()),
  asyncHandler(async (req, res) => {
    const { id } = req.params;
    const { attachment: _att, ...data } = req.body;
    if (getDataMode() === 'demo-fallback') {
      const a = demoStore.announcements.find((x) => x.id === id);
      if (!a) throw new NotFoundError('Announcement not found.');
      if (req.user?.role === 'TEACHER' && a.createdById !== req.user.id) {
        throw new ForbiddenError('Teachers can only edit their own announcements.');
      }
      Object.assign(a, data);
      return sendSuccess(res, a, { message: 'Announcement updated.' });
    }
    const existing = await prisma.announcement.findUnique({ where: { id } });
    if (!existing) throw new NotFoundError('Announcement not found.');
    if (req.user?.role === 'TEACHER' && existing.createdById !== req.user.id) {
      throw new ForbiddenError('Teachers can only edit their own announcements.');
    }
    const updated = await prisma.announcement.update({ where: { id }, data });
    return sendSuccess(res, updated, { message: 'Announcement updated.' });
  })
);

router.delete(
  '/:id',
  requireRoles('ADMIN', 'TEACHER'),
  asyncHandler(async (req, res) => {
    const { id } = req.params;
    if (getDataMode() === 'demo-fallback') {
      const a = demoStore.announcements.find((x) => x.id === id);
      if (!a) throw new NotFoundError('Announcement not found.');
      if (req.user?.role === 'TEACHER' && a.createdById !== req.user.id) {
        throw new ForbiddenError('Teachers can only delete their own announcements.');
      }
      demoStore.announcements = demoStore.announcements.filter((x) => x.id !== id);
      return sendSuccess(res, { id }, { message: 'Announcement deleted.' });
    }
    const existing = await prisma.announcement.findUnique({ where: { id } });
    if (!existing) throw new NotFoundError('Announcement not found.');
    if (req.user?.role === 'TEACHER' && existing.createdById !== req.user.id) {
      throw new ForbiddenError('Teachers can only delete their own announcements.');
    }
    await prisma.announcement.delete({ where: { id } });
    return sendSuccess(res, { id }, { message: 'Announcement deleted.' });
  })
);

export default router;
