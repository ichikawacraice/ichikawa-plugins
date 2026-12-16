#!/usr/bin/env node
// Stop: adds to the session's live item what the turn spent (token-equivalents read from the transcript, only what is new).
// Writes nothing to the output: doesn't change the turn. State in `cost/` (writes nothing to the project's repository).
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { readInput, run } from './common.mjs';
import * as state from '../lib/state.mjs';
import { readSince, addTotals, emptyTotals, sessionTranscripts } from '../lib/cost.mjs';

const SESSIONS_FOLDER = 'sessions';

/** The session's live item (no delivery, stage not final); with more than one, the most recent (`list` comes newest first). */
const liveItemOf = (project, appSession) =>
  state.list('items', project).find((i) => i.session === appSession && !i.delivery && !state.isFinalStage(i.stage)) ?? null;

/**
 * Without a live item, this session's item delivered after the last Stop: the owner delivers in the same turn it closes
 * the work, and that turn (review, PR, merge) is its own. Without a previous Stop there's no way to know, and nothing is credited.
 */
const deliveredInTurn = (project, appSession, since) => (since
  ? state.list('items', project).find((i) => i.session === appSession && i.delivery?.at && Date.parse(i.delivery.at) > Date.parse(since)) ?? null
  : null);

export function recordTurn({ transcriptPath, appSession, project }, now = new Date()) {
  let delta = emptyTotals();
  if (!transcriptPath) return { delta, item: null };
  const sessionFile = appSession ? join(state.folderOf('cost', SESSIONS_FOLDER), `${appSession}.json`) : null;
  const previous = (sessionFile && state.readJson(sessionFile)) || { marks: {}, totals: emptyTotals() };
  const marks = { ...previous.marks };
  for (const path of sessionTranscripts(transcriptPath)) {
    const read = readSince(path, marks[path]);
    delta = addTotals(delta, read.totals);
    marks[path] = read.mark;
  }
  if (!appSession) return { delta, item: null };
  const at = now.toISOString();
  state.writeJson(sessionFile, { marks, totals: addTotals(previous.totals, delta), updatedAt: at });
  const live = liveItemOf(project, appSession) ?? deliveredInTurn(project, appSession, previous.updatedAt);
  if (!live) return { delta, item: null };
  const itemFile = join(state.folderOf('cost', project), `${live.id}.json`);
  const totals = addTotals(state.readJson(itemFile)?.totals ?? emptyTotals(), delta);
  state.writeJson(itemFile, { item: live.id, totals, updatedAt: at });
  return { delta, item: live.id };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  run('turn-cost', () => {
    const input = readInput();
    recordTurn({ transcriptPath: input.transcript_path, appSession: state.currentAppSession(), project: state.projectName(input.cwd) });
  });
}
