import app from './app';
import { env } from './config/env';
import { initializeDatabase } from './config/prisma';
import { getStorageMode } from './config/storage';
import { startOverdueScheduler, stopOverdueScheduler } from './modules/outpass/outpass.service';

async function bootstrap() {
  const dataMode = await initializeDatabase();
  startOverdueScheduler(60_000);

  const server = app.listen(env.PORT, () => {
    console.log(`[Campus360] Backend listening on http://localhost:${env.PORT}`);
    console.log(`[Campus360] Health check:      http://localhost:${env.PORT}/api/health`);
    console.log(`[Campus360] Data mode:         ${dataMode}`);
    console.log(`[Campus360] Storage mode:      ${getStorageMode()}`);
    console.log(`[Campus360] Auth mode:         jwt-httponly-cookie (database-backed bcrypt + RBAC)`);
  });

  const shutdown = () => {
    stopOverdueScheduler();
    server.close(() => process.exit(0));
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

bootstrap().catch((err) => {
  console.error('[Campus360] Failed to start server:', err);
  process.exit(1);
});
