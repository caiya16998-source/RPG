import type { RealmConfig } from './types.ts';

export const ICE_CROWN_FORTRESS_SCENE_ID = 'ice_crown_fortress' as const;
export type SceneViewId = RealmConfig['id'] | typeof ICE_CROWN_FORTRESS_SCENE_ID;

/**
 * SCENE 06：冰冠堡垒（Ice Crown Fortress）独立 3D 室内宫殿场景基础配置（轻量元数据，避免静态拉入 115KB 宫殿布局表）。
 */
export const ICE_CROWN_FORTRESS_CONFIG: RealmConfig = {
  id: 'moonlit_marsh',
  order: 6,
  name: '冰冠堡垒',
  subtitle: '五层冰雪石殿与高空冰冠角斗场',
  description:
    '《幻境之旅》五层宏伟实体白石冰雪王宫探索场景。自一楼王座大厅启程，经四座宽阔实心石砌旋梯逐层登临冰雪王廷议事区、王室居住与典藏区、宫廷膳房武备与高空观星层，最终抵达直径 62m 的冰冠角斗场。',
  implemented: true,
  isFinalRealm: false,
  recommendedLevel: [25, 30],
  difficultyMultiplier: 3.0,
  mapPosition: { x: 56, y: 36 },
  connectedTo: ['frost_mirror', 'coral_coast'],
  unlockRequirementRealmId: 'frost_mirror',
  costumeId: 'costume_moonlit_marsh',
  bgmAssetKey: 'bgm_moonlit_marsh',
  bossBgmAssetKey: 'bgm_boss_moonlit_marsh',
  normalEnemyId: 'ice_sentinel_knight',
  bossEnemyId: 'ice_crown_sovereign',
  theme: {
    skyTop: '#4A9EE2',
    skyBottom: '#EDF8FF',
    fogColor: '#DCEEFB',
    accentColor: '#38BDF8',
    waterColor: '#7FD8F5',
    sunColor: '#FFF9EC',
    groundTint: '#DCECF7',
  },
};
