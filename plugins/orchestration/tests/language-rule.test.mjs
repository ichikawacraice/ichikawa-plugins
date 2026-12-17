import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';

const ROOT = join(import.meta.dirname, '..', '..', '..');
const PLUGINS = join(ROOT, 'plugins');
const RULE = 'Write every artifact in English';

// Report-only: they edit nothing and write no file; they answer "in the user's language" and the caller saves what it needs.
const REPORT_ONLY = [
  'plugins/design-wicomm/agents/pattern-auditor.md', // read-only audit; the calling session saves it
  'plugins/design-wicomm/agents/ui-critic.md', // read-only critique; the caller appends it to the review file
  'plugins/design-wicomm/commands/status.md', // prints the status script's output
  'plugins/design-wicomm/skills/accessibility/SKILL.md', // read-only accessibility audit
  'plugins/design-wicomm/skills/ui-critique/SKILL.md', // runs inside ui-critic; saves nothing
  'plugins/orchestration/agents/explorer.md', // read-only search
  'plugins/orchestration/agents/reviewer.md', // read-only review
  'plugins/orchestration/skills/away/SKILL.md', // toggles away mode in ~/.claude/ichikawa; no artifact
  'plugins/orchestration/skills/verify-before-done/SKILL.md', // reports command output
  'plugins/security/agents/mapper.md', // read-only surface map
  'plugins/security/agents/reviewer.md', // read-only findings
  'plugins/security/agents/variants.md', // read-only variant hunt
  'plugins/security/agents/verifier.md', // read-only verdicts
  'plugins/security/commands/disable-in-repo.md', // runs the hook script; no artifact
  'plugins/security/commands/enable-in-repo.md', // runs the hook script; no artifact
  'plugins/stack/agents/db-reviewer.md', // read-only review
  'plugins/stack/agents/docs.md', // answers a docs question
  'plugins/stack/agents/react-ts-reviewer.md', // read-only review
  'plugins/stack/agents/security.md', // read-only audit
  'plugins/stack/agents/seo.md', // read-only audit
];

// `PT-BR` is allowed only where it names the product locale of Wicomm apps.
const PT_BR_ALLOWED = [
  /^plugins\/design-wicomm\/skills\/ui-copy\//, // UI copy follows the product locale
  /^plugins\/design-wicomm\/evals\/ui-copy--/, // the ui-copy evals
  /^plugins\/design-wicomm\/README\.md$/, // says UI copy is PT-BR for Wicomm apps
  /^plugins\/orchestration\/tests\/language-rule\.test\.mjs$/, // this test
];

const rel = (path) => relative(ROOT, path).split('\\').join('/');
const dirs = (folder) => readdirSync(folder, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name);
const mdIn = (folder) => (existsSync(folder) ? readdirSync(folder).filter((n) => n.endsWith('.md')).map((n) => join(folder, n)) : []);

function promptFiles() {
  return dirs(PLUGINS).flatMap((p) => {
    const base = join(PLUGINS, p);
    const skills = existsSync(join(base, 'skills'))
      ? dirs(join(base, 'skills')).map((s) => join(base, 'skills', s, 'SKILL.md')).filter(existsSync)
      : [];
    return [...skills, ...mdIn(join(base, 'agents')), ...mdIn(join(base, 'commands'))].map(rel);
  });
}

function allFiles(folder) {
  return readdirSync(folder, { withFileTypes: true }).flatMap((e) => {
    const path = join(folder, e.name);
    if (e.isDirectory()) return e.name === 'node_modules' ? [] : allFiles(path);
    return e.isFile() ? [path] : [];
  });
}

test('every skill, agent and command that produces files carries the Language rule', () => {
  const files = promptFiles();
  assert.ok(files.length > 50, `found only ${files.length} prompt files: the scan got lost`);
  const missing = files.filter((f) => !REPORT_ONLY.includes(f) && !readFileSync(join(ROOT, f), 'utf8').includes(RULE));
  assert.deepEqual(missing, []);
});

test('the report-only allowlist names only files that exist and lack the rule', () => {
  const files = new Set(promptFiles());
  assert.deepEqual(REPORT_ONLY.filter((f) => !files.has(f)), [], 'allowlisted file is gone');
  assert.deepEqual(REPORT_ONLY.filter((f) => readFileSync(join(ROOT, f), 'utf8').includes(RULE)), [], 'allowlisted file now has the rule');
});

test('no file under plugins/ names PT-BR outside the product-locale allowlist', () => {
  const hits = allFiles(PLUGINS).map(rel)
    .filter((f) => !PT_BR_ALLOWED.some((r) => r.test(f)))
    .filter((f) => readFileSync(join(ROOT, f)).includes('PT-BR'));
  assert.deepEqual(hits, []);
});
