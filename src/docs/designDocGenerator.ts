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
import type { EnemyDefinition, RealmId, Vec3Tuple } from '../data/types.ts';
import { DEFAULT_ASSET_MANIFEST } from '../engine/AssetManager.ts';
import { BOSS_AI_STATE_RULES, DEEP_LAKE_CROC_CONFIG } from '../game/boss/BossTypes.ts';
import { S02_WATER_WYRM_CONFIG } from '../game/boss/S02WaterWyrm.ts';
import { S03_TREANT_CONFIG } from '../game/boss/S03Treant.ts';
import { S04_DRAKE_CONFIG } from '../game/boss/S04Drake.ts';
import { S05_YETI_CONFIG } from '../game/boss/S05Yeti.ts';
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

function buildOverviewChapter(): DesignDocChapter {
  const totalSpecies =
    Object.keys(S01_V2_ENEMY_DEFINITIONS).length +
    Object.keys(S02_ENEMY_DEFINITIONS).length +
    Object.keys(S03_ENEMY_DEFINITIONS).length +
    Object.keys(S04_ENEMY_DEFINITIONS).length +
    Object.keys(S05_ENEMY_DEFINITIONS).length;

  const totalPlacedEnemies =
    S01_V2_EXPECTED_COUNTS.total +
    S02_EXPECTED_COUNTS.total +
    S03_EXPECTED_COUNTS.total +
    S04_EXPECTED_COUNTS.total +
    S05_EXPECTED_COUNTS.total;

  const markdown = `# 第一章：游戏总览、核心玩法闭环与设计铁律

## 1.1 项目定位与核心体验

- **游戏名称**：《幻境之旅》（Dreamland Journey）
- **客户端版本**：\`v${CLIENT_VERSION}\`
- **产品定位**：清新明亮画风的 3D 第三人称奇幻动作角色扮演游戏（3D Fantasy Action RPG），面向 **PC 键鼠** 与 **手机横屏全屏触控** 双端运行。
- **技术底座**：React 19 + TypeScript + Three.js 3D 实时渲染 + Express SPA 服务端承载 + 本地持久化存档（\`LocalSaveManager\`）。
- **视觉美学与色彩方向**：蓝天白云、阳光绿地、清澈水面、瀑布虹雾、紫红松林、琥珀风谷、极地冰川、碧海白沙与宇宙远古神殿，严禁暗黑压抑色调。

## 1.2 体量总览（来自实时代码配置）

| 核心模块 | 当前已实装规模 | 说明 |
| --- | --- | --- |
| 探索区域（Realms） | **${DREAMLAND_REALMS.length} 个完整 3D 场景** | S01–S05 含完整战斗/掉落/BOSS，S06–S10 含完整 3D 地形/建筑/地标探索与 BOSS 战场预留 |
| 主角等级上限 | **Lv.1 – Lv.${HERO_RULES.maxLevel}** | 50 级全确定性数值曲线，每升 1 级自动获 \`+${HERO_RULES.skillPointsPerLevelUp}\` 技能点 |
| 区域专属服装 | **${Object.keys(REGION_COSTUMES).length} 套** | 每个区域自动切换专属配色旅人/守护套装，装备本身不改变角色外观 |
| 主角技能体系 | **${HERO_SKILLS.length} 个主动技能** | 2 个剑术攻击技 + 2 个强化增益技 + 1 个满暴击条星辉终结技（均可升至 Lv.10） |
| 装备系统 | **${EQUIPMENT_CATALOG.length} 件** | 覆盖 6 大部位（武器/盾牌/头盔/盔甲/鞋子/饰品）与 5 种品质（普通至传说） |
| 药水系统 | **${POTION_CATALOG.length} 种** | 4 档瞬间回血药水 + 2 种 30 秒攻/防 +30% 增益药水（无精力药水） |
| 怪物与首领生态 | **${totalSpecies} 个怪物物种（共 ${totalPlacedEnemies} 只） + 5 大场景 BOSS** | S01–S05 全部实装独立 AI、前摇预警、永久击杀进度与全清唤醒首领机制 |
| 动态画质档位 | **${QUALITY_ORDER.length} 档 × 9 维参数** | 流畅 / 均衡 / 精致 / 梦幻，支持自适应硬件检测与运行期平滑降档 |

## 1.3 核心玩法闭环

1. **启程探索与地形穿梭**：玩家进入 3D 幻境，沿盘山石径、溪流拱桥、悬空栈道、冰洞阶梯或室内旋梯推进，触发沿途检查点。
2. **爽快近战与机制破招**：以 **三段轻击连斩 + 盾牌正面格挡（65% 减伤） + 方向闪避 + 跳跃/二段跳** 为核心骨架，穿插 **盾击（眩晕控制）/ 突刺（突进输出）/ 坚毅 / 狂暴 / 星辉暴击终结**。
3. **清场永久化与首领决战**：区域内所有普通怪与精英怪 **击败后永久消失**，仅掉落金币（掉落量已提升 +150%）与双倍经验（+100%）。全清当前区域全部守卫后，专属区域 BOSS 自动觉醒现身。
4. **首领破局与传说战利品**：击败 BOSS 后 100% 必掉当前秘境的 **专属传说单手剑** 与 **史诗/传说饰品**，并激活前往下一秘境的传送门。
5. **跨区成长继承**：角色等级、技能等级、未分配技能点、金币、装备穿戴、背包与药水库存全部跨区域无缝继承，并在浏览器本地自动保存（含副本备份）。

## 1.4 已锁定的设计铁律（不可违背）

| 约束规则 | 配置键与当前值 | 具体游戏表现 |
| --- | --- | --- |
| 无精力条 | \`HERO_RULES.hasStaminaBar = ${HERO_RULES.hasStaminaBar}\` | 普攻、格挡、闪避、跳跃均不消耗精力/耐力值，不设精力药水 |
| 无重击操作 | 已从双端输入移除 | 主角取消长按/独立重击按键，点击即连招三段斩，保证手感干脆及状态栏零抖动 |
| 无硬性目标锁定 | \`HERO_RULES.hasEnemyLockOn = ${HERO_RULES.hasEnemyLockOn}\` | 保留自由视角控制与轻度攻击软朝向辅助（不劫持镜头） |
| 禁止空中攻击与空中格挡 | \`allowAirAttack = ${HERO_RULES.allowAirAttack}\`, \`allowAirBlock = ${COMBAT_RULES.allowAirBlock}\` | 跳跃与二段跳专注地形攀爬与躲避冲击波/横扫 |
| 闪避纯位移无无敌帧 | \`dodgeHasInvulnerability = ${HERO_RULES.dodgeHasInvulnerability}\` | 闪避依靠真实物理移速与碰撞位移脱离红圈预警区，不存在无敌穿伤 |
| 正面举盾普通格挡 | \`blockDamageReduction = ${HERO_RULES.blockDamageReduction}\`（65%） | 盾牌仅做正面减伤格挡（盾击作为独立 1 号主动技能释放），无弹性弹反机制 |
| 装备不改外观 | \`equipmentChangesHeroAppearance = ${WORLD_GAMEPLAY_RULES.equipmentChangesHeroAppearance}\` | 穿脱任何品质装备仅影响四维属性；外观由所在区域自动切换专属服装 |
| 无隐藏收集与支线杂项 | \`hasHiddenAreas = false, hasChests = false, hasSideQuests = false\` | 无隐藏宝箱、采集、收集物与支线任务，体验聚焦主线探索与战斗成长 |
| 单机离线完整存档 | \`storageMode = 'browser_local'\` | 无需账号注册即可完整保存、重置与继续冒险进度 |
`;

  return {
    id: '01-overview',
    order: 1,
    slug: 'overview-and-pillars',
    title: '游戏总览与设计铁律',
    subtitle: '项目定位、实时体量统计、玩法闭环与核心规则锁定',
    summary: '涵盖《幻境之旅》核心体验目标、十大秘境总览指标与已锁定的 9 条战斗/世界设计铁律。',
    tags: ['核心定位', '玩法闭环', '设计铁律'],
    markdown,
  };
}

function buildWorldRealmsChapter(): DesignDocChapter {
  const realmOverviewRows = DREAMLAND_REALMS.map((r) => {
    const costume = REGION_COSTUMES[r.id];
    const combatStatus =
      r.order <= 5 ? '完整 3D 场景 + 全怪物/精英/BOSS + 商店' : '完整 3D 环境 + 检查点 + BOSS 战场预留';
    return `| ${String(r.order).padStart(2, '0')} | **${r.name}** (\`${r.id}\`) | ${r.subtitle} | Lv.${r.recommendedLevel[0]}–${r.recommendedLevel[1]} | ${r.difficultyMultiplier.toFixed(2)}× | ${costume.name} | ${combatStatus} |`;
  }).join('\n');

  const layoutSections = [
    {
      title: 'S01 湖泊秘境（lake_secret）',
      spawn: fmtVec3(LAKE_SECRET_LAYOUT.playerSpawn),
      arena: `湖心岛 (${LAKE_SECRET_LAYOUT.bossArena.center.x}, ${LAKE_SECRET_LAYOUT.bossArena.center.y}, ${LAKE_SECRET_LAYOUT.bossArena.center.z}) · 半径 ${LAKE_SECRET_LAYOUT.bossArena.radius}m`,
      portal: fmtVec3(LAKE_SECRET_LAYOUT.portalPosition),
      checkpoints: LAKE_SECRET_LAYOUT.checkpoints.map((c) => `${c.name} \`${fmtVec3(c.position)}\``).join('、'),
      details: `5 大怪物分布区（A–E 共 ${S01_V2_EXPECTED_COUNTS.total} 只：普通 ${S01_V2_EXPECTED_COUNTS.normal} + 精英 ${S01_V2_EXPECTED_COUNTS.elite}）；梦幻木桥 z=${LAKE_SECRET_LAYOUT.bridge.startZ}→${LAKE_SECRET_LAYOUT.bridge.endZ}（宽 ${LAKE_SECRET_LAYOUT.bridge.width}m）。`,
      zones: LAKE_SECRET_ZONE_ALLOCATION.map((z) => `  - **${z.label}**：${z.purpose}`).join('\n'),
    },
    {
      title: 'S02 天瀑山谷（whisper_meadow）',
      spawn: fmtVec3(HEAVENFALL_VALLEY_LAYOUT.playerSpawn),
      arena: `${HEAVENFALL_VALLEY_LAYOUT.bossArena.name} ${fmtVec3(HEAVENFALL_VALLEY_LAYOUT.bossArena.center)} · 直径 ${HEAVENFALL_VALLEY_LAYOUT.bossArena.diameter}m`,
      portal: fmtVec3(HEAVENFALL_VALLEY_LAYOUT.portalPosition),
      checkpoints: HEAVENFALL_VALLEY_LAYOUT.checkpoints.map((c) => `${c.name} \`${fmtVec3(c.position)}\``).join('、'),
      details: `三瀑汇潭与双弧彩虹水雾地貌，双梁木桥中心 \`${fmtVec3(HEAVENFALL_VALLEY_LAYOUT.bridgeCenter)}\`，全区配置 ${S02_EXPECTED_COUNTS.total} 只怪物与首领「瀑灵水蛟」。`,
      zones: '',
    },
    {
      title: 'S03 晶露森林（crystal_grove）',
      spawn: fmtVec3(CRYSTAL_DEW_FOREST_LAYOUT.playerSpawn),
      arena: `${CRYSTAL_DEW_FOREST_LAYOUT.bossArena.name} ${fmtVec3(CRYSTAL_DEW_FOREST_LAYOUT.bossArena.center)} · 直径 ${CRYSTAL_DEW_FOREST_LAYOUT.bossArena.diameter}m`,
      portal: fmtVec3(CRYSTAL_DEW_FOREST_LAYOUT.portalPosition),
      checkpoints: CRYSTAL_DEW_FOREST_LAYOUT.checkpoints.map((c) => `${c.name} \`${fmtVec3(c.position)}\``).join('、'),
      details: `自晶露洞口 \`${fmtVec3(CRYSTAL_DEW_FOREST_LAYOUT.caveEntrance)}\` 步入紫红松林，经苔石拱桥与古松石遗迹，全区配置 ${S03_EXPECTED_COUNTS.total} 只怪物与首领「古松守卫」。`,
      zones: '',
    },
    {
      title: 'S04 琥珀风谷（amber_canyon）',
      spawn: fmtVec3(AMBER_CANYON_LAYOUT.playerSpawn),
      arena: `${AMBER_CANYON_LAYOUT.bossArena.name} ${fmtVec3(AMBER_CANYON_LAYOUT.bossArena.center)} · 直径 ${AMBER_CANYON_LAYOUT.bossArena.diameter}m`,
      portal: fmtVec3(AMBER_CANYON_LAYOUT.portalPosition),
      checkpoints: AMBER_CANYON_LAYOUT.checkpoints.map((c) => `${c.name} \`${fmtVec3(c.position)}\``).join('、'),
      details: `含 ${AMBER_CANYON_LAYOUT.pillarCount} 座琥珀柱状岩体、${AMBER_CANYON_LAYOUT.catwalkCount} 座悬空木栈道、风车营地 \`${fmtVec3(AMBER_CANYON_LAYOUT.windmillPosition)}\`，全区配置 ${S04_EXPECTED_COUNTS.total} 只纯风沙系怪物与首领「琥珀岩龙」。`,
      zones: '',
    },
    {
      title: 'S05 冰雪王国（frost_mirror）',
      spawn: fmtVec3(ICE_KINGDOM_LAYOUT.playerSpawn),
      arena: `${ICE_KINGDOM_LAYOUT.bossArena.name} ${fmtVec3(ICE_KINGDOM_LAYOUT.bossArena.center)} · 直径 ${ICE_KINGDOM_LAYOUT.bossArena.diameter}m`,
      portal: fmtVec3(ICE_KINGDOM_LAYOUT.portalPosition),
      checkpoints: ICE_KINGDOM_LAYOUT.checkpoints.map((c) => `${c.name} \`${fmtVec3(c.position)}\``).join('、'),
      details: `480m × 520m 连续攀升极地王国，串联镜光冰湖、29m 冰瀑布、寒晶冰洞（入口 \`${fmtVec3(ICE_KINGDOM_LAYOUT.caveEntrance)}\` → 出口 \`${fmtVec3(ICE_KINGDOM_LAYOUT.caveExit)}\`）、冰骸巨龙遗址与冰晶王城，全区配置 ${S05_EXPECTED_COUNTS.total} 只极地怪物与首领「冰川巨灵王」。`,
      zones: '',
    },
    {
      title: 'S06 冰冠堡垒（moonlit_marsh / ice_crown_fortress）',
      spawn: '(0, 1.2, 64) 附近一楼冰冠迎宾大厅',
      arena: '5F 冰冠角斗场（直径 46m 高空圆环战场）',
      portal: '前往第 07 区域碧海群岛 & 返回冰雪王国传送门',
      checkpoints: '1F 冰冠迎宾大厅 → 2F 冰雪王廷 → 3F 王室居住区 → 4F 冰冠观星台与露台 → 5F 冰冠角斗场',
      details: '游戏首个完整 5 层室内 3D 王宫探索场景，共有 1F–5F 共 **22 个可探索房间** 与 **4 座真可沿螺旋阶梯垂直通行的盘旋塔楼**。',
      zones: '',
    },
    {
      title: 'S07 碧海群岛（coral_coast / azure_sea_archipelago）',
      spawn: fmtVec3(AZURE_SEA_ARCHIPELAGO_LAYOUT.playerSpawn),
      arena: `${AZURE_SEA_ARCHIPELAGO_LAYOUT.bossArena.name} ${fmtVec3(AZURE_SEA_ARCHIPELAGO_LAYOUT.bossArena.center)} · 直径 ${AZURE_SEA_ARCHIPELAGO_LAYOUT.bossArena.diameter}m`,
      portal: fmtVec3(AZURE_SEA_ARCHIPELAGO_LAYOUT.portalPosition),
      checkpoints: AZURE_SEA_ARCHIPELAGO_LAYOUT.checkpoints.map((c) => `${c.name} \`${fmtVec3(c.position)}\``).join('、'),
      details: `8 大海岛通过 8 座可通行桥梁/沙洲相连，含实时碧海海洋 Shader、海蚀洞穿越（\`${fmtVec3(AZURE_SEA_ARCHIPELAGO_LAYOUT.caveEntrance)}\` → \`${fmtVec3(AZURE_SEA_ARCHIPELAGO_LAYOUT.caveExit)}\`）与旋转海上灯塔。`,
      zones: '',
    },
    {
      title: 'S08 星沙圣域（starlight_ruins / stellar_dune_sanctuary）',
      spawn: fmtVec3(STELLAR_DUNE_SANCTUARY_LAYOUT.playerSpawn),
      arena: `${STELLAR_DUNE_SANCTUARY_LAYOUT.bossArena.name} ${fmtVec3(STELLAR_DUNE_SANCTUARY_LAYOUT.bossArena.center)} · 直径 ${STELLAR_DUNE_SANCTUARY_LAYOUT.bossArena.diameter}m`,
      portal: fmtVec3(STELLAR_DUNE_SANCTUARY_LAYOUT.portalPosition),
      checkpoints: STELLAR_DUNE_SANCTUARY_LAYOUT.checkpoints.map((c) => `${c.name} \`${fmtVec3(c.position)}\``).join('、'),
      details: `沙漠古文明圣域，含狮身人面像、大金字塔、月牙泉、白石绿洲与 **${STELLAR_DUNE_SANCTUARY_LAYOUT.muralCount} 幅古代创世星象石刻壁画**，记录梦幻世界诞生神话。`,
      zones: '',
    },
    {
      title: 'S09 天空之境（sky_realm）',
      spawn: fmtVec3(SKY_REALM_LAYOUT.playerSpawn),
      arena: `${SKY_REALM_LAYOUT.bossArena.name} ${fmtVec3(SKY_REALM_LAYOUT.bossArena.center)} · 直径 ${SKY_REALM_LAYOUT.bossArena.diameter}m`,
      portal: fmtVec3(SKY_REALM_LAYOUT.portalPosition),
      checkpoints: SKY_REALM_LAYOUT.checkpoints.map((c) => `${c.name} \`${fmtVec3(c.position)}\``).join('、'),
      details: `悬浮于无边云海 Shader 之上的 4 高度层天空世界，含 **${SKY_REALM_LAYOUT.islandCount} 座浮岛**、**${SKY_REALM_LAYOUT.bridgeCount} 座空中石桥** 与 **${SKY_REALM_LAYOUT.waterfallCount} 座云海瀑布**。`,
      zones: '',
    },
    {
      title: 'S10 天空神殿（cloud_terrace / sky_temple）',
      spawn: fmtVec3(SKY_TEMPLE_LAYOUT.playerSpawn),
      arena: `${SKY_TEMPLE_LAYOUT.bossArena.name} ${fmtVec3(SKY_TEMPLE_LAYOUT.bossArena.center)} · 直径 ${SKY_TEMPLE_LAYOUT.bossArena.diameter}m`,
      portal: '全游戏最终区域终点圣域',
      checkpoints: SKY_TEMPLE_LAYOUT.checkpoints.map((c) => `${c.name} \`${fmtVec3(c.position)}\``).join('、'),
      details: `深空星云/星系/中子星/黑洞背景下的远古文明终极圣殿，含 **${SKY_TEMPLE_LAYOUT.platformCount} 层递进平台**、**${SKY_TEMPLE_LAYOUT.staircaseCount} 座宏伟长阶**、**${SKY_TEMPLE_LAYOUT.glyphWallCount} 面未知文明星图石壁**、透明白色空气屏障与 **东/南/西/北 ${SKY_TEMPLE_LAYOUT.guardianCount} 尊守护神像**。`,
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
- **结构亮点**：${s.details}${s.zones ? `\n- **子分区设计**：\n${s.zones}` : ''}`,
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

## 2.2 十境专属服装配色方案

进入对应区域时自动更换，装备穿戴不改变人物模型外观：

| 区域 | 服装名称 | 罩袍主色 | 披风色 | 镶边点缀色 | 靴色 |
| --- | --- | --- | --- | --- | --- |
${DREAMLAND_REALMS.map((r) => {
  const c = REGION_COSTUMES[r.id];
  return `| ${r.name} | ${c.name} | \`${c.tunicColor}\` | \`${c.capeColor}\` | \`${c.trimColor}\` | \`${c.bootsColor}\` |`;
}).join('\n')}

## 2.3 各区域空间锚点与地形拓扑详情

${detailMarkdown}
`;

  return {
    id: '02-world-realms',
    order: 2,
    slug: 'world-and-realms',
    title: '十境世界与空间拓扑',
    subtitle: 'S01–S10 顺序路径、专属服装配色、检查点与 BOSS 战场坐标',
    summary: '完整汇总 10 大探索区域的世界观路线、推荐等级、难度系数、专属服装与全部空间锚点。',
    tags: ['十大区域', '关卡坐标', '专属服装'],
    markdown,
  };
}

function buildCombatAndUiChapter(): DesignDocChapter {
  const lightCombos = [SWORD_ATTACK_CONFIGS.Attack_1, SWORD_ATTACK_CONFIGS.Attack_2, SWORD_ATTACK_CONFIGS.Attack_3];
  const comboRows = lightCombos
    .map(
      (c) =>
        `| ${c.id}（${c.label}） | ${c.windupSec.toFixed(2)}s | ${c.activeSec.toFixed(2)}s | ${c.recoverySec.toFixed(2)}s | ${c.damageMultiplier.toFixed(2)}× | ${c.range.toFixed(2)}m | ±${Math.round((c.arcHalfAngleRad * 180) / Math.PI)}° | ${c.maxLungeDistance.toFixed(2)}m | ${c.dodgeCancelFromSec.toFixed(2)}s 起 |`,
    )
    .join('\n');

  const markdown = `# 第三章：主角操控、战斗机制与双端 UI 交互规范

## 3.1 基础移动与战斗动作体系

- **移动与跳跃**：支持自由 3D 第三人称移动与 **二段跳**；跳跃过程中禁止空中攻击与空中格挡，专注跨越水波/环形震荡与立体台地。
- **闪避位移**：快速冲刺位移（无精力消耗），**无无敌帧**（\`dodgeHasInvulnerability = false\`），依赖时机与走位离开红圈预警区域；可在每段普攻达到 \`dodgeCancelFromSec\` 后取消收势立刻闪避。
- **已去除重击操作**：为优化移动端拇指轮盘手感并杜绝 PC 点击攻击误触发蓄力提示导致的状态栏闪烁，角色 **已移除独立重击与长按蓄力攻击**，鼠标左键或触屏攻击键点击即直接连贯释放三段轻击连斩。
- **盾牌正面格挡**：按住 **右键 / Q**（PC）或 **格挡键**（手机）举盾防御，正面 ±${Math.round((SHIELD_BLOCK_CONFIG.frontBlockHalfAngleRad * 180) / Math.PI)}° 扇区内减伤 **${fmtPct(SHIELD_BLOCK_CONFIG.damageReduction)}**，举盾移速倍率为 \`${SHIELD_BLOCK_CONFIG.moveSpeedMultiplier}×\`，背后受击无法格挡。

### 三段单手剑轻击连招参数表

| 招式段位 | 前摇 | 判定激活 | 收招硬直 | 伤害倍率 | 攻击距离 | 扇形半角 | 最大前冲步幅 | 闪避取消时机 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
${comboRows}

## 3.2 轻度软锁定与防穿模机制

- **自由镜头原则**：不启用强锁相机（\`hasEnemyLockOn = false\`），玩家可随时转动视角脱离目标。
- **攻击辅助索敌**（\`SOFT_LOCK_ON_CONFIG\`）：
  - 普通怪最大软锁表面距离 \`${SOFT_LOCK_ON_CONFIG.maxSurfaceRange}m\`，巨型 BOSS \`${SOFT_LOCK_ON_CONFIG.bossMaxSurfaceRange}m\`，超过 \`${SOFT_LOCK_ON_CONFIG.disengageSurfaceRange}m\` 自动脱离。
  - 最大转向速率上限 \`${SOFT_LOCK_ON_CONFIG.maxTurnSpeedRadPerSec.toFixed(2)} rad/s\`，平滑修正挥剑朝向。
  - 表面停距约束（普通目标 \`${SOFT_LOCK_ON_CONFIG.stopLungeSurfaceGap}m\` / BOSS \`${SOFT_LOCK_ON_CONFIG.bossStopLungeSurfaceGap}m\`），确保连续挥砍贴近但不穿透怪物碰撞体。

## 3.3 星辉暴击条机制

- **蓄能方式**：每次有效普攻或剑术技能命中目标固定积累 **+${HERO_RULES.critGainPerHit}%** 暴击条（共 **${HERO_RULES.critHitsToFull} 次**有效命中蓄满 \`100%\`）。
- **释放方式**：蓄满后按下 **5 号技能「星辉暴击终结」**，立即消耗全部暴击条，定身锁住前方目标发动 5 秒星辉连斩，终结瞬间必定触发 **1.45× 暴击伤害** 爆发。

## 3.4 最新双端 HUD 与操控界面规范

### 一、手机横屏全屏界面（右手双环动作轮盘）
- **彻底取消底部横向技能栏**，全面释放中下方核心 3D 视野：
  - **左下角**：纯透明无黑底虚拟移动摇杆（外环 \`h-28 w-28\` + 中心随动摇杆球）。
  - **右下角双环轮盘中心**：攻击主按钮（\`h-16 w-16\` 玫瑰红圆键，点击直接三连斩）。
  - **第一圈（内环 · 围绕攻击键紧邻排布）**：
    - \`180°\` 左侧：**格挡**（按住举盾）
    - \`135°\` 左上：**闪避**（纯位移）
    - \`90°\` 正上：**跳跃 / 二段跳**
  - **第二圈（外环 · 围绕攻击键外侧弧线排布）**：顺时针依次排列角色 **5 大主动技能**（1 盾击 → 2 突刺 → 3 坚毅 → 4 狂暴 → 5 星辉终结），外侧顺手位置紧邻放置 **快捷生命药水** 按钮与剩余瓶数角标。

### 二、左上角精简透明角色状态区
- 去除黑色大底纹，采用极简透明叠字排版，紧凑整合 4 项核心数据：
  1. **等级与生命值**：\`Lv.X\` + \`HP 当前/上限\` + 翠绿血量进度条
  2. **暴击条**：\`暴击 X/25\` + 星辉满格高亮提示
  3. **经验值**：\`XP 当前/升级所需\` 细进度条
  4. **状态增益标签**：吃药（\`攻+30%\` / \`防+30%\`）或释放技能（\`坚毅\` / \`狂暴\`）与免控保护的透明实时倒计时标签

### 三、画面最上方系统栏与提示区
- **透明无黑底单行系统条**：区域名、金币、当前怪物进度、以及「面板 / 技能(C) / 背包 / 商店(P) / 回入口 / 设置 / 音效 / 全屏 / 退出」紧凑小按钮。
- **顶部居中半透明预警区**：BOSS 血条与红/橙/蓝招式预警倒计时条、残余 ≤3 只怪物方位指引条、以及传送门激活距离提示条，全部悬浮于画面正上方。
- **右上角透明播报**：空气墙碰撞提示、战斗事件与升级/掉落轻提示卡片。

### 四、PC 端键鼠精简布局
- 画面底部中央保持完全干净空旷，右下角收敛为紧凑小巧的 \`36px × 36px\`（\`h-9 w-9\`）玻璃态 **5 技能 + 生命药水快捷条**。
- **PC 默认键位**：\`WASD\` 移动 · \`Space\` 跳跃/二段跳 · \`Shift\` 闪避 · \`鼠标左键\` 点击三连斩/拖拽旋转视角 · \`鼠标右键 / Q\` 举盾格挡 · \`1–5\` 释放五大技能 · \`F\` 快捷喝生命药水 · \`C / B / P\` 分别开关技能/背包/商店抽屉。
`;

  return {
    id: '03-combat-ui',
    order: 3,
    slug: 'combat-and-ui',
    title: '战斗机制与双端 UI 规范',
    subtitle: '三段连斩参数、盾防/闪避/暴击条机制及手机双环轮盘/PC 精简界面',
    summary: '详述已去除重击后的三段剑术连招数据、软锁定停距防穿模规则与最新双端透明 HUD 架构。',
    tags: ['战斗数值', '双环轮盘', '双端UI'],
    markdown,
  };
}

function buildRpgItemsChapter(): DesignDocChapter {
  const sampleLevels = [1, 2, 3, 5, 7, 10, 15, 20, 25, 30, 35, 40, 45, 50];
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
    const effectText =
      s.kind === 'buff_skill'
        ? `持续 ${s.buffDurationSec}s（${s.buffKind === 'damage_reduction' ? '减伤 90%' : '全伤害 +55%'}），每级减少冷却 ${s.cooldownReductionPerRankSec}s`
        : s.kind === 'crit_finisher'
          ? `满暴击条释放，基础 ${Math.round(s.baseDamageMultiplier * 100)}%（每级 +${Math.round(s.damageMultiplierPerRank * 100)}%），终结必暴击（${RPG_COMBAT_RULES.critDamageMultiplier}×）`
          : `基础 ${Math.round(s.baseDamageMultiplier * 100)}%（每级 +${Math.round(s.damageMultiplierPerRank * 100)}%）${s.baseStunSec ? `，眩晕 ${s.baseStunSec}s（每级 +${s.stunSecPerRank}s）` : ''}，范围 ${s.range}m / ${s.arcDegrees}°`;
    return `| ${idx + 1} | **${s.name}** | Lv.${s.unlockLevel} | ${s.cooldownSec}s | Lv.${s.maxRank} | ${effectText} | ${mastery?.label ?? '-'} |`;
  }).join('\n');

  const equipRows = EQUIPMENT_CATALOG.map((item) => {
    const realmName = REALM_BY_ID[item.realmId]?.name ?? item.realmId;
    const slotLabel = EQUIPMENT_SLOT_META[item.slot].label;
    const qualityLabel = EQUIPMENT_QUALITY_META[item.quality].label;
    return `| ${realmName} | **${item.name}** | ${slotLabel} | ${qualityLabel} | Lv.${item.requiredLevel} | ${item.buyPrice}G / ${item.sellPrice}G | ${fmtStats(item.stats)} |`;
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
      const eqNames = shelf.equipment.map((id) => EQUIPMENT_BY_ID[id]?.name ?? id).join('、');
      const potNames = shelf.potions
        .map((id) => POTION_CATALOG.find((p) => p.id === id)?.name ?? id)
        .join('、');
      return `| **${realmName}** | ${eqNames} | ${potNames} |`;
    })
    .join('\n');

  const markdown = `# 第四章：RPG 数值体系、技能成长与装备药水图鉴

## 4.1 角色属性与 Lv.1–Lv.50 成长曲线

- **初始资源**：出生 \`Lv.${HERO_RULES.startingLevel}\`，携带 **${HERO_RULES.startingGold}G**，每升 1 级获得 **${HERO_RULES.skillPointsPerLevelUp}** 点技能点。
- **核心节点速览**：${keyLevelSummary}
- **伤害公式要点**：
  - 暴击伤害倍率：**${RPG_COMBAT_RULES.critDamageMultiplier}×**（星辉暴击终结必然触发暴击）
  - 药水共用冷却：**${RPG_COMBAT_RULES.potionCooldownSec}s**
  - 增益药水效果：**+30% 攻击 / +30% 防御**，持续 **30 秒**，并在左上角透明状态栏显示倒计时。

### 区域来袭攻击缩放表（保持中后期战斗张力）

| 序号 | 区域名称 | 区域 ID | 来袭伤害缩放倍率 |
| --- | --- | --- | --- |
${incomingScaleRows}

## 4.2 五大技能与剑术修为面板加成

每次投入 1 技能点升级任意技能，除强化技能实战威力外，还将 **永久提升对应四维面板**（替代冗余装备强化系统）：

| 快捷键 | 技能名称 | 解锁等级 | 基础冷却 | 等级上限 | 实战效果与成长 | 剑术修为永久加成 |
| --- | --- | --- | --- | --- | --- | --- |
${skillRows}

## 4.3 装备品质倍率与全 39 件装备清单

- **五大品质倍率参考**：${Object.values(EQUIPMENT_QUALITY_META)
    .map((m) => `${m.label}（${m.multiplier}×）`)
    .join(' / ')}
- **获取规则**：普通与精英怪不再掉落任何装备（只掉落高额金币）；商店可购买常规/稀有/史诗各部位装备；**传说武器与核心饰品由各区 BOSS 100% 必掉**。

| 所属秘境 | 装备名称 | 部位 | 品质 | 需求等级 | 买 / 卖价 | 属性加成 |
| --- | --- | --- | --- | --- | --- | --- |
${equipRows}

## 4.4 全部 6 种药水与 S01–S05 区域商店货架

| 药水名称 | 效果与时长 | 买 / 卖价 | 堆叠上限 | 说明 |
| --- | --- | --- | --- | --- |
${potionRows}

### 秘境商店配置（P 键或右上角「商店」打开）

| 区域商店 | 在售装备列表 | 在售药水列表 |
| --- | --- | --- |
${shopRows}

## 4.5 完整 1–50 级确定性属性数值表

| 等级 | 升下级所需 XP | 基础生命 | 基础攻击 | 基础防御 | 基础暴击率 |
| --- | --- | --- | --- | --- | --- |
${fullLevelRows}
`;

  return {
    id: '04-rpg-items',
    order: 4,
    slug: 'rpg-stats-skills-items',
    title: 'RPG 数值、技能与装备药水',
    subtitle: 'Lv.1–50 完整成长表、5 大技能修为、39 件装备与 6 种药水清单',
    summary: '包含全 50 级精准面板数据、技能升级永久修为表、S01–S10 攻击缩放及全套装备药水商店清单。',
    tags: ['50级曲线', '技能修为', '39件装备', '药水商店'],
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
      const skills = def.attacks
        .map((a) => `${a.name}（前摇${a.telegraphSec}s/${Math.round(a.damageMultiplier * 100)}%）`)
        .join('；');
      return `| \`${code}\` | **${def.name}** | ${tierLabel} × ${count} | Lv.${def.level} | ${def.maxHp} | ${def.attack} | ${def.defense} | ${reward?.xpReward ?? def.xpReward} XP / ${reward?.goldReward ?? def.goldReward}G | ${skills} |`;
    })
    .join('\n');
}

function buildEnemiesBossesChapter(): DesignDocChapter {
  const s01Rows = buildEnemyRowsForRealm(S01_V2_ENEMY_DEFINITIONS, S01_V2_EXPECTED_COUNTS.bySpecies);
  const s02Rows = buildEnemyRowsForRealm(S02_ENEMY_DEFINITIONS, S02_EXPECTED_COUNTS.bySpecies);
  const s03Rows = buildEnemyRowsForRealm(S03_ENEMY_DEFINITIONS, S03_EXPECTED_COUNTS.bySpecies);
  const s04Rows = buildEnemyRowsForRealm(S04_ENEMY_DEFINITIONS, S04_EXPECTED_COUNTS.bySpecies);
  const s05Rows = buildEnemyRowsForRealm(S05_ENEMY_DEFINITIONS, S05_EXPECTED_COUNTS.bySpecies);

  const bosses = [
    {
      realm: 'S01 湖泊秘境',
      def: ENEMY_DEFINITIONS.deep_lake_croc,
      phases: '两阶段：P1 (100%–50%) / P2 狂暴 (<50%)',
      arena: `湖心岛 (${LAKE_SECRET_LAYOUT.bossArena.center.x}, ${LAKE_SECRET_LAYOUT.bossArena.center.z}) · 22/22 清怪解锁`,
      attacks: Object.values(DEEP_LAKE_CROC_CONFIG.attacks).map(
        (a) => `${a.name}（前摇 ${a.telegraphSec}s / 倍率 ${Math.round(a.damageMultiplier * 100)}% / 半径 ${a.radius}m）`,
      ),
    },
    {
      realm: 'S02 天瀑山谷',
      def: S02_BOSS_DEFINITION,
      phases: '三阶段：P1 (100–70%) / P2 怒涛 (70–35%) / P3 啸天 (≤35%)',
      arena: `${HEAVENFALL_VALLEY_LAYOUT.bossArena.name} · 26/26 清怪解锁`,
      attacks: Object.values(S02_WATER_WYRM_CONFIG.attacks).map(
        (a) => `${a.name}（P${a.minPhase}+ · 前摇 ${a.telegraphSec}s / 倍率 ${Math.round(a.damageMultiplier * 100)}% / 范围 ${a.radius}m）`,
      ),
    },
    {
      realm: 'S03 晶露森林',
      def: S03_BOSS_DEFINITION,
      phases: '三阶段：P1 (100–70%) / P2 紫雾 (70–35%) / P3 怒放 (≤35%)',
      arena: `${CRYSTAL_DEW_FOREST_LAYOUT.bossArena.name} · 28/28 清怪解锁`,
      attacks: Object.values(S03_TREANT_CONFIG.attacks).map(
        (a) => `${a.name}（P${a.minPhase}+ · 前摇 ${a.telegraphSec}s / 倍率 ${Math.round(a.damageMultiplier * 100)}% / 范围 ${a.radius}m）`,
      ),
    },
    {
      realm: 'S04 琥珀风谷',
      def: S04_BOSS_DEFINITION,
      phases: '三阶段：P1 (100–70%) / P2 烈风 (70–35%) / P3 怒穹 (≤35%)',
      arena: `${AMBER_CANYON_LAYOUT.bossArena.name} · 30/30 清怪解锁`,
      attacks: Object.values(S04_DRAKE_CONFIG.attacks).map(
        (a) => `${a.name}（P${a.minPhase}+ · 前摇 ${a.telegraphSec}s / 倍率 ${Math.round(a.damageMultiplier * 100)}% / 范围 ${a.radius}m）`,
      ),
    },
    {
      realm: 'S05 冰雪王国',
      def: S05_BOSS_DEFINITION,
      phases: '三阶段：P1 (100–70%) / P2 冰裂 (70–35%) / P3 极夜暴怒 (≤35%)',
      arena: `${ICE_KINGDOM_LAYOUT.bossArena.name} · 34/34 清怪解锁`,
      attacks: Object.values(S05_YETI_CONFIG.attacks).map(
        (a) => `${a.name}（P${a.minPhase}+ · 前摇 ${a.telegraphSec}s / 倍率 ${Math.round(a.damageMultiplier * 100)}% / 范围 ${a.radius}m）`,
      ),
    },
  ];

  const bossSummaryRows = bosses
    .map((b) => {
      const reward = RPG_ENEMY_REWARD_TABLE[b.def.id];
      const dropNames = (reward?.drops ?? b.def.drops)
        .map((d) => EQUIPMENT_BY_ID[d.itemId]?.name ?? d.itemId)
        .join(' + ');
      return `| ${b.realm} | **${b.def.name}** | Lv.${b.def.level} | ${b.def.maxHp} | ${b.def.attack} | ${b.def.defense} | ${b.phases} | ${reward?.xpReward ?? b.def.xpReward} XP / ${reward?.goldReward ?? b.def.goldReward}G | ${dropNames}（100% 必掉） |`;
    })
    .join('\n');

  const bossDetailBlocks = bosses
    .map(
      (b) => `### ${b.realm} 首领：**${b.def.name}**（\`${b.def.id}\`）
- **唤醒条件与战场**：${b.arena}
- **阶段结构**：${b.phases}
- **全招式清单**：
${b.attacks.map((x) => `  - ${x}`).join('\n')}`,
    )
    .join('\n\n');

  const aiStateRows = Object.values(BOSS_AI_STATE_RULES)
    .map(
      (r) =>
        `| \`${r.state}\` | ${r.priority} | ${r.canMove ? '可移动' : '静止'} | ${r.canDealDamage ? '可造成伤害' : '无伤害'} | ${r.description} |`,
    )
    .join('\n');

  const markdown = `# 第五章：五大秘境怪物图鉴与首领战全解析

## 5.1 掉落、经验与 BOSS 战斗最新平衡规则

- **纯金币掉落改革**：普通与精英怪物 **不再掉落任何装备**，只掉落金币，且掉落金币量提升 **+150%（2.5×）**。
- **双倍成长经验**：全部普通怪、精英怪与 BOSS 的击杀经验值提升 **+100%（2×）**。
- **永久击败与引导方位**：S01–S05 共计 **${S01_V2_EXPECTED_COUNTS.total + S02_EXPECTED_COUNTS.total + S03_EXPECTED_COUNTS.total + S04_EXPECTED_COUNTS.total + S05_EXPECTED_COUNTS.total} 只守卫**，击败后永久消失；区域残余 ≤ 3 只怪物时，顶部自动弹出 **方位箭头与米数指引**，避免卡在最后一只找不到怪。
- **BOSS 受控与战斗节奏规则**：
  - 全部 5 只 BOSS 正常响应主角技能（如「盾击」）施加的 **精准眩晕时长**，提供战术打断窗口。
  - 首领受伤害后不再因累积伤害触发额外失衡（防无限硬直锁死机制同时保留前摇公平预警 \`telegraph → active → recovery\`）。
  - 击败首领后 100% 必掉专属传说武器与史诗/传说饰品，并激活通往下一秘境的传送门。

## 5.2 S01–S05 全 25 个怪物物种详细图鉴

### S01 湖泊秘境（共 ${S01_V2_EXPECTED_COUNTS.total} 只：普通 ${S01_V2_EXPECTED_COUNTS.normal} + 精英 ${S01_V2_EXPECTED_COUNTS.elite}）
| 编号 | 怪物名称 | 阶级与数量 | 等级 | 生命 | 攻击 | 防御 | 击杀奖励 | 招式配置 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
${s01Rows}

### S02 天瀑山谷（共 ${S02_EXPECTED_COUNTS.total} 只：普通 ${S02_EXPECTED_COUNTS.normal} + 精英 ${S02_EXPECTED_COUNTS.elite}）
| 编号 | 怪物名称 | 阶级与数量 | 等级 | 生命 | 攻击 | 防御 | 击杀奖励 | 招式配置 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
${s02Rows}

### S03 晶露森林（共 ${S03_EXPECTED_COUNTS.total} 只：普通 ${S03_EXPECTED_COUNTS.normal} + 精英 ${S03_EXPECTED_COUNTS.elite}）
| 编号 | 怪物名称 | 阶级与数量 | 等级 | 生命 | 攻击 | 防御 | 击杀奖励 | 招式配置 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
${s03Rows}

### S04 琥珀风谷（共 ${S04_EXPECTED_COUNTS.total} 只：普通 ${S04_EXPECTED_COUNTS.normal} + 精英 ${S04_EXPECTED_COUNTS.elite}）
| 编号 | 怪物名称 | 阶级与数量 | 等级 | 生命 | 攻击 | 防御 | 击杀奖励 | 招式配置 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
${s04Rows}

### S05 冰雪王国（共 ${S05_EXPECTED_COUNTS.total} 只：普通 ${S05_EXPECTED_COUNTS.normal} + 精英 ${S05_EXPECTED_COUNTS.elite}）
| 编号 | 怪物名称 | 阶级与数量 | 等级 | 生命 | 攻击 | 防御 | 击杀奖励 | 招式配置 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
${s05Rows}

## 5.3 五大秘境首领（BOSS）总览与招式机制

| 所属秘境 | 首领名称 | 等级 | 最大生命 | 基础攻击 | 基础防御 | 阶段结构 | 击杀奖励 | 100% 必掉战利品 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
${bossSummaryRows}

${bossDetailBlocks}

## 5.4 首领 12 状态 AI 状态机契约

| 状态名称 | 优先级 | 移动权限 | 伤害权限 | 行为定义 |
| --- | --- | --- | --- | --- |
${aiStateRows}
`;

  const totalGuards =
    S01_V2_EXPECTED_COUNTS.total +
    S02_EXPECTED_COUNTS.total +
    S03_EXPECTED_COUNTS.total +
    S04_EXPECTED_COUNTS.total +
    S05_EXPECTED_COUNTS.total;

  return {
    id: '05-enemies-bosses',
    order: 5,
    slug: 'enemies-and-bosses',
    title: '怪物图鉴与首领机制',
    subtitle: `25 个怪物物种（${totalGuards} 只配置）、奖励改革与 5 大 BOSS 全招式拆解`,
    summary: `覆盖 S01–S05 全部 ${totalGuards} 只普通/精英守卫编制、+150% 金币 / +100% 经验参数与 5 大首领招式阶段表。`,
    tags: ['25物种图鉴', '5大BOSS', 'AI状态机'],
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

  const markdown = `# 第六章：引擎架构、动态画质、资源热替换与 Render 部署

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

## 6.3 前后端架构与 API 端点规范

- **服务端文件**：\`server.ts\`（Express 4，生产环境自带无依赖 Gzip 静态压缩与强缓存策略，SPA History Fallback 支持 \`/design-docs\` 等所有前端路由）。
- **核心运维接口**：
  - \`GET /api/health\`：Render 健康探针与维护状态检查
  - \`GET /api/version\`：客户端版本兼容校验与支持的 10 大探索区域列表
  - \`GET /api/bootstrap\`：启动在线校验与心跳周期配置（20,000ms）
  - \`GET /api/ping\`：轻量级存活心跳

## 6.4 浏览器本地持久化存档（LocalSaveManager）

- **零账号即玩**：所有探索进度、检查点、Lv.1–50 角色经验、已加技能点、金币、装备背包、药水及 S01–S05 怪物/首领永久击杀记录均保存在浏览器 \`localStorage\`。
- **数据完整性保障**：内置备份副本恢复与一键重置存档能力，退出场景或击败关键目标实时落盘。

## 6.5 Render 生产环境一键部署规范（render.yaml）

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
    title: '画质矩阵、技术架构与部署',
    subtitle: '4 档 9 维画质、资产热替换清单、Express 服务接口与 Render 部署指南',
    summary: '汇总 4 档画质参数矩阵、GLB 资源预算表、Express API 接口设计及 Render 解决 ERESOLVE 的标准部署配置。',
    tags: ['四档画质', '资源热替换', 'Render部署'],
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

    if (trimmed.startsWith('# ')) {
      closeList();
      html.push(`<h1>${renderInlineMarkdownToHtml(trimmed.slice(2))}</h1>`);
    } else if (trimmed.startsWith('## ')) {
      closeList();
      html.push(`<h2>${renderInlineMarkdownToHtml(trimmed.slice(3))}</h2>`);
    } else if (trimmed.startsWith('### ')) {
      closeList();
      html.push(`<h3>${renderInlineMarkdownToHtml(trimmed.slice(4))}</h3>`);
    } else if (trimmed.startsWith('- ') || /^\d+\.\s+/.test(trimmed)) {
      if (!inList) {
        html.push('<ul>');
        inList = true;
      }
      const content = trimmed.startsWith('- ')
        ? trimmed.slice(2)
        : trimmed.replace(/^\d+\.\s+/, '');
      html.push(`<li>${renderInlineMarkdownToHtml(content)}</li>`);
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
  const chapters: readonly DesignDocChapter[] = [
    buildOverviewChapter(),
    buildWorldRealmsChapter(),
    buildCombatAndUiChapter(),
    buildRpgItemsChapter(),
    buildEnemiesBossesChapter(),
    buildTechDeployChapter(),
  ];

  const totalSpecies =
    Object.keys(S01_V2_ENEMY_DEFINITIONS).length +
    Object.keys(S02_ENEMY_DEFINITIONS).length +
    Object.keys(S03_ENEMY_DEFINITIONS).length +
    Object.keys(S04_ENEMY_DEFINITIONS).length +
    Object.keys(S05_ENEMY_DEFINITIONS).length;

  const totalPlacedEnemies =
    S01_V2_EXPECTED_COUNTS.total +
    S02_EXPECTED_COUNTS.total +
    S03_EXPECTED_COUNTS.total +
    S04_EXPECTED_COUNTS.total +
    S05_EXPECTED_COUNTS.total;

  const stats: DesignDocSummaryStats = {
    realmCount: DREAMLAND_REALMS.length,
    combatRealmCount: 5,
    maxHeroLevel: HERO_RULES.maxLevel,
    skillCount: HERO_SKILLS.length,
    costumeCount: Object.keys(REGION_COSTUMES).length,
    equipmentCount: EQUIPMENT_CATALOG.length,
    potionCount: POTION_CATALOG.length,
    speciesCount: totalSpecies,
    bossCount: 5,
    placedEnemyCount: totalPlacedEnemies,
    qualityTierCount: QUALITY_ORDER.length,
    modelAssetCount: DEFAULT_ASSET_MANIFEST.models.length,
    audioAssetCount: DEFAULT_ASSET_MANIFEST.audio.length,
  };

  const title = '《幻境之旅》完整游戏设计文档（GDD）';
  const subtitle = '面向策划、美术与工程交付的实时同步权威规格总集';
  const generatedDate = '2026-12-21';

  const toc = chapters
    .map((c) => `- ${String(c.order).padStart(2, '0')}. ${c.title}（${c.subtitle}）`)
    .join('\n');

  const fullMarkdown = `# ${title}

> 版本：v${CLIENT_VERSION} · 数据同步日期：${generatedDate} · 本文档全部数值均直连项目源码单一事实源自动汇编。

## 文档目录

${toc}

---

${chapters.map((c) => c.markdown).join('\n\n---\n\n')}
`;

  const standaloneHtml = buildStandaloneHtmlDocument(title, CLIENT_VERSION, generatedDate, chapters);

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
    enemyCountsByRealm: {
      lake_secret: S01_V2_EXPECTED_COUNTS,
      whisper_meadow: S02_EXPECTED_COUNTS,
      crystal_grove: S03_EXPECTED_COUNTS,
      amber_canyon: S04_EXPECTED_COUNTS,
      frost_mirror: S05_EXPECTED_COUNTS,
    },
    enemyDefinitions: {
      s01: S01_V2_ENEMY_DEFINITIONS,
      s02: S02_ENEMY_DEFINITIONS,
      s03: S03_ENEMY_DEFINITIONS,
      s04: S04_ENEMY_DEFINITIONS,
      s05: S05_ENEMY_DEFINITIONS,
    },
    bosses: [
      ENEMY_DEFINITIONS.deep_lake_croc,
      S02_BOSS_DEFINITION,
      S03_BOSS_DEFINITION,
      S04_BOSS_DEFINITION,
      S05_BOSS_DEFINITION,
    ],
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
