import { readFile } from 'node:fs/promises';
import { resolve } from '../scripts/validate-tokens.mjs';

export const read = async path => JSON.parse(await readFile(path, 'utf8'));
export const core = await read('tokens/core.json');
export const themeSources = await Promise.all(['light','dark'].map(t => read(`tokens/semantic/${t}.json`)));

export const luminance = color => color.components.map(c => c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)
  .reduce((sum, c, i) => sum + c * [0.2126, 0.7152, 0.0722][i], 0);

export const ratio = (combined, fg, bg) => {
  const [lo, hi] = [fg, bg].map(role => luminance(resolve(combined, `color.${role}`))).sort((a, b) => a - b);
  return (hi + 0.05) / (lo + 0.05);
};
