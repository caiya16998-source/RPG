import fs from 'fs';
import path from 'path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { RealmId } from '../src/data/types.ts';
import { BGM_MIX_STATE_SPECS } from '../src/engine/audio/BgmDuckingController.ts';
import { GlobalAudioSystem } from '../src/engine/audio/GlobalAudioSystem.ts';
import { BOSS_BGM_TRACKS, REALM_BGM_TRACKS } from '../src/engine/audio/RealmBgmPlayer.ts';
import {
  BOSS_PERFORMANCE_AUDIO_HIGHPASS_HZ,
  BOSS_PERFORMANCE_AUDIO_MIX_TRIM,
  BossPerformanceAudio,
} from '../src/game/boss/BossPerformanceAudio.ts';

class FakeAudioParam {
  value: number;
  constructor(initial = 1) {
    this.value = initial;
  }
  setValueAtTime(v: number): void {
    this.value = v;
  }
  linearRampToValueAtTime(v: number): void {
    this.value = v;
  }
  exponentialRampToValueAtTime(v: number): void {
    this.value = v;
  }
  cancelScheduledValues(): void {}
}

class FakeAudioNode {
  kind: string;
  connectedTo: FakeAudioNode[] = [];
  disconnected = false;
  constructor(kind: string) {
    this.kind = kind;
  }
  connect(target: FakeAudioNode): FakeAudioNode {
    this.connectedTo.push(target);
    return target;
  }
  disconnect(): void {
    this.disconnected = true;
  }
}

class FakeGainNode extends FakeAudioNode {
  gain = new FakeAudioParam(1);
  constructor() {
    super('GainNode');
  }
}

class FakeBiquadFilterNode extends FakeAudioNode {
  type = 'lowpass';
  frequency = new FakeAudioParam(350);
  Q = new FakeAudioParam(1);
  constructor() {
    super('BiquadFilterNode');
  }
}

class FakeCompressorNode extends FakeAudioNode {
  threshold = new FakeAudioParam(-24);
  knee = new FakeAudioParam(30);
  ratio = new FakeAudioParam(12);
  attack = new FakeAudioParam(0.003);
  release = new FakeAudioParam(0.25);
  constructor() {
    super('DynamicsCompressorNode');
  }
}

class FakeOscillatorNode extends FakeAudioNode {
  type = 'sine';
  frequency = new FakeAudioParam(440);
  onended: (() => void) | null = null;
  started = false;
  stopped = false;
  constructor() {
    super('OscillatorNode');
  }
  start(): void {
    this.started = true;
  }
  stop(): void {
    this.stopped = true;
  }
}

class FakeBufferSourceNode extends FakeAudioNode {
  buffer: unknown = null;
  loop = false;
  onended: (() => void) | null = null;
  started = false;
  stopped = false;
  constructor() {
    super('AudioBufferSourceNode');
  }
  start(): void {
    this.started = true;
  }
  stop(): void {
    this.stopped = true;
  }
}

class FakeAudioContext {
  state: 'suspended' | 'running' | 'closed' = 'running';
  currentTime = 1.0;
  sampleRate = 48000;
  destination = new FakeAudioNode('DestinationNode');
  filters: FakeBiquadFilterNode[] = [];
  gains: FakeGainNode[] = [];
  oscillators: FakeOscillatorNode[] = [];
  bufferSources: FakeBufferSourceNode[] = [];

  createGain(): GainNode {
    const node = new FakeGainNode();
    this.gains.push(node);
    return node as unknown as GainNode;
  }

  createDynamicsCompressor(): DynamicsCompressorNode {
    return new FakeCompressorNode() as unknown as DynamicsCompressorNode;
  }

  createBiquadFilter(): BiquadFilterNode {
    const node = new FakeBiquadFilterNode();
    this.filters.push(node);
    return node as unknown as BiquadFilterNode;
  }

  createOscillator(): OscillatorNode {
    const node = new FakeOscillatorNode();
    this.oscillators.push(node);
    return node as unknown as OscillatorNode;
  }

  createBufferSource(): AudioBufferSourceNode {
    const node = new FakeBufferSourceNode();
    this.bufferSources.push(node);
    return node as unknown as AudioBufferSourceNode;
  }

  createBuffer(_channels: number, length: number): AudioBuffer {
    const data = new Float32Array(length);
    return {
      getChannelData: () => data,
    } as unknown as AudioBuffer;
  }

  resume(): Promise<void> {
    this.state = 'running';
    return Promise.resolve();
  }

  suspend(): Promise<void> {
    this.state = 'suspended';
    return Promise.resolve();
  }

  close(): Promise<void> {
    this.state = 'closed';
    return Promise.resolve();
  }
}

class FakeHtmlAudioElement {
  static instances: FakeHtmlAudioElement[] = [];

  src = '';
  loop = false;
  preload = 'auto';
  volume = 1;
  muted = false;
  paused = true;
  currentTime = 0;
  playCalls = 0;
  pauseCalls = 0;
  listeners = new Map<string, Set<(...args: unknown[]) => void>>();

  constructor(url?: string) {
    if (url) {
      this.src = url;
    }
    FakeHtmlAudioElement.instances.push(this);
  }

  play(): Promise<void> {
    this.playCalls += 1;
    this.paused = false;
    return Promise.resolve();
  }

  pause(): void {
    this.pauseCalls += 1;
    this.paused = true;
  }

  load(): void {}

  addEventListener(type: string, fn: (...args: unknown[]) => void): void {
    let set = this.listeners.get(type);
    if (!set) {
      set = new Set();
      this.listeners.set(type, set);
    }
    set.add(fn);
  }

  removeEventListener(type: string, fn: (...args: unknown[]) => void): void {
    this.listeners.get(type)?.delete(fn);
  }
}

const TEN_REALMS: readonly RealmId[] = [
  'lake_secret',
  'whisper_meadow',
  'crystal_grove',
  'amber_canyon',
  'frost_mirror',
  'moonlit_marsh',
  'coral_coast',
  'starlight_ruins',
  'sky_realm',
  'cloud_terrace',
];

describe('BOSS Battle BGM Rotation & Performance Audio Harmonization', () => {
  let fakeCtx: FakeAudioContext;
  let originalWindow: unknown;
  let originalAudio: unknown;

  beforeEach(() => {
    vi.useFakeTimers();
    FakeHtmlAudioElement.instances = [];
    fakeCtx = new FakeAudioContext();
    originalWindow = (globalThis as { window?: unknown }).window;
    originalAudio = (globalThis as { Audio?: unknown }).Audio;
    (globalThis as { window?: unknown }).window = {
      AudioContext: class {
        constructor() {
          return fakeCtx;
        }
      },
      setInterval: globalThis.setInterval.bind(globalThis),
      clearInterval: globalThis.clearInterval.bind(globalThis),
    };
    (globalThis as { Audio?: unknown }).Audio = FakeHtmlAudioElement;
  });

  afterEach(() => {
    vi.useRealTimers();
    (globalThis as { window?: unknown }).window = originalWindow;
    (globalThis as { Audio?: unknown }).Audio = originalAudio;
  });

  it('ships all 5 compressed BOSS BGM tracks (~50% smaller than originals) while keeping all 5 originals untouched', () => {
    expect(BOSS_BGM_TRACKS).toHaveLength(5);
    const uniqueIds = new Set(BOSS_BGM_TRACKS.map((t) => t.id));
    const uniqueUrls = new Set(BOSS_BGM_TRACKS.map((t) => t.url));
    expect(uniqueIds.size).toBe(5);
    expect(uniqueUrls.size).toBe(5);

    const originalPairs: ReadonlyArray<readonly [string, string]> = [
      ['public/assets/aistudio/the_paladins_lament_8d2acac9.mp3', BOSS_BGM_TRACKS[0].url],
      ['public/assets/aistudio/before_the_titans_gaze_294c43af.mp3', BOSS_BGM_TRACKS[1].url],
      ['public/assets/aistudio/ceremony_of_collapse_4112aa23.mp3', BOSS_BGM_TRACKS[2].url],
      ['public/assets/aistudio/crown_of_ruin_82dbf581.mp3', BOSS_BGM_TRACKS[3].url],
      ['public/assets/aistudio/impossible_gears_turning_87408fef.mp3', BOSS_BGM_TRACKS[4].url],
    ];

    for (const [origRel, runtimeUrl] of originalPairs) {
      const origPath = path.resolve(process.cwd(), origRel);
      const compPath = path.resolve(process.cwd(), 'public', runtimeUrl.replace(/^\//, ''));
      expect(fs.existsSync(origPath)).toBe(true);
      expect(fs.existsSync(compPath)).toBe(true);

      const origSize = fs.statSync(origPath).size;
      const compSize = fs.statSync(compPath).size;
      expect(origSize).toBeGreaterThan(3_500_000);
      expect(compSize).toBeGreaterThan(1_500_000);
      expect(compSize).toBeLessThan(origSize * 0.6);
    }
  });

  it('rotates through all 5 BOSS BGM tracks across all 10 realms, replaces realm BGM on entry, and restores realm BGM on exit', async () => {
    const sys = new GlobalAudioSystem({ master: 0.9, bgm: 0.5, sfx: 0.85, boss: 0.9, ui: 0.7 });
    sys.unlock();

    const playedBossTrackIds: string[] = [];

    for (let i = 0; i < TEN_REALMS.length; i += 1) {
      const realmId = TEN_REALMS[i];
      sys.playForRealm(realmId);
      await Promise.resolve();
      vi.advanceTimersByTime(600);
      expect(sys.bgm.getPlaybackMode()).toBe('realm');
      expect(sys.bgm.getCurrentTrackUrl()).toBe(REALM_BGM_TRACKS[realmId]);

      const encounterKey = `${realmId}:boss_${i + 1}`;
      // Frame 1: BOSS awakens / Intro performance begins -> BOSS BGM immediately replaces realm BGM
      sys.update(0.05, {
        hasActiveNormalCombat: false,
        hasActiveBossCombat: false,
        isBossTelegraphing: false,
        isFinisherActive: false,
        isBossPerformanceActive: true,
        isBossEncounterMusicActive: true,
        bossEncounterKey: encounterKey,
      });
      await Promise.resolve();
      vi.advanceTimersByTime(600);

      expect(sys.bgm.isBossBgmActive()).toBe(true);
      const activeTrack = sys.bgm.getActiveBossTrack();
      expect(activeTrack).not.toBeNull();
      expect(activeTrack?.id).toBe(BOSS_BGM_TRACKS[i % 5].id);
      expect(sys.bgm.getCurrentTrackUrl()).toBe(BOSS_BGM_TRACKS[i % 5].url);
      playedBossTrackIds.push(activeTrack!.id);

      // Idempotent across subsequent combat frames of the SAME boss encounter (never restarts or skips)
      const instancesBefore = FakeHtmlAudioElement.instances.length;
      sys.update(0.05, {
        hasActiveNormalCombat: false,
        hasActiveBossCombat: true,
        isBossTelegraphing: false,
        isFinisherActive: false,
        isBossPerformanceActive: false,
        isBossEncounterMusicActive: true,
        bossEncounterKey: encounterKey,
      });
      expect(FakeHtmlAudioElement.instances.length).toBe(instancesBefore);
      expect(sys.bgm.getActiveBossTrack()?.id).toBe(BOSS_BGM_TRACKS[i % 5].id);

      // Pause (e.g., Boss Tactical Briefing modal) & Resume keeps the exact same BOSS track
      sys.setPaused(true);
      expect(sys.bgm.isBossBgmActive()).toBe(true);
      sys.setPaused(false);
      expect(sys.bgm.getActiveBossTrack()?.id).toBe(BOSS_BGM_TRACKS[i % 5].id);

      // BOSS defeated -> seamlessly restores current realm's exploration BGM
      sys.update(0.05, {
        hasActiveNormalCombat: false,
        hasActiveBossCombat: false,
        isBossTelegraphing: false,
        isFinisherActive: false,
        isBossPerformanceActive: false,
        isBossEncounterMusicActive: false,
        bossEncounterKey: null,
      });
      await Promise.resolve();
      vi.advanceTimersByTime(600);
      expect(sys.bgm.isBossBgmActive()).toBe(false);
      expect(sys.bgm.getPlaybackMode()).toBe('realm');
      expect(sys.bgm.getCurrentTrackUrl()).toBe(REALM_BGM_TRACKS[realmId]);
    }

    // Verify exact 2 full cycles of all 5 tracks across 10 realms
    expect(playedBossTrackIds).toEqual([
      BOSS_BGM_TRACKS[0].id,
      BOSS_BGM_TRACKS[1].id,
      BOSS_BGM_TRACKS[2].id,
      BOSS_BGM_TRACKS[3].id,
      BOSS_BGM_TRACKS[4].id,
      BOSS_BGM_TRACKS[0].id,
      BOSS_BGM_TRACKS[1].id,
      BOSS_BGM_TRACKS[2].id,
      BOSS_BGM_TRACKS[3].id,
      BOSS_BGM_TRACKS[4].id,
    ]);

    sys.dispose();
  });

  it('harmonizes BossPerformanceAudio with BOSS BGM via dedicated boss_performance ducking, spectral shaping, and unified lifecycle', async () => {
    const sys = new GlobalAudioSystem({ master: 0.9, bgm: 0.5, sfx: 0.85, boss: 0.9, ui: 0.7 });
    const perfAudio = new BossPerformanceAudio();
    sys.attachBossPerformanceAudio(perfAudio);
    sys.unlock();
    sys.playForRealm('lake_secret');
    await Promise.resolve();
    vi.advanceTimersByTime(600);

    // Enter BOSS intro performance: BOSS BGM activates + dedicated boss_performance ducking engages (0.62, NOT 0.44 finisher)
    for (let i = 0; i < 40; i += 1) {
      sys.update(0.05, {
        hasActiveNormalCombat: false,
        hasActiveBossCombat: false,
        isBossTelegraphing: false,
        isFinisherActive: false,
        isBossPerformanceActive: true,
        isBossEncounterMusicActive: true,
        bossEncounterKey: 'lake_secret:s01_croc',
      });
    }
    expect(sys.bgm.isBossBgmActive()).toBe(true);
    expect(sys.ducking.getActiveState()).toBe('boss_performance');
    expect(sys.bus.getBgmDuckMultiplier()).toBeCloseTo(
      BGM_MIX_STATE_SPECS.boss_performance.duckMultiplier,
      2,
    );

    // Fire procedural performance cue -> routed through 75Hz highpass -> 0.76 trim -> boss bus (zero direct destination link)
    expect(perfAudio.playCue('s01_lake_croc', 'intro', 0)).toBe(true);
    expect(perfAudio.getActiveVoiceCount()).toBeGreaterThan(0);

    const hpFilter = fakeCtx.filters.find(
      (f) => f.type === 'highpass' && f.frequency.value === BOSS_PERFORMANCE_AUDIO_HIGHPASS_HZ,
    );
    expect(hpFilter).toBeDefined();
    const trimGain = hpFilter?.connectedTo[0] as FakeGainNode | undefined;
    expect(trimGain?.gain.value).toBeCloseTo(BOSS_PERFORMANCE_AUDIO_MIX_TRIM, 4);
    expect(trimGain?.connectedTo[0]).toBe(sys.bus.getGraph()?.boss);

    // Global pause immediately stops all active BossPerformanceAudio voices (no isolated synth leak!)
    sys.setPaused(true);
    expect(perfAudio.getActiveVoiceCount()).toBe(0);
    expect(perfAudio.playCue('s01_lake_croc', 'intro', 1)).toBe(false);
    sys.setPaused(false);

    // Global mute immediately stops active BossPerformanceAudio voices
    expect(perfAudio.playCue('s01_lake_croc', 'intro', 2)).toBe(true);
    expect(perfAudio.getActiveVoiceCount()).toBeGreaterThan(0);
    sys.setMuted(true);
    expect(perfAudio.getActiveVoiceCount()).toBe(0);
    expect(perfAudio.playCue('s01_lake_croc', 'intro', 3)).toBe(false);
    sys.setMuted(false);

    // Performance ends -> transitions smoothly to boss_combat ducking (0.76) while keeping BOSS BGM uninterrupted
    for (let i = 0; i < 60; i += 1) {
      sys.update(0.05, {
        hasActiveNormalCombat: false,
        hasActiveBossCombat: true,
        isBossTelegraphing: false,
        isFinisherActive: false,
        isBossPerformanceActive: false,
        isBossEncounterMusicActive: true,
        bossEncounterKey: 'lake_secret:s01_croc',
      });
    }
    expect(sys.bgm.isBossBgmActive()).toBe(true);
    expect(sys.ducking.getActiveState()).toBe('boss_combat');
    expect(sys.bus.getBgmDuckMultiplier()).toBeCloseTo(
      BGM_MIX_STATE_SPECS.boss_combat.duckMultiplier,
      2,
    );

    // Hero death -> stops performance voices, exits BOSS BGM back to realm BGM, ducks to player_dead
    expect(perfAudio.playCue('s01_lake_croc', 'phase_2', 0)).toBe(true);
    sys.onHeroDeath();
    expect(perfAudio.getActiveVoiceCount()).toBe(0);
    expect(sys.bgm.isBossBgmActive()).toBe(false);
    expect(sys.bgm.getPlaybackMode()).toBe('realm');
    expect(sys.bgm.getCurrentTrackUrl()).toBe(REALM_BGM_TRACKS.lake_secret);

    // Re-engaging the SAME boss after respawn advances to Track #2 in rotation
    sys.onHeroRespawn();
    sys.update(0.05, {
      hasActiveNormalCombat: false,
      hasActiveBossCombat: false,
      isBossTelegraphing: false,
      isFinisherActive: false,
      isBossPerformanceActive: true,
      isBossEncounterMusicActive: true,
      bossEncounterKey: 'lake_secret:s01_croc',
    });
    expect(sys.bgm.getActiveBossTrack()?.id).toBe(BOSS_BGM_TRACKS[1].id);

    sys.dispose();
  });
});
