import type { TemporaryAssetRecord } from '../../engine/rendering/SceneLifecycle.ts';
import type {
  AttackPhase,
  CombatAnimationState,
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
  targets: readonly TrainingDummySnapshot[];
  popups: readonly FloatingCombatPopup[];
}

/**
 * 战斗运行快照与临时测试资产清单构建器（CombatTelemetry）
 */
export class CombatTelemetry {
  static buildSnapshot(input: CombatTelemetryInput): CombatRuntimeSnapshot {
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
      targets: input.targets.map((t) => ({ ...t, position: { ...t.position } })),
      popups: input.popups.map((p) => ({ ...p })),
    };
  }

  static getTemporaryCombatAssetRecords(dummyCount: number): TemporaryAssetRecord[] {
    return [
      {
        key: 'temp_training_dummy',
        label: '临时战斗训练木桩（InstancedMesh 合批·非正式怪物·可重置）',
        category: 'combat_test',
        replaceableByGlb: '/assets/models/props/training_dummy_temp.glb',
        instanced: true,
        instanceCount: dummyCount,
      },
      {
        key: 'temp_combat_procedural_anims',
        label: '主角临时程序化战斗动画（Attack_1~3 / Heavy / Block / HitReact）',
        category: 'animation',
        replaceableByGlb: '/assets/models/hero/hero_boy_sword_shield.glb',
        instanced: false,
        instanceCount: 1,
      },
    ];
  }
}
