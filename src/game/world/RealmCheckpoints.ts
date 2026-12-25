import {
  AMBER_CANYON_LAYOUT,
  AZURE_SEA_ARCHIPELAGO_LAYOUT,
  CRYSTAL_DEW_FOREST_LAYOUT,
  HEAVENFALL_VALLEY_LAYOUT,
  ICE_KINGDOM_LAYOUT,
  LAKE_SECRET_LAYOUT,
  SKY_REALM_LAYOUT,
  SKY_TEMPLE_LAYOUT,
  STELLAR_DUNE_SANCTUARY_LAYOUT,
} from '../../data/realms.data.ts';
import type { RealmId, Vec3Tuple } from '../../data/types.ts';
import type { CollisionWorld } from '../../engine/collision/CollisionWorld.ts';
import { FLOOR_HEIGHTS } from '../../realms/ice_crown_fortress/IceCrownConstants.ts';

export interface RealmCheckpointEntry {
  readonly id: string;
  readonly name: string;
  readonly position: Vec3Tuple;
}

const ICE_CROWN_FORTRESS_CHECKPOINTS: readonly RealmCheckpointEntry[] = [
  { id: 'cp_ic_f1_entry', name: '1F 王座大厅入口', position: { x: 0, y: FLOOR_HEIGHTS.F1, z: 54 } },
  { id: 'cp_ic_f1_stair', name: '1F 东翼旋梯前厅', position: { x: 35, y: FLOOR_HEIGHTS.F1, z: -28 } },
  { id: 'cp_ic_f2_gallery', name: '2F 王室长廊', position: { x: 0, y: FLOOR_HEIGHTS.F2, z: 30 } },
  { id: 'cp_ic_f3_hall', name: '3F 中央十字大厅', position: { x: 0, y: FLOOR_HEIGHTS.F3, z: 0 } },
  { id: 'cp_ic_f4_observatory', name: '4F 天空观星台', position: { x: 0, y: FLOOR_HEIGHTS.F4, z: 8 } },
  { id: 'cp_ic_f4_crown_stair', name: '4F 冰冠旋梯前厅', position: { x: 32, y: FLOOR_HEIGHTS.F4, z: -2 } },
];

export const REALM_CHECKPOINTS: Readonly<Record<RealmId, readonly RealmCheckpointEntry[]>> = {
  lake_secret: LAKE_SECRET_LAYOUT.checkpoints,
  whisper_meadow: HEAVENFALL_VALLEY_LAYOUT.checkpoints,
  crystal_grove: CRYSTAL_DEW_FOREST_LAYOUT.checkpoints,
  amber_canyon: AMBER_CANYON_LAYOUT.checkpoints,
  frost_mirror: ICE_KINGDOM_LAYOUT.checkpoints,
  moonlit_marsh: ICE_CROWN_FORTRESS_CHECKPOINTS,
  coral_coast: AZURE_SEA_ARCHIPELAGO_LAYOUT.checkpoints,
  starlight_ruins: STELLAR_DUNE_SANCTUARY_LAYOUT.checkpoints,
  sky_realm: SKY_REALM_LAYOUT.checkpoints,
  cloud_terrace: SKY_TEMPLE_LAYOUT.checkpoints,
};

export interface ResolvedRespawnPoint {
  readonly id: string;
  readonly name: string;
  readonly position: { x: number; y: number; z: number };
}

/**
 * 计算当前主角位置最近的检查点（使用含高度权重的 3D 距离，适配 5 层室内冰冠堡垒与高差地形）。
 * 返回经过 CollisionWorld.sampleGround 贴地校正的安全复活坐标。
 */
export function findNearestCheckpoint(
  realmId: RealmId,
  heroPos: { x: number; y: number; z: number },
  collisionWorld: CollisionWorld | null,
  fallbackSpawn: { x: number; y: number; z: number },
): ResolvedRespawnPoint {
  const list = REALM_CHECKPOINTS[realmId];
  if (!list || list.length === 0) {
    const y = collisionWorld
      ? collisionWorld.sampleGround(fallbackSpawn.x, fallbackSpawn.z, fallbackSpawn.y).height
      : fallbackSpawn.y;
    return {
      id: `${realmId}_spawn`,
      name: '区域起始营地',
      position: { x: fallbackSpawn.x, y, z: fallbackSpawn.z },
    };
  }

  let best = list[0];
  let bestScore = Infinity;
  // 高度差权重 2.2，确保多层建筑（冰冠堡垒）优先匹配同层检查点
  const verticalWeight = realmId === 'moonlit_marsh' ? 3.5 : 1.6;
  for (let i = 0; i < list.length; i += 1) {
    const cp = list[i];
    const dx = cp.position.x - heroPos.x;
    const dy = (cp.position.y - heroPos.y) * verticalWeight;
    const dz = cp.position.z - heroPos.z;
    const distSq = dx * dx + dy * dy + dz * dz;
    if (distSq < bestScore) {
      bestScore = distSq;
      best = cp;
    }
  }

  let resolvedY = best.position.y;
  if (collisionWorld) {
    const sample = collisionWorld.sampleGround(best.position.x, best.position.z, best.position.y);
    if (sample.walkable && Number.isFinite(sample.height)) {
      resolvedY = sample.height;
    }
  }

  return {
    id: best.id,
    name: best.name,
    position: {
      x: best.position.x,
      y: resolvedY,
      z: best.position.z,
    },
  };
}
