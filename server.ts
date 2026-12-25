import 'dotenv/config';
import express from 'express';
import type { Express, Request, Response, NextFunction } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import zlib from 'node:zlib';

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
      supportedRealms: [
        'lake_secret',
        'whisper_meadow',
        'crystal_grove',
        'amber_canyon',
        'frost_mirror',
        'moonlit_marsh',
        'coral_coast',
        'starlight_ruins',
        'sky_realm',
        'cloud_terrace',
      ],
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

function readCliFlag(flagName: string): string | undefined {
  const args = process.argv.slice(2);
  for (let i = 0; i < args.length; i += 1) {
    const arg = args[i];
    if (arg === flagName && i + 1 < args.length) {
      return args[i + 1];
    }
    if (arg.startsWith(`${flagName}=`)) {
      return arg.slice(flagName.length + 1);
    }
  }
  return undefined;
}

export async function startServer(): Promise<void> {
  const app = createApiApp();
  const isProd = process.env.NODE_ENV === 'production';
  const cliPort = readCliFlag('--port');
  const cliHost = readCliFlag('--host');
  const port =
    Number.parseInt(
      cliPort ?? process.env.PORT ?? process.env.DEFAULT_APP_PORT ?? '3000',
      10,
    ) || 3000;
  const host = cliHost?.trim() || '0.0.0.0';

  let viteServer: { close: () => Promise<void> } | null = null;

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    viteServer = vite;
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    const indexPath = path.resolve(distDir, 'index.html');
    const compressibleExt = /\.(?:js|mjs|css|html|json|svg)$/i;
    const hashedAssetPattern = /\/assets\/[^/]+-[A-Za-z0-9_-]{6,}\.(?:js|css)$/i;
    const compressedCache = new Map<string, Buffer>();
    const MAX_COMPRESSED_CACHE_ENTRIES = 180;

    const getCompressedBuffer = (filePath: string, encoding: 'br' | 'gzip'): Buffer => {
      const cacheKey = `${encoding}:${filePath}`;
      const cached = compressedCache.get(cacheKey);
      if (cached) return cached;
      const raw = fs.readFileSync(filePath);
      const compressed =
        encoding === 'br'
          ? zlib.brotliCompressSync(raw, {
              params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 6 },
            })
          : zlib.gzipSync(raw, { level: 6 });
      if (compressedCache.size < MAX_COMPRESSED_CACHE_ENTRIES) {
        compressedCache.set(cacheKey, compressed);
      }
      return compressed;
    };

    const pickEncoding = (req: Request): 'br' | 'gzip' | null => {
      const acceptEncoding = String(req.headers['accept-encoding'] ?? '').toLowerCase();
      if (acceptEncoding.includes('br')) return 'br';
      if (acceptEncoding.includes('gzip')) return 'gzip';
      return null;
    };

    const sendCompressedFile = (
      req: Request,
      res: Response,
      resolvedPath: string,
      encoding: 'br' | 'gzip',
      cacheControl: string,
    ): void => {
      const compressed = getCompressedBuffer(resolvedPath, encoding);
      res.setHeader('Cache-Control', cacheControl);
      res.type(path.extname(resolvedPath));
      res.setHeader('Content-Encoding', encoding);
      res.setHeader('Vary', 'Accept-Encoding');
      res.setHeader('Content-Length', String(compressed.length));
      if (req.method === 'HEAD') {
        res.status(200).end();
      } else {
        res.status(200).send(compressed);
      }
    };

    // Zero-dependency Brotli/Gzip compression for static JS/CSS/JSON/SVG/HTML bundles (skips Range & binary media)
    app.use((req: Request, res: Response, next: NextFunction) => {
      if (
        (req.method !== 'GET' && req.method !== 'HEAD') ||
        req.headers.range ||
        !compressibleExt.test(req.path)
      ) {
        next();
        return;
      }
      const encoding = pickEncoding(req);
      if (!encoding) {
        next();
        return;
      }
      let relPath: string;
      try {
        relPath = decodeURIComponent(req.path).replace(/^\/+/, '');
      } catch {
        next();
        return;
      }
      const resolved = path.resolve(distDir, relPath);
      if (
        !resolved.startsWith(distDir + path.sep) ||
        !fs.existsSync(resolved) ||
        !fs.statSync(resolved).isFile()
      ) {
        next();
        return;
      }
      const cacheControl = hashedAssetPattern.test(req.path)
        ? 'public, max-age=31536000, immutable'
        : req.path.endsWith('.json') || req.path.endsWith('.html')
          ? 'no-cache'
          : 'public, max-age=86400';
      sendCompressedFile(req, res, resolved, encoding, cacheControl);
    });

    if (fs.existsSync(distDir)) {
      app.use(
        express.static(distDir, {
          index: false,
          setHeaders(res, filePath) {
            const normalized = filePath.replace(/\\/g, '/');
            if (hashedAssetPattern.test(normalized)) {
              res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
            } else if (/\.(?:mp3|ogg|jpg|jpeg|png|webp|woff2)$/i.test(normalized)) {
              res.setHeader('Cache-Control', 'public, max-age=604800');
            } else if (normalized.endsWith('index.html') || normalized.endsWith('manifest.json')) {
              res.setHeader('Cache-Control', 'no-cache');
            } else {
              res.setHeader('Cache-Control', 'public, max-age=3600');
            }
          },
        }),
      );
    }

    app.get('*', (req: Request, res: Response) => {
      if (fs.existsSync(indexPath)) {
        const encoding = pickEncoding(req);
        if (encoding && !req.headers.range) {
          sendCompressedFile(req, res, indexPath, encoding, 'no-cache');
          return;
        }
        res.setHeader('Cache-Control', 'no-cache');
        res.sendFile(indexPath);
      } else {
        res.status(503).send('构建产物尚未生成，请先执行 npm run build。');
      }
    });
  }

  const httpServer = app.listen(port, host, () => {
    console.log(
      `[幻境之旅] 服务已启动: http://${host}:${port} (${isProd ? 'production' : 'development'})`,
    );
  });

  let shuttingDown = false;
  const shutdown = () => {
    if (shuttingDown) return;
    shuttingDown = true;
    httpServer.close(() => {
      void (viteServer ? viteServer.close() : Promise.resolve()).finally(() => {
        process.exit(0);
      });
    });
    setTimeout(() => process.exit(0), 2000).unref();
  };

  process.once('SIGTERM', shutdown);
  process.once('SIGINT', shutdown);
}

const isDirectEntry =
  process.argv[1] !== undefined && path.resolve(process.argv[1]) === __filename;

if (isDirectEntry) {
  startServer().catch((err: unknown) => {
    console.error('[幻境之旅] 服务启动失败:', err);
    process.exit(1);
  });
}
