import { ENEMY_DEFINITIONS, S01_V2_ENEMY_DEFINITIONS } from '../data/enemies.data.ts';
import { DREAMLAND_REALMS } from '../data/realms.data.ts';
import { S02_BOSS_DEFINITION, S02_ENEMY_DEFINITIONS } from '../data/s02Enemies.data.ts';
import { S03_BOSS_DEFINITION, S03_ENEMY_DEFINITIONS } from '../data/s03Enemies.data.ts';
import { S04_BOSS_DEFINITION, S04_ENEMY_DEFINITIONS } from '../data/s04Enemies.data.ts';
import { S05_BOSS_DEFINITION, S05_ENEMY_DEFINITIONS } from '../data/s05Enemies.data.ts';
import {
  LATE_MONSTER_SPECIES,
  LATE_REALM_BOSS_CONFIGS,
  LATE_REALM_ROSTERS,
  LATE_REALM_SPECIES_BY_REALM,
  type LateBossConfig,
  type LateMonsterSilhouette,
  type LateMonsterSpeciesDef,
  type LateRealmId,
} from '../data/s06_09Enemies.data.ts';
import type { EnemyDefinition, RealmId } from '../data/types.ts';
import { S01_V2_EXPECTED_COUNTS } from '../game/enemies/s01RosterV2.ts';
import { S02_EXPECTED_COUNTS } from '../game/enemies/s02Roster.ts';
import { S03_EXPECTED_COUNTS } from '../game/enemies/s03Roster.ts';
import { S04_EXPECTED_COUNTS } from '../game/enemies/s04Roster.ts';
import { S05_EXPECTED_COUNTS } from '../game/enemies/s05Roster.ts';
import {
  S10_BOSS_STAGES,
  S10_FINAL_BOSS_ID,
  S10_FINAL_BOSS_NAME,
  S10_MONSTER_SPECIES,
  S10_SKY_TEMPLE_ROSTER,
  S10_SPECIES_IDS,
} from '../data/s10Enemies.data.ts';
import { SKY_TEMPLE_GUARDIAN_SPECS } from '../realms/sky_temple/SkyTempleRoute.ts';
import {
  CHARACTER_ART_ASSETS,
  CHARACTER_ART_KIND_LABELS,
  type CharacterArtAsset,
  type CharacterArtKind,
} from './characterArtGallery.ts';
import { S07_S09_BOSS_REDESIGN_SPECS } from './bossRedesignSpecs.data.ts';

export type ConceptArtStatus = 'completed' | 'pending';
export type ConceptArtSceneCode =
  | 'S01'
  | 'S02'
  | 'S03'
  | 'S04'
  | 'S05'
  | 'S06'
  | 'S07'
  | 'S08'
  | 'S09'
  | 'S10';
export type ConceptArtTier = 'normal' | 'elite' | 'boss';
export type ImplementationStatus = 'implemented' | 'scene_entity' | 'planned';

export interface ConceptArtEntry {
  code: string;
  id: string;
  name: string;
  species: string;
  sceneCode: ConceptArtSceneCode;
  realmId: RealmId;
  realmName: string;
  tier: ConceptArtTier;
  implementationStatus: ImplementationStatus;
  level: number;
  maxHp: number;
  attack: number;
  defense: number;
  spawnCount: number;
  attackNames: string[];
  status: ConceptArtStatus;
  imageUrl?: string;
  galleryAssets: readonly CharacterArtAsset[];
  aspectNote: string;
  plannedGlbPath: string;
  visualBrief: string;
}

export interface ConceptArtSceneSummary {
  sceneCode: ConceptArtSceneCode;
  realmId: RealmId;
  realmName: string;
  recommendedLevel: readonly [number, number];
  implementationLabel: string;
  implementedInGame: boolean;
  total: number;
  completed: number;
  pending: number;
  pendingMonsters: number;
  pendingBosses: number;
  totalSpawnInstances: number;
  eliteSpawnInstances: number;
  bossName: string;
  artAssetCount: number;
}

export interface ReservedRealmConceptNote {
  order: number;
  sceneCode: ConceptArtSceneCode;
  realmId: RealmId;
  realmName: string;
  subtitle: string;
  statusLabel: string;
  implementedInGame: boolean;
  monsterSpeciesCount: number;
  totalSpawnCount: number;
  eliteSpawnCount: number;
  bossName: string;
  completedArtEntries: number;
  totalArtEntries: number;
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
    totalBosses: number;
    implementedEntries: number;
    totalArtSheets: number;
  };
}

const ART_KIND_PRIORITY: readonly CharacterArtKind[] = [
  'turnaround',
  'concept',
  'action',
  'boss_phase',
  'boss_skill',
];

const ASSETS_BY_CHARACTER_ID: ReadonlyMap<string, readonly CharacterArtAsset[]> = (() => {
  const map = new Map<string, CharacterArtAsset[]>();
  for (const asset of CHARACTER_ART_ASSETS) {
    const bucket = map.get(asset.characterId) ?? [];
    bucket.push(asset);
    map.set(asset.characterId, bucket);
  }
  for (const list of map.values()) {
    list.sort(
      (a, b) => ART_KIND_PRIORITY.indexOf(a.kind) - ART_KIND_PRIORITY.indexOf(b.kind),
    );
  }
  return map;
})();

const SILHOUETTE_SPECIES_LABEL: Readonly<Record<LateMonsterSilhouette, string>> = {
  halberdier: '重甲长戟近卫',
  wisp: '浮空元素灵体',
  drake: '古骸双足魔龙',
  knight: '重装禁卫骑士',
  brute: '巨型强袭狂兽',
  caster: '秘法奥术祭司',
  duelist: '高速双刃剑士',
  crab: '巨钳珊瑚甲壳兽',
  tentacle: '深渊触须海魔',
};

const VISUAL_BRIEFS: Readonly<Record<string, string>> = {
  'S01-MON-001': '湖泡精灵：半透明湖蓝水泡灵体，高 1.1m 悬浮 0.45m，缀有荷叶光翼与水滴核心。',
  'S01-MON-002': '翠苔小壳龟：水陆两栖苔藓背甲幼龟，圆润青苔石壳与湖蓝蹼足。',
  'S01-MON-003': '苍松风栗狐：敏捷松林灵狐，松绿背毛、蓬松栗色长尾与风纹耳羽。',
  'S01-ELITE-001': '碧澜灵壳龟卫：晶背岩龟精英守卫，厚重海晶棱刺甲壳与翠蓝护盾光纹。',
  'S01-ELITE-002': '雪映灵鹭使：高挑冰蓝水鹭精英使者，霜羽披翼与水月灵杖。',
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
  // S06 冰冠堡垒
  'S06-MON-001': '冰冠戟卫兵：身披钴蓝寒铁板甲的堡垒长戟卫兵，持晶刃霜戟与冰冠面甲。',
  'S06-MON-002': '冰晶侍魔灵：悬浮于堡垒回廊的棱晶寒魔，冰锥核心环绕半透明寒雾光环。',
  'S06-MON-003': '霜烬骨龙：寒火驱动的远古冰骸幼龙，幽蓝胸腔炉火与霜晶翼骨。',
  'S06-ELITE-001': '冰霜禁卫重骑：顶层禁卫重装骑士，持寒铁骑枪与重霜塔盾。',
  'S06-ELITE-002': '寒狱缝合憎恶：冰狱巨型重甲构造体，双持霜裂战斧与冰链肩铠。',
  'S06-ELITE-003': '冰冠秘法大祭司：宫廷寒霜秘法施法者，冰晶长袍、星冰冠冕与极寒法杖。',
  'S06-ELITE-004': '霜刃宫廷剑圣：疾速双刃寒霜剑圣，霜蓝披风与对称弧形霜刃。',
  'S06-BOSS-001': '永冬巫王：冰冠角斗场至高主宰，高耸冰晶王冠、永冬霜镰与三阶段绝对零度冰翼形态。',
  // S07 碧海群岛
  'S07-MON-001': '珊瑚甲壳蟹：背负赤橙与碧蓝珊瑚簇的巨钳海蟹，左钳托持珍珠水珠。',
  'S07-MON-002': '珊岛巨魔：青碧皮肤与编发海藻冠的岛屿巨魔战士，手持珊瑚矛与贝边木盾。',
  'S07-MON-003': '深潮触魔：靛蓝橙斑珊瑚冠多触须海魔，挥舞珊瑚法枝并环绕水流旋弧。',
  'S07-ELITE-001': '赤礁重螯蟹王：猩红与鎏金涂装的巨型珊瑚蟹王，双巨螯覆盖厚重赤礁甲刺。',
  'S07-ELITE-002': '沧澜潮灵卫：天蓝与碧青色重甲长戟潮灵卫，手持锋锐三叉戟护卫群岛。',
  'S07-ELITE-003': '珍珠海妖祭司：青蓝、珍珠白与粉珊瑚配色的海妖施法祭司，吟唱潮汐圣咏。',
  'S07-ELITE-004': '沉船礁锚巨灵：铁灰暗青重躯的沉船巨灵，挥舞附着荧光青蓝符文的巨型船锚。',
  'S07-BOSS-001': '沧澜幻影 · 渊海镜像（已接入替换原沧海神皇）：沿用主角 S07 碧海航风装身形与剑盾形制，改色为深渊靛紫板甲、暗金滚边与绯红珊瑚光纹，全技能参照主角普攻连斩与五大技能设计。',
  // S08 星沙圣域
  'S08-MON-001': '星金圣甲虫：琥珀鎏金甲壳与天蓝星核的沙漠圣甲虫，擅于星甲冲撞与耀金闪爆。',
  'S08-MON-002': '沙丘澜蜥：沙金土黄双足砂蜥，脊背闪烁青蓝星纹，能喷吐灼热砂流。',
  'S08-MON-003': '星墓木乃伊：米白绷带与青铜古甲木乃伊守卫，持曲刃与星砂咒环阻击来者。',
  'S08-ELITE-001': '金字塔狮身守卫：鎏金奶白重躯的狮身守卫巨兽，眼瞳与胸口嵌天蓝星盘光束核心。',
  'S08-ELITE-002': '幻砂妖姬：琥珀与深紫金边纱袍的沙漠法系妖姬，操控幻砂星梭与流沙星璇。',
  'S08-ELITE-003': '青铜星盘执律官：古铜与亮青涂装的重装执律骑士，掌御旋转星盘战戟。',
  'S08-ELITE-004': '炽沙胡狼战将：玄黑金甲橙焰配色的敏捷胡狼双刃战将，手持炽沙双弯刀。',
  'S08-BOSS-001': '噬星沙海巨兽（已接入替换原蚀星魔刃君）：体长 12.5m 的超巨型沙漠远古怪兽，曜黑鎏金圣甲虫四足重躯、熔沙炎缝、胸背天蓝星盘晶核与高耸黄金黑日蚀光轮蝎尾。',
  // S09 天空之境
  'S09-MON-001': '苍穹羽灵：天蓝与纯白金边浮空光羽灵体，释放光羽飞矢与苍穹风环。',
  'S09-MON-002': '浮岩风鳐：蔚蓝冰白翠绿点缀的翼龙形浮空风鳐，擅长高空俯冲掠斩。',
  'S09-MON-003': '圣云卫士：白金圣云轻甲长枪卫士，肩铠嵌天蓝羽翼纹饰与云雷长枪。',
  'S09-ELITE-001': '风岚天羽鹫：白羽天蓝鎏金配色的猛禽巨鹫，挥动风暴裂爪与天羽飓风刃。',
  'S09-ELITE-002': '云岭山岳巨人：灰岩白雪金纹的巨型山岳构装巨人，双拳凝聚云岩重击。',
  'S09-ELITE-003': '天瀑圣琴织风者：靛蓝金白长袍的圣琴风律祭司，奏响音刃与天瀑和弦爆。',
  'S09-ELITE-004': '穹顶雷戟天骑：宝蓝鎏金重甲雷戟天骑，挥舞落雷重戟与天骑雷环。',
  'S09-BOSS-001': '苍穹雷翼神兽（已接入替换原雷霆山丘之王）：体长 13.8m、四翼翼展 19.0m 的超巨型天穹云麒麟神兽，珍珠雪白圣鳞、皇家鎏金云铠、晶透电青雷电双角与踏云四蹄。',
  // S10 天空神殿（实装三层精英 + 三阶终局首领，对应四尊圣域守护神像）
  'S10-ELITE-001': '星穹辉光枪骑（对应北极星穹守护神像）：雪花白与宝蓝鎏金重装长枪精英，驻守天空神殿各层圣坛。',
  'S10-ELITE-002': '古碑星轨圣卫（对应南曜圣门守护神像）：象牙金与琥珀重甲守护骑士，掌御星轨盾击与圣门镇守。',
  'S10-ELITE-003': '天律星环祭司（对应东辉创世守护神像）：青白玉石鎏金奥术祭司，操控断裂星环与八面体天律法杖。',
  'S10-ELITE-004': '苍穹圣剑近卫（对应西冥时序守护神像）：银白暮紫高速双刃圣剑近卫，擅以时序剑影连斩破防。',
  'S10-BOSS-001': '星穹神殿圣主（原画档：创世穹顶圣主）：天空神殿三阶递进终局首领，逐层现身并最终在创世圣环展开三阶段神罚决战。',
};

const GLB_FALLBACK_PATHS: Readonly<Record<string, string>> = {
  'S01-MON-001': '/assets/models/lake_secret/s01_mon_001.glb',
  'S01-MON-002': '/assets/models/lake_secret/s01_mon_002.glb',
  'S01-MON-003': '/assets/models/lake_secret/s01_mon_003.glb',
  'S01-ELITE-001': '/assets/models/lake_secret/s01_elite_001.glb',
  'S01-ELITE-002': '/assets/models/lake_secret/s01_elite_002.glb',
  'S01-BOSS-001': '/assets/models/lake_secret/deep_lake_crocodile.glb',
};

const LATE_REALM_META: Readonly<
  Record<
    LateRealmId,
    {
      sceneCode: ConceptArtSceneCode;
      realmName: string;
      bossCode: string;
      normalLevel: number;
      eliteLevel: number;
      bossLevel: number;
      folder: string;
    }
  >
> = {
  moonlit_marsh: {
    sceneCode: 'S06',
    realmName: '冰冠堡垒',
    bossCode: 'S06-BOSS-001',
    normalLevel: 17,
    eliteLevel: 19,
    bossLevel: 20,
    folder: 'ice_crown_fortress',
  },
  coral_coast: {
    sceneCode: 'S07',
    realmName: '碧海群岛',
    bossCode: 'S07-BOSS-001',
    normalLevel: 20,
    eliteLevel: 22,
    bossLevel: 23,
    folder: 'azure_sea_archipelago',
  },
  starlight_ruins: {
    sceneCode: 'S08',
    realmName: '星沙圣域',
    bossCode: 'S08-BOSS-001',
    normalLevel: 23,
    eliteLevel: 25,
    bossLevel: 26,
    folder: 'stellar_dune_sanctuary',
  },
  sky_realm: {
    sceneCode: 'S09',
    realmName: '天空之境',
    bossCode: 'S09-BOSS-001',
    normalLevel: 26,
    eliteLevel: 28,
    bossLevel: 29,
    folder: 'sky_realm',
  },
};

function buildAspectNote(assets: readonly CharacterArtAsset[]): string {
  if (assets.length === 0) {
    return '待基于游戏内实际 3D 怪物/首领模型统一补全设定图（严格沿用实装造型）';
  }
  const labels = assets.map((a) => CHARACTER_ART_KIND_LABELS[a.kind]);
  return `已归档 ${assets.length} 张：${labels.join(' · ')}`;
}

function toEntry(
  def: EnemyDefinition,
  sceneCode: ConceptArtSceneCode,
  code: string,
  realmName: string,
  spawnCount: number,
): ConceptArtEntry {
  const galleryAssets = ASSETS_BY_CHARACTER_ID.get(code) ?? [];
  const primaryAsset = galleryAssets[0];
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
    implementationStatus: 'implemented',
    level: def.level,
    maxHp: def.maxHp,
    attack: def.attack,
    defense: def.defense,
    spawnCount,
    attackNames: def.attacks.map((a) => a.name),
    status: primaryAsset ? 'completed' : 'pending',
    imageUrl: primaryAsset?.url,
    galleryAssets,
    aspectNote: buildAspectNote(galleryAssets),
    plannedGlbPath: def.plannedGlbPath ?? GLB_FALLBACK_PATHS[code] ?? '',
    visualBrief: VISUAL_BRIEFS[code] ?? `${def.name}（${def.species}）`,
  };
}

function toLateSpeciesEntry(
  spec: LateMonsterSpeciesDef,
  realmId: LateRealmId,
  spawnCount: number,
): ConceptArtEntry {
  const meta = LATE_REALM_META[realmId];
  const galleryAssets = ASSETS_BY_CHARACTER_ID.get(spec.speciesId) ?? [];
  const primaryAsset = galleryAssets[0];
  return {
    code: spec.speciesId,
    id: spec.speciesId.toLowerCase().replace(/-/g, '_'),
    name: spec.name,
    species: SILHOUETTE_SPECIES_LABEL[spec.silhouette],
    sceneCode: meta.sceneCode,
    realmId,
    realmName: meta.realmName,
    tier: spec.tier,
    implementationStatus: 'implemented',
    level: spec.tier === 'elite' ? meta.eliteLevel : meta.normalLevel,
    maxHp: spec.maxHp,
    attack: spec.attack,
    defense: spec.defense,
    spawnCount,
    attackNames: spec.attacks.map((a) => a.name),
    status: primaryAsset ? 'completed' : 'pending',
    imageUrl: primaryAsset?.url,
    galleryAssets,
    aspectNote: buildAspectNote(galleryAssets),
    plannedGlbPath: `/assets/models/${meta.folder}/${spec.speciesId.toLowerCase().replace(/-/g, '_')}.glb`,
    visualBrief: VISUAL_BRIEFS[spec.speciesId] ?? `${spec.name}（${meta.realmName}实装怪物）`,
  };
}

function toLateBossEntry(cfg: LateBossConfig): ConceptArtEntry {
  const meta = LATE_REALM_META[cfg.realmId];
  const galleryAssets = ASSETS_BY_CHARACTER_ID.get(meta.bossCode) ?? [];
  const primaryAsset = galleryAssets[0];
  const redesign =
    cfg.realmId === 'coral_coast' || cfg.realmId === 'starlight_ruins' || cfg.realmId === 'sky_realm'
      ? S07_S09_BOSS_REDESIGN_SPECS[cfg.realmId]
      : undefined;

  if (redesign) {
    return {
      code: meta.bossCode,
      id: redesign.id,
      name: redesign.name,
      species: `${redesign.archetypeLabel}（${redesign.speciesLabel}）`,
      sceneCode: meta.sceneCode,
      realmId: cfg.realmId,
      realmName: meta.realmName,
      tier: 'boss',
      implementationStatus: 'implemented',
      level: redesign.level,
      maxHp: redesign.maxHp,
      attack: redesign.attack,
      defense: redesign.defense,
      spawnCount: 1,
      attackNames: redesign.attacks.map((a) => a.name),
      status: primaryAsset ? 'completed' : 'pending',
      imageUrl: primaryAsset?.url,
      galleryAssets,
      aspectNote: buildAspectNote(galleryAssets),
      plannedGlbPath: `/assets/models/${meta.folder}/${redesign.id}.glb`,
      visualBrief: VISUAL_BRIEFS[meta.bossCode] ?? redesign.appearanceBrief,
    };
  }

  return {
    code: meta.bossCode,
    id: cfg.id,
    name: cfg.name,
    species: `三阶段区域首领（${cfg.phase3Title.split('·')[1]?.trim() ?? '终阶觉醒'}）`,
    sceneCode: meta.sceneCode,
    realmId: cfg.realmId,
    realmName: meta.realmName,
    tier: 'boss',
    implementationStatus: 'implemented',
    level: meta.bossLevel,
    maxHp: cfg.maxHp,
    attack: cfg.attack,
    defense: cfg.defense,
    spawnCount: 1,
    attackNames: cfg.attacks.map((a) => a.name),
    status: primaryAsset ? 'completed' : 'pending',
    imageUrl: primaryAsset?.url,
    galleryAssets,
    aspectNote: buildAspectNote(galleryAssets),
    plannedGlbPath: `/assets/models/${meta.folder}/${cfg.id}.glb`,
    visualBrief: VISUAL_BRIEFS[meta.bossCode] ?? `${cfg.name}（${meta.realmName}区域首领）`,
  };
}

function buildLateRealmEntries(realmId: LateRealmId): ConceptArtEntry[] {
  const roster = LATE_REALM_ROSTERS[realmId];
  const countsBySpecies = new Map<string, number>();
  for (const item of roster) {
    countsBySpecies.set(item.speciesId, (countsBySpecies.get(item.speciesId) ?? 0) + 1);
  }
  const speciesIds = LATE_REALM_SPECIES_BY_REALM[realmId];
  const monsterEntries = speciesIds.map((spId) =>
    toLateSpeciesEntry(LATE_MONSTER_SPECIES[spId], realmId, countsBySpecies.get(spId) ?? 0),
  );
  const bossEntry = toLateBossEntry(LATE_REALM_BOSS_CONFIGS[realmId]);
  return [...monsterEntries, bossEntry];
}

function buildS10Entries(): ConceptArtEntry[] {
  const countsBySpecies = new Map<string, number>();
  for (const item of S10_SKY_TEMPLE_ROSTER) {
    countsBySpecies.set(item.speciesId, (countsBySpecies.get(item.speciesId) ?? 0) + 1);
  }

  const eliteEntries: ConceptArtEntry[] = S10_SPECIES_IDS.map((code, idx) => {
    const def = S10_MONSTER_SPECIES[code];
    const guardian = SKY_TEMPLE_GUARDIAN_SPECS[idx];
    const galleryAssets = ASSETS_BY_CHARACTER_ID.get(code) ?? [];
    const primaryAsset = galleryAssets[0];
    return {
      code,
      id: code,
      name: def.name,
      species: `天空神殿高阶精英（${SILHOUETTE_SPECIES_LABEL[def.silhouette]} · 对应圣域巨像：${guardian?.name ?? '神殿圣像'}）`,
      sceneCode: 'S10',
      realmId: 'cloud_terrace',
      realmName: '天空神殿',
      tier: 'elite',
      implementationStatus: 'implemented',
      level: 47 + (idx >= 2 ? 1 : 0),
      maxHp: def.maxHp,
      attack: def.attack,
      defense: def.defense,
      spawnCount: countsBySpecies.get(code) ?? 0,
      attackNames: def.attacks.map((a) => a.name),
      status: primaryAsset ? 'completed' : 'pending',
      imageUrl: primaryAsset?.url,
      galleryAssets,
      aspectNote: buildAspectNote(galleryAssets),
      plannedGlbPath: guardian?.glbPath ?? `/assets/models/sky_temple/${code.toLowerCase()}.glb`,
      visualBrief: VISUAL_BRIEFS[code] ?? `${def.name}（天空神殿精英守卫）`,
    };
  });

  const bossCode = 'S10-BOSS-001';
  const bossAssets = ASSETS_BY_CHARACTER_ID.get(bossCode) ?? [];
  const stage1 = S10_BOSS_STAGES[0].bossConfig;
  const stage2 = S10_BOSS_STAGES[1].bossConfig;
  const stage3 = S10_BOSS_STAGES[2].bossConfig;
  const finalBossEntry: ConceptArtEntry = {
    code: bossCode,
    id: S10_FINAL_BOSS_ID,
    name: `${S10_FINAL_BOSS_NAME}（原画档：创世穹顶圣主）`,
    species: `天空神殿三阶递进终局首领（一阶 HP ${stage1.maxHp} / 二阶 HP ${stage2.maxHp} / 三阶 HP ${stage3.maxHp}）`,
    sceneCode: 'S10',
    realmId: 'cloud_terrace',
    realmName: '天空神殿',
    tier: 'boss',
    implementationStatus: 'implemented',
    level: 50,
    maxHp: stage3.maxHp,
    attack: stage3.attack,
    defense: stage3.defense,
    spawnCount: 3,
    attackNames: stage3.attacks.map((a) => a.name),
    status: bossAssets[0] ? 'completed' : 'pending',
    imageUrl: bossAssets[0]?.url,
    galleryAssets: bossAssets,
    aspectNote: buildAspectNote(bossAssets),
    plannedGlbPath: '/assets/models/sky_temple/sky_temple_final_boss.glb',
    visualBrief: VISUAL_BRIEFS[bossCode],
  };

  return [...eliteEntries, finalBossEntry];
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

  const s06Entries = buildLateRealmEntries('moonlit_marsh');
  const s07Entries = buildLateRealmEntries('coral_coast');
  const s08Entries = buildLateRealmEntries('starlight_ruins');
  const s09Entries = buildLateRealmEntries('sky_realm');
  const s10Entries = buildS10Entries();

  const entries = [
    ...s01Entries,
    ...s02Entries,
    ...s03Entries,
    ...s04Entries,
    ...s05Entries,
    ...s06Entries,
    ...s07Entries,
    ...s08Entries,
    ...s09Entries,
    ...s10Entries,
  ];

  const sceneGroups: Array<{
    sceneCode: ConceptArtSceneCode;
    realmId: RealmId;
    realmName: string;
    implementedInGame: boolean;
    implementationLabel: string;
    list: ConceptArtEntry[];
  }> = [
    { sceneCode: 'S01', realmId: 'lake_secret', realmName: '湖泊秘境', implementedInGame: true, implementationLabel: '已实装战斗与首领', list: s01Entries },
    { sceneCode: 'S02', realmId: 'whisper_meadow', realmName: '天瀑山谷', implementedInGame: true, implementationLabel: '已实装战斗与首领', list: s02Entries },
    { sceneCode: 'S03', realmId: 'crystal_grove', realmName: '晶露森林', implementedInGame: true, implementationLabel: '已实装战斗与首领', list: s03Entries },
    { sceneCode: 'S04', realmId: 'amber_canyon', realmName: '琥珀风谷', implementedInGame: true, implementationLabel: '已实装战斗与首领', list: s04Entries },
    { sceneCode: 'S05', realmId: 'frost_mirror', realmName: '冰雪王国', implementedInGame: true, implementationLabel: '已实装战斗与首领', list: s05Entries },
    { sceneCode: 'S06', realmId: 'moonlit_marsh', realmName: '冰冠堡垒', implementedInGame: true, implementationLabel: '已实装 36 怪 + 永冬巫王', list: s06Entries },
    { sceneCode: 'S07', realmId: 'coral_coast', realmName: '碧海群岛', implementedInGame: true, implementationLabel: '已实装 38 怪 + 首领重制定稿（渊海镜像）', list: s07Entries },
    { sceneCode: 'S08', realmId: 'starlight_ruins', realmName: '星沙圣域', implementedInGame: true, implementationLabel: '已实装 40 怪 + 首领重制定稿（噬星沙海巨兽）', list: s08Entries },
    { sceneCode: 'S09', realmId: 'sky_realm', realmName: '天空之境', implementedInGame: true, implementationLabel: '已实装 42 怪 + 首领重制定稿（苍穹雷翼神兽）', list: s09Entries },
    { sceneCode: 'S10', realmId: 'cloud_terrace', realmName: '天空神殿', implementedInGame: true, implementationLabel: '已实装 90 精英 + 三阶星穹神殿圣主', list: s10Entries },
  ];

  const scenes: ConceptArtSceneSummary[] = sceneGroups.map(
    ({ sceneCode, realmId, realmName, implementedInGame, implementationLabel, list }) => {
      const realm = DREAMLAND_REALMS.find((r) => r.id === realmId);
      const completed = list.filter((e) => e.status === 'completed').length;
      const pendingItems = list.filter((e) => e.status === 'pending');
      const totalSpawnInstances = list
        .filter((e) => e.tier !== 'boss')
        .reduce((sum, e) => sum + e.spawnCount, 0);
      const eliteSpawnInstances = list
        .filter((e) => e.tier === 'elite')
        .reduce((sum, e) => sum + e.spawnCount, 0);
      const bossEntry = list.find((e) => e.tier === 'boss');
      const artAssetCount = list.reduce((sum, e) => sum + e.galleryAssets.length, 0);

      return {
        sceneCode,
        realmId,
        realmName,
        recommendedLevel: realm?.recommendedLevel ?? [1, 5],
        implementationLabel,
        implementedInGame,
        total: list.length,
        completed,
        pending: pendingItems.length,
        pendingMonsters: pendingItems.filter((e) => e.tier !== 'boss').length,
        pendingBosses: pendingItems.filter((e) => e.tier === 'boss').length,
        totalSpawnInstances,
        eliteSpawnInstances,
        bossName: bossEntry?.name ?? '',
        artAssetCount,
      };
    },
  );

  const reservedRealms: ReservedRealmConceptNote[] = DREAMLAND_REALMS.filter((r) => r.order >= 6).map(
    (realm) => {
      const sc = `S${String(realm.order).padStart(2, '0')}` as ConceptArtSceneCode;
      const summary = scenes.find((s) => s.sceneCode === sc)!;
      return {
        order: realm.order,
        sceneCode: sc,
        realmId: realm.id,
        realmName: realm.name,
        subtitle: realm.subtitle,
        statusLabel:
          realm.order === 10
            ? `已实装三层平台共 ${summary.totalSpawnInstances} 只高阶精英 + 三阶递进首领「${S10_FINAL_BOSS_NAME}」+ 4 尊守护巨像与二周目通关入口`
            : `已实装 ${summary.totalSpawnInstances} 只怪物（含 ${summary.eliteSpawnInstances} 只精英）+ 首领「${summary.bossName}」，并已关联图鉴`,
        implementedInGame: summary.implementedInGame,
        monsterSpeciesCount: summary.total - 1,
        totalSpawnCount: summary.totalSpawnInstances,
        eliteSpawnCount: summary.eliteSpawnInstances,
        bossName: summary.bossName,
        completedArtEntries: summary.completed,
        totalArtEntries: summary.total,
      };
    },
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
      totalBosses: entries.filter((e) => e.tier === 'boss').length,
      implementedEntries: entries.filter((e) => e.implementationStatus === 'implemented').length,
      totalArtSheets: CHARACTER_ART_ASSETS.length,
    },
  };
}

export function formatPendingChecklistText(catalog: ConceptArtCatalog): string {
  const lines: string[] = [
    `《幻境之旅》S01–S10 未制作概念图清单（已完成 ${catalog.totals.completed}/${catalog.totals.total} 个角色，剩余 ${catalog.totals.pending} 个待补原画）`,
    '',
  ];
  for (const scene of catalog.scenes) {
    const pendingInScene = catalog.entries.filter(
      (e) => e.sceneCode === scene.sceneCode && e.status === 'pending',
    );
    if (pendingInScene.length === 0) continue;
    lines.push(`【${scene.sceneCode} ${scene.realmName}】待制作 ${pendingInScene.length} 个角色：`);
    for (const item of pendingInScene) {
      const tierLabel = item.tier === 'boss' ? 'BOSS' : item.tier === 'elite' ? '精英' : '普通';
      lines.push(`- ${item.code} ${item.name}（${tierLabel} · Lv.${item.level} · ${item.species}）`);
    }
    lines.push('');
  }
  return lines.join('\n').trim();
}
