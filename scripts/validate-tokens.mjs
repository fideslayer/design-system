import { readFile, readdir } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { TokenError, dtcgTypes, fail, readFailed, runCli, sourceFiles } from './errors.mjs';

export const themes = ['light', 'dark'];
export const alias = /^\{([^{}]+)\}$/;

// Prefixes a token error with its source file, so the reader finds the bad token.
const inFile = (file, check) => {
  try {
    return check();
  } catch (error) {
    if (error instanceof TokenError) error.message = `${file}: ${error.message}`;
    throw error;
  }
};

// Deliberately strict project subset of DTCG 2025.10, not a general DTCG validator.
export function flatten(node, prefix = '', result = new Map()) {
  if (!node || typeof node !== 'object' || Array.isArray(node)) fail('INVALID_GROUP', { path: prefix });
  if ('$value' in node) {
    if (!prefix) fail('ROOT_VALUE');
    if (!dtcgTypes.includes(node.$type)) fail('UNSUPPORTED_TYPE', { path: prefix, type: node.$type });
    const key = Object.keys(node).find(k => !['$value', '$type', '$description'].includes(k));
    if (key) fail('INVALID_PROPERTY', { path: prefix, key });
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
    if (!target) fail('UNRESOLVED_ALIAS', { name: ref[1] });
    if (target.$type !== token.$type) fail('ALIAS_TYPE_MISMATCH', { name });
    return resolve(tokens, ref[1], [...trail, name]);
  }
  const v = token.$value;
  if (token.$type === 'color') {
    if (!v || v.colorSpace !== 'srgb' || !Array.isArray(v.components) || v.components.length !== 3 ||
      !v.components.every(n => Number.isFinite(n) && n >= 0 && n <= 1) ||
      !Number.isFinite(v.alpha) || v.alpha < 0 || v.alpha > 1 ||
      Object.keys(v).some(k => !['colorSpace', 'components', 'alpha'].includes(k))) fail('INVALID_COLOR', { name });
  } else if (token.$type === "number") {
    if (!Number.isFinite(v)) fail('INVALID_NUMBER', { name });
  } else if (token.$type === "duration") {
    if (
      typeof v !== "string" ||
      !/^\d+(?:\.\d+)?(?:ms|s)$/.test(v)
    )
      fail('INVALID_DURATION', { name });
  } else if (token.$type === "cubicBezier") {
    if (!Array.isArray(v) || v.length !== 4 || !v.every(Number.isFinite))
      fail('INVALID_CUBIC_BEZIER', { name });
  } else if (token.$type === "fontFamily") {
    const names = Array.isArray(v) ? v : [v];
    if (!names.length || !names.every(n => typeof n === "string" && n.trim()))
      fail('INVALID_FONT_FAMILY', { name });
  } else if (token.$type === "shadow") {
    const shadows = Array.isArray(v) ? v : [v];
    for (const shadow of shadows) {
      if (!shadow || typeof shadow !== "object" || Array.isArray(shadow))
        fail('INVALID_SHADOW', { name });
      const { color, offsetX, offsetY, blur, spread } = shadow;
      if (
        !color || color.colorSpace !== "srgb" || !Array.isArray(color.components) ||
        color.components.length !== 3 || !color.components.every(n => Number.isFinite(n) && n >= 0 && n <= 1) ||
        !Number.isFinite(color.alpha) || color.alpha < 0 || color.alpha > 1 ||
        ![offsetX, offsetY, blur, spread].every(dimension =>
          dimension && Number.isFinite(dimension.value) && dimension.value >= 0 && ["px", "rem"].includes(dimension.unit),
        ) || Object.keys(shadow).some(k => !["color", "offsetX", "offsetY", "blur", "spread"].includes(k))
      ) fail('INVALID_SHADOW', { name });
    }
  } else if (name.startsWith('letter-spacing.')) {
    // Project extension: tracking scales with font size, so letter spacing uses em and may be negative.
    if (!v || !Number.isFinite(v.value) || v.unit !== 'em' ||
      Object.keys(v).some(k => !['value', 'unit'].includes(k))) fail('INVALID_LETTER_SPACING', { name });
  } else if (!v || !Number.isFinite(v.value) || v.value < 0 || !['px', 'rem'].includes(v.unit) ||
    Object.keys(v).some(k => !['value', 'unit'].includes(k))) fail('INVALID_DIMENSION', { name });
  return v;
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
    if (roles.get(role)?.$type !== 'color') fail('MISSING_PALETTE_ROLE', { role });
  }
}

export async function validateSources() {
  const read = async file => {
    const text = await readFile(file, 'utf8').catch(readFailed(file));
    try {
      return JSON.parse(text);
    } catch (cause) {
      throw new TokenError('INVALID_JSON', { file }, { cause });
    }
  };
  const listed = await readdir('tokens', { recursive: true, withFileTypes: true }).catch(readFailed('tokens'));
  const inventory = listed
    .filter(entry => entry.isFile()).map(entry => `${entry.parentPath}/${entry.name}`.replaceAll('\\', '/').replace(/^.*tokens\//, '')).sort();
  const extra = inventory.filter(file => !sourceFiles.includes(file));
  const missing = sourceFiles.filter(file => !inventory.includes(file));
  if (extra.length || missing.length) fail('UNEXPECTED_SOURCES', { extra, missing });
  const core = await read('tokens/core.json');
  inFile('tokens/core.json', () => validateTheme(core, {}));
  let first;
  for (const theme of themes) {
    const file = `tokens/semantic/${theme}.json`;
    const semantic = await read(file);
    const { roles } = inFile(file, () => validateTheme(core, semantic));
    inFile(file, () => validatePaletteRoles(roles));
    const types = new Map([...roles].map(([name, token]) => [name, token.$type]));
    if (!first) {
      first = types;
      continue;
    }
    const differing = [...new Set([...first.keys(), ...types.keys()])].filter(name => first.get(name) !== types.get(name)).sort();
    if (differing.length) fail('THEME_SIGNATURE_MISMATCH', { theme, reference: themes[0], names: differing });
  }
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await runCli(async () => {
    await validateSources();
    console.log('Validated DTCG project subset, theme parity, types and recursive aliases.');
  });
}
