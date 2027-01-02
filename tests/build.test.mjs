import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generate, checkGenerated, starlightMap } from '../scripts/build-tokens.mjs';

test('Style Dictionary resolves exact CSS values and adapter references', async () => {
  const outputs = await generate();
  assert.match(outputs.get('css/light.css'), /--fl-color-bg-default: #f6f8fb;/);
  assert.match(outputs.get('css/dark.css'), /--fl-color-bg-default: #0f1115;/);
  assert.match(outputs.get('css/light.css'), /--fl-layout-gap: 16px;/);
  assert.match(outputs.get('css/light.css'), /--fl-motion-easing-default: cubic-bezier\(0\.25, 0\.1, 0\.25, 1\);/);
  assert.match(outputs.get('css/light.css'), /--fl-typography-font-family-code: ui-monospace, .*'Liberation Mono', 'Courier New', monospace;/);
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
  await assert.rejects(checkGenerated(altered), { code: 'STALE_ARTIFACT' });
  altered.delete('css/light.css');
  await assert.rejects(checkGenerated(altered), { code: 'GENERATED_INVENTORY' });
});
