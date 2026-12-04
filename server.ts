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
  const eqPortArg = process.argv.find((arg) => arg.startsWith('--port='));
  if (eqPortArg) {
    const parsed = parseInt(eqPortArg.slice('--port='.length), 10);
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
    if (process.env.DISABLE_HMR === undefined) {
      process.env.DISABLE_HMR = 'true';
    }
    const startVite = async () => {
      const { createServer: createViteServer } = await import('vite');
      const vite = await createViteServer({
        server: { middlewareMode: true, hmr: false, ws: false, watch: null },
        appType: 'spa',
      });
      viteServerInstance = vite;
      viteMiddleware = vite.middlewares;
    };
    try {
      await startVite();
    } catch (firstErr) {
      console.error('Erro ao inicializar middleware do Vite (tentando novamente):', firstErr);
      try {
        await new Promise((r) => setTimeout(r, 200));
        await startVite();
      } catch (secondErr) {
        console.error('Falha definitiva ao inicializar middleware do Vite:', secondErr);
        resolveViteReady();
        process.exit(1);
      }
    }
  }
  resolveViteReady();
};

const publicDir = path.join(process.cwd(), 'public');
const publicStaticFallback = express.static(publicDir);

app.use(async (req, res, next) => {
  const servePatchedViteClientIfDisabled = async () => {
    if (
      req.method === 'GET' &&
      req.path === '/@vite/client' &&
      process.env.DISABLE_HMR === 'true' &&
      viteServerInstance
    ) {
      try {
        const result = await viteServerInstance.transformRequest('/@vite/client');
        if (result?.code) {
          const patchedCode = result.code.replace(
            /\btransport\.connect\s*\(\s*createHMRHandler\s*\(\s*handleMessage\s*\)\s*\)\s*;?/g,
            '/* HMR disabled in preview: WebSocket connect skipped */'
          );
          res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
          res.setHeader('Cache-Control', 'no-cache');
          res.status(200).send(patchedCode);
          return true;
        }
      } catch {
        // Fallback para middleware padrão do Vite
      }
    }
    return false;
  };

  if (viteMiddleware) {
    if (await servePatchedViteClientIfDisabled()) return;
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

  try {
    await viteReadyPromise;
    if (await servePatchedViteClientIfDisabled()) return;
    if (viteMiddleware) {
      return viteMiddleware(req, res, next);
    }
    return res.status(503).send('Vite middleware unavailable');
  } catch (err) {
    return next(err);
  }
});

if (process.env.NODE_ENV === 'production') {
  const distPath = path.join(process.cwd(), 'dist');
  app.use(express.static(distPath));
  app.get('*', (_req, res) => {
    res.sendFile(path.join(distPath, 'index.html'));
  });
}

async function startServer() {
  // Load .env if present before binding/warming routes
  try {
    if (fs.existsSync(path.join(process.cwd(), '.env')) || fs.existsSync(path.join(process.cwd(), '.env.local'))) {
      const dotenv = await import('dotenv');
      dotenv.config({ quiet: true } as any);
    }
  } catch {
    // Ignore missing/invalid .env in hosted environments
  }

  const httpServer = app.listen(PORT, '0.0.0.0', () => {
    console.log(`\n  ➜  Local:   http://localhost:${PORT}/`);
    console.log(`  ➜  Network: http://0.0.0.0:${PORT}/\n`);
    void initVite().finally(() => {
      void ensureApiRoutes().catch((err) => {
        console.error('Erro ao pré-carregar rotas da API:', err);
      });
    });
  });

  httpServer.on('error', (err) => {
    console.error('Erro ao iniciar servidor HTTP:', err);
    process.exit(1);
  });

  let shuttingDown = false;
  const shutdownGracefully = () => {
    if (shuttingDown) return;
    shuttingDown = true;
    const forceExitTimer = setTimeout(() => process.exit(0), 500);
    const closeVite = viteServerInstance
      ? Promise.resolve(viteServerInstance.close()).catch(() => {})
      : Promise.resolve();
    const closeHttp = new Promise<void>((resolve) => {
      httpServer.close(() => resolve());
    });
    if (typeof (httpServer as any).closeIdleConnections === 'function') {
      (httpServer as any).closeIdleConnections();
    }
    if (typeof (httpServer as any).closeAllConnections === 'function') {
      (httpServer as any).closeAllConnections();
    }
    Promise.allSettled([closeHttp, closeVite]).finally(() => {
      clearTimeout(forceExitTimer);
      process.exit(0);
    });
  };
  process.on('SIGTERM', shutdownGracefully);
  process.on('SIGINT', shutdownGracefully);
}

void startServer();
