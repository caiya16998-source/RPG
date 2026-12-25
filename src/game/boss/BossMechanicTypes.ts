import type { RealmId } from '../../data/types.ts';

/**
 * 首领专属特色机制五大原语：
 * - safe_zone_kill: 青绿安全庇护圈（倒计时内未入圈触发严格真伤秒杀，无视格挡与坚毅）
 * - swallow_capture: 不可打断吞噬压制（预警期可跑出/翻滚躲避，命中吞入腹中压制 1.8s 并固定扣 30% 最大生命）
 * - sky_dive: 高空腾飞俯冲（不可打断，升空 14–16m 投射锁定圈，预警期可跑出/翻滚躲避，命中固定扣 30% 最大生命）
 * - burrow_eruption: 钻地/潜潭隐匿连袭（首领钻入地下不可选中，地面依次出现多波红色预警圈破土突袭）
 * - mirage_clones: 真假分身识破（召唤无攻击力、300% 承伤分身，需在倒计时内快速辨识并击破真身护盾）
 */
export type BossSignatureMechanicKind =
  | 'safe_zone_kill'
  | 'swallow_capture'
  | 'sky_dive'
  | 'burrow_eruption'
  | 'mirage_clones';

export type BossMechanicAlertTone = 'safe' | 'danger' | 'uninterruptible' | 'clone';

export interface BossBriefingSkillCard {
  readonly id: string;
  readonly name: string;
  readonly kind: BossSignatureMechanicKind;
  readonly badgeLabel: string;
  readonly warningColorLabel: string;
  readonly tone: BossMechanicAlertTone;
  readonly telegraphSecLabel: string;
  readonly uninterruptible: boolean;
  readonly damageSummary: string;
  readonly counterplay: string;
}

export interface BossSignatureMechanicSpec {
  readonly id: string;
  readonly name: string;
  readonly kind: BossSignatureMechanicKind;
  /** 最早触发阶段（1=全程可触发，2=二阶段起，3=三阶段起） */
  readonly minPhase: 1 | 2 | 3;
  /** 触发权重 / 轮换顺序 */
  readonly cooldownSec: number;
  /** 首次进战后的初始冷却（秒），保证玩家一开战很快就能体验特色机制 */
  readonly initialDelaySec: number;
  /** 预警/反应窗口时长（全周目固定 2.5–3.5s；分身为 10s 识破窗口） */
  readonly telegraphSec: number;
  /** 核心判定半径（米）：安全圈半径 / 吞噬危险区半径 / 俯冲冲击半径 / 单波破土半径 */
  readonly radius: number;
  /** 吞噬扇形或前扑前移偏移（米） */
  readonly forwardOffset?: number;
  /** 是否不可被打断（免疫盾击与碧波突刺控制） */
  readonly uninterruptible: boolean;
  /** 命中扣血占最大生命固定比例（如 0.30 = 30%） */
  readonly fixedMaxHpRatio?: number;
  /** 圈外是否触发严格真伤秒杀（无视格挡与坚毅） */
  readonly trueInstantKill?: boolean;
  /** 吞噬压制时长（秒） */
  readonly captureDurationSec?: number;
  /** 高空俯冲爬升高度（米） */
  readonly flightAltitudeY?: number;
  /** 钻地连袭波数或伴随前导落雷/冰岩红圈波数 */
  readonly waveCount?: number;
  /** 前导落雷/落石红圈数量（用于 S05/S06/S09/S10 组合机制） */
  readonly preludeHazardCount?: number;
  /** 前导红圈半径（米） */
  readonly preludeHazardRadius?: number;
  /** 分身数量（S07=3, S10-1=2） */
  readonly cloneCount?: number;
  /** 识破真身需对真身造成的累计伤害占真身最大生命比例 */
  readonly trueBodyBreakHpRatio?: number;
  /** 成功破解/躲避后首领露出的破绽硬直时长（秒） */
  readonly exposeStaggerSec?: number;
  /** 场地允许生成安全圈/分身的最大半径（米） */
  readonly arenaRadius: number;
}

export interface BossTacticalProfile {
  readonly profileKey: string;
  readonly realmId: RealmId;
  readonly realmOrder: number;
  readonly realmName: string;
  readonly bossId: string;
  readonly bossName: string;
  readonly stageLabel?: string;
  readonly tagline: string;
  readonly summaryTip: string;
  readonly briefingCards: readonly BossBriefingSkillCard[];
  readonly mechanics: readonly BossSignatureMechanicSpec[];
}

export interface ActiveBossMechanicSnapshot {
  readonly active: boolean;
  readonly profileKey: string;
  readonly mechanicId: string;
  readonly mechanicKind: BossSignatureMechanicKind;
  readonly title: string;
  readonly instruction: string;
  readonly tone: BossMechanicAlertTone;
  readonly uninterruptible: boolean;
  readonly remainingSec: number;
  readonly totalSec: number;
  readonly progress: number;
  /** 安全圈机制下实时反馈玩家是否已在青绿安全圈内 */
  readonly heroInsideSafeZone: boolean;
  /** 安全圈距离（米，用于玩家方向/距离感知） */
  readonly safeZoneDistanceMeters: number | null;
  /** 钻地/落石多波进度（如第 2 / 3 波） */
  readonly currentWave: number;
  readonly totalWaves: number;
  /** 分身机制下剩余假身数与真身破盾进度 0..1 */
  readonly clonesRemaining: number;
  readonly trueShieldRemainingRatio: number;
  /** 主角是否正处于吞噬压制演出中 */
  readonly heroSwallowed: boolean;
}

export interface BossMechanicVisualOverride {
  /** 是否暂停首领本帧常规近战 AI（防止常规招式与特色机制叠加冲突） */
  readonly suspendRegularBossAi: boolean;
  /** 首领当前是否免疫常规攻击选中（如钻地潜行、15 米高空盘旋） */
  readonly untargetable: boolean;
  /** 首领模型垂直海拔偏移（米：正值=高空腾飞，负值=钻入地下） */
  readonly altitudeOffsetY: number;
  /** 首领模型俯冲/吞噬前倾俯仰角附加量（弧度） */
  readonly pitchOffsetRad: number;
  /** 首领模型局部缩放脉冲（吞噬蓄力/咀嚼张合表现） */
  readonly scaleMultiplier: number;
  /** 首领是否完全隐入地底 */
  readonly hiddenUnderground: boolean;
  /** 主角是否被吞入首领腹中（隐藏主角模型、锁定移动与战斗输入） */
  readonly heroCaptured: boolean;
  /** 若本帧刚结束吞噬压制，提供安全吐出目标世界坐标 */
  readonly ejectHeroTo: { x: number; y: number; z: number } | null;
}
