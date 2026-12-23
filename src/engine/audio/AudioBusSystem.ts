/**
 * 全局音频总线、音量控制与压缩器管理（PHASE CF-05-1 / CF-05-2 / CF-05-3 / CF-05-6）。
 *
 * 拓扑结构（每 AudioContext 仅创建一次并全程复用）：
 *   combat ─┐
 *           ├─> sfx ──┐
 *   boss   ─┘         ├─> compressor (DynamicsCompressorNode) ─> master ─> destination
 *   ui     ───────────┤
 *   bgm    ───────────┘  （HTMLAudioElement 背景音乐通过 getEffectiveBgmVolume 单源计算音量，避免重复乘算与 CORS 静默）
 */

export type AudioBusId = 'master' | 'bgm' | 'sfx' | 'combat' | 'boss' | 'ui';

export interface AudioVolumeSettings {
  master: number;
  bgm: number;
  sfx: number;
  ui: number;
  boss: number;
  muted: boolean;
}

export const DEFAULT_AUDIO_VOLUME_SETTINGS: Readonly<AudioVolumeSettings> = Object.freeze({
  master: 0.85,
  bgm: 0.5, // 空闲探索有效 BGM = 0.85 * 0.50 = 0.425（接近原 RealmBgmPlayer 默认 0.42）
  sfx: 0.85,
  ui: 0.7,
  boss: 0.9,
  muted: false,
});

export interface AudioCompressorConfig {
  readonly threshold: number;
  readonly knee: number;
  readonly ratio: number;
  readonly attack: number;
  readonly release: number;
}

/**
 * 集中式动态压缩器参数（轻柔压制连击/AOE/BOSS 叠加峰值，保留单次打击动态与 BGM 层次）。
 */
export const AUDIO_COMPRESSOR_CONFIG: Readonly<AudioCompressorConfig> = Object.freeze({
  threshold: -14,
  knee: 12,
  ratio: 4,
  attack: 0.008,
  release: 0.14,
});

export const AUDIO_BUS_RAMP_SEC = 0.04;

export function sanitizeAudioVolume(value: unknown, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return fallback;
  }
  if (value <= 0) return 0;
  if (value >= 1) return 1;
  return value;
}

export function normalizeAudioVolumeSettings(
  input?: Partial<AudioVolumeSettings> | null,
  base: AudioVolumeSettings = DEFAULT_AUDIO_VOLUME_SETTINGS,
): AudioVolumeSettings {
  return {
    master: sanitizeAudioVolume(input?.master, base.master),
    bgm: sanitizeAudioVolume(input?.bgm, base.bgm),
    sfx: sanitizeAudioVolume(input?.sfx, base.sfx),
    ui: sanitizeAudioVolume(input?.ui, base.ui),
    boss: sanitizeAudioVolume(input?.boss, base.boss),
    muted: typeof input?.muted === 'boolean' ? input.muted : base.muted,
  };
}

export interface AudioBusGraphNodes {
  readonly context: AudioContext;
  readonly master: GainNode;
  readonly bgm: GainNode;
  readonly sfx: GainNode;
  readonly combat: GainNode;
  readonly boss: GainNode;
  readonly ui: GainNode;
  readonly compressor: DynamicsCompressorNode;
}

interface WebAudioWindowLike {
  AudioContext?: typeof AudioContext;
  webkitAudioContext?: typeof AudioContext;
}

type VolumeListener = (settings: Readonly<AudioVolumeSettings>) => void;

function applySmoothGain(
  param: AudioParam,
  target: number,
  currentTime: number,
  rampSec: number,
): void {
  const safeTarget = Math.max(0, Math.min(1, Number.isFinite(target) ? target : 0));
  if (typeof param.cancelScheduledValues === 'function') {
    param.cancelScheduledValues(currentTime);
  }
  if (rampSec > 0 && typeof param.linearRampToValueAtTime === 'function') {
    if (typeof param.setValueAtTime === 'function') {
      param.setValueAtTime(Number.isFinite(param.value) ? param.value : safeTarget, currentTime);
    }
    param.linearRampToValueAtTime(safeTarget, currentTime + rampSec);
  } else if (typeof param.setValueAtTime === 'function') {
    param.setValueAtTime(safeTarget, currentTime);
  } else {
    param.value = safeTarget;
  }
}

export class AudioBusSystem {
  private settings: AudioVolumeSettings;
  private duckMultiplier = 1.0;
  private paused = false;
  private unlocked = false;
  private disposed = false;

  private audioCtx: AudioContext | null = null;
  private ownsContext = false;
  private graph: AudioBusGraphNodes | null = null;
  private graphCreateCount = 0;
  private compressorCreateCount = 0;
  private readonly listeners = new Set<VolumeListener>();

  constructor(initial?: Partial<AudioVolumeSettings> | null) {
    this.settings = normalizeAudioVolumeSettings(initial, DEFAULT_AUDIO_VOLUME_SETTINGS);
  }

  subscribe(listener: VolumeListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  getSettings(): Readonly<AudioVolumeSettings> {
    return { ...this.settings };
  }

  setSettings(patch: Partial<AudioVolumeSettings>, rampSec = AUDIO_BUS_RAMP_SEC): void {
    if (this.disposed) return;
    const next = normalizeAudioVolumeSettings(patch, this.settings);
    this.settings = next;
    this.applyAllGains(rampSec);
    this.emitSettings();
  }

  setVolume(channel: Exclude<AudioBusId, 'combat'>, value: number, rampSec = AUDIO_BUS_RAMP_SEC): void {
    if (this.disposed) return;
    this.setSettings({ [channel]: value }, rampSec);
  }

  getVolume(channel: Exclude<AudioBusId, 'combat'>): number {
    return this.settings[channel];
  }

  setMuted(muted: boolean, rampSec = AUDIO_BUS_RAMP_SEC): void {
    if (this.disposed) return;
    this.settings = { ...this.settings, muted: Boolean(muted) };
    this.applyAllGains(rampSec);
    this.emitSettings();
  }

  isMuted(): boolean {
    return this.settings.muted;
  }

  setPaused(paused: boolean, rampSec = AUDIO_BUS_RAMP_SEC): void {
    if (this.disposed) return;
    this.paused = Boolean(paused);
    this.applyAllGains(rampSec);
  }

  isPaused(): boolean {
    return this.paused;
  }

  setBgmDuckMultiplier(multiplier: number, rampSec = AUDIO_BUS_RAMP_SEC): void {
    if (this.disposed) return;
    this.duckMultiplier = sanitizeAudioVolume(multiplier, 1.0);
    if (this.graph && this.audioCtx && this.audioCtx.state !== 'closed') {
      applySmoothGain(
        this.graph.bgm.gain,
        this.getBgmBusTargetGain(),
        this.audioCtx.currentTime,
        rampSec,
      );
    }
  }

  getBgmDuckMultiplier(): number {
    return this.duckMultiplier;
  }

  /**
   * 供 HTMLAudioElement BGM 使用的单源有效音量：
   *   muted || paused ? 0 : master * bgm * duckMultiplier
   * 绝不在下游重复乘算 master。
   */
  getEffectiveBgmVolume(): number {
    if (this.disposed || this.settings.muted || this.paused) return 0;
    return this.settings.master * this.settings.bgm * this.duckMultiplier;
  }

  /**
   * 供测试与诊断读取各通道最终线性增益（与 Web Audio GainNode 值一致）。
   */
  getEffectiveBusGain(bus: AudioBusId): number {
    if (this.disposed || this.settings.muted) return 0;
    switch (bus) {
      case 'master':
        return this.settings.master;
      case 'bgm':
        return this.getEffectiveBgmVolume();
      case 'sfx':
        return this.settings.master * this.settings.sfx;
      case 'combat':
        return this.settings.master * this.settings.sfx;
      case 'boss':
        return this.settings.master * this.settings.sfx * this.settings.boss;
      case 'ui':
        return this.settings.master * this.settings.ui;
    }
  }

  isUnlocked(): boolean {
    return this.unlocked;
  }

  isDisposed(): boolean {
    return this.disposed;
  }

  getAudioContext(): AudioContext | null {
    return this.audioCtx;
  }

  getGraph(): AudioBusGraphNodes | null {
    return this.graph;
  }

  getGraphCreateCount(): number {
    return this.graphCreateCount;
  }

  getCompressorCreateCount(): number {
    return this.compressorCreateCount;
  }

  /**
   * 允许测试或宿主注入已存在的 AudioContext（重复注入同一上下文绝不重建总线）。
   */
  attachContext(ctx: AudioContext, takeOwnership = false): AudioBusGraphNodes | null {
    if (this.disposed || ctx.state === 'closed') return null;
    if (this.audioCtx === ctx && this.graph) {
      return this.graph;
    }
    this.disconnectGraphOnly();
    this.audioCtx = ctx;
    this.ownsContext = takeOwnership;
    return this.ensureGraphForContext(ctx);
  }

  unlock(): boolean {
    if (this.disposed) return false;
    this.unlocked = true;
    const ctx = this.ensureAudioContext();
    if (!ctx || ctx.state === 'closed') return false;
    this.ensureGraphForContext(ctx);
    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => {
        // 浏览器自动播放限制未放行时静默等待下一次合法手势
      });
    }
    return true;
  }

  suspend(): void {
    if (this.disposed || !this.audioCtx || this.audioCtx.state === 'closed') return;
    if (this.audioCtx.state === 'running' && typeof this.audioCtx.suspend === 'function') {
      void this.audioCtx.suspend().catch(() => {});
    }
  }

  resume(): void {
    if (this.disposed || !this.unlocked || !this.audioCtx || this.audioCtx.state === 'closed') {
      return;
    }
    if (this.audioCtx.state === 'suspended' && typeof this.audioCtx.resume === 'function') {
      void this.audioCtx.resume().catch(() => {});
    }
    this.applyAllGains(AUDIO_BUS_RAMP_SEC);
  }

  ensureAudioContext(): AudioContext | null {
    if (this.disposed) return null;
    if (this.audioCtx) {
      if (this.audioCtx.state === 'closed') {
        return null;
      }
      if (!this.graph) {
        this.ensureGraphForContext(this.audioCtx);
      }
      return this.audioCtx;
    }
    if (typeof window === 'undefined') return null;
    const w = window as unknown as WebAudioWindowLike;
    const Ctor = w.AudioContext ?? w.webkitAudioContext;
    if (!Ctor) return null;
    try {
      const ctx = new Ctor();
      this.audioCtx = ctx;
      this.ownsContext = true;
      this.ensureGraphForContext(ctx);
      return ctx;
    } catch {
      return null;
    }
  }

  /**
   * 获取任意目标总线的输入节点（严禁任何音效直连 ctx.destination）。
   */
  getBusNode(bus: Exclude<AudioBusId, 'master'> | 'master'): AudioNode | null {
    if (this.disposed) return null;
    const ctx = this.audioCtx;
    if (!ctx || ctx.state === 'closed') return null;
    const graph = this.ensureGraphForContext(ctx);
    if (!graph) return null;
    return graph[bus];
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.listeners.clear();
    this.disconnectGraphOnly();
    if (this.audioCtx) {
      const ctx = this.audioCtx;
      const shouldClose = this.ownsContext;
      this.audioCtx = null;
      this.ownsContext = false;
      if (shouldClose && ctx.state !== 'closed' && typeof ctx.close === 'function') {
        void ctx.close().catch(() => {});
      }
    }
  }

  private getBgmBusTargetGain(): number {
    if (this.paused) return 0;
    return this.settings.bgm * this.duckMultiplier;
  }

  private ensureGraphForContext(ctx: AudioContext): AudioBusGraphNodes | null {
    if (this.disposed || ctx.state === 'closed') return null;
    if (this.graph && this.graph.context === ctx) {
      return this.graph;
    }

    try {
      const master = ctx.createGain();
      const bgm = ctx.createGain();
      const sfx = ctx.createGain();
      const combat = ctx.createGain();
      const boss = ctx.createGain();
      const ui = ctx.createGain();

      // 集中配置单实例动态压缩器，置于所有子总线汇聚后、Master 输出前
      const hasCompressorApi = typeof ctx.createDynamicsCompressor === 'function';
      const compressor = hasCompressorApi ? ctx.createDynamicsCompressor() : null;
      if (compressor) {
        compressor.threshold.setValueAtTime(AUDIO_COMPRESSOR_CONFIG.threshold, ctx.currentTime);
        compressor.knee.setValueAtTime(AUDIO_COMPRESSOR_CONFIG.knee, ctx.currentTime);
        compressor.ratio.setValueAtTime(AUDIO_COMPRESSOR_CONFIG.ratio, ctx.currentTime);
        compressor.attack.setValueAtTime(AUDIO_COMPRESSOR_CONFIG.attack, ctx.currentTime);
        compressor.release.setValueAtTime(AUDIO_COMPRESSOR_CONFIG.release, ctx.currentTime);
      }

      // 唯一总线连接关系：
      // combat -> sfx -> compressor -> master -> destination
      // boss   -> sfx
      // ui     -> compressor
      // bgm    -> compressor
      const preMasterTarget: AudioNode = compressor ?? master;
      combat.connect(sfx);
      boss.connect(sfx);
      sfx.connect(preMasterTarget);
      ui.connect(preMasterTarget);
      bgm.connect(preMasterTarget);
      if (compressor) {
        compressor.connect(master);
      }
      master.connect(ctx.destination);

      this.graph = {
        context: ctx,
        master,
        bgm,
        sfx,
        combat,
        boss,
        ui,
        compressor: (compressor ?? master) as DynamicsCompressorNode,
      };
      this.graphCreateCount += 1;
      if (compressor) {
        this.compressorCreateCount += 1;
      }

      this.applyAllGains(0);
      return this.graph;
    } catch {
      return null;
    }
  }

  private applyAllGains(rampSec: number): void {
    const graph = this.graph;
    const ctx = this.audioCtx;
    if (!graph || !ctx || ctx.state === 'closed') return;
    const t = ctx.currentTime;

    applySmoothGain(graph.master.gain, this.settings.muted ? 0 : this.settings.master, t, rampSec);
    applySmoothGain(graph.bgm.gain, this.getBgmBusTargetGain(), t, rampSec);
    applySmoothGain(graph.sfx.gain, this.settings.sfx, t, rampSec);
    applySmoothGain(graph.combat.gain, 1.0, t, rampSec);
    applySmoothGain(graph.boss.gain, this.settings.boss, t, rampSec);
    applySmoothGain(graph.ui.gain, this.settings.ui, t, rampSec);
  }

  private disconnectGraphOnly(): void {
    if (!this.graph) return;
    const nodes: AudioNode[] = [
      this.graph.combat,
      this.graph.boss,
      this.graph.sfx,
      this.graph.ui,
      this.graph.bgm,
      this.graph.compressor,
      this.graph.master,
    ];
    for (const node of nodes) {
      try {
        node.disconnect();
      } catch {
        // 忽略已断开节点异常
      }
    }
    this.graph = null;
  }

  private emitSettings(): void {
    const snap = this.getSettings();
    for (const listener of this.listeners) {
      listener(snap);
    }
  }
}
