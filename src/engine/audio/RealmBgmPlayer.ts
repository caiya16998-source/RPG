import type { RealmId } from '../../data/types.ts';

/**
 * 各场景常驻循环背景音乐映射（01–10 全部场景已接入音频路由）。
 * - 01 湖泊秘境：/assets/audio/bgm/s01_lake_secret.mp3
 * - 02 天瀑山谷：/assets/audio/bgm/s02_whisper_meadow.mp3
 * - 03 晶露森林：/assets/audio/bgm/s03_crystal_grove.mp3
 * - 04 琥珀风谷：/assets/audio/bgm/s04_amber_canyon.mp3
 * - 05 冰雪王国：/assets/audio/bgm/s05_frost_mirror.mp3
 * - 06 冰冠堡垒：/assets/audio/bgm/s06_moonlit_marsh.mp3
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
  moonlit_marsh: '/assets/audio/bgm/s06_moonlit_marsh.mp3',
  coral_coast: '/assets/audio/bgm/s07_coral_coast.mp3',
  starlight_ruins: '/assets/audio/bgm/s08_starlight_ruins.mp3',
  sky_realm: '/assets/audio/bgm/s09_sky_realm.mp3',
  cloud_terrace: '/assets/audio/bgm/s10_cloud_terrace.mp3',
};

export interface RealmBgmPlayerOptions {
  /** 默认背景音乐音量（0..1），略低于战斗音效以保留打击反馈清晰度 */
  volume?: number;
}

/**
 * 场景背景音乐播放器（RealmBgmPlayer）：
 * - 负责按场景自动循环播放对应 BGM，场景切换/退出时彻底停止并释放音频句柄；
 * - 兼容浏览器自动播放限制：若首次播放被拦截，自动挂起并在首次用户交互 unlock() 时无缝续播；
 * - 统一联动全局静音/暂停状态，且对无 Audio 构造器的无头测试环境完全安全。
 */
export class RealmBgmPlayer {
  private readonly volume: number;
  private audio: HTMLAudioElement | null = null;
  private currentRealmId: RealmId | null = null;
  private muted = false;
  private paused = false;
  private pendingPlay = false;
  private errored = false;
  private onErrorHandler: (() => void) | null = null;
  private fadeTimer: ReturnType<typeof setInterval> | null = null;

  constructor(options: RealmBgmPlayerOptions = {}) {
    this.volume = Math.max(0, Math.min(1, options.volume ?? 0.42));
  }

  getTrackUrl(realmId: RealmId): string | null {
    return REALM_BGM_TRACKS[realmId] ?? null;
  }

  getCurrentRealmId(): RealmId | null {
    return this.currentRealmId;
  }

  isMuted(): boolean {
    return this.muted;
  }

  playForRealm(realmId: RealmId): void {
    const url = this.getTrackUrl(realmId);
    if (!url) {
      this.stop();
      return;
    }

    if (this.currentRealmId === realmId && this.audio && !this.errored) {
      if (!this.muted && !this.paused && this.audio.paused) {
        this.attemptPlay();
      }
      return;
    }

    this.stop();
    this.currentRealmId = realmId;

    if (typeof Audio === 'undefined') {
      return;
    }

    const audio = new Audio(url);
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

  unlock(): void {
    if (!this.audio || this.errored || this.muted || this.paused) {
      return;
    }
    if (this.pendingPlay || this.audio.paused) {
      this.attemptPlay();
    }
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (!this.audio) return;
    this.audio.muted = muted;
    if (muted) {
      this.pendingPlay = false;
      this.clearFadeTimer();
      this.audio.pause();
    } else if (!this.paused && !this.errored) {
      this.attemptPlay();
    }
  }

  setPaused(paused: boolean): void {
    this.paused = paused;
    if (!this.audio) return;
    if (paused) {
      this.clearFadeTimer();
      this.audio.pause();
    } else if (!this.muted && !this.errored) {
      this.attemptPlay();
    }
  }

  stop(): void {
    this.clearFadeTimer();
    if (this.audio) {
      if (this.onErrorHandler) {
        this.audio.removeEventListener('error', this.onErrorHandler);
        this.onErrorHandler = null;
      }
      try {
        this.audio.pause();
        this.audio.currentTime = 0;
        this.audio.src = '';
        this.audio.load();
      } catch {
        // 忽略无头环境或已卸载音频节点的清理异常
      }
      this.audio = null;
    }
    this.currentRealmId = null;
    this.pendingPlay = false;
    this.errored = false;
  }

  dispose(): void {
    this.stop();
  }

  private clearFadeTimer(): void {
    if (this.fadeTimer !== null) {
      clearInterval(this.fadeTimer);
      this.fadeTimer = null;
    }
  }

  private startFadeIn(): void {
    if (!this.audio) return;
    this.clearFadeTimer();
    const target = this.volume;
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
      if (!this.audio || this.muted || this.paused || this.errored) {
        this.clearFadeTimer();
        return;
      }
      const ratio = Math.min(1, step / totalSteps);
      this.audio.volume = Number((startVol + (target - startVol) * ratio).toFixed(3));
      if (step >= totalSteps) {
        this.audio.volume = target;
        this.clearFadeTimer();
      }
    }, 50);
  }

  private attemptPlay(): void {
    if (!this.audio || this.errored || this.muted || this.paused) return;
    try {
      const result = this.audio.play();
      if (result && typeof result.then === 'function') {
        result
          .then(() => {
            this.pendingPlay = false;
            this.startFadeIn();
          })
          .catch(() => {
            if (!this.errored && !this.muted && !this.paused) {
              this.pendingPlay = true;
            }
          });
      } else {
        this.pendingPlay = false;
        this.startFadeIn();
      }
    } catch {
      if (!this.errored && !this.muted && !this.paused) {
        this.pendingPlay = true;
      }
    }
  }
}
