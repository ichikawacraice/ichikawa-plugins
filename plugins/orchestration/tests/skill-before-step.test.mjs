import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { decide, calledSkills } from '../hooks/skill-before-step.mjs';

const tmp = mkdtempSync(join(tmpdir(), 'skill-before-'));
const called = (name) => JSON.stringify({ type: 'assistant', message: { content: [{ type: 'tool_use', name: 'Skill', input: { skill: name } }] } });
const transcript = (lines) => { const p = join(tmp, `t${Math.random().toString(36).slice(2)}.jsonl`); writeFileSync(p, lines.join('\n')); return p; };
const S = (...names) => new Set(names);
// The orchestration skills these steps used to require (removed): calling them no longer counts.
const removed = (name) => `orchestration:${name}`;

const plan = (content, extra = {}) => ({ tool_name: 'Write', cwd: tmp, tool_input: { file_path: join(tmp, 'docs/plans/2026-12-01-new.md'), content }, ...extra });
const bash = (command) => ({ tool_name: 'Bash', tool_input: { command } });
const powershell = (command) => ({ tool_name: 'PowerShell', tool_input: { command } });
const agent = (subagent_type, tool_name = 'Agent') => ({ tool_name, tool_input: { subagent_type, prompt: 'x' } });

test('calledSkills keeps the full name of Skill tool_use and command-name, and ignores loose text', () => {
  const p = transcript([
    called('superpowers:writing-plans'),
    JSON.stringify({ type: 'user', message: { content: '<command-name>/superpowers:brainstorming</command-name>' } }),
    JSON.stringify({ type: 'assistant', message: { content: [{ type: 'text', text: 'use superpowers:systematic-debugging first' }] } }),
    called(removed('plan')),
  ]);
  const c = calledSkills(p);
  assert.ok(c.has('superpowers:writing-plans') && c.has('superpowers:brainstorming') && c.has(removed('plan')));
  assert.ok(!c.has('superpowers:systematic-debugging'));
  assert.ok(!c.has('plan'), 'the old orchestration name no longer collapses to the bare name');
  assert.equal(calledSkills(join(tmp, 'missing.jsonl')).size, 0);
});

const WP = 'superpowers:writing-plans';
const BRAIN = 'superpowers:brainstorming';

test('a new plan without writing-plans is refused; the old plan skill no longer counts', () => {
  assert.match(decide(plan('# x\n## Design\nok'), S()), /superpowers:writing-plans/);
  assert.match(decide(plan('# x\n## Design\nok'), S(removed('plan'), 'plan')), /superpowers:writing-plans/);
  assert.equal(decide(plan('# x\n## Design\nok'), S(WP)), null);
});

test('a new plan in the writing-plans default folder is guarded too', () => {
  const sp = plan('x', { tool_input: { file_path: join(tmp, 'docs/superpowers/plans/2026-12-01-new.md'), content: 'x' } });
  assert.match(decide(sp, S()), /superpowers:writing-plans/);
});

test('a new plan with plan, without Design and without brainstorming, is refused', () => {
  const m = decide(plan('# x\nnothing'), S(WP, removed('brainstorming')));
  assert.match(m, /superpowers:brainstorming/);
  assert.match(m, /Design: skipped/);
});

test('a plan with Design skipped, with ## Design or with brainstorming passes', () => {
  assert.equal(decide(plan('Design: skipped — one-line bug'), S(WP)), null);
  assert.equal(decide(plan('## Design\nx'), S(WP)), null);
  assert.equal(decide(plan('nothing'), S(WP, BRAIN)), null);
});

test('a plan in the old docs/planos folder with the old design markers counts too', () => {
  const old = (content) => plan(content, { tool_input: { file_path: join(tmp, 'docs/planos/2026-12-01-new.md'), content } });
  assert.match(decide(old('x'), S()), /superpowers:writing-plans/);
  assert.equal(decide(old('## Desenho\nx'), S(WP)), null);
  assert.equal(decide(old('Desenho: dispensado — bug de uma linha'), S(WP)), null);
});

test('a Write over a plan that already exists passes without writing-plans', () => {
  mkdirSync(join(tmp, 'docs/plans'), { recursive: true });
  writeFileSync(join(tmp, 'docs/plans/2026-12-01-old.md'), 'x');
  assert.equal(decide(plan('x', { tool_input: { file_path: join(tmp, 'docs/plans/2026-12-01-old.md'), content: 'x' } }), S()), null);
});

test('a file outside docs/plans passes', () => {
  assert.equal(decide({ tool_name: 'Write', cwd: tmp, tool_input: { file_path: join(tmp, 'docs/other.md'), content: 'x' } }, S()), null);
});

test('executor without subagent-driven-development is refused (the old execute-plan no longer counts); with it passes; another agent passes; Task too', () => {
  const SDD = 'superpowers:subagent-driven-development';
  assert.match(decide(agent('orchestration:executor'), S()), /superpowers:subagent-driven-development/);
  assert.match(decide(agent('orchestration:executor', 'Task'), S()), /superpowers:subagent-driven-development/);
  assert.match(decide(agent('orchestration:executor'), S(removed('execute-plan'), 'execute-plan')), /superpowers:subagent-driven-development/);
  assert.equal(decide(agent('orchestration:executor'), S(SDD)), null);
  assert.equal(decide(agent('orchestration:explorer'), S()), null);
});

test('a fix commit without debug is refused, in every form', () => {
  for (const c of [
    'git commit -m "fix: x"',
    "git commit -m 'fix(bar): x'",
    'git commit -m "fix!: x"',
    'git commit -am fix: x',
    'git commit -m "$(cat <<\'EOF\'\nfix: x\n\nBody\nEOF\n)"',
  ]) assert.match(decide(bash(c), S()), /superpowers:systematic-debugging/, c);
});

test('a fix commit with systematic-debugging or receiving-code-review passes (the old names no longer count); a non-fix commit passes', () => {
  assert.equal(decide(bash('git commit -m "fix: x"'), S('superpowers:systematic-debugging')), null);
  assert.equal(decide(bash('git commit -m "fix: x"'), S('superpowers:receiving-code-review')), null);
  assert.match(decide(bash('git commit -m "fix: x"'), S(removed('debug'), 'debug', removed('receive-review'))), /superpowers:systematic-debugging/);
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
  ]) assert.match(decide(powershell(c), S()), /superpowers:systematic-debugging/, c);
  assert.equal(decide(powershell("git commit -m @'\nfeat: x\n\nfix: y\n'@"), S()), null);
  assert.equal(decide(powershell("git commit -m @'\nfix: x\n'@"), S('superpowers:systematic-debugging')), null);
  assert.equal(decide(bash("git commit -m @'\nfix: x\n'@"), S()), null, 'in bash the @ is part of the message');
});

test('a new plan with the Windows path (\\) is also seen', () => {
  const p = join(tmp, 'docs', 'plans', '2026-12-01-win.md').replaceAll('/', '\\');
  const input = { tool_name: 'Write', cwd: tmp, tool_input: { file_path: p, content: '# x' } };
  assert.match(decide(input, S()) ?? '', /superpowers:writing-plans/);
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
