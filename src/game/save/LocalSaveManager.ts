import type { RealmId } from '../../data/types.ts';
import {
  DEFAULT_AUDIO_VOLUME_SETTINGS,
  normalizeAudioVolumeSettings,
  type AudioVolumeSettings,
} from '../../engine/audio/AudioBusSystem.ts';
import type { HeroProfileSaveData } from '../rpg/HeroProfileTypes.ts';

export const SAVE_STORAGE_KEY = 'dreamland_journey_save_v1';
export const SAVE_V1_PRE_V2_BACKUP_KEY = 'dreamland_journey_save_v1_pre_v2_backup';
export const SAVE_V2_PRE_V3_BACKUP_KEY = 'dreamland_journey_save_v1_pre_v3_backup';
export const SAVE_SCHEMA_VERSION = 3;
/** BOSS 击败后重置冷却时长：固定 5 分钟（300,000 毫秒），按真实时间跨场景/重进持久计时 */
export const BOSS_RESPAWN_DURATION_MS = 5 * 60 * 1000;

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface DreamlandSaveData {
  schemaVersion: number;
  updatedAt: number;
  /** 各区域旧版普通怪实例唯一 ID 列表（原样保留兼容 legacy_v1，不折算为新版名册） */
  defeatedEnemiesByRealm: Record<string, string[]>;
  /** 各区域已永久击败的正式 BOSS 唯一 ID 列表（用于传送门永久解锁与首杀进度继承） */
  defeatedBossesByRealm: Record<string, string[]>;
  /** 各区域 BOSS 下次重置复活的真实时间戳（ms）；到期后 BOSS 刷新可重复击杀获取宝箱与金币 */
  bossRespawnAtByRealm: Record<string, number>;
  /** 各区域旧版普通怪全清标志（原样保留兼容 legacy_v1） */
  realmClearedNormalEnemies: Record<string, boolean>;
  /** V2 独立命名空间：各权威名册已击败实例唯一 ID 列表（如 lake_secret:s01_v2） */
  rosterDefeatedByRealm: Record<string, string[]>;
  /** V2 独立命名空间：各权威名册全清标志 */
  rosterClearedByRealm: Record<string, boolean>;
  /** V3 跨场景角色成长、技能、金币、背包与 6 槽装备永久档案 */
  rpgProfile?: HeroProfileSaveData;
  /** 保留既有或未来扩展字段，确保版本升级绝不抹除旧存档 */
  extra: Record<string, unknown>;
}

const KNOWN_TOP_LEVEL_KEYS = new Set([
  'schemaVersion',
  'updatedAt',
  'defeatedEnemiesByRealm',
  'defeatedBossesByRealm',
  'bossRespawnAtByRealm',
  'realmClearedNormalEnemies',
  'rosterDefeatedByRealm',
  'rosterClearedByRealm',
  'rpgProfile',
  'extra',
]);

class MemoryStorageFallback implements StorageLike {
  private readonly store = new Map<string, string>();
  getItem(key: string): string | null {
    return this.store.get(key) ?? null;
  }
  setItem(key: string, value: string): void {
    this.store.set(key, value);
  }
  removeItem(key: string): void {
    this.store.delete(key);
  }
}

function resolveDefaultStorage(): StorageLike {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const probeKey = '__dj_storage_probe__';
      window.localStorage.setItem(probeKey, '1');
      window.localStorage.removeItem(probeKey);
      return window.localStorage;
    }
  } catch {
    // 隐私模式或禁用 storage 时优雅降级为内存存储，绝不阻断运行
  }
  return new MemoryStorageFallback();
}

function createEmptySaveData(now = Date.now()): DreamlandSaveData {
  return {
    schemaVersion: SAVE_SCHEMA_VERSION,
    updatedAt: now,
    defeatedEnemiesByRealm: {},
    defeatedBossesByRealm: {},
    bossRespawnAtByRealm: {},
    realmClearedNormalEnemies: {},
    rosterDefeatedByRealm: {},
    rosterClearedByRealm: {},
    extra: {},
  };
}

function sanitizeStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of value) {
    if (typeof item === 'string' && item.trim().length > 0 && !seen.has(item)) {
      seen.add(item);
      out.push(item);
    }
  }
  return out;
}

function migrateAndNormalizeSave(raw: unknown): DreamlandSaveData {
  const base = createEmptySaveData();
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return base;
  }
  const obj = raw as Record<string, unknown>;

  if (typeof obj.updatedAt === 'number' && Number.isFinite(obj.updatedAt)) {
    base.updatedAt = obj.updatedAt;
  }

  // 兼容结构化 defeatedEnemiesByRealm 以及旧式扁平数组 defeatedEnemies
  const rawDefeatedMap = obj.defeatedEnemiesByRealm;
  if (rawDefeatedMap && typeof rawDefeatedMap === 'object' && !Array.isArray(rawDefeatedMap)) {
    for (const [realmId, ids] of Object.entries(rawDefeatedMap as Record<string, unknown>)) {
      const clean = sanitizeStringArray(ids);
      if (clean.length > 0) {
        base.defeatedEnemiesByRealm[realmId] = clean;
      }
    }
  }

  // 兼容 BOSS 永久击败记录（旧存档缺省该字段时默认为空，绝不清空原有普通怪记录）
  const rawDefeatedBossMap = obj.defeatedBossesByRealm;
  if (
    rawDefeatedBossMap &&
    typeof rawDefeatedBossMap === 'object' &&
    !Array.isArray(rawDefeatedBossMap)
  ) {
    for (const [realmId, ids] of Object.entries(rawDefeatedBossMap as Record<string, unknown>)) {
      const clean = sanitizeStringArray(ids);
      if (clean.length > 0) {
        base.defeatedBossesByRealm[realmId] = clean;
      }
    }
  }

  const rawRespawnMap = obj.bossRespawnAtByRealm;
  if (rawRespawnMap && typeof rawRespawnMap === 'object' && !Array.isArray(rawRespawnMap)) {
    for (const [realmId, ts] of Object.entries(rawRespawnMap as Record<string, unknown>)) {
      if (typeof ts === 'number' && Number.isFinite(ts) && ts > 0) {
        base.bossRespawnAtByRealm[realmId] = Math.floor(ts);
      }
    }
  }

  const rawClearedMap = obj.realmClearedNormalEnemies;
  if (rawClearedMap && typeof rawClearedMap === 'object' && !Array.isArray(rawClearedMap)) {
    for (const [realmId, flag] of Object.entries(rawClearedMap as Record<string, unknown>)) {
      if (typeof flag === 'boolean') {
        base.realmClearedNormalEnemies[realmId] = flag;
      }
    }
  }

  // V2 独立权威名册击败记录：严格与旧版 defeatedEnemiesByRealm 隔离，绝不从旧字段自动折算
  const rawRosterDefeated = obj.rosterDefeatedByRealm;
  if (rawRosterDefeated && typeof rawRosterDefeated === 'object' && !Array.isArray(rawRosterDefeated)) {
    for (const [rosterKey, ids] of Object.entries(rawRosterDefeated as Record<string, unknown>)) {
      const clean = sanitizeStringArray(ids);
      if (clean.length > 0) {
        base.rosterDefeatedByRealm[rosterKey] = clean;
      }
    }
  }

  const rawRosterCleared = obj.rosterClearedByRealm;
  if (rawRosterCleared && typeof rawRosterCleared === 'object' && !Array.isArray(rawRosterCleared)) {
    for (const [rosterKey, flag] of Object.entries(rawRosterCleared as Record<string, unknown>)) {
      if (typeof flag === 'boolean') {
        base.rosterClearedByRealm[rosterKey] = flag;
      }
    }
  }

  if (obj.rpgProfile && typeof obj.rpgProfile === 'object' && !Array.isArray(obj.rpgProfile)) {
    const rawProfile = obj.rpgProfile as Record<string, unknown>;
    if (typeof rawProfile.level === 'number' && Number.isFinite(rawProfile.level)) {
      base.rpgProfile = JSON.parse(JSON.stringify(rawProfile)) as HeroProfileSaveData;
    }
  }

  // 保留既有 extra 字段以及任何未知顶层字段，严格做到向后兼容、不清空用户原有存档
  const preservedExtra: Record<string, unknown> = {};
  if (obj.extra && typeof obj.extra === 'object' && !Array.isArray(obj.extra)) {
    Object.assign(preservedExtra, obj.extra as Record<string, unknown>);
  }
  for (const [k, v] of Object.entries(obj)) {
    if (!KNOWN_TOP_LEVEL_KEYS.has(k)) {
      preservedExtra[k] = v;
    }
  }
  base.extra = preservedExtra;
  base.schemaVersion = SAVE_SCHEMA_VERSION;
  return base;
}

/**
 * 浏览器本地安全存档管理器（LocalSaveManager）：
 * - 基于 localStorage 持久化区域普通怪/BOSS 永久击败状态与跨场景 RPG 角色成长档案（Schema V3）；
 * - 具备 schemaVersion、容错迁移、V1/V2 双重迁移前备份、未知字段保留与安全写盘保护；
 * - 支持测试注入独立 StorageLike，确保自动化测试完全隔离且绝不污染用户真实存档。
 */
export class LocalSaveManager {
  private readonly storage: StorageLike;
  private readonly storageKey: string;
  private readonly backupKey: string;
  private readonly v1PreV2BackupKey: string;
  private readonly v2PreV3BackupKey: string;
  private data: DreamlandSaveData;

  constructor(storage: StorageLike = resolveDefaultStorage(), storageKey = SAVE_STORAGE_KEY) {
    this.storage = storage;
    this.storageKey = storageKey;
    this.backupKey = `${storageKey}_backup`;
    this.v1PreV2BackupKey =
      storageKey === SAVE_STORAGE_KEY
        ? SAVE_V1_PRE_V2_BACKUP_KEY
        : `${storageKey}_pre_v2_backup`;
    this.v2PreV3BackupKey =
      storageKey === SAVE_STORAGE_KEY
        ? SAVE_V2_PRE_V3_BACKUP_KEY
        : `${storageKey}_pre_v3_backup`;
    this.data = this.load();
  }

  private tryBackupRawLegacy(rawText: string, parsedRaw: Record<string, unknown>): void {
    const rawVer =
      typeof parsedRaw.schemaVersion === 'number' && Number.isFinite(parsedRaw.schemaVersion)
        ? parsedRaw.schemaVersion
        : 0;
    if (rawVer >= SAVE_SCHEMA_VERSION) return;
    try {
      if (rawVer < 2 && !this.storage.getItem(this.v1PreV2BackupKey)) {
        this.storage.setItem(this.v1PreV2BackupKey, rawText);
      }
      if (rawVer === 2 && !this.storage.getItem(this.v2PreV3BackupKey)) {
        this.storage.setItem(this.v2PreV3BackupKey, rawText);
      }
    } catch {
      // 存储只读或空间满时不阻断读档，也不破坏原始主存档
    }
  }

  private tryParseRawSave(rawText: string | null): DreamlandSaveData | null {
    if (!rawText) return null;
    try {
      const parsed: unknown = JSON.parse(rawText);
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        return null;
      }
      this.tryBackupRawLegacy(rawText, parsed as Record<string, unknown>);
      return migrateAndNormalizeSave(parsed);
    } catch {
      return null;
    }
  }

  load(): DreamlandSaveData {
    try {
      const primary = this.tryParseRawSave(this.storage.getItem(this.storageKey));
      if (primary) {
        this.data = primary;
        return this.getSnapshot();
      }
    } catch {
      // 主存档读取异常时继续尝试恢复最近一次有效备份
    }

    try {
      const backup = this.tryParseRawSave(this.storage.getItem(this.backupKey));
      if (backup) {
        this.data = backup;
        // 尽力修复损坏的主存档，若写盘失败仍保留内存有效进度
        try {
          this.storage.setItem(this.storageKey, JSON.stringify(backup));
        } catch {
          // 忽略只读/满配额异常
        }
        return this.getSnapshot();
      }
    } catch {
      // 备份同样不可用时优雅回退空结构
    }

    this.data = createEmptySaveData();
    return this.getSnapshot();
  }

  save(): boolean {
    try {
      this.data.schemaVersion = SAVE_SCHEMA_VERSION;
      this.data.updatedAt = Date.now();
      const serialized = JSON.stringify(this.data);
      this.storage.setItem(this.storageKey, serialized);
      // 仅在主存档成功落盘后同步刷新备份副本，最大限度保护异常退出前的最近有效存档
      try {
        this.storage.setItem(this.backupKey, serialized);
      } catch {
        // 空间受限时主存档已成功写入，不因备份写入失败回滚或报错
      }
      return true;
    } catch {
      return false;
    }
  }

  getSnapshot(): DreamlandSaveData {
    const defeatedCopy: Record<string, string[]> = {};
    for (const [realmId, ids] of Object.entries(this.data.defeatedEnemiesByRealm)) {
      defeatedCopy[realmId] = [...ids];
    }
    const defeatedBossCopy: Record<string, string[]> = {};
    for (const [realmId, ids] of Object.entries(this.data.defeatedBossesByRealm)) {
      defeatedBossCopy[realmId] = [...ids];
    }
    const rosterDefeatedCopy: Record<string, string[]> = {};
    for (const [rosterKey, ids] of Object.entries(this.data.rosterDefeatedByRealm)) {
      rosterDefeatedCopy[rosterKey] = [...ids];
    }
    return {
      schemaVersion: this.data.schemaVersion,
      updatedAt: this.data.updatedAt,
      defeatedEnemiesByRealm: defeatedCopy,
      defeatedBossesByRealm: defeatedBossCopy,
      bossRespawnAtByRealm: { ...this.data.bossRespawnAtByRealm },
      realmClearedNormalEnemies: { ...this.data.realmClearedNormalEnemies },
      rosterDefeatedByRealm: rosterDefeatedCopy,
      rosterClearedByRealm: { ...this.data.rosterClearedByRealm },
      ...(this.data.rpgProfile
        ? { rpgProfile: JSON.parse(JSON.stringify(this.data.rpgProfile)) as HeroProfileSaveData }
        : {}),
      extra: { ...this.data.extra },
    };
  }

  // ==================== V3 跨场景角色成长档案独立读写接口 ====================

  getRpgProfile(): HeroProfileSaveData | null {
    if (!this.data.rpgProfile) return null;
    return JSON.parse(JSON.stringify(this.data.rpgProfile)) as HeroProfileSaveData;
  }

  saveRpgProfile(profile: HeroProfileSaveData): boolean {
    this.data.rpgProfile = JSON.parse(JSON.stringify(profile)) as HeroProfileSaveData;
    return this.save();
  }

  clearRpgProfile(): boolean {
    delete this.data.rpgProfile;
    return this.save();
  }

  getDefeatedEnemyIds(realmId: RealmId | string): string[] {
    return [...(this.data.defeatedEnemiesByRealm[realmId] ?? [])];
  }

  isEnemyDefeated(realmId: RealmId | string, enemyInstanceId: string): boolean {
    const list = this.data.defeatedEnemiesByRealm[realmId];
    return Array.isArray(list) ? list.includes(enemyInstanceId) : false;
  }

  markEnemyDefeated(realmId: RealmId | string, enemyInstanceId: string): boolean {
    if (!enemyInstanceId || enemyInstanceId.trim().length === 0) return false;
    const list = this.data.defeatedEnemiesByRealm[realmId] ?? [];
    if (!list.includes(enemyInstanceId)) {
      list.push(enemyInstanceId);
      this.data.defeatedEnemiesByRealm[realmId] = list;
      this.save();
      return true;
    }
    return false;
  }

  getDefeatedBossIds(realmId: RealmId | string): string[] {
    return [...(this.data.defeatedBossesByRealm[realmId] ?? [])];
  }

  isBossDefeated(realmId: RealmId | string, bossId: string): boolean {
    const list = this.data.defeatedBossesByRealm[realmId];
    return Array.isArray(list) ? list.includes(bossId) : false;
  }

  markBossDefeated(realmId: RealmId | string, bossId: string, now = Date.now()): boolean {
    if (!bossId || bossId.trim().length === 0) return false;
    const list = this.data.defeatedBossesByRealm[realmId] ?? [];
    const isFirstKill = !list.includes(bossId);
    if (isFirstKill) {
      list.push(bossId);
      this.data.defeatedBossesByRealm[realmId] = list;
    }
    // S10 一/二阶段过渡击退不开启 5 分钟冷却，仅正式首领击败（含 S10 三阶终战）自动开启 5 分钟重置倒计时
    const isIntermediateS10Stage =
      bossId === 'sky_temple_sovereign_stage_1' || bossId === 'sky_temple_sovereign_stage_2';
    if (!isIntermediateS10Stage) {
      this.data.bossRespawnAtByRealm[realmId] = Math.floor(now) + BOSS_RESPAWN_DURATION_MS;
    }
    this.save();
    return isFirstKill;
  }

  scheduleBossRespawn(
    realmId: RealmId | string,
    now = Date.now(),
    durationMs = BOSS_RESPAWN_DURATION_MS,
  ): number {
    const target = Math.floor(now) + Math.max(0, Math.floor(durationMs));
    this.data.bossRespawnAtByRealm[realmId] = target;
    this.save();
    return target;
  }

  getBossRespawnAt(realmId: RealmId | string): number | null {
    const ts = this.data.bossRespawnAtByRealm[realmId];
    return typeof ts === 'number' && Number.isFinite(ts) && ts > 0 ? ts : null;
  }

  getBossRespawnRemainingMs(realmId: RealmId | string, now = Date.now()): number {
    const ts = this.getBossRespawnAt(realmId);
    if (ts === null) return 0;
    return Math.max(0, ts - now);
  }

  isBossOnRespawnCooldown(realmId: RealmId | string, now = Date.now()): boolean {
    return this.getBossRespawnRemainingMs(realmId, now) > 0;
  }

  /**
   * 判断 BOSS 当前是否处于「击败后 5 分钟重置冷却中」状态：
   * - 未首杀过 -> false（等待触发战斗）
   * - 处于 5 分钟倒计时内 -> true（BOSS 暂不刷新）
   * - 倒计时已满 5 分钟（或无冷却戳的旧存档）-> false（BOSS 可重新刷新挑战，同时传送门保持永久开启）
   */
  isBossCurrentlyDefeated(realmId: RealmId | string, bossId: string, now = Date.now()): boolean {
    if (!this.isBossDefeated(realmId, bossId)) return false;
    return this.isBossOnRespawnCooldown(realmId, now);
  }

  clearBossRespawn(realmId: RealmId | string): void {
    if (realmId in this.data.bossRespawnAtByRealm) {
      delete this.data.bossRespawnAtByRealm[realmId];
      this.save();
    }
  }

  /**
   * 清理已到期的 BOSS 5 分钟刷新时间戳（仅清理 bossRespawnAtByRealm，绝不触碰任何普通怪/精英怪永久击败记录）。
   */
  clearExpiredBossRespawn(realmId: RealmId | string, now = Date.now()): boolean {
    const ts = this.getBossRespawnAt(realmId);
    if (ts !== null && ts <= now) {
      delete this.data.bossRespawnAtByRealm[realmId];
      this.save();
      return true;
    }
    return false;
  }

  setRealmNormalEnemiesCleared(realmId: RealmId | string, cleared: boolean): void {
    if (this.data.realmClearedNormalEnemies[realmId] !== cleared) {
      this.data.realmClearedNormalEnemies[realmId] = cleared;
      this.save();
    }
  }

  isRealmNormalEnemiesCleared(realmId: RealmId | string): boolean {
    return Boolean(this.data.realmClearedNormalEnemies[realmId]);
  }

  // ==================== V2 权威名册独立读写接口（绝不读写旧版 defeatedEnemiesByRealm） ====================

  getRosterDefeatedIds(rosterKey: string): string[] {
    return [...(this.data.rosterDefeatedByRealm[rosterKey] ?? [])];
  }

  markRosterEnemyDefeated(rosterKey: string, enemyInstanceId: string): boolean {
    if (!rosterKey || rosterKey.trim().length === 0) return false;
    if (!enemyInstanceId || enemyInstanceId.trim().length === 0) return false;
    const trimmedId = enemyInstanceId.trim();
    const list = this.data.rosterDefeatedByRealm[rosterKey] ?? [];
    if (!list.includes(trimmedId)) {
      list.push(trimmedId);
      this.data.rosterDefeatedByRealm[rosterKey] = list;
      this.save();
      return true;
    }
    return false;
  }

  isRosterCleared(rosterKey: string): boolean {
    return Boolean(this.data.rosterClearedByRealm[rosterKey]);
  }

  setRosterCleared(rosterKey: string, cleared: boolean): void {
    if (!rosterKey || rosterKey.trim().length === 0) return;
    if (this.data.rosterClearedByRealm[rosterKey] !== cleared) {
      this.data.rosterClearedByRealm[rosterKey] = cleared;
      this.save();
    }
  }

  /**
   * 仅清理指定新版权威名册的击败与全清状态；绝不影响旧版字段、BOSS 记录、其他场景与 extra。
   */
  clearRosterProgress(rosterKey: string): void {
    if (!rosterKey || rosterKey.trim().length === 0) return;
    delete this.data.rosterDefeatedByRealm[rosterKey];
    delete this.data.rosterClearedByRealm[rosterKey];
    this.save();
  }

  /**
   * 仅由玩家主动点击「重置怪物与BOSS」测试按钮调用（保持旧版语义不变）：
   * 清空指定区域的旧版普通怪与 BOSS 永久击败记录，保留其余区域、V2 名册与 extra 扩展字段。
   */
  clearRealmProgress(realmId: RealmId | string): void {
    delete this.data.defeatedEnemiesByRealm[realmId];
    delete this.data.defeatedBossesByRealm[realmId];
    delete this.data.bossRespawnAtByRealm[realmId];
    delete this.data.realmClearedNormalEnemies[realmId];
    this.save();
  }

  /**
   * 按令牌执行一次性全局怪物与 BOSS 重置（保留玩家等级、装备、金币与技能进度，同时清空击杀领奖记录以便重新挑战发奖）。
   */
  resetAllMonstersAndBossesOnce(resetToken: string): boolean {
    if (!resetToken || this.data.extra.monsterResetToken === resetToken) {
      return false;
    }
    this.data.defeatedEnemiesByRealm = {};
    this.data.defeatedBossesByRealm = {};
    this.data.bossRespawnAtByRealm = {};
    this.data.realmClearedNormalEnemies = {};
    this.data.rosterDefeatedByRealm = {};
    this.data.rosterClearedByRealm = {};
    if (this.data.rpgProfile) {
      this.data.rpgProfile = {
        ...this.data.rpgProfile,
        claimedRewardEntityIds: [],
      };
    }
    this.data.extra = {
      ...this.data.extra,
      monsterResetToken: resetToken,
    };
    this.save();
    return true;
  }

  /**
   * 切换游戏周目（一周目 / 二周目 / 更高周目）：完整保留角色等级、属性、技能、装备、背包、金币与药水，
   * 重置全十境怪物/精英/BOSS 击败进度与击杀领奖记录，并将上次访问区域重置回湖泊秘境。
   */
  resetWorldForNewGamePlus(nextCycle: number): void {
    const safeCycle = Math.max(0, Math.floor(nextCycle));
    this.data.defeatedEnemiesByRealm = {};
    this.data.defeatedBossesByRealm = {};
    this.data.bossRespawnAtByRealm = {};
    this.data.realmClearedNormalEnemies = {};
    this.data.rosterDefeatedByRealm = {};
    this.data.rosterClearedByRealm = {};
    if (this.data.rpgProfile) {
      this.data.rpgProfile = {
        ...this.data.rpgProfile,
        claimedRewardEntityIds: [],
        newGamePlusCycle: safeCycle,
      };
    }
    this.data.extra = {
      ...this.data.extra,
      lastVisitedRealmId: 'lake_secret',
      newGamePlusCycle: safeCycle,
    };
    this.save();
  }

  /**
   * 检测当前是否存在实质性的玩家冒险进度（用于开始画面启用「继续游戏」）。
   */
  hasSavedAdventure(): boolean {
    const hasDefeated =
      Object.values(this.data.defeatedEnemiesByRealm).some((arr) => arr.length > 0) ||
      Object.values(this.data.defeatedBossesByRealm).some((arr) => arr.length > 0) ||
      Object.values(this.data.rosterDefeatedByRealm).some((arr) => arr.length > 0);
    if (hasDefeated) return true;
    const p = this.data.rpgProfile;
    if (!p) return false;
    return (
      p.level > 1 ||
      p.xp > 0 ||
      p.totalKills > 0 ||
      p.totalBossKills > 0 ||
      p.equipmentBag.length > 0 ||
      p.gold !== 60 ||
      (p.permanentStatBonus?.maxHp ?? 0) > 0 ||
      (p.permanentStatBonus?.attack ?? 0) > 0 ||
      (p.permanentStatBonus?.defense ?? 0) > 0 ||
      (p.newGamePlusCycle ?? 0) > 0 ||
      (p.campaignClears ?? 0) > 0 ||
      typeof this.data.extra.lastVisitedRealmId === 'string'
    );
  }

  getLastVisitedRealmId(): RealmId | null {
    const raw = this.data.extra.lastVisitedRealmId;
    return typeof raw === 'string' && raw.length > 0 ? (raw as RealmId) : null;
  }

  setLastVisitedRealmId(realmId: RealmId): void {
    if (this.data.extra.lastVisitedRealmId === realmId) return;
    this.data.extra = {
      ...this.data.extra,
      lastVisitedRealmId: realmId,
    };
    this.save();
  }

  /**
   * 完整重置全部冒险进度（区域击杀、BOSS 进度、角色等级/技能/背包/金币），用于开始画面「重置存档」。
   */
  resetAllProgress(): void {
    this.data = createEmptySaveData();
    try {
      this.storage.removeItem(this.storageKey);
      this.storage.removeItem(this.backupKey);
    } catch {
      // 忽略只读存储异常
    }
    this.save();
  }
}

export const GAME_SETTINGS_STORAGE_KEY = 'dreamland_journey_settings_v1';

export interface GameUserSettings {
  audioMuted: boolean;
  audioVolumes?: AudioVolumeSettings;
  qualityTier: 'auto' | 'low' | 'medium' | 'high' | 'ultra';
}

export const DEFAULT_GAME_SETTINGS: GameUserSettings = {
  audioMuted: false,
  audioVolumes: { ...DEFAULT_AUDIO_VOLUME_SETTINGS },
  qualityTier: 'auto',
};

export function loadGameUserSettings(): GameUserSettings {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const raw = window.localStorage.getItem(GAME_SETTINGS_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<GameUserSettings>;
        const tier = parsed.qualityTier;
        const validTier =
          tier === 'auto' || tier === 'low' || tier === 'medium' || tier === 'high' || tier === 'ultra'
            ? tier
            : 'auto';
        const audioMuted = Boolean(parsed.audioMuted);
        return {
          audioMuted,
          audioVolumes: normalizeAudioVolumeSettings(
            parsed.audioVolumes ? { ...parsed.audioVolumes, muted: audioMuted } : { muted: audioMuted },
          ),
          qualityTier: validTier,
        };
      }
    }
  } catch {
    // 回退默认设置
  }
  return {
    ...DEFAULT_GAME_SETTINGS,
    audioVolumes: { ...DEFAULT_AUDIO_VOLUME_SETTINGS },
  };
}

export function saveGameUserSettings(settings: GameUserSettings): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(GAME_SETTINGS_STORAGE_KEY, JSON.stringify(settings));
    }
  } catch {
    // 忽略只读或受限存储
  }
}

export function createMemoryStorage(): StorageLike {
  return new MemoryStorageFallback();
}

