import { RefreshCw, ShieldCheck, WifiOff } from 'lucide-react';
import type { NetworkGuardSnapshot } from '../../game/network/types.ts';

interface DisconnectOverlayProps {
  snapshot: NetworkGuardSnapshot;
  onReconnectNow: () => void;
}

export function DisconnectOverlay({
  snapshot,
  onReconnectNow,
}: DisconnectOverlayProps) {
  if (snapshot.status !== 'disconnected' && snapshot.status !== 'maintenance') {
    return null;
  }

  return (
    <div
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="disconnect-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/70 p-6"
    >
      <div className="w-full max-w-md rounded-2xl bg-white p-8 shadow-xl border border-slate-200 text-center">
        <div className="mx-auto mb-5 flex h-12 w-12 items-center justify-center rounded-xl bg-amber-50 text-amber-600">
          <WifiOff className="h-6 w-6" aria-hidden="true" />
        </div>

        <h2 id="disconnect-title" className="text-xl font-bold text-slate-900">
          {snapshot.status === 'maintenance' ? '服务器维护中' : '网络连接已断开'}
        </h2>

        <p className="mt-2.5 text-sm leading-relaxed text-slate-600">
          {snapshot.message}
        </p>

        <div className="mt-5 flex items-center justify-center gap-2 rounded-xl bg-emerald-50/80 px-4 py-3 text-xs font-medium text-emerald-800">
          <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" />
          <span>当前游戏已自动暂停并触发本地进度保护</span>
        </div>

        {snapshot.retryCountdownSec > 0 && (
          <p className="mt-4 text-xs text-slate-500 tabular-nums">
            第 {snapshot.retryAttempt} 次断线 · 将在 {snapshot.retryCountdownSec} 秒后自动重连
          </p>
        )}

        <div className="mt-6">
          <button
            type="button"
            onClick={onReconnectNow}
            className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-sky-600 px-6 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-sky-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600 cursor-pointer whitespace-nowrap"
          >
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
            立即重连
          </button>
        </div>
      </div>
    </div>
  );
}
