export const CLIENT_VERSION = '0.3.0';

export type NetworkStatus =
  | 'checking'
  | 'waking'
  | 'online'
  | 'offline'
  | 'disconnected'
  | 'incompatible'
  | 'maintenance';

export interface BootstrapResponse {
  ok: boolean;
  appName: string;
  version: string;
  minClientVersion: string;
  maintenance: boolean;
  maintenanceMessage: string;
  heartbeatIntervalMs: number;
  serverTime: string;
  storageMode: 'browser_local';
}

export interface PingResponse {
  ok: boolean;
  maintenance: boolean;
  serverTime: string;
}

export interface NetworkGuardSnapshot {
  status: NetworkStatus;
  clientVersion: string;
  serverVersion: string | null;
  minClientVersion: string | null;
  lastVerifiedAt: string | null;
  lastLatencyMs: number | null;
  message: string;
  retryAttempt: number;
  retryCountdownSec: number;
  progressProtectedCount: number;
  hasVerifiedOnce: boolean;
}

/**
 * 比较标准三段式语义版本号：a > b 返回 1，a === b 返回 0，a < b 返回 -1
 */
export function compareSemver(a: string, b: string): number {
  const parse = (v: string): [number, number, number] => {
    const parts = v
      .trim()
      .replace(/^v/i, '')
      .split('.')
      .map((n) => Number.parseInt(n, 10));
    return [
      Number.isFinite(parts[0]) ? parts[0] : 0,
      Number.isFinite(parts[1]) ? parts[1] : 0,
      Number.isFinite(parts[2]) ? parts[2] : 0,
    ];
  };

  const [aMaj, aMin, aPat] = parse(a);
  const [bMaj, bMin, bPat] = parse(b);

  if (aMaj !== bMaj) return aMaj > bMaj ? 1 : -1;
  if (aMin !== bMin) return aMin > bMin ? 1 : -1;
  if (aPat !== bPat) return aPat > bPat ? 1 : -1;
  return 0;
}
