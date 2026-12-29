import type { IncomingMessage, ServerResponse } from 'node:http';

let cachedApp: ((req: IncomingMessage, res: ServerResponse) => void) | null = null;

export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  try {
    if (!cachedApp) {
      const { createLankaGoviApp } = await import('./app.ts');
      cachedApp = createLankaGoviApp();
    }
    await new Promise<void>((resolve, reject) => {
      res.once('finish', () => resolve());
      res.once('close', () => resolve());
      res.once('error', reject);
      try {
        cachedApp!(req, res);
      } catch (err) {
        reject(err);
      }
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.error('Vercel API handler crash:', err);
    if (!res.headersSent) {
      res.statusCode = 500;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.end(
        JSON.stringify({
          error: `Server startup error: ${message.slice(0, 180)}`,
        })
      );
    }
  }
}
