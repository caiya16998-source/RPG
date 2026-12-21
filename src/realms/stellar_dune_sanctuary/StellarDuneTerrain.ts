import * as THREE from 'three';
import type { SurfaceType, TerrainSample, TerrainSampler } from '../../engine/collision/types.ts';
import {
  STELLAR_DUNE_ASTROLABE_CENTER,
  STELLAR_DUNE_BOSS_ARENA,
  STELLAR_DUNE_GREAT_PYRAMID_POS,
  STELLAR_DUNE_OASIS_CENTER,
  STELLAR_DUNE_OBSERVATORY_CENTER,
  STELLAR_DUNE_RAMPS,
  STELLAR_DUNE_RUINS_CENTER,
  STELLAR_DUNE_SAND_TRAILS,
  STELLAR_DUNE_SPAWN,
  STELLAR_DUNE_SPHINX_POS,
  STELLAR_DUNE_SPRING_CENTER,
  STELLAR_DUNE_VILLAGE_CENTER,
  STELLAR_DUNE_WATER_LEVEL,
  crescentSpringSignedDist,
  smoothstep,
} from './StellarDuneRoute.ts';
import type { StellarDuneTextureBundle } from './StellarDuneTextures.ts';

/** 扩大地形网格至 640m × 680m（向北偏置 -15m），覆盖全可玩区与自然远山过渡 */
export const STELLAR_DUNE_TERRAIN_WIDTH = 640;
export const STELLAR_DUNE_TERRAIN_DEPTH = 680;
export const STELLAR_DUNE_TERRAIN_CENTER_Z = -15;
const TERRAIN_SEGS_X = 188;
const TERRAIN_SEGS_Z = 200;

interface HeightResult {
  height: number;
  surfaceType: SurfaceType;
  regionLabel: string;
  oasisWeight: number;
  stoneWeight: number;
  springBedWeight: number;
  villageWeight: number;
  ridgeWeight: number;
}

/** 策略性大型风蚀沙丘山脊（非对称流线轮廓，为沙海提供壮丽高低层次、深谷与观景高脊） */
interface HeroDuneSpec {
  cx: number;
  cz: number;
  rx: number;
  rz: number;
  rot: number;
  peak: number;
}

const HERO_DUNES: readonly HeroDuneSpec[] = [
  // 东南大沙丘（入口右侧壮阔金脊）
  { cx: 88, cz: 162, rx: 64, rz: 42, rot: -0.35, peak: 15.8 },
  // 西南狮身人面像背景大沙丘
  { cx: -138, cz: 122, rx: 68, rz: 46, rot: 0.42, peak: 18.2 },
  // 入口与遗迹之间中景弧形沙脊
  { cx: -66, cz: 122, rx: 46, rz: 32, rot: -0.28, peak: 12.6 },
  // 星盘与废弃村庄之间的自然高沙岭
  { cx: 58, cz: 92, rx: 48, rz: 32, rot: 0.3, peak: 11.8 },
  // 村庄东南侵蚀大沙丘（沙丘自然漫入废弃村庄边缘）
  { cx: 186, cz: 92, rx: 56, rz: 44, rot: -0.45, peak: 19.5 },
  // 月牙泉东侧天然大沙丘环抱（经典鸣沙山月牙泉地貌！）
  { cx: 168, cz: -38, rx: 58, rz: 52, rot: 0.22, peak: 21.0 },
  // 月牙泉东北沙脊
  { cx: 146, cz: -124, rx: 56, rz: 42, rot: -0.32, peak: 17.5 },
  // 大金字塔东侧观景大沙丘
  { cx: -74, cz: -88, rx: 50, rz: 36, rot: 0.36, peak: 14.8 },
  // 西北沙海大沙岭（圣殿西翼护山）
  { cx: -112, cz: -206, rx: 68, rz: 48, rot: -0.25, peak: 20.5 },
  // 东北沙海大沙岭（圣殿东翼护山）
  { cx: 118, cz: -204, rx: 70, rz: 50, rot: 0.28, peak: 21.5 },
  // 村庄与月牙泉之间波状低岭
  { cx: 162, cz: 18, rx: 44, rz: 32, rot: 0.15, peak: 12.2 },
  // 遗迹西侧沙海高丘
  { cx: -188, cz: 16, rx: 56, rz: 44, rot: -0.2, peak: 18.0 },
];

/**
 * 多尺度域扭曲风成沙丘连续高度函数：
 * - 柔和圆润的弧形沙脊（1 - |sin|^1.35）替代单调规则波浪；
 * - 叠加 12 座大型流线沙丘与外围层叠沙漠山脉，形成 18m~38m 宏阔起伏，同时保持单点坡度平缓可探索（< 28°）。
 */
function baseDuneHeight(x: number, z: number): { h: number; ridgeWeight: number } {
  // 低频域扭曲，使沙脊呈风吹弯月形自然绵延，绝不呆板重复
  const warpX = x + Math.sin(z * 0.014 + 0.4) * 24.0 + Math.cos(x * 0.011 - z * 0.009) * 14.0;
  const warpZ = z + Math.cos(x * 0.013 - 0.8) * 22.0 + Math.sin(z * 0.01 + x * 0.008) * 12.0;

  // 主风蚀沙脊（平滑弯脊 + 自然深谷）
  const r1 = 1.0 - Math.pow(Math.abs(Math.sin(warpX * 0.022 + warpZ * 0.013)), 1.32);
  const r2 = 1.0 - Math.pow(Math.abs(Math.cos(warpX * 0.015 - warpZ * 0.024 + 1.1)), 1.38);
  const swell = Math.sin(x * 0.009 + z * 0.011 + 0.5) * 3.4 + Math.cos(x * 0.019 - z * 0.016) * 2.1;
  const micro = Math.sin(warpX * 0.055 + warpZ * 0.032) * 0.65;

  let h = 2.6 + r1 * 5.8 + r2 * 4.2 + swell + micro;
  let ridgeWeight = Math.min(1, r1 * 0.65 + r2 * 0.45);

  // 叠加 12 座大型非对称流线沙丘
  for (let i = 0; i < HERO_DUNES.length; i += 1) {
    const d = HERO_DUNES[i];
    const dx = x - d.cx;
    const dz = z - d.cz;
    const c = Math.cos(d.rot);
    const s = Math.sin(d.rot);
    const lx = (dx * c - dz * s) / d.rx;
    const lz = (dx * s + dz * c) / d.rz;
    // 轻微弧形弯曲，模拟新月形沙脊（barchan ridge）
    const curvedLz = lz - lx * lx * 0.22;
    const distSq = lx * lx + curvedLz * curvedLz;
    if (distSq < 2.8) {
      const falloff = Math.exp(-distSq * 1.45);
      // 迎风缓坡 + 背风稍陡的自然不对称沙脊剖面
      const asym = 1.0 + Math.max(-0.22, Math.min(0.28, curvedLz * 0.24));
      const lift = d.peak * falloff * asym;
      h += lift;
      ridgeWeight = Math.max(ridgeWeight, Math.min(1, falloff * 1.15));
    }
  }

  // 外围无尽沙漠群山抬升（可玩边界之外平滑隆起，消除直切地平线边缘）
  const edgeX = smoothstep(188, 305, Math.abs(x));
  const edgeNorth = smoothstep(-236, -340, z);
  const edgeSouth = smoothstep(205, 310, z);
  const edgeMax = Math.max(edgeX, edgeNorth, edgeSouth);
  if (edgeMax > 0.001) {
    const mtnWave =
      0.7 +
      0.3 * Math.sin(x * 0.024 + z * 0.018) +
      0.22 * Math.cos(x * 0.013 - z * 0.029);
    h += edgeMax * edgeMax * 26.0 * mtnWave;
    ridgeWeight = Math.max(ridgeWeight, edgeMax * 0.85);
  }

  return { h, ridgeWeight };
}

/** 线段到点最短距离与插值参数 t */
function segmentClosest(
  px: number,
  pz: number,
  x0: number,
  z0: number,
  x1: number,
  z1: number,
): { dist: number; t: number } {
  const vx = x1 - x0;
  const vz = z1 - z0;
  const l2 = vx * vx + vz * vz || 1e-6;
  const t = Math.max(0, Math.min(1, ((px - x0) * vx + (pz - z0) * vz) / l2));
  return { dist: Math.hypot(px - (x0 + vx * t), pz - (z0 + vz * t)), t };
}

/**
 * 星沙圣域唯一地形高度与地表类型源（视觉网格与 CollisionWorld 100% 同源，杜绝悬空或埋没）
 */
export function sampleStellarDuneTerrainHeight(x: number, z: number): HeightResult {
  const base = baseDuneHeight(x, z);
  let h = base.h;
  let surfaceType: SurfaceType = 'ground';
  let regionLabel = '金色沙海';
  let oasisWeight = 0;
  let stoneWeight = 0;
  let springBedWeight = 0;
  let villageWeight = 0;
  const ridgeWeight = base.ridgeWeight;

  // ── 0. 自然沙海缓坡走廊（雕琢可通行沙谷与沙鞍，保留纯沙地视觉，绝不铺满石板） ──
  let trailBlend = 0;
  let trailTargetY = h;
  for (let i = 0; i < STELLAR_DUNE_SAND_TRAILS.length; i += 1) {
    const tr = STELLAR_DUNE_SAND_TRAILS[i];
    const seg = segmentClosest(x, z, tr.x0, tr.z0, tr.x1, tr.z1);
    const w = 1 - smoothstep(tr.halfWidth * 0.72, tr.halfWidth * 2.25, seg.dist);
    if (w > trailBlend) {
      trailBlend = w;
      const linearY = tr.targetY0 + (tr.targetY1 - tr.targetY0) * seg.t;
      // 保留轻微沙丘呼吸起伏（±0.55m），既平滑易行又不像死板人工平板
      const gentleRipple = Math.sin(x * 0.045 + z * 0.038) * 0.48 * Math.sin(seg.t * Math.PI);
      trailTargetY = linearY + gentleRipple;
    }
  }
  if (trailBlend > 0.001) {
    h = h + (trailTargetY - h) * trailBlend;
  }

  // ── 1. 金色沙海入口平台 ──
  const dSpawn = Math.hypot(x - STELLAR_DUNE_SPAWN.x, z - STELLAR_DUNE_SPAWN.z);
  const wSpawn = 1 - smoothstep(11.5, 25.0, dSpawn);
  if (wSpawn > 0.001) {
    h = h + (STELLAR_DUNE_SPAWN.y - h) * wSpawn;
    stoneWeight = Math.max(stoneWeight, (1 - smoothstep(7.5, 12.2, dSpawn)) * 0.9);
    if (dSpawn < 11.5) {
      surfaceType = 'platform';
      regionLabel = '金色沙海入口';
    }
  }

  // ── 2. 白石回廊（z=148 → 98，独立礼仪通道） ──
  const segCol = segmentClosest(x, z, 0, 148, 0, 98);
  const wCol = 1 - smoothstep(8.2, 20.0, segCol.dist);
  if (wCol > 0.001) {
    const colY = 4.6 + (5.6 - 4.6) * segCol.t;
    h = h + (colY - h) * wCol;
    stoneWeight = Math.max(stoneWeight, (1 - smoothstep(6.2, 8.6, segCol.dist)) * 0.94);
    if (segCol.dist < 7.0 && z <= 149 && z >= 97) {
      surfaceType = 'road';
      regionLabel = '白石回廊';
    }
  }

  // ── 3. 星盘石柱广场（独立开阔大圆台 R=26m） ──
  const dAstro = Math.hypot(x - STELLAR_DUNE_ASTROLABE_CENTER.x, z - STELLAR_DUNE_ASTROLABE_CENTER.z);
  const wAstro = 1 - smoothstep(26.5, 42.0, dAstro);
  if (wAstro > 0.001) {
    h = h + (STELLAR_DUNE_ASTROLABE_CENTER.y - h) * wAstro;
    stoneWeight = Math.max(stoneWeight, 1 - smoothstep(24.0, 27.5, dAstro));
    if (dAstro <= 26.2) {
      surfaceType = 'platform';
      regionLabel = '星盘石柱广场';
    }
  }

  // ── 4. 巨型狮身人面像圣坪（x=-76, z=52） ──
  const dSphinx = Math.hypot(
    (x - STELLAR_DUNE_SPHINX_POS.x) / 1.25,
    (z - STELLAR_DUNE_SPHINX_POS.z) / 0.95,
  );
  const wSphinx = 1 - smoothstep(20.0, 36.0, dSphinx);
  if (wSphinx > 0.001) {
    h = h + (STELLAR_DUNE_SPHINX_POS.y - h) * wSphinx;
    stoneWeight = Math.max(stoneWeight, (1 - smoothstep(14.0, 21.0, dSphinx)) * 0.55);
    if (dSphinx <= 22.0) {
      regionLabel = '狮身人面像圣坪';
    }
  }

  // ── 5. 古代星象遗迹大型建筑群（78m × 68m 独立遗迹盆台 + 西侧高台内坛） ──
  const dRuins = Math.hypot(
    (x - STELLAR_DUNE_RUINS_CENTER.x) / 1.15,
    (z - STELLAR_DUNE_RUINS_CENTER.z) / 1.0,
  );
  const wRuins = 1 - smoothstep(34.0, 52.0, dRuins);
  if (wRuins > 0.001) {
    h = h + (STELLAR_DUNE_RUINS_CENTER.y - h) * wRuins;
    stoneWeight = Math.max(stoneWeight, (1 - smoothstep(26.0, 36.0, dRuins)) * 0.78);
    if (dRuins <= 33.0) {
      surfaceType = 'platform';
      regionLabel = '古代星象遗迹';
    }
  }
  // 遗迹西侧抬升内坛基座（y=11.4m）
  const dInner = Math.hypot((x - -134) / 1.0, (z - -14) / 1.65);
  const wInner = 1 - smoothstep(11.5, 19.0, dInner);
  if (wInner > 0.001) {
    h = h + (11.35 - h) * wInner;
  }

  // ── 6. 近距离星沙大金字塔底座平台（x=-148, z=-118，底座 68m × 68m） ──
  const dPyr = Math.max(
    Math.abs(x - STELLAR_DUNE_GREAT_PYRAMID_POS.x),
    Math.abs(z - STELLAR_DUNE_GREAT_PYRAMID_POS.z),
  );
  const wPyr = 1 - smoothstep(38.0, 62.0, dPyr);
  if (wPyr > 0.001) {
    h = h + (STELLAR_DUNE_GREAT_PYRAMID_POS.y - h) * wPyr;
    if (dPyr <= 46.0) {
      regionLabel = '星沙大金字塔';
    }
  }

  // ── 7. 独立大型破落沙漠村庄（x=128, z=62，约 92m × 84m 独立村落平缓坡地） ──
  const dVilX = Math.abs(x - STELLAR_DUNE_VILLAGE_CENTER.x) / 48.0;
  const dVilZ = Math.abs(z - STELLAR_DUNE_VILLAGE_CENTER.z) / 44.0;
  const dVil = Math.hypot(dVilX, dVilZ);
  const wVil = 1 - smoothstep(0.86, 1.38, dVil);
  if (wVil > 0.001) {
    // 村庄保留自然沙地微坡（东边缘略微受流沙侵蚀抬升，中心巷道与广场平整）
    const sandDrift = smoothstep(146, 178, x) * 1.45 + Math.sin(x * 0.05 + z * 0.04) * 0.25;
    h = h + (STELLAR_DUNE_VILLAGE_CENTER.y + sandDrift - h) * wVil;
    villageWeight = Math.max(villageWeight, (1 - smoothstep(0.75, 1.1, dVil)) * 0.85);
    if (dVil <= 0.96) {
      regionLabel = '风蚀古沙村';
    }
  }

  // ── 8. 白石绿洲（独立大型绿洲花园 R=24m，距月牙泉 68m） ──
  const dOasis = Math.hypot(x - STELLAR_DUNE_OASIS_CENTER.x, z - STELLAR_DUNE_OASIS_CENTER.z);
  const wOasis = 1 - smoothstep(22.0, 38.0, dOasis);
  if (wOasis > 0.001) {
    h = h + (STELLAR_DUNE_OASIS_CENTER.y - h) * wOasis;
    oasisWeight = Math.max(oasisWeight, 1 - smoothstep(14.5, 26.0, dOasis));
    if (dOasis <= 22.0) {
      surfaceType = 'ground';
      regionLabel = '白石绿洲';
    }
  }

  // ── 9. 月牙泉大型天然盆地（精确新月 SDF，外环平缓岸线 y=3.2，内盆深达 -2.8m） ──
  const sdf = crescentSpringSignedDist(x, z);
  const dSpringEnv = Math.hypot(x - STELLAR_DUNE_SPRING_CENTER.x, z - STELLAR_DUNE_SPRING_CENTER.z);
  if (dSpringEnv < 44.0) {
    const wShore = 1 - smoothstep(7.5, 18.0, Math.max(0, sdf));
    const shoreY = 3.2;
    h = h + (shoreY - h) * wShore;
    if (sdf >= 0 && sdf < 7.5) {
      // 平缓金色沙滩入水斜坡（sdf 7.5→0 从 y=3.2 柔和降至水面边 y=0.08，坡度约 22.5°，无垂直断崖）
      const beachT = smoothstep(0.0, 7.5, sdf);
      const beachY = THREE.MathUtils.lerp(0.08, shoreY, beachT);
      h = Math.min(h, beachY);
      oasisWeight = Math.max(oasisWeight, (1 - smoothstep(1.2, 6.2, sdf)) * 0.65);
      surfaceType = 'shore';
      regionLabel = '月牙泉畔';
    }
    if (sdf < 0.0) {
      const depthT = smoothstep(0.0, 6.4, -sdf);
      const bedY = THREE.MathUtils.lerp(0.08, -2.8, depthT);
      h = Math.min(h, bedY);
      springBedWeight = 1 - smoothstep(-0.35, 0.3, sdf);
      if (STELLAR_DUNE_WATER_LEVEL - h > 0.72) {
        surfaceType = 'deep_water';
        regionLabel = '月牙泉';
      } else {
        surfaceType = 'shore';
        regionLabel = '月牙泉浅水';
      }
    }
  }

  // ── 10. 高架白石阶梯底层沙坡托垫（避免沙丘戳穿石阶或留下过大悬空） ──
  for (const r of STELLAR_DUNE_RAMPS) {
    if (!r.elevated) continue;
    const seg = segmentClosest(x, z, r.x0, r.z0, r.x1, r.z1);
    const w = 1 - smoothstep(r.width * 0.55, r.width * 0.55 + 12.0, seg.dist);
    if (w > 0.001) {
      const rampY = r.y0 + (r.y1 - r.y0) * seg.t - 0.55;
      if (h > rampY) {
        h = h + (rampY - h) * w;
      }
    }
  }

  // ── 11. 天穹观星台高台砂岩丘（高耸至 y=16.5m，360° 俯瞰整片沙海与金字塔） ──
  const dObs = Math.hypot(x - STELLAR_DUNE_OBSERVATORY_CENTER.x, z - STELLAR_DUNE_OBSERVATORY_CENTER.z);
  const wObs = 1 - smoothstep(16.0, 36.0, dObs);
  if (wObs > 0.001) {
    h = h + (STELLAR_DUNE_OBSERVATORY_CENTER.y - 0.12 - h) * wObs;
    if (dObs <= 18.2) {
      stoneWeight = Math.max(stoneWeight, 0.92);
      surfaceType = 'platform';
      regionLabel = '天穹观星台';
    }
  }

  // ── 12. 创世星碑圣殿（Ø44m 绝对平坦圆形圣殿广场 + 北侧石碑与预留石门台） ──
  const dSanct = Math.hypot(x - STELLAR_DUNE_BOSS_ARENA.center.x, z - STELLAR_DUNE_BOSS_ARENA.center.z);
  const wSanct = 1 - smoothstep(25.0, 44.0, dSanct);
  const wNorthExt =
    (1 - smoothstep(13.0, 24.0, Math.abs(x))) *
    smoothstep(-214, -222, z) *
    (1 - smoothstep(-246, -262, z));
  const wS = Math.max(wSanct, wNorthExt);
  if (wS > 0.001) {
    h = h + (STELLAR_DUNE_BOSS_ARENA.center.y - h) * wS;
    stoneWeight = Math.max(stoneWeight, (1 - smoothstep(22.5, 26.0, dSanct)) * 0.96);
    if (dSanct <= STELLAR_DUNE_BOSS_ARENA.radius || (Math.abs(x) <= 13.5 && z >= -245 && z <= -220)) {
      surfaceType = 'platform';
      regionLabel = '创世星碑圣殿';
    }
  }

  return {
    height: h,
    surfaceType,
    regionLabel,
    oasisWeight,
    stoneWeight,
    springBedWeight,
    villageWeight,
    ridgeWeight,
  };
}

export const stellarDuneTerrainSampler: TerrainSampler = {
  sampleTerrain(x: number, z: number): TerrainSample {
    const res = sampleStellarDuneTerrainHeight(x, z);
    const isProtected =
      res.surfaceType === 'platform' || res.surfaceType === 'road' || res.stoneWeight > 0.4;
    return {
      height: res.height,
      surfaceType: res.surfaceType,
      protectedWalkable: isProtected,
    };
  },
};

/**
 * 构建金色沙海起伏地形网格（强化沙脊高光、背风暖琥珀阴影、古村风沙土色、绿洲翠岸与月牙泉碧玉池底）
 */
export function buildStellarDuneTerrainMesh(textures: StellarDuneTextureBundle): THREE.Mesh {
  const geo = new THREE.PlaneGeometry(
    STELLAR_DUNE_TERRAIN_WIDTH,
    STELLAR_DUNE_TERRAIN_DEPTH,
    TERRAIN_SEGS_X,
    TERRAIN_SEGS_Z,
  );
  geo.rotateX(-Math.PI / 2);
  geo.translate(0, 0, STELLAR_DUNE_TERRAIN_CENTER_Z);

  const pos = geo.getAttribute('position') as THREE.BufferAttribute;
  const colors = new Float32Array(pos.count * 3);

  const cGoldSand = new THREE.Color(0xf2cf84);
  const cSunCrest = new THREE.Color(0xfde8b4);
  const cAmberTrough = new THREE.Color(0xd59f52);
  const cVillageEarth = new THREE.Color(0xdcb87e);
  const cOasisGrass = new THREE.Color(0x5fb869);
  const cPaleStone = new THREE.Color(0xebe4d6);
  const cSpringBed = new THREE.Color(0x1f9ab4);
  const tmp = new THREE.Color();

  for (let i = 0; i < pos.count; i += 1) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const s = sampleStellarDuneTerrainHeight(x, z);
    pos.setY(i, s.height);

    // 强化大型沙丘高低起伏的温暖金黄与琥珀明暗过渡
    const crestT = smoothstep(8.0, 22.0, s.height);
    const troughT = 1 - smoothstep(2.5, 8.5, s.height);
    tmp
      .copy(cGoldSand)
      .lerp(cSunCrest, Math.min(1, crestT * 0.65 + s.ridgeWeight * 0.25))
      .lerp(cAmberTrough, troughT * 0.44);

    if (s.villageWeight > 0.01) {
      tmp.lerp(cVillageEarth, s.villageWeight * 0.45);
    }
    if (s.oasisWeight > 0.01) {
      tmp.lerp(cOasisGrass, s.oasisWeight * 0.86);
    }
    if (s.stoneWeight > 0.01) {
      tmp.lerp(cPaleStone, s.stoneWeight * 0.9);
    }
    if (s.springBedWeight > 0.01) {
      tmp.lerp(cSpringBed, s.springBedWeight * 0.94);
    }

    const i3 = i * 3;
    colors[i3] = tmp.r;
    colors[i3 + 1] = tmp.g;
    colors[i3 + 2] = tmp.b;
  }

  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();

  const mat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    vertexColors: true,
    map: textures.sandMap,
    bumpMap: textures.sandBumpMap,
    bumpScale: 0.2,
    roughness: 0.88,
    metalness: 0.02,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'stellar_dune_terrain';
  mesh.receiveShadow = true;
  return mesh;
}
