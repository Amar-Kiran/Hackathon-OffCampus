import { NextFunction, Request, Response } from 'express';
import { getDataMode, prisma } from '../config/prisma';
import { demoStore } from '../data/demoStore';
import { SESSION_COOKIE_NAME, verifySessionToken } from '../utils/crypto';
import { AppError, ForbiddenError } from '../utils/errors';

export type AppRole = 'STUDENT' | 'TEACHER' | 'ADMIN' | 'WARDEN' | 'SECURITY_GUARD';

export interface AuthenticatedUser {
  id: string;
  email: string;
  fullName: string;
  role: AppRole;
  phone: string | null;
  avatarUrl: string | null;
  isActive: boolean;
  mustChangePassword: boolean;
  studentProfileId: string | null;
  teacherProfileId: string | null;
  securityGuardProfileId: string | null;
  profileLabel: string;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthenticatedUser;
    }
  }
}

function extractToken(req: Request): string | null {
  const cookieToken = req.cookies?.[SESSION_COOKIE_NAME];
  if (cookieToken && typeof cookieToken === 'string') return cookieToken;
  const authHeader = req.header('authorization');
  if (authHeader && authHeader.toLowerCase().startsWith('bearer ')) {
    return authHeader.slice(7).trim();
  }
  return null;
}

async function loadSafeUserInternal(
  userId: string
): Promise<{ user: AuthenticatedUser; passwordChangedAt: Date | null } | null> {
  if (getDataMode() === 'demo-fallback') {
    const u = demoStore.users.find((x) => x.id === userId);
    if (!u || u.isActive === false) return null;
    const sp = demoStore.studentProfiles.find((s) => s.userId === u.id);
    const tp = demoStore.teacherProfiles.find((t) => t.userId === u.id);
    const gp = demoStore.securityGuardProfiles.find((g) => g.userId === u.id);
    const dept = sp
      ? demoStore.departments.find((d) => d.id === sp.departmentId)
      : tp
      ? demoStore.departments.find((d) => d.id === tp.departmentId)
      : null;
    return {
      user: {
        id: u.id,
        email: u.email,
        fullName: u.fullName,
        role: u.role as AppRole,
        phone: u.phone || null,
        avatarUrl: u.avatarUrl || null,
        isActive: u.isActive !== false,
        mustChangePassword: Boolean(u.mustChangePassword),
        studentProfileId: sp?.id || null,
        teacherProfileId: tp?.id || null,
        securityGuardProfileId: gp?.id || null,
        profileLabel: sp
          ? `${sp.studentId} · ${dept?.code || ''} Year ${sp.year}`
          : tp
          ? `${tp.designation} · ${dept?.code || ''}`
          : gp
          ? `${gp.gateLocation} · ${gp.guardId}`
          : u.role === 'ADMIN'
          ? 'Campus Administrator'
          : 'Chief Hostel Warden',
      },
      passwordChangedAt: u.passwordChangedAt ? new Date(u.passwordChangedAt) : null,
    };
  }

  const u = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      email: true,
      fullName: true,
      role: true,
      phone: true,
      avatarUrl: true,
      isActive: true,
      mustChangePassword: true,
      passwordChangedAt: true,
      studentProfile: {
        select: { id: true, studentId: true, year: true, department: { select: { code: true } } },
      },
      teacherProfile: {
        select: { id: true, designation: true, department: { select: { code: true } } },
      },
      securityGuardProfile: {
        select: { id: true, guardId: true, gateLocation: true },
      },
    },
  });
  if (!u || !u.isActive) return null;

  return {
    user: {
      id: u.id,
      email: u.email,
      fullName: u.fullName,
      role: u.role as AppRole,
      phone: u.phone,
      avatarUrl: u.avatarUrl,
      isActive: u.isActive,
      mustChangePassword: u.mustChangePassword,
      studentProfileId: u.studentProfile?.id || null,
      teacherProfileId: u.teacherProfile?.id || null,
      securityGuardProfileId: u.securityGuardProfile?.id || null,
      profileLabel: u.studentProfile
        ? `${u.studentProfile.studentId} · ${u.studentProfile.department.code} Year ${u.studentProfile.year}`
        : u.teacherProfile
        ? `${u.teacherProfile.designation} · ${u.teacherProfile.department.code}`
        : u.securityGuardProfile
        ? `${u.securityGuardProfile.gateLocation} · ${u.securityGuardProfile.guardId}`
        : u.role === 'ADMIN'
        ? 'Campus Administrator'
        : 'Chief Hostel Warden',
    },
    passwordChangedAt: u.passwordChangedAt,
  };
}

export async function loadSafeUser(userId: string): Promise<AuthenticatedUser | null> {
  const result = await loadSafeUserInternal(userId);
  return result ? result.user : null;
}

export async function requireAuth(req: Request, _res: Response, next: NextFunction) {
  try {
    const token = extractToken(req);
    if (!token) {
      return next(new AppError('Authentication required. Please log in.', 401));
    }

    let payload;
    try {
      payload = verifySessionToken(token);
    } catch {
      return next(new AppError('Your session has expired or is invalid. Please log in again.', 401));
    }

    // Single DB query loads safe user profile + passwordChangedAt for session invalidation
    const loaded = await loadSafeUserInternal(payload.sub);
    if (!loaded) {
      return next(new AppError('Account not found or disabled.', 401));
    }

    // Invalidate sessions issued before a password change/reset
    if (loaded.passwordChangedAt && payload.iat) {
      const changedSec = Math.floor(loaded.passwordChangedAt.getTime() / 1000);
      if (payload.iat < changedSec) {
        return next(new AppError('Session invalidated due to password change. Please log in again.', 401));
      }
    }

    req.user = loaded.user;
    // Sync roleContext from verified DB user (never trust client-sent role header!)
    req.roleContext = {
      role: loaded.user.role,
      userId: loaded.user.id,
      isDemoContext: true,
    };
    return next();
  } catch (err) {
    return next(err);
  }
}

export function requireRoles(...allowed: AppRole[]) {
  return (req: Request, _res: Response, next: NextFunction) => {
    if (!req.user) {
      return next(new AppError('Authentication required. Please log in.', 401));
    }
    if (!allowed.includes(req.user.role)) {
      return next(
        new ForbiddenError(`Access denied. This action requires role: ${allowed.join(' or ')}.`)
      );
    }
    return next();
  };
}
