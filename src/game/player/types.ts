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
  dodgeCooldownRemaining: number;
  animationState: PlayerAnimationState | 'Attack_1' | 'Attack_2' | 'Attack_3' | 'HeavyAttack' | 'Block' | 'HitReact' | 'Death';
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
