import { Response } from 'express';

export function sendSuccess<T>(
  res: Response,
  data: T,
  options?: { message?: string; statusCode?: number; meta?: Record<string, unknown> }
) {
  return res.status(options?.statusCode ?? 200).json({
    success: true,
    ...(options?.message ? { message: options.message } : {}),
    data,
    ...(options?.meta ? { meta: options.meta } : {}),
  });
}

export function generateCode(prefix: string): string {
  const year = new Date().getFullYear();
  const rand = Math.floor(1000 + Math.random() * 9000);
  const stamp = Date.now().toString().slice(-3);
  return `${prefix}-${year}-${rand}${stamp}`.slice(0, 18);
}

export function computeGrade(percentage: number): string {
  if (percentage >= 90) return 'O';
  if (percentage >= 80) return 'A+';
  if (percentage >= 70) return 'A';
  if (percentage >= 60) return 'B+';
  if (percentage >= 50) return 'B';
  if (percentage >= 40) return 'C';
  return 'F';
}
