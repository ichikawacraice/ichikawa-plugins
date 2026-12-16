#!/usr/bin/env node
// SessionStart: injects the kit's rules, the session's role (inherited from the handoff after a /clear), away mode and
// the Inari answers not read yet. Read-only; nothing here blocks.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as state from '../lib/state.mjs';
import { summaryText } from './away-on-return.mjs';
import { pending } from '../lib/away.mjs';
import { readAppSessions, pageSessions } from '../lib/sessions.mjs';
import { inheritRole, readInput, markerOf, roleOf, run } from './common.mjs';

const RULES = fileURLToPath(new URL('../regras.md', import.meta.url));

/** The repository root (the folder with `.git`, file or folder) walking up from `cwd`; `null` outside one. */
function repoRoot(cwd) {
  for (let folder = cwd; ; folder = dirname(folder)) {
    if (existsSync(join(folder, '.git'))) return folder;
    if (dirname(folder) === folder) return null;
  }
}

const readOrEmpty = (path) => { try { return readFileSync(path, 'utf8'); } catch { return ''; } };
/**
 * The app cuts `additionalContext` above this (Claude Code hooks doc) and hands the session only a 2,000-character
 * preview with the file path. That's why the role's skill isn't pasted in: with it, the orchestrator's start had
 * 21,564 characters (ICH-F66).
 */
export const APP_LIMIT = 10_000;

/**
 * The line that tells the session to call the role's skill. It goes at every start, also after compacting or clearing,
 * when the loaded skill is gone (measured on 25/11: the orchestrator lost its markers after each compaction).
 */
export function roleLine(role) {
  return `This session's role: **${role}**. You are the ${role}: call the \`orchestration:${role}\` skill with the Skill tool before acting (again at every start, compaction or clear: the loaded skill goes away with them).`;
}
const NO_TEST = /no test specified/;
const DECLARES_AFFECTED = /afetad|affected|vitest related|--changed|test:changed/i;

/**
 * A project with a test script in the root `package.json` and a `CLAUDE.md` that doesn't declare the affected-tests
 * command: the line that sends the session to `orchestration:lean-tests` before running tests. `null` otherwise.
 */
export function testsNotice(cwd) {
  const root = repoRoot(cwd);
  if (!root) return null;
  let scripts;
  try { scripts = JSON.parse(readOrEmpty(join(root, 'package.json')))?.scripts; } catch { return null; }
  const test = scripts?.test;
  if (typeof test !== 'string' || NO_TEST.test(test)) return null;
  const instructions = readOrEmpty(join(root, 'CLAUDE.md')) + readOrEmpty(join(root, '.claude', 'CLAUDE.md'));
  if (DECLARES_AFFECTED.test(instructions)) return null;
  return "This project has tests, but its `CLAUDE.md` doesn't declare the affected-tests command: before running the whole suite during the work, follow the Diagnosis in `orchestration:lean-tests` and propose to the operator the step that fits (and the `CLAUDE.md` lines).";
}

/**
 * For the orchestrator: the project's items without an owner (the queue) and the stopped owners, with the command to
 * act. Inari already shows them, but nobody acted (audit of 01/12: ESL-F209, F223, F230 and SEW-F1 stopped). With a
 * stale app status, only the queue: saying an owner stopped without reading the app would be a guess. `null` with
 * nothing to list.
 */
export function queueAndStopped(project, now = Date.now()) {
  const items = state.list('items', project).filter((i) => !i.delivery && !state.isFinalStage(i.stage)).map((i) => ({ project, i }));
  if (!items.length) return null;
  const questions = state.list('questions', project).filter((q) => q.status === 'open').map((q) => ({ project, q }));
  const { groups, fresh } = pageSessions({ items, questions, app: readAppSessions(state.root()), projects: [project], prefix: state.prefix, now });
  const g = groups.find((x) => x.project === project);
  const pre = state.prefix(project);
  const code = (id) => (pre ? `${pre}-${id}` : id);
  const queue = g?.queue ?? [];
  const stopped = fresh ? (g?.sessions ?? []).filter((s) => s.status === 'stopped' || s.status === 'needs-closing') : [];
  if (!queue.length && !stopped.length) return null;
  const parts = [];
  if (queue.length) parts.push(`Project queue (items without an owner): ${queue.map((f) => `${code(f.item)} · ${f.title}`).join('; ')}. Open each one's owner or mark it \`questions item stage F7 dismissed\`.`);
  if (stopped.length) parts.push(`Stopped owners: ${stopped.map((s) => `${code(s.item)} · ${s.title} — ${s.reason.replace(/\.$/, '')}`).join('; ')}. Resume (new owner and \`questions item stage F7 <stage> --session local_…\`), close (\`questions item deliver F7 …\`) or dismiss (\`questions item stage F7 dismissed\`).`);
  else if (!fresh) parts.push('Stopped owners: no recent app status (the bar writes it every minute), not checked; see Inari.');
  return parts.join('\n');
}

export const BOARD_LIMIT = 4000;
const AREA_ENTRIES_ON_BOARD = 5;
const BOARD_HEADER = "In progress in this project (don't edit another item's area without agreeing first):";

function boardLine(project, i) {
  const files = i.area?.files ?? [];
  const rest = files.length - AREA_ENTRIES_ON_BOARD;
  const area = files.length
    ? `area: ${files.slice(0, AREA_ENTRIES_ON_BOARD).join(', ')}${rest > 0 ? ` (+${rest})` : ''}`
    : 'area not declared';
  return `${state.label(project, i.id)} · ${i.title} — ${i.stage}${i.pr ? ` · PR #${i.pr}` : ''} · ${area}`;
}

/** The project's live items (no delivery, stage not final). */
const liveItems = (project) => state.list('items', project).filter((i) => !i.delivery && !state.isFinalStage(i.stage));

/**
 * What is in progress in the project in OTHER sessions, one item per line with the area it declared, so whoever
 * starts knows where not to touch without agreeing first. Cuts at `BOARD_LIMIT` on the last whole line. `null` with
 * no item from another session.
 */
export function projectBoard(project, currentSession) {
  // An item without `session` is in the queue, without an owner: it isn't in progress (the orchestrator sees it in the queue).
  const items = liveItems(project).filter((i) => i.session && i.session !== currentSession);
  if (!items.length) return null;
  const lines = items.map((i) => boardLine(project, i));
  const full = [BOARD_HEADER, ...lines].join('\n');
  if (full.length <= BOARD_LIMIT) return full;
  const closing = (missing) => `… and ${missing} more items (questions item list)`;
  const out = [BOARD_HEADER];
  let used = BOARD_HEADER.length;
  let fit = 0;
  for (const l of lines) {
    // reserves the closing line with the largest possible number of missing items
    if (used + 1 + l.length + 1 + closing(lines.length).length > BOARD_LIMIT) break;
    out.push(l);
    used += 1 + l.length;
    fit += 1;
  }
  out.push(closing(lines.length - fit));
  return out.join('\n');
}

/**
 * A clear done by the operator in the app doesn't go through `hand-off-role`: the new session is born with another
 * transcript id and no marker, but with the same app id. If that id is the project's recorded orchestrator, it becomes
 * the orchestrator again (measured on 04/12/2026 in inari: without this, it was born with no role or skill).
 */
function orchestratorClearedByApp(input, project) {
  const marker = markerOf(input.session_id);
  if (!marker || existsSync(marker)) return null;
  const inApp = state.currentAppSession();
  if (!inApp || inApp !== state.orchestratorOf(project)) return null;
  mkdirSync(dirname(marker), { recursive: true });
  writeFileSync(marker, 'orchestrator\n');
  return 'orchestrator';
}

export function context(input) {
  const parts = [readFileSync(RULES, 'utf8').trim()];
  if (input.session_id) parts.push(`This session's ID for \`questions role\`: ${input.session_id}`);
  const project = state.projectName(input.cwd || process.cwd());
  const pre = state.prefix(project);
  parts.push(`Project prefix: **${pre}** — items and questions are written \`${pre}-F7\`, \`${pre}-Q12\` in titles and messages (the CLI accepts both).`);
  const inherited = inheritRole(input) ?? orchestratorClearedByApp(input, project);
  const role = inherited ?? roleOf(input.session_id);
  if (role) parts.push(roleLine(role));
  // At every start (and after a /clear), the orchestrator re-records itself: an archived owner's answer goes to it.
  if (role === 'orchestrator') state.saveOrchestrator(project, state.currentAppSession());
  if (inherited) parts.push("You were just cleared: progress is in `questions item list` and `questions list`. Don't reread transcripts; respond to whatever comes.");
  const currentSession = state.currentAppSession();
  const board = projectBoard(project, currentSession);
  if (board) {
    parts.push(board);
    if (currentSession && !liveItems(project).some((i) => i.session === currentSession)) {
      parts.push(`This session has no item: before editing code, \`questions item new "<title>" --session ${currentSession}\` and, with the plan written, \`questions item area <F> --from-plan <plan>\`.`);
    }
  }
  const tests = testsNotice(input.cwd || process.cwd());
  if (tests) parts.push(tests);
  const awayMode = state.readAway();
  if (awayMode) parts.push(`The operator is AWAY since ${awayMode.since ?? '?'}: ask through Inari (\`questions new\`), don't stop waiting in the chat; carry on with what doesn't depend on them. An owner that finishes doesn't archive itself: it stays free for the orchestrator.`);
  const back = role === 'orchestrator' && !awayMode ? pending(project) : null;
  if (back) parts.push(summaryText(back));
  const queue = role === 'orchestrator' ? queueAndStopped(project) : null;
  if (queue) parts.push(queue);
  const fresh = state.list('questions', project).filter((q) => q.status === 'answered' && q.read === false);
  if (fresh.length) parts.push(`There are ${fresh.length} answer(s) given in Inari and not read: run \`questions updates\`.`);
  return parts.join('\n\n');
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  run('session-start', () => {
    process.stdout.write(JSON.stringify({
      hookSpecificOutput: { hookEventName: 'SessionStart', additionalContext: context(readInput()) },
    }));
  });
}
