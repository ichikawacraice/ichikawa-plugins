import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import * as estado from '../lib/estado.mjs';
import { decidir, relativoAoRepositorio } from '../hooks/area-de-outro.mjs';

const MINHA = 'local_11111111-1111-1111-1111-111111111111';
const OUTRA = 'local_22222222-2222-2222-2222-222222222222';
let home;
let anterior;

beforeEach(() => {
  anterior = process.env.ICHIKAWA_HOME;
  home = mkdtempSync(join(tmpdir(), 'area-de-outro-'));
  process.env.ICHIKAWA_HOME = home;
});
afterEach(() => {
  if (anterior === undefined) delete process.env.ICHIKAWA_HOME; else process.env.ICHIKAWA_HOME = anterior;
  rmSync(home, { recursive: true, force: true });
});

const PROJETO = 'projeto-teste';
const criarItem = (campos) => estado.criar('itens', PROJETO, { titulo: 'Login', etapa: 'em-andamento', ...campos });
const editar = (relativo, extra = {}) => ({ tool_name: 'Edit', cwd: join('/tmp', PROJETO), tool_input: { file_path: join('/tmp', PROJETO, relativo) }, ...extra });
// Injeta o relativo para não depender do git; o nome do projeto vem do cwd.
const rodar = (relativo, sessao = MINHA) => decidir(editar(relativo), sessao, relativo);
const comArea = (arquivos, campos = {}) => criarItem({ sessao: OUTRA, area: { arquivos, em: new Date().toISOString() }, ...campos });

test('avisa quando o arquivo está na área de outro item vivo', () => {
  const item = comArea(['src/a.ts']);
  const motivo = rodar('src/a.ts');
  assert.match(motivo, new RegExp(`${estado.rotulo(PROJETO, item.id)} · Login \\(src/a\\.ts\\), em em-andamento`));
  assert.match(motivo, /perguntas item ver/);
  assert.match(motivo, /diga na entrega/);
});

test('não avisa no próprio item, em item entregue, sem sessão atual nem fora da área', () => {
  comArea(['src/a.ts'], { sessao: MINHA });
  assert.equal(rodar('src/a.ts'), null);
  comArea(['src/b.ts'], { entrega: { pr: 1 } });
  assert.equal(rodar('src/b.ts'), null);
  comArea(['src/c.ts'], { etapa: 'feito' });
  assert.equal(rodar('src/c.ts'), null);
  comArea(['src/d.ts']);
  assert.equal(rodar('src/d.ts', null), null);
  assert.equal(rodar('src/outro.ts'), null);
  assert.equal(decidir({ tool_name: 'Edit', cwd: join('/tmp', PROJETO), tool_input: {} }, MINHA, null), null);
});

test('avisa uma vez por arquivo na mesma sessão', () => {
  comArea(['src/a.ts', 'src/b.ts']);
  assert.ok(rodar('src/a.ts'));
  assert.equal(rodar('src/a.ts'), null);
  assert.ok(rodar('src/b.ts'));
  assert.ok(rodar('src/a.ts', OUTRA.replace('2222', '3333')));
});

test('pasta da área casa com arquivo dentro, em worktree diferente', () => {
  const base = realpathSync(mkdtempSync(join(tmpdir(), 'wt-')));
  try {
    const repos = ['um', 'dois'].map((nome) => {
      const r = join(base, nome);
      mkdirSync(join(r, 'src/vtex-io'), { recursive: true });
      execFileSync('git', ['init', '-q', r]);
      writeFileSync(join(r, 'src/vtex-io/x.ts'), '');
      return r;
    });
    for (const r of repos) {
      assert.equal(relativoAoRepositorio(join(r, 'src/vtex-io/x.ts'), r), 'src/vtex-io/x.ts');
    }
    assert.equal(relativoAoRepositorio(join(base, 'fora.ts'), base), null);
    for (const r of repos) {
      const projeto = estado.nomeDoProjeto(r);
      estado.criar('itens', projeto, { titulo: 'Loja', etapa: 'em-andamento', sessao: OUTRA, area: { arquivos: ['src/vtex-io/'], em: new Date().toISOString() } });
      const entrada = { tool_name: 'Write', cwd: r, tool_input: { file_path: join(r, 'src/vtex-io/x.ts') } };
      // sem injetar o relativo: o hook o calcula pelo git
      assert.match(decidir(entrada, `local_${String(repos.indexOf(r)).repeat(36)}`), /\(src\/vtex-io\/\)/);
    }
  } finally { rmSync(base, { recursive: true, force: true }); }
});
