// Density per route: the three sources (design-system.json / wicomm.json and the `density` section of DESIGN.md),
// precedence per key, route matching, `--from`, ambiguity and the invalid table. All in a temporary folder.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { after, describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';

import { densityOfRoute, projectDensity, readDensityTable } from '../density.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const SCRIPT = join(HERE, '..', 'density.mjs');
const tempDirs = [];
after(() => { for (const d of tempDirs) rmSync(d, { recursive: true, force: true }); });
const folder = (name) => { const d = realpathSync(mkdtempSync(join(tmpdir(), `density-${name}-`))); tempDirs.push(d); return d; };
const write = (root, rel, text) => { mkdirSync(dirname(join(root, rel)), { recursive: true }); writeFileSync(join(root, rel), text); };
const json = (root, rel, obj) => write(root, rel, JSON.stringify(obj));

const TABLE = '| Route | Density |\n|---|---|\n| `/builder/*` | site |\n| `*` | instrumento |\n';
const SECTION = `# Design\n\n<a id="density"></a>\n## Density\n\n${TABLE}`;
const NO_ANCHOR = `# Design\n\n## Density\n\n${TABLE}`;

describe('readDensityTable', () => {
  it('reads the rows in order: * becomes the project density, the rest the map', () => {
    const t = readDensityTable(SECTION);
    assert.ok(t, 'the table should be read');
    assert.equal(t.density, 'instrumento');
    assert.deepEqual(Object.keys(t.densityByRoute), ['/builder/*']);
    assert.equal(t.densityByRoute['/builder/*'], 'site');
    assert.deepEqual(t.invalid, []);
  });

  it('without the anchor it does not count (and the same text with the anchor does)', () => {
    assert.ok(readDensityTable(SECTION), 'with the anchor the table is read');
    assert.equal(readDensityTable(NO_ANCHOR), null);
  });

  it('optional backtick, case-insensitive header, density is the first word in lowercase', () => {
    const t = readDensityTable('<a id="density"></a>\n## D\n\n| ROUTE | density |\n|---|---|\n| /a | Site (marketing) |\n| * | INSTRUMENTO |\n');
    assert.ok(t);
    assert.equal(t.densityByRoute['/a'], 'site');
    assert.equal(t.density, 'instrumento');
  });

  it('reads the old Portuguese anchor and columns (projects stamped before the translation)', () => {
    const t = readDensityTable('<a id="densidade"></a>\n## Densidade\n\n| Rota | Densidade |\n|---|---|\n| `/a` | site |\n| `*` | instrumento |\n');
    assert.ok(t);
    assert.equal(t.density, 'instrumento');
    assert.equal(t.densityByRoute['/a'], 'site');
  });

  it('a table without rows or without the columns is null; the section ends at the next heading of equal or higher level', () => {
    assert.equal(readDensityTable('<a id="density"></a>\n## D\n\n| Route | Density |\n|---|---|\n'), null);
    assert.equal(readDensityTable('<a id="density"></a>\n## D\n\n| Route | Other |\n|---|---|\n| `*` | site |\n'), null);
    assert.equal(readDensityTable(`<a id="density"></a>\n## D\n\ntext\n\n## Other\n\n${TABLE}`), null);
    assert.ok(readDensityTable(`<a id="density"></a>\n## D\n\n### Sub\n\n${TABLE}`), 'a lower-level heading does not end it');
  });

  it('a value outside instrumento|site comes in anyway and the pattern goes into invalid', () => {
    const t = readDensityTable('<a id="density"></a>\n## D\n\n| Route | Density |\n|---|---|\n| `/x` | denso |\n| `*` | site |\n');
    assert.ok(t);
    assert.equal(t.densityByRoute['/x'], 'denso');
    assert.deepEqual(t.invalid, ['/x']);
  });
});

describe('densityOfRoute', () => {
  const decl = (byRoute, density = 'instrumento') => ({ density, densityByRoute: byRoute });

  it('the first key that matches wins, in table order', () => {
    const d = decl({ '/a/*': 'site', '/a/b': 'instrumento' });
    const r = densityOfRoute(d, '/a/b');
    assert.equal(r.density, 'site');
    assert.equal(r.rule, '/a/*');
    const reversed = densityOfRoute(decl({ '/a/b': 'instrumento', '/a/*': 'site' }), '/a/b');
    assert.equal(reversed.density, 'instrumento');
    assert.equal(reversed.rule, '/a/b');
  });

  it('/x/* matches /x and /x/y/z and does not match /xy', () => {
    const d = decl({ '/x/*': 'site' });
    assert.equal(densityOfRoute(d, '/x').density, 'site');
    assert.equal(densityOfRoute(d, '/x/y/z').density, 'site');
    const outside = densityOfRoute(d, '/xy');
    assert.equal(outside.density, 'instrumento');
    assert.equal(outside.rule, null);
  });

  it('a regex character in the route is literal', () => {
    const d = decl({ '/a.b': 'site', '/c(1)': 'site', '/d+': 'site' });
    assert.equal(densityOfRoute(d, '/a.b').density, 'site');
    assert.equal(densityOfRoute(d, '/aXb').rule, null);
    assert.equal(densityOfRoute(d, '/c(1)').density, 'site');
    assert.equal(densityOfRoute(d, '/c1').rule, null);
    assert.equal(densityOfRoute(d, '/d+').rule, '/d+');
    assert.equal(densityOfRoute(d, '/dd').rule, null);
  });

  it('* in the middle matches any sequence, including /', () => {
    const r = densityOfRoute(decl({ '/a/*/edit': 'site' }), '/a/1/2/edit');
    assert.equal(r.density, 'site');
    assert.equal(r.rule, '/a/*/edit');
  });

  it('with no match or no route, the project density applies; so does a missing map', () => {
    assert.deepEqual(densityOfRoute(decl({ '/a': 'site' }), '/b'), { density: 'instrumento', rule: null });
    assert.deepEqual(densityOfRoute(decl({ '/a': 'site' }), undefined), { density: 'instrumento', rule: null });
    assert.deepEqual(densityOfRoute({ density: 'site', densityByRoute: null }, '/a'), { density: 'site', rule: null });
  });
});

describe('projectDensity: each source alone', () => {
  it('design/design-system.json', () => {
    const root = folder('json');
    json(root, 'design/design-system.json', { densidade: 'site', densidadePorRota: { '/app/*': 'instrumento' } });
    const p = projectDensity(root);
    assert.equal(p.density, 'site');
    assert.deepEqual(p.densityByRoute, { '/app/*': 'instrumento' });
    assert.equal(p.source.density, 'design/design-system.json');
    assert.equal(p.source.densityByRoute, 'design/design-system.json');
    assert.deepEqual(p.warnings, []);
  });

  it('old design/wicomm.json', () => {
    const root = folder('wicomm');
    json(root, 'design/wicomm.json', { densidade: 'instrumento', densidadePorRota: { '/site/*': 'site' } });
    const p = projectDensity(root);
    assert.equal(p.density, 'instrumento');
    assert.deepEqual(p.densityByRoute, { '/site/*': 'site' });
    assert.equal(p.source.density, 'design/wicomm.json');
    assert.equal(p.source.densityByRoute, 'design/wicomm.json');
  });

  it('.claude/kit.json does not count: the plugin does not depend on the old kit', () => {
    const root = folder('kit');
    json(root, '.claude/kit.json', { design: { densidade: 'site' } });
    assert.equal(projectDensity(root).density, null);
  });

  it('DESIGN.md at the root', () => {
    const root = folder('root');
    write(root, 'DESIGN.md', SECTION);
    const p = projectDensity(root);
    assert.equal(p.density, 'instrumento');
    assert.deepEqual(p.densityByRoute, { '/builder/*': 'site' });
    assert.equal(p.source.density, 'DESIGN.md#density');
    assert.equal(p.source.densityByRoute, 'DESIGN.md#density');
  });

  it('DESIGN.md in design/', () => {
    const root = folder('design');
    write(root, 'design/DESIGN.md', SECTION);
    const p = projectDensity(root);
    assert.equal(p.density, 'instrumento');
    assert.equal(p.source.density, 'design/DESIGN.md#density');
  });

  it('DESIGN.md in packages/front/ by the scan', () => {
    const root = folder('varredura');
    write(root, 'packages/front/DESIGN.md', SECTION);
    write(root, 'node_modules/x/DESIGN.md', SECTION.replace('instrumento', 'site'));
    write(root, '.hidden/DESIGN.md', SECTION.replace('instrumento', 'site'));
    const p = projectDensity(root);
    assert.equal(p.density, 'instrumento');
    assert.equal(p.source.densityByRoute, 'packages/front/DESIGN.md#density');
    assert.deepEqual(p.warnings, []);
  });

  it('the scan stops at level 3 below the root', () => {
    const root = folder('fundo');
    write(root, 'a/b/c/DESIGN.md', SECTION);
    assert.equal(projectDensity(root).density, 'instrumento', 'level 3 counts');
    const deep = folder('fundo4');
    write(deep, 'a/b/c/d/DESIGN.md', SECTION);
    const p = projectDensity(deep);
    assert.equal(p.density, null);
  });

  it('DESIGN.md listed in fontes (counts before the scan)', () => {
    const root = folder('fontes');
    json(root, 'design/design-system.json', { fontes: ['packages/front/DESIGN.md', 'outro.css'] });
    write(root, 'packages/front/DESIGN.md', SECTION);
    write(root, 'apps/mobile/DESIGN.md', SECTION.replace('instrumento', 'site'));
    const p = projectDensity(root);
    assert.equal(p.density, 'instrumento');
    assert.equal(p.source.density, 'packages/front/DESIGN.md#density');
    assert.deepEqual(p.warnings, []);
  });

  it('--from: the first DESIGN.md going up from the file folder, including the root', () => {
    const root = folder('de');
    write(root, 'packages/front/DESIGN.md', SECTION);
    write(root, 'packages/front/src/pages/a.tsx', '');
    write(root, 'DESIGN.md', SECTION.replace('instrumento', 'site'));
    const p = projectDensity(root, { from: 'packages/front/src/pages/a.tsx' });
    assert.equal(p.density, 'instrumento');
    assert.equal(p.source.density, 'packages/front/DESIGN.md#density');
    const abs = projectDensity(root, { from: join(root, 'packages/front/src/pages/a.tsx') });
    assert.equal(abs.source.density, 'packages/front/DESIGN.md#density');
    const atRoot = projectDensity(root, { from: 'outra/pasta/b.tsx' });
    assert.equal(atRoot.density, 'site');
    assert.equal(atRoot.source.density, 'DESIGN.md#density');
  });

  it('the DESIGN.md from fontes counts even without a table, does not fall to the scan and warns', () => {
    const root = folder('fontes-sem-tabela');
    json(root, 'design/design-system.json', { fontes: ['packages/front/DESIGN.md'] });
    write(root, 'packages/front/DESIGN.md', '# Text only\n');
    write(root, 'apps/mobile/DESIGN.md', SECTION);
    const p = projectDensity(root);
    assert.equal(p.density, null);
    assert.equal(p.densityByRoute, null);
    assert.equal(p.warnings.length, 1);
    assert.match(p.warnings[0], /packages\/front\/DESIGN\.md.*does not have the density section/);
  });

  it('--from: a DESIGN.md without the section on the way does not end the search; it goes up to the one with the table', () => {
    const root = folder('de-sombra');
    write(root, 'DESIGN.md', SECTION);
    write(root, 'packages/front/DESIGN.md', '# Colors only\n');
    const p = projectDensity(root, { from: 'packages/front/src/b.tsx' });
    assert.equal(p.density, 'instrumento');
    assert.equal(p.source.density, 'DESIGN.md#density');
    assert.deepEqual(p.warnings, []);
  });

  it('--from: with no DESIGN.md with a table going up, the scan applies', () => {
    const root = folder('de-varre');
    write(root, 'packages/front/DESIGN.md', '# Text only\n');
    write(root, 'apps/mobile/DESIGN.md', SECTION);
    const p = projectDensity(root, { from: 'packages/front/a.tsx' });
    assert.equal(p.density, 'instrumento');
    assert.equal(p.source.density, 'apps/mobile/DESIGN.md#density');
  });

  it('--from absolute by the real path works with the root passed as a symlink', () => {
    const real = folder('link-real');
    write(real, 'packages/front/DESIGN.md', SECTION);
    write(real, 'packages/admin/DESIGN.md', SECTION.replace('instrumento', 'site'));
    const link = join(folder('link-pai'), 'projeto');
    // 'junction': on Windows, a folder link without admin or Developer Mode (a plain symlink gives EPERM); elsewhere, ignored.
    symlinkSync(real, link, 'junction');
    const p = projectDensity(link, { from: join(real, 'packages/front/a.tsx') });
    assert.equal(p.density, 'instrumento');
    assert.equal(p.source.density, 'packages/front/DESIGN.md#density');
    assert.deepEqual(p.warnings, []);
  });

  it('with nothing declared: all null', () => {
    const root = folder('nada');
    write(root, 'DESIGN.md', NO_ANCHOR);
    const p = projectDensity(root);
    assert.equal(p.density, null);
    assert.equal(p.densityByRoute, null);
    assert.deepEqual(p.source, { density: null, densityByRoute: null });
  });
});

describe('projectDensity: precedence and ambiguity', () => {
  it('per key: the json says the density and the DESIGN.md says the routes, each with its own source', () => {
    const root = folder('chave');
    json(root, 'design/design-system.json', { densidade: 'site' });
    write(root, 'packages/front/DESIGN.md', SECTION);
    const p = projectDensity(root);
    assert.equal(p.density, 'site');
    assert.equal(p.source.density, 'design/design-system.json');
    assert.deepEqual(p.densityByRoute, { '/builder/*': 'site' });
    assert.equal(p.source.densityByRoute, 'packages/front/DESIGN.md#density');
  });

  it('the json with densidadePorRota beats the table', () => {
    const root = folder('vence');
    json(root, 'design/design-system.json', { densidadePorRota: { '/builder/*': 'instrumento' } });
    write(root, 'DESIGN.md', SECTION);
    const p = projectDensity(root);
    assert.deepEqual(p.densityByRoute, { '/builder/*': 'instrumento' });
    assert.equal(p.source.densityByRoute, 'design/design-system.json');
    assert.equal(p.density, 'instrumento');
    assert.equal(p.source.density, 'DESIGN.md#density');
  });

  it('the new one beats the old one; the source is the file that said it', () => {
    const root = folder('ordem');
    json(root, 'design/design-system.json', { densidade: 'site' });
    json(root, 'design/wicomm.json', { densidade: 'instrumento', densidadePorRota: { '/a': 'site' } });
    const p = projectDensity(root);
    assert.equal(p.density, 'site');
    assert.equal(p.source.density, 'design/design-system.json');
    assert.deepEqual(p.densityByRoute, { '/a': 'site' });
    assert.equal(p.source.densityByRoute, 'design/wicomm.json');
  });

  it('two DESIGN.md with a table: none counts and the warning lists both paths; with `from` it resolves', () => {
    const root = folder('dois');
    write(root, 'packages/front/DESIGN.md', SECTION);
    write(root, 'apps/admin/DESIGN.md', SECTION.replace('instrumento', 'site'));
    const p = projectDensity(root);
    assert.equal(p.density, null);
    assert.equal(p.densityByRoute, null);
    assert.ok(p.warnings.length > 0, 'should warn');
    const aviso = p.warnings.join('\n');
    assert.match(aviso, /packages\/front\/DESIGN\.md/);
    assert.match(aviso, /apps\/admin\/DESIGN\.md/);
    assert.match(aviso, /--from/);
    const r = projectDensity(root, { from: 'apps/admin/src/x.tsx' });
    assert.equal(r.density, 'site');
    assert.deepEqual(r.warnings, []);
  });

  it('a DESIGN.md without the anchor does not count in the scan, and the same file with the anchor does', () => {
    const root = folder('ancora');
    write(root, 'packages/front/DESIGN.md', SECTION);
    write(root, 'apps/admin/DESIGN.md', NO_ANCHOR.replace('instrumento', 'site'));
    const p = projectDensity(root);
    assert.equal(p.density, 'instrumento', 'the one without the anchor creates no ambiguity');
    assert.deepEqual(p.warnings, []);
    write(root, 'apps/admin/DESIGN.md', SECTION.replace('instrumento', 'site'));
    const q = projectDensity(root);
    assert.equal(q.density, null, 'with the anchor, the same file counts and creates the ambiguity');
    assert.ok(q.warnings.length > 0);
  });

  it('an invalid value in the table becomes a warning, without breaking', () => {
    const root = folder('invalida');
    write(root, 'DESIGN.md', '<a id="density"></a>\n## D\n\n| Route | Density |\n|---|---|\n| `/x/*` | denso |\n| `*` | instrumento |\n');
    const p = projectDensity(root);
    assert.equal(p.densityByRoute['/x/*'], 'denso');
    assert.ok(p.warnings.length > 0, 'should warn');
    assert.match(p.warnings.join('\n'), /\/x\/\*/);
  });
});

describe('CLI', () => {
  const run = (...args) => spawnSync(process.execPath, [SCRIPT, ...args], { encoding: 'utf-8', timeout: 20000, killSignal: 'SIGKILL' });

  it('--json prints the project result, the route and forRoute', () => {
    const root = folder('cli-json');
    write(root, 'packages/front/DESIGN.md', SECTION);
    const r = run(root, '/builder/new', '--json');
    assert.equal(r.status, 0, r.stderr);
    assert.ok(r.stdout.length > 0);
    const j = JSON.parse(r.stdout);
    assert.equal(j.density, 'instrumento');
    assert.equal(j.route, '/builder/new');
    assert.deepEqual(j.forRoute, { density: 'site', rule: '/builder/*' });
    assert.equal(j.source.densityByRoute, 'packages/front/DESIGN.md#density');
    const sem = JSON.parse(run(root, '--json').stdout);
    assert.equal('forRoute' in sem, false);
  });

  it('--from selects the DESIGN.md', () => {
    const root = folder('cli-de');
    write(root, 'packages/front/DESIGN.md', SECTION);
    write(root, 'apps/admin/DESIGN.md', SECTION.replace('instrumento', 'site'));
    const j = JSON.parse(run(root, '--from', 'apps/admin/x.tsx', '--json').stdout);
    assert.equal(j.density, 'site');
  });

  it('markdown: density, source, routes and the route line', () => {
    const root = folder('cli-md');
    write(root, 'packages/front/DESIGN.md', SECTION);
    const r = run(root, '/builder/new');
    assert.equal(r.status, 0, r.stderr);
    assert.ok(r.stdout.length > 0);
    assert.match(r.stdout, /instrumento/);
    assert.match(r.stdout, /packages\/front\/DESIGN\.md#density/);
    assert.match(r.stdout, /Route `\/builder\/new`: site \(rule `\/builder\/\*`\)/);
    const rest = run(root, '/outra');
    assert.match(rest.stdout, /Route `\/outra`: instrumento \(project density\)/);
  });

  it('markdown with nothing declared says the decide-per-route sentence', () => {
    const root = folder('cli-nada');
    const r = run(root);
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stdout, /Density not declared \(neither design\/design-system\.json nor the `density` section of a DESIGN\.md\): decide per route and mark it \*assumed, to confirm\*\./);
  });

  it('warnings go at the end of the markdown', () => {
    const root = folder('cli-aviso');
    write(root, 'a/DESIGN.md', SECTION);
    write(root, 'b/DESIGN.md', SECTION);
    const r = run(root);
    assert.match(r.stdout, /a\/DESIGN\.md/);
    assert.match(r.stdout, /--from/);
  });

  it('without a root, or with a root that does not exist, exits with status 2 and usage on stderr', () => {
    const sem = run();
    assert.equal(sem.status, 2);
    assert.ok(sem.stderr.length > 0);
    assert.match(sem.stderr, /usage: node density\.mjs/);
    const missing = run(join(tmpdir(), 'density-does-not-exist-xyz'));
    assert.equal(missing.status, 2);
  });
});
