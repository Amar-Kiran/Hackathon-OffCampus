import path from 'path';
import express from 'express';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import morgan from 'morgan';
import { env, getAllowedOrigins, isDatabaseConfigured } from './config/env';
import { getDataMode, prisma } from './config/prisma';
import { getStorageMode, uploadFile } from './config/storage';
import { demoStore } from './data/demoStore';
import { requireAuth, requireRoles } from './middleware/auth';
import { asyncHandler, errorHandler, notFoundHandler } from './middleware/errorHandler';
import { uploadMiddleware } from './middleware/upload';
import { sendSuccess } from './utils/apiResponse';
import { AppError } from './utils/errors';

import authRouter from './modules/auth/auth.routes';
import studentsRouter from './modules/students/students.routes';
import teachersRouter from './modules/teachers/teachers.routes';
import adminRouter from './modules/admin/admin.routes';
import superAdminRouter from './modules/superAdmin/superAdmin.routes';
import wardenRouter from './modules/warden/warden.routes';
import securityGuardRouter from './modules/securityGuard/securityGuard.routes';
import notificationsRouter from './modules/notifications/notifications.routes';
import attendanceRouter from './modules/attendance/attendance.routes';
import outpassRouter from './modules/outpass/outpass.routes';
import complaintsRouter from './modules/complaints/complaints.routes';
import eventsRouter from './modules/events/events.routes';
import announcementsRouter from './modules/announcements/announcements.routes';
import marksRouter from './modules/marks/marks.routes';
import examsRouter from './modules/exams/exams.routes';
import campusRouter from './modules/campus/campus.routes';

const app = express();

// Trust Vercel's reverse proxy so express-rate-limit & req.ip see the real client IP
app.set('trust proxy', 1);

app.use(
  helmet({
    crossOriginResourcePolicy: { policy: 'cross-origin' },
  })
);

const allowedOrigins = getAllowedOrigins();
app.use(
  cors((req, cb) => {
    const origin = req.header('origin');
    const host = (req.header('x-forwarded-host') || req.header('host') || '').split(',')[0].trim();
    let isSameOrigin = false;
    if (origin && host) {
      try {
        isSameOrigin = new URL(origin).host === host;
      } catch {
        isSameOrigin = false;
      }
    }
    if (
      !origin ||
      isSameOrigin ||
      allowedOrigins.includes('*') ||
      allowedOrigins.includes(origin) ||
      env.NODE_ENV === 'development'
    ) {
      cb(null, { origin: true, credentials: true });
      return;
    }
    cb(new AppError(`Origin ${origin} not allowed by CORS`, 403));
  })
);

app.use(express.json({ limit: '2mb' }));
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());
if (env.NODE_ENV !== 'test') {
  app.use(morgan('dev'));
}

// Serve local upload fallback directory in non-serverless environments
if (!process.env.VERCEL) {
  app.use('/uploads', express.static(path.resolve(process.cwd(), 'uploads')));
}

// Public health & runtime status endpoint
app.get('/api/health', (_req, res) => {
  const dbMissingInProd = !isDatabaseConfigured && !env.ENABLE_DEMO_FALLBACK;
  if (dbMissingInProd) {
    return res.status(503).json({
      success: false,
      data: {
        status: 'misconfigured',
        service: 'Campus360 API',
        dataMode: 'unconfigured',
        database: 'missing-database-url',
        storage: getStorageMode(),
        serverTime: new Date().toISOString(),
      },
      error: 'DATABASE_URL is required in production. Configure it in Vercel Environment Variables.',
    });
  }
  return sendSuccess(res, {
    status: 'ok',
    service: 'Campus360 API',
    dataMode: getDataMode(),
    database: getDataMode() === 'postgresql' ? 'connected' : 'unconfigured-demo-fallback',
    storage: getStorageMode(),
    authMode: 'jwt-httponly-cookie (database-backed bcrypt + RBAC)',
    serverTime: new Date().toISOString(),
  });
});

// Fail loudly on serverless/production if DATABASE_URL was omitted (never silently serve ephemeral demo data)
app.use('/api', (_req, _res, next) => {
  if (!isDatabaseConfigured && !env.ENABLE_DEMO_FALLBACK) {
    next(new AppError('Database is not configured. Set DATABASE_URL in environment variables.', 503));
    return;
  }
  next();
});

// Public branding endpoint for the Login page (non-sensitive display info only)
app.get(
  '/api/public/branding',
  asyncHandler(async (_req, res) => {
    if (getDataMode() === 'demo-fallback') {
      return sendSuccess(res, demoStore.dashboardContent);
    }
    const content = await prisma.dashboardContent.findUnique({ where: { key: 'main' } });
    return sendSuccess(res, content || demoStore.dashboardContent);
  })
);

// Public authentication endpoints
app.use('/api/auth', authRouter);

// ---------------------------------------------------------------------------
// All routes below REQUIRE verified authentication (HTTP-only session cookie)
// ---------------------------------------------------------------------------
app.use('/api', requireAuth);

// Unified file upload endpoint (authenticated users only)
app.post(
  '/api/upload',
  uploadMiddleware.single('file'),
  asyncHandler(async (req, res) => {
    if (!req.file) {
      throw new AppError('No file provided. Send multipart form field "file".', 400);
    }
    const folder = String(req.body?.folder || req.query?.folder || 'general');
    const stored = await uploadFile(req.file, folder);
    return sendSuccess(res, stored, { statusCode: 201, message: 'File uploaded successfully.' });
  })
);

// Protected feature module routes with role authorization
app.use('/api/students', requireRoles('STUDENT', 'TEACHER', 'ADMIN', 'WARDEN'), studentsRouter);
app.use('/api/teachers', requireRoles('TEACHER', 'ADMIN'), teachersRouter);
app.use('/api/admin', (req, res, next) => {
  if (
    req.method === 'GET' &&
    ['/dashboard-content', '/departments', '/classes', '/subjects'].includes(req.path)
  ) {
    return next();
  }
  return requireRoles('ADMIN')(req, res, next);
}, adminRouter, superAdminRouter);
app.use('/api/warden', requireRoles('WARDEN', 'ADMIN'), wardenRouter);
app.use('/api/security-guard', (req, res, next) => {
  if (req.method === 'GET' && req.path === '/guards') {
    return requireRoles('SECURITY_GUARD', 'ADMIN')(req, res, next);
  }
  return requireRoles('SECURITY_GUARD', 'ADMIN')(req, res, next);
}, securityGuardRouter);
app.use('/api/attendance', attendanceRouter);
app.use('/api/outpasses', outpassRouter);
app.use('/api/complaints', complaintsRouter);
app.use('/api/events', eventsRouter);
app.use('/api/announcements', announcementsRouter);
app.use('/api/marks', marksRouter);
app.use('/api', examsRouter);
app.use('/api/campus', campusRouter);
app.use('/api/notifications', notificationsRouter);

app.use(notFoundHandler);
app.use(errorHandler);

export default app;
