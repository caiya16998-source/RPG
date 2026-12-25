import type { RealmId } from '../../data/types.ts';
import type { BossPerformanceAudio } from '../../game/boss/BossPerformanceAudio.ts';
import type { CombatAudioManager } from '../../game/combat/CombatAudio.ts';
import {
  AudioBusSystem,
  type AudioVolumeSettings,
} from './AudioBusSystem.ts';
import { BgmDuckingController } from './BgmDuckingController.ts';
import { type BossBgmTrackSpec, RealmBgmPlayer } from './RealmBgmPlayer.ts';

export type UiSoundEvent = 'click' | 'confirm' | 'cancel' | 'toggle';

export interface GlobalAudioMixFrameContext {
  readonly hasActiveNormalCombat: boolean;
  readonly hasActiveBossCombat: boolean;
  readonly isBossTelegraphing: boolean;
  readonly isFinisherActive: boolean;
  /** BOSS 三段式专属表演激活中：使用专属平滑 ducking 与 BOSS 战 BGM 融合，避免程序化音效孤立 */
  readonly isBossPerformanceActive?: boolean;
  /** 玩家是否正处于 BOSS 战斗遭遇中（含首次唤醒/登场表演至首领击败前）：自动轮换切换 BOSS 战专属音乐 */
  readonly isBossEncounterMusicActive?: boolean;
  /** 当前首领遭遇唯一键（用于区分跨场景、多平台或 5 分钟复战，保证同场战斗绝不跳曲） */
  readonly bossEncounterKey?: string | null;
}

/**
 * 全局统一音频系统门面（PHASE CF-05-1 ~ CF-05-6 + BOSS BGM 轮换与三段式表演协同混音）：
 * - 统一管理 Master/BGM/SFX/Combat/Boss/UI 总线与动态压缩器；
 * - 统一驱动 RealmBgmPlayer 的场景音乐、5 首 BOSS 战专属音乐轮换、动态 Ducking 与生命周期；
 * - 统一挂载 CombatAudioManager 与 BossPerformanceAudio，确保暂停、静音、死亡、切境零孤立残留。
 */
export class GlobalAudioSystem {
  public readonly bus: AudioBusSystem;
  public readonly ducking: BgmDuckingController;
  public readonly bgm: RealmBgmPlayer;

  private attachedCombatAudio: CombatAudioManager | null = null;
  private attachedBossPerformanceAudio: BossPerformanceAudio | null = null;
  private lastAppliedBgmVolume = -1;
  private disposed = false;

  constructor(initialVolumes?: Partial<AudioVolumeSettings> | null) {
    this.bus = new AudioBusSystem(initialVolumes);
    this.ducking = new BgmDuckingController();
    this.bgm = new RealmBgmPlayer({
      volume: this.bus.getEffectiveBgmVolume(),
    });
    this.syncBgmVolume(true);
  }

  attachCombatAudio(audio: CombatAudioManager | null): void {
    if (this.attachedCombatAudio && this.attachedCombatAudio !== audio) {
      this.attachedCombatAudio.detachBus();
    }
    this.attachedCombatAudio = audio;
    if (audio) {
      audio.attachBus(this.bus);
      audio.setMuted(this.bus.isMuted());
      audio.setPaused(this.bus.isPaused());
    }
  }

  attachBossPerformanceAudio(audio: BossPerformanceAudio | null): void {
    if (this.attachedBossPerformanceAudio && this.attachedBossPerformanceAudio !== audio) {
      this.attachedBossPerformanceAudio.detachBus();
    }
    this.attachedBossPerformanceAudio = audio;
    if (audio) {
      audio.attachBus(this.bus);
      audio.setMuted(this.bus.isMuted());
      audio.setPaused(this.bus.isPaused());
    }
  }

  getVolumes(): Readonly<AudioVolumeSettings> {
    return this.bus.getSettings();
  }

  setVolumes(patch: Partial<AudioVolumeSettings>): void {
    if (this.disposed) return;
    this.bus.setSettings(patch);
    if (typeof patch.muted === 'boolean') {
      this.bgm.setMuted(this.bus.isMuted());
      this.attachedCombatAudio?.setMuted(this.bus.isMuted());
      this.attachedBossPerformanceAudio?.setMuted(this.bus.isMuted());
    }
    this.syncBgmVolume(true);
  }

  setMuted(muted: boolean): void {
    this.setVolumes({ muted });
  }

  isMuted(): boolean {
    return this.bus.isMuted();
  }

  unlock(): void {
    if (this.disposed) return;
    this.bus.unlock();
    this.attachedCombatAudio?.unlock();
    this.bgm.unlock();
    this.syncBgmVolume(true);
  }

  playForRealm(realmId: RealmId): void {
    if (this.disposed) return;
    this.ducking.reset(1.0);
    this.ducking.setStateActive('paused', this.bus.isPaused());
    this.bus.setBgmDuckMultiplier(this.ducking.getCurrentMultiplier(), 0);
    this.bgm.setPaused(this.bus.isPaused());
    this.bgm.setMuted(this.bus.isMuted());
    this.bgm.setEffectiveVolume(this.bus.getEffectiveBgmVolume());
    this.lastAppliedBgmVolume = this.bus.getEffectiveBgmVolume();
    this.bgm.playForRealm(realmId);
  }

  enterBossBattleBgm(encounterKey?: string): BossBgmTrackSpec | null {
    if (this.disposed) return null;
    this.bgm.setPaused(this.bus.isPaused());
    this.bgm.setMuted(this.bus.isMuted());
    this.syncBgmVolume(true);
    return this.bgm.enterBossBattle(encounterKey);
  }

  exitBossBattleBgm(restoreRealmBgm = true): void {
    if (this.disposed) return;
    this.bgm.exitBossBattle(restoreRealmBgm);
    this.syncBgmVolume(true);
  }

  stopRealmAudio(): void {
    if (this.disposed) return;
    this.ducking.reset(1.0);
    this.attachedCombatAudio?.stopTransientVoices();
    this.attachedBossPerformanceAudio?.stopAllVoices();
    this.bgm.stop(true);
    this.lastAppliedBgmVolume = -1;
  }

  setPaused(paused: boolean): void {
    if (this.disposed) return;
    this.bus.setPaused(paused);
    this.ducking.setStateActive('paused', paused);
    this.attachedCombatAudio?.setPaused(paused);
    this.attachedBossPerformanceAudio?.setPaused(paused);
    if (paused) {
      this.attachedCombatAudio?.stopTransientVoices();
      this.attachedBossPerformanceAudio?.stopAllVoices();
    }
    this.bgm.setPaused(paused);
    this.syncBgmVolume(true);
  }

  onHeroDeath(): void {
    if (this.disposed) return;
    this.ducking.setStateActive('finisher', false);
    this.ducking.setStateActive('boss_performance', false);
    this.ducking.setStateActive('boss_telegraph', false);
    this.ducking.setStateActive('normal_combat', false);
    this.ducking.setStateActive('boss_combat', false);
    this.ducking.setStateActive('player_dead', true);
    this.attachedCombatAudio?.stopTransientVoices();
    this.attachedBossPerformanceAudio?.stopAllVoices();
    if (this.bgm.isBossBgmActive()) {
      this.bgm.exitBossBattle(true);
    }
    this.syncBgmVolume(false);
  }

  onHeroRespawn(): void {
    if (this.disposed) return;
    this.ducking.setStateActive('player_dead', false);
    this.ducking.setStateActive('finisher', false);
    this.ducking.setStateActive('boss_performance', false);
    this.ducking.setStateActive('boss_telegraph', false);
    this.attachedCombatAudio?.setPaused(this.bus.isPaused());
    this.attachedBossPerformanceAudio?.setPaused(this.bus.isPaused());
    if (!this.bus.isPaused() && !this.bus.isMuted()) {
      this.bgm.setPaused(false);
      this.bgm.unlock();
    }
    this.syncBgmVolume(false);
  }

  update(dtSec: number, ctx: GlobalAudioMixFrameContext): void {
    if (this.disposed) return;
    this.ducking.setStateActive('normal_combat', ctx.hasActiveNormalCombat);
    this.ducking.setStateActive('boss_combat', ctx.hasActiveBossCombat);
    this.ducking.setStateActive('boss_telegraph', ctx.isBossTelegraphing);
    this.ducking.setStateActive('boss_performance', Boolean(ctx.isBossPerformanceActive));
    this.ducking.setStateActive('finisher', ctx.isFinisherActive);

    if (typeof ctx.isBossEncounterMusicActive === 'boolean') {
      if (ctx.isBossEncounterMusicActive) {
        this.bgm.enterBossBattle(ctx.bossEncounterKey ?? undefined);
      } else if (this.bgm.isBossBgmActive()) {
        this.bgm.exitBossBattle(true);
      }
    }

    const mult = this.ducking.update(dtSec);
    this.bus.setBgmDuckMultiplier(mult, 0.05);
    this.syncBgmVolume(false);
  }

  /**
   * 轻量 UI 交互音效（统一经 ui 总线与压缩器输出，绝不绕过 Master）。
   */
  playUiSound(event: UiSoundEvent = 'click'): boolean {
    if (this.disposed || this.bus.isMuted() || this.bus.getEffectiveBusGain('ui') <= 0.001) {
      return false;
    }
    const ctx = this.bus.getAudioContext();
    const uiBus = this.bus.getBusNode('ui');
    if (!ctx || !uiBus || ctx.state === 'closed') {
      return true;
    }
    try {
      const t0 = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const startFreq =
        event === 'confirm' ? 660 : event === 'cancel' ? 380 : event === 'toggle' ? 520 : 580;
      const endFreq =
        event === 'confirm' ? 990 : event === 'cancel' ? 260 : event === 'toggle' ? 680 : 620;
      osc.type = 'sine';
      osc.frequency.setValueAtTime(startFreq, t0);
      osc.frequency.exponentialRampToValueAtTime(endFreq, t0 + 0.055);
      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.linearRampToValueAtTime(0.14, t0 + 0.006);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.075);
      osc.connect(gain);
      gain.connect(uiBus);
      osc.onended = () => {
        try {
          osc.disconnect();
          gain.disconnect();
        } catch {
          // 忽略断开异常
        }
      };
      osc.start(t0);
      osc.stop(t0 + 0.085);
      return true;
    } catch {
      return false;
    }
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    if (this.attachedCombatAudio) {
      this.attachedCombatAudio.stopTransientVoices();
      this.attachedCombatAudio.detachBus();
      this.attachedCombatAudio = null;
    }
    if (this.attachedBossPerformanceAudio) {
      this.attachedBossPerformanceAudio.stopAllVoices();
      this.attachedBossPerformanceAudio.detachBus();
      this.attachedBossPerformanceAudio = null;
    }
    this.ducking.reset(0);
    this.bgm.dispose();
    this.bus.dispose();
  }

  private syncBgmVolume(force: boolean): void {
    const nextVol = this.bus.getEffectiveBgmVolume();
    if (!force && Math.abs(nextVol - this.lastAppliedBgmVolume) < 0.002) {
      return;
    }
    this.lastAppliedBgmVolume = nextVol;
    this.bgm.setEffectiveVolume(nextVol);
  }
}
