import { getDataMode, prisma } from '../../config/prisma';
import { demoStore } from '../../data/demoStore';
import { AppRole } from '../../middleware/auth';

export interface NotificationInput {
  userId: string;
  title: string;
  message: string;
  category?: string;
  linkPath?: string | null;
  outpassRequestId?: string | null;
  dedupeKey?: string | null;
}

/**
 * Modular Notification Dispatcher
 * Currently writes in-app notifications to PostgreSQL (or demo-fallback store).
 * Email and web-push delivery hooks can be plugged in right here later.
 * Uses dedupeKey (when supplied) to guarantee duplicate-notification prevention.
 * Never throws so notification failures never abort critical gate transactions.
 */
export async function createNotificationsForUsers(
  userIds: string[],
  payload: Omit<NotificationInput, 'userId'>
): Promise<void> {
  const uniqueIds = Array.from(new Set(userIds.filter(Boolean)));
  if (!uniqueIds.length) return;

  try {
    if (getDataMode() === 'demo-fallback') {
      const now = new Date().toISOString();
      for (const userId of uniqueIds) {
        const dk = payload.dedupeKey ? `${payload.dedupeKey}:${userId}` : null;
        if (dk && demoStore.notifications.some((n) => n.dedupeKey === dk)) continue;
        demoStore.notifications.unshift({
          id: demoStore.makeId('ntf'),
          userId,
          title: payload.title,
          message: payload.message,
          category: payload.category || 'GENERAL',
          linkPath: payload.linkPath || null,
          outpassRequestId: payload.outpassRequestId || null,
          dedupeKey: dk,
          isRead: false,
          readAt: null,
          createdAt: now,
        });
      }
      return;
    }

    await prisma.notification.createMany({
      data: uniqueIds.map((userId) => ({
        userId,
        title: payload.title,
        message: payload.message,
        category: payload.category || 'GENERAL',
        linkPath: payload.linkPath || null,
        outpassRequestId: payload.outpassRequestId || null,
        dedupeKey: payload.dedupeKey ? `${payload.dedupeKey}:${userId}` : null,
      })),
      skipDuplicates: true,
    });
  } catch (err) {
    console.warn('[Campus360] Notification dispatch skipped:', err instanceof Error ? err.message : err);
  }
}

export async function createNotificationsForRoles(
  roles: AppRole[],
  payload: Omit<NotificationInput, 'userId'> & { module?: 'outpass' | 'complaints' | 'announcements' | 'events' | 'attendance' | 'marks' | 'exams' },
  excludeUserId?: string
): Promise<void> {
  if (!roles.length) return;
  try {
    let targetUsers: Array<{ id: string; role: AppRole }> = [];
    if (getDataMode() === 'demo-fallback') {
      targetUsers = demoStore.users
        .filter((u) => u.isActive !== false && roles.includes(u.role))
        .map((u) => ({ id: u.id, role: u.role as AppRole }));
    } else {
      const users = await prisma.user.findMany({
        where: { isActive: true, role: { in: roles as any } },
        select: { id: true, role: true },
      });
      targetUsers = users.map((u) => ({ id: u.id, role: u.role as AppRole }));
    }
    if (excludeUserId) {
      targetUsers = targetUsers.filter((u) => u.id !== excludeUserId);
    }
    if (!targetUsers.length) return;

    const rows = targetUsers.map((u) => ({
      userId: u.id,
      title: payload.title,
      message: payload.message,
      category: payload.category || 'GENERAL',
      linkPath: payload.module ? getRoleLink(u.role, payload.module) : payload.linkPath || null,
      outpassRequestId: payload.outpassRequestId || null,
      dedupeKey: payload.dedupeKey ? `${payload.dedupeKey}:${u.id}` : null,
    }));

    if (getDataMode() === 'demo-fallback') {
      const now = new Date().toISOString();
      for (const r of rows) {
        if (r.dedupeKey && demoStore.notifications.some((n) => n.dedupeKey === r.dedupeKey)) continue;
        demoStore.notifications.unshift({
          id: demoStore.makeId('ntf'),
          ...r,
          isRead: false,
          readAt: null,
          createdAt: now,
        });
      }
      return;
    }

    await prisma.notification.createMany({ data: rows, skipDuplicates: true });
  } catch (err) {
    console.warn('[Campus360] Role notification dispatch skipped:', err instanceof Error ? err.message : err);
  }
}

export function getRoleLink(role: AppRole, module: 'outpass' | 'complaints' | 'announcements' | 'events' | 'attendance' | 'marks' | 'exams'): string {
  switch (module) {
    case 'outpass':
      return role === 'ADMIN' ? '/admin/outpasses' : role === 'WARDEN' ? '/warden/outpasses' : role === 'SECURITY_GUARD' ? '/security-guard/outpasses' : '/student/outpass';
    case 'complaints':
      return role === 'ADMIN' ? '/admin/complaints' : role === 'WARDEN' ? '/warden/complaints' : '/student/complaints';
    case 'announcements':
      if (role === 'TEACHER') return '/teacher/updates';
      if (role === 'ADMIN') return '/admin/announcements';
      if (role === 'WARDEN') return '/warden/announcements';
      if (role === 'SECURITY_GUARD') return '/security-guard';
      return '/student/announcements';
    case 'events':
      if (role === 'TEACHER') return '/teacher/events';
      if (role === 'ADMIN') return '/admin/events';
      if (role === 'WARDEN') return '/warden';
      if (role === 'SECURITY_GUARD') return '/security-guard';
      return '/student/events';
    case 'attendance':
      if (role === 'TEACHER') return '/teacher/attendance';
      if (role === 'ADMIN') return '/admin/attendance';
      return '/student/attendance';
    case 'marks':
      if (role === 'TEACHER') return '/teacher/marks';
      if (role === 'ADMIN') return '/admin/marks';
      return '/student/marks';
    case 'exams':
      if (role === 'ADMIN') return '/admin/exams';
      if (role === 'TEACHER') return '/teacher';
      return '/student/exams';
  }
}
