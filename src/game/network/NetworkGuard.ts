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
 * 强制联网启动验证与断线保护守卫：
 * - 启动必须通过 /api/bootstrap 校验（无账号登录、纯浏览器本地存档）；
 * - 针对 Render 免费实例冷启动提供友好“服务器唤醒中”状态；
 * - 游戏运行期间定期心跳 + 监听浏览器 online/offline；
 * - 一旦断线立即触发 onEmergencyProtect 保护进度并启动自动重连倒计时。
 */
export class NetworkGuard {
  private readonly clientVersion: string;
  private readonly baseUrl: string;
  private readonly requestTimeoutMs: number;
  private readonly wakingThresholdMs: number;
  private readonly reconnectBaseDelaySec: number;
  private readonly reconnectMaxDelaySec: number;
  private readonly fetchFn: typeof fetch;
  private readonly onEmergencyProtect?: () => void;
  private readonly onReconnected?: () => void;

  private heartbeatIntervalMs: number;
  private listeners = new Set<Listener>();
  private heartbeatTimer: ReturnType<typeof setInterval> | null = null;
  private reconnectTimer: ReturnType<typeof setInterval> | null = null;
  private disposed = false;
  private verifying = false;

  private snapshot: NetworkGuardSnapshot;

  constructor(options?: NetworkGuardOptions) {
    this.clientVersion = options?.clientVersion ?? CLIENT_VERSION;
    this.baseUrl = (options?.baseUrl ?? '').replace(/\/$/, '');
    this.requestTimeoutMs = options?.requestTimeoutMs ?? 9_000;
    this.wakingThresholdMs = options?.wakingThresholdMs ?? 2_200;
    this.heartbeatIntervalMs = options?.defaultHeartbeatMs ?? 20_000;
    this.reconnectBaseDelaySec = options?.reconnectBaseDelaySec ?? 4;
    this.reconnectMaxDelaySec = options?.reconnectMaxDelaySec ?? 20;
    this.fetchFn = options?.fetchFn ?? ((input, init) => fetch(input, init));
    this.onEmergencyProtect = options?.onEmergencyProtect;
    this.onReconnected = options?.onReconnected;

    this.snapshot = {
      status: 'checking',
      clientVersion: this.clientVersion,
      serverVersion: null,
      minClientVersion: null,
      lastVerifiedAt: null,
      lastLatencyMs: null,
      message: '正在连接梦幻世界服务并校验版本…',
      retryAttempt: 0,
      retryCountdownSec: 0,
      progressProtectedCount: 0,
      hasVerifiedOnce: false,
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

  start(): void {
    if (typeof window !== 'undefined') {
      window.addEventListener('offline', this.handleBrowserOffline);
      window.addEventListener('online', this.handleBrowserOnline);
    }
    void this.verifyBootstrap();
  }

  dispose(): void {
    this.disposed = true;
    this.clearTimers();
    if (typeof window !== 'undefined') {
      window.removeEventListener('offline', this.handleBrowserOffline);
      window.removeEventListener('online', this.handleBrowserOnline);
    }
    this.listeners.clear();
  }

  async verifyBootstrap(): Promise<boolean> {
    if (this.disposed || this.verifying) return false;
    this.verifying = true;
    this.clearReconnectTimer();

    const wasOnlineBefore = this.snapshot.hasVerifiedOnce;
    this.updateSnapshot({
      status: wasOnlineBefore ? 'disconnected' : 'checking',
      message: wasOnlineBefore
        ? '正在尝试重新连接服务器…'
        : '正在连接梦幻世界服务并校验版本…',
      retryCountdownSec: 0,
    });

    const wakingTimer = setTimeout(() => {
      if (!this.disposed && this.verifying && !this.snapshot.hasVerifiedOnce) {
        this.updateSnapshot({
          status: 'waking',
          message: '服务器正在唤醒中，首次连接可能需要数秒，请稍候…',
        });
      }
    }, this.wakingThresholdMs);

    const startedAt = Date.now();
    try {
      const data = await this.fetchJson<BootstrapResponse>(`${this.baseUrl}/api/bootstrap`);
      const latencyMs = Math.max(1, Date.now() - startedAt);
      clearTimeout(wakingTimer);

      if (this.disposed) return false;

      if (data.maintenance) {
        this.clearHeartbeatTimer();
        this.updateSnapshot({
          status: 'maintenance',
          serverVersion: data.version,
          minClientVersion: data.minClientVersion,
          lastLatencyMs: latencyMs,
          message: data.maintenanceMessage || '服务器正在维护中，请稍后再试。',
        });
        return false;
      }

      if (compareSemver(this.clientVersion, data.minClientVersion) < 0) {
        this.clearHeartbeatTimer();
        this.updateSnapshot({
          status: 'incompatible',
          serverVersion: data.version,
          minClientVersion: data.minClientVersion,
          lastLatencyMs: latencyMs,
          message: `当前客户端版本 (${this.clientVersion}) 低于最低要求 (${data.minClientVersion})，请刷新页面获取最新版本。`,
        });
        return false;
      }

      if (typeof data.heartbeatIntervalMs === 'number' && data.heartbeatIntervalMs >= 5_000) {
        this.heartbeatIntervalMs = data.heartbeatIntervalMs;
      }

      const recovered = this.snapshot.hasVerifiedOnce && this.snapshot.status === 'disconnected';
      this.updateSnapshot({
        status: 'online',
        serverVersion: data.version,
        minClientVersion: data.minClientVersion,
        lastVerifiedAt: data.serverTime,
        lastLatencyMs: latencyMs,
        message: '已连接梦幻世界服务',
        retryAttempt: 0,
        retryCountdownSec: 0,
        hasVerifiedOnce: true,
      });

      this.startHeartbeat();
      if (recovered) {
        this.onReconnected?.();
      }
      return true;
    } catch {
      clearTimeout(wakingTimer);
      if (this.disposed) return false;
      this.handleConnectionFailure();
      return false;
    } finally {
      this.verifying = false;
    }
  }

  async checkHeartbeat(): Promise<boolean> {
    if (this.disposed || this.verifying) return false;
    const startedAt = Date.now();
    try {
      const data = await this.fetchJson<PingResponse>(`${this.baseUrl}/api/ping`);
      const latencyMs = Math.max(1, Date.now() - startedAt);
      if (this.disposed) return false;

      if (data.maintenance || !data.ok) {
        this.clearHeartbeatTimer();
        this.updateSnapshot({
          status: 'maintenance',
          lastLatencyMs: latencyMs,
          message: '服务器已进入维护状态，您的本地进度已受到保护。',
        });
        this.triggerEmergencyProtect();
        return false;
      }

      this.updateSnapshot({
        status: 'online',
        lastVerifiedAt: data.serverTime,
        lastLatencyMs: latencyMs,
        retryAttempt: 0,
        retryCountdownSec: 0,
      });
      return true;
    } catch {
      if (this.disposed) return false;
      this.handleConnectionFailure();
      return false;
    }
  }

  private handleBrowserOffline = (): void => {
    if (this.disposed) return;
    this.handleConnectionFailure('检测到本地网络已断开，已立即保护当前游戏进度。');
  };

  private handleBrowserOnline = (): void => {
    if (this.disposed) return;
    if (this.snapshot.status === 'offline' || this.snapshot.status === 'disconnected') {
      void this.verifyBootstrap();
    }
  };

  private handleConnectionFailure(customMessage?: string): void {
    this.clearHeartbeatTimer();
    const nextAttempt = this.snapshot.retryAttempt + 1;

    if (this.snapshot.hasVerifiedOnce) {
      if (this.snapshot.status !== 'disconnected') {
        this.triggerEmergencyProtect();
      }
      this.updateSnapshot({
        status: 'disconnected',
        retryAttempt: nextAttempt,
        message:
          customMessage ??
          '与服务器连接中断，游戏已暂停并保护本地进度，正在尝试重新连接…',
      });
      this.scheduleAutoReconnect(nextAttempt);
    } else {
      this.updateSnapshot({
        status: 'offline',
        retryAttempt: nextAttempt,
        message:
          customMessage ??
          '《幻境之旅》需要联网才能进入。当前无法连接服务，请检查网络后重试。',
      });
    }
  }

  private triggerEmergencyProtect(): void {
    this.snapshot = {
      ...this.snapshot,
      progressProtectedCount: this.snapshot.progressProtectedCount + 1,
    };
    this.onEmergencyProtect?.();
  }

  private startHeartbeat(): void {
    this.clearHeartbeatTimer();
    this.heartbeatTimer = setInterval(() => {
      void this.checkHeartbeat();
    }, this.heartbeatIntervalMs);
  }

  private scheduleAutoReconnect(attempt: number): void {
    this.clearReconnectTimer();
    const delaySec = Math.min(
      this.reconnectMaxDelaySec,
      this.reconnectBaseDelaySec * Math.min(attempt, 4),
    );
    let remaining = delaySec;
    this.updateSnapshot({ retryCountdownSec: remaining });

    this.reconnectTimer = setInterval(() => {
      if (this.disposed) {
        this.clearReconnectTimer();
        return;
      }
      remaining -= 1;
      if (remaining <= 0) {
        this.clearReconnectTimer();
        void this.verifyBootstrap();
      } else {
        this.updateSnapshot({ retryCountdownSec: remaining });
      }
    }, 1_000);
  }

  private clearHeartbeatTimer(): void {
    if (this.heartbeatTimer !== null) {
      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
  }

  private clearReconnectTimer(): void {
    if (this.reconnectTimer !== null) {
      clearInterval(this.reconnectTimer);
      this.reconnectTimer = null;
    }
  }

  private clearTimers(): void {
    this.clearHeartbeatTimer();
    this.clearReconnectTimer();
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
