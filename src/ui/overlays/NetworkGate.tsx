import { CloudOff, Compass, RefreshCw, ShieldAlert } from 'lucide-react';
import type { NetworkGuardSnapshot } from '../../game/network/types.ts';

interface NetworkGateProps {
  snapshot: NetworkGuardSnapshot;
  onRetry: () => void;
}

export function NetworkGate({ snapshot, onRetry }: NetworkGateProps) {
  const isLoading = snapshot.status === 'checking' || snapshot.status === 'waking';
  const isIncompatible = snapshot.status === 'incompatible';
  const isMaintenance = snapshot.status === 'maintenance';

  return (
    <main className="min-h-screen w-full bg-gradient-to-b from-sky-100 via-sky-50 to-white flex items-center justify-center p-6">
      <section className="w-full max-w-lg bg-white border border-sky-200/80 rounded-2xl p-8 sm:p-10 shadow-sm text-center">
        <div className="mx-auto mb-6 flex h-14 w-14 items-center justify-center rounded-2xl bg-sky-50 text-sky-600">
          {isLoading ? (
            <Compass className="h-7 w-7 animate-spin" aria-hidden="true" />
          ) : isIncompatible || isMaintenance ? (
            <ShieldAlert className="h-7 w-7 text-amber-600" aria-hidden="true" />
          ) : (
            <CloudOff className="h-7 w-7 text-rose-600" aria-hidden="true" />
          )}
        </div>

        <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-slate-900">
          幻境之旅
        </h1>
        <p className="mt-2 text-sm text-slate-500">
          童话幻想动作冒险 · 十境启程
        </p>

        <div className="mt-8 border-t border-slate-100 pt-6">
          <h2 className="text-base font-semibold text-slate-800">
            {snapshot.status === 'checking' && '正在校验联网服务'}
            {snapshot.status === 'waking' && '正在唤醒远端服务器'}
            {snapshot.status === 'offline' && '需要联网才能进入游戏'}
            {snapshot.status === 'incompatible' && '客户端版本需要更新'}
            {snapshot.status === 'maintenance' && '服务器维护中'}
          </h2>

          <p className="mt-2 text-sm leading-relaxed text-slate-600">
            {snapshot.message}
          </p>

          <div className="mt-6 flex items-center justify-center gap-3 text-xs text-slate-400 tabular-nums">
            <span>客户端 v{snapshot.clientVersion}</span>
            <span aria-hidden="true">·</span>
            <span>无需登录</span>
            <span aria-hidden="true">·</span>
            <span>本地安全存档</span>
          </div>

          {!isLoading && (
            <div className="mt-7 flex items-center justify-center gap-3">
              {isIncompatible ? (
                <button
                  type="button"
                  onClick={() => window.location.reload()}
                  className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-sky-600 px-6 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-sky-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600 cursor-pointer whitespace-nowrap"
                >
                  <RefreshCw className="h-4 w-4" aria-hidden="true" />
                  刷新获取最新版本
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onRetry}
                  className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-sky-600 px-6 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-sky-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600 cursor-pointer whitespace-nowrap"
                >
                  <RefreshCw className="h-4 w-4" aria-hidden="true" />
                  重新连接
                </button>
              )}
            </div>
          )}
        </div>
      </section>
    </main>
  );
}
