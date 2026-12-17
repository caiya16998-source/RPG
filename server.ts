import 'dotenv/config';
import express from 'express';
import type { Express, Request, Response, NextFunction } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export interface ServerConfig {
  appVersion: string;
  minClientVersion: string;
  maintenanceMode: boolean;
  maintenanceMessage: string;
  environment: string;
}

const DEFAULT_APP_VERSION = '0.3.0';
const DEFAULT_MIN_CLIENT_VERSION = '0.2.0';
const SEMVER_PATTERN = /^\d+\.\d+\.\d+$/;

function parseSemverEnv(value: string | undefined, fallback: string): string {
  const trimmed = value?.trim();
  if (trimmed && SEMVER_PATTERN.test(trimmed)) {
    return trimmed;
  }
  return fallback;
}

export function readServerConfig(): ServerConfig {
  return {
    appVersion: parseSemverEnv(process.env.GAME_APP_VERSION, DEFAULT_APP_VERSION),
    minClientVersion: parseSemverEnv(
      process.env.GAME_MIN_CLIENT_VERSION,
      DEFAULT_MIN_CLIENT_VERSION,
    ),
    maintenanceMode: process.env.GAME_MAINTENANCE_MODE?.toLowerCase() === 'true',
    maintenanceMessage:
      process.env.GAME_MAINTENANCE_MESSAGE?.trim() ||
      '服务器正在维护升级，请稍后再试。',
    environment: process.env.NODE_ENV === 'production' ? 'production' : 'development',
  };
}

export function createApiApp(configOverride?: Partial<ServerConfig>): Express {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  const getConfig = (): ServerConfig => ({
    ...readServerConfig(),
    ...configOverride,
  });

  // Baseline security headers safe for standalone hosting and iframe preview
  app.use((_req: Request, res: Response, next: NextFunction) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  // Disable caching on all online verification endpoints so offline caches never spoof online state
  app.use('/api', (_req: Request, res: Response, next: NextFunction) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
    next();
  });

  // Render health check & uptime probe
  app.get('/api/health', (_req: Request, res: Response) => {
    const cfg = getConfig();
    res.status(200).json({
      ok: true,
      service: 'dreamland-journey',
      status: cfg.maintenanceMode ? 'maintenance' : 'healthy',
      version: cfg.appVersion,
      serverTime: new Date().toISOString(),
    });
  });

  // Version & compatibility metadata
  app.get('/api/version', (_req: Request, res: Response) => {
    const cfg = getConfig();
    res.status(200).json({
      ok: true,
      appName: '幻境之旅',
      version: cfg.appVersion,
      minClientVersion: cfg.minClientVersion,
      supportedRealms: ['lake_secret'],
      totalPlannedRealms: 10,
      serverTime: new Date().toISOString(),
    });
  });

  // Mandatory startup online verification gate (no account/login required)
  app.get('/api/bootstrap', (_req: Request, res: Response) => {
    const cfg = getConfig();
    res.status(200).json({
      ok: !cfg.maintenanceMode,
      appName: '幻境之旅',
      version: cfg.appVersion,
      minClientVersion: cfg.minClientVersion,
      maintenance: cfg.maintenanceMode,
      maintenanceMessage: cfg.maintenanceMode ? cfg.maintenanceMessage : '',
      heartbeatIntervalMs: 20_000,
      serverTime: new Date().toISOString(),
      storageMode: 'browser_local',
    });
  });

  // Lightweight heartbeat / connectivity check
  app.get('/api/ping', (_req: Request, res: Response) => {
    const cfg = getConfig();
    res.status(200).json({
      ok: !cfg.maintenanceMode,
      maintenance: cfg.maintenanceMode,
      serverTime: new Date().toISOString(),
    });
  });

  // Explicit JSON 404 for unknown API paths
  app.use('/api', (_req: Request, res: Response) => {
    res.status(404).json({
      ok: false,
      error: 'NOT_FOUND',
      message: '请求的服务接口不存在。',
    });
  });

  return app;
}

export async function startServer(): Promise<void> {
  const app = createApiApp();
  const isProd = process.env.NODE_ENV === 'production';
  const port = Number.parseInt(process.env.PORT ?? '3000', 10) || 3000;

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    const indexPath = path.resolve(distDir, 'index.html');

    if (fs.existsSync(distDir)) {
      app.use(
        express.static(distDir, {
          index: false,
          maxAge: '1h',
        }),
      );
    }

    app.get('*', (_req: Request, res: Response) => {
      if (fs.existsSync(indexPath)) {
        res.sendFile(indexPath);
      } else {
        res.status(503).send('构建产物尚未生成，请先执行 npm run build。');
      }
    });
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`[幻境之旅] 服务已启动: http://0.0.0.0:${port} (${isProd ? 'production' : 'development'})`);
  });
}

const isDirectEntry =
  process.argv[1] !== undefined && path.resolve(process.argv[1]) === __filename;

if (isDirectEntry) {
  startServer().catch((err: unknown) => {
    console.error('[幻境之旅] 服务启动失败:', err);
    process.exit(1);
  });
}
