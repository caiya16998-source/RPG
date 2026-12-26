import { useEffect, useMemo, useState } from 'react';
import type { SceneViewId } from '../../data/sceneViewTypes.ts';
import {
  pickSceneLoadingTip,
  resolveRealmLoadingConfig,
  resolveSceneLoadingVisual,
} from './sceneLoadingConfig.ts';

export interface SceneLoadingScreenProps {
  /** 目标场景 ID（用于匹配专属配图、场景名称、主题色与提示） */
  realmId: SceneViewId;
  /** 真实加载进度（0–100） */
  progress: number;
  /** 当前步骤简短说明 */
  stageLabel: string;
  /** 加载完成时淡出，保持平滑过渡 */
  exiting?: boolean;
  /** 强制横屏或移动端紧凑布局适配 */
  compactLandscape?: boolean;
}

export function SceneLoadingScreen({
  realmId,
  progress,
  stageLabel,
  exiting = false,
  compactLandscape = false,
}: SceneLoadingScreenProps) {
  const realm = useMemo(() => resolveRealmLoadingConfig(realmId), [realmId]);
  const visual = useMemo(() => resolveSceneLoadingVisual(realmId), [realmId]);
  const [imgSrc, setImgSrc] = useState<string>(visual.imageUrl);
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgSrc(visual.imageUrl);
    setImgFailed(false);
  }, [visual.imageUrl]);

  const tip = useMemo(() => pickSceneLoadingTip(realm.order), [realm.order]);
  const clampedPercent = Math.max(0, Math.min(100, Math.round(progress)));
  const formattedOrder = String(realm.order).padStart(2, '0');
  const [minLv, maxLv] = realm.recommendedLevel;

  const handleImageError = () => {
    if (imgSrc !== visual.fallbackUrl) {
      setImgSrc(visual.fallbackUrl);
      return;
    }
    setImgFailed(true);
  };

  return (
    <div
      role="status"
      aria-live="polite"
      aria-busy={!exiting}
      aria-label={`正在前往${realm.name}，进度 ${clampedPercent}%`}
      data-scene-loading={realmId}
      className={`pointer-events-auto absolute inset-0 z-50 h-full w-full overflow-hidden bg-slate-950 text-white select-none transition-opacity duration-300 ease-out ${
        exiting ? 'pointer-events-none opacity-0' : 'opacity-100'
      }`}
    >
      {/* 主题色渐变兜底背景，确保图片未就绪或加载失败时依旧柔和完整 */}
      <div
        aria-hidden="true"
        className="absolute inset-0"
        style={{
          background: `linear-gradient(155deg, ${realm.theme.skyTop}55 0%, #0f172a 55%, #020617 100%)`,
        }}
      />

      {/* 全幅专属场景插画（柔和缓动推镜，遵守 prefers-reduced-motion） */}
      {!imgFailed && (
        <img
          src={imgSrc}
          alt={visual.altText}
          decoding="async"
          fetchPriority="high"
          referrerPolicy="no-referrer"
          onError={handleImageError}
          className="scene-loading-pan absolute inset-0 h-full w-full object-cover object-center"
        />
      )}

      {/* 层次对比暗幕：上半区完整呈现插画光景，底部保障文字 WCAG AA 清晰度 */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-gradient-to-t from-slate-950/92 via-slate-950/42 to-slate-950/18"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-gradient-to-r from-slate-950/60 via-transparent to-transparent"
      />

      {/* 顶部极简品牌字标 */}
      <div
        className={`relative z-10 flex items-center justify-between ${
          compactLandscape ? 'px-5 pt-3' : 'px-6 sm:px-10 lg:px-14 pt-6 sm:pt-8'
        }`}
      >
        <span className="text-xs sm:text-sm font-medium tracking-[0.22em] text-white/85 whitespace-nowrap shrink-0 drop-shadow">
          幻境之旅
        </span>
        <span className="text-xs text-white/75 whitespace-nowrap shrink-0 drop-shadow">
          第 {formattedOrder} 境 · 推荐 Lv.{minLv}–{maxLv}
        </span>
      </div>

      {/* 底部主体信息与加载进度条（宽屏舒适留白，移动端与横屏安全边距适配） */}
      <div
        className={`absolute inset-x-0 bottom-0 z-10 ${
          compactLandscape
            ? 'px-5 pb-4 pt-6'
            : 'px-6 sm:px-10 lg:px-14 pb-7 sm:pb-10 lg:pb-12 pt-10'
        }`}
      >
        <div className="mx-auto max-w-5xl">
          <div className="flex flex-col gap-4 sm:gap-5">
            <div>
              <h2
                className={`font-bold tracking-tight text-white drop-shadow-[0_2px_12px_rgba(2,6,23,0.75)] ${
                  compactLandscape
                    ? 'text-2xl leading-tight'
                    : 'text-3xl sm:text-4xl lg:text-5xl leading-tight'
                }`}
                style={{ textWrap: 'balance' }}
              >
                {realm.name}
              </h2>
              <p
                className={`mt-1.5 text-sky-100/90 drop-shadow-[0_1px_6px_rgba(2,6,23,0.7)] ${
                  compactLandscape ? 'text-xs' : 'text-sm sm:text-base'
                }`}
              >
                {realm.subtitle}
              </p>
            </div>

            {/* 进度条与当前阶段 */}
            <div className="space-y-2">
              <div className="flex items-baseline justify-between gap-4 text-xs sm:text-sm">
                <span className="truncate font-medium text-white/95 drop-shadow">
                  {stageLabel}
                </span>
                <span className="shrink-0 font-semibold tabular-nums tracking-wide text-white drop-shadow">
                  {clampedPercent}%
                </span>
              </div>

              <div
                role="progressbar"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={clampedPercent}
                className="relative h-1.5 w-full overflow-hidden rounded-full bg-white/20 backdrop-blur-[2px]"
              >
                <div
                  className="scene-loading-bar h-full rounded-full transition-transform duration-300 ease-out"
                  style={{
                    transform: `translateX(${clampedPercent - 100}%)`,
                    background: `linear-gradient(90deg, ${realm.theme.accentColor}, #e0f2fe)`,
                    boxShadow: `0 0 14px ${realm.theme.accentColor}cc`,
                  }}
                />
              </div>
            </div>

            {/* 一行精简冒险提示 */}
            <p
              className={`border-t border-white/15 pt-2.5 text-white/80 leading-relaxed drop-shadow ${
                compactLandscape ? 'text-[11px] line-clamp-1' : 'text-xs sm:text-sm'
              }`}
            >
              小提示：{tip}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
