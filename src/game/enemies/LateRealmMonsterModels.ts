import * as THREE from 'three';
import {
  LATE_MONSTER_SPECIES,
  type LateMonsterSilhouette,
  type LateMonsterSpeciesDef,
} from '../../data/s06_09Enemies.data.ts';
import type { QualityRuntimeInfo } from '../../engine/rendering/QualityManager.ts';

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
}

interface MergedPart {
  geo: THREE.BufferGeometry;
  x?: number;
  y?: number;
  z?: number;
  rx?: number;
  ry?: number;
  rz?: number;
  sx?: number;
  sy?: number;
  sz?: number;
}

function mergeSimpleParts(parts: readonly MergedPart[]): THREE.BufferGeometry {
  const transformed: THREE.BufferGeometry[] = [];
  const mat4 = new THREE.Matrix4();
  const pos = new THREE.Vector3();
  const quat = new THREE.Quaternion();
  const euler = new THREE.Euler();
  const scl = new THREE.Vector3();

  let totalVerts = 0;
  for (const p of parts) {
    const g = p.geo.index ? p.geo.toNonIndexed() : p.geo.clone();
    p.geo.dispose();
    pos.set(p.x ?? 0, p.y ?? 0, p.z ?? 0);
    euler.set(p.rx ?? 0, p.ry ?? 0, p.rz ?? 0);
    quat.setFromEuler(euler);
    scl.set(p.sx ?? 1, p.sy ?? 1, p.sz ?? 1);
    mat4.compose(pos, quat, scl);
    g.applyMatrix4(mat4);
    if (!g.getAttribute('normal')) g.computeVertexNormals();
    totalVerts += g.getAttribute('position').count;
    transformed.push(g);
  }

  const positions = new Float32Array(totalVerts * 3);
  const normals = new Float32Array(totalVerts * 3);
  let offset = 0;
  for (const g of transformed) {
    const pAttr = g.getAttribute('position') as THREE.BufferAttribute;
    const nAttr = g.getAttribute('normal') as THREE.BufferAttribute;
    positions.set(pAttr.array as Float32Array, offset * 3);
    normals.set(nAttr.array as Float32Array, offset * 3);
    offset += pAttr.count;
    g.dispose();
  }

  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  out.computeBoundingSphere();
  return out;
}

function buildSilhouetteGeometries(silhouette: LateMonsterSilhouette): {
  bodyGeo: THREE.BufferGeometry;
  accentGeo: THREE.BufferGeometry;
} {
  switch (silhouette) {
    case 'halberdier':
      return {
        bodyGeo: mergeSimpleParts([
          { geo: new THREE.CylinderGeometry(0.14, 0.16, 0.72, 8), x: -0.2, y: 0.36 },
          { geo: new THREE.CylinderGeometry(0.14, 0.16, 0.72, 8), x: 0.2, y: 0.36 },
          { geo: new THREE.CylinderGeometry(0.38, 0.32, 0.88, 10), y: 1.12 },
          { geo: new THREE.SphereGeometry(0.24, 10, 8), y: 1.78 },
          { geo: new THREE.BoxGeometry(0.95, 0.26, 0.42), y: 1.46 },
        ]),
        accentGeo: mergeSimpleParts([
          { geo: new THREE.ConeGeometry(0.14, 0.34, 6), y: 2.12 },
          { geo: new THREE.CylinderGeometry(0.045, 0.045, 2.25, 6), x: 0.56, y: 1.25 },
          { geo: new THREE.ConeGeometry(0.22, 0.55, 5), x: 0.56, y: 2.38, rz: -0.25 },
          { geo: new THREE.BoxGeometry(0.12, 0.62, 0.44), x: -0.52, y: 1.15 },
        ]),
      };
    case 'wisp':
      return {
        bodyGeo: mergeSimpleParts([
          { geo: new THREE.OctahedronGeometry(0.46, 1), y: 1.15, sy: 1.45 },
          { geo: new THREE.ConeGeometry(0.32, 0.75, 8), y: 0.42, rx: Math.PI },
        ]),
        accentGeo: mergeSimpleParts([
          { geo: new THREE.TorusGeometry(0.68, 0.055, 8, 20), y: 1.15, rx: Math.PI * 0.42 },
          { geo: new THREE.OctahedronGeometry(0.16, 0), x: -0.68, y: 1.38 },
          { geo: new THREE.OctahedronGeometry(0.16, 0), x: 0.68, y: 1.38 },
        ]),
      };
    case 'drake':
      return {
        bodyGeo: mergeSimpleParts([
          { geo: new THREE.CapsuleGeometry(0.42, 0.85, 6, 10), y: 0.92, rx: Math.PI * 0.44 },
          { geo: new THREE.SphereGeometry(0.32, 10, 8), y: 1.34, z: 0.78 },
          { geo: new THREE.ConeGeometry(0.24, 1.15, 7), y: 0.72, z: -0.95, rx: -Math.PI * 0.42 },
          { geo: new THREE.CylinderGeometry(0.14, 0.16, 0.65, 7), x: -0.34, y: 0.34, z: 0.36 },
          { geo: new THREE.CylinderGeometry(0.14, 0.16, 0.65, 7), x: 0.34, y: 0.34, z: 0.36 },
          { geo: new THREE.CylinderGeometry(0.15, 0.17, 0.65, 7), x: -0.36, y: 0.34, z: -0.38 },
          { geo: new THREE.CylinderGeometry(0.15, 0.17, 0.65, 7), x: 0.36, y: 0.34, z: -0.38 },
        ]),
        accentGeo: mergeSimpleParts([
          { geo: new THREE.BoxGeometry(1.1, 0.08, 0.55), x: -0.82, y: 1.36, rz: 0.42 },
          { geo: new THREE.BoxGeometry(1.1, 0.08, 0.55), x: 0.82, y: 1.36, rz: -0.42 },
          { geo: new THREE.ConeGeometry(0.1, 0.38, 5), x: -0.16, y: 1.66, z: 0.68, rx: -0.35 },
          { geo: new THREE.ConeGeometry(0.1, 0.38, 5), x: 0.16, y: 1.66, z: 0.68, rx: -0.35 },
        ]),
      };
    case 'knight':
      return {
        bodyGeo: mergeSimpleParts([
          { geo: new THREE.CylinderGeometry(0.18, 0.2, 0.78, 8), x: -0.24, y: 0.39 },
          { geo: new THREE.CylinderGeometry(0.18, 0.2, 0.78, 8), x: 0.24, y: 0.39 },
          { geo: new THREE.CylinderGeometry(0.46, 0.38, 0.96, 10), y: 1.24 },
          { geo: new THREE.SphereGeometry(0.32, 10, 8), x: -0.56, y: 1.56 },
          { geo: new THREE.SphereGeometry(0.32, 10, 8), x: 0.56, y: 1.56 },
          { geo: new THREE.CylinderGeometry(0.24, 0.26, 0.42, 8), y: 1.92 },
        ]),
        accentGeo: mergeSimpleParts([
          { geo: new THREE.ConeGeometry(0.12, 0.46, 6), y: 2.32 },
          { geo: new THREE.ConeGeometry(0.18, 2.25, 6), x: 0.66, y: 1.52, rx: 0.32 },
          { geo: new THREE.BoxGeometry(0.16, 0.96, 0.68), x: -0.64, y: 1.18 },
        ]),
      };
    case 'brute':
      return {
        bodyGeo: mergeSimpleParts([
          { geo: new THREE.CylinderGeometry(0.22, 0.26, 0.78, 8), x: -0.34, y: 0.39 },
          { geo: new THREE.CylinderGeometry(0.22, 0.26, 0.78, 8), x: 0.34, y: 0.39 },
          { geo: new THREE.DodecahedronGeometry(0.68, 0), y: 1.32, sx: 1.18, sy: 1.05, sz: 0.92 },
          { geo: new THREE.SphereGeometry(0.28, 8, 8), y: 1.96, z: 0.22 },
          { geo: new THREE.CapsuleGeometry(0.22, 0.62, 6, 8), x: -0.84, y: 1.08, rz: 0.22 },
          { geo: new THREE.CapsuleGeometry(0.22, 0.62, 6, 8), x: 0.84, y: 1.08, rz: -0.22 },
        ]),
        accentGeo: mergeSimpleParts([
          { geo: new THREE.BoxGeometry(0.34, 1.35, 0.48), x: 1.05, y: 1.15, rx: 0.35 },
          { geo: new THREE.ConeGeometry(0.16, 0.42, 5), x: -0.42, y: 1.92 },
          { geo: new THREE.ConeGeometry(0.16, 0.42, 5), x: 0.42, y: 1.92 },
        ]),
      };
    case 'caster':
      return {
        bodyGeo: mergeSimpleParts([
          { geo: new THREE.ConeGeometry(0.54, 1.38, 10), y: 0.69 },
          { geo: new THREE.CylinderGeometry(0.28, 0.36, 0.56, 10), y: 1.48 },
          { geo: new THREE.SphereGeometry(0.22, 10, 8), y: 1.92 },
        ]),
        accentGeo: mergeSimpleParts([
          { geo: new THREE.TorusGeometry(0.56, 0.05, 8, 18), y: 1.85, z: -0.28 },
          { geo: new THREE.CylinderGeometry(0.045, 0.045, 2.1, 6), x: 0.56, y: 1.12 },
          { geo: new THREE.OctahedronGeometry(0.22, 0), x: 0.56, y: 2.26 },
          { geo: new THREE.ConeGeometry(0.24, 0.46, 6), y: 2.24 },
        ]),
      };
    case 'duelist':
      return {
        bodyGeo: mergeSimpleParts([
          { geo: new THREE.CylinderGeometry(0.13, 0.15, 0.78, 8), x: -0.2, y: 0.39 },
          { geo: new THREE.CylinderGeometry(0.13, 0.15, 0.78, 8), x: 0.2, y: 0.39 },
          { geo: new THREE.CylinderGeometry(0.34, 0.26, 0.86, 10), y: 1.18 },
          { geo: new THREE.SphereGeometry(0.22, 10, 8), y: 1.78 },
        ]),
        accentGeo: mergeSimpleParts([
          { geo: new THREE.BoxGeometry(0.08, 1.25, 0.16), x: -0.58, y: 1.22, rx: 0.48, rz: 0.28 },
          { geo: new THREE.BoxGeometry(0.08, 1.25, 0.16), x: 0.58, y: 1.22, rx: 0.48, rz: -0.28 },
          { geo: new THREE.BoxGeometry(0.76, 0.75, 0.08), y: 1.18, z: -0.32, rx: 0.22 },
        ]),
      };
    case 'crab':
      return {
        bodyGeo: mergeSimpleParts([
          { geo: new THREE.SphereGeometry(0.62, 12, 10), y: 0.56, sx: 1.25, sy: 0.68, sz: 0.98 },
          { geo: new THREE.CylinderGeometry(0.07, 0.05, 0.52, 6), x: -0.68, y: 0.28, z: 0.25, rz: 0.6 },
          { geo: new THREE.CylinderGeometry(0.07, 0.05, 0.52, 6), x: -0.72, y: 0.28, z: -0.15, rz: 0.6 },
          { geo: new THREE.CylinderGeometry(0.07, 0.05, 0.52, 6), x: 0.68, y: 0.28, z: 0.25, rz: -0.6 },
          { geo: new THREE.CylinderGeometry(0.07, 0.05, 0.52, 6), x: 0.72, y: 0.28, z: -0.15, rz: -0.6 },
        ]),
        accentGeo: mergeSimpleParts([
          { geo: new THREE.SphereGeometry(0.32, 8, 8), x: -0.68, y: 0.64, z: 0.68, sx: 0.9, sy: 0.7, sz: 1.35 },
          { geo: new THREE.SphereGeometry(0.32, 8, 8), x: 0.68, y: 0.64, z: 0.68, sx: 0.9, sy: 0.7, sz: 1.35 },
          { geo: new THREE.ConeGeometry(0.14, 0.36, 5), x: 0, y: 1.05, z: -0.1 },
          { geo: new THREE.ConeGeometry(0.12, 0.32, 5), x: -0.28, y: 0.98, z: 0.1 },
          { geo: new THREE.ConeGeometry(0.12, 0.32, 5), x: 0.28, y: 0.98, z: 0.1 },
        ]),
      };
    case 'tentacle':
      return {
        bodyGeo: mergeSimpleParts([
          { geo: new THREE.SphereGeometry(0.46, 12, 10), y: 1.18, sy: 1.28 },
          { geo: new THREE.ConeGeometry(0.16, 0.92, 7), x: -0.38, y: 0.42, z: 0.26, rx: 0.2, rz: -0.25 },
          { geo: new THREE.ConeGeometry(0.16, 0.92, 7), x: 0.38, y: 0.42, z: 0.26, rx: 0.2, rz: 0.25 },
          { geo: new THREE.ConeGeometry(0.16, 0.92, 7), x: -0.32, y: 0.42, z: -0.32, rx: -0.22, rz: -0.2 },
          { geo: new THREE.ConeGeometry(0.16, 0.92, 7), x: 0.32, y: 0.42, z: -0.32, rx: -0.22, rz: 0.2 },
        ]),
        accentGeo: mergeSimpleParts([
          { geo: new THREE.SphereGeometry(0.14, 8, 8), x: -0.18, y: 1.26, z: 0.42 },
          { geo: new THREE.SphereGeometry(0.14, 8, 8), x: 0.18, y: 1.26, z: 0.42 },
          { geo: new THREE.TorusGeometry(0.52, 0.06, 8, 18), y: 1.62, rx: Math.PI * 0.5 },
        ]),
      };
  }
}

interface SpeciesBatchChannel {
  readonly def: LateMonsterSpeciesDef;
  readonly capacity: number;
  readonly bodyMesh: THREE.InstancedMesh;
  readonly accentMesh: THREE.InstancedMesh;
  readonly bodyMat: THREE.MeshStandardMaterial;
  readonly accentMat: THREE.MeshStandardMaterial;
  readonly baseBodyColor: THREE.Color;
  readonly baseAccentColor: THREE.Color;
}

/**
 * 场景 06–09 多物种合批渲染器（每个物种 2 条 InstancedMesh：主体 + 武器/徽饰），
 * 零每帧对象分配，统一 dispose。
 */
export class LateRealmMonsterBatch {
  public readonly root = new THREE.Group();
  private readonly channels = new Map<string, SpeciesBatchChannel>();

  private readonly tmpPos = new THREE.Vector3();
  private readonly tmpQuat = new THREE.Quaternion();
  private readonly tmpEuler = new THREE.Euler();
  private readonly tmpScale = new THREE.Vector3();
  private readonly tmpMat = new THREE.Matrix4();
  private readonly tmpColor = new THREE.Color();
  private readonly flashColor = new THREE.Color(0xffffff);
  private readonly warnColor = new THREE.Color(0xf97316);

  constructor(capacities: Readonly<Record<string, number>>) {
    this.root.name = 'late_realm_monster_batch';

    for (const [speciesId, count] of Object.entries(capacities)) {
      if (count <= 0) continue;
      const def = LATE_MONSTER_SPECIES[speciesId];
      if (!def) continue;

      const { bodyGeo, accentGeo } = buildSilhouetteGeometries(def.silhouette);
      const bodyMat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        roughness: def.tier === 'elite' ? 0.36 : 0.48,
        metalness: def.tier === 'elite' ? 0.34 : 0.22,
      });
      const accentMat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        emissive: def.accentHex,
        emissiveIntensity: def.tier === 'elite' ? 0.42 : 0.26,
        roughness: 0.28,
        metalness: 0.45,
      });

      const bodyMesh = new THREE.InstancedMesh(bodyGeo, bodyMat, count);
      const accentMesh = new THREE.InstancedMesh(accentGeo, accentMat, count);
      bodyMesh.castShadow = true;
      bodyMesh.receiveShadow = true;
      accentMesh.castShadow = false;
      accentMesh.receiveShadow = false;
      bodyMesh.frustumCulled = false;
      accentMesh.frustumCulled = false;
      bodyMesh.count = 0;
      accentMesh.count = 0;

      this.root.add(bodyMesh, accentMesh);
      this.channels.set(speciesId, {
        def,
        capacity: count,
        bodyMesh,
        accentMesh,
        bodyMat,
        accentMat,
        baseBodyColor: new THREE.Color(def.primaryHex),
        baseAccentColor: new THREE.Color(def.secondaryHex),
      });
    }
  }

  applyQuality(info: QualityRuntimeInfo): void {
    const shadows = !info.isSoftwareGl && info.preset.shadowMapSize > 0;
    for (const ch of this.channels.values()) {
      ch.bodyMesh.castShadow = shadows;
      ch.bodyMesh.receiveShadow = shadows;
    }
  }

  syncAllPoses(posesBySpecies: Readonly<Record<string, readonly LateMonsterPose[]>>): void {
    for (const [speciesId, ch] of this.channels.entries()) {
      const poses = posesBySpecies[speciesId] ?? [];
      let visibleCount = 0;
      const limit = Math.min(poses.length, ch.capacity);

      for (let i = 0; i < limit; i += 1) {
        const p = poses[i];
        if (!p.visible) continue;
        this.tmpPos.set(p.x, p.y + p.bobOffset, p.z);
        this.tmpEuler.set(p.pitch, p.yaw, p.roll, 'YXZ');
        this.tmpQuat.setFromEuler(this.tmpEuler);
        const s = p.scale * ch.def.scale;
        this.tmpScale.set(s, s, s);
        this.tmpMat.compose(this.tmpPos, this.tmpQuat, this.tmpScale);
        ch.bodyMesh.setMatrixAt(visibleCount, this.tmpMat);
        ch.accentMesh.setMatrixAt(visibleCount, this.tmpMat);

        this.tmpColor.copy(ch.baseBodyColor);
        if (p.telegraphRatio > 0.01) {
          this.tmpColor.lerp(this.warnColor, Math.min(0.65, p.telegraphRatio * 0.65));
        }
        if (p.hitFlash > 0.01) {
          this.tmpColor.lerp(this.flashColor, Math.min(0.85, p.hitFlash));
        }
        ch.bodyMesh.setColorAt(visibleCount, this.tmpColor);

        this.tmpColor.copy(ch.baseAccentColor);
        if (p.hitFlash > 0.01) {
          this.tmpColor.lerp(this.flashColor, Math.min(0.85, p.hitFlash));
        }
        ch.accentMesh.setColorAt(visibleCount, this.tmpColor);
        visibleCount += 1;
      }

      ch.bodyMesh.count = visibleCount;
      ch.accentMesh.count = visibleCount;
      ch.bodyMesh.instanceMatrix.needsUpdate = true;
      ch.accentMesh.instanceMatrix.needsUpdate = true;
      if (ch.bodyMesh.instanceColor) ch.bodyMesh.instanceColor.needsUpdate = true;
      if (ch.accentMesh.instanceColor) ch.accentMesh.instanceColor.needsUpdate = true;
    }
  }

  dispose(): void {
    for (const ch of this.channels.values()) {
      ch.bodyMesh.geometry.dispose();
      ch.accentMesh.geometry.dispose();
      ch.bodyMat.dispose();
      ch.accentMat.dispose();
    }
    this.channels.clear();
    this.root.clear();
  }
}
