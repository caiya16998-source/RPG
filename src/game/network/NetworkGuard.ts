import {
  CLIENT_VERSION,
  compareSemver,
  type BootstrapResponse,
  type NetworkGuardSnapshot,
  type PingResponse,
} from './types.ts';

export interface NetworkGuardOptions {
  clientVersion?: string;
  baseUrl?: string;
  requestTimeoutMs?: number;
  wakingThresholdMs?: number;
  defaultHeartbeatMs?: number;
  reconnectBaseDelaySec?: number;
  reconnectMaxDelaySec?: number;
  fetchFn?: typeof fetch;
  onEmergencyProtect?: () => void;
  onReconnected?: () => void;
}

type Listener = (snapshot: NetworkGuardSnapshot) => void;

/**
 * 可选在线服务探测辅助器（PHASE OFFLINE-01 已解除全部强制联网限制）：
 * - 默认不阻塞游戏启动，不自动监听浏览器 online/offline 事件；
 * - 不自动启动定期心跳轮询，不触发断线暂停或强制重连弹窗；
 * - 仅保留给未来用户主动触发的非核心在线功能（如版本信息、公告）复用，请求失败静默降级。
 */
export class NetworkGuard {
  private readonly clientVersion: string;
  private readonly baseUrl: string;
  private readonly requestTimeoutMs: number;
  private readonly fetchFn: typeof fetch;
  private readonly onReconnected?: () => void;

  private listeners = new Set<Listener>();
  private disposed = false;
  private verifying = false;

  private snapshot: NetworkGuardSnapshot;

  constructor(options?: NetworkGuardOptions) {
    this.clientVersion = options?.clientVersion ?? CLIENT_VERSION;
    this.baseUrl = (options?.baseUrl ?? '').replace(/\/$/, '');
    this.requestTimeoutMs = options?.requestTimeoutMs ?? 9_000;
    this.fetchFn = options?.fetchFn ?? ((input, init) => fetch(input, init));
    this.onReconnected = options?.onReconnected;

    // 默认直接处于可离线游玩状态（hasVerifiedOnce 语义保留为非阻塞可用标记）
    this.snapshot = {
      status: 'offline',
      clientVersion: this.clientVersion,
      serverVersion: null,
      minClientVersion: null,
      lastVerifiedAt: null,
      lastLatencyMs: null,
      message: '当前以单机本地模式运行，无需联网即可完整游玩。',
      retryAttempt: 0,
      retryCountdownSec: 0,
      progressProtectedCount: 0,
      hasVerifiedOnce: true,
    };
  }

  getSnapshot(): NetworkGuardSnapshot {
    return { ...this.snapshot };
  }

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    listener(this.getSnapshot());
    return () => {
      this.listeners.delete(listener);
    };
  }

  /**
   * 兼容保留：不再发起强制启动检测、不再注册 offline/online 监听、不再启动心跳定时器。
   */
  start(): void {
    if (this.disposed) return;
    this.updateSnapshot({
      hasVerifiedOnce: true,
      message: '当前以单机本地模式运行，无需联网即可完整游玩。',
    });
  }

  dispose(): void {
    this.disposed = true;
    this.listeners.clear();
  }

  /**
   * 可选手动探测：仅在未来非核心在线功能显式调用时执行，失败绝不阻塞或暂停核心游戏。
   */
  async verifyBootstrap(): Promise<boolean> {
    if (this.disposed || this.verifying) return false;
    this.verifying = true;
    const startedAt = Date.now();
    try {
      const data = await this.fetchJson<BootstrapResponse>(`${this.baseUrl}/api/bootstrap`);
      const latencyMs = Math.max(1, Date.now() - startedAt);
      if (this.disposed) return false;

      if (data.maintenance) {
        this.updateSnapshot({
          status: 'maintenance',
          serverVersion: data.version,
          minClientVersion: data.minClientVersion,
          lastLatencyMs: latencyMs,
          hasVerifiedOnce: true,
          message: data.maintenanceMessage || '可选在线服务维护中，不影响本地单机游玩。',
        });
        return false;
      }

      const incompatible = compareSemver(this.clientVersion, data.minClientVersion) < 0;
      const wasOffline = this.snapshot.status !== 'online';
      this.updateSnapshot({
        status: incompatible ? 'incompatible' : 'online',
        serverVersion: data.version,
        minClientVersion: data.minClientVersion,
        lastVerifiedAt: data.serverTime,
        lastLatencyMs: latencyMs,
        retryAttempt: 0,
        retryCountdownSec: 0,
        hasVerifiedOnce: true,
        message: incompatible
          ? `检测到在线版本更新（最低推荐 ${data.minClientVersion}），本地仍可继续游玩。`
          : '可选在线服务已连接，游戏进度始终保存于本地。',
      });

      if (!incompatible && wasOffline) {
        this.onReconnected?.();
      }
      return !incompatible;
    } catch {
      if (this.disposed) return false;
      this.updateSnapshot({
        status: 'offline',
        retryAttempt: this.snapshot.retryAttempt + 1,
        retryCountdownSec: 0,
        hasVerifiedOnce: true,
        message: '当前未连接在线服务，游戏仍可正常进行本地单机游玩。',
      });
      return false;
    } finally {
      this.verifying = false;
    }
  }

  /**
   * 可选单次连通性探测：不会启动轮询，也不会触发断线保护或游戏暂停。
   */
  async checkHeartbeat(): Promise<boolean> {
    if (this.disposed || this.verifying) return false;
    const startedAt = Date.now();
    try {
      const data = await this.fetchJson<PingResponse>(`${this.baseUrl}/api/ping`);
      const latencyMs = Math.max(1, Date.now() - startedAt);
      if (this.disposed) return false;

      if (data.maintenance || !data.ok) {
        this.updateSnapshot({
          status: 'maintenance',
          lastLatencyMs: latencyMs,
          hasVerifiedOnce: true,
          message: '可选在线服务暂不可用，本地单机游玩不受影响。',
        });
        return false;
      }

      this.updateSnapshot({
        status: 'online',
        lastVerifiedAt: data.serverTime,
        lastLatencyMs: latencyMs,
        retryAttempt: 0,
        retryCountdownSec: 0,
        hasVerifiedOnce: true,
        message: '可选在线服务正常。',
      });
      return true;
    } catch {
      if (this.disposed) return false;
      this.updateSnapshot({
        status: 'offline',
        retryAttempt: this.snapshot.retryAttempt + 1,
        retryCountdownSec: 0,
        hasVerifiedOnce: true,
        message: '可选在线服务暂不可用，本地单机游玩不受影响。',
      });
      return false;
    }
  }

  private async fetchJson<T>(url: string): Promise<T> {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), this.requestTimeoutMs);
    try {
      const response = await this.fetchFn(url, {
        method: 'GET',
        cache: 'no-store',
        headers: { Accept: 'application/json' },
        signal: controller.signal,
      });
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }
      return (await response.json()) as T;
    } finally {
      clearTimeout(timeoutId);
    }
  }

  private updateSnapshot(patch: Partial<NetworkGuardSnapshot>): void {
    this.snapshot = { ...this.snapshot, ...patch };
    const copy = this.getSnapshot();
    for (const listener of this.listeners) {
      listener(copy);
    }
  }
}
