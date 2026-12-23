import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  AUDIO_COMPRESSOR_CONFIG,
  AudioBusSystem,
  DEFAULT_AUDIO_VOLUME_SETTINGS,
  normalizeAudioVolumeSettings,
  sanitizeAudioVolume,
} from '../src/engine/audio/AudioBusSystem.ts';
import {
  BGM_MIX_STATE_SPECS,
  BgmDuckingController,
} from '../src/engine/audio/BgmDuckingController.ts';
import { GlobalAudioSystem } from '../src/engine/audio/GlobalAudioSystem.ts';
import { REALM_BGM_TRACKS, RealmBgmPlayer } from '../src/engine/audio/RealmBgmPlayer.ts';
import {
  COMBAT_AUDIO_CONCURRENCY_LIMITS,
  COMBAT_SOUND_REGISTRY,
  CombatAudioManager,
  type CombatSoundEvent,
} from '../src/game/combat/CombatAudio.ts';
import {
  GAME_SETTINGS_STORAGE_KEY,
  loadGameUserSettings,
  saveGameUserSettings,
} from '../src/game/save/LocalSaveManager.ts';

interface ConnectionEdge {
  from: FakeAudioNode;
  to: FakeAudioNode;
}

class FakeAudioParam {
  value: number;
  calls: Array<{ method: string; args: number[] }> = [];

  constructor(initial = 1) {
    this.value = initial;
  }

  setValueAtTime(v: number, t: number): void {
    this.value = v;
    this.calls.push({ method: 'setValueAtTime', args: [v, t] });
  }

  linearRampToValueAtTime(v: number, t: number): void {
    this.value = v;
    this.calls.push({ method: 'linearRampToValueAtTime', args: [v, t] });
  }

  exponentialRampToValueAtTime(v: number, t: number): void {
    this.value = v;
    this.calls.push({ method: 'exponentialRampToValueAtTime', args: [v, t] });
  }

  cancelScheduledValues(t: number): void {
    this.calls.push({ method: 'cancelScheduledValues', args: [t] });
  }
}

class FakeAudioNode {
  kind: string;
  disconnectCount = 0;
  connectedTo: FakeAudioNode[] = [];
  private readonly edges: ConnectionEdge[];

  constructor(kind: string, edges: ConnectionEdge[]) {
    this.kind = kind;
    this.edges = edges;
  }

  connect(target: FakeAudioNode): FakeAudioNode {
    this.connectedTo.push(target);
    this.edges.push({ from: this, to: target });
    return target;
  }

  disconnect(): void {
    this.disconnectCount += 1;
  }
}

class FakeGainNode extends FakeAudioNode {
  gain = new FakeAudioParam(1);
  constructor(edges: ConnectionEdge[]) {
    super('GainNode', edges);
  }
}

class FakeCompressorNode extends FakeAudioNode {
  threshold = new FakeAudioParam(-24);
  knee = new FakeAudioParam(30);
  ratio = new FakeAudioParam(12);
  attack = new FakeAudioParam(0.003);
  release = new FakeAudioParam(0.25);
  constructor(edges: ConnectionEdge[]) {
    super('DynamicsCompressorNode', edges);
  }
}

class FakeBiquadFilterNode extends FakeAudioNode {
  type = 'lowpass';
  frequency = new FakeAudioParam(350);
  Q = new FakeAudioParam(1);
  constructor(edges: ConnectionEdge[]) {
    super('BiquadFilterNode', edges);
  }
}

class FakeOscillatorNode extends FakeAudioNode {
  type = 'sine';
  frequency = new FakeAudioParam(440);
  onended: (() => void) | null = null;
  started = false;
  stopped = false;
  stopCallCount = 0;

  constructor(edges: ConnectionEdge[]) {
    super('OscillatorNode', edges);
  }

  start(_t?: number): void {
    this.started = true;
  }

  stop(_t?: number): void {
    this.stopped = true;
    this.stopCallCount += 1;
  }

  triggerEnded(): void {
    this.onended?.();
  }
}

class FakeBufferSourceNode extends FakeAudioNode {
  buffer: unknown = null;
  onended: (() => void) | null = null;
  started = false;
  stopped = false;
  stopCallCount = 0;

  constructor(edges: ConnectionEdge[]) {
    super('AudioBufferSourceNode', edges);
  }

  start(_t?: number): void {
    this.started = true;
  }

  stop(_t?: number): void {
    this.stopped = true;
    this.stopCallCount += 1;
  }

  triggerEnded(): void {
    this.onended?.();
  }
}

class FakeAudioContext {
  state: 'suspended' | 'running' | 'closed' = 'suspended';
  currentTime = 1.0;
  sampleRate = 48000;
  edges: ConnectionEdge[] = [];
  destination: FakeAudioNode;
  gains: FakeGainNode[] = [];
  compressors: FakeCompressorNode[] = [];
  oscillators: FakeOscillatorNode[] = [];
  bufferSources: FakeBufferSourceNode[] = [];
  resumeCalls = 0;
  suspendCalls = 0;
  closeCalls = 0;
  throwOnCreateOscillator = false;

  constructor() {
    this.destination = new FakeAudioNode('DestinationNode', this.edges);
  }

  createGain(): GainNode {
    const node = new FakeGainNode(this.edges);
    this.gains.push(node);
    return node as unknown as GainNode;
  }

  createDynamicsCompressor(): DynamicsCompressorNode {
    const node = new FakeCompressorNode(this.edges);
    this.compressors.push(node);
    return node as unknown as DynamicsCompressorNode;
  }

  createBiquadFilter(): BiquadFilterNode {
    return new FakeBiquadFilterNode(this.edges) as unknown as BiquadFilterNode;
  }

  createOscillator(): OscillatorNode {
    if (this.throwOnCreateOscillator) {
      throw new Error('simulated WebAudio oscillator failure');
    }
    const node = new FakeOscillatorNode(this.edges);
    this.oscillators.push(node);
    return node as unknown as OscillatorNode;
  }

  createBufferSource(): AudioBufferSourceNode {
    const node = new FakeBufferSourceNode(this.edges);
    this.bufferSources.push(node);
    return node as unknown as AudioBufferSourceNode;
  }

  createBuffer(_channels: number, length: number, _sampleRate: number): AudioBuffer {
    const data = new Float32Array(length);
    return {
      getChannelData: () => data,
    } as unknown as AudioBuffer;
  }

  resume(): Promise<void> {
    this.resumeCalls += 1;
    if (this.state === 'suspended') {
      this.state = 'running';
    }
    return Promise.resolve();
  }

  suspend(): Promise<void> {
    this.suspendCalls += 1;
    if (this.state === 'running') {
      this.state = 'suspended';
    }
    return Promise.resolve();
  }

  close(): Promise<void> {
    this.closeCalls += 1;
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
  loadCalls = 0;
  listeners = new Map<string, Set<(...args: unknown[]) => void>>();

  constructor() {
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

  load(): void {
    this.loadCalls += 1;
  }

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

  listenerCount(type: string): number {
    return this.listeners.get(type)?.size ?? 0;
  }
}

function createFakeLocalStorage(): Storage {
  const store = new Map<string, string>();
  return {
    get length() {
      return store.size;
    },
    clear: () => store.clear(),
    getItem: (key: string) => store.get(key) ?? null,
    key: (index: number) => Array.from(store.keys())[index] ?? null,
    removeItem: (key: string) => {
      store.delete(key);
    },
    setItem: (key: string, value: string) => {
      store.set(key, String(value));
    },
  };
}

describe('PHASE CF-05 Global Audio System', () => {
  let fakeCtx: FakeAudioContext;
  let originalWindow: unknown;
  let originalAudio: unknown;

  beforeEach(() => {
    vi.useFakeTimers();
    FakeHtmlAudioElement.instances = [];
    fakeCtx = new FakeAudioContext();
    originalWindow = (globalThis as { window?: unknown }).window;
    originalAudio = (globalThis as { Audio?: unknown }).Audio;

    const fakeStorage = createFakeLocalStorage();
    (globalThis as { window?: unknown }).window = {
      AudioContext: class {
        constructor() {
          return fakeCtx;
        }
      },
      localStorage: fakeStorage,
      setInterval: globalThis.setInterval.bind(globalThis),
      clearInterval: globalThis.clearInterval.bind(globalThis),
      setTimeout: globalThis.setTimeout.bind(globalThis),
      clearTimeout: globalThis.clearTimeout.bind(globalThis),
    };
    (globalThis as { Audio?: unknown }).Audio = FakeHtmlAudioElement;
  });

  afterEach(() => {
    vi.useRealTimers();
    (globalThis as { window?: unknown }).window = originalWindow;
    (globalThis as { Audio?: unknown }).Audio = originalAudio;
  });

  describe('CF-05-1 & CF-05-3: Unified Audio Bus Topology & Single Compressor', () => {
    it('builds exact single-instance graph combat/boss->sfx->compressor->master->destination, ui/bgm->compressor', () => {
      const bus = new AudioBusSystem();
      const graph = bus.attachContext(fakeCtx as unknown as AudioContext, false);
      expect(graph).not.toBeNull();
      expect(bus.getGraphCreateCount()).toBe(1);
      expect(bus.getCompressorCreateCount()).toBe(1);

      // Repeated attach of same context must NOT rebuild graph or duplicate compressor
      bus.attachContext(fakeCtx as unknown as AudioContext, false);
      expect(bus.getGraphCreateCount()).toBe(1);
      expect(bus.getCompressorCreateCount()).toBe(1);
      expect(fakeCtx.compressors).toHaveLength(1);

      const comp = fakeCtx.compressors[0];
      expect(comp.threshold.value).toBe(AUDIO_COMPRESSOR_CONFIG.threshold);
      expect(comp.knee.value).toBe(AUDIO_COMPRESSOR_CONFIG.knee);
      expect(comp.ratio.value).toBe(AUDIO_COMPRESSOR_CONFIG.ratio);
      expect(comp.attack.value).toBe(AUDIO_COMPRESSOR_CONFIG.attack);
      expect(comp.release.value).toBe(AUDIO_COMPRESSOR_CONFIG.release);

      const g = graph as unknown as {
        master: FakeGainNode;
        bgm: FakeGainNode;
        sfx: FakeGainNode;
        combat: FakeGainNode;
        boss: FakeGainNode;
        ui: FakeGainNode;
        compressor: FakeCompressorNode;
      };

      expect(g.combat.connectedTo).toEqual([g.sfx]);
      expect(g.boss.connectedTo).toEqual([g.sfx]);
      expect(g.sfx.connectedTo).toEqual([g.compressor]);
      expect(g.ui.connectedTo).toEqual([g.compressor]);
      expect(g.bgm.connectedTo).toEqual([g.compressor]);
      expect(g.compressor.connectedTo).toEqual([g.master]);
      expect(g.master.connectedTo).toEqual([fakeCtx.destination]);

      // No direct connection from sub-buses to destination
      const directToDest = fakeCtx.edges.filter((e) => e.to === fakeCtx.destination);
      expect(directToDest).toHaveLength(1);
      expect(directToDest[0].from).toBe(g.master);

      bus.dispose();
    });

    it('routes all 20 CombatSoundEvents through combat or boss bus and never directly to destination', () => {
      const bus = new AudioBusSystem();
      bus.attachContext(fakeCtx as unknown as AudioContext, false);
      const audio = new CombatAudioManager();
      audio.attachBus(bus);
      audio.unlock();

      const allEvents = Object.keys(COMBAT_SOUND_REGISTRY) as CombatSoundEvent[];
      expect(allEvents).toHaveLength(20);

      for (const evt of allEvents) {
        const desc = COMBAT_SOUND_REGISTRY[evt];
        if (evt.startsWith('boss_')) {
          expect(desc.bus).toBe('boss');
        } else {
          expect(desc.bus).toBe('combat');
        }
        audio.stopTransientVoices();
        expect(audio.play(evt)).toBe(true);
      }

      const directToDest = fakeCtx.edges.filter((e) => e.to === fakeCtx.destination);
      expect(directToDest).toHaveLength(1);
      expect(directToDest[0].from).toBe(bus.getGraph()?.master as unknown as FakeAudioNode);

      audio.dispose();
      bus.dispose();
    });
  });

  describe('CF-05-2: Global Volume Controls, Clamping, Smooth Ramp & Persistence', () => {
    it('clamps out-of-range and rejects NaN/Infinity values cleanly', () => {
      expect(sanitizeAudioVolume(-0.5, 0.7)).toBe(0);
      expect(sanitizeAudioVolume(1.8, 0.7)).toBe(1);
      expect(sanitizeAudioVolume(Number.NaN, 0.7)).toBe(0.7);
      expect(sanitizeAudioVolume(Number.POSITIVE_INFINITY, 0.4)).toBe(0.4);

      const normalized = normalizeAudioVolumeSettings({
        master: 2,
        bgm: -1,
        sfx: Number.NaN,
        ui: 0.35,
        boss: 0.8,
        muted: true,
      });
      expect(normalized).toEqual({
        master: 1,
        bgm: 0,
        sfx: DEFAULT_AUDIO_VOLUME_SETTINGS.sfx,
        ui: 0.35,
        boss: 0.8,
        muted: true,
      });
    });

    it('scales channels independently, applies master multiplier, ramps smoothly, and restores after unmute without rebuilding AudioContext', () => {
      const bus = new AudioBusSystem();
      bus.attachContext(fakeCtx as unknown as AudioContext, false);
      bus.unlock();
      const ctxRef = bus.getAudioContext();

      bus.setSettings({ master: 0.8, bgm: 0.5, sfx: 0.6, ui: 0.4, boss: 0.9, muted: false });
      expect(bus.getEffectiveBgmVolume()).toBeCloseTo(0.8 * 0.5, 5);
      expect(bus.getEffectiveBusGain('combat')).toBeCloseTo(0.8 * 0.6, 5);
      expect(bus.getEffectiveBusGain('boss')).toBeCloseTo(0.8 * 0.6 * 0.9, 5);
      expect(bus.getEffectiveBusGain('ui')).toBeCloseTo(0.8 * 0.4, 5);

      // Verify smooth ramp calls on master GainNode
      const masterNode = bus.getGraph()?.master as unknown as FakeGainNode;
      expect(masterNode.gain.calls.some((c) => c.method === 'linearRampToValueAtTime')).toBe(true);

      // Mute zeroes effective output while preserving channel values
      bus.setMuted(true);
      expect(bus.getEffectiveBgmVolume()).toBe(0);
      expect(bus.getEffectiveBusGain('combat')).toBe(0);
      expect(bus.getSettings().bgm).toBe(0.5);
      expect(bus.getSettings().sfx).toBe(0.6);

      // Unmute restores exact prior levels and keeps the exact same AudioContext
      bus.setMuted(false);
      expect(bus.getEffectiveBgmVolume()).toBeCloseTo(0.4, 5);
      expect(bus.getAudioContext()).toBe(ctxRef);
      expect(bus.getGraphCreateCount()).toBe(1);

      bus.dispose();
    });

    it('persists and restores audioVolumes through LocalSaveManager safely', () => {
      saveGameUserSettings({
        audioMuted: false,
        audioVolumes: {
          master: 0.65,
          bgm: 0.4,
          sfx: 0.75,
          ui: 0.55,
          boss: 0.95,
          muted: false,
        },
        qualityTier: 'high',
      });

      const loaded = loadGameUserSettings();
      expect(loaded.audioMuted).toBe(false);
      expect(loaded.qualityTier).toBe('high');
      expect(loaded.audioVolumes).toEqual({
        master: 0.65,
        bgm: 0.4,
        sfx: 0.75,
        ui: 0.55,
        boss: 0.95,
        muted: false,
      });

      // Legacy save without audioVolumes migrates cleanly
      (globalThis as { window: { localStorage: Storage } }).window.localStorage.setItem(
        GAME_SETTINGS_STORAGE_KEY,
        JSON.stringify({ audioMuted: true, qualityTier: 'medium' }),
      );
      const legacyLoaded = loadGameUserSettings();
      expect(legacyLoaded.audioMuted).toBe(true);
      expect(legacyLoaded.audioVolumes?.muted).toBe(true);
      expect(legacyLoaded.audioVolumes?.master).toBe(DEFAULT_AUDIO_VOLUME_SETTINGS.master);
    });
  });

  describe('CF-05-4: Dynamic BGM Mixing & Ducking Priority Recovery', () => {
    it('arbitrates stacked states by priority and recovers smoothly without permanent attenuation', () => {
      const duck = new BgmDuckingController();
      expect(duck.getActiveState()).toBe('explore');
      expect(duck.getCurrentMultiplier()).toBeCloseTo(1.0, 5);

      // Combat + Boss + Telegraph + Finisher + Pause stacked
      duck.setStateActive('normal_combat', true);
      expect(duck.getActiveState()).toBe('normal_combat');
      duck.setStateActive('boss_combat', true);
      expect(duck.getActiveState()).toBe('boss_combat');
      duck.setStateActive('boss_telegraph', true);
      expect(duck.getActiveState()).toBe('boss_telegraph');
      duck.setStateActive('finisher', true);
      expect(duck.getActiveState()).toBe('finisher');
      duck.setStateActive('paused', true);
      expect(duck.getActiveState()).toBe('paused');
      expect(duck.getTargetMultiplier()).toBe(0);

      // Release from top down and confirm exact state recovery
      duck.setStateActive('paused', false);
      expect(duck.getActiveState()).toBe('finisher');
      duck.setStateActive('finisher', false);
      expect(duck.getActiveState()).toBe('boss_telegraph');
      duck.setStateActive('boss_telegraph', false);
      expect(duck.getActiveState()).toBe('boss_combat');
      duck.setStateActive('boss_combat', false);
      expect(duck.getActiveState()).toBe('normal_combat');
      duck.setStateActive('normal_combat', false);
      expect(duck.getActiveState()).toBe('explore');
      expect(duck.getTargetMultiplier()).toBeCloseTo(1.0, 5);

      // Advance time and verify full recovery to 1.0 (no permanent volume loss)
      for (let i = 0; i < 60; i += 1) {
        duck.update(0.05);
      }
      expect(duck.getCurrentMultiplier()).toBeCloseTo(1.0, 3);
      expect(duck.getCurrentMultiplier()).toBeGreaterThanOrEqual(0);
      expect(duck.getCurrentMultiplier()).toBeLessThanOrEqual(1);
    });

    it('supports timed duck requests with TTL expiration and smooth cancel', () => {
      const duck = new BgmDuckingController();
      duck.requestDuck('test_burst', 'boss_telegraph', 0.4);
      expect(duck.getActiveState()).toBe('boss_telegraph');
      duck.update(0.2);
      expect(duck.getCurrentMultiplier()).toBeLessThan(1.0);
      expect(duck.getCurrentMultiplier()).toBeGreaterThanOrEqual(
        BGM_MIX_STATE_SPECS.boss_telegraph.duckMultiplier - 0.01,
      );

      duck.update(0.3);
      expect(duck.getActiveState()).toBe('explore');
      for (let i = 0; i < 60; i += 1) {
        duck.update(0.05);
      }
      expect(duck.getCurrentMultiplier()).toBeCloseTo(1.0, 3);
    });

    it('preserves all 10 realm BGM track entries unchanged', () => {
      expect(Object.keys(REALM_BGM_TRACKS)).toHaveLength(10);
    });
  });

  describe('CF-05-5: Sound Priority, Concurrency Cap, Preemption & AOE / CF-01A Dedup', () => {
    it('enforces concurrent voice cap, rejects excess low priority, and preempts for critical boss_telegraph_warn / finisher', () => {
      const bus = new AudioBusSystem();
      bus.attachContext(fakeCtx as unknown as AudioContext, false);
      const audio = new CombatAudioManager();
      audio.attachBus(bus);
      audio.unlock();

      // Fill up voice cap using all distinct non-critical events (avoids per-event cooldown)
      const fillerEvents: CombatSoundEvent[] = [
        'sword_light',
        'heavy_charge',
        'heavy_release',
        'sword_hit',
        'crit_hit',
        'shield_block',
        'player_hit',
        'dodge_whoosh',
        'skill_shield_bash',
        'skill_azure_thrust',
        'skill_fortitude',
        'skill_berserk',
        'boss_bite',
        'boss_tail_sweep',
      ];
      expect(fillerEvents).toHaveLength(COMBAT_AUDIO_CONCURRENCY_LIMITS.maxConcurrentVoices);
      for (const evt of fillerEvents) {
        expect(audio.play(evt)).toBe(true);
      }
      expect(audio.getActiveVoiceCount()).toBe(COMBAT_AUDIO_CONCURRENCY_LIMITS.maxConcurrentVoices);

      // Extra low-priority sound while on cooldown/cap is rejected
      vi.advanceTimersByTime(10);
      expect(audio.play('sword_light')).toBe(false);
      expect(audio.getDroppedCount()).toBeGreaterThan(0);

      // Critical telegraph warning MUST preempt a lower-priority voice and play
      const beforePreempt = audio.getPreemptedCount();
      const warnPlayed = audio.play('boss_telegraph_warn');
      expect(warnPlayed).toBe(true);
      expect(audio.getPreemptedCount()).toBeGreaterThan(beforePreempt);

      // Critical finisher hit MUST also play cleanly (advance past heavy_release cooldown only; other voices stay active)
      vi.advanceTimersByTime(COMBAT_SOUND_REGISTRY.heavy_release.minIntervalMs + 5);
      const finisherPlayed = audio.play('heavy_release', { isFinisher: true, priority: 'critical' });
      expect(finisherPlayed).toBe(true);

      audio.dispose();
      bus.dispose();
    });

    it('deduplicates same attackInstanceId across AOE multi-target hits without muting distinct attacks', () => {
      const bus = new AudioBusSystem();
      bus.attachContext(fakeCtx as unknown as AudioContext, false);
      const audio = new CombatAudioManager();
      audio.attachBus(bus);
      audio.unlock();

      expect(audio.play('sword_hit', { attackInstanceId: 'atk_101' })).toBe(true);
      expect(audio.play('sword_hit', { attackInstanceId: 'atk_101' })).toBe(false);
      expect(audio.getLastRejectionReason()).toBe('duplicate_attack_instance');

      // Different attack instance ID must play normally after cooldown (keeps combo rhythm!)
      vi.advanceTimersByTime(COMBAT_SOUND_REGISTRY.sword_hit.minIntervalMs + 5);
      expect(audio.play('sword_hit', { attackInstanceId: 'atk_102' })).toBe(true);
      expect(audio.getPlayCount('sword_hit')).toBe(2);

      // CF-01A boss_hit dedup: independent event counts remain clean when boss_hit is used without sword_hit
      expect(audio.play('boss_hit', { attackInstanceId: 'boss_atk_1', isHeavy: true })).toBe(true);
      expect(audio.play('boss_hit', { attackInstanceId: 'boss_atk_1', isHeavy: true })).toBe(false);
      expect(audio.getPlayCount('boss_hit')).toBe(1);

      audio.dispose();
      bus.dispose();
    });
  });

  describe('CF-05-6: Lifecycle (Realm Switch Fade, Death/Respawn, Pause/Resume, Unlock, Dispose & Error Isolation)', () => {
    it('handles realm switch fade-out/fade-in, death/respawn ducking, pause/resume, and full cleanup on dispose', async () => {
      const sys = new GlobalAudioSystem({ master: 0.9, bgm: 0.5, sfx: 0.8, ui: 0.7, boss: 0.9 });
      const combat = new CombatAudioManager();
      sys.attachCombatAudio(combat);
      sys.unlock();
      expect(fakeCtx.resumeCalls).toBeGreaterThanOrEqual(1);

      // Realm 1 starts playing and fades in smoothly to target 0.45
      sys.playForRealm('lake_secret');
      await Promise.resolve();
      vi.advanceTimersByTime(600);
      expect(sys.bgm.getCurrentRealmId()).toBe('lake_secret');
      const track1 = FakeHtmlAudioElement.instances[0];
      expect(track1.playCalls).toBe(1);
      expect(track1.volume).toBeCloseTo(0.45, 3);

      // Switch to Realm 2 -> outgoing track fades out smoothly
      sys.playForRealm('amber_canyon');
      expect(sys.bgm.getCurrentRealmId()).toBe('amber_canyon');
      expect(sys.bgm.hasOutgoingFade()).toBe(true);
      vi.advanceTimersByTime(600);
      expect(sys.bgm.hasOutgoingFade()).toBe(false);
      expect(track1.pauseCalls).toBeGreaterThanOrEqual(1);
      expect(track1.listenerCount('error')).toBe(0);

      // Pause & resume
      combat.play('sword_light');
      sys.setPaused(true);
      expect(sys.bgm.isPaused()).toBe(true);
      expect(combat.getActiveVoiceCount()).toBe(0);
      expect(sys.bus.getEffectiveBgmVolume()).toBe(0);

      sys.setPaused(false);
      expect(sys.bgm.isPaused()).toBe(false);
      expect(sys.bus.getEffectiveBgmVolume()).toBeCloseTo(0.45, 3);

      // Hero death ducks BGM to player_dead multiplier, respawn recovers smoothly
      sys.onHeroDeath();
      for (let i = 0; i < 40; i += 1) {
        sys.update(0.05, {
          hasActiveNormalCombat: false,
          hasActiveBossCombat: false,
          isBossTelegraphing: false,
          isFinisherActive: false,
        });
      }
      expect(sys.bus.getBgmDuckMultiplier()).toBeCloseTo(
        BGM_MIX_STATE_SPECS.player_dead.duckMultiplier,
        2,
      );

      sys.onHeroRespawn();
      for (let i = 0; i < 60; i += 1) {
        sys.update(0.05, {
          hasActiveNormalCombat: false,
          hasActiveBossCombat: false,
          isBossTelegraphing: false,
          isFinisherActive: false,
        });
      }
      expect(sys.bus.getBgmDuckMultiplier()).toBeCloseTo(1.0, 2);

      // Switching realm preserves user volume settings & shared AudioContext
      const ctxBefore = sys.bus.getAudioContext();
      sys.stopRealmAudio();
      sys.attachCombatAudio(null);
      const nextCombat = new CombatAudioManager();
      sys.attachCombatAudio(nextCombat);
      expect(sys.getVolumes().master).toBe(0.9);
      expect(sys.bus.getAudioContext()).toBe(ctxBefore);

      // Double dispose must be safe and clean listeners/voices
      sys.dispose();
      sys.dispose();
      expect(sys.bus.isDisposed()).toBe(true);
      expect(nextCombat.getActiveVoiceCount()).toBe(0);
      for (const el of FakeHtmlAudioElement.instances) {
        expect(el.listenerCount('error')).toBe(0);
      }
    });

    it('isolates Web Audio runtime exceptions so audio failures never halt game loop', async () => {
      const bus = new AudioBusSystem();
      bus.attachContext(fakeCtx as unknown as AudioContext, false);
      const audio = new CombatAudioManager();
      audio.attachBus(bus);
      audio.unlock();

      fakeCtx.throwOnCreateOscillator = true;
      expect(() => audio.play('sword_light')).not.toThrow();

      // Player stop(true) fade followed by immediate dispose must clean timers/listeners safely
      const player = new RealmBgmPlayer({ volume: 0.4 });
      player.playForRealm('lake_secret');
      await Promise.resolve();
      vi.advanceTimersByTime(600);
      player.stop(true);
      expect(player.hasOutgoingFade()).toBe(true);
      player.dispose();
      expect(player.hasOutgoingFade()).toBe(false);

      audio.dispose();
      bus.dispose();
    });
  });
});
