import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { AssetManager } from '../../engine/AssetManager.ts';
import type { QualityRuntimeInfo } from '../../engine/rendering/QualityManager.ts';

export const LAKE_BUBBLE_SPRITE_ASSET_KEY = 'enemy_lake_bubble_sprite';
export const LAKE_BUBBLE_SPRITE_PROCEDURAL_KEY = 'procedural_lake_bubble_sprite';
export const LAKE_BUBBLE_SPRITE_GLB_PATH = '/assets/models/lake_secret/lake_bubble_sprite.glb';

const _tmpColor = new THREE.Color();
const _tmpPos = new THREE.Vector3();
const _tmpEuler = new THREE.Euler(0, 0, 0, 'YXZ');
const _tmpQuat = new THREE.Quaternion();
const _tmpScale = new THREE.Vector3();
const _tmpMatrix = new THREE.Matrix4();

function normalizeAndPaintPart(
  source: THREE.BufferGeometry,
  hexColor: string,
  verticalGradient?: { bottomHex: string; topHex: string; minY: number; maxY: number },
): THREE.BufferGeometry {
  const geo = source.index ? source.toNonIndexed() : source.clone();
  if (!geo.attributes.normal) {
    geo.computeVertexNormals();
  }
  const pos = geo.attributes.position as THREE.BufferAttribute;
  if (!geo.attributes.uv) {
    geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(pos.count * 2), 2));
  }

  const colors = new Float32Array(pos.count * 3);
  if (verticalGradient) {
    const cBottom = new THREE.Color(verticalGradient.bottomHex);
    const cTop = new THREE.Color(verticalGradient.topHex);
    const span = Math.max(1e-4, verticalGradient.maxY - verticalGradient.minY);
    for (let i = 0; i < pos.count; i += 1) {
      const t = Math.max(0, Math.min(1, (pos.getY(i) - verticalGradient.minY) / span));
      _tmpColor.copy(cBottom).lerp(cTop, t);
      colors[i * 3] = _tmpColor.r;
      colors[i * 3 + 1] = _tmpColor.g;
      colors[i * 3 + 2] = _tmpColor.b;
    }
  } else {
    _tmpColor.set(hexColor);
    for (let i = 0; i < pos.count; i += 1) {
      colors[i * 3] = _tmpColor.r;
      colors[i * 3 + 1] = _tmpColor.g;
      colors[i * 3 + 2] = _tmpColor.b;
    }
  }

  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return geo;
}

/**
 * 构建童话风 Q 版「湖泡精灵」合批主体几何体（单材质组顶点色，约 1,280 三角面）：
 * - 圆润水滴渐变躯体（天青 -> 碧蓝 -> 深湖蓝）+ 底部水花荷叶边
 * - 灵动大眼 + 白色星光高光点 + 蜜桃粉腮红 + 微笑小嘴
 * - 两侧圆胖水鳍小短手 + 胸前浅蓝珍珠饰纹
 * - 头顶俏皮翠绿荷叶贝雷帽 + 晨露金水珠帽顶
 */
export function buildLakeBubbleSpriteBodyGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];

  // 1. Q 版圆胖水滴躯干（LatheGeometry 保证柔和曲面过渡）
  const profile = [
    new THREE.Vector2(0.01, 0.04),
    new THREE.Vector2(0.32, 0.08),
    new THREE.Vector2(0.49, 0.22),
    new THREE.Vector2(0.54, 0.44),
    new THREE.Vector2(0.5, 0.68),
    new THREE.Vector2(0.4, 0.9),
    new THREE.Vector2(0.24, 1.05),
    new THREE.Vector2(0.08, 1.12),
    new THREE.Vector2(0.01, 1.14),
  ];
  const torso = new THREE.LatheGeometry(profile, 18);
  parts.push(
    normalizeAndPaintPart(torso, '#38BDF8', {
      bottomHex: '#1D8AC8',
      topHex: '#8BF0FF',
      minY: 0.04,
      maxY: 1.14,
    }),
  );
  torso.dispose();

  // 2. 底部轻盈水花裙边（圆环微起伏）
  const skirt = new THREE.TorusGeometry(0.45, 0.075, 6, 16);
  skirt.rotateX(Math.PI / 2);
  skirt.translate(0, 0.14, 0);
  parts.push(normalizeAndPaintPart(skirt, '#A5F3FC'));
  skirt.dispose();

  // 3. 胸前珍珠小滴饰纹
  const bellyPearl = new THREE.SphereGeometry(0.14, 10, 8);
  bellyPearl.scale(1.15, 0.95, 0.42);
  bellyPearl.translate(0, 0.4, 0.5);
  parts.push(normalizeAndPaintPart(bellyPearl, '#E0F9FF'));
  bellyPearl.dispose();

  // 4. 左右圆润小水鳍手（活泼小动作轮廓）
  for (const side of [-1, 1] as const) {
    const fin = new THREE.SphereGeometry(0.14, 10, 8);
    fin.scale(1.35, 0.72, 0.72);
    fin.rotateZ(side * -0.42);
    fin.rotateY(side * 0.26);
    fin.translate(side * 0.56, 0.52, 0.1);
    parts.push(normalizeAndPaintPart(fin, '#67E8F9'));
    fin.dispose();
  }

  // 5. 灵动大眼 + 白色星光高光点 + 蜜桃粉腮红
  for (const side of [-1, 1] as const) {
    const eye = new THREE.SphereGeometry(0.088, 10, 8);
    eye.scale(0.95, 1.15, 0.55);
    eye.translate(side * 0.19, 0.68, 0.46);
    parts.push(normalizeAndPaintPart(eye, '#162A4C'));
    eye.dispose();

    const glint = new THREE.SphereGeometry(0.032, 6, 6);
    glint.translate(side * 0.19 - side * 0.025, 0.72, 0.505);
    parts.push(normalizeAndPaintPart(glint, '#FFFFFF'));
    glint.dispose();

    const cheek = new THREE.SphereGeometry(0.068, 8, 6);
    cheek.scale(1.25, 0.72, 0.42);
    cheek.translate(side * 0.3, 0.56, 0.42);
    parts.push(normalizeAndPaintPart(cheek, '#FF9EBC'));
    cheek.dispose();
  }

  // 6. 俏皮小嘴
  const mouth = new THREE.TorusGeometry(0.055, 0.016, 5, 10, Math.PI);
  mouth.rotateZ(Math.PI);
  mouth.translate(0, 0.57, 0.49);
  parts.push(normalizeAndPaintPart(mouth, '#1E5B88'));
  mouth.dispose();

  // 7. 翠绿荷叶小贝雷帽 + 金色露珠帽顶（鲜明童话辨识度，远距一眼识别）
  const leafCap = new THREE.CylinderGeometry(0.32, 0.38, 0.09, 14);
  leafCap.scale(1.08, 1, 0.94);
  leafCap.rotateZ(-0.14);
  leafCap.rotateX(0.08);
  leafCap.translate(0.04, 1.1, -0.02);
  parts.push(
    normalizeAndPaintPart(leafCap, '#34D399', {
      bottomHex: '#16A34A',
      topHex: '#6EE7B7',
      minY: 1.02,
      maxY: 1.18,
    }),
  );
  leafCap.dispose();

  const dewdrop = new THREE.SphereGeometry(0.095, 10, 8);
  dewdrop.scale(0.95, 1.18, 0.95);
  dewdrop.translate(0.07, 1.24, -0.02);
  parts.push(normalizeAndPaintPart(dewdrop, '#FDE047'));
  dewdrop.dispose();

  const merged = mergeGeometries(parts, false);
  for (const p of parts) {
    p.dispose();
  }
  if (!merged) {
    throw new Error('Failed to merge LakeBubbleSprite body geometry');
  }
  merged.computeBoundingSphere();
  return merged;
}

/**
 * 构建湖泡精灵半透明水泡光晕与 3 颗环绕小气泡几何体（单材质合批，约 420 三角面）
 */
export function buildLakeBubbleSpriteAuraGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];

  // 外层轻透水泡膜（微略大于身体）
  const shell = new THREE.SphereGeometry(0.64, 14, 10);
  shell.scale(1.0, 1.02, 1.0);
  shell.translate(0, 0.58, 0);
  parts.push(normalizeAndPaintPart(shell, '#D8F8FF'));
  shell.dispose();

  // 3 颗绕身漂浮的童话小水泡
  const satellites = [
    { angle: 0.4, radius: 0.82, y: 0.92, r: 0.11 },
    { angle: 2.55, radius: 0.78, y: 0.46, r: 0.085 },
    { angle: 4.5, radius: 0.84, y: 0.74, r: 0.095 },
  ];
  for (const sat of satellites) {
    const mini = new THREE.SphereGeometry(sat.r, 8, 6);
    mini.translate(Math.cos(sat.angle) * sat.radius, sat.y, Math.sin(sat.angle) * sat.radius);
    parts.push(normalizeAndPaintPart(mini, '#ECFEFF'));
    mini.dispose();
  }

  const merged = mergeGeometries(parts, false);
  for (const p of parts) {
    p.dispose();
  }
  if (!merged) {
    throw new Error('Failed to merge LakeBubbleSprite aura geometry');
  }
  merged.computeBoundingSphere();
  return merged;
}

/**
 * 湖泡精灵程序化模板工厂（注册至 AssetManager，明确标记临时程序化占位，可无缝替换为正式 GLB）
 */
export function createProceduralLakeBubbleSpriteTemplate(): THREE.Group {
  const group = new THREE.Group();
  group.name = 'procedural_lake_bubble_sprite_template';
  group.userData.isTemporaryProceduralAsset = true;
  group.userData.replaceableByGlb = LAKE_BUBBLE_SPRITE_GLB_PATH;
  group.userData.assetKey = LAKE_BUBBLE_SPRITE_ASSET_KEY;

  const bodyGeo = buildLakeBubbleSpriteBodyGeometry();
  const bodyMat = new THREE.MeshStandardMaterial({
    color: '#FFFFFF',
    vertexColors: true,
    roughness: 0.28,
    metalness: 0.06,
  });
  const bodyMesh = new THREE.Mesh(bodyGeo, bodyMat);
  bodyMesh.name = 'lake_bubble_sprite_body';
  bodyMesh.castShadow = true;
  bodyMesh.receiveShadow = true;
  group.add(bodyMesh);

  const auraGeo = buildLakeBubbleSpriteAuraGeometry();
  const auraMat = new THREE.MeshStandardMaterial({
    color: '#D8F8FF',
    vertexColors: true,
    transparent: true,
    opacity: 0.34,
    roughness: 0.12,
    metalness: 0.05,
    depthWrite: false,
  });
  const auraMesh = new THREE.Mesh(auraGeo, auraMat);
  auraMesh.name = 'lake_bubble_sprite_aura';
  auraMesh.castShadow = false;
  auraMesh.receiveShadow = false;
  auraMesh.renderOrder = 3;
  group.add(auraMesh);

  return group;
}

export function registerLakeBubbleSpriteAssetFactory(assetManager: AssetManager): void {
  assetManager.registerProceduralModel(LAKE_BUBBLE_SPRITE_PROCEDURAL_KEY, () => ({
    scene: createProceduralLakeBubbleSpriteTemplate(),
  }));
}

export interface SpriteVisualPose {
  visible: boolean;
  posX: number;
  posY: number;
  posZ: number;
  yaw: number;
  pitch: number;
  roll: number;
  scaleX: number;
  scaleY: number;
  scaleZ: number;
  auraSpin: number;
  auraScale: number;
  bodyTintHex: number;
  auraTintHex: number;
}

/**
 * 湖泡精灵 InstancedMesh 合批渲染器（LakeBubbleSpriteBatch）：
 * - 全部 12 只湖泡精灵在程序化模式下仅占 2 个 InstancedMesh（主体 1 主通道 + 1 阴影，水泡光晕 1 透明通道 = 最多 3 Draw Calls），
 *   严格保障湖泊秘境四档画质总 Draw Calls 持续低于 80 预算；
 * - 若未来在 manifest.json 开启正式 GLB，则自动切换克隆正式 GLB 实例，实现零侵入资产替换。
 */
export class LakeBubbleSpriteBatch {
  public readonly root: THREE.Group;
  public readonly capacity: number;
  public readonly isUsingFormalGlb: boolean;

  private readonly bodyMesh: THREE.InstancedMesh | null;
  private readonly auraMesh: THREE.InstancedMesh | null;
  private readonly ownedGeometries: THREE.BufferGeometry[] = [];
  private readonly ownedMaterials: THREE.Material[] = [];
  private readonly glbInstances: THREE.Object3D[] = [];
  private disposed = false;

  constructor(capacity: number, loadedTemplate?: THREE.Object3D | null, isFormalGlb = false) {
    this.capacity = Math.max(1, capacity);
    this.isUsingFormalGlb = Boolean(isFormalGlb && loadedTemplate);
    this.root = new THREE.Group();
    this.root.name = 'lake_bubble_sprites_batch';
    this.root.userData.isTemporaryProceduralAsset = !this.isUsingFormalGlb;
    this.root.userData.replaceableByGlb = LAKE_BUBBLE_SPRITE_GLB_PATH;

    if (this.isUsingFormalGlb && loadedTemplate) {
      this.bodyMesh = null;
      this.auraMesh = null;
      for (let i = 0; i < this.capacity; i += 1) {
        const clone = loadedTemplate.clone(true);
        clone.visible = false;
        this.glbInstances.push(clone);
        this.root.add(clone);
      }
      return;
    }

    // 从 AssetManager 提供的程序化模板或直接构造克隆独立几何/材质供 InstancedMesh 使用
    const templateBody = loadedTemplate?.getObjectByName('lake_bubble_sprite_body') as
      | THREE.Mesh
      | undefined;
    const templateAura = loadedTemplate?.getObjectByName('lake_bubble_sprite_aura') as
      | THREE.Mesh
      | undefined;

    const bodyGeo = templateBody
      ? templateBody.geometry.clone()
      : buildLakeBubbleSpriteBodyGeometry();
    const bodyMat =
      templateBody && templateBody.material instanceof THREE.MeshStandardMaterial
        ? templateBody.material.clone()
        : new THREE.MeshStandardMaterial({
            color: '#FFFFFF',
            vertexColors: true,
            roughness: 0.28,
            metalness: 0.06,
          });

    const auraGeo = templateAura
      ? templateAura.geometry.clone()
      : buildLakeBubbleSpriteAuraGeometry();
    const auraMat =
      templateAura && templateAura.material instanceof THREE.MeshStandardMaterial
        ? templateAura.material.clone()
        : new THREE.MeshStandardMaterial({
            color: '#D8F8FF',
            vertexColors: true,
            transparent: true,
            opacity: 0.34,
            roughness: 0.12,
            metalness: 0.05,
            depthWrite: false,
          });

    this.ownedGeometries.push(bodyGeo, auraGeo);
    this.ownedMaterials.push(bodyMat, auraMat);

    this.bodyMesh = new THREE.InstancedMesh(bodyGeo, bodyMat, this.capacity);
    this.bodyMesh.name = 'lake_bubble_sprites_body_instanced';
    this.bodyMesh.castShadow = true;
    this.bodyMesh.receiveShadow = true;
    this.bodyMesh.frustumCulled = false;
    this.bodyMesh.count = 0;

    this.auraMesh = new THREE.InstancedMesh(auraGeo, auraMat, this.capacity);
    this.auraMesh.name = 'lake_bubble_sprites_aura_instanced';
    this.auraMesh.castShadow = false;
    this.auraMesh.receiveShadow = false;
    this.auraMesh.frustumCulled = false;
    this.auraMesh.renderOrder = 3;
    this.auraMesh.count = 0;

    const white = new THREE.Color(0xffffff);
    for (let i = 0; i < this.capacity; i += 1) {
      this.bodyMesh.setColorAt(i, white);
      this.auraMesh.setColorAt(i, white);
    }
    if (this.bodyMesh.instanceColor) this.bodyMesh.instanceColor.needsUpdate = true;
    if (this.auraMesh.instanceColor) this.auraMesh.instanceColor.needsUpdate = true;

    this.root.add(this.bodyMesh, this.auraMesh);
  }

  /**
   * 每帧仅写入仍然可见（存活或处于死亡消散动画中）的湖泡精灵紧凑实例数组；
   * 全部清空时 count = 0（零额外 Draw Calls）。
   */
  syncPoses(poses: readonly SpriteVisualPose[]): void {
    if (this.disposed) return;

    if (this.isUsingFormalGlb) {
      for (let i = 0; i < this.glbInstances.length; i += 1) {
        const obj = this.glbInstances[i];
        const p = poses[i];
        if (!p || !p.visible) {
          obj.visible = false;
          continue;
        }
        obj.visible = true;
        obj.position.set(p.posX, p.posY, p.posZ);
        obj.rotation.set(p.pitch, p.yaw, p.roll, 'YXZ');
        obj.scale.set(p.scaleX, p.scaleY, p.scaleZ);
      }
      return;
    }

    if (!this.bodyMesh || !this.auraMesh) return;

    let writeIdx = 0;
    const limit = Math.min(poses.length, this.capacity);
    for (let i = 0; i < limit; i += 1) {
      const p = poses[i];
      if (!p.visible) continue;

      _tmpPos.set(p.posX, p.posY, p.posZ);
      _tmpEuler.set(p.pitch, p.yaw, p.roll, 'YXZ');
      _tmpQuat.setFromEuler(_tmpEuler);
      _tmpScale.set(p.scaleX, p.scaleY, p.scaleZ);
      _tmpMatrix.compose(_tmpPos, _tmpQuat, _tmpScale);
      this.bodyMesh.setMatrixAt(writeIdx, _tmpMatrix);
      _tmpColor.setHex(p.bodyTintHex);
      this.bodyMesh.setColorAt(writeIdx, _tmpColor);

      _tmpEuler.set(p.pitch * 0.45, p.yaw + p.auraSpin, p.roll * 0.45, 'YXZ');
      _tmpQuat.setFromEuler(_tmpEuler);
      _tmpScale.set(p.scaleX * p.auraScale, p.scaleY * p.auraScale, p.scaleZ * p.auraScale);
      _tmpMatrix.compose(_tmpPos, _tmpQuat, _tmpScale);
      this.auraMesh.setMatrixAt(writeIdx, _tmpMatrix);
      _tmpColor.setHex(p.auraTintHex);
      this.auraMesh.setColorAt(writeIdx, _tmpColor);

      writeIdx += 1;
    }

    this.bodyMesh.count = writeIdx;
    this.auraMesh.count = writeIdx;
    if (writeIdx > 0) {
      this.bodyMesh.instanceMatrix.needsUpdate = true;
      this.auraMesh.instanceMatrix.needsUpdate = true;
      if (this.bodyMesh.instanceColor) this.bodyMesh.instanceColor.needsUpdate = true;
      if (this.auraMesh.instanceColor) this.auraMesh.instanceColor.needsUpdate = true;
    }
  }

  getActiveInstanceCount(): number {
    if (this.bodyMesh) return this.bodyMesh.count;
    return this.glbInstances.filter((o) => o.visible).length;
  }

  applyQuality(info: QualityRuntimeInfo): void {
    const enableShadows = !info.isSoftwareGl && info.preset.shadowMapSize > 0;
    const receiveShadows = info.preset.tier !== 'low';
    if (this.bodyMesh) {
      this.bodyMesh.castShadow = enableShadows;
      this.bodyMesh.receiveShadow = receiveShadows;
    }
    for (const inst of this.glbInstances) {
      inst.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.castShadow = enableShadows;
          obj.receiveShadow = receiveShadows;
        }
      });
    }
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    for (const geo of this.ownedGeometries) {
      geo.dispose();
    }
    this.ownedGeometries.length = 0;
    for (const mat of this.ownedMaterials) {
      mat.dispose();
    }
    this.ownedMaterials.length = 0;
    this.glbInstances.length = 0;
  }
}
