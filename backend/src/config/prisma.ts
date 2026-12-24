import { PrismaClient } from '@prisma/client';
import { env, isDatabaseConfigured } from './env';

export type DataMode = 'postgresql' | 'demo-fallback';

let activeDataMode: DataMode = isDatabaseConfigured ? 'postgresql' : 'demo-fallback';

export const prisma = new PrismaClient({
  log: env.NODE_ENV === 'development' ? ['error', 'warn'] : ['error'],
});

export function getDataMode(): DataMode {
  return activeDataMode;
}

export async function initializeDatabase(): Promise<DataMode> {
  if (!isDatabaseConfigured) {
    if (!env.ENABLE_DEMO_FALLBACK) {
      console.error(
        '[Campus360] FATAL: DATABASE_URL is missing and ENABLE_DEMO_FALLBACK is false.\n' +
          'Copy backend/.env.example to backend/.env and configure DATABASE_URL.\n' +
          'See config/credentials-guide.md for setup instructions.'
      );
      process.exit(1);
    }
    activeDataMode = 'demo-fallback';
    console.warn('========================================================================');
    console.warn('[Campus360] DATABASE_URL is not configured.');
    console.warn('[Campus360] Starting in DEMO-FALLBACK mode (in-memory seeded dataset).');
    console.warn('[Campus360] Changes persist ONLY for this server session.');
    console.warn('[Campus360] Configure backend/.env DATABASE_URL for PostgreSQL persistence.');
    console.warn('[Campus360] See config/credentials-guide.md for instructions.');
    console.warn('========================================================================');
    return activeDataMode;
  }

  try {
    await prisma.$connect();
    await prisma.$queryRaw`SELECT 1`;
    activeDataMode = 'postgresql';
    console.log('[Campus360] Connected to PostgreSQL database via Prisma ORM.');
    return activeDataMode;
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    if (!env.ENABLE_DEMO_FALLBACK) {
      console.error(`[Campus360] FATAL: Could not connect to PostgreSQL: ${message}`);
      process.exit(1);
    }
    activeDataMode = 'demo-fallback';
    console.warn('========================================================================');
    console.warn(`[Campus360] WARNING: Failed to connect to PostgreSQL (${message}).`);
    console.warn('[Campus360] Falling back to DEMO-FALLBACK mode (in-memory seeded dataset).');
    console.warn('[Campus360] Verify DATABASE_URL and database availability.');
    console.warn('========================================================================');
    return activeDataMode;
  }
}
