import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { CombatFeedback } from '../src/game/combat/CombatFeedback.ts';
import type { FloatingCombatPopup } from '../src/game/combat/CombatTypes.ts';

function readProjectFile(relPath: string): string {
  return readFileSync(resolve(process.cwd(), relPath), 'utf8');
}

describe('PHASE CF-03-1: FloatingCombatPopup spring animation, readability, and 5-lane stagger', () => {
  it('1. creates normal damage popup with intact text, kind, and durationSec', () => {
    const fb = new CombatFeedback();
    fb.addPopup('-42', 'normal', { x: 2, y: 1.5, z: -3 }, 0.8);
    const popups = fb.getPopups();

    expect(popups).toHaveLength(1);
    expect(popups[0].text).toBe('-42');
    expect(popups[0].kind).toBe('normal');
    expect(popups[0].durationSec).toBe(0.8);
    expect(popups[0].ageSec).toBe(0);
    expect(popups[0].worldX).toBe(2);
    expect(popups[0].worldZ).toBe(-3);
  });

  it('2. preserves crit kind and exact numeric text with subtle vertical priority lift', () => {
    const fb = new CombatFeedback();
    fb.addPopup('暴击 -128', 'crit', { x: 0, y: 1.6, z: 0 }, 1.05);
    const popups = fb.getPopups();

    expect(popups).toHaveLength(1);
    expect(popups[0].kind).toBe('crit');
    expect(popups[0].text).toBe('暴击 -128');
    expect(popups[0].durationSec).toBe(1.05);
    expect(popups[0].worldY).toBeCloseTo(1.7, 5);
  });

  it('3. preserves skill kind and other semantic kinds cleanly', () => {
    const fb = new CombatFeedback();
    const kinds: FloatingCombatPopup['kind'][] = [
      'skill',
      'heavy',
      'blocked',
      'player_hit',
      'heal',
    ];
    kinds.forEach((kind, idx) => {
      fb.addPopup(`${kind}-${idx}`, kind, { x: idx * 5, y: 1.2, z: 0 }, 0.95 + idx * 0.05);
    });

    const popups = fb.getPopups();
    expect(popups).toHaveLength(kinds.length);
    kinds.forEach((kind, idx) => {
      expect(popups[idx].kind).toBe(kind);
      expect(popups[idx].text).toBe(`${kind}-${idx}`);
      expect(popups[idx].durationSec).toBeCloseTo(0.95 + idx * 0.05, 5);
    });
  });

  it('4. enforces strict 16-popup hard cap', () => {
    const fb = new CombatFeedback();
    for (let i = 1; i <= 25; i += 1) {
      fb.addPopup(`-${i}`, 'normal', { x: 0, y: 1.5, z: 0 }, 1.0);
    }
    expect(fb.getPopups()).toHaveLength(16);
  });

  it('5. evicts oldest popup first (FIFO) when exceeding cap', () => {
    const fb = new CombatFeedback();
    for (let i = 1; i <= 20; i += 1) {
      fb.addPopup(`hit-${i}`, 'normal', { x: i * 2, y: 1.5, z: 0 }, 1.0);
    }
    const popups = fb.getPopups();
    expect(popups).toHaveLength(16);
    expect(popups[0].text).toBe('hit-5');
    expect(popups[15].text).toBe('hit-20');
    expect(popups.map((p) => p.id)).toEqual(
      Array.from({ length: 16 }, (_, idx) => idx + 5),
    );
  });

  it('6. spreads 5 rapid hits on the same target across 5 distinct horizontal lanes and vertical offsets', () => {
    const fb = new CombatFeedback();
    const pos = { x: 1.0, y: 1.5, z: -2.0 };
    for (let i = 0; i < 5; i += 1) {
      fb.addPopup(`-${10 + i}`, 'normal', pos, 0.8);
    }
    const popups = fb.getPopups();
    expect(popups).toHaveLength(5);

    const xs = popups.map((p) => Number((p.worldX - pos.x).toFixed(2)));
    const ys = popups.map((p) => Number((p.worldY - pos.y).toFixed(2)));

    // 5 symmetric distinct horizontal lanes: 0, -0.24, +0.24, -0.46, +0.46
    expect(xs).toEqual([0, -0.24, 0.24, -0.46, 0.46]);
    expect(new Set(xs).size).toBe(5);
    // Keep horizontal drift compact (<= 0.5m)
    xs.forEach((dx) => expect(Math.abs(dx)).toBeLessThanOrEqual(0.5));
    // Distinct vertical heights for all 5 hits on the same spot
    expect(new Set(ys).size).toBe(5);
    expect(ys).toEqual([0, 0.14, 0.26, 0.18, 0.32]);
  });

  it('7. keeps hits on distant targets centered independently while stacking dense 6th+ hits into elevated rows', () => {
    const fb = new CombatFeedback();
    for (let i = 0; i < 6; i += 1) {
      fb.addPopup(`a-${i}`, 'normal', { x: 0, y: 1.5, z: 0 }, 1.0);
    }
    // Far target should start fresh on center lane (offsetX = 0, offsetY = 0)
    fb.addPopup('far-0', 'normal', { x: 12, y: 1.5, z: 8 }, 1.0);

    const popups = fb.getPopups();
    // 6th close hit wraps to lane 0 with rowIdx = 1 (+0.24 Y)
    expect(popups[5].worldX).toBeCloseTo(0, 5);
    expect(popups[5].worldY).toBeCloseTo(1.74, 5);
    // Far target stays directly over its own position
    expect(popups[6].worldX).toBeCloseTo(12, 5);
    expect(popups[6].worldY).toBeCloseTo(1.5, 5);
  });

  it('8. expires popups accurately based on their durationSec without altering durationSec', () => {
    const fb = new CombatFeedback();
    fb.addPopup('fast', 'normal', { x: 0, y: 1, z: 0 }, 0.08);
    fb.addPopup('slow', 'crit', { x: 3, y: 1, z: 0 }, 1.05);

    fb.update(0.05);
    fb.update(0.04); // 0.09s elapsed

    const popups = fb.getPopups();
    expect(popups).toHaveLength(1);
    expect(popups[0].text).toBe('slow');
    expect(popups[0].durationSec).toBe(1.05);
    expect(popups[0].ageSec).toBeCloseTo(0.09, 5);
  });

  it('9. defines CSS spring keyframes for normal, heavy, crit, and all existing popup kinds in src/index.css', () => {
    const css = readProjectFile('src/index.css');
    const requiredKeyframes = [
      'cf-popup-normal',
      'cf-popup-heavy',
      'cf-popup-crit',
      'cf-popup-skill',
      'cf-popup-blocked',
      'cf-popup-player-hit',
      'cf-popup-heal',
    ];
    for (const name of requiredKeyframes) {
      expect(css).toContain(`@keyframes ${name}`);
    }

    // Verify expected spring scale progression values exist in CSS
    expect(css).toMatch(/@keyframes cf-popup-normal[\s\S]*?scale\(0\.65\)[\s\S]*?scale\(1\.12\)[\s\S]*?scale\(0\.96\)[\s\S]*?scale\(1\)/);
    expect(css).toMatch(/@keyframes cf-popup-heavy[\s\S]*?scale\(0\.55\)[\s\S]*?scale\(1\.2\)[\s\S]*?scale\(0\.94\)[\s\S]*?scale\(1\)/);
    expect(css).toMatch(/@keyframes cf-popup-crit[\s\S]*?scale\(0\.45\)[\s\S]*?scale\(1\.3\)[\s\S]*?scale\(0\.92\)[\s\S]*?scale\(1\)/);

    // Ensure high-contrast text-shadow outlines exist (no heavy SVG filters)
    expect(css).toContain('.cf-popup-kind-crit');
    expect(css).toContain('text-shadow:');
    expect(css).not.toContain('feDropShadow');
    expect(css).not.toContain('feMorphology');
  });

  it('10. binds CSS animation duration directly to popup.durationSec via --cf-popup-dur', () => {
    const css = readProjectFile('src/index.css');
    const tsx = readProjectFile('src/ui/world/LakeExplorerView.tsx');

    expect(css).toContain('animation-duration: var(--cf-popup-dur, 0.85s);');
    expect(css).toContain('animation-fill-mode: both;');
    expect(tsx).toContain("'--cf-popup-dur': `${durationSec}s`");
    expect(tsx).toContain('const durationSec = Math.max(0.1, popup.durationSec);');
  });

  it('11. defines prefers-reduced-motion rules keeping visibility and fade while suppressing spring bounce', () => {
    const css = readProjectFile('src/index.css');
    expect(css).toContain('@media (prefers-reduced-motion: reduce)');
    expect(css).toContain('@keyframes cf-popup-reduced');
    expect(css).toMatch(/@keyframes cf-popup-reduced[\s\S]*?scale\(1\)[\s\S]*?opacity:\s*1;[\s\S]*?opacity:\s*0;/);
    expect(css).toMatch(/@media \(prefers-reduced-motion: reduce\)[\s\S]*?animation-name:\s*cf-popup-reduced !important;/);
  });

  it('12. renders popups via CSS keyframes keyed strictly by popup.id without JS per-frame risePx/opacity interpolation', () => {
    const tsx = readProjectFile('src/ui/world/LakeExplorerView.tsx');
    const startIdx = tsx.indexOf('{combatSnap.popups.map((popup) =>');
    const endIdx = tsx.indexOf('{/* 剩余 ≤ 3 只怪物时的屏幕方位标记', startIdx);
    expect(startIdx).toBeGreaterThan(-1);
    expect(endIdx).toBeGreaterThan(startIdx);

    const popupBlock = tsx.slice(startIdx, endIdx);
    expect(popupBlock).toContain('key={popup.id}');
    expect(popupBlock).toContain('cf-popup-anim');
    expect(popupBlock).toContain('cf-popup-kind-crit');
    expect(popupBlock).toContain('cf-popup-kind-skill');
    expect(popupBlock).toContain('cf-popup-kind-heavy');
    expect(popupBlock).toContain('cf-popup-kind-blocked');
    expect(popupBlock).toContain('cf-popup-kind-player_hit');
    expect(popupBlock).toContain('cf-popup-kind-heal');
    expect(popupBlock).toContain('cf-popup-kind-normal');
    // Must NOT drive rise/opacity from React telemetry ageSec or add rAF/timers
    expect(popupBlock).not.toContain('risePx');
    expect(popupBlock).not.toContain('popup.ageSec');
    expect(popupBlock).not.toContain('requestAnimationFrame');
    expect(popupBlock).not.toContain('setInterval');
    expect(popupBlock).not.toContain('setTimeout');
  });
});
