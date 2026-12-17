import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import * as estado from '../lib/estado.mjs';
import { duracao, esteira, lerSessoesDoApp, projetoDaPasta, sessoesDaPagina, temposDasEtapas } from '../lib/sessoes.mjs';

const AGORA = Date.UTC(2026, 10, 13, 18, 0);
const ha = (min) => new Date(AGORA - min * 60_000).toISOString();
const app = (sessoes, lidoMin = 1) => ({ lidoEm: AGORA - lidoMin * 60_000, sessoes, erro: null });
const s = (id, extra = {}) => ({ sessionId: id, titulo: id, projeto: 'kit', arquivada: false, rodando: false, pr: null, prEstado: null, ultimaAtividade: ha(2), link: null, ...extra });
const item = (id, etapa, sessao, extra = {}) => ({ projeto: 'kit', i: { id, titulo: `t${id}`, etapa, sessao, pr: null, ...extra } });

beforeEach(() => { process.env.ICHIKAWA_HOME = mkdtempSync(join(tmpdir(), 'ichikawa-')); });

test('projetoDaPasta: worktree conta como o repositório', () => {
  assert.equal(projetoDaPasta('/p/ichikawa-plugins/.claude/worktrees/x-1'), 'ichikawa-plugins');
  assert.equal(projetoDaPasta('/p/Izanagi/'), 'Izanagi');
  assert.equal(projetoDaPasta('C:\\Users\\x\\ichikawa-plugins'), 'ichikawa-plugins', 'cwd do Windows, com \\');
  assert.equal(projetoDaPasta('C:\\Users\\x\\ichikawa-plugins\\.claude\\worktrees\\x-1\\'), 'ichikawa-plugins');
  assert.equal(projetoDaPasta(''), null);
});

test('lerSessoesDoApp: sem arquivo, ilegível e bom; não confia no conteúdo', () => {
  const raiz = process.env.ICHIKAWA_HOME;
  assert.equal(lerSessoesDoApp(raiz).erro, 'sem-arquivo');
  writeFileSync(join(raiz, 'sessoes-do-app.json'), '{');
  assert.equal(lerSessoesDoApp(raiz).erro, 'ilegivel');
  writeFileSync(join(raiz, 'sessoes-do-app.json'), JSON.stringify({ lidoEm: ha(1), sessoes: [
    { sessionId: 'local_a', title: 'A', cwd: '/p/kit/.claude/worktrees/w', isRunning: true, prNumber: 4, prState: 'OPEN', link: 'javascript:alert(1)' },
    { title: 'sem id' },
  ] }));
  const lido = lerSessoesDoApp(raiz);
  assert.equal(lido.erro, null);
  assert.equal(lido.sessoes.length, 1);
  assert.deepEqual({ ...lido.sessoes[0] }, { sessionId: 'local_a', titulo: 'A', projeto: 'kit', arquivada: false, rodando: true, pr: 4, prEstado: 'OPEN', ultimaAtividade: null, link: null });
});

test('esteira: planejamento → execução → revisão → PR → entregue, pela etapa', () => {
  assert.deepEqual(esteira('revisao').map((e) => e.estado), ['feito', 'feito', 'agora', 'falta', 'falta']);
  assert.deepEqual(esteira('pr').map((e) => e.nome), ['planejamento', 'execução', 'revisão', 'PR', 'entregue']);
  assert.equal(esteira(undefined)[0].estado, 'agora');
});

test('estado por urgência: esperando › parada › no PR › em revisão › trabalhando; PR e rodando vêm do app', () => {
  const r = sessoesDaPagina({
    itens: [
      item('F1', 'execucao', 'local_1'),
      item('F2', 'pr', 'local_2', { pr: 9 }),
      item('F3', 'execucao', 'local_3'),
      item('F4', 'revisao', 'local_4'),
      item('F5', 'execucao', 'local_sumiu'),
      item('F6', 'execucao', 'local_6'),
    ],
    perguntas: [{ projeto: 'kit', p: { id: 'Q1', item: 'F3', titulo: 'Apagar?' } }, { projeto: 'outro', p: { id: 'Q2', item: 'F1' } }],
    app: app([
      s('local_1', { rodando: true }), s('local_2', { pr: 9, prEstado: 'MERGED' }), s('local_3'), s('local_4'),
      s('local_6', { ultimaAtividade: ha(45) }), s('local_orq', { titulo: 'orquestradora' }), s('local_fora', { projeto: 'desconhecido' }),
    ]),
    projetos: ['kit'],
    agora: AGORA,
  });
  const [g] = r.grupos;
  assert.deepEqual(g.sessoes.map((x) => `${x.item}:${x.estado}`), ['F3:esperando', 'F5:parada', 'F6:parada', 'F2:no-pr', 'F4:revisando', 'F1:trabalhando']);
  const porItem = Object.fromEntries(g.sessoes.map((x) => [x.item, x]));
  assert.deepEqual(porItem.F3.perguntas, [{ id: 'Q1', titulo: 'Apagar?' }], 'a pergunta de outro projeto não conta');
  assert.match(porItem.F5.motivo, /não está aberta/);
  assert.match(porItem.F6.motivo, /Sem movimento/);
  assert.deepEqual([porItem.F2.pr, porItem.F2.prEstado], [9, 'MERGED']);
  assert.equal(porItem.F1.rodando, true);
  assert.deepEqual(g.outras.map((o) => o.titulo), ['orquestradora'], 'sem item só do projeto conhecido');
  assert.equal(r.total, 7);
});

test('id gravado que não bate: acha a dona aberta pelo código do item no título (ICH-F38)', () => {
  const r = sessoesDaPagina({
    itens: [
      item('F33', 'execucao', 'b82d761a-df18-4096-9c8a-362d942e037a'), // id do transcript, não do app
      item('F48', 'revisao', 'local_trocada'), // a dona foi reaberta e o item ficou com a antiga
      item('F4', 'execucao', 'local_sumiu'), // F4 não pode casar com KIT-F48
      item('F7', 'execucao', null),
    ],
    perguntas: [],
    app: app([
      s('local_33', { titulo: 'KIT-F33 · Laço do modo', rodando: true }),
      s('local_48', { titulo: 'KIT-F48 · Builder acorda' }),
      s('local_48_velha', { titulo: 'KIT-F48 · Builder acorda', arquivada: true }),
      s('local_outro', { titulo: 'KIT-F7 · De outro projeto', projeto: 'outro' }),
    ]),
    projetos: ['kit', 'outro'],
    sigla: () => 'KIT',
    agora: AGORA,
  });
  const porItem = Object.fromEntries(r.grupos.find((g) => g.projeto === 'kit').sessoes.map((x) => [x.item, x]));
  assert.deepEqual([porItem.F33.estado, porItem.F33.rodando], ['trabalhando', true]);
  assert.equal(porItem.F48.estado, 'revisando');
  assert.equal(porItem.F4.estado, 'parada');
  assert.equal(porItem.F7, undefined, 'sem sessão gravada nem achada pelo título, não é cartão');
  assert.deepEqual(r.grupos.find((g) => g.projeto === 'kit').fila.map((x) => x.item), ['F7']);
  assert.deepEqual(r.grupos.find((g) => g.projeto === 'kit').outras, [], 'a dona achada pelo título não se repete em "outras"');
});

test('item sem dona vai para a fila: não conta como trabalhando; com pergunta aberta, segue esperando você (ICH-F52)', () => {
  const r = sessoesDaPagina({
    itens: [item('F9', 'planejamento', null), item('F2', 'planejamento', undefined), item('F3', 'planejamento', null), item('F1', 'execucao', 'local_1')],
    perguntas: [{ projeto: 'kit', p: { id: 'Q1', item: 'F3', titulo: 'Qual tela?' } }],
    app: app([s('local_1', { rodando: true })]),
    projetos: ['kit'],
    agora: AGORA,
  });
  const [g] = r.grupos;
  assert.deepEqual(g.sessoes.map((x) => `${x.item}:${x.estado}`), ['F3:esperando', 'F1:trabalhando']);
  assert.deepEqual(g.fila.map((x) => [x.item, x.titulo]), [['F2', 'tF2'], ['F9', 'tF9']], 'em ordem de F');
  assert.equal(r.emAndamento, 2, 'o selo do topo não conta a fila');
  const soFila = sessoesDaPagina({ itens: [item('F5', 'planejamento', null)], perguntas: [], app: app([]), projetos: ['kit'], agora: AGORA });
  assert.deepEqual([soFila.grupos[0].sessoes.length, soFila.grupos[0].fila.length, soFila.total, soFila.emAndamento], [0, 1, 1, 0]);
});

test('dona arquivada com o PR mergeado: falta fechar, no fim; arquivada sem PR mergeado: parada; ausente: a barra procura (ICH-F52)', () => {
  const r = sessoesDaPagina({
    itens: [
      item('F1', 'execucao', 'local_1'),
      item('F2', 'pr', 'local_2', { pr: 7 }),
      item('F3', 'execucao', 'local_3'),
      item('F4', 'execucao', 'local_00000000-0000-4000-8000-000000000004'),
      item('F5', 'execucao', 'b82d761a-df18-4096-9c8a-362d942e037a'),
    ],
    perguntas: [],
    app: app([
      s('local_1', { rodando: true }),
      s('local_2', { arquivada: true, pr: 7, prEstado: 'MERGED', ultimaAtividade: ha(600) }),
      s('local_3', { arquivada: true, pr: 8, prEstado: 'OPEN', ultimaAtividade: ha(600) }),
    ]),
    projetos: ['kit'],
    agora: AGORA,
  });
  const [g] = r.grupos;
  assert.deepEqual(g.sessoes.map((x) => `${x.item}:${x.estado}`), ['F3:parada', 'F4:parada', 'F5:parada', 'F1:trabalhando', 'F2:falta-fechar']);
  const porItem = Object.fromEntries(g.sessoes.map((x) => [x.item, x]));
  assert.match(porItem.F2.motivo, /arquivada com o PR #7 mergeado/);
  assert.match(porItem.F3.motivo, /arquivada sem gravar a entrega/);
  assert.match(porItem.F4.motivo, /não está aberta/);
  assert.equal(r.emAndamento, 4, 'falta fechar não conta como em andamento');
  assert.deepEqual(r.procuradas, ['local_00000000-0000-4000-8000-000000000004'], 'só o id do app que não está no arquivo');
  const velha = sessoesDaPagina({ itens: [item('F2', 'pr', 'local_2')], perguntas: [], app: app([s('local_2', { arquivada: true, pr: 7, prEstado: 'MERGED' })], 10), projetos: ['kit'], agora: AGORA });
  assert.equal(velha.grupos[0].sessoes[0].estado, 'no-pr', 'com a leitura velha não decide');
});

test('duracao: minutos, horas e dias, sem segundos', () => {
  assert.equal(duracao(20_000), 'menos de 1 min');
  assert.equal(duracao(7 * 60_000), '7 min');
  assert.equal(duracao(65 * 60_000), '1 h 5 min');
  assert.equal(duracao(2 * 3_600_000), '2 h');
  assert.equal(duracao(26 * 3_600_000), '1 d 2 h');
});

test('temposDasEtapas soma a etapa que volta e conta a atual até agora; sem histórico, diz que não há registro (ICH-F39)', () => {
  const historico = [
    { etapa: 'planejamento', em: ha(100) }, { etapa: 'execucao', em: ha(90) }, { etapa: 'revisao', em: ha(60) },
    { etapa: 'execucao', em: ha(50) }, { etapa: 'pr', em: ha(20) },
  ];
  const t = temposDasEtapas({ historico, criadoEm: ha(100) }, AGORA);
  assert.deepEqual(t.etapas.map((e) => [e.etapa, e.ms / 60_000, e.agora]), [['planejamento', 10, false], ['execucao', 60, false], ['revisao', 10, false], ['pr', 20, true]]);
  assert.equal(t.totalMs, 100 * 60_000);
  assert.equal(t.semRegistro, false);
  const velho = temposDasEtapas({ etapa: 'execucao', criadoEm: ha(30) }, AGORA);
  assert.deepEqual([velho.semRegistro, velho.etapas.length, velho.totalMs], [true, 0, 30 * 60_000]);
});

test('a sessão leva o andamento e os tempos do item para o Inari', () => {
  const r = sessoesDaPagina({
    itens: [item('F1', 'execucao', 'local_1', { andamento: { feito: 'plano', falta: 'testes', em: ha(5) }, historico: [{ etapa: 'planejamento', em: ha(30) }, { etapa: 'execucao', em: ha(10) }], criadoEm: ha(30) })],
    perguntas: [], app: app([s('local_1', { rodando: true })]), projetos: ['kit'], agora: AGORA,
  });
  const [x] = r.grupos[0].sessoes;
  assert.deepEqual([x.andamento.feito, x.andamento.falta], ['plano', 'testes']);
  assert.deepEqual(x.tempos.etapas.map((e) => e.etapa), ['planejamento', 'execucao']);
});

test('leitura do app velha: não decide parada nem rodando', () => {
  const r = sessoesDaPagina({ itens: [item('F1', 'execucao', 'local_sumiu'), item('F2', 'execucao', 'local_2')], perguntas: [], app: app([s('local_2', { rodando: true })], 10), projetos: ['kit'], agora: AGORA });
  assert.equal(r.fresca, false);
  assert.deepEqual(r.grupos[0].sessoes.map((x) => [x.estado, x.rodando]), [['trabalhando', false], ['trabalhando', false]]);
});
