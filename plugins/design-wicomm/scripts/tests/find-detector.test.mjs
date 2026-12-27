// The critic finds the installed Impeccable detector. Run: npm test at the repository root.
// Nothing here touches ~/.claude: HOME and the project stay in a temporary folder.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { after, describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const PLUGIN = join(HERE, '..', '..');
const SCRIPT = join(PLUGIN, 'skills', 'ui-critique', 'scripts', 'find-detector.mjs');
const temporaries = [];
after(() => { for (const d of temporaries) rmSync(d, { recursive: true, force: true }); });

// Scenario: temporary HOME and project (with .git); returns helpers.
function scenario() {
  const base = realpathSync(mkdtempSync(join(tmpdir(), 'find-detector-')));
  temporaries.push(base);
  const home = join(base, 'home');
  const project = join(base, 'proj');
  const front = join(project, 'web');
  mkdirSync(join(home, '.claude', 'plugins'), { recursive: true });
  mkdirSync(join(project, '.git'), { recursive: true });
  mkdirSync(front, { recursive: true });
  const detector = (root) => {
    const f = join(root, 'skills', 'impeccable', 'scripts', 'detect.mjs');
    mkdirSync(dirname(f), { recursive: true });
    writeFileSync(f, '// fake detector\n');
    return f;
  };
  const register = (...entries) => writeFileSync(join(home, '.claude', 'plugins', 'installed_plugins.json'),
    JSON.stringify({ version: 2, plugins: { 'impeccable@impeccable': entries } }));
  const run = (cwd = front) => {
    const r = spawnSync('node', [SCRIPT], { cwd, env: { ...process.env, HOME: home, USERPROFILE: home }, encoding: 'utf8', timeout: 10_000, killSignal: 'SIGKILL' });
    assert.notEqual(r.status, null, `the script did not finish: ${r.stderr}`);
    return r;
  };
  return { base, home, project, front, detector, register, run };
}

describe('find-detector (F66)', () => {
  it('the script exists (otherwise every case below measures a missing-file error)', () => {
    assert.ok(existsSync(SCRIPT), `missing ${SCRIPT}`);
  });

  it('a user-scope plugin: prints the detect.mjs of the installPath and exits 0', () => {
    const c = scenario();
    const target = c.detector(join(c.base, 'cache', 'user'));
    assert.ok(existsSync(target));
    c.register({ scope: 'user', installPath: join(c.base, 'cache', 'user') });
    const r = c.run();
    assert.equal(r.status, 0, r.stderr);
    assert.equal(r.stdout.trim(), target);
  });

  it('a project scope whose projectPath contains the cwd wins over the user one', () => {
    const c = scenario();
    const user = c.detector(join(c.base, 'cache', 'user'));
    const proj = c.detector(join(c.base, 'cache', 'proj'));
    assert.notEqual(user, proj);
    c.register({ scope: 'user', installPath: join(c.base, 'cache', 'user') },
      { scope: 'project', projectPath: c.project, installPath: join(c.base, 'cache', 'proj') });
    const r = c.run();
    assert.equal(r.status, 0, r.stderr);
    assert.equal(r.stdout.trim(), proj);
  });

  it('a project scope of another project is ignored', () => {
    const c = scenario();
    const user = c.detector(join(c.base, 'cache', 'user'));
    const other = c.detector(join(c.base, 'cache', 'other'));
    assert.notEqual(user, other);
    c.register({ scope: 'project', projectPath: join(c.base, 'other-project'), installPath: join(c.base, 'cache', 'other') },
      { scope: 'user', installPath: join(c.base, 'cache', 'user') });
    const r = c.run();
    assert.equal(r.status, 0, r.stderr);
    assert.equal(r.stdout.trim(), user);
  });

  it('without a plugin, uses .claude/skills/impeccable/scripts/detect.mjs from the project root', () => {
    const c = scenario();
    const target = join(c.project, '.claude', 'skills', 'impeccable', 'scripts', 'detect.mjs');
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, '// fake detector\n');
    const r = c.run();
    assert.equal(r.status, 0, r.stderr);
    assert.equal(r.stdout.trim(), target);
  });

  it('an installPath registered without the detect.mjs on disk and nothing else: exits 1 and lists the places checked', () => {
    const c = scenario();
    mkdirSync(join(c.base, 'cache', 'empty'), { recursive: true });
    c.register({ scope: 'user', installPath: join(c.base, 'cache', 'empty') });
    const r = c.run();
    assert.equal(r.status, 1);
    assert.equal(r.stdout.trim(), '');
    assert.match(r.stderr, /Impeccable was not found/);
    assert.ok(r.stderr.includes(join(c.base, 'cache', 'empty')), `stderr without the installPath checked: ${r.stderr}`);
    assert.ok(r.stderr.includes(join(c.project, '.claude', 'skills', 'impeccable')), `stderr without the project folder: ${r.stderr}`);
  });

  it('a plugin synced from the claude.ai account (cloud thread) is found by folder', () => {
    const c = scenario();
    const target = c.detector(join(c.home, '.claude', 'plugins', 'synced', 'account-1', 'impeccable'));
    const r = c.run();
    assert.equal(r.status, 0, r.stderr);
    assert.equal(r.stdout.trim(), target);
  });

  it('an unreadable installed_plugins.json does not throw and moves on to the other places', () => {
    const c = scenario();
    writeFileSync(join(c.home, '.claude', 'plugins', 'installed_plugins.json'), '{ not json');
    const target = join(c.home, '.claude', 'skills', 'impeccable', 'scripts', 'detect.mjs');
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, '// fake detector\n');
    const r = c.run();
    assert.equal(r.status, 0, r.stderr);
    assert.equal(r.stdout.trim(), target);
  });

  it('agreement: the script path cited in the skill and in the agent exists in the plugin', () => {
    for (const f of [join(PLUGIN, 'skills', 'ui-critique', 'SKILL.md'), join(PLUGIN, 'agents', 'ui-critic.md')]) {
      const text = readFileSync(f, 'utf8');
      const m = /\$\{CLAUDE_PLUGIN_ROOT\}\/([\w./-]*find-detector\.mjs)/.exec(text);
      assert.ok(m, `${f} does not cite find-detector.mjs`);
      assert.ok(existsSync(join(PLUGIN, m[1])), `${f} cites ${m[1]}, which does not exist`);
    }
  });
});
