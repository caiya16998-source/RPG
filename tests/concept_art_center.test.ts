import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  LATE_REALM_BOSS_CONFIGS,
  LATE_REALM_ROSTERS,
  type LateRealmId,
} from '../src/data/s06_09Enemies.data.ts';
import {
  buildConceptArtCatalog,
  formatPendingChecklistText,
} from '../src/docs/conceptArtCatalog.ts';

describe('concept art catalog & S01-S10 bestiary tracker', () => {
  it('covers all 10 scenes (S01-S10), live-links S06-S09 enemies/BOSSes, and verifies all linked art files on disk', () => {
    const catalog = buildConceptArtCatalog();
    expect(catalog.scenes).toHaveLength(10);
    expect(catalog.reservedRealms).toHaveLength(5);

    // 30 (S01-S05) + 32 (S06-S09: 8*4) + 5 (S10: 4 guardians + 1 BOSS) = 67
    expect(catalog.totals.total).toBe(67);
    expect(catalog.totals.completed).toBe(54); // S01(6) + S02(6) + S03(3) + S04(1) + S05(1) + S06(8) + S07(8) + S08(8) + S09(8) + S10(5)
    expect(catalog.totals.pending).toBe(13);
    expect(catalog.totals.totalBosses).toBe(10);
    expect(catalog.totals.implementedEntries).toBe(67);
    expect(catalog.totals.totalArtSheets).toBe(149);

    // S06 冰冠堡垒 8/8 全部完成，含永冬巫王 4 张全套图
    const s06Scene = catalog.scenes.find((s) => s.sceneCode === 'S06')!;
    expect(s06Scene.completed).toBe(8);
    expect(s06Scene.pending).toBe(0);
    expect(s06Scene.totalSpawnInstances).toBe(LATE_REALM_ROSTERS.moonlit_marsh.length);
    expect(s06Scene.bossName).toBe(LATE_REALM_BOSS_CONFIGS.moonlit_marsh.name);

    // S07-S09 实装数据实时同步校验
    const lateMap: Array<{ sceneCode: 'S06' | 'S07' | 'S08' | 'S09'; realmId: LateRealmId }> = [
      { sceneCode: 'S06', realmId: 'moonlit_marsh' },
      { sceneCode: 'S07', realmId: 'coral_coast' },
      { sceneCode: 'S08', realmId: 'starlight_ruins' },
      { sceneCode: 'S09', realmId: 'sky_realm' },
    ];
    for (const { sceneCode, realmId } of lateMap) {
      const scene = catalog.scenes.find((s) => s.sceneCode === sceneCode)!;
      expect(scene.implementedInGame).toBe(true);
      expect(scene.total).toBe(8);
      expect(scene.totalSpawnInstances).toBe(LATE_REALM_ROSTERS[realmId].length);
      expect(scene.bossName).toBe(LATE_REALM_BOSS_CONFIGS[realmId].name);

      const bossEntry = catalog.entries.find((e) => e.sceneCode === sceneCode && e.tier === 'boss')!;
      expect(bossEntry.maxHp).toBe(LATE_REALM_BOSS_CONFIGS[realmId].maxHp);
      expect(bossEntry.attack).toBe(LATE_REALM_BOSS_CONFIGS[realmId].attack);
      expect(bossEntry.defense).toBe(LATE_REALM_BOSS_CONFIGS[realmId].defense);
    }

    // S10 天空神殿：4 尊守护神像 + 1 只终局 BOSS
    const s10Entries = catalog.entries.filter((e) => e.sceneCode === 'S10');
    expect(s10Entries).toHaveLength(5);
    expect(s10Entries.filter((e) => e.implementationStatus === 'implemented')).toHaveLength(5);
    expect(s10Entries.filter((e) => e.tier === 'boss')).toHaveLength(1);

    // 校验 S07 碧海群岛 8/8 全部满配（23 张：普通 3×3 + 精英 4×3 + 重制首领渊海镜像 2）
    const s07Scene = catalog.scenes.find((s) => s.sceneCode === 'S07')!;
    expect(s07Scene.completed).toBe(8);
    expect(s07Scene.pending).toBe(0);
    expect(s07Scene.artAssetCount).toBe(23);
    for (const code of [
      'S07-MON-001',
      'S07-MON-002',
      'S07-MON-003',
      'S07-ELITE-001',
      'S07-ELITE-002',
      'S07-ELITE-003',
      'S07-ELITE-004',
    ]) {
      const entry = catalog.entries.find((e) => e.code === code)!;
      expect(entry.status).toBe('completed');
      expect(entry.galleryAssets).toHaveLength(3);
    }
    const s07Boss = catalog.entries.find((e) => e.code === 'S07-BOSS-001')!;
    expect(s07Boss.status).toBe('completed');
    expect(s07Boss.galleryAssets).toHaveLength(2);

    // 校验 S06/S10 4/4 满配与 S07/S08/S09 重制首领双视图+动作图（2/2）
    for (const bossCode of ['S06-BOSS-001', 'S10-BOSS-001']) {
      expect(catalog.entries.find((e) => e.code === bossCode)!.galleryAssets).toHaveLength(4);
    }
    for (const bossCode of ['S07-BOSS-001', 'S08-BOSS-001', 'S09-BOSS-001']) {
      expect(catalog.entries.find((e) => e.code === bossCode)!.galleryAssets).toHaveLength(2);
    }
    const s08Scene = catalog.scenes.find((s) => s.sceneCode === 'S08')!;
    expect(s08Scene.completed).toBe(8);
    expect(s08Scene.pending).toBe(0);
    expect(s08Scene.artAssetCount).toBe(23);
    for (const s08Code of [
      'S08-MON-001',
      'S08-MON-002',
      'S08-MON-003',
      'S08-ELITE-001',
      'S08-ELITE-002',
      'S08-ELITE-003',
      'S08-ELITE-004',
    ]) {
      expect(catalog.entries.find((e) => e.code === s08Code)!.galleryAssets).toHaveLength(3);
    }
    const s09Scene = catalog.scenes.find((s) => s.sceneCode === 'S09')!;
    expect(s09Scene.completed).toBe(8);
    expect(s09Scene.pending).toBe(0);
    expect(s09Scene.artAssetCount).toBe(23);
    for (const s09Code of [
      'S09-MON-001',
      'S09-MON-002',
      'S09-MON-003',
      'S09-ELITE-001',
      'S09-ELITE-002',
      'S09-ELITE-003',
      'S09-ELITE-004',
    ]) {
      expect(catalog.entries.find((e) => e.code === s09Code)!.galleryAssets).toHaveLength(3);
    }
    expect(catalog.scenes.find((s) => s.sceneCode === 'S10')!.completed).toBe(5);

    // 校验 S01-S02 全部完成，S03 3/6，S04/S05 首领已完成
    const s01Scene = catalog.scenes.find((s) => s.sceneCode === 'S01')!;
    expect(s01Scene.completed).toBe(6);
    expect(s01Scene.pending).toBe(0);
    const s02Scene = catalog.scenes.find((s) => s.sceneCode === 'S02')!;
    expect(s02Scene.completed).toBe(6);
    expect(s02Scene.pending).toBe(0);
    const s03Scene = catalog.scenes.find((s) => s.sceneCode === 'S03')!;
    expect(s03Scene.completed).toBe(3);
    expect(s03Scene.pending).toBe(3);

    // 校验全部已关联图鉴图片真实存在于磁盘
    const completed = catalog.entries.filter((e) => e.status === 'completed');
    expect(completed).toHaveLength(54);
    for (const item of completed) {
      expect(item.imageUrl).toBeTruthy();
      expect(item.galleryAssets.length).toBeGreaterThanOrEqual(1);
      for (const asset of item.galleryAssets) {
        const absPath = resolve(process.cwd(), 'public', asset.url.replace(/^\/+/, ''));
        expect(existsSync(absPath), `missing art file ${asset.url}`).toBe(true);
      }
    }

    const checklist = formatPendingChecklistText(catalog);
    expect(checklist).not.toContain('S01-');
    expect(checklist).not.toContain('S02-');
    expect(checklist).not.toContain('S03-MON-001');
    expect(checklist).not.toContain('S03-MON-002');
    expect(checklist).not.toContain('S03-BOSS-001');
    expect(checklist).toContain('S03-MON-003');
    expect(checklist).toContain('S04-MON-001');
    expect(checklist).toContain('S05-MON-001');
    expect(checklist).not.toContain('S06-');
    expect(checklist).not.toContain('S07-');
    expect(checklist).not.toContain('S08-');
    expect(checklist).not.toContain('S09-');
    expect(checklist).not.toContain('S10-');
  });
});
