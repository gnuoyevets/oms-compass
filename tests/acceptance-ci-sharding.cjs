#!/usr/bin/env node
/* Acceptance checks for parallel CI & auto-discovered acceptance test sharding.
   Zero external dependencies. Run: node tests/acceptance-ci-sharding.cjs */
'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const ROOT = path.resolve(__dirname, '..');
const RUNNER = path.join(ROOT, 'tests', 'run-acceptance-shard.cjs');
const WORKFLOW = path.join(ROOT, '.github', 'workflows', 'tests.yml');

let passed = 0;
let failed = 0;
const tests = [];
const test = (name, fn) => tests.push([name, fn]);

function runShard(args, cwd = ROOT) {
  return spawnSync(process.execPath, [RUNNER, ...args], { cwd, encoding: 'utf8' });
}

test('1. General case: round-robin sharding partitions any N (1..30) files across S (1..6) shards with zero duplicates or drops and <=1 size delta', () => {
  assert.ok(fs.existsSync(RUNNER), 'missing tests/run-acceptance-shard.cjs');
  const { shardFiles } = require(RUNNER);
  assert.equal(typeof shardFiles, 'function', 'runner must export shardFiles(files, shardIndex, shardTotal)');
  for (let n = 1; n <= 30; n++) {
    const files = Array.from({ length: n }, (_, i) => `acceptance-t${String(i).padStart(2, '0')}.cjs`);
    const snapshot = files.slice();
    for (let s = 1; s <= 6; s++) {
      const seen = [];
      const sizes = [];
      for (let idx = 1; idx <= s; idx++) {
        const part = shardFiles(files, idx, s);
        sizes.push(part.length);
        seen.push(...part);
      }
      assert.deepEqual(files, snapshot, 'shardFiles must not mutate input array');
      assert.equal(seen.length, n, `N=${n}, S=${s}: total assigned count`);
      assert.equal(new Set(seen).size, n, `N=${n}, S=${s}: no duplicate assignments`);
      assert.deepEqual(seen.slice().sort(), files, `N=${n}, S=${s}: exact union`);
      assert.ok(Math.max(...sizes) - Math.min(...sizes) <= 1, `N=${n}, S=${s}: balanced shard sizes (${sizes.join(',')})`);
    }
  }
});

test('2. Auto-discovery lists every tests/acceptance-*.cjs file in sorted order across shards and picks up newly added files automatically', () => {
  assert.ok(fs.existsSync(RUNNER), 'missing tests/run-acceptance-shard.cjs');
  const expected = fs.readdirSync(path.join(ROOT, 'tests'))
    .filter(f => /^acceptance-.*\.cjs$/.test(f))
    .sort();
  assert.ok(expected.length >= 10, `expected >=10 acceptance files, found ${expected.length}`);
  const r1 = runShard(['--list', '1/2']);
  const r2 = runShard(['--list', '2/2']);
  assert.equal(r1.status, 0, `shard 1/2 --list failed: ${r1.stderr}`);
  assert.equal(r2.status, 0, `shard 2/2 --list failed: ${r2.stderr}`);
  const l1 = r1.stdout.trim().split('\n').filter(Boolean);
  const l2 = r2.stdout.trim().split('\n').filter(Boolean);
  assert.deepEqual([...l1, ...l2].sort(), expected.map(f => path.join('tests', f)), 'shards 1/2 + 2/2 cover every acceptance file');

  // Verify discovery inside a synthetic temp directory with a newly added acceptance file
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'compass-shard-'));
  try {
    fs.mkdirSync(path.join(tmp, 'tests'));
    for (const f of ['acceptance-a.cjs', 'acceptance-b.cjs', 'acceptance-zz-new.cjs', 'not-acceptance.cjs']) {
      fs.writeFileSync(path.join(tmp, 'tests', f), 'process.exit(0);\n');
    }
    const a = runShard(['--list', '--dir', path.join(tmp, 'tests'), '1/2'], tmp);
    const b = runShard(['--list', '--dir', path.join(tmp, 'tests'), '2/2'], tmp);
    assert.equal(a.status, 0, a.stderr);
    assert.equal(b.status, 0, b.stderr);
    const got = [...a.stdout.trim().split('\n'), ...b.stdout.trim().split('\n')].filter(Boolean).sort();
    assert.deepEqual(got, ['tests/acceptance-a.cjs', 'tests/acceptance-b.cjs', 'tests/acceptance-zz-new.cjs']);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('3. Execution reports failing test file with non-zero exit code and rejects invalid shard specs without running tests', () => {
  assert.ok(fs.existsSync(RUNNER), 'missing tests/run-acceptance-shard.cjs');
  for (const bad of ['0/2', '3/2', '1/0', 'abc', '']) {
    const r = runShard(bad ? [bad] : []);
    assert.notEqual(r.status, 0, `expected non-zero exit for invalid shard "${bad}"`);
  }
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'compass-shard-run-'));
  try {
    const tdir = path.join(tmp, 'tests');
    fs.mkdirSync(tdir);
    fs.writeFileSync(path.join(tdir, 'acceptance-01-ok.cjs'), 'console.log("ok-01");\n');
    fs.writeFileSync(path.join(tdir, 'acceptance-02-fail.cjs'), 'console.error("boom-02"); process.exit(1);\n');
    const okRun = runShard(['--dir', tdir, '1/2'], tmp);
    assert.equal(okRun.status, 0, `passing shard failed: ${okRun.stderr}`);
    assert.match(okRun.stdout, /acceptance-01-ok\.cjs/);
    const failRun = runShard(['--dir', tdir, '2/2'], tmp);
    assert.notEqual(failRun.status, 0, 'failing shard must exit non-zero');
    assert.match(failRun.stdout + failRun.stderr, /acceptance-02-fail\.cjs/);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('4. Workflow .github/workflows/tests.yml runs preflight, browser-core, and sharded acceptance jobs in parallel under a tests gate with PR concurrency cancellation', () => {
  const yml = fs.readFileSync(WORKFLOW, 'utf8');
  assert.match(yml, /^concurrency:/m, 'missing concurrency group');
  assert.match(yml, /cancel-in-progress:\s*\$\{\{\s*github\.event_name\s*==\s*'pull_request'\s*\}\}/, 'concurrency must cancel only on pull_request');
  assert.match(yml, /^\s{2}preflight:/m, 'missing preflight job');
  assert.match(yml, /^\s{2}browser-core:/m, 'missing browser-core job');
  assert.match(yml, /^\s{2}acceptance:/m, 'missing acceptance matrix job');
  assert.match(yml, /shard:\s*\[1,\s*2(,|\s*\])/, 'acceptance job must define shard matrix');
  assert.match(yml, /node tests\/run-acceptance-shard\.cjs/, 'acceptance job must invoke tests/run-acceptance-shard.cjs');
  assert.match(yml, /node tests\/preflight\.cjs/, 'preflight job must invoke tests/preflight.cjs');
  assert.match(yml, /node tests\/run\.cjs/, 'browser-core job must invoke tests/run.cjs');
  assert.match(yml, /^\s{2}tests:/m, 'missing aggregate tests gate job (preserves required check name)');
  assert.match(yml, /needs:\s*\[preflight,\s*browser-core,\s*acceptance\]/, 'tests gate job must depend on all parallel jobs');
  assert.ok(!/node tests\/acceptance-batch/.test(yml), 'tests.yml should not hardcode individual acceptance-batch files anymore');
});

test('5. Zero app regressions: node tests/preflight.cjs passes cleanly', () => {
  const r = spawnSync(process.execPath, [path.join(ROOT, 'tests', 'preflight.cjs')], { cwd: ROOT, encoding: 'utf8' });
  assert.equal(r.status, 0, `preflight failed:\n${r.stdout}\n${r.stderr}`);
});

for (const [name, fn] of tests) {
  try {
    fn();
    console.log('  ✓ ' + name);
    passed++;
  } catch (e) {
    console.error('  ✗ ' + name + '\n      ' + (e && e.message ? e.message : e));
    failed++;
  }
}
console.log(`\nAcceptance (ci-sharding): ${passed} passed, ${failed} failed, ${tests.length} total`);
process.exit(failed ? 1 : 0);
