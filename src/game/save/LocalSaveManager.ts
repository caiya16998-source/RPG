import type { RealmId } from '../../data/types.ts';

export const SAVE_STORAGE_KEY = 'dreamland_journey_save_v1';
export const SAVE_SCHEMA_VERSION = 1;

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface DreamlandSaveData {
  schemaVersion: number;
  updatedAt: number;
  /** 各区域已永久击败的正式普通怪实例唯一 ID 列表（如 lake_sprite_01..06） */
  defeatedEnemiesByRealm: Record<string, string[]>;
  /** 各区域已永久击败的正式 BOSS 唯一 ID 列表（如 deep_lake_croc） */
  defeatedBossesByRealm: Record<string, string[]>;
  /** 各区域普通怪全清标志（供 PHASE 05-B BOSS 触发系统读取与续接） */
  realmClearedNormalEnemies: Record<string, boolean>;
  /** 保留既有或未来扩展字段，确保版本升级绝不抹除旧存档 */
  extra: Record<string, unknown>;
}

const KNOWN_TOP_LEVEL_KEYS = new Set([
  'schemaVersion',
  'updatedAt',
  'defeatedEnemiesByRealm',
  'defeatedBossesByRealm',
  'realmClearedNormalEnemies',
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
    realmClearedNormalEnemies: {},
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

  const rawClearedMap = obj.realmClearedNormalEnemies;
  if (rawClearedMap && typeof rawClearedMap === 'object' && !Array.isArray(rawClearedMap)) {
    for (const [realmId, flag] of Object.entries(rawClearedMap as Record<string, unknown>)) {
      if (typeof flag === 'boolean') {
        base.realmClearedNormalEnemies[realmId] = flag;
      }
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
 * - 基于 localStorage 持久化区域普通怪永久击败状态与普通怪全清标志；
 * - 具备 schemaVersion、容错迁移、未知字段保留与安全写盘保护（绝不因旧存档或字段缺失清空数据）；
 * - 支持测试注入独立 StorageLike，确保自动化测试完全隔离且绝不污染用户真实存档。
 */
export class LocalSaveManager {
  private readonly storage: StorageLike;
  private readonly storageKey: string;
  private data: DreamlandSaveData;

  constructor(storage: StorageLike = resolveDefaultStorage(), storageKey = SAVE_STORAGE_KEY) {
    this.storage = storage;
    this.storageKey = storageKey;
    this.data = this.load();
  }

  load(): DreamlandSaveData {
    try {
      const rawText = this.storage.getItem(this.storageKey);
      if (!rawText) {
        this.data = createEmptySaveData();
        return this.getSnapshot();
      }
      const parsed: unknown = JSON.parse(rawText);
      this.data = migrateAndNormalizeSave(parsed);
      return this.getSnapshot();
    } catch {
      // 若存档 JSON 损坏，不抛出未捕获异常；回退干净结构并等待后续合法写盘
      this.data = createEmptySaveData();
      return this.getSnapshot();
    }
  }

  save(): boolean {
    try {
      this.data.schemaVersion = SAVE_SCHEMA_VERSION;
      this.data.updatedAt = Date.now();
      const serialized = JSON.stringify(this.data);
      this.storage.setItem(this.storageKey, serialized);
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
    return {
      schemaVersion: this.data.schemaVersion,
      updatedAt: this.data.updatedAt,
      defeatedEnemiesByRealm: defeatedCopy,
      defeatedBossesByRealm: defeatedBossCopy,
      realmClearedNormalEnemies: { ...this.data.realmClearedNormalEnemies },
      extra: { ...this.data.extra },
    };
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

  markBossDefeated(realmId: RealmId | string, bossId: string): boolean {
    if (!bossId || bossId.trim().length === 0) return false;
    const list = this.data.defeatedBossesByRealm[realmId] ?? [];
    if (!list.includes(bossId)) {
      list.push(bossId);
      this.data.defeatedBossesByRealm[realmId] = list;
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

  /**
   * 仅由玩家主动点击「重置怪物与BOSS」测试按钮调用：
   * 清空指定区域的普通怪与 BOSS 永久击败记录，保留其余区域与 extra 扩展字段。
   */
  clearRealmProgress(realmId: RealmId | string): void {
    delete this.data.defeatedEnemiesByRealm[realmId];
    delete this.data.defeatedBossesByRealm[realmId];
    delete this.data.realmClearedNormalEnemies[realmId];
    this.save();
  }
}

export function createMemoryStorage(): StorageLike {
  return new MemoryStorageFallback();
}
