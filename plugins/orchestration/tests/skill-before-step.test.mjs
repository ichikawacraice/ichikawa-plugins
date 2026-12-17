import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { decide, calledSkills } from '../hooks/skill-before-step.mjs';

const tmp = mkdtempSync(join(tmpdir(), 'skill-before-'));
const called = (name) => JSON.stringify({ type: 'assistant', message: { content: [{ type: 'tool_use', name: 'Skill', input: { skill: `orchestration:${name}` } }] } });
const transcript = (lines) => { const p = join(tmp, `t${Math.random().toString(36).slice(2)}.jsonl`); writeFileSync(p, lines.join('\n')); return p; };
const S = (...names) => new Set(names);

const plan = (content, extra = {}) => ({ tool_name: 'Write', cwd: tmp, tool_input: { file_path: join(tmp, 'docs/plans/2026-12-01-new.md'), content }, ...extra });
const bash = (command) => ({ tool_name: 'Bash', tool_input: { command } });
const powershell = (command) => ({ tool_name: 'PowerShell', tool_input: { command } });
const agent = (subagent_type, tool_name = 'Agent') => ({ tool_name, tool_input: { subagent_type, prompt: 'x' } });

test('calledSkills finds Skill tool_use and command-name, and ignores loose text', () => {
  const p = transcript([
    called('plan'),
    JSON.stringify({ type: 'user', message: { content: '<command-name>/orchestration:brainstorming</command-name>' } }),
    JSON.stringify({ type: 'assistant', message: { content: [{ type: 'text', text: 'use orchestration:debug first' }] } }),
    JSON.stringify({ type: 'assistant', message: { content: [{ type: 'tool_use', name: 'Skill', input: { skill: 'tdd' } }] } }),
  ]);
  const c = calledSkills(p);
  assert.ok(c.has('plan') && c.has('brainstorming') && c.has('tdd'));
  assert.ok(!c.has('debug'));
  assert.equal(calledSkills(join(tmp, 'missing.jsonl')).size, 0);
});

test('a new plan without plan is refused', () => {
  assert.match(decide(plan('# x\n## Design\nok'), S()), /orchestration:plan/);
});

test('a new plan with plan, without Design and without brainstorming, is refused', () => {
  const m = decide(plan('# x\nnothing'), S('plan'));
  assert.match(m, /orchestration:brainstorming/);
  assert.match(m, /Design: skipped/);
});

test('a plan with Design skipped, with ## Design or with brainstorming passes', () => {
  assert.equal(decide(plan('Design: skipped — one-line bug'), S('plan')), null);
  assert.equal(decide(plan('## Design\nx'), S('plan')), null);
  assert.equal(decide(plan('nothing'), S('plan', 'brainstorming')), null);
});

test('a plan in the old docs/planos folder with the old design markers counts too', () => {
  const old = (content) => plan(content, { tool_input: { file_path: join(tmp, 'docs/planos/2026-12-01-new.md'), content } });
  assert.match(decide(old('x'), S()), /orchestration:plan/);
  assert.equal(decide(old('## Desenho\nx'), S('plan')), null);
  assert.equal(decide(old('Desenho: dispensado — bug de uma linha'), S('plan')), null);
});

test('a Write over a plan that already exists passes without plan', () => {
  mkdirSync(join(tmp, 'docs/plans'), { recursive: true });
  writeFileSync(join(tmp, 'docs/plans/2026-12-01-old.md'), 'x');
  assert.equal(decide(plan('x', { tool_input: { file_path: join(tmp, 'docs/plans/2026-12-01-old.md'), content: 'x' } }), S()), null);
});

test('a file outside docs/plans passes', () => {
  assert.equal(decide({ tool_name: 'Write', cwd: tmp, tool_input: { file_path: join(tmp, 'docs/other.md'), content: 'x' } }, S()), null);
});

test('executor without execute-plan is refused; with it passes; another agent passes; Task too', () => {
  assert.match(decide(agent('orchestration:executor'), S()), /orchestration:execute-plan/);
  assert.match(decide(agent('orchestration:executor', 'Task'), S()), /orchestration:execute-plan/);
  assert.equal(decide(agent('orchestration:executor'), S('execute-plan')), null);
  assert.equal(decide(agent('orchestration:explorer'), S()), null);
});

test('a fix commit without debug is refused, in every form', () => {
  for (const c of [
    'git commit -m "fix: x"',
    "git commit -m 'fix(bar): x'",
    'git commit -m "fix!: x"',
    'git commit -am fix: x',
    'git commit -m "$(cat <<\'EOF\'\nfix: x\n\nBody\nEOF\n)"',
  ]) assert.match(decide(bash(c), S()), /orchestration:debug/, c);
});

test('a fix commit with debug or receive-review passes; a non-fix commit passes', () => {
  assert.equal(decide(bash('git commit -m "fix: x"'), S('debug')), null);
  assert.equal(decide(bash('git commit -m "fix: x"'), S('receive-review')), null);
  assert.equal(decide(bash('git commit -m "feat: fix x"'), S()), null);
  assert.equal(decide(bash('git commit -m "fixture: x"'), S()), null);
  assert.equal(decide(bash('git status'), S()), null);
  assert.equal(decide(bash('git commit -m "$(cat <<\'EOF\'\nfeat: x\n\nfix: y\nEOF\n)"'), S()), null);
});

test('in PowerShell a fix commit is also refused, with -m or a here-string; the here-string in bash changes nothing', () => {
  for (const c of [
    'git commit -m "fix: x"',
    'git.exe commit -m \'fix(bar): x\'',
    "git commit -m @'\nfix: x\n\nBody\n'@",
    'git commit -m @"\r\n  fix: x\r\n"@',
  ]) assert.match(decide(powershell(c), S()), /orchestration:debug/, c);
  assert.equal(decide(powershell("git commit -m @'\nfeat: x\n\nfix: y\n'@"), S()), null);
  assert.equal(decide(powershell("git commit -m @'\nfix: x\n'@"), S('debug')), null);
  assert.equal(decide(bash("git commit -m @'\nfix: x\n'@"), S()), null, 'in bash the @ is part of the message');
});

test('a new plan with the Windows path (\\) is also seen', () => {
  const p = join(tmp, 'docs', 'plans', '2026-12-01-win.md').replaceAll('/', '\\');
  const input = { tool_name: 'Write', cwd: tmp, tool_input: { file_path: p, content: '# x' } };
  assert.match(decide(input, S()) ?? '', /orchestration:plan/);
});

test('input with agent_id passes', () => {
  assert.equal(decide({ ...agent('orchestration:executor'), agent_id: 'a1' }, S()), null);
  assert.equal(decide({ ...bash('git commit -m "fix: x"'), agent_id: 'a1' }, S()), null);
});

test("doesn't read the transcript when the step doesn't matter", () => {
  let reads = 0;
  const read = () => { reads += 1; return new Set(); };
  decide({ tool_name: 'Bash', tool_input: { command: 'ls -la' } }, read);
  decide({ tool_name: 'Write', tool_input: { file_path: '/tmp/x/src/a.ts', content: '' } }, read);
  assert.equal(reads, 0);
  assert.match(decide({ tool_name: 'Bash', tool_input: { command: 'git commit -m "fix: x"' } }, read), /debug/);
  assert.equal(reads, 1);
});
