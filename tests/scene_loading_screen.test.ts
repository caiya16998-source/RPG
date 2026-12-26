import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { DREAMLAND_REALMS } from '../src/data/realms.data.ts';
import { ICE_CROWN_FORTRESS_SCENE_ID, type SceneViewId } from '../src/data/sceneViewTypes.ts';
import {
  pickSceneLoadingTip,
  resolveRealmLoadingConfig,
  resolveSceneLoadingVisual,
  SCENE_LOADING_TIPS,
} from '../src/ui/world/sceneLoadingConfig.ts';

describe('场景切换加载画面配置与配图完整性', () => {
  it('十境及冰冠堡垒均映射至真实存在的专属配图与回退背景', () => {
    const allIds: SceneViewId[] = [
      ...DREAMLAND_REALMS.map((r) => r.id),
      ICE_CROWN_FORTRESS_SCENE_ID,
    ];

    const distinctImages = new Set<string>();
    for (const id of allIds) {
      const cfg = resolveRealmLoadingConfig(id);
      const visual = resolveSceneLoadingVisual(id);

      expect(cfg.name.length).toBeGreaterThan(0);
      expect(cfg.subtitle.length).toBeGreaterThan(0);
      expect(visual.altText.length).toBeGreaterThan(0);

      const diskPath = path.resolve(process.cwd(), visual.imageUrl.replace(/^\//, ''));
      expect(fs.existsSync(diskPath), `Missing loading image for ${id}: ${diskPath}`).toBe(true);
      distinctImages.add(visual.imageUrl);

      const fallbackDiskPath = path.resolve(
        process.cwd(),
        'public',
        visual.fallbackUrl.replace(/^\//, ''),
      );
      expect(fs.existsSync(fallbackDiskPath), `Missing fallback image: ${fallbackDiskPath}`).toBe(
        true,
      );
    }

    expect(distinctImages.size).toBe(6);
  });

  it('冒险提示语非空且按秘境顺序轮换', () => {
    expect(SCENE_LOADING_TIPS.length).toBeGreaterThanOrEqual(5);
    const seen = new Set<string>();
    for (let order = 1; order <= 10; order += 1) {
      const tip = pickSceneLoadingTip(order);
      expect(tip.length).toBeGreaterThan(8);
      seen.add(tip);
    }
    expect(seen.size).toBeGreaterThanOrEqual(5);
  });
});
