// The skill scripts: drift (audit-project), stamped base (new-project, update-system) and status.
// Run: npm test at the repository root. Everything in a temporary folder.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { after, describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';

import { FILES, PLUGIN_BASE, update, stamp, gitMergeFile, hash, baseVersion, versionOf } from '../project-base.mjs';
import { toMarkdown as statusMd, status, scores } from '../status.mjs';
import { measure, measureProject } from '../measure-drift.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const temporaries = [];
after(() => { for (const d of temporaries) rmSync(d, { recursive: true, force: true }); });
const folder = (name) => { const d = realpathSync(mkdtempSync(join(tmpdir(), `wicomm-${name}-`))); temporaries.push(d); return d; };
const write = (root, rel, text) => { mkdirSync(dirname(join(root, rel)), { recursive: true }); writeFileSync(join(root, rel), text); };
const readJson = (root, rel) => JSON.parse(readFileSync(join(root, rel), 'utf-8'));
// Edits to the base documents do not depend on the wording of the prose: they hook on the first PRIN-01 heading and on the version key.
const PRIN01 = /^### PRIN-01 · .*$/m;
const setVersion = (text, v) => text.replace(/^(versao|version): .+$/m, `$1: ${v}`);
const prin01 = (text) => PRIN01.exec(text)[0];

describe('measure-drift', () => {
  it('counts loose value per category, icons, sizes, radii, heights and animation without escape', () => {
    const m = measure([
      { path: 'a.tsx', text: "import { X } from 'lucide-react';\nimport { FaB } from 'react-icons/fa';\n<div className=\"text-[15px] text-sm h-[34px] h-9 rounded-lg bg-[#fff] animate-spin\" />" },
      { path: 'b.tsx', text: '<div className="text-sm rounded transition-colors motion-reduce:transition-none" />' },
      { path: 'c.css', text: ':root {\n  --brand: #F30B42;\n}\n.x { color: #000; }' },
    ]);
    assert.equal(m.files, 3);
    const cat = Object.fromEntries(m.looseValue.byCategory);
    assert.equal(cat['arbitrary value (PRIN-06)'], 2);
    assert.equal(cat['literal color (CONV-04)'], 2, 'the #fff of the class and the #000 of the rule; the declared token does not count');
    assert.equal(cat['icon from another library (CTRL-09)'], 1);
    assert.deepEqual(Object.fromEntries(m.icons), { 'lucide-react': 1, 'react-icons': 1 });
    assert.deepEqual(Object.fromEntries(m.fontSizes), { 'text-sm': 2, 'text-[15px]': 1 });
    assert.deepEqual(m.radii, [['rounded', 1, 4], ['rounded-lg', 1, 8]], 'the radius in px, by the default v3 scale');
    assert.deepEqual(Object.fromEntries(m.heights.other), { 'h-[34px]': 1, 'h-9': 1 });
    assert.deepEqual(m.motionWithoutEscape.files, [['a.tsx', 1]], 'b.tsx has the escape');
    assert.deepEqual(m.looseValue.worst[0], ['a.tsx', 4, []]);
  });
  it('the whole project: stack, ui folder components, and it skips node_modules, dist and tests', () => {
    const root = folder('drift');
    write(root, 'web/package.json', JSON.stringify({ dependencies: { react: '^19.0.0', next: '15.5.0' }, devDependencies: { tailwindcss: '^3.4.1' } }));
    write(root, 'web/tailwind.config.ts', 'export default {}');
    write(root, 'web/components.json', JSON.stringify({ style: 'new-york' }));
    write(root, 'web/src/components/ui/button.tsx', '<button className="h-[30px]" />');
    write(root, 'web/src/components/ui/button.test.tsx', 'h-[1px]');
    write(root, 'web/src/node_modules/x/y.tsx', 'h-[2px]');
    write(root, 'web/src/dist/z.tsx', 'h-[3px]');
    const m = measureProject(root, 'web');
    assert.equal(m.files, 1);
    assert.equal(m.looseValue.total, 1);
    assert.equal(m.stack.framework, 'next 15.5.0');
    assert.equal(m.stack.tailwindV3, true);
    assert.equal(m.stack.store, false);
    assert.deepEqual(m.stack.shadcn, { style: 'new-york', registries: [] });
    assert.deepEqual(m.stack.components, ['button']);
  });
  it('screens beside src/ (app, pages, components) count too; scripts and config do not', () => {
    const root = folder('beside-src');
    write(root, 'web/package.json', '{}');
    write(root, 'web/src/a.tsx', '<i className="h-[31px]" />');
    write(root, 'web/app/page.tsx', '<i className="h-[32px]" />');
    write(root, 'web/components/b.tsx', '<i className="h-[33px]" />');
    write(root, 'web/scripts/seed.tsx', '<i className="h-[34px]" />');
    const m = measureProject(root, 'web');
    assert.equal(m.files, 3);
    assert.equal(m.looseValue.total, 3);
  });
  it('a store (FastStore, VTEX, Wake) is recognized, so the skill stops (out of scope)', () => {
    const root = folder('store');
    write(root, 'package.json', JSON.stringify({ dependencies: { react: '18', '@faststore/core': '3' } }));
    assert.equal(measureProject(root).stack.store, true);
  });
});

describe('project-base', () => {
  it('the plugin base has a single version across the three files', () => {
    assert.match(baseVersion(), /^\d+\.\d+\.\d+$/);
    assert.equal(versionOf('---\nname: x\nversao: 1.2.3\n---\nbody'), '1.2.3');
    assert.equal(versionOf('---\nname: x\nversion: 1.2.3\n---\nbody'), '1.2.3');
    assert.equal(versionOf('no frontmatter'), null);
  });
  it('stamp copies the three, keeps the ancestor and writes design/design-system.json', () => {
    const root = folder('stamp');
    const r = stamp(root, { density: 'site', folder: 'web' });
    assert.deepEqual(r.copied, FILES);
    const c = readJson(root, 'design/design-system.json');
    assert.equal(c.versao, baseVersion());
    assert.equal(c.densidade, 'site');
    assert.equal(c.pasta, 'web');
    for (const f of FILES) {
      assert.equal(readFileSync(join(root, 'design', f), 'utf-8'), readFileSync(join(PLUGIN_BASE, f), 'utf-8'));
      assert.equal(c.base[f], hash(readFileSync(join(root, 'design', '.base', f), 'utf-8')));
    }
  });
  it('stamp does not overwrite a document the project already has, and keeps its keys — under the old name, design/wicomm.json, writing into it', () => {
    const root = folder('stamp-existing');
    write(root, 'design/DESIGN.md', 'from the project');
    write(root, 'design/wicomm.json', JSON.stringify({ kit: 'src/ui', densidade: 'site' }));
    const r = stamp(root);
    assert.deepEqual(r.kept, ['DESIGN.md']);
    assert.equal(readFileSync(join(root, 'design', '.base', 'DESIGN.md'), 'utf-8'), readFileSync(join(PLUGIN_BASE, 'DESIGN.md'), 'utf-8'), 'the kept document gets the base as its ancestor');
    assert.equal(status(root, baseVersion()).base[0].situation, 'edited in project');
    assert.deepEqual(update(root).conflicts, [], 'update is not left without an exit');
    assert.equal(readFileSync(join(root, 'design', 'DESIGN.md'), 'utf-8'), 'from the project');
    const c = readJson(root, 'design/wicomm.json');
    assert.equal(c.kit, 'src/ui');
    assert.equal(c.densidade, 'site');
    assert.equal(existsSync(join(root, 'design', 'design-system.json')), false, 'a project with the old name does not get a second file');
    assert.throws(() => stamp(root, { density: 'other' }), /density/);
  });
  it('a project stamped before the English names (ANATOMIA.md, CONVENCOES.md) is found, kept and updated under those names', () => {
    const root = folder('legacy-names');
    stamp(root, {});
    // Simulates the old project: the two renamed documents live under the Portuguese names, in design/ and in design/.base/.
    for (const dir of ['design', 'design/.base']) {
      cpSync(join(root, dir, 'ANATOMY.md'), join(root, dir, 'ANATOMIA.md'));
      cpSync(join(root, dir, 'CONVENTIONS.md'), join(root, dir, 'CONVENCOES.md'));
      rmSync(join(root, dir, 'ANATOMY.md'));
      rmSync(join(root, dir, 'CONVENTIONS.md'));
    }
    write(root, 'design/ANATOMIA.md', readFileSync(join(root, 'design', 'ANATOMIA.md'), 'utf-8') + '\n<!-- project note -->\n');
    const s = status(root, baseVersion());
    assert.deepEqual(s.base.map((b) => [b.file, b.situation]), [['DESIGN.md', 'same as base'], ['ANATOMY.md', 'edited in project'], ['CONVENTIONS.md', 'same as base']], 'the anatomy file is found under the old name');
    assert.deepEqual(stamp(root).copied, [], 'stamp does not copy a second ANATOMY.md next to ANATOMIA.md');
    assert.deepEqual(update(root).conflicts, []);
    assert.equal(existsSync(join(root, 'design', 'ANATOMY.md')), false, 'update keeps the old name and does not duplicate');
    assert.match(readFileSync(join(root, 'design', 'ANATOMIA.md'), 'utf-8'), /project note/);
  });
  it('a pending update written under the old names (ANATOMIA.md) is closed with --resolved and the base is read under the current name', () => {
    const root = folder('legacy-pending');
    const base = folder('legacy-pending-base');
    cpSync(PLUGIN_BASE, base, { recursive: true });
    stamp(root, {}, base);
    for (const dir of ['design', 'design/.base']) {
      cpSync(join(root, dir, 'ANATOMY.md'), join(root, dir, 'ANATOMIA.md'));
      rmSync(join(root, dir, 'ANATOMY.md'));
    }
    const config = readJson(root, 'design/design-system.json');
    write(root, 'design/design-system.json', JSON.stringify({ ...config, atualizacaoPendente: { para: baseVersion(base), arquivos: ['ANATOMIA.md'] } }));
    const r = update(root, base, undefined, { resolved: true });
    assert.deepEqual(r.clean, ['ANATOMY.md']);
    assert.equal(readJson(root, 'design/design-system.json').atualizacaoPendente, undefined);
    assert.equal(existsSync(join(root, 'design', 'ANATOMY.md')), false, 'the ancestor stays under the old name');
    // and a real merge under the old names: the new base changes the first rule
    const t = readFileSync(join(base, 'ANATOMY.md'), 'utf-8');
    writeFileSync(join(base, 'ANATOMY.md'), t.replace(PRIN01, `${prin01(t)} (new base wording)`));
    assert.deepEqual(update(root, base).conflicts, []);
    assert.match(readFileSync(join(root, 'design', 'ANATOMIA.md'), 'utf-8'), /new base wording/);
  });
  it('the CLIs fail loudly on a flag they do not know', () => {
    const root = folder('flags');
    for (const [script, args] of [['density.mjs', [root, '--de', 'x.tsx']], ['project-base.mjs', ['stamp', root, '--densidade', 'site']], ['status.mjs', [root, '--bogus']], ['measure-drift.mjs', [root, '--pasta', 'x']], ['measure-contrast.mjs', ['x.css', '--tema', 'y']]]) {
      const r = spawnSync(process.execPath, [join(HERE, '..', script), ...args], { encoding: 'utf-8' });
      assert.equal(r.status, 2, script);
      assert.match(r.stderr, /unknown flag/, script);
    }
  });
  it('every script invocation written in the skills, agents and commands uses a verb and flags the script accepts', () => {
    const accepted = {
      'project-base.mjs': { verbs: ['stamp', 'update'], flags: ['--density', '--folder', '--resolved'] },
      'density.mjs': { flags: ['--json', '--from'] },
      'status.mjs': { flags: ['--json'] },
      'measure-drift.mjs': { flags: ['--folder', '--idiom', '--json'] },
      'measure-contrast.mjs': { flags: ['--theme', '--json'] },
    };
    const root = join(HERE, '..', '..');
    const markdown = [];
    const walk = (dir) => { for (const e of readdirSync(dir, { withFileTypes: true })) { const p = join(dir, e.name); if (e.isDirectory() && e.name !== 'evals') walk(p); else if (e.name.endsWith('.md')) markdown.push(p); } };
    for (const d of ['agents', 'commands', 'skills', 'base']) walk(join(root, d));
    let seen = 0;
    for (const file of markdown) {
      for (const m of readFileSync(file, 'utf-8').matchAll(/scripts\/([\w-]+\.mjs)"([^`\n]*)/g)) {
        const spec = accepted[m[1]];
        if (!spec) continue;
        seen += 1;
        const rest = m[2].replace(/\$\([^)]*\)/g, '').replace(/\)+$/, '');
        for (const flag of rest.match(/--[\w-]+/g) ?? []) assert.ok(spec.flags.includes(flag), `${file}: ${m[1]} does not accept ${flag}`);
        if (spec.verbs) assert.ok(spec.verbs.includes(rest.trim().split(/\s+/)[0]), `${file}: ${m[1]} is called with a verb it does not know: ${rest.trim()}`);
      }
    }
    assert.ok(seen >= 8, `expected to find the invocations, found ${seen}`);
  });
  it('update merges the new base with what the project added and raises the version', () => {
    const root = folder('update');
    const base = folder('new-base');
    cpSync(PLUGIN_BASE, base, { recursive: true });
    stamp(root, {}, base);
    // the project adds a note at the end; the new base changes the version and the first rule
    const ofProject = join(root, 'design', 'ANATOMY.md');
    writeFileSync(ofProject, readFileSync(ofProject, 'utf-8') + '\n<!-- project addition -->\n');
    for (const f of FILES) {
      const t = setVersion(readFileSync(join(base, f), 'utf-8'), '9.9.9');
      writeFileSync(join(base, f), f === 'ANATOMY.md' ? t.replace(PRIN01, `${prin01(t)} (new base wording)`) : t);
    }
    const r = update(root, base);
    assert.deepEqual(r.conflicts, []);
    assert.deepEqual(r.clean.sort(), [...FILES].sort());
    const final = readFileSync(ofProject, 'utf-8');
    assert.match(final, /new base wording/);
    assert.match(final, /project addition/);
    assert.equal(readJson(root, 'design/design-system.json').versao, '9.9.9');
  });
  it('update with a conflict writes the markers and does not raise the version', () => {
    const root = folder('conflict');
    const base = folder('base-conflict');
    cpSync(PLUGIN_BASE, base, { recursive: true });
    stamp(root, {}, base);
    const before = readJson(root, 'design/design-system.json').versao;
    const target = prin01(readFileSync(join(base, 'ANATOMY.md'), 'utf-8'));
    const ofProject = join(root, 'design', 'ANATOMY.md');
    writeFileSync(ofProject, readFileSync(ofProject, 'utf-8').replace(target, `${target} (project)`));
    for (const f of FILES) {
      const t = setVersion(readFileSync(join(base, f), 'utf-8'), '9.9.9');
      writeFileSync(join(base, f), f === 'ANATOMY.md' ? t.replace(target, `${target} (base)`) : t);
    }
    const r = update(root, base);
    assert.equal(r.conflicts.length, 1);
    assert.match(readFileSync(ofProject, 'utf-8'), /<<<<<<< project/);
    assert.equal(readJson(root, 'design/design-system.json').versao, before);
    // --resolved refuses while a marker remains
    assert.throws(() => update(root, base, undefined, { resolved: true }), /markers/);
    // the person keeps the project side: removes the markers and the base side
    const resolved = readFileSync(ofProject, 'utf-8').replace(/<<<<<<< project\n([\s\S]*?)=======\n[\s\S]*?>>>>>>> new base\n/, '$1');
    writeFileSync(ofProject, resolved);
    assert.match(resolved, /\(project\)/);
    update(root, base, undefined, { resolved: true });
    assert.equal(readJson(root, 'design/design-system.json').versao, '9.9.9');
    assert.equal(readJson(root, 'design/design-system.json').atualizacaoPendente, undefined, 'the pending update closes');
    assert.throws(() => update(root, base, undefined, { resolved: true }), /there is no pending update/);
    const after = update(root, base);
    assert.deepEqual(after.conflicts, [], 'running again does not conflict forever');
    assert.deepEqual(after.same.sort(), [...FILES].sort());
    assert.match(readFileSync(ofProject, 'utf-8'), /\(project\)/, 'the project side stayed');
  });
  it('--resolved does not skip a version: without a pending update, or with the base moving, it refuses; a marker blocks the normal update', () => {
    const root = folder('skip');
    const base = folder('base-skip');
    cpSync(PLUGIN_BASE, base, { recursive: true });
    stamp(root, {}, base);
    const version = (n) => { for (const f of FILES) writeFileSync(join(base, f), setVersion(readFileSync(join(base, f), 'utf-8'), n)); };
    version('0.2.0');
    assert.throws(() => update(root, base, undefined, { resolved: true }), /there is no pending update/, 'case A: --resolved straight away');
    const target = prin01(readFileSync(join(base, 'ANATOMY.md'), 'utf-8'));
    const ofProject = join(root, 'design', 'ANATOMY.md');
    writeFileSync(ofProject, readFileSync(ofProject, 'utf-8').replace(target, `${target} (project)`));
    writeFileSync(join(base, 'ANATOMY.md'), readFileSync(join(base, 'ANATOMY.md'), 'utf-8').replace(target, `${target} (base)`));
    assert.equal(update(root, base).conflicts.length, 1);
    assert.deepEqual(readJson(root, 'design/design-system.json').atualizacaoPendente, { para: '0.2.0', arquivos: ['ANATOMY.md'] });
    assert.throws(() => update(root, base), /markers/, 'the normal update does not nest markers');
    version('0.3.0');
    writeFileSync(ofProject, readFileSync(ofProject, 'utf-8').replace(/<<<<<<< project\n([\s\S]*?)=======\n[\s\S]*?>>>>>>> new base\n/, '$1'));
    assert.throws(() => update(root, base, undefined, { resolved: true }), /was for 0\.2\.0/, 'case B: the base moved');
  });
  it('an error from git merge-file (status above 127) is neither a conflict nor written', () => {
    const p = folder('merge-error');
    assert.throws(() => gitMergeFile(join(p, 'missing-1'), join(p, 'missing-2'), join(p, 'missing-3')));
  });
  it('the script strips the ./ from the folder', () => {
    const root = folder('cli-folder');
    const r = spawnSync('node', [join(HERE, '..', 'project-base.mjs'), 'stamp', root, '--folder', './web/'], { encoding: 'utf-8' });
    assert.equal(r.status, 0, r.stderr);
    assert.equal(readJson(root, 'design/design-system.json').pasta, 'web');
  });
  it('the script exits 2 on wrong usage and 0 on stamp', () => {
    const script = join(HERE, '..', 'project-base.mjs');
    assert.equal(spawnSync('node', [script, 'other', folder('cli')], { encoding: 'utf-8' }).status, 2);
    const r = spawnSync('node', [script, 'stamp', folder('cli2'), '--density', 'instrumento'], { encoding: 'utf-8' });
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stdout, /stamped/);
  });
});

describe('status', () => {
  it('a project without design/design-system.json says how to join', () => {
    const e = status(folder('empty'), '0.1.0');
    assert.equal(e.configured, false);
    assert.match(statusMd(e), /design-wicomm:new/);
  });
  it('outdated version, edited base, edited component and the average of the scores', () => {
    const root = folder('status');
    stamp(root, { density: 'instrumento' });
    write(root, 'design/DESIGN.md', 'edited');
    write(root, 'src/ui/button.tsx', 'original');
    write(root, 'src/ui/field.tsx', 'changed in the project');
    const c = readJson(root, 'design/design-system.json');
    c.versao = '0.0.1';
    c.pecas = { button: { arquivo: 'src/ui/button.tsx', hash: hash('original'), versao: '0.0.1' }, field: { arquivo: 'src/ui/field.tsx', hash: hash('original') }, menu: { arquivo: 'src/ui/menu.tsx', hash: 'x' } };
    writeFileSync(join(root, 'design', 'design-system.json'), JSON.stringify(c));
    write(root, 'docs/design/revisoes/2026-10-01-a.md', '# Critique\nNota: 18/30\n...\nNota: 24/30\n');
    write(root, 'docs/design/revisoes/2026-10-02-b.md', 'Score: 28/35');
    write(root, 'docs/design/revisoes/2026-10-03-c.md', 'no score');
    const e = status(root, '0.1.0');
    assert.equal(e.outdated, true);
    assert.deepEqual(e.base.map((b) => b.situation), ['edited in project', 'same as base', 'same as base']);
    assert.deepEqual(Object.fromEntries(e.components.map((p) => [p.name, p.situation])), { button: 'as installed', field: 'edited in project', menu: 'file missing' });
    assert.deepEqual(e.scores.map((n) => `${n.score}/${n.outOf}`), ['24/30', '28/35'], 'the last score of each review');
    assert.equal(e.averagePct, 80);
    assert.equal(e.aboveTarget, true);
    const md = statusMd(e);
    assert.match(md, /outdated/);
    assert.match(md, /2 with drift/);
  });
  it('density by route (mixed app) shows up, and an invalid value is pointed out', () => {
    const root = folder('by-route');
    stamp(root, { density: 'instrumento' });
    const c = readJson(root, 'design/design-system.json');
    c.densidadePorRota = { '/p/*': 'site', '/qa/*': 'dense' };
    writeFileSync(join(root, 'design', 'design-system.json'), JSON.stringify(c));
    const e = status(root, baseVersion());
    assert.deepEqual(e.densityByRoute, { '/p/*': 'site', '/qa/*': 'dense' });
    assert.match(statusMd(e), /`\/p\/\*` site, `\/qa\/\*` \*\*dense\*\* \(invalid/);
  });
  it('scores reads only .md and accepts a bold score', () => {
    const p = folder('scores');
    write(p, 'x.md', 'Nota: **21/30**');
    write(p, 'y.txt', 'Nota: 30/30');
    assert.deepEqual(scores(p), [{ file: 'x.md', score: 21, outOf: 30 }]);
  });
});

describe('trigger evals', async () => {
  const { SKILLS, check } = await import('../../evals/cases.mjs');
  const { readdirSync } = await import('node:fs');
  it('every plugin skill has cases, and every case is of a skill that exists', () => {
    assert.deepEqual(Object.keys(SKILLS).sort(), readdirSync(join(HERE, '..', '..', 'skills')).sort());
  });
  it('each skill has at least 10 positives and 10 negatives, with no repeated request', () => {
    for (const [skill, { yes, no }] of Object.entries(SKILLS)) {
      assert.ok(yes.length >= 10, `${skill}: ${yes.length} positives`);
      assert.ok(no.length >= 10, `${skill}: ${no.length} negatives`);
      assert.equal(new Set([...yes, ...no]).size, yes.length + no.length, `${skill}: repeated request`);
    }
  });
  it('the case folders match the list (node evals/cases.mjs regenerates)', () => {
    assert.deepEqual(check(), []);
  });
});
