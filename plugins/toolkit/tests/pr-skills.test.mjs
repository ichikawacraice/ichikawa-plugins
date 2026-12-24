import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HOOK = fileURLToPath(new URL('../hooks/pr-skills.mjs', import.meta.url));
const git = (cwd, ...args) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...args], { cwd, stdio: 'ignore', timeout: 20_000, killSignal: 'SIGKILL' });

/** A repo whose `origin/develop` is the first commit, with `committed` in a second one and `pending` left untracked. */
function repo({ committed = [], pending = [] }) {
  const cwd = mkdtempSync(join(tmpdir(), 'toolkit-pr-'));
  const write = (path) => { mkdirSync(dirname(join(cwd, path)), { recursive: true }); writeFileSync(join(cwd, path), 'x\n'); };
  git(cwd, 'init', '-q');
  git(cwd, 'commit', '-q', '--allow-empty', '-m', 'base');
  git(cwd, 'update-ref', 'refs/remotes/origin/develop', 'HEAD');
  committed.forEach(write);
  if (committed.length) { git(cwd, 'add', '.'); git(cwd, 'commit', '-q', '-m', 'work'); }
  pending.forEach(write);
  return cwd;
}

/** Runs the hook as Claude Code does and returns the context it adds ('' when silent). */
function warning({ cwd, called = [], command = 'gh pr create --base develop --title x' }) {
  const transcript = join(mkdtempSync(join(tmpdir(), 'toolkit-pr-t-')), 's.jsonl');
  writeFileSync(transcript, called.map((skill) => JSON.stringify({ message: { content: [{ type: 'tool_use', name: 'Skill', input: { skill } }] } })).join('\n'));
  const r = spawnSync('node', [HOOK], { input: JSON.stringify({ cwd, transcript_path: transcript, tool_input: { command } }), encoding: 'utf8', timeout: 20_000, killSignal: 'SIGKILL' });
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.stderr, '');
  if (!r.stdout) return '';
  const out = JSON.parse(r.stdout).hookSpecificOutput;
  assert.equal(out.hookEventName, 'PreToolUse');
  assert.equal(out.permissionDecision, undefined, 'the warning never decides the permission');
  return out.additionalContext;
}

test('names each skill the changed files call for and the session did not call', () => {
  const text = warning({ cwd: repo({ committed: ['src/Page.tsx', 'supabase/migrations/1_a.sql'] }) });
  assert.match(text, /superpowers:verification-before-completion/);
  assert.match(text, /toolkit:ui-tests.*src\/Page\.tsx/);
  assert.match(text, /toolkit:safe-migrations.*1_a\.sql/);
});

test('leaves out what the session called and what the diff does not call for', () => {
  const cwd = repo({ committed: ['src/rule.ts'] });
  assert.doesNotMatch(warning({ cwd }), /ui-tests|safe-migrations/);
  assert.equal(warning({ cwd, called: ['superpowers:verification-before-completion'] }), '');
});

test('silent on a docs-only PR and on a command that only mentions gh pr create', () => {
  assert.equal(warning({ cwd: repo({ committed: ['docs/a.md'] }) }), '');
  assert.equal(warning({ cwd: repo({ committed: ['src/a.ts'] }), command: 'grep -rn "gh pr create" docs' }), '');
});

test('sees a new file committed by the same command that opens the PR', () => {
  const cwd = repo({ pending: ['src/New.tsx'] });
  assert.match(warning({ cwd, command: 'git add -A && git commit -m x && gh pr create -B develop' }), /src\/New\.tsx/);
});

test('silent outside git', () => {
  assert.equal(warning({ cwd: mkdtempSync(join(tmpdir(), 'toolkit-pr-nogit-')) }), '');
});
