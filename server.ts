import 'dotenv/config';
import express from 'express';
import path from 'path';
import { ensureMediaDir } from './server/1_video_generation/mediaStorage.ts';
import { MODEL_CONFIG } from './server/config/modelConfig.ts';
import { createApiRouter } from './server/routes/apiRouter.ts';

const PORT = Number(process.env.PORT) || 3000;

async function startServer(): Promise<void> {
  ensureMediaDir();
  const app = express();

  app.use(express.json({ limit: '25mb' }));
  app.use(MODEL_CONFIG.API_BASE_PREFIX, createApiRouter());

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`VidiPulse Studio listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
