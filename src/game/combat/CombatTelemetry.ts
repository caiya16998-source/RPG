import type { TemporaryAssetRecord } from '../../engine/rendering/SceneLifecycle.ts';
import type {
  ActivePlayerCrowdControl,
  AttackPhase,
  CombatAnimationState,
  CombatComboSnapshot,
  CombatRuntimeSnapshot,
  FloatingCombatPopup,
  SwordAttackId,
  TrainingDummySnapshot,
} from './CombatTypes.ts';

export interface CombatTelemetryInput {
  heroHp: number;
  heroMaxHp: number;
  heroAttack: number;
  heroDefense: number;
  activeCombatState: CombatAnimationState | null;
  attackId: SwordAttackId | null;
  attackPhase: AttackPhase;
  comboStep: number;
  isBlocking: boolean;
  isChargingHeavy: boolean;
  heavyChargeRatio: number;
  totalHitsLanded: number;
  totalBlocksSucceeded: number;
  lastEventMessage: string | null;
  softLockTargetId?: string | null;
  softLockTargetName?: string | null;
  activePlayerCc?: ActivePlayerCrowdControl | null;
  ccImmunityRemainingSec?: number;
  combo?: CombatComboSnapshot;
  targets: readonly TrainingDummySnapshot[];
  popups: readonly FloatingCombatPopup[];
}

/**
 * 战斗运行快照与临时测试资产清单构建器（CombatTelemetry）
 */
export class CombatTelemetry {
  static buildSnapshot(input: CombatTelemetryInput): CombatRuntimeSnapshot {
    const rawCount = input.combo?.count ?? 0;
    const safeCount = Number.isFinite(rawCount) && rawCount > 0 ? Math.floor(rawCount) : 0;
    const rawRatio = input.combo?.remainingRatio ?? 0;
    const safeRatio =
      safeCount > 0 && Number.isFinite(rawRatio) ? Math.max(0, Math.min(1, rawRatio)) : 0;

    return {
      heroHp: input.heroHp,
      heroMaxHp: input.heroMaxHp,
      heroAttack: input.heroAttack,
      heroDefense: input.heroDefense,
      activeCombatState: input.activeCombatState,
      attackId: input.attackId,
      attackPhase: input.attackPhase,
      comboStep: input.comboStep,
      isBlocking: input.isBlocking,
      isChargingHeavy: input.isChargingHeavy,
      heavyChargeRatio: input.heavyChargeRatio,
      totalHitsLanded: input.totalHitsLanded,
      totalBlocksSucceeded: input.totalBlocksSucceeded,
      lastEventMessage: input.lastEventMessage,
      softLockTargetId: input.softLockTargetId ?? null,
      softLockTargetName: input.softLockTargetName ?? null,
      activePlayerCc: input.activePlayerCc ? { ...input.activePlayerCc } : null,
      ccImmunityRemainingSec: input.ccImmunityRemainingSec ?? 0,
      combo: {
        count: safeCount,
        remainingRatio: safeRatio,
        isActive: safeCount > 0 && Boolean(input.combo?.isActive ?? safeRatio > 0),
      },
      targets: input.targets.map((t) => ({ ...t, position: { ...t.position } })),
      popups: input.popups.map((p) => ({ ...p })),
    };
  }

  static getTemporaryCombatAssetRecords(dummyCount: number): TemporaryAssetRecord[] {
    const records: TemporaryAssetRecord[] = [];
    if (dummyCount > 0) {
      records.push({
        key: 'temp_training_dummy',
        label: '临时战斗训练木桩（InstancedMesh 合批·非正式怪物·可重置）',
        category: 'combat_test',
        replaceableByGlb: '/assets/models/props/training_dummy_temp.glb',
        instanced: true,
        instanceCount: dummyCount,
      });
    }
    records.push(
      {
        key: 'temp_combat_procedural_anims',
        label: '主角临时程序化战斗动画（Attack_1~3 / Heavy / Block / HitReact / Dodge）',
        category: 'animation',
        replaceableByGlb: '/assets/models/hero/hero_boy_sword_shield.glb',
        instanced: false,
        instanceCount: 1,
      },
      {
        key: 'temp_combat_vfx_pool',
        label: '战斗视觉特效对象池（单 InstancedMesh · 含主角、普通怪与 BOSS 招式水浪）',
        category: 'vfx',
        replaceableByGlb: '/assets/vfx/combat_slash_atlas.png',
        instanced: true,
        instanceCount: 72,
      },
      {
        key: 'temp_combat_audio_synth',
        label: '战斗音效 15 槽位占位（含 8 项 BOSS 音效与终段预警提示 · Web Audio 程序化合成）',
        category: 'audio',
        replaceableByGlb: '/assets/audio/sfx/*.ogg',
        instanced: false,
        instanceCount: 15,
      },
    );
    return records;
  }
}
