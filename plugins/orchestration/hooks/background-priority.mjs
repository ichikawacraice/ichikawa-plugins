#!/usr/bin/env node
// SessionStart: lowers the priority of the Claude Code session process (macOS: `renice 10`). Everything the session opens
// afterwards — build, test, server — inherits it, and the operator's screen and keyboard go first (measured on 26/11: 46
// sessions and Rust builds, load 69 on 15 cores). Doesn't use `taskpolicy -b`: it pins the process to the efficiency cores,
// and with load 30 the bar's test went from 3.5 s to 605 s and blew its deadline; with only `renice 10`, 3.5 s. Raising it
// back needs root, so the off switch comes first: `ICHIKAWA_NORMAL_PRIORITY=1`.
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { run } from './common.mjs';

const BACKGROUND_NICE = '10';
const TIMEOUT_MS = 3_000;
const MAX_CLIMB = 12;
const IS_SESSION = /(^|\/)claude$/;

/** The `ps` table `pid ppid comm` → the pid of `pid`'s first ancestor that is the `claude` executable, or `null`. */
export function sessionAncestor(table, pid) {
  const rows = new Map();
  for (const line of String(table).split('\n')) {
    const m = line.trim().match(/^(\d+)\s+(\d+)\s+(.+)$/);
    if (m) rows.set(Number(m[1]), { ppid: Number(m[2]), comm: m[3].trim() });
  }
  let current = rows.get(pid)?.ppid;
  for (let i = 0; current && current > 1 && i < MAX_CLIMB; i++) {
    const p = rows.get(current);
    if (!p) return null;
    if (IS_SESSION.test(p.comm)) return current;
    current = p.ppid;
  }
  return null;
}

export function lower({ env = process.env, platform = process.platform, exec = execFileSync } = {}) {
  if (platform !== 'darwin' || env.ICHIKAWA_NORMAL_PRIORITY === '1') return null;
  const table = exec('ps', ['-axo', 'pid=,ppid=,comm='], { encoding: 'utf8', timeout: TIMEOUT_MS });
  const target = sessionAncestor(table, process.pid);
  if (!target) return null;
  exec('renice', [BACKGROUND_NICE, '-p', String(target)], { timeout: TIMEOUT_MS, stdio: 'ignore' });
  return target;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  run('background-priority', () => { lower(); });
}
