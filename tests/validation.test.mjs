import { test } from 'node:test';
import assert from 'node:assert/strict';
import { flatten, resolve, validateTheme, validateSources } from '../scripts/validate-tokens.mjs';
import { core, themeSources } from './helpers.mjs';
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
  assert.throws(() => validateTheme(core, { a: token('{missing}') }), /Unresolved/);
  assert.throws(() => validateTheme(core, { a: token('{b}'), b: token('{a}') }), /Circular/);
  assert.throws(() => validateTheme(core, { a: token('{space.4}') }), /type mismatch/);
  assert.throws(() => validateTheme(core, { a: token('#fff') }), /must be an alias/);
  assert.throws(() => validateTheme({ a: token('#fff') }, {}), /Invalid sRGB/);
  assert.throws(() => validateTheme({ a: token('4px', 'dimension') }, {}), /Invalid dimension/);
  assert.throws(() => validateTheme({ a: token({ value: -1, unit: 'em' }, 'dimension') }, {}), /Invalid dimension/);
  assert.throws(() => validateTheme({ 'letter-spacing': { a: token({ value: -1, unit: 'px' }, 'dimension') } }, {}), /Invalid letter spacing/);
  assert.throws(() => validateTheme({ a: token([0, 1, 1], 'cubicBezier') }, {}), /Invalid cubic bezier/);
  assert.throws(() => validateTheme({ a: token([], 'fontFamily') }, {}), /Invalid font family/);
  assert.throws(() => validateTheme({ a: token(['Inter', ''], 'fontFamily') }, {}), /Invalid font family/);
  assert.throws(() => flatten({ 'bad.name': token('{x}') }), /Invalid token name/);
  assert.throws(() => validateTheme(core, { space: { 4: token('{space.1}', 'dimension') } }), /Duplicate/);
  assert.throws(() => validateTheme(core, { 'a-b': token('{color.neutral.0}'), a: { b: token('{color.neutral.0}') } }), /collision/);
});
