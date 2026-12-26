import { NextFunction, Request, Response } from 'express';
import { ZodError } from 'zod';
import { MulterError } from 'multer';
import { AppError } from '../utils/errors';
import { env } from '../config/env';

export function notFoundHandler(req: Request, res: Response) {
  res.status(404).json({
    success: false,
    error: `Route not found: ${req.method} ${req.originalUrl}`,
  });
}

export function errorHandler(
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction
) {
  if (err instanceof AppError) {
    return res.status(err.statusCode).json({
      success: false,
      error: err.message,
      ...(err.details ? { details: err.details } : {}),
    });
  }

  if (err instanceof ZodError) {
    return res.status(422).json({
      success: false,
      error: 'Validation failed',
      details: err.issues.map((i) => ({ field: i.path.join('.'), message: i.message })),
    });
  }

  if (err instanceof MulterError) {
    const message =
      err.code === 'LIMIT_FILE_SIZE'
        ? 'Uploaded file exceeds the 5 MB limit.'
        : err.message;
    return res.status(400).json({ success: false, error: message });
  }

  const prismaErr = err as { code?: string; name?: string; message?: string; meta?: { field_name?: string; constraint?: string } };
  const errMsg = String(prismaErr?.message || '');
  if (prismaErr?.code === 'P2002') {
    return res.status(409).json({
      success: false,
      error: 'A record with this unique value already exists.',
    });
  }
  if (prismaErr?.code === 'P2003') {
    return res.status(409).json({
      success: false,
      error: 'Cannot delete or modify this record because other records reference it. Remove or reassign dependent records first.',
    });
  }
  if (prismaErr?.code === 'P2025') {
    return res.status(404).json({
      success: false,
      error: 'The requested record was not found.',
    });
  }
  const isDbTransient =
    ['P1001', 'P1002', 'P1008', 'P1017', 'P2024', 'P2028'].includes(String(prismaErr?.code || '')) ||
    prismaErr?.name === 'PrismaClientInitializationError' ||
    /Server has closed the connection|Can't reach database server|ConnectionReset|Timed out fetching a new connection|EMAXCONNSESSION|max clients reached|MaxClientsInSessionMode|too many clients/i.test(errMsg);
  if (isDbTransient) {
    console.warn(`[Campus360 DB Transient] ${prismaErr?.code || prismaErr?.name || 'disconnect'}`);
    return res.status(503).json({
      success: false,
      error: 'Database connection was interrupted. Please retry in a few seconds.',
    });
  }

  // Never leak raw Prisma invocation snippets or server filesystem paths to clients
  const safeClientMessage =
    /Invalid `prisma\.|[A-Z]:\\|\/src\/|PrismaClient/i.test(errMsg)
      ? 'An unexpected server error occurred. Please try again.'
      : err instanceof Error
      ? err.message
      : 'An unexpected server error occurred.';
  console.error('[Campus360 Error]', err);
  return res.status(500).json({
    success: false,
    error: env.NODE_ENV === 'production' ? 'Internal server error' : safeClientMessage,
  });
}

export function asyncHandler(
  fn: (req: Request, res: Response, next: NextFunction) => Promise<unknown>
) {
  return (req: Request, res: Response, next: NextFunction) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}
