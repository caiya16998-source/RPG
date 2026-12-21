import { describe, expect, it } from 'vitest';
import { DREAMLAND_REALMS } from '../src/data/realms.data.ts';
import { EQUIPMENT_CATALOG, POTION_CATALOG } from '../src/data/items.data.ts';
import { buildDesignDocBundle } from '../src/docs/designDocGenerator.ts';

describe('《幻境之旅》设计文档下载中心生成器', () => {
  it('生成完整 6 章节、实时汇总指标与有效导出包', () => {
    const bundle = buildDesignDocBundle();

    expect(bundle.chapters).toHaveLength(6);
    expect(bundle.stats.realmCount).toBe(DREAMLAND_REALMS.length);
    expect(bundle.stats.realmCount).toBe(10);
    expect(bundle.stats.maxHeroLevel).toBe(50);
    expect(bundle.stats.skillCount).toBe(5);
    expect(bundle.stats.costumeCount).toBe(10);
    expect(bundle.stats.equipmentCount).toBe(EQUIPMENT_CATALOG.length);
    expect(bundle.stats.potionCount).toBe(POTION_CATALOG.length);
    expect(bundle.stats.speciesCount).toBe(25);
    expect(bundle.stats.bossCount).toBe(5);
    expect(bundle.stats.placedEnemyCount).toBe(140);
    expect(bundle.stats.qualityTierCount).toBe(4);

    for (const chapter of bundle.chapters) {
      expect(chapter.markdown.length).toBeGreaterThan(800);
      expect(chapter.markdown).not.toContain('undefined');
      expect(chapter.markdown).not.toContain('NaN');
    }

    expect(bundle.fullMarkdown).toContain('双环动作轮盘');
    expect(bundle.fullMarkdown).toContain('已移除独立重击');
    expect(bundle.fullMarkdown).toContain('星辉暴击终结');
    expect(bundle.fullMarkdown).toContain('--legacy-peer-deps');
    expect(bundle.fullMarkdown).toContain('深湖巨鳄');
    expect(bundle.fullMarkdown).toContain('瀑灵水蛟');
    expect(bundle.fullMarkdown).toContain('古松守卫');
    expect(bundle.fullMarkdown).toContain('琥珀岩龙');
    expect(bundle.fullMarkdown).toContain('冰川巨灵王');
    expect(bundle.fullMarkdown).toContain('天空神殿');

    expect(bundle.standaloneHtml).toContain('<!DOCTYPE html>');
    expect(bundle.standaloneHtml).toContain('《幻境之旅》完整游戏设计文档');
    expect(bundle.standaloneHtml).not.toContain('NaN');

    const parsed = JSON.parse(bundle.structuredJson) as {
      realms: unknown[];
      equipment: unknown[];
      bosses: unknown[];
    };
    expect(parsed.realms).toHaveLength(10);
    expect(parsed.equipment).toHaveLength(EQUIPMENT_CATALOG.length);
    expect(parsed.bosses).toHaveLength(5);
  });
});
