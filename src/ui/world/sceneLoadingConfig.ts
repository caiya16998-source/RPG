import { DREAMLAND_REALMS, REALM_BY_ID } from '../../data/realms.data.ts';
import {
  ICE_CROWN_FORTRESS_CONFIG,
  ICE_CROWN_FORTRESS_SCENE_ID,
  type SceneViewId,
} from '../../data/sceneViewTypes.ts';
import type { RealmConfig } from '../../data/types.ts';

export interface RealmLoadProgress {
  /** 0–100 真实加载阶段百分比 */
  percent: number;
  /** 当前加载步骤简短提示 */
  stageLabel: string;
}

export interface SceneLoadingVisual {
  readonly imageUrl: string;
  readonly fallbackUrl: string;
  readonly altText: string;
}

const FALLBACK_LOADING_BG = '/assets/world-map-bg.jpg';

const LOADING_VISUALS_BY_REALM: Readonly<Record<SceneViewId, SceneLoadingVisual>> = {
  lake_secret: {
    imageUrl: '/src/assets/images/loading_lake_waterfall_1798245460781.jpg',
    fallbackUrl: FALLBACK_LOADING_BG,
    altText: '湖泊秘境碧蓝湖畔、拱桥与远山倒影',
  },
  whisper_meadow: {
    imageUrl: '/src/assets/images/loading_lake_waterfall_1798245460781.jpg',
    fallbackUrl: FALLBACK_LOADING_BG,
    altText: '天瀑山谷三瀑汇潭与虹雾溪谷',
  },
  crystal_grove: {
    imageUrl: '/src/assets/images/loading_crystal_forest_1798245457112.jpg',
    fallbackUrl: FALLBACK_LOADING_BG,
    altText: '晶露森林洞口紫红松林与苔石拱桥',
  },
  amber_canyon: {
    imageUrl: '/src/assets/images/loading_amber_canyon_1798245460091.jpg',
    fallbackUrl: FALLBACK_LOADING_BG,
    altText: '琥珀风谷暖金岩壁与悬空木栈道',
  },
  frost_mirror: {
    imageUrl: '/src/assets/images/loading_ice_kingdom_1798245461840.jpg',
    fallbackUrl: FALLBACK_LOADING_BG,
    altText: '冰雪王国冰湖裂纹、冰瀑布与晶雪城堡',
  },
  moonlit_marsh: {
    imageUrl: '/src/assets/images/loading_ice_kingdom_1798245461840.jpg',
    fallbackUrl: FALLBACK_LOADING_BG,
    altText: '冰冠堡垒高耸晶冰王宫与冰雪尖塔',
  },
  [ICE_CROWN_FORTRESS_SCENE_ID]: {
    imageUrl: '/src/assets/images/loading_ice_kingdom_1798245461840.jpg',
    fallbackUrl: FALLBACK_LOADING_BG,
    altText: '冰冠堡垒高耸晶冰王宫与冰雪尖塔',
  },
  coral_coast: {
    imageUrl: '/src/assets/images/loading_azure_archipelago_1798245462214.jpg',
    fallbackUrl: FALLBACK_LOADING_BG,
    altText: '碧海群岛珊瑚浅滩、海蚀拱岩与白石灯塔',
  },
  starlight_ruins: {
    imageUrl: '/src/assets/images/loading_amber_canyon_1798245460091.jpg',
    fallbackUrl: FALLBACK_LOADING_BG,
    altText: '星沙圣域金色沙海、白石遗迹与高空石桥',
  },
  sky_realm: {
    imageUrl: '/src/assets/images/loading_sky_temple_1798245461537.jpg',
    fallbackUrl: FALLBACK_LOADING_BG,
    altText: '天空之境悬浮岛屿与云海石桥',
  },
  cloud_terrace: {
    imageUrl: '/src/assets/images/loading_sky_temple_1798245461537.jpg',
    fallbackUrl: FALLBACK_LOADING_BG,
    altText: '天空神殿星环穹顶与远古圣域',
  },
};

export const SCENE_LOADING_TIPS: readonly string[] = [
  '地面出现青绿色安全圈时，务必在倒计时结束前站入圈内，可规避必杀技伤害。',
  '部分首领技能无法被打断，但只要在预警期间跑出范围或及时翻滚即可完全躲开。',
  '攻击或格挡可积攒星辉暴击能量，满槽后可释放高爆发终结技打破僵局。',
  '切换至新区域时，主角会自动换上对应该秘境主题的探索礼装。',
  '首领战中可随时点击血条旁的战术按钮，重新查看当前首领的专属机制与应对提示。',
  '进入二、三阶段时首领减伤会明显提高，保持耐心观察动作前摇与预警圈更稳妥。',
  '击败该区域首领后，附近秘境传送门将永久激活，方便随时往返探索。',
] as const;

export function resolveRealmLoadingConfig(realmId: SceneViewId): RealmConfig {
  if (realmId === ICE_CROWN_FORTRESS_SCENE_ID || realmId === 'moonlit_marsh') {
    return ICE_CROWN_FORTRESS_CONFIG;
  }
  return REALM_BY_ID[realmId] ?? DREAMLAND_REALMS[0];
}

export function resolveSceneLoadingVisual(realmId: SceneViewId): SceneLoadingVisual {
  return LOADING_VISUALS_BY_REALM[realmId] ?? LOADING_VISUALS_BY_REALM.lake_secret;
}

export function pickSceneLoadingTip(realmOrder: number, seedOffset = 0): string {
  const idx = Math.abs(Math.floor(realmOrder - 1 + seedOffset)) % SCENE_LOADING_TIPS.length;
  return SCENE_LOADING_TIPS[idx] ?? SCENE_LOADING_TIPS[0];
}
