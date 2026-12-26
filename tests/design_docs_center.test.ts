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
    expect(bundle.stats.placedEnemyCount).toBe(386);
    expect(bundle.stats.guardianStatueCount).toBe(4);
    expect(bundle.stats.artAssetCount).toBe(173);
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

    // 防过时数据回归（S10 90 精英、技能上限 Lv.20/24、神像真实 ID、S10 三阶副标题、S04 运行时半径）
    expect(bundle.fullMarkdown).not.toContain('三层平台 30 精英');
    expect(bundle.fullMarkdown).not.toContain('+ 30 精英');
    expect(bundle.fullMarkdown).not.toContain('10 只高阶精英');
    expect(bundle.fullMarkdown).not.toContain('10/10 精英');
    expect(bundle.fullMarkdown).not.toContain('清光 10 精英');
    expect(bundle.fullMarkdown).not.toContain('一周目可升至 Lv.10');
    expect(bundle.fullMarkdown).toContain('90 精英');
    expect(bundle.fullMarkdown).toContain('清光 30 精英');
    expect(bundle.fullMarkdown).toContain('技能 1–4 上限 Lv.20、技能 5 上限 Lv.24');
    expect(bundle.fullMarkdown).toContain('sky_temple_guardian_north');
    expect(bundle.fullMarkdown).toContain('sky_temple_guardian_south');
    expect(bundle.fullMarkdown).toContain('sky_temple_guardian_east');
    expect(bundle.fullMarkdown).toContain('sky_temple_guardian_west');
    expect(bundle.fullMarkdown).toContain('星环觉醒');
    expect(bundle.fullMarkdown).toContain('双星共振');
    expect(bundle.fullMarkdown).toContain('创世圣环');
    expect(bundle.fullMarkdown).toContain('范围 2.4m');
    expect(bundle.fullMarkdown).toContain('范围 13.5m');

    // S01–S10 全部 10 位 BOSS（含 S07/S08/S09 已接入的新版首领与旧版替换归档、S10 三阶星穹神殿圣主）
    expect(bundle.fullMarkdown).not.toContain('待替换');
    expect(bundle.fullMarkdown).not.toContain('待接入游戏替换');
    expect(bundle.fullMarkdown).not.toContain('新版定稿');
    expect(bundle.fullMarkdown).toContain('S07–S09 新版首领（已正式接入游戏）');
    for (const bossName of [
      '深湖巨鳄',
      '瀑灵水蛟',
      '古松守卫',
      '琥珀岩龙',
      '冰川巨灵王',
      '永冬巫王',
      '沧澜幻影 · 渊海镜像',
      '渊海盾击',
      '赤星暴击终结',
      '噬星沙海巨兽',
      '日蚀噬星大沙暴',
      '苍穹雷翼神兽',
      '万雷天穹神兽劫',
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
      bosses: Array<{ id: string; xpReward: number; goldReward: number; effectiveAttack: number }>;
      bossRuntimeConfigs: Record<string, unknown>;
      bossAiStateRules: Record<string, unknown>;
      enemyRewardTable: Record<string, { xpReward: number; goldReward: number }>;
      skyTempleBossStages: unknown[];
      enemyDefinitions: {
        s01: Record<string, { xpReward: number; goldReward: number }>;
        s06_09: Record<string, { xpReward: number; goldReward: number }>;
        s10: Record<string, { xpReward: number; goldReward: number }>;
      };
      skyTempleGuardians: unknown[];
      characterArtAssets: unknown[];
    };
    expect(parsed.realms).toHaveLength(10);
    expect(parsed.equipment).toHaveLength(EQUIPMENT_CATALOG.length);
    expect(parsed.bosses).toHaveLength(10);
    expect(Object.keys(parsed.bossRuntimeConfigs)).toHaveLength(10);
    expect(Object.keys(parsed.bossAiStateRules)).toHaveLength(12);
    expect(parsed.enemyRewardTable['S01-MON-001'].xpReward).toBe(38);
    expect(parsed.enemyDefinitions.s01['S01-MON-001'].xpReward).toBe(38);
    expect(parsed.enemyDefinitions.s01['S01-MON-001'].goldReward).toBe(10);
    for (const boss of parsed.bosses) {
      expect(boss.xpReward).toBeGreaterThan(0);
      expect(boss.goldReward).toBeGreaterThan(0);
      expect(boss.effectiveAttack).toBeGreaterThan(0);
    }
    expect(parsed.skyTempleBossStages).toHaveLength(3);
    expect(Object.keys(parsed.enemyDefinitions.s06_09)).toHaveLength(28);
    expect(Object.keys(parsed.enemyDefinitions.s10)).toHaveLength(4);
    expect(parsed.skyTempleGuardians).toHaveLength(4);
    expect(parsed.characterArtAssets).toHaveLength(173);
  });

  it('完整保留方案 C 统一归档及新增原画共 173 张视觉资产（67/67 全覆盖、10/10 BOSS 含三视图），且与磁盘文件 1:1 一致无孤立文件', () => {
    const bundle = buildDesignDocBundle();
    expect(CHARACTER_ART_ASSETS).toHaveLength(173);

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
    expect(diskFiles).toHaveLength(173);
    for (const f of diskFiles) {
      expect(referencedFiles.has(f), `Orphan concept-art file on disk: ${f}`).toBe(true);
    }
  });
});
