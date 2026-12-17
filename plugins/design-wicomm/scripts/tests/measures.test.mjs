// The contrast in the plugin (fix 6 of the WiControl pilot), the reading of tailwind.config and the project theme.
// The agreement of the copies with the @wicomm/* packages lives in the design system repository, where the packages live.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';

import { readColor } from '../lib/contrast.mjs';
import { readTailwindConfig } from '../lib/tailwind-config.mjs';
import { toMarkdown, measureContrast } from '../measure-contrast.mjs';
import { measureTheme } from '../lib/theme.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const OTHER = join(HERE, 'fixtures', 'themes', 'other');
const CSS = readFileSync(join(HERE, 'fixtures', 'wicontrol', 'contraste.css'), 'utf-8');

describe('measure-contrast (6): the COR-12 matrix and COR-11 without importing another package', () => {
  const m = measureContrast([CSS]);
  const r = (theme, pair) => m[theme].rows.find((l) => l.pair === pair)?.ratio;

  it('reproduces the numbers the WiControl audit measured by hand', () => {
    assert.equal(r('light', '--foreground × --accent'), 13.01);
    assert.equal(r('light', '--muted-foreground × --background'), 4.59);
    assert.equal(r('light', '--muted-foreground × --accent'), 4.01);
    assert.equal(r('light', '--primary-foreground × --primary'), 3.97);
    assert.equal(r('light', '--secondary-foreground × --secondary'), 18.69);
    assert.equal(r('dark', '--destructive × --background'), 2.95);
    assert.equal(r('light', '--ring × --background'), 1.99);
  });
  it('the ramp on the worst background, transparent (CONV-03) and the brand (MARCA-01)', () => {
    assert.deepEqual(m.light.worst['--foreground'], { ratio: 13.01, floor: 14, passes: false, background: '--accent' });
    assert.deepEqual(m.light.transparent, ['--input']);
    assert.ok(m.light.rows.filter((l) => l.rule === 'COR-11').every((l) => !l.passes), 'a transparent outline does not pass');
    assert.deepEqual(m.light.brand, { primary: '#FF012E', same: false, fromTheme: '#FF004B', theme: 'Wicomm' });
    assert.match(toMarkdown(m), /the one of theme Wicomm is #FF004B/);
  });
  it('the brand and the accepted ratio come from the theme: another theme measures its own brand, on its own floor', () => {
    const other = measureTheme(OTHER);
    assert.deepEqual(other, { id: 'outro', name: 'Outro', brand: '#0057D9', acceptedContrast: 4.5 });
    const css = ':root { --background: #FFFFFF; --primary: #0057D9; --primary-foreground: #FEFEFE; }';
    const ofOther = measureContrast([css], other).light;
    const l = ofOther.rows.find((x) => x.pair === '--primary-foreground × --primary');
    assert.equal(l.rule, 'MARCA-01');
    assert.equal(l.floor, 4.5);
    assert.equal(ofOther.brand.same, true);
    // With the default theme, the same sheet is not the brand: the pair becomes a plain COR-12.
    assert.equal(measureContrast([css]).light.rows.find((x) => x.pair === '--primary-foreground × --primary').rule, 'COR-12');
  });
  it('the command accepts --theme and flags the folder without the theme', () => {
    const sheet = join(HERE, 'fixtures', 'wicontrol', 'contraste.css');
    const script = join(HERE, '..', 'measure-contrast.mjs');
    const ok = spawnSync(process.execPath, [script, sheet, '--theme', OTHER], { encoding: 'utf-8' });
    assert.equal(ok.status, 0, ok.stderr);
    assert.match(ok.stdout, /the one of theme Outro is #0057D9/);
    const without = spawnSync(process.execPath, [script, sheet, '--theme'], { encoding: 'utf-8' });
    assert.equal(without.status, 2);
  });
  it('reads short hex and hex with alpha, rgb, hsl, the shadcn channels and oklch', () => {
    assert.deepEqual(readColor('#fff'), { hex: '#FFFFFF', alpha: 1 });
    assert.deepEqual(readColor('#0000001a'), { hex: '#000000', alpha: 26 / 255 });
    assert.deepEqual(readColor('rgb(255 0 0 / 50%)'), { hex: '#FF0000', alpha: 0.5 });
    assert.deepEqual(readColor('hsl(0, 100%, 50%)'), { hex: '#FF0000', alpha: 1 });
    assert.deepEqual(readColor('0 0% 100%'), { hex: '#FFFFFF', alpha: 1 });
    assert.deepEqual(readColor('oklch(1 0 0)'), { hex: '#FFFFFF', alpha: 1 });
    assert.equal(readColor('oklch(0.628 0.2577 29.23)').hex, '#FF0000');
    assert.deepEqual(readColor('var(--a)', { '--a': '#000' }), { hex: '#000000', alpha: 1 });
    assert.equal(readColor('linear-gradient(red, blue)'), null);
  });
  it('the script exits 2 without a sheet and writes the matrix with one', () => {
    const script = join(HERE, '..', 'measure-contrast.mjs');
    assert.equal(spawnSync('node', [script], { encoding: 'utf-8' }).status, 2);
    const ok = spawnSync('node', [script, join(HERE, 'fixtures', 'wicontrol', 'contraste.css')], { encoding: 'utf-8' });
    assert.equal(ok.status, 0, ok.stderr);
    assert.match(ok.stdout, /Dark theme|Theme dark/);
  });
});

describe('readTailwindConfig', () => {
  it('reads the literal without executing it: a quoted key, a comment, DEFAULT, a spread and a list', () => {
    const c = readTailwindConfig(`module.exports = { theme: { /* x */ colors: { 'brand': { DEFAULT: "hsl(var(--b) / <alpha-value>)", fg: 'var(--bf)' }, ...others, gray: colors.gray }, extend: { borderRadius: { DEFAULT: '4px' }, transitionTimingFunction: { soft: 'cubic-bezier(.2,0,0,1)' } } }, darkMode: 'media' }`);
    assert.deepEqual(c.colors, { brand: 'hsl(var(--b) / <alpha-value>)', 'brand-fg': 'var(--bf)', gray: 'colors.gray' });
    assert.deepEqual(c.withoutAlpha, ['brand-fg']);
    assert.deepEqual(c.radii, { '': '4px' }, 'DEFAULT becomes the name without a suffix (`rounded`)');
    assert.deepEqual(c.motion, [{ where: 'transitionTimingFunction.soft', type: 'curve', value: 'cubic-bezier(.2,0,0,1)' }]);
    assert.equal(c.darkMode, "'media'");
  });
});

// These cases read the prose of the skill, the agent and the commands: their regexes follow the prose wording.
describe('the skill, the agent and the commands say the same thing (fixes 7, 19, 21 and the audit path)', () => {
  const read = (rel) => readFileSync(join(HERE, '..', '..', rel), 'utf-8');
  const skill = read('skills/audit-project/SKILL.md');
  const agent = read('agents/pattern-auditor.md');

  it('(7) the score from reading code is accepted and marked, and the agent without a browser gives it', () => {
    assert.match(skill, /source \(screen \| code\)/, 'the Source column in the delivery format');
    assert.match(skill, /from reading the code/);
    assert.match(agent, /from reading the code/);
    assert.doesNotMatch(agent, /nota de tela sem a tela à vista|screen score without the screen in view/, 'the old contradiction is gone');
    assert.match(agent, /Never present it as a score of a seen screen/, 'the agent states the rule that replaced it');
  });
  it('(19) density by route: the skill says how to decide, the critique and the review read the key', () => {
    assert.match(skill, /decide \*\*per route\*\*/);
    for (const s of ['skills/ui-critique/SKILL.md', 'skills/ui-architecture-review/SKILL.md', 'skills/standardization-plan/SKILL.md']) assert.match(read(s), /densidadePorRota/, s);
  });
  it('(19b) whoever judges the screen asks density.mjs for the density and knows the DESIGN.md section (F670)', () => {
    const runs = /node "\$\{CLAUDE_PLUGIN_ROOT\}\/scripts\/density\.mjs" <root> <screen route> --from <screen file>/;
    const section = /the `density` section of the project's `DESIGN\.md`/;
    // The ruler bites: the text from before F670 does not pass it.
    assert.doesNotMatch('Read `densidade` and `densidadePorRota` from design/design-system.json', runs);
    assert.ok(existsSync(join(HERE, '..', 'density.mjs')), 'the script the skills tell to run exists');
    for (const s of ['skills/ui-critique/SKILL.md', 'skills/ui-architecture-review/SKILL.md', 'agents/ui-critic.md', 'agents/designer.md']) {
      const t = read(s);
      assert.ok(t.length > 0, s);
      assert.match(t, runs, s);
      assert.match(t, section, s);
    }
  });
  it('(21) a route without an archetype brings the closest one next to the "none"', () => {
    assert.match(skill, /none \(closest: /);
  });
  it('the plan accepts the audit at any path and writes one slice per file', () => {
    assert.match(read('skills/standardization-plan/SKILL.md'), /the path the person gives/);
    assert.match(read('skills/standardization-plan/SKILL.md'), /one slice per file/);
    assert.match(read('commands/standardize.md'), /in any folder/);
  });
  it('the skills install @wicomm/* from the public npm, by name, without GitHub Packages (F357)', () => {
    const oldRegistry = /@wicomm-projects|npm\.pkg\.github\.com|NODE_AUTH_TOKEN|read:packages/;
    // The ruler bites: the text from before the swap would be caught.
    assert.match('npm install @wicomm/tokens@npm:@wicomm-projects/tokens', oldRegistry);
    assert.match('@wicomm-projects:registry=https://npm.pkg.github.com', oldRegistry);
    for (const name of ['new-project', 'standardization-plan', 'update-system']) {
      const t = read(`skills/${name}/SKILL.md`);
      const installs = [...t.matchAll(/npm (?:install|i) ([^`\n]+)/g)].map((m) => m[1]).filter((a) => /@wicomm\//.test(a));
      assert.ok(installs.length > 0, `${name}: no @wicomm/* installation found`);
      for (const a of installs) assert.match(a, /@wicomm\/tokens(?:@<version>)?\s+@wicomm\/guardas/, `${name}: ${a}`);
      // update-system cites the old registry only to migrate away from it.
      const withoutMigration = name === 'update-system' ? t.replace(/\*\*Project installed from GitHub Packages\*\*[^\n]*/, '') : t;
      assert.doesNotMatch(withoutMigration, oldRegistry, name);
    }
  });
  it('the scripts the skill tells to run exist', () => {
    for (const m of skill.matchAll(/scripts\/([\w/-]+\.mjs)/g)) assert.ok(readFileSync(join(HERE, '..', m[1])), m[1]);
  });
});

describe('drift and contrast measure against the project theme (F345)', async () => {
  const { cpSync, mkdtempSync, realpathSync, rmSync, writeFileSync } = await import('node:fs');
  const { tmpdir } = await import('node:os');
  const { projectReference, projectTokens } = await import('../measure-drift.mjs');
  const { DEFAULT_THEME, projectTheme } = await import('../lib/theme.mjs');
  /** A project with `design/theme/` copied from the default and the brand swapped. */
  const withTheme = (color, dir = 'theme', files = ['theme.json', 'theme.tokens.json']) => {
    const r = realpathSync(mkdtempSync(join(tmpdir(), 'design-system-theme-')));
    cpSync(DEFAULT_THEME, join(r, 'design', dir), { recursive: true });
    const tokens = join(r, 'design', dir, files[1]);
    const t = JSON.parse(readFileSync(tokens, 'utf-8'));
    t.marca.cor.$value = color;
    writeFileSync(tokens, JSON.stringify(t));
    return r;
  };

  it('without design/theme/, the reference is that of the default theme', () => {
    const r = realpathSync(mkdtempSync(join(tmpdir(), 'design-system-theme-')));
    assert.equal(projectReference(r).light['--primary'], projectTheme(r).brand);
    rmSync(r, { recursive: true, force: true });
  });

  it('with design/theme/, the brand color comes from it, and the project that uses it does not drift', () => {
    const r = withTheme('#0055FF');
    assert.equal(projectTheme(r).brand, '#0055FF');
    const ref = projectReference(r);
    assert.equal(ref.light['--primary'], '#0055FF');
    assert.equal(ref.dark['--ring'], '#0055FF');
    const sheets = [{ text: ':root { --primary: #0055FF; --ring: #0055FF; --chart-1: #0055FF; }' }];
    assert.deepEqual(projectTokens(sheets, [], '', ref).differences, []);
    assert.equal(projectTokens(sheets, [], '', projectReference(DEFAULT_THEME)).differences.length > 0, true, 'against the default, the swapped brand drifts');
    rmSync(r, { recursive: true, force: true });
  });

  it('a project that applied the theme under the old names (design/tema/tema.json) still has its theme read', () => {
    const r = realpathSync(mkdtempSync(join(tmpdir(), 'design-system-theme-')));
    cpSync(DEFAULT_THEME, join(r, 'design', 'tema'), { recursive: true });
    for (const [from, to] of [['theme.json', 'tema.json'], ['theme.tokens.json', 'tema.tokens.json']]) cpSync(join(r, 'design', 'tema', from), join(r, 'design', 'tema', to));
    for (const f of ['theme.json', 'theme.tokens.json']) rmSync(join(r, 'design', 'tema', f));
    const tokens = join(r, 'design', 'tema', 'tema.tokens.json');
    const t = JSON.parse(readFileSync(tokens, 'utf-8'));
    t.marca.cor.$value = '#00AA55';
    writeFileSync(tokens, JSON.stringify(t));
    assert.equal(projectTheme(r).brand, '#00AA55');
    rmSync(r, { recursive: true, force: true });
  });
});
