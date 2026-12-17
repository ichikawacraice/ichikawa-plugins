import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readdirSync, readFileSync, writeFileSync, mkdirSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { boxFolder, writeCard, readOutputs, clearCard, consumeBoxAnswers } from '../lib/inari-box.mjs';
import * as state from '../lib/state.mjs';
import { main } from '../lib/cli.mjs';

const PROJECT = 'ichikawa-plugins';
const QUESTION = { id: 'Q7', title: 'T', case: 'C', ifUndecided: 'S', recommendation: 'R', createdAt: '2026-12-04T12:00:00.000Z' };
let tmp;
let box;

beforeEach(() => {
  tmp = mkdtempSync(join(tmpdir(), 'inari-box-'));
  process.env.ICHIKAWA_HOME = join(tmp, 'home');
  mkdirSync(process.env.ICHIKAWA_HOME);
  mkdirSync(join(tmp, 'Inari'));
  box = join(tmp, 'Inari', 'caixa');
  process.env.INARI_CAIXA = box;
  delete process.env.CLAUDE_CODE_HOST_SESSION_ID;
});

const output = (name, content) => {
  mkdirSync(join(box, 'saida'), { recursive: true });
  writeFileSync(join(box, 'saida', name), typeof content === 'string' ? content : JSON.stringify(content));
};

test("without Inari's folder it writes nothing", () => {
  process.env.INARI_CAIXA = join(tmp, 'none', 'caixa');
  assert.equal(writeCard(PROJECT, QUESTION), null);
  assert.equal(existsSync(join(tmp, 'none')), false);
});

test('with ICHIKAWA_HOME and without INARI_CAIXA the box is off', () => {
  assert.equal(boxFolder({ ICHIKAWA_HOME: '/x' }), null);
});

test("writes the card in Inari's format", () => {
  const path = writeCard(PROJECT, QUESTION);
  assert.equal(path, join(box, 'entrada', 'ICH-Q7.json'));
  // Windows has no POSIX permissions: chmod only toggles read-only, and the mode read is 0o666.
  if (process.platform !== 'win32') assert.equal(statSync(path).mode & 0o777, 0o600);
  assert.deepEqual(JSON.parse(readFileSync(path, 'utf8')), {
    versao: 1, id: 'ICH-Q7', origem: 'kit-orquestracao', titulo: 'T', corpo: 'C', seNaoDecidir: 'S', recomendacao: 'R',
    projeto: PROJECT, resposta: { tipo: 'texto', padrao: 'Yes, follow the recommendation.' },
    criadoEm: '2026-12-04T12:00:00.000Z', expiraEm: null,
  });
  assert.deepEqual(readdirSync(join(box, 'entrada')), ['ICH-Q7.json']);
});

test('reads only valid outputs', () => {
  writeCard(PROJECT, QUESTION);
  output('ICH-Q7.json', { versao: 1, id: 'ICH-Q7', resposta: 'Yes', respondidoEm: '2026-12-04T13:00:00.000Z' });
  output('.hidden.json', { id: '.hidden', resposta: 'x' });
  output('bad.json', '{');
  output('ICH-Q8.json', { id: 'OTHER', resposta: 'x' });
  output('ICH-Q9.json', { id: 'ICH-Q9' });
  output('ICH-Q10.json', { id: 'ICH-Q10', resposta: 'no input' });
  const read = readOutputs().sort((a, b) => a.id.localeCompare(b.id));
  assert.deepEqual(read, [
    { id: 'ICH-Q10', answer: 'no input', answeredAt: null, project: null },
    { id: 'ICH-Q7', answer: 'Yes', answeredAt: '2026-12-04T13:00:00.000Z', project: PROJECT },
  ]);
  assert.deepEqual(readdirSync(join(box, 'saida')).sort(), ['.hidden.json', 'ICH-Q10.json', 'ICH-Q7.json', 'ICH-Q8.json', 'ICH-Q9.json', 'bad.json']);
});

test('clearing deletes input and output', () => {
  writeCard(PROJECT, QUESTION);
  output('ICH-Q7.json', { id: 'ICH-Q7', resposta: 'Yes' });
  clearCard(PROJECT, 'Q7');
  assert.equal(existsSync(join(box, 'entrada', 'ICH-Q7.json')), false);
  assert.equal(existsSync(join(box, 'saida', 'ICH-Q7.json')), false);
  assert.doesNotThrow(() => clearCard(PROJECT, 'Q7'));
});

const APP_SESSION = 'local_12345678-1234-1234-1234-123456789abc';
const run = async (...args) => { const lines = []; await main(args, (l) => lines.push(l)); return lines.join('\n'); };
const requests = () => {
  const folder = join(process.env.ICHIKAWA_HOME, 'requests');
  return existsSync(folder) ? readdirSync(folder).map((n) => JSON.parse(readFileSync(join(folder, n), 'utf8'))) : [];
};
// An open question from the app's owner, with a card in the box; returns the label.
const questionWithCard = (extra = {}) => {
  const q = state.create('questions', 'p', { title: 'T', case: 'C', ifUndecided: 'S', recommendation: 'R', session: APP_SESSION, status: 'open', answer: null, answeredAt: null, ...extra });
  writeCard('p', q);
  return state.label('p', q.id);
};

test('questions new writes the card and answer clears it', async () => {
  const r = (await run('new', '--project', 'p', '--title', 'T', '--case', 'C', '--if-undecided', 'S', '--recommendation', 'R')).trim();
  assert.equal(existsSync(join(box, 'entrada', `${r}.json`)), true);
  await run('answer', r, 'ok', '--project', 'p');
  assert.equal(existsSync(join(box, 'entrada', `${r}.json`)), false);
});

test("Inari's answer becomes the answer in the file and count takes it to the session", async () => {
  const r = questionWithCard();
  output(`${r}.json`, { versao: 1, id: r, resposta: 'go ahead', respondidoEm: '2026-12-04T13:00:00.000Z' });
  assert.equal((await run('count')).trim(), '0');
  const q = state.read('questions', 'p', 'Q1');
  assert.equal(q.status, 'answered');
  assert.equal(q.via, 'inari');
  assert.equal(q.read, false);
  const list = requests();
  assert.equal(list.length, 1);
  assert.equal(list[0].session, APP_SESSION);
  assert.match(list[0].text, /: go ahead$/);
  assert.equal(existsSync(join(box, 'entrada', `${r}.json`)), false);
  assert.equal(existsSync(join(box, 'saida', `${r}.json`)), false);
});

test('an output for an already answered question only clears', () => {
  const r = questionWithCard({ status: 'answered', answer: 'before' });
  output(`${r}.json`, { id: r, resposta: 'after' });
  consumeBoxAnswers();
  assert.equal(state.read('questions', 'p', 'Q1').answer, 'before');
  assert.equal(requests().length, 0);
  assert.equal(existsSync(join(box, 'saida', `${r}.json`)), false);
});

test("someone else's output is left untouched", () => {
  output('SOMETHING-ELSE.json', { id: 'SOMETHING-ELSE', resposta: 'x' });
  output('ZZZ-Q99.json', { id: 'ZZZ-Q99', resposta: 'x' });
  assert.doesNotThrow(() => consumeBoxAnswers());
  assert.deepEqual(readdirSync(join(box, 'saida')).sort(), ['SOMETHING-ELSE.json', 'ZZZ-Q99.json']);
});

test('consuming twice records once', () => {
  const r = questionWithCard();
  output(`${r}.json`, { id: r, resposta: 'go ahead' });
  assert.deepEqual(consumeBoxAnswers(), [r]);
  assert.deepEqual(consumeBoxAnswers(), []);
  assert.equal(requests().length, 0, 'the box only writes the file; count delivers');
});

test('writeCard deletes a stale answer left in saida/ under the same label', () => {
  const label = state.label(PROJECT, QUESTION.id);
  output(`${label}.json`, { versao: 1, id: label, resposta: 'stale answer from an older question' });
  assert.equal(readOutputs().length, 1);
  assert.ok(writeCard(PROJECT, QUESTION));
  assert.equal(existsSync(join(box, 'saida', `${label}.json`)), false);
  assert.deepEqual(readOutputs(), []);
});
