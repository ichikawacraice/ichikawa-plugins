// The app's sessions for the kit's page: pure functions, no `$`. The mod reads `list_sessions` (only the app sees it) and
// writes `app-sessions.json`, which the page reads. None of this enters the model's context.

export const SESSIONS_FILE = 'app-sessions.json'
/** The app read, in every session open with the bar. */
export const SESSIONS_INTERVAL_MS = 60_000
/** File written less than this ago (by this or another session): don't read the app again. */
export const SESSIONS_FRESH_MS = 50_000
export const SESSIONS_LIMIT = 50
/** The owners the page looks for and the list doesn't bring (archived): the bar asks for them, one by one (ICH-F52). */
export const SOUGHT_FILE = 'sought-sessions.json'
// shortcut: legacy Portuguese name, remove in Task 8 (orchestration PR) — `orquestracao` still writes sessoes-procuradas.json.
export const LEGACY_SOUGHT_FILE = 'sessoes-procuradas.json'
export const SOUGHT_LIMIT = 20
const APP_ID = /^local_[0-9a-f-]{36}$/

/** An entry from `list_sessions`/`get_session`, with only what the page uses; the rest is ignored. */
export type AppSession = {
  sessionId: string
  title?: string
  cwd?: string
  originCwd?: string
  isArchived?: boolean
  isRunning?: boolean
  prNumber?: number
  prState?: string
  lastActivityAt?: string
  link?: string
}

const text = (v: unknown): string | undefined => (typeof v === 'string' && v.trim() !== '' ? v : undefined)

/** Reads the app's answer without trusting it: anything that isn't an object with `sessionId` is left out. */
export function readSessions(raw: unknown): AppSession[] {
  const list = Array.isArray(raw) ? raw : raw && typeof raw === 'object' ? [raw] : []
  const out: AppSession[] = []
  for (const v of list) {
    if (!v || typeof v !== 'object') continue
    const o = v as Record<string, unknown>
    const id = text(o.sessionId)
    if (!id) continue
    out.push({
      sessionId: id,
      title: text(o.title),
      cwd: text(o.cwd),
      originCwd: text(o.originCwd),
      isArchived: o.isArchived === true,
      isRunning: o.isRunning === true,
      prNumber: typeof o.prNumber === 'number' ? o.prNumber : undefined,
      prState: text(o.prState),
      lastActivityAt: text(o.lastActivityAt),
      link: text(o.link),
    })
  }

  return out
}

/** The text of an MCP tool's answer as JSON; `null` if it isn't JSON. */
export function toolJson(r: { text?: string } | null | undefined): unknown {
  if (!r?.text) return null
  try {
    return JSON.parse(r.text)
  } catch {
    return null
  }
}

/** Was the current file written less than `SESSIONS_FRESH_MS` ago? Missing, unreadable or from the future: no. */
export function stillFresh(current: string | null, now: number): boolean {
  if (current === null) return false
  try {
    const at = Date.parse((JSON.parse(current) as { readAt?: string }).readAt ?? '')
    return Number.isFinite(at) && at <= now && now - at < SESSIONS_FRESH_MS
  } catch {
    return false
  }
}

/** The ids in `sought-sessions.json`, without trusting it: app ids only, no repeats, up to 20; missing or unreadable is none. */
export function soughtIds(text: string | null): string[] {
  if (text === null) return []
  let raw: unknown
  try {
    const o = JSON.parse(text) as { sessions?: unknown; sessoes?: unknown }
    // shortcut: legacy Portuguese name, remove in Task 8 (orchestration PR) — the `sessoes` key.
    raw = o.sessions !== undefined ? o.sessions : o.sessoes
  } catch {
    return []
  }
  if (!Array.isArray(raw)) return []

  return [...new Set(raw.filter((id): id is string => typeof id === 'string' && APP_ID.test(id)))].slice(0, SOUGHT_LIMIT)
}

/** The session itself first (the app's list doesn't bring it), with no repeated id. */
export function mergeSessions(own: readonly AppSession[], list: readonly AppSession[]): AppSession[] {
  const seen = new Set<string>()

  return [...own, ...list].filter(s => !seen.has(s.sessionId) && seen.add(s.sessionId))
}

/** The content of `app-sessions.json` (contract in docs/contratos.md). */
export const fileText = (sessions: readonly AppSession[], now: number, by: string | null): string =>
  `${JSON.stringify({ readAt: new Date(now).toISOString(), by, sessions }, null, 2)}\n`
