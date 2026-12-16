// The Inari card box (contract in the inari repository's docs): files only.
// `entrada/` is ours, `saida/` is Inari's; the kit deletes both. Best effort: never brings the caller down.
// The folder names, the env var and the card fields are Inari's contract, so they stay as Inari reads them.
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync, unlinkSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import * as state from './state.mjs';

export const DEFAULT_ANSWER = 'Yes, follow the recommendation.';
const ORIGIN = 'kit-orquestracao';
const MAX_SIZE = 64 * 1024;

/** `INARI_CAIXA` wins; with `ICHIKAWA_HOME` (tests) and without it, the real box stays out of reach. */
export function boxFolder(env = process.env) {
  if (env.INARI_CAIXA) return env.INARI_CAIXA;
  if (env.ICHIKAWA_HOME) return null;
  return join(homedir(), 'Library', 'Application Support', 'Inari', 'caixa');
}

/** Without Inari installed (parent folder missing) the box doesn't exist and nothing is created. */
export function boxOn(env = process.env) {
  const folder = boxFolder(env);
  return folder !== null && existsSync(dirname(folder));
}

export function cardOf(project, q) {
  return {
    versao: 1,
    id: state.label(project, q.id),
    origem: ORIGIN,
    titulo: q.title,
    corpo: q.case ?? '',
    seNaoDecidir: q.ifUndecided,
    recomendacao: q.recommendation,
    projeto: project,
    resposta: { tipo: 'texto', padrao: DEFAULT_ANSWER },
    criadoEm: q.createdAt,
    expiraEm: null,
  };
}

/** Writes `entrada/<id>.json` via temp + rename; returns the path, or `null` (off or error). */
export function writeCard(project, q, env = process.env) {
  if (!boxOn(env)) return null;
  try {
    const card = cardOf(project, q);
    const folder = join(boxFolder(env), 'entrada');
    mkdirSync(folder, { recursive: true, mode: 0o700 });
    // Numbering restarts at Q1 on upgrade: an old answer under this label must not answer the new question.
    rmSync(join(boxFolder(env), 'saida', `${card.id}.json`), { force: true });
    const target = join(folder, `${card.id}.json`);
    const temp = join(folder, `.${card.id}.${process.pid}.tmp`);
    writeFileSync(temp, `${JSON.stringify(card, null, 2)}\n`, { mode: 0o600 });
    renameSync(temp, target);
    return target;
  } catch (e) {
    process.stderr.write(`inari-box: ${e.message}\n`);
    return null;
  }
}

function readFile(path) {
  try {
    if (statSync(path).size > MAX_SIZE) return null;
    return JSON.parse(readFileSync(path, 'utf8'));
  } catch { return null; }
}

/** The answers given in Inari; a bad file (malformed, large, another id) is skipped, never deleted. */
export function readOutputs(env = process.env) {
  if (!boxOn(env)) return [];
  const folder = boxFolder(env);
  let names = [];
  try { names = readdirSync(join(folder, 'saida')); } catch { return []; }
  const read = [];
  for (const name of names) {
    if (name.startsWith('.') || !name.endsWith('.json')) continue;
    const id = name.slice(0, -'.json'.length);
    const out = readFile(join(folder, 'saida', name));
    if (!out || out.id !== id || typeof out.resposta !== 'string' || out.resposta === '') continue;
    const input = readFile(join(folder, 'entrada', name));
    read.push({
      id,
      answer: out.resposta,
      answeredAt: typeof out.respondidoEm === 'string' ? out.respondidoEm : null,
      project: input?.origem === ORIGIN && typeof input.projeto === 'string' ? input.projeto : null,
    });
  }
  return read;
}

/** Deletes the question's input and output; what doesn't exist is ignored. */
export function clearCard(project, questionId, env = process.env) {
  if (!boxOn(env)) return;
  const folder = boxFolder(env);
  const name = `${state.label(project, questionId)}.json`;
  for (const sub of ['entrada', 'saida']) {
    try { unlinkSync(join(folder, sub, name)); } catch (e) {
      if (e.code !== 'ENOENT') process.stderr.write(`inari-box: ${e.message}\n`);
    }
  }
}

/**
 * Consumes the answers given in Inari (`read: false`); delivery to the session comes from the
 * question file (`deliverPendingAnswers`), not from here.
 * Records only if the question is still open (server and CLI may run together); open or not, it clears the card.
 * An output that isn't from an existing kit question is left untouched. Returns the consumed labels.
 */
export function consumeBoxAnswers() {
  const consumed = [];
  for (const out of readOutputs()) {
    try {
      const id = state.splitId(out.id);
      if (!id?.prefix || !/^Q\d+$/.test(id.id)) continue;
      const projects = out.project ? [out.project] : state.projectsWithPrefix(id.prefix);
      if (projects.length !== 1 || !/^[\w.-]+$/.test(projects[0])) continue;
      const project = projects[0];
      const q = state.read('questions', project, id.id);
      if (!q) continue;
      if (q.status === 'open') {
        state.update('questions', project, q.id, { status: 'answered', answer: out.answer, answeredAt: new Date().toISOString(), read: false, via: 'inari' });
        consumed.push(out.id);
      }
      clearCard(project, q.id);
    } catch (e) {
      process.stderr.write(`inari-box: ${out.id}: ${e.message}\n`);
    }
  }
  return consumed;
}
