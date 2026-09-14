import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { flatten, resolve, validateTheme, validateSources } from '../scripts/validate-tokens.mjs';
import { generate, checkGenerated, starlightMap } from '../scripts/build-tokens.mjs';
const read = async path => JSON.parse(await readFile(path, 'utf8'));
const core = await read('tokens/core.json');
const themeSources = await Promise.all(['light','dark'].map(t => read(`tokens/semantic/${t}.json`)));
const token = ($value, $type = 'color') => ({ $type, $value });

test('source validates and aliases resolve recursively in both themes', async () => {
  await validateSources();
  for (const [i, source] of themeSources.entries()) {
    const { combined } = validateTheme(core, source);
    assert.deepEqual(resolve(combined, 'color.bg.default').components, i ? [0,0,0] : [1,1,1]);
    assert.deepEqual(resolve(combined, 'color.focus.ring'), resolve(combined, 'color.accent.default'));
    assert.deepEqual(resolve(combined, 'layout.gap'), { value: 16, unit: 'px' });
  }
});
test('invalid aliases, cycles, types, literals and collisions fail', () => {
  assert.throws(() => validateTheme(core, { a: token('{missing}') }), /Unresolved/);
  assert.throws(() => validateTheme(core, { a: token('{b}'), b: token('{a}') }), /Circular/);
  assert.throws(() => validateTheme(core, { a: token('{space.4}') }), /type mismatch/);
  assert.throws(() => validateTheme(core, { a: token('#fff') }), /must be an alias/);
  assert.throws(() => validateTheme({ a: token('#fff') }, {}), /Invalid sRGB/);
  assert.throws(() => validateTheme({ a: token('4px', 'dimension') }, {}), /Invalid dimension/);
  assert.throws(() => flatten({ 'bad.name': token('{x}') }), /Invalid token name/);
  assert.throws(() => validateTheme(core, { space: { 4: token('{space.1}', 'dimension') } }), /Duplicate/);
  assert.throws(() => validateTheme(core, { 'a-b': token('{color.neutral.0}'), a: { b: token('{color.neutral.0}') } }), /collision/);
});
const luminance = color => color.components.map(c => c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)
  .reduce((sum, c, i) => sum + c * [0.2126, 0.7152, 0.0722][i], 0);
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
test('Style Dictionary resolves exact CSS values and adapter references', async () => {
  const outputs = await generate();
  assert.match(outputs.get('css/light.css'), /--fl-color-bg-default: #ffffff;/);
  assert.match(outputs.get('css/dark.css'), /--fl-color-bg-default: #000000;/);
  assert.match(outputs.get('css/light.css'), /--fl-layout-gap: 16px;/);
  for (const theme of ['light','dark']) {
    const css = outputs.get(`css/${theme}.css`);
    assert.doesNotMatch(css, /undefined|\{color\.|--fl-color-neutral/);
    for (const [sl, fl] of Object.entries(starlightMap)) {
      assert.ok(outputs.get(`starlight/${theme}.css`).includes(`--sl-color-${sl}: var(--fl-${fl});`));
      assert.ok(css.includes(`--fl-${fl}:`));
    }
  }
  assert.deepEqual(await generate(), outputs);
});
test('committed artifacts match regeneration without rewriting them', async () => {
  await checkGenerated();
  const altered = await generate();
  altered.set('css/light.css', 'stale');
  await assert.rejects(checkGenerated(altered), /Stale artifact/);
  altered.delete('css/light.css');
  await assert.rejects(checkGenerated(altered), /inventory differs/);
});
