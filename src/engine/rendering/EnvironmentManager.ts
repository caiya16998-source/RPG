import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type { QualityTier, RealmVisualTheme } from '../../data/types.ts';
import type { QualityRuntimeInfo } from './QualityManager.ts';
import { DEFAULT_SUN_DIRECTION } from './LightingManager.ts';
import {
  createSkyAndCloudsSystem,
  type SkyAndCloudsSystemHandle,
} from './SkyAndCloudsSystem.ts';

/** 四档 FogExp2 指数雾密度基准常量（PHASE B-02-C 仅做常量结构化，严格保持原值不变） */
export const FOG_DENSITY_BY_TIER = {
  low: 0.0038,
  medium: 0.0032,
  high: 0.0027,
  ultra: 0.0024,
} as const satisfies Readonly<Record<QualityTier, number>>;

export type EnvironmentReflectionMode = 'outdoor_sky' | 'room_legacy';

export interface OutdoorEnvironmentMetrics {
  readonly mode: EnvironmentReflectionMode;
  readonly environmentIntensity: number;
  readonly skyZenithHex: string;
  readonly skyHorizonHex: string;
  readonly groundMeadowHex: string;
  readonly lakeBounceHex: string;
  readonly sunDirection: readonly [number, number, number];
}

/**
 * 构建轻量级室外晴空-草地-湖泊环境反射源场景（供 PMREMGenerator 一次性烘焙立方体反射贴图）：
 * - 替代纯室内摄影棚风格的 RoomEnvironment，消除灰白洗淡感；
 * - 顶部晴空蓝 + 地平线澄明薄雾 + 与主方向光 1:1 对齐的暖阳高光瓣 + 底部草地与碧水弹射反射；
 * - 仅包含 1 个低面数内翻渐变球体，烘焙完成后立即销毁，零运行时 Draw Call 开销。
 */
export function buildOutdoorEnvironmentScene(
  theme: RealmVisualTheme,
  sunDirection: THREE.Vector3,
): { scene: THREE.Scene; dispose: () => void } {
  const envScene = new THREE.Scene();

  const zenith = new THREE.Color(theme.skyTop).lerp(new THREE.Color('#3E9DE2'), 0.35);
  const horizon = new THREE.Color(theme.skyBottom).lerp(new THREE.Color('#C4E8FF'), 0.5);
  const sunTint = new THREE.Color(theme.sunColor).lerp(new THREE.Color('#FFE8B2'), 0.45);
  const meadowBounce = new THREE.Color(theme.groundTint).lerp(new THREE.Color('#3F7A4C'), 0.55);
  const lakeBounce = new THREE.Color(theme.waterColor).lerp(new THREE.Color('#278EA8'), 0.6);
  const rockRimBounce = new THREE.Color('#7C8994');

  const sphereGeo = new THREE.SphereGeometry(24, 24, 16);
  const sphereMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    toneMapped: false,
    uniforms: {
      uZenith: { value: zenith },
      uHorizon: { value: horizon },
      uSunColor: { value: sunTint },
      uSunDir: { value: sunDirection.clone().normalize() },
      uMeadow: { value: meadowBounce },
      uLake: { value: lakeBounce },
      uRockRim: { value: rockRimBounce },
    },
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uZenith;
      uniform vec3 uHorizon;
      uniform vec3 uSunColor;
      uniform vec3 uSunDir;
      uniform vec3 uMeadow;
      uniform vec3 uLake;
      uniform vec3 uRockRim;
      varying vec3 vDir;

      void main() {
        vec3 d = normalize(vDir);
        float y = d.y;

        // 上半球：晴空天光过渡（保留饱和天空蓝供金属剑盾与水面反射）
        vec3 skyCol = mix(uHorizon, uZenith, smoothstep(0.0, 0.72, max(y, 0.0)));

        // 下半球：近地平线暖灰岩壁反射 -> 中段草地绿弹射 -> 底部碧蓝湖水弹射
        float downT = clamp(-y, 0.0, 1.0);
        vec3 groundCol = mix(uRockRim, uMeadow, smoothstep(0.0, 0.35, downT));
        groundCol = mix(groundCol, uLake, smoothstep(0.32, 0.92, downT) * 0.55);

        // 地平线柔和衔接（避免生硬分割线）
        vec3 col = mix(groundCol, skyCol, smoothstep(-0.08, 0.1, y));

        // 太阳方向高光瓣（为金属、湿岩与木桥铜饰提供自然暖阳镜面反射，不过曝）
        float sunDot = max(dot(d, normalize(uSunDir)), 0.0);
        col += uSunColor * (pow(sunDot, 12.0) * 0.45 + pow(sunDot, 96.0) * 1.45);

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });

  const envSphere = new THREE.Mesh(sphereGeo, sphereMat);
  envScene.add(envSphere);

  return {
    scene: envScene,
    dispose() {
      sphereGeo.dispose();
      sphereMat.dispose();
      envScene.clear();
    },
  };
}

/**
 * 环境与天空管理器（PHASE B-01 升级版）：
 * - 生成室外晴空-草地-湖泊 PMREM 环境反射贴图（并保留 room_legacy 对照回退能力）；
 * - 将天空穹顶 uSunDir 与 LightingManager 主平行光方向 1:1 统一；
 * - 配置与地平线色彩一致的环境雾效与童话白云群。
 */
export class EnvironmentManager {
  private readonly scene: THREE.Scene;
  private envRenderTarget: THREE.WebGLRenderTarget | null = null;
  private skyAndClouds: SkyAndCloudsSystemHandle | null = null;
  private readonly sunDirection = new THREE.Vector3();
  private readonly reflectionMode: EnvironmentReflectionMode;
  private readonly metrics: OutdoorEnvironmentMetrics;

  constructor(
    renderer: THREE.WebGLRenderer,
    scene: THREE.Scene,
    theme: RealmVisualTheme,
    qualityInfo: QualityRuntimeInfo,
    options?: {
      sunDirection?: THREE.Vector3;
      reflectionMode?: EnvironmentReflectionMode;
    },
  ) {
    this.scene = scene;
    this.sunDirection
      .copy(options?.sunDirection ?? DEFAULT_SUN_DIRECTION)
      .normalize();
    this.reflectionMode = options?.reflectionMode ?? 'outdoor_sky';

    // 1. PMREM 环境反射贴图（默认使用室外晴空-草地-湖泊环境，保留 room_legacy 对照模式）
    try {
      const gl = renderer.getContext?.();
      if (!gl || !gl.isContextLost?.()) {
        const pmremGenerator = new THREE.PMREMGenerator(renderer);
        try {
          if (this.reflectionMode === 'outdoor_sky') {
            const outdoorEnv = buildOutdoorEnvironmentScene(theme, this.sunDirection);
            this.envRenderTarget = pmremGenerator.fromScene(outdoorEnv.scene, 0.035);
            outdoorEnv.dispose();
            scene.environmentIntensity = 0.50;
          } else {
            const roomEnv = new RoomEnvironment();
            this.envRenderTarget = pmremGenerator.fromScene(roomEnv, 0.04);
            roomEnv.dispose();
            scene.environmentIntensity = 0.42;
          }
          scene.environment = this.envRenderTarget.texture;
        } finally {
          pmremGenerator.dispose();
        }
      }
    } catch {
      // 某些移动端 WebView/老旧 GPU 不支持浮点离屏渲染目标时安全降级跳过 PMREM 烘焙
      if (this.envRenderTarget) {
        this.envRenderTarget.dispose();
        this.envRenderTarget = null;
      }
      scene.environment = null;
    }

    this.metrics = {
      mode: this.reflectionMode,
      environmentIntensity: scene.environmentIntensity,
      skyZenithHex: theme.skyTop,
      skyHorizonHex: theme.skyBottom,
      groundMeadowHex: theme.groundTint,
      lakeBounceHex: theme.waterColor,
      sunDirection: [this.sunDirection.x, this.sunDirection.y, this.sunDirection.z],
    };

    // 2 & 3. PHASE B-02-B：委托独立模块构建 r187 大气散射天空穹顶与双层动态云（1 Draw Call / 四档实例控制）
    this.skyAndClouds = createSkyAndCloudsSystem(this.sunDirection, qualityInfo, theme);
    scene.add(this.skyAndClouds.sky.mesh);
    scene.add(this.skyAndClouds.clouds.group);

    scene.background = new THREE.Color('#C2E8FF');
    this.applyQuality(qualityInfo, theme);
  }

  getSunDirection(out = new THREE.Vector3()): THREE.Vector3 {
    return out.copy(this.sunDirection);
  }

  getEnvironmentMetrics(): OutdoorEnvironmentMetrics {
    return this.metrics;
  }

  getSkyAndClouds(): SkyAndCloudsSystemHandle | null {
    return this.skyAndClouds;
  }

  applyQuality(info: QualityRuntimeInfo, theme?: RealmVisualTheme): void {
    const fogColor =
      theme?.fogColor ??
      (this.scene.fog instanceof THREE.FogExp2
        ? `#${this.scene.fog.color.getHexString()}`
        : '#C4E9FF');
    const density = FOG_DENSITY_BY_TIER[info.tier];
    if (this.scene.fog instanceof THREE.FogExp2) {
      this.scene.fog.color.set(fogColor);
      this.scene.fog.density = density;
    } else {
      this.scene.fog = new THREE.FogExp2(fogColor, density);
    }
    if (this.skyAndClouds) {
      this.skyAndClouds.clouds.group.visible = true;
      this.skyAndClouds.applyQuality(info, theme);
    }
  }

  update(dt: number, cameraPos: THREE.Vector3): void {
    this.skyAndClouds?.update(dt, cameraPos);
  }

  dispose(): void {
    if (this.skyAndClouds) {
      this.skyAndClouds.dispose();
      this.skyAndClouds = null;
    }

    if (this.envRenderTarget) {
      this.envRenderTarget.dispose();
      this.envRenderTarget = null;
    }
    this.scene.environment = null;
  }
}
