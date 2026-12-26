import { Router } from 'express';
import { z } from 'zod';
import { getDataMode, prisma } from '../../config/prisma';
import { demoStore } from '../../data/demoStore';
import { requireRoles } from '../../middleware/auth';
import { asyncHandler } from '../../middleware/errorHandler';
import { validateBody } from '../../middleware/validate';
import { sendSuccess } from '../../utils/apiResponse';
import { ForbiddenError, NotFoundError } from '../../utils/errors';
import { createNotificationsForRoles, createNotificationsForUsers } from '../notifications/notifications.service';

const router = Router();

const ANNOUNCEMENT_CATEGORIES = [
  'GENERAL',
  'CLASS',
  'ACADEMIC',
  'EXAMINATION',
  'DEPARTMENT',
  'HOSTEL',
  'PLACEMENT',
  'INTERNSHIP',
  'WORKSHOP',
  'EMERGENCY',
] as const;

const announcementSchema = z.object({
  title: z.string().trim().min(3).max(160),
  description: z.string().trim().min(5).max(2000),
  category: z.enum(ANNOUNCEMENT_CATEGORIES).default('GENERAL'),
  priority: z.enum(['NORMAL', 'IMPORTANT', 'URGENT']).default('NORMAL'),
  issuingBody: z.string().trim().min(2).max(120),
  departmentId: z.string().optional().nullable(),
  targetClassIds: z.array(z.string()).optional().default([]),
  relevantDate: z.string().optional().nullable(),
  externalLink: z
    .string()
    .trim()
    .optional()
    .nullable()
    .refine((v) => !v || /^https?:\/\//i.test(v), { message: 'External link must start with http:// or https://.' }),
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
    const requestedRole = String(req.query.role || '').trim().toUpperCase();
    const effectiveRole = req.user?.role === 'STUDENT' ? 'STUDENT' : requestedRole;
    const includeTeacherPosts = req.query.includeTeacherPosts === 'true';

    // Wardens no longer have an Announcements feed — return empty list cleanly
    if (req.user?.role === 'WARDEN') {
      return sendSuccess(res, []);
    }

    if (getDataMode() === 'demo-fallback') {
      let items = [...demoStore.announcements];
      if (category) items = items.filter((a) => a.category === category);
      if (priority) items = items.filter((a) => a.priority === priority);
      if (effectiveRole) {
        items = items.filter((a) => !a.targetRoles?.length || a.targetRoles.includes(effectiveRole));
      }
      return sendSuccess(
        res,
        items.sort((a, b) => new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime())
      );
    }

    // Student scoping: match targetRoles, departmentId, and targetClassIds when specified
    let studentDeptId: string | null = null;
    let studentClassIds: string[] = [];
    if (req.user?.role === 'STUDENT' && req.user.studentProfileId) {
      const sp = await prisma.studentProfile.findUnique({
        where: { id: req.user.studentProfileId },
        select: { departmentId: true, enrollments: { select: { classId: true } } },
      });
      studentDeptId = sp?.departmentId || null;
      studentClassIds = (sp?.enrollments || []).map((e) => e.classId);
    }

    const items = await prisma.announcement.findMany({
      where: {
        ...(category ? { category: category as any } : {}),
        ...(priority ? { priority: priority as any } : {}),
        ...(req.user?.role === 'ADMIN' && !includeTeacherPosts
          ? {
              // Keep Admin feed focused on Admin/institutional announcements unless moderating teacher posts
              OR: [{ targetRoles: { isEmpty: true } }, { targetRoles: { has: 'ADMIN' } }],
            }
          : effectiveRole && req.user?.role !== 'TEACHER'
          ? { OR: [{ targetRoles: { isEmpty: true } }, { targetRoles: { has: effectiveRole as any } }] }
          : req.user?.role === 'TEACHER'
          ? {
              OR: [
                { createdById: req.user.id },
                { targetRoles: { isEmpty: true } },
                { targetRoles: { has: 'TEACHER' } },
              ],
            }
          : {}),
      },
      include: { attachments: true, department: true },
      orderBy: { publishedAt: 'desc' },
    });

    const filtered =
      req.user?.role === 'STUDENT'
        ? items.filter((a) => {
            // If announcement targets specific classes, student must be enrolled in one of them
            if (a.targetClassIds && a.targetClassIds.length > 0) {
              if (!studentClassIds.some((cid) => a.targetClassIds.includes(cid))) return false;
            }
            // If announcement targets a specific department, student must belong to it
            if (a.departmentId && studentDeptId && a.departmentId !== studentDeptId) {
              return false;
            }
            return true;
          })
        : items;

    return sendSuccess(res, filtered);
  })
);

router.post(
  '/',
  requireRoles('ADMIN', 'TEACHER'),
  validateBody(announcementSchema),
  asyncHandler(async (req, res) => {
    const { attachment, relevantDate, externalLink, targetClassIds, ...data } = req.body;
    const isTeacher = req.user?.role === 'TEACHER';
    const createdById = req.user?.id || null;
    const issuingBody = data.issuingBody || (isTeacher ? `${req.user!.fullName} (Faculty)` : 'Administration Office');

    // Teacher announcements are strictly delivered to STUDENTS only (not Admin or Warden feeds)
    const targetRoles = isTeacher
      ? ['STUDENT']
      : data.targetRoles?.length
      ? data.targetRoles
      : ['STUDENT', 'TEACHER', 'ADMIN', 'SECURITY_GUARD'];

    const parsedDate = relevantDate ? new Date(relevantDate) : null;
    const validDate = parsedDate && !Number.isNaN(parsedDate.getTime()) ? parsedDate : null;

    let item: any;
    if (getDataMode() === 'demo-fallback') {
      item = {
        id: demoStore.makeId('ann'),
        ...data,
        issuingBody,
        createdById,
        departmentId: data.departmentId || null,
        targetClassIds: targetClassIds || [],
        relevantDate: validDate?.toISOString() || null,
        externalLink: externalLink || null,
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
          targetClassIds: targetClassIds || [],
          relevantDate: validDate,
          externalLink: externalLink || null,
          targetRoles: targetRoles as any,
          ...(attachment ? { attachments: { create: [attachment] } } : {}),
        },
        include: { attachments: true, department: true },
      });
    }

    // Scoped student notifications for teacher posts; role-based for Admin posts
    if (getDataMode() !== 'demo-fallback' && isTeacher) {
      const studentUsers = await prisma.studentProfile.findMany({
        where: {
          ...(data.departmentId ? { departmentId: data.departmentId } : {}),
          ...(targetClassIds && targetClassIds.length > 0
            ? { enrollments: { some: { classId: { in: targetClassIds } } } }
            : {}),
        },
        select: { userId: true },
      });
      if (studentUsers.length > 0) {
        await createNotificationsForUsers(
          studentUsers.map((s) => s.userId),
          {
            title: `${data.priority === 'URGENT' ? 'URGENT: ' : ''}${data.title}`,
            message: `${issuingBody} posted a ${data.category.toLowerCase()} update${validDate ? ` (Date: ${validDate.toISOString().slice(0, 10)})` : ''}.`,
            category: 'ANNOUNCEMENT',
            linkPath: '/student/announcements',
            dedupeKey: `ann:${item.id}`,
          }
        );
      }
    } else {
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
    }

    return sendSuccess(res, item, { statusCode: 201, message: 'Announcement published.' });
  })
);

router.put(
  '/:id',
  requireRoles('ADMIN', 'TEACHER'),
  validateBody(announcementSchema.partial()),
  asyncHandler(async (req, res) => {
    const { id } = req.params;
    const { attachment: _att, relevantDate, ...data } = req.body;
    const isTeacher = req.user?.role === 'TEACHER';

    const updatePayload: any = { ...data };
    if (relevantDate !== undefined) {
      updatePayload.relevantDate = relevantDate ? new Date(relevantDate) : null;
    }
    if (isTeacher) {
      updatePayload.targetRoles = ['STUDENT'];
    }

    if (getDataMode() === 'demo-fallback') {
      const a = demoStore.announcements.find((x) => x.id === id);
      if (!a) throw new NotFoundError('Announcement not found.');
      if (isTeacher && a.createdById !== req.user?.id) {
        throw new ForbiddenError('Teachers can only edit their own announcements.');
      }
      Object.assign(a, updatePayload);
      return sendSuccess(res, a, { message: 'Announcement updated.' });
    }
    const existing = await prisma.announcement.findUnique({ where: { id } });
    if (!existing) throw new NotFoundError('Announcement not found.');
    if (isTeacher && existing.createdById !== req.user?.id) {
      throw new ForbiddenError('Teachers can only edit their own announcements.');
    }
    const updated = await prisma.announcement.update({
      where: { id },
      data: updatePayload,
      include: { attachments: true, department: true },
    });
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
