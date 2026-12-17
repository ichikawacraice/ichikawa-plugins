// The measurement fixes that the WiControl pilot revealed (F271 → F275), one per test, over a fixture that reproduces
// each case in miniature (`fixtures/wicontrol/frontend`). The number in parentheses in the name is the one in the list in
// `docs/pilotos/wicontrol/correcoes-do-plugin.md`. Run: npm test at the repository root.
import assert from 'node:assert/strict';
import { cpSync, mkdtempSync, realpathSync, rmSync, writeFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { after, describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';

import { findings } from '../../hooks/loose-value.mjs';
import { measure, measureProject, stack } from '../measure-drift.mjs';

const FIXTURE = join(dirname(fileURLToPath(import.meta.url)), 'fixtures', 'wicontrol');
const m = measureProject(FIXTURE, 'frontend');
const cat = (list) => Object.fromEntries(list.map(([k, n]) => [k, n]));
const tempDirs = [];
after(() => { for (const d of tempDirs) rmSync(d, { recursive: true, force: true }); });
const copy = () => { const d = realpathSync(mkdtempSync(join(tmpdir(), 'wicomm-wicontrol-'))); tempDirs.push(d); cpSync(FIXTURE, d, { recursive: true }); return d; };

describe('the measurement of the WiControl pilot, fix by fix', () => {
  it('(1) rgba inside an arbitrary value is a literal color, in the script and in the warning', () => {
    assert.ok(findings('<div className="shadow-[0_10px_30px_rgba(15,23,42,0.06)]" />').some((a) => a.rule === 'CONV-04'));
    const r = measure([{ path: 'a.tsx', text: '<i className="shadow-[inset_0_1px_0_rgba(255,255,255,0.45)]" />' }]);
    assert.equal(cat(r.looseValue.byCategory)['literal color (CONV-04)'], 1);
  });

  it('(2) the Tailwind palette used directly is measured (COR-05), and the color idiom is kept apart', () => {
    assert.equal(m.palette.total, 5, 'text-zinc-700, bg-emerald-500/10, bg-rose-500/12 and the two from colors.ts');
    assert.deepEqual(cat(m.palette.byFamily), { emerald: 3, rose: 1, zinc: 1 });
    assert.ok(findings('<p className="hover:text-zinc-700" />').some((a) => a.rule === 'COR-05'), 'the write-time warning too');
    assert.deepEqual(findings('<p className="text-zinc-700" />', { inIdiom: true }), [], 'inside the color idiom, silent');
    const withIdiom = measureProject(FIXTURE, 'frontend', { idiom: 'frontend/src/lib/colors.ts' });
    assert.equal(withIdiom.palette.total, 3);
    assert.equal(withIdiom.palette.inIdiom, 2);
    // The idiom in design/wicomm.json is relative to the root, as in the guard and in the write-time warning.
    const d = copy();
    mkdirSync(join(d, 'design'));
    writeFileSync(join(d, 'design/wicomm.json'), JSON.stringify({ guardas: { regras: { 'o-carimbo-tem-forma': { idioma: 'frontend/src/lib/colors.ts' } } } }));
    assert.equal(measureProject(d, 'frontend').palette.inIdiom, 2);
  });

  it('(3) the .ts that builds classes is measured; the logic .ts is not', () => {
    assert.deepEqual(m.read.logicWithClasses, ['frontend/src/lib/colors.ts']);
    assert.ok(m.looseValue.worst.some(([c]) => c === 'frontend/src/lib/colors.ts'), 'the hex values of the color idiom count');
    assert.ok(!m.looseValue.worst.some(([c]) => c.endsWith('integracao.ts')));
  });

  it('(4) color with alpha that generates no CSS in v3: theme color without <alpha-value> and opacity outside the scale', () => {
    assert.deepEqual(cat(m.alphaWithoutCss.byClass), { 'theme color without <alpha-value>: bg-primary/10': 1, 'opacity outside the v3 scale: /12': 1 });
    assert.equal(measure([{ path: 'a.tsx', text: 'bg-primary/10' }], { tailwind: 4, withoutAlpha: ['primary'] }).alphaWithoutCss, null, 'in v4 the color with alpha generates CSS');
  });

  it('(5) MOV-02 per occurrence, with transition-colors exempt and the escape in the same string', () => {
    const a = m.motionWithoutEscape;
    assert.equal(a.occurrences, 4, 'transition-all (ui), transition-opacity, animate-in with a variant without !, animate-pulse');
    assert.deepEqual(a.files.map(([c]) => c).sort(), ['frontend/src/components/ui/button.tsx', 'frontend/src/pages/Dashboard.tsx', 'frontend/src/pages/Detalhe.tsx']);
    assert.ok(!a.files.some(([c]) => c.endsWith('label.tsx')), 'only transition-colors');
    assert.ok(a.files.some(([c]) => c.endsWith('Detalhe.tsx')), 'the escape in another string does not absolve');
  });

  it('(8) compound arbitrary: shadow, grid and min() count; data-[…] and var(--…) do not', () => {
    assert.equal(cat(m.looseValue.byCategory)['compound arbitrary (PRIN-06)'], 3);
    const r = measure([{ path: 'a.tsx', text: '<i className="data-[state=open]:bg-muted bg-[var(--x)] aria-[current]:font-bold" />' }]);
    assert.equal(r.looseValue.total, 0);
    assert.equal(m.looseValue.total, 8, 'the color inside the shadow counts once in the total');
  });

  it('(9) CSS that nobody imports stays out, in a separate list', () => {
    assert.deepEqual(m.read.unimportedCss, ['frontend/src/App.css']);
    assert.ok(!m.looseValue.worst.some(([c]) => c.endsWith('App.css')));
  });
  it('(9) the sheet cited by alias, with a suffix or by @import without ./ is still measured', () => {
    for (const citation of ["import '@/app/globals.css'", "import href from './globals.css?url'"]) {
      const d = copy();
      writeFileSync(join(d, 'frontend/src/globals.css'), ':root { --primary: #ff012e; }\n.x { color: #000; }\n');
      writeFileSync(join(d, 'frontend/src/main.tsx'), `${citation}\nimport './index.css'\n`);
      const r = measureProject(d, 'frontend');
      assert.ok(!r.read.unimportedCss.includes('frontend/src/globals.css'), citation);
    }
    const d = copy();
    writeFileSync(join(d, 'frontend/src/tema.css'), ':root { --x: #fff; }\n');
    writeFileSync(join(d, 'frontend/src/index.css'), '@import "tema.css";\n');
    assert.ok(!measureProject(d, 'frontend').read.unimportedCss.includes('frontend/src/tema.css'));
  });

  it('(10) the project tokens against the Wicomm ones, the unused ones and transparent', () => {
    const t = m.tokens;
    assert.ok(t.differences.some((d) => d.name === '--primary' && d.project === '#FF012E' && d.wicomm === '#F30B42'));
    assert.ok(t.unused.includes('--chart-1') && t.unused.includes('--mention-color'));
    assert.ok(!t.unused.includes('--radius'), 'used by tailwind.config');
    assert.deepEqual(t.transparent, ['--input']);
  });

  it('(11) the dark theme declared and not reachable', () => {
    assert.equal(m.tokens.darkTheme, 'declared');
    const d = copy();
    writeFileSync(join(d, 'frontend/src/tema.ts'), "export const ligar = () => document.documentElement.classList.toggle('dark', true)\nexport const c = 'bg-muted'\n");
    assert.equal(measureProject(d, 'frontend').tokens.darkTheme, 'reachable');
  });

  it('(12) control height separated from icon, with a screen variant and the variant declaration left out of the count', () => {
    assert.deepEqual(cat(m.heights.control), { 'h-10': 1 }, 'the md:h-10 of <Button>');
    assert.deepEqual(cat(m.heights.square), { 'h-5': 1 }, 'the h-5 w-5 icon');
    assert.deepEqual(m.heights.other, [], 'the cva heights are out: they are declaration, not use');
    assert.deepEqual(m.heights.variants.Button, { default: { px: 40, uses: 1 }, sm: { px: 36, uses: 1 }, icon: { px: 40, uses: 0 } });
  });

  it('(13) the size of each lucide icon, and those outside 14/16/18', () => {
    assert.equal(m.lucideIcons.distinct, 3);
    assert.deepEqual(cat(m.lucideIcons.sizes), { 16: 1, 20: 1, '24 (default)': 1 });
    assert.equal(m.lucideIcons.offScale, 2);
  });

  it('(14) the radius in px resolved by the config and by --radius, and the radius per side', () => {
    assert.deepEqual(m.radii, [['rounded-lg', 1, 10], ['rounded-t-2xl', 1, 16]]);
  });

  it('(15) the tailwind.config enters the report: font, colors without alpha, loose motion', () => {
    const c = m.tailwindConfig;
    assert.deepEqual(Object.keys(c.fonts), ['archivo']);
    assert.deepEqual(c.colorsWithoutAlpha, ['background', 'primary', 'primary-foreground', 'ring']);
    assert.deepEqual(c.motion.map((x) => `${x.type} ${x.value}`), ['duration 0.2s', 'curve ease-out']);
  });

  it('(16) the Tailwind version comes from the package; the config alone is a warning', () => {
    assert.equal(m.stack.tailwindV3, true);
    const d = copy();
    writeFileSync(join(d, 'frontend/package.json'), JSON.stringify({ dependencies: { react: '19' }, devDependencies: { tailwindcss: '^4.1.0', '@tailwindcss/vite': '^4.1.0' } }));
    const s = stack(join(d, 'frontend'));
    assert.equal(s.tailwindV3, false);
    assert.match(s.warnings.join(), /@config/);
  });

  it('(17) the ui folder and the screens come separated in each category', () => {
    const [, total, lados] = m.motionWithoutEscape.byType.find(([k]) => k === 'transition-all');
    assert.deepEqual([total, lados], [1, { ui: 1, screen: 0 }]);
    assert.equal(m.looseValue.ui + m.looseValue.screen, m.looseValue.total);
  });

  it('(18) each component of the ui folder with the uses outside it', () => {
    assert.deepEqual(m.componentsInUse, [['button', 2], ['label', 0]]);
  });

  it('(19) the density per route of design/wicomm.json reaches the report', () => {
    const d = copy();
    mkdirSync(join(d, 'design'));
    writeFileSync(join(d, 'design/wicomm.json'), JSON.stringify({ densidade: 'instrumento', densidadePorRota: { '/p/*': 'site' } }));
    assert.deepEqual(measureProject(d, 'frontend').wicomm.densityByRoute, { '/p/*': 'site' });
  });

  it('(20) the worst files show the value that repeats most', () => {
    const [filePath, n, rep] = m.looseValue.worst[0];
    assert.equal(filePath, 'frontend/src/pages/Dashboard.tsx');
    assert.equal(n, 6);
    assert.deepEqual(rep, [['min-w-[100px]', 3]]);
  });
});
