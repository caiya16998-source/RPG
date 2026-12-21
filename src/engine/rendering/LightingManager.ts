import * as THREE from 'three';
import type { QualityTier, RealmVisualTheme } from '../../data/types.ts';
import type { QualityRuntimeInfo } from './QualityManager.ts';

export interface ShadowFrustumMetrics {
  readonly enabled: boolean;
  readonly mapSize: number;
  readonly bound: number;
  readonly texelWorldSize: number;
  readonly targetX: number;
  readonly targetY: number;
  readonly targetZ: number;
  readonly casterCullRadius: number;
}

const SHADOW_BOUND_BY_TIER: Record<QualityTier, number> = {
  low: 0,
  medium: 32,
  high: 44,
  ultra: 56,
};

const SHADOW_RADIUS_BY_TIER: Record<QualityTier, number> = {
  low: 0,
  medium: 2.0,
  high: 2.4,
  ultra: 2.8,
};

/** 太阳主方向光与焦点的恒定距离（确保高海拔山顶 P0 与盆地底部湖面均处于阴影深度安全区间） */
const SUN_LIGHT_DISTANCE = 92;

/** 湖泊秘境规范太阳方向向量（与 EnvironmentManager 天空穹顶太阳光晕严格统一） */
export const DEFAULT_SUN_DIRECTION = new THREE.Vector3(46, 62, 26).normalize();

/**
 * 童话室外暖冷光照与动态跟随阴影管理器（PHASE B-01 升级版）：
 * - 暖阳主平行光：阴影中心随主角平滑跟随 + 世界空间光空间纹素对齐，消除大盆地阴影盲区与移动抖动；
 * - 按画质档位差异化控制阴影视锥范围、分辨率与柔和度（Low 档保持关闭实时阴影）；
 * - 天空蓝/草地绿室外半球光 + 柔和逆光轮廓补光，严格遵守 preset.maxLights 上限。
 */
export class LightingManager {
  private readonly group = new THREE.Group();
  private readonly sunLight: THREE.DirectionalLight;
  private readonly hemiLight: THREE.HemisphereLight;
  private readonly rimLight: THREE.DirectionalLight;

  private readonly sunDir = DEFAULT_SUN_DIRECTION.clone();
  private readonly lightRight = new THREE.Vector3();
  private readonly lightUp = new THREE.Vector3();
  private readonly smoothFocus = new THREE.Vector3(0, 0, 8);
  private readonly snappedTarget = new THREE.Vector3(0, 0, 8);

  private currentShadowSize = 0;
  private currentShadowBound = 44;
  private hasInitializedFocus = false;

  constructor(scene: THREE.Scene, theme: RealmVisualTheme, qualityInfo: QualityRuntimeInfo) {
    this.group.name = 'lighting_rig';

    // 构建稳定的光源正交基用于世界空间纹素量化（防止镜头或角色微动造成阴影边缘闪烁）
    this.lightRight.crossVectors(THREE.Object3D.DEFAULT_UP, this.sunDir).normalize();
    this.lightUp.crossVectors(this.sunDir, this.lightRight).normalize();

    // PHASE B-02-B-VISUAL-FIX：柔和暖阳直照与通透天光补光平衡（减少纯冷蓝/暗绿对人物肤色的偏色，提升自然明暗层次）
    const skyFill = new THREE.Color(theme.skyTop).lerp(new THREE.Color('#B6E1FF'), 0.52);
    const groundFill = new THREE.Color(theme.groundTint).lerp(new THREE.Color('#7E8E58'), 0.55);
    const sunTint = new THREE.Color(theme.sunColor).lerp(new THREE.Color('#FFECBA'), 0.55);

    this.hemiLight = new THREE.HemisphereLight(skyFill, groundFill, 0.58);
    this.hemiLight.position.set(0, 80, 0);
    this.group.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(sunTint, 1.72);
    this.sunLight.shadow.camera.near = 10;
    this.sunLight.shadow.camera.far = 210;
    this.sunLight.shadow.bias = -0.00045;
    this.sunLight.shadow.normalBias = 0.032;
    this.sunLight.shadow.radius = 2.4;
    this.group.add(this.sunLight);
    this.group.add(this.sunLight.target);

    this.rimLight = new THREE.DirectionalLight('#E6F2FA', 0.22);
    this.rimLight.position.set(-48, 30, -55);
    this.rimLight.castShadow = false;
    this.group.add(this.rimLight);

    scene.add(this.group);
    this.applyQuality(qualityInfo);
    this.applySnappedShadowTransform();
  }

  applyQuality(info: QualityRuntimeInfo): void {
    const shadowSize = info.isSoftwareGl ? 0 : info.preset.shadowMapSize;
    const enableShadows = shadowSize > 0;
    this.currentShadowSize = shadowSize;
    this.sunLight.castShadow = enableShadows;

    if (enableShadows) {
      const bound = SHADOW_BOUND_BY_TIER[info.tier] || 44;
      this.currentShadowBound = bound;
      this.sunLight.shadow.camera.left = -bound;
      this.sunLight.shadow.camera.right = bound;
      this.sunLight.shadow.camera.top = bound;
      this.sunLight.shadow.camera.bottom = -bound;
      this.sunLight.shadow.camera.updateProjectionMatrix();
      this.sunLight.shadow.radius = SHADOW_RADIUS_BY_TIER[info.tier];

      if (
        this.sunLight.shadow.mapSize.width !== shadowSize ||
        this.sunLight.shadow.mapSize.height !== shadowSize
      ) {
        this.sunLight.shadow.mapSize.set(shadowSize, shadowSize);
        if (this.sunLight.shadow.map) {
          this.sunLight.shadow.map.dispose();
          this.sunLight.shadow.map = null;
        }
      }
      this.applySnappedShadowTransform();
    } else {
      this.currentShadowBound = 0;
      if (this.sunLight.shadow.map) {
        this.sunLight.shadow.map.dispose();
        this.sunLight.shadow.map = null;
      }
    }

    this.rimLight.visible = info.preset.maxLights >= 3;
  }

  /**
   * 实时更新动态阴影跟随焦点（主角脚下位置），执行平滑阻尼与光空间纹素对齐。
   * - 场景初始加载、传送或复位至山顶观景台时传 immediate = true，零延迟覆盖主角与周围地标；
   * - 日常移动使用平滑指数逼近 + 世界空间纹素对齐，避免阴影边缘抖动或跳变。
   */
  updateShadowFocus(
    x: number,
    y: number,
    z: number,
    dtSec = 0.016,
    immediate = false,
  ): void {
    if (immediate || !this.hasInitializedFocus) {
      this.smoothFocus.set(x, y, z);
      this.hasInitializedFocus = true;
    } else {
      const alpha = 1 - Math.exp(-8.5 * Math.max(0, Math.min(0.1, dtSec)));
      this.smoothFocus.x += (x - this.smoothFocus.x) * alpha;
      this.smoothFocus.y += (y - this.smoothFocus.y) * alpha;
      this.smoothFocus.z += (z - this.smoothFocus.z) * alpha;
    }

    this.applySnappedShadowTransform();
  }

  private applySnappedShadowTransform(): void {
    if (this.currentShadowSize > 0 && this.currentShadowBound > 0) {
      const texelWorldSize = (this.currentShadowBound * 2) / this.currentShadowSize;
      const projRight = this.smoothFocus.dot(this.lightRight);
      const projUp = this.smoothFocus.dot(this.lightUp);
      const projDepth = this.smoothFocus.dot(this.sunDir);

      const snappedRight = Math.round(projRight / texelWorldSize) * texelWorldSize;
      const snappedUp = Math.round(projUp / texelWorldSize) * texelWorldSize;

      this.snappedTarget
        .copy(this.lightRight)
        .multiplyScalar(snappedRight)
        .addScaledVector(this.lightUp, snappedUp)
        .addScaledVector(this.sunDir, projDepth);
    } else {
      this.snappedTarget.copy(this.smoothFocus);
    }

    this.sunLight.target.position.copy(this.snappedTarget);
    this.sunLight.position
      .copy(this.snappedTarget)
      .addScaledVector(this.sunDir, SUN_LIGHT_DISTANCE);
    this.sunLight.target.updateMatrixWorld();
    this.sunLight.updateMatrixWorld();
  }

  getSunDirection(out = new THREE.Vector3()): THREE.Vector3 {
    return out.copy(this.sunDir);
  }

  getShadowFocusPosition(out = new THREE.Vector3()): THREE.Vector3 {
    return out.copy(this.snappedTarget);
  }

  getShadowMetrics(): ShadowFrustumMetrics {
    const enabled = this.sunLight.castShadow && this.currentShadowSize > 0;
    const bound = enabled ? this.currentShadowBound : 0;
    return {
      enabled,
      mapSize: this.currentShadowSize,
      bound,
      texelWorldSize: enabled ? (bound * 2) / this.currentShadowSize : 0,
      targetX: this.snappedTarget.x,
      targetY: this.snappedTarget.y,
      targetZ: this.snappedTarget.z,
      casterCullRadius: enabled ? bound * 1.18 : 0,
    };
  }

  /**
   * 精确校验世界坐标点是否处于当前平行光正交阴影视锥内（供验收与测试核验各探索地标阴影覆盖）
   */
  isPointInShadowFrustum(x: number, y: number, z: number): boolean {
    if (!this.sunLight.castShadow || this.currentShadowBound <= 0) return false;
    const dx = x - this.snappedTarget.x;
    const dy = y - this.snappedTarget.y;
    const dz = z - this.snappedTarget.z;
    const localR = dx * this.lightRight.x + dy * this.lightRight.y + dz * this.lightRight.z;
    const localU = dx * this.lightUp.x + dy * this.lightUp.y + dz * this.lightUp.z;
    const localD = dx * this.sunDir.x + dy * this.sunDir.y + dz * this.sunDir.z;
    const depthFromLight = SUN_LIGHT_DISTANCE - localD;
    return (
      Math.abs(localR) <= this.currentShadowBound &&
      Math.abs(localU) <= this.currentShadowBound &&
      depthFromLight >= this.sunLight.shadow.camera.near &&
      depthFromLight <= this.sunLight.shadow.camera.far
    );
  }

  dispose(scene: THREE.Scene): void {
    if (this.sunLight.shadow.map) {
      this.sunLight.shadow.map.dispose();
      this.sunLight.shadow.map = null;
    }
    scene.remove(this.group);
    this.group.clear();
  }
}
