import { readFile, readdir } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { runCli } from './errors.mjs';

export const themes = ['light', 'dark'];
export const alias = /^\{([^{}]+)\}$/;
const fail = (message) => { throw new Error(message); };

// Deliberately strict project subset of DTCG 2025.10, not a general DTCG validator.
export function flatten(node, prefix = '', result = new Map()) {
  if (!node || typeof node !== 'object' || Array.isArray(node)) fail(`Invalid group: ${prefix}`);
  if ('$value' in node) {
    if (
      !prefix ||
      !["color", "dimension", "number", "duration", "cubicBezier", "shadow", "fontFamily"].includes(node.$type)
    )
      fail(`Unsupported or missing type: ${prefix}`);
    if (Object.keys(node).some(k => !['$value', '$type', '$description'].includes(k))) fail(`Invalid token property: ${prefix}`);
    result.set(prefix, node);
  } else {
    for (const [key, value] of Object.entries(node)) {
      if (key === '$description') continue;
      if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(key)) fail(`Invalid token name: ${key}`);
      flatten(value, prefix ? `${prefix}.${key}` : key, result);
    }
  }
  return result;
}

export function resolve(tokens, name, trail = []) {
  if (trail.includes(name)) fail(`Circular alias: ${[...trail, name].join(' -> ')}`);
  const token = tokens.get(name);
  if (!token) fail(`Unresolved alias: ${name}`);
  const ref = typeof token.$value === 'string' && token.$value.match(alias);
  if (ref) {
    const target = tokens.get(ref[1]);
    if (!target) fail(`Unresolved alias: ${ref[1]}`);
    if (target.$type !== token.$type) fail(`Alias type mismatch: ${name}`);
    return resolve(tokens, ref[1], [...trail, name]);
  }
  const v = token.$value;
  if (token.$type === 'color') {
    if (!v || v.colorSpace !== 'srgb' || !Array.isArray(v.components) || v.components.length !== 3 ||
      !v.components.every(n => Number.isFinite(n) && n >= 0 && n <= 1) ||
      !Number.isFinite(v.alpha) || v.alpha < 0 || v.alpha > 1 ||
      Object.keys(v).some(k => !['colorSpace', 'components', 'alpha'].includes(k))) fail(`Invalid sRGB color: ${name}`);
  } else if (token.$type === "number") {
    if (!Number.isFinite(v)) fail(`Invalid number: ${name}`);
  } else if (token.$type === "duration") {
    if (
      typeof v !== "string" ||
      !/^\d+(?:\.\d+)?(?:ms|s)$/.test(v)
    )
      fail(`Invalid duration: ${name}`);
  } else if (token.$type === "cubicBezier") {
    if (!Array.isArray(v) || v.length !== 4 || !v.every(Number.isFinite))
      fail(`Invalid cubic bezier: ${name}`);
  } else if (token.$type === "fontFamily") {
    const names = Array.isArray(v) ? v : [v];
    if (!names.length || !names.every(n => typeof n === "string" && n.trim()))
      fail(`Invalid font family: ${name}`);
  } else if (token.$type === "shadow") {
    const shadows = Array.isArray(v) ? v : [v];
    for (const shadow of shadows) {
      if (!shadow || typeof shadow !== "object" || Array.isArray(shadow))
        fail(`Invalid shadow: ${name}`);
      const { color, offsetX, offsetY, blur, spread } = shadow;
      if (
        !color || color.colorSpace !== "srgb" || !Array.isArray(color.components) ||
        color.components.length !== 3 || !color.components.every(n => Number.isFinite(n) && n >= 0 && n <= 1) ||
        !Number.isFinite(color.alpha) || color.alpha < 0 || color.alpha > 1 ||
        ![offsetX, offsetY, blur, spread].every(dimension =>
          dimension && Number.isFinite(dimension.value) && dimension.value >= 0 && ["px", "rem"].includes(dimension.unit),
        ) || Object.keys(shadow).some(k => !["color", "offsetX", "offsetY", "blur", "spread"].includes(k))
      ) fail(`Invalid shadow: ${name}`);
    }
  } else if (name.startsWith('letter-spacing.')) {
    // Project extension: tracking scales with font size, so letter spacing uses em and may be negative.
    if (!v || !Number.isFinite(v.value) || v.unit !== 'em' ||
      Object.keys(v).some(k => !['value', 'unit'].includes(k))) fail(`Invalid letter spacing: ${name}`);
  } else if (!v || !Number.isFinite(v.value) || v.value < 0 || !['px', 'rem'].includes(v.unit) ||
    Object.keys(v).some(k => !['value', 'unit'].includes(k))) fail(`Invalid dimension: ${name}`);
  return v;
}

export function validateTheme(core, semantic) {
  const primitives = flatten(core), roles = flatten(semantic);
  for (const [name, token] of roles) {
    if (primitives.has(name)) fail(`Duplicate token: ${name}`);
    if (!alias.test(token.$value)) fail(`Semantic token must be an alias: ${name}`);
  }
  const combined = new Map([...primitives, ...roles]);
  const cssNames = new Set();
  for (const name of combined.keys()) {
    const cssName = name.replaceAll('.', '-');
    if (cssNames.has(cssName)) fail(`CSS name collision: ${name}`);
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
    if (roles.get(role)?.$type !== 'color') fail(`Missing color palette role: ${role}`);
  }
}

export async function validateSources() {
  const read = async file => JSON.parse(await readFile(file, 'utf8'));
  const inventory = (await readdir('tokens', { recursive: true, withFileTypes: true }))
    .filter(entry => entry.isFile()).map(entry => `${entry.parentPath}/${entry.name}`.replaceAll('\\', '/').replace(/^.*tokens\//, '')).sort();
  if (JSON.stringify(inventory) !== JSON.stringify(['core.json', 'semantic/dark.json', 'semantic/light.json'])) fail('Unexpected token source inventory');
  const core = await read('tokens/core.json');
  let signature;
  for (const theme of themes) {
    const { roles } = validateTheme(core, await read(`tokens/semantic/${theme}.json`));
    validatePaletteRoles(roles);
    const current = JSON.stringify([...roles].map(([k,v]) => [k,v.$type]).sort());
    if (signature && signature !== current) fail('Theme token names/types differ');
    signature = current;
  }
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await runCli(async () => {
    await validateSources();
    console.log('Validated DTCG project subset, theme parity, types and recursive aliases.');
  });
}
