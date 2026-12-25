import type { Vec3Tuple } from '../../data/types.ts';

/**
 * 冰冠堡垒轻量核心高度与角斗场常量（独立于 90KB 家具布局表，避免首屏/公共数据模块被拖入大体积分包）
 */
export const FLOOR_HEIGHTS = {
  F1: 0.0,
  F2: 11.0,
  F3: 21.0,
  F4: 31.0,
  F5: 41.0,
  F1_CEILING: 11.0,
  ATRIUM_CEILING: 21.0,
  F2_CEILING: 21.0,
  F3_CEILING: 31.0,
  F4_ROOF: 39.85,
} as const;

export const ICE_CROWN_BOSS_ARENA = {
  name: '冰冠角斗场',
  center: { x: 0, y: FLOOR_HEIGHTS.F5, z: 0 } as Vec3Tuple,
  walkableRadius: 31.0,
  clearCombatRadius: 27.0,
  diameter: 62.0,
  reservedBossAnchor: { x: 0, y: FLOOR_HEIGHTS.F5, z: -14.0 } as Vec3Tuple,
  thronePosition: { x: 0, y: FLOOR_HEIGHTS.F5 + 0.9, z: -28.8 } as Vec3Tuple,
} as const;
