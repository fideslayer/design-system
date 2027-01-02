import { readFile, readdir } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { fail, inFile, parseJson } from './errors.mjs';
import { checkValue, propertyKeys, sourceFiles, tokenTypes } from './token-values.mjs';

export const themes = ['light', 'dark'];
export const alias = /^\{([^{}]+)\}$/;

// Deliberately strict project subset of DTCG 2025.10, not a general DTCG validator.
export function flatten(node, prefix = '', result = new Map()) {
  if (!node || typeof node !== 'object' || Array.isArray(node)) fail('INVALID_GROUP', { path: prefix });
  if ('$value' in node) {
    if (!prefix) fail('ROOT_TOKEN');
    if (!tokenTypes.includes(node.$type)) fail('UNSUPPORTED_TYPE', { path: prefix, type: node.$type, allowed: tokenTypes });
    const key = Object.keys(node).find(k => !propertyKeys.includes(k));
    if (key) fail('INVALID_PROPERTY', { path: prefix, key, allowed: propertyKeys });
    result.set(prefix, node);
  } else {
    for (const [key, value] of Object.entries(node)) {
      if (key === '$description') continue;
      if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(key)) fail('INVALID_NAME', { name: key });
      flatten(value, prefix ? `${prefix}.${key}` : key, result);
    }
  }
  return result;
}

export function resolve(tokens, name, trail = []) {
  if (trail.includes(name)) fail('CIRCULAR_ALIAS', { chain: [...trail, name].join(' -> ') });
  const token = tokens.get(name);
  if (!token) fail('UNRESOLVED_ALIAS', { name });
  const ref = typeof token.$value === 'string' && token.$value.match(alias);
  if (ref) {
    const target = tokens.get(ref[1]);
    if (!target) fail('UNRESOLVED_ALIAS', { name: ref[1], from: name });
    if (target.$type !== token.$type) fail('ALIAS_TYPE_MISMATCH', { name, type: token.$type, target: ref[1], targetType: target.$type });
    return resolve(tokens, ref[1], [...trail, name]);
  }
  checkValue(name, token);
  return token.$value;
}

export function validateTheme(core, semantic) {
  const primitives = flatten(core), roles = flatten(semantic);
  for (const [name, token] of roles) {
    if (primitives.has(name)) fail('DUPLICATE_TOKEN', { name });
    if (!alias.test(token.$value)) fail('SEMANTIC_NOT_ALIAS', { name });
  }
  const combined = new Map([...primitives, ...roles]);
  const cssNames = new Set();
  for (const name of combined.keys()) {
    const cssName = name.replaceAll('.', '-');
    if (cssNames.has(cssName)) fail('CSS_NAME_COLLISION', { name });
    cssNames.add(cssName);
    resolve(combined, name);
  }
  return { combined, roles };
}

// Required public palette contract: parity alone cannot detect removal from both themes.
export const paletteRoles = [
  'bg.default', 'bg.subtle', 'bg.inset', 'text.default', 'text.muted',
  'bg.control', 'bg.hover', 'bg.active', 'text.muted-dim',
  'border.default', 'border.strong', 'text.on-primary',
  'action.primary.default', 'action.primary.hover', 'link.default',
  'status.neutral.text', 'status.running.bg',
  'status.initializing.bg', 'status.initializing.text',
  ...['success', 'warning'].flatMap(status => ['bg', 'text', 'border'].map(role => `status.${status}.${role}`)),
  ...['bg', 'panel', 'text', 'text-soft', 'border', 'border-strong'].map(role => `status.danger.${role}`),
].map(role => `color.${role}`);
export function validatePaletteRoles(roles) {
  for (const role of paletteRoles) {
    const type = roles.get(role)?.$type;
    if (type !== 'color') fail('MISSING_PALETTE_ROLE', { role, type });
  }
}

export async function validateSources() {
  const read = async file => parseJson(file, await readFile(file, 'utf8'));
  const inventory = (await readdir('tokens', { recursive: true, withFileTypes: true }))
    .filter(entry => entry.isFile()).map(entry => `${entry.parentPath}/${entry.name}`.replaceAll('\\', '/').replace(/^.*tokens\//, '')).sort();
  if (JSON.stringify(inventory) !== JSON.stringify(sourceFiles)) fail('UNEXPECTED_SOURCES', { found: inventory, allowed: sourceFiles });
  const core = await read('tokens/core.json');
  inFile('tokens/core.json', () => validateTheme(core, {}));
  let light;
  for (const theme of themes) {
    const file = `tokens/semantic/${theme}.json`, semantic = await read(file);
    const { roles } = inFile(file, () => validateTheme(core, semantic));
    inFile(file, () => validatePaletteRoles(roles));
    const current = [...roles].map(([k, v]) => `${k} (${v.$type})`);
    light ??= current;
    const missing = light.filter(t => !current.includes(t)), extra = current.filter(t => !light.includes(t));
    inFile(file, () => { if (missing.length || extra.length) fail('THEME_SIGNATURE_MISMATCH', { theme, missing, extra }); });
  }
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await validateSources();
  console.log('Validated DTCG project subset, theme parity, types and recursive aliases.');
}
