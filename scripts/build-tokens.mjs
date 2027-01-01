import { readFile, readdir, mkdir, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { validateSources } from './validate-tokens.mjs';
import { coreFile, failedWith, fail, readFailed, runCli, semanticFile, themes } from './errors.mjs';

// Swiss choice: flat paper, separated by rules not fills, so inline-code, gray-6/7
// and accent-low deliberately equal paper (same as bg).
export const starlightMap = {
  'bg': 'color-paper',
  'bg-nav': 'color-paper',
  'bg-sidebar': 'color-paper',
  'bg-inline-code': 'color-paper',
  'text': 'color-ink',
  'text-accent': 'color-ink',
  'white': 'color-ink',
  'black': 'color-paper',
  'gray-1': 'color-ink',
  'gray-2': 'color-ink',
  'gray-3': 'color-muted',
  'gray-4': 'color-muted',
  'gray-5': 'color-rule',
  'gray-6': 'color-paper',
  'gray-7': 'color-paper',
  'hairline': 'color-rule',
  'hairline-light': 'color-rule',
  'hairline-shade': 'color-ink',
  'accent': 'color-ink',
  'accent-low': 'color-paper',
  'accent-high': 'color-ink',
};
const header = '/* Generated from tokens/ by Style Dictionary. Do not edit. */\n';
function registerFormat(StyleDictionary) {
  StyleDictionary.registerFormat({
    name: 'fideslayer/css',
    format: ({ dictionary, options }) => {
      const tokens = dictionary.allTokens.filter(t => t.filePath.includes('semantic/'));
      const names = new Set(tokens.map(t => t.name));
      const lines = options.adapter
        ? Object.entries(starlightMap).sort().map(([key, value]) => {
          if (!names.has(value)) fail('MISSING_ADAPTER_TOKEN', { token: value });
          return `  --sl-color-${key}: var(--fl-${value});`;
        })
        : tokens.sort((a,b) => a.name < b.name ? -1 : a.name > b.name ? 1 : 0)
          .map(t => `  --fl-${t.name}: ${t.$value};`);
      return `${header}${options.selector} {\n${lines.join('\n')}\n}\n`;
    }
  });
}

export async function generate() {
  await validateSources();
  // Loaded here, not at module top, so a missing dependency prints a coded error.
  const { default: StyleDictionary } = await import('style-dictionary').catch(failedWith('STYLE_DICTIONARY_FAILED'));
  registerFormat(StyleDictionary);
  const outputs = new Map();
  for (const theme of themes) {
    const selector = theme === 'light' ? ':root,\n:root[data-theme="light"]' : ':root[data-theme="dark"]';
    const sd = new StyleDictionary({
      usesDtcg: true,
      source: [coreFile, semanticFile(theme)].map(file => `tokens/${file}`),
      log: { verbosity: 'silent', errors: { brokenReferences: 'throw' } },
      platforms: { css: { transformGroup: 'css', files: [
        { destination: `css/${theme}.css`, format: 'fideslayer/css', options: { selector } },
        { destination: `starlight/${theme}.css`, format: 'fideslayer/css', options: { selector, adapter: true } },
      ] } },
    });
    for (const file of await sd.formatPlatform('css').catch(failedWith('STYLE_DICTIONARY_FAILED'))) {
      outputs.set(file.destination, file.output);
    }
  }
  outputs.set('css/themes.css', `${header}@import './light.css';\n@import './dark.css';\n`);
  outputs.set('starlight/themes.css', `${header}@import '../css/themes.css';\n@import './light.css';\n@import './dark.css';\n`);
  return outputs;
}
async function files(dir, prefix = '') {
  const result = [];
  for (const entry of await readdir(dir, { withFileTypes: true }).catch(readFailed(dir))) {
    const name = prefix + entry.name;
    result.push(...(entry.isDirectory() ? await files(`${dir}/${entry.name}`, `${name}/`) : [name]));
  }
  return result.sort();
}
export async function checkGenerated(outputs) {
  outputs ??= await generate();
  const actual = await files('build');
  const expected = [...outputs.keys()].sort();
  if (JSON.stringify(actual) !== JSON.stringify(expected)) {
    fail('GENERATED_INVENTORY', { extra: actual.filter(file => !expected.includes(file)), missing: expected.filter(file => !actual.includes(file)) });
  }
  for (const [file, content] of outputs) {
    if (await readFile(`build/${file}`, 'utf8').catch(readFailed(`build/${file}`)) !== content) fail('STALE_ARTIFACT', { file });
  }
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await runCli(async () => {
    const outputs = await generate();
    if (process.argv.includes('--check')) await checkGenerated(outputs);
    else for (const [file, content] of outputs) {
      const directory = `build/${file.split('/')[0]}`;
      await mkdir(directory, { recursive: true }).catch(failedWith('WRITE_FAILED', { file: directory }));
      await writeFile(`build/${file}`, content).catch(failedWith('WRITE_FAILED', { file: `build/${file}` }));
    }
    console.log(process.argv.includes('--check') ? 'Generated artifacts are current.' : 'Built six deterministic CSS artifacts.');
  });
}
