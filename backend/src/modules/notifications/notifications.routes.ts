import { Router } from 'express';
import { getDataMode, prisma } from '../../config/prisma';
import { demoStore } from '../../data/demoStore';
import { asyncHandler } from '../../middleware/errorHandler';
import { sendSuccess } from '../../utils/apiResponse';
import { ForbiddenError, NotFoundError } from '../../utils/errors';

const router = Router();

// GET /api/notifications — current user's notifications + unread count
router.get(
  '/',
  asyncHandler(async (req, res) => {
    const userId = req.user!.id;
    const limit = Math.min(100, Math.max(1, Number(req.query.limit || 40)));

    if (getDataMode() === 'demo-fallback') {
      const items = demoStore.notifications
        .filter((n) => n.userId === userId)
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
        .slice(0, limit);
      const unreadCount = demoStore.notifications.filter((n) => n.userId === userId && !n.isRead).length;
      return sendSuccess(res, { items, unreadCount });
    }

    const [items, unreadCount] = await Promise.all([
      prisma.notification.findMany({
        where: { userId },
        orderBy: { createdAt: 'desc' },
        take: limit,
      }),
      prisma.notification.count({
        where: { userId, isRead: false },
      }),
    ]);

    return sendSuccess(res, { items, unreadCount });
  })
);

// PATCH /api/notifications/:id/read — mark single notification as read (ownership enforced)
router.patch(
  '/:id/read',
  asyncHandler(async (req, res) => {
    const { id } = req.params;
    const userId = req.user!.id;
    const now = new Date();

    if (getDataMode() === 'demo-fallback') {
      const n = demoStore.notifications.find((x) => x.id === id);
      if (!n) throw new NotFoundError('Notification not found.');
      if (n.userId !== userId) throw new ForbiddenError('Cannot modify another user notification.');
      n.isRead = true;
      n.readAt = now.toISOString();
      return sendSuccess(res, n, { message: 'Marked as read.' });
    }

    const existing = await prisma.notification.findUnique({ where: { id } });
    if (!existing) throw new NotFoundError('Notification not found.');
    if (existing.userId !== userId) throw new ForbiddenError('Cannot modify another user notification.');

    const updated = await prisma.notification.update({
      where: { id },
      data: { isRead: true, readAt: now },
    });
    return sendSuccess(res, updated, { message: 'Marked as read.' });
  })
);

// POST /api/notifications/read-all — mark all current user notifications as read
router.post(
  '/read-all',
  asyncHandler(async (req, res) => {
    const userId = req.user!.id;
    const now = new Date();

    if (getDataMode() === 'demo-fallback') {
      demoStore.notifications
        .filter((n) => n.userId === userId && !n.isRead)
        .forEach((n) => {
          n.isRead = true;
          n.readAt = now.toISOString();
        });
      return sendSuccess(res, { unreadCount: 0 }, { message: 'All notifications marked as read.' });
    }

    await prisma.notification.updateMany({
      where: { userId, isRead: false },
      data: { isRead: true, readAt: now },
    });
    return sendSuccess(res, { unreadCount: 0 }, { message: 'All notifications marked as read.' });
  })
);

export default router;
