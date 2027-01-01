import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

// Runs each entry in a temp project with a broken core file, so the failure path is real.
for (const script of ['scripts/validate-tokens.mjs', 'scripts/build-tokens.mjs']) {
  test(`${script} prints one JSON error line without a stack trace and exits 1`, async () => {
    const root = await mkdtemp(join(tmpdir(), 'tokens-cli-'));
    try {
      await mkdir(join(root, 'tokens', 'semantic'), { recursive: true });
      await writeFile(join(root, 'tokens', 'core.json'), '{ "bad": ');
      await writeFile(join(root, 'tokens', 'semantic', 'light.json'), '{}');
      await writeFile(join(root, 'tokens', 'semantic', 'dark.json'), '{}');
      const result = spawnSync(process.execPath, [resolve(script)], { cwd: root, encoding: 'utf8' });
      assert.equal(result.status, 1);
      assert.equal(result.stdout, '');
      const line = JSON.parse(result.stderr);
      assert.deepEqual([line.level, line.code], ['error', 'INVALID_JSON']);
      assert.match(line.message, /tokens\/core\.json/);
      assert.ok(line.cause);
      assert.doesNotMatch(result.stderr, /^\s+at /m);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });
}

test('runCli gives an unexpected error the UNEXPECTED_ERROR code and a stack under --debug', () => {
  const script = `import { runCli } from ${JSON.stringify(new URL('../scripts/errors.mjs', import.meta.url).href)};
    await runCli(() => { throw new Error('boom'); });`;
  const result = spawnSync(process.execPath, ['--input-type=module', '-e', script, '--', '--debug'], { encoding: 'utf8' });
  assert.equal(result.status, 1);
  const line = JSON.parse(result.stderr);
  assert.equal(line.code, 'UNEXPECTED_ERROR');
  assert.match(line.stack, /boom/);
});
