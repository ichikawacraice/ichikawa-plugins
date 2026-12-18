// The loose-value warning at write time (CONV-04, PRIN-06, MOV-01, CTRL-09, EST-01). Run: npm test at the repository root.
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { after, describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';

import { findings, decide, newText } from '../loose-value.mjs';

const SCRIPT = join(dirname(fileURLToPath(import.meta.url)), '..', 'loose-value.mjs');
const values = (t) => findings(t).map((a) => a.value).sort();

describe('findings — it bites and it does not bite (CONV-16)', () => {
  it('catches literal color, arbitrary value, loose duration and curve, and a foreign icon', () => {
    const t = [
      '<div className="bg-[#F30B42] text-[15px] h-[34px] md:w-[120px] z-[60] -mt-[3px]" />',
      '<p style={{ color: "#fff", background: "rgba(0, 0, 0, .4)" }} className="duration-200 ease-in-out" />',
      "import { FaBeer } from 'react-icons/fa';",
      "import { Check } from '@radix-ui/react-icons';",
    ].join('\n');
    assert.deepEqual(values(t), ['#F30B42', '#fff', '-mt-[3px]', '@radix-ui/react-icons', 'duration-200', 'ease-in-out', 'h-[34px]', 'md:w-[120px]', 'react-icons/fa', 'rgba(0', 'text-[15px]', 'z-[60]'].sort());
  });
  it('does not catch a token, var, lucide-react, an anchor that is not hex, nor the token declaration', () => {
    const t = [
      '<div className="bg-primary text-sm h-9 duration-modal-open ease-open bg-[var(--brand)] grid-cols-[1fr_2fr]" />',
      "import { Check } from 'lucide-react';",
      '<a href="#top">back</a>',
      '  --brand: #F30B42;',
      '  --shadow: 0 1px 2px rgba(0, 0, 0, .1);',
      'const id = "item#12";',
    ].join('\n');
    assert.deepEqual(values(t), []);
  });
  it('the same repeated value becomes a single finding', () => {
    assert.equal(findings('h-[34px] h-[34px]\nh-[34px]').length, 1);
  });
  it('newText reads Write, Edit and MultiEdit', () => {
    assert.equal(newText({ content: 'a' }), 'a');
    assert.equal(newText({ old_string: 'x', new_string: 'b' }), 'b');
    assert.equal(newText({ edits: [{ new_string: 'c' }, { new_string: 'd' }] }), 'c\nd');
    assert.equal(newText(null), '');
  });
});

describe('decide — screen files only, warning only', () => {
  const CONFIG = { visual: ['web/src/**/*.tsx', 'web/src/**/*.css', '!web/src/**/*.test.tsx'] };
  const ctx = (project = {}) => ({ root: () => '/r', config: () => CONFIG, project: () => project });
  const ev = (file_path, content) => ({ hook_event_name: 'PreToolUse', tool_name: 'Write', cwd: '/r', tool_input: { file_path, content } });

  it('a screen with a loose value: warning in additionalContext, no permission decision', () => {
    const d = decide(ev('/r/web/src/Screen.tsx', '<div className="h-[34px]" />'), ctx());
    assert.equal(d.hookSpecificOutput.hookEventName, 'PreToolUse');
    assert.match(d.hookSpecificOutput.additionalContext, /h-\[34px\].*PRIN-06/);
    assert.equal(d.hookSpecificOutput.permissionDecision, undefined, 'it warns, neither denies nor allows');
    assert.equal(d.decision, undefined);
  });
  it('a clean screen, a doc, a screen test and a file outside the front: silent', () => {
    assert.equal(decide(ev('/r/web/src/Screen.tsx', '<div className="h-9" />'), ctx()), null);
    assert.equal(decide(ev('/r/docs/x.md', 'h-[34px]'), ctx()), null);
    assert.equal(decide(ev('/r/web/src/Screen.test.tsx', 'h-[34px]'), ctx()), null);
    assert.equal(decide(ev('/r/scripts/x.tsx', 'h-[34px]'), ctx()), null);
  });
  it('valorSolto: false turns it off; valorSolto.ignorar lists the local exception', () => {
    assert.equal(decide(ev('/r/web/src/Screen.tsx', 'h-[34px]'), ctx({ valorSolto: false })), null);
    assert.equal(decide(ev('/r/web/src/chart/Axis.tsx', 'h-[34px]'), ctx({ valorSolto: { ignorar: ['web/src/chart/**'] } })), null);
    assert.notEqual(decide(ev('/r/web/src/Screen.tsx', 'h-[34px]'), ctx({ valorSolto: { ignorar: ['web/src/chart/**'] } })), null);
  });
  it('without configuration (a project without a front) or outside a repository: silent', () => {
    assert.equal(decide(ev('/r/web/src/Screen.tsx', 'h-[34px]'), { ...ctx(), config: () => null }), null);
    assert.equal(decide(ev('/r/web/src/Screen.tsx', 'h-[34px]'), { ...ctx(), root: () => null }), null);
  });
  it('a direct palette (COR-05) warns outside the color idiom and stays silent inside it', () => {
    const project = { guardas: { regras: { 'o-carimbo-tem-forma': { idioma: './web/src/lib/color-idiom.ts' } } } };
    const CONFIG_TS = { visual: ['web/src/**/*.ts', 'web/src/**/*.tsx'] };
    const c = { root: () => '/r', config: () => CONFIG_TS, project: () => project };
    assert.match(decide(ev('/r/web/src/Screen.tsx', '<p className="text-zinc-700" />'), c).hookSpecificOutput.additionalContext, /text-zinc-700.*COR-05/);
    assert.equal(decide(ev('/r/web/src/lib/color-idiom.ts', "export const OK = 'text-emerald-700'"), c), null);
    assert.match(decide(ev('/r/web/src/lib/color-idiom.ts', "export const X = 'text-[#000]'"), c).hookSpecificOutput.additionalContext, /#000/, 'in the idiom, the rest still warns');
  });
  it('loose-value only warns by default', () => {
    for (const project of [{}, { bloqueio: false }]) {
      const d = decide(ev('/r/web/src/Screen.tsx', '<div className="h-[34px]" />'), ctx(project));
      assert.equal(d.hookSpecificOutput.permissionDecision, undefined);
      assert.match(d.hookSpecificOutput.additionalContext, /h-\[34px\]/);
    }
  });
  it('loose-value denies with bloqueio on', () => {
    const d = decide(ev('/r/web/src/Screen.tsx', '<div className="h-[34px]" />'), ctx({ bloqueio: true }));
    assert.equal(d.hookSpecificOutput.permissionDecision, 'deny');
    assert.match(d.hookSpecificOutput.permissionDecisionReason, /h-\[34px\].*PRIN-06/);
    assert.match(d.hookSpecificOutput.permissionDecisionReason, /bloqueio/);
    assert.equal(decide(ev('/r/web/src/Screen.tsx', '<div className="h-9" />'), ctx({ bloqueio: true })), null, 'a clean screen passes');
  });
  it('a raw <img> (EST-01) warns in a screen, by tag and by call, but not <Imagem> nor in the kit or a permitted component', () => {
    for (const t of ['<img src={u} alt="" />', '<img\n  src={u}', "createElement('img', p)", 'jsx("img", p)']) {
      assert.match(decide(ev('/r/web/src/Screen.tsx', t), ctx()).hookSpecificOutput.additionalContext, /<img>.*EST-01/, t);
    }
    for (const t of ['<Imagem src={u} alt="" />', '<imgui-host />', 'const img = 1']) assert.equal(decide(ev('/r/web/src/Screen.tsx', t), ctx()), null, t);
    const project = { guardas: { kit: 'web/src/components/ui', componentes: 'web/src/components', regras: { 'imagem-em-todo-lugar': { permitidos: ['logo.tsx'] } } } };
    assert.equal(decide(ev('/r/web/src/components/ui/imagem.tsx', '<img src={u} alt="" />'), ctx(project)), null, 'the kit draws the img');
    assert.equal(decide(ev('/r/web/src/components/logo.tsx', '<img src="/logo.svg" alt="" />'), ctx(project)), null, 'permitted');
    assert.notEqual(decide(ev('/r/web/src/components/other.tsx', '<img src={u} alt="" />'), ctx(project)), null);
  });
  it('without guardas keys, the default kit folders are exempt', () => {
    const CFG = { visual: ['src/**/*.tsx', 'components/**/*.tsx'] };
    const c = { root: () => '/r', config: () => CFG, project: () => ({}) };
    assert.equal(decide(ev('/r/src/components/ui/imagem.tsx', '<img />'), c), null);
    assert.equal(decide(ev('/r/components/ui/imagem.tsx', '<img />'), c), null);
    assert.notEqual(decide(ev('/r/src/app/page.tsx', '<img />'), c), null);
  });
  it('more than 8 findings: shows 8 and counts the rest', () => {
    const many = Array.from({ length: 11 }, (_, i) => `h-[${i + 10}px]`).join(' ');
    assert.match(decide(ev('/r/web/src/Screen.tsx', many), ctx()).hookSpecificOutput.additionalContext, /and 3 more/);
  });
});

describe('the script end to end, in a project with design/wicomm.json', () => {
  const proj = realpathSync(mkdtempSync(join(tmpdir(), 'wicomm-loose-value-')));
  const home = realpathSync(mkdtempSync(join(tmpdir(), 'wicomm-loose-value-home-')));
  after(() => { for (const d of [proj, home]) rmSync(d, { recursive: true, force: true }); });
  execFileSync('git', ['-C', proj, 'init', '-q']);
  mkdirSync(join(proj, 'design'), { recursive: true });
  writeFileSync(join(proj, 'design', 'wicomm.json'), JSON.stringify({ pasta: 'web' }));
  const run = (event) => spawnSync('node', [SCRIPT], { input: typeof event === 'string' ? event : JSON.stringify({ cwd: proj, ...event }), encoding: 'utf-8', timeout: 15_000, killSignal: 'SIGKILL', env: { ...process.env, HOME: home, USERPROFILE: home } });

  it('warns on a Write of a screen with a literal color', () => {
    const r = run({ hook_event_name: 'PreToolUse', tool_name: 'Write', tool_input: { file_path: join(proj, 'web', 'src', 'A.tsx'), content: '<b className="text-[#000]" />' } });
    assert.equal(r.status, 0, r.stderr);
    assert.match(JSON.parse(r.stdout).hookSpecificOutput.additionalContext, /#000/);
  });
  it('an unreadable event and a broken config exit 0 with no decision', () => {
    const r = run('{ not json');
    assert.equal(r.status, 0);
    assert.equal(r.stdout, '');
    writeFileSync(join(proj, 'design', 'wicomm.json'), '{ broken');
    const q = run({ hook_event_name: 'PreToolUse', tool_name: 'Write', tool_input: { file_path: join(proj, 'web', 'A.tsx'), content: 'h-[3px]' } });
    assert.equal(q.status, 0);
    assert.equal(q.stdout, '');
    assert.match(q.stderr, /unreadable/);
  });
});
