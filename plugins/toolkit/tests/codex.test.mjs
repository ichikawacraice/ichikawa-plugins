import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { codexPlan, readSubset, readCodexPlugins } from '../bin/codex.mjs';

const ROOT = fileURLToPath(new URL('../../..', import.meta.url));
const SCRIPT = join(ROOT, 'plugins/toolkit/bin/codex.mjs');
const H = '/h';
const subset = readSubset(ROOT);
const codexPlugins = readCodexPlugins(ROOT);
const base = { home: H, source: 'ichikawacraice/ichikawa-plugins', codexPlugins, subset, vendors: [], links: {} };
const kinds = (steps) => steps.reduce((n, s) => ({ ...n, [s.kind]: (n[s.kind] ?? 0) + 1 }), {});

test('the subset comes from the strict:false entries of the Claude marketplace', () => {
  assert.deepEqual(subset.map((s) => s.url), [
    'https://github.com/mattpocock/skills.git', 'https://github.com/vercel-labs/agent-skills.git',
    'https://github.com/shadcn-ui/ui.git', 'https://github.com/wshobson/agents.git',
  ]);
  assert.equal(subset.flatMap((s) => s.skills).length, 13);
  assert.ok(codexPlugins.includes('toolkit') && codexPlugins.includes('superpowers'));
});

test('nothing installed: marketplace, one plugin per Codex entry, 4 clones, 13 links', () => {
  const steps = codexPlan(base);
  assert.deepEqual(kinds(steps), { marketplace: 1, plugin: codexPlugins.length, clone: 4, link: 13 });
  assert.deepEqual(steps[0], { kind: 'marketplace', target: 'ichikawacraice/ichikawa-plugins' });
  assert.ok(steps.some((s) => s.kind === 'plugin' && s.target === 'toolkit@ichikawa-plugins'));
  assert.deepEqual(steps.find((s) => s.kind === 'clone' && s.target.endsWith('mattpocock-skills')),
    { kind: 'clone', target: '/h/.agents/vendor/mattpocock-skills', url: 'https://github.com/mattpocock/skills.git', path: 'skills' });
  assert.deepEqual(steps.find((s) => s.target === '/h/.agents/skills/codebase-design'),
    { kind: 'link', target: '/h/.agents/skills/codebase-design', from: '/h/.agents/vendor/mattpocock-skills/skills/engineering/codebase-design' });
  assert.ok(steps.findIndex((s) => s.kind === 'link') > steps.findLastIndex((s) => s.kind === 'clone'), 'links after clones');
});

test('vendor already cloned: pull instead of clone; a correct link is left alone', () => {
  const steps = codexPlan({
    ...base, vendors: ['mattpocock-skills'],
    links: { grilling: '/h/.agents/vendor/mattpocock-skills/skills/productivity/grilling' },
  });
  assert.ok(steps.some((s) => s.kind === 'pull' && s.target === '/h/.agents/vendor/mattpocock-skills'));
  assert.equal(steps.filter((s) => s.kind === 'clone').length, 3);
  assert.equal(steps.filter((s) => s.kind === 'link').length, 12);
});

test('a link to outside the vendor, or a real folder, is never touched', () => {
  const steps = codexPlan({ ...base, links: { shadcn: null, 'web-design-guidelines': '/elsewhere/wdg', mine: '/elsewhere/mine', other: null } });
  assert.ok(!steps.some((s) => /\/(shadcn|web-design-guidelines|mine|other)$/.test(s.target) && s.kind !== 'clone'));
});

test('a vendor link that left the subset is unlinked; a vendor link with a stale target is relinked', () => {
  const steps = codexPlan({
    ...base,
    links: {
      brainstorming: '/h/.agents/vendor/obra-superpowers/skills/brainstorming',
      'writing-plans': '../vendor/obra-superpowers/skills/writing-plans',
      grilling: '/h/.agents/vendor/mattpocock-skills/old/grilling',
    },
  });
  assert.ok(steps.some((s) => s.kind === 'unlink' && s.target === '/h/.agents/skills/brainstorming'));
  assert.ok(steps.some((s) => s.kind === 'unlink' && s.target === '/h/.agents/skills/writing-plans'), 'relative target');
  assert.ok(steps.some((s) => s.kind === 'link' && s.target === '/h/.agents/skills/grilling'));
  assert.ok(!steps.some((s) => s.kind === 'unlink' && s.target.endsWith('/grilling')));
});

test('a link into a vendor dir the script does not manage stays, even if it left the subset or is a subset name', () => {
  const steps = codexPlan({ ...base, links: { x: '/h/.agents/vendor/someone-else/x', grilling: '/h/.agents/vendor/someone-else/grilling' } });
  assert.ok(!steps.some((s) => /\/(x|grilling)$/.test(s.target)));
});

test('main rejects --source without a value', () => {
  let err;
  try { execFileSync(process.execPath, [SCRIPT, 'install', '--source'], { stdio: 'pipe' }); } catch (e) { err = e; }
  assert.equal(err?.status, 2);
  assert.match(String(err.stderr), /usage/);
});

test('main without git on PATH exits 1 with "git not found"', () => {
  const home = mkdtempSync(join(tmpdir(), 'codex-nogit-'));
  let err;
  try {
    execFileSync(process.execPath, [SCRIPT, 'install'], { env: { PATH: home, HOME: home }, stdio: 'pipe' });
  } catch (e) { err = e; }
  assert.equal(err?.status, 1);
  assert.match(String(err.stderr), /git not found/);
});
