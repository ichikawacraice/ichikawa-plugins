import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import * as estado from '../lib/estado.mjs';
import { ligar, desligar, periodo, pendente, marcarEntregue, donasLivres, isoSP, montarResumo, emMarkdown } from '../lib/ausencia.mjs';

const arquivo = () => join(estado.raiz(), 'ausente.json');
const DIA = 24 * 3600 * 1000;

beforeEach(() => {
  process.env.ICHIKAWA_HOME = mkdtempSync(join(tmpdir(), 'ausencia-'));
});

test('isoSP escreve em São Paulo sem milissegundos', () => {
  assert.equal(isoSP(new Date('2026-12-02T00:00:00.123Z')), '2026-12-01T21:00:00-03:00');
});

test('ligar grava e, já ligado, devolve o atual sem regravar', () => {
  const a = ligar({ por: 'barra', agora: new Date('2026-12-02T00:00:00Z') });
  assert.deepEqual(a, { ligado: true, desde: '2026-12-01T21:00:00-03:00', por: 'barra' });
  const b = ligar({ por: 'chat', agora: new Date('2026-12-02T05:00:00Z') });
  assert.deepEqual(b, a);
});

test('desligar guarda o período do ligar', () => {
  ligar({ por: 'barra', agora: new Date('2026-12-02T00:00:00Z') });
  const r = desligar({ por: 'barra', agora: new Date('2026-12-02T02:00:00Z') });
  const p = { desde: '2026-12-01T21:00:00-03:00', ate: '2026-12-01T23:00:00-03:00' };
  assert.deepEqual(r, { ligado: false, ...p, por: 'barra' });
  assert.equal(JSON.parse(readFileSync(arquivo(), 'utf8')).ligado, false);
  assert.deepEqual(periodo(), p);
});

test('desligar com o modo já desligado não mexe no período', () => {
  ligar({ por: 'barra', agora: new Date('2026-12-02T00:00:00Z') });
  desligar({ por: 'barra', agora: new Date('2026-12-02T02:00:00Z') });
  const antes = readFileSync(arquivo(), 'utf8');
  assert.equal(desligar({ por: 'chat', agora: new Date('2026-12-03T02:00:00Z') }), null);
  assert.equal(readFileSync(arquivo(), 'utf8'), antes);
});

test('desligar sem arquivo devolve null e não grava', () => {
  assert.equal(desligar({ por: 'x' }), null);
  assert.equal(estado.lerJson(arquivo()), null);
});

test('ausente.json antigo sem ate não vira período', () => {
  writeFileSync(arquivo(), '{"ligado":false,"desde":"2026-12-01T21:00:00-03:00"}');
  assert.equal(periodo(), null);
  assert.equal(pendente('a'), null);
});

test('periodo é null com o modo ligado', () => {
  ligar({ por: 'barra' });
  assert.equal(periodo(), null);
});

function periodoDesligado() {
  ligar({ por: 'barra', agora: new Date('2026-12-02T00:00:00Z') });
  desligar({ por: 'barra', agora: new Date('2026-12-02T02:00:00Z') });
  return periodo();
}

test('pendente some com a marca do projeto e só dele', () => {
  const p = periodoDesligado();
  const agora = Date.parse('2026-12-02T03:00:00Z');
  assert.deepEqual(pendente('a', agora), p);
  const caminho = marcarEntregue('a', p, new Date(agora));
  assert.equal(caminho, join(estado.raiz(), 'ausencias', 'a', '2026-12-01T21-00-00-03-00.json'));
  assert.deepEqual(estado.lerJson(caminho).periodo, p);
  assert.equal(pendente('a', agora), null);
  assert.deepEqual(pendente('b', agora), p);
});

test('pendente vence em 7 dias', () => {
  const p = periodoDesligado();
  assert.deepEqual(pendente('a', Date.parse(p.ate) + 6 * DIA), p);
  assert.equal(pendente('a', Date.parse(p.ate) + 8 * DIA), null);
});

/** O `sessoes-do-app.json` que a barra grava, com estas sessões vivas (não arquivadas). */
function appMostra(...ids) {
  writeFileSync(join(process.env.ICHIKAWA_HOME, 'sessoes-do-app.json'), JSON.stringify({
    lidoEm: '2026-12-01T15:00:00Z', sessoes: ids.map((sessionId) => ({ sessionId, isArchived: false })),
  }));
}

function item(projeto, id, campos) {
  estado.criar('itens', projeto, { titulo: id, ...campos }, new Date('2026-12-01T10:00:00Z'));
}

test('dona livre: sessão de item fechado que não toca item vivo', () => {
  item('p', 'F1', { sessao: 'local_a', etapa: 'feito', entrega: { em: '2026-12-01T12:00:00Z' } });
  item('p', 'F2', { sessao: 'local_b', etapa: 'feito', entrega: { em: '2026-12-01T13:00:00Z' } });
  item('p', 'F3', { sessao: 'local_b', etapa: 'execucao' });
  item('p', 'F4', { etapa: 'feito' });
  appMostra('local_a', 'local_b');
  const livres = donasLivres('p');
  assert.equal(livres.length, 1);
  assert.equal(livres[0].sessao, 'local_a');
  assert.deepEqual(livres[0].itens, ['F1']);
});

test('donas livres: a entrega mais recente vem primeiro', () => {
  item('p', 'F1', { sessao: 'local_a', etapa: 'feito', entrega: { em: '2026-12-01T12:00:00Z' } });
  item('p', 'F2', { sessao: 'local_b', etapa: 'feito', entrega: { em: '2026-12-01T13:00:00Z' } });
  appMostra('local_a', 'local_b');
  assert.deepEqual(donasLivres('p').map((d) => d.sessao), ['local_b', 'local_a']);
  assert.equal(donasLivres('p')[0].ultimaEntrega, '2026-12-01T13:00:00Z');
});

// Medido em 05/12/2026 (ICH-F66): `ausente livres` listava 44 donas com a sessão já arquivada. Vale só a sessão que o
// app ainda mostra sem arquivar; sem leitura do app, nenhuma (não há como saber se está viva).
test('donas livres: só a sessão que o app mostra e não arquivou', () => {
  item('p', 'F1', { sessao: 'local_viva', etapa: 'feito', entrega: { em: '2026-12-01T12:00:00Z' } });
  item('p', 'F2', { sessao: 'local_arquivada', etapa: 'feito', entrega: { em: '2026-12-01T13:00:00Z' } });
  item('p', 'F3', { sessao: 'local_sumida', etapa: 'feito', entrega: { em: '2026-12-01T14:00:00Z' } });
  writeFileSync(join(process.env.ICHIKAWA_HOME, 'sessoes-do-app.json'), JSON.stringify({
    lidoEm: '2026-12-01T15:00:00Z',
    sessoes: [{ sessionId: 'local_viva', isArchived: false }, { sessionId: 'local_arquivada', isArchived: true }],
  }));
  assert.deepEqual(donasLivres('p').map((d) => d.sessao), ['local_viva']);
  unlinkSync(join(process.env.ICHIKAWA_HOME, 'sessoes-do-app.json'));
  assert.deepEqual(donasLivres('p'), [], 'sem o arquivo do app, nenhuma');
});

test('donas livres: a orquestradora do projeto não é dona livre, mesmo tendo sido dona de um item', () => {
  const orq = 'local_11111111-2222-3333-4444-555555555555';
  item('p', 'F1', { sessao: orq, etapa: 'feito', entrega: { em: '2026-12-01T12:00:00Z' } });
  item('p', 'F2', { sessao: 'local_a', etapa: 'feito', entrega: { em: '2026-12-01T13:00:00Z' } });
  estado.gravarOrquestradora('p', orq);
  appMostra(orq, 'local_a');
  assert.deepEqual(donasLivres('p').map((d) => d.sessao), ['local_a']);
});

// ---- resumo ----
const DESDE = '2026-12-01T00:00:00Z';
const ATE = '2026-12-01T12:00:00Z';
const DENTRO = '2026-12-01T06:00:00Z';
const ANTES = '2026-11-30T10:00:00Z';
const semGit = () => mkdtempSync(join(tmpdir(), 'ausencia-sem-git-'));

function itemEm(projeto, id, campos, criadoEm = ANTES) {
  const r = estado.criar('itens', projeto, { titulo: id, ...campos }, new Date(criadoEm));
  assert.equal(r.id, id);
}

test('resumo separa entregue, andou, parado e sem dona', () => {
  itemEm('p', 'F1', { sessao: 'local_a', etapa: 'feito', historico: [{ etapa: 'execucao', em: ANTES }, { etapa: 'feito', em: DENTRO }],
    entrega: { desfecho: 'feito', resultado: 'ok', proximos: 'nada', em: DENTRO } });
  itemEm('p', 'F2', { sessao: 'local_b', etapa: 'execucao', historico: [{ etapa: 'planejamento', em: ANTES }, { etapa: 'execucao', em: DENTRO }] });
  itemEm('p', 'F3', { sessao: 'local_c', etapa: 'execucao', historico: [{ etapa: 'execucao', em: ANTES }] });
  itemEm('p', 'F4', { etapa: 'planejamento', historico: [{ etapa: 'planejamento', em: ANTES }] });
  itemEm('p', 'F5', { sessao: 'local_d', etapa: 'execucao', historico: [{ etapa: 'execucao', em: ANTES }] });
  estado.criar('perguntas', 'p', { titulo: 'qual?', item: 'F3', estado: 'aberta' }, new Date(DENTRO));
  estado.criar('perguntas', 'p', { titulo: 'velha', item: 'F5', estado: 'respondida', respondidaEm: ANTES }, new Date(ANTES));
  estado.criar('perguntas', 'p', { titulo: 'antiga ainda aberta', estado: 'aberta' }, new Date(ANTES));
  const r = montarResumo({ projeto: 'p', desde: DESDE, ate: ATE, repo: semGit() });
  assert.deepEqual(r.entregues.map((x) => x.id), ['F1']);
  assert.equal(r.entregues[0].resultado, 'ok');
  assert.deepEqual(r.andaram, [{ id: 'F2', titulo: 'F2', de: 'planejamento', para: 'execucao' }]);
  assert.deepEqual(r.parados.map((x) => [x.id, x.motivo]), [['F5', 'sem movimento'], ['F3', `pergunta aberta ${estado.rotulo('p', 'Q1')}`]]);
  assert.deepEqual(r.semDona, [{ id: 'F4', titulo: 'F4' }]);
  assert.deepEqual(r.perguntas.abertas.map((q) => q.titulo).sort(), ['antiga ainda aberta', 'qual?']);
  assert.equal(r.perguntas.respondidas.length, 0);
});

test('resumo acha a sessão reaproveitada', () => {
  itemEm('p', 'F1', { sessao: 'local_a', etapa: 'feito', entrega: { em: ANTES } });
  itemEm('p', 'F2', { sessao: 'local_a', etapa: 'planejamento', historico: [{ etapa: 'planejamento', em: DENTRO }] }, DENTRO);
  const r = montarResumo({ projeto: 'p', desde: DESDE, ate: ATE, repo: semGit() });
  assert.deepEqual(r.reaproveitadas, [{ sessao: 'local_a', de: ['F1'], para: 'F2' }]);
});

test('resumo sem git não lança', () => {
  const r = montarResumo({ projeto: 'p', desde: DESDE, ate: ATE, repo: semGit() });
  assert.deepEqual(r.tronco, []);
  assert.equal(r.avisos.length, 1);
});

test('resumo lê o tronco do repositório', () => {
  const base = mkdtempSync(join(tmpdir(), 'ausencia-git-'));
  const remoto = join(base, 'remoto.git');
  const repo = join(base, 'repo');
  mkdirSync(repo);
  const git = (cwd, ...args) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...args], {
    cwd, stdio: 'pipe', env: { ...process.env, GIT_AUTHOR_DATE: DENTRO, GIT_COMMITTER_DATE: DENTRO },
  });
  git(base, 'init', '--bare', '-q', remoto);
  git(repo, 'init', '-q', '-b', 'develop');
  writeFileSync(join(repo, 'a.txt'), 'x');
  git(repo, 'add', '.');
  git(repo, 'commit', '-q', '-m', 'feat: x (#5)');
  git(repo, 'remote', 'add', 'origin', remoto);
  git(repo, 'push', '-q', 'origin', 'develop');
  const r = montarResumo({ projeto: 'p', desde: DESDE, ate: ATE, repo });
  assert.deepEqual(r.avisos, []);
  assert.equal(r.tronco.length, 1);
  assert.equal(r.tronco[0].pr, 5);
  assert.equal(r.tronco[0].titulo, 'feat: x (#5)');
});

test('markdown mostra o período em SP e diz nada quando não pede você', () => {
  const r = montarResumo({ projeto: 'p', desde: '2026-12-01T00:00:00Z', ate: '2026-12-01T10:30:00Z', repo: semGit() });
  const md = emMarkdown(r);
  assert.match(md, /^## Enquanto você esteve fora — p/);
  assert.match(md, /21:00/);
  assert.match(md, /Pede você/);
  assert.match(md, /nada/);
});
