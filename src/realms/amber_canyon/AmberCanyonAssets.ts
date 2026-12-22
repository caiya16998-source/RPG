import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { QualityPreset } from '../../data/types.ts';
import type { TemporaryAssetRecord } from '../../engine/rendering/SceneLifecycle.ts';
import {
  AMBER_CANYON_BOSS_ARENA,
  AMBER_CANYON_BRIDGE_SPEC,
  AMBER_CANYON_CATWALK_SPECS,
  AMBER_CANYON_CHASM_FLOOR_Y,
  AMBER_CANYON_CHECKPOINT_SPECS,
  AMBER_CANYON_PERIMETER_MESA_SPECS,
  AMBER_CANYON_PILLAR_SPECS,
  AMBER_CANYON_PORTAL_SPEC,
  AMBER_CANYON_SNOW_PEAK_SPECS,
  AMBER_CANYON_START_TERRACE,
  AMBER_CANYON_WINDMILL_PLATEAU,
  getAmberCanyonBridgeDeckY,
  getAmberCanyonCatwalkDeckY,
  getAmberCanyonRoadSamples,
  type AmberCanyonPillarSpec,
  type AmberCanyonSnowPeakSpec,
} from './AmberCanyonRoute.ts';
import { sampleAmberCanyonRenderedSurface } from './AmberCanyonTerrain.ts';
import type { AmberCanyonTextureBundle } from './AmberCanyonTextures.ts';

function normalizeForMerge(source: THREE.BufferGeometry, color?: THREE.Color): THREE.BufferGeometry {
  const geo = source.index ? source.toNonIndexed() : source.clone();
  if (!geo.attributes.normal) {
    geo.computeVertexNormals();
  }
  const pos = geo.attributes.position as THREE.BufferAttribute;
  if (!geo.attributes.uv) {
    geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(pos.count * 2), 2));
  }
  if (color) {
    const colArr = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i += 1) {
      colArr[i * 3] = color.r;
      colArr[i * 3 + 1] = color.g;
      colArr[i * 3 + 2] = color.b;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colArr, 3));
  }
  return geo;
}

function safeMerge(parts: THREE.BufferGeometry[], withColor = false): THREE.BufferGeometry {
  const normalized = parts.map((p) => {
    const n = normalizeForMerge(p, withColor && !p.attributes.color ? new THREE.Color('#FFFFFF') : undefined);
    if (!withColor && n.attributes.color) {
      n.deleteAttribute('color');
    }
    p.dispose();
    return n;
  });
  const merged = mergeGeometries(normalized, false);
  for (const n of normalized) {
    n.dispose();
  }
  if (!merged) {
    throw new Error('Failed to merge Amber Wind Valley procedural geometries');
  }
  return merged;
}

/**
 * 构建 12 座差异化层叠琥珀砂岩柱状山体外壳（合批为单个 Mesh，极低 Draw Call！）
 * - 保留柱体原始中心、topY 与地形顶盘，增强阶梯檐口厚度、岩石扶壁与侵蚀沉积纹理细节
 */
export function buildAmberCanyonPillarsMesh(textures: AmberCanyonTextureBundle): THREE.Mesh {
  const parts: THREE.BufferGeometry[] = [];
  const palette = ['#DF9B52', '#C97A3D', '#EBC17B', '#B96A36', '#E4AD66', '#CF8643'];
  const cTmp = new THREE.Color();

  const buildSinglePillar = (p: AmberCanyonPillarSpec) => {
    const baseBottom = AMBER_CANYON_CHASM_FLOOR_Y - 2.8;
    const totalH = p.topY - baseBottom;
    const tierH = totalH / p.tiers;
    const scaleZ = p.topRadiusZ / Math.max(1, p.topRadiusX);

    const sculptEllipticRing = (
      geo: THREE.BufferGeometry,
      seedOffset: number,
      jagAmp: number,
    ) => {
      const pos = geo.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < pos.count; i += 1) {
        const vx = pos.getX(i);
        const vy = pos.getY(i);
        const vz = pos.getZ(i) * scaleZ;
        const r = Math.hypot(vx, vz);
        if (r > 0.2) {
          const ang = Math.atan2(vz, vx);
          const jag =
            1.0 +
            jagAmp * Math.sin(ang * 4 + p.seed + seedOffset) +
            jagAmp * 0.55 * Math.cos(ang * 7 - p.seed * 0.8 + seedOffset * 1.6);
          pos.setXYZ(i, vx * jag, vy, vz * jag);
        }
      }
      geo.rotateY(p.rotY);
    };

    const clampWalkablePart = (geo: THREE.BufferGeometry, clearance = 0.32) => {
      if (!p.walkable) return;
      const pos = geo.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < pos.count; i += 1) {
        const vx = pos.getX(i);
        const vy = pos.getY(i);
        const vz = pos.getZ(i);
        const maxY = sampleAmberCanyonRenderedSurface(vx, vz) - clearance;
        if (vy > maxY) {
          pos.setY(i, maxY);
        }
      }
      pos.needsUpdate = true;
    };

    for (let t = 0; t < p.tiers; t += 1) {
      const f0 = t / p.tiers;
      const f1 = (t + 1) / p.tiers;
      const yBottom = baseBottom + t * tierH;
      // 交错凹凸层理，创造自然风蚀沉积岩阶
      const recess = (t % 2 === 0 ? 1.04 : 0.93) + Math.sin(p.seed + t * 1.9) * 0.04;
      const rBot = 1.0 + (p.baseRadiusX / Math.max(1, p.topRadiusX) - 1.0) * (1.0 - f0);
      const rTop = 1.0 + (p.baseRadiusX / Math.max(1, p.topRadiusX) - 1.0) * (1.0 - f1);
      const isWalkableTop = t === p.tiers - 1 && p.walkable;
      const radialSegs = p.walkable ? (isWalkableTop ? 28 : 20) : 11;

      // 最顶层留出安全净空并取消多余顶盖（walkable 柱体外壳严格低于地形行走面，绝不穿模或挡脚）
      const segH = isWalkableTop ? Math.max(0.6, tierH - 0.35) : tierH * 1.05;
      const cyl = new THREE.CylinderGeometry(
        p.topRadiusX * rTop * recess * (isWalkableTop ? 0.92 : 0.96),
        p.topRadiusX * rBot * recess,
        segH,
        radialSegs,
        isWalkableTop ? 2 : 1,
        isWalkableTop,
      );
      sculptEllipticRing(cyl, t * 1.3, isWalkableTop ? 0.05 : 0.09);
      cyl.translate(p.x, yBottom + segH * 0.5, p.z);
      clampWalkablePart(cyl, 0.35);
      cyl.computeVertexNormals();

      cTmp.set(palette[(t + Math.floor(p.seed * 3)) % palette.length]);
      if (t === 0) {
        cTmp.lerp(new THREE.Color('#8E5128'), 0.28);
      } else if (t === p.tiers - 1) {
        cTmp.lerp(new THREE.Color('#F2D399'), 0.35);
      }
      parts.push(normalizeForMerge(cyl, cTmp));
      cyl.dispose();

      // 奇数中段增设突出的硬砂岩水平沉积檐带，强化风蚀厚度感
      if (t > 0 && t < p.tiers - 1 && t % 2 === 1) {
        const ledgeH = Math.min(1.05, tierH * 0.3);
        const ledge = new THREE.CylinderGeometry(
          p.topRadiusX * rTop * 1.06,
          p.topRadiusX * rTop * 1.01,
          ledgeH,
          radialSegs,
          1,
          false,
        );
        sculptEllipticRing(ledge, t * 2.1 + 0.5, 0.075);
        ledge.translate(p.x, yBottom + tierH - ledgeH * 0.45, p.z);
        clampWalkablePart(ledge, 0.35);
        ledge.computeVertexNormals();

        const ledgeCol = new THREE.Color('#EDBE7A').lerp(new THREE.Color('#C7793B'), 0.22);
        parts.push(normalizeForMerge(ledge, ledgeCol));
        ledge.dispose();
      }
    }

    // 柱基锚定石裙与围绕柱腰的天然风蚀扶壁肋块（紧贴基座，不侵入顶盘通行区）
    const collar = new THREE.CylinderGeometry(p.baseRadiusX * 0.96, p.baseRadiusX * 1.12, 3.2, 12, 1, false);
    sculptEllipticRing(collar, 9.4, 0.11);
    collar.translate(p.x, baseBottom + 1.5, p.z);
    clampWalkablePart(collar, 0.35);
    collar.computeVertexNormals();
    parts.push(normalizeForMerge(collar, new THREE.Color('#9D5C2E')));
    collar.dispose();

    const buttressCount = p.walkable ? 4 : 3;
    for (let b = 0; b < buttressCount; b += 1) {
      const ang = p.rotY + (b / buttressCount) * Math.PI * 2 + (p.seed % 1.2);
      const dist = p.baseRadiusX * 0.84;
      const bx = p.x + Math.cos(ang) * dist;
      const bz = p.z + Math.sin(ang) * dist * scaleZ;
      const bh = totalH * (0.38 + (b % 2) * 0.12);
      const rib = new THREE.CylinderGeometry(
        p.topRadiusX * 0.2,
        p.baseRadiusX * 0.28,
        bh,
        6,
        1,
        false,
      );
      rib.rotateY(ang);
      rib.translate(bx, baseBottom + bh * 0.5, bz);
      clampWalkablePart(rib, 0.35);
      rib.computeVertexNormals();
      parts.push(normalizeForMerge(rib, new THREE.Color('#BD7037')));
      rib.dispose();
    }
  };

  for (const spec of AMBER_CANYON_PILLAR_SPECS) {
    buildSinglePillar(spec);
  }

  const merged = safeMerge(parts, true);
  const mat = new THREE.MeshStandardMaterial({
    color: '#FFFFFF',
    vertexColors: true,
    map: textures.cliffStrataColor,
    bumpMap: textures.cliffStrataBump,
    bumpScale: 0.28,
    roughness: 0.88,
    metalness: 0.02,
  });
  const mesh = new THREE.Mesh(merged, mat);
  mesh.name = 'amber_canyon_pillars';
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

/**
 * 构建北侧三层远景雪峰群（9 座主体 + 侧翼副峰，1 Draw Call 合批，无外部贴图）
 * - 严格保留 AMBER_CANYON_SNOW_PEAK_SPECS 原始 (x, z) 坐标与原始 topY = -8.0 + spec.height
 * - 按一层（暖褐过渡）、二层（冷蓝灰与暖白对比）、三层（高冰川覆雪与极峰高光）分层着色
 */
export function buildAmberCanyonSnowMountains(): THREE.Mesh {
  const parts: THREE.BufferGeometry[] = [];
  // 一层山麓过渡色（琥珀赭岩 -> 暖褐砾岩 -> 冷色雪线过渡）
  const cTier1AmberBase = new THREE.Color('#A6784C');
  const cTier1RockMid = new THREE.Color('#8A7460');
  // 二/三层冷色花岗岩与冰蚀阴影
  const cRockDark = new THREE.Color('#5A708F');
  const cRockMid = new THREE.Color('#829BBA');
  const cRockFar = new THREE.Color('#7892B5');
  // 雪面层级色
  const cSnowShade = new THREE.Color('#CFDFF2');
  const cSnowMid = new THREE.Color('#EDF4FC');
  const cSnowBright = new THREE.Color('#FFFBF2');
  const cGlacierPeak = new THREE.Color('#FFFFFF');
  const cTmp = new THREE.Color();
  const cShadeTmp = new THREE.Color();
  const sunDirX = 0.56;
  const sunDirZ = 0.42;

  const samplePeakTier = (z: number): 1 | 2 | 3 => {
    if (z > -220) return 1;
    if (z > -240) return 2;
    return 3;
  };

  const buildAlpineCone = (
    spec: AmberCanyonSnowPeakSpec,
    offsetX: number,
    offsetZ: number,
    scaleX: number,
    scaleZ: number,
    topY: number,
    baseAnchorY: number,
    radialSegs: number,
    heightSegs: number,
    seedOffset: number,
    isShoulder: boolean,
  ) => {
    const spanH = Math.max(24.0, topY - baseAnchorY);
    const geo = new THREE.ConeGeometry(1.0, spanH, radialSegs, heightSegs, true);
    geo.translate(0, baseAnchorY + spanH * 0.5, 0);

    const pos = geo.attributes.position as THREE.BufferAttribute;
    const colors = new Float32Array(pos.count * 3);
    const tier = samplePeakTier(spec.z);
    const cosR = Math.cos(spec.rotY);
    const sinR = Math.sin(spec.rotY);
    const localSeed = spec.seed + seedOffset;

    for (let i = 0; i < pos.count; i += 1) {
      const ox = pos.getX(i);
      const oy = pos.getY(i);
      const oz = pos.getZ(i);
      const tH = Math.max(0, Math.min(1, (oy - baseAnchorY) / spanH));
      const ang = Math.atan2(oz, ox);

      // 锐利山脊棱线 + 冰蚀凹槽：主峰带 4 条主脊与 7 条次级沟槽，避免简单平滑圆锥
      const ridgeCrease = Math.abs(Math.cos(ang * 2.0 + localSeed));
      const couloirGroove = Math.pow(Math.abs(Math.sin(ang * 3.5 - localSeed * 1.15)), 1.5);
      const strataLedge =
        tH > 0.12 && tH < 0.72
          ? Math.sin(tH * Math.PI * 5.0 + localSeed * 0.6) * 0.045 * (1.0 - tH)
          : 0;
      const radialMod =
        1.0 +
        (isShoulder ? 0.16 : 0.21) * (ridgeCrease - 0.35) -
        (isShoulder ? 0.12 : 0.16) * couloirGroove * (0.35 + 0.65 * Math.sin(tH * Math.PI)) +
        strataLedge;

      const lx = ox * spec.radiusX * scaleX * radialMod + offsetX;
      const lz = oz * spec.radiusZ * scaleZ * radialMod + offsetZ;

      // 绕山峰中心旋至世界坐标（保证绕 rotY 完整落入地形网格）
      const wx = spec.x + (lx * cosR + lz * sinR);
      const wz = spec.z + (-lx * sinR + lz * cosR);

      // 底部裙边贴合实际地形高度，绝不抬高 topY
      const groundAtV = sampleAmberCanyonRenderedSurface(wx, wz);
      const skirtFloor = groundAtV - 2.6;
      const ridgeLift =
        (ridgeCrease * 2.4 - couloirGroove * 2.8) * (1.0 - tH) * Math.sin(tH * Math.PI * 0.9);
      let wy = oy + ridgeLift;
      if (tH < 0.22) {
        const blend = tH / 0.22;
        wy = THREE.MathUtils.lerp(Math.min(wy, skirtFloor), wy, blend * blend);
      }
      if (wy > topY) {
        wy = topY;
      }

      pos.setXYZ(i, wx, wy, wz);

      // 分层雪线与冷暖向阳/背阴着色
      const worldDirX = Math.cos(ang) * cosR + Math.sin(ang) * sinR;
      const worldDirZ = -Math.cos(ang) * sinR + Math.sin(ang) * cosR;
      const sunFacing = Math.max(-1, Math.min(1, worldDirX * sunDirX + worldDirZ * sunDirZ));
      const baseSnowLine =
        tier === 1 ? 0.44 : tier === 2 ? 0.34 : 0.24;
      // 冰蚀凹槽更易积雪，陡峭主脊风吹微露岩石折转
      const snowLine = Math.max(
        0.14,
        Math.min(
          0.66,
          baseSnowLine +
            0.09 * ridgeCrease -
            0.1 * couloirGroove +
            0.04 * Math.sin(ang * 5.0 + localSeed),
        ),
      );

      if (tH > snowLine + 0.14) {
        const snowT = Math.min(1, (tH - snowLine) / Math.max(0.25, 1.0 - snowLine));
        const sunTint = Math.max(0, sunFacing * 0.72 + 0.28);
        cShadeTmp.copy(cSnowShade).lerp(cSnowMid, snowT * 0.75);
        const litTarget = tier === 3 ? cGlacierPeak : cSnowBright;
        cTmp.copy(cShadeTmp).lerp(litTarget, sunTint * (0.45 + 0.55 * snowT));
      } else if (tH > snowLine) {
        const edgeT = (tH - snowLine) / 0.14;
        const rockBase = tier === 1 ? cTier1RockMid : tier === 3 ? cRockFar : cRockMid;
        cTmp.copy(rockBase).lerp(cSnowShade, edgeT);
      } else {
        const rockT = tH / Math.max(0.08, snowLine);
        if (tier === 1) {
          cTmp.copy(cTier1AmberBase).lerp(cTier1RockMid, Math.pow(rockT, 0.85));
        } else if (tier === 2) {
          cShadeTmp.copy(cRockDark).lerp(cRockMid, rockT);
          cTmp.copy(cShadeTmp).lerp(cSnowShade, Math.max(0, sunFacing) * 0.14 * rockT);
        } else {
          cTmp.copy(cRockDark).lerp(cRockFar, rockT * 0.9);
        }
      }

      colors[i * 3] = cTmp.r;
      colors[i * 3 + 1] = cTmp.g;
      colors[i * 3 + 2] = cTmp.b;
    }

    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();
    parts.push(geo);
  };

  for (const spec of AMBER_CANYON_SNOW_PEAK_SPECS) {
    const originalTopY = -8.0 + spec.height;
    const gCenter = sampleAmberCanyonRenderedSurface(spec.x, spec.z);
    const gFront = sampleAmberCanyonRenderedSurface(spec.x, spec.z + spec.radiusZ * 0.55);
    const baseAnchorY = Math.min(gFront - 3.2, gCenter - 5.5);

    // 1. 保留原始精确最高点的主雪峰（22×8 段，594 tris / 座，无封底三角冗余）
    buildAlpineCone(spec, 0, 0, 1.0, 1.0, originalTopY, baseAnchorY, 22, 8, 0, false);

    // 2. 两侧错落低矮副肩峰（保持在原山包络与原始 topY 之下，自然消除单调圆锥列）
    const exposedH = originalTopY - Math.max(baseAnchorY, gCenter);
    const leftTopY = Math.min(
      originalTopY - 14.0,
      Math.max(gCenter + 22.0, Math.max(baseAnchorY, gCenter) + exposedH * 0.56),
    );
    const rightTopY = Math.min(
      originalTopY - 18.0,
      Math.max(gCenter + 19.0, Math.max(baseAnchorY, gCenter) + exposedH * 0.48),
    );
    buildAlpineCone(
      spec,
      -spec.radiusX * 0.46,
      spec.radiusZ * 0.14,
      0.52,
      0.54,
      leftTopY,
      baseAnchorY - 1.5,
      12,
      5,
      3.7,
      true,
    );
    buildAlpineCone(
      spec,
      spec.radiusX * 0.48,
      spec.radiusZ * 0.1,
      0.48,
      0.5,
      rightTopY,
      baseAnchorY - 1.5,
      12,
      5,
      6.9,
      true,
    );
  }

  const merged = safeMerge(parts, true);
  const mat = new THREE.MeshStandardMaterial({
    color: '#FFFFFF',
    vertexColors: true,
    roughness: 0.84,
    metalness: 0.04,
  });
  const mesh = new THREE.Mesh(merged, mat);
  mesh.name = 'amber_canyon_snow_mountains';
  mesh.receiveShadow = false;
  mesh.castShadow = false;
  return mesh;
}

/**
 * 构建东/西/南外围琥珀色远景台地山脉（360° 柔和收边，无地形断层）
 */
export function buildAmberCanyonPerimeterMesas(textures: AmberCanyonTextureBundle): THREE.Mesh {
  const parts: THREE.BufferGeometry[] = [];
  const cBase = new THREE.Color('#BA7642');
  const cTop = new THREE.Color('#E8BD7C');
  const cTmp = new THREE.Color();

  for (const spec of AMBER_CANYON_PERIMETER_MESA_SPECS) {
    const geo = new THREE.CylinderGeometry(0.55, 1.0, spec.height, 10, 2, false);
    geo.translate(0, spec.height * 0.5 - 6.0, 0);
    const pos = geo.attributes.position as THREE.BufferAttribute;
    const colors = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i += 1) {
      const ox = pos.getX(i);
      const oy = pos.getY(i);
      const oz = pos.getZ(i);
      const tH = Math.max(0, Math.min(1, (oy + 6.0) / spec.height));
      const ang = Math.atan2(oz, ox);
      const wob = 1.0 + 0.16 * Math.sin(ang * 4 + spec.seed);
      pos.setXYZ(i, ox * spec.radiusX * wob, oy, oz * spec.radiusZ * wob);
      cTmp.copy(cBase).lerp(cTop, tH);
      colors[i * 3] = cTmp.r;
      colors[i * 3 + 1] = cTmp.g;
      colors[i * 3 + 2] = cTmp.b;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.rotateY(spec.rotY);
    geo.translate(spec.x, 0, spec.z);
    geo.computeVertexNormals();
    parts.push(geo);
  }

  const merged = safeMerge(parts, true);
  const mat = new THREE.MeshStandardMaterial({
    color: '#FFFFFF',
    vertexColors: true,
    map: textures.cliffStrataColor,
    roughness: 0.92,
  });
  const mesh = new THREE.Mesh(merged, mat);
  mesh.name = 'amber_canyon_perimeter_mesas';
  return mesh;
}

function pushAnchoredBeam(
  parts: THREE.BufferGeometry[],
  x0: number,
  y0: number,
  z0: number,
  x1: number,
  y1: number,
  z1: number,
  thickness: number,
  depth = thickness,
) {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const dz = z1 - z0;
  const len = Math.hypot(dx, dy, dz);
  if (len < 1e-4) return;
  const box = new THREE.BoxGeometry(thickness, len, depth);
  const dir = new THREE.Vector3(dx / len, dy / len, dz / len);
  const quat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
  box.applyQuaternion(quat);
  box.translate((x0 + x1) * 0.5, (y0 + y1) * 0.5, (z0 + z1) * 0.5);
  parts.push(box);
}

/**
 * 构建全线 5 座木质栈道（BW1/BW2 山麓攀升栈道 + 3 座上层悬空跨谷栈道）及暖金岩壁外缘护栏
 * - 所有支撑立柱皆实测地形高度并深嵌落地砂岩柱基，斜撑两端可靠锚固在栈道纵梁与承重立柱/柱台岩坡之间，彻底消除悬空
 * - 暖金岩壁护栏严格按当前 Ramp A 样条外侧悬崖边缘采样地面高度生成，绝不悬浮或侵入行进通道
 */
export function buildAmberCanyonCatwalks(textures: AmberCanyonTextureBundle): THREE.Group {
  const group = new THREE.Group();
  group.name = 'amber_canyon_catwalks';

  const woodParts: THREE.BufferGeometry[] = [];
  const darkTimberParts: THREE.BufferGeometry[] = [];
  const stoneFootingParts: THREE.BufferGeometry[] = [];
  const ironParts: THREE.BufferGeometry[] = [];

  for (const spec of AMBER_CANYON_CATWALK_SPECS) {
    const length = spec.axis === 'x' ? spec.maxX - spec.minX : spec.maxZ - spec.minZ;
    const width = spec.axis === 'x' ? spec.maxZ - spec.minZ : spec.maxX - spec.minX;
    const cx = (spec.minX + spec.maxX) * 0.5;
    const cz = (spec.minZ + spec.maxZ) * 0.5;
    const plankCount = Math.max(12, Math.round(length / 0.95));
    const isFoothillBoardwalk = spec.id.startsWith('ac_climb_boardwalk');

    // 1. 桥面防滑木板 + 两端嵌入式引桥过渡门槛（无缝衔接地形平台）
    for (let i = 0; i < plankCount; i += 1) {
      const f = (i + 0.5) / plankCount;
      const px = spec.axis === 'x' ? spec.minX + length * f : cx;
      const pz = spec.axis === 'z' ? spec.minZ + length * f : cz;
      const py = getAmberCanyonCatwalkDeckY(spec, px, pz);
      const pw = spec.axis === 'x' ? length / plankCount - 0.06 : width;
      const pd = spec.axis === 'z' ? length / plankCount - 0.06 : width;
      const plank = new THREE.BoxGeometry(pw, 0.24, pd);
      plank.translate(px, py - 0.12, pz);
      woodParts.push(plank);
    }

    for (const endF of [0, 1]) {
      const ex = spec.axis === 'x' ? (endF === 0 ? spec.minX - 0.28 : spec.maxX + 0.28) : cx;
      const ez = spec.axis === 'z' ? (endF === 0 ? spec.minZ - 0.28 : spec.maxZ + 0.28) : cz;
      const ey = endF === 0 ? spec.startY : spec.endY;
      const sill =
        spec.axis === 'x'
          ? new THREE.BoxGeometry(0.7, 0.34, width + 0.2)
          : new THREE.BoxGeometry(width + 0.2, 0.34, 0.7);
      sill.translate(ex, ey - 0.17, ez);
      darkTimberParts.push(sill);
    }

    // 2. 两侧主承重纵梁（完整包覆底盘至两端桥台，贴合坡度）
    const slopeAngle =
      spec.axis === 'x'
        ? Math.atan2(spec.endY - spec.startY, length)
        : -Math.atan2(spec.endY - spec.startY, length);
    const beamLen = Math.hypot(length, spec.endY - spec.startY) + 0.9;
    const midY = (spec.startY + spec.endY) * 0.5;
    for (const side of [-1, 1]) {
      const offset = side * (width * 0.5 - 0.28);
      const beam =
        spec.axis === 'x'
          ? new THREE.BoxGeometry(beamLen, 0.52, 0.38)
          : new THREE.BoxGeometry(0.38, 0.52, beamLen);
      if (spec.axis === 'x') {
        beam.rotateZ(slopeAngle);
        beam.translate(cx, midY - 0.44, cz + offset);
      } else {
        beam.rotateX(slopeAngle);
        beam.translate(cx + offset, midY - 0.44, cz);
      }
      darkTimberParts.push(beam);
    }

    // 3. 护栏立柱（严格位于行进净空外侧 ±(width*0.5 - 0.16)）+ 真实落地支撑架柱（Trestle Bents）
    const postCount = Math.max(5, Math.round(length / 3.2) + 1);
    const bentFractions = isFoothillBoardwalk
      ? [0.08, 0.34, 0.66, 0.92]
      : [0.08, 0.28, 0.5, 0.72, 0.92];

    for (let i = 0; i < postCount; i += 1) {
      const f = i / (postCount - 1);
      const px = spec.axis === 'x' ? spec.minX + length * f : cx;
      const pz = spec.axis === 'z' ? spec.minZ + length * f : cz;
      const py = getAmberCanyonCatwalkDeckY(spec, px, pz);

      for (const side of [-1, 1]) {
        const offset = side * (width * 0.5 - 0.16);
        const postX = spec.axis === 'x' ? px : cx + offset;
        const postZ = spec.axis === 'z' ? pz : cz + offset;

        const post = new THREE.BoxGeometry(0.24, 1.56, 0.24);
        post.translate(postX, py + 0.56, postZ);
        darkTimberParts.push(post);

        const cap = new THREE.BoxGeometry(0.32, 0.11, 0.32);
        cap.translate(postX, py + 1.36, postZ);
        ironParts.push(cap);
      }
    }

    // 真实承重排架桥墩 + X 型斜撑 + 岩石底座（每根立柱延伸至地形采样面下方 1.2m）
    for (let bi = 0; bi < bentFractions.length; bi += 1) {
      const bf = bentFractions[bi];
      const bx = spec.axis === 'x' ? spec.minX + length * bf : cx;
      const bz = spec.axis === 'z' ? spec.minZ + length * bf : cz;
      const deckY = getAmberCanyonCatwalkDeckY(spec, bx, bz);

      const crossBeam =
        spec.axis === 'x'
          ? new THREE.BoxGeometry(0.42, 0.44, width + 0.55)
          : new THREE.BoxGeometry(width + 0.55, 0.44, 0.42);
      crossBeam.translate(bx, deckY - 0.82, bz);
      darkTimberParts.push(crossBeam);

      const colData: Array<{ topX: number; topZ: number; botX: number; botZ: number; groundY: number }> = [];

      for (const side of [-1, 1]) {
        const topOff = side * (width * 0.5 - 0.28);
        const colTopX = spec.axis === 'x' ? bx : bx + topOff;
        const colTopZ = spec.axis === 'z' ? bz : bz + topOff;
        const approxGround = sampleAmberCanyonRenderedSurface(colTopX, colTopZ);
        const dropH = Math.max(1.2, deckY - approxGround);
        // 高墩适当向两侧微张开（1:18 倾斜边坡稳定度），低墩保持垂直稳定
        const splay = Math.min(1.6, dropH * 0.045);
        const colBotX = spec.axis === 'x' ? colTopX : colTopX + side * splay;
        const colBotZ = spec.axis === 'z' ? colTopZ : colTopZ + side * splay;
        const footGroundY = sampleAmberCanyonRenderedSurface(colBotX, colBotZ);
        const colBottomY = footGroundY - 1.2;

        pushAnchoredBeam(
          darkTimberParts,
          colTopX,
          deckY - 0.48,
          colTopZ,
          colBotX,
          colBottomY,
          colBotZ,
          0.4,
          0.4,
        );

        // 地面砂岩锚固墩座（嵌固于真实采样地表）
        const plinthH = 1.65;
        const plinth = new THREE.BoxGeometry(1.05, plinthH, 1.05);
        plinth.translate(colBotX, footGroundY - 0.45, colBotZ);
        stoneFootingParts.push(plinth);

        // 钢制柱脚箍环
        const collar = new THREE.BoxGeometry(0.56, 0.28, 0.56);
        collar.translate(colBotX, footGroundY + 0.36, colBotZ);
        ironParts.push(collar);

        colData.push({ topX: colTopX, topZ: colTopZ, botX: colBotX, botZ: colBotZ, groundY: footGroundY });

        // 与相邻桥面纵梁连接的纵向斜撑（端排架向最近锚固端坡顶斜撑，避免悬空）
        const towardEndDir = bi === 0 ? -1 : bi === bentFractions.length - 1 ? 1 : 0;
        if (towardEndDir !== 0) {
          const anchorDist = Math.min(4.8, length * 0.075);
          const braceX = spec.axis === 'x' ? colTopX + towardEndDir * anchorDist : colTopX;
          const braceZ = spec.axis === 'z' ? colTopZ + towardEndDir * anchorDist : colTopZ;
          const braceDeckY = getAmberCanyonCatwalkDeckY(spec, braceX, braceZ);
          const kneeY = Math.max(footGroundY + 0.2, deckY - Math.min(4.6, dropH * 0.65));
          const kneeT = Math.max(0, Math.min(1, (deckY - 0.48 - kneeY) / Math.max(0.5, deckY - 0.48 - colBottomY)));
          const kx = colTopX + (colBotX - colTopX) * kneeT;
          const kz = colTopZ + (colBotZ - colTopZ) * kneeT;
          pushAnchoredBeam(darkTimberParts, kx, kneeY, kz, braceX, braceDeckY - 0.44, braceZ, 0.28, 0.28);
        }
      }

      // 排架双柱之间的分层横系梁与剪刀交叉斜撑（保证高架墩结构闭环，0 悬空构件）
      const minFootY = Math.min(colData[0].groundY, colData[1].groundY);
      const bayHeight = deckY - 0.8 - (minFootY + 0.3);
      if (bayHeight > 3.2) {
        const tiers = Math.min(4, Math.max(1, Math.floor(bayHeight / 7.5)));
        for (let t = 0; t < tiers; t += 1) {
          const yTopBay = deckY - 0.85 - (t / tiers) * bayHeight;
          const yBotBay = deckY - 0.85 - ((t + 1) / tiers) * bayHeight;
          const lerpCol = (c: typeof colData[number], y: number) => {
            const denom = Math.max(0.5, deckY - 0.48 - (c.groundY - 1.2));
            const u = Math.max(0, Math.min(1, (deckY - 0.48 - y) / denom));
            return {
              x: c.topX + (c.botX - c.topX) * u,
              z: c.topZ + (c.botZ - c.topZ) * u,
            };
          };
          const aTop = lerpCol(colData[0], yTopBay);
          const bTop = lerpCol(colData[1], yTopBay);
          const aBot = lerpCol(colData[0], yBotBay);
          const bBot = lerpCol(colData[1], yBotBay);

          pushAnchoredBeam(darkTimberParts, aBot.x, yBotBay, aBot.z, bBot.x, yBotBay, bBot.z, 0.3, 0.3);
          pushAnchoredBeam(darkTimberParts, aTop.x, yTopBay, aTop.z, bBot.x, yBotBay, bBot.z, 0.22, 0.22);
          pushAnchoredBeam(darkTimberParts, bTop.x, yTopBay, bTop.z, aBot.x, yBotBay, aBot.z, 0.22, 0.22);
        }
      }
    }

    // 4. 两侧连续双道安全扶手栏杆
    for (const side of [-1, 1]) {
      for (const railH of [0.6, 1.15]) {
        const offset = side * (width * 0.5 - 0.16);
        const rail =
          spec.axis === 'x'
            ? new THREE.BoxGeometry(beamLen - 0.35, 0.12, 0.14)
            : new THREE.BoxGeometry(0.14, 0.12, beamLen - 0.35);
        if (spec.axis === 'x') {
          rail.rotateZ(slopeAngle);
          rail.translate(cx, midY + railH, cz + offset);
        } else {
          rail.rotateX(slopeAngle);
          rail.translate(cx + offset, midY + railH, cz);
        }
        woodParts.push(rail);
      }
    }
  }

  // 5. 暖金岩壁栈道 (Ramp A) 外缘悬崖安全护栏（动态沿当前 Ramp A 样条生成，立柱逐点采样地形深嵌）
  const rampASamples = getAmberCanyonRoadSamples().rampA;
  const ledgePosts: Array<{ x: number; topY: number; groundY: number; z: number }> = [];
  for (let i = 14; i <= rampASamples.length - 20; i += 6) {
    const s = rampASamples[i];
    const nx = -s.tz;
    const nz = s.tx;
    const offsetDist = s.halfWidth + 0.68; // 4.28m > halfWidth(3.6m)，绝不侵入可行走主路
    const px = s.x + nx * offsetDist;
    const pz = s.z + nz * offsetDist;
    const groundY = sampleAmberCanyonRenderedSurface(px, pz);
    // 确保护栏顶部始终高于所在道路面 1.15m，立柱底部深埋采样地形下 1.05m
    const topY = Math.max(s.y, groundY) + 1.15;
    ledgePosts.push({ x: px, topY, groundY, z: pz });
  }
  for (let i = 0; i < ledgePosts.length; i += 1) {
    const p = ledgePosts[i];
    const botY = p.groundY - 1.05;
    pushAnchoredBeam(darkTimberParts, p.x, botY, p.z, p.x, p.topY, p.z, 0.26, 0.26);

    const footing = new THREE.BoxGeometry(0.56, 0.6, 0.56);
    footing.translate(p.x, p.groundY - 0.15, p.z);
    stoneFootingParts.push(footing);

    const cap = new THREE.BoxGeometry(0.32, 0.1, 0.32);
    cap.translate(p.x, p.topY + 0.05, p.z);
    ironParts.push(cap);

    if (i > 0) {
      const prev = ledgePosts[i - 1];
      pushAnchoredBeam(woodParts, prev.x, prev.topY - 0.15, prev.z, p.x, p.topY - 0.15, p.z, 0.14, 0.14);
      pushAnchoredBeam(woodParts, prev.x, prev.topY - 0.62, prev.z, p.x, p.topY - 0.62, p.z, 0.12, 0.12);
    }
  }

  const woodMesh = new THREE.Mesh(
    safeMerge(woodParts),
    new THREE.MeshStandardMaterial({
      color: '#BA854F',
      map: textures.plankWoodColor,
      bumpMap: textures.plankWoodBump,
      bumpScale: 0.08,
      roughness: 0.85,
    }),
  );
  woodMesh.castShadow = true;
  woodMesh.receiveShadow = true;

  const timberMesh = new THREE.Mesh(
    safeMerge(darkTimberParts),
    new THREE.MeshStandardMaterial({
      color: '#6E4728',
      map: textures.plankWoodColor,
      roughness: 0.9,
    }),
  );
  timberMesh.castShadow = true;
  timberMesh.receiveShadow = true;

  const stoneFootingMesh = new THREE.Mesh(
    safeMerge(stoneFootingParts),
    new THREE.MeshStandardMaterial({
      color: '#C79256',
      map: textures.bridgeStoneColor,
      bumpMap: textures.cliffStrataBump,
      bumpScale: 0.12,
      roughness: 0.9,
    }),
  );
  stoneFootingMesh.castShadow = true;
  stoneFootingMesh.receiveShadow = true;

  const ironMesh = new THREE.Mesh(
    safeMerge(ironParts),
    new THREE.MeshStandardMaterial({
      color: '#524A46',
      roughness: 0.45,
      metalness: 0.72,
    }),
  );

  group.add(woodMesh, timberMesh, stoneFootingMesh, ironMesh);
  return group;
}

/**
 * 构建横跨深邃裂谷的标志性 52m 琥珀砂岩石拱桥
 * - 真实跨度 X[-26, 26]（52m）、宽 6.8m（Z[-37.4, -30.6]）、拱顶 22.5m、东西桥台 ±36m 平齐接驳
 * - 含真实立体厚度双层砌石拱券（26 块拱圈石 + 外缘拱肋 + 中央拱心石）、实心拱腹砌墙、深入 -17m 裂谷巨型桥墩、外八字桥头导墙、连续曲线石砌护墙与 6 盏暖金石灯
 * - 完整保留桥下 [-22, 22] 至 -12.5m 的深邃峡谷落差
 */
export function buildAmberCanyonStoneArchBridge(textures: AmberCanyonTextureBundle): THREE.Group {
  const group = new THREE.Group();
  group.name = AMBER_CANYON_BRIDGE_SPEC.id;

  const { minX, maxX, centerZ, widthZ, lengthX, baseY } = AMBER_CANYON_BRIDGE_SPEC;
  const halfSpan = lengthX * 0.5; // 26.0m

  const stoneParts: THREE.BufferGeometry[] = [];
  const trimParts: THREE.BufferGeometry[] = [];
  const lanternParts: THREE.BufferGeometry[] = [];

  // 1. 连续平滑拱形石板桥面（28 段）+ 东西桥台嵌入式引桥石板（x∈[-29.6,-26] 与 [26,29.6]）
  const deckSegs = 28;
  const segLen = lengthX / deckSegs;
  for (let i = 0; i < deckSegs; i += 1) {
    const x0 = minX + i * segLen;
    const x1 = x0 + segLen;
    const xm = (x0 + x1) * 0.5;
    const ym = getAmberCanyonBridgeDeckY(xm);
    const dy = getAmberCanyonBridgeDeckY(x1) - getAmberCanyonBridgeDeckY(x0);
    const tilt = Math.atan2(dy, segLen);
    const slab = new THREE.BoxGeometry(segLen + 0.14, 0.84, widthZ);
    slab.rotateZ(tilt);
    slab.translate(xm, ym - 0.42, centerZ);
    stoneParts.push(slab);

    // 桥面外沿悬挑压檐石线脚
    for (const sideZ of [-1, 1]) {
      const cornice = new THREE.BoxGeometry(segLen + 0.12, 0.24, 0.28);
      cornice.rotateZ(tilt);
      cornice.translate(xm, ym - 0.3, centerZ + sideZ * (widthZ * 0.5 + 0.1));
      trimParts.push(cornice);
    }
  }

  for (const side of [-1, 1]) {
    const apronCenterX = side * (halfSpan + 1.8);
    const apronY = sampleAmberCanyonRenderedSurface(apronCenterX, centerZ);
    const apron = new THREE.BoxGeometry(4.0, 0.88, widthZ + 0.4);
    apron.translate(apronCenterX, Math.min(baseY, apronY) - 0.44, centerZ);
    stoneParts.push(apron);
  }

  // 2. 宏伟 52m 真实立体厚度主石拱券（跨度 X[-23.2, +23.2] 紧扣两端巨型桥墩内侧，保留中央深谷！）
  const archSegments = 26;
  const archRadiusX = 23.2;
  const archRadiusY = 15.6;
  const archSpringY = baseY - 16.4; // 4.1m 起拱，26 块券石平滑上升至拱顶 19.7m（桥面底 21.66m）
  for (let i = 0; i < archSegments; i += 1) {
    const t0 = i / archSegments;
    const t1 = (i + 1) / archSegments;
    const a0 = Math.PI * t0;
    const a1 = Math.PI * t1;
    const am = (a0 + a1) * 0.5;
    const ax = -Math.cos(am) * archRadiusX;
    const ay = archSpringY + Math.sin(am) * archRadiusY;
    const blockLen = Math.hypot(
      Math.cos(a1) * archRadiusX - Math.cos(a0) * archRadiusX,
      Math.sin(a1) * archRadiusY - Math.sin(a0) * archRadiusY,
    );
    const rotZ = Math.atan2(
      Math.sin(a1) * archRadiusY - Math.sin(a0) * archRadiusY,
      -Math.cos(a1) * archRadiusX + Math.cos(a0) * archRadiusX,
    );

    const isKeystone = i === 12 || i === 13;
    const voussoirH = isKeystone ? 2.45 : 2.05;
    const voussoir = new THREE.BoxGeometry(blockLen + 0.42, voussoirH, widthZ + 0.42);
    voussoir.rotateZ(rotZ);
    voussoir.translate(ax, ay, centerZ);
    if (isKeystone) {
      trimParts.push(voussoir);
    } else {
      stoneParts.push(voussoir);
    }

    // 拱圈南北立面凸出立体石肋（extrados molding，赋予远近清晰立体拱券轮廓）
    for (const sideZ of [-1, 1]) {
      const rib = new THREE.BoxGeometry(blockLen + 0.34, 0.52, 0.36);
      rib.rotateZ(rotZ);
      rib.translate(
        ax - Math.cos(am) * 0.85,
        ay + Math.sin(am) * 0.85,
        centerZ + sideZ * (widthZ * 0.5 + 0.22),
      );
      trimParts.push(rib);
    }

    // 拱腹砌石墙（精确连接拱券上缘至弯曲桥面下缘）
    const deckYHere = getAmberCanyonBridgeDeckY(ax);
    const extradosY = ay + Math.sin(am) * (voussoirH * 0.42) + 0.25;
    const fillH = deckYHere - 0.35 - extradosY;
    if (fillH > 0.32) {
      const spandrel = new THREE.BoxGeometry(blockLen + 0.28, fillH, widthZ - 0.24);
      spandrel.translate(ax, extradosY + fillH * 0.5, centerZ);
      stoneParts.push(spandrel);
    }

    // 拱券内侧纵肋支撑（每 4 段一条加强横筋）
    if (i % 4 === 2) {
      const innerRib = new THREE.BoxGeometry(0.45, 0.55, widthZ + 0.6);
      innerRib.rotateZ(rotZ);
      innerRib.translate(ax, ay - 0.3, centerZ);
      trimParts.push(innerRib);
    }
  }

  // 3. 东西两侧深入 -17m 裂谷底部的巨型阶梯桥墩（无缝包住起拱点 ±23.2 与桥台 ±26）
  const pierBottom = AMBER_CANYON_CHASM_FLOOR_Y - 3.0;
  for (const side of [-1, 1]) {
    const px = side * (halfSpan - 1.2); // ±24.8m
    const pierH = baseY - pierBottom;
    const pier = new THREE.BoxGeometry(6.2, pierH, widthZ + 2.2);
    pier.translate(px, pierBottom + pierH * 0.5, centerZ);
    stoneParts.push(pier);

    // 桥墩底部扩脚石基座 + 中腰抗风扶壁
    const baseFoot = new THREE.BoxGeometry(7.6, 5.2, widthZ + 3.4);
    baseFoot.translate(px, pierBottom + 2.6, centerZ);
    stoneParts.push(baseFoot);

    const springCap = new THREE.BoxGeometry(6.8, 1.35, widthZ + 2.8);
    springCap.translate(px, archSpringY, centerZ);
    trimParts.push(springCap);

    const topCap = new THREE.BoxGeometry(7.0, 1.4, widthZ + 2.8);
    topCap.translate(px, baseY - 0.65, centerZ);
    trimParts.push(topCap);
  }

  // 4. 两侧随拱形平滑起伏的石砌护墙 + 周期立柱（严格位于 Z 边沿 ±3.14m，保留桥内 5.76m 通行净宽）
  for (const sideZ of [-1, 1]) {
    const rz = centerZ + sideZ * (widthZ * 0.5 - 0.26); // ±3.14m offset
    for (let i = 0; i < deckSegs; i += 1) {
      const x0 = minX + i * segLen;
      const x1 = x0 + segLen;
      const xm = (x0 + x1) * 0.5;
      const ym = getAmberCanyonBridgeDeckY(xm);
      const dy = getAmberCanyonBridgeDeckY(x1) - getAmberCanyonBridgeDeckY(x0);
      const tilt = Math.atan2(dy, segLen);

      // 护墙基座 + 顶帽石条（完整连贯无断口）
      const parapet = new THREE.BoxGeometry(segLen + 0.14, 1.08, 0.5);
      parapet.rotateZ(tilt);
      parapet.translate(xm, ym + 0.52, rz);
      trimParts.push(parapet);

      const coping = new THREE.BoxGeometry(segLen + 0.15, 0.18, 0.62);
      coping.rotateZ(tilt);
      coping.translate(xm, ym + 1.12, rz);
      stoneParts.push(coping);
    }

    // 桥身节律石柱 + 6 盏暖金桥灯（两端桥头 + 拱顶中央）
    for (const pillarX of [minX + 0.6, -13.0, 0, 13.0, maxX - 0.6]) {
      const py = getAmberCanyonBridgeDeckY(pillarX);
      const isCrownOrEnd = pillarX === 0 || Math.abs(pillarX) > 20;
      const ph = isCrownOrEnd ? 2.35 : 1.75;
      const pillar = new THREE.BoxGeometry(0.86, ph, 0.86);
      pillar.translate(pillarX, py + ph * 0.5 - 0.05, rz);
      trimParts.push(pillar);

      const pCap = new THREE.BoxGeometry(1.02, 0.22, 1.02);
      pCap.translate(pillarX, py + ph - 0.02, rz);
      stoneParts.push(pCap);

      if (isCrownOrEnd) {
        const lantern = new THREE.OctahedronGeometry(0.32, 0);
        lantern.translate(pillarX, py + ph + 0.34, rz);
        lanternParts.push(lantern);
      }
    }

    // 5. 桥头外八字导墙（Wing/Guide Walls）：从桥端 ±25.4m 向东西桥台 ±31.6m 平缓外展，深嵌入地面 1.5m
    for (const sideX of [-1, 1]) {
      const xStart = sideX * (halfSpan - 0.4); // ±25.6m
      const xEnd = sideX * (halfSpan + 5.8); // ±31.8m
      const zStart = rz;
      const zEnd = centerZ + sideZ * (widthZ * 0.5 + 1.35);
      const midX = (xStart + xEnd) * 0.5;
      const midZ = (zStart + zEnd) * 0.5;
      const gStart = sampleAmberCanyonRenderedSurface(xStart, zStart);
      const gEnd = sampleAmberCanyonRenderedSurface(xEnd, zEnd);
      const wallBot = Math.min(baseY, gStart, gEnd) - 1.5;
      const wallTop = baseY + 1.22;
      const wallH = wallTop - wallBot;
      const wallLen = Math.hypot(xEnd - xStart, zEnd - zStart) + 0.4;
      const wallYaw = -Math.atan2(zEnd - zStart, xEnd - xStart);

      const wing = new THREE.BoxGeometry(wallLen, wallH, 0.68);
      wing.rotateY(wallYaw);
      wing.translate(midX, wallBot + wallH * 0.5, midZ);
      stoneParts.push(wing);

      const wingCoping = new THREE.BoxGeometry(wallLen + 0.12, 0.22, 0.84);
      wingCoping.rotateY(wallYaw);
      wingCoping.translate(midX, wallTop + 0.08, midZ);
      trimParts.push(wingCoping);

      // 导墙外端终结界碑石柱
      const termH = baseY + 2.05 - wallBot;
      const termPost = new THREE.BoxGeometry(0.98, termH, 0.98);
      termPost.translate(xEnd, wallBot + termH * 0.5, zEnd);
      trimParts.push(termPost);
    }
  }

  const stoneMesh = new THREE.Mesh(
    safeMerge(stoneParts),
    new THREE.MeshStandardMaterial({
      color: '#D7A366',
      map: textures.bridgeStoneColor,
      bumpMap: textures.cliffStrataBump,
      bumpScale: 0.14,
      roughness: 0.86,
    }),
  );
  stoneMesh.castShadow = true;
  stoneMesh.receiveShadow = true;

  const trimMesh = new THREE.Mesh(
    safeMerge(trimParts),
    new THREE.MeshStandardMaterial({
      color: '#ECC98B',
      map: textures.bridgeStoneColor,
      roughness: 0.78,
    }),
  );
  trimMesh.castShadow = true;
  trimMesh.receiveShadow = true;

  const lanternMesh = new THREE.Mesh(
    safeMerge(lanternParts),
    new THREE.MeshStandardMaterial({
      color: '#FFE08A',
      emissive: '#F59E0B',
      emissiveIntensity: 0.95,
      roughness: 0.3,
    }),
  );

  group.add(stoneMesh, trimMesh, lanternMesh);
  return group;
}

/**
 * 构建第六段标志性旋转风车（12+ 部件复合建筑，带自然风力旋转翼帆）
 */
export function buildAmberCanyonWindmill(textures: AmberCanyonTextureBundle): {
  group: THREE.Group;
  rotor: THREE.Group;
  update(elapsedSec: number): void;
  dispose(): void;
} {
  const group = new THREE.Group();
  group.name = 'ac_windmill';

  const wp = AMBER_CANYON_WINDMILL_PLATEAU.windmillPosition;
  const baseY = sampleAmberCanyonRenderedSurface(wp.x, wp.z);
  group.position.set(wp.x, baseY - 0.1, wp.z);
  // 翼帆迎向峡谷西南主风向，确保起点与桥上都能清晰看见宏伟风车剪影！
  group.rotation.y = -0.52;

  const stoneMat = new THREE.MeshStandardMaterial({
    color: '#DFB67E',
    map: textures.bridgeStoneColor,
    bumpMap: textures.cliffStrataBump,
    bumpScale: 0.1,
    roughness: 0.88,
  });
  const woodMat = new THREE.MeshStandardMaterial({
    color: '#7A4D2A',
    map: textures.plankWoodColor,
    bumpMap: textures.plankWoodBump,
    bumpScale: 0.08,
    roughness: 0.82,
  });
  const roofMat = new THREE.MeshStandardMaterial({
    color: '#B85A34',
    roughness: 0.74,
  });
  const canvasMat = new THREE.MeshStandardMaterial({
    color: '#FFF6E3',
    map: textures.canvasColor,
    roughness: 0.82,
    side: THREE.DoubleSide,
  });
  const metalMat = new THREE.MeshStandardMaterial({
    color: '#4F4944',
    roughness: 0.42,
    metalness: 0.78,
  });

  // 1. 八角形石砌稳固台基
  const plinth = new THREE.Mesh(new THREE.CylinderGeometry(3.8, 4.4, 1.4, 8), stoneMat);
  plinth.position.y = 0.7;
  plinth.castShadow = true;
  plinth.receiveShadow = true;

  // 2. 下层锥形琥珀石塔
  const lowerTower = new THREE.Mesh(new THREE.CylinderGeometry(2.75, 3.6, 5.4, 8), stoneMat);
  lowerTower.position.y = 4.1;
  lowerTower.castShadow = true;
  lowerTower.receiveShadow = true;

  // 3. 环绕木质观景阳台与栏杆
  const gallery = new THREE.Mesh(new THREE.CylinderGeometry(3.65, 3.45, 0.36, 12), woodMat);
  gallery.position.y = 6.95;
  gallery.castShadow = true;

  const railParts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 8; i += 1) {
    const a = (i / 8) * Math.PI * 2;
    const post = new THREE.BoxGeometry(0.18, 1.05, 0.18);
    post.translate(Math.cos(a) * 3.45, 7.6, Math.sin(a) * 3.45);
    railParts.push(post);
  }
  const ringRail = new THREE.TorusGeometry(3.45, 0.08, 6, 20);
  ringRail.rotateX(Math.PI * 0.5);
  ringRail.translate(0, 8.05, 0);
  railParts.push(ringRail);
  const railMesh = new THREE.Mesh(safeMerge(railParts), woodMat);

  // 4. 上层木构塔身
  const upperTower = new THREE.Mesh(new THREE.CylinderGeometry(2.05, 2.65, 4.2, 8), stoneMat);
  upperTower.position.y = 9.05;
  upperTower.castShadow = true;

  // 5. 圆锥瓦片屋顶穹帽 + 金属风向尖顶
  const roofCap = new THREE.Mesh(new THREE.ConeGeometry(2.65, 2.75, 10), roofMat);
  roofCap.position.y = 12.4;
  roofCap.castShadow = true;
  const finial = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.12, 1.8, 6), metalMat);
  finial.position.y = 14.3;

  // 6. 拱形木门 + 暖窗
  const door = new THREE.Mesh(new THREE.BoxGeometry(1.35, 2.25, 0.45), woodMat);
  door.position.set(0, 2.45, 3.35);
  const winGlowMat = new THREE.MeshStandardMaterial({
    color: '#FFE69C',
    emissive: '#F59E0B',
    emissiveIntensity: 0.55,
    roughness: 0.35,
  });
  const windowMesh = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.95, 0.25), winGlowMat);
  windowMesh.position.set(0, 9.2, 2.38);

  // 7. 可旋转 4 翼格栅风车转子（绕局部 Z 轴平滑转动）
  const rotor = new THREE.Group();
  rotor.name = 'ac_windmill_rotor';
  rotor.position.set(0, 10.65, 2.72);

  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.58, 0.95, 10), metalMat);
  hub.rotation.x = Math.PI * 0.5;
  rotor.add(hub);

  const frameParts: THREE.BufferGeometry[] = [];
  const sailParts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 4; i += 1) {
    const angle = (i * Math.PI) / 2;
    const armLen = 6.9;

    const spar = new THREE.BoxGeometry(0.24, armLen, 0.22);
    spar.translate(0, armLen * 0.5, 0.16);
    spar.rotateZ(angle);
    frameParts.push(spar);

    // 每扇翼片加 5 根横格木条
    for (let k = 0; k < 5; k += 1) {
      const yR = 1.9 + k * 1.15;
      const bar = new THREE.BoxGeometry(1.65, 0.1, 0.1);
      bar.translate(0.92, yR, 0.18);
      bar.rotateZ(angle);
      frameParts.push(bar);
    }

    // 略带倾角的帆布受风翼面
    const sail = new THREE.PlaneGeometry(1.58, 4.95);
    sail.rotateY(0.18);
    sail.translate(0.92, 4.25, 0.24);
    sail.rotateZ(angle);
    sailParts.push(sail);
  }

  const frameMesh = new THREE.Mesh(safeMerge(frameParts), woodMat);
  frameMesh.castShadow = true;
  const sailMesh = new THREE.Mesh(safeMerge(sailParts), canvasMat);
  sailMesh.castShadow = true;
  sailMesh.receiveShadow = true;
  rotor.add(frameMesh, sailMesh);

  group.add(plinth, lowerTower, gallery, railMesh, upperTower, roofCap, finial, door, windowMesh, rotor);

  return {
    group,
    rotor,
    update(elapsedSec: number) {
      rotor.rotation.z = -elapsedSec * 0.52;
    },
    dispose() {
      group.traverse((child) => {
        if (child instanceof THREE.Mesh) {
          child.geometry.dispose();
        }
      });
      stoneMat.dispose();
      woodMat.dispose();
      roofMat.dispose();
      canvasMat.dispose();
      metalMat.dispose();
      winGlowMat.dispose();
    },
  };
}

export const AMBER_CANYON_SECOND_TENT_SPEC = {
  id: 'ac_camp_supply_tent',
  name: '风车营地补给凉棚',
  x: 68.0,
  z: -54.5,
  yaw: -2.25,
  colliderRadius: 2.3,
} as const;

export const AMBER_CANYON_CAMP_CRATES_SPEC = {
  id: 'ac_camp_supply_crates',
  name: '风车营地补给箱桶堆',
  x: 64.8,
  z: -58.2,
  colliderRadius: 1.05,
} as const;

export const AMBER_CANYON_CAMP_BANNER_SPECS = [
  { id: 'ac_banner_sw', name: '琥珀战旗·西南哨', x: 45.0, z: -56.5, yaw: 0.48, phase: 0.0, freq: 1.85, amp: 1.0 },
  { id: 'ac_banner_se', name: '琥珀战旗·南门东', x: 60.5, z: -52.5, yaw: -0.38, phase: 1.32, freq: 2.04, amp: 0.92 },
  { id: 'ac_banner_e', name: '琥珀战旗·风车东崖', x: 74.5, z: -78.5, yaw: -1.15, phase: 2.68, freq: 1.72, amp: 1.08 },
  { id: 'ac_banner_nw', name: '琥珀战旗·西北望台', x: 41.0, z: -84.0, yaw: 1.12, phase: 4.05, freq: 1.94, amp: 0.96 },
  { id: 'ac_banner_n', name: '琥珀战旗·北口东翼', x: 59.5, z: -87.0, yaw: -2.42, phase: 5.36, freq: 2.12, amp: 1.04 },
] as const;

export const AMBER_CANYON_TAUREN_STATUE_SPECS = [
  {
    id: 'ac_tauren_statue_0',
    name: '执柱牛头人石雕',
    x: 63.5,
    z: -63.0,
    yaw: -2.15,
    pose: 'totem_guardian' as const,
    colliderRadius: 1.65,
  },
  {
    id: 'ac_tauren_statue_1',
    name: '战锤牛头人石雕',
    x: 42.5,
    z: -78.5,
    yaw: 1.05,
    pose: 'maul_sentinel' as const,
    colliderRadius: 1.65,
  },
] as const;

export const AMBER_CANYON_KODO_STATUE_SPECS = [
  {
    id: 'ac_kodo_statue_0',
    name: '行军科多兽石雕',
    x: 69.0,
    z: -84.0,
    yaw: -2.35,
    pose: 'striding' as const,
    colliderRadius: 2.15,
  },
  {
    id: 'ac_kodo_statue_1',
    name: '俯卧科多兽石雕',
    x: 38.0,
    z: -71.0,
    yaw: 1.45,
    pose: 'resting' as const,
    colliderRadius: 2.15,
  },
] as const;

/**
 * 构建扩建后的风车山顶平台帐篷营地（主探险帐篷 + 补给凉棚 + 绳索地钉 + 篝火三脚铁锅 + 长凳箱桶）
 * - 所有新增营地设施围绕平台边缘分布，保留中心 (58, 23, -72) 与主路通道完全通畅
 */
export function buildAmberCanyonCampTent(textures: AmberCanyonTextureBundle): THREE.Group {
  const group = new THREE.Group();
  group.name = 'ac_camp_tent';

  const tp = AMBER_CANYON_WINDMILL_PLATEAU.tentPosition;
  const cp = AMBER_CANYON_WINDMILL_PLATEAU.campfirePosition;
  const tentY = sampleAmberCanyonRenderedSurface(tp.x, tp.z);

  const canvasMat = new THREE.MeshStandardMaterial({
    color: '#FAF0DC',
    map: textures.canvasColor,
    roughness: 0.85,
    side: THREE.DoubleSide,
  });
  const trimCanvasMat = new THREE.MeshStandardMaterial({
    color: '#CE6242',
    roughness: 0.82,
    side: THREE.DoubleSide,
  });
  const woodMat = new THREE.MeshStandardMaterial({
    color: '#7A4D2A',
    map: textures.plankWoodColor,
    roughness: 0.88,
  });
  const stoneMat = new THREE.MeshStandardMaterial({
    color: '#9C8266',
    roughness: 0.92,
  });
  const ropeMat = new THREE.MeshStandardMaterial({
    color: '#C9A875',
    roughness: 0.94,
  });
  const ironMat = new THREE.MeshStandardMaterial({
    color: '#46413E',
    roughness: 0.45,
    metalness: 0.72,
  });

  // 1. 主人字形双坡帆布帐篷（含拉紧帐绳与地钉）
  const tentGroup = new THREE.Group();
  tentGroup.position.set(tp.x, tentY - 0.04, tp.z);
  tentGroup.rotation.y = 0.65;

  const shape = new THREE.Shape();
  shape.moveTo(-2.25, 0);
  shape.lineTo(0, 2.75);
  shape.lineTo(2.25, 0);
  shape.lineTo(1.9, 0);
  shape.lineTo(0, 2.38);
  shape.lineTo(-1.9, 0);
  shape.closePath();
  const bodyGeo = new THREE.ExtrudeGeometry(shape, { depth: 4.1, bevelEnabled: false });
  bodyGeo.translate(0, 0, -2.05);
  const bodyMesh = new THREE.Mesh(bodyGeo, canvasMat);
  bodyMesh.castShadow = true;
  bodyMesh.receiveShadow = true;

  const ridgeTrim = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.14, 4.35), trimCanvasMat);
  ridgeTrim.position.set(0, 2.74, 0);

  const leftFlap = new THREE.Mesh(new THREE.ConeGeometry(0.85, 2.35, 3), trimCanvasMat);
  leftFlap.position.set(-0.85, 1.12, 2.02);
  leftFlap.rotation.z = -0.35;
  const rightFlap = new THREE.Mesh(new THREE.ConeGeometry(0.85, 2.35, 3), trimCanvasMat);
  rightFlap.position.set(0.85, 1.12, 2.02);
  rightFlap.rotation.z = 0.35;

  const backWall = new THREE.Mesh(new THREE.CircleGeometry(2.05, 3), canvasMat);
  backWall.scale.set(1.12, 1.32, 1);
  backWall.rotation.z = Math.PI * 0.5;
  backWall.position.set(0, 0.9, -2.02);

  const rug = new THREE.Mesh(
    new THREE.BoxGeometry(3.2, 0.06, 5.2),
    new THREE.MeshStandardMaterial({ color: '#B4533C', roughness: 0.95 }),
  );
  rug.position.set(0, 0.03, 0.35);
  rug.receiveShadow = true;

  const poleParts: THREE.BufferGeometry[] = [];
  const ropeParts: THREE.BufferGeometry[] = [];
  const ridgePole = new THREE.CylinderGeometry(0.08, 0.08, 4.65, 6);
  ridgePole.rotateX(Math.PI * 0.5);
  ridgePole.translate(0, 2.66, 0);
  poleParts.push(ridgePole);
  for (const pz of [-2.12, 2.12]) {
    const upright = new THREE.CylinderGeometry(0.07, 0.09, 2.8, 6);
    upright.translate(0, 1.4, pz);
    poleParts.push(upright);
  }
  const crate = new THREE.BoxGeometry(0.95, 0.72, 0.78);
  crate.translate(2.55, 0.36, 1.4);
  poleParts.push(crate);
  const stool = new THREE.CylinderGeometry(0.36, 0.34, 0.48, 8);
  stool.translate(1.85, 0.24, 2.65);
  poleParts.push(stool);

  // 4 根斜拉帐篷地钉 + 张紧缆绳
  for (const sx of [-1, 1]) {
    for (const sz of [-1.75, 1.75]) {
      const stakeX = sx * 2.75;
      const stake = new THREE.CylinderGeometry(0.045, 0.065, 0.58, 5);
      stake.rotateZ(sx * 0.22);
      stake.translate(stakeX, 0.22, sz);
      poleParts.push(stake);

      pushAnchoredBeam(ropeParts, sx * 1.48, 1.05, sz, stakeX, 0.32, sz, 0.035, 0.035);
    }
  }
  const woodProps = new THREE.Mesh(safeMerge(poleParts), woodMat);
  woodProps.castShadow = true;
  woodProps.receiveShadow = true;
  const ropeMesh = new THREE.Mesh(safeMerge(ropeParts), ropeMat);

  tentGroup.add(bodyMesh, ridgeTrim, leftFlap, rightFlap, backWall, rug, woodProps, ropeMesh);

  // 2. 第二座开敞式风车补给凉棚（东侧扩建区，与主帐篷错落呼应，零堵路）
  const t2 = AMBER_CANYON_SECOND_TENT_SPEC;
  const t2Y = sampleAmberCanyonRenderedSurface(t2.x, t2.z);
  const awningGroup = new THREE.Group();
  awningGroup.name = t2.id;
  awningGroup.position.set(t2.x, t2Y - 0.04, t2.z);
  awningGroup.rotation.y = t2.yaw;

  const awningCanvasGeo = new THREE.PlaneGeometry(4.2, 3.6, 6, 4);
  awningCanvasGeo.rotateX(-Math.PI * 0.5);
  const awPos = awningCanvasGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < awPos.count; i += 1) {
    const ax = awPos.getX(i);
    const az = awPos.getZ(i);
    const sag = -0.18 * (1.0 - (ax / 2.1) * (ax / 2.1));
    const slopeY = 2.48 - az * 0.12 + sag;
    awPos.setY(i, slopeY);
  }
  awningCanvasGeo.computeVertexNormals();
  const awningCanopy = new THREE.Mesh(awningCanvasGeo, canvasMat);
  awningCanopy.castShadow = true;
  awningCanopy.receiveShadow = true;

  const awningBand = new THREE.Mesh(new THREE.BoxGeometry(4.24, 0.1, 0.45), trimCanvasMat);
  awningBand.position.set(0, 2.26, 1.58);

  const awFrameParts: THREE.BufferGeometry[] = [];
  const awRopeParts: THREE.BufferGeometry[] = [];
  for (const px of [-1.92, 1.92]) {
    for (const pz of [-1.62, 1.62]) {
      const hPole = pz < 0 ? 2.68 : 2.28;
      const pole = new THREE.CylinderGeometry(0.07, 0.085, hPole, 6);
      pole.translate(px, hPole * 0.5, pz);
      awFrameParts.push(pole);

      const stX = px + Math.sign(px) * 0.85;
      const stZ = pz + Math.sign(pz) * 0.75;
      const stake = new THREE.CylinderGeometry(0.04, 0.06, 0.5, 5);
      stake.translate(stX, 0.2, stZ);
      awFrameParts.push(stake);
      pushAnchoredBeam(awRopeParts, px, hPole - 0.1, pz, stX, 0.28, stZ, 0.032, 0.032);
    }
  }
  // 凉棚内补给桌与木架
  const tableTop = new THREE.BoxGeometry(2.1, 0.1, 1.0);
  tableTop.translate(0, 0.88, -0.3);
  awFrameParts.push(tableTop);
  for (const lx of [-0.88, 0.88]) {
    for (const lz of [-0.68, 0.08]) {
      const leg = new THREE.BoxGeometry(0.12, 0.88, 0.12);
      leg.translate(lx, 0.44, lz);
      awFrameParts.push(leg);
    }
  }
  const awWoodMesh = new THREE.Mesh(safeMerge(awFrameParts), woodMat);
  awWoodMesh.castShadow = true;
  const awRopeMesh = new THREE.Mesh(safeMerge(awRopeParts), ropeMat);
  awningGroup.add(awningCanopy, awningBand, awWoodMesh, awRopeMesh);

  // 3. 营地补给木箱与铁箍水桶堆（置于凉棚西南侧空白平地）
  const cs = AMBER_CANYON_CAMP_CRATES_SPEC;
  const csY = sampleAmberCanyonRenderedSurface(cs.x, cs.z);
  const cratesGroup = new THREE.Group();
  cratesGroup.name = cs.id;
  cratesGroup.position.set(cs.x, csY, cs.z);
  const crateParts: THREE.BufferGeometry[] = [];
  const bandParts: THREE.BufferGeometry[] = [];
  const c1 = new THREE.BoxGeometry(0.92, 0.78, 0.92);
  c1.rotateY(0.24);
  c1.translate(-0.35, 0.39, 0.15);
  crateParts.push(c1);
  const c2 = new THREE.BoxGeometry(0.68, 0.62, 0.72);
  c2.rotateY(-0.38);
  c2.translate(-0.28, 1.09, 0.12);
  crateParts.push(c2);
  const barrel = new THREE.CylinderGeometry(0.38, 0.34, 0.95, 10);
  barrel.translate(0.55, 0.475, -0.2);
  crateParts.push(barrel);
  for (const by of [0.22, 0.74]) {
    const hoop = new THREE.TorusGeometry(0.38, 0.025, 5, 14);
    hoop.rotateX(Math.PI * 0.5);
    hoop.translate(0.55, by, -0.2);
    bandParts.push(hoop);
  }
  const crateMesh = new THREE.Mesh(safeMerge(crateParts), woodMat);
  crateMesh.castShadow = true;
  crateMesh.receiveShadow = true;
  const bandMesh = new THREE.Mesh(safeMerge(bandParts), ironMat);
  cratesGroup.add(crateMesh, bandMesh);

  // 4. 营地篝火石环、铁架吊锅与两张原木休息长凳
  const fireY = sampleAmberCanyonRenderedSurface(cp.x, cp.z);
  const fireGroup = new THREE.Group();
  fireGroup.position.set(cp.x, fireY, cp.z);
  const ringParts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 8; i += 1) {
    const a = (i / 8) * Math.PI * 2;
    const s = new THREE.DodecahedronGeometry(0.28, 0);
    s.scale(1.15, 0.72, 0.95);
    s.translate(Math.cos(a) * 0.85, 0.14, Math.sin(a) * 0.85);
    ringParts.push(s);
  }
  const stoneRing = new THREE.Mesh(safeMerge(ringParts), stoneMat);
  stoneRing.receiveShadow = true;
  const logA = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 1.15, 6), woodMat);
  logA.rotation.z = Math.PI * 0.42;
  logA.position.y = 0.2;
  const logB = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 1.15, 6), woodMat);
  logB.rotation.set(0.2, Math.PI * 0.5, Math.PI * 0.42);
  logB.position.y = 0.22;
  const ember = new THREE.Mesh(
    new THREE.ConeGeometry(0.32, 0.65, 6),
    new THREE.MeshStandardMaterial({
      color: '#FFB347',
      emissive: '#EA580C',
      emissiveIntensity: 0.9,
      roughness: 0.4,
    }),
  );
  ember.position.y = 0.42;

  const ironCampParts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 3; i += 1) {
    const a = (i / 3) * Math.PI * 2 + 0.3;
    pushAnchoredBeam(ironCampParts, Math.cos(a) * 0.95, 0.0, Math.sin(a) * 0.95, 0, 1.85, 0, 0.055, 0.055);
  }
  const kettle = new THREE.SphereGeometry(0.28, 10, 8);
  kettle.scale(1.1, 0.88, 1.1);
  kettle.translate(0, 1.12, 0);
  ironCampParts.push(kettle);
  const tripodKettle = new THREE.Mesh(safeMerge(ironCampParts), ironMat);
  tripodKettle.castShadow = true;

  // 篝火旁长凳（供歇脚观赏风车）
  const benchParts: THREE.BufferGeometry[] = [];
  const benchGeo = new THREE.CylinderGeometry(0.22, 0.22, 1.9, 8);
  benchGeo.rotateZ(Math.PI * 0.5);
  benchGeo.rotateY(0.55);
  benchGeo.translate(-1.35, 0.28, 1.55);
  benchParts.push(benchGeo);
  const benchMesh = new THREE.Mesh(safeMerge(benchParts), woodMat);
  benchMesh.castShadow = true;

  fireGroup.add(stoneRing, logA, logB, ember, tripodKettle, benchMesh);
  group.add(tentGroup, awningGroup, cratesGroup, fireGroup);
  return group;
}

/**
 * 构建风车营地 5 面动态战旗（低成本 InstancedMesh + GPU onBeforeCompile 错相飘动着色器，仅 3 Draw Calls）
 */
export function buildAmberCanyonCampBanners(textures: AmberCanyonTextureBundle): {
  group: THREE.Group;
  clothInstancedMesh: THREE.InstancedMesh;
  uniforms: { uTime: { value: number } };
  update(elapsedSec: number): void;
  dispose(): void;
} {
  const group = new THREE.Group();
  group.name = 'ac_camp_banners';

  const stonePoleParts: THREE.BufferGeometry[] = [];
  const ironAccParts: THREE.BufferGeometry[] = [];

  for (const b of AMBER_CANYON_CAMP_BANNER_SPECS) {
    const gy = sampleAmberCanyonRenderedSurface(b.x, b.z);
    const rot = b.yaw;

    // 1. 阶梯形八角石墩底座（深嵌入地表 0.25m）
    const plinth = new THREE.CylinderGeometry(0.42, 0.58, 0.72, 8);
    plinth.translate(b.x, gy + 0.16, b.z);
    stonePoleParts.push(plinth);

    // 2. 粗壮风木旗杆 + 水平悬挑挑臂（沿 rot 方向指向营地内侧）
    const poleH = 6.2;
    const pole = new THREE.CylinderGeometry(0.085, 0.13, poleH, 8);
    pole.translate(b.x, gy + poleH * 0.5 + 0.18, b.z);
    stonePoleParts.push(pole);

    const armLen = 1.48;
    const arm = new THREE.CylinderGeometry(0.055, 0.065, armLen, 6);
    arm.rotateZ(Math.PI * 0.5);
    arm.rotateY(rot);
    arm.translate(
      b.x + Math.cos(rot) * (armLen * 0.5),
      gy + poleH - 0.12,
      b.z - Math.sin(rot) * (armLen * 0.5),
    );
    stonePoleParts.push(arm);

    // 3. 旗杆矛头尖顶 + 挑臂金属加固箍环
    const spear = new THREE.ConeGeometry(0.14, 0.48, 4);
    spear.rotateY(rot + Math.PI * 0.25);
    spear.translate(b.x, gy + poleH + 0.42, b.z);
    ironAccParts.push(spear);

    const bracket = new THREE.BoxGeometry(0.26, 0.26, 0.26);
    bracket.rotateY(rot);
    bracket.translate(b.x, gy + poleH - 0.12, b.z);
    ironAccParts.push(bracket);
  }

  const poleMat = new THREE.MeshStandardMaterial({
    color: '#9C6D3F',
    map: textures.plankWoodColor,
    roughness: 0.86,
  });
  const ironMat = new THREE.MeshStandardMaterial({
    color: '#4F4843',
    roughness: 0.4,
    metalness: 0.78,
  });

  const poleMesh = new THREE.Mesh(safeMerge(stonePoleParts), poleMat);
  poleMesh.castShadow = true;
  poleMesh.receiveShadow = true;

  const ironMesh = new THREE.Mesh(safeMerge(ironAccParts), ironMat);
  ironMesh.castShadow = true;

  // 4. 细分燕尾战旗布面几何体 + GPU InstancedBufferAttribute 相位/频幅风摆
  const bannerGeo = new THREE.PlaneGeometry(1.18, 2.75, 8, 16);
  // 将布片原点设于顶部挑臂挂点处，便于垂挂并自上而下摆动
  bannerGeo.translate(0.76, -1.38, 0);
  // 裁剪成燕尾双尖造型
  const posAttr = bannerGeo.attributes.position as THREE.BufferAttribute;
  const uvAttr = bannerGeo.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < posAttr.count; i += 1) {
    const u = uvAttr.getX(i); // 0..1 沿横幅宽
    const v = uvAttr.getY(i); // 1(顶) -> 0(底)
    const notch = (1.0 - v) > 0.72 ? (1.0 - Math.abs(u - 0.5) * 2.0) * 0.48 : 0.0;
    const taper = 1.0 - (1.0 - v) * 0.16;
    const px = 0.76 + (posAttr.getX(i) - 0.76) * taper;
    const py = posAttr.getY(i) + notch;
    posAttr.setXY(i, px, py);
  }
  bannerGeo.computeVertexNormals();

  const count = AMBER_CANYON_CAMP_BANNER_SPECS.length;
  const phaseArr = new Float32Array(count);
  const freqArr = new Float32Array(count);
  const ampArr = new Float32Array(count);
  AMBER_CANYON_CAMP_BANNER_SPECS.forEach((b, idx) => {
    phaseArr[idx] = b.phase;
    freqArr[idx] = b.freq;
    ampArr[idx] = b.amp;
  });
  bannerGeo.setAttribute('aBannerPhase', new THREE.InstancedBufferAttribute(phaseArr, 1));
  bannerGeo.setAttribute('aBannerFreq', new THREE.InstancedBufferAttribute(freqArr, 1));
  bannerGeo.setAttribute('aBannerAmp', new THREE.InstancedBufferAttribute(ampArr, 1));

  const uniforms = { uTime: { value: 0 } };
  const bannerMat = new THREE.MeshStandardMaterial({
    color: '#FFFFFF',
    map: textures.canvasColor,
    roughness: 0.78,
    side: THREE.DoubleSide,
  });
  bannerMat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = uniforms.uTime;
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        /* glsl */ `
        #include <common>
        attribute float aBannerPhase;
        attribute float aBannerFreq;
        attribute float aBannerAmp;
        uniform float uTime;
        `,
      )
      .replace(
        '#include <begin_vertex>',
        /* glsl */ `
        #include <begin_vertex>
        float hang = clamp(1.0 - uv.y, 0.0, 1.0);
        float swayWeight = pow(hang, 1.35);
        float waveA = sin(uTime * aBannerFreq + aBannerPhase + hang * 4.2 + uv.x * 2.1);
        float waveB = cos(uTime * (aBannerFreq * 1.65) - aBannerPhase * 0.7 + hang * 6.8);
        transformed.z += (waveA * 0.24 + waveB * 0.09) * swayWeight * aBannerAmp;
        transformed.x += sin(uTime * (aBannerFreq * 0.85) + aBannerPhase + hang * 2.5) * 0.06 * swayWeight * aBannerAmp;
        `,
      );
  };
  bannerMat.customProgramCacheKey = () => 'amber_canyon_camp_banner_wind_v1';

  const clothInstancedMesh = new THREE.InstancedMesh(bannerGeo, bannerMat, count);
  clothInstancedMesh.name = 'ac_camp_banners_cloth';
  clothInstancedMesh.castShadow = true;
  clothInstancedMesh.receiveShadow = true;
  // 防止动画微幅摆动边缘裁剪
  clothInstancedMesh.frustumCulled = false;

  const dummy = new THREE.Object3D();
  const cTmp = new THREE.Color();
  const bannerPalette = ['#D97706', '#C2410C', '#B45309', '#E08E26', '#9A3412'];
  AMBER_CANYON_CAMP_BANNER_SPECS.forEach((b, idx) => {
    const gy = sampleAmberCanyonRenderedSurface(b.x, b.z);
    dummy.position.set(b.x, gy + 6.2 - 0.14, b.z);
    dummy.rotation.set(0, b.yaw, 0);
    dummy.scale.setScalar(1);
    dummy.updateMatrix();
    clothInstancedMesh.setMatrixAt(idx, dummy.matrix);
    clothInstancedMesh.setColorAt(idx, cTmp.set(bannerPalette[idx % bannerPalette.length]));
  });
  clothInstancedMesh.instanceMatrix.needsUpdate = true;
  if (clothInstancedMesh.instanceColor) clothInstancedMesh.instanceColor.needsUpdate = true;
  clothInstancedMesh.computeBoundingSphere();

  group.add(poleMesh, ironMesh, clothInstancedMesh);

  return {
    group,
    clothInstancedMesh,
    uniforms,
    update(elapsedSec: number) {
      uniforms.uTime.value = elapsedSec;
    },
    dispose() {
      poleMesh.geometry.dispose();
      poleMat.dispose();
      ironMesh.geometry.dispose();
      ironMat.dispose();
      bannerGeo.dispose();
      bannerMat.dispose();
    },
  };
}

function addSculptedWeatheredPart(
  parts: THREE.BufferGeometry[],
  geo: THREE.BufferGeometry,
  colorHex: string,
  crackSeed: number,
  weatherAmp = 0.045,
) {
  const g = geo.index ? geo.toNonIndexed() : geo.clone();
  const pos = g.attributes.position as THREE.BufferAttribute;
  const baseCol = new THREE.Color(colorHex);
  const darkCrack = new THREE.Color('#7B5838');
  const sunBleach = new THREE.Color('#EAD5AE');
  const colors = new Float32Array(pos.count * 3);
  const cTmp = new THREE.Color();

  for (let i = 0; i < pos.count; i += 1) {
    const vx = pos.getX(i);
    const vy = pos.getY(i);
    const vz = pos.getZ(i);
    const chisel =
      Math.sin(vx * 5.2 + vy * 7.8 + crackSeed) *
      Math.cos(vz * 5.7 - vy * 4.3 + crackSeed * 0.7);
    const dScale = 1.0 + chisel * weatherAmp;
    pos.setXYZ(i, vx * dScale, vy, vz * dScale);

    cTmp.copy(baseCol);
    if (chisel < -0.35) {
      cTmp.lerp(darkCrack, Math.min(0.65, (-chisel - 0.35) * 0.9));
    } else if (chisel > 0.35) {
      cTmp.lerp(sunBleach, Math.min(0.35, (chisel - 0.35) * 0.5));
    }
    colors[i * 3] = cTmp.r;
    colors[i * 3 + 1] = cTmp.g;
    colors[i * 3 + 2] = cTmp.b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  g.computeVertexNormals();
  parts.push(g);
  geo.dispose();
}

/**
 * 构建风车营地古代文明遗迹石雕群（2 座牛头人石雕 + 2 座科多兽石雕，共 4 座复合古石雕）
 * - 每座均为独立姿态的多部件古代风化砂岩雕像，稳固安置于阶梯石座上，不阻挡主路
 */
export function buildAmberCanyonCivilizationStatues(textures: AmberCanyonTextureBundle): THREE.Group {
  const group = new THREE.Group();
  group.name = 'ac_camp_statues';

  const weatheredStoneMat = new THREE.MeshStandardMaterial({
    color: '#FFFFFF',
    vertexColors: true,
    map: textures.bridgeStoneColor,
    bumpMap: textures.cliffStrataBump,
    bumpScale: 0.2,
    roughness: 0.9,
    metalness: 0.03,
  });

  // A. 2 座牛头人石雕
  AMBER_CANYON_TAUREN_STATUE_SPECS.forEach((spec, idx) => {
    const parts: THREE.BufferGeometry[] = [];
    const gy = sampleAmberCanyonRenderedSurface(spec.x, spec.z);
    const isTotem = spec.pose === 'totem_guardian';
    const seed = idx * 4.7 + 1.3;

    // 1. 两层阶梯古代石碑底座
    const plinthLow = new THREE.CylinderGeometry(1.52, 1.72, 0.52, 8);
    plinthLow.translate(0, 0.16, 0);
    addSculptedWeatheredPart(parts, plinthLow, '#A88259', seed, 0.03);

    const plinthTop = new THREE.BoxGeometry(2.15, 0.42, 1.95);
    plinthTop.translate(0, 0.62, 0);
    addSculptedWeatheredPart(parts, plinthTop, '#BA9266', seed + 0.5, 0.03);

    // 2. 粗壮双腿与兽蹄底座
    for (const side of [-1, 1]) {
      const leg = new THREE.CylinderGeometry(0.32, 0.4, 1.18, 7);
      leg.translate(side * 0.46, 1.38, isTotem ? 0 : side * 0.12);
      addSculptedWeatheredPart(parts, leg, '#C49B6B', seed + side, 0.04);

      const hoof = new THREE.BoxGeometry(0.54, 0.28, 0.64);
      hoof.translate(side * 0.48, 0.96, isTotem ? 0.08 : side * 0.12 + 0.08);
      addSculptedWeatheredPart(parts, hoof, '#9E7952', seed + side * 2, 0.035);
    }

    // 3. 古代围裙石甲腰带 + 宽阔倒梯形胸背躯干
    const waist = new THREE.CylinderGeometry(0.68, 0.78, 0.55, 8);
    waist.translate(0, 2.02, 0);
    addSculptedWeatheredPart(parts, waist, '#AC8357', seed + 1.1, 0.045);

    const torso = new THREE.CylinderGeometry(0.95, 0.66, 1.15, 8);
    torso.scale(1.18, 1.0, 0.78);
    torso.rotateY(isTotem ? 0.05 : -0.18);
    torso.translate(0, 2.75, 0.05);
    addSculptedWeatheredPart(parts, torso, '#CEAA7B', seed + 1.7, 0.05);

    // 4. 护肩石甲
    for (const side of [-1, 1]) {
      const pauldron = new THREE.DodecahedronGeometry(0.46, 0);
      pauldron.scale(1.15, 0.85, 1.0);
      pauldron.translate(side * 1.04, 3.16, 0.06);
      addSculptedWeatheredPart(parts, pauldron, '#B88D5E', seed + 2.1 + side, 0.05);
    }

    // 5. 牛头颅、宽吻鼻梁、眉脊与一对弧形牛角（TubeGeometry）
    const headYaw = isTotem ? 0.0 : 0.18;
    const headPitch = isTotem ? 0.04 : -0.12;
    const headCenter = new THREE.Vector3(0, 3.55, 0.22);

    const cranium = new THREE.DodecahedronGeometry(0.48, 0);
    cranium.scale(0.96, 1.02, 1.14);
    cranium.rotateX(headPitch);
    cranium.rotateY(headYaw);
    cranium.translate(headCenter.x, headCenter.y, headCenter.z);
    addSculptedWeatheredPart(parts, cranium, '#D6B283', seed + 2.8, 0.04);

    const snout = new THREE.BoxGeometry(0.56, 0.44, 0.58);
    snout.rotateX(0.28 + headPitch);
    snout.rotateY(headYaw);
    snout.translate(headCenter.x + Math.sin(headYaw) * 0.28, headCenter.y - 0.16, headCenter.z + 0.36);
    addSculptedWeatheredPart(parts, snout, '#C49D6E', seed + 3.1, 0.035);

    const noseRing = new THREE.TorusGeometry(0.14, 0.04, 6, 12);
    noseRing.rotateY(headYaw);
    noseRing.translate(headCenter.x + Math.sin(headYaw) * 0.48, headCenter.y - 0.34, headCenter.z + 0.64);
    addSculptedWeatheredPart(parts, noseRing, '#8C6944', seed + 3.3, 0.02);

    for (const side of [-1, 1]) {
      const hornCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(side * 0.38, headCenter.y + 0.18, headCenter.z - 0.02),
        new THREE.Vector3(side * 0.86, headCenter.y + 0.24, headCenter.z + 0.14),
        new THREE.Vector3(side * 0.96, headCenter.y + 0.54, headCenter.z + 0.42),
        new THREE.Vector3(side * 0.72, headCenter.y + 0.78, headCenter.z + 0.54),
      ]);
      const hornGeo = new THREE.TubeGeometry(hornCurve, 8, 0.11, 6, false);
      addSculptedWeatheredPart(parts, hornGeo, '#E3C99A', seed + 3.6 + side, 0.03);
    }

    // 6. 差异化姿态手臂与古代石器（Pose 0 执太阳图腾柱 / Pose 1 驻巨石战锤）
    if (isTotem) {
      const armR = new THREE.CylinderGeometry(0.22, 0.25, 1.05, 6);
      armR.rotateZ(-0.32);
      armR.rotateX(0.45);
      armR.translate(0.95, 2.58, 0.36);
      addSculptedWeatheredPart(parts, armR, '#C8A070', seed + 4.1, 0.04);

      const armL = new THREE.CylinderGeometry(0.22, 0.25, 0.98, 6);
      armL.rotateZ(0.22);
      armL.rotateX(0.18);
      armL.translate(-0.98, 2.5, 0.12);
      addSculptedWeatheredPart(parts, armL, '#C8A070', seed + 4.4, 0.04);

      // 图腾石柱立于右侧石台
      const totemPole = new THREE.CylinderGeometry(0.22, 0.26, 3.15, 7);
      totemPole.translate(0.95, 2.38, 0.62);
      addSculptedWeatheredPart(parts, totemPole, '#B3895B', seed + 4.8, 0.055);
      const totemCap = new THREE.OctahedronGeometry(0.38, 0);
      totemCap.scale(1.1, 0.75, 1.1);
      totemCap.translate(0.95, 4.05, 0.62);
      addSculptedWeatheredPart(parts, totemCap, '#DFBE88', seed + 5.1, 0.04);
      for (const wSide of [-1, 1]) {
        const wing = new THREE.BoxGeometry(0.56, 0.22, 0.14);
        wing.rotateZ(wSide * 0.26);
        wing.translate(0.95 + wSide * 0.48, 3.68, 0.62);
        addSculptedWeatheredPart(parts, wing, '#D2AF7C', seed + 5.3 + wSide, 0.04);
      }
    } else {
      const armR = new THREE.CylinderGeometry(0.22, 0.25, 1.05, 6);
      armR.rotateZ(-0.28);
      armR.rotateX(0.55);
      armR.translate(0.86, 2.55, 0.42);
      addSculptedWeatheredPart(parts, armR, '#C8A070', seed + 4.1, 0.04);

      const armL = new THREE.CylinderGeometry(0.22, 0.25, 1.05, 6);
      armL.rotateZ(0.52);
      armL.rotateX(0.65);
      armL.translate(-0.62, 2.66, 0.52);
      addSculptedWeatheredPart(parts, armL, '#C8A070', seed + 4.4, 0.04);

      // 双手前驻巨型石战锤
      const haft = new THREE.CylinderGeometry(0.11, 0.12, 2.05, 6);
      haft.translate(0.15, 1.82, 0.78);
      addSculptedWeatheredPart(parts, haft, '#9D774F', seed + 4.9, 0.03);
      const hammerHead = new THREE.BoxGeometry(0.88, 0.58, 0.56);
      hammerHead.translate(0.15, 1.05, 0.78);
      addSculptedWeatheredPart(parts, hammerHead, '#C9A474', seed + 5.2, 0.05);
    }

    const statueMesh = new THREE.Mesh(safeMerge(parts, true), weatheredStoneMat);
    statueMesh.name = spec.id;
    statueMesh.position.set(spec.x, gy - 0.12, spec.z);
    statueMesh.rotation.y = spec.yaw;
    statueMesh.castShadow = true;
    statueMesh.receiveShadow = true;
    group.add(statueMesh);
  });

  // B. 2 座科多兽石雕（明显重型四足拱背脊甲、巨角獠牙头颅与长尾）
  AMBER_CANYON_KODO_STATUE_SPECS.forEach((spec, idx) => {
    const parts: THREE.BufferGeometry[] = [];
    const gy = sampleAmberCanyonRenderedSurface(spec.x, spec.z);
    const isStriding = spec.pose === 'striding';
    const seed = idx * 6.3 + 9.1;
    const bodyDrop = isStriding ? 0 : -0.45;

    // 1. 椭圆阶梯古石台座
    const plinth = new THREE.CylinderGeometry(1.95, 2.2, 0.52, 10);
    plinth.scale(0.85, 1.0, 1.32);
    plinth.translate(0, 0.18, 0);
    addSculptedWeatheredPart(parts, plinth, '#A88259', seed, 0.03);

    // 2. 粗壮浑圆科多兽躯干 + 高耸背甲拱脊
    const barrel = new THREE.DodecahedronGeometry(1.18, 1);
    barrel.scale(0.92, 0.88, 1.48);
    barrel.translate(0, 1.62 + bodyDrop, -0.1);
    addSculptedWeatheredPart(parts, barrel, '#CCA777', seed + 0.8, 0.045);

    const hump = new THREE.DodecahedronGeometry(0.86, 0);
    hump.scale(0.82, 0.72, 1.15);
    hump.translate(0, 2.22 + bodyDrop, 0.35);
    addSculptedWeatheredPart(parts, hump, '#B78C5D', seed + 1.4, 0.05);

    // 5 块背脊甲骨板
    for (let s = 0; s < 5; s += 1) {
      const sz = 0.85 - s * 0.48;
      const plate = new THREE.BoxGeometry(0.96 - s * 0.1, 0.32, 0.38);
      plate.rotateX(-0.22);
      plate.translate(0, 2.66 + bodyDrop - s * 0.14, sz);
      addSculptedWeatheredPart(parts, plate, '#DFC08E', seed + 1.8 + s * 0.3, 0.04);
    }
    if (isStriding) {
      const saddle = new THREE.BoxGeometry(1.42, 0.32, 0.88);
      saddle.translate(0, 2.34, -0.22);
      addSculptedWeatheredPart(parts, saddle, '#A97E52', seed + 2.2, 0.045);
    }

    // 3. 颈盾护领、宽大兽首、鼻角与一对前弯石质獠牙
    const headY = isStriding ? 1.88 : 1.16;
    const headZ = isStriding ? 1.72 : 1.78;
    const headPitch = isStriding ? -0.08 : 0.16;

    const frill = new THREE.CylinderGeometry(0.82, 0.96, 0.42, 7);
    frill.rotateX(Math.PI * 0.42);
    frill.translate(0, headY + 0.06, headZ - 0.36);
    addSculptedWeatheredPart(parts, frill, '#AF8558', seed + 2.5, 0.045);

    const skull = new THREE.BoxGeometry(1.06, 0.82, 1.18);
    skull.rotateX(headPitch);
    skull.translate(0, headY, headZ);
    addSculptedWeatheredPart(parts, skull, '#D3AE7F', seed + 2.9, 0.04);

    const jaw = new THREE.BoxGeometry(0.9, 0.36, 0.92);
    jaw.rotateX(headPitch + 0.1);
    jaw.translate(0, headY - 0.42, headZ + 0.12);
    addSculptedWeatheredPart(parts, jaw, '#B89163', seed + 3.2, 0.035);

    const nasalHorn = new THREE.ConeGeometry(0.18, 0.62, 5);
    nasalHorn.rotateX(0.55 + headPitch);
    nasalHorn.translate(0, headY + 0.38, headZ + 0.45);
    addSculptedWeatheredPart(parts, nasalHorn, '#E6CE9E', seed + 3.5, 0.03);

    for (const side of [-1, 1]) {
      const tuskCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(side * 0.42, headY - 0.24, headZ + 0.32),
        new THREE.Vector3(side * 0.58, headY - 0.16, headZ + 0.78),
        new THREE.Vector3(side * 0.44, headY + 0.14, headZ + 0.96),
      ]);
      const tusk = new THREE.TubeGeometry(tuskCurve, 6, 0.095, 5, false);
      addSculptedWeatheredPart(parts, tusk, '#E7D1A4', seed + 3.9 + side, 0.025);
    }

    // 4. 四条象柱般石质巨腿
    const legPos: readonly [number, number, number][] = isStriding
      ? [
          [-0.78, 0.92, 0.98],
          [0.78, 0.92, 0.76],
          [-0.76, 0.88, -1.02],
          [0.76, 0.88, -1.24],
        ]
      : [
          [-0.86, 0.62, 0.88],
          [0.86, 0.62, 0.88],
          [-0.84, 0.62, -1.1],
          [0.84, 0.62, -1.1],
        ];
    for (let li = 0; li < legPos.length; li += 1) {
      const [lx, lz, zOff] = legPos[li];
      const legH = isStriding ? 1.15 : 0.65;
      const leg = new THREE.CylinderGeometry(0.32, 0.39, legH, 7);
      if (!isStriding) leg.rotateX(0.35);
      leg.translate(lx, 0.44 + legH * 0.45, zOff);
      addSculptedWeatheredPart(parts, leg, '#BE9667', seed + 4.2 + li, 0.04);

      const foot = new THREE.CylinderGeometry(0.36, 0.44, 0.24, 7);
      foot.translate(lx, 0.52, zOff + (isStriding ? 0 : 0.14));
      addSculptedWeatheredPart(parts, foot, '#9D774F', seed + 4.7 + li, 0.03);
      void lz;
    }

    // 5. 粗长石尾自然盘垂至台座后部
    const tailCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 1.45 + bodyDrop, -1.45),
      new THREE.Vector3(isStriding ? 0.22 : -0.45, 1.05 + bodyDrop * 0.5, -2.05),
      new THREE.Vector3(isStriding ? 0.48 : -0.82, 0.62, -2.32),
    ]);
    const tail = new THREE.TubeGeometry(tailCurve, 7, 0.24, 6, false);
    addSculptedWeatheredPart(parts, tail, '#C49B6B', seed + 5.5, 0.04);

    const statueMesh = new THREE.Mesh(safeMerge(parts, true), weatheredStoneMat);
    statueMesh.name = spec.id;
    statueMesh.position.set(spec.x, gy - 0.12, spec.z);
    statueMesh.rotation.y = spec.yaw;
    statueMesh.castShadow = true;
    statueMesh.receiveShadow = true;
    group.add(statueMesh);
  });

  return group;
}

/**
 * 构建峡谷起点木质迎风拱门（明确路线入口，不遮挡前方壮观峡谷视野）
 */
export function buildAmberCanyonStartGate(textures: AmberCanyonTextureBundle): THREE.Group {
  const group = new THREE.Group();
  group.name = 'ac_start_gate';
  const baseY = sampleAmberCanyonRenderedSurface(
    AMBER_CANYON_START_TERRACE.center.x,
    AMBER_CANYON_START_TERRACE.center.z - 8.5,
  );
  group.position.set(AMBER_CANYON_START_TERRACE.center.x + 6.5, baseY, AMBER_CANYON_START_TERRACE.center.z - 8.5);
  group.rotation.y = -0.68;

  const woodMat = new THREE.MeshStandardMaterial({
    color: '#7A4D2A',
    map: textures.plankWoodColor,
    roughness: 0.86,
  });
  const bannerMat = new THREE.MeshStandardMaterial({
    color: '#D97706',
    roughness: 0.78,
    side: THREE.DoubleSide,
  });

  const parts: THREE.BufferGeometry[] = [];
  for (const s of [-1, 1]) {
    const post = new THREE.BoxGeometry(0.42, 4.8, 0.42);
    post.translate(s * 3.2, 2.4, 0);
    parts.push(post);
  }
  const beam = new THREE.BoxGeometry(7.8, 0.44, 0.46);
  beam.translate(0, 4.55, 0);
  parts.push(beam);

  const frame = new THREE.Mesh(safeMerge(parts), woodMat);
  frame.castShadow = true;
  const pennant = new THREE.Mesh(new THREE.PlaneGeometry(0.85, 1.9), bannerMat);
  pennant.position.set(3.2, 3.45, 0.25);
  group.add(frame, pennant);
  return group;
}

export interface AmberCanyonBossTotemSpec {
  readonly id: string;
  readonly name: string;
  readonly x: number;
  readonly z: number;
  readonly height: number;
  readonly role: 'ritual' | 'gate';
}

export const AMBER_CANYON_BOSS_TOTEM_SPECS: readonly AmberCanyonBossTotemSpec[] = [
  { id: 'totem_s_w', name: '南西古坛图腾', x: -11.2, z: -100.6, height: 4.4, role: 'ritual' },
  { id: 'totem_s_c', name: '正南圣火图腾', x: 0.0, z: -97.6, height: 4.6, role: 'ritual' },
  { id: 'totem_gate_e_south', name: '东门迎柱·南', x: 11.1, z: -100.77, height: 5.4, role: 'gate' },
  { id: 'totem_gate_e_north', name: '东门迎柱·北', x: 22.19, z: -120.77, height: 5.4, role: 'gate' },
  { id: 'totem_n_e', name: '北东雪望图腾', x: 11.98, z: -139.17, height: 4.8, role: 'ritual' },
  { id: 'totem_n_w', name: '北西雪望图腾', x: -9.91, z: -140.31, height: 4.8, role: 'ritual' },
  { id: 'totem_gate_w_north', name: '西门迎柱·北', x: -17.96, z: -133.05, height: 5.2, role: 'gate' },
  { id: 'totem_gate_w_south', name: '西门迎柱·南', x: -19.95, z: -110.27, height: 5.2, role: 'gate' },
] as const;

export const AMBER_CANYON_END_CHECKPOINT_MARKER_XZ = {
  x: 15.5,
  z: -104.5,
} as const;

/**
 * 构建终点平地 40m 直径 BOSS 战场太阳星盘贴地石纹（仅地面镶嵌，零凸起碰撞体）
 */
export function buildAmberCanyonArenaInlayRing(): THREE.Mesh {
  const { center, radius } = AMBER_CANYON_BOSS_ARENA;
  const parts: THREE.BufferGeometry[] = [];

  const outerRing = new THREE.RingGeometry(radius - 0.85, radius + 0.25, 48);
  outerRing.rotateX(-Math.PI * 0.5);
  parts.push(outerRing);

  const midRing = new THREE.RingGeometry(radius * 0.48 - 0.34, radius * 0.48 + 0.22, 40);
  midRing.rotateX(-Math.PI * 0.5);
  parts.push(midRing);

  const sunCrest = new THREE.RingGeometry(radius * 0.16 - 0.24, radius * 0.16 + 0.18, 28);
  sunCrest.rotateX(-Math.PI * 0.5);
  parts.push(sunCrest);

  // 8 向日冕星盘辐射线 + 菱形刻纹（紧贴地表，绝不凸起遮挡视线或技能）
  const spokeInnerR = radius * 0.17;
  const spokeOuterR = radius - 0.85;
  const spokeLen = spokeOuterR - spokeInnerR;
  const spokeMidR = (spokeInnerR + spokeOuterR) * 0.5;
  for (let i = 0; i < 8; i += 1) {
    const ang = (i / 8) * Math.PI * 2;
    const spoke = new THREE.PlaneGeometry(0.42, spokeLen);
    spoke.rotateX(-Math.PI * 0.5);
    spoke.rotateY(ang);
    spoke.translate(Math.sin(ang) * spokeMidR, 0, Math.cos(ang) * spokeMidR);
    parts.push(spoke);

    const diamond = new THREE.CircleGeometry(0.75, 4);
    diamond.rotateX(-Math.PI * 0.5);
    diamond.rotateY(ang);
    diamond.translate(
      Math.sin(ang) * (radius * 0.72),
      0,
      Math.cos(ang) * (radius * 0.72),
    );
    parts.push(diamond);
  }

  const geo = safeMerge(parts);
  const mat = new THREE.MeshStandardMaterial({
    color: '#C78A47',
    roughness: 0.85,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'ac_boss_arena_ring';
  mesh.position.set(
    center.x,
    sampleAmberCanyonRenderedSurface(center.x, center.z) + 0.04,
    center.z,
  );
  mesh.receiveShadow = true;
  return mesh;
}

/**
 * 构建 BOSS 战场外缘 8 座仪式图腾与东/西入口迎柱（石体与琥珀晶冠分两批次合批，仅 2 Draw Calls）
 */
export function buildAmberCanyonBossTotems(textures: AmberCanyonTextureBundle): THREE.Group {
  const group = new THREE.Group();
  group.name = 'ac_boss_arena_totems';
  const stoneParts: THREE.BufferGeometry[] = [];
  const crystalParts: THREE.BufferGeometry[] = [];

  for (const spec of AMBER_CANYON_BOSS_TOTEM_SPECS) {
    const gy = sampleAmberCanyonRenderedSurface(spec.x, spec.z);
    const yawToCenter = Math.atan2(
      AMBER_CANYON_BOSS_ARENA.center.x - spec.x,
      AMBER_CANYON_BOSS_ARENA.center.z - spec.z,
    );
    const isGate = spec.role === 'gate';
    const crystalH = isGate ? 0.92 : 0.78;
    const shaftTopY = spec.height - crystalH - 0.16;

    const place = (g: THREE.BufferGeometry, lx: number, ly: number, lz: number) => {
      g.translate(lx, ly, lz);
      g.rotateY(yawToCenter);
      g.translate(spec.x, gy, spec.z);
      return g;
    };

    // 阶梯砂岩基座（下探 0.25m 扎入地面）
    stoneParts.push(place(new THREE.BoxGeometry(1.95, 0.75, 1.95), 0, 0.125, 0));
    stoneParts.push(place(new THREE.BoxGeometry(1.42, 0.45, 1.42), 0, 0.725, 0));

    // 楔形棱柱主身
    const shaftH = shaftTopY - 0.92;
    const shaft = new THREE.CylinderGeometry(
      isGate ? 0.46 : 0.4,
      isGate ? 0.64 : 0.56,
      shaftH,
      4,
    );
    shaft.rotateY(Math.PI * 0.25);
    stoneParts.push(place(shaft, 0, 0.92 + shaftH * 0.5, 0));

    // 峡谷牛头角徽翼饰 + 顶座托盘
    for (const side of [-1, 1]) {
      const horn = new THREE.BoxGeometry(0.62, 0.26, 0.28);
      horn.rotateZ(side * 0.34);
      stoneParts.push(place(horn, side * 0.64, shaftTopY - 0.42, 0));
    }
    stoneParts.push(place(new THREE.BoxGeometry(1.16, 0.24, 1.16), 0, shaftTopY + 0.08, 0));

    // 顶部微发光琥珀晶冠（最高处精确落在 gy + spec.height）
    const crystal = new THREE.OctahedronGeometry(isGate ? 0.38 : 0.33, 0);
    crystal.scale(0.88, (crystalH * 0.5) / (isGate ? 0.38 : 0.33), 0.88);
    crystalParts.push(place(crystal, 0, spec.height - crystalH * 0.5, 0));
  }

  const stoneMesh = new THREE.Mesh(
    safeMerge(stoneParts),
    new THREE.MeshStandardMaterial({
      color: '#DEC08E',
      map: textures.bridgeStoneColor,
      roughness: 0.85,
    }),
  );
  stoneMesh.name = 'ac_boss_totems_stone';
  stoneMesh.castShadow = true;
  stoneMesh.receiveShadow = true;

  const crystalMesh = new THREE.Mesh(
    safeMerge(crystalParts),
    new THREE.MeshStandardMaterial({
      color: '#FFB74D',
      emissive: '#D97706',
      emissiveIntensity: 0.58,
      roughness: 0.28,
      metalness: 0.12,
    }),
  );
  crystalMesh.name = 'ac_boss_totems_crystals';

  group.add(stoneMesh, crystalMesh);
  return group;
}

/**
 * 构建第 05 区域（雪镜冰原）传送石门预留台座（无传送触发逻辑）
 */
export function buildAmberCanyonPortalArch(textures: AmberCanyonTextureBundle): {
  group: THREE.Group;
  update(elapsedSec: number): void;
  dispose(): void;
} {
  const group = new THREE.Group();
  group.name = AMBER_CANYON_PORTAL_SPEC.id;
  const { position, innerHalfWidth, archHeight } = AMBER_CANYON_PORTAL_SPEC;
  const groundY = sampleAmberCanyonRenderedSurface(position.x, position.z);
  group.position.set(position.x, groundY, position.z);

  const yaw = Math.atan2(
    AMBER_CANYON_BOSS_ARENA.center.x - position.x,
    AMBER_CANYON_BOSS_ARENA.center.z - position.z,
  );
  group.rotation.y = yaw;

  const stoneParts: THREE.BufferGeometry[] = [];
  for (const side of [-1, 1]) {
    const col = new THREE.BoxGeometry(1.35, archHeight - 1.0, 1.35);
    col.translate(side * (innerHalfWidth + 0.65), (archHeight - 1.0) * 0.5, 0);
    stoneParts.push(col);
    const plinth = new THREE.BoxGeometry(1.85, 0.85, 1.85);
    plinth.translate(side * (innerHalfWidth + 0.65), 0.42, 0);
    stoneParts.push(plinth);
  }
  const lintel = new THREE.BoxGeometry((innerHalfWidth + 1.45) * 2, 1.2, 1.6);
  lintel.translate(0, archHeight - 0.5, 0);
  stoneParts.push(lintel);

  const frameMesh = new THREE.Mesh(
    safeMerge(stoneParts),
    new THREE.MeshStandardMaterial({
      color: '#DEC9AD',
      map: textures.bridgeStoneColor,
      roughness: 0.78,
    }),
  );
  frameMesh.castShadow = true;
  frameMesh.receiveShadow = true;

  // 冰蓝色微光传送预览膜（呼应后方雪镜冰原远景）
  const veilGeo = new THREE.PlaneGeometry(innerHalfWidth * 2, archHeight - 1.2);
  const veilUniforms = { uTime: { value: 0 } };
  const veilMat = new THREE.ShaderMaterial({
    uniforms: veilUniforms,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      varying vec2 vUv;
      void main() {
        float dist = length((vUv - vec2(0.5)) * vec2(1.0, 0.88));
        float swirl = 0.5 + 0.5 * sin(dist * 12.0 - uTime * 1.4 + vUv.y * 5.0);
        vec3 col = mix(vec3(0.45, 0.80, 0.98), vec3(0.92, 0.97, 1.0), swirl);
        float alpha = (1.0 - smoothstep(0.32, 0.56, dist)) * (0.28 + 0.14 * swirl);
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });
  const veil = new THREE.Mesh(veilGeo, veilMat);
  veil.position.y = (archHeight - 1.2) * 0.5;
  veil.renderOrder = 3;

  group.add(frameMesh, veil);
  return {
    group,
    update(elapsedSec: number) {
      veilUniforms.uTime.value = elapsedSec;
    },
    dispose() {
      frameMesh.geometry.dispose();
      (frameMesh.material as THREE.Material).dispose();
      veilGeo.dispose();
      veilMat.dispose();
    },
  };
}

/**
 * 构建 4 处检查点砂岩引路石灯
 */
export function buildAmberCanyonCheckpointMarkers(textures: AmberCanyonTextureBundle): THREE.Group {
  const group = new THREE.Group();
  group.name = 'ac_checkpoint_markers';
  const stoneParts: THREE.BufferGeometry[] = [];
  const glowParts: THREE.BufferGeometry[] = [];

  for (const cp of AMBER_CANYON_CHECKPOINT_SPECS) {
    const mx =
      cp.id === 'cp_ac_start'
        ? cp.x - 6.0
        : cp.id === 'cp_ac_end_plateau'
          ? AMBER_CANYON_END_CHECKPOINT_MARKER_XZ.x
          : cp.x + 5.2;
    const mz =
      cp.id === 'cp_ac_end_plateau'
        ? AMBER_CANYON_END_CHECKPOINT_MARKER_XZ.z
        : cp.z - 2.0;
    const my = sampleAmberCanyonRenderedSurface(mx, mz);

    const post = new THREE.BoxGeometry(0.68, 2.2, 0.68);
    post.translate(mx, my + 1.1, mz);
    stoneParts.push(post);
    const cap = new THREE.ConeGeometry(0.66, 0.65, 4);
    cap.rotateY(Math.PI * 0.25);
    cap.translate(mx, my + 2.85, mz);
    stoneParts.push(cap);
    const lamp = new THREE.OctahedronGeometry(0.3, 0);
    lamp.translate(mx, my + 2.38, mz);
    glowParts.push(lamp);
  }

  const stoneMesh = new THREE.Mesh(
    safeMerge(stoneParts),
    new THREE.MeshStandardMaterial({
      color: '#DEC08E',
      map: textures.bridgeStoneColor,
      roughness: 0.85,
    }),
  );
  stoneMesh.castShadow = true;
  const glowMesh = new THREE.Mesh(
    safeMerge(glowParts),
    new THREE.MeshStandardMaterial({
      color: '#FFE599',
      emissive: '#F59E0B',
      emissiveIntensity: 0.9,
      roughness: 0.3,
    }),
  );

  group.add(stoneMesh, glowMesh);
  return group;
}

/**
 * 砂岩块、极稀疏枯草、粉红色小花与低矮耐旱灌木程序化几何
 */
export function createAmberBoulderGeo(): THREE.BufferGeometry {
  const geo = new THREE.DodecahedronGeometry(1.0, 0);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i += 1) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    // 压扁成层叠砂岩自然断面
    pos.setXYZ(i, x * 1.15, y * 0.68, z * 1.02);
  }
  geo.computeVertexNormals();
  return geo;
}

export function createAmberDryGrassGeo(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 4; i += 1) {
    const a = (i / 4) * Math.PI * 2 + 0.3;
    const blade = new THREE.ConeGeometry(0.08, 0.56 + (i % 2) * 0.18, 4);
    blade.rotateZ(0.28);
    blade.rotateY(a);
    blade.translate(Math.cos(a) * 0.1, 0.25, Math.sin(a) * 0.1);
    parts.push(blade);
  }
  return safeMerge(parts);
}

export function createAmberPinkFlowerGeo(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 3; i += 1) {
    const a = (i / 3) * Math.PI * 2;
    const ox = Math.cos(a) * 0.18;
    const oz = Math.sin(a) * 0.18;
    const stem = new THREE.CylinderGeometry(0.025, 0.03, 0.34, 4);
    stem.translate(ox, 0.17, oz);
    const bloom = new THREE.OctahedronGeometry(0.14, 0);
    bloom.scale(1.2, 0.65, 1.2);
    bloom.translate(ox, 0.36, oz);
    parts.push(stem, bloom);
  }
  return safeMerge(parts);
}

export function createAmberAridShrubGeo(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 4; i += 1) {
    const a = (i / 4) * Math.PI * 2;
    const lobe = new THREE.DodecahedronGeometry(0.32, 0);
    lobe.scale(1.2, 0.62, 1.0);
    lobe.translate(Math.cos(a) * 0.22, 0.18, Math.sin(a) * 0.22);
    parts.push(lobe);
  }
  return safeMerge(parts);
}

export interface AmberCanyonWindZoneSpec {
  readonly id: string;
  readonly minX: number;
  readonly maxX: number;
  readonly minZ: number;
  readonly maxZ: number;
  readonly ultraCount: number;
}

export const AMBER_CANYON_WIND_ZONES: readonly AmberCanyonWindZoneSpec[] = [
  { id: 'zone_foothill', minX: -52, maxX: 52, minZ: 170, maxZ: 242, ultraCount: 56 },
  { id: 'zone_south_canyon', minX: -58, maxX: 58, minZ: 95, maxZ: 170, ultraCount: 50 },
  { id: 'zone_mid_catwalks', minX: -95, maxX: 105, minZ: -25, maxZ: 95, ultraCount: 73 },
  { id: 'zone_bridge_windmill', minX: -65, maxX: 85, minZ: -95, maxZ: -25, ultraCount: 56 },
  { id: 'zone_boss_north', minX: -55, maxX: 55, minZ: -148, maxZ: -95, ultraCount: 45 },
] as const;

export const AMBER_CANYON_WIND_MOTE_COUNTS_BY_TIER = {
  low: 48,
  medium: 110,
  high: 190,
  ultra: 280,
} as const;

/**
 * 随峡谷暖风轻轻飘动的琥珀金尘微粒（五风域全覆盖、单 Draw Call GPU 驱动）
 */
export function buildAmberWindMotes(initialPreset: QualityPreset) {
  const maxCount = AMBER_CANYON_WIND_MOTE_COUNTS_BY_TIER.ultra;
  let state = 40499;
  const rng = () => {
    state = (1664525 * state + 1013904223) >>> 0;
    return state / 0xffffffff;
  };

  // 按五风域配额（56 + 50 + 73 + 56 + 45 = 280）比例交错排布，保证 Low/Medium/High 的 drawRange 均同步覆盖五域
  const assignedZones: number[] = [];
  const remaining = AMBER_CANYON_WIND_ZONES.map((z) => z.ultraCount);
  const accum = AMBER_CANYON_WIND_ZONES.map(() => 0);
  for (let i = 0; i < maxCount; i += 1) {
    let bestIdx = 0;
    let bestScore = -Infinity;
    for (let z = 0; z < AMBER_CANYON_WIND_ZONES.length; z += 1) {
      if (remaining[z] <= 0) continue;
      accum[z] += AMBER_CANYON_WIND_ZONES[z].ultraCount / maxCount;
      if (accum[z] > bestScore) {
        bestScore = accum[z];
        bestIdx = z;
      }
    }
    accum[bestIdx] -= 1;
    remaining[bestIdx] -= 1;
    assignedZones.push(bestIdx);
  }

  const positions = new Float32Array(maxCount * 3);
  const zoneBounds = new Float32Array(maxCount * 4);
  const phaseSeed = new Float32Array(maxCount * 3);

  for (let i = 0; i < maxCount; i += 1) {
    const zone = AMBER_CANYON_WIND_ZONES[assignedZones[i]];
    const margin = 1.5;
    const x = zone.minX + margin + rng() * Math.max(2, zone.maxX - zone.minX - margin * 2);
    const z = zone.minZ + margin + rng() * Math.max(2, zone.maxZ - zone.minZ - margin * 2);
    const baseY = sampleAmberCanyonRenderedSurface(x, z) + 0.9 + rng() * 14.0;

    positions[i * 3] = x;
    positions[i * 3 + 1] = baseY;
    positions[i * 3 + 2] = z;

    zoneBounds[i * 4] = zone.minX;
    zoneBounds[i * 4 + 1] = zone.maxX;
    zoneBounds[i * 4 + 2] = zone.minZ;
    zoneBounds[i * 4 + 3] = zone.maxZ;

    phaseSeed[i * 3] = rng() * Math.PI * 2;
    phaseSeed[i * 3 + 1] = 0.75 + rng() * 0.65;
    phaseSeed[i * 3 + 2] = rng();
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('aZoneBounds', new THREE.BufferAttribute(zoneBounds, 4));
  geo.setAttribute('aPhaseSeed', new THREE.BufferAttribute(phaseSeed, 3));
  geo.computeBoundingSphere();

  const uniforms = { uTime: { value: 0 }, uSize: { value: 7.4 } };

  const mat = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    vertexShader: /* glsl */ `
      attribute vec4 aZoneBounds;
      attribute vec3 aPhaseSeed;
      uniform float uTime;
      uniform float uSize;
      varying float vAlpha;
      void main() {
        float phase = aPhaseSeed.x;
        float speedScale = aPhaseSeed.y;
        float cycleSeed = aPhaseSeed.z;
        float life = fract(uTime * 0.14 * speedScale + cycleSeed);
        float lifeFade = sin(life * 3.14159265);

        vec3 p = position;
        p.x = clamp(p.x + (life - 0.5) * 9.0 * speedScale, aZoneBounds.x + 0.25, aZoneBounds.y - 0.25);
        p.z = clamp(p.z + (life - 0.5) * 3.2 * speedScale, aZoneBounds.z + 0.25, aZoneBounds.w - 0.25);
        p.y += sin(uTime * 0.75 + phase) * 0.65 + life * 0.85;

        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        float dist = max(1.0, -mv.z);
        gl_PointSize = clamp(uSize * (0.85 + 0.35 * sin(phase)) * (22.0 / dist), 1.6, 6.8);
        float shimmer = 0.36 + 0.24 * sin(uTime * 1.15 + phase);
        vAlpha = shimmer * lifeFade * (1.0 - smoothstep(95.0, 210.0, dist));
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      varying float vAlpha;
      void main() {
        float r = length(gl_PointCoord - vec2(0.5));
        if (r > 0.5) discard;
        gl_FragColor = vec4(1.0, 0.90, 0.68, smoothstep(0.5, 0.12, r) * vAlpha * 0.58);
      }
    `,
  });

  const points = new THREE.Points(geo, mat);
  points.name = 'ac_wind_dust_motes';
  points.frustumCulled = false;
  points.renderOrder = 4;

  const applyQuality = (preset: QualityPreset) => {
    const targetCount = AMBER_CANYON_WIND_MOTE_COUNTS_BY_TIER[preset.tier];
    geo.setDrawRange(0, Math.min(maxCount, targetCount));
  };
  applyQuality(initialPreset);

  return {
    points,
    update(elapsedSec: number) {
      uniforms.uTime.value = elapsedSec;
    },
    applyQuality,
    dispose() {
      geo.dispose();
      mat.dispose();
    },
  };
}

export function getAmberCanyonTemporaryAssetRegistry(counts: {
  boulders: number;
  dryGrass: number;
  pinkFlowers: number;
  aridShrubs: number;
}): TemporaryAssetRecord[] {
  return [
    {
      key: 'ac_pillars',
      label: '层叠琥珀砂岩柱状山体（12 座差异化）',
      category: 'terrain',
      replaceableByGlb: '/assets/models/amber_canyon/sandstone_pillars.glb',
      instanced: false,
      instanceCount: 12,
    },
    {
      key: 'ac_stone_arch_bridge',
      label: '标志性琥珀石拱桥（52m 跨裂谷）',
      category: 'structure',
      replaceableByGlb: '/assets/models/amber_canyon/stone_arch_bridge.glb',
      instanced: false,
      instanceCount: 1,
    },
    {
      key: 'ac_catwalks',
      label: '悬空木质栈道与落地支撑桩架（5 座栈道）',
      category: 'structure',
      replaceableByGlb: '/assets/models/amber_canyon/wooden_catwalks.glb',
      instanced: false,
      instanceCount: 5,
    },
    {
      key: 'ac_windmill',
      label: '风车山顶旋转风车',
      category: 'structure',
      replaceableByGlb: '/assets/models/amber_canyon/canyon_windmill.glb',
      instanced: false,
      instanceCount: 1,
    },
    {
      key: 'ac_camp_tent',
      label: '风车平台双帐篷营地与篝火',
      category: 'prop',
      replaceableByGlb: '/assets/models/amber_canyon/camp_tent.glb',
      instanced: false,
      instanceCount: 2,
    },
    {
      key: 'ac_camp_banners',
      label: '风车营地动态战旗（5 面）',
      category: 'prop',
      replaceableByGlb: '/assets/models/amber_canyon/camp_banners.glb',
      instanced: true,
      instanceCount: AMBER_CANYON_CAMP_BANNER_SPECS.length,
    },
    {
      key: 'ac_camp_statues',
      label: '古代文明石雕（2 牛头人 + 2 科多兽）',
      category: 'structure',
      replaceableByGlb: '/assets/models/amber_canyon/civilization_statues.glb',
      instanced: false,
      instanceCount:
        AMBER_CANYON_TAUREN_STATUE_SPECS.length + AMBER_CANYON_KODO_STATUE_SPECS.length,
    },
    {
      key: 'ac_boulders',
      label: '琥珀砂岩散石',
      category: 'prop',
      replaceableByGlb: '/assets/models/amber_canyon/amber_boulder.glb',
      instanced: true,
      instanceCount: counts.boulders,
    },
    {
      key: 'ac_dry_grass',
      label: '枯黄色稀疏草丛',
      category: 'foliage',
      replaceableByGlb: '/assets/models/amber_canyon/dry_grass.glb',
      instanced: true,
      instanceCount: counts.dryGrass,
    },
    {
      key: 'ac_pink_flowers',
      label: '粉红色峡谷野花',
      category: 'foliage',
      replaceableByGlb: '/assets/models/amber_canyon/pink_flower.glb',
      instanced: true,
      instanceCount: counts.pinkFlowers,
    },
    {
      key: 'ac_arid_shrubs',
      label: '低矮耐旱植物',
      category: 'foliage',
      replaceableByGlb: '/assets/models/amber_canyon/arid_shrub.glb',
      instanced: true,
      instanceCount: counts.aridShrubs,
    },
  ];
}
