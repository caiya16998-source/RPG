import {
  AudioBusSystem,
  sanitizeAudioVolume,
} from '../../engine/audio/AudioBusSystem.ts';

/**
 * 战斗音效事件类型（PHASE 04-C / CF-05 统一可扩展接口）
 * 当前全部为明确标注“待替换为正式商业音频”的 Web Audio API 程序化占位合成，
 * 未来正式 .ogg / .mp3 资产就绪后，只需在 manifest.json 开启 externalEnabled 并在本模块挂接音频缓冲区解码即可无缝替换。
 */
export type CombatSoundEvent =
  | 'sword_light'
  | 'heavy_charge'
  | 'heavy_release'
  | 'sword_hit'
  | 'crit_hit'
  | 'shield_block'
  | 'player_hit'
  | 'dodge_whoosh'
  | 'skill_shield_bash'
  | 'skill_azure_thrust'
  | 'skill_fortitude'
  | 'skill_berserk'
  | 'boss_awakening'
  | 'boss_telegraph_warn'
  | 'boss_bite'
  | 'boss_tail_sweep'
  | 'boss_water_wave'
  | 'boss_hit'
  | 'boss_roar'
  | 'boss_death';

export type CombatSoundPriority = 'normal' | 'elevated' | 'high' | 'very_high' | 'critical';

export const SOUND_PRIORITY_WEIGHT: Readonly<Record<CombatSoundPriority, number>> = Object.freeze({
  normal: 1,
  elevated: 2,
  high: 3,
  very_high: 4,
  critical: 5,
});

export const COMBAT_AUDIO_CONCURRENCY_LIMITS = Object.freeze({
  maxConcurrentVoices: 14,
  maxBossVoices: 4,
  maxNormalHitVoices: 4,
  attackInstanceHistoryLimit: 24,
});

export type CombatSoundRouteBus = 'combat' | 'boss';

export interface CombatSoundPlayOptions {
  /** 连击段数（1/2/3），用于轻微错开音高让三连击更有节奏层次 */
  comboStep?: number;
  /** 是否为重攻击（用于区分命中或挥砍音效厚度） */
  isHeavy?: boolean;
  /** 单次增益缩放 0..1 */
  gainScale?: number;
  /** 可选优先级覆写（如星辉终结技关键爆发可标记为 critical） */
  priority?: CombatSoundPriority;
  /** 可选攻击实例 ID（用于抑制同一 AOE 攻击实例对多目标重复叠加同类命中音效） */
  attackInstanceId?: string;
  /** 是否来自星辉暴击终结技演出 */
  isFinisher?: boolean;
}

export interface CombatSoundSlotDescriptor {
  readonly event: CombatSoundEvent;
  readonly manifestKey: string;
  readonly label: string;
  readonly replaceableByUrl: string;
  readonly minIntervalMs: number;
  readonly bus: CombatSoundRouteBus;
  readonly priority: CombatSoundPriority;
  readonly isTemporaryProceduralAudio: true;
}

export const COMBAT_SOUND_REGISTRY: Readonly<
  Record<CombatSoundEvent, CombatSoundSlotDescriptor>
> = {
  sword_light: {
    event: 'sword_light',
    manifestKey: 'sfx_sword_swing',
    label: '普通剑击音效（临时程序化占位）',
    replaceableByUrl: '/assets/audio/sfx/sword_swing.ogg',
    minIntervalMs: 70,
    bus: 'combat',
    priority: 'normal',
    isTemporaryProceduralAudio: true,
  },
  heavy_charge: {
    event: 'heavy_charge',
    manifestKey: 'sfx_heavy_charge',
    label: '重击蓄力音效（临时程序化占位）',
    replaceableByUrl: '/assets/audio/sfx/heavy_charge.ogg',
    minIntervalMs: 180,
    bus: 'combat',
    priority: 'normal',
    isTemporaryProceduralAudio: true,
  },
  heavy_release: {
    event: 'heavy_release',
    manifestKey: 'sfx_heavy_release',
    label: '重击释放音效（临时程序化占位）',
    replaceableByUrl: '/assets/audio/sfx/heavy_release.ogg',
    minIntervalMs: 140,
    bus: 'combat',
    priority: 'elevated',
    isTemporaryProceduralAudio: true,
  },
  sword_hit: {
    event: 'sword_hit',
    manifestKey: 'sfx_sword_hit',
    label: '剑刃命中音效（临时程序化占位）',
    replaceableByUrl: '/assets/audio/sfx/sword_hit.ogg',
    minIntervalMs: 50,
    bus: 'combat',
    priority: 'normal',
    isTemporaryProceduralAudio: true,
  },
  crit_hit: {
    event: 'crit_hit',
    manifestKey: 'sfx_crit_hit',
    label: '暴击清脆金属瞬态音效（临时程序化占位）',
    replaceableByUrl: '/assets/audio/sfx/crit_hit.ogg',
    minIntervalMs: 110,
    bus: 'combat',
    priority: 'high',
    isTemporaryProceduralAudio: true,
  },
  shield_block: {
    event: 'shield_block',
    manifestKey: 'sfx_shield_block',
    label: '盾牌格挡音效（临时程序化占位）',
    replaceableByUrl: '/assets/audio/sfx/shield_block.ogg',
    minIntervalMs: 80,
    bus: 'combat',
    priority: 'elevated',
    isTemporaryProceduralAudio: true,
  },
  player_hit: {
    event: 'player_hit',
    manifestKey: 'sfx_player_hit',
    label: '角色受击音效（临时程序化占位）',
    replaceableByUrl: '/assets/audio/sfx/player_hit.ogg',
    minIntervalMs: 90,
    bus: 'combat',
    priority: 'elevated',
    isTemporaryProceduralAudio: true,
  },
  dodge_whoosh: {
    event: 'dodge_whoosh',
    manifestKey: 'sfx_dodge_whoosh',
    label: '闪避动作音效（临时程序化占位）',
    replaceableByUrl: '/assets/audio/sfx/dodge_whoosh.ogg',
    minIntervalMs: 120,
    bus: 'combat',
    priority: 'normal',
    isTemporaryProceduralAudio: true,
  },
  skill_shield_bash: {
    event: 'skill_shield_bash',
    manifestKey: 'sfx_skill_shield_bash',
    label: '技能·盾击重撞音效（临时程序化占位）',
    replaceableByUrl: '/assets/audio/sfx/skill_shield_bash.ogg',
    minIntervalMs: 160,
    bus: 'combat',
    priority: 'high',
    isTemporaryProceduralAudio: true,
  },
  skill_azure_thrust: {
    event: 'skill_azure_thrust',
    manifestKey: 'sfx_skill_azure_thrust',
    label: '技能·突刺疾冲穿刺音效（临时程序化占位）',
    replaceableByUrl: '/assets/audio/sfx/skill_azure_thrust.ogg',
    minIntervalMs: 160,
    bus: 'combat',
    priority: 'high',
    isTemporaryProceduralAudio: true,
  },
  skill_fortitude: {
    event: 'skill_fortitude',
    manifestKey: 'sfx_skill_fortitude',
    label: '技能·坚毅护盾结界音效（临时程序化占位）',
    replaceableByUrl: '/assets/audio/sfx/skill_fortitude.ogg',
    minIntervalMs: 240,
    bus: 'combat',
    priority: 'high',
    isTemporaryProceduralAudio: true,
  },
  skill_berserk: {
    event: 'skill_berserk',
    manifestKey: 'sfx_skill_berserk',
    label: '技能·狂暴浅红气泡与深红圣剑觉醒音效（临时程序化占位）',
    replaceableByUrl: '/assets/audio/sfx/skill_berserk.ogg',
    minIntervalMs: 240,
    bus: 'combat',
    priority: 'high',
    isTemporaryProceduralAudio: true,
  },
  boss_awakening: {
    event: 'boss_awakening',
    manifestKey: 'sfx_boss_awakening',
    label: '深湖巨鳄登场水浪咆哮（临时程序化占位）',
    replaceableByUrl: '/assets/audio/sfx/boss_awakening.ogg',
    minIntervalMs: 400,
    bus: 'boss',
    priority: 'very_high',
    isTemporaryProceduralAudio: true,
  },
  boss_telegraph_warn: {
    event: 'boss_telegraph_warn',
    manifestKey: 'sfx_boss_telegraph_warn',
    label: 'BOSS 招式蓄力终段预警提示音（临时程序化占位）',
    replaceableByUrl: '/assets/audio/sfx/boss_telegraph_warn.ogg',
    minIntervalMs: 140,
    bus: 'boss',
    priority: 'very_high',
    isTemporaryProceduralAudio: true,
  },
  boss_bite: {
    event: 'boss_bite',
    manifestKey: 'sfx_boss_bite',
    label: '巨鳄撕咬重颚闭合音效（临时程序化占位）',
    replaceableByUrl: '/assets/audio/sfx/boss_bite.ogg',
    minIntervalMs: 180,
    bus: 'boss',
    priority: 'very_high',
    isTemporaryProceduralAudio: true,
  },
  boss_tail_sweep: {
    event: 'boss_tail_sweep',
    manifestKey: 'sfx_boss_tail_sweep',
    label: '巨尾横扫破风扫水音效（临时程序化占位）',
    replaceableByUrl: '/assets/audio/sfx/boss_tail_sweep.ogg',
    minIntervalMs: 220,
    bus: 'boss',
    priority: 'very_high',
    isTemporaryProceduralAudio: true,
  },
  boss_water_wave: {
    event: 'boss_water_wave',
    manifestKey: 'sfx_boss_water_wave',
    label: '深湖水浪冲击波音效（临时程序化占位）',
    replaceableByUrl: '/assets/audio/sfx/boss_water_wave.ogg',
    minIntervalMs: 260,
    bus: 'boss',
    priority: 'very_high',
    isTemporaryProceduralAudio: true,
  },
  boss_hit: {
    event: 'boss_hit',
    manifestKey: 'sfx_boss_hit',
    label: '深湖巨鳄重甲受击音效（临时程序化占位）',
    replaceableByUrl: '/assets/audio/sfx/boss_hit.ogg',
    minIntervalMs: 70,
    bus: 'boss',
    priority: 'elevated',
    isTemporaryProceduralAudio: true,
  },
  boss_roar: {
    event: 'boss_roar',
    manifestKey: 'sfx_boss_roar',
    label: '深湖巨鳄狂暴咆哮音效（临时程序化占位）',
    replaceableByUrl: '/assets/audio/sfx/boss_roar.ogg',
    minIntervalMs: 400,
    bus: 'boss',
    priority: 'very_high',
    isTemporaryProceduralAudio: true,
  },
  boss_death: {
    event: 'boss_death',
    manifestKey: 'sfx_boss_death',
    label: '深湖巨鳄击败消散音效（临时程序化占位）',
    replaceableByUrl: '/assets/audio/sfx/boss_death.ogg',
    minIntervalMs: 500,
    bus: 'boss',
    priority: 'very_high',
    isTemporaryProceduralAudio: true,
  },
};

export interface ICombatAudio {
  readonly isTemporaryProceduralAudio: boolean;
  unlock(): boolean;
  setMasterVolume(volume: number): void;
  getMasterVolume(): number;
  setMuted(muted: boolean): void;
  isMuted(): boolean;
  play(event: CombatSoundEvent, options?: CombatSoundPlayOptions): boolean;
  getPlayCount(event?: CombatSoundEvent): number;
  resetHistory(): void;
  dispose(): void;
}

export type SoundRejectionReason =
  | 'disposed'
  | 'muted'
  | 'paused'
  | 'zero_volume'
  | 'cooldown'
  | 'duplicate_attack_instance'
  | 'concurrency_limit';

interface ActiveVoiceEntry {
  readonly event: CombatSoundEvent;
  readonly bus: CombatSoundRouteBus;
  readonly priorityWeight: number;
  readonly startedAtMs: number;
  readonly stopAtMs: number;
  readonly nodes: AudioNode[];
  readonly sources: Array<OscillatorNode | AudioBufferSourceNode>;
  stopped: boolean;
}

/**
 * 统一战斗音效管理器（CombatAudioManager — PHASE CF-05 升级）：
 * - 全部 20 类程序化战斗/BOSS 音效统一经 AudioBusSystem（combat/boss -> sfx -> compressor -> master）输出；
 * - 绝不直连 ctx.destination，绝不重复乘算 masterVolume；
 * - 内置音效优先级、并发上限、低优先级抢占、攻击实例去重与活动音轨生命周期清理；
 * - 支持独立实例化（内部创建专属 AudioBusSystem）与挂载共享全局总线（场景切换不销毁共享 AudioContext）；
 * - 完整保留 CF-01A BOSS 音效去重逻辑及原有 20 个音效的波形设计。
 */
export class CombatAudioManager implements ICombatAudio {
  public readonly isTemporaryProceduralAudio = true as const;

  private readonly ownedBus: AudioBusSystem;
  private externalBus: AudioBusSystem | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private noiseSampleRate = 0;
  private paused = false;
  private disposed = false;
  private legacyUnlocked = false;
  private synthOutputBus: AudioNode | null = null;
  private synthVoice: ActiveVoiceEntry | null = null;

  private readonly lastPlayedAtMs = new Map<CombatSoundEvent, number>();
  private readonly playCounts = new Map<CombatSoundEvent, number>();
  private readonly seenAttackInstances: string[] = [];
  private readonly seenAttackInstanceSet = new Set<string>();
  private readonly activeVoices: ActiveVoiceEntry[] = [];
  private totalPlays = 0;
  private droppedPlays = 0;
  private preemptedVoices = 0;
  private lastRejectionReason: SoundRejectionReason | null = null;

  constructor(initialVolume = 0.55) {
    const safeVol = sanitizeAudioVolume(initialVolume, 0.55);
    this.ownedBus = new AudioBusSystem({
      master: safeVol,
      sfx: 1.0,
      boss: 1.0,
    });
  }

  private get activeBus(): AudioBusSystem {
    return this.externalBus ?? this.ownedBus;
  }

  /** @internal 兼容历史测试直接注入 mock AudioContext 的属性访问器 */
  get audioCtx(): AudioContext | null {
    return this.activeBus.getAudioContext();
  }

  set audioCtx(ctx: AudioContext | null) {
    if (ctx) {
      this.activeBus.attachContext(ctx, false);
    }
  }

  /** @internal 兼容历史测试直接设置 unlocked 的属性访问器 */
  get unlocked(): boolean {
    return this.activeBus.isUnlocked() || this.legacyUnlocked;
  }

  set unlocked(value: boolean) {
    this.legacyUnlocked = Boolean(value);
  }

  attachBus(bus: AudioBusSystem): void {
    if (this.disposed) return;
    if (this.externalBus === bus) return;
    this.stopTransientVoices();
    this.externalBus = bus;
    this.noiseBuffer = null;
    this.noiseSampleRate = 0;
  }

  detachBus(): void {
    if (!this.externalBus) return;
    this.stopTransientVoices();
    this.externalBus = null;
    this.noiseBuffer = null;
    this.noiseSampleRate = 0;
  }

  getBusSystem(): AudioBusSystem {
    return this.activeBus;
  }

  /**
   * 应在首次用户点击、按键或触屏手势中调用，满足桌面与移动端浏览器自动播放策略限制。
   */
  unlock(): boolean {
    if (this.disposed) return false;
    return this.activeBus.unlock();
  }

  setMasterVolume(volume: number): void {
    if (this.disposed || !Number.isFinite(volume)) return;
    this.activeBus.setVolume('master', volume);
  }

  getMasterVolume(): number {
    return this.activeBus.getVolume('master');
  }

  setMuted(muted: boolean): void {
    if (this.disposed) return;
    this.activeBus.setMuted(muted);
    if (muted) {
      this.stopTransientVoices();
    }
  }

  isMuted(): boolean {
    return this.activeBus.isMuted();
  }

  setPaused(paused: boolean): void {
    if (this.disposed) return;
    this.paused = Boolean(paused);
    if (this.paused) {
      this.stopTransientVoices();
    }
  }

  isPaused(): boolean {
    return this.paused;
  }

  getPlayCount(event?: CombatSoundEvent): number {
    if (!event) return this.totalPlays;
    return this.playCounts.get(event) ?? 0;
  }

  getDroppedCount(): number {
    return this.droppedPlays;
  }

  getPreemptedCount(): number {
    return this.preemptedVoices;
  }

  getLastRejectionReason(): SoundRejectionReason | null {
    return this.lastRejectionReason;
  }

  getActiveVoiceCount(): number {
    this.pruneExpiredVoices(this.nowMs());
    return this.activeVoices.length;
  }

  getSoundPriority(event: CombatSoundEvent, options?: CombatSoundPlayOptions): CombatSoundPriority {
    if (options?.priority) return options.priority;
    if (options?.isFinisher) return 'critical';
    return COMBAT_SOUND_REGISTRY[event].priority;
  }

  resetHistory(): void {
    this.lastPlayedAtMs.clear();
    this.playCounts.clear();
    this.seenAttackInstances.length = 0;
    this.seenAttackInstanceSet.clear();
    this.totalPlays = 0;
    this.droppedPlays = 0;
    this.preemptedVoices = 0;
    this.lastRejectionReason = null;
  }

  stopTransientVoices(): void {
    for (let i = 0; i < this.activeVoices.length; i += 1) {
      this.terminateVoice(this.activeVoices[i]);
    }
    this.activeVoices.length = 0;
  }

  play(event: CombatSoundEvent, options: CombatSoundPlayOptions = {}): boolean {
    if (this.disposed) {
      return this.reject('disposed');
    }
    if (this.paused) {
      return this.reject('paused');
    }
    if (this.activeBus.isMuted()) {
      return this.reject('muted');
    }

    const slot = COMBAT_SOUND_REGISTRY[event];
    if (this.activeBus.getEffectiveBusGain(slot.bus) <= 0.001) {
      return this.reject('zero_volume');
    }

    const nowMs = this.nowMs();
    this.pruneExpiredVoices(nowMs);

    // 同一攻击实例多目标 AOE 去重（仅在调用方显式传递 attackInstanceId 时启用，不影响连续普攻）
    if (options.attackInstanceId) {
      const dedupKey = `${event}:${options.attackInstanceId}`;
      if (this.seenAttackInstanceSet.has(dedupKey)) {
        return this.reject('duplicate_attack_instance');
      }
      this.seenAttackInstanceSet.add(dedupKey);
      this.seenAttackInstances.push(dedupKey);
      if (this.seenAttackInstances.length > COMBAT_AUDIO_CONCURRENCY_LIMITS.attackInstanceHistoryLimit) {
        const oldest = this.seenAttackInstances.shift();
        if (oldest) this.seenAttackInstanceSet.delete(oldest);
      }
    }

    const priority = this.getSoundPriority(event, options);
    const weight = SOUND_PRIORITY_WEIGHT[priority];

    // 冷却防刷频（高/关键优先级在保护期内仍遵守事件冷却，防止同一帧叠加爆音）
    const prevMs = this.lastPlayedAtMs.get(event);
    if (prevMs !== undefined && nowMs - prevMs < slot.minIntervalMs) {
      return this.reject('cooldown');
    }

    // 并发控制与低优先级抢占（保证 BOSS 预警、暴击、终结技不被普通攻击挤掉）
    if (!this.ensureVoiceSlot(slot.bus, event, weight)) {
      return this.reject('concurrency_limit');
    }

    this.lastPlayedAtMs.set(event, nowMs);
    this.totalPlays += 1;
    this.playCounts.set(event, (this.playCounts.get(event) ?? 0) + 1);
    this.lastRejectionReason = null;

    // 预估虚拟音轨时长（即使在无 Web Audio 的 Node 单测中也能准确检验并发与抢占策略）
    const estDurationMs = this.estimateDurationMs(event);
    const voiceEntry: ActiveVoiceEntry = {
      event,
      bus: slot.bus,
      priorityWeight: weight,
      startedAtMs: nowMs,
      stopAtMs: nowMs + estDurationMs,
      nodes: [],
      sources: [],
      stopped: false,
    };
    this.activeVoices.push(voiceEntry);

    // 仅在浏览器已解锁且存在可用 AudioContext 时真实发声
    if (!this.unlocked) {
      return true;
    }
    const ctx = this.activeBus.ensureAudioContext();
    const targetBusNode = this.activeBus.getBusNode(slot.bus);
    if (!ctx || !targetBusNode || ctx.state === 'closed') {
      return true;
    }
    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => {});
    }

    // 音量由 AudioBusSystem 统一乘算（Master * SFX * [Boss]），此处仅应用单次 gainScale（禁止重复乘算）
    const gainScale = Math.max(0.1, Math.min(1, options.gainScale ?? 1));
    try {
      this.synthesizePlaceholder(ctx, targetBusNode, voiceEntry, event, gainScale, options);
    } catch {
      // 音频异常绝不中断游戏主循环
      this.terminateVoice(voiceEntry);
    }
    return true;
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.stopTransientVoices();
    this.lastPlayedAtMs.clear();
    this.seenAttackInstances.length = 0;
    this.seenAttackInstanceSet.clear();
    this.noiseBuffer = null;
    this.noiseSampleRate = 0;
    this.externalBus = null;
    this.ownedBus.dispose();
  }

  private nowMs(): number {
    return typeof performance !== 'undefined' ? performance.now() : Date.now();
  }

  private reject(reason: SoundRejectionReason): false {
    this.lastRejectionReason = reason;
    this.droppedPlays += 1;
    return false;
  }

  private estimateDurationMs(event: CombatSoundEvent): number {
    switch (event) {
      case 'boss_death':
        return 760;
      case 'boss_roar':
        return 660;
      case 'boss_awakening':
        return 580;
      case 'skill_fortitude':
      case 'skill_berserk':
        return 560;
      case 'boss_water_wave':
        return 440;
      case 'skill_azure_thrust':
      case 'skill_shield_bash':
        return 320;
      case 'boss_tail_sweep':
        return 300;
      case 'heavy_release':
      case 'shield_block':
      case 'boss_telegraph_warn':
        return 220;
      default:
        return 160;
    }
  }

  private pruneExpiredVoices(nowMs: number): void {
    for (let i = this.activeVoices.length - 1; i >= 0; i -= 1) {
      const v = this.activeVoices[i];
      if (v.stopped || nowMs >= v.stopAtMs) {
        if (!v.stopped && v.sources.length === 0) {
          v.stopped = true;
        }
        if (v.stopped) {
          this.activeVoices.splice(i, 1);
        } else if (nowMs >= v.stopAtMs + 60) {
          this.terminateVoice(v);
          this.activeVoices.splice(i, 1);
        }
      }
    }
  }

  private ensureVoiceSlot(
    bus: CombatSoundRouteBus,
    event: CombatSoundEvent,
    incomingWeight: number,
  ): boolean {
    const isNormalHit = event === 'sword_hit';
    if (isNormalHit) {
      let hitCount = 0;
      for (const v of this.activeVoices) {
        if (v.event === 'sword_hit' && !v.stopped) hitCount += 1;
      }
      if (hitCount >= COMBAT_AUDIO_CONCURRENCY_LIMITS.maxNormalHitVoices) {
        if (incomingWeight <= SOUND_PRIORITY_WEIGHT.normal) {
          return false;
        }
        if (!this.preemptLowestVoice(incomingWeight, (v) => v.event === 'sword_hit')) {
          return false;
        }
      }
    }

    if (bus === 'boss') {
      let bossCount = 0;
      for (const v of this.activeVoices) {
        if (v.bus === 'boss' && !v.stopped) bossCount += 1;
      }
      if (bossCount >= COMBAT_AUDIO_CONCURRENCY_LIMITS.maxBossVoices) {
        if (!this.preemptLowestVoice(incomingWeight, (v) => v.bus === 'boss')) {
          return false;
        }
      }
    }

    if (this.activeVoices.length >= COMBAT_AUDIO_CONCURRENCY_LIMITS.maxConcurrentVoices) {
      return this.preemptLowestVoice(incomingWeight);
    }

    return true;
  }

  private preemptLowestVoice(
    incomingWeight: number,
    predicate?: (entry: ActiveVoiceEntry) => boolean,
  ): boolean {
    let victimIdx = -1;
    let lowestWeight = Infinity;
    let oldestStart = Infinity;

    for (let i = 0; i < this.activeVoices.length; i += 1) {
      const v = this.activeVoices[i];
      if (v.stopped) continue;
      if (predicate && !predicate(v)) continue;
      if (v.priorityWeight < lowestWeight || (v.priorityWeight === lowestWeight && v.startedAtMs < oldestStart)) {
        lowestWeight = v.priorityWeight;
        oldestStart = v.startedAtMs;
        victimIdx = i;
      }
    }

    if (victimIdx < 0) return false;
    // 不允许低优先级音效打断更高优先级音效；同级高/关键音允许替换最老同级音
    if (incomingWeight < lowestWeight) return false;
    if (incomingWeight === lowestWeight && incomingWeight < SOUND_PRIORITY_WEIGHT.high) {
      return false;
    }

    const [victim] = this.activeVoices.splice(victimIdx, 1);
    this.terminateVoice(victim);
    this.preemptedVoices += 1;
    return true;
  }

  private terminateVoice(entry: ActiveVoiceEntry): void {
    if (entry.stopped) return;
    entry.stopped = true;
    for (const src of entry.sources) {
      try {
        src.onended = null;
        src.stop();
      } catch {
        // 忽略已停止源节点异常
      }
    }
    for (const node of entry.nodes) {
      try {
        node.disconnect();
      } catch {
        // 忽略已断开节点异常
      }
    }
    entry.sources.length = 0;
    entry.nodes.length = 0;
  }

  private getOrCreateNoiseBuffer(ctx: AudioContext): AudioBuffer {
    if (this.noiseBuffer && this.noiseSampleRate === ctx.sampleRate) {
      return this.noiseBuffer;
    }
    const length = Math.floor(ctx.sampleRate * 0.25);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) {
      data[i] = Math.random() * 2 - 1;
    }
    this.noiseBuffer = buffer;
    this.noiseSampleRate = ctx.sampleRate;
    return buffer;
  }

  private synthesizePlaceholder(
    ctx: AudioContext,
    outputBus: AudioNode,
    voice: ActiveVoiceEntry,
    event: CombatSoundEvent,
    volume: number,
    options: CombatSoundPlayOptions,
  ): void {
    const t0 = ctx.currentTime;
    const comboPitch =
      options.comboStep === 3 ? 1.16 : options.comboStep === 2 ? 1.08 : 1.0;

    this.synthOutputBus = outputBus;
    this.synthVoice = voice;
    try {
      switch (event) {
        case 'sword_light': {
          const comboGain = options.comboStep === 3 ? 1.15 : options.comboStep === 2 ? 1.07 : 1.0;
          const v = volume * comboGain;
          this.playCrispBandpassNoise(ctx, t0, 0.11, 3400 * comboPitch, 1150 * comboPitch, v * 0.54, 2.5, 0.004);
          this.playCrispBandpassNoise(ctx, t0, 0.048, 5400 * comboPitch, 2600 * comboPitch, v * 0.36, 3.2, 0.003);
          this.playTone(ctx, t0, 0.095, 'triangle', 2250 * comboPitch, 1280 * comboPitch, v * 0.28);
          this.playTone(ctx, t0 + 0.004, 0.085, 'sine', 3680 * comboPitch, 2380 * comboPitch, v * 0.2);
          if (options.comboStep === 3) {
            this.playTone(ctx, t0 + 0.012, 0.14, 'triangle', 840, 380, v * 0.26);
          }
          break;
        }
        case 'heavy_charge': {
          this.playTone(ctx, t0, 0.18, 'sine', 260, 520, volume * 0.18);
          this.playTone(ctx, t0, 0.18, 'triangle', 390, 780, volume * 0.1);
          break;
        }
        case 'heavy_release': {
          this.playFilteredNoise(ctx, t0, 0.2, 880, 180, volume * 0.36);
          this.playTone(ctx, t0, 0.22, 'sawtooth', 320, 115, volume * 0.18);
          this.playTone(ctx, t0, 0.16, 'sine', 640, 290, volume * 0.14);
          break;
        }
        case 'sword_hit': {
          const heavy = Boolean(options.isHeavy);
          this.playTone(
            ctx,
            t0,
            heavy ? 0.16 : 0.09,
            'triangle',
            heavy ? 240 : 340,
            heavy ? 72 : 110,
            volume * (heavy ? 0.34 : 0.22),
          );
          this.playFilteredNoise(
            ctx,
            t0,
            heavy ? 0.14 : 0.08,
            heavy ? 1400 : 1900,
            450,
            volume * (heavy ? 0.3 : 0.18),
          );
          break;
        }
        case 'crit_hit': {
          this.playCrispBandpassNoise(ctx, t0, 0.042, 4200, 1950, volume * 0.28, 3.0, 0.002);
          this.playTone(ctx, t0, 0.095, 'triangle', 1760 * comboPitch * 0.96, 1180, volume * 0.22);
          this.playTone(ctx, t0 + 0.005, 0.075, 'sine', 2640 * comboPitch * 0.96, 1920, volume * 0.14);
          this.playTone(ctx, t0, 0.09, 'sine', 210, 76, volume * 0.24);
          break;
        }
        case 'shield_block': {
          this.playTone(ctx, t0, 0.18, 'triangle', 920, 620, volume * 0.24);
          this.playTone(ctx, t0, 0.22, 'sine', 1380, 1120, volume * 0.16);
          break;
        }
        case 'player_hit': {
          this.playTone(ctx, t0, 0.14, 'sine', 180, 75, volume * 0.28);
          this.playFilteredNoise(ctx, t0, 0.1, 600, 180, volume * 0.2);
          break;
        }
        case 'dodge_whoosh': {
          this.playFilteredNoise(ctx, t0, 0.15, 760, 1650, volume * 0.2);
          break;
        }
        case 'skill_shield_bash': {
          this.playTone(ctx, t0, 0.22, 'sawtooth', 165, 58, volume * 0.34);
          this.playFilteredNoise(ctx, t0, 0.16, 1250, 280, volume * 0.32);
          this.playTone(ctx, t0 + 0.01, 0.28, 'triangle', 740, 480, volume * 0.24);
          this.playTone(ctx, t0 + 0.02, 0.32, 'sine', 1180, 860, volume * 0.16);
          break;
        }
        case 'skill_azure_thrust': {
          this.playCrispBandpassNoise(ctx, t0, 0.28, 950, 4200, volume * 0.48, 2.3, 0.005);
          this.playTone(ctx, t0, 0.18, 'sawtooth', 290, 118, volume * 0.28);
          this.playTone(ctx, t0 + 0.015, 0.24, 'triangle', 640, 2240, volume * 0.36);
          this.playTone(ctx, t0 + 0.055, 0.24, 'sine', 2520, 1280, volume * 0.3);
          this.playCrispBandpassNoise(ctx, t0 + 0.085, 0.11, 4800, 1950, volume * 0.34, 3.1, 0.004);
          break;
        }
        case 'skill_fortitude': {
          this.playTone(ctx, t0, 0.28, 'sine', 196, 130.81, volume * 0.34);
          this.playTone(ctx, t0 + 0.01, 0.44, 'triangle', 523.25, 523.25, volume * 0.32);
          this.playTone(ctx, t0 + 0.065, 0.46, 'triangle', 659.25, 659.25, volume * 0.3);
          this.playTone(ctx, t0 + 0.125, 0.54, 'triangle', 783.99, 1046.5, volume * 0.34);
          this.playTone(ctx, t0 + 0.16, 0.56, 'sine', 1567.98, 2093.0, volume * 0.26);
          this.playCrispBandpassNoise(ctx, t0 + 0.02, 0.38, 1700, 4600, volume * 0.26, 3.0, 0.012);
          break;
        }
        case 'skill_berserk': {
          this.playCrispBandpassNoise(ctx, t0, 0.18, 2800, 5600, volume * 0.36, 3.4, 0.004);
          this.playTone(ctx, t0 + 0.01, 0.24, 'sine', 1760, 2640, volume * 0.32);
          this.playTone(ctx, t0 + 0.03, 0.28, 'triangle', 2640, 1980, volume * 0.26);
          this.playTone(ctx, t0 + 0.04, 0.46, 'sawtooth', 146.83, 293.66, volume * 0.32);
          this.playTone(ctx, t0 + 0.1, 0.44, 'triangle', 293.66, 587.33, volume * 0.3);
          this.playTone(ctx, t0 + 0.16, 0.42, 'sine', 440, 880, volume * 0.28);
          this.playCrispBandpassNoise(ctx, t0 + 0.08, 0.34, 680, 2600, volume * 0.3, 1.8, 0.01);
          break;
        }
        case 'boss_awakening': {
          this.playFilteredNoise(ctx, t0, 0.45, 340, 920, volume * 0.34);
          this.playTone(ctx, t0, 0.55, 'sawtooth', 120, 62, volume * 0.28);
          this.playTone(ctx, t0 + 0.12, 0.45, 'triangle', 180, 95, volume * 0.22);
          break;
        }
        case 'boss_telegraph_warn': {
          const skillMode = options.comboStep ?? 1;
          if (skillMode === 3) {
            this.playTone(ctx, t0, 0.18, 'sine', 380, 760, volume * 0.24);
            this.playTone(ctx, t0 + 0.05, 0.15, 'triangle', 540, 960, volume * 0.16);
          } else if (skillMode === 2) {
            this.playTone(ctx, t0, 0.16, 'triangle', 260, 560, volume * 0.26);
            this.playFilteredNoise(ctx, t0, 0.14, 500, 1200, volume * 0.18);
          } else {
            this.playTone(ctx, t0, 0.14, 'sawtooth', 340, 680, volume * 0.24);
            this.playTone(ctx, t0 + 0.03, 0.11, 'triangle', 680, 920, volume * 0.14);
          }
          break;
        }
        case 'boss_bite': {
          this.playTone(ctx, t0, 0.14, 'sawtooth', 220, 65, volume * 0.34);
          this.playFilteredNoise(ctx, t0, 0.11, 1450, 320, volume * 0.3);
          break;
        }
        case 'boss_tail_sweep': {
          this.playFilteredNoise(ctx, t0, 0.28, 420, 1320, volume * 0.34);
          this.playTone(ctx, t0, 0.24, 'triangle', 175, 72, volume * 0.24);
          break;
        }
        case 'boss_water_wave': {
          this.playFilteredNoise(ctx, t0, 0.42, 620, 180, volume * 0.38);
          this.playTone(ctx, t0, 0.38, 'sine', 240, 78, volume * 0.28);
          break;
        }
        case 'boss_hit': {
          const heavy = Boolean(options.isHeavy);
          this.playTone(ctx, t0, heavy ? 0.18 : 0.11, 'triangle', heavy ? 170 : 210, 58, volume * (heavy ? 0.34 : 0.22));
          break;
        }
        case 'boss_roar': {
          this.playTone(ctx, t0, 0.62, 'sawtooth', 165, 58, volume * 0.34);
          this.playTone(ctx, t0 + 0.08, 0.52, 'triangle', 260, 102, volume * 0.24);
          this.playFilteredNoise(ctx, t0, 0.5, 520, 220, volume * 0.26);
          break;
        }
        case 'boss_death': {
          this.playTone(ctx, t0, 0.72, 'sawtooth', 145, 42, volume * 0.34);
          this.playFilteredNoise(ctx, t0 + 0.1, 0.55, 880, 180, volume * 0.3);
          break;
        }
      }
    } finally {
      this.synthOutputBus = null;
      this.synthVoice = null;
    }
  }

  private playTone(
    ctx: AudioContext,
    startTime: number,
    durationSec: number,
    type: OscillatorType,
    startFreq: number,
    endFreq: number,
    peakGain: number,
  ): void {
    const outputBus = this.synthOutputBus;
    const voice = this.synthVoice;
    if (!outputBus || !voice) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(startFreq, startTime);
    osc.frequency.exponentialRampToValueAtTime(Math.max(30, endFreq), startTime + durationSec);

    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(peakGain, startTime + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + durationSec);

    osc.connect(gain);
    gain.connect(outputBus);
    voice.sources.push(osc);
    voice.nodes.push(osc, gain);
    osc.onended = () => {
      try {
        osc.disconnect();
        gain.disconnect();
      } catch {
        // 忽略断开异常
      }
    };
    osc.start(startTime);
    osc.stop(startTime + durationSec + 0.01);
  }

  private playFilteredNoise(
    ctx: AudioContext,
    startTime: number,
    durationSec: number,
    startFreq: number,
    endFreq: number,
    peakGain: number,
  ): void {
    const outputBus = this.synthOutputBus;
    const voice = this.synthVoice;
    if (!outputBus || !voice) return;
    const src = ctx.createBufferSource();
    src.buffer = this.getOrCreateNoiseBuffer(ctx);

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.setValueAtTime(1.4, startTime);
    filter.frequency.setValueAtTime(startFreq, startTime);
    filter.frequency.exponentialRampToValueAtTime(Math.max(80, endFreq), startTime + durationSec);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(peakGain, startTime + 0.014);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + durationSec);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(outputBus);
    voice.sources.push(src);
    voice.nodes.push(src, filter, gain);
    src.onended = () => {
      try {
        src.disconnect();
        filter.disconnect();
        gain.disconnect();
      } catch {
        // 忽略断开异常
      }
    };
    src.start(startTime);
    src.stop(startTime + durationSec + 0.01);
  }

  private playCrispBandpassNoise(
    ctx: AudioContext,
    startTime: number,
    durationSec: number,
    startFreq: number,
    endFreq: number,
    peakGain: number,
    q: number,
    attackSec: number,
  ): void {
    const outputBus = this.synthOutputBus;
    const voice = this.synthVoice;
    if (!outputBus || !voice) return;
    const src = ctx.createBufferSource();
    src.buffer = this.getOrCreateNoiseBuffer(ctx);

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.setValueAtTime(q, startTime);
    filter.frequency.setValueAtTime(startFreq, startTime);
    filter.frequency.exponentialRampToValueAtTime(Math.max(120, endFreq), startTime + durationSec);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(peakGain, startTime + Math.max(0.002, attackSec));
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + durationSec);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(outputBus);
    voice.sources.push(src);
    voice.nodes.push(src, filter, gain);
    src.onended = () => {
      try {
        src.disconnect();
        filter.disconnect();
        gain.disconnect();
      } catch {
        // 忽略断开异常
      }
    };
    src.start(startTime);
    src.stop(startTime + durationSec + 0.01);
  }
}
