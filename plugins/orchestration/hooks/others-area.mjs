#!/usr/bin/env node
// PostToolUse (Edit/Write/MultiEdit): warns when the edited file is in the area declared by another live item.
// Only warns, after the edit: refusing would lock in the false positive. Once per (session, file) pair.
// The comparison is by the path relative to the repository root, the same across different worktrees.
import { execFileSync } from 'node:child_process';
import { realpathSync } from 'node:fs';
import { basename, dirname, isAbsolute, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { notify, pathOf, readInput, run, withSlash } from './common.mjs';
import * as state from '../lib/state.mjs';
import { touchesArea } from '../lib/area.mjs';

const GIT_TIMEOUT_MS = 5_000;

const real = (p) => { try { return realpathSync(p); } catch { return null; } };

/**
 * The file's path relative to its repository root, with `/` (the area is saved that way), or `null` outside a
 * repository. On Windows `relative` returns `\` and, across different drives, the absolute path.
 */
export function relativeToRepo(absolutePath, cwd) {
  try {
    const folder = real(dirname(absolutePath)) ?? real(cwd);
    if (!folder) return null;
    const top = execFileSync('git', ['-C', folder, 'rev-parse', '--show-toplevel'], {
      encoding: 'utf8', timeout: GIT_TIMEOUT_MS, killSignal: 'SIGKILL', stdio: ['ignore', 'pipe', 'ignore'],
    }).trim();
    const rel = relative(real(top), join(folder, basename(absolutePath)));
    return rel && !rel.startsWith('..') && !isAbsolute(rel) ? withSlash(rel) : null;
  } catch { return null; }
}

const marksFile = (session) => join(state.root(), 'area-warnings', `${session}.json`);

const live = (item) => !item.delivery && !state.isFinalStage(item.stage);

export function decide(input, currentSession, relativePath) {
  if (!currentSession) return null;
  const path = pathOf(input);
  if (!path) return null;
  const rel = relativePath !== undefined ? relativePath : relativeToRepo(path, input.cwd);
  if (!rel) return null;

  const project = state.projectName(input.cwd);
  for (const item of state.list('items', project)) {
    if (!live(item) || !item.session || item.session === currentSession) continue;
    const matched = touchesArea(rel, item.area?.files);
    if (!matched) continue;

    const marks = state.readJson(marksFile(currentSession)) ?? { files: {} };
    if (marks.files?.[rel]) return null;
    state.writeJson(marksFile(currentSession), { files: { ...marks.files, [rel]: new Date().toISOString() } });

    const id = state.label(project, item.id);
    return `This file is in the area of ${id} · ${item.title} (${matched}), in ${item.stage}. Agree on it before going on: see \`questions item show ${id}\`; if the change really is yours, go ahead and say so in the delivery.`;
  }
  return null;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  run('others-area', () => {
    const reason = decide(readInput(), state.currentAppSession());
    if (reason) notify(reason);
  });
}
