#!/usr/bin/env node
// Auto-discovers and runs a deterministic round-robin shard of tests/acceptance-*.cjs.
// Zero external dependencies. Usage:
//   node tests/run-acceptance-shard.cjs [--list] [--dir <testsDir>] <index>/<total>
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

function discoverAcceptanceFiles(dir) {
  return fs.readdirSync(dir)
    .filter(f => /^acceptance-.*\.cjs$/.test(f))
    .sort();
}

function parseShardSpec(spec) {
  const m = /^(\d+)\/(\d+)$/.exec(String(spec || '').trim());
  if (!m) return null;
  const index = Number(m[1]);
  const total = Number(m[2]);
  if (!Number.isInteger(index) || !Number.isInteger(total) || total < 1 || index < 1 || index > total) {
    return null;
  }
  return { index, total };
}

function shardFiles(files, shardIndex, shardTotal) {
  if (!Array.isArray(files)) throw new TypeError('files must be an array');
  if (!Number.isInteger(shardTotal) || shardTotal < 1 || !Number.isInteger(shardIndex) || shardIndex < 1 || shardIndex > shardTotal) {
    throw new RangeError(`invalid shard ${shardIndex}/${shardTotal}`);
  }
  return files.filter((_, i) => (i % shardTotal) === (shardIndex - 1));
}

function main(argv) {
  let listOnly = false;
  let dir = __dirname;
  const positional = [];

  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--list') {
      listOnly = true;
    } else if (a === '--dir') {
      if (i + 1 >= argv.length) {
        console.error('Error: --dir requires a path');
        process.exit(2);
      }
      dir = path.resolve(argv[++i]);
    } else if (a.startsWith('-')) {
      console.error(`Error: unknown flag ${a}`);
      process.exit(2);
    } else {
      positional.push(a);
    }
  }

  if (positional.length !== 1) {
    console.error('Usage: node tests/run-acceptance-shard.cjs [--list] [--dir <testsDir>] <index>/<total>');
    process.exit(2);
  }
  const spec = parseShardSpec(positional[0]);
  if (!spec) {
    console.error(`Error: invalid shard "${positional[0]}". Expected <index>/<total> with 1 <= index <= total.`);
    process.exit(2);
  }

  const all = discoverAcceptanceFiles(dir);
  const assigned = shardFiles(all, spec.index, spec.total);
  const labelPrefix = path.basename(dir);

  if (listOnly) {
    for (const f of assigned) console.log(path.join(labelPrefix, f));
    return;
  }

  console.log(`Acceptance shard ${spec.index}/${spec.total}: running ${assigned.length} of ${all.length} suites`);
  const tAll = Date.now();
  for (const f of assigned) {
    const rel = path.join(labelPrefix, f);
    const full = path.join(dir, f);
    console.log(`\n==> ${rel}`);
    const t0 = Date.now();
    const res = spawnSync(process.execPath, [full], { stdio: 'inherit' });
    const sec = ((Date.now() - t0) / 1000).toFixed(1);
    if (res.error) {
      console.error(`FAILED ${rel} (${sec}s): ${res.error.message}`);
      process.exit(1);
    }
    if (res.status !== 0) {
      console.error(`FAILED ${rel} (exit ${res.status ?? res.signal}, ${sec}s)`);
      process.exit(res.status || 1);
    }
    console.log(`PASSED ${rel} (${sec}s)`);
  }
  console.log(`\nAcceptance shard ${spec.index}/${spec.total} PASSED (${assigned.length} suites in ${((Date.now() - tAll) / 1000).toFixed(1)}s).`);
}

module.exports = { discoverAcceptanceFiles, parseShardSpec, shardFiles };
if (require.main === module) main(process.argv.slice(2));
