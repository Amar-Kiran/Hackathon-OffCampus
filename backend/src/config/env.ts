import dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config();

const envSchema = z.object({
  PORT: z.coerce.number().int().positive().default(5000),
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  FRONTEND_URL: z.string().default('http://localhost:5173'),
  DATABASE_URL: z.string().optional().default(''),
  // Optional at runtime: only required by Prisma CLI commands (migrate dev, db push, db pull)
  DIRECT_URL: z.string().optional().default(''),
  SUPABASE_URL: z.string().optional().default(''),
  SUPABASE_SERVICE_ROLE_KEY: z.string().optional().default(''),
  SUPABASE_STORAGE_BUCKET: z.string().optional().default('campus360-uploads'),
  JWT_SECRET: z.string().optional().default(''),
  ENABLE_DEMO_FALLBACK: z
    .string()
    .optional()
    .transform((v) => {
      if (v === undefined || v === '') {
        return process.env.NODE_ENV !== 'production' && !process.env.VERCEL;
      }
      return v.toLowerCase() === 'true';
    }),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error('[Campus360] Invalid environment configuration:');
  for (const issue of parsed.error.issues) {
    console.error(`  - ${issue.path.join('.')}: ${issue.message}`);
  }
  process.exit(1);
}

export const env = parsed.data;

export const isDatabaseConfigured = Boolean(env.DATABASE_URL && env.DATABASE_URL.trim().length > 0);
export const isSupabaseStorageConfigured = Boolean(
  env.SUPABASE_URL && env.SUPABASE_SERVICE_ROLE_KEY && env.SUPABASE_STORAGE_BUCKET
);

export function getAllowedOrigins(): string[] {
  const configured = env.FRONTEND_URL.split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  if (process.env.VERCEL_URL) {
    configured.push(`https://${process.env.VERCEL_URL}`);
  }
  if (process.env.VERCEL_PROJECT_PRODUCTION_URL) {
    configured.push(`https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`);
  }
  return Array.from(new Set(configured));
}
