// The plugin's copy of the base, theme and tokens is checked against the atelier at a pinned commit.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const plugin = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const { commit } = JSON.parse(readFileSync(join(plugin, 'scripts/data/atelier.json'), 'utf8'));
const root = () => process.env.WICOMM_ATELIE ?? join(homedir(), 'Developer/Projects/wicomm-atelie');

// plugin theme/ <- atelier temas/wicomm/
const LOGOS = {
  'logo/on-light.png': 'logotipo/sobre-claro.png',
  'logo/on-dark.png': 'logotipo/sobre-escuro.png',
  'logo/symbol-on-light.png': 'logotipo/simbolo-sobre-claro.png',
};

// Reads a file of the pinned commit with git, never from the working tree.
function fromAtelier(path, { binary = false } = {}) {
  const dir = root();
  try {
    const out = execFileSync('git', ['-C', dir, 'show', `${commit}:${path}`], { maxBuffer: 1 << 26, stdio: ['ignore', 'pipe', 'pipe'] });
    return binary ? out : out.toString('utf8');
  } catch (e) {
    throw new Error(
      `Cannot read ${path} at atelier commit ${commit} in ${dir}. ` +
        `Set WICOMM_ATELIE to a checkout of ichikawacraice/wicomm-atelie, or run: git -C ${dir} fetch origin main. (${String(e.stderr ?? e.message).trim()})`,
    );
  }
}

const mine = (p) => readFileSync(join(plugin, p));
const json = (s) => JSON.parse(s);
const strip = (v, keys) =>
  Array.isArray(v) ? v.map((x) => strip(x, keys))
  : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).filter(([k]) => !keys.includes(k)).map(([k, x]) => [k, strip(x, keys)]))
  : v;

const missing = (dir, why) =>
  new Error(`Cannot use the atelier checkout in ${dir}. Set WICOMM_ATELIE to a checkout of ichikawacraice/wicomm-atelie, or run: git -C ${dir} fetch origin main. (${why})`);

// Same error contract as fromAtelier: a missing checkout explains itself, a commit off main says what to move.
function assertPinnedOnMain() {
  const dir = root();
  try {
    execFileSync('git', ['-C', dir, 'merge-base', '--is-ancestor', commit, 'origin/main'], { stdio: 'pipe' });
  } catch (e) {
    if (e.status === 1) throw new Error(`the pinned commit ${commit} is not on the atelier origin/main: move \`commit\` in scripts/data/atelier.json`);
    throw missing(dir, String(e.stderr ?? e.message).trim());
  }
}

test('the pinned commit is on the atelier main', () => assertPinnedOnMain());

test('explains a missing atelier on the ancestor check too', () => {
  const before = process.env.WICOMM_ATELIE;
  process.env.WICOMM_ATELIE = '/nonexistent';
  try {
    assert.throws(assertPinnedOnMain, (e) => e.message.includes('WICOMM_ATELIE') && e.message.includes('git -C /nonexistent fetch origin main'));
  } finally {
    if (before === undefined) delete process.env.WICOMM_ATELIE; else process.env.WICOMM_ATELIE = before;
  }
});

for (const f of ['DESIGN', 'ANATOMY', 'CONVENTIONS']) {
  test(`base/${f}.md is the atelier's, byte for byte`, () => {
    assert.equal(mine(`base/${f}.md`).toString('utf8'), fromAtelier(`base/${f}.md`));
  });
}

test('theme.tokens.json has the atelier\'s values', () => {
  assert.deepEqual(strip(json(mine('theme/theme.tokens.json')), ['$description']), strip(json(fromAtelier('temas/wicomm/tema.tokens.json')), ['$description']));
});

test('theme.json has the atelier\'s values', () => {
  const toPlugin = strip(json(fromAtelier('temas/wicomm/tema.json')), ['$schema', '$description']);
  const back = Object.fromEntries(Object.entries(LOGOS).map(([a, b]) => [b, a]));
  const mapped = json(JSON.stringify(toPlugin, (_, v) => (typeof v === 'string' && v in back ? back[v] : v)));
  assert.deepEqual(strip(json(mine('theme/theme.json')), ['$schema', '$description']), mapped);
});

test('the logo rasters are the atelier\'s', () => {
  for (const [p, a] of Object.entries(LOGOS)) {
    assert.ok(mine(`theme/${p}`).equals(fromAtelier(`temas/wicomm/${a}`, { binary: true })), `${p} differs from ${a}`);
  }
});

test('tokens-wicomm.json carries the atelier\'s variables', () => {
  assert.deepEqual(json(mine('scripts/data/tokens-wicomm.json')).variaveis, json(fromAtelier('packages/tokens/dist/tokens.json')).variaveis);
});

test('explains a missing atelier', () => {
  const before = process.env.WICOMM_ATELIE;
  process.env.WICOMM_ATELIE = '/nonexistent';
  try {
    assert.throws(() => fromAtelier('base/DESIGN.md'), (e) => e instanceof Error && e.message.includes('WICOMM_ATELIE') && e.message.includes('git -C /nonexistent fetch'));
  } finally {
    if (before === undefined) delete process.env.WICOMM_ATELIE; else process.env.WICOMM_ATELIE = before;
  }
});
