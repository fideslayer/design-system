import { test } from 'node:test';
import assert from 'node:assert/strict';
import { flatten, resolve, validateTheme, validateSources, validatePaletteRoles, paletteRoles } from '../scripts/validate-tokens.mjs';
import { fail } from '../scripts/errors.mjs';
import { core, themeSources } from './helpers.mjs';
import { cp, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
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
test('value errors carry the received value and the expected form', () => {
  assert.throws(() => validateTheme({ a: token('4px', 'dimension') }, {}),
    ({ message }) => message.includes('"4px"') && message.includes('unit px or rem'));
});
test('remaining error codes and unknown codes are reported', () => {
  assert.throws(() => flatten({ a: 1 }), { code: 'INVALID_GROUP' });
  assert.throws(() => flatten({ a: token('x', 'nope') }), { code: 'UNSUPPORTED_TYPE' });
  assert.throws(() => flatten(token('x', 'number')), { code: 'ROOT_TOKEN' });
  assert.throws(() => flatten({ a: { ...token('#fff'), extra: 1 } }), { code: 'INVALID_PROPERTY' });
  assert.throws(() => validateTheme({ a: token('1', 'number') }, {}), { code: 'INVALID_NUMBER' });
  assert.throws(() => validateTheme({ a: token('fast', 'duration') }, {}), { code: 'INVALID_DURATION' });
  assert.throws(() => validateTheme({ a: token({}, 'shadow') }, {}), { code: 'INVALID_SHADOW' });
  assert.throws(() => fail('NO_SUCH_CODE'), { code: 'UNKNOWN_CODE', message: /NO_SUCH_CODE/ });
});
test('a source error names its own file and keeps the cause', async () => {
  const cwd = process.cwd(), dir = await mkdtemp(join(tmpdir(), 'tokens-'));
  await cp('tokens', join(dir, 'tokens'), { recursive: true });
  process.chdir(dir);
  try {
    for (const [file, code, zz] of [
      ['tokens/core.json', 'INVALID_NUMBER', token('x', 'number')],
      ['tokens/semantic/dark.json', 'UNRESOLVED_ALIAS', token('{missing}')],
    ]) {
      const original = await readFile(file, 'utf8');
      await writeFile(file, JSON.stringify({ ...JSON.parse(original), zz }));
      await assert.rejects(validateSources(), error =>
        error.code === code && error.details.sourceFile === file && error.cause.code === code);
      await writeFile(file, original);
    }
    const file = 'tokens/semantic/dark.json';
    const dark = JSON.parse(await readFile(file, 'utf8'));
    await writeFile(file, JSON.stringify({ ...dark, zz: token('{color.neutral.0}') }));
    await assert.rejects(validateSources(), { code: 'THEME_SIGNATURE_MISMATCH', message: /In "dark" only: zz \(color\)/ });
  } finally {
    process.chdir(cwd);
    await rm(dir, { recursive: true });
  }
});
test('a palette role with a wrong type carries that type', () => {
  assert.throws(() => validatePaletteRoles(new Map([[paletteRoles[0], { $type: 'number' }]])),
    error => error.code === 'MISSING_PALETTE_ROLE' && error.details.type === 'number');
});
