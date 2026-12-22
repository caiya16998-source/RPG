export type RealmId =
  | 'lake_secret'
  | 'whisper_meadow'
  | 'crystal_grove'
  | 'amber_canyon'
  | 'frost_mirror'
  | 'moonlit_marsh'
  | 'coral_coast'
  | 'starlight_ruins'
  | 'cloud_terrace'
  | 'sky_realm';

export type EquipmentSlot =
  | 'weapon'
  | 'shield'
  | 'helmet'
  | 'armor'
  | 'boots'
  | 'accessory';

export type EquipmentQuality =
  | 'common'
  | 'uncommon'
  | 'rare'
  | 'epic'
  | 'legendary';

export type PotionEffectType = 'heal' | 'attack_boost' | 'defense_boost';

export type QualityTier = 'low' | 'medium' | 'high' | 'ultra';

export type DeviceProfile = 'pc' | 'mobile';

export interface Vec3Tuple {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

export interface HeroStats {
  maxHp: number;
  attack: number;
  defense: number;
  critRate: number; // 0.0 ~ 1.0
}

export interface RealmVisualTheme {
  skyTop: string;
  skyBottom: string;
  fogColor: string;
  accentColor: string;
  waterColor: string;
  sunColor: string;
  groundTint: string;
}

export interface RealmConfig {
  id: RealmId;
  order: number;
  name: string;
  subtitle: string;
  description: string;
  implemented: boolean;
  isFinalRealm: boolean;
  recommendedLevel: [number, number];
  difficultyMultiplier: number;
  mapPosition: { x: number; y: number }; // percentage 0-100 on World Map
  connectedTo: RealmId[];
  unlockRequirementRealmId: RealmId | null;
  costumeId: string;
  bgmAssetKey: string;
  bossBgmAssetKey: string;
  normalEnemyId: string;
  bossEnemyId: string;
  rosterVersion?: 'legacy_v1' | 's01_v2';
  enemySpeciesIds?: readonly string[];
  theme: RealmVisualTheme;
}

export interface RegionCostumeConfig {
  id: string;
  realmId: RealmId;
  name: string;
  tunicColor: string;
  capeColor: string;
  trimColor: string;
  bootsColor: string;
  hatAccentColor: string;
  glbAssetKey: string;
}

export interface SkillDefinition {
  id: string;
  name: string;
  description: string;
  kind: 'sword_skill' | 'buff_skill' | 'crit_finisher';
  unlockLevel: number;
  maxRank: number;
  cooldownSec: number;
  cooldownReductionPerRankSec?: number;
  baseDamageMultiplier: number;
  damageMultiplierPerRank: number;
  baseStunSec?: number;
  stunSecPerRank?: number;
  buffKind?: 'damage_reduction' | 'double_damage';
  buffValue?: number;
  buffValuePerRank?: number;
  buffDurationSec?: number;
  buffDurationPerRankSec?: number;
  range: number;
  arcDegrees: number;
  requiresFullCritGauge: boolean;
}

export interface EquipmentItemDefinition {
  id: string;
  name: string;
  slot: EquipmentSlot;
  quality: EquipmentQuality;
  realmId: RealmId;
  requiredLevel: number;
  buyPrice: number;
  sellPrice: number;
  stats: Partial<HeroStats>;
  description: string;
}

export interface PotionItemDefinition {
  id: string;
  name: string;
  effect: PotionEffectType;
  value: number; // HP restore or flat/ratio buff value
  durationSec: number; // 0 for instant heal
  buyPrice: number;
  sellPrice: number;
  maxStack: number;
  description: string;
}

export interface DropTableEntry {
  itemId: string;
  chance: number; // 0.0 ~ 1.0
}

export interface TelegraphedAttackConfig {
  id: string;
  name: string;
  telegraphSec: number;
  activeSec: number;
  recoverySec: number;
  damageMultiplier: number;
  shape: 'cone' | 'circle' | 'line';
  radius: number;
  arcDegrees?: number;
  minPhase: number;
  counterplay: ('reposition' | 'dodge' | 'block')[];
}

export type EnemyTier = 'normal' | 'elite' | 'boss';

export type EnemyBehaviorType =
  | 'melee_rush'
  | 'melee_heavy'
  | 'melee_agile'
  | 'elite_slam'
  | 'elite_ranged';

export interface EnemyDefinition {
  id: string;
  name: string;
  kind: EnemyTier;
  species: string;
  realmId: RealmId;
  assetKey: string;
  level: number;
  maxHp: number;
  attack: number;
  defense: number;
  moveSpeed: number;
  detectRange: number;
  leashRange: number;
  attackRange: number;
  xpReward: number;
  goldReward: number;
  permanentDeath: boolean;
  resetOnPlayerDeath: boolean;
  rewardOnceOnly: boolean;
  /** 可选物种编码（如 S01-MON-001） */
  code?: string;
  /** 可选显式阶位（未提供时与 kind 等价） */
  tier?: EnemyTier;
  /** 可选物理碰撞半径与受击体尺寸（米） */
  bodyRadius?: number;
  hitRadius?: number;
  hitHeight?: number;
  /** 可选正常待机离地悬浮偏移（米） */
  hoverOffsetY?: number;
  /** 可选行为模式标签 */
  behaviorType?: EnemyBehaviorType;
  /** 可选未来正式 GLB 目标路径（仅预留，不代表文件已存在或已加载） */
  plannedGlbPath?: string;
  /** 可选程序化占位模型标识 */
  proceduralModelKey?: string;
  phaseThresholds?: number[]; // e.g. [0.55] triggers phase 2 at 55% HP
  attacks: TelegraphedAttackConfig[];
  drops: DropTableEntry[];
}

export interface QualityPreset {
  tier: QualityTier;
  label: string;
  modelDetail: 'low' | 'medium' | 'high';
  textureResolution: 256 | 512 | 1024 | 2048;
  textureAnisotropy: 1 | 2 | 4 | 8;
  foliageDensity: number; // 0.35 ~ 1.0
  waterQuality: 'simple' | 'standard' | 'reflective';
  maxLights: number;
  shadowMapSize: 0 | 512 | 1024 | 2048;
  maxParticles: number;
  postProcessing: boolean;
  renderScale: number; // 0.7 ~ 1.0
  maxDpr: number;
}

export interface ModelAssetManifestEntry {
  key: string;
  scope: 'global' | RealmId;
  category: 'hero' | 'enemy' | 'boss' | 'prop' | 'environment';
  glbUrl: string;
  externalEnabled: boolean;
  proceduralFallbackKey: string;
  scale: number;
  maxTrianglesBudget: number;
  maxTextureSizeBudget: number;
}

export interface AudioAssetManifestEntry {
  key: string;
  scope: 'global' | RealmId;
  category: 'bgm' | 'boss_bgm' | 'sfx';
  url: string;
  externalEnabled: boolean;
  proceduralSynthKey: string;
  loop: boolean;
}

export interface AssetManifest {
  manifestVersion: string;
  models: ModelAssetManifestEntry[];
  audio: AudioAssetManifestEntry[];
}
