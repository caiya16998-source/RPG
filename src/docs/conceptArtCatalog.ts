import { ENEMY_DEFINITIONS, S01_V2_ENEMY_DEFINITIONS } from '../data/enemies.data.ts';
import { DREAMLAND_REALMS } from '../data/realms.data.ts';
import { S02_BOSS_DEFINITION, S02_ENEMY_DEFINITIONS } from '../data/s02Enemies.data.ts';
import { S03_BOSS_DEFINITION, S03_ENEMY_DEFINITIONS } from '../data/s03Enemies.data.ts';
import { S04_BOSS_DEFINITION, S04_ENEMY_DEFINITIONS } from '../data/s04Enemies.data.ts';
import { S05_BOSS_DEFINITION, S05_ENEMY_DEFINITIONS } from '../data/s05Enemies.data.ts';
import type { EnemyDefinition, RealmId } from '../data/types.ts';
import { S01_V2_EXPECTED_COUNTS } from '../game/enemies/s01RosterV2.ts';
import { S02_EXPECTED_COUNTS } from '../game/enemies/s02Roster.ts';
import { S03_EXPECTED_COUNTS } from '../game/enemies/s03Roster.ts';
import { S04_EXPECTED_COUNTS } from '../game/enemies/s04Roster.ts';
import { S05_EXPECTED_COUNTS } from '../game/enemies/s05Roster.ts';

export type ConceptArtStatus = 'completed' | 'pending';
export type ConceptArtSceneCode = 'S01' | 'S02' | 'S03' | 'S04' | 'S05';
export type ConceptArtTier = 'normal' | 'elite' | 'boss';

export interface ConceptArtEntry {
  code: string;
  id: string;
  name: string;
  species: string;
  sceneCode: ConceptArtSceneCode;
  realmId: RealmId;
  realmName: string;
  tier: ConceptArtTier;
  level: number;
  maxHp: number;
  attack: number;
  defense: number;
  spawnCount: number;
  attackNames: string[];
  status: ConceptArtStatus;
  imageUrl?: string;
  aspectNote: string;
  plannedGlbPath: string;
  visualBrief: string;
}

export interface ConceptArtSceneSummary {
  sceneCode: ConceptArtSceneCode;
  realmId: RealmId;
  realmName: string;
  recommendedLevel: readonly [number, number];
  total: number;
  completed: number;
  pending: number;
  pendingMonsters: number;
  pendingBosses: number;
}

export interface ReservedRealmConceptNote {
  order: number;
  sceneCode: string;
  realmId: RealmId;
  realmName: string;
  subtitle: string;
  statusLabel: string;
}

export interface ConceptArtCatalog {
  entries: ConceptArtEntry[];
  scenes: ConceptArtSceneSummary[];
  reservedRealms: ReservedRealmConceptNote[];
  totals: {
    total: number;
    completed: number;
    pending: number;
    pendingNormal: number;
    pendingElite: number;
    pendingBoss: number;
  };
}

/** 当前工作区已归档完成的 5 张三视图概念图（均为 S01 湖泊秘境普通与精英怪物） */
const COMPLETED_CONCEPT_ART: Readonly<Record<string, { imageUrl: string; aspectNote: string }>> = {
  'S01-MON-001': {
    imageUrl: '/assets/concept-art/s01_mon_001.jpg',
    aspectNote: '正/侧/背三视图（高 1.1m，悬浮 0.45m）',
  },
  'S01-MON-002': {
    imageUrl: '/assets/concept-art/s01_mon_002.jpg',
    aspectNote: '正/侧/背三视图（苔甲水陆龟）',
  },
  'S01-MON-003': {
    imageUrl: '/assets/concept-art/s01_mon_003.jpg',
    aspectNote: '正/侧/背三视图（松林灵狐）',
  },
  'S01-ELITE-001': {
    imageUrl: '/assets/concept-art/s01_elite_001.jpg',
    aspectNote: '正/侧/背三视图（晶背岩龟守卫）',
  },
  'S01-ELITE-002': {
    imageUrl: '/assets/concept-art/s01_elite_002.jpg',
    aspectNote: '正/侧/背三视图（霜羽水鹭使者）',
  },
};

const VISUAL_BRIEFS: Readonly<Record<string, string>> = {
  'S01-BOSS-001': '深湖巨鳄：湖心岛霸主，巨颚鳞甲、深水蓝青配色，体长庞大含三阶段预警辨识特征。',
  'S02-MON-001': '溪铃石蛙：青瓷圆润雨蛙，背部半透明水滴共鸣囊与鹅卵石纹肚皮。',
  'S02-MON-002': '虹沫锦鲤灵：悬浮水雾锦鲤精怪，流光水缎尾鳍与虹泡环绕。',
  'S02-MON-003': '瀑崖翠岩蜥：敏锐攀岩晶蜥，脊背生翠绿晶刺与苔藓岩甲。',
  'S02-ELITE-001': '岩甲溪铃石蛙：体型更魁梧的玄岩重甲巨蛙，双拳裹覆重岩拳铠。',
  'S02-ELITE-002': '激流鸣涛鳞使：悬浮持刃的激流鳞卫，水月刃纹与旋涡水带环身。',
  'S02-BOSS-001': '瀑灵水蛟：东方无翼水灵龙蛟，青碧玉鳞、珊瑚分叉龙角、虹彩水雾鬓须。',
  'S03-MON-001': '暗夜露光精灵：晶露森林小精灵，星露光晕与藤叶披饰。',
  'S03-MON-002': '紫松棘狸：敏捷林狐/狸猫类巡林兽，紫松针棘毛与灵动扑爪。',
  'S03-MON-003': '洞窟萤晶甲虫：琥珀金短角与萤晶紫光甲壳的厚甲甲虫。',
  'S03-ELITE-001': '紫雾古石守卫：古老遗迹魔像，巨型晶槌与浮雕符文石铠。',
  'S03-ELITE-002': '森影晶角鹿：优雅精英灵鹿，高耸晶簇鹿角与森雾光尾。',
  'S03-BOSS-001': '古松守卫：远古紫松树王，盘根巨躯、符文石板肩甲与晶露林心核心。',
  'S04-MON-001': '砾石小犬：砂岩甲壳小犬，暖褐赤岩色块与琥珀色小背甲。',
  'S04-MON-002': '旋风沙鹞：悬停低空的峡谷猛禽，风纹羽翼与砂金冠羽。',
  'S04-MON-003': '流沙尘灵：风沙元素体，旋风下摆与浮空琥珀砾石环。',
  'S04-ELITE-001': '玄琥珀重甲兽：重型砂岩装甲巨兽，覆盖深色玄琥珀甲片与流星尾锤。',
  'S04-ELITE-002': '风谷图腾石卫：古代风谷石像，刻纹图腾柱身与风帆石刃。',
  'S04-BOSS-001': '琥珀岩龙：风域地龙霸主，岩翼、风舵尾锤与炽亮琥珀龙核。',
  'S05-MON-001': '霜绒雪球团：雪原毛球精怪，蓬松白蓝绒毛与小冰刺冠。',
  'S05-MON-002': '寒洞冰晶蝠：冰洞飞行生物，半透明冰棱翅翼与霜晶尖耳。',
  'S05-MON-003': '冰脊霜狼：极地掠食野兽，脊背冰刺、银蓝皮毛与锋利冰爪。',
  'S05-ELITE-001': '冰骸骨龙卫：远古冰封巨骸兽，寒晶肋骨与冰戟长尾。',
  'S05-ELITE-002': '霜角冰狼王：极地精英兽王，巨型分叉冰角、厚实雪鬃与霜环气场。',
  'S05-BOSS-001': '冰川巨灵王：冰冠王庭巨兽霸主，厚重冰甲重拳与冰晶王冠轮廓。',
};

const GLB_FALLBACK_PATHS: Readonly<Record<string, string>> = {
  'S01-MON-001': '/assets/models/lake_secret/s01_mon_001.glb',
  'S01-MON-002': '/assets/models/lake_secret/s01_mon_002.glb',
  'S01-MON-003': '/assets/models/lake_secret/s01_mon_003.glb',
  'S01-ELITE-001': '/assets/models/lake_secret/s01_elite_001.glb',
  'S01-ELITE-002': '/assets/models/lake_secret/s01_elite_002.glb',
  'S01-BOSS-001': '/assets/models/lake_secret/deep_lake_crocodile.glb',
};

function toEntry(
  def: EnemyDefinition,
  sceneCode: ConceptArtSceneCode,
  code: string,
  realmName: string,
  spawnCount: number,
): ConceptArtEntry {
  const done = COMPLETED_CONCEPT_ART[code];
  const tier: ConceptArtTier =
    def.kind === 'boss' || def.tier === 'boss'
      ? 'boss'
      : def.kind === 'elite' || def.tier === 'elite'
        ? 'elite'
        : 'normal';

  return {
    code,
    id: def.id,
    name: def.name,
    species: def.species,
    sceneCode,
    realmId: def.realmId,
    realmName,
    tier,
    level: def.level,
    maxHp: def.maxHp,
    attack: def.attack,
    defense: def.defense,
    spawnCount,
    attackNames: def.attacks.map((a) => a.name),
    status: done ? 'completed' : 'pending',
    imageUrl: done?.imageUrl,
    aspectNote: done?.aspectNote ?? '待制作正/侧/背三视图（统一净白/浅灰背景）',
    plannedGlbPath: def.plannedGlbPath ?? GLB_FALLBACK_PATHS[code] ?? '',
    visualBrief: VISUAL_BRIEFS[code] ?? `${def.name}（${def.species}）`,
  };
}

export function buildConceptArtCatalog(): ConceptArtCatalog {
  const s01Entries: ConceptArtEntry[] = [
    toEntry(S01_V2_ENEMY_DEFINITIONS['S01-MON-001'], 'S01', 'S01-MON-001', '湖泊秘境', S01_V2_EXPECTED_COUNTS.bySpecies['S01-MON-001']),
    toEntry(S01_V2_ENEMY_DEFINITIONS['S01-MON-002'], 'S01', 'S01-MON-002', '湖泊秘境', S01_V2_EXPECTED_COUNTS.bySpecies['S01-MON-002']),
    toEntry(S01_V2_ENEMY_DEFINITIONS['S01-MON-003'], 'S01', 'S01-MON-003', '湖泊秘境', S01_V2_EXPECTED_COUNTS.bySpecies['S01-MON-003']),
    toEntry(S01_V2_ENEMY_DEFINITIONS['S01-ELITE-001'], 'S01', 'S01-ELITE-001', '湖泊秘境', S01_V2_EXPECTED_COUNTS.bySpecies['S01-ELITE-001']),
    toEntry(S01_V2_ENEMY_DEFINITIONS['S01-ELITE-002'], 'S01', 'S01-ELITE-002', '湖泊秘境', S01_V2_EXPECTED_COUNTS.bySpecies['S01-ELITE-002']),
    toEntry(ENEMY_DEFINITIONS.deep_lake_croc, 'S01', 'S01-BOSS-001', '湖泊秘境', 1),
  ];

  const s02Entries: ConceptArtEntry[] = [
    ...Object.entries(S02_ENEMY_DEFINITIONS).map(([code, def]) =>
      toEntry(def, 'S02', code, '天瀑山谷', S02_EXPECTED_COUNTS.bySpecies[code as keyof typeof S02_EXPECTED_COUNTS.bySpecies]),
    ),
    toEntry(S02_BOSS_DEFINITION, 'S02', 'S02-BOSS-001', '天瀑山谷', 1),
  ];

  const s03Entries: ConceptArtEntry[] = [
    ...Object.entries(S03_ENEMY_DEFINITIONS).map(([code, def]) =>
      toEntry(def, 'S03', code, '晶露森林', S03_EXPECTED_COUNTS.bySpecies[code as keyof typeof S03_EXPECTED_COUNTS.bySpecies]),
    ),
    toEntry(S03_BOSS_DEFINITION, 'S03', 'S03-BOSS-001', '晶露森林', 1),
  ];

  const s04Entries: ConceptArtEntry[] = [
    ...Object.entries(S04_ENEMY_DEFINITIONS).map(([code, def]) =>
      toEntry(def, 'S04', code, '琥珀风谷', S04_EXPECTED_COUNTS.bySpecies[code as keyof typeof S04_EXPECTED_COUNTS.bySpecies]),
    ),
    toEntry(S04_BOSS_DEFINITION, 'S04', 'S04-BOSS-001', '琥珀风谷', 1),
  ];

  const s05Entries: ConceptArtEntry[] = [
    ...Object.entries(S05_ENEMY_DEFINITIONS).map(([code, def]) =>
      toEntry(def, 'S05', code, '冰雪王国', S05_EXPECTED_COUNTS.bySpecies[code as keyof typeof S05_EXPECTED_COUNTS.bySpecies]),
    ),
    toEntry(S05_BOSS_DEFINITION, 'S05', 'S05-BOSS-001', '冰雪王国', 1),
  ];

  const entries = [...s01Entries, ...s02Entries, ...s03Entries, ...s04Entries, ...s05Entries];

  const sceneGroups: Array<{
    sceneCode: ConceptArtSceneCode;
    realmId: RealmId;
    realmName: string;
    list: ConceptArtEntry[];
  }> = [
    { sceneCode: 'S01', realmId: 'lake_secret', realmName: '湖泊秘境', list: s01Entries },
    { sceneCode: 'S02', realmId: 'whisper_meadow', realmName: '天瀑山谷', list: s02Entries },
    { sceneCode: 'S03', realmId: 'crystal_grove', realmName: '晶露森林', list: s03Entries },
    { sceneCode: 'S04', realmId: 'amber_canyon', realmName: '琥珀风谷', list: s04Entries },
    { sceneCode: 'S05', realmId: 'frost_mirror', realmName: '冰雪王国', list: s05Entries },
  ];

  const scenes: ConceptArtSceneSummary[] = sceneGroups.map(({ sceneCode, realmId, realmName, list }) => {
    const realm = DREAMLAND_REALMS.find((r) => r.id === realmId);
    const completed = list.filter((e) => e.status === 'completed').length;
    const pendingItems = list.filter((e) => e.status === 'pending');
    return {
      sceneCode,
      realmId,
      realmName,
      recommendedLevel: realm?.recommendedLevel ?? [1, 5],
      total: list.length,
      completed,
      pending: pendingItems.length,
      pendingMonsters: pendingItems.filter((e) => e.tier !== 'boss').length,
      pendingBosses: pendingItems.filter((e) => e.tier === 'boss').length,
    };
  });

  const reservedRealms: ReservedRealmConceptNote[] = DREAMLAND_REALMS.filter((r) => r.order >= 6).map(
    (realm) => ({
      order: realm.order,
      sceneCode: `S${String(realm.order).padStart(2, '0')}`,
      realmId: realm.id,
      realmName: realm.name,
      subtitle: realm.subtitle,
      statusLabel:
        realm.order === 10
          ? '已建天空神殿 3D 场景与四尊静默守护神像，最终 BOSS 待后续接入'
          : '已建 3D 探索场景与 BOSS 战场预留，怪物与首领待后续设计接入',
    }),
  );

  const completed = entries.filter((e) => e.status === 'completed').length;
  const pendingItems = entries.filter((e) => e.status === 'pending');

  return {
    entries,
    scenes,
    reservedRealms,
    totals: {
      total: entries.length,
      completed,
      pending: pendingItems.length,
      pendingNormal: pendingItems.filter((e) => e.tier === 'normal').length,
      pendingElite: pendingItems.filter((e) => e.tier === 'elite').length,
      pendingBoss: pendingItems.filter((e) => e.tier === 'boss').length,
    },
  };
}

export function formatPendingChecklistText(catalog: ConceptArtCatalog): string {
  const lines: string[] = [
    `《幻境之旅》未制作概念图清单（已完成 ${catalog.totals.completed}/${catalog.totals.total}，剩余 ${catalog.totals.pending} 张）`,
    '',
  ];
  for (const scene of catalog.scenes) {
    const pendingInScene = catalog.entries.filter(
      (e) => e.sceneCode === scene.sceneCode && e.status === 'pending',
    );
    if (pendingInScene.length === 0) continue;
    lines.push(`【${scene.sceneCode} ${scene.realmName}】待制作 ${pendingInScene.length} 张：`);
    for (const item of pendingInScene) {
      const tierLabel = item.tier === 'boss' ? 'BOSS' : item.tier === 'elite' ? '精英' : '普通';
      lines.push(`- ${item.code} ${item.name}（${tierLabel} · Lv.${item.level} · ${item.species}）`);
    }
    lines.push('');
  }
  return lines.join('\n').trim();
}
