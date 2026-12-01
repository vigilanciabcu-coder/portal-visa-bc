import express from 'express';
import path from 'path';
import fs from 'fs';

const app = express();
app.use(express.json({ limit: '10mb' }));

function getPort(): number {
  const portArgIdx = process.argv.indexOf('--port');
  if (portArgIdx !== -1 && process.argv[portArgIdx + 1]) {
    const parsed = parseInt(process.argv[portArgIdx + 1], 10);
    if (!isNaN(parsed) && parsed !== 8080) return parsed;
  }
  if (process.env.PORT && process.env.PORT !== '8080') {
    const parsed = parseInt(process.env.PORT, 10);
    if (!isNaN(parsed)) return parsed;
  }
  return 3000;
}
const PORT = getPort();

let viteMiddleware: any = null;
let viteServerInstance: any = null;
let resolveViteReady!: () => void;
const viteReadyPromise = new Promise<void>((resolve) => {
  resolveViteReady = resolve;
});

let apiRouter: express.Router | null = null;
let routesPromise: Promise<express.Router> | null = null;

function ensureApiRoutes(): Promise<express.Router> {
  if (!routesPromise) {
    routesPromise = import('./serverRoutes.ts').then((mod) => {
      apiRouter = mod.createServerApiRouter();
      return apiRouter;
    });
  }
  return routesPromise;
}

// Health & readiness probes respond instantly with zero blocking
app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', time: new Date().toISOString() });
});

app.get('/api/ready', (_req, res) => {
  res.json({ ready: process.env.NODE_ENV === 'production' || Boolean(viteMiddleware) });
});

// Lazy-load all remaining /api/* endpoints without slowing down port binding
app.use('/api', async (req, res, next) => {
  try {
    const router = apiRouter || (await ensureApiRoutes());
    return router(req, res, next);
  } catch (err) {
    return next(err);
  }
});

// PWA Service Worker & Manifest routes
app.get('/sw.js', (_req, res) => {
  res.setHeader('Content-Type', 'application/javascript');
  res.setHeader('Service-Worker-Allowed', '/');
  res.setHeader('Cache-Control', 'no-cache');
  const swPath = path.join(process.cwd(), 'public', 'sw.js');
  if (fs.existsSync(swPath)) {
    res.sendFile(swPath);
  } else {
    res.status(404).send('Not found');
  }
});

app.get('/manifest.webmanifest', (_req, res) => {
  res.setHeader('Content-Type', 'application/manifest+json');
  res.setHeader('Cache-Control', 'no-cache');
  const manifestPath = path.join(process.cwd(), 'public', 'manifest.webmanifest');
  if (fs.existsSync(manifestPath)) {
    res.sendFile(manifestPath);
  } else {
    res.status(404).send('Not found');
  }
});

const initVite = async () => {
  if (process.env.NODE_ENV !== 'production') {
    try {
      if (process.env.DISABLE_HMR === undefined) {
        process.env.DISABLE_HMR = 'true';
      }
      const { createServer: createViteServer } = await import('vite');
      const vite = await createViteServer({
        server: { middlewareMode: true, hmr: false, ws: false, watch: null },
        appType: 'spa',
      });
      viteServerInstance = vite;
      viteMiddleware = vite.middlewares;
    } catch (err) {
      console.error('Erro ao inicializar middleware do Vite:', err);
    }
  }
  resolveViteReady();
};

const publicDir = path.join(process.cwd(), 'public');
const publicStaticFallback = express.static(publicDir);

app.use(async (req, res, next) => {
  if (viteMiddleware) {
    return viteMiddleware(req, res, next);
  }
  if (process.env.NODE_ENV === 'production') {
    return next();
  }
  if (req.method === 'HEAD' || req.method === 'OPTIONS') {
    return res.status(200).end();
  }
  if (req.method === 'GET' && req.path !== '/' && req.path !== '/index.html') {
    const candidate = path.join(publicDir, path.normalize(req.path).replace(/^(\.\.(\/|\\|$))+/, ''));
    if (candidate.startsWith(publicDir) && fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
      return publicStaticFallback(req, res, next);
    }
  }

  const isHtmlNav =
    req.method === 'GET' &&
    (req.path === '/' ||
      req.path === '/index.html' ||
      (req.headers.accept || '').includes('text/html'));

  try {
    if (isHtmlNav) {
      await Promise.race([
        viteReadyPromise,
        new Promise((resolve) => setTimeout(resolve, 25)),
      ]);
      if (!viteMiddleware) {
        res.status(200).setHeader('Content-Type', 'text/html; charset=utf-8');
        res.setHeader('Cache-Control', 'no-store');
        return res.send(
          `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>VISA-BC</title><meta http-equiv="refresh" content="1"></head><body style="margin:0;display:flex;align-items:center;justify-content:center;min-height:100vh;font-family:system-ui,-apple-system,sans-serif;background:#eef1f5;color:#1e293b;"><div style="text-align:center;font-size:14px;">Iniciando ambiente VISA-BC...</div><script>setInterval(function(){fetch('/api/ready').then(function(r){return r.json()}).then(function(d){if(d&&d.ready)location.reload()}).catch(function(){})},300);</script></body></html>`
        );
      }
    } else {
      await viteReadyPromise;
    }

    if (viteMiddleware) {
      return viteMiddleware(req, res, next);
    }
  } catch (err) {
    return next(err);
  }
  next();
});

if (process.env.NODE_ENV === 'production') {
  const distPath = path.join(process.cwd(), 'dist');
  app.use(express.static(distPath));
  app.get('*', (_req, res) => {
    res.sendFile(path.join(distPath, 'index.html'));
  });
}

// Load .env lazily if present and bind port 3000 immediately
if (fs.existsSync(path.join(process.cwd(), '.env')) || fs.existsSync(path.join(process.cwd(), '.env.local'))) {
  import('dotenv').then((dotenv) => dotenv.config({ quiet: true } as any)).catch(() => {});
}

const httpServer = app.listen(PORT, '0.0.0.0', () => {
  console.log(`\n  ➜  Local:   http://localhost:${PORT}/`);
  console.log(`  ➜  Network: http://0.0.0.0:${PORT}/\n`);
  // Yield briefly so initial health and root probes succeed before Vite warms up
  setTimeout(() => {
    void initVite().finally(() => {
      void ensureApiRoutes();
    });
  }, 50);
});

httpServer.on('error', (err) => {
  console.error('Erro ao iniciar servidor HTTP:', err);
  process.exit(1);
});

const shutdownGracefully = () => {
  httpServer.close(() => {
    if (viteServerInstance) {
      Promise.resolve(viteServerInstance.close()).finally(() => process.exit(0));
    } else {
      process.exit(0);
    }
  });
  setTimeout(() => process.exit(0), 1500).unref();
};
process.on('SIGTERM', shutdownGracefully);
process.on('SIGINT', shutdownGracefully);
