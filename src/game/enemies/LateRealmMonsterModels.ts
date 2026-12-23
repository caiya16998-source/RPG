import * as THREE from 'three';
import {
  LATE_MONSTER_SPECIES,
  type LateMonsterSpeciesDef,
} from '../../data/s06_09Enemies.data.ts';
import { S10_MONSTER_SPECIES } from '../../data/s10Enemies.data.ts';
import type { QualityRuntimeInfo } from '../../engine/rendering/QualityManager.ts';
import { S06_MONSTER_MODEL_BUILDERS } from './models/s06MonsterModels.ts';
import { S07_MONSTER_MODEL_BUILDERS } from './models/s07MonsterModels.ts';
import { S08_MONSTER_MODEL_BUILDERS } from './models/s08MonsterModels.ts';
import { S09_MONSTER_MODEL_BUILDERS } from './models/s09MonsterModels.ts';
import { S10_MONSTER_MODEL_BUILDERS } from './models/s10MonsterModels.ts';
import {
  SculptBuilder,
  type BuiltSpeciesModel,
  type SculptAnimSpec,
} from './models/sculptHelpers.ts';

export interface LateMonsterPose {
  readonly visible: boolean;
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly yaw: number;
  readonly scale: number;
  readonly bobOffset: number;
  readonly pitch: number;
  readonly roll: number;
  readonly hitFlash: number;
  readonly telegraphRatio: number;
  readonly elapsedSec?: number;
  readonly phaseSeed?: number;
}

const ALL_SPECIES_MODEL_BUILDERS: Readonly<Record<string, () => BuiltSpeciesModel>> = {
  ...S06_MONSTER_MODEL_BUILDERS,
  ...S07_MONSTER_MODEL_BUILDERS,
  ...S08_MONSTER_MODEL_BUILDERS,
  ...S09_MONSTER_MODEL_BUILDERS,
  ...S10_MONSTER_MODEL_BUILDERS,
};

const ALL_LATE_SPECIES_DEFS: Readonly<Record<string, LateMonsterSpeciesDef>> = {
  ...LATE_MONSTER_SPECIES,
  ...S10_MONSTER_SPECIES,
};

function buildFallbackSpeciesModel(def: LateMonsterSpeciesDef): BuiltSpeciesModel {
  const b = new SculptBuilder().setGlowStyle(def.accentHex, 0.72);
  b.add('matte', new THREE.CapsuleGeometry(0.36, 0.88, 6, 10), def.primaryHex, { y: 0.85 });
  b.add('metal', new THREE.SphereGeometry(0.24, 10, 8), def.secondaryHex, { y: 1.64 });
  b.add('glow', new THREE.OctahedronGeometry(0.18, 0), def.accentHex, { y: 1.25, z: 0.32 });
  return b.build();
}

export function buildLateSpeciesModel(
  speciesId: string,
  def: LateMonsterSpeciesDef,
): BuiltSpeciesModel {
  const builder = ALL_SPECIES_MODEL_BUILDERS[speciesId];
  return builder ? builder() : buildFallbackSpeciesModel(def);
}

interface SpeciesBatchChannel {
  readonly def: LateMonsterSpeciesDef;
  readonly capacity: number;
  readonly matteMesh: THREE.InstancedMesh;
  readonly metalMesh: THREE.InstancedMesh;
  readonly glowMesh: THREE.InstancedMesh;
  readonly animMesh: THREE.InstancedMesh | null;
  readonly matteMat: THREE.MeshStandardMaterial;
  readonly metalMat: THREE.MeshStandardMaterial;
  readonly glowMat: THREE.MeshStandardMaterial;
  readonly animMat: THREE.MeshStandardMaterial | null;
  readonly animSpec: SculptAnimSpec | null;
  readonly hasMatteVerts: boolean;
  readonly hasMetalVerts: boolean;
  readonly hasGlowVerts: boolean;
}

/**
 * 场景 06–09 二十八物种高精细雕刻合批渲染器：
 * - 每个物种按概念/三视图独立建模，拆分 matte（肤/布/石/羽）、metal（板甲/鎏金/甲壳）、
 *   glow（晶刃/符核/双瞳）与可选 anim（旋转光环/星盘/风铃/水弧/振翼）四层 InstancedMesh
 * - 零每帧对象分配，统一 dispose，支持软件 WebGL 阴影降级
 */
export class LateRealmMonsterBatch {
  public readonly root = new THREE.Group();
  private readonly channels = new Map<string, SpeciesBatchChannel>();

  private readonly tmpPos = new THREE.Vector3();
  private readonly tmpQuat = new THREE.Quaternion();
  private readonly tmpEuler = new THREE.Euler();
  private readonly tmpScale = new THREE.Vector3();
  private readonly tmpMat = new THREE.Matrix4();
  private readonly tmpAnimPivot = new THREE.Matrix4();
  private readonly tmpAnimInvPivot = new THREE.Matrix4();
  private readonly tmpAnimLocal = new THREE.Matrix4();
  private readonly tmpAnimWorld = new THREE.Matrix4();
  private readonly tmpAnimPos = new THREE.Vector3();
  private readonly tmpAnimQuat = new THREE.Quaternion();
  private readonly tmpAnimEuler = new THREE.Euler();
  private readonly tmpAnimScale = new THREE.Vector3();
  private readonly tmpColor = new THREE.Color();
  private readonly whiteColor = new THREE.Color(0xffffff);
  private readonly flashColor = new THREE.Color(0xffffff);
  private readonly warnColor = new THREE.Color(0xf97316);

  constructor(capacities: Readonly<Record<string, number>>) {
    this.root.name = 'late_realm_monster_batch';

    for (const [speciesId, count] of Object.entries(capacities)) {
      if (count <= 0) continue;
      const def = ALL_LATE_SPECIES_DEFS[speciesId];
      if (!def) continue;

      const built = buildLateSpeciesModel(speciesId, def);
      const hasMatteVerts = built.matteGeo.getAttribute('position').count > 0;
      const hasMetalVerts = built.metalGeo.getAttribute('position').count > 0;
      const hasGlowVerts = built.glowGeo.getAttribute('position').count > 0;

      const matteMat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        vertexColors: true,
        roughness: 0.68,
        metalness: 0.08,
      });
      const metalMat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        vertexColors: true,
        roughness: built.metalRoughness ?? (def.tier === 'elite' ? 0.24 : 0.3),
        metalness: built.metalMetalness ?? (def.tier === 'elite' ? 0.78 : 0.66),
      });
      const glowMat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        vertexColors: true,
        emissive: built.glowEmissiveHex ?? def.accentHex,
        emissiveIntensity: built.glowEmissiveIntensity ?? (def.tier === 'elite' ? 0.88 : 0.74),
        roughness: 0.16,
        metalness: 0.18,
      });

      const matteMesh = new THREE.InstancedMesh(built.matteGeo, matteMat, count);
      const metalMesh = new THREE.InstancedMesh(built.metalGeo, metalMat, count);
      const glowMesh = new THREE.InstancedMesh(built.glowGeo, glowMat, count);

      matteMesh.castShadow = hasMatteVerts;
      matteMesh.receiveShadow = hasMatteVerts;
      metalMesh.castShadow = hasMetalVerts;
      metalMesh.receiveShadow = hasMetalVerts;
      glowMesh.castShadow = false;
      glowMesh.receiveShadow = false;

      matteMesh.frustumCulled = false;
      metalMesh.frustumCulled = false;
      glowMesh.frustumCulled = false;
      matteMesh.count = 0;
      metalMesh.count = 0;
      glowMesh.count = 0;

      this.root.add(matteMesh, metalMesh, glowMesh);

      let animMesh: THREE.InstancedMesh | null = null;
      let animMat: THREE.MeshStandardMaterial | null = null;
      const animSpec = built.animSpec ?? null;
      if (built.animGeo && animSpec) {
        animMat = new THREE.MeshStandardMaterial({
          color: 0xffffff,
          vertexColors: true,
          emissive: animSpec.emissiveHex ?? def.accentHex,
          emissiveIntensity: animSpec.emissiveIntensity ?? 0.62,
          roughness: 0.2,
          metalness: 0.26,
          transparent: animSpec.transparent ?? false,
          opacity: animSpec.opacity ?? 1,
          side: animSpec.doubleSided ? THREE.DoubleSide : THREE.FrontSide,
        });
        animMesh = new THREE.InstancedMesh(built.animGeo, animMat, count);
        animMesh.castShadow = false;
        animMesh.receiveShadow = false;
        animMesh.frustumCulled = false;
        animMesh.count = 0;
        this.root.add(animMesh);
      }

      this.channels.set(speciesId, {
        def,
        capacity: count,
        matteMesh,
        metalMesh,
        glowMesh,
        animMesh,
        matteMat,
        metalMat,
        glowMat,
        animMat,
        animSpec,
        hasMatteVerts,
        hasMetalVerts,
        hasGlowVerts,
      });
    }
  }

  applyQuality(info: QualityRuntimeInfo): void {
    const shadows = !info.isSoftwareGl && info.preset.shadowMapSize > 0;
    for (const ch of this.channels.values()) {
      ch.matteMesh.castShadow = shadows && ch.hasMatteVerts;
      ch.matteMesh.receiveShadow = shadows && ch.hasMatteVerts;
      ch.metalMesh.castShadow = shadows && ch.hasMetalVerts;
      ch.metalMesh.receiveShadow = shadows && ch.hasMetalVerts;
    }
  }

  syncAllPoses(posesBySpecies: Readonly<Record<string, readonly LateMonsterPose[]>>): void {
    for (const [speciesId, ch] of this.channels.entries()) {
      const poses = posesBySpecies[speciesId] ?? [];
      let visibleCount = 0;
      const limit = Math.min(poses.length, ch.capacity);
      const spec = ch.animSpec;

      for (let i = 0; i < limit; i += 1) {
        const p = poses[i];
        if (!p.visible) continue;

        this.tmpPos.set(p.x, p.y + p.bobOffset, p.z);
        this.tmpEuler.set(p.pitch, p.yaw, p.roll, 'YXZ');
        this.tmpQuat.setFromEuler(this.tmpEuler);
        const s = p.scale * ch.def.scale;
        this.tmpScale.set(s, s, s);
        this.tmpMat.compose(this.tmpPos, this.tmpQuat, this.tmpScale);

        ch.matteMesh.setMatrixAt(visibleCount, this.tmpMat);
        ch.metalMesh.setMatrixAt(visibleCount, this.tmpMat);
        ch.glowMesh.setMatrixAt(visibleCount, this.tmpMat);

        if (ch.animMesh && spec) {
          const t = (p.elapsedSec ?? 0) * spec.speed + (p.phaseSeed ?? i * 0.73);
          const [px, py, pz] = spec.pivot;
          this.tmpAnimPos.set(0, 0, 0);
          this.tmpAnimEuler.set(0, 0, 0);
          this.tmpAnimScale.set(1, 1, 1);

          if (spec.mode === 'spinZ') {
            this.tmpAnimEuler.z = t;
          } else if (spec.mode === 'spinY') {
            this.tmpAnimEuler.y = t;
          } else if (spec.mode === 'flap') {
            this.tmpAnimEuler.x = Math.sin(t) * spec.amplitude;
            const sx = 1 + Math.sin(t) * spec.amplitude * 0.35;
            this.tmpAnimScale.set(sx, 1, 1);
          } else if (spec.mode === 'bob') {
            this.tmpAnimPos.y = Math.sin(t) * spec.amplitude;
          } else {
            const sc = 1 + Math.sin(t) * spec.amplitude;
            this.tmpAnimScale.set(sc, sc, sc);
          }

          this.tmpAnimQuat.setFromEuler(this.tmpAnimEuler);
          this.tmpAnimLocal.compose(this.tmpAnimPos, this.tmpAnimQuat, this.tmpAnimScale);
          this.tmpAnimPivot.makeTranslation(px, py, pz);
          this.tmpAnimInvPivot.makeTranslation(-px, -py, -pz);
          this.tmpAnimWorld
            .copy(this.tmpMat)
            .multiply(this.tmpAnimPivot)
            .multiply(this.tmpAnimLocal)
            .multiply(this.tmpAnimInvPivot);
          ch.animMesh.setMatrixAt(visibleCount, this.tmpAnimWorld);
        }

        // Per-instance multiplicative tint over baked vertex colors:
        // Neutral white = authentic baked painting; telegraph shifts warm amber; hitFlash pops bright white
        this.tmpColor.copy(this.whiteColor);
        if (p.telegraphRatio > 0.01) {
          this.tmpColor.lerp(this.warnColor, Math.min(0.62, p.telegraphRatio * 0.62));
        }
        if (p.hitFlash > 0.01) {
          this.tmpColor.lerp(this.flashColor, Math.min(0.9, p.hitFlash));
          this.tmpColor.multiplyScalar(1 + p.hitFlash * 0.85);
        }
        ch.matteMesh.setColorAt(visibleCount, this.tmpColor);
        ch.metalMesh.setColorAt(visibleCount, this.tmpColor);

        this.tmpColor.copy(this.whiteColor);
        if (p.telegraphRatio > 0.01) {
          this.tmpColor.lerp(this.warnColor, Math.min(0.45, p.telegraphRatio * 0.45));
        }
        if (p.hitFlash > 0.01) {
          this.tmpColor.multiplyScalar(1 + p.hitFlash * 0.9);
        }
        ch.glowMesh.setColorAt(visibleCount, this.tmpColor);
        if (ch.animMesh) {
          ch.animMesh.setColorAt(visibleCount, this.tmpColor);
        }

        visibleCount += 1;
      }

      ch.matteMesh.count = ch.hasMatteVerts ? visibleCount : 0;
      ch.metalMesh.count = ch.hasMetalVerts ? visibleCount : 0;
      ch.glowMesh.count = ch.hasGlowVerts ? visibleCount : 0;
      ch.matteMesh.instanceMatrix.needsUpdate = true;
      ch.metalMesh.instanceMatrix.needsUpdate = true;
      ch.glowMesh.instanceMatrix.needsUpdate = true;
      if (ch.matteMesh.instanceColor) ch.matteMesh.instanceColor.needsUpdate = true;
      if (ch.metalMesh.instanceColor) ch.metalMesh.instanceColor.needsUpdate = true;
      if (ch.glowMesh.instanceColor) ch.glowMesh.instanceColor.needsUpdate = true;

      if (ch.animMesh) {
        ch.animMesh.count = visibleCount;
        ch.animMesh.instanceMatrix.needsUpdate = true;
        if (ch.animMesh.instanceColor) ch.animMesh.instanceColor.needsUpdate = true;
      }
    }
  }

  dispose(): void {
    for (const ch of this.channels.values()) {
      ch.matteMesh.geometry.dispose();
      ch.metalMesh.geometry.dispose();
      ch.glowMesh.geometry.dispose();
      ch.matteMat.dispose();
      ch.metalMat.dispose();
      ch.glowMat.dispose();
      if (ch.animMesh) ch.animMesh.geometry.dispose();
      if (ch.animMat) ch.animMat.dispose();
    }
    this.channels.clear();
    this.root.clear();
  }
}
