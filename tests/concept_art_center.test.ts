import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  buildConceptArtCatalog,
  formatPendingChecklistText,
} from '../src/docs/conceptArtCatalog.ts';

describe('concept art catalog & tracker', () => {
  it('accurately counts 5 completed S01 sheets and 25 remaining S01-S05 entries', () => {
    const catalog = buildConceptArtCatalog();
    expect(catalog.totals).toEqual({
      total: 30,
      completed: 5,
      pending: 25,
      pendingNormal: 12,
      pendingElite: 8,
      pendingBoss: 5,
    });
    expect(catalog.scenes).toHaveLength(5);
    expect(catalog.reservedRealms).toHaveLength(5);

    const completed = catalog.entries.filter((e) => e.status === 'completed');
    expect(completed.map((e) => e.code)).toEqual([
      'S01-MON-001',
      'S01-MON-002',
      'S01-MON-003',
      'S01-ELITE-001',
      'S01-ELITE-002',
    ]);

    for (const item of completed) {
      expect(item.imageUrl).toBeTruthy();
      const absPath = resolve(process.cwd(), 'public', item.imageUrl!.replace(/^\/+/, ''));
      expect(existsSync(absPath)).toBe(true);
    }

    const checklist = formatPendingChecklistText(catalog);
    expect(checklist).toContain('S01-BOSS-001 深湖巨鳄');
    expect(checklist).toContain('S02-BOSS-001 瀑灵水蛟');
    expect(checklist).toContain('S03-BOSS-001 古松守卫');
    expect(checklist).toContain('S04-BOSS-001 琥珀岩龙');
    expect(checklist).toContain('S05-BOSS-001 冰川巨灵王');
    expect(checklist).not.toContain('S01-MON-001');
  });
});
