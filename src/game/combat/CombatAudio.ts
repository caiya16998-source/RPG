/**
 * 战斗音效事件类型（PHASE 04-C 统一可扩展接口）
 * 当前全部为明确标注“待替换为正式商业音频”的 Web Audio API 程序化占位合成，
 * 未来正式 .ogg / .mp3 资产就绪后，只需在 manifest.json 开启 externalEnabled 并在本模块挂接音频缓冲区解码即可无缝替换。
 */
export type CombatSoundEvent =
  | 'sword_light'
  | 'heavy_charge'
  | 'heavy_release'
  | 'sword_hit'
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

export interface CombatSoundPlayOptions {
  /** 连击段数（1/2/3），用于轻微错开音高让三连击更有节奏层次 */
  comboStep?: number;
  /** 是否为重攻击（用于区分命中或挥砍音效厚度） */
  isHeavy?: boolean;
  /** 单次增益缩放 0..1 */
  gainScale?: number;
}

export interface CombatSoundSlotDescriptor {
  readonly event: CombatSoundEvent;
  readonly manifestKey: string;
  readonly label: string;
  readonly replaceableByUrl: string;
  readonly minIntervalMs: number;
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
    isTemporaryProceduralAudio: true,
  },
  heavy_charge: {
    event: 'heavy_charge',
    manifestKey: 'sfx_heavy_charge',
    label: '重击蓄力音效（临时程序化占位）',
    replaceableByUrl: '/assets/audio/sfx/heavy_charge.ogg',
    minIntervalMs: 180,
    isTemporaryProceduralAudio: true,
  },
  heavy_release: {
    event: 'heavy_release',
    manifestKey: 'sfx_heavy_release',
    label: '重击释放音效（临时程序化占位）',
    replaceableByUrl: '/assets/audio/sfx/heavy_release.ogg',
    minIntervalMs: 140,
    isTemporaryProceduralAudio: true,
  },
  sword_hit: {
    event: 'sword_hit',
    manifestKey: 'sfx_sword_hit',
    label: '剑刃命中音效（临时程序化占位）',
    replaceableByUrl: '/assets/audio/sfx/sword_hit.ogg',
    minIntervalMs: 50,
    isTemporaryProceduralAudio: true,
  },
  shield_block: {
    event: 'shield_block',
    manifestKey: 'sfx_shield_block',
    label: '盾牌格挡音效（临时程序化占位）',
    replaceableByUrl: '/assets/audio/sfx/shield_block.ogg',
    minIntervalMs: 80,
    isTemporaryProceduralAudio: true,
  },
  player_hit: {
    event: 'player_hit',
    manifestKey: 'sfx_player_hit',
    label: '角色受击音效（临时程序化占位）',
    replaceableByUrl: '/assets/audio/sfx/player_hit.ogg',
    minIntervalMs: 90,
    isTemporaryProceduralAudio: true,
  },
  dodge_whoosh: {
    event: 'dodge_whoosh',
    manifestKey: 'sfx_dodge_whoosh',
    label: '闪避动作音效（临时程序化占位）',
    replaceableByUrl: '/assets/audio/sfx/dodge_whoosh.ogg',
    minIntervalMs: 120,
    isTemporaryProceduralAudio: true,
  },
  skill_shield_bash: {
    event: 'skill_shield_bash',
    manifestKey: 'sfx_skill_shield_bash',
    label: '技能·盾击重撞音效（临时程序化占位）',
    replaceableByUrl: '/assets/audio/sfx/skill_shield_bash.ogg',
    minIntervalMs: 160,
    isTemporaryProceduralAudio: true,
  },
  skill_azure_thrust: {
    event: 'skill_azure_thrust',
    manifestKey: 'sfx_skill_azure_thrust',
    label: '技能·突刺疾冲穿刺音效（临时程序化占位）',
    replaceableByUrl: '/assets/audio/sfx/skill_azure_thrust.ogg',
    minIntervalMs: 160,
    isTemporaryProceduralAudio: true,
  },
  skill_fortitude: {
    event: 'skill_fortitude',
    manifestKey: 'sfx_skill_fortitude',
    label: '技能·坚毅护盾结界音效（临时程序化占位）',
    replaceableByUrl: '/assets/audio/sfx/skill_fortitude.ogg',
    minIntervalMs: 240,
    isTemporaryProceduralAudio: true,
  },
  skill_berserk: {
    event: 'skill_berserk',
    manifestKey: 'sfx_skill_berserk',
    label: '技能·狂暴浅红气泡与深红圣剑觉醒音效（临时程序化占位）',
    replaceableByUrl: '/assets/audio/sfx/skill_berserk.ogg',
    minIntervalMs: 240,
    isTemporaryProceduralAudio: true,
  },
  boss_awakening: {
    event: 'boss_awakening',
    manifestKey: 'sfx_boss_awakening',
    label: '深湖巨鳄登场水浪咆哮（临时程序化占位）',
    replaceableByUrl: '/assets/audio/sfx/boss_awakening.ogg',
    minIntervalMs: 400,
    isTemporaryProceduralAudio: true,
  },
  boss_telegraph_warn: {
    event: 'boss_telegraph_warn',
    manifestKey: 'sfx_boss_telegraph_warn',
    label: 'BOSS 招式蓄力终段预警提示音（临时程序化占位）',
    replaceableByUrl: '/assets/audio/sfx/boss_telegraph_warn.ogg',
    minIntervalMs: 140,
    isTemporaryProceduralAudio: true,
  },
  boss_bite: {
    event: 'boss_bite',
    manifestKey: 'sfx_boss_bite',
    label: '巨鳄撕咬重颚闭合音效（临时程序化占位）',
    replaceableByUrl: '/assets/audio/sfx/boss_bite.ogg',
    minIntervalMs: 180,
    isTemporaryProceduralAudio: true,
  },
  boss_tail_sweep: {
    event: 'boss_tail_sweep',
    manifestKey: 'sfx_boss_tail_sweep',
    label: '巨尾横扫破风扫水音效（临时程序化占位）',
    replaceableByUrl: '/assets/audio/sfx/boss_tail_sweep.ogg',
    minIntervalMs: 220,
    isTemporaryProceduralAudio: true,
  },
  boss_water_wave: {
    event: 'boss_water_wave',
    manifestKey: 'sfx_boss_water_wave',
    label: '深湖水浪冲击波音效（临时程序化占位）',
    replaceableByUrl: '/assets/audio/sfx/boss_water_wave.ogg',
    minIntervalMs: 260,
    isTemporaryProceduralAudio: true,
  },
  boss_hit: {
    event: 'boss_hit',
    manifestKey: 'sfx_boss_hit',
    label: '深湖巨鳄重甲受击音效（临时程序化占位）',
    replaceableByUrl: '/assets/audio/sfx/boss_hit.ogg',
    minIntervalMs: 70,
    isTemporaryProceduralAudio: true,
  },
  boss_roar: {
    event: 'boss_roar',
    manifestKey: 'sfx_boss_roar',
    label: '深湖巨鳄狂暴咆哮音效（临时程序化占位）',
    replaceableByUrl: '/assets/audio/sfx/boss_roar.ogg',
    minIntervalMs: 400,
    isTemporaryProceduralAudio: true,
  },
  boss_death: {
    event: 'boss_death',
    manifestKey: 'sfx_boss_death',
    label: '深湖巨鳄击败消散音效（临时程序化占位）',
    replaceableByUrl: '/assets/audio/sfx/boss_death.ogg',
    minIntervalMs: 500,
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

interface WebAudioWindowLike {
  AudioContext?: typeof AudioContext;
  webkitAudioContext?: typeof AudioContext;
}

/**
 * 轻量零依赖战斗音效管理器（CombatAudioManager）：
 * - 完整预留 7 类核心战斗音效接口并显式标记为临时程序化占位；
 * - 支持音量调节、静音开关、按事件冷却防刷频（防多目标或连点爆音）；
 * - 自动兼容浏览器音频自动播放策略（仅在首次用户交互 unlock 后懒初始化/恢复 AudioContext）；
 * - 兼容 PC / 手机端及无 AudioContext 的 Node 自动化测试环境，卸载时彻底关闭并释放资源。
 */
export class CombatAudioManager implements ICombatAudio {
  public readonly isTemporaryProceduralAudio = true as const;

  private audioCtx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private masterVolume = 0.55;
  private muted = false;
  private unlocked = false;
  private disposed = false;

  private readonly lastPlayedAtMs = new Map<CombatSoundEvent, number>();
  private readonly playCounts = new Map<CombatSoundEvent, number>();
  private totalPlays = 0;

  constructor(initialVolume = 0.55) {
    this.masterVolume = Math.max(0, Math.min(1, initialVolume));
  }

  /**
   * 应在首次用户点击、按键或触屏手势中调用，满足桌面与移动端浏览器自动播放策略限制。
   */
  unlock(): boolean {
    if (this.disposed) return false;
    this.unlocked = true;
    const ctx = this.ensureAudioContext();
    if (!ctx) return false;
    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => {
        // 浏览器未授权手势上下文时静默降级，等待下一次交互
      });
    }
    return true;
  }

  setMasterVolume(volume: number): void {
    if (!Number.isFinite(volume)) return;
    this.masterVolume = Math.max(0, Math.min(1, volume));
  }

  getMasterVolume(): number {
    return this.masterVolume;
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
  }

  isMuted(): boolean {
    return this.muted;
  }

  getPlayCount(event?: CombatSoundEvent): number {
    if (!event) return this.totalPlays;
    return this.playCounts.get(event) ?? 0;
  }

  resetHistory(): void {
    this.lastPlayedAtMs.clear();
    this.playCounts.clear();
    this.totalPlays = 0;
  }

  play(event: CombatSoundEvent, options: CombatSoundPlayOptions = {}): boolean {
    if (this.disposed || this.muted || this.masterVolume <= 0.001) {
      return false;
    }

    const slot = COMBAT_SOUND_REGISTRY[event];
    const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const prevMs = this.lastPlayedAtMs.get(event);
    if (prevMs !== undefined && nowMs - prevMs < slot.minIntervalMs) {
      return false;
    }

    this.lastPlayedAtMs.set(event, nowMs);
    this.totalPlays += 1;
    this.playCounts.set(event, (this.playCounts.get(event) ?? 0) + 1);

    // 仅在浏览器已解锁且存在 Web Audio 环境时发声；无音频上下文（如 Node 单测）仍安全返回 true
    if (!this.unlocked) {
      return true;
    }
    const ctx = this.ensureAudioContext();
    if (!ctx || ctx.state === 'closed') {
      return true;
    }
    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => {});
    }

    const gainScale = Math.max(0.1, Math.min(1, options.gainScale ?? 1)) * this.masterVolume;
    this.synthesizePlaceholder(ctx, event, gainScale, options);
    return true;
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.lastPlayedAtMs.clear();
    this.noiseBuffer = null;
    if (this.audioCtx) {
      const ctx = this.audioCtx;
      this.audioCtx = null;
      if (ctx.state !== 'closed') {
        void ctx.close().catch(() => {});
      }
    }
  }

  private ensureAudioContext(): AudioContext | null {
    if (this.disposed) return null;
    if (this.audioCtx) return this.audioCtx;
    if (typeof window === 'undefined') return null;
    const w = window as unknown as WebAudioWindowLike;
    const Ctor = w.AudioContext ?? w.webkitAudioContext;
    if (!Ctor) return null;
    try {
      this.audioCtx = new Ctor();
      return this.audioCtx;
    } catch {
      return null;
    }
  }

  private getOrCreateNoiseBuffer(ctx: AudioContext): AudioBuffer {
    if (this.noiseBuffer && this.noiseBuffer.sampleRate === ctx.sampleRate) {
      return this.noiseBuffer;
    }
    const length = Math.floor(ctx.sampleRate * 0.25);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) {
      data[i] = Math.random() * 2 - 1;
    }
    this.noiseBuffer = buffer;
    return buffer;
  }

  private synthesizePlaceholder(
    ctx: AudioContext,
    event: CombatSoundEvent,
    volume: number,
    options: CombatSoundPlayOptions,
  ): void {
    const t0 = ctx.currentTime;
    const comboPitch =
      options.comboStep === 3 ? 1.16 : options.comboStep === 2 ? 1.08 : 1.0;

    switch (event) {
      case 'sword_light': {
        // 更清脆、略响亮的刀剑劈砍三连击：高锐度破风刀锋 + 金属刃鸣泛音 + 瞬态劈砍声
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
        // 厚重盾面撞击低频 + 金属护盾清脆共鸣
        this.playTone(ctx, t0, 0.22, 'sawtooth', 165, 58, volume * 0.34);
        this.playFilteredNoise(ctx, t0, 0.16, 1250, 280, volume * 0.32);
        this.playTone(ctx, t0 + 0.01, 0.28, 'triangle', 740, 480, volume * 0.24);
        this.playTone(ctx, t0 + 0.02, 0.32, 'sine', 1180, 860, volume * 0.16);
        break;
      }
      case 'skill_azure_thrust': {
        // 技能·突刺专属音效：超高速破空风裂 + 凌厉剑锋穿刺长鸣 + 中段钢刃爆鸣
        this.playCrispBandpassNoise(ctx, t0, 0.28, 950, 4200, volume * 0.48, 2.3, 0.005);
        this.playTone(ctx, t0, 0.18, 'sawtooth', 290, 118, volume * 0.28);
        this.playTone(ctx, t0 + 0.015, 0.24, 'triangle', 640, 2240, volume * 0.36);
        this.playTone(ctx, t0 + 0.055, 0.24, 'sine', 2520, 1280, volume * 0.3);
        this.playCrispBandpassNoise(ctx, t0 + 0.085, 0.11, 4800, 1950, volume * 0.34, 3.1, 0.004);
        break;
      }
      case 'skill_fortitude': {
        // 技能·坚毅专属音效：圣盾结界沉稳落锁 + 晶莹圣洁上升钟鸣 + 护体气泡展开共鸣
        this.playTone(ctx, t0, 0.28, 'sine', 196, 130.81, volume * 0.34);
        this.playTone(ctx, t0 + 0.01, 0.44, 'triangle', 523.25, 523.25, volume * 0.32);
        this.playTone(ctx, t0 + 0.065, 0.46, 'triangle', 659.25, 659.25, volume * 0.3);
        this.playTone(ctx, t0 + 0.125, 0.54, 'triangle', 783.99, 1046.5, volume * 0.34);
        this.playTone(ctx, t0 + 0.16, 0.56, 'sine', 1567.98, 2093.0, volume * 0.26);
        this.playCrispBandpassNoise(ctx, t0 + 0.02, 0.38, 1700, 4600, volume * 0.26, 3.0, 0.012);
        break;
      }
      case 'skill_berserk': {
        // 技能·狂暴专属音效：深红圣剑拔鞘清冽剑鸣 + 浅红能量气泡充盈涌动 + 战意强音爆发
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
        // 蓄力终段短促升调警示音（1=撕咬尖锐警示、2=尾扫中低频蓄势、3=水浪清亮聚水共鸣）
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
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(startFreq, startTime);
    osc.frequency.exponentialRampToValueAtTime(Math.max(30, endFreq), startTime + durationSec);

    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(peakGain, startTime + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + durationSec);

    osc.connect(gain);
    gain.connect(ctx.destination);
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
    gain.connect(ctx.destination);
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
    gain.connect(ctx.destination);
    src.start(startTime);
    src.stop(startTime + durationSec + 0.01);
  }
}
