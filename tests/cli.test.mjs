import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

// Runs each entry in a temp project with a broken tokens/ tree, so the failure path is real.
for (const script of ['scripts/validate-tokens.mjs', 'scripts/build-tokens.mjs']) {
  test(`${script} prints a message without a stack trace and exits 1`, async () => {
    const root = await mkdtemp(join(tmpdir(), 'tokens-cli-'));
    try {
      await mkdir(join(root, 'tokens'));
      await writeFile(join(root, 'tokens', 'core.json'), '{ "bad": ');
      const result = spawnSync(process.execPath, [resolve(script)], { cwd: root, encoding: 'utf8' });
      assert.equal(result.status, 1);
      assert.equal(result.stdout, '');
      assert.notEqual(result.stderr, '');
      assert.match(result.stderr, /^UNEXPECTED_SOURCES: /);
      assert.doesNotMatch(result.stderr, /^\s+at /m);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });
}
