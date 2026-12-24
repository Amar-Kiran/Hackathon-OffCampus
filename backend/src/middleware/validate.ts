import { NextFunction, Request, Response } from 'express';
import { ZodError, ZodSchema } from 'zod';
import { AppError } from '../utils/errors';

export function validateBody<T>(schema: ZodSchema<T>) {
  return (req: Request, _res: Response, next: NextFunction) => {
    const result = schema.safeParse(req.body);
    if (!result.success) {
      return next(
        new AppError(
          'Validation failed. Please check your input.',
          422,
          result.error.issues.map((i) => ({
            field: i.path.join('.'),
            message: i.message,
          }))
        )
      );
    }
    req.body = result.data;
    return next();
  };
}

export function formatZodError(err: ZodError) {
  return err.issues.map((i) => ({ field: i.path.join('.'), message: i.message }));
}
