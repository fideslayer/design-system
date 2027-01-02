import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve, validateTheme, validatePaletteRoles } from '../scripts/validate-tokens.mjs';
import { generate, starlightMap } from '../scripts/build-tokens.mjs';
import { read, core, themeSources, ratio } from './helpers.mjs';

const webPalette = await read('tests/fixtures/web-palette.json');
// Independent, verbatim historical source prevents a partial or rewritten JSON
// expectation set from silently blessing a palette substitution.
const originalWebTheme = await readFile('tests/fixtures/web-theme.css', 'utf8');
test('baseline covers exactly all 30 original aliases in each theme', () => {
  const blocks = [...originalWebTheme.matchAll(/\{([^}]+)\}/g)];
  assert.equal(blocks.length, 2);
  assert.equal(Object.keys(webPalette.mapping).length, 30);
  assert.equal(new Set(Object.values(webPalette.mapping)).size, 30);
  for (const [i, theme] of ['dark', 'light'].entries()) {
    const declarations = [...blocks[i][1].matchAll(/--([a-z-]+):\s*(#[0-9a-f]+);/g)];
    assert.equal(declarations.length, 30);
    const baseline = Object.fromEntries(declarations.map(([, name, hex]) =>
      [name, hex.length === 4 ? '#' + [...hex.slice(1)].map(c => c + c).join('') : hex]));
    assert.deepEqual(webPalette.themes[theme], baseline);
    assert.deepEqual(Object.keys(webPalette.mapping).sort(), Object.keys(baseline).sort());
  }
});
test('every Web theme variable resolves to its exact original baseline value and public CSS', async () => {
  const outputs = await generate();
  for (const [i, theme] of ['light', 'dark'].entries()) {
    const { combined, roles } = validateTheme(core, themeSources[i]);
    assert.deepEqual(Object.keys(webPalette.themes[theme]).sort(), Object.keys(webPalette.mapping).sort());
    for (const [variable, role] of Object.entries(webPalette.mapping)) {
      const expected = webPalette.themes[theme][variable];
      const value = resolve(combined, role);
      assert.equal(value.alpha, 1);
      assert.deepEqual(value.components, expected.slice(1).match(/../g).map(byte => parseInt(byte, 16) / 255), `${theme} --${variable}`);
      assert.ok(outputs.get(`css/${theme}.css`).includes(`--fl-${role.replaceAll('.', '-')}: ${expected};`));
    }
    for (const role of new Set(Object.values(webPalette.mapping))) {
      const missing = new Map(roles);
      missing.delete(role);
      assert.throws(() => validatePaletteRoles(missing), { code: 'MISSING_PALETTE_ROLE' });
    }
  }
  assert.equal(starlightMap['text-accent'], 'color-ink');
});
test('Web action, link and status contrast; explicit provisional dark hover exception', () => {
  for (const [i, source] of themeSources.entries()) {
    const { combined } = validateTheme(core, source);
    const pairs = [
      ['text.on-primary', 'action.primary.default'],
      ...['bg.default', 'bg.subtle', 'bg.inset'].flatMap(bg =>
        ['text.default', 'text.muted', 'link.default', 'status.neutral.text'].map(fg => [fg, bg])),
      ['link.default', 'status.running.bg'],
      ...['initializing', 'success', 'warning'].map(status => [`status.${status}.text`, `status.${status}.bg`]),
      ...['bg', 'panel'].flatMap(bg => ['text', 'text-soft'].map(fg => [`status.danger.${fg}`, `status.danger.${bg}`])),
    ];
    if (i === 0) pairs.push(['text.on-primary', 'action.primary.hover']);
    for (const [fg, bg] of pairs) assert.ok(ratio(combined, fg, bg) >= 4.5, `${i ? 'dark' : 'light'} ${fg} on ${bg}`);
    if (i === 1) {
      // Preserve the accepted snapshot, but never report this as normal-text AA.
      const hover = ratio(combined, 'text.on-primary', 'action.primary.hover');
      assert.ok(hover >= 4.06 && hover < 4.07, `Known dark hover contrast changed: ${hover}`);
    }
  }
});
