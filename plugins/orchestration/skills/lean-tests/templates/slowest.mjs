#!/usr/bin/env node
// The most expensive test files, by the median of the latest runs — step 3 of the `orchestration:lean-tests` skill.
// Copy it to `scripts/slowest.mjs`. Each suite run writes a vitest JSON report to a folder outside git:
//
//   npx vitest run --reporter=default --reporter=json --outputFile.json=.timings/$(date +%s).json
//
// (put `.timings/` in .gitignore; the release gate can always write it). This script reads the last N runs and shows,
// per file, the median time — machine load varies more than a fix's gain, so a single run lies.
//
// Usage: node scripts/slowest.mjs [--folder .timings] [--runs 10] [--top 15]
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

export const median = (xs) => {
  const v = [...xs].sort((a, b) => a - b);
  const m = Math.floor(v.length / 2);
  return v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2;
};

/**
 * `{ file: ms }` from a vitest JSON report (jest format: `testResults[].name/startTime/endTime`). The file goes relative
 * to the root and with `/`, as git gives it (on Windows `relative` returns `\`).
 */
export function reportTimes(report, root = process.cwd()) {
  const r = {};
  for (const t of report?.testResults ?? []) {
    if (typeof t?.name !== 'string' || !Number.isFinite(t.startTime) || !Number.isFinite(t.endTime)) continue;
    r[relative(root, t.name).split(sep).join('/')] = Math.max(0, t.endTime - t.startTime);
  }
  return r;
}

/** `[{ file, median, runs }]` from the most to the least expensive, over the given runs (newest to oldest). */
export function slowest(runs) {
  const byFile = new Map();
  for (const times of runs) {
    for (const [file, ms] of Object.entries(times)) {
      if (!byFile.has(file)) byFile.set(file, []);
      byFile.get(file).push(ms);
    }
  }
  return [...byFile].map(([file, xs]) => ({ file, median: median(xs), runs: xs.length }))
    .sort((a, b) => b.median - a.median || a.file.localeCompare(b.file));
}

function parseArgs(argv) {
  const r = { folder: '.timings', runs: 10, top: 15 };
  for (let i = 0; i < argv.length; i++) {
    const v = argv[++i];
    if (argv[i - 1] === '--folder') r.folder = v;
    else if (argv[i - 1] === '--runs') r.runs = Number(v);
    else if (argv[i - 1] === '--top') r.top = Number(v);
    else throw new Error(`unknown argument: ${argv[i - 1]}`);
  }
  return r;
}

function main() {
  const { folder, runs, top } = parseArgs(process.argv.slice(2));
  const files = readdirSync(folder).filter((a) => a.endsWith('.json')).sort().reverse().slice(0, runs);
  if (!files.length) { process.stderr.write(`no runs in ${folder}\n`); return 1; }
  const read = files.map((a) => reportTimes(JSON.parse(readFileSync(join(folder, a), 'utf8'))));
  const list = slowest(read);
  const total = list.reduce((s, x) => s + x.median, 0);
  process.stdout.write(`${files.length} run(s), ${list.length} files, ${(total / 1000).toFixed(0)} s of worker time (sum of medians)\n`);
  let cumulative = 0;
  for (const x of list.slice(0, top)) {
    cumulative += x.median;
    process.stdout.write(`${(x.median / 1000).toFixed(1).padStart(7)} s  ${((cumulative / total) * 100).toFixed(0).padStart(3)}%  ${x.file}\n`);
  }
  return 0;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try {
    process.exitCode = main();
  } catch (err) {
    process.stderr.write(`slowest: ${err.message}\n`);
    process.exitCode = 2;
  }
}
