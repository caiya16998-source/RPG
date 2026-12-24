import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { DREAMLAND_REALMS } from '../src/data/realms.data.ts';
import { EQUIPMENT_CATALOG, POTION_CATALOG } from '../src/data/items.data.ts';
import { CHARACTER_ART_ASSETS } from '../src/docs/characterArtGallery.ts';
import { buildDesignDocBundle } from '../src/docs/designDocGenerator.ts';

describe('《幻境之旅》设计文档下载中心生成器', () => {
  it('生成完整 6 章节、实时 S01–S10 汇总指标与有效导出包', () => {
    const bundle = buildDesignDocBundle();

    expect(bundle.chapters).toHaveLength(6);
    expect(bundle.stats.realmCount).toBe(DREAMLAND_REALMS.length);
    expect(bundle.stats.realmCount).toBe(10);
    expect(bundle.stats.combatRealmCount).toBe(10);
    expect(bundle.stats.maxHeroLevel).toBe(50);
    expect(bundle.stats.skillCount).toBe(5);
    expect(bundle.stats.costumeCount).toBe(10);
    expect(bundle.stats.equipmentCount).toBe(EQUIPMENT_CATALOG.length);
    expect(bundle.stats.potionCount).toBe(POTION_CATALOG.length);
    expect(bundle.stats.potionCount).toBe(7);
    expect(bundle.stats.speciesCount).toBe(57);
    expect(bundle.stats.bossCount).toBe(10);
    expect(bundle.stats.placedEnemyCount).toBe(326);
    expect(bundle.stats.guardianStatueCount).toBe(4);
    expect(bundle.stats.artAssetCount).toBe(143);
    expect(bundle.stats.artCatalogEntryCount).toBe(67);
    expect(bundle.stats.qualityTierCount).toBe(4);

    for (const chapter of bundle.chapters) {
      expect(chapter.markdown.length).toBeGreaterThan(800);
      expect(chapter.markdown).not.toContain('undefined');
      expect(chapter.markdown).not.toContain('NaN');
    }

    // 核心玩法、战斗与系统校验
    expect(bundle.fullMarkdown).toContain('双环动作轮盘');
    expect(bundle.fullMarkdown).toContain('已移除独立重击');
    expect(bundle.fullMarkdown).toContain('星辉暴击终结');
    expect(bundle.fullMarkdown).toContain('--legacy-peer-deps');
    expect(bundle.fullMarkdown).toContain('AudioBusSystem');
    expect(bundle.fullMarkdown).toContain('BgmDuckingController');
    expect(bundle.fullMarkdown).toContain('星穹神殿圣主');
    expect(bundle.fullMarkdown).toContain('星穹辉光枪骑');
    expect(bundle.fullMarkdown).toContain('创世星辉神露');
    expect(bundle.fullMarkdown).toContain('20s');
    expect(bundle.fullMarkdown).not.toContain('攻/防 +30% 增益药水');
    expect(bundle.fullMarkdown).not.toContain('减伤 90%');

    // S01–S10 全部 10 位实战 BOSS（含 S10 三阶星穹神殿圣主 / 原画档名创世穹顶圣主）
    for (const bossName of [
      '深湖巨鳄',
      '瀑灵水蛟',
      '古松守卫',
      '琥珀岩龙',
      '冰川巨灵王',
      '永冬巫王',
      '沧海神皇',
      '蚀星魔刃君',
      '雷霆山丘之王',
      '星穹神殿圣主',
      '创世穹顶圣主',
      '天空神殿',
    ]) {
      expect(bundle.fullMarkdown).toContain(bossName);
    }

    expect(bundle.standaloneHtml).toContain('<!DOCTYPE html>');
    expect(bundle.standaloneHtml).toContain('《幻境之旅》完整游戏设计文档');
    expect(bundle.standaloneHtml).not.toContain('NaN');

    const parsed = JSON.parse(bundle.structuredJson) as {
      realms: unknown[];
      equipment: unknown[];
      bosses: unknown[];
      skyTempleBossStages: unknown[];
      enemyDefinitions: {
        s06_09: Record<string, unknown>;
        s10: Record<string, unknown>;
      };
      skyTempleGuardians: unknown[];
      characterArtAssets: unknown[];
    };
    expect(parsed.realms).toHaveLength(10);
    expect(parsed.equipment).toHaveLength(EQUIPMENT_CATALOG.length);
    expect(parsed.bosses).toHaveLength(10);
    expect(parsed.skyTempleBossStages).toHaveLength(3);
    expect(Object.keys(parsed.enemyDefinitions.s06_09)).toHaveLength(28);
    expect(Object.keys(parsed.enemyDefinitions.s10)).toHaveLength(4);
    expect(parsed.skyTempleGuardians).toHaveLength(4);
    expect(parsed.characterArtAssets).toHaveLength(143);
  });

  it('完整保留方案 C 统一归档及后续补全后的 143 张视觉资产（10/10 BOSS 全齐），且与磁盘文件 1:1 一致无孤立文件', () => {
    const bundle = buildDesignDocBundle();
    expect(CHARACTER_ART_ASSETS).toHaveLength(143);

    const referencedFiles = new Set<string>();
    for (const asset of CHARACTER_ART_ASSETS) {
      const diskPath = path.resolve(process.cwd(), 'public', asset.url.replace(/^\//, ''));
      referencedFiles.add(path.basename(diskPath));
      expect(fs.existsSync(diskPath), `Missing artwork on disk: ${diskPath}`).toBe(true);
      expect(bundle.fullMarkdown, `Missing ${asset.filename} in fullMarkdown`).toContain(asset.url);
      expect(bundle.standaloneHtml, `Missing ${asset.filename} in standaloneHtml`).toContain(asset.url);
      expect(bundle.structuredJson, `Missing ${asset.filename} in structuredJson`).toContain(asset.url);
    }

    const artDir = path.resolve(process.cwd(), 'public', 'assets', 'concept-art');
    const diskFiles = fs.readdirSync(artDir).filter((f) => !f.startsWith('.'));
    expect(diskFiles).toHaveLength(143);
    for (const f of diskFiles) {
      expect(referencedFiles.has(f), `Orphan concept-art file on disk: ${f}`).toBe(true);
    }
  });
});
