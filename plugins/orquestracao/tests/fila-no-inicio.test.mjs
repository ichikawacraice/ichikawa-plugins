// O início da sessão da orquestradora lista a fila do projeto (itens sem dona) e as donas paradas, com o comando para agir.
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { main } from '../lib/cli.mjs';
import * as estado from '../lib/estado.mjs';
import { contexto } from '../hooks/inicio.mjs';

let pasta;
let projeto;
beforeEach(() => {
  process.env.ICHIKAWA_HOME = mkdtempSync(join(tmpdir(), 'ichikawa-'));
  process.env.CLAUDE_CONFIG_DIR = mkdtempSync(join(tmpdir(), 'claude-'));
  delete process.env.CLAUDE_CODE_HOST_SESSION_ID;
  pasta = join(mkdtempSync(join(tmpdir(), 'raiz-')), 'kit');
  mkdirSync(pasta);
  projeto = estado.nomeDoProjeto(pasta);
});

const gravarApp = (sessoes, lidoHaMs = 30_000) => writeFileSync(join(process.env.ICHIKAWA_HOME, 'sessoes-do-app.json'),
  JSON.stringify({ lidoEm: new Date(Date.now() - lidoHaMs).toISOString(), sessoes }));

const orquestradora = async (id) => { await main(['papel', 'orquestradora', '--sessao-id', id], () => {}); return id; };

/** Só as linhas da fila e das donas paradas (o mural do início também cita os itens vivos). */
const listas = (texto) => (texto.match(/^(Fila do projeto|Donas paradas).*$/gm) ?? []).join('\n');

test('orquestradora vê a fila e as donas paradas com o comando para agir; trabalhando e outro projeto ficam de fora', async () => {
  estado.criar('itens', projeto, { titulo: 'Sem dona ainda', etapa: 'planejamento' });
  estado.criar('itens', projeto, { titulo: 'Dona arquivada', etapa: 'execucao', sessao: 'local_arq' });
  estado.criar('itens', projeto, { titulo: 'Dona sumiu', etapa: 'execucao', sessao: 'local_sumiu' });
  estado.criar('itens', projeto, { titulo: 'Dona viva', etapa: 'execucao', sessao: 'local_viva' });
  estado.criar('itens', projeto, { titulo: 'PR mergeado', etapa: 'pr', sessao: 'local_merge' });
  estado.criar('itens', 'outro', { titulo: 'Fila de outro projeto', etapa: 'planejamento' });
  gravarApp([
    { sessionId: 'local_arq', title: 'x', cwd: pasta, isArchived: true },
    { sessionId: 'local_viva', title: 'y', cwd: pasta, isRunning: true },
    { sessionId: 'local_merge', title: 'z', cwd: pasta, isArchived: true, prNumber: 9, prState: 'MERGED' },
  ]);
  const texto = contexto({ session_id: await orquestradora('sessao-fila-1'), cwd: pasta });
  const sig = estado.sigla(projeto);
  assert.match(texto, new RegExp(`${sig}-F1 · Sem dona ainda`));
  assert.match(texto, new RegExp(`${sig}-F2 · Dona arquivada — A dona foi arquivada sem gravar a entrega`));
  assert.match(texto, new RegExp(`${sig}-F3 · Dona sumiu — A sessão dona não está aberta no app`));
  assert.match(texto, new RegExp(`${sig}-F5 · PR mergeado — .*PR #9 mergeado`));
  assert.doesNotMatch(texto.match(/^Donas paradas:.*$/m)[0], /\.\./, "sem ponto duplicado depois do motivo");
  // O mural (todo papel) lista os itens vivos; aqui o que importa é a fila e as paradas.
  assert.doesNotMatch(listas(texto), /Dona viva/);
  assert.doesNotMatch(texto, /Fila de outro projeto/);
  assert.match(texto, /perguntas item entregar/);
  assert.match(texto, /descartado/);
});

test('leitura velha do app: só a fila, e avisa que as paradas não foram conferidas', async () => {
  estado.criar('itens', projeto, { titulo: 'Sem dona ainda', etapa: 'planejamento' });
  estado.criar('itens', projeto, { titulo: 'Dona sumiu', etapa: 'execucao', sessao: 'local_sumiu' });
  gravarApp([], 60 * 60_000);
  const texto = contexto({ session_id: await orquestradora('sessao-fila-2'), cwd: pasta });
  assert.match(texto, /Sem dona ainda/);
  assert.doesNotMatch(listas(texto), /Dona sumiu/);
  assert.match(texto, /sem o status do app/);
});

test('sem fila nem parada, nada; sessão sem papel não recebe a lista', async () => {
  estado.criar('itens', projeto, { titulo: 'Sem dona ainda', etapa: 'planejamento' });
  assert.doesNotMatch(contexto({ session_id: 'sessao-fila-3', cwd: pasta }), /Fila do projeto/);
  estado.criar('itens', projeto, { titulo: 'Fechado', etapa: 'descartado' });
  const outra = mkdtempSync(join(tmpdir(), 'vazio-'));
  assert.doesNotMatch(contexto({ session_id: await orquestradora('sessao-fila-4'), cwd: outra }), /Fila do projeto/);
});
