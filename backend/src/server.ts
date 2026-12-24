import app from './app';
import { env } from './config/env';
import { initializeDatabase } from './config/prisma';
import { getStorageMode } from './config/storage';

async function bootstrap() {
  const dataMode = await initializeDatabase();

  app.listen(env.PORT, () => {
    console.log(`[Campus360] Backend listening on http://localhost:${env.PORT}`);
    console.log(`[Campus360] Health check:      http://localhost:${env.PORT}/api/health`);
    console.log(`[Campus360] Data mode:         ${dataMode}`);
    console.log(`[Campus360] Storage mode:      ${getStorageMode()}`);
    console.log(`[Campus360] Auth mode:         Demo role selection (no login pages)`);
  });
}

bootstrap().catch((err) => {
  console.error('[Campus360] Failed to start server:', err);
  process.exit(1);
});
