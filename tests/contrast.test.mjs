import { test } from 'node:test';
import assert from 'node:assert/strict';
import { resolve, validateTheme } from '../scripts/validate-tokens.mjs';
import { core, themeSources, luminance, ratio } from './helpers.mjs';

test('provisional text, action and focus pairs meet contrast targets', () => {
  for (const source of themeSources) {
    const { combined } = validateTheme(core, source);
    for (const [fg,bg,min] of [
      ['text.default','bg.default',4.5], ['text.muted','bg.subtle',4.5],
      ['text.on-accent','accent.default',4.5], ['text.on-accent','accent.hover',4.5],
      ['focus.ring','bg.default',3],
    ]) {
      const values = [fg,bg].map(n => luminance(resolve(combined, `color.${n}`))).sort((a,b) => a-b);
      assert.ok((values[1]+0.05)/(values[0]+0.05) >= min, `${fg} on ${bg}`);
    }
  }
});
test('Swiss ink, muted, go, nogo, amber and running text meet 4.5:1 on paper in both themes', () => {
  for (const source of themeSources) {
    const { combined } = validateTheme(core, source);
    for (const fg of ['ink', 'muted', 'go', 'nogo', 'amber', 'running']) {
      assert.ok(ratio(combined, fg, 'paper') >= 4.5, `${fg} on paper`);
    }
    assert.ok(ratio(combined, 'paper', 'ink') >= 4.5, 'paper on ink (adapter white/black)');
  }
});
