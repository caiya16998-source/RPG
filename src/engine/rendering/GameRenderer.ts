import * as THREE from 'three';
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

export interface GameRendererCallbacks {
  onContextLost?: () => void;
  onContextRestored?: () => void;
}

/**
 * WebGLRenderer 封装：
 * - 单实例管理，禁止重复创建；
 * - 统一 SRGB 色彩空间与 ACESFilmic 色调映射；
 * - 按设备与画质档位限制 DPR 上限，避免高分屏手机过载；
 * - 处理 webglcontextlost / webglcontextrestored 与彻底销毁。
 */
export class GameRenderer {
  public readonly renderer: THREE.WebGLRenderer;
  public readonly domElement: HTMLCanvasElement;
  private readonly container: HTMLElement;
  private readonly isSoftwareGl: boolean;
  private readonly callbacks?: GameRendererCallbacks;

  private width = 1;
  private height = 1;
  private currentPixelRatio = 1;
  private contextLost = false;
  private disposed = false;

  constructor(
    container: HTMLElement,
    qualityInfo: QualityRuntimeInfo,
    callbacks?: GameRendererCallbacks,
  ) {
    this.container = container;
    this.isSoftwareGl = qualityInfo.isSoftwareGl;
    this.callbacks = callbacks;

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
      alpha: false,
      stencil: false,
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

    this.applyQuality(qualityInfo);
    const rect = container.getBoundingClientRect();
    const initialW = container.clientWidth > 0 ? container.clientWidth : rect.width;
    const initialH = container.clientHeight > 0 ? container.clientHeight : rect.height;
    this.resize(Math.max(1, Math.floor(initialW)), Math.max(1, Math.floor(initialH)));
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
    this.renderer.compile(scene, camera);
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
