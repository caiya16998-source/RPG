import * as THREE from 'three';
import {
  AMBER_CANYON_LAYOUT,
  AZURE_SEA_ARCHIPELAGO_LAYOUT,
  CRYSTAL_DEW_FOREST_LAYOUT,
  HEAVENFALL_VALLEY_LAYOUT,
  ICE_KINGDOM_LAYOUT,
  LAKE_SECRET_LAYOUT,
  REALM_BY_ID,
  SKY_REALM_LAYOUT,
  STELLAR_DUNE_SANCTUARY_LAYOUT,
} from '../../data/realms.data.ts';
import type { RealmId } from '../../data/types.ts';
import type { CollisionWorld } from '../../engine/collision/CollisionWorld.ts';
import { FLOOR_HEIGHTS } from '../../realms/ice_crown_fortress/IceCrownConstants.ts';

export interface RealmPortalConfig {
  readonly realmId: RealmId;
  readonly nextRealmId: RealmId;
  readonly nextRealmName: string;
  readonly position: { readonly x: number; readonly y: number; readonly z: number };
  readonly isVictoryPortal?: boolean;
}

export interface RealmPortalSnapshot {
  readonly realmId: RealmId;
  readonly nextRealmId: RealmId;
  readonly nextRealmName: string;
  readonly activated: boolean;
  readonly distanceMeters: number;
  readonly promptOpen: boolean;
  readonly position: { readonly x: number; readonly y: number; readonly z: number };
  readonly isVictoryPortal?: boolean;
}

const COMBAT_REALM_PORTAL_MAP: Partial<
  Record<
    RealmId,
    {
      nextRealmId: RealmId;
      rawPos: { x: number; y: number; z: number };
      isVictoryPortal?: boolean;
      overrideNextRealmName?: string;
    }
  >
> = {
  lake_secret: {
    nextRealmId: 'whisper_meadow',
    rawPos: LAKE_SECRET_LAYOUT.portalPosition,
  },
  whisper_meadow: {
    nextRealmId: 'crystal_grove',
    rawPos: HEAVENFALL_VALLEY_LAYOUT.portalPosition,
  },
  crystal_grove: {
    nextRealmId: 'amber_canyon',
    rawPos: CRYSTAL_DEW_FOREST_LAYOUT.portalPosition,
  },
  amber_canyon: {
    nextRealmId: 'frost_mirror',
    rawPos: AMBER_CANYON_LAYOUT.portalPosition,
  },
  frost_mirror: {
    nextRealmId: 'moonlit_marsh',
    rawPos: ICE_KINGDOM_LAYOUT.portalPosition,
  },
  moonlit_marsh: {
    nextRealmId: 'coral_coast',
    rawPos: { x: 0, y: FLOOR_HEIGHTS.F5, z: -24.5 },
  },
  coral_coast: {
    nextRealmId: 'starlight_ruins',
    rawPos: AZURE_SEA_ARCHIPELAGO_LAYOUT.portalPosition,
  },
  starlight_ruins: {
    nextRealmId: 'sky_realm',
    rawPos: STELLAR_DUNE_SANCTUARY_LAYOUT.portalPosition,
  },
  sky_realm: {
    nextRealmId: 'cloud_terrace',
    rawPos: SKY_REALM_LAYOUT.portalPosition,
  },
  cloud_terrace: {
    nextRealmId: 'lake_secret',
    rawPos: { x: 0, y: 28.0, z: -146.5 },
    isVictoryPortal: true,
    overrideNextRealmName: '星空轮回门 · 下一周目',
  },
};

export function resolveRealmPortalConfig(
  realmId: RealmId,
  collisionWorld: CollisionWorld,
): RealmPortalConfig | null {
  const entry = COMBAT_REALM_PORTAL_MAP[realmId];
  if (!entry) return null;
  const nextRealm = REALM_BY_ID[entry.nextRealmId];
  const ground = collisionWorld.sampleGround(entry.rawPos.x, entry.rawPos.z, entry.rawPos.y);
  const y = Number.isFinite(ground.height) ? ground.height : entry.rawPos.y;
  return {
    realmId,
    nextRealmId: entry.nextRealmId,
    nextRealmName: entry.overrideNextRealmName ?? nextRealm?.name ?? '下一秘境',
    position: { x: entry.rawPos.x, y, z: entry.rawPos.z },
    ...(entry.isVictoryPortal ? { isVictoryPortal: true } : {}),
  };
}

/**
 * BOSS 战场地附近传送门（RealmPortalVfx）：
 * - 击败本关 BOSS 前呈休眠态（淡蓝石环）；
 * - 击败本关 BOSS 后激活炫目星辉能量漩涡、旋转符文环与通天光柱；
 * - 玩家步入激活后的传送门范围（<= 3.8m）触发传送选项框，关闭后离开 5.2m 外再次进入可重触发。
 */
export class RealmPortalVfx {
  public readonly config: RealmPortalConfig;
  public readonly root: THREE.Group;

  private readonly archMesh: THREE.Mesh;
  private readonly vortexMesh: THREE.Mesh;
  private readonly runeRingMesh: THREE.Mesh;
  private readonly beaconMesh: THREE.Mesh;
  private readonly archMat: THREE.MeshStandardMaterial;
  private readonly vortexMat: THREE.MeshBasicMaterial;
  private readonly runeMat: THREE.MeshBasicMaterial;
  private readonly beaconMat: THREE.MeshBasicMaterial;

  private activated = false;
  private promptOpen = false;
  private suppressedUntilExit = false;
  private lastDistance = 999;
  private disposed = false;

  private readonly triggerRadius = 3.8;
  private readonly resetRadius = 5.4;

  constructor(config: RealmPortalConfig) {
    this.config = config;
    this.root = new THREE.Group();
    this.root.name = `realm_boss_portal_${config.realmId}`;
    this.root.position.set(config.position.x, config.position.y, config.position.z);

    // 1. 传送门石晶外环
    const archGeo = new THREE.TorusGeometry(2.35, 0.22, 12, 36);
    this.archMat = new THREE.MeshStandardMaterial({
      color: 0x475569,
      emissive: 0x1e3a5f,
      emissiveIntensity: 0.45,
      roughness: 0.42,
      metalness: 0.35,
    });
    this.archMesh = new THREE.Mesh(archGeo, this.archMat);
    this.archMesh.position.y = 2.55;
    this.root.add(this.archMesh);

    // 2. 激活后的能量漩涡光幕
    const vortexGeo = new THREE.CircleGeometry(2.12, 32);
    this.vortexMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.0,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.vortexMesh = new THREE.Mesh(vortexGeo, this.vortexMat);
    this.vortexMesh.position.y = 2.55;
    this.vortexMesh.visible = false;
    this.root.add(this.vortexMesh);

    // 3. 旋转星辉符文环
    const runeGeo = new THREE.RingGeometry(1.65, 2.05, 24);
    this.runeMat = new THREE.MeshBasicMaterial({
      color: 0xfde047,
      transparent: true,
      opacity: 0.0,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.runeMeshInit(runeGeo);
    this.runeRingMesh = new THREE.Mesh(runeGeo, this.runeMat);
    this.runeRingMesh.position.y = 2.55;
    this.runeRingMesh.position.z = 0.04;
    this.runeRingMesh.visible = false;
    this.root.add(this.runeRingMesh);

    // 4. 远距可见星辉引路光柱（仅激活后亮起，便于玩家在 BOSS 战后立刻发现传送门位置）
    const beaconGeo = new THREE.CylinderGeometry(0.45, 1.35, 24, 16, 1, true);
    this.beaconMat = new THREE.MeshBasicMaterial({
      color: 0x67e8f9,
      transparent: true,
      opacity: 0.0,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.beaconMesh = new THREE.Mesh(beaconGeo, this.beaconMat);
    this.beaconMesh.position.y = 12.2;
    this.beaconMesh.visible = false;
    this.root.add(this.beaconMesh);
  }

  private runeMeshInit(_geo: THREE.RingGeometry): void {
    // 保留轻量几何，零额外纹理加载
  }

  setActivated(active: boolean): void {
    if (this.activated === active) return;
    this.activated = active;
    this.vortexMesh.visible = active;
    this.runeRingMesh.visible = active;
    this.beaconMesh.visible = active;
    if (active) {
      if (this.config.isVictoryPortal) {
        this.archMat.color.setHex(0xfbbf24);
        this.archMat.emissive.setHex(0xf59e0b);
        this.vortexMat.color.setHex(0xfde047);
        this.beaconMat.color.setHex(0xfef08a);
      } else {
        this.archMat.color.setHex(0x38bdf8);
        this.archMat.emissive.setHex(0x0ea5e9);
      }
      this.archMat.emissiveIntensity = 1.35;
      this.vortexMat.opacity = 0.52;
      this.runeMat.opacity = 0.72;
      this.beaconMat.opacity = 0.24;
    } else {
      this.archMat.color.setHex(0x475569);
      this.archMat.emissive.setHex(0x1e3a5f);
      this.archMat.emissiveIntensity = 0.45;
      this.vortexMat.opacity = 0;
      this.runeMat.opacity = 0;
      this.beaconMat.opacity = 0;
      this.promptOpen = false;
      this.suppressedUntilExit = false;
    }
  }

  isActivated(): boolean {
    return this.activated;
  }

  dismissPrompt(): void {
    this.promptOpen = false;
    this.suppressedUntilExit = true;
  }

  update(
    dtSec: number,
    elapsedSec: number,
    playerPos: { x: number; y: number; z: number },
  ): { promptJustOpened: boolean } {
    if (this.disposed) return { promptJustOpened: false };

    const dx = playerPos.x - this.config.position.x;
    const dz = playerPos.z - this.config.position.z;
    const dy = Math.abs(playerPos.y - this.config.position.y);
    this.lastDistance = Math.hypot(dx, dz);

    if (this.activated) {
      this.runeRingMesh.rotation.z += dtSec * 1.35;
      this.vortexMesh.rotation.z -= dtSec * 0.85;
      const pulse = 0.88 + 0.14 * Math.sin(elapsedSec * 3.4);
      this.vortexMat.opacity = 0.48 * pulse;
      this.beaconMat.opacity = 0.22 * (0.85 + 0.2 * Math.sin(elapsedSec * 2.1));
      this.archMat.emissiveIntensity = 1.15 + 0.35 * Math.sin(elapsedSec * 2.8);

      if (this.lastDistance > this.resetRadius) {
        this.suppressedUntilExit = false;
        if (this.promptOpen) {
          this.promptOpen = false;
        }
      } else if (
        this.lastDistance <= this.triggerRadius &&
        dy < 5.5 &&
        !this.promptOpen &&
        !this.suppressedUntilExit
      ) {
        this.promptOpen = true;
        return { promptJustOpened: true };
      }
    }

    return { promptJustOpened: false };
  }

  getSnapshot(): RealmPortalSnapshot {
    return {
      realmId: this.config.realmId,
      nextRealmId: this.config.nextRealmId,
      nextRealmName: this.config.nextRealmName,
      activated: this.activated,
      distanceMeters: Number(this.lastDistance.toFixed(1)),
      promptOpen: this.promptOpen,
      position: { ...this.config.position },
      ...(this.config.isVictoryPortal ? { isVictoryPortal: true } : {}),
    };
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.archMesh.geometry.dispose();
    this.vortexMesh.geometry.dispose();
    this.runeRingMesh.geometry.dispose();
    this.beaconMesh.geometry.dispose();
    this.archMat.dispose();
    this.vortexMat.dispose();
    this.runeMat.dispose();
    this.beaconMat.dispose();
    this.root.parent?.remove(this.root);
  }
}
