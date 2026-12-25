import type { RealmId } from '../../data/types.ts';
import type { BossTacticalProfile } from './BossMechanicTypes.ts';

/**
 * 全十境首领（S01–S10，含 S10 三阶递进）差异化专属机制与战术简报权威配置表：
 * - 所有预警窗口全周目保持 2.5–3.5 秒充裕反应时间（分身识破窗口 10 秒），兼顾 PC、平板与手机操作；
 * - 安全圈机制统一使用青绿色安全庇护圈（圈外严格真伤秒杀，无视格挡与坚毅）；
 * - 吞噬压制与高空俯冲严格不可打断，但预警期内跑出范围或翻滚即可无伤规避，命中固定扣 30% 最大生命。
 */
export const BOSS_TACTICAL_PROFILES: readonly BossTacticalProfile[] = [
  // ── S01 湖泊秘境 · 深湖巨鳄 ──────────────────────────────────────────────
  {
    profileKey: 'deep_lake_croc',
    realmId: 'lake_secret',
    realmOrder: 1,
    realmName: '湖泊秘境',
    bossId: 'deep_lake_croc',
    bossName: '深湖巨鳄',
    tagline: '警惕巨口不可打断吞噬，侧向疾跑或翻滚拉离正面危险区',
    summaryTip: '深湖巨鳄除普通撕咬与水浪外，会周期性发动不可打断的「深渊巨口吞噬」，切勿尝试用盾击硬断。',
    briefingCards: [
      {
        id: 's01_swallow',
        name: '深渊巨口吞噬',
        kind: 'swallow_capture',
        badgeLabel: '不可打断 · 吞噬',
        warningColorLabel: '橙红双环锁定区',
        tone: 'uninterruptible',
        telegraphSecLabel: '2.6 秒预警',
        uninterruptible: true,
        damageSummary: '命中被吞入鳄腹压制 1.8 秒，固定扣除 30% 最大生命并吐出',
        counterplay: '无法被盾击或突刺打断！看到橙红锁定圈后立即侧跑或翻滚出圈即可无伤躲避。',
      },
    ],
    mechanics: [
      {
        id: 's01_swallow',
        name: '深渊巨口吞噬',
        kind: 'swallow_capture',
        minPhase: 1,
        cooldownSec: 13.5,
        initialDelaySec: 5.0,
        telegraphSec: 2.6,
        radius: 4.8,
        forwardOffset: 2.4,
        uninterruptible: true,
        fixedMaxHpRatio: 0.3,
        captureDurationSec: 1.8,
        exposeStaggerSec: 1.8,
        arenaRadius: 18,
      },
    ],
  },

  // ── S02 天瀑山谷 · 瀑灵水蛟 ──────────────────────────────────────────────
  {
    profileKey: 'waterfall_water_wyrm',
    realmId: 'whisper_meadow',
    realmOrder: 2,
    realmName: '天瀑山谷',
    bossId: 'waterfall_water_wyrm',
    bossName: '瀑灵水蛟',
    tagline: '水蛟潜入潭底连续破水突袭，保持走位躲开三波红色预警圈',
    summaryTip: '潜潭期间水蛟进入地底隐匿无法被攻击，专注躲开连续 3 波红圈，第 3 波破水落地后会露出明显破绽。',
    briefingCards: [
      {
        id: 's02_burrow',
        name: '潜潭破水三连袭',
        kind: 'burrow_eruption',
        badgeLabel: '潜地突袭 · 三连波',
        warningColorLabel: '红色破水预警圈',
        tone: 'danger',
        telegraphSecLabel: '每波 2.5 秒预警',
        uninterruptible: true,
        damageSummary: '每波破水命中造成高额伤害（固定 22% 最大生命）并击退',
        counterplay: '水蛟钻入潭底后切勿停在原地，依次跑出 3 个红圈，第 3 波落地后立即反攻！',
      },
    ],
    mechanics: [
      {
        id: 's02_burrow',
        name: '潜潭破水三连袭',
        kind: 'burrow_eruption',
        minPhase: 1,
        cooldownSec: 15,
        initialDelaySec: 5.3,
        telegraphSec: 2.5,
        radius: 4.2,
        uninterruptible: true,
        fixedMaxHpRatio: 0.22,
        waveCount: 3,
        exposeStaggerSec: 2.4,
        arenaRadius: 19,
      },
    ],
  },

  // ── S03 晶露森林 · 古松守卫 ──────────────────────────────────────────────
  {
    profileKey: 'ancient_treant_guardian',
    realmId: 'crystal_grove',
    realmOrder: 3,
    realmName: '晶露森林',
    bossId: 'ancient_treant_guardian',
    bossName: '古松守卫',
    tagline: '全场地脉剧毒爆发，倒计时内必须跑进青绿色安全庇护圈保命',
    summaryTip: '切勿开启坚毅或举盾硬扛灭世毒爆——圈外为严格真伤秒杀，第一时间寻找青绿光柱进圈！',
    briefingCards: [
      {
        id: 's03_safe_zone',
        name: '晶露圣域 · 剧毒森狱',
        kind: 'safe_zone_kill',
        badgeLabel: '必杀机制 · 进安全圈',
        warningColorLabel: '青绿色庇护圈 + 光柱',
        tone: 'safe',
        telegraphSecLabel: '3.2 秒倒计时',
        uninterruptible: true,
        damageSummary: '倒计时结束时未在青绿圈内将触发严格真伤秒杀（无视格挡与坚毅）',
        counterplay: '看到提示后立即停手，顺着青绿色发光庇护圈与光柱跑入圈内即可完全无伤！',
      },
    ],
    mechanics: [
      {
        id: 's03_safe_zone',
        name: '晶露圣域 · 剧毒森狱',
        kind: 'safe_zone_kill',
        minPhase: 1,
        cooldownSec: 16.5,
        initialDelaySec: 5.5,
        telegraphSec: 3.2,
        radius: 4.0,
        uninterruptible: true,
        trueInstantKill: true,
        exposeStaggerSec: 2.0,
        arenaRadius: 18,
      },
    ],
  },

  // ── S04 琥珀风谷 · 琥珀岩龙 ──────────────────────────────────────────────
  {
    profileKey: 'amber_rock_drake',
    realmId: 'amber_canyon',
    realmOrder: 4,
    realmName: '琥珀风谷',
    bossId: 'amber_rock_drake',
    bossName: '琥珀岩龙',
    tagline: '展翼直飞 14 米高空盘旋，不可打断高速俯冲砸地需提前撤离锁定圈',
    summaryTip: '岩龙腾空期间脱离近战攻击范围，紧盯地面橙红俯冲锁定大圈，在落点锁死后翻滚/疾跑撤出。',
    briefingCards: [
      {
        id: 's04_sky_dive',
        name: '苍穹翱翔 · 坠星俯冲',
        kind: 'sky_dive',
        badgeLabel: '不可打断 · 高空俯冲',
        warningColorLabel: '橙红双环俯冲大圈',
        tone: 'uninterruptible',
        telegraphSecLabel: '2.8 秒预警',
        uninterruptible: true,
        damageSummary: '不可打断，命中固定扣除 30% 最大生命并掀起碎石冲击',
        counterplay: '岩龙飞上高空时注意脚下俯冲圈，最后 1 秒落点固定，迅速跑出或翻滚出圈可完全躲开。',
      },
    ],
    mechanics: [
      {
        id: 's04_sky_dive',
        name: '苍穹翱翔 · 坠星俯冲',
        kind: 'sky_dive',
        minPhase: 1,
        cooldownSec: 14.5,
        initialDelaySec: 5.2,
        telegraphSec: 2.8,
        radius: 5.2,
        uninterruptible: true,
        fixedMaxHpRatio: 0.3,
        flightAltitudeY: 14,
        exposeStaggerSec: 2.2,
        arenaRadius: 20,
      },
    ],
  },

  // ── S05 冰雪王国 · 冰川巨灵王 ────────────────────────────────────────────
  {
    profileKey: 'glacier_yeti_lord',
    realmId: 'frost_mirror',
    realmOrder: 5,
    realmName: '冰雪王国',
    bossId: 'glacier_yeti_lord',
    bossName: '冰川巨灵王',
    tagline: '雪崩冰岩红圈与极寒暴雪安全圈交替压迫，先躲红圈再抢青绿暖焰圈',
    summaryTip: '冰雪巨灵王结合了「躲红圈」与「进青绿安全圈」双机制：红圈务必远离，青绿暖焰圈务必跑进！',
    briefingCards: [
      {
        id: 's05_avalanche_safe',
        name: '极寒暴雪 · 暖焰庇护',
        kind: 'safe_zone_kill',
        badgeLabel: '必杀机制 · 进安全圈',
        warningColorLabel: '青绿色暖焰圈 + 红圈冰岩',
        tone: 'safe',
        telegraphSecLabel: '3.2 秒倒计时',
        uninterruptible: true,
        damageSummary: '伴随冰岩红圈干扰，暴雪引爆时未在青绿圈内将严格真伤秒杀（无视坚毅格挡）',
        counterplay: '绕开路上的红色落冰圈，全力奔进场地亮起的青绿色暖焰安全圈！',
      },
    ],
    mechanics: [
      {
        id: 's05_avalanche_safe',
        name: '极寒暴雪 · 暖焰庇护',
        kind: 'safe_zone_kill',
        minPhase: 1,
        cooldownSec: 16,
        initialDelaySec: 5.5,
        telegraphSec: 3.2,
        radius: 4.0,
        uninterruptible: true,
        trueInstantKill: true,
        preludeHazardCount: 2,
        preludeHazardRadius: 3.2,
        exposeStaggerSec: 2.2,
        arenaRadius: 20,
      },
    ],
  },

  // ── S06 冰冠堡垒 · 永冬巫王 ──────────────────────────────────────────────
  {
    profileKey: 'everwinter_monarch',
    realmId: 'moonlit_marsh',
    realmOrder: 6,
    realmName: '冰冠堡垒',
    bossId: 'everwinter_monarch',
    bossName: '永冬巫王',
    tagline: '寒冰陷阱封路叠加绝对零度清场，迅速脱离脚下红圈并斜穿进青绿结界',
    summaryTip: '巫王蓄力绝对零度时会在你脚下放置红圈陷阱，切勿直线愣站，斜向翻滚直奔青绿色王座结界圈！',
    briefingCards: [
      {
        id: 's06_zero_sanctuary',
        name: '绝对零度裁决 · 王座结界',
        kind: 'safe_zone_kill',
        badgeLabel: '必杀机制 · 双择走位',
        warningColorLabel: '青绿结界圈（进） / 红冰圈（避）',
        tone: 'safe',
        telegraphSecLabel: '3.0 秒倒计时',
        uninterruptible: true,
        damageSummary: '引爆时圈外无视格挡与坚毅直接秒杀；沿途红色冰爆圈命中扣 18% 最大生命',
        counterplay: '立刻离开脚下红色冰爆点，向青绿色王座结界光柱方向疾跑或翻滚入圈！',
      },
    ],
    mechanics: [
      {
        id: 's06_zero_sanctuary',
        name: '绝对零度裁决 · 王座结界',
        kind: 'safe_zone_kill',
        minPhase: 1,
        cooldownSec: 16,
        initialDelaySec: 5.3,
        telegraphSec: 3.0,
        radius: 3.9,
        uninterruptible: true,
        trueInstantKill: true,
        preludeHazardCount: 2,
        preludeHazardRadius: 3.1,
        exposeStaggerSec: 2.2,
        arenaRadius: 22,
      },
    ],
  },

  // ── S07 珊瑚海岸 · 沧澜幻影 · 渊海镜像 ───────────────────────────────────
  {
    profileKey: 'abyssal_mirror_hero',
    realmId: 'coral_coast',
    realmOrder: 7,
    realmName: '珊瑚海岸',
    bossId: 'abyssal_mirror_hero',
    bossName: '沧澜幻影 · 渊海镜像',
    tagline: '真假四象分身同台现身，假身无攻击且承伤极高，必须 10 秒内识破并击破真身',
    summaryTip: '镜像分裂为 1 真身 + 3 假身：假身毫无攻击力、受 300% 伤害一两刀即碎，真身脚下带金红蓄力纹环！',
    briefingCards: [
      {
        id: 's07_mirage_clones',
        name: '渊海四象分身术',
        kind: 'mirage_clones',
        badgeLabel: '真假分身 · 快速识破',
        warningColorLabel: '真身脚下金红蓄力纹环',
        tone: 'clone',
        telegraphSecLabel: '10 秒识破窗口',
        uninterruptible: false,
        damageSummary: '超时未击破真身将引爆全屏镜像冲击（固定扣 30% 最大生命）；识破成功则真身眩晕 4 秒',
        counterplay: '分身无攻击力且承伤高达 300%（极易斩碎），快速观察金红光环或出刀试探找出真身并集火破盾！',
      },
    ],
    mechanics: [
      {
        id: 's07_mirage_clones',
        name: '渊海四象分身术',
        kind: 'mirage_clones',
        minPhase: 1,
        cooldownSec: 18.5,
        initialDelaySec: 5.3,
        telegraphSec: 10.0,
        radius: 3.2,
        uninterruptible: false,
        fixedMaxHpRatio: 0.3,
        cloneCount: 3,
        trueBodyBreakHpRatio: 0.08,
        exposeStaggerSec: 3.0,
        arenaRadius: 19,
      },
    ],
  },

  // ── S08 星辉遗迹 · 噬星沙海巨兽 ──────────────────────────────────────────
  {
    profileKey: 'stellar_sand_behemoth',
    realmId: 'starlight_ruins',
    realmOrder: 8,
    realmName: '星辉遗迹',
    bossId: 'stellar_sand_behemoth',
    bossName: '噬星沙海巨兽',
    tagline: '整躯潜入黄沙地底连环破沙，现身后伺机发动不可打断噬星吞噬',
    summaryTip: '沙海巨兽交替使用「潜沙三连钻出」与「不可打断噬星吞噬」：钻地时连续躲红圈，近身时防备吞噬锁定！',
    briefingCards: [
      {
        id: 's08_burrow',
        name: '流沙潜地 · 三连破沙',
        kind: 'burrow_eruption',
        badgeLabel: '钻地隐匿 · 三连波',
        warningColorLabel: '红色破沙预警圈',
        tone: 'danger',
        telegraphSecLabel: '每波 2.5 秒预警',
        uninterruptible: true,
        damageSummary: '潜沙期间无法选中，每波破沙命中固定扣除 22% 最大生命',
        counterplay: '紧盯地面依次出现的红色破沙圈，持续侧跑或翻滚躲开 3 波突袭。',
      },
      {
        id: 's08_swallow',
        name: '噬星巨口吞沙',
        kind: 'swallow_capture',
        badgeLabel: '不可打断 · 吞噬',
        warningColorLabel: '橙红双环锁定区',
        tone: 'uninterruptible',
        telegraphSecLabel: '2.6 秒预警',
        uninterruptible: true,
        damageSummary: '不可打断，命中被吞入腹中压制 1.8 秒并固定扣除 30% 最大生命',
        counterplay: '切勿硬扛或试图打断，预警期内跑出/翻滚出橙红锁定区即可无伤化解。',
      },
    ],
    mechanics: [
      {
        id: 's08_burrow',
        name: '流沙潜地 · 三连破沙',
        kind: 'burrow_eruption',
        minPhase: 1,
        cooldownSec: 16.5,
        initialDelaySec: 5.0,
        telegraphSec: 2.5,
        radius: 4.5,
        uninterruptible: true,
        fixedMaxHpRatio: 0.22,
        waveCount: 3,
        exposeStaggerSec: 1.9,
        arenaRadius: 20,
      },
      {
        id: 's08_swallow',
        name: '噬星巨口吞沙',
        kind: 'swallow_capture',
        minPhase: 1,
        cooldownSec: 15,
        initialDelaySec: 11.5,
        telegraphSec: 2.6,
        radius: 5.0,
        forwardOffset: 2.6,
        uninterruptible: true,
        fixedMaxHpRatio: 0.3,
        captureDurationSec: 1.8,
        exposeStaggerSec: 1.9,
        arenaRadius: 20,
      },
    ],
  },

  // ── S09 天穹圣域 · 苍穹雷翼神兽 ──────────────────────────────────────────
  {
    profileKey: 'celestial_thunder_qilin',
    realmId: 'sky_realm',
    realmOrder: 9,
    realmName: '天穹圣域',
    bossId: 'celestial_thunder_qilin',
    bossName: '苍穹雷翼神兽',
    tagline: '直冲 16 米云端降下交错落雷阵，随后不可打断雷翼高速俯冲贯穿地面',
    summaryTip: '神兽腾空时会先在周围降下多道红色落雷圈，并锁定主角俯冲，走位穿梭落雷间隙同时准备翻滚出俯冲圈！',
    briefingCards: [
      {
        id: 's09_thunder_dive',
        name: '九天腾空 · 雷云落阵俯冲',
        kind: 'sky_dive',
        badgeLabel: '不可打断 · 高空雷俯冲',
        warningColorLabel: '橙红俯冲大圈 + 落雷红圈',
        tone: 'uninterruptible',
        telegraphSecLabel: '2.8 秒预警',
        uninterruptible: true,
        damageSummary: '俯冲不可打断，命中固定扣除 30% 最大生命；外围落雷命中扣 18% 最大生命',
        counterplay: '先穿过落雷空隙，见俯冲大圈锁定立刻翻滚撤出范围，落地后有 3 秒喘息窗口供猛攻！',
      },
    ],
    mechanics: [
      {
        id: 's09_thunder_dive',
        name: '九天腾空 · 雷云落阵俯冲',
        kind: 'sky_dive',
        minPhase: 1,
        cooldownSec: 14.5,
        initialDelaySec: 5.0,
        telegraphSec: 2.8,
        radius: 5.4,
        uninterruptible: true,
        fixedMaxHpRatio: 0.3,
        flightAltitudeY: 16,
        preludeHazardCount: 3,
        preludeHazardRadius: 3.1,
        exposeStaggerSec: 2.4,
        arenaRadius: 20,
      },
    ],
  },

  // ── S10 天空神殿 · 星穹神殿圣主（一阶：初现）─────────────────────────────
  {
    profileKey: 'sky_temple_sovereign_stage_1',
    realmId: 'cloud_terrace',
    realmOrder: 10,
    realmName: '天空神殿 · 第一平台',
    bossId: 'sky_temple_sovereign_stage_1',
    bossName: '星穹神殿圣主 · 初现（一阶）',
    stageLabel: '一阶',
    tagline: '圣主初现施展星穹分身试炼，快速识破无攻高承伤假身并击破真身',
    summaryTip: '一阶圣主会召唤 2 个星穹幻影分身，假身无攻击力且受到 300% 伤害，迅速辨识真身打破蓄力！',
    briefingCards: [
      {
        id: 's10_st1_clones',
        name: '星穹幻影分身',
        kind: 'mirage_clones',
        badgeLabel: '真假分身 · 快速识破',
        warningColorLabel: '真身脚下金红星轨纹环',
        tone: 'clone',
        telegraphSecLabel: '10 秒识破窗口',
        uninterruptible: false,
        damageSummary: '超时未破真身护盾将遭受 30% 最大生命星穹震荡；识破成功令圣主硬直 4 秒',
        counterplay: '假身零攻击且极脆（300% 承伤），边挥砍清理边盯紧带金红星环的真身集火！',
      },
    ],
    mechanics: [
      {
        id: 's10_st1_clones',
        name: '星穹幻影分身',
        kind: 'mirage_clones',
        minPhase: 1,
        cooldownSec: 17.5,
        initialDelaySec: 5.0,
        telegraphSec: 10.0,
        radius: 3.2,
        uninterruptible: false,
        fixedMaxHpRatio: 0.3,
        cloneCount: 2,
        trueBodyBreakHpRatio: 0.08,
        exposeStaggerSec: 3.0,
        arenaRadius: 20,
      },
    ],
  },

  // ── S10 天空神殿 · 星穹神殿圣主（二阶：凌霄）─────────────────────────────
  {
    profileKey: 'sky_temple_sovereign_stage_2',
    realmId: 'cloud_terrace',
    realmOrder: 10,
    realmName: '天空神殿 · 第二平台',
    bossId: 'sky_temple_sovereign_stage_2',
    bossName: '星穹神殿圣主 · 凌霄（二阶）',
    stageLabel: '二阶',
    tagline: '圣主升空 15 米降下星陨阵并高速俯冲，不可打断需精准走位闪避',
    summaryTip: '二阶圣主擅长高空制压：升空后先躲开外围星陨红圈，再在俯冲落点锁死瞬间翻滚出橙红大圈！',
    briefingCards: [
      {
        id: 's10_st2_dive',
        name: '凌霄星轨俯冲',
        kind: 'sky_dive',
        badgeLabel: '不可打断 · 高空俯冲',
        warningColorLabel: '橙红双环俯冲大圈 + 星陨红圈',
        tone: 'uninterruptible',
        telegraphSecLabel: '2.8 秒预警',
        uninterruptible: true,
        damageSummary: '不可打断，命中固定扣除 30% 最大生命',
        counterplay: '远离星陨红圈，见脚下橙红俯冲圈锁定后立刻翻滚/疾跑撤离外沿即可无伤。',
      },
    ],
    mechanics: [
      {
        id: 's10_st2_dive',
        name: '凌霄星轨俯冲',
        kind: 'sky_dive',
        minPhase: 1,
        cooldownSec: 14.5,
        initialDelaySec: 5.0,
        telegraphSec: 2.8,
        radius: 5.4,
        uninterruptible: true,
        fixedMaxHpRatio: 0.3,
        flightAltitudeY: 15,
        preludeHazardCount: 3,
        preludeHazardRadius: 3.1,
        exposeStaggerSec: 2.2,
        arenaRadius: 21,
      },
    ],
  },

  // ── S10 天空神殿 · 星穹神殿圣主（三阶：终极裁决）─────────────────────────
  {
    profileKey: 'sky_temple_sovereign_stage_3',
    realmId: 'cloud_terrace',
    realmOrder: 10,
    realmName: '天空神殿 · 终极圣坛',
    bossId: 'sky_temple_sovereign_stage_3',
    bossName: '星穹神殿圣主 · 终极裁决（三阶）',
    stageLabel: '三阶终战',
    tagline: '终极试炼融合「创世安全圈防秒杀」与「不可打断星穹俯冲」，考验全面走位功底',
    summaryTip: '终极圣主交替施放灭世安全圈与高空星穹俯冲：青绿庇护圈必进保命，橙红俯冲大圈必出闪避！',
    briefingCards: [
      {
        id: 's10_st3_safe_zone',
        name: '创世星穹大裁决',
        kind: 'safe_zone_kill',
        badgeLabel: '必杀机制 · 进安全圈',
        warningColorLabel: '青绿色星穹庇护圈 + 光柱',
        tone: 'safe',
        telegraphSecLabel: '3.2 秒倒计时',
        uninterruptible: true,
        damageSummary: '倒计时归零时圈外严格真伤秒杀（无视格挡与坚毅），圈内完全无伤',
        counterplay: '听到钟鸣预警立刻停手，绕开星陨干扰跑进唯一青绿色星穹庇护圈！',
      },
      {
        id: 's10_st3_dive',
        name: '终极星芒高空俯冲',
        kind: 'sky_dive',
        badgeLabel: '不可打断 · 高空俯冲',
        warningColorLabel: '橙红双环俯冲大圈',
        tone: 'uninterruptible',
        telegraphSecLabel: '2.8 秒预警',
        uninterruptible: true,
        damageSummary: '不可打断，命中固定扣除 30% 最大生命',
        counterplay: '预警期内疾跑或翻滚出橙红俯冲锁定圈，落地后把握 3 秒喘息窗口全力输出！',
      },
    ],
    mechanics: [
      {
        id: 's10_st3_safe_zone',
        name: '创世星穹大裁决',
        kind: 'safe_zone_kill',
        minPhase: 1,
        cooldownSec: 18.5,
        initialDelaySec: 5.5,
        telegraphSec: 3.2,
        radius: 4.1,
        uninterruptible: true,
        trueInstantKill: true,
        preludeHazardCount: 2,
        preludeHazardRadius: 3.2,
        exposeStaggerSec: 2.2,
        arenaRadius: 24,
      },
      {
        id: 's10_st3_dive',
        name: '终极星芒高空俯冲',
        kind: 'sky_dive',
        minPhase: 1,
        cooldownSec: 16,
        initialDelaySec: 12.5,
        telegraphSec: 2.8,
        radius: 5.5,
        uninterruptible: true,
        fixedMaxHpRatio: 0.3,
        flightAltitudeY: 16,
        preludeHazardCount: 3,
        preludeHazardRadius: 3.1,
        exposeStaggerSec: 2.4,
        arenaRadius: 24,
      },
    ],
  },
];

const PROFILE_BY_KEY: ReadonlyMap<string, BossTacticalProfile> = new Map(
  BOSS_TACTICAL_PROFILES.map((p) => [p.profileKey, p]),
);

const PROFILE_BY_REALM: ReadonlyMap<RealmId, BossTacticalProfile> = new Map(
  BOSS_TACTICAL_PROFILES.filter((p) => !p.stageLabel || p.profileKey === 'sky_temple_sovereign_stage_1').map((p) => [
    p.realmId,
    p,
  ]),
);

export function getBossTacticalProfileByKey(profileKey: string): BossTacticalProfile | null {
  return PROFILE_BY_KEY.get(profileKey) ?? null;
}

export function resolveBossTacticalProfile(
  bossId: string | null | undefined,
  realmId?: RealmId | null,
  skyTempleStage?: 1 | 2 | 3 | null,
): BossTacticalProfile | null {
  if (skyTempleStage === 1 || bossId === 'sky_temple_sovereign_stage_1') {
    return PROFILE_BY_KEY.get('sky_temple_sovereign_stage_1') ?? null;
  }
  if (skyTempleStage === 2 || bossId === 'sky_temple_sovereign_stage_2') {
    return PROFILE_BY_KEY.get('sky_temple_sovereign_stage_2') ?? null;
  }
  if (
    skyTempleStage === 3 ||
    bossId === 'sky_temple_sovereign_stage_3' ||
    bossId === 'sky_temple_sovereign'
  ) {
    return PROFILE_BY_KEY.get('sky_temple_sovereign_stage_3') ?? null;
  }
  if (bossId && PROFILE_BY_KEY.has(bossId)) {
    return PROFILE_BY_KEY.get(bossId) ?? null;
  }
  if (realmId && PROFILE_BY_REALM.has(realmId)) {
    return PROFILE_BY_REALM.get(realmId) ?? null;
  }
  return null;
}
