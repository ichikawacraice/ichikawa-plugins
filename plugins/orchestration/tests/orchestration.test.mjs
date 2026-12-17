import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import fs, { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync, mkdirSync, chmodSync, unlinkSync } from 'node:fs';
import { tmpdir, homedir } from 'node:os';
import { join, resolve } from 'node:path';
import { syncBuiltinESMExports } from 'node:module';
import childProcess from 'node:child_process';
import * as state from '../lib/state.mjs';
import { main } from '../lib/cli.mjs';
import { answerTarget, deliverAnswer } from '../lib/answers.mjs';
import { decide as orchestratorNoEdit } from '../hooks/orchestrator-no-edit.mjs';
import { decide as protectedConfig } from '../hooks/protected-config.mjs';
import { decide as secretLeaves } from '../hooks/secret-leaves.mjs';
import { context, APP_LIMIT } from '../hooks/session-start.mjs';
import { askForClear } from '../hooks/orchestrator-clear.mjs';
import { clearReminder } from '../hooks/orchestrator-clear-on-message.mjs';
import { contextTokens, isGit, isShell, outsideProduct, withSlash } from '../hooks/common.mjs';
import { decisionBlocks, demandRecord } from '../hooks/question-on-panel.mjs';
import { decide as questionInBox } from '../hooks/question-in-box.mjs';
import { decide as noNoVerify } from '../hooks/no-no-verify.mjs';
import { decide as secretInFile } from '../hooks/secret-in-file.mjs';
import { decide as consoleLogWarning } from '../hooks/console-log-warning.mjs';
import { format, plan as formatPlan } from '../hooks/format-edited.mjs';

const APP_SESSION = 'local_12345678-1234-1234-1234-123456789abc';
let output;
const run = (...args) => { output = []; return main(args, (s) => output.push(s)); };

beforeEach(() => {
  process.env.ICHIKAWA_HOME = mkdtempSync(join(tmpdir(), 'ichikawa-'));
  // Points to an empty folder, away from the real ~/.claude.
  process.env.CLAUDE_CONFIG_DIR = mkdtempSync(join(tmpdir(), 'claude-'));
  // Running inside the app, the environment carries the session id of whoever runs the tests: no test inherits it.
  delete process.env.CLAUDE_CODE_HOST_SESSION_ID;
});

test('create numbers in sequence per project and list returns newest to oldest', () => {
  state.create('questions', 'p', { title: 'a' });
  state.create('questions', 'p', { title: 'b' });
  state.create('questions', 'other', { title: 'c' });
  assert.deepEqual(state.list('questions', 'p').map((q) => q.id), ['Q2', 'Q1']);
  assert.equal(state.list('questions', 'other')[0].id, 'Q1');
});

test('create skips the number another session already took', () => {
  const folder = state.folderOf('items', 'p');
  mkdirSync(folder, { recursive: true });
  writeFileSync(join(folder, 'F1.json'), '{"id":"F1"}');
  assert.equal(state.create('items', 'p', { title: 'x' }).id, 'F2');
});

test('update merges the fields, keeps the id and leaves no temporary file', () => {
  state.create('items', 'p', { title: 'x', stage: 'planning' });
  const fresh = state.update('items', 'p', 'f1', { stage: 'execution', id: 'F9' });
  assert.equal(fresh.id, 'F1');
  assert.equal(fresh.stage, 'execution');
  assert.deepEqual(readdirSync(state.folderOf('items', 'p')), ['F1.json']);
  assert.equal(state.update('items', 'p', 'F5', {}), null);
});

test('a new question requires the case, the consequence and the recommendation', async () => {
  await assert.rejects(run('new', '--project', 'p', '--title', 'T'), /--case, --if-undecided, --recommendation/);
});

test("a question inherits the item's session when it doesn't give its own", async () => {
  await run('item', 'new', 'Login', '--project', 'p', '--session', APP_SESSION);
  await run('new', '--project', 'p', '--title', 'T', '--case', 'c', '--if-undecided', 's', '--recommendation', 'r', '--item', 'F1');
  assert.equal(state.read('questions', 'p', 'Q1').session, APP_SESSION);
});

test('deliver records the delivery and moves the stage to done or stopped', async () => {
  await run('item', 'new', 'A', '--project', 'p');
  await run('item', 'new', 'B', '--project', 'p');
  await run('item', 'deliver', 'F1', '--project', 'p', '--outcome', 'partial', '--result', 'half', '--next', 'the rest', '--pr', '7');
  await run('item', 'deliver', 'F2', '--project', 'p', '--outcome', 'stopped', '--result', 'no access');
  const [b, a] = state.list('items', 'p');
  assert.equal(a.stage, 'done');
  assert.equal(a.pr, 7);
  assert.deepEqual(a.delivery.next, ['the rest']);
  assert.equal(b.stage, 'stopped');
  await assert.rejects(run('item', 'deliver', 'F1', '--project', 'p', '--outcome', 'maybe', '--result', 'x'), /outcome/);
});

test('stage records the history (only when it changes) and the done/remaining progress (ICH-F39)', async () => {
  await run('item', 'new', 'A', '--project', 'p');
  await run('item', 'stage', 'F1', 'execution', '--project', 'p', '--done', 'plan written', '--remaining', 'screen and tests');
  await run('item', 'stage', 'F1', 'execution', '--project', 'p');
  await run('item', 'progress', 'F1', '--project', 'p', '--done', 'screen ready', '--remaining', 'tests');
  await run('item', 'deliver', 'F1', '--project', 'p', '--outcome', 'delivered', '--result', 'ok');
  const it = state.read('items', 'p', 'F1');
  assert.deepEqual(it.history.map((h) => h.stage), ['planning', 'execution', 'done']);
  assert.ok(it.history.every((h) => !Number.isNaN(Date.parse(h.at))));
  assert.deepEqual([it.progress.done, it.progress.remaining], ['screen ready', 'tests']);
  await assert.rejects(run('item', 'progress', 'F1', '--project', 'p'), /--done or --remaining/);
});

test('item show shows the delivery and the PR even of a delivered item, which list hides', async () => {
  await run('item', 'new', 'A', '--project', 'p');
  await run('item', 'new', 'B', '--project', 'p');
  await run('item', 'deliver', 'F1', '--project', 'p', '--outcome', 'delivered', '--result', 'ok', '--pr', '10');
  await run('item', 'stage', 'F2', 'pr', '--project', 'p', '--pr', '11');
  await run('item', 'list', '--project', 'p');
  assert.doesNotMatch(output.join('\n'), /F1/);
  await run('item', 'show', 'F1', '--project', 'p');
  assert.match(output[0], /^PXX-F1 · A — done · delivered · PR #10$/);
  await run('item', 'show', 'F2', '--project', 'p');
  assert.match(output[0], /^PXX-F2 · B — pr · no delivery · PR #11$/);
  await assert.rejects(run('item', 'show', 'F9', '--project', 'p'), /doesn't exist/);
});

test('updates lists only the answers given in Inari and marks them read', async () => {
  state.create('questions', 'p', { title: 'T', status: 'answered', answer: 'yes', read: false });
  await run('updates', '--project', 'p');
  assert.match(output[0], /Q1 · T → yes/);
  await run('updates', '--project', 'p');
  assert.equal(output[0], 'no new answers');
});

test('role records and removes the marker; the lock only applies to the orchestrator outside ~/.claude', async () => {
  const input = { session_id: 'session-test-1', tool_input: { file_path: '/repo/src/app.ts' } };
  assert.equal(orchestratorNoEdit(input), null);
  await run('role', 'orchestrator', '--session-id', 'session-test-1');
  assert.match(orchestratorNoEdit(input), /Orchestrator editing/);
  assert.equal(orchestratorNoEdit({ ...input, tool_input: { file_path: join(homedir(), '.claude', 'x.md') } }), null);
  // The brief the skill says to write can't fall into the lock: the orchestrator writes one per owner.
  const skill = readFileSync(new URL('../skills/orchestrator/SKILL.md', import.meta.url), 'utf8');
  const folder = skill.match(/the detail goes in a file at `~\/\.claude\/([^`]+)`/)?.[1];
  assert.ok(folder, 'the skill says where the brief detail goes, inside ~/.claude');
  const brief = join(homedir(), '.claude', folder.replace('<project>', 'p').replace('<date>', '2026-11-25').replace('<item>', 'P-F1'));
  assert.equal(orchestratorNoEdit({ ...input, tool_input: { file_path: brief } }), null);
  await run('role', 'none', '--session-id', 'session-test-1');
  assert.equal(orchestratorNoEdit(input), null);
  await assert.rejects(run('role', 'orchestrator', '--session-id', '../../x'), /usage/);
});

test('protected config asks only when the configuration already exists', () => {
  const folder = mkdtempSync(join(tmpdir(), 'repo-'));
  writeFileSync(join(folder, 'eslint.config.mjs'), 'export default []');
  assert.match(protectedConfig({ tool_input: { file_path: join(folder, 'eslint.config.mjs') } }), /eslint\.config\.mjs/);
  assert.equal(protectedConfig({ tool_input: { file_path: join(folder, '.prettierrc') } }), null);
  assert.equal(protectedConfig({ tool_input: { file_path: join(folder, 'index.ts') } }), null);
});

test('a secret leaving for another session is refused by the pattern name, without the value', () => {
  const token = `ghp_${'a1'.repeat(18)}`;
  const reason = secretLeaves({ tool_name: 'mcp__ccd_session__start_session', tool_input: { brief: { context: `use ${token}` } } });
  assert.match(reason, /github-token/);
  assert.ok(!reason.includes(token));
  assert.equal(secretLeaves({ tool_name: 'SendMessage', tool_input: { message: 'use the GITHUB_TOKEN variable' } }), null);
  assert.equal(secretLeaves({ tool_name: 'Bash', tool_input: { command: token } }), null);
});

test('the start brings the rules, away mode and the session id', () => {
  writeFileSync(join(process.env.ICHIKAWA_HOME, 'away.json'), '{"on":true,"since":"now"}');
  const ctx = context({ session_id: 'session-test-2', cwd: tmpdir() });
  assert.match(ctx, /Kit rules/);
  assert.match(ctx, /AWAY/);
  assert.match(ctx, /session-test-2/);
});

// The app cuts additionalContext above 10,000 characters (Claude Code hooks doc) and shows only a 2,000 preview:
// with the orchestrator skill pasted in, the start had 21,564 (ICH-F66). Only the line that says to call the skill goes.
test('with a role, the start says to call the skill with the Skill tool, without pasting the body, and fits the app limit', async () => {
  await run('role', 'orchestrator', '--session-id', 'session-skill-1');
  for (const source of ['startup', 'resume', 'compact']) {
    const ctx = context({ session_id: 'session-skill-1', cwd: tmpdir(), source });
    assert.match(ctx, /call the `orchestration:orchestrator` skill with the Skill tool before acting/, source);
    assert.doesNotMatch(ctx, /Selo sempre, colado à palavra/, `${source}: without the skill body`);
    assert.ok(ctx.length < APP_LIMIT, `${source}: ${ctx.length} characters`);
  }
  const noRole = context({ session_id: 'session-no-role', cwd: tmpdir() });
  assert.doesNotMatch(noRole, /Skill tool before acting/);
  assert.ok(noRole.length < APP_LIMIT, `no role: ${noRole.length} characters`);
});

const bash = (command) => ({ tool_name: 'Bash', tool_input: { command } });
const powershell = (command) => ({ tool_name: 'PowerShell', tool_input: { command } });

test('withSlash turns the Windows \\ into /; isGit recognizes git, git.exe and the path of both; isShell is Bash or PowerShell', () => {
  assert.equal(withSlash('C:\\Users\\x\\repo\\src\\a.ts'), 'C:/Users/x/repo/src/a.ts');
  assert.equal(withSlash('/repo/src/a.ts'), '/repo/src/a.ts', 'a macOS path stays the same');
  assert.equal(withSlash(undefined), '');
  for (const t of ['git', '/usr/bin/git', 'git.exe', 'GIT.EXE', 'C:\\Program Files\\Git\\cmd\\git.exe', '/c/Program Files/Git/cmd/git.exe']) assert.ok(isGit(t), t);
  for (const t of ['gitk', 'git-lfs', 'legit', 'git.cmd', 'mygit.exe', '']) assert.ok(!isGit(t), t);
  assert.ok(isShell('Bash') && isShell('PowerShell'));
  assert.ok(!isShell('Edit') && !isShell('Read') && !isShell(undefined));
});

test('outsideProduct: ~/.claude and the temp folder hold with \\ and, on Windows, regardless of case', () => {
  assert.ok(outsideProduct(join(homedir(), '.claude', 'x.md')));
  assert.ok(outsideProduct(join(tmpdir(), 'scratch', 'a.ts')));
  assert.ok(outsideProduct(withSlash(join(homedir(), '.claude', 'x.md'))), 'the same path with /');
  assert.ok(!outsideProduct(resolve('/repo/src/a.ts')));
  // With the home inside the temp folder (CI), everything in it is already out: the sibling folder is only checked outside it.
  if (!outsideProduct(join(homedir(), 'x'))) {
    assert.ok(!outsideProduct(`${join(homedir(), '.claude')}-other${join('/', 'x.md')}`), 'a sibling folder with the same start does not count');
  }
  if (process.platform === 'win32') assert.ok(outsideProduct(join(homedir(), '.claude', 'x.md').toUpperCase()));
});

test('in PowerShell, skipping the git hooks and git add of .env also ask; the \\ is a letter and the backtick escapes', () => {
  for (const c of [
    'git commit -m "x" --no-verify',
    'git.exe commit -n -m x',
    '& "C:\\Program Files\\Git\\cmd\\git.exe" commit --no-verify -m x',
    'npm test; if ($?) { git push --no-verify origin develop }',
  ]) assert.match(noNoVerify(powershell(c)), /skips the git hooks|turns off the git hooks/, c);
  for (const c of ['git commit -m "fixes `"--no-verify`" in the text"', 'git status', 'Write-Output --no-verify']) {
    assert.equal(noNoVerify(powershell(c)), null, c);
  }
  assert.match(secretInFile(powershell('git add C:\\repo\\.env')), /\.env/);
  assert.match(secretInFile(powershell('git add src\\a.ts apps\\web\\.env.local')), /\.env\.local/);
  assert.equal(secretInFile(powershell('git add C:\\repo\\.env.example')), null);
  assert.equal(secretInFile(powershell('Get-Content .env')), null);
});

test('skipping the git hooks asks; normal commit and push pass', () => {
  for (const c of [
    'git commit -m "x" --no-verify',
    'git push --no-verify origin develop',
    'git commit -nm "x"',
    'git commit -n -m x',
    'git -c core.hooksPath=/dev/null commit -m x',
    'npm test && git commit --no-verify -m x',
    'bash -c "git commit --no-verify -m x"',
    'git.exe commit --no-verify -m x',
    '"/c/Program Files/Git/cmd/git.exe" commit -n -m x',
  ]) assert.match(noNoVerify(bash(c)), /skips the git hooks|turns off the git hooks/, c);
  for (const c of [
    'git commit -m "fix --no-verify in the text"',
    'git commit -m "n"',
    'git commit -mn',
    'git push -n origin develop',
    'git log -n 5',
    'git status',
    'echo --no-verify',
  ]) assert.equal(noNoVerify(bash(c)), null, c);
  assert.equal(noNoVerify({ tool_name: 'Edit', tool_input: { command: 'git commit --no-verify' } }), null);
});

test('a secret in a file asks by the pattern name, without the value, and lets .env.example pass', () => {
  const token = `ghp_${'b2'.repeat(18)}`;
  const write = (file_path, content) => ({ tool_name: 'Write', tool_input: { file_path, content } });
  const reason = secretInFile(write('/repo/src/api.ts', `const t = '${token}'`));
  assert.match(reason, /github-token/);
  assert.ok(!reason.includes(token));
  assert.match(secretInFile({ tool_name: 'Edit', tool_input: { file_path: '/repo/a.ts', new_string: '-----BEGIN RSA PRIVATE KEY-----' } }), /private-key/);
  assert.match(secretInFile({ tool_name: 'MultiEdit', tool_input: { file_path: '/repo/a.ts', edits: [{ new_string: 'ok' }, { new_string: 'AKIAABCDEFGHIJKLMNOP' }] } }), /aws-key/);
  assert.equal(secretInFile(write('/repo/.env.example', `T=${token}`)), null);
  assert.equal(secretInFile(write('/repo/a.ts', 'const password = "abc12345xyz"')), null);
  assert.equal(secretInFile(write('/repo/a.ts', 'const t = process.env.GITHUB_TOKEN')), null);
});

test('git add of .env asks; .env.example and other files pass', () => {
  assert.match(secretInFile(bash('git add .env')), /\.env/);
  assert.match(secretInFile(bash('git.exe add .env')), /\.env/);
  assert.match(secretInFile(bash('git add src/a.ts apps/web/.env.local')), /\.env\.local/);
  assert.match(secretInFile(bash('git -C app add -f .env && git status')), /\.env/);
  assert.equal(secretInFile(bash('git add .env.example')), null);
  assert.equal(secretInFile(bash('git add src/ensure.ts')), null);
  assert.equal(secretInFile(bash('cat .env')), null);
});

test('a new console.log in product code warns; test, script, config, bin and cli do not', () => {
  const edit = (file_path, new_string) => ({ tool_name: 'Edit', tool_input: { file_path, new_string } });
  assert.match(consoleLogWarning(edit('/repo/src/app.tsx', 'console.log("x")')), /1 console\.log/);
  assert.match(consoleLogWarning({ tool_input: { file_path: '/repo/src/a.ts', edits: [{ new_string: 'console.log(1)' }, { new_string: 'console.log(2)' }] } }), /2 console\.log/);
  for (const p of ['/repo/src/app.test.ts', '/repo/a.spec.js', '/repo/scripts/x.mjs', '/repo/vite.config.ts', '/repo/bin/run.js', '/repo/src/cli/main.ts', '/repo/src/cli.ts', '/repo/README.md']) {
    assert.equal(consoleLogWarning(edit(p, 'console.log(1)')), null, p);
  }
  assert.equal(consoleLogWarning(edit('/repo/src/a.ts', '// console.log(1)\nconsole.error(2)')), null);
});

// The fake binary is an sh script in node_modules/.bin: the macOS and Linux path. On Windows the plan holds the same
// (asked with the Mac platform), but Node doesn't run the sh without a shell; the next test covers the Windows path.
test('format runs the local binary only on the edited file, and only with a configuration and without the switch', () => {
  const mac = 'darwin';
  const runsSh = process.platform !== 'win32';
  const project = mkdtempSync(join(tmpdir(), 'fmt-'));
  mkdirSync(join(project, 'node_modules', '.bin'), { recursive: true });
  mkdirSync(join(project, 'src'));
  const log = join(project, 'calls.txt');
  const bin = join(project, 'node_modules', '.bin', 'prettier');
  writeFileSync(bin, `#!/bin/sh\necho "$@" >> "${log}"\n`);
  chmodSync(bin, 0o755);
  writeFileSync(join(project, 'src', 'a.ts'), 'x');
  const input = { tool_input: { file_path: join(project, 'src', 'a.ts') } };

  assert.equal(formatPlan(input, {}, mac), null, 'without a configuration, does nothing');
  writeFileSync(join(project, '.prettierrc'), '{}');
  assert.equal(formatPlan(input, { ICHIKAWA_FORMAT: '0' }, mac), null);
  assert.deepEqual(formatPlan(input, {}, mac), { bin, args: ['--write', join('src', 'a.ts')], cwd: project });
  if (runsSh) {
    assert.equal(format(input, {}), true);
    assert.equal(readFileSync(log, 'utf8').trim(), '--write src/a.ts');
  }
  assert.equal(formatPlan({ tool_input: { file_path: join(project, 'src', 'new.ts') } }, {}, mac), null, 'missing file');
  writeFileSync(join(project, 'src', 'a.png'), 'x');
  assert.equal(formatPlan({ tool_input: { file_path: join(project, 'src', 'a.png') } }, {}, mac), null, "an extension the formatter doesn't cover");

  unlinkSync(bin);
  assert.equal(formatPlan(input, {}, mac), null, "without a local binary it doesn't download anything");
});

test("format on Windows runs the package's bin script with node, without a shell, and the edited file goes as an argument", () => {
  const project = mkdtempSync(join(tmpdir(), 'fmt-win-'));
  const pkg = join(project, 'node_modules', 'prettier');
  mkdirSync(join(pkg, 'bin'), { recursive: true });
  mkdirSync(join(project, 'src'));
  const log = join(project, 'calls.txt');
  writeFileSync(join(pkg, 'package.json'), JSON.stringify({ name: 'prettier', bin: { prettier: './bin/prettier.cjs' } }));
  writeFileSync(join(pkg, 'bin', 'prettier.cjs'), `require('node:fs').appendFileSync(${JSON.stringify(log)}, process.argv.slice(2).join(' ') + '\\n');`);
  writeFileSync(join(project, '.prettierrc'), '{}');
  // A name with a space and &: it goes as an argument to node, never through a shell.
  const target = join(project, 'src', 'a & b.ts');
  writeFileSync(target, 'x');
  const input = { tool_input: { file_path: target } };

  const p = formatPlan(input, {}, 'win32');
  assert.equal(p.bin, process.execPath);
  assert.deepEqual(p.args, [join(pkg, 'bin', 'prettier.cjs'), '--write', join('src', 'a & b.ts')]);
  assert.equal(format(input, {}, 'win32'), true);
  assert.equal(readFileSync(log, 'utf8').trim(), `--write ${join('src', 'a & b.ts')}`);
  assert.equal(formatPlan({ tool_input: { file_path: join(pkg, 'bin', 'prettier.cjs') } }, {}, 'win32'), null, 'nothing inside node_modules');
  rmSync(pkg, { recursive: true });
  assert.equal(formatPlan(input, {}, 'win32'), null, "without the local package it doesn't download anything");
});

test('hand-off-role moves the orchestrator to the new id after /clear, only in the same folder', async () => {
  const folder = mkdtempSync(join(tmpdir(), 'root-'));
  await run('role', 'orchestrator', '--session-id', 'session-old-1');
  const before = process.cwd();
  process.chdir(folder);
  try { await run('hand-off-role', '--session-id', 'session-old-1'); } finally { process.chdir(before); }
  assert.match(output[0], /handoff/);
  assert.doesNotMatch(context({ session_id: 'session-other-1', cwd: tmpdir(), source: 'clear' }), /This session's role/);
  assert.doesNotMatch(context({ session_id: 'session-new-1', cwd: folder, source: 'resume' }), /This session's role/);
  const ctx = context({ session_id: 'session-new-1', cwd: folder, source: 'clear' });
  assert.match(ctx, /This session's role: \*\*orchestrator\*\*/);
  assert.match(ctx, /questions item list/);
  assert.equal(orchestratorNoEdit({ session_id: 'session-old-1', tool_input: { file_path: '/repo/a.ts' } }), null);
  assert.match(orchestratorNoEdit({ session_id: 'session-new-1', tool_input: { file_path: '/repo/a.ts' } }), /Orchestrator/);
  assert.doesNotMatch(context({ session_id: 'session-new-2', cwd: folder, source: 'clear' }), /This session's role/);
  await assert.rejects(run('hand-off-role', '--session-id', 'session-no-role'), /has no role/);
});

// Measured on 04/12/2026 in inari: the operator cleared the orchestrator through the app, without `hand-off-role`; the new
// session (source "startup", same app id) was born with no role or skill and went off investigating code on its own.
test("cleared through the app, the session with the recorded orchestrator's app id inherits the role and the skill line", () => {
  const folder = mkdtempSync(join(tmpdir(), 'root-'));
  state.saveOrchestrator(state.projectName(folder), ORCHESTRATOR);
  process.env.CLAUDE_CODE_HOST_SESSION_ID = OTHER_SESSION;
  assert.doesNotMatch(context({ session_id: 'session-clear-1', cwd: folder, source: 'startup' }), /This session's role/, 'another app session does not inherit');
  process.env.CLAUDE_CODE_HOST_SESSION_ID = ORCHESTRATOR;
  const ctx = context({ session_id: 'session-clear-2', cwd: folder, source: 'startup' });
  assert.match(ctx, /This session's role: \*\*orchestrator\*\*/);
  assert.match(ctx, /call the `orchestration:orchestrator` skill/, 'the skill line');
  assert.match(ctx, /You were just cleared/);
  assert.equal(orchestratorNoEdit({ session_id: 'session-clear-2', tool_input: { file_path: '/repo/a.ts' } }) !== null, true, 'the lock applies to the new id');
});

test('the clear asks in a box without blocking, only the orchestrator, once per step, and leaves the clear pending', async () => {
  const transcript = join(mkdtempSync(join(tmpdir(), 'tr-')), 't.jsonl');
  const usage = (n) => JSON.stringify({ type: 'assistant', message: { usage: { input_tokens: 2, cache_creation_input_tokens: 0, cache_read_input_tokens: n } } });
  writeFileSync(transcript, `${usage(50_000)}\n{"type":"user"}\n${usage(160_000)}\nbroken line\n`);
  assert.equal(contextTokens(transcript), 160_002);
  const input = { session_id: 'session-clear-1', transcript_path: transcript };
  assert.equal(askForClear(input), null);
  await run('role', 'orchestrator', '--session-id', 'session-clear-1');
  const pending = join(process.env.ICHIKAWA_HOME, 'roles', 'session-clear-1.clear-pending');
  assert.equal(existsSync(pending), false);
  const hookOutput = askForClear(input);
  assert.deepEqual(Object.keys(hookOutput), ['systemMessage']);
  assert.equal(hookOutput.systemMessage, '🧹 Context at 160k tokens — may I clear? Say "clear" when you\'re done reading (or type /clear)');
  assert.equal(existsSync(pending), true);
  assert.equal(askForClear(input), null);
  writeFileSync(transcript, `${usage(200_000)}\n`);
  assert.match(askForClear(input).systemMessage, /200k/);
  assert.equal(contextTokens(join(tmpdir(), 'missing.jsonl')), null);
});

test('with the clear pending, only the message that asks for it clears: the rest passes without a reminder; hand-off-role removes the pending mark', async () => {
  const asks = { session_id: 'session-clear-3', prompt: 'you can clear' };
  const other = { session_id: 'session-clear-3', prompt: "how's ICH-F7 doing? what clears the cache?" };
  assert.equal(clearReminder(asks), null);
  await run('role', 'orchestrator', '--session-id', 'session-clear-3');
  assert.equal(clearReminder(asks), null, 'nothing pending, nothing');
  const pending = join(process.env.ICHIKAWA_HOME, 'roles', 'session-clear-3.clear-pending');
  writeFileSync(pending, '160002');
  assert.equal(clearReminder(other), null, "a message that doesn't ask for the clear doesn't clear");
  // The operator writes in Portuguese or English.
  for (const prompt of ['clear', 'Clear.', 'yes, clear', 'limpa', 'Limpa.', 'sim, limpa', 'pode limpar', 'limpe', '/clear']) {
    assert.match(clearReminder({ ...asks, prompt }) ?? '', /clear_session/, prompt);
  }
  // In English a bare "clear" mid-sentence means "understood", not a clear request.
  for (const prompt of ['Clear, go ahead with D3', 'all clear on F7, ship it', 'the error is clear now']) {
    assert.equal(clearReminder({ ...asks, prompt }), null, prompt);
  }
  const ctx = clearReminder(asks);
  assert.match(ctx, /questions new/);
  assert.match(ctx, /questions hand-off-role --session-id session-clear-3/);
  assert.match(ctx, /"self"/);
  await run('hand-off-role', '--session-id', 'session-clear-3');
  assert.equal(existsSync(pending), false);
  assert.equal(clearReminder(asks), null);
});

test('the default clear limit is 150k: 140k does not ask, 150k asks', async () => {
  delete process.env.ORCHESTRATOR_CLEAR_AT;
  const transcript = join(mkdtempSync(join(tmpdir(), 'tr-')), 't.jsonl');
  const usage = (n) => JSON.stringify({ type: 'assistant', message: { usage: { input_tokens: 0, cache_read_input_tokens: n } } });
  await run('role', 'orchestrator', '--session-id', 'session-clear-2');
  const input = { session_id: 'session-clear-2', transcript_path: transcript };
  writeFileSync(transcript, `${usage(140_000)}\n`);
  assert.equal(askForClear(input), null);
  writeFileSync(transcript, `${usage(150_000)}\n`);
  assert.match(askForClear(input).systemMessage, /150k/);
});

test("the prefix comes from the name's first 3 letters and can be configured, without repeating another project's", async () => {
  assert.equal(state.prefix('Izanagi'), 'IZA');
  assert.equal(state.prefix('ichikawa-plugins'), 'ICH');
  assert.equal(state.prefix('WiControl'), 'WIC');
  assert.equal(state.prefix('a-b'), 'ABX');
  assert.equal(state.label('Izanagi', 'F3'), 'IZA-F3');
  state.create('items', 'Izanagi', { title: 'x' });
  state.create('items', 'Izanagui', { title: 'y' });
  await run('prefix', '--all');
  assert.match(output.join('\n'), /IZA · Izanagi .*clashes/);
  await assert.rejects(run('prefix', 'iza', '--project', 'Izanagui'), /IZA already belongs to Izanagi/);
  await assert.rejects(run('prefix', 'I2', '--project', 'Izanagui'), /3 letters/);
  await run('prefix', 'izg', '--project', 'Izanagui');
  assert.equal(state.prefix('Izanagui'), 'IZG');
  await run('prefix', '--project', 'Izanagui');
  assert.equal(output[0], 'IZG');
  await run('item', 'list', '--project', 'Izanagui');
  assert.match(output[0], /^IZG-F1 · y/);
});

test("the CLI accepts F3 and IZA-F3; the prefix picks the project and doesn't let you touch another's", async () => {
  await run('item', 'new', 'Login', '--project', 'Izanagi');
  assert.equal(output[0], 'IZA-F1');
  await run('item', 'new', 'Search', '--project', 'Izanagi');
  await run('item', 'stage', 'F1', 'execution', '--project', 'Izanagi');
  assert.equal(output[0], 'IZA-F1 · Login — execution');
  await run('item', 'stage', 'iza-f2', 'review');
  assert.equal(state.read('items', 'Izanagi', 'F2').stage, 'review');
  await assert.rejects(run('item', 'stage', 'IZA-F1', 'pr', '--project', 'WiControl'), /IZA-F1 belongs to Izanagi/);
  await assert.rejects(run('item', 'stage', 'ZZZ-F1', 'pr'), /no project with the prefix ZZZ/);
  await run('new', '--title', 'T', '--case', 'c', '--if-undecided', 's', '--recommendation', 'r', '--item', 'IZA-F1');
  assert.equal(output[0], 'IZA-Q1');
  assert.equal(state.read('questions', 'Izanagi', 'Q1').item, 'F1');
  await run('answer', 'IZA-Q1', 'go ahead');
  assert.match(output[0], /^IZA-Q1 · T \(IZA-F1\) — answered/);
  await run('item', 'deliver', 'IZA-F2', '--outcome', 'delivered', '--result', 'ok');
  assert.equal(output[0], 'IZA-F2 · Search — delivered');
  await run('item', 'list', '--project', 'Izanagi');
  assert.deepEqual(output, ['IZA-F1 · Login — execution']);
});

test("the start says the project's prefix", () => {
  assert.match(context({ session_id: 'session-test-3', cwd: join(tmpdir(), 'Izanagi') }), /Project prefix: \*\*IZA\*\*/);
});

const deliver = (project, title, at, extra = {}) => state.create('items', project, {
  title, stage: 'done', delivery: { outcome: 'delivered', result: `r-${title}`, measured: 'm', notMeasured: 'n', next: ['p'], at: at.toISOString() }, ...extra,
}, at);

test('the new number skips the highest archived one', () => {
  const folder = join(state.folderOf('items', 'p'), 'archive');
  mkdirSync(folder, { recursive: true });
  writeFileSync(join(folder, 'F9.json'), '{"id":"F9"}');
  assert.equal(state.create('items', 'p', { title: 'x' }).id, 'F10');
});

test('the new number skips the numbering mark even without any file', () => {
  state.writeJson(join(process.env.ICHIKAWA_HOME, 'numbering', 'questions', 'p.json'), { max: 1300 });
  assert.equal(state.create('questions', 'p', {}).id, 'Q1301');
});

test("saveNumbering doesn't go down", () => {
  const ids = ['Q1', 'Q2', 'Q3'].map(() => state.create('questions', 'p', {}).id);
  assert.deepEqual(ids, ['Q1', 'Q2', 'Q3']);
  assert.equal(state.saveNumbering('questions', 'p'), 3);
  for (const id of ids) unlinkSync(join(state.folderOf('questions', 'p'), `${id}.json`));
  const mark = join(process.env.ICHIKAWA_HOME, 'numbering', 'questions', 'p.json');
  assert.equal(state.highestNumber('questions', 'p'), 3);
  writeFileSync(mark, '{"max":10}');
  assert.equal(state.saveNumbering('questions', 'p'), 10);
  assert.equal(JSON.parse(readFileSync(mark, 'utf8')).max, 10);
  writeFileSync(mark, 'garbage');
  assert.equal(state.highestNumber('questions', 'p'), 0, 'to create, an unreadable mark counts as 0');
  assert.throws(() => state.saveNumbering('questions', 'p'), /unreadable numbering/, 'to delete, it stops');
});

test('count records the sought sessions: an app owner that is not in app-sessions.json (ICH-F52)', async () => {
  const ID = 'local_00000000-0000-4000-8000-0000000000aa';
  state.create('items', 'p', { title: 'Missing', stage: 'execution', session: ID });
  state.create('items', 'p', { title: 'Done', stage: 'done', session: 'local_00000000-0000-4000-8000-0000000000bb' });
  assert.equal(await run('count'), 0);
  assert.deepEqual(output, ['0']);
  assert.deepEqual(JSON.parse(readFileSync(join(process.env.ICHIKAWA_HOME, 'sought-sessions.json'), 'utf8')).sessions, [ID]);
});

test("count reads each record once and doesn't call git: the 30 s watcher in each session doesn't reread everything three times (ICH-F65)", async () => {
  for (const t of ['a', 'b', 'c']) state.create('questions', 'p', { title: t, status: 'open' });
  state.create('items', 'p', { title: 'Live', stage: 'execution' });
  state.create('items', 'p', { title: 'Other', stage: 'review' });
  // The common round: the day's cleanup already ran (it rereads what it needs, once a day).
  writeFileSync(join(process.env.ICHIKAWA_HOME, 'archived-at.json'), JSON.stringify({ at: new Date().toISOString() }));
  const reads = new Map();
  const programs = [];
  const original = fs.readFileSync;
  const originalExec = childProcess.execFileSync;
  fs.readFileSync = function (path, ...rest) {
    reads.set(String(path), (reads.get(String(path)) ?? 0) + 1);
    return original.call(this, path, ...rest);
  };
  childProcess.execFileSync = function (program, ...rest) {
    programs.push(program);
    return originalExec.call(this, program, ...rest);
  };
  syncBuiltinESMExports();
  try {
    assert.equal(await run('count'), 0);
  } finally {
    fs.readFileSync = original;
    childProcess.execFileSync = originalExec;
    syncBuiltinESMExports();
  }
  assert.deepEqual(programs, [], "count adds up every project: it doesn't need git to know the project");
  assert.deepEqual(output, ['3']);
  const records = [...reads].filter(([c]) => /[\\/](questions|items)[\\/]p[\\/][QF]\d+\.json$/.test(c));
  assert.equal(records.length, 5, 'the five records were read');
  assert.deepEqual(records.filter(([, n]) => n !== 1), [], 'no record read more than once');
});

test('watch: one round per 25 s window on the whole machine; the other sessions open no record (ICH-F65)', async () => {
  const ID = 'local_00000000-0000-4000-8000-0000000000aa';
  state.create('questions', 'p', { title: 'a', status: 'open' });
  state.create('items', 'p', { title: 'Missing', stage: 'execution', session: ID });
  const mark = join(process.env.ICHIKAWA_HOME, 'watched-at.json');
  const sought = join(process.env.ICHIKAWA_HOME, 'sought-sessions.json');
  assert.equal(await run('watch'), 0);
  assert.deepEqual(output, [], "the watcher doesn't print: the bar ignores the output");
  assert.deepEqual(JSON.parse(readFileSync(sought, 'utf8')).sessions, [ID], 'does the work of count');
  assert.ok(Date.now() - Date.parse(JSON.parse(readFileSync(mark, 'utf8')).at) < 60_000, 'records the round mark');
  unlinkSync(sought);
  const reads = [];
  const original = fs.readFileSync;
  fs.readFileSync = function (path, ...rest) {
    reads.push(String(path));
    return original.call(this, path, ...rest);
  };
  syncBuiltinESMExports();
  try {
    assert.equal(await run('watch'), 0, 'another session in the same window');
  } finally {
    fs.readFileSync = original;
    syncBuiltinESMExports();
  }
  assert.deepEqual(reads.filter((c) => /\/(questions|items)\//.test(c)), [], 'inside the window, no record opened');
  assert.equal(existsSync(sought), false, 'nor repeated work');
  writeFileSync(mark, JSON.stringify({ at: new Date(Date.now() - 26_000).toISOString() }));
  assert.equal(await run('watch'), 0);
  assert.equal(existsSync(sought), true, 'past the window, it works again');
  writeFileSync(mark, JSON.stringify({ at: new Date(Date.now() + 3_600_000).toISOString() }));
  unlinkSync(sought);
  assert.equal(await run('watch'), 0);
  assert.equal(existsSync(sought), true, "a mark in the future (skewed clock) doesn't hold the watcher");
});

test('count cleans once a day: with no mark it deletes and records the mark; with a mark from 1 h ago it leaves (ICH-F67)', async () => {
  const old = new Date(Date.now() - 8 * 24 * 60 * 60 * 1000);
  deliver('p', 'old', old);
  assert.equal(await run('count'), 0);
  assert.deepEqual(readdirSync(state.folderOf('items', 'p')), []);
  assert.ok(Date.now() - Date.parse(JSON.parse(readFileSync(join(process.env.ICHIKAWA_HOME, 'archived-at.json'), 'utf8')).at) < 60_000);
  writeFileSync(join(process.env.ICHIKAWA_HOME, 'archived-at.json'), JSON.stringify({ at: new Date(Date.now() - 3_600_000).toISOString() }));
  deliver('p', 'another old', old);
  assert.equal(await run('count'), 0);
  assert.ok(readdirSync(state.folderOf('items', 'p')).includes('F2.json'), 'the mark from 1 h ago holds the cleanup');
});

test('questions archive deletes from every project and says how much (ICH-F67)', async () => {
  const old = new Date(Date.now() - 8 * 24 * 60 * 60 * 1000);
  deliver('Izanagi', 'a', old);
  deliver('WiControl', 'b', old);
  await run('archive');
  assert.deepEqual(output, ['deleted: 0 questions, 2 items']);
  await run('archive');
  assert.deepEqual(output, ['nothing to clean']);
});

// The turn's transcript: the request, the reply with the text and, if any, the shell command the session ran.
function turnTranscript(text, commands = []) {
  const folder = mkdtempSync(join(tmpdir(), 'turn-'));
  const path = join(folder, 't.jsonl');
  const lines = [
    { type: 'assistant', message: { content: [{ type: 'text', text: '**D9 · old turn, already answered?** I recommend yes.' }] } },
    { type: 'user', message: { content: 'next request' } },
    ...commands.map((command) => ({ type: 'assistant', message: { content: [{ type: 'tool_use', name: 'Bash', input: { command } }] } })),
    ...commands.map(() => ({ type: 'user', message: { content: [{ type: 'tool_result', content: 'IZA-Q1' }] } })),
    { type: 'assistant', message: { content: [{ type: 'text', text }] } },
  ];
  writeFileSync(path, `${lines.map((l) => JSON.stringify(l)).join('\n')}\n`);
  return path;
}
const izanagiProject = () => { const projectRoot = join(mkdtempSync(join(tmpdir(), 'proj-')), 'izanagi'); mkdirSync(projectRoot); return projectRoot; };

test('a Dn block only counts when it asks for a decision; a recap and an assumed decision do not count', () => {
  const text = [
    '### ❓ Decisions',
    '**D34 · Is there a job running in production now?**',
    'Case: …',
    '- **D35 · Ship the migration.** If undecided, it stays stopped. I recommend shipping.',
    'Did I mention **D40** mid-sentence? I recommend.',
    '- **D19, accepted by the operator:** archive the sessions. I recommend nothing.',
    '**D6 — the frozen journal** (*assumed, to confirm*). I recommend keeping it.',
    '- **D29:** the panel does not offer the validator role.',
    '- **IZA-Q9 = D36:** open an item.',
  ].join('\n');
  assert.deepEqual(decisionBlocks(text), [{ d: 'D34' }, { d: 'D35' }, { prefix: 'IZA', id: 'Q9' }]);
});

test('English words that only look like a recap do not hide a real question', () => {
  const text = '**D2 · Should the closed-loop test stay?**\n- **D3 · Recorded deliveries: keep?**\n- **D4 · Merged PRs get a tag.** I recommend yes.\n- **D5, already decided:** keep it. I recommend nothing.';
  assert.deepEqual(decisionBlocks(text), [{ d: 'D2' }, { d: 'D3' }, { d: 'D4' }]);
});

test('Dn blocks in Portuguese count too', () => {
  const text = '**D34 · Há job rodando?**\n- **D35 · Subir a migration.** Recomendo subir.\n- **D19, aceito pelo operador:** arquivar. Recomendo nada.';
  assert.deepEqual(decisionBlocks(text), [{ d: 'D34' }, { d: 'D35' }]);
});

test('end of turn with a Dn without questions new hands the turn back once, asking to record it with the IZA-Qn id', () => {
  const cwd = izanagiProject();
  const input = { cwd, transcript_path: turnTranscript('**D34 · Is there a job running in production?**\nI recommend waiting.') };
  const out = demandRecord(input);
  assert.equal(out.decision, 'block');
  assert.match(out.reason, /D34/);
  assert.doesNotMatch(out.reason, /D9/, 'the previous turn is not included');
  assert.match(out.reason, /questions new --title … --case … --if-undecided … --recommendation … --item IZA-Fn/);
  assert.match(out.reason, /IZA-Qn/);
  assert.equal(demandRecord({ ...input, stop_hook_active: true }), null, 'asks only once');
});

test("end of turn doesn't ask for what was recorded: questions new in the turn or an IZA-Qn that exists", async () => {
  const cwd = izanagiProject();
  const recordedTurn = turnTranscript('**D34 · Is there a job running?** I recommend waiting.', ['questions new --title "Job" --case c --if-undecided s --recommendation r']);
  assert.equal(demandRecord({ cwd, transcript_path: recordedTurn }), null);
  const recordedOnWindows = turnTranscript('**D35 · Is there a job running?** I recommend waiting.', ['questions.cmd new --title "Job" --case c --if-undecided s --recommendation r']);
  assert.equal(demandRecord({ cwd, transcript_path: recordedOnWindows }), null, 'questions.cmd on Windows');
  const withId = turnTranscript('**IZA-Q1 · IZA-F7 · Is there a job running?** I recommend waiting.');
  assert.match(demandRecord({ cwd, transcript_path: withId }).reason, /IZA-Q1/, 'id cited but not recorded');
  await run('new', '--project', 'izanagi', '--title', 'Job', '--case', 'c', '--if-undecided', 's', '--recommendation', 'r');
  assert.equal(demandRecord({ cwd, transcript_path: withId }), null);
  const otherPrefix = turnTranscript('**ABC-Q3 · from a project the kit does not know?** I recommend.');
  assert.equal(demandRecord({ cwd, transcript_path: otherPrefix }), null);
  assert.equal(demandRecord({ cwd, transcript_path: join(tmpdir(), 'missing.jsonl') }), null);
});

test("the end of turn uses last_assistant_message when the transcript doesn't have it yet", () => {
  const cwd = izanagiProject();
  const out = demandRecord({ cwd, transcript_path: turnTranscript('nothing here'), last_assistant_message: '**D2 · Merge #380?** I recommend it.' });
  assert.match(out.reason, /D2/);
});

test("every app box (wrap_up with ask) passes only with the question recorded", async () => {
  const cwd = izanagiProject();
  const box = (ask, extra = {}, commands = []) => ({
    cwd, session_id: APP_SESSION, transcript_path: turnTranscript('turn text', commands),
    tool_name: 'mcp__ccd_turn__wrap_up', tool_input: { recap: 'r', ask, ...extra },
  });
  assert.match(questionInBox(box('D1: do I remove superpowers?', { blocked: true })), /questions new .*--item IZA-Fn/);
  assert.equal(questionInBox(box('D1: do I remove superpowers?', { blocked: true }, ['questions new --title t --case c --if-undecided s --recommendation r'])), null, 'recorded in the turn');
  assert.match(questionInBox(box('IZA-Q1: do I remove superpowers?', { blocked: true })), /IZA-Q1/, 'id cited but not recorded');
  await run('new', '--project', 'izanagi', '--title', 'Job', '--case', 'c', '--if-undecided', 's', '--recommendation', 'r');
  assert.equal(questionInBox(box('IZA-Q1: do I remove superpowers?', { blocked: true })), null, 'id recorded');
  assert.match(questionInBox(box('Do I open the PR?')), /questions new/, 'without blocked it also waits on the operator: it goes to Inari');
  assert.equal(questionInBox(box('Do I open the PR?', {}, ['questions.cmd new --title t --case c --if-undecided s --recommendation r'])), null, 'questions.cmd on Windows');
  assert.equal(questionInBox(box(undefined, { blocked: true })), null, 'without ask there is no question');
});

const OTHER_SESSION = 'local_aaaaaaaa-1234-1234-1234-123456789abc';
const ORCHESTRATOR = 'local_bbbbbbbb-1234-1234-1234-123456789abc';
const app = (sessions, readAt = Date.now()) => ({ readAt, sessions: sessions.map((s) => ({ archived: false, project: 'p', title: 't', ...s })), error: null });

test("questions new records the asking session; role orchestrator records the project's app session", async () => {
  process.env.CLAUDE_CODE_HOST_SESSION_ID = OTHER_SESSION;
  await run('item', 'new', 'Login', '--project', 'p', '--session', APP_SESSION);
  await run('new', '--project', 'p', '--item', 'F1', '--title', 'T', '--case', 'c', '--if-undecided', 's', '--recommendation', 'r');
  assert.equal(state.read('questions', 'p', 'Q1').session, OTHER_SESSION, "the asking session, not the item's owner");
  delete process.env.CLAUDE_CODE_HOST_SESSION_ID;
  await run('new', '--project', 'p', '--item', 'F1', '--title', 'T', '--case', 'c', '--if-undecided', 's', '--recommendation', 'r');
  assert.equal(state.read('questions', 'p', 'Q2').session, APP_SESSION, "outside the app, the item's owner");
  process.env.CLAUDE_CODE_HOST_SESSION_ID = ORCHESTRATOR;
  await run('role', 'orchestrator', '--session-id', 'transcript-1234', '--project', 'p');
  assert.equal(state.orchestratorOf('p'), ORCHESTRATOR);
});

test('the answer given in Inari goes to the open owner; an archived, deleted or absent owner sends it to the orchestrator', () => {
  state.saveOrchestrator('p', ORCHESTRATOR);
  const q = { id: 'Q3', title: 'T', item: 'F2', session: APP_SESSION };
  const orch = { sessionId: ORCHESTRATOR };
  assert.deepEqual(answerTarget(q, 'p', app([{ sessionId: APP_SESSION }, orch])), { session: APP_SESSION, owner: true, fallback: ORCHESTRATOR });
  assert.deepEqual(answerTarget(q, 'p', app([{ sessionId: APP_SESSION, archived: true }, orch])), { session: ORCHESTRATOR, owner: false, fallback: null }, 'archived');
  assert.deepEqual(answerTarget(q, 'p', app([orch])), { session: ORCHESTRATOR, owner: false, fallback: null }, 'deleted');
  assert.deepEqual(answerTarget({ ...q, session: null }, 'p', app([orch])).session, ORCHESTRATOR, 'question without a session');
  assert.deepEqual(answerTarget(q, 'p', app([], Date.now() - 10 * 60_000)), { session: APP_SESSION, owner: true, fallback: ORCHESTRATOR }, 'stale read: the owner, with the orchestrator as fallback');
  const request = deliverAnswer(q, 'p', 'go ahead', app([orch]));
  assert.equal(request.session, ORCHESTRATOR);
  assert.match(request.text, /^PXX-Q3 · operator's answer via Inari to the question «T» \(item PXX-F2\)/);
  assert.match(request.text, /is no longer open: go ahead/);
});

test('without an open recorded orchestrator, the open project session with orchestrator in the title counts; with none, nothing', () => {
  state.saveOrchestrator('p', ORCHESTRATOR);
  const q = { id: 'Q1', title: 'T', session: APP_SESSION };
  const byTitle = { sessionId: OTHER_SESSION, title: '🎛 orchestrator — P' };
  assert.equal(answerTarget(q, 'p', app([byTitle])).session, OTHER_SESSION);
  assert.equal(answerTarget(q, 'p', app([{ ...byTitle, title: '🎛 orquestradora — P' }])).session, OTHER_SESSION, 'a Portuguese title counts too');
  assert.equal(answerTarget(q, 'p', app([{ ...byTitle, project: 'other' }])), null);
  assert.equal(answerTarget(q, 'p', app([{ ...byTitle, title: 'fix orchestrator-clear hook' }])), null, 'part of a hyphenated name does not count');
  assert.equal(answerTarget(q, 'p', app([{ ...byTitle, title: 'orchestrators overview' }])), null, 'part of a longer word does not count');
  assert.equal(deliverAnswer(q, 'p', 'go ahead', app([])), null);
});

test('no skill command glues `:` right after `$VAR` (in zsh, `$SHA:r…` becomes the :r modifier and cuts the value)', () => {
  const pluginsFolder = join(import.meta.dirname, '..', '..');
  const found = [];
  for (const plugin of readdirSync(pluginsFolder)) {
    const skills = join(pluginsFolder, plugin, 'skills');
    if (!existsSync(skills)) continue;
    for (const skill of readdirSync(skills)) {
      const file = join(skills, skill, 'SKILL.md');
      if (!existsSync(file)) continue;
      readFileSync(file, 'utf8').split('\n').forEach((line, i) => {
        if (/\$[A-Za-z_][A-Za-z0-9_]*:[A-Za-z]/.test(line)) found.push(`${plugin}/skills/${skill}/SKILL.md:${i + 1}`);
      });
    }
  }
  assert.deepEqual(found, [], 'write ${VAR}: instead of $VAR:');
});

test('hooks.json registers the new hooks', () => {
  const { hooks } = JSON.parse(readFileSync(new URL('../hooks/hooks.json', import.meta.url), 'utf8'));
  const commands = (block) => block.hooks.map((h) => h.command);
  const ofMatcher = (event, matcher) => hooks[event].find((b) => b.matcher === matcher);
  assert.ok(hooks.Stop.some((b) => commands(b).some((c) => c.includes('turn-cost.mjs'))));
  assert.ok(commands(ofMatcher('PreToolUse', 'Read')).some((c) => c.includes('large-read.mjs')));
  assert.ok(commands(ofMatcher('PreToolUse', 'Agent|Task')).some((c) => c.includes('subagent-model.mjs')));
  assert.ok(commands(ofMatcher('PostToolUse', 'Edit|Write|MultiEdit')).some((c) => c.includes('others-area.mjs')));
  assert.ok(hooks.UserPromptSubmit.some((b) => commands(b).some((c) => c.includes('owner-updates.mjs'))));
  // On Windows Claude Code's main shell is the PowerShell tool; on macOS it doesn't exist and the matcher changes nothing.
  for (const hook of ['no-no-verify.mjs', 'secret-in-file.mjs', 'skill-before-step.mjs']) {
    assert.ok(commands(ofMatcher('PreToolUse', 'Bash|PowerShell')).some((c) => c.includes(hook)), hook);
  }
  // The loop the hook understands is bash's: in PowerShell it doesn't even run.
  assert.deepEqual(commands(ofMatcher('PreToolUse', 'Bash')).map((c) => c.match(/hooks\/([\w-]+\.mjs)/)[1]), ['loop-without-deadline.mjs']);
});

test('the orchestrator skill says to detach the owner outside away mode', () => {
  const skill = readFileSync(new URL('../skills/orchestrator/SKILL.md', import.meta.url), 'utf8');
  assert.match(skill, /detach_session/);
  assert.match(skill, /away mode/);
  assert.match(skill, /owner-updates/);
});
