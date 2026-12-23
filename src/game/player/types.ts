import type * as THREE from 'three';
import type { SurfaceType, MovementResolution } from '../../engine/collision/types.ts';

export type PlayerAnimationState =
  | 'Idle'
  | 'Walk'
  | 'Run'
  | 'Jump'
  | 'Fall'
  | 'Land'
  | 'Dodge'
  | 'Turn';

export interface AnimationTransitionRule {
  readonly state: PlayerAnimationState;
  readonly priority: number;
  readonly blendSec: number;
  readonly interruptibleBy: readonly PlayerAnimationState[];
  readonly description: string;
}

/**
 * 统一角色动画状态优先级、过渡混合时间与打断规则表
 */
export const PLAYER_ANIMATION_RULES: Readonly<
  Record<PlayerAnimationState, AnimationTransitionRule>
> = {
  Idle: {
    state: 'Idle',
    priority: 0,
    blendSec: 0.18,
    interruptibleBy: ['Walk', 'Run', 'Turn', 'Jump', 'Fall', 'Dodge'],
    description: '站立待机：自然呼吸与轻柔披风摆动，随时可被移动、跳跃或闪避打断',
  },
  Walk: {
    state: 'Walk',
    priority: 10,
    blendSec: 0.14,
    interruptibleBy: ['Idle', 'Run', 'Turn', 'Jump', 'Fall', 'Dodge'],
    description: '行走状态：步频与水平位移同步，防脚底滑动',
  },
  Run: {
    state: 'Run',
    priority: 15,
    blendSec: 0.13,
    interruptibleBy: ['Idle', 'Walk', 'Turn', 'Jump', 'Fall', 'Dodge'],
    description: '奔跑状态：前倾冲刺姿态与协调摆臂，披风随风扬起',
  },
  Turn: {
    state: 'Turn',
    priority: 20,
    blendSec: 0.1,
    interruptibleBy: ['Walk', 'Run', 'Idle', 'Jump', 'Fall', 'Dodge'],
    description: '急转过渡：移动方向大幅折返时身体顺滑压弯转向',
  },
  Land: {
    state: 'Land',
    priority: 30,
    blendSec: 0.09,
    interruptibleBy: ['Idle', 'Jump', 'Dodge', 'Run', 'Walk'],
    description: '落地缓冲：屈膝承重，短暂停顿后回落待机或立即衔接移动/跳跃/闪避',
  },
  Fall: {
    state: 'Fall',
    priority: 35,
    blendSec: 0.12,
    interruptibleBy: ['Land', 'Jump', 'Dodge'],
    description: '空中下落：支持空中二段跳（Jump）或落地缓冲（Land）',
  },
  Jump: {
    state: 'Jump',
    priority: 40,
    blendSec: 0.08,
    interruptibleBy: ['Fall', 'Land', 'Jump', 'Dodge'],
    description: '起跳与二段跳：上升期结束后自然转入 Fall，可衔接二段跳',
  },
  Dodge: {
    state: 'Dodge',
    priority: 50,
    blendSec: 0.07,
    interruptibleBy: ['Fall'],
    description: '闪避位移：高优先级短促位移冲刺（无无敌帧、无精力消耗），结束后恢复常规移动',
  },
};

export type SkillAnimationState =
  | 'Skill_ShieldBash'
  | 'Skill_AzureThrust'
  | 'Skill_Fortitude'
  | 'Skill_Berserk'
  | 'Skill_DreamlightFinisher';

export type UpperBodySkillAnimationState = 'Skill_Fortitude' | 'Skill_Berserk';

export type FinisherSubPhase = 'charge' | 'beat' | 'climax' | 'settle';

export interface FinisherBeatDrive {
  subPhase: FinisherSubPhase;
  /** 0..9 对应真实 beatTimes 索引；起势阶段为 -1，终爆/收势为 9 */
  beatIndex: number;
  isHeavyBeat: boolean;
  /** 当前阶段/拍内归一化进度 0..1 */
  localProgress: number;
  /** 整体演出时间（秒） */
  elapsedSec: number;
}

export type PlayerFullAnimationState =
  | PlayerAnimationState
  | 'Attack_1'
  | 'Attack_2'
  | 'Attack_3'
  | 'HeavyAttack'
  | 'Block'
  | 'HitReact'
  | 'Death'
  | SkillAnimationState;

export interface SkillAnimationRule {
  readonly state: SkillAnimationState;
  readonly priority: number;
  readonly blendSec: number;
  readonly interruptibleBy: readonly PlayerFullAnimationState[];
  readonly isUpperBodyOverlay: boolean;
  readonly description: string;
}

/**
 * PHASE CF-06：五项主动技能独立动画规则表（与原有 8 项 PLAYER_ANIMATION_RULES 完全解耦）
 */
export const SKILL_ANIMATION_RULES: Readonly<
  Record<SkillAnimationState, SkillAnimationRule>
> = {
  Skill_ShieldBash: {
    state: 'Skill_ShieldBash',
    priority: 52,
    blendSec: 0.06,
    interruptibleBy: ['Death', 'HitReact', 'Dodge'],
    isUpperBodyOverlay: false,
    description: '盾击独立动作：沉身蓄盾 -> 左肩前顶爆发撞击 -> 稳身收势（收势段可取消）',
  },
  Skill_AzureThrust: {
    state: 'Skill_AzureThrust',
    priority: 54,
    blendSec: 0.055,
    interruptibleBy: ['Death', 'HitReact'],
    isUpperBodyOverlay: false,
    description: '突刺独立动作：与 0.44s 位移曲线严格同步的压身直刺与滑步收剑',
  },
  Skill_Fortitude: {
    state: 'Skill_Fortitude',
    priority: 25,
    blendSec: 0.08,
    interruptibleBy: [
      'Death',
      'HitReact',
      'Dodge',
      'Attack_1',
      'Attack_2',
      'Attack_3',
      'HeavyAttack',
      'Block',
      'Skill_ShieldBash',
      'Skill_AzureThrust',
      'Skill_Berserk',
      'Skill_DreamlightFinisher',
    ],
    isUpperBodyOverlay: true,
    description: '坚毅上身叠加动作：举盾护胸与竖剑宣誓，完整保留移动下肢步态',
  },
  Skill_Berserk: {
    state: 'Skill_Berserk',
    priority: 25,
    blendSec: 0.08,
    interruptibleBy: [
      'Death',
      'HitReact',
      'Dodge',
      'Attack_1',
      'Attack_2',
      'Attack_3',
      'HeavyAttack',
      'Block',
      'Skill_ShieldBash',
      'Skill_AzureThrust',
      'Skill_Fortitude',
      'Skill_DreamlightFinisher',
    ],
    isUpperBodyOverlay: true,
    description: '狂暴上身叠加动作：蓄劲内收后展臂扬剑战吼，完整保留移动下肢步态',
  },
  Skill_DreamlightFinisher: {
    state: 'Skill_DreamlightFinisher',
    priority: 90,
    blendSec: 0.055,
    interruptibleBy: ['Death'],
    isUpperBodyOverlay: false,
    description: '星辉暴击终结技独立动作：聚星起势 -> 十拍星穹连斩 -> 凌空星坠终爆 -> 可取消收剑余韵',
  },
};

export interface PlayerMoveCommand {
  /** 归一化横向输入（-1 左 .. +1 右） */
  right: number;
  /** 归一化纵向输入（-1 后 .. +1 前） */
  forward: number;
  /** 是否限制为慢走（如 PC 按住 Alt 或手机摇杆轻推） */
  walkOnly: boolean;
  /** 边沿触发：跳跃 / 二段跳请求 */
  jumpRequested: boolean;
  /** 边沿触发：闪避请求 */
  dodgeRequested: boolean;
}

export interface PlayerRuntimeSnapshot {
  position: { x: number; y: number; z: number };
  velocity: { x: number; y: number; z: number };
  horizontalSpeed: number;
  facingYaw: number;
  grounded: boolean;
  jumpsUsed: number;
  maxJumps: number;
  canDoubleJump: boolean;
  isDodging: boolean;
  isSkillCharging?: boolean;
  dodgeCooldownRemaining: number;
  animationState: PlayerFullAnimationState;
  surfaceType: SurfaceType;
  blockedBy: MovementResolution['blockedBy'];
  blockedReason: string | null;
  modelSource: 'glb' | 'procedural';
  costumeName: string;
}

export interface HeroRigJoints {
  root: THREE.Object3D;
  hips: THREE.Object3D;
  spine: THREE.Object3D;
  chest: THREE.Object3D;
  head: THREE.Object3D;
  capePivot: THREE.Object3D;
  shoulderL: THREE.Object3D;
  elbowL: THREE.Object3D;
  handSocketL: THREE.Object3D;
  shoulderR: THREE.Object3D;
  elbowR: THREE.Object3D;
  handSocketR: THREE.Object3D;
  hipL: THREE.Object3D;
  kneeL: THREE.Object3D;
  hipR: THREE.Object3D;
  kneeR: THREE.Object3D;
  groundShadow: THREE.Object3D | null;
}

export interface HeroWeaponSockets {
  rightHandSwordSocket: THREE.Object3D;
  leftHandShieldSocket: THREE.Object3D;
  swordObject: THREE.Object3D | null;
  shieldObject: THREE.Object3D | null;
}
