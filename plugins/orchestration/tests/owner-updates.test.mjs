import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { main } from '../lib/cli.mjs';
import * as estado from '../lib/estado.mjs';
import { marcadorDe } from '../hooks/comum.mjs';
import { linhasDeNovidade, novidadesDasDonas } from '../hooks/novidades-das-donas.mjs';

let pasta;
beforeEach(() => {
  process.env.ICHIKAWA_HOME = mkdtempSync(join(tmpdir(), 'ichikawa-'));
  delete process.env.CLAUDE_CODE_HOST_SESSION_ID;
  pasta = mkdtempSync(join(tmpdir(), 'proj-'));
});

const DESDE = '2026-12-06T10:00:00.000Z';
const DEPOIS = '2026-12-06T11:00:00.000Z';
const ANTES = '2026-12-06T09:00:00.000Z';
const ORQ = `local_${'a'.repeat(8)}-aaaa-aaaa-aaaa-${'a'.repeat(12)}`;
const item = (id, desfecho, em, extra = {}) => ({ id, titulo: `t${id}`, pr: 12, entrega: { desfecho, resultado: 'x'.repeat(100), em, ...extra } });

test('linhasDeNovidade: uma linha por entrega e por pergunta nova, sem o que é velho nem o da orquestradora', () => {
  const linhas = linhasDeNovidade({
    projeto: 'kit',
    desde: DESDE,
    sessao: ORQ,
    itens: [item('F7', 'entregue', DEPOIS), item('F8', 'parcial', DEPOIS), item('F9', 'parado', DEPOIS), item('F6', 'entregue', ANTES), { id: 'F5', titulo: 'sem entrega' }],
    perguntas: [
      { id: 'Q3', titulo: 'Qual cor?', item: 'F7', estado: 'aberta', criadoEm: DEPOIS, sessao: 'local_outra' },
      { id: 'Q4', titulo: 'Minha', item: 'F7', estado: 'aberta', criadoEm: DEPOIS, sessao: ORQ },
      { id: 'Q2', titulo: 'Velha', item: 'F7', estado: 'aberta', criadoEm: ANTES },
      { id: 'Q5', titulo: 'Respondida', item: 'F7', estado: 'respondida', criadoEm: DEPOIS },
    ],
  });
  assert.deepEqual(linhas, [
    'KIT-F7 · 🟢 entregou · PR #12',
    'KIT-F8 · 🟢 entregou em parte · PR #12',
    `KIT-F9 · 🔴 parada · ${'x'.repeat(80)}…`,
    'KIT-F7 · 🟡 aguarda · KIT-Q3 Qual cor?',
  ]);
});

test('linhasDeNovidade: mais de 10 eventos, 10 linhas e a contagem do resto', () => {
  const itens = Array.from({ length: 12 }, (_, i) => item(`F${i + 1}`, 'entregue', DEPOIS));
  const linhas = linhasDeNovidade({ projeto: 'kit', desde: DESDE, sessao: ORQ, itens, perguntas: [] });
  assert.equal(linhas.length, 11);
  assert.equal(linhas[10], '+2');
});

test('novidadesDasDonas: sem papel nada; primeira mensagem só marca; a seguinte traz a entrega nova', async () => {
  const entrada = { session_id: 'sessao-novidade-1', cwd: pasta, prompt: 'oi' };
  assert.equal(novidadesDasDonas(entrada, new Date(DESDE)), null);
  assert.equal(existsSync(`${marcadorDe('sessao-novidade-1')}.visto`), false, 'sem papel não marca');

  await main(['papel', 'orquestradora', '--sessao-id', 'sessao-novidade-1'], () => {});
  assert.equal(novidadesDasDonas(entrada, new Date(DESDE)), null, 'primeira vez só marca');

  const projeto = estado.nomeDoProjeto(pasta);
  const criado = estado.criar('itens', projeto, { titulo: 'tema', etapa: 'feito' });
  estado.atualizar('itens', projeto, criado.id, { pr: 7, entrega: { desfecho: 'entregue', em: DEPOIS } });

  const texto = novidadesDasDonas(entrada, new Date('2026-12-06T12:00:00.000Z'));
  assert.match(texto, /🟢 entregou · PR #7/);
  assert.match(texto, /Inari/);
  assert.equal(novidadesDasDonas(entrada, new Date('2026-12-06T13:00:00.000Z')), null, 'já visto');
});
