// The bar's pure logic: no `$`, tested directly. Button discovery, settings precedence, the
// ${CLAUDE_PLUGIN_ROOT} replacement, the cache clock, away mode, the theme, the effects and the page's requests.

import type { Away, Button, Effects, Request, ThemeChoice, Watcher } from '../types'

// ---- 1 h cache since the last response ----

export const CACHE_TTL_MS = 3_600_000
export const WARN_S = 20 * 60
export const ALERT_S = 10 * 60

/** The cache frame: never while the turn runs (the cache is being renewed); `null` with no response yet. */
export function cacheLevel(seconds: number | null, working: boolean): 'warn' | 'alert' | 'expired' | null {
  if (seconds === null || working) return null
  if (seconds <= 0) return 'expired'
  if (seconds <= ALERT_S) return 'alert'

  return seconds <= WARN_S ? 'warn' : null
}

const two = (n: number) => String(n).padStart(2, '0')

export const clock = (seconds: number | null): string =>
  seconds === null ? '—' : seconds <= 0 ? 'expired' : `${two(Math.floor(seconds / 60))}:${two(seconds % 60)}`

export const secondsLeft = (expiresAt: number, now: number): number => Math.max(0, Math.ceil((expiresAt - now) / 1000))

// ---- away.json ----

/** The bar's name in the `by` field of the files it writes. */
const BY = 'prompt-bar'

/** São Paulo has had no daylight saving time since 2019: the offset is fixed at −03:00. */
const SP_OFFSET_MS = 3 * 3_600_000

/** ISO-8601 in São Paulo time, without milliseconds: `2026-11-13T21:15:00-03:00`. */
export const saoPauloIso = (ms: number): string => `${new Date(ms - SP_OFFSET_MS).toISOString().slice(0, 19)}-03:00`

/** The contract: no file, or `on` other than `true`, means present. Invalid JSON throws. */
export function readAway(text: string | null): Away {
  if (text === null) return { on: false }
  const v = JSON.parse(text) as unknown
  if (v === null || typeof v !== 'object' || Array.isArray(v)) throw new Error('away.json is not a JSON object')
  const o = v as Record<string, unknown>
  const on = o.on === true
  const since = typeof o.since === 'string' ? o.since : undefined

  return { on, ...(since !== undefined ? { since } : {}) }
}

/**
 * What the bar writes when switching the mode. On: `since` is the click time. Off: keeps the `since` of turning on
 * (from `previous`) and sets `until` to the click time; with no `previous` on with `since`, there is no period to keep.
 */
export function awayText(on: boolean, now: number, previous?: Away): string {
  const time = saoPauloIso(now)
  const content = on
    ? { on, since: time, by: BY }
    : previous?.on && previous.since
      ? { on, since: previous.since, until: time, by: BY }
      : { on, by: BY }
  return `${JSON.stringify(content, null, 2)}\n`
}

// ---- theme.json ----

/** With no saved choice, dark (the night sky). */
export const DEFAULT_THEME: ThemeChoice = 'dark'

/** The contract: `theme` equal to `"light"` is light; no file, unreadable or any other value, the default (dark). */
export function readTheme(text: string | null): ThemeChoice {
  if (text === null) return DEFAULT_THEME
  try {
    const v = JSON.parse(text) as Record<string, unknown> | null
    return v !== null && typeof v === 'object' && v.theme === 'light' ? 'light' : DEFAULT_THEME
  } catch {
    return DEFAULT_THEME
  }
}

export const oppositeTheme = (t: ThemeChoice): ThemeChoice => (t === 'light' ? 'dark' : 'light')

/** What the bar writes when switching the theme: `at` is the moment of the switch. */
export const themeText = (theme: ThemeChoice, now: number): string =>
  `${JSON.stringify({ theme, at: saoPauloIso(now), by: BY }, null, 2)}\n`

// ---- app-theme.json ----

/** The contract: only `"on": false` turns the app theme off; no file, unreadable or any other value, on. */
export function readAppTheme(text: string | null): boolean {
  if (text === null) return true
  try {
    const v = JSON.parse(text) as Record<string, unknown> | null
    if (v === null || typeof v !== 'object') return true
    return v.on !== false
  } catch {
    return true
  }
}

/** What the bar writes when turning the app theme on or off: `at` is the moment of the click. */
export const appThemeText = (on: boolean, now: number): string =>
  `${JSON.stringify({ on, at: saoPauloIso(now), by: BY }, null, 2)}\n`

// ---- effects.json ----

/**
 * How much the sky moves: `none` (the still scene), `some` (only the stars twinkling in 1 s steps and the clouds in
 * small steps) or `full` (everything, as it was). Measured on 2026-11-18: full cost ~50 CPU points more than the theme off.
 */
export type { Effects } from '../types'
export const EFFECTS: readonly Effects[] = ['none', 'some', 'full']
/** No file, unreadable or unknown value: some. */
export const DEFAULT_EFFECTS: Effects = 'some'

export function readEffects(text: string | null): Effects {
  if (text === null) return DEFAULT_EFFECTS
  try {
    const o = JSON.parse(text) as Record<string, unknown> | null
    const v = o?.effects
    return EFFECTS.includes(v as Effects) ? (v as Effects) : DEFAULT_EFFECTS
  } catch {
    return DEFAULT_EFFECTS
  }
}

/** The effects button cycles: some, full, none and back to some. */
export const nextEffects = (e: Effects): Effects => (e === 'some' ? 'full' : e === 'full' ? 'none' : 'some')

/** The level's name on the button ("minimal" is `none`). */
export const EFFECTS_LABEL: Record<Effects, string> = { none: 'minimal', some: 'some', full: 'full' }

/** What the bar writes when switching the effects: `at` is the moment of the click. */
export const effectsText = (effects: Effects, now: number): string =>
  `${JSON.stringify({ effects, at: saoPauloIso(now), by: BY }, null, 2)}\n`

// ---- which plugins are installed and enabled ----

/** The settings sources, from lowest to highest precedence (Claude Code's order). */
export const SETTINGS_SOURCES = ['user', 'project', 'local', 'flag', 'policy'] as const

/**
 * `enabledPlugins` from each source, lowest to highest precedence: the last one that says `true`/`false` wins, key by key.
 * A non-boolean value is ignored (neither enables nor disables).
 */
export function mergeEnabled(layers: ReadonlyArray<unknown>): Record<string, boolean> {
  const result: Record<string, boolean> = {}
  for (const layer of layers) {
    if (layer === null || typeof layer !== 'object' || Array.isArray(layer)) continue
    for (const [id, v] of Object.entries(layer as Record<string, unknown>)) {
      if (typeof v === 'boolean') result[id] = v
    }
  }

  return result
}

type Install = { scope?: unknown; projectPath?: unknown; installPath?: unknown }

const noTrailingSlash = (p: string) => (p.length > 1 ? p.replace(/\/+$/, '') : p)

/**
 * The install that counts in this project: the `local` or `project` one whose `projectPath` is the project, else `user`,
 * else `managed`. Another project's install doesn't count here.
 */
export function installHere(entries: unknown, project: string | null): string | null {
  if (!Array.isArray(entries)) return null
  const list = entries.filter((x): x is Install => x !== null && typeof x === 'object' && typeof (x as Install).installPath === 'string')
  const ofProject = (scope: string) =>
    list.find(x => x.scope === scope && project !== null && typeof x.projectPath === 'string' && noTrailingSlash(x.projectPath) === noTrailingSlash(project))
  const chosen = ofProject('local') ?? ofProject('project') ?? list.find(x => x.scope === 'user') ?? list.find(x => x.scope === 'managed')

  return chosen ? noTrailingSlash(chosen.installPath as string) : null
}

export type EnabledPlugin = { id: string; root: string }

/** `installed_plugins.json` (format `{ version, plugins: { "<name>@<marketplace>": [installs] } }`) crossed with the enabled ones. */
export function enabledPlugins(installed: unknown, enabled: Record<string, boolean>, project: string | null): EnabledPlugin[] {
  const plugins = (installed as { plugins?: unknown } | null)?.plugins
  if (plugins === null || typeof plugins !== 'object' || Array.isArray(plugins)) return []

  return Object.entries(plugins as Record<string, unknown>)
    .filter(([id]) => enabled[id] === true)
    .map(([id, entries]) => ({ id, root: installHere(entries, project) }))
    .filter((p): p is EnabledPlugin => p.root !== null)
    .sort((a, b) => a.id.localeCompare(b.id))
}

// ---- bar.json ----

/** The button manifest at a plugin's root. */
export const BAR_JSON = 'bar.json'

export const DEFAULT_ORDER = 100
const BUTTON_ID = /^[A-Za-z0-9_-]{1,40}$/
/** Local pages only: a plugin doesn't open an outside site in the app's browser. */
const LOCAL_URL = /^http:\/\/(127\.0\.0\.1|localhost)(:\d{1,5})?(\/[^\s]*)?$/
const ROOT_MARK = '${CLAUDE_PLUGIN_ROOT}'

/** Replaces `${CLAUDE_PLUGIN_ROOT}` with the owning plugin's folder, in each argument (no shell: nothing else is interpreted). */
export const replaceRoot = (argv: readonly string[], root: string): string[] => argv.map(a => a.split(ROOT_MARK).join(root))

const isArgv = (v: unknown): v is string[] =>
  Array.isArray(v) && v.length > 0 && v.every(a => typeof a === 'string') && (v[0] as string).trim() !== ''

/** Reads a plugin's `bar.json`: the valid buttons and watchers, with the root replaced, and one error per rejected item. */
export function readBarJson(text: string, plugin: EnabledPlugin): { buttons: Button[]; watchers: Watcher[]; errors: string[] } {
  const errors: string[] = []
  let v: unknown
  try {
    v = JSON.parse(text)
  } catch (err) {
    return { buttons: [], watchers: [], errors: [`${plugin.id}: ${BAR_JSON} is not JSON (${err instanceof Error ? err.message : String(err)})`] }
  }
  const owner = (v ?? {}) as Record<string, unknown>
  const buttonList = owner.buttons
  const watcherList = owner.watchers
  if (!Array.isArray(buttonList) && !Array.isArray(watcherList)) {
    return { buttons: [], watchers: [], errors: [`${plugin.id}: ${BAR_JSON} has neither "buttons" nor "watchers"`] }
  }
  const buttons: Button[] = []
  const seen = new Set<string>()
  ;(Array.isArray(buttonList) ? (buttonList as unknown[]) : []).forEach((b: unknown, i) => {
    const o = (b ?? {}) as Record<string, unknown>
    const where = `${plugin.id}: button ${typeof o.id === 'string' ? o.id : `#${i + 1}`}`
    const label = o.label
    const command = o.command
    const counter = o.counter
    const hint = o.hint
    const order = o.order
    if (typeof o.id !== 'string' || !BUTTON_ID.test(o.id)) return void errors.push(`${where}: invalid "id"`)
    if (seen.has(o.id)) return void errors.push(`${where}: repeated "id"`)
    if (typeof label !== 'string' || label.trim() === '') return void errors.push(`${where}: no "label"`)
    if (!isArgv(command)) return void errors.push(`${where}: "command" is not a list of strings`)
    if (counter !== undefined && !isArgv(counter)) return void errors.push(`${where}: "counter" is not a list of strings`)
    if (o.url !== undefined && (typeof o.url !== 'string' || !LOCAL_URL.test(o.url))) return void errors.push(`${where}: "url" is not a local page (http://127.0.0.1 or http://localhost)`)
    seen.add(o.id)
    const icon = validIcon(o.icon)
    buttons.push({
      key: `${plugin.id}/${o.id}`,
      plugin: plugin.id,
      root: plugin.root,
      label: label.trim(),
      ...(icon ? { icon } : {}),
      ...(typeof hint === 'string' ? { hint } : {}),
      command: replaceRoot(command, plugin.root),
      ...(counter !== undefined ? { counter: replaceRoot(counter as string[], plugin.root) } : {}),
      ...(typeof o.url === 'string' ? { url: o.url } : {}),
      order: typeof order === 'number' && Number.isFinite(order) ? order : DEFAULT_ORDER,
    })
  })
  const watchers: Watcher[] = []
  const seenWatchers = new Set<string>()
  ;(Array.isArray(watcherList) ? (watcherList as unknown[]) : []).forEach((x: unknown, i) => {
    const o = (x ?? {}) as Record<string, unknown>
    const where = `${plugin.id}: watcher ${typeof o.id === 'string' ? o.id : `#${i + 1}`}`
    const command = o.command
    if (typeof o.id !== 'string' || !BUTTON_ID.test(o.id)) return void errors.push(`${where}: invalid "id"`)
    if (seenWatchers.has(o.id)) return void errors.push(`${where}: repeated "id"`)
    if (!isArgv(command)) return void errors.push(`${where}: "command" is not a list of strings`)
    seenWatchers.add(o.id)
    watchers.push({ key: `${plugin.id}/${o.id}`, plugin: plugin.id, root: plugin.root, command: replaceRoot(command, plugin.root) })
  })

  return { buttons, watchers, errors }
}

const ICON_MAX = 2

/** The `icon` from `bar.json`: a short glyph (up to 2 visible characters), no whitespace; any other value is ignored. */
export function validIcon(v: unknown): string | null {
  if (typeof v !== 'string') return null
  const t = v.trim()
  if (t === '' || /\s/.test(t) || [...t].length > ICON_MAX) return null

  return t
}


/** Lowest `order` on the left; ties by plugin and then by id. */
export const sortButtons = (buttons: readonly Button[]): Button[] =>
  [...buttons].sort((a, b) => a.order - b.order || a.key.localeCompare(b.key))

export const COUNTER_INTERVAL_MS = 30_000
export const COUNTER_TIMEOUT_MS = 3_000
/**
 * The watcher's deadline, which runs in the background with nobody waiting: `contar` under load 39 on 15 cores, at
 * `nice 10`, took 4.35 s inside the app, and the machine has reached load 80. Killed at 3 s, the watcher doesn't deliver
 * the round's answer and leaves a half-written `.tmp` (ICH-F65). Below the 30 s interval, and reads don't overlap (`reading`).
 */
export const WATCHER_TIMEOUT_MS = 20_000
/** Button with `url`: the deadline for `command` (which starts the page) before opening the app's browser. */
export const URL_COMMAND_TIMEOUT_MS = 10_000
/** The app tool that opens a URL in the browser pane (the "app's browser"). */
export const APP_BROWSER_TOOL = 'mcp__Claude_Browser__preview_start'

/** The counter's output: a lone integer (surrounding whitespace accepted); anything else is no badge. */
export function readCounter(output: { exitCode: number; stdout: string }): number | null {
  if (output.exitCode !== 0) return null
  const m = /^\s*(-?\d{1,9})\s*$/.exec(output.stdout)

  return m ? Number(m[1]) : null
}

/** The label with the badge; zero or no number, just the label. */
export const labelWithBadge = (label: string, badge: number | null | undefined): string =>
  typeof badge === 'number' && badge !== 0 ? `${label} · ${badge}` : label

// Runs `process.argv[1..]` loose (own group, without inheriting the output, no window on Windows) and exits at once. A
// command that doesn't exist fails before node exits, and the bar sees the non-zero exit.
const DETACHED_SCRIPT = [
  "const child = require('node:child_process').spawn(process.argv[1], process.argv.slice(2), { detached: true, stdio: 'ignore', windowsHide: true })",
  "child.on('error', (err) => { process.stderr.write(String(err && err.message || err)); process.exitCode = 1 })",
  "child.on('spawn', () => child.unref())",
].join('\n')

/**
 * The argv that runs the command detached: node receives the argv as arguments (none is interpreted by a shell), lets the
 * process go with its output discarded and exits. So the bar doesn't wait, and a mod reload doesn't kill the process
 * (`$.process.spawn` would). Through node, and not `/bin/sh -c 'nohup …'`, because Windows has no `sh`.
 */
export const detachedArgv = (command: readonly string[]): string[] => ['node', '-e', DETACHED_SCRIPT, ...command]

/** The system browser, for when the app has no browser pane: `open` on macOS, `explorer.exe` on Windows. */
export const openUrlArgv = (url: string, windows: boolean): string[] => (windows ? ['explorer.exe', url] : ['open', url])

// ---- move and delete a file ----
// The engine's `$.fs` reads, writes (creating the folders) and lists, but doesn't rename or delete; and `mv`, `rm` and `mkdir`
// don't exist on Windows. Node exists on both systems (the kit's commands run on it): the paths go as arguments, no shell.

const FILES_SCRIPT = [
  "const fs = require('node:fs'), path = require('node:path')",
  'const [op, from, to] = process.argv.slice(1)',
  'try {',
  "  if (op === 'move') { fs.mkdirSync(path.dirname(to), { recursive: true }); fs.renameSync(from, to) }",
  "  else if (op === 'delete') fs.rmSync(from, { force: true })",
  "  else throw new Error('unknown operation: ' + op)",
  '} catch (err) { process.stderr.write(String(err && err.message || err)); process.exitCode = 1 }',
].join('\n')

/** Renames `from` to `to` (atomic: of two sessions, only one succeeds), creating `to`'s folder if missing. */
export const moveArgv = (from: string, to: string): string[] => ['node', '-e', FILES_SCRIPT, 'move', from, to]

/** Deletes the file; a missing one is not an error. */
export const deleteArgv = (path: string): string[] => ['node', '-e', FILES_SCRIPT, 'delete', path]

// ---- the page's requests (requests/<uuid>.json) ----

export const REQUESTS_INTERVAL_MS = 5_000
export const REQUEST_TTL_MS = 30 * 60_000
/** A file that doesn't parse as JSON and is newer than this may still be being written: wait for the next round. */
export const REQUEST_WRITING_MS = 10_000
export const REQUEST_FILE_NAME = /^[A-Za-z0-9_-]{1,80}\.json$/
export const NOT_JSON = 'not JSON'
const SESSION = /^local_[A-Za-z0-9-]{1,80}$/

/** Validates a request: returns the request or the reason it was rejected. */
export function readRequest(text: string, now: number): { request: Request } | { reason: string } {
  let v: unknown
  try {
    v = JSON.parse(text)
  } catch {
    return { reason: NOT_JSON }
  }
  const o = (v ?? {}) as Record<string, unknown>
  const type = o.type
  const session = o.session
  const body = o.text
  const createdAt = o.createdAt
  if (type !== 'open-session' && type !== 'reply') return { reason: `unknown type: ${String(type)}` }
  if (typeof session !== 'string' || !SESSION.test(session)) return { reason: 'invalid session' }
  if (type === 'reply' && (typeof body !== 'string' || body.trim() === '')) return { reason: 'reply without text' }
  const created = typeof createdAt === 'string' ? Date.parse(createdAt) : Number.NaN
  if (Number.isNaN(created)) return { reason: 'invalid createdAt' }
  if (now - created > REQUEST_TTL_MS) return { reason: 'expired (over 30 min)' }
  if (type !== 'reply') return { request: { type: 'open-session', session, createdAt: createdAt as string } }
  // The fallback (the orchestrator, when the owner is gone) is optional: malformed, it is left out without rejecting the request.
  const r = (o.fallback ?? null) as Record<string, unknown> | null
  const fbSession = r ? r.session : undefined
  const fbText = r ? r.text : undefined
  const fallback =
    typeof fbSession === 'string' && SESSION.test(fbSession) && fbSession !== session && typeof fbText === 'string' && fbText.trim() !== ''
      ? { session: fbSession, text: fbText }
      : undefined

  return { request: { type: 'reply', session, text: body as string, createdAt: createdAt as string, ...(fallback ? { fallback } : {}) } }
}

/** The target session's bar delivers at once, as a prompt and with no sender; the others only after a delay. */
export const FALLBACK_DELAY_MS = 20_000
export const ANY_SESSION_DELAY_MS = 40_000

/** How old the request must be (by `createdAt`) for this session's bar to take it. */
export function waitBeforeTaking(request: Request, me: string | undefined): number {
  if (me !== undefined && request.session === me) return 0
  if (me !== undefined && request.type === 'reply' && request.fallback?.session === me) return FALLBACK_DELAY_MS
  return ANY_SESSION_DELAY_MS
}

/** Goes at the start of what leaves through `send_message`: the app shows the delivering session as the sender, not the page. */
export const SENDER_NOTICE =
  "[The operator's answer via Inari, relayed by another session's bar: the sender of this message doesn't know what it is about; don't reply to it.]"

/** Delivery failed because the session no longer exists to receive it (archived or deleted): worth trying the fallback. */
export const sessionGone = (reason: string): boolean => /is archived|not found/i.test(reason)

/**
 * How many rounds in a row (of 30 s) a watcher must fail before it reaches the log. A single deadline overrun happens
 * while the app starts, with every session starting together, and the next round delivers what was missing: warning
 * about it left the warning stuck in every session (ICH-F65). Three rounds (~90 s) still show a truly broken watcher soon.
 */
export const WATCHER_FAILURES_TO_WARN = 3
/** What `watch` remembers about a watcher between rounds: how many failures in a row and the last warned text. */
export type WatcherFailures = { streak: number; warned: string | null }

/**
 * One watcher round (empty `error` = it worked): the new state and the warning, if any. Warns on reaching
 * `WATCHER_FAILURES_TO_WARN` failures in a row and again only if the text changes; a good round resets the count.
 */
export function watcherWarning(before: WatcherFailures | undefined, error: string): { state: WatcherFailures | undefined; warning: string | null } {
  if (error === '') return { state: undefined, warning: null }
  const streak = (before?.streak ?? 0) + 1
  const warned = before?.warned ?? null
  if (streak < WATCHER_FAILURES_TO_WARN || warned === error) return { state: { streak, warned }, warning: null }

  return { state: { streak, warned: error }, warning: `${error} (${streak} rounds in a row)` }
}
