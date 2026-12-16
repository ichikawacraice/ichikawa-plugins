// The question page's requests: the page (a local server, without the app's tools) writes `requests/<uuid>.json`;
// the target session's mod takes the request at once (atomic mv to `taken/`) and delivers it as a prompt, with no
// sender; the fallback's and any other live session's only after a delay (`waitBeforeTaking`), and then through
// `send_message` with the notice that the sender doesn't know what it is about. Runs and deletes; a failure goes to
// `failed/` with the reason. Files only, at most every 5 s.

import type { EngineInterface } from 'claude-code'

import type { Request } from '../types'
import { NOT_JSON, REQUEST_FILE_NAME, REQUEST_WRITING_MS, SENDER_NOTICE, readRequest, sessionGone, waitBeforeTaking } from './logic'

const FS_TIMEOUT_MS = 5_000
const SEND_TIMEOUT_MS = 60_000

const message = (err: unknown): string => (err instanceof Error ? err.message : String(err))

export type Folders = { requests: string; taken: string; failed: string }

export const requestFolders = (base: string): Folders => ({
  requests: `${base}/requests`,
  taken: `${base}/requests/taken`,
  failed: `${base}/requests/failed`,
})

// shortcut: legacy Portuguese name, remove in Task 8 (orchestration PR) — `orquestracao` still writes pedidos/.
export const legacyRequestFolders = (base: string): Folders => ({
  requests: `${base}/pedidos`,
  taken: `${base}/pedidos/tomados`,
  failed: `${base}/pedidos/falhos`,
})

/** The atomic mv (rename): of two sessions, only one succeeds; the other sees the file vanish. */
async function take($: EngineInterface, f: Folders, name: string): Promise<boolean> {
  await $.process.run(['mkdir', '-p', f.taken], { timeoutMs: FS_TIMEOUT_MS })
  const r = await $.process.run(['mv', `${f.requests}/${name}`, `${f.taken}/${name}`], { timeoutMs: FS_TIMEOUT_MS })

  return r.exitCode === 0
}

async function remove($: EngineInterface, path: string): Promise<void> {
  await $.process.run(['rm', '-f', path], { timeoutMs: FS_TIMEOUT_MS })
}

/** Writes the request to `failed/` with the reason and removes the original (from `requests/` or from `taken/`). */
async function fail($: EngineInterface, f: Folders, name: string, origin: string, text: string, reason: string): Promise<void> {
  let original: unknown = text
  try {
    original = JSON.parse(text)
  } catch {
    /* keep the raw text */
  }
  const now = new Date(await $.clock.now()).toISOString()
  await $.fs.write(`${f.failed}/${name}`, `${JSON.stringify({ request: original, reason, failedAt: now }, null, 2)}\n`)
  await remove($, origin)
  await $.ui.log(`request ${name}: ${reason}`)
}

/** Sends a text to a session (its own, as a prompt). Returns the failure reason, or `null` if it worked. */
async function deliverText($: EngineInterface, session: string, text: string, me: string | undefined): Promise<string | null> {
  if (me !== undefined && session === me) {
    const r = await $.prompt.submit({ text })

    return r.drop !== undefined ? `the prompt was refused (${r.drop || 'no reason'})` : null
  }
  const r = await $.tool.call({ tool: 'mcp__ccd_session_mgmt__send_message', session_id: session, message: `${SENDER_NOTICE}\n\n${text}` })

  return r.deny !== undefined ? r.deny || 'denied' : r.isError ? r.text || 'error with no text' : null
}

/** Carries out a request already taken. Returns the failure reason, or `null` if it worked. */
export async function execute($: EngineInterface, request: Request, me: string | undefined): Promise<string | null> {
  const own = me !== undefined && request.session === me
  if (request.type === 'reply') {
    const reason = await deliverText($, request.session, request.text, me)
    // The owner was archived or deleted: the answer goes to the orchestrator, so it doesn't die in `failed/`.
    if (reason === null || !request.fallback || !sessionGone(reason)) return reason
    const fromFallback = await deliverText($, request.fallback.session, request.fallback.text, me)

    return fromFallback === null ? null : `${reason}; fallback ${request.fallback.session}: ${fromFallback}`
  }
  // `open_session_in` only shows the session itself ("self") or one this session opened, and only acts with this session on screen.
  const r = await $.tool.call({ tool: 'mcp__ccd_window__open_session_in', session_id: own ? 'self' : request.session, target: 'focus' })
  if (r.deny !== undefined) return r.deny || 'denied'
  if (r.isError) return r.text || 'error with no text'
  await $.ui.log(`open-session ${request.session}: ${r.text ?? ''}`)

  return null
}

/** One round: lists `requests/` (and the legacy `pedidos/`), takes them one by one and runs them. One request's errors don't stop the others. */
export async function serveRequests($: EngineInterface, base: string, me: string | undefined): Promise<void> {
  for (const f of [requestFolders(base), legacyRequestFolders(base)]) await serveFolder($, f, me)
}

async function serveFolder($: EngineInterface, f: Folders, me: string | undefined): Promise<void> {
  if (!(await $.fs.exists(f.requests))) return
  const now = await $.clock.now()
  const entries = (await $.fs.list(f.requests)).filter(e => e.kind === 'file' && REQUEST_FILE_NAME.test(e.name))
  for (const e of [...entries].sort((a, b) => a.mtimeMs - b.mtimeMs)) {
    try {
      await serveOne($, f, e.name, e.mtimeMs, now, me)
    } catch (err) {
      await $.ui.log(`request ${e.name}: ${message(err)}`)
    }
  }
}

async function serveOne($: EngineInterface, f: Folders, name: string, mtimeMs: number, now: number, me: string | undefined): Promise<void> {
  const text = (await $.fs.read(`${f.requests}/${name}`).catch(() => null)) as string | null
  if (text === null) return
  const read = readRequest(text, now)
  // JSON still incomplete: the page may be writing it.
  if ('reason' in read && read.reason === NOT_JSON && now - mtimeMs < REQUEST_WRITING_MS) return
  // The target session has its turn: the others wait the delay, so the answer doesn't arrive with the wrong sender.
  if ('request' in read && now - Date.parse(read.request.createdAt) < waitBeforeTaking(read.request, me)) return
  if (!(await take($, f, name))) return
  const taken = `${f.taken}/${name}`
  if ('reason' in read) return fail($, f, name, taken, text, read.reason)
  let deadline: { cancel: () => void } | undefined
  const reason = await Promise.race([
    execute($, read.request, me).catch(err => message(err)),
    new Promise<string>(done => {
      deadline = $.clock.after(SEND_TIMEOUT_MS, () => done('no answer in 60 s'))
    }),
  ])
  deadline?.cancel()
  if (reason !== null) return fail($, f, name, taken, text, reason)
  await remove($, taken)
}
