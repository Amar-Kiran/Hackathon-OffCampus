import { PrismaClient } from '@prisma/client';
import { env, isDatabaseConfigured } from './env';

export type DataMode = 'postgresql' | 'demo-fallback';

let activeDataMode: DataMode = isDatabaseConfigured ? 'postgresql' : 'demo-fallback';

const globalForPrisma = globalThis as unknown as {
  campus360Prisma?: PrismaClient;
};

/**
 * Normalizes DATABASE_URL for serverless deployments (Vercel) so a single warm
 * instance cannot exhaust Supabase pooler connections (`EMAXCONNSESSION` / `P2024`)
 * or fail with prepared-statement conflicts on Transaction Pooler (port 6543).
 */
export function normalizeDatabaseUrlForRuntime(rawUrl: string): string {
  if (!rawUrl || !rawUrl.trim()) return rawUrl;
  try {
    const u = new URL(rawUrl.trim());
    const isServerless = Boolean(process.env.VERCEL);
    const isPoolerHost = u.hostname.includes('pooler.supabase.com');
    const isTransactionPort = u.port === '6543';

    if (isTransactionPort && !u.searchParams.has('pgbouncer')) {
      u.searchParams.set('pgbouncer', 'true');
    }
    if (isServerless && !u.searchParams.has('connection_limit')) {
      u.searchParams.set('connection_limit', '1');
    }
    if ((isPoolerHost || isTransactionPort) && !u.searchParams.has('sslmode')) {
      u.searchParams.set('sslmode', 'require');
    }
    if (isServerless && !u.searchParams.has('pool_timeout')) {
      u.searchParams.set('pool_timeout', '30');
    }
    return u.toString();
  } catch {
    return rawUrl;
  }
}

const runtimeDatabaseUrl = isDatabaseConfigured
  ? normalizeDatabaseUrlForRuntime(env.DATABASE_URL)
  : '';

export const prisma =
  globalForPrisma.campus360Prisma ??
  new PrismaClient({
    ...(runtimeDatabaseUrl ? { datasources: { db: { url: runtimeDatabaseUrl } } } : {}),
    log: env.NODE_ENV === 'development' ? ['error', 'warn'] : ['error'],
    transactionOptions: {
      maxWait: 15_000,
      timeout: 25_000,
    },
  });

// Reuse a single PrismaClient across warm Vercel serverless invocations & dev reloads
if (!globalForPrisma.campus360Prisma) {
  globalForPrisma.campus360Prisma = prisma;
}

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

  let lastErr: unknown;
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      await prisma.$connect();
      await prisma.$queryRaw`SELECT 1`;
      activeDataMode = 'postgresql';
      console.log(`[Campus360] Connected to PostgreSQL database via Prisma ORM (attempt ${attempt}).`);
      return activeDataMode;
    } catch (err) {
      lastErr = err;
      console.warn(`[Campus360] PostgreSQL connection attempt ${attempt}/3 failed — retrying...`);
      await new Promise((r) => setTimeout(r, 2000));
    }
  }

  {
    const message = lastErr instanceof Error ? lastErr.message : String(lastErr);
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
