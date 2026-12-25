import type { RealmId } from '../../data/types.ts';

/**
 * 各场景常驻循环背景音乐映射（01–10 全部场景已接入音频路由）。
 * - 01 湖泊秘境：/assets/audio/bgm/s01_lake_secret.mp3
 * - 02 天瀑山谷：/assets/audio/bgm/s02_whisper_meadow.mp3
 * - 03 晶露森林：/assets/audio/bgm/s03_crystal_grove.mp3
 * - 04 琥珀风谷：/assets/audio/bgm/s04_amber_canyon.mp3
 * - 05 冰雪王国：/assets/audio/bgm/s05_frost_mirror.mp3
 * - 06 冰冠堡垒：/assets/aistudio/s06_moonlit_marsh_8f691021.mp3
 * - 07 碧海群岛：/assets/audio/bgm/s07_coral_coast.mp3
 * - 08 星沙圣域：/assets/audio/bgm/s08_starlight_ruins.mp3
 * - 09 天空之境：/assets/audio/bgm/s09_sky_realm.mp3
 * - 10 天空神殿：/assets/audio/bgm/s10_cloud_terrace.mp3
 */
export const REALM_BGM_TRACKS: Partial<Record<RealmId, string>> = {
  lake_secret: '/assets/audio/bgm/s01_lake_secret.mp3',
  whisper_meadow: '/assets/audio/bgm/s02_whisper_meadow.mp3',
  crystal_grove: '/assets/audio/bgm/s03_crystal_grove.mp3',
  amber_canyon: '/assets/audio/bgm/s04_amber_canyon.mp3',
  frost_mirror: '/assets/audio/bgm/s05_frost_mirror.mp3',
  moonlit_marsh: '/assets/aistudio/s06_moonlit_marsh_8f691021.mp3',
  coral_coast: '/assets/audio/bgm/s07_coral_coast.mp3',
  starlight_ruins: '/assets/audio/bgm/s08_starlight_ruins.mp3',
  sky_realm: '/assets/audio/bgm/s09_sky_realm.mp3',
  cloud_terrace: '/assets/audio/bgm/s10_cloud_terrace.mp3',
};

export interface BossBgmTrackSpec {
  readonly id: string;
  readonly title: string;
  readonly url: string;
}

/**
 * 十境 BOSS 战专属轮换背景音乐曲库（96kbps / 44.1kHz 立体声压缩运行时版本，与场景 BGM 规格统一）：
 * - 进入任意场景 BOSS 战时按顺序轮换播放并替换当前场景探索音乐；
 * - 战斗结束、主角倒地或离开首领战后平滑恢复当前场景原背景音乐。
 */
export const BOSS_BGM_TRACKS: readonly BossBgmTrackSpec[] = Object.freeze([
  Object.freeze({
    id: 'the_paladins_lament',
    title: "The Paladin's Lament",
    url: '/assets/audio/boss/boss_01_the_paladins_lament.mp3',
  }),
  Object.freeze({
    id: 'before_the_titans_gaze',
    title: "Before the Titan's Gaze",
    url: '/assets/audio/boss/boss_02_before_the_titans_gaze.mp3',
  }),
  Object.freeze({
    id: 'ceremony_of_collapse',
    title: 'Ceremony of Collapse',
    url: '/assets/audio/boss/boss_03_ceremony_of_collapse.mp3',
  }),
  Object.freeze({
    id: 'crown_of_ruin',
    title: 'Crown of Ruin',
    url: '/assets/audio/boss/boss_04_crown_of_ruin.mp3',
  }),
  Object.freeze({
    id: 'impossible_gears_turning',
    title: 'Impossible Gears Turning',
    url: '/assets/audio/boss/boss_05_impossible_gears_turning.mp3',
  }),
]);

export type BgmPlaybackMode = 'idle' | 'realm' | 'boss';

export interface RealmBgmPlayerOptions {
  /** 默认背景音乐音量（0..1），略低于战斗音效以保留打击反馈清晰度 */
  volume?: number;
}

/**
 * 场景与 BOSS 战背景音乐播放器（RealmBgmPlayer）：
 * - 负责按场景自动循环播放对应 BGM，场景切换/退出时彻底停止并释放音频句柄；
 * - 支持进入任意场景 BOSS 战时轮换切换 5 首专属 BOSS 战音乐，战后无缝淡回原场景音乐；
 * - 兼容浏览器自动播放限制：若首次播放被拦截，自动挂起并在首次用户交互 unlock() 时无缝续播；
 * - 统一联动全局静音/暂停状态，且对无 Audio 构造器的无头测试环境完全安全。
 */
export class RealmBgmPlayer {
  private volume: number;
  private audio: HTMLAudioElement | null = null;
  private currentRealmId: RealmId | null = null;
  private mode: BgmPlaybackMode = 'idle';
  private currentTrackUrl: string | null = null;
  private bossTrackCursor = 0;
  private activeBossTrack: BossBgmTrackSpec | null = null;
  private activeBossEncounterKey: string | null = null;
  private muted = false;
  private paused = false;
  private pendingPlay = false;
  private errored = false;
  private disposed = false;
  private onErrorHandler: (() => void) | null = null;
  private fadeTimer: ReturnType<typeof setInterval> | null = null;
  private outgoingAudio: HTMLAudioElement | null = null;
  private outgoingFadeTimer: ReturnType<typeof setInterval> | null = null;

  constructor(options: RealmBgmPlayerOptions = {}) {
    this.volume = Math.max(0, Math.min(1, Number.isFinite(options.volume) ? (options.volume ?? 0.42) : 0.42));
  }

  getTrackUrl(realmId: RealmId): string | null {
    return REALM_BGM_TRACKS[realmId] ?? null;
  }

  getCurrentRealmId(): RealmId | null {
    return this.currentRealmId;
  }

  getPlaybackMode(): BgmPlaybackMode {
    return this.mode;
  }

  isBossBgmActive(): boolean {
    return this.mode === 'boss' && this.activeBossTrack !== null;
  }

  getActiveBossTrack(): BossBgmTrackSpec | null {
    return this.activeBossTrack;
  }

  getCurrentTrackUrl(): string | null {
    return this.currentTrackUrl;
  }

  getNextBossTrackIndex(): number {
    return this.bossTrackCursor;
  }

  isMuted(): boolean {
    return this.muted;
  }

  isPaused(): boolean {
    return this.paused;
  }

  getEffectiveVolume(): number {
    return this.volume;
  }

  isPlaying(): boolean {
    return Boolean(this.audio && !this.audio.paused && !this.muted && !this.paused && !this.errored);
  }

  hasOutgoingFade(): boolean {
    return this.outgoingAudio !== null;
  }

  /**
   * 接受由 GlobalAudioSystem / AudioBusSystem 单源计算后的最终线性音量（Master * BGM * Duck）。
   * 绝不在此处再次乘算 Master，避免双重缩放。
   */
  setEffectiveVolume(volume: number): void {
    if (this.disposed || !Number.isFinite(volume)) return;
    const clamped = Math.max(0, Math.min(1, volume));
    this.volume = clamped;
    if (!this.audio || this.fadeTimer !== null || this.errored) return;
    this.audio.volume = this.muted || this.paused ? 0 : clamped;
  }

  playForRealm(realmId: RealmId): void {
    if (this.disposed) return;
    const url = this.getTrackUrl(realmId);
    if (!url) {
      this.stop(true);
      return;
    }

    if (
      this.mode === 'realm' &&
      this.currentRealmId === realmId &&
      this.currentTrackUrl === url &&
      this.audio &&
      !this.errored
    ) {
      if (!this.muted && !this.paused && this.audio.paused) {
        this.attemptPlay();
      }
      return;
    }

    this.currentRealmId = realmId;
    this.mode = 'realm';
    this.activeBossTrack = null;
    this.activeBossEncounterKey = null;
    this.switchToTrackUrl(url);
  }

  /**
   * 进入 BOSS 战斗时切换为轮换专属 BOSS 战音乐（替换当前场景音乐）。
   * - 同一场 BOSS 战（相同 encounterKey）重复调用保持幂等，绝不重播或跳曲；
   * - 每次新进入 BOSS 战顺位轮换 5 首专属曲目，跨场景与 5 分钟首领重生复战均连续轮换不重样。
   */
  enterBossBattle(encounterKey?: string): BossBgmTrackSpec | null {
    if (this.disposed || BOSS_BGM_TRACKS.length === 0) return null;
    const normalizedKey = encounterKey && encounterKey.trim().length > 0 ? encounterKey : '__boss__';

    if (
      this.mode === 'boss' &&
      this.activeBossEncounterKey === normalizedKey &&
      this.activeBossTrack
    ) {
      if (this.audio && !this.errored && !this.muted && !this.paused && this.audio.paused) {
        this.attemptPlay();
      }
      return this.activeBossTrack;
    }

    const track = BOSS_BGM_TRACKS[this.bossTrackCursor % BOSS_BGM_TRACKS.length];
    this.bossTrackCursor = (this.bossTrackCursor + 1) % BOSS_BGM_TRACKS.length;
    this.mode = 'boss';
    this.activeBossTrack = track;
    this.activeBossEncounterKey = normalizedKey;
    this.switchToTrackUrl(track.url);
    return track;
  }

  /**
   * 退出 BOSS 战音乐：若当前仍在某场景中且允许恢复，则平滑淡回原场景探索音乐。
   */
  exitBossBattle(restoreRealmBgm = true): void {
    if (this.disposed || this.mode !== 'boss') return;
    this.activeBossTrack = null;
    this.activeBossEncounterKey = null;

    if (restoreRealmBgm && this.currentRealmId) {
      const realmUrl = this.getTrackUrl(this.currentRealmId);
      if (realmUrl) {
        this.mode = 'realm';
        this.switchToTrackUrl(realmUrl);
        return;
      }
    }

    this.stop(true);
  }

  unlock(): void {
    if (this.disposed || !this.audio || this.errored || this.muted || this.paused) {
      return;
    }
    if (this.pendingPlay || this.audio.paused) {
      this.attemptPlay();
    }
  }

  setMuted(muted: boolean): void {
    this.muted = Boolean(muted);
    if (!this.audio) return;
    this.audio.muted = this.muted;
    if (this.muted) {
      this.pendingPlay = false;
      this.clearFadeTimer();
      this.audio.pause();
    } else if (!this.paused && !this.errored) {
      this.attemptPlay();
    }
  }

  setPaused(paused: boolean): void {
    this.paused = Boolean(paused);
    if (!this.audio) return;
    if (this.paused) {
      this.clearFadeTimer();
      this.audio.pause();
    } else if (!this.muted && !this.errored) {
      this.attemptPlay();
    }
  }

  stop(fadeOut = false): void {
    this.clearFadeTimer();
    if (fadeOut && this.audio && !this.audio.paused && !this.muted && this.audio.volume > 0.02) {
      this.fadeOutCurrentAndDetach();
      this.currentRealmId = null;
      this.mode = 'idle';
      this.currentTrackUrl = null;
      this.activeBossTrack = null;
      this.activeBossEncounterKey = null;
      this.pendingPlay = false;
      this.errored = false;
      return;
    }
    this.clearOutgoingAudio();
    if (this.audio) {
      this.releaseAudioElement(this.audio, this.onErrorHandler);
      this.audio = null;
      this.onErrorHandler = null;
    }
    this.currentRealmId = null;
    this.mode = 'idle';
    this.currentTrackUrl = null;
    this.activeBossTrack = null;
    this.activeBossEncounterKey = null;
    this.pendingPlay = false;
    this.errored = false;
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.stop(false);
  }

  private switchToTrackUrl(url: string): void {
    // 旧音轨优雅淡出并释放句柄，绝不长期叠加双轨
    this.fadeOutCurrentAndDetach();
    this.currentTrackUrl = url;

    if (typeof Audio === 'undefined') {
      return;
    }

    const audio = new Audio(url);
    if (!audio.src) {
      audio.src = url;
    }
    audio.loop = true;
    audio.preload = 'metadata';
    audio.volume = 0;
    audio.muted = this.muted;

    const handleError = () => {
      this.errored = true;
      this.pendingPlay = false;
      this.clearFadeTimer();
    };
    audio.addEventListener('error', handleError);

    this.audio = audio;
    this.onErrorHandler = handleError;
    this.errored = false;
    this.pendingPlay = false;

    if (!this.muted && !this.paused) {
      this.attemptPlay();
    }
  }

  private releaseAudioElement(
    element: HTMLAudioElement,
    errorHandler: (() => void) | null,
  ): void {
    if (errorHandler) {
      element.removeEventListener('error', errorHandler);
    }
    try {
      element.pause();
      element.currentTime = 0;
      element.src = '';
      element.load();
    } catch {
      // 忽略无头环境或已卸载音频节点的清理异常
    }
  }

  private clearFadeTimer(): void {
    if (this.fadeTimer !== null) {
      clearInterval(this.fadeTimer);
      this.fadeTimer = null;
    }
  }

  private clearOutgoingAudio(): void {
    if (this.outgoingFadeTimer !== null) {
      clearInterval(this.outgoingFadeTimer);
      this.outgoingFadeTimer = null;
    }
    if (this.outgoingAudio) {
      this.releaseAudioElement(this.outgoingAudio, null);
      this.outgoingAudio = null;
    }
  }

  private fadeOutCurrentAndDetach(): void {
    this.clearFadeTimer();
    this.clearOutgoingAudio();

    const prev = this.audio;
    const prevHandler = this.onErrorHandler;
    this.audio = null;
    this.onErrorHandler = null;
    this.pendingPlay = false;
    this.errored = false;

    if (!prev) return;
    if (prevHandler) {
      prev.removeEventListener('error', prevHandler);
    }

    if (prev.paused || prev.muted || prev.volume <= 0.02 || this.disposed) {
      this.releaseAudioElement(prev, null);
      return;
    }

    const startVol = prev.volume;
    const totalSteps = 6;
    let step = 0;
    this.outgoingAudio = prev;
    this.outgoingFadeTimer = setInterval(() => {
      step += 1;
      if (this.outgoingAudio !== prev || this.disposed) {
        if (this.outgoingFadeTimer !== null) {
          clearInterval(this.outgoingFadeTimer);
          this.outgoingFadeTimer = null;
        }
        return;
      }
      const ratio = Math.min(1, step / totalSteps);
      prev.volume = Math.max(0, Number((startVol * (1 - ratio)).toFixed(3)));
      if (step >= totalSteps) {
        this.clearOutgoingAudio();
      }
    }, 45);
  }

  private startFadeIn(): void {
    if (!this.audio) return;
    this.clearFadeTimer();
    const target = this.volume;
    if (target <= 0.001) {
      this.audio.volume = 0;
      return;
    }
    if (this.audio.volume >= target - 0.01) {
      this.audio.volume = target;
      return;
    }
    const startVol = Math.min(this.audio.volume, target * 0.25);
    this.audio.volume = startVol;
    let step = 0;
    const totalSteps = 10;
    this.fadeTimer = setInterval(() => {
      step += 1;
      if (!this.audio || this.muted || this.paused || this.errored || this.disposed) {
        this.clearFadeTimer();
        return;
      }
      const currentTarget = this.volume;
      const ratio = Math.min(1, step / totalSteps);
      this.audio.volume = Math.max(
        0,
        Math.min(1, Number((startVol + (currentTarget - startVol) * ratio).toFixed(3))),
      );
      if (step >= totalSteps) {
        this.audio.volume = currentTarget;
        this.clearFadeTimer();
      }
    }, 50);
  }

  private attemptPlay(): void {
    if (!this.audio || this.errored || this.muted || this.paused || this.disposed) return;
    try {
      const result = this.audio.play();
      if (result && typeof result.then === 'function') {
        result
          .then(() => {
            this.pendingPlay = false;
            this.startFadeIn();
          })
          .catch(() => {
            if (!this.errored && !this.muted && !this.paused && !this.disposed) {
              this.pendingPlay = true;
            }
          });
      } else {
        this.pendingPlay = false;
        this.startFadeIn();
      }
    } catch {
      if (!this.errored && !this.muted && !this.paused && !this.disposed) {
        this.pendingPlay = true;
      }
    }
  }
}
