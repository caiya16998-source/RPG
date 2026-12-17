import { useEffect, useRef, useState } from 'react';
import {
  Activity,
  ArrowLeft,
  ArrowUp,
  ChevronDown,
  ChevronUp,
  Eye,
  Flame,
  RotateCcw,
  Shield,
  SlidersHorizontal,
  Sword,
  Target,
  Wind,
} from 'lucide-react';
import { QUALITY_ORDER, QUALITY_PRESETS } from '../../data/quality.data.ts';
import { REALM_BY_ID } from '../../data/realms.data.ts';
import type { QualityTier } from '../../data/types.ts';
import type { AssetManager, ReleaseScopeStats } from '../../engine/AssetManager.ts';
import { SURFACE_TYPE_LABELS } from '../../engine/collision/types.ts';
import {
  SceneLifecycle,
  type WorldRuntimeTelemetry,
} from '../../engine/rendering/SceneLifecycle.ts';
import type { SceneDisposeStats } from '../../engine/rendering/SceneManager.ts';
import type { UnifiedPlayerAnimationState } from '../../game/combat/CombatTypes.ts';
import { DesktopInput } from '../../game/player/DesktopInput.ts';
import { MobileInput } from '../../game/player/MobileInput.ts';
import {
  LAKE_SECRET_CAMERA_PRESETS,
  createLakeSecretScene,
} from '../../realms/lake_secret/LakeSecretScene.ts';

interface LakeExplorerViewProps {
  assetManager: AssetManager;
  networkPaused: boolean;
  onExit: (report: { scene: SceneDisposeStats; assets: ReleaseScopeStats } | null) => void;
}

const ANIMATION_STATE_LABELS: Record<UnifiedPlayerAnimationState, string> = {
  Idle: '待机',
  Walk: '行走',
  Run: '奔跑',
  Jump: '跳跃',
  Fall: '下落',
  Land: '落地',
  Dodge: '闪避',
  Turn: '转向',
  Attack_1: '一段横斩',
  Attack_2: '二段反斩',
  Attack_3: '三段终结',
  HeavyAttack: '重攻击',
  Block: '盾牌格挡',
  HitReact: '受击反馈',
};

export function LakeExplorerView({
  assetManager,
  networkPaused,
  onExit,
}: LakeExplorerViewProps) {
  const canvasHostRef = useRef<HTMLDivElement | null>(null);
  const lifecycleRef = useRef<SceneLifecycle | null>(null);
  const desktopInputRef = useRef<DesktopInput | null>(null);
  const mobileInputRef = useRef<MobileInput | null>(null);
  const assetManagerRef = useRef(assetManager);
  assetManagerRef.current = assetManager;

  const stickBaseRef = useRef<HTMLDivElement | null>(null);
  const hasAutoCollapsedMobileRef = useRef(false);

  const [telemetry, setTelemetry] = useState<WorldRuntimeTelemetry | null>(null);
  const [initError, setInitError] = useState<string | null>(null);
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [showStatsDrawer, setShowStatsDrawer] = useState(false);
  const [stickKnob, setStickKnob] = useState<{ x: number; y: number; active: boolean }>({
    x: 0,
    y: 0,
    active: false,
  });

  // 初始化 Three.js 场景生命周期与双端输入控制器（仅挂载一次，绝不因 React 重渲染重建 Renderer）
  useEffect(() => {
    const host = canvasHostRef.current;
    if (!host) return;

    let disposed = false;
    let lifecycle: SceneLifecycle | null = null;

    try {
      lifecycle = new SceneLifecycle(host, assetManagerRef.current);
      lifecycleRef.current = lifecycle;

      desktopInputRef.current = new DesktopInput(
        lifecycle.playerInput,
        {
          onToggleHud: () => setDockCollapsed((prev) => !prev),
          onResetToSpawn: () => lifecycleRef.current?.resetExplorerToSpawn(),
          onResetDummies: () => lifecycleRef.current?.resetTrainingDummies(),
          onTriggerDummyStrike: () => lifecycleRef.current?.triggerDummyTestStrike(),
        },
        lifecycle.combatInput,
      );
      mobileInputRef.current = new MobileInput(lifecycle.playerInput, lifecycle.combatInput);

      const unsubscribe = lifecycle.subscribeTelemetry((snap) => {
        if (!disposed) {
          setTelemetry(snap);
        }
      });

      void lifecycle
        .loadRealm(createLakeSecretScene, REALM_BY_ID.lake_secret)
        .catch((err: unknown) => {
          if (!disposed) {
            setInitError(err instanceof Error ? err.message : '湖泊秘境 3D 场景初始化失败');
          }
        });

      return () => {
        disposed = true;
        unsubscribe();
        desktopInputRef.current?.reset();
        mobileInputRef.current?.reset();
        desktopInputRef.current = null;
        mobileInputRef.current = null;
        lifecycle?.dispose();
        lifecycleRef.current = null;
      };
    } catch (err: unknown) {
      setInitError(
        err instanceof Error ? err.message : '当前浏览器不支持 WebGL 渲染，请启用硬件加速后重试。',
      );
      return undefined;
    }
  }, []);

  // 手机端进入时默认收起底部工具栏，给左下摇杆与右下战斗/跳跃按钮留出完整舒适操作区
  useEffect(() => {
    if (telemetry?.quality.device === 'mobile' && !hasAutoCollapsedMobileRef.current) {
      hasAutoCollapsedMobileRef.current = true;
      setDockCollapsed(true);
    }
  }, [telemetry?.quality.device]);

  // 与联网断线保护联动：断线自动暂停渲染与逻辑，重连后恢复
  useEffect(() => {
    const lifecycle = lifecycleRef.current;
    if (!lifecycle) return;
    if (networkPaused) {
      desktopInputRef.current?.reset();
      mobileInputRef.current?.reset();
      setStickKnob({ x: 0, y: 0, active: false });
      lifecycle.pause();
    } else {
      lifecycle.resume();
    }
  }, [networkPaused]);

  // PC 键盘控制（WASD / Space 跳跃 / Shift 闪避 / Q 格挡 / T 重置木桩 / G 试击测格挡 / Alt 慢走 / R 回观景台 / H 隐藏栏）
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.code === 'Space' ||
        e.code === 'ArrowUp' ||
        e.code === 'ArrowDown' ||
        e.code === 'ArrowLeft' ||
        e.code === 'ArrowRight'
      ) {
        e.preventDefault();
      }
      desktopInputRef.current?.handleKeyDown(e.code, e.repeat);
    };

    const onKeyUp = (e: KeyboardEvent) => {
      desktopInputRef.current?.handleKeyUp(e.code);
    };

    const resetAllInputs = () => {
      desktopInputRef.current?.reset();
      mobileInputRef.current?.reset();
      setStickKnob({ x: 0, y: 0, active: false });
    };

    const onVisibilityChange = () => {
      if (document.hidden) {
        resetAllInputs();
      }
    };

    window.addEventListener('keydown', onKeyDown, { passive: false });
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', resetAllInputs);
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', resetAllInputs);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, []);

  // Canvas 指针事件：按 pointerType 自动分流 PC 鼠标（左键轻点普攻/长按重击/拖拽视角，右键格挡）与手机滑屏/双指捏合
  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    if (e.pointerType === 'mouse') {
      desktopInputRef.current?.handlePointerDown(e.pointerId, e.clientX, e.clientY, e.button);
    } else {
      mobileInputRef.current?.handleCameraTouchStart(e.pointerId, e.clientX, e.clientY);
    }
  };

  const handleCanvasPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'mouse') {
      desktopInputRef.current?.handlePointerMove(e.pointerId, e.clientX, e.clientY);
    } else {
      mobileInputRef.current?.handleCameraTouchMove(e.pointerId, e.clientX, e.clientY);
    }
  };

  const handleCanvasPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'mouse') {
      desktopInputRef.current?.handlePointerUp(e.pointerId);
    } else {
      mobileInputRef.current?.handleCameraTouchEnd(e.pointerId);
    }
  };

  const handleCanvasWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    desktopInputRef.current?.handleWheel(e.deltaY);
  };

  const handleExitClick = () => {
    const report = lifecycleRef.current?.dispose() ?? null;
    lifecycleRef.current = null;
    onExit(report);
  };

  const isMobile = telemetry?.quality.device === 'mobile';
  const surfaceLabel = telemetry ? SURFACE_TYPE_LABELS[telemetry.surfaceType] : '加载中';
  const playerSnap = telemetry?.player ?? null;
  const combatSnap = telemetry?.combat ?? null;
  const animLabel = playerSnap ? ANIMATION_STATE_LABELS[playerSnap.animationState] : '待机';
  const canDoubleJump = playerSnap?.canDoubleJump ?? false;
  const dodgeCoolingDown = (playerSnap?.dodgeCooldownRemaining ?? 0) > 0.05;
  const isBlocking = combatSnap?.isBlocking ?? false;
  const isChargingHeavy = combatSnap?.isChargingHeavy ?? false;
  const heavyChargeRatio = combatSnap?.heavyChargeRatio ?? 0;
  const heroHpPct = combatSnap
    ? Math.max(0, Math.min(100, (combatSnap.heroHp / Math.max(1, combatSnap.heroMaxHp)) * 100))
    : 100;

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-sky-200 select-none touch-none">
      {/* 全屏 Three.js WebGL 容器（独立于 React 覆盖层，禁止默认右键菜单与手势冲突） */}
      <div
        ref={canvasHostRef}
        onPointerDown={handleCanvasPointerDown}
        onPointerMove={handleCanvasPointerMove}
        onPointerUp={handleCanvasPointerUp}
        onPointerCancel={handleCanvasPointerUp}
        onContextMenu={(e) => e.preventDefault()}
        onWheel={handleCanvasWheel}
        className="absolute inset-0 h-full w-full cursor-crosshair active:cursor-grabbing touch-none"
      />

      {/* WebGL 初始化失败兜底 */}
      {initError && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-sky-50 p-6">
          <div className="max-w-md rounded-2xl bg-white border border-slate-200 p-8 text-center shadow-md">
            <h2 className="text-lg font-bold text-slate-900">3D 渲染引擎无法启动</h2>
            <p className="mt-2 text-sm text-slate-600">{initError}</p>
            <button
              type="button"
              onClick={handleExitClick}
              className="mt-6 inline-flex min-h-11 items-center gap-2 rounded-xl bg-sky-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-sky-700 cursor-pointer"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              返回世界地图
            </button>
          </div>
        </div>
      )}

      {/* 3D 投影战斗反馈层：临时训练木桩生命条与飘字伤害（纯视觉覆盖，pointer-events-none） */}
      {!initError && combatSnap && lifecycleRef.current && (
        <div className="pointer-events-none absolute inset-0 z-10 overflow-hidden">
          {combatSnap.targets.map((target) => {
            const proj = lifecycleRef.current?.projectWorldPoint(
              target.position.x,
              target.position.y + 2.02,
              target.position.z,
            );
            if (!proj || !proj.visible) return null;
            const hpPct = Math.max(0, Math.min(100, (target.hp / Math.max(1, target.maxHp)) * 100));
            return (
              <div
                key={target.id}
                style={{
                  transform: `translate3d(${proj.x}px, ${proj.y}px, 0) translate(-50%, -100%)`,
                }}
                className="absolute top-0 left-0 flex flex-col items-center"
              >
                <div className="rounded-md bg-slate-900/82 px-2 py-0.5 text-[10px] font-semibold text-white border border-white/15 whitespace-nowrap shadow-sm">
                  <span>{target.name}</span>
                  <span className="ml-1.5 text-amber-200 tabular-nums">
                    {target.defeated ? '已失效' : `${target.hp}/${target.maxHp}`}
                  </span>
                </div>
                <div className="mt-0.5 h-1.5 w-24 overflow-hidden rounded-full bg-slate-900/80 border border-white/15">
                  <div
                    style={{ width: `${hpPct}%` }}
                    className={`h-full transition-[width] duration-100 ${
                      target.defeated ? 'bg-slate-500' : 'bg-rose-500'
                    }`}
                  />
                </div>
              </div>
            );
          })}

          {combatSnap.popups.map((popup) => {
            const proj = lifecycleRef.current?.projectWorldPoint(
              popup.worldX,
              popup.worldY,
              popup.worldZ,
            );
            if (!proj || !proj.visible) return null;
            const lifeProgress = Math.min(
              1,
              popup.ageSec / Math.max(0.01, popup.durationSec),
            );
            const remainingSec = Math.max(0, popup.durationSec - popup.ageSec);
            const risePx = lifeProgress * 34;
            const opacity = remainingSec < 0.25 ? remainingSec / 0.25 : 1;
            const styleClass =
              popup.kind === 'heavy'
                ? 'text-amber-300 text-base font-extrabold'
                : popup.kind === 'blocked'
                  ? 'text-sky-200 text-sm font-bold'
                  : popup.kind === 'player_hit'
                    ? 'text-rose-300 text-sm font-bold'
                    : 'text-white text-sm font-bold';
            return (
              <div
                key={popup.id}
                style={{
                  transform: `translate3d(${proj.x}px, ${proj.y - risePx}px, 0) translate(-50%, -100%)`,
                  opacity,
                }}
                className={`absolute top-0 left-0 whitespace-nowrap drop-shadow-[0_2px_2px_rgba(15,23,42,0.95)] tabular-nums ${styleClass}`}
              >
                {popup.text}
              </div>
            );
          })}
        </div>
      )}

      {/* 顶部极简区域与主角状态栏（不遮挡中央 3D 视野，无 backdrop-blur，无精力条） */}
      <div className="pointer-events-none absolute top-3 left-3 right-3 z-20 flex items-start justify-between gap-3">
        <div className="pointer-events-auto flex flex-col gap-1.5 rounded-xl bg-slate-900/84 px-3.5 py-2 text-white shadow-sm border border-white/15">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={handleExitClick}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-white/12 px-2.5 py-1.5 text-xs font-medium text-white transition-colors hover:bg-white/22 cursor-pointer whitespace-nowrap"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              退出场景
            </button>
            <div className="h-4 w-px bg-white/20" aria-hidden="true" />
            <div className="text-xs sm:text-sm leading-tight">
              <div className="font-semibold whitespace-nowrap">
                湖泊秘境
                {playerSnap && (
                  <span className="ml-2 text-[11px] font-normal text-sky-200">
                    {playerSnap.costumeName}
                  </span>
                )}
              </div>
              <div className="text-[11px] text-slate-300 whitespace-nowrap">
                地表：{surfaceLabel} · 状态：{animLabel}
                {combatSnap && combatSnap.comboStep > 0 && (
                  <span className="ml-1.5 text-amber-300 font-semibold">
                    连击 {combatSnap.comboStep}/3
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* 主角基础生命条（严格无精力条）与长按重击蓄力指示 */}
          {combatSnap && (
            <div className="flex items-center gap-2.5 text-[11px]">
              <span className="font-semibold text-emerald-300 whitespace-nowrap tabular-nums">
                HP {combatSnap.heroHp}/{combatSnap.heroMaxHp}
              </span>
              <div className="h-2 w-28 sm:w-36 overflow-hidden rounded-full bg-white/15">
                <div
                  style={{ width: `${heroHpPct}%` }}
                  className="h-full bg-emerald-400 transition-[width] duration-150"
                />
              </div>
              {isBlocking && (
                <span className="inline-flex items-center gap-1 rounded bg-sky-500/85 px-1.5 py-0.5 text-[10px] font-semibold text-white whitespace-nowrap">
                  <Shield className="h-3 w-3" aria-hidden="true" />
                  格挡 -65%
                </span>
              )}
              {isChargingHeavy && (
                <div className="flex items-center gap-1.5">
                  <span className="text-[10px] font-semibold text-amber-300 whitespace-nowrap">
                    重击蓄力
                  </span>
                  <div className="h-1.5 w-14 overflow-hidden rounded-full bg-white/20">
                    <div
                      style={{ width: `${Math.round(heavyChargeRatio * 100)}%` }}
                      className="h-full bg-amber-400"
                    />
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* 右上状态提醒：碰撞边界/深水禁入 或 最近一次战斗命中/格挡反馈 */}
        <div className="flex flex-col items-end gap-1.5">
          {telemetry?.blockedReason && (
            <div
              role="status"
              className="rounded-xl bg-amber-600/95 px-3.5 py-2 text-xs font-medium text-white shadow-sm"
            >
              {telemetry.blockedReason}
            </div>
          )}
          {combatSnap?.lastEventMessage && (
            <div
              role="status"
              className="rounded-xl bg-slate-900/88 border border-sky-300/35 px-3.5 py-1.5 text-xs font-medium text-sky-100 shadow-sm"
            >
              {combatSnap.lastEventMessage}
            </div>
          )}
        </div>
      </div>

      {/* 手机端双拇指专属操作布局：左下虚拟摇杆 + 右下战斗与移动动作弧形区（pointerId 严格隔离，安全区适配） */}
      {isMobile && !initError && (
        <>
          {/* 左下角虚拟摇杆 */}
          <div
            ref={stickBaseRef}
            onPointerDown={(e) => {
              e.stopPropagation();
              e.currentTarget.setPointerCapture(e.pointerId);
              const rect = e.currentTarget.getBoundingClientRect();
              const state = mobileInputRef.current?.startStick(
                e.pointerId,
                rect.left + rect.width / 2,
                rect.top + rect.height / 2,
                rect.width * 0.38,
                e.clientX,
                e.clientY,
              );
              if (state) setStickKnob({ x: state.knobX, y: state.knobY, active: state.active });
            }}
            onPointerMove={(e) => {
              if (mobileInputRef.current?.getStickPointerId() !== e.pointerId) return;
              e.stopPropagation();
              const state = mobileInputRef.current.updateStick(e.pointerId, e.clientX, e.clientY);
              setStickKnob({ x: state.knobX, y: state.knobY, active: state.active });
            }}
            onPointerUp={(e) => {
              if (mobileInputRef.current?.getStickPointerId() !== e.pointerId) return;
              e.stopPropagation();
              const state = mobileInputRef.current.endStick(e.pointerId);
              setStickKnob({ x: state.knobX, y: state.knobY, active: state.active });
            }}
            onPointerCancel={(e) => {
              if (mobileInputRef.current?.getStickPointerId() !== e.pointerId) return;
              const state = mobileInputRef.current.endStick(e.pointerId);
              setStickKnob({ x: state.knobX, y: state.knobY, active: state.active });
            }}
            aria-label="移动虚拟摇杆"
            className="absolute bottom-[calc(4.5rem+env(safe-area-inset-bottom))] left-5 z-20 flex h-32 w-32 items-center justify-center rounded-full border-2 border-white/45 bg-slate-900/45 touch-none"
          >
            <div className="pointer-events-none h-20 w-20 rounded-full border border-white/20" />
            <div
              style={{
                transform: `translate3d(${stickKnob.x}px, ${stickKnob.y}px, 0)`,
              }}
              className={`pointer-events-none absolute h-12 w-12 rounded-full shadow-md transition-colors ${
                stickKnob.active ? 'bg-sky-300' : 'bg-white/85'
              }`}
            />
          </div>

          {/* 右下角拇指弧形动作键区：攻击（轻点三连/长按重击）+ 重击辅助 + 格挡（按住）+ 跳跃/二段跳 + 闪避 */}
          <div className="absolute right-4 bottom-[calc(4.2rem+env(safe-area-inset-bottom))] z-20 flex flex-col items-end gap-2.5 touch-none">
            {/* 上排：重击辅助 + 跳跃/二段跳 */}
            <div className="flex items-end gap-2.5 pr-1">
              <button
                type="button"
                onPointerDown={(e) => {
                  e.stopPropagation();
                  mobileInputRef.current?.tapHeavyAttack();
                }}
                aria-label="重攻击"
                className="flex h-12 w-12 flex-col items-center justify-center rounded-full border-2 border-amber-200/85 bg-amber-600/90 text-white shadow-lg transition-transform active:scale-95 touch-none"
              >
                <Flame className="h-4 w-4" aria-hidden="true" />
                <span className="text-[10px] font-bold leading-none">重击</span>
              </button>

              <button
                type="button"
                onPointerDown={(e) => {
                  e.stopPropagation();
                  mobileInputRef.current?.tapJump();
                }}
                aria-label={canDoubleJump ? '二段跳' : '跳跃'}
                className={`flex h-16 w-16 flex-col items-center justify-center rounded-full border-2 text-white shadow-lg transition-transform active:scale-95 touch-none ${
                  canDoubleJump
                    ? 'border-cyan-200 bg-cyan-500/95'
                    : 'border-sky-200/85 bg-sky-600/92'
                }`}
              >
                <ArrowUp className="h-5 w-5" aria-hidden="true" />
                <span className="mt-0.5 text-[11px] font-bold leading-none">
                  {canDoubleJump ? '二段跳' : '跳跃'}
                </span>
              </button>
            </div>

            {/* 下排：闪避 + 按住格挡 + 主攻击（轻点连击/长按重击） */}
            <div className="flex items-end gap-2.5">
              <button
                type="button"
                onPointerDown={(e) => {
                  e.stopPropagation();
                  mobileInputRef.current?.tapDodge();
                }}
                aria-label="闪避"
                className={`flex h-14 w-14 flex-col items-center justify-center rounded-full border-2 shadow-lg transition-transform active:scale-95 touch-none ${
                  dodgeCoolingDown
                    ? 'border-white/30 bg-slate-800/75 text-slate-300'
                    : 'border-amber-200/80 bg-amber-500/90 text-slate-950'
                }`}
              >
                <Wind className="h-4 w-4" aria-hidden="true" />
                <span className="mt-0.5 text-[10px] font-bold leading-none">闪避</span>
              </button>

              <button
                type="button"
                onPointerDown={(e) => {
                  e.stopPropagation();
                  e.currentTarget.setPointerCapture(e.pointerId);
                  mobileInputRef.current?.startBlockTouch(e.pointerId);
                }}
                onPointerUp={(e) => {
                  e.stopPropagation();
                  mobileInputRef.current?.endBlockTouch(e.pointerId);
                }}
                onPointerCancel={(e) => {
                  e.stopPropagation();
                  mobileInputRef.current?.endBlockTouch(e.pointerId);
                }}
                aria-label="按住格挡"
                className={`flex h-16 w-16 flex-col items-center justify-center rounded-full border-2 text-white shadow-lg transition-transform active:scale-95 touch-none ${
                  isBlocking
                    ? 'border-sky-100 bg-sky-500 ring-2 ring-sky-200'
                    : 'border-sky-200/80 bg-indigo-600/90'
                }`}
              >
                <Shield className="h-5 w-5" aria-hidden="true" />
                <span className="mt-0.5 text-[11px] font-bold leading-none">格挡</span>
              </button>

              <button
                type="button"
                onPointerDown={(e) => {
                  e.stopPropagation();
                  e.currentTarget.setPointerCapture(e.pointerId);
                  mobileInputRef.current?.startAttackTouch(e.pointerId);
                }}
                onPointerUp={(e) => {
                  e.stopPropagation();
                  mobileInputRef.current?.endAttackTouch(e.pointerId);
                }}
                onPointerCancel={(e) => {
                  e.stopPropagation();
                  mobileInputRef.current?.cancelAttackTouch(e.pointerId);
                }}
                aria-label="轻点攻击或长按重击"
                className={`flex h-20 w-20 flex-col items-center justify-center rounded-full border-2 text-white shadow-lg transition-transform active:scale-95 touch-none ${
                  isChargingHeavy
                    ? 'border-amber-100 bg-amber-500 ring-2 ring-amber-200'
                    : 'border-rose-200/90 bg-rose-600/92'
                }`}
              >
                <Sword className="h-6 w-6" aria-hidden="true" />
                <span className="mt-0.5 text-xs font-bold leading-none">
                  {isChargingHeavy ? '蓄力中' : '攻击'}
                </span>
              </button>
            </div>
          </div>
        </>
      )}

      {/* 可按需展开的性能与临时资源监测抽屉 */}
      {showStatsDrawer && telemetry && (
        <aside className="absolute bottom-24 left-1/2 z-20 w-[min(92vw,760px)] -translate-x-1/2 rounded-2xl border border-white/15 bg-slate-900/92 p-4 text-xs text-slate-100 shadow-lg">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-2.5">
            <span className="font-semibold text-white">
              实时渲染统计与临时程序化资源清单
            </span>
            <span className="text-sky-200 tabular-nums">
              设备：{telemetry.quality.device === 'mobile' ? '手机端' : 'PC端'} · 加载耗时{' '}
              {telemetry.loadTimeMs} ms · DPR {telemetry.renderer.pixelRatio}
            </span>
          </div>

          <div className="mt-3 grid grid-cols-2 sm:grid-cols-4 gap-3 tabular-nums">
            <div className="rounded-lg bg-white/8 px-3 py-2">
              <div className="text-slate-400">实际 FPS</div>
              <div className="mt-0.5 text-base font-bold text-white">
                {telemetry.loop.fps || '采样中'}
              </div>
            </div>
            <div className="rounded-lg bg-white/8 px-3 py-2">
              <div className="text-slate-400">Draw Calls</div>
              <div className="mt-0.5 text-base font-bold text-white">
                {telemetry.renderer.drawCalls}
              </div>
            </div>
            <div className="rounded-lg bg-white/8 px-3 py-2">
              <div className="text-slate-400">三角面数（含阴影）</div>
              <div className="mt-0.5 text-base font-bold text-white">
                {telemetry.renderer.triangles.toLocaleString()}
              </div>
            </div>
            <div className="rounded-lg bg-white/8 px-3 py-2">
              <div className="text-slate-400">GPU 几何/贴图</div>
              <div className="mt-0.5 text-base font-bold text-white">
                {telemetry.renderer.geometries} / {telemetry.renderer.textures}
              </div>
            </div>
          </div>

          <div className="mt-3 max-h-36 overflow-y-auto border-t border-white/10 pt-2.5 space-y-1">
            {telemetry.temporaryAssets.map((item) => (
              <div
                key={item.key}
                className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-300"
              >
                <span>
                  {item.label}（{item.category}
                  {item.instanced ? ` · ${item.instanceCount} 实例` : ''}）
                </span>
                <span className="font-mono text-sky-300">{item.replaceableByGlb}</span>
              </div>
            ))}
          </div>
        </aside>
      )}

      {/* 底部统一可折叠控制坞（Zero Viewport Occlusion + 手机端安全区适配） */}
      <div className="pointer-events-none absolute bottom-[calc(0.75rem+env(safe-area-inset-bottom))] left-1/2 z-20 flex w-[min(96vw,940px)] -translate-x-1/2 flex-col items-center">
        <button
          type="button"
          onClick={() => setDockCollapsed((prev) => !prev)}
          className="pointer-events-auto mb-1.5 inline-flex items-center gap-1 rounded-t-lg rounded-b-md border border-white/15 bg-slate-900/82 px-3 py-1 text-[11px] font-medium text-slate-100 hover:bg-slate-800 cursor-pointer whitespace-nowrap"
        >
          {dockCollapsed ? (
            <>
              <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
              展开控制栏
            </>
          ) : (
            <>
              <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
              收起控制栏
            </>
          )}
        </button>

        {!dockCollapsed && (
          <div className="pointer-events-auto flex w-full flex-wrap items-center justify-between gap-2 rounded-2xl border border-white/15 bg-slate-900/86 px-3.5 py-2.5 text-xs text-white shadow-lg">
            {/* 视角切换 */}
            <div className="flex items-center gap-1 overflow-x-auto">
              <Eye className="mr-1 h-3.5 w-3.5 shrink-0 text-sky-300" aria-hidden="true" />
              {LAKE_SECRET_CAMERA_PRESETS.map((preset) => {
                const active = telemetry?.activePresetId === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => lifecycleRef.current?.selectCameraPreset(preset.id)}
                    className={`min-h-8 rounded-lg px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                      active
                        ? 'bg-sky-500 text-white'
                        : 'bg-white/10 text-slate-200 hover:bg-white/18'
                    }`}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>

            {/* 动态画质切换 */}
            <div className="flex items-center gap-1">
              <SlidersHorizontal
                className="mr-1 h-3.5 w-3.5 shrink-0 text-amber-300"
                aria-hidden="true"
              />
              {QUALITY_ORDER.map((tier: QualityTier) => {
                const active = telemetry?.quality.tier === tier;
                return (
                  <button
                    key={tier}
                    type="button"
                    onClick={() => lifecycleRef.current?.setQualityTier(tier)}
                    className={`min-h-8 rounded-lg px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                      active
                        ? 'bg-amber-500 text-slate-950 font-semibold'
                        : 'bg-white/10 text-slate-200 hover:bg-white/18'
                    }`}
                  >
                    {QUALITY_PRESETS[tier].label}
                  </button>
                );
              })}
            </div>

            {/* 操作与战斗测试工具 */}
            <div className="flex items-center gap-1.5 flex-wrap">
              <button
                type="button"
                onClick={() => lifecycleRef.current?.resetTrainingDummies()}
                className="inline-flex min-h-8 items-center gap-1 rounded-lg bg-white/10 px-2.5 py-1 text-xs text-slate-100 hover:bg-white/18 cursor-pointer whitespace-nowrap shrink-0"
              >
                <Target className="h-3.5 w-3.5 text-rose-300" aria-hidden="true" />
                重置木桩
              </button>
              <button
                type="button"
                onClick={() => lifecycleRef.current?.triggerDummyTestStrike()}
                className="inline-flex min-h-8 items-center gap-1 rounded-lg bg-white/10 px-2.5 py-1 text-xs text-slate-100 hover:bg-white/18 cursor-pointer whitespace-nowrap shrink-0"
              >
                <Shield className="h-3.5 w-3.5 text-sky-300" aria-hidden="true" />
                试击测格挡
              </button>
              <button
                type="button"
                onClick={() => lifecycleRef.current?.resetExplorerToSpawn()}
                className="inline-flex min-h-8 items-center gap-1 rounded-lg bg-white/10 px-2.5 py-1 text-xs text-slate-100 hover:bg-white/18 cursor-pointer whitespace-nowrap shrink-0"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                回观景台
              </button>
              <button
                type="button"
                onClick={() => setShowStatsDrawer((prev) => !prev)}
                className={`inline-flex min-h-8 items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  showStatsDrawer
                    ? 'bg-emerald-500 text-slate-950'
                    : 'bg-white/10 text-slate-100 hover:bg-white/18'
                }`}
              >
                <Activity className="h-3.5 w-3.5" aria-hidden="true" />
                性能与资源
              </button>
            </div>

            {/* 极简双端操控提示 */}
            <div className="w-full border-t border-white/10 pt-1.5 text-[11px] text-slate-300 flex flex-wrap items-center justify-between gap-2">
              <span>
                {isMobile
                  ? '左摇杆移动 · 右下攻击(轻点连击/长按重击)/格挡/跳跃/闪避 · 滑屏转视角'
                  : 'WASD 移动 · 左键轻点三连/长按重击 · Q/右键格挡 · Space 跳跃 · Shift 闪避 · T 重置木桩 · G 测格挡'}
              </span>
              {telemetry && (
                <span className="tabular-nums text-sky-200">
                  坐标 ({telemetry.explorerPosition.x.toFixed(1)},{' '}
                  {telemetry.explorerPosition.y.toFixed(1)},{' '}
                  {telemetry.explorerPosition.z.toFixed(1)})
                </span>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
