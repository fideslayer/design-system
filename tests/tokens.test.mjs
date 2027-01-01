import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile, mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import fsPromises from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { syncBuiltinESMExports } from 'node:module';
import { flatten, resolve, validateTheme, validateSources, validatePaletteRoles } from '../scripts/validate-tokens.mjs';
import { TokenError } from '../scripts/errors.mjs';
import { generate, checkGenerated, starlightMap } from '../scripts/build-tokens.mjs';
const read = async path => JSON.parse(await readFile(path, 'utf8'));
const core = await read('tokens/core.json');
const themeSources = await Promise.all(['light','dark'].map(t => read(`tokens/semantic/${t}.json`)));
const token = ($value, $type = 'color') => ({ $type, $value });

test('source validates and aliases resolve recursively in both themes', async () => {
  await validateSources();
  for (const source of themeSources) {
    const { combined } = validateTheme(core, source);
    assert.deepEqual(resolve(combined, 'color.focus.ring'), resolve(combined, 'color.accent.default'));
    assert.deepEqual(resolve(combined, 'layout.gap'), { value: 16, unit: 'px' });
    assert.equal(resolve(combined, 'typography.font-size.body-sm').unit, 'px');
    assert.equal(resolve(combined, 'typography.font-weight.semibold'), 600);
    assert.deepEqual(resolve(combined, 'typography.letter-spacing.tightest'), { value: -0.05, unit: 'em' });
    assert.deepEqual(resolve(combined, 'layout.radius.none'), { value: 0, unit: 'px' });
    assert.equal(resolve(combined, 'typography.font-family.body')[0], 'Inter');
    assert.equal(resolve(combined, 'typography.font-family.code').at(-1), 'monospace');
    assert.equal(resolve(combined, 'motion.duration.fast'), '160ms');
    assert.equal(resolve(combined, 'motion.duration.long'), '800ms');
    assert.deepEqual(resolve(combined, 'motion.easing.default'), [0.25, 0.1, 0.25, 1]);
    assert.equal(resolve(combined, 'elevation.dropdown').blur.value, 2.5);
    assert.deepEqual(resolve(combined, 'stroke.width.default'), {
      value: 1,
      unit: 'px',
    });
  }
});
test('invalid aliases, cycles, types, literals and collisions fail', () => {
  assert.throws(() => validateTheme(core, { a: token('{missing}') }), { code: 'UNRESOLVED_ALIAS' });
  assert.throws(() => validateTheme(core, { a: token('{b}'), b: token('{a}') }), { code: 'CIRCULAR_ALIAS' });
  assert.throws(() => validateTheme(core, { a: token('{space.4}') }), { code: 'ALIAS_TYPE_MISMATCH' });
  assert.throws(() => validateTheme(core, { a: token('#fff') }), { code: 'SEMANTIC_NOT_ALIAS' });
  assert.throws(() => validateTheme({ a: token('#fff') }, {}), { code: 'INVALID_COLOR' });
  assert.throws(() => validateTheme({ a: token('4px', 'dimension') }, {}), { code: 'INVALID_DIMENSION' });
  assert.throws(() => validateTheme({ a: token({ value: -1, unit: 'em' }, 'dimension') }, {}), { code: 'INVALID_DIMENSION' });
  assert.throws(() => validateTheme({ 'letter-spacing': { a: token({ value: -1, unit: 'px' }, 'dimension') } }, {}), { code: 'INVALID_LETTER_SPACING' });
  assert.throws(() => validateTheme({ a: token([0, 1, 1], 'cubicBezier') }, {}), { code: 'INVALID_CUBIC_BEZIER' });
  assert.throws(() => validateTheme({ a: token([], 'fontFamily') }, {}), { code: 'INVALID_FONT_FAMILY' });
  assert.throws(() => validateTheme({ a: token(['Inter', ''], 'fontFamily') }, {}), { code: 'INVALID_FONT_FAMILY' });
  assert.throws(() => flatten({ 'bad.name': token('{x}') }), { code: 'INVALID_NAME' });
  assert.throws(() => validateTheme(core, { space: { 4: token('{space.1}', 'dimension') } }), { code: 'DUPLICATE_TOKEN' });
  assert.throws(() => validateTheme(core, { 'a-b': token('{color.neutral.0}'), a: { b: token('{color.neutral.0}') } }), { code: 'CSS_NAME_COLLISION' });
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
const ratio = (combined, fg, bg) => {
  const [lo, hi] = [fg, bg].map(role => luminance(resolve(combined, `color.${role}`))).sort((a, b) => a - b);
  return (hi + 0.05) / (lo + 0.05);
};
test('Swiss ink, muted, go, nogo, amber and running text meet 4.5:1 on paper in both themes', () => {
  for (const source of themeSources) {
    const { combined } = validateTheme(core, source);
    for (const fg of ['ink', 'muted', 'go', 'nogo', 'amber', 'running']) {
      assert.ok(ratio(combined, fg, 'paper') >= 4.5, `${fg} on paper`);
    }
    assert.ok(ratio(combined, 'paper', 'ink') >= 4.5, 'paper on ink (adapter white/black)');
  }
});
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

test('TokenError carries its code and a message that names the cause', () => {
  assert.throws(() => flatten({ 'bad.name': token('{x}') }), error => {
    assert.ok(error instanceof TokenError);
    assert.equal(error.name, 'TokenError');
    assert.equal(error.code, 'INVALID_NAME');
    assert.match(error.message, /"bad\.name"/);
    return true;
  });
  assert.equal(new TokenError('NOT_A_CODE').message, 'Unknown error code "NOT_A_CODE".');
});

test('a root-level $value names the real cause, not an empty $type', () => {
  assert.throws(() => flatten(token('#fff')), { code: 'ROOT_VALUE' });
});

test('source inventory with 100 extra files rejects after one readdir and no file reads', async () => {
  const outside = { readdir: 0, readFile: 0 };
  const realReaddir = fsPromises.readdir, realReadFile = fsPromises.readFile;
  fsPromises.readdir = (...args) => { outside.readdir += 1; return realReaddir(...args); };
  fsPromises.readFile = (...args) => { outside.readFile += 1; return realReadFile(...args); };
  syncBuiltinESMExports();
  const root = await mkdtemp(join(tmpdir(), 'tokens-inventory-'));
  const originalCwd = process.cwd();
  try {
    await mkdir(join(root, 'tokens'));
    for (let i = 0; i < 100; i++) await writeFile(join(root, 'tokens', `extra-${i}.json`), '{}');
    process.chdir(root);
    await assert.rejects(validateSources(), error => {
      assert.equal(error.code, 'UNEXPECTED_SOURCES');
      assert.equal(error.message.match(/extra-\d+\.json/g).length, 5);
      assert.match(error.message, /and 95 more/);
      return true;
    });
    assert.deepEqual(outside, { readdir: 1, readFile: 0 });
  } finally {
    process.chdir(originalCwd);
    fsPromises.readdir = realReaddir;
    fsPromises.readFile = realReadFile;
    syncBuiltinESMExports();
    await rm(root, { recursive: true, force: true });
  }
});

test('invalid JSON names the token file and keeps the parser error as cause', async () => {
  const root = await mkdtemp(join(tmpdir(), 'tokens-json-'));
  const originalCwd = process.cwd();
  try {
    await mkdir(join(root, 'tokens', 'semantic'), { recursive: true });
    await writeFile(join(root, 'tokens', 'core.json'), '{');
    await writeFile(join(root, 'tokens', 'semantic', 'light.json'), '{}');
    await writeFile(join(root, 'tokens', 'semantic', 'dark.json'), '{}');
    process.chdir(root);
    await assert.rejects(validateSources(), error => {
      assert.equal(error.code, 'INVALID_JSON');
      assert.match(error.message, /tokens\/core\.json/);
      assert.ok(error.cause instanceof SyntaxError);
      return true;
    });
  } finally {
    process.chdir(originalCwd);
    await rm(root, { recursive: true, force: true });
  }
});
