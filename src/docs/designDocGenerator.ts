import { ENEMY_DEFINITIONS, S01_V2_ENEMY_DEFINITIONS } from '../data/enemies.data.ts';
import { HERO_LEVEL_TABLE, HERO_RULES, HERO_SKILLS, REGION_COSTUMES } from '../data/hero.data.ts';
import {
  EQUIPMENT_BY_ID,
  EQUIPMENT_CATALOG,
  EQUIPMENT_QUALITY_META,
  EQUIPMENT_SLOT_META,
  POTION_CATALOG,
  REALM_SHOP_ITEM_IDS,
} from '../data/items.data.ts';
import { QUALITY_ORDER, QUALITY_PRESETS } from '../data/quality.data.ts';
import {
  AMBER_CANYON_LAYOUT,
  AZURE_SEA_ARCHIPELAGO_LAYOUT,
  CRYSTAL_DEW_FOREST_LAYOUT,
  DREAMLAND_REALMS,
  HEAVENFALL_VALLEY_LAYOUT,
  ICE_KINGDOM_LAYOUT,
  LAKE_SECRET_LAYOUT,
  LAKE_SECRET_ZONE_ALLOCATION,
  REALM_BY_ID,
  SKY_REALM_LAYOUT,
  SKY_TEMPLE_LAYOUT,
  STELLAR_DUNE_SANCTUARY_LAYOUT,
  WORLD_GAMEPLAY_RULES,
} from '../data/realms.data.ts';
import {
  RPG_COMBAT_RULES,
  RPG_ENEMY_REWARD_TABLE,
  SKILL_MASTERY_PER_UPGRADE,
} from '../data/rpgBalance.data.ts';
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
  type LateRealmId,
} from '../data/s06_09Enemies.data.ts';
import {
  S10_BOSS_STAGES,
  S10_EXPECTED_COUNTS,
  S10_FINAL_BOSS_ID,
  S10_FINAL_BOSS_NAME,
  S10_MONSTER_SPECIES,
  S10_SKY_TEMPLE_ROSTER,
  S10_SPECIES_IDS,
} from '../data/s10Enemies.data.ts';
import { getNgPlusMaxLevel, getNgPlusMultipliers } from '../data/ngPlus.data.ts';
import type { EnemyDefinition, RealmId, Vec3Tuple } from '../data/types.ts';
import { DEFAULT_ASSET_MANIFEST } from '../engine/AssetManager.ts';
import {
  AUDIO_COMPRESSOR_CONFIG,
  DEFAULT_AUDIO_VOLUME_SETTINGS,
} from '../engine/audio/AudioBusSystem.ts';
import { BGM_MIX_STATE_SPECS } from '../engine/audio/BgmDuckingController.ts';
import { REALM_BGM_TRACKS } from '../engine/audio/RealmBgmPlayer.ts';
import { BOSS_TACTICAL_PROFILES } from '../game/boss/BossMechanicCatalog.ts';
import type { BossSignatureMechanicKind } from '../game/boss/BossMechanicTypes.ts';
import { BOSS_AI_STATE_RULES, DEEP_LAKE_CROC_CONFIG } from '../game/boss/BossTypes.ts';
import { S02_WATER_WYRM_CONFIG } from '../game/boss/S02WaterWyrm.ts';
import { S03_TREANT_CONFIG } from '../game/boss/S03Treant.ts';
import { S04_DRAKE_CONFIG } from '../game/boss/S04Drake.ts';
import { S05_YETI_CONFIG } from '../game/boss/S05Yeti.ts';
import {
  COMBAT_AUDIO_CONCURRENCY_LIMITS,
  COMBAT_SOUND_REGISTRY,
} from '../game/combat/CombatAudio.ts';
import {
  COMBAT_RULES,
  SHIELD_BLOCK_CONFIG,
  SOFT_LOCK_ON_CONFIG,
  SWORD_ATTACK_CONFIGS,
} from '../game/combat/CombatTypes.ts';
import { S01_V2_EXPECTED_COUNTS } from '../game/enemies/s01RosterV2.ts';
import { S02_EXPECTED_COUNTS } from '../game/enemies/s02Roster.ts';
import { S03_EXPECTED_COUNTS } from '../game/enemies/s03Roster.ts';
import { S04_EXPECTED_COUNTS } from '../game/enemies/s04Roster.ts';
import { S05_EXPECTED_COUNTS } from '../game/enemies/s05Roster.ts';
import { CLIENT_VERSION } from '../game/network/types.ts';
import {
  ICE_CROWN_BOSS_ARENA,
  ICE_CROWN_RETURN_PORTAL,
  ICE_CROWN_SPAWN,
} from '../realms/ice_crown_fortress/IceCrownLayout.ts';
import { SKY_TEMPLE_GUARDIAN_SPECS } from '../realms/sky_temple/SkyTempleRoute.ts';
import {
  CHARACTER_ART_ASSETS,
  CHARACTER_ART_KIND_LABELS,
  HERO_COSTUME_ART_ASSETS,
  type CharacterArtAsset,
} from './characterArtGallery.ts';
import {
  S07_S09_BOSS_REDESIGN_LIST,
  S07_S09_BOSS_REDESIGN_SPECS,
  type BossRedesignSpec,
} from './bossRedesignSpecs.data.ts';
import { buildConceptArtCatalog, type ConceptArtCatalog } from './conceptArtCatalog.ts';

export interface DesignDocChapter {
  readonly id: string;
  readonly order: number;
  readonly slug: string;
  readonly title: string;
  readonly subtitle: string;
  readonly summary: string;
  readonly tags: readonly string[];
  readonly markdown: string;
}

export interface DesignDocSummaryStats {
  readonly realmCount: number;
  readonly combatRealmCount: number;
  readonly maxHeroLevel: number;
  readonly skillCount: number;
  readonly costumeCount: number;
  readonly equipmentCount: number;
  readonly potionCount: number;
  readonly speciesCount: number;
  readonly bossCount: number;
  readonly placedEnemyCount: number;
  readonly qualityTierCount: number;
  readonly modelAssetCount: number;
  readonly audioAssetCount: number;
  readonly artAssetCount: number;
  readonly artCatalogEntryCount: number;
  readonly guardianStatueCount: number;
}

export interface DesignDocBundle {
  readonly title: string;
  readonly subtitle: string;
  readonly version: string;
  readonly generatedDate: string;
  readonly stats: DesignDocSummaryStats;
  readonly chapters: readonly DesignDocChapter[];
  readonly fullMarkdown: string;
  readonly standaloneHtml: string;
  readonly structuredJson: string;
}

const LATE_REALM_RECOMMENDED_LEVEL: Readonly<Record<LateRealmId, number>> = {
  moonlit_marsh: 28,
  coral_coast: 33,
  starlight_ruins: 38,
  sky_realm: 43,
};

function fmtVec3(pos: Vec3Tuple): string {
  return `(${pos.x}, ${pos.y}, ${pos.z})`;
}

function fmtPct(ratio: number): string {
  return `${Number((ratio * 100).toFixed(2))}%`;
}

function fmtStats(stats: { maxHp?: number; attack?: number; defense?: number; critRate?: number }): string {
  const parts: string[] = [];
  if (stats.maxHp) parts.push(`生命 +${stats.maxHp}`);
  if (stats.attack) parts.push(`攻击 +${stats.attack}`);
  if (stats.defense) parts.push(`防御 +${stats.defense}`);
  if (stats.critRate) parts.push(`暴击 +${fmtPct(stats.critRate)}`);
  return parts.length > 0 ? parts.join('、') : '无';
}

function fmtShape(shape: string): string {
  switch (shape) {
    case 'cone':
      return '扇形';
    case 'circle':
      return '圆形';
    case 'line':
      return '直线';
    case 'ring':
      return '环形';
    case 'zones':
      return '多点落阵';
    case 'cleave':
      return '旋斩';
    default:
      return shape;
  }
}

function getLateRealmCounts(realmId: LateRealmId): {
  total: number;
  normal: number;
  elite: number;
  bySpecies: Record<string, number>;
} {
  const roster = LATE_REALM_ROSTERS[realmId];
  const bySpecies: Record<string, number> = {};
  let normal = 0;
  let elite = 0;
  for (const entry of roster) {
    bySpecies[entry.speciesId] = (bySpecies[entry.speciesId] ?? 0) + 1;
    if (entry.tier === 'elite') elite += 1;
    else normal += 1;
  }
  return {
    total: roster.length,
    normal,
    elite,
    bySpecies,
  };
}

function computeCombatEcosystemTotals(): {
  combatRealmCount: number;
  speciesCount: number;
  bossCount: number;
  placedEnemyCount: number;
} {
  const earlySpeciesCount =
    Object.keys(S01_V2_ENEMY_DEFINITIONS).length +
    Object.keys(S02_ENEMY_DEFINITIONS).length +
    Object.keys(S03_ENEMY_DEFINITIONS).length +
    Object.keys(S04_ENEMY_DEFINITIONS).length +
    Object.keys(S05_ENEMY_DEFINITIONS).length;

  const lateSpeciesCount = Object.values(LATE_REALM_SPECIES_BY_REALM).reduce(
    (sum, list) => sum + list.length,
    0,
  );

  const earlyPlacedCount =
    S01_V2_EXPECTED_COUNTS.total +
    S02_EXPECTED_COUNTS.total +
    S03_EXPECTED_COUNTS.total +
    S04_EXPECTED_COUNTS.total +
    S05_EXPECTED_COUNTS.total;

  const latePlacedCount = Object.values(LATE_REALM_ROSTERS).reduce(
    (sum, roster) => sum + roster.length,
    0,
  );

  const s10SpeciesCount = S10_SPECIES_IDS.length;
  const s10PlacedCount = S10_SKY_TEMPLE_ROSTER.length;

  return {
    combatRealmCount: 5 + Object.keys(LATE_REALM_BOSS_CONFIGS).length + 1,
    speciesCount: earlySpeciesCount + lateSpeciesCount + s10SpeciesCount,
    bossCount: 5 + Object.keys(LATE_REALM_BOSS_CONFIGS).length + 1,
    placedEnemyCount: earlyPlacedCount + latePlacedCount + s10PlacedCount,
  };
}

function buildOverviewChapter(artCatalog: ConceptArtCatalog): DesignDocChapter {
  const totals = computeCombatEcosystemTotals();
  const monsterArtCount = CHARACTER_ART_ASSETS.length - HERO_COSTUME_ART_ASSETS.length;

  const markdown = `# 第一章：游戏总览、核心玩法闭环与设计铁律

## 1.1 项目定位与核心体验

- **游戏名称**：《幻境之旅》（Dreamland Journey）
- **客户端版本**：\`v${CLIENT_VERSION}\`
- **产品定位**：清新明亮画风的 3D 第三人称奇幻动作角色扮演游戏（3D Fantasy Action RPG），面向 **PC 键鼠** 与 **手机横屏全屏触控** 双端运行。
- **技术底座**：React 19 + TypeScript + Three.js 3D 实时渲染 + Express SPA 服务端承载 + 本地持久化存档（\`LocalSaveManager\`）+ 全局音频总线系统（\`AudioBusSystem\`）。
- **视觉美学与色彩方向**：蓝天白云、阳光绿地、清澈水面、瀑布虹雾、紫红松林、琥珀风谷、极地冰川、冰冠王宫、碧海白沙、星沙圣域、浮空云海与宇宙远古神殿，严禁暗黑压抑色调。

## 1.2 体量总览（来自实时代码配置）

| 核心模块 | 当前已实装规模 | 说明 |
| --- | --- | --- |
| 探索区域（Realms） | **${DREAMLAND_REALMS.length} 个完整 3D 场景** | S01–S10 全部 ${totals.combatRealmCount} 境均已实装完整战斗/掉落/商店/BOSS；S10 天空神殿采用三层平台 ${S10_EXPECTED_COUNTS.totalElites} 精英（每层 5×6 = ${S10_EXPECTED_COUNTS.platform1Elites} 列阵） + 三阶递进终局首领「${S10_FINAL_BOSS_NAME}」+ ${SKY_TEMPLE_GUARDIAN_SPECS.length} 尊守护巨像，通关后解锁二周目 |
| 主角等级与周目 | **一周目 Lv.1–${HERO_RULES.maxLevel} / 二周目起封顶 Lv.${getNgPlusMaxLevel(1)}** | 50 级全确定性数值曲线（清空 S01–S09 踏入 S10 时稳定达到 Lv.48，终章满级 Lv.50）；二周目等级上限开放至 Lv.100，三周目及后续周目角色与装备等级均封顶 Lv.100（不再升级），开始画面支持自由切换周目 |
| 区域专属服装 | **${Object.keys(REGION_COSTUMES).length} 套进阶套装** | 进入各区域自动切换专属外观（无换装特效、装备穿戴仅加属性）；随 S01→S10 从纯布衣、轻革/皮甲进阶至全身圣甲，并同步进阶头盔、剑盾与披风徽章 |
| 主角技能体系 | **${HERO_SKILLS.length} 个主动技能** | 2 个剑术攻击技（盾击/突刺）+ 2 个强化增益技（坚毅/狂暴）+ 1 个满暴击条星辉终结技（均具独立动作，技能 1–4 上限 Lv.${HERO_SKILLS[0].maxRank}、技能 5 上限 Lv.${HERO_SKILLS[4].maxRank}，每次升级均提供永久剑术修为加成） |
| 装备系统 | **${EQUIPMENT_CATALOG.length} 件** | 覆盖 S01–S10 全 10 境商店与 BOSS 宝箱掉落，涵盖 6 大部位（武器/盾牌/头盔/盔甲/鞋子/饰品）与 5 种品质；攻击与防御/生命成长按全十境怪物血量防御曲线严格平滑标定（三周目起装备等级需求统一封顶 Lv.100） |
| 药水系统 | **${POTION_CATALOG.length} 种生命恢复药水** | ${POTION_CATALOG.length} 档瞬间回血药水（含 S10 终章「星穹神殿圣泉 +2400」与「创世星辉神露 +4800」），共享 ${RPG_COMBAT_RULES.potionCooldownSec}s 冷却；已取消攻防增益药水，严禁设置精力药水 |
| 怪物与首领生态 | **${totals.speciesCount} 个战斗物种（${totals.placedEnemyCount} 只） + ${totals.bossCount} 位实战 BOSS** | S01–S10 全部实装独立 AI、前摇预警、BOSS 局部加性受击反馈与全清唤醒机制；其中 S10 含三层平台 ${S10_EXPECTED_COUNTS.totalElites} 只高阶精英（每层中央 5×6 整齐列阵面向台阶、不主动巡逻）、三阶递进「${S10_FINAL_BOSS_NAME}」及 ${SKY_TEMPLE_GUARDIAN_SPECS.length} 尊 17.5m 守护巨像 |
| 美术原画档案馆 | **${CHARACTER_ART_ASSETS.length} 张成图资产** | 含主角十境总图与三视图 ${HERO_COSTUME_ART_ASSETS.length} 张、怪物/精英/BOSS/神像概念图、三视图、动作图与 BOSS 阶段图 ${monsterArtCount} 张（覆盖 ${artCatalog.totals.completed}/${artCatalog.totals.total} 个图鉴角色） |
| 全局音频与混音 | **6 音频总线 + ${Object.keys(REALM_BGM_TRACKS).length} 境独立 BGM** | 支持主音量/BGM/音效/UI/BOSS 五路独立音量与静音，集中动态压缩器防爆音与 7 态 BGM 动态 Ducking 混音 |
| 动态画质档位 | **${QUALITY_ORDER.length} 档 × 9 维参数** | 流畅 / 均衡 / 精致 / 梦幻，支持自适应硬件检测与运行期平滑降档 |

## 1.3 核心玩法闭环

1. **启程探索与立体穿越**：玩家进入 3D 幻境，沿盘山石径、溪流拱桥、悬空栈道、五层室内旋梯、珊瑚浅滩、星沙遗迹、高空浮岛与三层宇宙神殿推进，触发沿途检查点。
2. **爽快近战与独立技战**：以 **三段轻击连斩 + 盾牌正面格挡（65% 减伤；集齐 6 件传说套装升级为 75% 减伤） + 方向闪避 + 跳跃/二段跳** 为核心骨架，衔接 **盾击（眩晕控制）/ 突刺（高速突进穿刺，不附带眩晕且不打断前摇）/ 坚毅（最高 100% 减伤）/ 狂暴（全伤害提升）/ 星辉暴击终结（4 秒十拍星斩必暴击）**。
3. **打击反馈与全局连击**：每次命中均触发分级方向性星芒火花、暴击脉冲飘字与独立清脆音效，累计 30 次有效命中蓄满星辉暴击条（角色暴击率上限 90%，减伤上限 100%）；怪物/BOSS 血条右侧实时跃动非增益纯表现 **COMBO ×N** 连击计数。
4. **清场永久化与十境首领决战**：S01–S09 全清区域守卫后唤醒当境 BOSS；S10 天空神殿分三层圣域，每层清光 ${S10_EXPECTED_COUNTS.platform1Elites} 只列阵精英即唤醒对应阶段的 **「${S10_FINAL_BOSS_NAME}」**（一阶→二阶→三阶，前两阶击败不发奖励，第三阶彻底击败方生成终章战利品宝箱并激活通关传送门）。
5. **首领宝箱掉落与多周目继承**：击败每境 BOSS 后在首领倒地处生成 **3D 金色战利品宝箱**，靠近触碰即可弹出装备详情对比与拾取提示框（100% 必含当境专属传说单手剑与史诗/传说饰品，支持一键拾取并装备或收入背包，未拾取跨场景持久保留）；通关 S10 后激活三层平台北侧通关传送门，进入传送门后弹出恭喜通关并可开启 **下一周目**（全等级/属性/技能/装备/金币继承，三周目起角色与装备等级均封顶 Lv.100 不再升级，怪物血攻防与装备/奖励沿难度曲线平滑递增无倒挂）。
6. **跨区成长继承**：角色等级、技能等级、未分配技能点、金币、装备穿戴、背包、未开启首领宝箱、药水库存、击杀进度、周目状态与音频音量设置全部跨区域无缝继承，并在浏览器本地自动保存。

## 1.4 已锁定的设计铁律（不可违背）

| 约束规则 | 配置键与当前值 | 具体游戏表现 |
| --- | --- | --- |
| 无精力条 | \`HERO_RULES.hasStaminaBar = ${HERO_RULES.hasStaminaBar}\` | 普攻、格挡、闪避、跳跃均不消耗精力/耐力值，严禁设置精力药水 |
| 仅生命恢复药水 | \`POTION_CATALOG.length = ${POTION_CATALOG.length}\` | 仅提供 ${POTION_CATALOG.length} 档瞬间回血药水（共用 ${RPG_COMBAT_RULES.potionCooldownSec}s 冷却），已取消任何攻防临时增益药水 |
| 无重击操作 | 已从双端输入移除 | 主角取消长按/独立重击按键，点击即连招三段斩，保证手感干脆及状态栏零抖动 |
| 无硬性目标锁定 | \`HERO_RULES.hasEnemyLockOn = ${HERO_RULES.hasEnemyLockOn}\` | 保留自由视角控制与轻度攻击软朝向辅助（不劫持镜头） |
| 禁止空中攻击与空中格挡 | \`allowAirAttack = ${HERO_RULES.allowAirAttack}\`, \`allowAirBlock = ${COMBAT_RULES.allowAirBlock}\` | 跳跃与二段跳专注地形攀爬与躲避冲击波/横扫 |
| 闪避纯位移无无敌帧 | \`dodgeHasInvulnerability = ${HERO_RULES.dodgeHasInvulnerability}\` | 闪避依靠真实物理移速与碰撞位移脱离红圈预警区，不存在无敌穿伤 |
| 正面举盾普通格挡 | \`blockDamageReduction = ${HERO_RULES.blockDamageReduction}\`（65%）/ 全传说六件套 \`${HERO_RULES.fullLegendaryBlockDamageReduction}\`（75%） | 盾牌仅做正面减伤格挡（盾击作为独立 1 号主动技能释放），无弹性弹反机制；传说盾/盔/甲/靴仅限 S10 商店高价购买（二周目同理），全怪物金币掉落已下调 50% |
| 装备不改外观 | \`equipmentChangesHeroAppearance = ${WORLD_GAMEPLAY_RULES.equipmentChangesHeroAppearance}\` | 穿脱任何品质装备仅影响四维属性；外观由所在区域自动切换专属服装 |
| 严禁魔法与支线收集 | \`hasHiddenAreas = false, hasChests = false, hasSideQuests = false\` | 不使用元素魔法；无地图隐藏宝箱、采集物与支线任务（仅击败首领后在原地生成战利品宝箱供触碰查看并拾取装备），体验聚焦主线探索与单手剑盾动作战斗 |
| 单机离线完整存档 | \`storageMode = 'browser_local'\` | 无需账号注册即可完整保存、重置、切换周目与继续冒险进度 |
`;

  return {
    id: '01-overview',
    order: 1,
    slug: 'overview-and-pillars',
    title: '游戏总览与设计铁律',
    subtitle: '项目定位、十境实装体量、玩法闭环与核心规则锁定',
    summary: '涵盖《幻境之旅》核心体验目标、S01–S10 实时体量指标与已锁定的 10 条战斗/世界设计铁律。',
    tags: ['核心定位', '玩法闭环', '设计铁律'],
    markdown,
  };
}

function buildWorldRealmsChapter(): DesignDocChapter {
  const s06Counts = getLateRealmCounts('moonlit_marsh');
  const s07Counts = getLateRealmCounts('coral_coast');
  const s08Counts = getLateRealmCounts('starlight_ruins');
  const s09Counts = getLateRealmCounts('sky_realm');

  const realmOverviewRows = DREAMLAND_REALMS.map((r) => {
    const costume = REGION_COSTUMES[r.id];
    const combatStatus =
      r.order <= 9
        ? '完整 3D 场景 + 全怪物/精英/BOSS + 商店'
        : `完整 3D 宇宙圣殿 + ${S10_EXPECTED_COUNTS.totalElites} 精英 + 三阶${S10_FINAL_BOSS_NAME} + ${SKY_TEMPLE_GUARDIAN_SPECS.length} 尊巨像 + 商店`;
    return `| ${String(r.order).padStart(2, '0')} | **${r.name}** (\`${r.id}\`) | ${r.subtitle} | Lv.${r.recommendedLevel[0]}–${r.recommendedLevel[1]} | ${r.difficultyMultiplier.toFixed(2)}× | ${costume.name} | ${combatStatus} |`;
  }).join('\n');

  const layoutSections = [
    {
      title: 'S01 湖泊秘境（lake_secret）',
      spawn: fmtVec3(LAKE_SECRET_LAYOUT.playerSpawn),
      arena: `湖心岛 (${LAKE_SECRET_LAYOUT.bossArena.center.x}, ${LAKE_SECRET_LAYOUT.bossArena.center.y}, ${LAKE_SECRET_LAYOUT.bossArena.center.z}) · 半径 ${LAKE_SECRET_LAYOUT.bossArena.radius}m`,
      portal: fmtVec3(LAKE_SECRET_LAYOUT.portalPosition),
      checkpoints: LAKE_SECRET_LAYOUT.checkpoints.map((c) => `${c.name} \`${fmtVec3(c.position)}\``).join('、'),
      details: `5 大怪物分布区（A–E 共 ${S01_V2_EXPECTED_COUNTS.total} 只：普通 ${S01_V2_EXPECTED_COUNTS.normal} + 精英 ${S01_V2_EXPECTED_COUNTS.elite}）与首领「深湖巨鳄」；梦幻木桥 z=${LAKE_SECRET_LAYOUT.bridge.startZ}→${LAKE_SECRET_LAYOUT.bridge.endZ}（宽 ${LAKE_SECRET_LAYOUT.bridge.width}m）。`,
      zones: LAKE_SECRET_ZONE_ALLOCATION.map((z) => `  - **${z.label}**：${z.purpose}`).join('\n'),
    },
    {
      title: 'S02 天瀑山谷（whisper_meadow）',
      spawn: fmtVec3(HEAVENFALL_VALLEY_LAYOUT.playerSpawn),
      arena: `${HEAVENFALL_VALLEY_LAYOUT.bossArena.name} ${fmtVec3(HEAVENFALL_VALLEY_LAYOUT.bossArena.center)} · 直径 ${HEAVENFALL_VALLEY_LAYOUT.bossArena.diameter}m`,
      portal: fmtVec3(HEAVENFALL_VALLEY_LAYOUT.portalPosition),
      checkpoints: HEAVENFALL_VALLEY_LAYOUT.checkpoints.map((c) => `${c.name} \`${fmtVec3(c.position)}\``).join('、'),
      details: `三瀑汇潭与双弧彩虹水雾地貌，双梁木桥中心 \`${fmtVec3(HEAVENFALL_VALLEY_LAYOUT.bridgeCenter)}\`，全区配置 ${S02_EXPECTED_COUNTS.total} 只怪物（普通 ${S02_EXPECTED_COUNTS.normal} + 精英 ${S02_EXPECTED_COUNTS.elite}）与首领「瀑灵水蛟」。`,
      zones: '',
    },
    {
      title: 'S03 晶露森林（crystal_grove）',
      spawn: fmtVec3(CRYSTAL_DEW_FOREST_LAYOUT.playerSpawn),
      arena: `${CRYSTAL_DEW_FOREST_LAYOUT.bossArena.name} ${fmtVec3(CRYSTAL_DEW_FOREST_LAYOUT.bossArena.center)} · 直径 ${CRYSTAL_DEW_FOREST_LAYOUT.bossArena.diameter}m`,
      portal: fmtVec3(CRYSTAL_DEW_FOREST_LAYOUT.portalPosition),
      checkpoints: CRYSTAL_DEW_FOREST_LAYOUT.checkpoints.map((c) => `${c.name} \`${fmtVec3(c.position)}\``).join('、'),
      details: `自晶露洞口 \`${fmtVec3(CRYSTAL_DEW_FOREST_LAYOUT.caveEntrance)}\` 步入紫红松林，经苔石拱桥与古松石遗迹，全区配置 ${S03_EXPECTED_COUNTS.total} 只怪物（普通 ${S03_EXPECTED_COUNTS.normal} + 精英 ${S03_EXPECTED_COUNTS.elite}）与首领「古松守卫」。`,
      zones: '',
    },
    {
      title: 'S04 琥珀风谷（amber_canyon）',
      spawn: fmtVec3(AMBER_CANYON_LAYOUT.playerSpawn),
      arena: `${AMBER_CANYON_LAYOUT.bossArena.name} ${fmtVec3(AMBER_CANYON_LAYOUT.bossArena.center)} · 直径 ${AMBER_CANYON_LAYOUT.bossArena.diameter}m`,
      portal: fmtVec3(AMBER_CANYON_LAYOUT.portalPosition),
      checkpoints: AMBER_CANYON_LAYOUT.checkpoints.map((c) => `${c.name} \`${fmtVec3(c.position)}\``).join('、'),
      details: `含 ${AMBER_CANYON_LAYOUT.pillarCount} 座琥珀柱状岩体、${AMBER_CANYON_LAYOUT.catwalkCount} 座悬空木栈道、风车营地 \`${fmtVec3(AMBER_CANYON_LAYOUT.windmillPosition)}\`，全区配置 ${S04_EXPECTED_COUNTS.total} 只风沙系怪物（普通 ${S04_EXPECTED_COUNTS.normal} + 精英 ${S04_EXPECTED_COUNTS.elite}）与首领「琥珀岩龙」。`,
      zones: '',
    },
    {
      title: 'S05 冰雪王国（frost_mirror）',
      spawn: fmtVec3(ICE_KINGDOM_LAYOUT.playerSpawn),
      arena: `${ICE_KINGDOM_LAYOUT.bossArena.name} ${fmtVec3(ICE_KINGDOM_LAYOUT.bossArena.center)} · 直径 ${ICE_KINGDOM_LAYOUT.bossArena.diameter}m`,
      portal: fmtVec3(ICE_KINGDOM_LAYOUT.portalPosition),
      checkpoints: ICE_KINGDOM_LAYOUT.checkpoints.map((c) => `${c.name} \`${fmtVec3(c.position)}\``).join('、'),
      details: `480m × 520m 连续攀升极地王国，串联镜光冰湖、29m 冰瀑布、寒晶冰洞（入口 \`${fmtVec3(ICE_KINGDOM_LAYOUT.caveEntrance)}\` → 出口 \`${fmtVec3(ICE_KINGDOM_LAYOUT.caveExit)}\`）、冰骸巨龙遗址与冰晶王城，全区配置 ${S05_EXPECTED_COUNTS.total} 只极地怪物（普通 ${S05_EXPECTED_COUNTS.normal} + 精英 ${S05_EXPECTED_COUNTS.elite}）与首领「冰川巨灵王」。`,
      zones: '',
    },
    {
      title: 'S06 冰冠堡垒（moonlit_marsh / ice_crown_fortress）',
      spawn: fmtVec3(ICE_CROWN_SPAWN),
      arena: `${ICE_CROWN_BOSS_ARENA.name} ${fmtVec3(ICE_CROWN_BOSS_ARENA.center)} · 直径 ${ICE_CROWN_BOSS_ARENA.diameter}m（有效战圈半径 ${ICE_CROWN_BOSS_ARENA.clearCombatRadius}m）`,
      portal: `返回冰雪王国 \`${fmtVec3(ICE_CROWN_RETURN_PORTAL)}\` ＆ 5F 前往碧海群岛传送门`,
      checkpoints: '1F 冰冠迎宾大厅 → 2F 冰雪王廷 → 3F 王室居住区 → 4F 冰冠观星台与露台 → 5F 冰冠角斗场',
      details: `游戏首个完整 5 层室内 3D 王宫探索场景（22 个可探索房间 + 4 座盘旋塔楼），1F–4F 实装 ${s06Counts.total} 只冰冠守卫（普通 ${s06Counts.normal} + 精英 ${s06Counts.elite}），5F 镇守三阶段首领「${LATE_REALM_BOSS_CONFIGS.moonlit_marsh.name}」。`,
      zones: '',
    },
    {
      title: 'S07 碧海群岛（coral_coast / azure_sea_archipelago）',
      spawn: fmtVec3(AZURE_SEA_ARCHIPELAGO_LAYOUT.playerSpawn),
      arena: `${AZURE_SEA_ARCHIPELAGO_LAYOUT.bossArena.name} ${fmtVec3(AZURE_SEA_ARCHIPELAGO_LAYOUT.bossArena.center)} · 直径 ${AZURE_SEA_ARCHIPELAGO_LAYOUT.bossArena.diameter}m`,
      portal: fmtVec3(AZURE_SEA_ARCHIPELAGO_LAYOUT.portalPosition),
      checkpoints: AZURE_SEA_ARCHIPELAGO_LAYOUT.checkpoints.map((c) => `${c.name} \`${fmtVec3(c.position)}\``).join('、'),
      details: `8 大海岛通过 8 座可通行桥梁/沙洲相连，含实时碧海海洋 Shader、海蚀洞穿越（\`${fmtVec3(AZURE_SEA_ARCHIPELAGO_LAYOUT.caveEntrance)}\` → \`${fmtVec3(AZURE_SEA_ARCHIPELAGO_LAYOUT.caveExit)}\`）与海上灯塔；实装 ${s07Counts.total} 只海洋怪物（普通 ${s07Counts.normal} + 精英 ${s07Counts.elite}）与三阶段首领「${LATE_REALM_BOSS_CONFIGS.coral_coast.name}」。`,
      zones: '',
    },
    {
      title: 'S08 星沙圣域（starlight_ruins / stellar_dune_sanctuary）',
      spawn: fmtVec3(STELLAR_DUNE_SANCTUARY_LAYOUT.playerSpawn),
      arena: `${STELLAR_DUNE_SANCTUARY_LAYOUT.bossArena.name} ${fmtVec3(STELLAR_DUNE_SANCTUARY_LAYOUT.bossArena.center)} · 直径 ${STELLAR_DUNE_SANCTUARY_LAYOUT.bossArena.diameter}m`,
      portal: fmtVec3(STELLAR_DUNE_SANCTUARY_LAYOUT.portalPosition),
      checkpoints: STELLAR_DUNE_SANCTUARY_LAYOUT.checkpoints.map((c) => `${c.name} \`${fmtVec3(c.position)}\``).join('、'),
      details: `沙漠古文明圣域，含狮身人面像、大金字塔、月牙泉、白石绿洲与 **${STELLAR_DUNE_SANCTUARY_LAYOUT.muralCount} 幅古代创世星象石刻壁画**；实装 ${s08Counts.total} 只星沙守卫（普通 ${s08Counts.normal} + 精英 ${s08Counts.elite}）与三阶段首领「${LATE_REALM_BOSS_CONFIGS.starlight_ruins.name}」。`,
      zones: '',
    },
    {
      title: 'S09 天空之境（sky_realm）',
      spawn: fmtVec3(SKY_REALM_LAYOUT.playerSpawn),
      arena: `${SKY_REALM_LAYOUT.bossArena.name} ${fmtVec3(SKY_REALM_LAYOUT.bossArena.center)} · 直径 ${SKY_REALM_LAYOUT.bossArena.diameter}m`,
      portal: fmtVec3(SKY_REALM_LAYOUT.portalPosition),
      checkpoints: SKY_REALM_LAYOUT.checkpoints.map((c) => `${c.name} \`${fmtVec3(c.position)}\``).join('、'),
      details: `悬浮于无边云海 Shader 之上的 4 高度层天空世界，含 **${SKY_REALM_LAYOUT.islandCount} 座浮岛**、**${SKY_REALM_LAYOUT.bridgeCount} 座空中石桥** 与 **${SKY_REALM_LAYOUT.waterfallCount} 座云海瀑布**；实装 ${s09Counts.total} 只天穹守卫（普通 ${s09Counts.normal} + 精英 ${s09Counts.elite}）与三阶段首领「${LATE_REALM_BOSS_CONFIGS.sky_realm.name}」。`,
      zones: '',
    },
    {
      title: 'S10 天空神殿（cloud_terrace / sky_temple）',
      spawn: fmtVec3(SKY_TEMPLE_LAYOUT.playerSpawn),
      arena: `三层递进圣域（P1 古代遗迹广场 / P2 铭文古碑圣殿 / P3 ${SKY_TEMPLE_LAYOUT.bossArena.name} ${fmtVec3(SKY_TEMPLE_LAYOUT.bossArena.center)} · 直径 ${SKY_TEMPLE_LAYOUT.bossArena.diameter}m）`,
      portal: '三层平台北侧通关传送门 (0.0, 28.0, -146.5)（击败三阶终极首领后激活，进入后弹出恭喜通关并可开启下一周目）',
      checkpoints: SKY_TEMPLE_LAYOUT.checkpoints.map((c) => `${c.name} \`${fmtVec3(c.position)}\``).join('、'),
      details: `深空星云/星系/中子星/黑洞背景下的远古文明终极圣殿，含 **${SKY_TEMPLE_LAYOUT.platformCount} 层递进战斗平台**、**${SKY_TEMPLE_LAYOUT.staircaseCount} 座宏伟长阶**、**${SKY_TEMPLE_LAYOUT.glyphWallCount} 面未知文明星图石壁** 与 **东/南/西/北 ${SKY_TEMPLE_LAYOUT.guardianCount} 尊 17.5m 守护巨像**。除出生起始平台外，P1/P2/P3 每层中央均整齐列阵 **5×6 = 30 只高阶精英**（共 **${S10_EXPECTED_COUNTS.totalElites} 只精英**，统一面向台阶方向、不主动巡逻）；清空当层精英后，**「${S10_FINAL_BOSS_NAME}」** 依 **一阶→二阶→三阶** 逐层降临（前两阶击败不结算经验与装备掉落，第三层彻底击败后结算终章奖励并激活三层平台北侧通关传送门，步入传送门后弹出恭喜通关并可开启下一周目）。`,
      zones: '',
    },
  ];

  const detailMarkdown = layoutSections
    .map(
      (s) => `### ${s.title}
- **玩家出生点**：\`${s.spawn}\`
- **首领战场**：${s.arena}
- **下关传送门**：\`${s.portal}\`
- **沿途检查点**：${s.checkpoints}
- **结构与实装亮点**：${s.details}${s.zones ? `\n- **子分区设计**：\n${s.zones}` : ''}`,
    )
    .join('\n\n');

  const markdown = `# 第二章：十境世界观与空间架构全表

## 2.1 十境顺序与连通拓扑

\`\`\`
S01 湖泊秘境 ──▶ S02 天瀑山谷 ──▶ S03 晶露森林 ──▶ S04 琥珀风谷 ──▶ S05 冰雪王国
   ──▶ S06 冰冠堡垒 ──▶ S07 碧海群岛 ──▶ S08 星沙圣域 ──▶ S09 天空之境 ──▶ S10 天空神殿（终章）
\`\`\`

| 序号 | 区域名称与内部 ID | 主题副标题 | 推荐等级 | 难度倍率 | 专属服装 | 当前开发状态 |
| --- | --- | --- | --- | --- | --- | --- |
${realmOverviewRows}

## 2.2 主角十境专属服装五维进阶设计规范

- **换装与装备规则锁定**：角色进入对应区域时**直接自动切换**当前区域专属服装（**无换装特效**）；穿戴/更换任意品质装备仅提升角色四维属性，**不覆盖**区域专属服装外观。
- **五维渐进式视觉成长脉络**（初入幻境 → 历练成长 → 强者蜕变 → 幻境传奇）：
  1. **护甲材质进阶**：S01 纯布衣 → S02 布衣+轻革 → S03 轻皮甲 → S04 强化游侠皮甲 → S05 锁子甲+雪绒 → S06 锁子甲+附加板甲 → S07 雕花海纹板甲 → S08 圣殿白金板甲 → S09 全身羽翼板甲 → S10 至尊神殿全身圣甲。
  2. **头饰进阶**：无头饰（S01）→ 布额带双飘带（S02）→ 木藤粉晶额冠（S03）→ 羽饰游侠帽（S04）→ 雪绒兜帽（S05）→ 开面骑士铁盔（S06）→ 金脊浪冠盔（S07）→ 白金星芒圣盔（S08）→ 银白双翼骑士盔（S09）→ 至尊紫晶金翼王冠圣盔（S10）。
  3. **披风与背部徽章进阶**：无披风/短肩围领与叶瓣肩披（S01–S03）→ 单肩不对称长披风（S04，无徽章）→ 全幅双肩雪绒大披风（S05，无中央徽章）→ 五大区域专属华丽徽章大披风（S06 冰蓝六角雪花、S07 鎏金海浪珍珠、S08 星空太阳新月、S09 宝蓝双翼圣光星徽、S10 皇家紫蓝鎏金双层神殿双翼圣徽）。
  4. **单手剑与盾牌同步进阶**：从 S01 **新手短剑 + 朴素木质圆盾**，逐境升级为海浪、晶露藤蔓、琥珀游侠、寒晶冰雪、霜曜圣剑盾、碧海航风、星沙圣剑盾、苍穹圣剑盾，直至终章 S10 **天殿圣剑 + 天殿圣盾**。

### 十境专属服装进阶总对照表

| 境序与区域 | 服装名称 | 阶段与护甲材质 | 头饰进阶 | 披风与背部徽章 | 配套单手剑与盾牌 | 主色 / 披风 / 镶边 |
| --- | --- | --- | --- | --- | --- | --- |
${DREAMLAND_REALMS.map((r) => {
  const c = REGION_COSTUMES[r.id];
  return `| ${c.sceneCode} ${r.name} | **${c.name}** | ${c.stageTag} | ${c.headgearLabel} | ${c.capeLabel} | **${c.swordName}** + **${c.shieldName}** | \`${c.tunicColor}\` / \`${c.capeColor}\` / \`${c.trimColor}\` |`;
}).join('\n')}

### 十境进阶总设计图（正面 & 背面）

![《幻境之旅》主角十区域专属服装进阶总设计图（正面）](/assets/concept-art/HERO_Costume_Overview_Front.jpg)

![《幻境之旅》主角十区域专属服装进阶总设计图（背面）](/assets/concept-art/HERO_Costume_Overview_Back.jpg)

### S01–S10 十套专属服装独立三视图与剑盾定稿

${DREAMLAND_REALMS.map((r) => {
  const c = REGION_COSTUMES[r.id];
  return `#### ${c.sceneCode} ${r.name} — ${c.name}（${c.armorLabel}）
- **服装细部**：${c.armorDescription}
- **头饰 / 披风**：${c.headgearLabel} ｜ ${c.capeLabel}
- **配套武装**：**${c.swordName}**（${c.swordDescription}）＋ **${c.shieldName}**（${c.shieldDescription}）

![${c.sceneCode} ${r.name} — ${c.name} 正侧背三视图](${c.turnaroundUrl})`;
}).join('\n\n')}

## 2.3 各区域空间锚点与地形拓扑详情

${detailMarkdown}
`;

  return {
    id: '02-world-realms',
    order: 2,
    slug: 'world-and-realms',
    title: '十境世界、主角十境服装与空间拓扑',
    subtitle: 'S01–S10 顺序路径、主角五维进阶服装与全套 12 张三视图、检查点与 BOSS 战场坐标',
    summary: '完整汇总 10 大探索区域路线、主角十境渐进式护甲/头盔/披风徽章/剑盾规范（含 12 张定稿总图与三视图）及全部空间锚点。',
    tags: ['十大区域', '十境进阶服装', '12张主角图档', '关卡坐标'],
    markdown,
  };
}

function buildCombatAndUiChapter(): DesignDocChapter {
  const lightCombos = [
    SWORD_ATTACK_CONFIGS.Attack_1,
    SWORD_ATTACK_CONFIGS.Attack_2,
    SWORD_ATTACK_CONFIGS.Attack_3,
  ];
  const comboRows = lightCombos
    .map(
      (c) =>
        `| ${c.id}（${c.label}） | ${c.windupSec.toFixed(2)}s | ${c.activeSec.toFixed(2)}s | ${c.recoverySec.toFixed(2)}s | ${c.damageMultiplier.toFixed(2)}× | ${c.range.toFixed(2)}m | ±${Math.round((c.arcHalfAngleRad * 180) / Math.PI)}° | ${c.maxLungeDistance.toFixed(2)}m | ${c.dodgeCancelFromSec.toFixed(2)}s 起 |`,
    )
    .join('\n');

  const markdown = `# 第三章：主角操控、战斗表现与双端 UI 交互规范

## 3.1 基础移动与战斗动作体系

- **移动与跳跃**：支持自由 3D 第三人称移动与 **二段跳**；跳跃过程中禁止空中攻击与空中格挡，专注跨越水波/环形震荡与立体台地。
- **闪避位移**：快速冲刺位移（无精力消耗），**无无敌帧**（\`dodgeHasInvulnerability = false\`），依赖时机与走位离开红圈预警区域；可在每段普攻达到 \`dodgeCancelFromSec\` 后取消收势立刻闪避。
- **已移除独立重击**：为优化移动端拇指轮盘手感并杜绝 PC 点击攻击误触发蓄力提示导致的状态栏闪烁，角色 **已移除独立重击与长按蓄力攻击**，鼠标左键或触屏攻击键点击即直接连贯释放三段轻击连斩。
- **盾牌正面格挡**：按住 **右键 / Q**（PC）或 **格挡键**（手机）举盾防御，正面 ±${Math.round((SHIELD_BLOCK_CONFIG.frontBlockHalfAngleRad * 180) / Math.PI)}° 扇区内减伤 **${fmtPct(SHIELD_BLOCK_CONFIG.damageReduction)}**，举盾移速倍率为 \`${SHIELD_BLOCK_CONFIG.moveSpeedMultiplier}×\`，背后受击无法格挡。

### 三段单手剑轻击连招参数表

| 招式段位 | 前摇 | 判定激活 | 收招硬直 | 伤害倍率 | 攻击距离 | 扇形半角 | 最大前冲步幅 | 闪避取消时机 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
${comboRows}

### 五项主动技能独立动作编排（PHASE CF-06）

- **盾击（\`Skill_ShieldBash\`，0.46s）**：沉身收盾蓄力（0–0.10s）→ 左肩直推盾牌正前方爆破撞击并后展右剑平衡（0.10–0.26s）→ 稳身收势（0.26–0.46s，可随时移动/攻击取消）。
- **突刺（\`Skill_AzureThrust\`，0.44s + 0.14s 收势）**：与真实物理冲锋位移严格 1:1 同步，前冲期间右剑水平前伸直线穿透、左盾后收减阻（与普通闪避姿势彻底区分）。
- **坚毅 / 狂暴（\`Skill_Fortitude\` / \`Skill_Berserk\`，上身叠加通道）**：站立时执行全身定势，**奔跑/行走中仅叠加上身举盾护体或展臂扬剑战吼姿态，100% 完整保留下肢步态**。
- **星辉暴击终结（\`Skill_DreamlightFinisher\`，4.00s + 0.30s 收剑余韵）**：严格对齐 10 拍演出时间轴（\`0.18s..3.34s\`），循环使用 4 种专属星斩动作（含第 4/7/10 拍凌空交叉重劈），3.52–4.00s 高跃蓄星俯冲砸击直落必暴击终结帧，结算后进入 0.30s 可取消收剑余韵。

## 3.2 轻度软锁定与防穿模机制

- **自由镜头原则**：不启用强锁相机（\`hasEnemyLockOn = false\`），玩家可随时转动视角脱离目标。
- **攻击辅助索敌**（\`SOFT_LOCK_ON_CONFIG\`）：
  - 普通怪最大软锁表面距离 \`${SOFT_LOCK_ON_CONFIG.maxSurfaceRange}m\`，巨型 BOSS \`${SOFT_LOCK_ON_CONFIG.bossMaxSurfaceRange}m\`，超过 \`${SOFT_LOCK_ON_CONFIG.disengageSurfaceRange}m\` 自动脱离。
  - 最大转向速率上限 \`${SOFT_LOCK_ON_CONFIG.maxTurnSpeedRadPerSec.toFixed(2)} rad/s\`，平滑修正挥剑朝向。
  - 表面停距约束（普通目标 \`${SOFT_LOCK_ON_CONFIG.stopLungeSurfaceGap}m\` / BOSS \`${SOFT_LOCK_ON_CONFIG.bossStopLungeSurfaceGap}m\`），确保连续挥砍贴近但不穿透怪物碰撞体。

## 3.3 星辉暴击条、命中反馈与全局连击系统（CF-03 / CF-04）

- **星辉暴击条蓄能与释放**：每次有效普攻或剑术技能命中固定积累 **+${Number(HERO_RULES.critGainPerHit.toFixed(2))}%** 暴击条（共 **${HERO_RULES.critHitsToFull} 次**有效命中蓄满 \`100%\`）；蓄满后按下 **5 号技能「星辉暴击终结」**，立即消耗全部暴击条锁定目标发动 4 秒十拍星辉连斩，终结瞬间必定触发 **${RPG_COMBAT_RULES.critDamageMultiplier}× 暴击伤害** 爆发并附带固定 **1 秒眩晕**（可直接打断技能前摇）。
- **分级方向性命中火花（CF-03）**：基于统一 \`InstancedMesh\` 零额外 Draw Call 池渲染 \`light / heavy / shield_bash / thrust / finisher / crit\` 六级受击星芒火花，沿攻击矢量精准飞溅，兼顾清晰打击反馈与高帧率稳定性。
- **暴击独立视听反馈（CF-03）**：暴击命中独立触发金橙强化飘字脉冲与清脆金属瞬态音效（\`crit_hit\`），BOSS 多段/AOE 命中配备攻击实例去重限频，防止爆音刺耳。
- **全局 \`COMBO ×N\` 连击 HUD（CF-03）**：纯视觉战斗节奏提示（锚定于顶部怪物/BOSS 血条右侧，**严禁附带任何攻击/暴击数值增益**）；每次有效击中目标的出招/技能施放增加 1 层连击，AOE 同时命中多名敌人仅计 \`+1\`，脱战 3.2 秒后优雅归零。
- **十大 BOSS 统一局部加性受击反馈（CF-04-BASE / CF-04-6）**：S01–S10 全部 10 位实战 BOSS（含 S10 三阶星穹神殿圣主）统一接入 \`MonsterHitReaction\` 纯逻辑核与局部骨骼加性叠加（按轻击/重创/暴击/盾击/突刺/终结技分级产生受击倾角、压缩与受击闪白，平滑恢复至当前动画实时姿态，严禁修改真实物理坐标、碰撞体或打断预警机制）。

## 3.4 最新双端 HUD 与操控界面规范

### 一、手机/平板横屏全屏界面（自动锁横屏 + 右手双环动作轮盘）
- **点击开始/继续自动全屏锁横屏**：移动设备与平板在开始画面点击进入游戏时，自动请求全屏并锁定横屏视口。
- **彻底取消底部横向技能栏**，全面释放中下方核心 3D 视野：
  - **左下角**：纯透明无黑底虚拟移动摇杆（外环 \`h-28 w-28\` + 中心随动摇杆球）。
  - **右下角双环轮盘中心**：攻击主按钮（\`h-16 w-16\` 玫瑰红圆键，点击直接三连斩）。
  - **第一圈（内环 · 围绕攻击键紧邻排布）**：
    - \`180°\` 左侧：**格挡**（按住举盾）
    - \`135°\` 左上：**闪避**（纯位移）
    - \`90°\` 正上：**跳跃 / 二段跳**
  - **第二圈（外环 · 围绕攻击键外侧弧线排布）**：顺时针依次排列角色 **5 大主动技能**（1 盾击 → 2 突刺 → 3 坚毅 → 4 狂暴 → 5 星辉终结），外侧顺手位置紧邻放置 **快捷生命药水** 按钮与剩余瓶数角标（自动优先饮用最高回复档位药水，${RPG_COMBAT_RULES.potionCooldownSec}s 冷却）。

### 二、左上角精简透明角色状态区
- 去除黑色大底纹，采用极简透明叠字排版，紧凑整合 4 项核心数据：
  1. **等级与生命值**：\`Lv.X\` + \`HP 当前/上限\` + 翠绿血量进度条
  2. **暴击条**：\`暴击 X/${HERO_RULES.critHitsToFull}\` + 星辉满格高亮提示
  3. **经验值**：\`XP 当前/升级所需\` 细进度条
  4. **状态增益标签**：\`坚毅\`（护体减伤）、\`狂暴\`（伤害强化）与免控保护的透明实时倒计时标签（不显示任何药水增益标签，药水仅负责瞬间回血与 ${RPG_COMBAT_RULES.potionCooldownSec}s 冷却提示）

### 三、画面最上方系统栏与提示区
- **透明无黑底单行系统条**：区域名、周目标识、金币、当前怪物进度、以及「面板 / 技能(C) / 背包 / 商店(P) / 回入口 / 设置 / 音效 / 全屏 / 退出」紧凑小按钮。
- **顶部居中半透明预警区**：BOSS/敌人血条及紧随血条右侧的 **\`COMBO ×N\`** 连击徽章、红/橙/蓝招式预警倒计时条、残余 ≤3 只怪物方位指引条、以及传送门激活距离提示条，全部悬浮于画面正上方。
- **右上角透明播报区**：空气墙碰撞提示、战斗事件、阶段切换与升级/掉落轻提示卡片。

### 四、PC 端键鼠精简布局
- 画面底部中央保持完全干净空旷，右下角收敛为紧凑小巧的 \`36px × 36px\`（\`h-9 w-9\`）玻璃态 **5 技能 + 生命药水快捷条**。
- **PC 默认键位**：\`WASD\` 移动 · \`Space\` 跳跃/二段跳 · \`Shift\` 闪避 · \`鼠标左键\` 点击三连斩/拖拽旋转视角 · \`鼠标右键 / Q\` 举盾格挡 · \`1–5\` 释放五大技能 · \`F / 6\` 快捷喝生命药水（优先使用背包最高回复药水） · \`C / B / P\` 分别开关技能/背包/商店抽屉。
`;

  return {
    id: '03-combat-ui',
    order: 3,
    slug: 'combat-and-ui',
    title: '战斗机制与双端 UI 规范',
    subtitle: '三段连斩参数、5 项技能动作、打击感/COMBO/BOSS受击反馈及双端透明 HUD',
    summary: '详述已去除重击后的三段剑术连招数据、CF-03/04/06 战斗视觉反馈规范与最新双端透明 HUD 架构。',
    tags: ['战斗数值', '打击反馈', '双环轮盘', '双端UI'],
    markdown,
  };
}

function buildRpgItemsChapter(): DesignDocChapter {
  const sampleLevels = [1, 2, 5, 10, 15, 20, 25, 30, 35, 40, 45, 48, 50];
  const fullLevelRows = HERO_LEVEL_TABLE.map(
    (entry) =>
      `| Lv.${entry.level} | ${entry.xpToNext === 0 ? 'MAX' : entry.xpToNext} | ${entry.baseStats.maxHp} | ${entry.baseStats.attack} | ${entry.baseStats.defense} | ${fmtPct(entry.baseStats.critRate)} |`,
  ).join('\n');

  const keyLevelSummary = sampleLevels
    .map((lvl) => {
      const e = HERO_LEVEL_TABLE[lvl - 1];
      return `Lv.${e.level}（HP ${e.baseStats.maxHp} / 攻 ${e.baseStats.attack} / 防 ${e.baseStats.defense} / 暴击 ${fmtPct(e.baseStats.critRate)}）`;
    })
    .join(' · ');

  const skillRows = HERO_SKILLS.map((s, idx) => {
    const mastery = SKILL_MASTERY_PER_UPGRADE[s.id];
    let effectText = '';
    if (s.kind === 'buff_skill') {
      const basePct = Math.round((s.buffValue ?? 0) * 100);
      const perRankPct = Math.round((s.buffValuePerRank ?? 0) * 100);
      const durPerRank = s.buffDurationPerRankSec ?? 0;
      const effDesc =
        s.buffKind === 'damage_reduction'
          ? `减伤 ${basePct}%（每级 +${perRankPct}%，上限 100%）`
          : `全伤害 +${basePct}%（每级 +${perRankPct}%）`;
      effectText = `初始持续 ${s.buffDurationSec}s（每级 +${durPerRank}s），${effDesc}，每级冷却 -${s.cooldownReductionPerRankSec}s`;
    } else if (s.kind === 'crit_finisher') {
      effectText = `满暴击条（${HERO_RULES.critHitsToFull} 击）释放，持续 4s 十拍连斩，基础 ${Math.round(s.baseDamageMultiplier * 100)}%（每级 +${Math.round(s.damageMultiplierPerRank * 100)}%），终结必暴击（${RPG_COMBAT_RULES.critDamageMultiplier}×）并眩晕 ${s.baseStunSec ?? 1}s`;
    } else {
      effectText = `基础 ${Math.round(s.baseDamageMultiplier * 100)}%（每级 +${Math.round(s.damageMultiplierPerRank * 100)}%）${s.baseStunSec ? `，眩晕 ${s.baseStunSec}s（每级 +${s.stunSecPerRank ?? 0}s，可打断前摇）` : '（无眩晕、不可打断前摇）'}，范围 ${s.range}m / ${s.arcDegrees}°`;
    }
    return `| ${idx + 1} | **${s.name}** | Lv.${s.unlockLevel} | ${s.cooldownSec}s | Lv.${s.maxRank} | ${effectText} | ${mastery?.label ?? '-'} |`;
  }).join('\n');

  const equipRows = EQUIPMENT_CATALOG.map((item) => {
    const realmName = REALM_BY_ID[item.realmId]?.name ?? item.realmId;
    const slotLabel = EQUIPMENT_SLOT_META[item.slot].label;
    const qualityLabel = EQUIPMENT_QUALITY_META[item.quality].label;
    return `| ${realmName} | **${item.name}** | ${slotLabel} | ${qualityLabel} | Lv.${item.requiredLevel} | 首领宝箱掉落 / 回收 ${item.sellPrice}G | ${fmtStats(item.stats)} |`;
  }).join('\n');

  const potionRows = POTION_CATALOG.map((p) => {
    const eff =
      p.effect === 'heal'
        ? `立即恢复 ${p.value} HP`
        : p.effect === 'attack_boost'
          ? `${p.durationSec}s 内攻击力 +${Math.round(p.value * 100)}%`
          : `${p.durationSec}s 内防御力 +${Math.round(p.value * 100)}%`;
    return `| **${p.name}** | ${eff} | ${p.buyPrice}G / ${p.sellPrice}G | ${p.maxStack} | ${p.description} |`;
  }).join('\n');

  const incomingScaleRows = DREAMLAND_REALMS.map(
    (r) =>
      `| ${String(r.order).padStart(2, '0')} | ${r.name} | \`${r.id}\` | **${RPG_COMBAT_RULES.realmIncomingAttackScale[r.id].toFixed(2)}×** |`,
  ).join('\n');

  const shopRows = Object.entries(REALM_SHOP_ITEM_IDS)
    .map(([realmKey, shelf]) => {
      const realmName = REALM_BY_ID[realmKey as RealmId]?.name ?? realmKey;
      const eqNames =
        shelf.equipment.length > 0
          ? shelf.equipment.map((id) => EQUIPMENT_BY_ID[id]?.name ?? id).join('、')
          : '已停售（装备仅由首领宝箱掉落；支持闲置装备 1G/件回收）';
      const potNames = shelf.potions
        .map((id) => POTION_CATALOG.find((p) => p.id === id)?.name ?? id)
        .join('、');
      return `| **${realmName}** | ${eqNames} | ${potNames} |`;
    })
    .join('\n');

  const markdown = `# 第四章：RPG 数值体系、技能成长与装备药水图鉴

## 4.1 角色属性与 Lv.1–Lv.50 成长曲线

- **初始资源**：出生 \`Lv.${HERO_RULES.startingLevel}\`，携带 **${HERO_RULES.startingGold}G**，每升 1 级获得 **${HERO_RULES.skillPointsPerLevelUp}** 点技能点。
- **阶段目标**：清空 S01–S09 全境怪物与首领踏入 S10 天空神殿时，主角自然升级至 **Lv.48** 左右，留有冲击 Lv.50 满级的成长空间。
- **核心节点速览**：${keyLevelSummary}
- **伤害与药水规则要点**：
  - 暴击伤害倍率：**${RPG_COMBAT_RULES.critDamageMultiplier}×**（星辉暴击终结必然触发暴击）
  - 药水共用冷却：**${RPG_COMBAT_RULES.potionCooldownSec}s**
  - **纯生命恢复药水体系**：全游戏仅提供 **${POTION_CATALOG.length} 档**瞬间恢复生命药水，**已取消攻防临时增益药水**，严禁设置精力药水。

### 区域来袭攻击缩放表（保持中后期战斗张力）

| 序号 | 区域名称 | 区域 ID | 来袭伤害缩放倍率 |
| --- | --- | --- | --- |
${incomingScaleRows}

## 4.2 五大技能与剑术修为面板加成

每次投入 1 技能点升级任意技能，除强化技能实战威力外，还将 **永久提升对应四维面板**（替代冗余装备强化系统）：

| 快捷键 | 技能名称 | 解锁等级 | 基础冷却 | 等级上限 | 实战效果与成长 | 剑术修为永久加成 |
| --- | --- | --- | --- | --- | --- | --- |
${skillRows}

## 4.3 史诗/传说双品质装备池与全 ${EQUIPMENT_CATALOG.length} 件紧凑尺度装备清单

- **精简双品质体系**：已彻底取消「普通 / 优秀 / 稀有」三档装备，全游戏仅保留 ${Object.values(EQUIPMENT_QUALITY_META)
    .map((m) => `**${m.label}**（${m.multiplier}×）`)
    .join(' 与 ')}；S01–S10 每个秘境均配齐 6 大部位（武器 / 盾牌 / 头盔 / 盔甲 / 鞋子 / 饰品）× 2 品质 = 12 件专属装备，总计 **${EQUIPMENT_CATALOG.length} 件**。旧存档中已移除的低品质装备在读档时自动清理。
- **纯首领宝箱掉落与 5 分钟重置循环**：
  - 商店已全面停止出售装备，普通与精英怪仅掉落经验与金币，**全部装备仅通过击败各境 BOSS 开启 3D 金色战利品宝箱获取**（S10 需在第三平台彻底击败三阶圣主后掉落）。
  - 每次开启首领宝箱从当境 12 件装备池中随机抽取 **4 件互不重复的装备**：**2 件 100% 必出传说 + 2 件各 50% 概率史诗 / 50% 概率传说**；全品质装备回收价格统一设定为 **1 金币/件**。
  - 首领被击败后自动开启 **5 分钟实时重置倒计时**（首次击败永久解锁当境传送门）；倒计时结束后首领自动重新刷新（S10 从第一平台重新开启三阶圣主讨伐），重复击杀可继续获得金币与全新 4 件随机装备宝箱（不重复发放首通经验）。
- **紧凑 1/5 RPG 数值标定说明**：整体装备属性、角色等级成长、技能永久修为加成、药水恢复量及 S01–S10 怪物/首领血攻防均已同步精简至约 1/5 的紧凑 RPG 尺度，伤害减免公式同步标定为 \`20 / (20 + 防御 × 3.5)\`（暴击率上限 90%、减伤上限 100%），确保从零装备开荒 S01 到多周目高阶挑战均具备清晰可读的数值与紧张攻防节奏。

| 所属秘境 | 装备名称 | 部位 | 品质 | 需求等级 | 获取 / 回收 | 属性加成 |
| --- | --- | --- | --- | --- | --- | --- |
${equipRows}

## 4.4 全部 ${POTION_CATALOG.length} 种生命恢复药水与 S01–S10 补给回收商店

| 药水名称 | 效果与时长 | 买 / 卖价 | 堆叠上限 | 说明 |
| --- | --- | --- | --- | --- |
${potionRows}

### S01–S10 秘境补给商店配置（P 键或右上角「商店」打开）

| 区域商店 | 装备出售与回收说明 | 在售生命药水列表 |
| --- | --- | --- |
${shopRows}

## 4.5 多周目（NG+）继承、Lv.100 封顶与难度/奖励/装备递进倍率

通关 S10 天空神殿三阶圣主后步入北侧终章传送门或在开始画面自由选择 **二周目/多周目** 后，角色全部等级、属性、技能、装备、背包与金币完整继承，等级上限提升至 **Lv.${getNgPlusMaxLevel(1)}**（累计 **99 点技能点**，刚好可将技能 1–4 升至 **Lv.20**、技能 5「星辉暴击终结」升至 **Lv.24**）。**三周目及后续周目角色等级硬性封顶 Lv.100（不再升级），且全部首领掉落装备的需求等级统一停留在 Lv.100（回收价始终为 1 金币）**，但装备攻防血暴击词条与怪物/首领难度仍沿周目曲线持续严格递增、永不倒挂：

| 境序 | 区域名称 | 普通/精英（血/防/攻倍率） | BOSS 专属（血/防/攻倍率） | 经验 / 金币倍率 | 装备相对 S10 终章（攻/防/血系数） | 回收价 |
| --- | --- | --- | --- | --- | --- | --- |
${DREAMLAND_REALMS.map((r) => {
  const m = getNgPlusMultipliers(r.id, 1);
  return `| ${String(r.order).padStart(2, '0')} | **${r.name}** | ${m.hpMult}× / ${m.defMult}× / ${m.atkMult}× | ${m.bossHpMult}× / ${m.bossDefMult}× / ${m.bossAtkMult}× | ${m.xpMult}× / ${m.goldMult}× | ${m.equipAtkFactor}× / ${m.equipDefFactor}× / ${m.equipHpFactor}× | 1G |`;
}).join('\n')}

## 4.6 完整 1–50 级确定性属性数值表

| 等级 | 升下级所需 XP | 基础生命 | 基础攻击 | 基础防御 | 基础暴击率 |
| --- | --- | --- | --- | --- | --- |
${fullLevelRows}
`;

  return {
    id: '04-rpg-items',
    order: 4,
    slug: 'rpg-stats-skills-items',
    title: 'RPG 数值、技能与装备药水',
    subtitle: `Lv.1–50 成长表、5 大技能修为、${EQUIPMENT_CATALOG.length} 件装备、${POTION_CATALOG.length} 种生命药水与二周目倍率`,
    summary: `包含全 50 级精准面板数据、技能升级永久修为表、S01–S10 攻击缩放、全套 ${EQUIPMENT_CATALOG.length} 件重平衡装备、S01–S10 商店清单及二周目递进倍率。`,
    tags: ['50级曲线', '技能修为', `${EQUIPMENT_CATALOG.length}件装备`, '纯生命药水', '二周目倍率'],
    markdown,
  };
}

function buildEnemyRowsForRealm(
  defs: Readonly<Record<string, EnemyDefinition>>,
  counts: Readonly<Record<string, number>>,
): string {
  return Object.entries(defs)
    .map(([code, def]) => {
      const reward = RPG_ENEMY_REWARD_TABLE[code] ?? RPG_ENEMY_REWARD_TABLE[def.id];
      const count = counts[code] ?? 0;
      const tierLabel = def.tier === 'elite' ? '精英' : '普通';
      const motionSpec = `移${def.moveSpeed} / 索${def.detectRange}m / 脱${def.leashRange}m / 攻距${def.attackRange}m / R${def.bodyRadius}·H${def.hitHeight}`;
      const skills = def.attacks
        .map(
          (a) =>
            `${a.name}（${fmtShape(a.shape)} R${a.radius}m · 前${a.telegraphSec}/效${a.activeSec}/收${a.recoverySec}s · ${Math.round(a.damageMultiplier * 100)}%）`,
        )
        .join('；');
      return `| \`${code}\` | **${def.name}** | ${tierLabel} × ${count} | Lv.${def.level} | ${def.maxHp} | ${def.attack} | ${def.defense} | ${motionSpec} | ${reward?.xpReward ?? def.xpReward} XP / ${reward?.goldReward ?? def.goldReward}G | ${skills} |`;
    })
    .join('\n');
}

function buildLateEnemyRowsForRealm(realmId: LateRealmId): string {
  const { bySpecies } = getLateRealmCounts(realmId);
  const recLevel = LATE_REALM_RECOMMENDED_LEVEL[realmId];
  return LATE_REALM_SPECIES_BY_REALM[realmId]
    .map((code) => {
      const def = LATE_MONSTER_SPECIES[code];
      const reward = RPG_ENEMY_REWARD_TABLE[code];
      const count = bySpecies[code] ?? 0;
      const tierLabel = def.tier === 'elite' ? '精英' : '普通';
      const lvl = def.tier === 'elite' ? recLevel + 1 : recLevel - 1;
      const motionSpec = `移${def.moveSpeed}(巡${def.patrolSpeed}) / 索${def.detectRange}m / 脱${def.leashRange}m / R${def.bodyRadius}·H${def.hitHeight}·×${def.scale}`;
      const skills = def.attacks
        .map(
          (a) =>
            `${a.name}（${fmtShape(a.shape)} 距${a.range}/R${a.radius}m · 前${a.telegraphSec}/效${a.activeSec}/收${a.recoverySec}/CD${a.cooldownSec}s · ${Math.round(a.damageMult * 100)}%${a.crowdControl ? ` · ${a.crowdControl.label}${a.crowdControl.durationSec}s` : ''}）`,
        )
        .join('；');
      return `| \`${code}\` | **${def.name}** | ${tierLabel} × ${count} | Lv.${lvl} | ${def.maxHp} | ${def.attack} | ${def.defense} | ${motionSpec} | ${reward?.xpReward ?? 0} XP / ${reward?.goldReward ?? 0}G | ${skills} |`;
    })
    .join('\n');
}

function buildS10EnemyRows(): string {
  const bySpecies: Record<string, number> = {};
  for (const item of S10_SKY_TEMPLE_ROSTER) {
    bySpecies[item.speciesId] = (bySpecies[item.speciesId] ?? 0) + 1;
  }
  return S10_SPECIES_IDS.map((code, idx) => {
    const def = S10_MONSTER_SPECIES[code];
    const reward = RPG_ENEMY_REWARD_TABLE[code];
    const count = bySpecies[code] ?? 0;
    const lvl = idx < 2 ? 47 : 48;
    const motionSpec = `移${def.moveSpeed}(不巡逻) / 索${def.detectRange}m / 脱${def.leashRange}m / R${def.bodyRadius}·H${def.hitHeight}·×${def.scale}`;
    const skills = def.attacks
      .map(
        (a) =>
          `${a.name}（${fmtShape(a.shape)} 距${a.range}/R${a.radius}m · 前${a.telegraphSec}/效${a.activeSec}/收${a.recoverySec}/CD${a.cooldownSec}s · ${Math.round(a.damageMult * 100)}%${a.crowdControl ? ` · ${a.crowdControl.label}${a.crowdControl.durationSec}s` : ''}）`,
      )
      .join('；');
    return `| \`${code}\` | **${def.name}** | 精英 × ${count} | Lv.${lvl} | ${def.maxHp} | ${def.attack} | ${def.defense} | ${motionSpec} | ${reward?.xpReward ?? 0} XP / ${reward?.goldReward ?? 0}G | ${skills} |`;
  }).join('\n');
}

function buildMonsterArtArchiveMarkdown(artCatalog: ConceptArtCatalog): string {
  const sceneOrder: Array<CharacterArtAsset['sceneCode']> = [
    'S01',
    'S02',
    'S03',
    'S04',
    'S05',
    'S06',
    'S07',
    'S08',
    'S09',
    'S10',
  ];

  const sceneSummaryRows = artCatalog.scenes
    .map(
      (s) =>
        `| **${s.sceneCode} ${s.realmName}** | Lv.${s.recommendedLevel[0]}–${s.recommendedLevel[1]} | ${s.implementationLabel} | ${s.total} 个档案 | ${s.completed} / ${s.total} 已出图 | **${s.artAssetCount} 张** |`,
    )
    .join('\n');

  const monsterAssetsByScene = new Map<string, CharacterArtAsset[]>();
  for (const asset of CHARACTER_ART_ASSETS) {
    if (asset.tier === 'hero') continue;
    const list = monsterAssetsByScene.get(asset.sceneCode) ?? [];
    list.push(asset);
    monsterAssetsByScene.set(asset.sceneCode, list);
  }

  const perSceneGalleryBlocks: string[] = [];
  for (const sc of sceneOrder) {
    const assets = monsterAssetsByScene.get(sc);
    if (!assets || assets.length === 0) continue;
    const realmName = assets[0].realmName;

    const groupedByChar = new Map<string, CharacterArtAsset[]>();
    for (const a of assets) {
      const list = groupedByChar.get(a.characterId) ?? [];
      list.push(a);
      groupedByChar.set(a.characterId, list);
    }

    const charSections: string[] = [];
    for (const [charId, charAssets] of groupedByChar.entries()) {
      const head = charAssets[0];
      const tierLabel = head.tier === 'boss' ? '首领 BOSS' : head.tier === 'elite' ? '精英 / 守护' : '普通怪物';
      const imgs = charAssets
        .map((item) => {
          const kindLabel = CHARACTER_ART_KIND_LABELS[item.kind];
          const noteSuffix = item.note ? ` — ${item.note}` : '';
          return `- **${kindLabel}**（\`${item.filename}\`）${noteSuffix}\n\n![${item.characterId} ${item.characterName} · ${kindLabel}](${item.url})`;
        })
        .join('\n\n');
      charSections.push(`#### ${charId} · ${head.characterName}（${tierLabel} · ${charAssets.length} 张）\n\n${imgs}`);
    }

    perSceneGalleryBlocks.push(
      `### ${sc} ${realmName} — 怪物 / BOSS 美术图档（共 ${assets.length} 张）\n\n${charSections.join('\n\n')}`,
    );
  }

  const fullIndexRows = CHARACTER_ART_ASSETS.map(
    (a, idx) =>
      `| ${idx + 1} | ${a.sceneCode} | \`${a.characterId}\` | **${a.characterName}** | ${a.tier === 'hero' ? '主角' : a.tier === 'boss' ? 'BOSS' : a.tier === 'elite' ? '精英/守护' : '普通怪'} | ${CHARACTER_ART_KIND_LABELS[a.kind]} | \`${a.filename}\` | \`${a.url}\` |`,
  ).join('\n');

  return `## 5.5 全项目主角、怪物与 BOSS 美术原画 / 三视图 / 动作图档案馆（共 ${CHARACTER_ART_ASSETS.length} 张）

为永久保存《幻境之旅》全部美术设定资料，本文档及配套 JSON / HTML 导出包已 **完整归档磁盘中全部 ${CHARACTER_ART_ASSETS.length} 张成图资源**（主角十境总图与三视图 ${HERO_COSTUME_ART_ASSETS.length} 张已嵌入第二章；怪物、精英、BOSS 与神殿巨像的全身概念图、正侧背三视图、关键动作图及 BOSS 阶段技能图共 ${CHARACTER_ART_ASSETS.length - HERO_COSTUME_ART_ASSETS.length} 张全部收录如下）。

### S01–S10 原画图鉴覆盖总表

| 境序与秘境 | 推荐等级 | 实装状态 | 图鉴角色数 | 原画完成度 | 已归档图档 |
| --- | --- | --- | --- | --- | --- |
${sceneSummaryRows}

${perSceneGalleryBlocks.join('\n\n')}

### 全 ${CHARACTER_ART_ASSETS.length} 张原画 / 三视图 / 动作图索引总表

| 序号 | 境序 | 角色编码 | 角色名称 | 类型 | 图档类别 | 文件名 | 静态资源路径 |
| --- | --- | --- | --- | --- | --- | --- | --- |
${fullIndexRows}`;
}

function buildEnemiesBossesChapter(artCatalog: ConceptArtCatalog): DesignDocChapter {
  const totals = computeCombatEcosystemTotals();
  const s01Rows = buildEnemyRowsForRealm(S01_V2_ENEMY_DEFINITIONS, S01_V2_EXPECTED_COUNTS.bySpecies);
  const s02Rows = buildEnemyRowsForRealm(S02_ENEMY_DEFINITIONS, S02_EXPECTED_COUNTS.bySpecies);
  const s03Rows = buildEnemyRowsForRealm(S03_ENEMY_DEFINITIONS, S03_EXPECTED_COUNTS.bySpecies);
  const s04Rows = buildEnemyRowsForRealm(S04_ENEMY_DEFINITIONS, S04_EXPECTED_COUNTS.bySpecies);
  const s05Rows = buildEnemyRowsForRealm(S05_ENEMY_DEFINITIONS, S05_EXPECTED_COUNTS.bySpecies);
  const s06Rows = buildLateEnemyRowsForRealm('moonlit_marsh');
  const s07Rows = buildLateEnemyRowsForRealm('coral_coast');
  const s08Rows = buildLateEnemyRowsForRealm('starlight_ruins');
  const s09Rows = buildLateEnemyRowsForRealm('sky_realm');
  const s10Rows = buildS10EnemyRows();

  const s06Counts = getLateRealmCounts('moonlit_marsh');
  const s07Counts = getLateRealmCounts('coral_coast');
  const s08Counts = getLateRealmCounts('starlight_ruins');
  const s09Counts = getLateRealmCounts('sky_realm');

  const lateBossEntry = (
    realmLabel: string,
    realmId: LateRealmId,
    level: number,
    arenaName: string,
    guardTotal: number,
    cfg: LateBossConfig,
  ) => {
    const reward = RPG_ENEMY_REWARD_TABLE[cfg.id];
    const incomingScale = RPG_COMBAT_RULES.realmIncomingAttackScale[realmId];
    return {
      realm: realmLabel,
      id: cfg.id,
      name: cfg.name,
      level,
      maxHp: cfg.maxHp,
      attack: cfg.attack,
      incomingScale,
      defense: cfg.defense,
      phases: `三阶段：P1 (100–70%) / ${cfg.phase2Title.split('·')[1]?.trim() ?? 'P2'} (70–35%) / ${cfg.phase3Title.split('·')[1]?.trim() ?? 'P3'} (≤35%)`,
      arena: `${arenaName} ${fmtVec3(cfg.arenaCenter)} · ${guardTotal}/${guardTotal} 清怪解锁`,
      behaviorSpec: `移速 ${cfg.moveSpeed}（巡逻 ${cfg.patrolSpeed} / 返程 ${cfg.returnSpeed}）· 索敌 ${cfg.detectRange}m · 碰撞 R${cfg.colliderRadius}m / 受击 R${cfg.hitRadius}m·H${cfg.hitHeight}m · 战圈 R${cfg.arenaRadius}m`,
      xpReward: reward?.xpReward ?? 0,
      goldReward: reward?.goldReward ?? 0,
      drops: [`${realmLabel}当境宝箱随机 4 件（2 传说 + 2 史诗/传说）`],
      attacks: cfg.attacks.map(
        (a) =>
          `${a.name}（P${a.minPhase}+ · ${fmtShape(a.shape)} · 范围 ${a.radius}m · 前摇 ${a.telegraphSec}s / 生效 ${a.activeSec}s / 收招 ${a.recoverySec}s / 冷却 ${a.cooldownSec}s · 倍率 ${Math.round(a.damageMult * 100)}%${a.crowdControl ? ` · 控制：${a.crowdControl.label} ${a.crowdControl.durationSec}s` : ''}）`,
      ),
      redesignSpec: undefined as BossRedesignSpec | undefined,
    };
  };

  const redesignedLateBossEntry = (
    realmLabel: string,
    guardTotal: number,
    spec: BossRedesignSpec,
    arenaCenter: { x: number; y: number; z: number },
  ) => {
    const incomingScale = RPG_COMBAT_RULES.realmIncomingAttackScale[spec.realmId];
    return {
      realm: realmLabel,
      id: spec.id,
      name: `${spec.name}（已接入 · 替换原${spec.replacesLegacyBossName}）`,
      level: spec.level,
      maxHp: spec.maxHp,
      attack: spec.attack,
      incomingScale,
      defense: spec.defense,
      phases: `三阶段：${spec.phase1Title.split('·')[1]?.trim() ?? 'P1'} (100–70%) / ${spec.phase2Title.split('·')[1]?.trim() ?? 'P2'} (70–35%，减伤 19%) / ${spec.phase3Title.split('·')[1]?.trim() ?? 'P3'} (≤35%，减伤 35%)`,
      arena: `${spec.arenaName} ${fmtVec3(arenaCenter)} · ${guardTotal}/${guardTotal} 清怪解锁`,
      behaviorSpec: `${spec.bodyDimensions} · 移速 ${spec.moveSpeed}（巡逻 ${spec.patrolSpeed} / 返程 ${spec.returnSpeed}）· 索敌 ${spec.detectRange}m · 碰撞 R${spec.colliderRadius}m / 受击 R${spec.hitRadius}m·H${spec.hitHeight}m · 战圈 R${spec.arenaRadius}m`,
      xpReward: spec.xpReward,
      goldReward: spec.goldReward,
      drops: [`${spec.realmName}首领宝箱随机 4 件（2 必传说 + 2 史诗/传说各 50%，5 分钟刷新）`],
      attacks: spec.attacks.map(
        (a) =>
          `**${a.name}**（${a.designReference} · P${a.minPhase}+ · ${fmtShape(a.shape)} · 范围 ${a.radius}m · 前摇 ${a.telegraphSec}s / 生效 ${a.activeSec}s / 收招 ${a.recoverySec}s / 冷却 ${a.cooldownSec}s · 倍率 ${Math.round(a.damageMult * 100)}%${a.crowdControl ? ` · 控制：${a.crowdControl.label} ${a.crowdControl.durationSec}s` : ''}）—— ${a.mechanicNote}`,
      ),
      redesignSpec: spec,
    };
  };

  const earlyBossEntry = (
    realmLabel: string,
    realmId: RealmId,
    def: EnemyDefinition,
    phases: string,
    arena: string,
    behaviorSpec: string,
    attacks: string[],
  ) => {
    const reward = RPG_ENEMY_REWARD_TABLE[def.id];
    const drops = (reward?.drops ?? def.drops).map((d) => EQUIPMENT_BY_ID[d.itemId]?.name ?? d.itemId);
    const incomingScale = RPG_COMBAT_RULES.realmIncomingAttackScale[realmId];
    return {
      realm: realmLabel,
      id: def.id,
      name: def.name,
      level: def.level,
      maxHp: def.maxHp,
      attack: def.attack,
      incomingScale,
      defense: def.defense,
      phases,
      arena,
      behaviorSpec,
      xpReward: reward?.xpReward ?? def.xpReward,
      goldReward: reward?.goldReward ?? def.goldReward,
      drops,
      attacks,
    };
  };

  const bosses = [
    earlyBossEntry(
      'S01 湖泊秘境',
      'lake_secret',
      ENEMY_DEFINITIONS.deep_lake_croc,
      '两阶段：P1 (100%–50%) / P2 深湖巨鳄 · 狂暴 (<50%，移速 1.2× / 冷却 0.72× / 前摇 0.88×)',
      `湖心岛 (${LAKE_SECRET_LAYOUT.bossArena.center.x}, ${LAKE_SECRET_LAYOUT.bossArena.center.z}) · ${S01_V2_EXPECTED_COUNTS.total}/${S01_V2_EXPECTED_COUNTS.total} 清怪解锁`,
      `移速 ${DEEP_LAKE_CROC_CONFIG.moveSpeed}（巡逻 ${DEEP_LAKE_CROC_CONFIG.patrolSpeed} / 返程 ${DEEP_LAKE_CROC_CONFIG.returnSpeed}）· 索敌 ${DEEP_LAKE_CROC_CONFIG.detectRange}m / 脱战 ${DEEP_LAKE_CROC_CONFIG.leashRange}m · 碰撞 R${DEEP_LAKE_CROC_CONFIG.colliderRadius}m / 受击 R${DEEP_LAKE_CROC_CONFIG.hitRadius}m·H${DEEP_LAKE_CROC_CONFIG.hitHeight}m · 失衡阈值 ${DEEP_LAKE_CROC_CONFIG.staggerThreshold}（免疫 ${DEEP_LAKE_CROC_CONFIG.staggerImmunitySec}s）`,
      Object.values(DEEP_LAKE_CROC_CONFIG.attacks).map((a) => {
        const shape =
          ENEMY_DEFINITIONS.deep_lake_croc.attacks.find((x) => x.id === a.id)?.shape ?? 'circle';
        return `${a.name}（${fmtShape(shape)} · 半径 ${a.radius}m / 狂暴 ${a.phase2Radius}m · 前摇 ${a.telegraphSec}s / 生效 ${a.activeSec}s / 收招 ${a.recoverySec}s / 冷却 ${a.cooldownSec}s · 倍率 ${Math.round(a.damageMultiplier * 100)}%）`;
      }),
    ),
    earlyBossEntry(
      'S02 天瀑山谷',
      'whisper_meadow',
      S02_BOSS_DEFINITION,
      `三阶段：P1 (100–70%) / ${S02_WATER_WYRM_CONFIG.phase2Title} (70–35%) / ${S02_WATER_WYRM_CONFIG.phase3Title} (≤35%)`,
      `${HEAVENFALL_VALLEY_LAYOUT.bossArena.name} · ${S02_EXPECTED_COUNTS.total}/${S02_EXPECTED_COUNTS.total} 清怪解锁`,
      `移速 ${S02_WATER_WYRM_CONFIG.moveSpeed}（巡逻 ${S02_WATER_WYRM_CONFIG.patrolSpeed} / 返程 ${S02_WATER_WYRM_CONFIG.returnSpeed}）· 索敌 ${S02_WATER_WYRM_CONFIG.detectRange}m · 碰撞 R${S02_WATER_WYRM_CONFIG.colliderRadius}m / 受击 R${S02_WATER_WYRM_CONFIG.hitRadius}m·H${S02_WATER_WYRM_CONFIG.hitHeight}m · 失衡阈值 ${S02_WATER_WYRM_CONFIG.staggerThreshold}（免疫 ${S02_WATER_WYRM_CONFIG.staggerImmunitySec}s）`,
      Object.values(S02_WATER_WYRM_CONFIG.attacks).map(
        (a) =>
          `${a.name}（P${a.minPhase}+ · ${fmtShape(a.shape)} · 范围 ${a.radius}m · 前摇 ${a.telegraphSec}s / 生效 ${a.activeSec}s / 收招 ${a.recoverySec}s / 冷却 ${a.cooldownSec}s · 倍率 ${Math.round(a.damageMultiplier * 100)}%）`,
      ),
    ),
    earlyBossEntry(
      'S03 晶露森林',
      'crystal_grove',
      S03_BOSS_DEFINITION,
      `三阶段：P1 (100–70%) / ${S03_TREANT_CONFIG.phase2Title} (70–35%) / ${S03_TREANT_CONFIG.phase3Title} (≤35%)`,
      `${CRYSTAL_DEW_FOREST_LAYOUT.bossArena.name} · ${S03_EXPECTED_COUNTS.total}/${S03_EXPECTED_COUNTS.total} 清怪解锁`,
      `移速 ${S03_TREANT_CONFIG.moveSpeed}（巡逻 ${S03_TREANT_CONFIG.patrolSpeed} / 返程 ${S03_TREANT_CONFIG.returnSpeed}）· 索敌 ${S03_TREANT_CONFIG.detectRange}m · 碰撞 R${S03_TREANT_CONFIG.colliderRadius}m / 受击 R${S03_TREANT_CONFIG.hitRadius}m·H${S03_TREANT_CONFIG.hitHeight}m · 失衡阈值 ${S03_TREANT_CONFIG.staggerThreshold}（免疫 ${S03_TREANT_CONFIG.staggerImmunitySec}s）`,
      Object.values(S03_TREANT_CONFIG.attacks).map(
        (a) =>
          `${a.name}（P${a.minPhase}+ · ${fmtShape(a.shape)} · 范围 ${a.radius}m · 前摇 ${a.telegraphSec}s / 生效 ${a.activeSec}s / 收招 ${a.recoverySec}s / 冷却 ${a.cooldownSec}s · 倍率 ${Math.round(a.damageMultiplier * 100)}%）`,
      ),
    ),
    earlyBossEntry(
      'S04 琥珀风谷',
      'amber_canyon',
      S04_BOSS_DEFINITION,
      `三阶段：P1 (100–70%) / ${S04_DRAKE_CONFIG.phase2Title} (70–35%) / ${S04_DRAKE_CONFIG.phase3Title} (≤35%)`,
      `${AMBER_CANYON_LAYOUT.bossArena.name} · ${S04_EXPECTED_COUNTS.total}/${S04_EXPECTED_COUNTS.total} 清怪解锁`,
      `移速 ${S04_DRAKE_CONFIG.moveSpeed}（巡逻 ${S04_DRAKE_CONFIG.patrolSpeed} / 返程 ${S04_DRAKE_CONFIG.returnSpeed}）· 索敌 ${S04_DRAKE_CONFIG.detectRange}m · 碰撞 R${S04_DRAKE_CONFIG.colliderRadius}m / 受击 R${S04_DRAKE_CONFIG.hitRadius}m·H${S04_DRAKE_CONFIG.hitHeight}m · 失衡阈值 ${S04_DRAKE_CONFIG.staggerThreshold}（免疫 ${S04_DRAKE_CONFIG.staggerImmunitySec}s）`,
      Object.values(S04_DRAKE_CONFIG.attacks).map(
        (a) =>
          `${a.name}（P${a.minPhase}+ · ${fmtShape(a.shape)} · 范围 ${a.radius}m · 前摇 ${a.telegraphSec}s / 生效 ${a.activeSec}s / 收招 ${a.recoverySec}s / 冷却 ${a.cooldownSec}s · 倍率 ${Math.round(a.damageMultiplier * 100)}%）`,
      ),
    ),
    earlyBossEntry(
      'S05 冰雪王国',
      'frost_mirror',
      S05_BOSS_DEFINITION,
      `三阶段：P1 (100–70%) / ${S05_YETI_CONFIG.phase2Title} (70–35%) / ${S05_YETI_CONFIG.phase3Title} (≤35%)`,
      `${ICE_KINGDOM_LAYOUT.bossArena.name} · ${S05_EXPECTED_COUNTS.total}/${S05_EXPECTED_COUNTS.total} 清怪解锁`,
      `移速 ${S05_YETI_CONFIG.moveSpeed}（巡逻 ${S05_YETI_CONFIG.patrolSpeed} / 返程 ${S05_YETI_CONFIG.returnSpeed}）· 索敌 ${S05_YETI_CONFIG.detectRange}m · 碰撞 R${S05_YETI_CONFIG.colliderRadius}m / 受击 R${S05_YETI_CONFIG.hitRadius}m·H${S05_YETI_CONFIG.hitHeight}m · 失衡阈值 ${S05_YETI_CONFIG.staggerThreshold}（免疫 ${S05_YETI_CONFIG.staggerImmunitySec}s）`,
      Object.values(S05_YETI_CONFIG.attacks).map(
        (a) =>
          `${a.name}（P${a.minPhase}+ · ${fmtShape(a.shape)} · 范围 ${a.radius}m · 前摇 ${a.telegraphSec}s / 生效 ${a.activeSec}s / 收招 ${a.recoverySec}s / 冷却 ${a.cooldownSec}s · 倍率 ${Math.round(a.damageMultiplier * 100)}%）`,
      ),
    ),
    lateBossEntry(
      'S06 冰冠堡垒',
      'moonlit_marsh',
      30,
      ICE_CROWN_BOSS_ARENA.name,
      s06Counts.total,
      LATE_REALM_BOSS_CONFIGS.moonlit_marsh,
    ),
    redesignedLateBossEntry(
      'S07 碧海群岛',
      s07Counts.total,
      S07_S09_BOSS_REDESIGN_SPECS.coral_coast,
      LATE_REALM_BOSS_CONFIGS.coral_coast.arenaCenter,
    ),
    redesignedLateBossEntry(
      'S08 星沙圣域',
      s08Counts.total,
      S07_S09_BOSS_REDESIGN_SPECS.starlight_ruins,
      LATE_REALM_BOSS_CONFIGS.starlight_ruins.arenaCenter,
    ),
    redesignedLateBossEntry(
      'S09 天空之境',
      s09Counts.total,
      S07_S09_BOSS_REDESIGN_SPECS.sky_realm,
      LATE_REALM_BOSS_CONFIGS.sky_realm.arenaCenter,
    ),
    (() => {
      const st1 = S10_BOSS_STAGES[0].bossConfig;
      const st2 = S10_BOSS_STAGES[1].bossConfig;
      const st3 = S10_BOSS_STAGES[2].bossConfig;
      const reward = RPG_ENEMY_REWARD_TABLE[S10_FINAL_BOSS_ID];
      const drops = (reward?.drops ?? []).map((d) => EQUIPMENT_BY_ID[d.itemId]?.name ?? d.itemId);
      const incomingScale = RPG_COMBAT_RULES.realmIncomingAttackScale.cloud_terrace;
      return {
        realm: 'S10 天空神殿（三阶终局）',
        id: S10_FINAL_BOSS_ID,
        name: `${S10_FINAL_BOSS_NAME}（一阶→二阶→三阶）`,
        level: 50,
        maxHp: st3.maxHp,
        attack: st3.attack,
        incomingScale,
        defense: st3.defense,
        phases: `三层三阶递进：一阶 HP ${st1.maxHp}（${st1.phase2Title.split('·')[1]?.trim() ?? 'P2'} / ${st1.phase3Title.split('·')[1]?.trim() ?? 'P3'}） → 二阶 HP ${st2.maxHp}（${st2.phase2Title.split('·')[1]?.trim() ?? 'P2'} / ${st2.phase3Title.split('·')[1]?.trim() ?? 'P3'}） → 三阶 HP ${st3.maxHp}（${st3.phase2Title.split('·')[1]?.trim() ?? 'P2'} / ${st3.phase3Title.split('·')[1]?.trim() ?? 'P3'}）`,
        arena: `P1 古代遗迹广场 ${fmtVec3(st1.arenaCenter)} / P2 铭文古碑圣殿 ${fmtVec3(st2.arenaCenter)} / P3 ${SKY_TEMPLE_LAYOUT.bossArena.name} ${fmtVec3(st3.arenaCenter)} · 每层清光 ${S10_EXPECTED_COUNTS.platform1Elites}/${S10_EXPECTED_COUNTS.platform1Elites} 精英解锁当阶`,
        behaviorSpec: `移速 一阶 ${st1.moveSpeed} → 二阶 ${st2.moveSpeed} → 三阶 ${st3.moveSpeed}（返程 ${st1.returnSpeed}→${st3.returnSpeed}）· 索敌 ${st1.detectRange}→${st3.detectRange}m · 碰撞 R${st3.colliderRadius}m / 受击 R${st3.hitRadius}m·H${st3.hitHeight}m · 战圈 R${st1.arenaRadius}/${st2.arenaRadius}/${st3.arenaRadius}m`,
        xpReward: reward?.xpReward ?? 0,
        goldReward: reward?.goldReward ?? 0,
        drops,
        attacks: st3.attacks.map((a, idx) => {
          const a1 = st1.attacks[idx];
          const a2 = st2.attacks[idx];
          return `${a.name}（P${a.minPhase}+ · ${fmtShape(a.shape)} · 范围 ${a.radius}m · 前摇 ${a.telegraphSec}s / 生效 ${a.activeSec}s / 收招 ${a.recoverySec}s · 冷却 ${a1.cooldownSec}s→${a2.cooldownSec}s→${a.cooldownSec}s · 一/二/三阶倍率 ${Math.round(a1.damageMult * 100)}% / ${Math.round(a2.damageMult * 100)}% / ${Math.round(a.damageMult * 100)}%${a.crowdControl ? ` · 控制：${a.crowdControl.label} ${a.crowdControl.durationSec}s` : ''}）`;
        }),
      };
    })(),
  ];

  const bossSummaryRows = bosses
    .map(
      (b) =>
        `| ${b.realm} | **${b.name}** | Lv.${b.level} | ${b.maxHp} | ${b.attack}（×${b.incomingScale.toFixed(2)} = ${Math.round(b.attack * b.incomingScale)}） | ${b.defense} | ${b.phases} | ${b.xpReward} XP / ${b.goldReward}G | ${b.drops.join(' + ')} |`,
    )
    .join('\n');

  const bossDetailBlocks = bosses
    .map((b) => {
      const rs: BossRedesignSpec | undefined =
        'redesignSpec' in b ? (b.redesignSpec as BossRedesignSpec | undefined) : undefined;
      const redesignExtra = rs
        ? `\n- **重制定位与形象配色**：${rs.archetypeLabel}（物种：${rs.speciesLabel}，已正式接入 3D 实战替换原「${rs.replacesLegacyBossName}」\`${rs.replacesLegacyBossId}\`）\n  - **色彩方案**：${rs.colorPalette}\n  - **造型设定**：${rs.appearanceBrief}\n- **新版原画 / 三视图 / 动作技能图**：\n\n![${rs.bossCode} ${rs.name} · 全身原画与正侧背三视图](${rs.artTurnaroundUrl})\n\n![${rs.bossCode} ${rs.name} · 关键动作、技能与阶段形态图](${rs.artActionUrl})`
        : '';
      return `### ${b.realm} 首领：**${b.name}**（\`${b.id}\`）
- **基础面板与缩放**：Lv.${b.level} · HP ${b.maxHp} / 防御 ${b.defense} / 基础攻 ${b.attack}（×${b.incomingScale.toFixed(2)} = ${Math.round(b.attack * b.incomingScale)}）
- **唤醒条件与战场**：${b.arena}
- **行为与体型参数**：${b.behaviorSpec}
- **阶段结构**：${b.phases}${redesignExtra}
- **全招式清单**：
${b.attacks.map((x) => `  - ${x}`).join('\n')}`;
    })
    .join('\n\n');

  const s09Scale = RPG_COMBAT_RULES.realmIncomingAttackScale.sky_realm;
  const s10Scale = RPG_COMBAT_RULES.realmIncomingAttackScale.cloud_terrace;
  const s09Boss = LATE_REALM_BOSS_CONFIGS.sky_realm;
  const s09BossMinMult = Math.min(...s09Boss.attacks.filter((a) => a.minPhase === 1).map((a) => a.damageMult));
  const s09BossMaxMult = Math.max(...s09Boss.attacks.map((a) => a.damageMult));
  const s09Elites = LATE_REALM_SPECIES_BY_REALM.sky_realm
    .map((id) => LATE_MONSTER_SPECIES[id])
    .filter((s) => s.tier === 'elite');
  const s09EliteHpRange = `${Math.min(...s09Elites.map((e) => e.maxHp))}–${Math.max(...s09Elites.map((e) => e.maxHp))}`;
  const s09EliteAtkRange = `${Math.min(...s09Elites.map((e) => e.attack))}–${Math.max(...s09Elites.map((e) => e.attack))}`;
  const s09EliteDefRange = `${Math.min(...s09Elites.map((e) => e.defense))}–${Math.max(...s09Elites.map((e) => e.defense))}`;

  const s10Elites = S10_SPECIES_IDS.map((id) => S10_MONSTER_SPECIES[id]);
  const s10EliteHpRange = `${Math.min(...s10Elites.map((e) => e.maxHp))}–${Math.max(...s10Elites.map((e) => e.maxHp))}`;
  const s10EliteAtkRange = `${Math.min(...s10Elites.map((e) => e.attack))}–${Math.max(...s10Elites.map((e) => e.attack))}`;
  const s10EliteDefRange = `${Math.min(...s10Elites.map((e) => e.defense))}–${Math.max(...s10Elites.map((e) => e.defense))}`;
  const avgNum = (xs: readonly number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
  const s10HpDeltaPct = ((avgNum(s10Elites.map((e) => e.maxHp)) / avgNum(s09Elites.map((e) => e.maxHp)) - 1) * 100).toFixed(1);
  const s10DefDeltaPct = ((avgNum(s10Elites.map((e) => e.defense)) / avgNum(s09Elites.map((e) => e.defense)) - 1) * 100).toFixed(1);
  const s10AtkDeltaPct = ((avgNum(s10Elites.map((e) => e.attack)) / avgNum(s09Elites.map((e) => e.attack)) - 1) * 100).toFixed(1);

  const s10BossStageRows = S10_BOSS_STAGES.map((st) => {
    const c = st.bossConfig;
    const minM = Math.min(...c.attacks.filter((a) => a.minPhase === 1).map((a) => a.damageMult));
    const maxM = Math.max(...c.attacks.map((a) => a.damageMult));
    const stageElites =
      st.stage === 1
        ? S10_EXPECTED_COUNTS.platform1Elites
        : st.stage === 2
          ? S10_EXPECTED_COUNTS.platform2Elites
          : S10_EXPECTED_COUNTS.platform3Elites;
    const rewardNote = st.grantsFinalRewards
      ? `${RPG_ENEMY_REWARD_TABLE[S10_FINAL_BOSS_ID]?.xpReward ?? 0} XP / ${RPG_ENEMY_REWARD_TABLE[S10_FINAL_BOSS_ID]?.goldReward ?? 0}G + 创世星辉圣剑 + 天空神殿圣主徽（通关＆二周目）`
      : '无经验与装备掉落（触发下一层圣域挑战）';
    return `| **第 ${st.stage} 阶 · ${c.name}** | 第 ${st.stage} 平台（清光 ${stageElites} 精英） | ${c.phase2Title} / ${c.phase3Title} | ${c.maxHp} | ${c.defense} | ${c.attack}（×${s10Scale.toFixed(2)} = ${Math.round(c.attack * s10Scale)}） | ${Math.round(minM * 100)}% – ${Math.round(maxM * 100)}% | ${rewardNote} |`;
  }).join('\n');

  const s10GuardianRows = SKY_TEMPLE_GUARDIAN_SPECS.map(
    (g) =>
      `| \`${g.id}\` | **${g.name}** | ${g.cardinal.toUpperCase()}（${g.x}, ${g.y}, ${g.z}） | 高 ${g.height}m · 台座 R=${g.pedestalRadius}m | \`${g.initialState}\`（第三圣域环绕地标巨像） |`,
  ).join('\n');

  const aiStateRows = Object.values(BOSS_AI_STATE_RULES)
    .map(
      (r) =>
        `| \`${r.state}\` | ${r.priority} | ${r.canMove ? '可移动' : '静止'} | ${r.canDealDamage ? '可造成伤害' : '无伤害'} | ${r.description} |`,
    )
    .join('\n');

  const mechanicKindLabels: Record<BossSignatureMechanicKind, string> = {
    safe_zone_kill: '青绿安全圈防秒杀（safe_zone_kill）',
    swallow_capture: '不可打断吞噬压制（swallow_capture）',
    sky_dive: '不可打断高空俯冲（sky_dive）',
    burrow_eruption: '钻地隐匿三连破土（burrow_eruption）',
    mirage_clones: '真假分身快速识破（mirage_clones）',
  };

  const bossMechanicMatrixRows = BOSS_TACTICAL_PROFILES.flatMap((profile) =>
    profile.mechanics.map((m) => {
      const card = profile.briefingCards.find((c) => c.id === m.id) ?? profile.briefingCards[0];
      const dmgRule = m.trueInstantKill
        ? '圈外严格真伤秒杀（无视格挡与坚毅）'
        : m.kind === 'swallow_capture'
          ? `不可打断，被吞压制 ${m.captureDurationSec ?? 1.8}s，固定扣 ${Math.round((m.fixedMaxHpRatio ?? 0.3) * 100)}% MaxHP`
          : m.kind === 'sky_dive'
            ? `不可打断，命中固定扣 ${Math.round((m.fixedMaxHpRatio ?? 0.3) * 100)}% MaxHP（升空 ${m.flightAltitudeY ?? 14}m${m.preludeHazardCount ? ` + ${m.preludeHazardCount} 道前导红圈` : ''}）`
            : m.kind === 'burrow_eruption'
              ? `潜地不可选中，共 ${m.waveCount ?? 3} 波，每波固定扣 ${Math.round((m.fixedMaxHpRatio ?? 0.22) * 100)}% MaxHP`
              : `${m.cloneCount ?? 3} 假身（零攻击、300% 承伤），超时扣 ${Math.round((m.fixedMaxHpRatio ?? 0.3) * 100)}% MaxHP，击破真身 ${Math.round((m.trueBodyBreakHpRatio ?? 0.08) * 100)}% 护盾即破防`;
      const timingSummary = `预警 ${m.telegraphSec}s / 首放 ${m.initialDelaySec}s / 冷却 ${m.cooldownSec}s / 破绽 ${m.exposeStaggerSec ?? 0}s`;
      const interruptTag = m.uninterruptible ? '不可打断' : '可识破打断';
      return `| S${String(profile.realmOrder).padStart(2, '0')} ${profile.realmName} | **${profile.bossName}** | **${m.name}** | ${mechanicKindLabels[m.kind]} | ${card?.warningColorLabel ?? '地面预警圈'} | ${timingSummary} | ${interruptTag} | ${dmgRule} |`;
    }),
  ).join('\n');

  const bossTacticalDetailBlocks = BOSS_TACTICAL_PROFILES.map((profile) => {
    const cardLines = profile.briefingCards
      .map(
        (c) =>
          `  - **${c.name}**（${c.badgeLabel} · ${c.telegraphSecLabel} · 预警识别：${c.warningColorLabel}）\n    - **伤害与判定**：${c.damageSummary}\n    - **推荐反制**：${c.counterplay}`,
      )
      .join('\n');
    return `#### S${String(profile.realmOrder).padStart(2, '0')} · ${profile.bossName}（\`${profile.profileKey}\`）
- **核心战术口诀**：${profile.tagline}
- **战前提醒**：${profile.summaryTip}
- **专属技能战术卡片**：
${cardLines}`;
  }).join('\n\n');

  const bossProgressiveScaleRows = DREAMLAND_REALMS.map((realm, idx) => {
    const atkScale = RPG_COMBAT_RULES.realmIncomingAttackScale[realm.id];
    const statScale = RPG_COMBAT_RULES.realmBossStatScale[realm.id];
    const phaseArmor =
      idx === 0
        ? '二阶段减伤 5%（共 2 阶段）'
        : idx <= 4
          ? '二阶段减伤 17% / 三阶段减伤 32%'
          : '二阶段减伤 19% / 三阶段减伤 35%';
    return `| S${String(idx + 1).padStart(2, '0')} ${realm.name} | \`${realm.id}\` | ×${atkScale.toFixed(2)} | ×${statScale.hpMult.toFixed(2)} | ×${statScale.defMult.toFixed(2)} | ${phaseArmor} |`;
  }).join('\n');

  const artArchiveMarkdown = buildMonsterArtArchiveMarkdown(artCatalog);

  const markdown = `# 第五章：全境怪物图鉴、十大首领战与原画档案馆

## 5.1 掉落、经验与 BOSS 战斗平衡规则

- **纯金币掉落与经济平衡**：普通与精英怪物 **不掉落任何装备**，仅掉落金币（全怪物与 BOSS 金币掉落已统一按终局经济曲线下调 50%，并逐境稳步增长）；实际发放数值以 \`RPG_ENEMY_REWARD_TABLE\` 为唯一运行时事实源（S01 实战采用 \`S01_V2_ENEMY_DEFINITIONS\` 5 物种 22 只守卫 + 首领 \`deep_lake_croc\`，旧版 \`lake_bubble_sprite\` 仅保留用于历史单元测试兼容、不计入当前全境活跃统计）。
- **双倍与渐进式经验体系**：全区怪物与 BOSS 经验按 S01→S10 梯度平滑增长（每境 BOSS 经验占比约 26%–29%），确保清空 9 境守卫与 BOSS 踏入 S10 时稳定达到 **Lv.48**，并在 S10 三层精英与终局首领战中冲击 **Lv.50**。
- **永久击败与引导方位**：S01–S10 共计 **${totals.placedEnemyCount} 只守卫**（${totals.speciesCount} 个独立物种），击败后永久消失；区域残余 ≤ 3 只怪物时，顶部自动弹出 **方位箭头与米数指引**，避免卡在最后一只找不到怪。
- **十大 BOSS 统一受击与节奏规则（CF-04-6）**：
  - 全部 10 位实战 BOSS（含 S10 三阶星穹神殿圣主）正常响应主角「盾击」「星辉暴击终结」施加的 **精准眩晕与打断时长**，提供战术打断窗口；技能 2「突刺」定位为纯高速突进穿刺，不附带眩晕且不打断敌人前摇。
  - 全部 10 位 BOSS 接入 \`MonsterHitReaction\` 局部加性受击反馈（依攻击类型与方向产生倾角、挤压及受击闪白，平滑恢复至当前骨骼动画姿态，不改变真实坐标与碰撞体，亦不触发额外失衡硬直锁死）。
  - 击败每境 BOSS 后在首领倒地处生成 3D 金色战利品宝箱，靠近触碰弹出掉落装备详情与拾取提示框，单次随机产出当境 **4 件装备**（2 件 100% 传说 + 2 件 50% 史诗 / 50% 传说），同时启动 **5 分钟实时刷新倒计时**（传送门永久保持开启，刷新后可重复挑战再领宝箱与金币）；其中 S10 需完成一阶→二阶→三阶三轮首领决战后方生成终章战利品宝箱并激活北侧终章传送门。
  - **S07–S09 新版首领（已正式接入游戏）**：场景 7「碧海群岛」BOSS 已正式接入为主角深渊镜像「**沧澜幻影 · 渊海镜像**」（沿用主角造型与 S07 现有数值、全套技能参照主角普攻连斩与五大技能设计）；场景 8「星沙圣域」已正式接入超巨型沙漠怪兽「**噬星沙海巨兽**」（体长 12.5m）；场景 9「天空之境」已正式接入超巨型四翼神兽「**苍穹雷翼神兽**」（体长 13.8m / 翼展 19.0m）。三大首领均已完成 3D 实战替换，配套全套原画、正侧背三视图及动作技能图已归档至本章与原画中心。
  - **全十境及多周目怪物伤害威胁标定**：针对中后期角色防御与生命同步膨胀的特性，S02–S10 普通怪/精英怪基础攻击与各境来袭缩放倍率已重新拉齐——一周目普通怪未格挡单次命中约造成 **6%–9% MaxHP**、精英怪约 **9%–15% MaxHP**、首领重击约 **20%–53% MaxHP**；二周目及 Lv.100 封顶的三周目+ 沿周目曲线持续攀升且零倒挂。

## 5.2 S01–S10 全 ${totals.speciesCount} 个战斗怪物物种详细图鉴（共 ${totals.placedEnemyCount} 只）

### S01 湖泊秘境（共 ${S01_V2_EXPECTED_COUNTS.total} 只：普通 ${S01_V2_EXPECTED_COUNTS.normal} + 精英 ${S01_V2_EXPECTED_COUNTS.elite}）
| 编号 | 怪物名称 | 阶级与数量 | 等级 | 生命 | 攻击 | 防御 | 移速 / 索敌 / 体型 | 击杀奖励 | 招式配置 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
${s01Rows}

### S02 天瀑山谷（共 ${S02_EXPECTED_COUNTS.total} 只：普通 ${S02_EXPECTED_COUNTS.normal} + 精英 ${S02_EXPECTED_COUNTS.elite}）
| 编号 | 怪物名称 | 阶级与数量 | 等级 | 生命 | 攻击 | 防御 | 移速 / 索敌 / 体型 | 击杀奖励 | 招式配置 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
${s02Rows}

### S03 晶露森林（共 ${S03_EXPECTED_COUNTS.total} 只：普通 ${S03_EXPECTED_COUNTS.normal} + 精英 ${S03_EXPECTED_COUNTS.elite}）
| 编号 | 怪物名称 | 阶级与数量 | 等级 | 生命 | 攻击 | 防御 | 移速 / 索敌 / 体型 | 击杀奖励 | 招式配置 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
${s03Rows}

### S04 琥珀风谷（共 ${S04_EXPECTED_COUNTS.total} 只：普通 ${S04_EXPECTED_COUNTS.normal} + 精英 ${S04_EXPECTED_COUNTS.elite}）
| 编号 | 怪物名称 | 阶级与数量 | 等级 | 生命 | 攻击 | 防御 | 移速 / 索敌 / 体型 | 击杀奖励 | 招式配置 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
${s04Rows}

### S05 冰雪王国（共 ${S05_EXPECTED_COUNTS.total} 只：普通 ${S05_EXPECTED_COUNTS.normal} + 精英 ${S05_EXPECTED_COUNTS.elite}）
| 编号 | 怪物名称 | 阶级与数量 | 等级 | 生命 | 攻击 | 防御 | 移速 / 索敌 / 体型 | 击杀奖励 | 招式配置 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
${s05Rows}

### S06 冰冠堡垒（共 ${s06Counts.total} 只：普通 ${s06Counts.normal} + 精英 ${s06Counts.elite}）
| 编号 | 怪物名称 | 阶级与数量 | 等级 | 生命 | 攻击 | 防御 | 移速 / 索敌 / 体型 | 击杀奖励 | 招式配置 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
${s06Rows}

### S07 碧海群岛（共 ${s07Counts.total} 只：普通 ${s07Counts.normal} + 精英 ${s07Counts.elite}）
| 编号 | 怪物名称 | 阶级与数量 | 等级 | 生命 | 攻击 | 防御 | 移速 / 索敌 / 体型 | 击杀奖励 | 招式配置 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
${s07Rows}

### S08 星沙圣域（共 ${s08Counts.total} 只：普通 ${s08Counts.normal} + 精英 ${s08Counts.elite}）
| 编号 | 怪物名称 | 阶级与数量 | 等级 | 生命 | 攻击 | 防御 | 移速 / 索敌 / 体型 | 击杀奖励 | 招式配置 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
${s08Rows}

### S09 天空之境（共 ${s09Counts.total} 只：普通 ${s09Counts.normal} + 精英 ${s09Counts.elite}）
| 编号 | 怪物名称 | 阶级与数量 | 等级 | 生命 | 攻击 | 防御 | 移速 / 索敌 / 体型 | 击杀奖励 | 招式配置 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
${s09Rows}

### S10 天空神殿（共 ${S10_EXPECTED_COUNTS.totalElites} 只高阶精英：第一平台 ${S10_EXPECTED_COUNTS.platform1Elites} + 第二平台 ${S10_EXPECTED_COUNTS.platform2Elites} + 第三平台 ${S10_EXPECTED_COUNTS.platform3Elites}，每层中央 5×6 整齐列阵面向台阶、不主动巡逻）
| 编号 | 怪物名称 | 阶级与数量 | 等级 | 生命 | 攻击 | 防御 | 移速 / 索敌 / 体型 | 击杀奖励 | 招式配置 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
${s10Rows}

## 5.3 S01–S10 十大秘境首领（BOSS）总览与招式机制

| 所属秘境 | 首领名称 | 等级 | 最大生命 | 基础攻击（含场景来袭缩放） | 基础防御 | 阶段结构 | 击杀奖励 | 100% 必掉战利品 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
${bossSummaryRows}

${bossDetailBlocks}

### S10 天空神殿：三阶递进终局首领与 S09 数值递进审计对照

> **设计机制**：天空神殿除去主角出生初始平台外，三层圣域平台每层中央均整齐列阵 **5×6 = ${S10_EXPECTED_COUNTS.platform1Elites} 只高阶精英**（共 **${S10_EXPECTED_COUNTS.totalElites} 只精英**，统一面向台阶方向、不主动巡逻）；清空当层精英后，终局首领 **「${S10_FINAL_BOSS_NAME}」**（原画归档名：创世穹顶圣主，\`${S10_FINAL_BOSS_ID}\`）逐阶现身。**一阶与二阶击败后不发放经验与装备掉落**，仅解封下一层圣域；于第三层彻底击败三阶圣主后，结算终章奖励与传说神兵并激活北侧终章传送门，玩家步入传送门后弹出恭喜通关并可开启 **下一周目**。

#### 1. S10 三阶首领递进数值与机制明细（vs S09 苍穹雷翼神兽）

| 首领阶段 | 出现平台与条件 | P2 / P3 阶段称号 | 最大生命 | 基础防御 | 基础攻击（含场景来袭缩放） | 技能倍率区间 | 击败结算 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| **基准参照 · S09 ${s09Boss.name}** | 天空之境终末圣台（清光 ${s09Counts.total} 怪） | ${s09Boss.phase2Title} / ${s09Boss.phase3Title} | ${s09Boss.maxHp} | ${s09Boss.defense} | ${s09Boss.attack}（×${s09Scale.toFixed(2)} = ${Math.round(s09Boss.attack * s09Scale)}） | ${Math.round(s09BossMinMult * 100)}% – ${Math.round(s09BossMaxMult * 100)}% | ${RPG_ENEMY_REWARD_TABLE[s09Boss.id]?.xpReward ?? 0} XP / ${RPG_ENEMY_REWARD_TABLE[s09Boss.id]?.goldReward ?? 0}G + 天穹雷王传说剑 + 雷霆山丘王冠徽 |
${s10BossStageRows}

#### 2. S09 vs S10 精英怪与首领递进合理性说明

- **精英怪平滑递增**：S09 天空之境精英（HP \`${s09EliteHpRange}\` / 攻 \`${s09EliteAtkRange}\` / 防 \`${s09EliteDefRange}\`，缩放 \`${s09Scale.toFixed(2)}×\`）→ S10 天空神殿精英（HP \`${s10EliteHpRange}\` / 攻 \`${s10EliteAtkRange}\` / 防 \`${s10EliteDefRange}\`，缩放 \`${s10Scale.toFixed(2)}×\`），均值血量增幅 **+${s10HpDeltaPct}%**、防御增幅 **+${s10DefDeltaPct}%**、攻击增幅 **+${s10AtkDeltaPct}%**，匹配 ${S10_EXPECTED_COUNTS.totalElites} 只列阵精英清场节奏且与全十境 45%/25%/30% 成长曲线契合。
- **首领难度严格高于 S09 且三阶梯次增强**：在主角装备 S10 史诗套、各技能 Lv.10 并达到 Lv.50 的前提下，S10 一阶圣主在有效击杀耗时、P1 基础承伤占比与 P3 终结技威胁度上均严格高于 S09 苍穹雷翼神兽，随后二阶、三阶逐阶攀升（三阶未格挡大招约 48.5% MaxHP，正面举盾 65% 格挡约 17.0% MaxHP，集齐 6 件传说套装 75% 格挡约 12.1% MaxHP，均处于 < 20% 公平上限），兼具终局压迫感与可操作性。

#### 3. 第三圣域 4 尊 17.5m 守护巨像地标

| 守护巨像 ID | 守护巨像名称 | 方位与锚点 | 体型规格 | 运行时状态 |
| --- | --- | --- | --- | --- |
${s10GuardianRows}

## 5.4 十境首领（S01–S10）差异化专属机制与战术预警系统

> **设计目标**：打破传统“仅靠打断、格挡或坚毅硬扛”的单一 BOSS 战套路，为 S01–S10 全部十位首领（含 S10 一/二/三阶共 **${BOSS_TACTICAL_PROFILES.length} 套差异化战术档案**）赋予鲜明的空间博弈与机制辨识度，同时在 PC、平板与手机端均保证清晰预警与充裕反应窗口。

### 1. 全局核心规则与交互契约

- **严格接战范围触发机制**：首领处于 \`Dormant / Awakening / Idle / Patrol / Return / Dead\` 状态或主角尚未步入首领战斗范围时，**绝不**触发 BOSS 战专属音乐、**绝不**启动首领专属战术机制、**绝不**弹出战前战术简报或三段式登场演出；仅当主角真正进入首领战斗范围（首领进入 \`Alert / Chase / Attack / HitReact / Stagger / PhaseTransition\` 接战态）后方才无缝切换 5 首轮换 BOSS 战音乐并激活整套机制；若主角脱离首领追击范围使首领脱战返航，则立即中止当前机制、清除预警圈并恢复当前秘境原配音乐。
- **全周目充裕预警窗口**：所有地面走位机制在全周目（含二周目及高周目）均严格保持 **2.5s–3.2s** 充裕预警时长（真假分身识破窗口 **10.0s**），且**不启用二/三阶段机制冷却加速**，确保手机与平板触控玩家同样拥有公平反应空间。
- **高对比度预警视觉语言**：
  - **青绿色安全庇护圈 + 垂直光柱**（\`safe_zone_kill\`）：倒计时归零时圈内完全无伤并使首领陷入破绽硬直；圈外触发**严格真伤秒杀，无视盾牌格挡与坚毅减伤**。
  - **橙红双环不可打断锁定圈**（\`swallow_capture\` / \`sky_dive\`）：技能不可被盾击或终结技打断，命中固定扣除 **30% 最大生命**（吞噬额外压制 1.8s 后安全吐出；高空俯冲升空至 14–16m 期间不可选中），但预警期内跑出范围或翻滚即可**完全无伤躲开**并换取破绽反打窗口。
  - **红色潜地破土预警圈**（\`burrow_eruption\`）：首领整躯潜入水底或沙海不可选中，连续发动 3 波追踪红圈破土突袭（每波命中扣 22% MaxHP），第 3 波钻出后露出明显硬直破绽。
  - **真假分身识破机制**（\`mirage_clones\`）：分身**零攻击力**且**承伤高达 300%**（一两刀即可斩碎），真身脚下带有明显**金红蓄力纹环**；10 秒内对真身造成 ≥8% 最大生命伤害即可碎裂全部分身并令首领陷入 **3.0s 破绽眩晕**，超时未破盾则遭受 30% MaxHP 全屏镜像冲击。
- **战前战术简报弹窗与随时复看**：主角首次步入该首领正式战斗范围并在登场专属表演结束后，自动暂停战斗并弹出《首领战术简报》告警窗，完整列出首领专属技能、预警色标、不可打断提示与应对要领，点击「迎战」后立即开打；战斗过程中顶部首领血条右侧常驻「首领战术」复看按钮，玩家可随时暂停查阅。
- **首领方案 A 渐进强化与阶段护甲减伤**：
  - 全十境首领采用渐进倍率强化（攻击 +15%–+20%、生命 ×1.20–×1.48、防御 ×1.15–×1.25），普通怪与精英怪不受影响；
  - 首领阶段护甲减伤全量上调（二阶段统一再 +5%、三阶段统一再 +10%）：S01 二阶段减伤 **5%**；S02–S05 二阶段减伤 **17%** / 三阶段减伤 **32%**；S06–S10 二阶段减伤 **19%** / 三阶段减伤 **35%**。

### 2. 五大差异化专属机制原语规范

| 机制原语 | 代表首领 | 视觉预警与表现 | 不可打断与减伤判定 | 核心反制与破绽奖励 |
| --- | --- | --- | --- | --- |
| \`safe_zone_kill\` | S03 古松守卫、S05 冰川巨灵王、S06 永冬巫王、S10 三阶圣主 | 青绿色安全庇护圈 + 14m 垂直发光光柱（S05/S06/S10 叠加前导红圈干扰） | 不可打断；圈外严格真伤秒杀，无视格挡与坚毅 | 停手疾跑/翻滚进入青绿光柱圈，引爆后无伤并触发首领硬直 |
| \`swallow_capture\` | S01 深湖巨鳄、S08 噬星沙海巨兽 | 橙红双环正面锁定区；命中后隐藏主角 1.8s 模拟吞入腹中再吐出 | 严格不可打断，命中固定扣 30% MaxHP（无视格挡与坚毅） | 预警 2.6s 内侧跑或翻滚出圈即可无伤规避并触发硬直 |
| \`sky_dive\` | S04 琥珀岩龙、S09 苍穹雷翼神兽、S10 二/三阶圣主 | 首领展翼升至 14–16m 高空（不可选中），地面生成橙红俯冲大圈（S09/S10 叠加落雷/星陨红圈） | 严格不可打断，命中固定扣 30% MaxHP（无视格挡与坚毅） | 预警 2.8s 内穿过前导红圈并跑出/翻滚出俯冲大圈，落地后猛攻破绽 |
| \`burrow_eruption\` | S02 瀑灵水蛟、S08 噬星沙海巨兽 | 首领潜入水潭/黄沙地底隐匿不可选中，连续 3 波红色破土预警圈 + 水沙波纹 | 不可打断，每波命中固定扣 22% MaxHP（可被格挡/坚毅减免） | 保持移动依次躲开 3 波红圈，第 3 波钻出地面后露出破绽 |
| \`mirage_clones\` | S07 沧澜幻影、S10 一阶圣主 | 生成 2–3 个高脆半透明幻影分身，真身脚下周期刷新金红蓄力纹环 | 可通过识破并击破真身 8% HP 护盾打断；超时全屏扣 30% MaxHP | 假身无攻且承伤 300%，迅速锁定金红纹环真身集火破盾，换取 3.0s 眩晕 |

### 3. S01–S10 全首领差异化专属机制总览表（共 ${BOSS_TACTICAL_PROFILES.length} 套配置）

| 所属秘境 | 首领名称 | 专属战术技能 | 机制类型 | 预警色标 | 节奏参数（预警/首放/冷却/破绽） | 打断判定 | 伤害与机制规则 |
| --- | --- | --- | --- | --- | --- | --- | --- |
${bossMechanicMatrixRows}

### 4. 十境首领渐进强化与阶段护甲减伤一览表

| 所属秘境 | 境域 ID | 首领来袭攻击缩放 | 首领生命渐进倍率 | 首领防御渐进倍率 | 阶段护甲减伤（P2 / P3） |
| --- | --- | --- | --- | --- | --- |
${bossProgressiveScaleRows}

### 5. 各首领战前战术简报与应对细则

${bossTacticalDetailBlocks}

## 5.5 首领 12 状态 AI 状态机契约

| 状态名称 | 优先级 | 移动权限 | 伤害权限 | 行为定义 |
| --- | --- | --- | --- | --- |
${aiStateRows}

${artArchiveMarkdown}
`;

  return {
    id: '05-enemies-bosses',
    order: 5,
    slug: 'enemies-and-bosses',
    title: '怪物图鉴、十大首领与原画档案',
    subtitle: `${totals.speciesCount} 个物种（${totals.placedEnemyCount} 只配置）、${totals.bossCount} 大 BOSS（含差异化专属机制与 S10 三阶圣主）与 ${CHARACTER_ART_ASSETS.length} 张原画三视图全档`,
    summary: `覆盖 S01–S10 全部 ${totals.placedEnemyCount} 只守卫、10 大实战 BOSS（含差异化专属机制与战术预警系统、天空神殿三阶递进圣主）、S10 4 尊神像及全项目 ${CHARACTER_ART_ASSETS.length} 张原画/三视图/动作图资产。`,
    tags: [
      `${totals.speciesCount}物种图鉴`,
      `${totals.bossCount}大BOSS`,
      '差异化专属机制',
      'S10三阶圣主',
      `${CHARACTER_ART_ASSETS.length}张原画档案`,
    ],
    markdown,
  };
}

function buildTechDeployChapter(): DesignDocChapter {
  const qualityRows = QUALITY_ORDER.map((tier) => {
    const q = QUALITY_PRESETS[tier];
    return `| **${q.label}** (\`${q.tier}\`) | ${q.modelDetail} | ${q.textureResolution}px | ${q.textureAnisotropy}× | ${fmtPct(q.foliageDensity)} | ${q.waterQuality} | ${q.maxLights} | ${q.shadowMapSize === 0 ? '关闭' : `${q.shadowMapSize}px`} | ${q.maxParticles} | ${q.postProcessing ? '开启' : '关闭'} | ${q.renderScale}× (max DPR ${q.maxDpr}) |`;
  }).join('\n');

  const modelRows = DEFAULT_ASSET_MANIFEST.models
    .map(
      (m) =>
        `| \`${m.key}\` | ${m.scope} | \`${m.glbUrl}\` | ≤ ${m.maxTrianglesBudget.toLocaleString()} 面 / ${m.maxTextureSizeBudget}px | ${m.externalEnabled ? '外部 GLB 优先' : '程序化兜底就绪'} |`,
    )
    .join('\n');

  const bgmRows = DREAMLAND_REALMS.map(
    (r) =>
      `| ${String(r.order).padStart(2, '0')} | ${r.name} | \`${r.id}\` | \`${REALM_BGM_TRACKS[r.id] ?? '未配置'}\` |`,
  ).join('\n');

  const duckRows = Object.values(BGM_MIX_STATE_SPECS)
    .map(
      (s) =>
        `| \`${s.state}\` | ${s.priority} | ${s.duckMultiplier.toFixed(2)}× | ${s.attackSec}s / ${s.releaseSec}s |`,
    )
    .join('\n');

  const markdown = `# 第六章：引擎架构、全局音频总线、动态画质与 Render 部署

## 6.1 四档动态画质 9 维渲染矩阵

支持自动硬件探测（\`detectRecommendedQuality\`）与运行时平滑降档（\`stepDownQuality\`），保障 PC 与移动横屏高帧率流畅体验：

| 档位名称 | 模型细节 | 纹理分辨率 | 各向异性 | 植被密度 | 水面质量 | 最大光源 | 阴影贴图 | 最大粒子数 | 后处理 | 渲染缩放 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
${qualityRows}

## 6.2 3D 渲染管线与内存生命周期安全

- **按区域按需懒加载**：10 个大型 3D 场景模块均采用按需 \`import()\` 分包加载，避免首屏打包体积臃肿。
- **零泄漏销毁规范**：退出或切换区域时触发 \`SceneManager.dispose()\` 与 \`AssetManager.releaseScope()\`，主动清理全部 GPU 几何体、材质与纹理缓存。
- **GLB / 音频单文件热替换与程序化零 404 兜底**：默认启用实时程序化几何体与 WebAudio 合成兜底音效（清单版本 \`v${DEFAULT_ASSET_MANIFEST.manifestVersion}\`，含 ${DEFAULT_ASSET_MANIFEST.models.length} 个模型键、${DEFAULT_ASSET_MANIFEST.audio.length} 个音频键），后续可直接将 \`externalEnabled\` 切换为 \`true\` 挂载外部 \`.glb\` 资源。

### 核心模型资产预算清单

| 资源键名 | 加载作用域 | 目标 GLB 路径 | 面数 / 贴图预算 | 当前模式 |
| --- | --- | --- | --- | --- |
${modelRows}

## 6.3 全局音频总线、动态混音与并发管理（PHASE CF-05）

- **统一音频总线拓扑（\`AudioBusSystem\`）**：
  - 全部音效严格经 \`combat / boss -> sfx -> compressor -> master -> destination\` 与 \`ui / bgm -> compressor -> master -> destination\` 路由，严禁任意节点直连 \`ctx.destination\`。
  - **5 路玩家独立音量 + 静音开关**：主音量（默认 ${Math.round(DEFAULT_AUDIO_VOLUME_SETTINGS.master * 100)}%）、BGM（${Math.round(DEFAULT_AUDIO_VOLUME_SETTINGS.bgm * 100)}%）、音效（${Math.round(DEFAULT_AUDIO_VOLUME_SETTINGS.sfx * 100)}%）、UI（${Math.round(DEFAULT_AUDIO_VOLUME_SETTINGS.ui * 100)}%）、BOSS 技能（${Math.round(DEFAULT_AUDIO_VOLUME_SETTINGS.boss * 100)}%），实时平滑渐变 \`40ms\`，支持开始画面与局内设置面板同步调节。
- **集中式动态压缩器（\`AUDIO_COMPRESSOR_CONFIG\`）**：阈值 \`${AUDIO_COMPRESSOR_CONFIG.threshold} dB\` · 拐点 \`${AUDIO_COMPRESSOR_CONFIG.knee} dB\` · 压缩比 \`${AUDIO_COMPRESSOR_CONFIG.ratio}:1\` · 启动 \`${AUDIO_COMPRESSOR_CONFIG.attack * 1000}ms\` · 释放 \`${AUDIO_COMPRESSOR_CONFIG.release * 1000}ms\`，有效压制终结技与多怪连击叠加峰值。
- **音效优先级与并发上限（\`COMBAT_AUDIO_CONCURRENCY_LIMITS\`）**：全战总并发声道上限 **${COMBAT_AUDIO_CONCURRENCY_LIMITS.maxConcurrentVoices}** 路（其中 BOSS 音效 ≤ **${COMBAT_AUDIO_CONCURRENCY_LIMITS.maxBossVoices}** 路、常规命中 ≤ **${COMBAT_AUDIO_CONCURRENCY_LIMITS.maxNormalHitVoices}** 路），支持高优先级（\`critical / very_high / high\`）挤占与同一 \`attackInstanceId\` 去重限频（共注册 ${Object.keys(COMBAT_SOUND_REGISTRY).length} 类战斗音效事件）。

### BGM 7 态优先级动态混音矩阵（\`BgmDuckingController\`）

| 混音状态 | 优先级 | BGM 倍率 | 衰减 / 恢复时长 |
| --- | --- | --- | --- |
${duckRows}

### S01–S10 全十境常驻 BGM 音轨映射

| 境序 | 区域名称 | 区域 ID | 背景音乐资产路径 |
| --- | --- | --- | --- |
${bgmRows}

## 6.4 前后端架构与直达路由规范

- **服务端文件**：\`server.ts\`（Express 4，生产环境自带无依赖 Gzip 静态压缩与强缓存策略，SPA History Fallback 支持 \`/design-docs\`、\`/concept-art\` 等所有前端路由）。
- **核心运维接口**：
  - \`GET /api/health\`：Render 健康探针与维护状态检查
  - \`GET /api/version\`：客户端版本兼容校验与支持的 10 大探索区域列表
  - \`GET /api/bootstrap\`：启动在线校验与心跳周期配置（20,000ms）
  - \`GET /api/ping\`：轻量级存活心跳

## 6.5 浏览器本地持久化存档（\`LocalSaveManager\`）

- **零账号即玩**：所有探索进度、检查点、一周目/二周目状态、Lv.1–100 角色经验、已加技能点、金币、装备背包、生命药水、S01–S10 怪物/首领永久击杀记录与全局 5 路音量配置均保存在浏览器 \`localStorage\`。
- **数据完整性保障**：内置多版本迁移备份（Schema v3）、开始画面周目选择与一键重置存档能力，退出场景或击败关键目标实时落盘。

## 6.6 Render 生产环境一键部署规范（render.yaml）

针对 Render 环境下 \`vite@8.4\` 与 \`esbuild@0.25\` 的 \`ERESOLVE\` peer dependency 冲突，当前仓库已配置完整解决方案：

\`\`\`yaml
services:
  - type: web
    name: dreamland-journey
    runtime: node
    plan: free
    buildCommand: npm install --include=dev --legacy-peer-deps && npm run build
    startCommand: npm start
    healthCheckPath: /api/health
    envVars:
      - key: NODE_ENV
        value: production
      - key: NODE_VERSION
        value: "22.24.0"
\`\`\`

- **构建关键点**：\`Build Command\` 必须包含 \`--legacy-peer-deps\` 与 \`--include=dev\`，确保 \`vite build\` 顺利执行且前端资源压缩输出至 \`dist/\`。
`;

  return {
    id: '06-tech-deploy',
    order: 6,
    slug: 'tech-architecture-deploy',
    title: '画质、全局音频、架构与部署',
    subtitle: '4 档 9 维画质、CF-05 音频总线与 S01–S10 BGM、Express 接口及 Render 部署',
    summary: '汇总 4 档画质参数矩阵、CF-05 全局音频总线/压缩/Ducking 规格、GLB 资源预算与 Render 部署配置。',
    tags: ['四档画质', '全局音频总线', '资源热替换', 'Render部署'],
    markdown,
  };
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function renderInlineMarkdownToHtml(text: string): string {
  let out = escapeHtml(text);
  out = out.replace(/`([^`]+)`/g, '<code>$1</code>');
  out = out.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  return out;
}

function markdownToSimpleHtml(md: string): string {
  const lines = md.split('\n');
  const html: string[] = [];
  let inList = false;
  let inCode = false;
  let inTable = false;

  const closeList = () => {
    if (inList) {
      html.push('</ul>');
      inList = false;
    }
  };
  const closeTable = () => {
    if (inTable) {
      html.push('</tbody></table></div>');
      inTable = false;
    }
  };

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    if (line.trim().startsWith('```')) {
      closeList();
      closeTable();
      if (!inCode) {
        html.push('<pre><code>');
        inCode = true;
      } else {
        html.push('</code></pre>');
        inCode = false;
      }
      continue;
    }
    if (inCode) {
      html.push(escapeHtml(line));
      continue;
    }

    const trimmed = line.trim();
    if (!trimmed) {
      closeList();
      closeTable();
      continue;
    }

    if (trimmed.startsWith('|') && trimmed.endsWith('|')) {
      closeList();
      const cells = trimmed
        .slice(1, -1)
        .split('|')
        .map((c) => c.trim());
      if (cells.every((c) => /^:?-{2,}:?$/.test(c))) {
        continue;
      }
      if (!inTable) {
        html.push('<div class="table-wrap"><table><thead><tr>');
        for (const cell of cells) {
          html.push(`<th>${renderInlineMarkdownToHtml(cell)}</th>`);
        }
        html.push('</tr></thead><tbody>');
        inTable = true;
      } else {
        html.push('<tr>');
        for (const cell of cells) {
          html.push(`<td>${renderInlineMarkdownToHtml(cell)}</td>`);
        }
        html.push('</tr>');
      }
      continue;
    }

    closeTable();

    if (trimmed.startsWith('![')) {
      const imgMatch = /^!\[([^\]]*)\]\(([^)]+)\)$/.exec(trimmed);
      if (imgMatch) {
        closeList();
        const alt = escapeHtml(imgMatch[1]);
        const src = escapeHtml(imgMatch[2]);
        html.push(
          `<figure class="doc-figure"><img src="${src}" alt="${alt}" loading="lazy" /><figcaption>${alt}</figcaption></figure>`,
        );
        continue;
      }
    }

    if (trimmed.startsWith('# ')) {
      closeList();
      html.push(`<h1>${renderInlineMarkdownToHtml(trimmed.slice(2))}</h1>`);
    } else if (trimmed.startsWith('## ')) {
      closeList();
      html.push(`<h2>${renderInlineMarkdownToHtml(trimmed.slice(3))}</h2>`);
    } else if (trimmed.startsWith('### ')) {
      closeList();
      html.push(`<h3>${renderInlineMarkdownToHtml(trimmed.slice(4))}</h3>`);
    } else if (trimmed.startsWith('#### ')) {
      closeList();
      html.push(`<h4>${renderInlineMarkdownToHtml(trimmed.slice(5))}</h4>`);
    } else if (trimmed.startsWith('- ') || /^\d+\.\s+/.test(trimmed)) {
      if (!inList) {
        html.push('<ul>');
        inList = true;
      }
      const content = trimmed.startsWith('- ')
        ? trimmed.slice(2)
        : trimmed.replace(/^\d+\.\s+/, '');
      html.push(`<li>${renderInlineMarkdownToHtml(content)}</li>`);
    } else if (trimmed.startsWith('> ')) {
      closeList();
      html.push(`<blockquote>${renderInlineMarkdownToHtml(trimmed.slice(2))}</blockquote>`);
    } else {
      closeList();
      html.push(`<p>${renderInlineMarkdownToHtml(trimmed)}</p>`);
    }
  }

  closeList();
  closeTable();
  if (inCode) html.push('</code></pre>');
  return html.join('\n');
}

function buildStandaloneHtmlDocument(
  title: string,
  version: string,
  generatedDate: string,
  chapters: readonly DesignDocChapter[],
): string {
  const navLinks = chapters
    .map(
      (c) =>
        `<a href="#chapter-${escapeHtml(c.id)}">${String(c.order).padStart(2, '0')} · ${escapeHtml(c.title)}</a>`,
    )
    .join('\n');

  const sections = chapters
    .map(
      (c) => `<section id="chapter-${escapeHtml(c.id)}" class="chapter">
${markdownToSimpleHtml(c.markdown)}
</section>`,
    )
    .join('\n<hr class="sep" />\n');

  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(title)} (v${escapeHtml(version)})</title>
  <style>
    :root { color-scheme: light; --bg: #f8fafc; --card: #ffffff; --ink: #0f172a; --muted: #475569; --line: #e2e8f0; --accent: #0284c7; }
    * { box-sizing: border-box; }
    body { margin: 0; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif; background: var(--bg); color: var(--ink); line-height: 1.68; }
    .layout { display: grid; grid-template-columns: 270px 1fr; min-height: 100vh; max-width: 1440px; margin: 0 auto; }
    .sidebar { position: sticky; top: 0; height: 100vh; overflow-y: auto; padding: 28px 20px; border-right: 1px solid var(--line); background: var(--card); }
    .brand { font-size: 18px; font-weight: 800; color: var(--ink); margin-bottom: 6px; }
    .meta { font-size: 12px; color: var(--muted); margin-bottom: 20px; }
    .nav { display: flex; flex-direction: column; gap: 6px; }
    .nav a { display: block; padding: 9px 12px; border-radius: 8px; text-decoration: none; font-size: 13px; font-weight: 600; color: #334155; }
    .nav a:hover { background: #e0f2fe; color: #0369a1; }
    .content { padding: 36px 44px; max-width: 1020px; }
    h1 { font-size: 26px; margin: 0 0 16px; border-bottom: 2px solid #bae6fd; padding-bottom: 10px; }
    h2 { font-size: 19px; margin: 28px 0 12px; color: #0369a1; }
    h3 { font-size: 16px; margin: 20px 0 10px; color: #0f172a; }
    h4 { font-size: 14px; margin: 16px 0 8px; color: #0369a1; }
    blockquote { margin: 12px 0; padding: 10px 14px; border-left: 3px solid #0284c7; background: #f0f9ff; border-radius: 0 8px 8px 0; font-size: 13px; color: #0c4a6e; }
    .doc-figure { margin: 14px 0 22px; padding: 10px; border: 1px solid var(--line); border-radius: 12px; background: var(--card); }
    .doc-figure img { display: block; width: 100%; height: auto; border-radius: 8px; }
    .doc-figure figcaption { margin-top: 8px; font-size: 12px; color: var(--muted); text-align: center; }
    p, li { font-size: 14px; color: #1e293b; }
    ul { padding-left: 20px; }
    code { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 12px; background: #f1f5f9; padding: 2px 6px; border-radius: 5px; color: #0f172a; }
    pre { background: #0f172a; color: #e2e8f0; padding: 14px 16px; border-radius: 10px; overflow-x: auto; font-size: 12px; line-height: 1.55; }
    pre code { background: transparent; color: inherit; padding: 0; }
    .table-wrap { overflow-x: auto; margin: 12px 0 20px; border: 1px solid var(--line); border-radius: 10px; background: var(--card); }
    table { width: 100%; border-collapse: collapse; font-size: 13px; }
    th, td { padding: 9px 12px; border-bottom: 1px solid var(--line); text-align: left; vertical-align: top; }
    th { background: #f1f5f9; font-weight: 700; color: #0f172a; white-space: nowrap; }
    tr:last-child td { border-bottom: none; }
    .sep { border: 0; border-top: 1px dashed #cbd5e1; margin: 40px 0; }
    @media (max-width: 900px) { .layout { grid-template-columns: 1fr; } .sidebar { position: static; height: auto; border-right: none; border-bottom: 1px solid var(--line); } .content { padding: 24px 18px; } }
    @media print { .sidebar { display: none; } .layout { grid-template-columns: 1fr; } .content { max-width: 100%; padding: 0; } }
  </style>
</head>
<body>
  <div class="layout">
    <aside class="sidebar">
      <div class="brand">${escapeHtml(title)}</div>
      <div class="meta">版本 v${escapeHtml(version)} · 生成于 ${escapeHtml(generatedDate)}</div>
      <nav class="nav">
        ${navLinks}
      </nav>
    </aside>
    <main class="content">
      ${sections}
    </main>
  </div>
</body>
</html>`;
}

export function buildDesignDocBundle(): DesignDocBundle {
  const artCatalog = buildConceptArtCatalog();
  const chapters: readonly DesignDocChapter[] = [
    buildOverviewChapter(artCatalog),
    buildWorldRealmsChapter(),
    buildCombatAndUiChapter(),
    buildRpgItemsChapter(),
    buildEnemiesBossesChapter(artCatalog),
    buildTechDeployChapter(),
  ];

  const totals = computeCombatEcosystemTotals();
  const s06Counts = getLateRealmCounts('moonlit_marsh');
  const s07Counts = getLateRealmCounts('coral_coast');
  const s08Counts = getLateRealmCounts('starlight_ruins');
  const s09Counts = getLateRealmCounts('sky_realm');

  const stats: DesignDocSummaryStats = {
    realmCount: DREAMLAND_REALMS.length,
    combatRealmCount: totals.combatRealmCount,
    maxHeroLevel: HERO_RULES.maxLevel,
    skillCount: HERO_SKILLS.length,
    costumeCount: Object.keys(REGION_COSTUMES).length,
    equipmentCount: EQUIPMENT_CATALOG.length,
    potionCount: POTION_CATALOG.length,
    speciesCount: totals.speciesCount,
    bossCount: totals.bossCount,
    placedEnemyCount: totals.placedEnemyCount,
    qualityTierCount: QUALITY_ORDER.length,
    modelAssetCount: DEFAULT_ASSET_MANIFEST.models.length,
    audioAssetCount: DEFAULT_ASSET_MANIFEST.audio.length,
    artAssetCount: CHARACTER_ART_ASSETS.length,
    artCatalogEntryCount: artCatalog.totals.total,
    guardianStatueCount: SKY_TEMPLE_GUARDIAN_SPECS.length,
  };

  const title = '《幻境之旅》完整游戏设计文档（GDD）';
  const subtitle = '面向策划、美术与工程交付的实时同步权威规格与原画归档总集';
  const generatedDate = '2026-12-24';

  const toc = chapters
    .map((c) => `- ${String(c.order).padStart(2, '0')}. ${c.title}（${c.subtitle}）`)
    .join('\n');

  const fullMarkdown = `# ${title}

> 版本：v${CLIENT_VERSION} · 数据同步日期：${generatedDate} · 本文档全部数值与 ${CHARACTER_ART_ASSETS.length} 张原画/三视图资产均直连项目源码单一事实源自动汇编。

## 文档目录

${toc}

---

${chapters.map((c) => c.markdown).join('\n\n---\n\n')}
`;

  const standaloneHtml = buildStandaloneHtmlDocument(title, CLIENT_VERSION, generatedDate, chapters);

  const hydrateEarlyDefs = (defs: Readonly<Record<string, EnemyDefinition>>, realmId: RealmId) => {
    const incomingScale = RPG_COMBAT_RULES.realmIncomingAttackScale[realmId];
    return Object.fromEntries(
      Object.entries(defs).map(([code, def]) => {
        const reward = RPG_ENEMY_REWARD_TABLE[code] ?? RPG_ENEMY_REWARD_TABLE[def.id];
        return [
          code,
          {
            ...def,
            incomingAttackScale: incomingScale,
            effectiveAttack: Math.round(def.attack * incomingScale),
            xpReward: reward?.xpReward ?? def.xpReward,
            goldReward: reward?.goldReward ?? def.goldReward,
            drops: reward?.drops ?? def.drops,
          },
        ];
      }),
    );
  };

  const hydrateLateDefs = <T extends { readonly speciesId: string; readonly realmId: LateRealmId; readonly attack: number }>(
    defs: Readonly<Record<string, T>>,
    overrideRealmId?: RealmId,
  ) =>
    Object.fromEntries(
      Object.entries(defs).map(([code, def]) => {
        const effectiveRealmId = overrideRealmId ?? def.realmId;
        const incomingScale = RPG_COMBAT_RULES.realmIncomingAttackScale[effectiveRealmId];
        const reward = RPG_ENEMY_REWARD_TABLE[code];
        return [
          code,
          {
            ...def,
            effectiveRealmId,
            incomingAttackScale: incomingScale,
            effectiveAttack: Math.round(def.attack * incomingScale),
            xpReward: reward?.xpReward ?? 0,
            goldReward: reward?.goldReward ?? 0,
            drops: reward?.drops ?? [],
          },
        ];
      }),
    );

  const hydrateEarlyBoss = (def: EnemyDefinition, runtimeCfg: Record<string, unknown>, realmId: RealmId) => {
    const reward = RPG_ENEMY_REWARD_TABLE[def.id];
    const incomingScale = RPG_COMBAT_RULES.realmIncomingAttackScale[realmId];
    return {
      ...def,
      incomingAttackScale: incomingScale,
      effectiveAttack: Math.round(def.attack * incomingScale),
      xpReward: reward?.xpReward ?? def.xpReward,
      goldReward: reward?.goldReward ?? def.goldReward,
      drops: reward?.drops ?? def.drops,
      runtimeConfig: runtimeCfg,
    };
  };

  const hydrateLateBoss = (cfg: LateBossConfig, realmId: RealmId) => {
    const reward = RPG_ENEMY_REWARD_TABLE[cfg.id];
    const incomingScale = RPG_COMBAT_RULES.realmIncomingAttackScale[realmId];
    return {
      ...cfg,
      effectiveRealmId: realmId,
      incomingAttackScale: incomingScale,
      effectiveAttack: Math.round(cfg.attack * incomingScale),
      xpReward: reward?.xpReward ?? 0,
      goldReward: reward?.goldReward ?? 0,
      drops: reward?.drops ?? [],
    };
  };

  const structuredPayload = {
    title,
    subtitle,
    version: CLIENT_VERSION,
    generatedDate,
    stats,
    worldRules: WORLD_GAMEPLAY_RULES,
    heroRules: HERO_RULES,
    combatRules: {
      ...COMBAT_RULES,
      shieldBlock: SHIELD_BLOCK_CONFIG,
      softLockOn: SOFT_LOCK_ON_CONFIG,
      rpgCombat: RPG_COMBAT_RULES,
      swordCombos: [
        SWORD_ATTACK_CONFIGS.Attack_1,
        SWORD_ATTACK_CONFIGS.Attack_2,
        SWORD_ATTACK_CONFIGS.Attack_3,
      ],
    },
    realms: DREAMLAND_REALMS,
    costumes: REGION_COSTUMES,
    levelTable: HERO_LEVEL_TABLE,
    skills: HERO_SKILLS,
    skillMasteryPerUpgrade: SKILL_MASTERY_PER_UPGRADE,
    equipment: EQUIPMENT_CATALOG,
    potions: POTION_CATALOG,
    shops: REALM_SHOP_ITEM_IDS,
    enemyRewardTable: RPG_ENEMY_REWARD_TABLE,
    enemyCountsByRealm: {
      lake_secret: S01_V2_EXPECTED_COUNTS,
      whisper_meadow: S02_EXPECTED_COUNTS,
      crystal_grove: S03_EXPECTED_COUNTS,
      amber_canyon: S04_EXPECTED_COUNTS,
      frost_mirror: S05_EXPECTED_COUNTS,
      moonlit_marsh: s06Counts,
      coral_coast: s07Counts,
      starlight_ruins: s08Counts,
      sky_realm: s09Counts,
      cloud_terrace: S10_EXPECTED_COUNTS,
    },
    enemyDefinitions: {
      s01: hydrateEarlyDefs(S01_V2_ENEMY_DEFINITIONS, 'lake_secret'),
      s02: hydrateEarlyDefs(S02_ENEMY_DEFINITIONS, 'whisper_meadow'),
      s03: hydrateEarlyDefs(S03_ENEMY_DEFINITIONS, 'crystal_grove'),
      s04: hydrateEarlyDefs(S04_ENEMY_DEFINITIONS, 'amber_canyon'),
      s05: hydrateEarlyDefs(S05_ENEMY_DEFINITIONS, 'frost_mirror'),
      s06_09: hydrateLateDefs(LATE_MONSTER_SPECIES),
      s10: hydrateLateDefs(S10_MONSTER_SPECIES, 'cloud_terrace'),
    },
    bosses: [
      hydrateEarlyBoss(ENEMY_DEFINITIONS.deep_lake_croc, DEEP_LAKE_CROC_CONFIG as unknown as Record<string, unknown>, 'lake_secret'),
      hydrateEarlyBoss(S02_BOSS_DEFINITION, S02_WATER_WYRM_CONFIG as unknown as Record<string, unknown>, 'whisper_meadow'),
      hydrateEarlyBoss(S03_BOSS_DEFINITION, S03_TREANT_CONFIG as unknown as Record<string, unknown>, 'crystal_grove'),
      hydrateEarlyBoss(S04_BOSS_DEFINITION, S04_DRAKE_CONFIG as unknown as Record<string, unknown>, 'amber_canyon'),
      hydrateEarlyBoss(S05_BOSS_DEFINITION, S05_YETI_CONFIG as unknown as Record<string, unknown>, 'frost_mirror'),
      hydrateLateBoss(LATE_REALM_BOSS_CONFIGS.moonlit_marsh, 'moonlit_marsh'),
      hydrateLateBoss(LATE_REALM_BOSS_CONFIGS.coral_coast, 'coral_coast'),
      hydrateLateBoss(LATE_REALM_BOSS_CONFIGS.starlight_ruins, 'starlight_ruins'),
      hydrateLateBoss(LATE_REALM_BOSS_CONFIGS.sky_realm, 'sky_realm'),
      hydrateLateBoss(S10_BOSS_STAGES[2].bossConfig, 'cloud_terrace'),
    ],
    bossRuntimeConfigs: {
      lake_secret: DEEP_LAKE_CROC_CONFIG,
      whisper_meadow: S02_WATER_WYRM_CONFIG,
      crystal_grove: S03_TREANT_CONFIG,
      amber_canyon: S04_DRAKE_CONFIG,
      frost_mirror: S05_YETI_CONFIG,
      moonlit_marsh: LATE_REALM_BOSS_CONFIGS.moonlit_marsh,
      coral_coast: LATE_REALM_BOSS_CONFIGS.coral_coast,
      starlight_ruins: LATE_REALM_BOSS_CONFIGS.starlight_ruins,
      sky_realm: LATE_REALM_BOSS_CONFIGS.sky_realm,
      cloud_terrace: S10_BOSS_STAGES,
    },
    bossAiStateRules: BOSS_AI_STATE_RULES,
    bossTacticalProfiles: BOSS_TACTICAL_PROFILES,
    bossProgressiveStatScale: RPG_COMBAT_RULES.realmBossStatScale,
    bossRedesignSpecs: S07_S09_BOSS_REDESIGN_LIST,
    skyTempleBossStages: S10_BOSS_STAGES,
    skyTempleGuardians: SKY_TEMPLE_GUARDIAN_SPECS,
    heroCostumeArtAssets: HERO_COSTUME_ART_ASSETS,
    characterArtAssets: CHARACTER_ART_ASSETS,
    conceptArtCatalog: {
      totals: artCatalog.totals,
      scenes: artCatalog.scenes,
      entries: artCatalog.entries,
    },
    audioSystem: {
      defaultVolumeSettings: DEFAULT_AUDIO_VOLUME_SETTINGS,
      compressorConfig: AUDIO_COMPRESSOR_CONFIG,
      bgmMixStates: BGM_MIX_STATE_SPECS,
      concurrencyLimits: COMBAT_AUDIO_CONCURRENCY_LIMITS,
      realmBgmTracks: REALM_BGM_TRACKS,
      combatSoundCount: Object.keys(COMBAT_SOUND_REGISTRY).length,
    },
    qualityPresets: QUALITY_PRESETS,
    assetManifest: DEFAULT_ASSET_MANIFEST,
    chapters: chapters.map((c) => ({
      id: c.id,
      order: c.order,
      slug: c.slug,
      title: c.title,
      subtitle: c.subtitle,
      tags: c.tags,
    })),
  };

  return {
    title,
    subtitle,
    version: CLIENT_VERSION,
    generatedDate,
    stats,
    chapters,
    fullMarkdown,
    standaloneHtml,
    structuredJson: JSON.stringify(structuredPayload, null, 2),
  };
}
