import 'dotenv/config';
import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { handleApiRequest } from './server/apiHandler.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = Number(process.env.PORT || 3000);

async function createApp() {
  const app = express();
  const isProd = process.env.NODE_ENV === 'production';

  app.set('trust proxy', 1);

  // Delegate all /api/* routes to the shared Web Standard handler used by both
  // Express (AI Studio / Node) and Cloudflare Workers (worker.ts).
  app.use('/api', express.raw({ type: '*/*', limit: '64kb' }), async (req, res, next) => {
    try {
      const protocol = req.protocol || 'http';
      const host = req.get('host') || `localhost:${PORT}`;
      const url = `${protocol}://${host}${req.originalUrl}`;

      const headers = new Headers();
      for (const [key, value] of Object.entries(req.headers)) {
        if (Array.isArray(value)) {
          headers.set(key, value.join(', '));
        } else if (typeof value === 'string') {
          headers.set(key, value);
        }
      }

      const method = req.method.toUpperCase();
      const hasBody = method !== 'GET' && method !== 'HEAD';
      const bodyBuffer =
        hasBody && Buffer.isBuffer(req.body) && req.body.length > 0 ? req.body : undefined;

      const webRequest = new Request(url, {
        method,
        headers,
        body: bodyBuffer ? new Uint8Array(bodyBuffer) : undefined,
      });

      const webResponse = await handleApiRequest(webRequest, {
        geminiApiKey: process.env.GEMINI_API_KEY,
        nvidiaApiKey: process.env.NVIDIA_API_KEY || process.env.NVIDIA_NIM_API_KEY,
        nvidiaModelOverrides: {
          NVIDIA_NEMOTRON_MODEL: process.env.NVIDIA_NEMOTRON_MODEL,
          NVIDIA_MINIMAX_MODEL: process.env.NVIDIA_MINIMAX_MODEL,
          NVIDIA_DEEPSEEK_MODEL: process.env.NVIDIA_DEEPSEEK_MODEL,
        },
        adminEmails: process.env.ADMIN_EMAILS,
        emailConfig: {
          resendApiKey: process.env.RESEND_API_KEY,
          resendFromEmail: process.env.RESEND_FROM_EMAIL,
          resendReplyTo: process.env.RESEND_REPLY_TO,
          appUrl: process.env.APP_URL,
        },
        clientIp: req.ip || 'unknown',
        runtime: 'node-express',
      });

      res.status(webResponse.status);
      webResponse.headers.forEach((value, key) => {
        res.setHeader(key, value);
      });
      const responseBuffer = Buffer.from(await webResponse.arrayBuffer());
      res.send(responseBuffer);
    } catch (err) {
      next(err);
    }
  });

  app.use(
    '/api',
    (
      err: { status?: number; type?: string },
      _req: express.Request,
      res: express.Response,
      next: express.NextFunction
    ) => {
      if (err?.status === 413 || err?.type === 'entity.too.large') {
        res.status(413).json({ error: 'Request payload too large (max 64KB).' });
        return;
      }
      next(err);
    }
  );

  // -------------------------------------------------------------------------
  // Frontend Serving: Vite Middleware (dev) or Built Static Assets (prod)
  // -------------------------------------------------------------------------
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  return app;
}

createApp()
  .then((app) => {
    app.listen(PORT, '0.0.0.0', () => {
      console.log(`RankSignal full-stack server running on http://0.0.0.0:${PORT}`);
    });
  })
  .catch((err) => {
    console.error('Failed to start RankSignal server:', err);
    process.exit(1);
  });
