import {
  QUALITY_ORDER,
  QUALITY_PRESETS,
  detectRecommendedQuality,
  stepDownQuality,
} from '../../data/quality.data.ts';
import type { DeviceProfile, QualityPreset, QualityTier } from '../../data/types.ts';

export interface QualityRuntimeInfo {
  device: DeviceProfile;
  isSoftwareGl: boolean;
  gpuRenderer: string;
  tier: QualityTier;
  preset: QualityPreset;
  drawDistance: number;
  autoAdapt: boolean;
}

type QualityChangeListener = (info: QualityRuntimeInfo) => void;

/** PHASE B-02-C 四档全局远裁剪面单一配置源（覆盖全部 15 座远山最远顶点 338.2m 与远空云层） */
export const DRAW_DISTANCE_BY_TIER = {
  low: 355,
  medium: 370,
  high: 390,
  ultra: 420,
} as const satisfies Readonly<Record<QualityTier, number>>;

export function detectDeviceProfile(): DeviceProfile {
  if (typeof window === 'undefined') return 'pc';
  const hasCoarsePointer =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(pointer: coarse)').matches;
  const smallViewport = window.innerWidth <= 900 && ('ontouchstart' in window || navigator.maxTouchPoints > 0);
  return hasCoarsePointer || smallViewport ? 'mobile' : 'pc';
}

export function probeSoftwareWebGL(): { isSoftwareGl: boolean; gpuRenderer: string } {
  if (typeof document === 'undefined') {
    return { isSoftwareGl: true, gpuRenderer: 'non-browser' };
  }
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') ?? canvas.getContext('webgl');
    if (!gl) {
      return { isSoftwareGl: true, gpuRenderer: 'unavailable' };
    }
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpuRenderer = String(gl.getParameter(param) ?? 'unknown');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    const isSoftwareGl = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpuRenderer);
    return { isSoftwareGl, gpuRenderer };
  } catch {
    return { isSoftwareGl: true, gpuRenderer: 'probe-error' };
  }
}

/**
 * 动态画质管理器：接入第二阶段四档画质配置，自动区分 PC / 手机与软件 WebGL，
 * 手机端默认不启用 PC 最高档，并支持手动切换与低帧率自动降档。
 */
export class QualityManager {
  private readonly device: DeviceProfile;
  private readonly isSoftwareGl: boolean;
  private readonly gpuRenderer: string;
  private tier: QualityTier;
  private autoAdapt: boolean;
  private lowFpsDurationSec = 0;
  private readonly listeners = new Set<QualityChangeListener>();

  constructor(options?: {
    device?: DeviceProfile;
    isSoftwareGl?: boolean;
    gpuRenderer?: string;
    initialTier?: QualityTier;
    autoAdapt?: boolean;
  }) {
    this.device = options?.device ?? detectDeviceProfile();
    const probe =
      options?.isSoftwareGl !== undefined
        ? {
            isSoftwareGl: options.isSoftwareGl,
            gpuRenderer: options.gpuRenderer ?? (options.isSoftwareGl ? 'software-override' : 'gpu-override'),
          }
        : probeSoftwareWebGL();

    this.isSoftwareGl = probe.isSoftwareGl;
    this.gpuRenderer = probe.gpuRenderer;
    this.autoAdapt = options?.autoAdapt ?? true;

    const nav = typeof navigator !== 'undefined' ? (navigator as Navigator & { deviceMemory?: number }) : undefined;
    const recommended = detectRecommendedQuality({
      device: this.device,
      hardwareConcurrency: nav?.hardwareConcurrency,
      deviceMemoryGb: nav?.deviceMemory,
      isSoftwareGl: this.isSoftwareGl,
    });

    // 手机端初始画质上限强制不超过 high，避免直接使用 PC 最高档
    const safeDefault =
      this.device === 'mobile' && recommended === 'ultra' ? 'high' : recommended;

    this.tier = options?.initialTier ?? safeDefault;
  }

  getInfo(): QualityRuntimeInfo {
    return {
      device: this.device,
      isSoftwareGl: this.isSoftwareGl,
      gpuRenderer: this.gpuRenderer,
      tier: this.tier,
      preset: QUALITY_PRESETS[this.tier],
      drawDistance: DRAW_DISTANCE_BY_TIER[this.tier],
      autoAdapt: this.autoAdapt,
    };
  }

  getAvailableTiers(): readonly QualityTier[] {
    return QUALITY_ORDER;
  }

  setTier(nextTier: QualityTier, disableAutoAdapt = true): void {
    if (disableAutoAdapt) {
      this.autoAdapt = false;
    }
    if (this.tier === nextTier) return;
    this.tier = nextTier;
    this.lowFpsDurationSec = 0;
    this.notify();
  }

  setAutoAdapt(enabled: boolean): void {
    this.autoAdapt = enabled;
    this.lowFpsDurationSec = 0;
    this.notify();
  }

  /**
   * 运行期帧率自适应检查（软件 WebGL 模式下不重复触发无意义降档）
   */
  recordFrameSample(fps: number, dtSec: number): boolean {
    if (!this.autoAdapt || this.isSoftwareGl || this.tier === 'low') {
      return false;
    }
    const minTargetFps = this.device === 'mobile' ? 28 : 42;
    if (fps > 0 && fps < minTargetFps) {
      this.lowFpsDurationSec += dtSec;
      if (this.lowFpsDurationSec >= 4.0) {
        const next = stepDownQuality(this.tier);
        if (next !== this.tier) {
          this.tier = next;
          this.lowFpsDurationSec = 0;
          this.notify();
          return true;
        }
      }
    } else {
      this.lowFpsDurationSec = Math.max(0, this.lowFpsDurationSec - dtSec * 0.5);
    }
    return false;
  }

  subscribe(listener: QualityChangeListener): () => void {
    this.listeners.add(listener);
    listener(this.getInfo());
    return () => {
      this.listeners.delete(listener);
    };
  }

  dispose(): void {
    this.listeners.clear();
  }

  private notify(): void {
    const info = this.getInfo();
    for (const listener of this.listeners) {
      listener(info);
    }
  }
}
