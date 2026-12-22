#!/usr/bin/env node
// SessionStart: after a summary (source `compact`), lists the skills the session had called, because Claude Code
// re-attaches only part of them (measured on 22/12/2026 in Izanagi: 7 called, 4 re-attached; orchestration, orca-cli and
// usar-o-wd were gone). At every start, warns when the project's MEMORY.md passes what Claude Code loads.
// Read-only; never blocks.
import { execFileSync } from 'node:child_process';
import { createReadStream, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';

// Only the real call: the skill's name in loose text (rules, briefs) comes escaped and doesn't match.
const CALL = /"name":"Skill","input":\{"skill":"([\w:-]+)"/g;
// A skill the operator typed (`/plugin:skill`); shortcut: a bare `/name` is skipped so `/compact` and `/clear` don't count, upgrade if typed local skills go missing.
const TYPED = /<command-name>\/([\w-]+:[\w:-]+)<\/command-name>/g;
// Claude Code loads the first 200 lines of MEMORY.md, up to 25 KB (memory docs).
export const MEMORY_LINES = 200;
export const MEMORY_BYTES = 25_000;

/** The skills called in the transcript, in call order. Streams it: a transcript passes 300 MB. */
export async function calledSkills(transcriptPath) {
  const called = new Set();
  try {
    const lines = createInterface({ input: createReadStream(transcriptPath), crlfDelay: Infinity });
    for await (const line of lines) {
      if (!line.includes('Skill') && !line.includes('<command-name>')) continue;
      for (const m of line.matchAll(CALL)) called.add(m[1]);
      for (const m of line.matchAll(TYPED)) called.add(m[1]);
    }
  } catch { /* no transcript: nothing to list */ }
  return [...called];
}

export function skillsLine(skills) {
  if (!skills.length) return null;
  return `The conversation was just summarized. Skills this session had called: ${skills.map((s) => `\`${s}\``).join(', ')}. Claude Code re-attaches only part of them: for each one the current work still uses whose instructions are not in your context now, call it again with the Skill tool before the next step it covers. Don't work from the summary's memory of a skill.`;
}

/** Claude Code's folder name for a project: every character outside [A-Za-z0-9] becomes `-`. */
export const projectSlug = (path) => path.replace(/[^A-Za-z0-9]/g, '-');

/** The main checkout of `cwd` (a worktree loads the main checkout's memory); `cwd` itself outside git. */
function mainCheckout(cwd) {
  try {
    const common = execFileSync('git', ['rev-parse', '--path-format=absolute', '--git-common-dir'], { cwd, encoding: 'utf8', timeout: 3000, stdio: ['ignore', 'pipe', 'ignore'] }).trim();
    return dirname(common);
  } catch { return cwd; }
}

export function memoryLine(text, path) {
  const lines = text.split('\n').length - (text.endsWith('\n') ? 1 : 0);
  const bytes = Buffer.byteLength(text);
  if (lines <= MEMORY_LINES && bytes <= MEMORY_BYTES) return null;
  return `The memory index \`${path}\` has ${lines} lines and ${bytes.toLocaleString('en-US')} bytes; Claude Code loads only the first ${MEMORY_LINES} lines (up to ${MEMORY_BYTES.toLocaleString('en-US')} bytes), so the memories below that are invisible. Tell the operator and, with their ok, consolidate: merge or delete stale entries and keep each line short.`;
}

export async function context(input) {
  const parts = [];
  if (input.source === 'compact' && input.transcript_path) parts.push(skillsLine(await calledSkills(input.transcript_path)));
  if (input.transcript_path && input.cwd) {
    const projects = dirname(dirname(input.transcript_path));
    const path = join(projects, projectSlug(mainCheckout(input.cwd)), 'memory', 'MEMORY.md');
    try { parts.push(memoryLine(readFileSync(path, 'utf8'), path)); } catch { /* no memory index */ }
  }
  return parts.filter(Boolean).join('\n\n');
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try {
    const text = await context(JSON.parse(readFileSync(0, 'utf8') || '{}'));
    if (text) process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName: 'SessionStart', additionalContext: text } }));
  } catch (err) {
    process.stderr.write(`toolkit session-start: ${err.message}\n`); // a broken hook must not stop the session
  }
}
