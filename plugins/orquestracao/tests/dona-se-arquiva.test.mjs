import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { cobrarArquivamento } from '../hooks/dona-se-arquiva.mjs';

// 04/12/2026: IZA-F763, IZA-F757 e INA-F34 gravaram a entrega, chamaram o wrap_up e terminaram o turno sem o
// archive_session; INA-F33 teve o arquivamento recusado (mensagem esperando) e não tentou de novo no turno seguinte.

const ENTREGAR = 'perguntas item entregar IZA-F763 --desfecho entregue --resultado "release no ar" --pr 3604';
let pasta;
let n = 0;

beforeEach(() => {
  process.env.ICHIKAWA_HOME = mkdtempSync(join(tmpdir(), 'ichikawa-'));
  mkdirSync(join(process.env.ICHIKAWA_HOME, 'papeis'), { recursive: true });
  pasta = mkdtempSync(join(tmpdir(), 'transcript-'));
});

/** Um turno: o pedido e as chamadas de shell da sessão. */
function turno(comandos, pedido = 'segue') {
  const linhas = [{ type: 'user', message: { role: 'user', content: pedido } }];
  for (const command of comandos) {
    linhas.push({ type: 'assistant', message: { content: [{ type: 'tool_use', name: 'Bash', input: { command } }] } });
  }
  linhas.push({ type: 'assistant', message: { content: [{ type: 'text', text: 'IZA-F763 entregue.' }] } });
  const caminho = join(pasta, `t${n += 1}.jsonl`);
  writeFileSync(caminho, linhas.map((l) => JSON.stringify(l)).join('\n'));
  return caminho;
}

const entrada = (transcript_path, extra = {}) => ({ session_id: 'dona-1234-abcd', transcript_path, ...extra });

test('turno que gravou a entrega e termina sem se arquivar volta à sessão com o archive_session', () => {
  const saida = cobrarArquivamento(entrada(turno([ENTREGAR])));
  assert.equal(saida?.decision, 'block');
  assert.match(saida.reason, /archive_session/);
  assert.match(saida.reason, /"self"/);
});

test('no Windows a entrega pelo perguntas.cmd também conta', () => {
  assert.equal(cobrarArquivamento(entrada(turno([ENTREGAR.replace('perguntas', 'perguntas.cmd')])))?.decision, 'block');
});

test('arquivamento recusado: o turno seguinte da mesma sessão cobra de novo, sem entregar outra vez', () => {
  cobrarArquivamento(entrada(turno([ENTREGAR])));
  assert.equal(cobrarArquivamento(entrada(turno(['ls']), { stop_hook_active: true })), null, 'a volta forçada não cobra de novo');
  assert.equal(cobrarArquivamento(entrada(turno(['ls'], 'mensagem da orquestradora')))?.decision, 'block');
});

test('cobra no máximo três turnos, para não prender quem decidiu ficar aberta', () => {
  cobrarArquivamento(entrada(turno([ENTREGAR])));
  cobrarArquivamento(entrada(turno(['ls'])));
  cobrarArquivamento(entrada(turno(['ls'])));
  assert.equal(cobrarArquivamento(entrada(turno(['ls']))), null);
});

test('sessão que não gravou entrega não é cobrada', () => {
  assert.equal(cobrarArquivamento(entrada(turno(['perguntas item etapa F7 pr --pr 12', 'git push']))), null);
});

test('modo ausente ligado: a dona fica livre, não se arquiva', () => {
  writeFileSync(join(process.env.ICHIKAWA_HOME, 'ausente.json'), '{"ligado":true,"desde":"2026-12-04T00:07:33-03:00"}');
  assert.equal(cobrarArquivamento(entrada(turno([ENTREGAR]))), null);
});

test('a orquestradora que grava a entrega de um item não é mandada se arquivar', () => {
  writeFileSync(join(process.env.ICHIKAWA_HOME, 'papeis', 'dona-1234-abcd'), 'orquestradora');
  assert.equal(cobrarArquivamento(entrada(turno([ENTREGAR]))), null);
});
