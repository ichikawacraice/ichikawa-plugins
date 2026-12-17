// The opt-in critique gate (Q13): with `bloqueio: true`, Stop holds the turn once when the screens changed after the
// ui-critic saw them. It must never trap a session. Every case runs the script end to end in temporary repositories.
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { after, describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';

const SCRIPT = join(dirname(fileURLToPath(import.meta.url)), '..', 'critique-gate.mjs');
const HOOKS = join(dirname(fileURLToPath(import.meta.url)), '..', 'hooks.json');

const temporaries = [];
after(() => temporaries.forEach((d) => rmSync(d, { recursive: true, force: true })));
const folder = (name) => {
  const d = realpathSync(mkdtempSync(join(tmpdir(), `design-wicomm-gate-${name}-`)));
  temporaries.push(d);
  return d;
};
const git = (cwd, ...args) => execFileSync('git', ['-C', cwd, '-c', 'user.name=t', '-c', 'user.email=t@t', ...args], { encoding: 'utf-8', stdio: ['ignore', 'pipe', 'pipe'] });
const write = (root, rel, text) => {
  mkdirSync(join(root, rel, '..'), { recursive: true });
  writeFileSync(join(root, rel), text);
};
/** An account with nothing saved, so the machine settings do not leak into the test. */
const home = folder('home');
const env = { ...process.env, HOME: home, USERPROFILE: home, CLAUDE_CONFIG_DIR: join(home, '.claude') };

/** A clone with `origin/HEAD`, the project file and a committed screen. `origin: false` gives a repo without a remote; `bloqueio: null` leaves the key out. */
function project({ bloqueio = true, origin = true, develop = false } = {}) {
  const seed = folder('seed');
  git(seed, 'init', '-q', '-b', 'main');
  write(seed, 'design/design-system.json', JSON.stringify(bloqueio === null ? { pasta: 'web' } : { pasta: 'web', bloqueio }));
  write(seed, 'web/A.tsx', 'export const A = 1;\n');
  git(seed, 'add', '.');
  git(seed, 'commit', '-q', '-m', 'seed');
  if (develop) {
    // unreleased work on the trunk: a screen commit that `main` (origin/HEAD) does not have
    git(seed, 'switch', '-q', '-c', 'develop');
    write(seed, 'web/D.tsx', 'export const D = 1;\n');
    git(seed, 'add', '.');
    git(seed, 'commit', '-q', '-m', 'develop work');
    git(seed, 'switch', '-q', 'main');
  }
  if (!origin) return seed;
  const work = join(folder('work'), 'w');
  execFileSync('git', ['clone', '-q', seed, work]);
  return work;
}
const run = (cwd, event) =>
  spawnSync('node', [SCRIPT], { input: typeof event === 'string' ? event : JSON.stringify({ cwd, ...event }), encoding: 'utf-8', timeout: 15_000, killSignal: 'SIGKILL', env });
const stop = (cwd, extra = {}) => run(cwd, { hook_event_name: 'Stop', stop_hook_active: false, ...extra });
const critic = (cwd) => run(cwd, { hook_event_name: 'PostToolUse', tool_name: 'Agent', tool_input: { subagent_type: 'design-wicomm:ui-critic' } });
const passes = (r) => {
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.stdout, '');
};
const holds = (r) => {
  assert.equal(r.status, 0, r.stderr);
  const out = JSON.parse(r.stdout);
  assert.equal(out.decision, 'block');
  assert.match(out.reason, /ui-critic/);
};

describe('critique-gate — Stop waits for the critic once', () => {
  it('Stop holds once when screens changed after the critique', () => {
    const p = project();
    write(p, 'web/A.tsx', 'export const A = 2;\n');
    passes(critic(p));
    passes(stop(p));
    write(p, 'web/B.tsx', 'export const B = 1;\n');
    holds(stop(p));
    passes(stop(p)); // the same snapshot never holds twice
    write(p, 'web/B.tsx', 'export const B = 2;\n');
    holds(stop(p)); // new work, new snapshot
  });
  it('Stop holds when the screens changed and the critic never ran', () => {
    const p = project();
    write(p, 'web/A.tsx', 'export const A = 2;\n');
    holds(stop(p));
  });
  it('a develop trunk is the base, even when origin/HEAD points at main', () => {
    const p = project({ develop: true });
    assert.equal(git(p, 'rev-parse', '--abbrev-ref', 'origin/HEAD').trim(), 'origin/main');
    git(p, 'switch', '-q', '-c', 'feature', 'origin/develop');
    passes(stop(p)); // develop's screen commit is not this session's work
    write(p, 'web/D.tsx', 'export const D = 2;\n');
    holds(stop(p));
  });
  it('a repo with only origin/main still holds', () => {
    const p = project();
    git(p, 'remote', 'set-head', 'origin', '-d');
    write(p, 'web/A.tsx', 'export const A = 2;\n');
    holds(stop(p));
  });
  it('the state keeps the other worktrees and a broken state is never overwritten', () => {
    const p = project();
    const file = join(git(p, 'rev-parse', '--path-format=absolute', '--git-common-dir').trim(), 'design-wicomm-critique.json');
    writeFileSync(file, JSON.stringify({ '/another/worktree': { critiqued: 'x' } }));
    write(p, 'web/A.tsx', 'export const A = 2;\n');
    passes(critic(p));
    const state = JSON.parse(readFileSync(file, 'utf-8'));
    assert.deepEqual(state['/another/worktree'], { critiqued: 'x' });
    assert.match(state[p].critiqued, /^[0-9a-f]{64}$/);
    writeFileSync(file, '{ torn');
    passes(critic(p));
    assert.equal(readFileSync(file, 'utf-8'), '{ torn');
  });
  it('hooks.json registers the gate on PostToolUse (Agent|Task) and on Stop', () => {
    const hooks = JSON.parse(readFileSync(HOOKS, 'utf-8')).hooks;
    const runsGate = (entries) => entries.some((e) => e.hooks.some((h) => h.command.includes('hooks/critique-gate.mjs')));
    assert.ok(runsGate(hooks.PostToolUse.filter((e) => e.matcher === 'Agent|Task')));
    assert.ok(runsGate(hooks.Stop));
  });
  it('Stop passes on stop_hook_active', () => {
    const p = project();
    write(p, 'web/A.tsx', 'export const A = 2;\n');
    passes(stop(p, { stop_hook_active: true }));
  });
  it('Stop passes when the critic saw this snapshot', () => {
    const p = project();
    write(p, 'web/A.tsx', 'export const A = 2;\n');
    git(p, 'commit', '-qam', 'work');
    passes(critic(p));
    passes(stop(p));
  });
  it('Stop passes with bloqueio off', () => {
    for (const bloqueio of [null, false]) {
      const p = project({ bloqueio });
      write(p, 'web/A.tsx', 'export const A = 2;\n');
      passes(stop(p));
    }
  });
  it('Stop passes when nothing on screen changed (a test or a doc is not a screen)', () => {
    const p = project();
    write(p, 'web/A.test.tsx', 'test');
    write(p, 'docs/x.md', 'doc');
    passes(stop(p));
  });
  it('a subagent that is not the critic records nothing', () => {
    const p = project();
    write(p, 'web/A.tsx', 'export const A = 2;\n');
    passes(run(p, { hook_event_name: 'PostToolUse', tool_name: 'Agent', tool_input: { subagent_type: 'designer' } }));
    holds(stop(p));
  });
});

describe('critique-gate — errors never hold the turn', () => {
  it('errors never hold the turn: outside a git repo, without origin, with unreadable state', () => {
    const outside = folder('outside');
    write(outside, 'design/design-system.json', JSON.stringify({ pasta: 'web', bloqueio: true }));
    write(outside, 'web/A.tsx', 'x');
    passes(stop(outside));

    const lonely = project({ origin: false });
    write(lonely, 'web/A.tsx', 'export const A = 2;\n');
    passes(stop(lonely));

    const p = project();
    write(p, 'web/A.tsx', 'export const A = 2;\n');
    writeFileSync(join(git(p, 'rev-parse', '--path-format=absolute', '--git-common-dir').trim(), 'design-wicomm-critique.json'), '{ broken');
    passes(stop(p));

    const broken = project();
    write(broken, 'design/design-system.json', '{ broken');
    passes(stop(broken));

    passes(run(p, '{ not json'));
  });
});
