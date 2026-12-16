import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { main } from '../lib/cli.mjs';
import * as estado from '../lib/estado.mjs';
import { ligar, desligar, marcarEntregue, pendente } from '../lib/ausencia.mjs';
import { lembrarResumo } from '../hooks/ausencia-na-volta.mjs';
import { contexto } from '../hooks/inicio.mjs';

let pasta;
beforeEach(() => {
  process.env.ICHIKAWA_HOME = mkdtempSync(join(tmpdir(), 'ichikawa-'));
  process.env.CLAUDE_CONFIG_DIR = mkdtempSync(join(tmpdir(), 'claude-'));
  delete process.env.CLAUDE_CODE_HOST_SESSION_ID;
  pasta = mkdtempSync(join(tmpdir(), 'proj-'));
});

// Ontem, e não uma data fixa: o resumo só é cobrado dentro do prazo, e a data fixa venceu.
const periodo = () => {
  const ontem = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  ligar({ por: 't', agora: new Date(`${ontem}T12:00:00Z`) });
  desligar({ por: 't', agora: new Date(`${ontem}T20:30:00Z`) });
};

test('lembrarResumo: orquestradora com período pendente recebe o comando; sem papel e depois de entregue, null', async () => {
  periodo();
  const projeto = estado.nomeDoProjeto(pasta);
  const entrada = { session_id: 'sessao-volta-1', cwd: pasta, prompt: 'voltei' };
  assert.equal(lembrarResumo(entrada), null, 'sem papel');
  await main(['papel', 'orquestradora', '--sessao-id', 'sessao-volta-1'], () => {});
  const texto = lembrarResumo(entrada);
  assert.match(texto, /perguntas ausente resumo/);
  assert.match(texto, /perguntas ausente livres/);
  assert.match(texto, /perguntas ausente entregue/);
  assert.match(texto, /09:00 a 17:30/);
  marcarEntregue(projeto, pendente(projeto));
  assert.equal(lembrarResumo(entrada), null, 'entregue');
});

test('lembrarResumo: modo ainda ligado não cobra', async () => {
  ligar({ por: 't' });
  await main(['papel', 'orquestradora', '--sessao-id', 'sessao-volta-2'], () => {});
  assert.equal(lembrarResumo({ session_id: 'sessao-volta-2', cwd: pasta }), null);
});

test('contexto: modo ligado diz que a dona fica livre; orquestradora com resumo pendente recebe o lembrete', async () => {
  ligar({ por: 't' });
  assert.match(contexto({ session_id: 'sessao-volta-3', cwd: pasta }), /fica livre/);
  desligar({ por: 't' });
  await main(['papel', 'orquestradora', '--sessao-id', 'sessao-volta-4'], () => {});
  assert.match(contexto({ session_id: 'sessao-volta-4', cwd: pasta }), /perguntas ausente resumo/);
  assert.doesNotMatch(contexto({ session_id: 'sessao-volta-5', cwd: pasta }), /perguntas ausente resumo/);
});
