// What the hooks share: reading the input, answering PreToolUse and the session's role.
// A hook that errors lets things through: the guard must never bring the session down.
import { closeSync, existsSync, fstatSync, mkdirSync, openSync, readFileSync, readSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { root } from '../lib/state.mjs';

export function readInput() {
  try { return JSON.parse(readFileSync(0, 'utf8') || '{}'); } catch { return {}; }
}

export const respond = (decision, reason) => process.stdout.write(JSON.stringify({
  hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: decision, permissionDecisionReason: reason },
}));

/** PostToolUse: only hands context back to the model (doesn't block or ask). */
export const notify = (context) => process.stdout.write(JSON.stringify({
  hookSpecificOutput: { hookEventName: 'PostToolUse', additionalContext: context },
}));

/** The texts an edit writes: `content` (Write), `new_string` (Edit) and each `edits[].new_string` (MultiEdit). */
export function writtenText(input) {
  const i = input.tool_input ?? {};
  const parts = [i.content, i.new_string, ...(Array.isArray(i.edits) ? i.edits.map((e) => e?.new_string) : [])];
  return parts.filter((t) => typeof t === 'string');
}

const SESSION_ID = /^[\w-]{8,80}$/;

/** The role marker: `roles/<session_id>` with the text `orchestrator` (written by `questions role`). */
export const markerOf = (sessionId) => (SESSION_ID.test(String(sessionId ?? '')) ? join(root(), 'roles', String(sessionId)) : null);

/** The orchestrator's pending clear: written by Stop, deleted by `hand-off-role`. */
export const clearPendingOf = (sessionId) => { const m = markerOf(sessionId); return m ? `${m}.clear-pending` : null; };

export function roleOf(sessionId) {
  const m = markerOf(sessionId);
  if (!m || !existsSync(m)) return null;
  try { return readFileSync(m, 'utf8').trim() || null; } catch { return null; }
}

// /clear changes the session_id: the role passes to the new id through `handoff.json`, written right before clearing.
const HANDOFF_VALID_MS = 15 * 60_000;
const handoffFile = () => join(root(), 'roles', 'handoff.json');
const realFolder = (p) => { try { return realpathSync(p); } catch { return resolve(p); } };

/** Writes the handoff of session `from`'s role to the next session that starts in the same folder. */
export function writeHandoff(from, cwd, now = Date.now()) {
  const role = roleOf(from);
  if (!role) throw new Error(`session ${from} has no role: first run \`questions role orchestrator --session-id ${from}\``);
  mkdirSync(join(root(), 'roles'), { recursive: true });
  writeFileSync(handoffFile(), JSON.stringify({ role, from, cwd: realFolder(cwd), at: now }));
  rmSync(clearPendingOf(from), { force: true });
  return role;
}

/** At the start of a session without a role: inherits the one from a fresh handoff in the same folder (never on resume). */
export function inheritRole(input, now = Date.now()) {
  const fresh = markerOf(input.session_id);
  if (!fresh || existsSync(fresh) || input.source === 'resume') return null;
  let h;
  try { h = JSON.parse(readFileSync(handoffFile(), 'utf8')); } catch { return null; }
  if (!h?.role || realFolder(input.cwd || process.cwd()) !== h.cwd || now - h.at > HANDOFF_VALID_MS) return null;
  writeFileSync(fresh, `${h.role}\n`);
  rmSync(handoffFile(), { force: true });
  const old = markerOf(h.from);
  if (old && old !== fresh) rmSync(old, { force: true });
  return h.role;
}

const TRANSCRIPT_TAIL = 512 * 1024;

/** The context size at the last reply, from the transcript's `usage` (the same number as get_usage). */
export function contextTokens(transcriptPath) {
  let fd;
  try {
    fd = openSync(transcriptPath, 'r');
    const size = fstatSync(fd).size;
    const n = Math.min(size, TRANSCRIPT_TAIL);
    const buf = Buffer.alloc(n);
    readSync(fd, buf, 0, n, size - n);
    const lines = buf.toString('utf8').split('\n');
    for (let i = lines.length - 1; i >= 0; i -= 1) {
      let u;
      try { u = JSON.parse(lines[i])?.message?.usage; } catch { continue; }
      if (u) return (u.input_tokens ?? 0) + (u.cache_creation_input_tokens ?? 0) + (u.cache_read_input_tokens ?? 0);
    }
    return null;
  } catch {
    return null;
  } finally {
    if (fd !== undefined) closeSync(fd);
  }
}

/** The absolute path the tool will write, or '' when it writes no file. */
export function pathOf(input) {
  let p = input.tool_input?.file_path || input.tool_input?.notebook_path || '';
  if (!p) return '';
  if (p.startsWith('~/')) p = join(homedir(), p.slice(2));
  return resolve(input.cwd || process.cwd(), p);
}

/** The path with `/` (Windows uses `\`), so the path rules hold on both systems. */
export const withSlash = (p) => String(p ?? '').replace(/\\/g, '/');

/** The command is git, called by name or by path (`/usr/bin/git`, `git.exe`, `C:\…\git.exe`). */
export function isGit(token) {
  const name = withSlash(token).split('/').pop();
  return name === 'git' || /^git\.exe$/i.test(name);
}

/**
 * The tool runs a shell command: `Bash` and, on Windows, `PowerShell` (Claude Code's main shell there). On macOS the
 * `PowerShell` tool doesn't exist: only `Bash` gets here.
 */
export const isShell = (tool) => tool === 'Bash' || tool === 'PowerShell';

// On Windows the drive letter and the folders are case-insensitive: `C:\Users` and `c:\users` are the same folder.
const toCompare = (p) => (process.platform === 'win32' ? withSlash(p).toLowerCase() : withSlash(p));

/** Folders that aren't product code: ~/.claude, scratch and temp folders. */
export function outsideProduct(p) {
  const q = toCompare(p);
  return q.startsWith(toCompare(join(homedir(), '.claude')) + '/')
    || q.startsWith(toCompare(resolve(tmpdir())) + '/')
    || /^\/(private\/)?(tmp|var\/folders)\//.test(q);
}

export function run(name, fn) {
  try { fn(); } catch (err) { process.stderr.write(`${name}: ${err?.name ?? 'Error'}\n`); }
  process.exitCode = 0;
}
