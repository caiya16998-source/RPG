import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type { RealmVisualTheme } from '../../data/types.ts';
import type { QualityRuntimeInfo } from './QualityManager.ts';

/**
 * 环境与天空管理器：
 * - 生成零外部依赖的 PMREM 室内外通用反射环境贴图（避免金属与水面暗淡）；
 * - 构建明快梦幻的渐变天空穹顶与柔和云朵光晕；
 * - 配置与地平线色彩一致的环境雾效。
 */
export class EnvironmentManager {
  private readonly scene: THREE.Scene;
  private envRenderTarget: THREE.WebGLRenderTarget | null = null;
  private skyMesh: THREE.Mesh | null = null;
  private skyMaterial: THREE.ShaderMaterial | null = null;
  private readonly cloudsGroup = new THREE.Group();

  constructor(
    renderer: THREE.WebGLRenderer,
    scene: THREE.Scene,
    theme: RealmVisualTheme,
    qualityInfo: QualityRuntimeInfo,
  ) {
    this.scene = scene;
    this.cloudsGroup.name = 'fairytale_clouds';

    // 1. PMREM 环境反射贴图（调至 0.42 保留金属/晶石立体高光，同时防止草地与石面被白光洗淡）
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    this.envRenderTarget = pmremGenerator.fromScene(roomEnv, 0.04);
    scene.environment = this.envRenderTarget.texture;
    scene.environmentIntensity = 0.42;
    roomEnv.dispose();
    pmremGenerator.dispose();

    // 2. 渐变天空穹顶（晴朗梦幻澄澈天蓝 + 柔和地平线薄雾，确保远景雪山峰顶清晰分离）
    const skyGeo = new THREE.SphereGeometry(260, 28, 18);
    this.skyMaterial = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: {
        uTopColor: { value: new THREE.Color('#238CE0') },
        uMidColor: { value: new THREE.Color('#64C7F8') },
        uHorizonColor: { value: new THREE.Color('#C8ECFF') },
        uSunColor: { value: new THREE.Color('#FFF2CA') },
        uSunDir: { value: new THREE.Vector3(0.46, 0.62, 0.34).normalize() },
      },
      vertexShader: /* glsl */ `
        varying vec3 vWorldDir;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldDir = normalize(position);
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uTopColor;
        uniform vec3 uMidColor;
        uniform vec3 uHorizonColor;
        uniform vec3 uSunColor;
        uniform vec3 uSunDir;
        varying vec3 vWorldDir;

        void main() {
          vec3 dir = normalize(vWorldDir);
          float h = clamp(dir.y, 0.0, 1.0);
          vec3 sky = mix(uHorizonColor, uMidColor, smoothstep(0.0, 0.28, h));
          sky = mix(sky, uTopColor, smoothstep(0.22, 0.85, h));

          float sunDot = max(dot(dir, normalize(uSunDir)), 0.0);
          float sunGlow = pow(sunDot, 16.0) * 0.28 + pow(sunDot, 220.0) * 0.72;
          sky += uSunColor * sunGlow;

          gl_FragColor = vec4(sky, 1.0);
        }
      `,
    });

    this.skyMesh = new THREE.Mesh(skyGeo, this.skyMaterial);
    this.skyMesh.name = 'sky_dome';
    this.skyMesh.frustumCulled = false;
    scene.add(this.skyMesh);

    // 3. 蓬松童话立体白云群
    this.buildFairytaleClouds();
    scene.add(this.cloudsGroup);

    scene.background = new THREE.Color('#C2E8FF');
    this.applyQuality(qualityInfo, theme);
  }

  applyQuality(info: QualityRuntimeInfo, theme?: RealmVisualTheme): void {
    const fogColor =
      theme?.fogColor ??
      (this.scene.fog instanceof THREE.FogExp2
        ? `#${this.scene.fog.color.getHexString()}`
        : '#C4E9FF');
    const density =
      info.tier === 'low'
        ? 0.0038
        : info.tier === 'medium'
          ? 0.0032
          : info.tier === 'high'
            ? 0.0027
            : 0.0024;
    this.scene.fog = new THREE.FogExp2(fogColor, density);
    this.cloudsGroup.visible = true;
  }

  update(dt: number, cameraPos: THREE.Vector3): void {
    if (this.skyMesh) {
      this.skyMesh.position.set(cameraPos.x, 0, cameraPos.z);
    }
    this.cloudsGroup.rotation.y += dt * 0.0045;
  }

  dispose(): void {
    if (this.skyMesh) {
      this.scene.remove(this.skyMesh);
      this.skyMesh.geometry.dispose();
      this.skyMaterial?.dispose();
      this.skyMesh = null;
      this.skyMaterial = null;
    }

    this.cloudsGroup.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (mesh.isMesh) {
        mesh.geometry.dispose();
        if (Array.isArray(mesh.material)) {
          mesh.material.forEach((m) => m.dispose());
        } else {
          mesh.material.dispose();
        }
      }
    });
    this.scene.remove(this.cloudsGroup);
    this.cloudsGroup.clear();

    if (this.envRenderTarget) {
      this.envRenderTarget.dispose();
      this.envRenderTarget = null;
    }
    this.scene.environment = null;
  }

  private buildFairytaleClouds(): void {
    const cloudMat = new THREE.MeshStandardMaterial({
      color: '#FFFFFF',
      roughness: 0.92,
      metalness: 0.0,
      emissive: '#E0F2FE',
      emissiveIntensity: 0.25,
    });
    const puffGeo = new THREE.IcosahedronGeometry(1, 2);

    const cloudAnchors: Array<{ x: number; y: number; z: number; scale: number }> = [
      { x: -65, y: 42, z: -95, scale: 8.5 },
      { x: 18, y: 48, z: -118, scale: 11.0 },
      { x: 78, y: 40, z: -86, scale: 8.0 },
      { x: -92, y: 38, z: -20, scale: 7.2 },
      { x: 96, y: 44, z: 12, scale: 9.0 },
      { x: -34, y: 46, z: -135, scale: 9.5 },
      { x: 52, y: 50, z: -140, scale: 10.2 },
      { x: -12, y: 44, z: 98, scale: 8.4 },
    ];

    const puffOffsets: Array<[number, number, number, number]> = [
      [0, 0, 0, 1.0],
      [-0.85, -0.15, 0.12, 0.76],
      [0.92, -0.1, -0.08, 0.8],
      [0.25, 0.35, 0.15, 0.72],
      [-0.35, 0.28, -0.2, 0.66],
    ];

    const totalInstances = cloudAnchors.length * puffOffsets.length;
    const instanced = new THREE.InstancedMesh(puffGeo, cloudMat, totalInstances);
    const dummy = new THREE.Object3D();
    let idx = 0;

    for (const anchor of cloudAnchors) {
      for (const [ox, oy, oz, s] of puffOffsets) {
        dummy.position.set(
          anchor.x + ox * anchor.scale,
          anchor.y + oy * anchor.scale * 0.55,
          anchor.z + oz * anchor.scale,
        );
        dummy.scale.set(
          anchor.scale * s * 1.15,
          anchor.scale * s * 0.58,
          anchor.scale * s * 0.88,
        );
        dummy.rotation.set(0, (idx * 0.7) % Math.PI, 0);
        dummy.updateMatrix();
        instanced.setMatrixAt(idx, dummy.matrix);
        idx += 1;
      }
    }

    instanced.instanceMatrix.needsUpdate = true;
    instanced.computeBoundingSphere();
    instanced.frustumCulled = false;
    this.cloudsGroup.add(instanced);
  }
}
