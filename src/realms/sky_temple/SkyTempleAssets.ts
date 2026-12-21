import * as THREE from 'three';
import type { QualityPreset } from '../../data/types.ts';
import type { TemporaryAssetRecord } from '../../engine/rendering/SceneLifecycle.ts';
import {
  SKY_TEMPLE_BARRIER_SPEC,
  SKY_TEMPLE_ENTRANCE_FORECOURT,
  SKY_TEMPLE_GUARDIAN_SPECS,
  SKY_TEMPLE_PLATFORM_1,
  SKY_TEMPLE_PLATFORM_2,
  SKY_TEMPLE_PLATFORM_3,
  SKY_TEMPLE_STAIR_0_ENTRANCE,
  SKY_TEMPLE_STAIR_1_TO_2,
  SKY_TEMPLE_STAIR_2_TO_3,
  computeStaircaseSteps,
  sampleStaircaseStepY,
  type SkyTempleRectPlatformSpec,
  type SkyTempleStaircaseSpec,
} from './SkyTempleRoute.ts';
import type { SkyTempleTextureBundle } from './SkyTempleTextures.ts';

/**
 * SCENE 10「天空神殿」（Sky Temple）建筑结构、入口前庭、三层平台、三座宏伟阶梯、遗迹、未知文明石壁与第三平台透明白色空气墙屏障
 */

export interface SkyTempleObstacleSpec {
  readonly id: string;
  readonly x: number;
  readonly z: number;
  readonly radius: number;
  readonly minY: number;
  readonly maxY: number;
  readonly blocksCamera: boolean;
  readonly label: string;
}

export interface SkyTempleGlyphWallSpec {
  readonly id: string;
  readonly directionLabel: string;
  readonly x: number;
  readonly z: number;
  readonly w: number;
  readonly h: number;
  readonly rotY: number;
  readonly variant: 0 | 1 | 2;
}

/**
 * 第二平台 6 面未知文明石墙外围均匀环绕配置（西南、正西、西北、东北、正东、东南六向）
 * - 全部位于第二平台外围 R≈27m 环带，正面朝向广场中心 (0, 3)
 * - 严格保持中央主轴、南侧阶梯 1->2 到达口与北侧阶梯 2->3 入口 100% 畅通无遮挡
 */
export const SKY_TEMPLE_GLYPH_WALL_SPECS: readonly SkyTempleGlyphWallSpec[] = [
  {
    id: 'glyph_wall_sw',
    directionLabel: '西南外围',
    x: -19.2,
    z: 22.2,
    w: 11.2,
    h: 10.8,
    rotY: Math.atan2(0 - -19.2, SKY_TEMPLE_PLATFORM_2.cz - 22.2),
    variant: 0,
  },
  {
    id: 'glyph_wall_west',
    directionLabel: '正西外围',
    x: -27.0,
    z: SKY_TEMPLE_PLATFORM_2.cz,
    w: 12.2,
    h: 12.0,
    rotY: Math.PI * 0.5,
    variant: 1,
  },
  {
    id: 'glyph_wall_nw',
    directionLabel: '西北外围',
    x: -19.2,
    z: -16.2,
    w: 11.2,
    h: 11.2,
    rotY: Math.atan2(0 - -19.2, SKY_TEMPLE_PLATFORM_2.cz - -16.2),
    variant: 2,
  },
  {
    id: 'glyph_wall_ne',
    directionLabel: '东北外围',
    x: 19.2,
    z: -16.2,
    w: 11.2,
    h: 11.2,
    rotY: Math.atan2(0 - 19.2, SKY_TEMPLE_PLATFORM_2.cz - -16.2),
    variant: 0,
  },
  {
    id: 'glyph_wall_east',
    directionLabel: '正东外围',
    x: 27.0,
    z: SKY_TEMPLE_PLATFORM_2.cz,
    w: 12.2,
    h: 12.0,
    rotY: -Math.PI * 0.5,
    variant: 1,
  },
  {
    id: 'glyph_wall_se',
    directionLabel: '东南外围',
    x: 19.2,
    z: 22.2,
    w: 11.2,
    h: 10.8,
    rotY: Math.atan2(0 - 19.2, SKY_TEMPLE_PLATFORM_2.cz - 22.2),
    variant: 2,
  },
] as const;

export interface SkyTempleStructuresResult {
  group: THREE.Group;
  obstacles: SkyTempleObstacleSpec[];
  barrierObstacles: SkyTempleObstacleSpec[];
  barrierMesh: THREE.Mesh;
  barrierMaterial: THREE.ShaderMaterial;
  glyphWallMeshes: THREE.Mesh[];
  ruinColumnCount: number;
  sacredMotes: THREE.Points;
  sacredMoteBase: Float32Array;
  sacredMoteCount: number;
  update: (elapsedSec: number) => void;
  applyQuality: (preset: QualityPreset) => void;
  dispose: () => void;
}

function createChamferedPlatformShape(halfW: number, halfD: number, chamfer: number): THREE.Shape {
  const s = new THREE.Shape();
  s.moveTo(-halfW + chamfer, -halfD);
  s.lineTo(halfW - chamfer, -halfD);
  s.lineTo(halfW, -halfD + chamfer);
  s.lineTo(halfW, halfD - chamfer);
  s.lineTo(halfW - chamfer, halfD);
  s.lineTo(-halfW + chamfer, halfD);
  s.lineTo(-halfW, halfD - chamfer);
  s.lineTo(-halfW, -halfD + chamfer);
  s.closePath();
  return s;
}

function buildFloatingRectPlatform(
  spec: SkyTempleRectPlatformSpec,
  topMat: THREE.MeshStandardMaterial,
  sideMat: THREE.MeshStandardMaterial,
  trimMat: THREE.MeshStandardMaterial,
): THREE.Group {
  const grp = new THREE.Group();
  grp.name = `${spec.id}_body`;
  grp.position.set(spec.cx, spec.y, spec.cz);

  // 顶层精雕石板：ExtrudeGeometry(bevelThickness=0.25) 绕 X 轴旋转 +90° 后顶面位于 local y=+0.25，
  // 因此 topMesh.position.y = -0.25 使平台视觉顶面与碰撞高度 spec.y 精确 0.000m 对齐
  const bevelThickness = 0.25;
  const topShape = createChamferedPlatformShape(spec.halfW, spec.halfD, spec.chamfer);
  const topGeo = new THREE.ExtrudeGeometry(topShape, {
    depth: 1.4,
    bevelEnabled: true,
    bevelThickness,
    bevelSize: 0.22,
    bevelSegments: 2,
  });
  topGeo.rotateX(Math.PI * 0.5);
  const topMesh = new THREE.Mesh(topGeo, topMat);
  topMesh.name = `${spec.id}_top_slab`;
  topMesh.position.y = -bevelThickness;
  topMesh.receiveShadow = true;
  topMesh.castShadow = true;
  grp.add(topMesh);

  // 淡金外缘石带
  const trimShape = createChamferedPlatformShape(spec.halfW + 0.3, spec.halfD + 0.3, spec.chamfer + 0.2);
  const trimGeo = new THREE.ExtrudeGeometry(trimShape, { depth: 0.36, bevelEnabled: false });
  trimGeo.rotateX(Math.PI * 0.5);
  const trimMesh = new THREE.Mesh(trimGeo, trimMat);
  trimMesh.position.y = -0.38;
  grp.add(trimMesh);

  // 下方递收悬浮石座（强化漂浮于宇宙深空的宏伟体量感）
  const layers = [
    { scale: 0.91, depth: spec.thickness * 0.36, y: -1.85 },
    { scale: 0.74, depth: spec.thickness * 0.38, y: -1.85 - spec.thickness * 0.34 },
    { scale: 0.48, depth: spec.thickness * 0.32, y: -1.85 - spec.thickness * 0.68 },
  ];
  for (const l of layers) {
    const sh = createChamferedPlatformShape(
      spec.halfW * l.scale,
      spec.halfD * l.scale,
      spec.chamfer * l.scale,
    );
    const g = new THREE.ExtrudeGeometry(sh, { depth: l.depth, bevelEnabled: false });
    g.rotateX(Math.PI * 0.5);
    const m = new THREE.Mesh(g, sideMat);
    m.position.y = l.y;
    m.castShadow = true;
    grp.add(m);
  }

  return grp;
}

function buildGrandStaircase(
  spec: SkyTempleStaircaseSpec,
  stoneMat: THREE.MeshStandardMaterial,
  undersideMat: THREE.MeshStandardMaterial,
  trimMat: THREE.MeshStandardMaterial,
  pillarCountPerSide: number,
): THREE.Group {
  const grp = new THREE.Group();
  grp.name = `${spec.id}_mesh`;

  // 1. 阶梯实心踏步（与 computeStaircaseSteps / sampleStaircaseStepY 严格 1:1 对齐，零前伸穿模、零裂缝）
  const steps = computeStaircaseSteps(spec);
  const stepWidth = spec.halfWidth * 2;
  const unitBoxGeo = new THREE.BoxGeometry(1, 1, 1);
  const stepInst = new THREE.InstancedMesh(unitBoxGeo, stoneMat, steps.length);
  stepInst.name = `${spec.id}_steps`;
  stepInst.receiveShadow = true;
  stepInst.castShadow = true;

  const dummy = new THREE.Object3D();
  for (let i = 0; i < steps.length; i += 1) {
    const s = steps[i];
    const boxHeight = Math.max(s.riserHeight + 0.65, 0.95);
    // 顶面精确位于 s.topY，前后范围精确匹配 [s.zNorth, s.zSouth]（绝不前伸凸出）
    dummy.position.set(0, s.topY - boxHeight * 0.5, s.zCenter);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(stepWidth, boxHeight, s.treadDepth);
    dummy.updateMatrix();
    stepInst.setMatrixAt(i, dummy.matrix);
  }
  stepInst.instanceMatrix.needsUpdate = true;
  stepInst.computeBoundingSphere();
  grp.add(stepInst);

  // 2. 中间仪典休息平台（精确覆盖 [landingEndZ, landingStartZ]，顶面精确等于 spec.landingY，零前凸）
  const landingDepth = spec.landingStartZ - spec.landingEndZ;
  const landingMidZ = (spec.landingStartZ + spec.landingEndZ) * 0.5;
  const landingSlab = new THREE.Mesh(
    new THREE.BoxGeometry(spec.landingHalfWidth * 2, 1.8, landingDepth),
    stoneMat,
  );
  landingSlab.name = `${spec.id}_landing`;
  landingSlab.position.set(0, spec.landingY - 0.9, landingMidZ);
  landingSlab.receiveShadow = true;
  landingSlab.castShadow = true;
  grp.add(landingSlab);

  const landingUnderside = new THREE.Mesh(
    new THREE.BoxGeometry(spec.landingHalfWidth * 1.65, 3.4, landingDepth * 0.85),
    undersideMat,
  );
  landingUnderside.position.set(0, spec.landingY - 3.3, landingMidZ);
  grp.add(landingUnderside);

  // 中间休息平台两侧石质低矮护栏（位于可行走宽度之外）
  for (const side of [-1, 1]) {
    const lRail = new THREE.Mesh(new THREE.BoxGeometry(0.95, 1.35, landingDepth), stoneMat);
    lRail.position.set(side * (spec.landingHalfWidth + 0.48), spec.landingY + 0.68, landingMidZ);
    lRail.castShadow = true;
    lRail.receiveShadow = true;
    const lTrim = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.2, landingDepth + 0.1), trimMat);
    lTrim.position.set(side * (spec.landingHalfWidth + 0.48), spec.landingY + 1.42, landingMidZ);
    grp.add(lRail, lTrim);
  }

  // 3. 阶梯下方斜向石梁底座与两侧阶梯护栏（精确限长在阶梯段内，绝不刺穿踏步或平台）
  const buildFlightBeam = (z0: number, y0: number, z1: number, y1: number) => {
    const dz = z0 - z1;
    const dy = y1 - y0;
    const len = Math.hypot(dz, dy);
    const angle = Math.atan2(dy, dz);
    const midZ = (z0 + z1) * 0.5;
    const midY = (y0 + y1) * 0.5;

    // 底部承重斜梁严格位于踏步底面之下（上表面比线性坡低 0.7m，绝不向上穿出踏步）
    const spine = new THREE.Mesh(new THREE.BoxGeometry(spec.halfWidth * 1.88, 2.4, len), undersideMat);
    spine.position.set(0, midY - 1.9, midZ);
    spine.rotation.x = angle;
    grp.add(spine);

    // 两侧斜向护栏内缘严格位于 |x| = spec.halfWidth + 0.15 之外
    const railWidth = 1.05;
    const railX = spec.halfWidth + 0.15 + railWidth * 0.5;
    for (const side of [-1, 1]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(railWidth, 1.5, len), stoneMat);
      rail.position.set(side * railX, midY + 0.55, midZ);
      rail.rotation.x = angle;
      rail.castShadow = true;
      rail.receiveShadow = true;
      grp.add(rail);

      const railTrim = new THREE.Mesh(new THREE.BoxGeometry(railWidth + 0.12, 0.22, len), trimMat);
      railTrim.position.set(side * railX, midY + 1.36, midZ);
      railTrim.rotation.x = angle;
      grp.add(railTrim);
    }
  };

  buildFlightBeam(spec.startZ, spec.startY, spec.landingStartZ, spec.landingY);
  buildFlightBeam(spec.landingEndZ, spec.landingY, spec.endZ, spec.endY);

  // 4. 两侧阶梯守卫石柱（沿升阶方向节律递增，严格位于护栏外侧）
  const colShaftGeo = new THREE.CylinderGeometry(0.52, 0.64, 5.8, 12);
  const colCapGeo = new THREE.BoxGeometry(1.6, 0.46, 1.6);
  const colBaseGeo = new THREE.BoxGeometry(1.7, 0.72, 1.7);
  for (let i = 0; i < pillarCountPerSide; i += 1) {
    const t = (i + 0.5) / pillarCountPerSide;
    const z = spec.startZ + (spec.endZ - spec.startZ) * t;
    const y = sampleStaircaseStepY(z, spec);
    const onLanding = z <= spec.landingStartZ && z >= spec.landingEndZ;
    const xOff = (onLanding ? spec.landingHalfWidth : spec.halfWidth) + 1.05;

    for (const side of [-1, 1]) {
      const colGrp = new THREE.Group();
      colGrp.position.set(side * xOff, y, z);

      const base = new THREE.Mesh(colBaseGeo, stoneMat);
      base.position.y = 0.36;
      const shaft = new THREE.Mesh(colShaftGeo, stoneMat);
      shaft.position.y = 3.6;
      shaft.castShadow = true;
      const cap = new THREE.Mesh(colCapGeo, trimMat);
      cap.position.y = 6.65;

      colGrp.add(base, shaft, cap);
      grp.add(colGrp);
    }
  }

  return grp;
}

/**
 * 创建第三平台周围的透明白色神秘空气墙屏障（固定于世界空间 (0, 40, -120)）
 * - 采用 NormalBlending + 柔和半透明白光边缘 + 细腻菱形符纹网格，清晰呈现环绕第三平台的柱面空气墙，
 *   绝不会与深邃宇宙星海混叠成泛白球体，且完全独立于相机位置与旋转
 */
function createSanctuaryAirBarrier(): { mesh: THREE.Mesh; material: THREE.ShaderMaterial } {
  const { centerX, centerZ, baseY, radius, height, southGateHalfWidth } = SKY_TEMPLE_BARRIER_SPEC;

  // 计算南入口缺口半角（Three.js CylinderGeometry theta=0 位于 +Z 正南方向）
  const gateHalfAngle = Math.asin(Math.min(0.9, southGateHalfWidth / radius));
  const thetaStart = gateHalfAngle;
  const thetaLength = Math.PI * 2 - gateHalfAngle * 2;

  const geo = new THREE.CylinderGeometry(radius, radius, height, 84, 6, true, thetaStart, thetaLength);

  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.NormalBlending,
    fog: false,
    uniforms: {
      uTime: { value: 0 },
      uDetail: { value: 1.0 },
      uOpacityScale: { value: 1.0 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        vWorldNormal = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uDetail;
      uniform float uOpacityScale;
      varying vec2 vUv;
      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;

      void main() {
        vec3 viewDir = normalize(cameraPosition - vWorldPos);
        float ndotv = abs(dot(normalize(vWorldNormal), viewDir));
        float fresnel = pow(1.0 - ndotv, 2.2);

        // 底部稳固锚定光带 + 顶部柔和羽化消散
        float baseBand = exp(-vUv.y * 10.5) * 0.42;
        float topRim = smoothstep(0.84, 0.95, vUv.y) * (1.0 - smoothstep(0.95, 1.0, vUv.y)) * 0.24;
        float verticalFade = smoothstep(1.0, 0.74, vUv.y);

        // 细微几何能量网格与缓慢上升星辉（通透克制，确保背后深邃宇宙星云清晰可见）
        vec2 gridUv = vec2(vUv.x * 46.0, vUv.y * 10.0);
        float diagA = abs(fract(gridUv.x + gridUv.y * 0.5) - 0.5);
        float diagB = abs(fract(gridUv.x - gridUv.y * 0.5) - 0.5);
        float lattice = (smoothstep(0.048, 0.01, diagA) + smoothstep(0.048, 0.01, diagB)) * 0.14 * uDetail;

        float upwardWave = pow(0.5 + 0.5 * sin(vUv.y * 16.0 - uTime * 1.15 + vUv.x * 12.566), 3.0) * 0.09 * uDetail;
        float shimmer = 0.92 + 0.08 * sin(uTime * 1.8 + vUv.x * 18.84);

        // 南侧门洞两端立柱光边柔化
        float edgeGlow = (smoothstep(0.035, 0.0, vUv.x) + smoothstep(0.965, 1.0, vUv.x)) * 0.28;

        float alpha = (0.04 + fresnel * 0.16 + baseBand + topRim + lattice + upwardWave + edgeGlow)
          * verticalFade * shimmer * uOpacityScale;
        alpha = clamp(alpha, 0.0, 0.38);

        vec3 coreWhite = vec3(0.96, 0.985, 1.0);
        vec3 paleTint = vec3(0.86, 0.93, 1.0);
        vec3 col = mix(paleTint, coreWhite, clamp(fresnel + baseBand + lattice, 0.0, 1.0));

        gl_FragColor = vec4(col, alpha);
      }
    `,
  });

  const mesh = new THREE.Mesh(geo, material);
  mesh.name = 'sky_temple_air_barrier';
  mesh.position.set(centerX, baseY + height * 0.5, centerZ);
  mesh.renderOrder = 12;
  return { mesh, material };
}

export function buildSkyTempleStructures(
  textures: SkyTempleTextureBundle,
): SkyTempleStructuresResult {
  const group = new THREE.Group();
  group.name = 'sky_temple_structures_root';

  const obstacles: SkyTempleObstacleSpec[] = [];
  const barrierObstacles: SkyTempleObstacleSpec[] = [];
  const glyphWallMeshes: THREE.Mesh[] = [];
  const disposableMats: THREE.Material[] = [];

  // 共享分级石材（入口前庭与第一平台古旧大理石 -> 第二平台清晰石刻 -> 第三平台圣洁白石）
  const p1MarbleMat = new THREE.MeshStandardMaterial({
    color: 0xf0ede5,
    map: textures.weatheredMarbleMap,
    bumpMap: textures.weatheredMarbleBump,
    bumpScale: 0.08,
    roughness: 0.68,
    metalness: 0.05,
  });
  const p1DarkRuinMat = new THREE.MeshStandardMaterial({
    color: 0xd4d0c7,
    roughness: 0.78,
    metalness: 0.04,
  });
  const p2StoneMat = new THREE.MeshStandardMaterial({
    color: 0xedf0f6,
    map: textures.ancientStoneMap,
    bumpMap: textures.ancientStoneBump,
    bumpScale: 0.06,
    roughness: 0.52,
    metalness: 0.08,
  });
  const p3FloorMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.sanctuaryFloorMap,
    roughness: 0.36,
    metalness: 0.1,
  });
  const p3MarbleMat = new THREE.MeshStandardMaterial({
    color: 0xf8f9fd,
    map: textures.sanctuaryStoneMap,
    roughness: 0.34,
    metalness: 0.1,
  });
  const undersideMat = new THREE.MeshStandardMaterial({
    color: 0xaab2c6,
    roughness: 0.76,
    metalness: 0.12,
  });
  const goldTrimMat = new THREE.MeshStandardMaterial({
    color: 0xe9d295,
    roughness: 0.32,
    metalness: 0.58,
    emissive: new THREE.Color(0x52421c),
    emissiveIntensity: 0.15,
  });
  const softGlowMat = new THREE.MeshStandardMaterial({
    color: 0xf4f9ff,
    emissive: new THREE.Color(0xcce6ff),
    emissiveIntensity: 0.9,
    roughness: 0.2,
  });

  disposableMats.push(
    p1MarbleMat,
    p1DarkRuinMat,
    p2StoneMat,
    p3FloorMat,
    p3MarbleMat,
    undersideMat,
    goldTrimMat,
    softGlowMat,
  );

  // ==================== 0. 入口前庭与第一平台入口阶梯（Y = -9.0 -> 0.0） ====================
  const p0Group = new THREE.Group();
  p0Group.name = 'platform_0_entrance_forecourt_group';
  p0Group.add(buildFloatingRectPlatform(SKY_TEMPLE_ENTRANCE_FORECOURT, p1MarbleMat, undersideMat, goldTrimMat));

  // 入口前庭两侧 4 根古典仪典白石柱（引导视线自然仰望入口阶梯与第一平台，中央 20m 宽阔畅通）
  const p0PillarCoords: Array<[number, number]> = [
    [-11.5, 181.5],
    [11.5, 181.5],
    [-11.5, 169.5],
    [11.5, 169.5],
  ];
  for (let i = 0; i < p0PillarCoords.length; i += 1) {
    const [px, pz] = p0PillarCoords[i];
    const colGrp = new THREE.Group();
    colGrp.position.set(px, SKY_TEMPLE_ENTRANCE_FORECOURT.y, pz);
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.72, 2.2), p1DarkRuinMat);
    plinth.position.y = 0.36;
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.72, 0.84, 7.6, 14), p1MarbleMat);
    shaft.position.y = 0.72 + 3.8;
    shaft.castShadow = true;
    const cap = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.55, 2.1), goldTrimMat);
    cap.position.y = 0.72 + 7.6 + 0.27;
    const beacon = new THREE.Mesh(new THREE.OctahedronGeometry(0.36, 0), softGlowMat);
    beacon.position.y = 0.72 + 7.6 + 1.1;
    colGrp.add(plinth, shaft, cap, beacon);
    p0Group.add(colGrp);

    obstacles.push({
      id: `p0_entry_col_${i}`,
      x: px,
      z: pz,
      radius: 1.2,
      minY: SKY_TEMPLE_ENTRANCE_FORECOURT.y - 0.5,
      maxY: SKY_TEMPLE_ENTRANCE_FORECOURT.y + 10.0,
      blocksCamera: false,
      label: '入口仪典石柱',
    });
  }
  group.add(p0Group);

  // 入口长阶（入口前庭 Y=-9.0 -> 第一平台 Y=0.0）
  group.add(buildGrandStaircase(SKY_TEMPLE_STAIR_0_ENTRANCE, p1MarbleMat, undersideMat, goldTrimMat, 4));

  // ==================== 1. 第一平台：远古神殿遗迹（Y = 0.0） ====================
  const p1Group = new THREE.Group();
  p1Group.name = 'platform_1_ancient_ruins_group';
  p1Group.add(buildFloatingRectPlatform(SKY_TEMPLE_PLATFORM_1, p1MarbleMat, undersideMat, goldTrimMat));

  // 古典柱廊（东西双列高大完整石柱 + 残缺断柱，中轴 |x|<=10m 保持宽阔畅通）
  let ruinColumnCount = 0;
  const p1ColumnSpecs: Array<{ x: number; z: number; h: number; broken: boolean; r?: number }> = [
    // 西侧外列柱廊
    { x: -22.5, z: 124, h: 10.6, broken: false },
    { x: -22.5, z: 115, h: 10.6, broken: false },
    { x: -22.5, z: 106, h: 6.2, broken: true },
    { x: -22.5, z: 97, h: 10.6, broken: false },
    { x: -22.5, z: 89, h: 4.5, broken: true },
    // 东侧外列柱廊
    { x: 22.5, z: 124, h: 10.6, broken: false },
    { x: 22.5, z: 115, h: 5.4, broken: true },
    { x: 22.5, z: 106, h: 10.6, broken: false },
    { x: 22.5, z: 97, h: 10.6, broken: false },
    { x: 22.5, z: 89, h: 7.4, broken: true },
    // 内侧礼仪柱（勾勒入口至阶梯的古典透视纵深）
    { x: -13.5, z: 118, h: 9.2, broken: false, r: 0.92 },
    { x: 13.5, z: 118, h: 4.1, broken: true, r: 0.92 },
    { x: -13.5, z: 102, h: 6.8, broken: true, r: 0.92 },
    { x: 13.5, z: 102, h: 9.2, broken: false, r: 0.92 },
    { x: -12.0, z: 88, h: 9.8, broken: false, r: 0.95 },
    { x: 12.0, z: 88, h: 9.8, broken: false, r: 0.95 },
  ];

  for (let i = 0; i < p1ColumnSpecs.length; i += 1) {
    const c = p1ColumnSpecs[i];
    const rad = c.r ?? 1.05;
    const colGrp = new THREE.Group();
    colGrp.position.set(c.x, SKY_TEMPLE_PLATFORM_1.y, c.z);

    // 阶梯方基座
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(rad * 2.7, 0.85, rad * 2.7), p1DarkRuinMat);
    plinth.position.y = 0.42;
    plinth.receiveShadow = true;
    colGrp.add(plinth);

    // 凹槽古典石柱身（16 边柱身呈现经典凹槽折光感）
    const shaft = new THREE.Mesh(
      new THREE.CylinderGeometry(rad * 0.88, rad, c.h, 16),
      p1MarbleMat,
    );
    shaft.position.y = 0.85 + c.h * 0.5;
    shaft.castShadow = true;
    shaft.receiveShadow = true;
    colGrp.add(shaft);

    if (!c.broken) {
      const capital = new THREE.Mesh(new THREE.BoxGeometry(rad * 2.6, 0.65, rad * 2.6), p1MarbleMat);
      capital.position.y = 0.85 + c.h + 0.32;
      colGrp.add(capital);
    } else {
      // 断柱风化斜断面
      const fracture = new THREE.Mesh(
        new THREE.CylinderGeometry(rad * 0.58, rad * 0.88, 0.95, 9),
        p1DarkRuinMat,
      );
      fracture.position.y = 0.85 + c.h + 0.32;
      fracture.rotation.set(0.24, i * 0.7, -0.18);
      colGrp.add(fracture);
    }

    p1Group.add(colGrp);
    ruinColumnCount += 1;

    obstacles.push({
      id: `p1_ruin_col_${i}`,
      x: c.x,
      z: c.z,
      radius: rad + 0.45,
      minY: -0.5,
      maxY: c.h + 2.0,
      blocksCamera: false,
      label: '远古石柱',
    });
  }

  // 残缺横梁与三角形古典神殿山花遗迹（西侧南段与东侧北段）
  const buildBrokenPortico = (x: number, zCenter: number, spanZ: number, topY: number) => {
    const beam = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.35, spanZ), p1MarbleMat);
    beam.position.set(x, topY, zCenter);
    beam.castShadow = true;
    p1Group.add(beam);

    // 残缺山花三角额枋
    const pedShape = new THREE.Shape();
    pedShape.moveTo(-spanZ * 0.46, 0);
    pedShape.lineTo(0, 2.8);
    pedShape.lineTo(spanZ * 0.36, 0.7);
    pedShape.lineTo(spanZ * 0.36, 0);
    pedShape.closePath();
    const pedGeo = new THREE.ExtrudeGeometry(pedShape, { depth: 2.1, bevelEnabled: false });
    pedGeo.rotateY(Math.PI * 0.5);
    const ped = new THREE.Mesh(pedGeo, p1MarbleMat);
    ped.position.set(x - 1.05, topY + 0.68, zCenter);
    p1Group.add(ped);
  };
  buildBrokenPortico(-22.5, 119.5, 11.4, 12.1);
  buildBrokenPortico(22.5, 101.5, 11.4, 12.1);

  // 倒塌于地面的巨型古石柱段与残破石块（置于侧翼，绝不阻塞主行进通道）
  const fallenColumns: Array<{ x: number; z: number; len: number; yaw: number }> = [
    { x: -16.8, z: 109.5, len: 6.2, yaw: 0.48 },
    { x: 16.5, z: 117.0, len: 5.4, yaw: -0.62 },
    { x: 17.8, z: 92.5, len: 4.8, yaw: 0.85 },
  ];
  for (let i = 0; i < fallenColumns.length; i += 1) {
    const fc = fallenColumns[i];
    const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.92, 0.98, fc.len, 14), p1MarbleMat);
    drum.position.set(fc.x, 0.9, fc.z);
    drum.rotation.z = Math.PI * 0.5;
    drum.rotation.y = fc.yaw;
    drum.castShadow = true;
    drum.receiveShadow = true;
    p1Group.add(drum);

    obstacles.push({
      id: `p1_fallen_col_${i}`,
      x: fc.x,
      z: fc.z,
      radius: 1.85,
      minY: -0.5,
      maxY: 2.5,
      blocksCamera: false,
      label: '倒塌石柱',
    });
  }

  // 第一平台南入口两侧风化古拱门残垣（左右对称，留出 15.5m 以上宽阔入口阶梯衔接位）
  for (const side of [-1, 1]) {
    const archPierA = new THREE.Mesh(new THREE.BoxGeometry(2.2, 6.2, 2.2), p1MarbleMat);
    archPierA.position.set(side * 15.5, 3.1, 130);
    const archPierB = new THREE.Mesh(new THREE.BoxGeometry(2.2, 4.6, 2.2), p1DarkRuinMat);
    archPierB.position.set(side * 22.0, 2.3, 130);
    const archCurve = new THREE.Mesh(
      new THREE.TorusGeometry(3.25, 0.62, 8, 18, Math.PI * 0.72),
      p1MarbleMat,
    );
    archCurve.position.set(side * 18.75, 5.2, 130);
    p1Group.add(archPierA, archPierB, archCurve);
  }

  group.add(p1Group);

  // ==================== 2. 宏伟阶梯 1 -> 2：远古升阶 ====================
  group.add(buildGrandStaircase(SKY_TEMPLE_STAIR_1_TO_2, p2StoneMat, undersideMat, goldTrimMat, 4));

  // ==================== 3. 第二平台：未知文明石刻圣域（Y = 13.0） ====================
  const p2Group = new THREE.Group();
  p2Group.name = 'platform_2_glyph_sanctuary_group';
  p2Group.add(buildFloatingRectPlatform(SKY_TEMPLE_PLATFORM_2, p2StoneMat, undersideMat, goldTrimMat));

  // 三组原创未知文明刻纹巨石壁材质（无任何现实文字，纯宇宙几何符号与浮雕）
  const glyphMaterials = textures.unknownGlyphWallMaps.map((map) => {
    const mat = new THREE.MeshStandardMaterial({
      color: 0xf4f6fb,
      map,
      bumpMap: textures.unknownGlyphWallBump,
      bumpScale: 0.12,
      roughness: 0.44,
      metalness: 0.1,
    });
    disposableMats.push(mat);
    return mat;
  });

  // 6 面未知文明石墙均匀环绕第二平台外围（西南、正西、西北、东北、正东、东南六向，面朝广场中心）
  for (const gw of SKY_TEMPLE_GLYPH_WALL_SPECS) {
    const wallGrp = new THREE.Group();
    wallGrp.name = gw.id;
    wallGrp.position.set(gw.x, SKY_TEMPLE_PLATFORM_2.y, gw.z);
    wallGrp.rotation.y = gw.rotY;

    // 阶梯底座 + 主体巨壁 + 顶部檐口
    const base = new THREE.Mesh(new THREE.BoxGeometry(gw.w + 1.4, 1.1, 2.8), p2StoneMat);
    base.position.y = 0.55;
    wallGrp.add(base);

    const slab = new THREE.Mesh(new THREE.BoxGeometry(gw.w, gw.h, 1.75), p2StoneMat);
    slab.position.y = 1.1 + gw.h * 0.5;
    slab.castShadow = true;
    slab.receiveShadow = true;
    wallGrp.add(slab);

    // 朝向广场内侧的精雕未知文明石刻浮雕面板
    const facePanel = new THREE.Mesh(
      new THREE.PlaneGeometry(gw.w - 0.8, gw.h - 0.9),
      glyphMaterials[gw.variant],
    );
    facePanel.name = `${gw.id}_relief_panel`;
    facePanel.position.set(0, 1.1 + gw.h * 0.5, 0.92);
    wallGrp.add(facePanel);
    glyphWallMeshes.push(facePanel);

    // 背面同样保留浅浮雕，确保外围环行观赏任意角度质感统一
    const backPanel = new THREE.Mesh(
      new THREE.PlaneGeometry(gw.w - 0.8, gw.h - 0.9),
      glyphMaterials[gw.variant],
    );
    backPanel.position.set(0, 1.1 + gw.h * 0.5, -0.92);
    backPanel.rotation.y = Math.PI;
    wallGrp.add(backPanel);

    const cornice = new THREE.Mesh(new THREE.BoxGeometry(gw.w + 1.2, 0.72, 2.45), goldTrimMat);
    cornice.position.y = 1.1 + gw.h + 0.36;
    wallGrp.add(cornice);

    // 墙基柔和星辉引光条（衬托石刻层次）
    const glowStrip = new THREE.Mesh(new THREE.BoxGeometry(gw.w - 0.4, 0.16, 0.2), softGlowMat);
    glowStrip.position.set(0, 1.18, 0.96);
    wallGrp.add(glowStrip);

    p2Group.add(wallGrp);

    // 沿墙体切线方向布置 3 个紧贴墙厚的碰撞柱体，精准贴合墙体两端且不侵占观壁广场
    const tangentX = Math.cos(gw.rotY);
    const tangentZ = -Math.sin(gw.rotY);
    const offsets = [-gw.w * 0.34, 0, gw.w * 0.34];
    for (let k = 0; k < offsets.length; k += 1) {
      const off = offsets[k];
      obstacles.push({
        id: `${gw.id}_obs_${k}`,
        x: gw.x + tangentX * off,
        z: gw.z + tangentZ * off,
        radius: 1.55,
        minY: SKY_TEMPLE_PLATFORM_2.y - 0.5,
        maxY: SKY_TEMPLE_PLATFORM_2.y + gw.h + 2.0,
        blocksCamera: false,
        label: '未知文明刻纹石壁',
      });
    }
  }

  // 第二平台内侧星盘观测方尖碑与高洁白石柱（4 座对称分布，与 6 面外围石墙保持 5.5m 以上宽阔通行间距）
  const p2StelePositions: Array<[number, number]> = [
    [-12.5, 19.0],
    [12.5, 19.0],
    [-12.5, -15.0],
    [12.5, -15.0],
  ];
  for (let i = 0; i < p2StelePositions.length; i += 1) {
    const [sx, sz] = p2StelePositions[i];
    const stGrp = new THREE.Group();
    stGrp.position.set(sx, SKY_TEMPLE_PLATFORM_2.y, sz);

    const stBase = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.65, 1.1, 8), p2StoneMat);
    stBase.position.y = 0.55;
    const stShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.95, 11.4, 8), p3MarbleMat);
    stShaft.position.y = 6.8;
    stShaft.castShadow = true;
    const stRing = new THREE.Mesh(new THREE.TorusGeometry(1.35, 0.14, 8, 22), goldTrimMat);
    stRing.position.y = 13.4;
    const stCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.55, 0), softGlowMat);
    stCore.position.y = 13.4;
    stGrp.add(stBase, stShaft, stRing, stCore);
    p2Group.add(stGrp);

    obstacles.push({
      id: `p2_stele_${i}`,
      x: sx,
      z: sz,
      radius: 1.75,
      minY: SKY_TEMPLE_PLATFORM_2.y - 0.5,
      maxY: SKY_TEMPLE_PLATFORM_2.y + 14.5,
      blocksCamera: false,
      label: '星穹方尖碑',
    });
  }

  group.add(p2Group);

  // ==================== 4. 宏伟阶梯 2 -> 3：通往最高圣域的阶梯 ====================
  group.add(buildGrandStaircase(SKY_TEMPLE_STAIR_2_TO_3, p3MarbleMat, undersideMat, goldTrimMat, 6));

  // ==================== 5. 第三平台：最终神殿圣域（Y = 28.0） ====================
  const p3Group = new THREE.Group();
  p3Group.name = 'platform_3_final_sanctuary_group';
  p3Group.position.set(SKY_TEMPLE_PLATFORM_3.cx, SKY_TEMPLE_PLATFORM_3.y, SKY_TEMPLE_PLATFORM_3.cz);

  // 宏伟圆形圣域主盘（顶面精确位于 Y = 28.000m，敷设 Ø46m 星环几何地砖）
  const p3Deck = new THREE.Mesh(
    new THREE.CylinderGeometry(SKY_TEMPLE_PLATFORM_3.radius, SKY_TEMPLE_PLATFORM_3.radius * 0.98, 2.2, 64),
    [p3MarbleMat, p3FloorMat, undersideMat],
  );
  p3Deck.name = 'platform_3_sanctuary_floor';
  p3Deck.position.y = -1.1;
  p3Deck.receiveShadow = true;
  p3Group.add(p3Deck);

  // 第三平台南侧齐平石砌门限（无缝填补阶梯 2->3 顶端 z=-78 与圆形弦缘 z=-78.77 之间微小弦隙，顶面精确 Y=28.0m）
  const p3SouthThreshold = new THREE.Mesh(
    new THREE.BoxGeometry(SKY_TEMPLE_STAIR_2_TO_3.halfWidth * 2 + 0.6, 2.2, 2.2),
    p3MarbleMat,
  );
  p3SouthThreshold.name = 'platform_3_south_threshold';
  p3SouthThreshold.position.set(0, -1.1, SKY_TEMPLE_PLATFORM_3.radius - 1.1);
  p3SouthThreshold.receiveShadow = true;
  p3Group.add(p3SouthThreshold);

  // 外缘金色圣环装饰线
  const p3RimRing = new THREE.Mesh(
    new THREE.TorusGeometry(SKY_TEMPLE_PLATFORM_3.radius - 0.35, 0.34, 10, 72),
    goldTrimMat,
  );
  p3RimRing.rotation.x = Math.PI * 0.5;
  p3RimRing.position.y = 0.05;
  p3Group.add(p3RimRing);

  // 第三平台下方多层悬浮基座（从第一/第二平台仰望时极具创世圣殿威严感）
  const p3UnderA = new THREE.Mesh(
    new THREE.CylinderGeometry(SKY_TEMPLE_PLATFORM_3.radius * 0.9, SKY_TEMPLE_PLATFORM_3.radius * 0.68, 5.4, 32),
    undersideMat,
  );
  p3UnderA.position.y = -4.9;
  const p3UnderB = new THREE.Mesh(
    new THREE.CylinderGeometry(SKY_TEMPLE_PLATFORM_3.radius * 0.62, SKY_TEMPLE_PLATFORM_3.radius * 0.24, 7.6, 24),
    undersideMat,
  );
  p3UnderB.position.y = -11.4;
  p3Group.add(p3UnderA, p3UnderB);

  // 圣域外环 12 座仪典白石拱柱（避开南入口门洞与正东西北四神像方位，增强完整神殿轮廓）
  const ringColRadius = 35.8;
  for (let i = 0; i < 16; i += 1) {
    const angle = (i / 16) * Math.PI * 2;
    const lx = Math.sin(angle) * ringColRadius;
    const lz = Math.cos(angle) * ringColRadius;
    if (lz > 26 && Math.abs(lx) < 12) continue;
    if (i % 4 === 0) continue;

    const col = new THREE.Group();
    col.position.set(lx, 0, lz);
    const cBase = new THREE.Mesh(new THREE.BoxGeometry(2.4, 1.0, 2.4), p3MarbleMat);
    cBase.position.y = 0.5;
    const cShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.82, 0.96, 13.5, 14), p3MarbleMat);
    cShaft.position.y = 7.75;
    cShaft.castShadow = true;
    const cCap = new THREE.Mesh(new THREE.BoxGeometry(2.45, 0.72, 2.45), goldTrimMat);
    cCap.position.y = 14.85;
    col.add(cBase, cShaft, cCap);
    p3Group.add(col);

    obstacles.push({
      id: `p3_ring_col_${i}`,
      x: SKY_TEMPLE_PLATFORM_3.cx + lx,
      z: SKY_TEMPLE_PLATFORM_3.cz + lz,
      radius: 1.35,
      minY: SKY_TEMPLE_PLATFORM_3.y - 0.5,
      maxY: SKY_TEMPLE_PLATFORM_3.y + 16.0,
      blocksCamera: false,
      label: '圣域外环石柱',
    });
  }

  // 第三平台南侧宏伟圣门框（清晰标注进入白色空气墙屏障的仪式通道）
  const gateZ = SKY_TEMPLE_BARRIER_SPEC.radius - 0.5;
  for (const side of [-1, 1]) {
    const gx = side * (SKY_TEMPLE_BARRIER_SPEC.southGateHalfWidth + 1.4);
    const pylon = new THREE.Mesh(new THREE.BoxGeometry(2.6, 19.5, 2.8), p3MarbleMat);
    pylon.position.set(gx, 9.75, gateZ);
    pylon.castShadow = true;
    const pylonCap = new THREE.Mesh(new THREE.BoxGeometry(3.3, 1.0, 3.4), goldTrimMat);
    pylonCap.position.set(gx, 19.9, gateZ);
    const pylonGlow = new THREE.Mesh(new THREE.BoxGeometry(0.32, 17.0, 0.32), softGlowMat);
    pylonGlow.position.set(gx - side * 1.32, 9.5, gateZ);
    p3Group.add(pylon, pylonCap, pylonGlow);

    obstacles.push({
      id: `p3_south_gate_pylon_${side > 0 ? 'e' : 'w'}`,
      x: SKY_TEMPLE_PLATFORM_3.cx + gx,
      z: SKY_TEMPLE_PLATFORM_3.cz + gateZ,
      radius: 1.65,
      minY: SKY_TEMPLE_PLATFORM_3.y - 0.5,
      maxY: SKY_TEMPLE_PLATFORM_3.y + 21.0,
      blocksCamera: false,
      label: '圣域入口门柱',
    });
  }
  const gateLintel = new THREE.Mesh(
    new THREE.BoxGeometry((SKY_TEMPLE_BARRIER_SPEC.southGateHalfWidth + 2.8) * 2, 1.5, 2.6),
    p3MarbleMat,
  );
  gateLintel.position.set(0, 20.4, gateZ);
  const gateHalo = new THREE.Mesh(new THREE.TorusGeometry(3.2, 0.24, 10, 28), goldTrimMat);
  gateHalo.position.set(0, 23.6, gateZ);
  p3Group.add(gateLintel, gateHalo);

  group.add(p3Group);

  // ==================== 6. 第三平台透明白色神秘空气墙屏障与物理碰撞圈 ====================
  const barrier = createSanctuaryAirBarrier();
  group.add(barrier.mesh);

  // 沿空气墙圆弧均匀布置物理碰撞圆柱体，严格防止玩家穿透白色空气墙（南侧入口门洞保持畅通）
  const barrierSegCount = 52;
  const gateHalfAngle = Math.asin(
    Math.min(0.9, (SKY_TEMPLE_BARRIER_SPEC.southGateHalfWidth + 0.35) / SKY_TEMPLE_BARRIER_SPEC.radius),
  );
  for (let i = 0; i < barrierSegCount; i += 1) {
    const theta = (i / barrierSegCount) * Math.PI * 2;
    const distFromSouth = Math.min(theta, Math.PI * 2 - theta);
    if (distFromSouth < gateHalfAngle) continue;

    const bx = SKY_TEMPLE_BARRIER_SPEC.centerX + Math.sin(theta) * SKY_TEMPLE_BARRIER_SPEC.radius;
    const bz = SKY_TEMPLE_BARRIER_SPEC.centerZ + Math.cos(theta) * SKY_TEMPLE_BARRIER_SPEC.radius;
    const obs: SkyTempleObstacleSpec = {
      id: `p3_air_barrier_col_${i}`,
      x: bx,
      z: bz,
      radius: 2.6,
      minY: SKY_TEMPLE_BARRIER_SPEC.baseY - 0.5,
      maxY: SKY_TEMPLE_BARRIER_SPEC.baseY + SKY_TEMPLE_BARRIER_SPEC.height,
      blocksCamera: false,
      label: '神圣空气屏障',
    };
    barrierObstacles.push(obs);
    obstacles.push(obs);
  }

  // ==================== 7. 神圣微光粒子（柔和漂浮于各层平台上方，衬托宇宙圣殿神圣感） ====================
  const sacredMoteCount = 160;
  const sacredMotePos = new Float32Array(sacredMoteCount * 3);
  const sacredMoteBase = new Float32Array(sacredMoteCount * 3);
  for (let i = 0; i < sacredMoteCount; i += 1) {
    const tier = i % 3;
    const frac = (i * 0.6180339887) % 1;
    const ang = i * 2.39996;
    let mx = 0;
    let my = 0;
    let mz = 0;
    if (tier === 0) {
      mx = (frac - 0.5) * 52;
      mz = 84 + ((i * 17) % 48);
      my = 1.5 + ((i * 7) % 12);
    } else if (tier === 1) {
      mx = (frac - 0.5) * 56;
      mz = -20 + ((i * 19) % 46);
      my = 14.5 + ((i * 11) % 13);
    } else {
      const r = 4 + Math.sqrt(frac) * 33;
      mx = Math.cos(ang) * r;
      mz = SKY_TEMPLE_PLATFORM_3.cz + Math.sin(ang) * r;
      my = SKY_TEMPLE_PLATFORM_3.y + 1.5 + ((i * 13) % 18);
    }
    const i3 = i * 3;
    sacredMotePos[i3] = mx;
    sacredMotePos[i3 + 1] = my;
    sacredMotePos[i3 + 2] = mz;
    sacredMoteBase[i3] = mx;
    sacredMoteBase[i3 + 1] = my;
    sacredMoteBase[i3 + 2] = mz;
  }
  const moteGeo = new THREE.BufferGeometry();
  moteGeo.setAttribute('position', new THREE.BufferAttribute(sacredMotePos, 3));
  const moteMat = new THREE.PointsMaterial({
    color: 0xf4f8ff,
    size: 0.42,
    transparent: true,
    opacity: 0.68,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  disposableMats.push(moteMat);
  const sacredMotes = new THREE.Points(moteGeo, moteMat);
  sacredMotes.name = 'sky_temple_sacred_motes';
  group.add(sacredMotes);

  return {
    group,
    obstacles,
    barrierObstacles,
    barrierMesh: barrier.mesh,
    barrierMaterial: barrier.material,
    glyphWallMeshes,
    ruinColumnCount,
    sacredMotes,
    sacredMoteBase,
    sacredMoteCount,
    update(elapsedSec: number) {
      barrier.material.uniforms.uTime.value = elapsedSec;
      if (sacredMotes.visible) {
        const attr = sacredMotes.geometry.getAttribute('position') as THREE.BufferAttribute;
        const arr = attr.array as Float32Array;
        for (let i = 0; i < sacredMoteCount; i += 1) {
          const i3 = i * 3;
          arr[i3 + 1] = sacredMoteBase[i3 + 1] + Math.sin(elapsedSec * 0.72 + i * 0.37) * 0.65;
          arr[i3] = sacredMoteBase[i3] + Math.cos(elapsedSec * 0.35 + i * 0.23) * 0.4;
        }
        attr.needsUpdate = true;
      }
    },
    applyQuality(preset: QualityPreset) {
      // 低画质仍完整保留空气墙透明轮廓，仅关闭细节网格流光以保证流畅
      barrier.material.uniforms.uDetail.value =
        preset.tier === 'low' ? 0.0 : preset.tier === 'medium' ? 0.65 : 1.0;
      barrier.material.uniforms.uOpacityScale.value = preset.tier === 'low' ? 0.85 : 1.0;

      sacredMotes.visible = preset.maxParticles >= 40;
      moteMat.opacity = preset.tier === 'low' ? 0.25 : preset.tier === 'medium' ? 0.48 : 0.72;
    },
    dispose() {
      group.traverse((obj) => {
        if (obj instanceof THREE.Mesh || obj instanceof THREE.Points) {
          obj.geometry.dispose();
        }
      });
      for (const m of disposableMats) {
        m.dispose();
      }
      barrier.material.dispose();
    },
  };
}

export function getSkyTempleTemporaryAssetRegistry(): readonly TemporaryAssetRecord[] {
  return [
    {
      key: 'sky_temple_platform_1_ruins',
      label: '第一平台远古神殿遗迹与古典残柱',
      category: 'architecture',
      instanced: false,
      instanceCount: 16,
      replaceableByGlb: '/assets/models/sky_temple/platform_1_ruins.glb',
    },
    {
      key: 'sky_temple_grand_staircases',
      label: '三座宏伟递进式仪典长阶',
      category: 'architecture',
      instanced: true,
      instanceCount: 124,
      replaceableByGlb: '/assets/models/sky_temple/grand_staircases.glb',
    },
    {
      key: 'sky_temple_platform_2_glyph_walls',
      label: '第二平台外围六向未知文明刻纹巨石壁',
      category: 'architecture',
      instanced: false,
      instanceCount: 6,
      replaceableByGlb: '/assets/models/sky_temple/platform_2_glyph_walls.glb',
    },
    {
      key: 'sky_temple_platform_3_air_barrier',
      label: '第三平台透明白色神秘空气屏障',
      category: 'vfx',
      instanced: false,
      instanceCount: 1,
      replaceableByGlb: '/assets/models/sky_temple/platform_3_air_barrier.glb',
    },
    ...SKY_TEMPLE_GUARDIAN_SPECS.map((g) => ({
      key: g.id,
      label: `${g.name}（独立可替换实体）`,
      category: 'architecture' as const,
      instanced: false,
      instanceCount: 1,
      replaceableByGlb: g.glbPath,
    })),
  ];
}
