import { NextFunction, Request, Response } from 'express';

export type DemoRole = 'STUDENT' | 'TEACHER' | 'ADMIN' | 'WARDEN' | 'SECURITY_GUARD';

export interface RequestContext {
  role: DemoRole;
  userId?: string;
  isDemoContext: true;
}

declare global {
  namespace Express {
    interface Request {
      roleContext?: RequestContext;
    }
  }
}

const VALID_ROLES = new Set<DemoRole>(['STUDENT', 'TEACHER', 'ADMIN', 'WARDEN', 'SECURITY_GUARD']);

/**
 * DEMO ROLE CONTEXT MIDDLEWARE (NOT AUTHENTICATION / NOT SECURITY)
 * ----------------------------------------------------------------
 * In the Core MVP, users select a role on the landing page with no login.
 * This middleware reads optional demo headers (`x-demo-role`, `x-demo-user-id`)
 * strictly to personalize demo workflows and validate business rules such as
 * teacher-to-subject ownership.
 *
 * Future Auth Phase: Replace this middleware with JWT verification and
 * database-backed RBAC authorization middleware.
 */
export function attachDemoRoleContext(req: Request, _res: Response, next: NextFunction) {
  const rawRole = String(req.header('x-demo-role') || 'ADMIN').toUpperCase() as DemoRole;
  const role: DemoRole = VALID_ROLES.has(rawRole) ? rawRole : 'ADMIN';
  const userId = req.header('x-demo-user-id') || undefined;

  req.roleContext = {
    role,
    userId,
    isDemoContext: true,
  };
  next();
}
