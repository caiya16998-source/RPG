import * as THREE from 'three';
import {
  ICE_KINGDOM_CAVE,
  ICE_KINGDOM_LAKE,
  getIceKingdomLakeNormDist,
  queryIceKingdomCave,
} from './IceKingdomRoute.ts';
import type { IceKingdomTextureBundle } from './IceKingdomTextures.ts';
import {
  ICE_KINGDOM_TERRAIN_MESH_SPEC,
  ICE_KINGDOM_WORLD_BOUNDS,
  clampIceTerrain,
  fbm2DIceTerrain,
  iceKingdomTerrainSampler,
  sampleIceKingdomRenderedSurface,
  sampleIceKingdomTerrain,
  sampleIceKingdomTerrainSlopeDeg,
  smoothstepIceTerrain,
} from './IceKingdomTerrainSampler.ts';

export {
  ICE_KINGDOM_TERRAIN_MESH_SPEC,
  ICE_KINGDOM_WORLD_BOUNDS,
  iceKingdomTerrainSampler,
  sampleIceKingdomRenderedSurface,
  sampleIceKingdomTerrain,
  sampleIceKingdomTerrainSlopeDeg,
};

/**
 * 构建冰雪王国彩色顶点地形网格（明亮雪白、冰川淡蓝、青灰冰崖、压实淡银雪路）
 */
export function buildIceKingdomTerrainMesh(textures: IceKingdomTextureBundle): THREE.Mesh {
  const { width, depth, centerX, centerZ, segmentsX, segmentsZ } = ICE_KINGDOM_TERRAIN_MESH_SPEC;
  const geo = new THREE.PlaneGeometry(width, depth, segmentsX, segmentsZ);
  geo.rotateX(-Math.PI / 2);

  const pos = geo.attributes.position as THREE.BufferAttribute;
  const colors = new Float32Array(pos.count * 3);

  const cSnowBright = new THREE.Color('#F5FAFF');
  const cSnowShadow = new THREE.Color('#CFE4F5');
  const cRoadPacked = new THREE.Color('#C4E0F2');
  const cGlacierBlue = new THREE.Color('#7FC0E6');
  const cCliffSlate = new THREE.Color('#6E97BA');
  const cLakeBed = new THREE.Color('#2E7FA6');
  const cCaveFloor = new THREE.Color('#9AD6F2');
  const tmp = new THREE.Color();
  const tmpCliff = new THREE.Color();

  for (let i = 0; i < pos.count; i += 1) {
    const lx = pos.getX(i);
    const lz = pos.getZ(i);
    const wx = lx + centerX;
    const wz = lz + centerZ;
    const sample = sampleIceKingdomTerrain(wx, wz);
    const h = sample.height;
    pos.setXYZ(i, wx, h, wz);

    const slopeDeg = sampleIceKingdomTerrainSlopeDeg(wx, wz);
    const drift = fbm2DIceTerrain(wx * 0.04 + 1.2, wz * 0.04 - 0.8);

    // 默认雪地起伏色（雪白与柔和冰蓝层次，避免死白平涂）
    tmp.copy(cSnowShadow).lerp(cSnowBright, clampIceTerrain(0.35 + drift * 0.72, 0, 1));

    // 冰湖深床
    const lakeD = getIceKingdomLakeNormDist(wx, wz);
    if (lakeD < 1.15 && h < ICE_KINGDOM_LAKE.levelY) {
      const depthT = clampIceTerrain((ICE_KINGDOM_LAKE.levelY - h) / 4.2, 0, 1);
      tmp.lerp(cLakeBed, 0.45 + depthT * 0.5);
    }

    // 陡坡/冰崖露出晶蓝岩壁与冰川层纹（复用 tmpCliff 避免 4.3 万次顶点循环堆分配）
    if (slopeDeg > 20) {
      const steepT = smoothstepIceTerrain(20, 46, slopeDeg);
      const strata = 0.5 + 0.5 * Math.sin(h * 1.15 + drift * 2.5);
      tmpCliff.copy(cGlacierBlue).lerp(cCliffSlate, strata * 0.65);
      tmp.lerp(tmpCliff, steepT * 0.88);
    }

    // 主路线与冰洞道路呈现清晰淡冰蓝压实雪径引导
    if (sample.surfaceType === 'road') {
      const caveQ = queryIceKingdomCave(wx, wz);
      if (caveQ.dist < ICE_KINGDOM_CAVE.tunnelHalfWidth + 0.8) {
        tmp.lerp(cCaveFloor, 0.62);
      } else {
        tmp.lerp(cRoadPacked, 0.55);
      }
    } else if (sample.surfaceType === 'platform' || sample.surfaceType === 'island') {
      tmp.lerp(cSnowBright, 0.35);
    }

    colors[i * 3] = tmp.r;
    colors[i * 3 + 1] = tmp.g;
    colors[i * 3 + 2] = tmp.b;
  }

  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  geo.computeBoundingSphere();

  const mat = new THREE.MeshStandardMaterial({
    color: '#FFFFFF',
    vertexColors: true,
    map: textures.snowGroundColor,
    bumpMap: textures.snowGroundBump,
    bumpScale: 0.08,
    roughness: 0.72,
    metalness: 0.04,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'ice_kingdom_terrain';
  mesh.receiveShadow = true;
  mesh.castShadow = false;
  return mesh;
}
