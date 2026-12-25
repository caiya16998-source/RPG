import type { AudioBusSystem } from '../../engine/audio/AudioBusSystem.ts';
import type {
  BossPerformanceStage,
  BossPerformanceVfxArchetype,
} from './BossPerformanceTypes.ts';

interface ActiveVoiceHandle {
  stop: () => void;
}

/**
 * 十境 BOSS 三段式专属战斗表演程序化 Web Audio 音效合成器：
 * - 严格接入 GlobalAudioSystem 与 AudioBusSystem 的 `boss` 总线（自动同步 Master/SFX/Boss 音量、静音、暂停、死亡与切境生命周期）；
 * - 内置高通低频清理（75Hz）与混音修整增益（0.76），与 BOSS 战专属管弦背景音乐及 `boss_performance` 闪避曲线协同融合，
 *   消除程序化音效孤立感、低频轰鸣冲突与峰值削波；
 * - 支持无头/Node 环境下安全静默运行。
 */
export const BOSS_PERFORMANCE_AUDIO_HIGHPASS_HZ = 75;
export const BOSS_PERFORMANCE_AUDIO_MIX_TRIM = 0.76;

export class BossPerformanceAudio {
  private bus: AudioBusSystem | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private activeVoices = new Set<ActiveVoiceHandle>();
  private playedCueCount = 0;
  private muted = false;
  private paused = false;

  // 共享单实例混音修整链：voices -> highpassFilter (75Hz) -> mixTrimGain (0.76) -> bossBus
  private mixStageCtx: AudioContext | null = null;
  private mixStageTargetBus: AudioNode | null = null;
  private mixStageHighpass: BiquadFilterNode | null = null;
  private mixStageTrimGain: GainNode | null = null;

  attachBus(bus: AudioBusSystem | null): void {
    if (this.bus !== bus) {
      this.teardownMixStage();
    }
    this.bus = bus;
    if (bus) {
      this.muted = bus.isMuted();
      this.paused = bus.isPaused();
    }
  }

  detachBus(): void {
    this.stopAllVoices();
    this.teardownMixStage();
    this.bus = null;
  }

  setMuted(muted: boolean): void {
    this.muted = Boolean(muted);
    if (this.muted) {
      this.stopAllVoices();
    }
  }

  setPaused(paused: boolean): void {
    this.paused = Boolean(paused);
    if (this.paused) {
      this.stopAllVoices();
    }
  }

  isMuted(): boolean {
    return this.muted || (this.bus?.isMuted() ?? false);
  }

  isPaused(): boolean {
    return this.paused || (this.bus?.isPaused() ?? false);
  }

  getActiveVoiceCount(): number {
    return this.activeVoices.size;
  }

  getPlayedCueCount(): number {
    return this.playedCueCount;
  }

  /**
   * 按 BOSS 原型、表演阶段与节拍序号播放对应层次音效。
   * 返回 true 表示节拍已合法调度（含无头安全回退）；静音、暂停或已销毁时返回 false。
   */
  playCue(
    archetype: BossPerformanceVfxArchetype,
    stage: BossPerformanceStage,
    cueIndex: number,
  ): boolean {
    if (this.isMuted() || this.isPaused()) {
      return false;
    }
    this.playedCueCount += 1;
    const ctx = this.bus?.getAudioContext() ?? null;
    const bossBus = this.bus?.getBusNode('boss') ?? null;
    if (!ctx || !bossBus || ctx.state === 'closed') {
      return true;
    }
    if (ctx.state === 'suspended') {
      this.bus?.unlock();
    }

    const out = this.ensureMixStage(ctx, bossBus);

    try {
      const intensity = stage === 'phase_3' ? 1.12 : stage === 'phase_2' ? 0.98 : 1.04;
      const t0 = ctx.currentTime + 0.01;
      switch (archetype) {
        case 's01_lake_croc':
          this.synthS01Croc(ctx, out, t0, cueIndex, intensity);
          break;
        case 's02_water_wyrm':
          this.synthS02Wyrm(ctx, out, t0, cueIndex, intensity);
          break;
        case 's03_ancient_treant':
          this.synthS03Treant(ctx, out, t0, cueIndex, intensity);
          break;
        case 's04_amber_drake':
          this.synthS04Drake(ctx, out, t0, cueIndex, intensity);
          break;
        case 's05_glacier_yeti':
          this.synthS05Yeti(ctx, out, t0, cueIndex, intensity);
          break;
        case 's06_everwinter_monarch':
          this.synthS06Monarch(ctx, out, t0, cueIndex, intensity);
          break;
        case 's07_abyss_mirror':
          this.synthS07Mirror(ctx, out, t0, cueIndex, intensity);
          break;
        case 's08_sand_behemoth':
          this.synthS08Behemoth(ctx, out, t0, cueIndex, intensity);
          break;
        case 's09_thunder_seraph':
          this.synthS09Thunder(ctx, out, t0, cueIndex, intensity);
          break;
        case 's10_star_sovereign':
          this.synthS10StarSovereign(ctx, out, t0, cueIndex, intensity);
          break;
      }
      return true;
    } catch {
      return false;
    }
  }

  stopAllVoices(): void {
    for (const handle of this.activeVoices) {
      try {
        handle.stop();
      } catch {
        // ignore stop errors
      }
    }
    this.activeVoices.clear();
  }

  dispose(): void {
    this.stopAllVoices();
    this.teardownMixStage();
    this.noiseBuffer = null;
    this.bus = null;
  }

  private ensureMixStage(ctx: AudioContext, bossBus: AudioNode): AudioNode {
    if (
      this.mixStageCtx === ctx &&
      this.mixStageTargetBus === bossBus &&
      this.mixStageHighpass &&
      this.mixStageTrimGain
    ) {
      return this.mixStageHighpass;
    }
    this.teardownMixStage();
    try {
      if (
        typeof ctx.createBiquadFilter === 'function' &&
        typeof ctx.createGain === 'function'
      ) {
        const hp = ctx.createBiquadFilter();
        hp.type = 'highpass';
        hp.frequency.setValueAtTime(BOSS_PERFORMANCE_AUDIO_HIGHPASS_HZ, ctx.currentTime);
        hp.Q.setValueAtTime(0.707, ctx.currentTime);

        const trim = ctx.createGain();
        trim.gain.setValueAtTime(BOSS_PERFORMANCE_AUDIO_MIX_TRIM, ctx.currentTime);

        hp.connect(trim);
        trim.connect(bossBus);

        this.mixStageCtx = ctx;
        this.mixStageTargetBus = bossBus;
        this.mixStageHighpass = hp;
        this.mixStageTrimGain = trim;
        return hp;
      }
    } catch {
      this.teardownMixStage();
    }
    return bossBus;
  }

  private teardownMixStage(): void {
    try {
      this.mixStageHighpass?.disconnect();
    } catch {
      // ignore
    }
    try {
      this.mixStageTrimGain?.disconnect();
    } catch {
      // ignore
    }
    this.mixStageCtx = null;
    this.mixStageTargetBus = null;
    this.mixStageHighpass = null;
    this.mixStageTrimGain = null;
  }

  // ── 10 位 BOSS 专属声音配方 ─────────────────────────────────────────────

  private synthS01Croc(
    ctx: AudioContext,
    out: AudioNode,
    t0: number,
    cueIndex: number,
    vol: number,
  ): void {
    if (cueIndex === 0) {
      // 低频水下轰鸣
      this.tone(ctx, out, 'triangle', 54, 34, t0, 1.15, 0.24 * vol);
      this.noise(ctx, out, 'lowpass', 280, 1.2, t0, 1.05, 0.14 * vol);
    } else if (cueIndex === 1) {
      // 湖水漩涡涌动
      this.noise(ctx, out, 'bandpass', 520, 1.6, t0, 0.95, 0.2 * vol, 260);
      this.tone(ctx, out, 'sine', 78, 118, t0, 0.85, 0.16 * vol);
    } else if (cueIndex === 2) {
      // 岩石碎裂 + 沉重咬合声
      this.noise(ctx, out, 'bandpass', 1450, 1.1, t0, 0.34, 0.28 * vol, 420);
      this.tone(ctx, out, 'sawtooth', 165, 36, t0 + 0.04, 0.36, 0.26 * vol);
    } else {
      // 深湖低沉咆哮
      this.tone(ctx, out, 'sawtooth', 98, 44, t0, 0.9, 0.22 * vol);
      this.tone(ctx, out, 'triangle', 64, 36, t0 + 0.05, 0.95, 0.2 * vol);
    }
  }

  private synthS02Wyrm(
    ctx: AudioContext,
    out: AudioNode,
    t0: number,
    cueIndex: number,
    vol: number,
  ): void {
    if (cueIndex === 0) {
      // 瀑布倒卷轰鸣
      this.noise(ctx, out, 'bandpass', 720, 0.9, t0, 1.2, 0.2 * vol, 1400);
    } else if (cueIndex === 1) {
      // 盘旋升腾水流呼啸
      this.tone(ctx, out, 'sine', 210, 480, t0, 0.8, 0.16 * vol);
      this.noise(ctx, out, 'bandpass', 1100, 1.4, t0, 0.75, 0.18 * vol, 560);
    } else if (cueIndex === 2) {
      // 水蛟龙吟
      this.tone(ctx, out, 'triangle', 340, 185, t0, 0.95, 0.22 * vol);
      this.tone(ctx, out, 'sine', 680, 420, t0 + 0.06, 0.75, 0.12 * vol);
    } else {
      // 水浪炸裂回落
      this.noise(ctx, out, 'lowpass', 950, 0.8, t0, 0.7, 0.24 * vol, 260);
    }
  }

  private synthS03Treant(
    ctx: AudioContext,
    out: AudioNode,
    t0: number,
    cueIndex: number,
    vol: number,
  ): void {
    if (cueIndex === 0) {
      // 古木吱呀苏醒 + 晶露微鸣
      this.tone(ctx, out, 'sawtooth', 68, 92, t0, 1.0, 0.15 * vol);
      this.tone(ctx, out, 'sine', 523.25, 659.25, t0 + 0.25, 0.65, 0.1 * vol);
    } else if (cueIndex === 1) {
      // 地脉根藤涌起
      this.tone(ctx, out, 'triangle', 95, 52, t0, 0.85, 0.22 * vol);
      this.noise(ctx, out, 'lowpass', 420, 1.0, t0, 0.75, 0.16 * vol);
    } else if (cueIndex === 2) {
      // 远古森林和弦共鸣
      this.tone(ctx, out, 'triangle', 196, 196, t0, 1.05, 0.15 * vol);
      this.tone(ctx, out, 'sine', 293.66, 293.66, t0 + 0.05, 1.0, 0.12 * vol);
      this.tone(ctx, out, 'sine', 392, 440, t0 + 0.1, 0.95, 0.1 * vol);
    } else {
      // 巨树重踏大地
      this.tone(ctx, out, 'sine', 86, 30, t0, 0.55, 0.28 * vol);
      this.noise(ctx, out, 'lowpass', 320, 1.2, t0, 0.45, 0.2 * vol);
    }
  }

  private synthS04Drake(
    ctx: AudioContext,
    out: AudioNode,
    t0: number,
    cueIndex: number,
    vol: number,
  ): void {
    if (cueIndex === 0) {
      // 峡谷岩层崩裂
      this.noise(ctx, out, 'bandpass', 1200, 1.2, t0, 0.42, 0.24 * vol, 360);
      this.tone(ctx, out, 'triangle', 110, 42, t0, 0.65, 0.22 * vol);
    } else if (cueIndex === 1) {
      // 巨翼扇动狂风
      this.noise(ctx, out, 'bandpass', 380, 1.5, t0, 0.52, 0.26 * vol, 180);
      this.noise(ctx, out, 'bandpass', 440, 1.4, t0 + 0.34, 0.46, 0.22 * vol, 160);
    } else if (cueIndex === 2) {
      // 琥珀岩龙怒吼
      this.tone(ctx, out, 'sawtooth', 260, 88, t0, 0.95, 0.22 * vol);
      this.tone(ctx, out, 'triangle', 145, 58, t0 + 0.05, 0.9, 0.2 * vol);
    } else {
      // 振翼落地震鸣
      this.tone(ctx, out, 'sine', 92, 32, t0, 0.5, 0.26 * vol);
    }
  }

  private synthS05Yeti(
    ctx: AudioContext,
    out: AudioNode,
    t0: number,
    cueIndex: number,
    vol: number,
  ): void {
    if (cueIndex === 0) {
      // 冰川断裂清脆爆裂 + 寒风呼啸
      this.noise(ctx, out, 'highpass', 1900, 1.0, t0, 0.28, 0.2 * vol);
      this.tone(ctx, out, 'sine', 2100, 1480, t0, 0.32, 0.1 * vol);
      this.noise(ctx, out, 'bandpass', 620, 2.0, t0 + 0.12, 0.95, 0.16 * vol, 920);
    } else if (cueIndex === 1) {
      // 拔起冰柱沉重蓄力
      this.tone(ctx, out, 'triangle', 74, 118, t0, 0.72, 0.22 * vol);
    } else if (cueIndex === 2) {
      // 冰柱重砸地面
      this.tone(ctx, out, 'sine', 96, 26, t0, 0.65, 0.3 * vol);
      this.noise(ctx, out, 'bandpass', 1650, 1.2, t0, 0.38, 0.25 * vol, 480);
    } else {
      // 极寒巨灵王低沉咆哮
      this.tone(ctx, out, 'sawtooth', 108, 42, t0, 0.95, 0.24 * vol);
    }
  }

  private synthS06Monarch(
    ctx: AudioContext,
    out: AudioNode,
    t0: number,
    cueIndex: number,
    vol: number,
  ): void {
    if (cueIndex === 0) {
      // 王杖叩地金属回响
      this.tone(ctx, out, 'triangle', 220, 110, t0, 0.45, 0.22 * vol);
      this.tone(ctx, out, 'sine', 660, 440, t0, 0.65, 0.14 * vol);
    } else if (cueIndex === 1) {
      // 寒霜蔓延 + 冰晶凝结
      this.noise(ctx, out, 'highpass', 2400, 1.2, t0, 0.85, 0.14 * vol);
      this.tone(ctx, out, 'sine', 1320, 1760, t0 + 0.1, 0.5, 0.09 * vol);
    } else if (cueIndex === 2) {
      // 幽寒圣咏和声（万魂跪拜）
      this.tone(ctx, out, 'triangle', 196, 196, t0, 1.25, 0.14 * vol);
      this.tone(ctx, out, 'triangle', 233.08, 233.08, t0 + 0.06, 1.2, 0.12 * vol);
      this.tone(ctx, out, 'sine', 293.66, 293.66, t0 + 0.12, 1.15, 0.11 * vol);
    } else {
      // 冰尘消散余韵
      this.noise(ctx, out, 'bandpass', 1800, 1.8, t0, 0.6, 0.14 * vol, 700);
    }
  }

  private synthS07Mirror(
    ctx: AudioContext,
    out: AudioNode,
    t0: number,
    cueIndex: number,
    vol: number,
  ): void {
    if (cueIndex === 0) {
      // 深海潮涌 + 三叉戟清鸣
      this.noise(ctx, out, 'lowpass', 620, 1.0, t0, 1.05, 0.18 * vol, 260);
      this.tone(ctx, out, 'sine', 440, 880, t0 + 0.15, 0.65, 0.13 * vol);
    } else if (cueIndex === 1) {
      // 水镜列阵晶澈泛音
      this.tone(ctx, out, 'sine', 587.33, 880, t0, 0.55, 0.12 * vol);
      this.tone(ctx, out, 'sine', 1174.66, 1318.5, t0 + 0.12, 0.55, 0.09 * vol);
    } else if (cueIndex === 2) {
      // 万镜碎裂脆响
      this.noise(ctx, out, 'highpass', 2600, 1.1, t0, 0.42, 0.2 * vol);
      this.tone(ctx, out, 'sine', 1760, 1046.5, t0, 0.3, 0.12 * vol);
      this.tone(ctx, out, 'sine', 2349, 1568, t0 + 0.08, 0.28, 0.1 * vol);
    } else {
      // 渊海君王共鸣
      this.tone(ctx, out, 'triangle', 146.83, 110, t0, 0.85, 0.2 * vol);
    }
  }

  private synthS08Behemoth(
    ctx: AudioContext,
    out: AudioNode,
    t0: number,
    cueIndex: number,
    vol: number,
  ): void {
    if (cueIndex === 0) {
      // 沙海旋涡低沉吸扯
      this.noise(ctx, out, 'bandpass', 360, 1.3, t0, 1.15, 0.22 * vol, 680);
      this.tone(ctx, out, 'triangle', 62, 40, t0, 1.0, 0.22 * vol);
    } else if (cueIndex === 1) {
      // 碎石崩塌 + 星尘泛音
      this.noise(ctx, out, 'bandpass', 980, 1.1, t0, 0.48, 0.22 * vol, 320);
      this.tone(ctx, out, 'sine', 987.77, 1480, t0 + 0.12, 0.5, 0.09 * vol);
    } else if (cueIndex === 2) {
      // 吞星巨兽超低频怒吼
      this.tone(ctx, out, 'sawtooth', 84, 28, t0, 1.05, 0.26 * vol);
      this.tone(ctx, out, 'sine', 54, 24, t0 + 0.04, 1.1, 0.24 * vol);
    } else {
      // 沙暴回落
      this.noise(ctx, out, 'lowpass', 580, 0.9, t0, 0.65, 0.2 * vol, 200);
    }
  }

  private synthS09Thunder(
    ctx: AudioContext,
    out: AudioNode,
    t0: number,
    cueIndex: number,
    vol: number,
  ): void {
    if (cueIndex === 0) {
      // 九霄烈风呼啸
      this.noise(ctx, out, 'bandpass', 780, 1.8, t0, 1.05, 0.18 * vol, 1450);
    } else if (cueIndex === 1) {
      // 电弧劈啪蓄能
      this.tone(ctx, out, 'square', 920, 1680, t0, 0.16, 0.1 * vol);
      this.tone(ctx, out, 'square', 1320, 620, t0 + 0.18, 0.18, 0.1 * vol);
      this.noise(ctx, out, 'highpass', 2800, 1.2, t0 + 0.05, 0.35, 0.16 * vol);
    } else if (cueIndex === 2) {
      // 雷霆贯落轰鸣
      this.noise(ctx, out, 'lowpass', 1200, 0.8, t0, 0.85, 0.28 * vol, 180);
      this.tone(ctx, out, 'sawtooth', 120, 32, t0, 0.72, 0.24 * vol);
    } else {
      // 神兽高亢长鸣
      this.tone(ctx, out, 'triangle', 1180, 640, t0, 0.68, 0.15 * vol);
      this.tone(ctx, out, 'sine', 1770, 960, t0 + 0.04, 0.6, 0.09 * vol);
    }
  }

  private synthS10StarSovereign(
    ctx: AudioContext,
    out: AudioNode,
    t0: number,
    cueIndex: number,
    vol: number,
  ): void {
    if (cueIndex === 0) {
      // 宇宙深沉低鸣（纯五度）
      this.tone(ctx, out, 'sine', 55, 55, t0, 1.4, 0.2 * vol);
      this.tone(ctx, out, 'triangle', 110, 165, t0 + 0.1, 1.25, 0.14 * vol);
    } else if (cueIndex === 1) {
      // 创世星轮晶澈星铃
      this.tone(ctx, out, 'sine', 528, 792, t0, 0.75, 0.12 * vol);
      this.tone(ctx, out, 'sine', 1056, 1584, t0 + 0.14, 0.7, 0.09 * vol);
    } else if (cueIndex === 2) {
      // 万界归位神圣和弦
      this.tone(ctx, out, 'triangle', 261.63, 261.63, t0, 1.35, 0.14 * vol);
      this.tone(ctx, out, 'sine', 392.0, 392.0, t0 + 0.06, 1.3, 0.13 * vol);
      this.tone(ctx, out, 'sine', 523.25, 659.25, t0 + 0.12, 1.2, 0.11 * vol);
    } else {
      // 星穹裁决余韵
      this.tone(ctx, out, 'sine', 783.99, 523.25, t0, 0.9, 0.12 * vol);
      this.noise(ctx, out, 'bandpass', 1600, 2.0, t0, 0.7, 0.1 * vol, 900);
    }
  }

  // ── 基础 Web Audio 节点工具（严格自动断开回收） ─────────────────────────

  private tone(
    ctx: AudioContext,
    out: AudioNode,
    type: OscillatorType,
    startFreq: number,
    endFreq: number,
    t0: number,
    durationSec: number,
    peakGain: number,
  ): void {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(20, startFreq), t0);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), t0 + durationSec);

    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.linearRampToValueAtTime(Math.max(0.001, peakGain), t0 + Math.min(0.06, durationSec * 0.2));
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + durationSec);

    osc.connect(gain);
    gain.connect(out);

    const handle: ActiveVoiceHandle = {
      stop: () => {
        try {
          osc.stop();
        } catch {
          // already stopped
        }
        try {
          osc.disconnect();
          gain.disconnect();
        } catch {
          // ignore
        }
      },
    };
    this.activeVoices.add(handle);
    osc.onended = () => {
      this.activeVoices.delete(handle);
      try {
        osc.disconnect();
        gain.disconnect();
      } catch {
        // ignore
      }
    };
    osc.start(t0);
    osc.stop(t0 + durationSec + 0.03);
  }

  private noise(
    ctx: AudioContext,
    out: AudioNode,
    filterType: BiquadFilterType,
    startFreq: number,
    q: number,
    t0: number,
    durationSec: number,
    peakGain: number,
    endFreq?: number,
  ): void {
    const buffer = this.getOrCreateNoiseBuffer(ctx);
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;

    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.Q.setValueAtTime(q, t0);
    filter.frequency.setValueAtTime(Math.max(40, startFreq), t0);
    if (typeof endFreq === 'number') {
      filter.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), t0 + durationSec);
    }

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.linearRampToValueAtTime(Math.max(0.001, peakGain), t0 + Math.min(0.08, durationSec * 0.25));
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + durationSec);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(out);

    const handle: ActiveVoiceHandle = {
      stop: () => {
        try {
          src.stop();
        } catch {
          // already stopped
        }
        try {
          src.disconnect();
          filter.disconnect();
          gain.disconnect();
        } catch {
          // ignore
        }
      },
    };
    this.activeVoices.add(handle);
    src.onended = () => {
      this.activeVoices.delete(handle);
      try {
        src.disconnect();
        filter.disconnect();
        gain.disconnect();
      } catch {
        // ignore
      }
    };
    src.start(t0);
    src.stop(t0 + durationSec + 0.03);
  }

  private getOrCreateNoiseBuffer(ctx: AudioContext): AudioBuffer {
    if (this.noiseBuffer && this.noiseBuffer.sampleRate === ctx.sampleRate) {
      return this.noiseBuffer;
    }
    const len = Math.max(1024, Math.floor(ctx.sampleRate * 1.5));
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i += 1) {
      data[i] = Math.random() * 2 - 1;
    }
    this.noiseBuffer = buffer;
    return buffer;
  }
}
