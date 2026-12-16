// O mural do início da sessão: o que está em andamento no projeto em outras sessões, com a área de cada item.
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import * as estado from '../lib/estado.mjs';
import { contexto, muralDoProjeto, LIMITE_DO_MURAL } from '../hooks/inicio.mjs';

let pasta;
let projeto;
beforeEach(() => {
  process.env.ICHIKAWA_HOME = mkdtempSync(join(tmpdir(), 'ichikawa-'));
  delete process.env.CLAUDE_CODE_HOST_SESSION_ID;
  pasta = join(mkdtempSync(join(tmpdir(), 'raiz-')), 'kit');
  mkdirSync(pasta);
  projeto = estado.nomeDoProjeto(pasta);
});

const area = (arquivos) => ({ arquivos, em: '2026-12-03T10:00:00.000Z' });

test('mural lista os itens de outras sessões com a área', () => {
  estado.criar('itens', projeto, { titulo: 'Com área', etapa: 'execucao', sessao: 'local_a', pr: 12, area: area(['a.ts', 'src/b/']) });
  estado.criar('itens', projeto, { titulo: 'Sem área', etapa: 'planejamento', sessao: 'local_b' });
  estado.criar('itens', projeto, { titulo: 'Entregue', etapa: 'execucao', sessao: 'local_c', entrega: { desfecho: 'entregue' } });
  estado.criar('itens', projeto, { titulo: 'Final', etapa: 'feito', sessao: 'local_d' });
  const s = estado.sigla(projeto);
  const mural = muralDoProjeto(projeto, 'local_atual');
  const linhas = mural.split('\n');
  assert.equal(linhas[0], 'Em andamento neste projeto (não edite a área de outro item sem combinar):');
  assert.equal(linhas.length, 3);
  assert.equal(linhas[1], `${s}-F2 · Sem área — planejamento · área não declarada`);
  assert.equal(linhas[2], `${s}-F1 · Com área — execucao · PR #12 · área: a.ts, src/b/`);
});

test('a área corta em 5 entradas e mostra (+N)', () => {
  estado.criar('itens', projeto, { titulo: 'Grande', etapa: 'execucao', sessao: 'local_a', area: area(['1', '2', '3', '4', '5', '6', '7']) });
  assert.match(muralDoProjeto(projeto, 'local_x'), /área: 1, 2, 3, 4, 5 \(\+2\)$/);
});

test('o item da própria sessão fica de fora', () => {
  estado.criar('itens', projeto, { titulo: 'Meu', etapa: 'execucao', sessao: 'local_eu' });
  estado.criar('itens', projeto, { titulo: 'Do outro', etapa: 'execucao', sessao: 'local_outro' });
  const mural = muralDoProjeto(projeto, 'local_eu');
  assert.match(mural, /Do outro/);
  assert.doesNotMatch(mural, /Meu/);
});

test('item sem dona (na fila) fica de fora do mural', () => {
  estado.criar('itens', projeto, { titulo: 'Na fila', etapa: 'planejamento' });
  assert.equal(muralDoProjeto(projeto, 'local_atual'), null);
  assert.equal(muralDoProjeto(projeto, undefined), null);
});

test('corta em LIMITE_DO_MURAL e diz quantos faltam', () => {
  const longa = Array.from({ length: 5 }, (_, i) => `src/pasta-bem-comprida/outra-pasta/arquivo-${i}.ts`);
  for (let i = 0; i < 30; i += 1) estado.criar('itens', projeto, { titulo: `Item ${i}`, etapa: 'execucao', sessao: `local_${i}`, area: area(longa) });
  const mural = muralDoProjeto(projeto, 'local_atual');
  assert.ok(mural.length <= LIMITE_DO_MURAL, `${mural.length} > ${LIMITE_DO_MURAL}`);
  assert.match(mural, /… e mais \d+ itens \(perguntas item listar\)$/);
});

test('sem item de outra sessão, null', () => {
  assert.equal(muralDoProjeto(projeto, 'local_eu'), null);
  estado.criar('itens', projeto, { titulo: 'Meu', etapa: 'execucao', sessao: 'local_eu' });
  assert.equal(muralDoProjeto(projeto, 'local_eu'), null);
});

test('contexto: o mural entra para qualquer papel; sessão sem item recebe a linha do comando', () => {
  estado.criar('itens', projeto, { titulo: 'Do outro', etapa: 'execucao', sessao: 'local_outro' });
  process.env.CLAUDE_CODE_HOST_SESSION_ID = 'local_11111111-1111-1111-1111-111111111111';
  const texto = contexto({ cwd: pasta, session_id: 's1' });
  assert.match(texto, /Em andamento neste projeto/);
  assert.match(texto, /Esta sessão não tem item: antes de editar código, `perguntas item nova "<título>" --sessao local_11111111-1111-1111-1111-111111111111`/);
  assert.match(texto, /`perguntas item area <F> --do-plano <plano>`/);
});

test('contexto: sessão com item vivo não recebe a linha; fora do app mostra todos e não acrescenta a linha', () => {
  estado.criar('itens', projeto, { titulo: 'Do outro', etapa: 'execucao', sessao: 'local_outro' });
  estado.criar('itens', projeto, { titulo: 'Meu', etapa: 'execucao', sessao: 'local_11111111-1111-1111-1111-111111111111' });
  process.env.CLAUDE_CODE_HOST_SESSION_ID = 'local_11111111-1111-1111-1111-111111111111';
  assert.doesNotMatch(contexto({ cwd: pasta, session_id: 's1' }), /Esta sessão não tem item/);
  delete process.env.CLAUDE_CODE_HOST_SESSION_ID;
  const fora = contexto({ cwd: pasta, session_id: 's1' });
  assert.match(fora, /Do outro/);
  assert.match(fora, /Meu/);
  assert.doesNotMatch(fora, /Esta sessão não tem item/);
});
