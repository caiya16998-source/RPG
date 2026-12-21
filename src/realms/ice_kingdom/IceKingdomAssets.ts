import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { QualityPreset } from '../../data/types.ts';
import type { TemporaryAssetRecord } from '../../engine/rendering/SceneLifecycle.ts';
import {
  ICE_KINGDOM_BOSS_ARENA,
  ICE_KINGDOM_CASTLE,
  ICE_KINGDOM_CAVE,
  ICE_KINGDOM_CHECKPOINT_SPECS,
  ICE_KINGDOM_ENTRANCE,
  ICE_KINGDOM_LAKE,
  ICE_KINGDOM_LAKESIDE_DRAGON,
  ICE_KINGDOM_LAKESIDE_LICH,
  ICE_KINGDOM_PERIMETER_CLIFF_SPECS,
  ICE_KINGDOM_PORTAL_SPEC,
  ICE_KINGDOM_SNOW_PEAK_SPECS,
  ICE_KINGDOM_WATERFALL,
  getIceKingdomRoadSamples,
  type IceKingdomIceCliffSpec,
  type IceKingdomSnowPeakSpec,
} from './IceKingdomRoute.ts';
import {
  ICE_KINGDOM_WORLD_BOUNDS,
  sampleIceKingdomRenderedSurface,
} from './IceKingdomTerrain.ts';
import type { IceKingdomTextureBundle } from './IceKingdomTextures.ts';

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
    const n = normalizeForMerge(
      p,
      withColor && !p.attributes.color ? new THREE.Color('#FFFFFF') : undefined,
    );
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
    throw new Error('Failed to merge Ice Kingdom procedural geometries');
  }
  return merged;
}

function pushTransformed(
  target: THREE.BufferGeometry[],
  source: THREE.BufferGeometry,
  pos: [number, number, number],
  rot: [number, number, number] = [0, 0, 0],
  scale: [number, number, number] = [1, 1, 1],
  colorHex?: string,
): void {
  const m = new THREE.Matrix4().compose(
    new THREE.Vector3(pos[0], pos[1], pos[2]),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(rot[0], rot[1], rot[2])),
    new THREE.Vector3(scale[0], scale[1], scale[2]),
  );
  source.applyMatrix4(m);
  if (colorHex) {
    const col = new THREE.Color(colorHex);
    target.push(normalizeForMerge(source, col));
    source.dispose();
  } else {
    target.push(source);
  }
}

/**
 * 1. 雪山入口冰岩拱门
 */
export function buildIceKingdomEntranceGate(textures: IceKingdomTextureBundle): THREE.Group {
  const group = new THREE.Group();
  group.name = 'ik_entrance_gate';
  const baseY = sampleIceKingdomRenderedSurface(
    ICE_KINGDOM_ENTRANCE.center.x,
    ICE_KINGDOM_ENTRANCE.center.z - 8.5,
  );
  const parts: THREE.BufferGeometry[] = [];
  for (const side of [-1, 1]) {
    pushTransformed(parts, new THREE.CylinderGeometry(1.15, 1.85, 10.5, 7), [side * 6.4, 5.2, 0], [0, side * 0.25, side * -0.05]);
    pushTransformed(parts, new THREE.CylinderGeometry(1.65, 2.0, 1.4, 7), [side * 6.4, 0.7, 0]);
    pushTransformed(parts, new THREE.ConeGeometry(0.95, 3.8, 6), [side * 6.4, 11.4, 0], [0, 0.2, side * -0.14]);
  }
  pushTransformed(parts, new THREE.TorusGeometry(6.4, 0.82, 6, 16, Math.PI), [0, 8.8, 0]);
  pushTransformed(parts, new THREE.OctahedronGeometry(1.35, 0), [0, 15.6, 0], [0, Math.PI / 4, 0], [0.9, 1.6, 0.85]);

  const mesh = new THREE.Mesh(
    safeMerge(parts, false),
    new THREE.MeshStandardMaterial({
      color: '#DDF3FF',
      map: textures.iceCliffColor,
      roughness: 0.28,
      metalness: 0.14,
    }),
  );
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  group.add(mesh);
  group.position.set(ICE_KINGDOM_ENTRANCE.center.x, baseY - 0.3, ICE_KINGDOM_ENTRANCE.center.z - 8.5);
  return group;
}

/**
 * 2. 镜光冰湖透明冰面 + 岸边积雪冰边（2 Draw Calls，裂纹与冰蓝深浅层次清晰）
 */
export function buildIceKingdomFrozenLake(textures: IceKingdomTextureBundle): THREE.Group {
  const group = new THREE.Group();
  group.name = 'ik_frozen_lake_group';

  const geo = new THREE.CircleGeometry(1, 56);
  geo.rotateX(-Math.PI / 2);
  geo.scale(ICE_KINGDOM_LAKE.radiusX, 1, ICE_KINGDOM_LAKE.radiusZ);

  const iceMat = new THREE.MeshStandardMaterial({
    color: '#A5E6FF',
    map: textures.iceSheetColor,
    bumpMap: textures.iceSheetBump,
    bumpScale: 0.08,
    roughness: 0.14,
    metalness: 0.22,
    transparent: true,
    opacity: 0.84,
    emissive: '#38BDF8',
    emissiveIntensity: 0.06,
  });

  const iceSheet = new THREE.Mesh(geo, iceMat);
  iceSheet.name = 'ik_ice_lake_surface';
  iceSheet.position.set(ICE_KINGDOM_LAKE.centerX, ICE_KINGDOM_LAKE.deckY, ICE_KINGDOM_LAKE.centerZ);
  iceSheet.receiveShadow = true;
  iceSheet.renderOrder = 2;
  group.add(iceSheet);

  // 湖岸局部冰架与薄雪环（让岸线衔接自然不生硬）
  const rimParts: THREE.BufferGeometry[] = [];
  const segs = 32;
  for (let i = 0; i < segs; i += 1) {
    const a = (i / segs) * Math.PI * 2;
    const rx = ICE_KINGDOM_LAKE.centerX + Math.cos(a) * (ICE_KINGDOM_LAKE.radiusX - 0.8);
    const rz = ICE_KINGDOM_LAKE.centerZ + Math.sin(a) * (ICE_KINGDOM_LAKE.radiusZ - 0.8);
    const s = 1.6 + Math.sin(i * 2.3) * 0.65;
    pushTransformed(
      rimParts,
      new THREE.CylinderGeometry(s * 0.9, s * 1.15, 0.35, 7),
      [rx, ICE_KINGDOM_LAKE.deckY - 0.04, rz],
      [0, a, 0],
      [1.3, 1, 0.85],
    );
  }
  const rimMesh = new THREE.Mesh(
    safeMerge(rimParts, false),
    new THREE.MeshStandardMaterial({
      color: '#E9F6FF',
      roughness: 0.65,
      metalness: 0.05,
    }),
  );
  rimMesh.name = 'ik_ice_lake_rim';
  rimMesh.receiveShadow = true;
  group.add(rimMesh);

  return group;
}

/**
 * 3. 巨型多层冰瀑布（29m 高耸冰崖、3 层冻结冰帘、巨大冰柱与底部冰潭）
 */
export function buildIceKingdomWaterfall(textures: IceKingdomTextureBundle): {
  group: THREE.Group;
  mist: THREE.Points;
  update(elapsedSec: number): void;
  applyQuality(preset: QualityPreset): void;
  dispose(): void;
} {
  const group = new THREE.Group();
  group.name = 'ik_giant_ice_waterfall';

  const wf = ICE_KINGDOM_WATERFALL;
  const solidIceParts: THREE.BufferGeometry[] = [];
  const ribbonParts: THREE.BufferGeometry[] = [];

  // 三层错落主冻结瀑布幕帘（沿新冰崖位置与高度动态拟合）
  const cx = wf.cliffCenter.x;
  const cz = wf.cliffCenter.z;
  const by = wf.baseY;
  const ty = wf.topY;
  const curtainSpecs = [
    { x: cx - 6.0, z: cz, width: wf.spanZ * 0.44, top: ty - 0.5, bot: by, tilt: 0.17 },
    {
      x: cx - 4.8,
      z: cz - wf.spanZ * 0.31,
      width: wf.spanZ * 0.31,
      top: ty - 4.5,
      bot: by + 0.2,
      tilt: 0.21,
    },
    {
      x: cx - 4.6,
      z: cz + wf.spanZ * 0.32,
      width: wf.spanZ * 0.3,
      top: ty - 5.0,
      bot: by + 0.2,
      tilt: 0.2,
    },
  ];

  for (const c of curtainSpecs) {
    const h = c.top - c.bot;
    const plane = new THREE.CylinderGeometry(c.width * 0.44, c.width * 0.56, h, 10, 6, true, -Math.PI * 0.42, Math.PI * 0.84);
    plane.rotateY(-Math.PI * 0.5);
    // 叠加竖向冰柱棱纹
    const p = plane.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i += 1) {
      const py = p.getY(i);
      const pz = p.getZ(i);
      const ripple = Math.sin(pz * 1.15) * 0.55 + Math.cos(py * 0.42) * 0.35;
      p.setX(i, p.getX(i) + ripple);
    }
    plane.computeVertexNormals();
    pushTransformed(ribbonParts, plane, [c.x, c.bot + h * 0.5, c.z], [0, 0, c.tilt]);

    // 顶缘冻结翻涌冰冠与垂挂冰锥
    const icicleCount = 9;
    for (let k = 0; k < icicleCount; k += 1) {
      const t = k / (icicleCount - 1) - 0.5;
      const iz = c.z + t * c.width * 0.88;
      const iLen = 3.2 + Math.abs(Math.sin(k * 2.1 + c.z)) * 5.2;
      pushTransformed(
        solidIceParts,
        new THREE.ConeGeometry(0.65 + (k % 2) * 0.35, iLen, 5),
        [c.x - 1.9 + Math.sin(k) * 0.45, c.top - iLen * 0.48, iz],
        [Math.PI, 0, 0],
      );
    }
    // 底部溅凝冰堆
    for (let b = 0; b < 5; b += 1) {
      const bz = c.z + (b / 4 - 0.5) * c.width * 0.9;
      pushTransformed(
        solidIceParts,
        new THREE.DodecahedronGeometry(1.7 + (b % 2) * 0.75, 0),
        [c.x - 4.8 + Math.sin(b * 1.7) * 0.9, by + 0.35, bz],
        [0, b * 0.8, 0],
        [1.15, 0.82, 1.35],
      );
    }
  }

  // 瀑布底部冰潭圆盘
  const poolGeo = new THREE.CircleGeometry(1, 32);
  poolGeo.rotateX(-Math.PI / 2);
  poolGeo.scale(wf.plungePool.radiusX, 1, wf.plungePool.radiusZ);
  const poolMesh = new THREE.Mesh(
    poolGeo,
    new THREE.MeshStandardMaterial({
      color: '#8CE0FA',
      map: textures.iceSheetColor,
      roughness: 0.12,
      metalness: 0.25,
      transparent: true,
      opacity: 0.85,
      emissive: '#38BDF8',
      emissiveIntensity: 0.1,
    }),
  );
  poolMesh.position.set(wf.plungePool.centerX, wf.plungePool.deckY, wf.plungePool.centerZ);
  poolMesh.renderOrder = 2;
  group.add(poolMesh);

  const ribbonMesh = new THREE.Mesh(
    safeMerge(ribbonParts, false),
    new THREE.MeshStandardMaterial({
      color: '#CCF3FF',
      map: textures.waterfallIceColor,
      roughness: 0.14,
      metalness: 0.18,
      transparent: true,
      opacity: 0.86,
      side: THREE.DoubleSide,
      emissive: '#7DD3FC',
      emissiveIntensity: 0.14,
    }),
  );
  ribbonMesh.name = 'ik_waterfall_ice_curtains';
  ribbonMesh.renderOrder = 3;
  group.add(ribbonMesh);

  const solidMesh = new THREE.Mesh(
    safeMerge(solidIceParts, false),
    new THREE.MeshStandardMaterial({
      color: '#DDF6FF',
      map: textures.iceCliffColor,
      roughness: 0.22,
      metalness: 0.16,
    }),
  );
  solidMesh.name = 'ik_waterfall_icicles';
  solidMesh.castShadow = true;
  solidMesh.receiveShadow = true;
  group.add(solidMesh);

  // 冰瀑底部淡淡冰雾微粒
  const maxMist = 64;
  const mistPos = new Float32Array(maxMist * 3);
  const mistBaseY = new Float32Array(maxMist);
  const mistPhase = new Float32Array(maxMist);
  for (let i = 0; i < maxMist; i += 1) {
    const z = wf.cliffCenter.z + Math.sin(i * 17.3) * 0.5 * wf.spanZ;
    const x = wf.cliffCenter.x - 11.0 + Math.cos(i * 9.7) * 5.2;
    const y = wf.baseY + 0.6 + (i % 8) * 0.85;
    mistPos[i * 3] = x;
    mistPos[i * 3 + 1] = y;
    mistPos[i * 3 + 2] = z;
    mistBaseY[i] = y;
    mistPhase[i] = i * 0.65;
  }
  const mistGeo = new THREE.BufferGeometry();
  mistGeo.setAttribute('position', new THREE.BufferAttribute(mistPos, 3));
  const mistMat = new THREE.PointsMaterial({
    color: '#E0F7FF',
    size: 2.2,
    transparent: true,
    opacity: 0.34,
    depthWrite: false,
    sizeAttenuation: true,
  });
  const mist = new THREE.Points(mistGeo, mistMat);
  mist.name = 'ik_waterfall_ice_mist';
  mist.renderOrder = 4;
  group.add(mist);

  return {
    group,
    mist,
    update(elapsedSec: number) {
      const attr = mistGeo.attributes.position as THREE.BufferAttribute;
      const arr = attr.array as Float32Array;
      for (let i = 0; i < maxMist; i += 1) {
        arr[i * 3 + 1] = mistBaseY[i] + ((elapsedSec * 0.7 + mistPhase[i]) % 4.5) * 0.65;
      }
      attr.needsUpdate = true;
    },
    applyQuality(preset: QualityPreset) {
      const count =
        preset.tier === 'low' ? 16 : preset.tier === 'medium' ? 32 : preset.tier === 'high' ? 48 : maxMist;
      mistGeo.setDrawRange(0, count);
    },
    dispose() {
      mistGeo.dispose();
      mistMat.dispose();
    },
  };
}

/**
 * 4. 大型可穿越冰洞（双端敞开、沿主路线弯曲、冷青色晶体导光与洞内补光，无隐藏分支）
 */
export function buildIceKingdomCave(textures: IceKingdomTextureBundle): {
  group: THREE.Group;
  caveLight: THREE.PointLight;
} {
  const group = new THREE.Group();
  group.name = 'ik_ice_cave';

  const caveSamples = getIceKingdomRoadSamples().cave;
  const ribParts: THREE.BufferGeometry[] = [];
  const crystalParts: THREE.BufferGeometry[] = [];
  const markerParts: THREE.BufferGeometry[] = [];

  const ribStep = Math.max(1, Math.floor((caveSamples.length - 1) / ICE_KINGDOM_CAVE.ribCount));
  for (let i = 0; i < caveSamples.length; i += ribStep) {
    const s = caveSamples[i];
    const yaw = Math.atan2(s.tx, s.tz);
    const hw = ICE_KINGDOM_CAVE.tunnelHalfWidth;
    const vh = ICE_KINGDOM_CAVE.vaultHeight;

    // 拱形冰洞肋架（宽大通透，绝不卡住相机或角色）
    const archGeo = new THREE.TorusGeometry(hw + 0.9, 1.55, 6, 14, Math.PI);
    archGeo.scale(1.0, vh / (hw + 0.9), 1.35);
    pushTransformed(ribParts, archGeo, [s.x, s.y - 0.5, s.z], [0, yaw, 0]);

    // 两侧倾斜冰柱支撑壁，确保内外无缝衔接
    for (const side of [-1, 1]) {
      const px = s.x + Math.cos(yaw) * side * (hw + 1.3);
      const pz = s.z - Math.sin(yaw) * side * (hw + 1.3);
      pushTransformed(
        ribParts,
        new THREE.CylinderGeometry(1.45, 2.25, 6.8, 6),
        [px, s.y + 2.4, pz],
        [0, yaw, side * 0.1],
      );
      // 发光青色冰晶导向簇（沿着路径两侧清晰指引前进方向）
      if (i % (ribStep * 2) === 0) {
        const cx = s.x + Math.cos(yaw) * side * (hw - 0.9);
        const cz = s.z - Math.sin(yaw) * side * (hw - 0.9);
        pushTransformed(
          crystalParts,
          new THREE.ConeGeometry(0.45, 1.9, 5),
          [cx, s.y + 0.85, cz],
          [0.12, yaw + side * 0.5, side * -0.28],
        );
      }
    }

    // 拱顶垂挂小冰锥
    pushTransformed(
      crystalParts,
      new THREE.ConeGeometry(0.32, 1.5 + (i % 3) * 0.45, 5),
      [s.x, s.y + vh - 1.3, s.z],
      [Math.PI, yaw, 0],
    );

    // 洞底冰光导向地砖（保证路线清晰、绝不迷路）
    pushTransformed(
      markerParts,
      new THREE.CylinderGeometry(0.95, 1.05, 0.08, 6),
      [s.x, s.y + 0.04, s.z],
      [0, yaw, 0],
      [1.2, 1, 0.7],
    );
  }

  const vaultMesh = new THREE.Mesh(
    safeMerge(ribParts, false),
    new THREE.MeshStandardMaterial({
      color: '#BCE8FF',
      map: textures.iceCliffColor,
      roughness: 0.28,
      metalness: 0.12,
      emissive: '#38BDF8',
      emissiveIntensity: 0.08,
    }),
  );
  vaultMesh.name = 'ik_cave_vault';
  vaultMesh.castShadow = true;
  vaultMesh.receiveShadow = true;
  group.add(vaultMesh);

  const crystalMesh = new THREE.Mesh(
    safeMerge(crystalParts, false),
    new THREE.MeshStandardMaterial({
      color: '#8FF0FF',
      roughness: 0.14,
      metalness: 0.28,
      emissive: '#38BDF8',
      emissiveIntensity: 0.32,
    }),
  );
  crystalMesh.name = 'ik_cave_crystals';
  group.add(crystalMesh);

  const pathMesh = new THREE.Mesh(
    safeMerge(markerParts, false),
    new THREE.MeshStandardMaterial({
      color: '#B8F3FF',
      roughness: 0.22,
      emissive: '#7DD3FC',
      emissiveIntensity: 0.25,
    }),
  );
  pathMesh.name = 'ik_cave_guide_path';
  pathMesh.receiveShadow = true;
  group.add(pathMesh);

  // 洞内柔冷补光（确保冰雪洞穴内部明亮通透、不发黑）
  const mid = caveSamples[Math.floor(caveSamples.length * 0.5)];
  const caveLight = new THREE.PointLight('#9CEEFF', 48, 42, 1.6);
  caveLight.position.set(mid.x, mid.y + 5.8, mid.z);
  caveLight.name = 'ik_cave_fill_light';
  group.add(caveLight);

  return { group, caveLight };
}

/**
 * 5. 宏伟冰雪城堡（多层建筑结构、高耸尖塔、双侧副塔、四座角楼、城墙垛口、冰晶拱门、玫瑰窗、宏伟台阶）
 * - 精细合批为 3 个 Draw Call（冰石主体 + 透光冰晶尖塔/屋顶 + 柔和淡青窗光）
 */
export function buildIceKingdomCastle(textures: IceKingdomTextureBundle): THREE.Group {
  const group = new THREE.Group();
  group.name = 'ik_ice_castle';

  const stoneParts: THREE.BufferGeometry[] = [];
  const crystalParts: THREE.BufferGeometry[] = [];
  const glowParts: THREE.BufferGeometry[] = [];

  // A. 宏伟阶梯基座与支撑扶壁（58m × 26m）
  pushTransformed(stoneParts, new THREE.BoxGeometry(58, 5.2, 26), [0, 2.2, 0], [0, 0, 0], [1, 1, 1], '#DDF0FA');
  pushTransformed(stoneParts, new THREE.BoxGeometry(52, 2.4, 22), [0, 5.6, -1], [0, 0, 0], [1, 1, 1], '#EAF6FC');
  // 宽阔中央仪仗阶梯（向南延伸至 z = +19，衔接皇家广场 z = -89）
  for (let i = 0; i < 7; i += 1) {
    const stepH = 0.72;
    const w = 16.5 - i * 0.3;
    pushTransformed(
      stoneParts,
      new THREE.BoxGeometry(w, stepH, 2.1),
      [0, i * stepH + 0.1, 18.8 - i * 1.1],
      [0, 0, 0],
      [1, 1, 1],
      i % 2 === 0 ? '#F0F9FF' : '#D4EAF7',
    );
  }
  // 阶梯两侧冰晶扶手柱与顶端宝石
  for (const side of [-1, 1]) {
    pushTransformed(stoneParts, new THREE.BoxGeometry(1.4, 4.6, 8.8), [side * 8.6, 2.2, 15.6], [0, 0, 0], [1, 1, 1], '#E4F4FC');
    pushTransformed(crystalParts, new THREE.OctahedronGeometry(1.05, 0), [side * 8.6, 5.3, 19.6], [0, Math.PI / 4, 0], [0.85, 1.5, 0.85]);
  }

  // B. 中央主城堡大厅与多层高耸主塔（总高 58m，顶 Y = 70m！）
  pushTransformed(stoneParts, new THREE.BoxGeometry(20, 19, 15), [0, 14.5, -2.5], [0, 0, 0], [1, 1, 1], '#ECF7FD');
  // 主厅四角飞扶壁柱
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      pushTransformed(stoneParts, new THREE.CylinderGeometry(1.6, 2.2, 23, 8), [sx * 9.8, 16.5, -2.5 + sz * 7.2], [0, 0, 0], [1, 1, 1], '#DCEEF8');
      pushTransformed(crystalParts, new THREE.ConeGeometry(1.85, 8.0, 6), [sx * 9.8, 32.0, -2.5 + sz * 7.2]);
    }
  }
  // 主塔中层八角灯楼与观景回廊
  pushTransformed(stoneParts, new THREE.CylinderGeometry(7.2, 8.4, 14, 8), [0, 30.5, -3.5], [0, Math.PI / 8, 0], [1, 1, 1], '#F2FAFF');
  pushTransformed(crystalParts, new THREE.CylinderGeometry(8.5, 7.6, 1.5, 8), [0, 37.8, -3.5], [0, Math.PI / 8, 0]);
  pushTransformed(stoneParts, new THREE.CylinderGeometry(4.9, 5.8, 8.5, 8), [0, 42.0, -3.5], [0, Math.PI / 8, 0], [1, 1, 1], '#E4F4FC');
  // 标志性中央高耸多面冰晶尖塔（直达 58m 顶部）
  pushTransformed(crystalParts, new THREE.ConeGeometry(5.6, 13.5, 8), [0, 52.0, -3.5], [0, Math.PI / 8, 0]);
  pushTransformed(crystalParts, new THREE.OctahedronGeometry(1.3, 0), [0, 59.5, -3.5], [0, 0, 0], [0.7, 1.9, 0.7]);
  // 主塔高处 4 扇发微光的尖拱窗
  for (let i = 0; i < 4; i += 1) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    pushTransformed(
      glowParts,
      new THREE.BoxGeometry(1.8, 5.8, 0.45),
      [Math.sin(a) * 7.45, 31.2, -3.5 + Math.cos(a) * 7.45],
      [0, a, 0],
    );
  }

  // C. 中央冰晶宏伟拱门与冰霜玫瑰窗
  for (const side of [-1, 1]) {
    pushTransformed(stoneParts, new THREE.CylinderGeometry(1.4, 1.7, 11.5, 8), [side * 5.2, 10.6, 5.2], [0, 0, 0], [1, 1, 1], '#EBF6FC');
  }
  pushTransformed(crystalParts, new THREE.TorusGeometry(5.2, 0.9, 6, 16, Math.PI), [0, 15.6, 5.2]);
  pushTransformed(glowParts, new THREE.PlaneGeometry(8.6, 9.8), [0, 10.2, 4.95]);
  // 冰霜玫瑰花窗（位于拱门正上方）
  pushTransformed(crystalParts, new THREE.TorusGeometry(2.6, 0.35, 6, 12), [0, 20.6, 5.25]);
  pushTransformed(glowParts, new THREE.CircleGeometry(2.45, 16), [0, 20.6, 5.15]);

  // D. 两侧连接长廊翼殿（斜顶冰晶屋面 + 尖拱列窗）
  for (const side of [-1, 1]) {
    pushTransformed(stoneParts, new THREE.BoxGeometry(12, 11.5, 10.5), [side * 14.5, 11.0, -2.0], [0, 0, 0], [1, 1, 1], '#E2F2FB');
    pushTransformed(crystalParts, new THREE.ConeGeometry(8.4, 5.5, 4), [side * 14.5, 19.2, -2.0], [0, Math.PI / 4, 0], [1.12, 1, 0.92]);
    for (const wx of [-2.8, 2.8]) {
      pushTransformed(glowParts, new THREE.BoxGeometry(1.6, 4.2, 0.35), [side * 14.5 + wx, 11.2, 3.35]);
    }
  }

  // E. 两侧高耸副塔楼（x = ±20m, 高 40m）
  for (const side of [-1, 1]) {
    pushTransformed(stoneParts, new THREE.CylinderGeometry(4.4, 5.2, 23, 8), [side * 20.0, 16.5, -2.0], [0, Math.PI / 8, 0], [1, 1, 1], '#EAF6FC');
    pushTransformed(crystalParts, new THREE.CylinderGeometry(5.3, 4.6, 1.3, 8), [side * 20.0, 28.3, -2.0], [0, Math.PI / 8, 0]);
    pushTransformed(crystalParts, new THREE.ConeGeometry(4.8, 12.2, 8), [side * 20.0, 34.8, -2.0], [0, Math.PI / 8, 0]);
    pushTransformed(glowParts, new THREE.BoxGeometry(1.6, 4.8, 0.4), [side * 20.0, 22.0, 2.65]);
  }

  // F. 外圈高耸城墙、垛口与前侧双角楼（形成完整宏伟城堡围合）
  for (const side of [-1, 1]) {
    // 城墙段
    pushTransformed(stoneParts, new THREE.BoxGeometry(14, 10.5, 3.2), [side * 19.0, 9.8, 8.8], [0, 0, 0], [1, 1, 1], '#D9EDF8');
    // 城墙锯齿垛口
    for (let m = 0; m < 4; m += 1) {
      pushTransformed(crystalParts, new THREE.BoxGeometry(1.5, 1.9, 1.2), [side * (13.8 + m * 3.3), 15.8, 9.6]);
    }
    // 前侧角楼炮塔（x = ±27m, z = 8.8m）
    pushTransformed(stoneParts, new THREE.CylinderGeometry(3.4, 3.9, 16.5, 8), [side * 27.0, 12.8, 8.8], [0, Math.PI / 8, 0], [1, 1, 1], '#E4F4FC');
    pushTransformed(crystalParts, new THREE.ConeGeometry(3.8, 9.8, 8), [side * 27.0, 25.8, 8.8], [0, Math.PI / 8, 0]);
    pushTransformed(glowParts, new THREE.BoxGeometry(1.2, 3.6, 0.35), [side * 27.0, 14.2, 12.35]);
  }

  const masonryMesh = new THREE.Mesh(
    safeMerge(stoneParts, true),
    new THREE.MeshStandardMaterial({
      color: '#FFFFFF',
      vertexColors: true,
      map: textures.castleStoneColor,
      bumpMap: textures.castleStoneBump,
      bumpScale: 0.08,
      roughness: 0.42,
      metalness: 0.14,
    }),
  );
  masonryMesh.name = 'ik_castle_masonry';
  masonryMesh.castShadow = true;
  masonryMesh.receiveShadow = true;

  const crystalSpireMesh = new THREE.Mesh(
    safeMerge(crystalParts, false),
    new THREE.MeshStandardMaterial({
      color: '#9BE4FF',
      map: textures.iceCliffColor,
      roughness: 0.14,
      metalness: 0.32,
      transparent: true,
      opacity: 0.9,
      emissive: '#38BDF8',
      emissiveIntensity: 0.16,
    }),
  );
  crystalSpireMesh.name = 'ik_castle_crystal_spires';
  crystalSpireMesh.castShadow = true;
  crystalSpireMesh.receiveShadow = true;

  const windowGlowMesh = new THREE.Mesh(
    safeMerge(glowParts, false),
    new THREE.MeshStandardMaterial({
      color: '#CFFAFE',
      emissive: '#67E8F9',
      emissiveIntensity: 0.65,
      roughness: 0.1,
      metalness: 0.1,
      side: THREE.DoubleSide,
    }),
  );
  windowGlowMesh.name = 'ik_castle_glow_windows';

  group.add(masonryMesh, crystalSpireMesh, windowGlowMesh);
  group.position.set(ICE_KINGDOM_CASTLE.center.x, ICE_KINGDOM_CASTLE.baseY, ICE_KINGDOM_CASTLE.center.z);
  return group;
}

/**
 * 6. 北侧远景极地雪峰（8 座，全部在 low 档 355m 视距之内）
 */
function createSnowPeakPart(spec: IceKingdomSnowPeakSpec): THREE.BufferGeometry {
  const geo = new THREE.ConeGeometry(1, spec.height, 10, 4);
  geo.translate(0, spec.height * 0.5, 0);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const cols = new Float32Array(pos.count * 3);
  const cSnow = new THREE.Color('#F2F9FF');
  const cBlueIce = new THREE.Color('#9ECBE8');
  const cRock = new THREE.Color('#64829E');
  const tmp = new THREE.Color();

  for (let i = 0; i < pos.count; i += 1) {
    const px = pos.getX(i);
    const py = pos.getY(i);
    const pz = pos.getZ(i);
    const tY = py / spec.height;
    const ridge = 0.86 + 0.24 * Math.sin(Math.atan2(pz, px) * 3.0 + spec.seed);
    pos.setXYZ(i, px * spec.radiusX * ridge, py, pz * spec.radiusZ * ridge);

    if (tY > 0.56) {
      tmp.copy(cBlueIce).lerp(cSnow, Math.min(1, (tY - 0.56) / 0.24));
    } else {
      tmp.copy(cRock).lerp(cBlueIce, Math.min(1, tY / 0.56));
    }
    cols[i * 3] = tmp.r;
    cols[i * 3 + 1] = tmp.g;
    cols[i * 3 + 2] = tmp.b;
  }

  geo.rotateY(spec.rotY);
  geo.translate(spec.x, -4.0, spec.z);
  geo.setAttribute('color', new THREE.BufferAttribute(cols, 3));
  geo.computeVertexNormals();
  return geo;
}

export function buildIceKingdomSnowMountains(): THREE.Mesh {
  const parts = ICE_KINGDOM_SNOW_PEAK_SPECS.map((s) => createSnowPeakPart(s));
  const mesh = new THREE.Mesh(
    safeMerge(parts, true),
    new THREE.MeshStandardMaterial({
      color: '#FFFFFF',
      vertexColors: true,
      roughness: 0.78,
      metalness: 0.04,
    }),
  );
  mesh.name = 'ik_snow_mountains';
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  return mesh;
}

/**
 * 7. 外围冰崖岩体（单 Draw Call）
 */
function createIceCliffPart(spec: IceKingdomIceCliffSpec): THREE.BufferGeometry {
  const geo = new THREE.CylinderGeometry(0.45, 1.0, spec.height, 8, 3);
  geo.translate(0, spec.height * 0.5, 0);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i += 1) {
    const px = pos.getX(i);
    const py = pos.getY(i);
    const pz = pos.getZ(i);
    const n = 0.85 + 0.26 * Math.sin(Math.atan2(pz, px) * 3.0 + spec.seed + py * 0.06);
    pos.setXYZ(i, px * spec.radiusX * n, py, pz * spec.radiusZ * n);
  }
  geo.rotateY(spec.rotY);
  geo.translate(spec.x, -2.0, spec.z);
  geo.computeVertexNormals();
  return geo;
}

export function buildIceKingdomPerimeterCliffs(textures: IceKingdomTextureBundle): THREE.Mesh {
  const parts = ICE_KINGDOM_PERIMETER_CLIFF_SPECS.map((s) => createIceCliffPart(s));
  const mesh = new THREE.Mesh(
    safeMerge(parts, false),
    new THREE.MeshStandardMaterial({
      color: '#CFE8F7',
      map: textures.iceCliffColor,
      roughness: 0.62,
      metalness: 0.08,
    }),
  );
  mesh.name = 'ik_perimeter_cliffs';
  mesh.receiveShadow = true;
  mesh.castShadow = false;
  return mesh;
}

/**
 * 8. 3 种差异化冰晶簇几何体 + 覆雪松树 + 冰晶树 + 冰岩 + 低矮雪灌木（全部用于 InstancedMesh）
 */
export function createCrystalSpireClusterGeo(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  pushTransformed(parts, new THREE.ConeGeometry(0.65, 4.4, 6), [0, 2.1, 0], [0.06, 0.2, -0.05]);
  pushTransformed(parts, new THREE.ConeGeometry(0.45, 2.8, 5), [0.68, 1.3, 0.3], [0.22, 0.8, -0.35]);
  pushTransformed(parts, new THREE.ConeGeometry(0.42, 2.4, 5), [-0.62, 1.1, -0.2], [-0.18, 1.4, 0.34]);
  return safeMerge(parts, false);
}

export function createCrystalFanClusterGeo(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  for (let i = -2; i <= 2; i += 1) {
    const h = 3.2 - Math.abs(i) * 0.52;
    pushTransformed(parts, new THREE.ConeGeometry(0.38, h, 5), [i * 0.42, h * 0.45, (i % 2) * 0.2], [0.08, i * 0.3, -i * 0.24]);
  }
  return safeMerge(parts, false);
}

export function createCrystalLowShardGeo(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  pushTransformed(parts, new THREE.OctahedronGeometry(0.75, 0), [0, 0.55, 0], [0.2, 0.4, 0.1], [0.8, 1.45, 0.75]);
  pushTransformed(parts, new THREE.OctahedronGeometry(0.48, 0), [0.58, 0.32, 0.32], [0.3, 0.9, -0.4], [0.7, 1.25, 0.7]);
  return safeMerge(parts, false);
}

export function createSnowPineGeo(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  // 树干
  pushTransformed(parts, new THREE.CylinderGeometry(0.28, 0.4, 2.4, 6), [0, 1.2, 0], [0, 0, 0], [1, 1, 1], '#6B5546');
  // 三层苍青松冠 + 顶部积雪帽
  const tiers = [
    { y: 2.8, r: 2.4, h: 3.1, snowR: 1.95 },
    { y: 4.9, r: 1.9, h: 2.8, snowR: 1.5 },
    { y: 6.7, r: 1.35, h: 2.5, snowR: 1.05 },
  ];
  for (const t of tiers) {
    pushTransformed(parts, new THREE.ConeGeometry(t.r, t.h, 7, 1), [0, t.y, 0], [0, 0.3, 0], [1, 1, 1], '#4A7A8C');
    pushTransformed(parts, new THREE.ConeGeometry(t.snowR, t.h * 0.58, 7, 1), [0, t.y + t.h * 0.27, 0], [0, 0.3, 0], [1, 1, 1], '#F1F8FF');
  }
  return safeMerge(parts, true);
}

export function createCrystalTreeGeo(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  pushTransformed(parts, new THREE.CylinderGeometry(0.18, 0.32, 3.6, 6), [0, 1.8, 0], [0, 0, 0], [1, 1, 1], '#B8DDF2');
  pushTransformed(parts, new THREE.OctahedronGeometry(1.75, 0), [0, 4.1, 0], [0.1, 0.4, 0.1], [1.05, 1.35, 1.05], '#9AE6FF');
  pushTransformed(parts, new THREE.OctahedronGeometry(1.15, 0), [0.85, 3.5, 0.4], [0.2, 0.9, -0.3], [0.9, 1.15, 0.9], '#D6F6FF');
  pushTransformed(parts, new THREE.OctahedronGeometry(1.05, 0), [-0.75, 3.6, -0.4], [-0.2, 1.2, 0.3], [0.85, 1.1, 0.85], '#7DD3FC');
  return safeMerge(parts, true);
}

export function createIceBoulderGeo(): THREE.BufferGeometry {
  const geo = new THREE.DodecahedronGeometry(1.0, 0);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i += 1) {
    const px = pos.getX(i);
    const py = pos.getY(i);
    const pz = pos.getZ(i);
    const s = 0.86 + Math.abs(Math.sin(px * 2.1 + pz * 1.7)) * 0.25;
    pos.setXYZ(i, px * s, py * 0.72 * s + 0.42, pz * s);
  }
  geo.computeVertexNormals();
  return geo;
}

export function createSnowShrubGeo(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  pushTransformed(parts, new THREE.DodecahedronGeometry(0.65, 0), [0, 0.38, 0], [0, 0.2, 0], [1.2, 0.72, 1.1], '#73A6BA');
  pushTransformed(parts, new THREE.DodecahedronGeometry(0.45, 0), [0, 0.62, 0], [0, 0.8, 0], [1.1, 0.45, 1.0], '#EFF8FF');
  return safeMerge(parts, true);
}

/**
 * 9. 终点 Ø40m BOSS 场地「冰冠王庭」地面镶嵌圆环（完全平坦无障碍）
 */
export function buildIceKingdomBossArenaRing(): THREE.Mesh {
  const geo = new THREE.RingGeometry(
    ICE_KINGDOM_BOSS_ARENA.radius - 0.85,
    ICE_KINGDOM_BOSS_ARENA.radius + 0.25,
    56,
  );
  geo.rotateX(-Math.PI / 2);
  const mat = new THREE.MeshStandardMaterial({
    color: '#7DD3FC',
    emissive: '#38BDF8',
    emissiveIntensity: 0.24,
    roughness: 0.25,
    metalness: 0.35,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'ik_boss_arena_ring';
  mesh.position.set(
    ICE_KINGDOM_BOSS_ARENA.center.x,
    ICE_KINGDOM_BOSS_ARENA.center.y + 0.06,
    ICE_KINGDOM_BOSS_ARENA.center.z,
  );
  mesh.receiveShadow = true;
  return mesh;
}

/**
 * 10. 第 06 区域传送门预留石门（无传送触发逻辑）
 */
export function buildIceKingdomPortalArch(textures: IceKingdomTextureBundle): {
  group: THREE.Group;
  update(elapsedSec: number): void;
  dispose(): void;
} {
  const group = new THREE.Group();
  group.name = 'ik_portal_r06';
  const parts: THREE.BufferGeometry[] = [];
  for (const side of [-1, 1]) {
    pushTransformed(parts, new THREE.CylinderGeometry(0.75, 1.05, 7.6, 7), [side * 3.1, 3.8, 0]);
  }
  pushTransformed(parts, new THREE.TorusGeometry(3.1, 0.55, 6, 16, Math.PI), [0, 7.4, 0]);
  pushTransformed(parts, new THREE.CylinderGeometry(4.4, 4.9, 0.48, 12), [0, 0.24, 0]);

  const frameMesh = new THREE.Mesh(
    safeMerge(parts, false),
    new THREE.MeshStandardMaterial({
      color: '#DDF2FD',
      map: textures.castleStoneColor,
      roughness: 0.36,
      metalness: 0.2,
    }),
  );
  frameMesh.castShadow = true;
  frameMesh.receiveShadow = true;

  const veilGeo = new THREE.CircleGeometry(2.75, 24);
  const veilMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
    },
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
        vec2 p = (vUv - 0.5) * 2.0;
        float r = length(p);
        float swirl = 0.5 + 0.5 * sin(r * 10.0 - uTime * 2.2 + atan(p.y, p.x) * 3.0);
        vec3 c1 = vec3(0.55, 0.85, 1.0);
        vec3 c2 = vec3(0.74, 0.62, 0.98);
        vec3 col = mix(c1, c2, swirl * 0.65);
        float alpha = (1.0 - smoothstep(0.65, 1.0, r)) * (0.48 + 0.14 * swirl);
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });
  const veil = new THREE.Mesh(veilGeo, veilMat);
  veil.position.set(0, 4.9, 0);

  group.add(frameMesh, veil);
  const py = sampleIceKingdomRenderedSurface(
    ICE_KINGDOM_PORTAL_SPEC.position.x,
    ICE_KINGDOM_PORTAL_SPEC.position.z,
  );
  group.position.set(ICE_KINGDOM_PORTAL_SPEC.position.x, py, ICE_KINGDOM_PORTAL_SPEC.position.z);
  group.rotation.y = ICE_KINGDOM_PORTAL_SPEC.rotY;

  return {
    group,
    update(elapsedSec: number) {
      veilMat.uniforms.uTime.value = elapsedSec;
    },
    dispose() {
      veilGeo.dispose();
      veilMat.dispose();
    },
  };
}

/**
 * 11. 4 处冰晶检查点标记
 */
export function buildIceKingdomCheckpointMarkers(): THREE.Group {
  const group = new THREE.Group();
  group.name = 'ik_checkpoints';
  const parts: THREE.BufferGeometry[] = [];
  for (const cp of ICE_KINGDOM_CHECKPOINT_SPECS) {
    const cy = Math.max(cp.y, sampleIceKingdomRenderedSurface(cp.x, cp.z));
    pushTransformed(parts, new THREE.CylinderGeometry(1.1, 1.25, 0.14, 12), [cp.x, cy + 0.05, cp.z]);
    pushTransformed(parts, new THREE.OctahedronGeometry(0.42, 0), [cp.x + 2.5, cy + 1.4, cp.z], [0, 0.5, 0], [0.75, 1.4, 0.75]);
  }
  const mesh = new THREE.Mesh(
    safeMerge(parts, false),
    new THREE.MeshStandardMaterial({
      color: '#BAE6FD',
      emissive: '#38BDF8',
      emissiveIntensity: 0.35,
      roughness: 0.2,
      metalness: 0.3,
    }),
  );
  mesh.receiveShadow = true;
  group.add(mesh);
  return group;
}

/**
 * 12. 轻柔飘雪粒子系统（完整覆盖 480×520m 地图及各阶梯高台，贴合局部地形高度，永不大面积落入地下）
 */
export function buildIceKingdomSnowfall(initialPreset: QualityPreset): {
  points: THREE.Points;
  update(elapsedSec: number): void;
  applyQuality(preset: QualityPreset): void;
  dispose(): void;
} {
  const maxPoints = 320;
  const fallSpanY = 38.0;
  const positions = new Float32Array(maxPoints * 3);
  const baseX = new Float32Array(maxPoints);
  const baseZ = new Float32Array(maxPoints);
  const groundY = new Float32Array(maxPoints);
  const speedY = new Float32Array(maxPoints);
  const phase = new Float32Array(maxPoints);

  const spanX = ICE_KINGDOM_WORLD_BOUNDS.maxX - ICE_KINGDOM_WORLD_BOUNDS.minX;
  const spanZ = ICE_KINGDOM_WORLD_BOUNDS.maxZ - ICE_KINGDOM_WORLD_BOUNDS.minZ;
  const centerX = (ICE_KINGDOM_WORLD_BOUNDS.minX + ICE_KINGDOM_WORLD_BOUNDS.maxX) * 0.5;
  const centerZ = (ICE_KINGDOM_WORLD_BOUNDS.minZ + ICE_KINGDOM_WORLD_BOUNDS.maxZ) * 0.5;

  for (let i = 0; i < maxPoints; i += 1) {
    const s1 = Math.sin(i * 12.9898) * 43758.5453;
    const s2 = Math.sin(i * 78.233) * 43758.5453;
    const r1 = s1 - Math.floor(s1);
    const r2 = s2 - Math.floor(s2);
    baseX[i] = centerX + (r1 - 0.5) * spanX * 0.96;
    baseZ[i] = centerZ + (r2 - 0.5) * spanZ * 0.96;
    groundY[i] = Math.max(
      ICE_KINGDOM_LAKE.deckY,
      sampleIceKingdomRenderedSurface(baseX[i], baseZ[i]),
    );
    positions[i * 3] = baseX[i];
    positions[i * 3 + 1] = groundY[i] + 1.0 + (i % 37);
    positions[i * 3 + 2] = baseZ[i];
    speedY[i] = 1.15 + (i % 5) * 0.28;
    phase[i] = i * 0.41;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.computeBoundingSphere();
  const mat = new THREE.PointsMaterial({
    color: '#F4FBFF',
    size: 0.72,
    transparent: true,
    opacity: 0.78,
    depthWrite: false,
    sizeAttenuation: true,
  });
  const points = new THREE.Points(geo, mat);
  points.name = 'ik_snowfall_particles';
  points.renderOrder = 4;
  points.frustumCulled = false;

  const applyQuality = (preset: QualityPreset) => {
    const count =
      preset.tier === 'low' ? 80 : preset.tier === 'medium' ? 150 : preset.tier === 'high' ? 230 : maxPoints;
    geo.setDrawRange(0, count);
  };
  applyQuality(initialPreset);

  return {
    points,
    update(elapsedSec: number) {
      const attr = geo.attributes.position as THREE.BufferAttribute;
      const arr = attr.array as Float32Array;
      const activeCount = geo.drawRange.count;
      for (let i = 0; i < activeCount; i += 1) {
        const y =
          groundY[i] + 0.8 + fallSpanY - ((elapsedSec * speedY[i] + phase[i] * 8.0) % fallSpanY);
        arr[i * 3] = baseX[i] + Math.sin(elapsedSec * 0.55 + phase[i]) * 2.4;
        arr[i * 3 + 1] = y;
        arr[i * 3 + 2] = baseZ[i] + Math.cos(elapsedSec * 0.4 + phase[i]) * 1.8;
      }
      attr.needsUpdate = true;
    },
    applyQuality,
    dispose() {
      geo.dispose();
      mat.dispose();
    },
  };
}

export function getIceKingdomTemporaryAssetRegistry(counts: {
  spires: number;
  fans: number;
  shards: number;
  snowPines: number;
  crystalTrees: number;
  boulders: number;
  shrubs: number;
}): TemporaryAssetRecord[] {
  return [
    {
      key: 'ik_ice_castle',
      label: '宏伟冰雪城堡（冰晶王城）',
      category: 'structure',
      replaceableByGlb: '/assets/models/ice_kingdom/ice_castle.glb',
      instanced: false,
      instanceCount: 1,
    },
    {
      key: ICE_KINGDOM_LAKESIDE_DRAGON.id,
      label: '冰封骨龙（湖畔西岬）',
      category: 'structure',
      replaceableByGlb: ICE_KINGDOM_LAKESIDE_DRAGON.glbPath,
      instanced: false,
      instanceCount: 1,
    },
    {
      key: ICE_KINGDOM_LAKESIDE_LICH.id,
      label: '巫妖王（湖畔东岬）',
      category: 'structure',
      replaceableByGlb: ICE_KINGDOM_LAKESIDE_LICH.glbPath,
      instanced: false,
      instanceCount: 1,
    },
    {
      key: 'ik_giant_ice_waterfall',
      label: '巨型多层冰瀑布',
      category: 'environment',
      replaceableByGlb: '/assets/models/ice_kingdom/ice_waterfall.glb',
      instanced: false,
      instanceCount: 1,
    },
    {
      key: 'ik_ice_cave',
      label: '寒晶冰洞与导光通道',
      category: 'structure',
      replaceableByGlb: '/assets/models/ice_kingdom/ice_cave.glb',
      instanced: false,
      instanceCount: 1,
    },
    {
      key: 'ik_crystal_spires',
      label: '大型冰晶簇',
      category: 'prop',
      replaceableByGlb: '/assets/models/ice_kingdom/crystal_spire.glb',
      instanced: true,
      instanceCount: counts.spires,
    },
    {
      key: 'ik_crystal_fans',
      label: '扇形冰晶群',
      category: 'prop',
      replaceableByGlb: '/assets/models/ice_kingdom/crystal_fan.glb',
      instanced: true,
      instanceCount: counts.fans,
    },
    {
      key: 'ik_crystal_shards',
      label: '低矮碎晶簇',
      category: 'prop',
      replaceableByGlb: '/assets/models/ice_kingdom/crystal_shard.glb',
      instanced: true,
      instanceCount: counts.shards,
    },
    {
      key: 'ik_snow_pines',
      label: '覆雪松树',
      category: 'vegetation',
      replaceableByGlb: '/assets/models/ice_kingdom/snow_pine.glb',
      instanced: true,
      instanceCount: counts.snowPines,
    },
    {
      key: 'ik_crystal_trees',
      label: '冰晶树',
      category: 'vegetation',
      replaceableByGlb: '/assets/models/ice_kingdom/crystal_tree.glb',
      instanced: true,
      instanceCount: counts.crystalTrees,
    },
    {
      key: 'ik_ice_boulders',
      label: '覆雪冰岩',
      category: 'prop',
      replaceableByGlb: '/assets/models/ice_kingdom/ice_boulder.glb',
      instanced: true,
      instanceCount: counts.boulders,
    },
    {
      key: 'ik_snow_shrubs',
      label: '雪地灌木',
      category: 'vegetation',
      replaceableByGlb: '/assets/models/ice_kingdom/snow_shrub.glb',
      instanced: true,
      instanceCount: counts.shrubs,
    },
  ];
}
