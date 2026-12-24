import * as THREE from 'three';
import type { DeviceProfile } from '../../data/types.ts';
import type { QualityRuntimeInfo } from './QualityManager.ts';

export interface RendererStatsSnapshot {
  drawCalls: number;
  triangles: number;
  geometries: number;
  textures: number;
  pixelRatio: number;
  width: number;
  height: number;
  contextLost: boolean;
}

export interface GlProbeInfo {
  isSoftwareGl: boolean;
  gpuRenderer: string;
}

export interface GameRendererCallbacks {
  onContextLost?: () => void;
  onContextRestored?: () => void;
}

export interface GameRendererInitOptions {
  device: DeviceProfile;
  isSoftwareGl?: boolean;
}

const SOFTWARE_GL_PATTERN = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i;

function inspectGlProbe(gl: WebGLRenderingContext | WebGL2RenderingContext): GlProbeInfo {
  try {
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpuRenderer = String(gl.getParameter(param) ?? 'unknown');
    const isSoftwareGl = SOFTWARE_GL_PATTERN.test(gpuRenderer);
    return { isSoftwareGl, gpuRenderer };
  } catch {
    return { isSoftwareGl: false, gpuRenderer: 'unknown' };
  }
}

function createSingleWebGL2Context(
  canvas: HTMLCanvasElement,
  device: DeviceProfile,
  forceNoAntialias?: boolean,
): { gl: WebGL2RenderingContext; usedAntialias: boolean } {
  const isMobile = device === 'mobile';
  const tryAntialias = forceNoAntialias ? false : true;
  const attempts: Array<WebGLContextAttributes | undefined> = [];

  if (tryAntialias) {
    attempts.push({
      alpha: false,
      depth: true,
      stencil: false,
      antialias: true,
      premultipliedAlpha: true,
      preserveDrawingBuffer: false,
      powerPreference: isMobile ? 'default' : 'high-performance',
      failIfMajorPerformanceCaveat: false,
    });
    if (!isMobile) {
      attempts.push({
        alpha: false,
        depth: true,
        stencil: false,
        antialias: true,
        premultipliedAlpha: true,
        preserveDrawingBuffer: false,
        powerPreference: 'default',
        failIfMajorPerformanceCaveat: false,
      });
    }
  }

  // 移动端/低端 GPU/部分内置浏览器（如微信 X5、老版 WebView）关闭 MSAA 与高性能偏好后可稳定创建
  attempts.push({
    alpha: false,
    depth: true,
    stencil: false,
    antialias: false,
    premultipliedAlpha: true,
    preserveDrawingBuffer: false,
    powerPreference: 'default',
    failIfMajorPerformanceCaveat: false,
  });
  attempts.push({
    alpha: false,
    depth: true,
    antialias: false,
  });
  attempts.push(undefined);

  for (const attrs of attempts) {
    try {
      const ctx = (attrs ? canvas.getContext('webgl2', attrs) : canvas.getContext('webgl2')) as
        | WebGL2RenderingContext
        | null;
      if (ctx) {
        const actualAttrs = ctx.getContextAttributes?.();
        return {
          gl: ctx,
          usedAntialias: Boolean(actualAttrs?.antialias ?? attrs?.antialias),
        };
      }
    } catch {
      // 某些移动端 WebView 在不支持特定属性时会抛异常，继续尝试降级参数
    }
  }

  // 精准诊断失败原因（区分仅支持 WebGL1 的老旧内核与完全禁用了 WebGL 的环境）
  let hasWebgl1 = false;
  try {
    const probeCanvas = document.createElement('canvas');
    hasWebgl1 = Boolean(
      probeCanvas.getContext('webgl') || probeCanvas.getContext('experimental-webgl'),
    );
  } catch {
    hasWebgl1 = false;
  }

  if (hasWebgl1) {
    throw new Error(
      '当前手机浏览器仅支持旧版 WebGL1，无法运行 3D 引擎（需 WebGL2）。请使用系统自带 Safari、Chrome 或新版浏览器打开，并避免在内置旧内核浏览器中启动。',
    );
  }
  throw new Error(
    '当前浏览器未能创建 WebGL2 3D 上下文，可能是显存不足、硬件加速被禁用或打开的标签页过多。请关闭多余网页或重启浏览器后重试。',
  );
}

/**
 * WebGLRenderer 封装：
 * - 单实例、单上下文管理（不再提前创建临时探测上下文调用 loseContext，杜绝移动端 WebView 上下文配额冲突）；
 * - 移动端渐进降级创建 WebGL2（关闭高性能偏好/关闭 MSAA/最小属性重试），提升 iOS/Android/微信内置浏览器兼容性；
 * - 统一 SRGB 色彩空间与 ACESFilmic 色调映射；
 * - 按设备与画质档位限制 DPR 上限，避免高分屏手机过载；
 * - 处理 webglcontextlost / webglcontextrestored 与彻底销毁。
 */
export class GameRenderer {
  public readonly renderer: THREE.WebGLRenderer;
  public readonly domElement: HTMLCanvasElement;
  private readonly container: HTMLElement;
  private readonly glProbe: GlProbeInfo;
  private readonly isSoftwareGl: boolean;
  private readonly callbacks?: GameRendererCallbacks;

  private width = 1;
  private height = 1;
  private currentPixelRatio = 1;
  private contextLost = false;
  private disposed = false;

  constructor(
    container: HTMLElement,
    qualityOrInit: QualityRuntimeInfo | GameRendererInitOptions,
    callbacks?: GameRendererCallbacks,
  ) {
    this.container = container;
    this.callbacks = callbacks;

    const canvas = document.createElement('canvas');
    const forceNoAntialias = qualityOrInit.isSoftwareGl === true;
    const { gl, usedAntialias } = createSingleWebGL2Context(
      canvas,
      qualityOrInit.device,
      forceNoAntialias,
    );

    const detectedProbe = inspectGlProbe(gl);
    this.glProbe =
      qualityOrInit.isSoftwareGl !== undefined
        ? {
            isSoftwareGl: qualityOrInit.isSoftwareGl,
            gpuRenderer: detectedProbe.gpuRenderer,
          }
        : detectedProbe;
    this.isSoftwareGl = this.glProbe.isSoftwareGl;

    const actualAttrs = gl.getContextAttributes?.();
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      context: gl,
      antialias: usedAntialias,
      alpha: Boolean(actualAttrs?.alpha ?? false),
      stencil: Boolean(actualAttrs?.stencil ?? false),
      depth: Boolean(actualAttrs?.depth ?? true),
      powerPreference: qualityOrInit.device === 'mobile' ? 'default' : 'high-performance',
      failIfMajorPerformanceCaveat: false,
    });

    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.96;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    this.domElement = this.renderer.domElement;
    this.domElement.style.display = 'block';
    this.domElement.style.width = '100%';
    this.domElement.style.height = '100%';
    this.domElement.style.touchAction = 'none';

    this.container.appendChild(this.domElement);

    this.domElement.addEventListener('webglcontextlost', this.handleContextLost, false);
    this.domElement.addEventListener('webglcontextrestored', this.handleContextRestored, false);

    if ('preset' in qualityOrInit) {
      this.applyQuality(qualityOrInit);
    }
    const rect = container.getBoundingClientRect();
    const initialW = container.clientWidth > 0 ? container.clientWidth : rect.width;
    const initialH = container.clientHeight > 0 ? container.clientHeight : rect.height;
    this.resize(Math.max(1, Math.floor(initialW)), Math.max(1, Math.floor(initialH)));
  }

  getGlProbe(): GlProbeInfo {
    return this.glProbe;
  }

  applyQuality(info: QualityRuntimeInfo): void {
    if (this.disposed) return;
    const rawDpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
    const targetDpr = info.isSoftwareGl
      ? 1
      : Math.max(0.65, Math.min(rawDpr, info.preset.maxDpr) * info.preset.renderScale);

    this.currentPixelRatio = Number(targetDpr.toFixed(2));
    this.renderer.setPixelRatio(this.currentPixelRatio);

    const shadowsOn = !info.isSoftwareGl && info.preset.shadowMapSize > 0;
    if (this.renderer.shadowMap.enabled !== shadowsOn) {
      this.renderer.shadowMap.enabled = shadowsOn;
      this.renderer.shadowMap.needsUpdate = true;
    }

    this.renderer.setSize(this.width, this.height, false);
  }

  resize(width: number, height: number): void {
    if (this.disposed) return;
    const safeW = Math.max(1, Math.floor(width));
    const safeH = Math.max(1, Math.floor(height));
    if (safeW === this.width && safeH === this.height) return;
    this.width = safeW;
    this.height = safeH;
    this.renderer.setSize(safeW, safeH, false);
  }

  precompile(scene: THREE.Scene, camera: THREE.Camera): void {
    if (this.disposed || this.isSoftwareGl || this.contextLost) return;
    try {
      this.renderer.compile(scene, camera);
    } catch {
      // 部分移动端 GPU 驱动在全场景预编译阶段可能报错，交由首帧按需编译
    }
  }

  render(scene: THREE.Scene, camera: THREE.Camera): void {
    if (this.disposed || this.contextLost) return;
    this.renderer.render(scene, camera);
  }

  getStats(): RendererStatsSnapshot {
    return {
      drawCalls: this.renderer.info.render.calls,
      triangles: this.renderer.info.render.triangles,
      geometries: this.renderer.info.memory.geometries,
      textures: this.renderer.info.memory.textures,
      pixelRatio: this.currentPixelRatio,
      width: this.width,
      height: this.height,
      contextLost: this.contextLost,
    };
  }

  isContextLost(): boolean {
    return this.contextLost;
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.domElement.removeEventListener('webglcontextlost', this.handleContextLost, false);
    this.domElement.removeEventListener('webglcontextrestored', this.handleContextRestored, false);
    this.renderer.renderLists.dispose();
    this.renderer.dispose();
    if (this.domElement.parentNode === this.container) {
      this.container.removeChild(this.domElement);
    }
  }

  private handleContextLost = (event: Event): void => {
    event.preventDefault();
    this.contextLost = true;
    this.callbacks?.onContextLost?.();
  };

  private handleContextRestored = (): void => {
    this.contextLost = false;
    this.callbacks?.onContextRestored?.();
  };
}
