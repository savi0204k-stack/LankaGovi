import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { createLankaGoviApp } from './server/app.ts';
import { isPostgresConfigured } from './src/db/index.ts';
import { getOrCreateFirebaseUser } from './src/db/repository.ts';
import { requireAuth as requireFirebaseAuth, type AuthRequest as FirebaseAuthRequest } from './src/middleware/auth.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

async function startServer() {
  const app = createLankaGoviApp();

  // Firebase Auth ID token sync endpoint (Cloud SQL PostgreSQL)
  app.get('/api/firebase-session', requireFirebaseAuth, async (req: FirebaseAuthRequest, res) => {
    if (!isPostgresConfigured()) {
      res.status(503).json({ error: 'PostgreSQL is not configured on this server.' });
      return;
    }
    try {
      const uid = req.user!.uid;
      const email = req.user!.email ?? '';
      const user = await getOrCreateFirebaseUser(uid, email);
      res.json({ ok: true, uid: user.uid, email: user.email, role: user.role });
    } catch (err) {
      console.error('Firebase session sync error:', err instanceof Error ? err.message : err);
      res.status(500).json({ error: 'Database query failed. Please try again later.' });
    }
  });

  if (IS_PROD) {
    const distDir = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`LankaGovi server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start LankaGovi server:', err instanceof Error ? err.message : err);
  process.exit(1);
});
