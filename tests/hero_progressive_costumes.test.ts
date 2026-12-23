import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { REGION_COSTUMES } from '../src/data/hero.data.ts';
import { DREAMLAND_REALMS, WORLD_GAMEPLAY_RULES } from '../src/data/realms.data.ts';
import type { AssetManifest } from '../src/data/types.ts';
import {
  CHARACTER_ART_ASSETS,
  HERO_COSTUME_ART_ASSETS,
} from '../src/docs/characterArtGallery.ts';
import { buildDesignDocBundle } from '../src/docs/designDocGenerator.ts';
import { AssetManager } from '../src/engine/AssetManager.ts';
import { QualityManager } from '../src/engine/rendering/QualityManager.ts';
import { loadPlayerModel } from '../src/game/player/PlayerModel.ts';

function loadDiskManifest(): AssetManifest {
  const manifestPath = path.resolve(process.cwd(), 'public/assets/manifest.json');
  return JSON.parse(fs.readFileSync(manifestPath, 'utf-8')) as AssetManifest;
}

describe('Hero 10-Realm Progressive Costumes, Art Archive & 3D Rig', () => {
  it('archives all 12 hero costume overview & turnaround sheets on disk and registers them in Design Center gallery', () => {
    expect(HERO_COSTUME_ART_ASSETS).toHaveLength(12);
    expect(HERO_COSTUME_ART_ASSETS.every((a) => a.tier === 'hero')).toBe(true);

    for (const asset of HERO_COSTUME_ART_ASSETS) {
      const diskPath = path.resolve(process.cwd(), 'public', asset.url.replace(/^\//, ''));
      expect(fs.existsSync(diskPath), `Missing archived art file: ${diskPath}`).toBe(true);
      expect(fs.statSync(diskPath).size).toBeGreaterThan(50_000);
      expect(CHARACTER_ART_ASSETS.some((entry) => entry.id === asset.id)).toBe(true);
    }
  });

  it('defines strictly progressive 10-tier costume specs and locks equipment-does-not-override rule', () => {
    expect(WORLD_GAMEPLAY_RULES.equipmentChangesHeroAppearance).toBe(false);
    expect(WORLD_GAMEPLAY_RULES.regionAutoSwitchesHeroCostume).toBe(true);

    DREAMLAND_REALMS.forEach((realm, index) => {
      const costume = REGION_COSTUMES[realm.id];
      expect(costume).toBeDefined();
      expect(costume.tierIndex).toBe(index + 1);
      expect(costume.sceneCode).toBe(`S${String(index + 1).padStart(2, '0')}`);
      expect(costume.swordName.length).toBeGreaterThan(0);
      expect(costume.shieldName.length).toBeGreaterThan(0);
    });

    // S01 严格采用朴素圆木盾、新手短剑、无头饰、无披风
    expect(REGION_COSTUMES.lake_secret.shieldName).toBe('木质圆盾');
    expect(REGION_COSTUMES.lake_secret.swordName).toBe('新手短剑');
    expect(REGION_COSTUMES.lake_secret.headgearStyle).toBe('none');
    expect(REGION_COSTUMES.lake_secret.capeStyle).toBe('none');

    // S04 首次出现单肩不对称披风（无徽章）；S05 首次全幅披风（无徽章）；S06–S10 均有独立区域徽章
    expect(REGION_COSTUMES.amber_canyon.capeStyle).toBe('asymmetric_shoulder');
    expect(REGION_COSTUMES.amber_canyon.capeEmblem).toBe('none');
    expect(REGION_COSTUMES.frost_mirror.capeStyle).toBe('fur_full_cloak');
    expect(REGION_COSTUMES.frost_mirror.capeEmblem).toBe('none');

    for (const realmId of [
      'moonlit_marsh',
      'coral_coast',
      'starlight_ruins',
      'sky_realm',
      'cloud_terrace',
    ] as const) {
      expect(REGION_COSTUMES[realmId].capeEmblem).not.toBe('none');
    }
  });

  it('embeds overview sheets and all 10 turnaround views into Design Center GDD markdown and standalone HTML', () => {
    const bundle = buildDesignDocBundle();
    const ch2 = bundle.chapters.find((c) => c.id === '02-world-realms');
    expect(ch2).toBeDefined();
    expect(ch2!.markdown).toContain('HERO_Costume_Overview_Front.jpg');
    expect(ch2!.markdown).toContain('HERO_Costume_Overview_Back.jpg');
    expect(ch2!.markdown).toContain('木质圆盾');
    expect(ch2!.markdown).toContain('无换装特效');

    for (let i = 1; i <= 10; i += 1) {
      const code = `HERO_S${String(i).padStart(2, '0')}_Turnaround.jpg`;
      expect(ch2!.markdown).toContain(code);
      expect(bundle.standaloneHtml).toContain(code);
    }
  });

  it('switches 3D hero progressive costume geometry cleanly across all 10 realms with valid height and grounding', async () => {
    const assetManager = new AssetManager();
    assetManager.setManifest(loadDiskManifest());
    const qualityManager = new QualityManager({
      device: 'pc',
      isSoftwareGl: false,
      initialTier: 'ultra',
    });

    const hero = await loadPlayerModel(
      assetManager,
      'lake_secret',
      qualityManager.getInfo().preset,
      false,
    );

    const countMeshes = (obj: THREE.Object3D | null | undefined): number => {
      if (!obj) return 0;
      let count = 0;
      obj.traverse((child) => {
        if ((child as THREE.Mesh).isMesh) count += 1;
      });
      return count;
    };

    const headMount = hero.root.getObjectByName('hero_costume_head_mount');
    const capeMount = hero.root.getObjectByName('hero_costume_cape_mount');
    const shoulderLMount = hero.root.getObjectByName('hero_costume_shoulder_L_mount');

    // S01 纯布衣：无头饰、无披风、无肩甲
    expect(countMeshes(headMount)).toBe(0);
    expect(countMeshes(capeMount)).toBe(0);
    expect(countMeshes(shoulderLMount)).toBe(0);
    expect(countMeshes(hero.weaponSockets.swordObject)).toBeGreaterThanOrEqual(5);
    expect(countMeshes(hero.weaponSockets.shieldObject)).toBeGreaterThanOrEqual(10); // 圆木盾+铁边+8铆钉+盾心

    let prevTotalMeshes = countMeshes(hero.root);
    let s10TotalMeshes = prevTotalMeshes;

    for (const realm of DREAMLAND_REALMS) {
      hero.setCostume(realm.id);
      expect(hero.costume.realmId).toBe(realm.id);
      expect(hero.weaponSockets.swordObject?.name).toBe('hero_sword');
      expect(hero.weaponSockets.shieldObject?.name).toBe('hero_shield');

      hero.root.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(hero.root);
      const height = box.max.y - box.min.y;
      expect(height, `Height out of range for ${realm.id}`).toBeGreaterThan(1.4);
      expect(height, `Height too tall for ${realm.id}`).toBeLessThan(1.98);
      expect(box.min.y, `Boot grounding off for ${realm.id}`).toBeGreaterThan(-0.08);
      expect(box.min.y, `Boot grounding off for ${realm.id}`).toBeLessThan(0.08);

      if (realm.order >= 4) {
        expect(countMeshes(capeMount), `Cape expected for ${realm.id}`).toBeGreaterThanOrEqual(1);
      }
      if (realm.order >= 6) {
        expect(countMeshes(headMount), `Helmet expected for ${realm.id}`).toBeGreaterThanOrEqual(4);
        expect(countMeshes(shoulderLMount), `Pauldron expected for ${realm.id}`).toBeGreaterThanOrEqual(3);
      }
      if (realm.order === 10) {
        s10TotalMeshes = countMeshes(hero.root);
      }
    }

    // 终章天殿圣辉装整体 3D 细节网格显著高于初始 S01 碧湖旅人装
    expect(s10TotalMeshes).toBeGreaterThan(prevTotalMeshes + 25);

    hero.dispose();
    qualityManager.dispose();
  });
});
