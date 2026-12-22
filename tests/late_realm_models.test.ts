import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import {
  LATE_MONSTER_SPECIES,
  LATE_REALM_BOSS_CONFIGS,
  LATE_REALM_SPECIES_BY_REALM,
  type LateRealmId,
} from '../src/data/s06_09Enemies.data.ts';
import {
  LateRealmMonsterBatch,
  buildLateSpeciesModel,
  type LateMonsterPose,
} from '../src/game/enemies/LateRealmMonsterModels.ts';
import {
  LateRealmBossModelHandle,
  type LateBossVisualPose,
} from '../src/game/boss/LateRealmBossModels.ts';
import type { QualityRuntimeInfo } from '../src/engine/rendering/QualityManager.ts';

function assertGeometryValid(geo: THREE.BufferGeometry, label: string): void {
  const pos = geo.getAttribute('position');
  const norm = geo.getAttribute('normal');
  const col = geo.getAttribute('color');
  expect(pos, `${label} missing position`).toBeDefined();
  expect(norm, `${label} missing normal`).toBeDefined();
  expect(col, `${label} missing color`).toBeDefined();
  expect(norm.count).toBe(pos.count);
  expect(col.count).toBe(pos.count);
  let nonFinitePos = 0;
  for (let i = 0; i < pos.array.length; i += 1) {
    if (!Number.isFinite(pos.array[i])) nonFinitePos += 1;
  }
  expect(nonFinitePos, `${label} has non-finite positions`).toBe(0);
  let nonFiniteNorm = 0;
  for (let i = 0; i < norm.array.length; i += 1) {
    if (!Number.isFinite(norm.array[i])) nonFiniteNorm += 1;
  }
  expect(nonFiniteNorm, `${label} has non-finite normals`).toBe(0);
}

describe('S06-S09 high-detail sculpted monster & 3-phase boss models', () => {
  const realms: LateRealmId[] = ['moonlit_marsh', 'coral_coast', 'starlight_ruins', 'sky_realm'];

  it('builds unique valid multi-material sculpted geometries for all 28 S06-S09 species', () => {
    const allSpecies = realms.flatMap((r) => LATE_REALM_SPECIES_BY_REALM[r]);
    expect(allSpecies).toHaveLength(28);

    for (const speciesId of allSpecies) {
      const def = LATE_MONSTER_SPECIES[speciesId];
      expect(def).toBeDefined();

      const built = buildLateSpeciesModel(speciesId, def);
      assertGeometryValid(built.matteGeo, `${speciesId}.matte`);
      assertGeometryValid(built.metalGeo, `${speciesId}.metal`);
      assertGeometryValid(built.glowGeo, `${speciesId}.glow`);
      if (built.animGeo) {
        assertGeometryValid(built.animGeo, `${speciesId}.anim`);
        expect(built.animSpec).toBeDefined();
      }

      const totalVerts =
        built.matteGeo.getAttribute('position').count +
        built.metalGeo.getAttribute('position').count +
        built.glowGeo.getAttribute('position').count +
        (built.animGeo ? built.animGeo.getAttribute('position').count : 0);

      // Every sculpted species should have substantial geometric detail (far beyond 5-primitive placeholders)
      expect(totalVerts, `${speciesId} vertex count too low`).toBeGreaterThan(600);

      // Ensure bottom is cleanly grounded near y = 0 (no buried or sky-high offsets)
      const box = new THREE.Box3();
      for (const g of [built.matteGeo, built.metalGeo, built.glowGeo]) {
        if (g.getAttribute('position').count > 0) {
          g.computeBoundingBox();
          if (g.boundingBox) box.union(g.boundingBox);
        }
      }
      expect(box.min.y, `${speciesId} minY`).toBeGreaterThanOrEqual(-0.35);
      expect(box.max.y, `${speciesId} maxY`).toBeGreaterThan(0.9);

      built.matteGeo.dispose();
      built.metalGeo.dispose();
      built.glowGeo.dispose();
      built.animGeo?.dispose();
    }
  });

  it('batches, animates, applies quality settings, and disposes cleanly for all 4 realms', () => {
    const swQuality = {
      isSoftwareGl: true,
      preset: { shadowMapSize: 0 },
    } as unknown as QualityRuntimeInfo;

    for (const realmId of realms) {
      const capacities: Record<string, number> = {};
      const poses: Record<string, LateMonsterPose[]> = {};
      for (const sp of LATE_REALM_SPECIES_BY_REALM[realmId]) {
        capacities[sp] = 3;
        poses[sp] = [
          {
            visible: true,
            x: 1,
            y: 0,
            z: 2,
            yaw: 0.5,
            scale: 1,
            bobOffset: 0.05,
            pitch: 0,
            roll: 0,
            hitFlash: 0.4,
            telegraphRatio: 0.7,
            elapsedSec: 1.5,
            phaseSeed: 0.9,
          },
          {
            visible: false,
            x: 0,
            y: 0,
            z: 0,
            yaw: 0,
            scale: 1,
            bobOffset: 0,
            pitch: 0,
            roll: 0,
            hitFlash: 0,
            telegraphRatio: 0,
          },
        ];
      }

      const batch = new LateRealmMonsterBatch(capacities);
      batch.applyQuality(swQuality);
      batch.syncAllPoses(poses);
      expect(batch.root.children.length).toBeGreaterThanOrEqual(21);
      batch.dispose();
      expect(batch.root.children.length).toBe(0);
    }
  });

  it('builds articulated 3-phase boss rigs for all 4 S06-S09 bosses and animates across all phases & states', () => {
    const hwQuality = {
      isSoftwareGl: false,
      preset: { shadowMapSize: 2048 },
    } as unknown as QualityRuntimeInfo;

    const basePose: LateBossVisualPose = {
      visible: true,
      x: 0,
      y: 0,
      z: 0,
      yaw: 0.25,
      aiState: 'Chase',
      phase: 1,
      attackSubPhase: 'idle',
      stateTimeSec: 0.5,
      telegraphProgress: 0,
      hitFlash: 0,
      fadeAlpha: 1,
      elapsedSec: 2.0,
    };

    for (const realmId of realms) {
      const cfg = LATE_REALM_BOSS_CONFIGS[realmId];
      const handle = new LateRealmBossModelHandle(cfg);
      handle.applyQuality(hwQuality);

      let meshCount = 0;
      let totalVerts = 0;
      handle.root.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          meshCount += 1;
          totalVerts += obj.geometry.getAttribute('position').count;
        }
      });
      expect(meshCount, `${cfg.id} mesh count`).toBeGreaterThan(8);
      expect(totalVerts, `${cfg.id} vertex count`).toBeGreaterThan(2500);

      // Step through Phase 1, Phase 2, Phase 3 & key combat animations
      handle.applyPose({ ...basePose, aiState: 'Awakening', stateTimeSec: 1.1 }, 0.05);
      handle.applyPose({ ...basePose, aiState: 'Attack', attackSubPhase: 'telegraph', telegraphProgress: 0.8 }, 0.05);
      handle.applyPose({ ...basePose, aiState: 'Attack', attackSubPhase: 'active', hitFlash: 0.7 }, 0.05);
      handle.applyPose({ ...basePose, phase: 2, aiState: 'PhaseTransition', stateTimeSec: 0.8 }, 0.5);
      handle.applyPose({ ...basePose, phase: 3, aiState: 'Chase', elapsedSec: 5.2 }, 0.5);
      handle.applyPose({ ...basePose, phase: 3, aiState: 'Dead', stateTimeSec: 1.4, fadeAlpha: 0.35 }, 0.1);

      handle.dispose();
      expect(handle.root.children.length).toBe(0);
    }
  });
});
