import { atom, read, update } from 'claude-code'
import type { ElementConstructor, EngineInterface, Register, SvgProps, ThemeSetArgs } from 'claude-code'

import type { Away, Button, Cache, Effects, ThemeChoice, Watcher } from '../types'
import {
  watcherWarning,
  newestAway,
  BAR_JSON,
  CACHE_TTL_MS,
  URL_COMMAND_TIMEOUT_MS,
  COUNTER_INTERVAL_MS,
  COUNTER_TIMEOUT_MS,
  APP_BROWSER_TOOL,
  LEGACY_BAR_JSON,
  SETTINGS_SOURCES,
  WATCHER_TIMEOUT_MS,
  REQUESTS_INTERVAL_MS,
  detachedArgv,
  readAway,
  readBarJson,
  DEFAULT_EFFECTS,
  readCounter,
  readEffects,
  readTheme,
  readAppTheme,
  mergeEnabled,
  cacheLevel,
  sortButtons,
  enabledPlugins,
  nextEffects,
  clock,
  EFFECTS_LABEL,
  labelWithBadge,
  secondsLeft,
  DEFAULT_THEME,
  oppositeTheme,
  awayText,
  themeText,
  appThemeText,
  effectsText,
} from './logic'
import type { AwayFile, WatcherFailures } from './logic'
import {
  TWINKLE_CYCLE,
  ICONS,
  sceneWidth,
  SVG_HEIGHT,
  THEMES,
  skyLine,
  themeMode,
  wantsLessMotion,
  sceneSvg,
} from './sky'
import type { Mode } from './sky'
import { daySvg } from './day-background'
import { nightSvg } from './night-background'
import { DAY_COLORS, NIGHT_COLORS } from './palette'
import { serveRequests } from './requests'
import {
  LEGACY_SOUGHT_FILE,
  SOUGHT_FILE,
  SESSIONS_FILE,
  SESSIONS_INTERVAL_MS,
  SESSIONS_LIMIT,
  stillFresh,
  soughtIds,
  toolJson,
  mergeSessions,
  readSessions,
  fileText,
} from './sessions'

// The bar above the prompt: the 1 h cache clock, the theme button, the away button and the buttons the other plugins
// declare in `bar.json`. Files only, the declared counters and, once a minute, the app's session list for delivering answers.

const NO_CACHE: Cache = { expiresAt: null, seconds: null }
export const cache = atom({ plugin: 'prompt-bar', key: 'cache' } as const, NO_CACHE)
export const away = atom({ plugin: 'prompt-bar', key: 'away' } as const, null as Away | null)
export const switching = atom({ plugin: 'prompt-bar', key: 'switching' } as const, false)
export const chosenTheme = atom({ plugin: 'prompt-bar', key: 'theme' } as const, DEFAULT_THEME as ThemeChoice)
export const switchingTheme = atom({ plugin: 'prompt-bar', key: 'switchingTheme' } as const, false)
export const appTheme = atom({ plugin: 'prompt-bar', key: 'appTheme' } as const, true)
export const switchingSky = atom({ plugin: 'prompt-bar', key: 'switchingSky' } as const, false)
export const effects = atom({ plugin: 'prompt-bar', key: 'effects' } as const, DEFAULT_EFFECTS as Effects)
export const switchingEffects = atom({ plugin: 'prompt-bar', key: 'switchingEffects' } as const, false)
export const buttons = atom({ plugin: 'prompt-bar', key: 'buttons' } as const, [] as Button[])
export const badges = atom({ plugin: 'prompt-bar', key: 'badges' } as const, {} as Record<string, number | null>)
/** The terminal's twinkle frame; `null` = still (less motion requested). */
export const frame = atom({ plugin: 'prompt-bar', key: 'frame' } as const, null as number | null)

const message = (err: unknown): string => (err instanceof Error ? err.message : String(err))
const log = ($: EngineInterface, text: string): void => {
  void Promise.resolve($.ui.log(text)).catch(() => undefined)
}

// The project (the session.start cwd): decides which `project`/`local` install counts. Reset on every session.start.
let project: string | null = null
let timers: Array<{ cancel: () => void }> = []
let reading = false
let writingSessions = false
let sessionsError = ''
let serving = false
let awayGeneration = 0
let themeGeneration = 0
let skyGeneration = 0
let effectsGeneration = 0
let readingTheme = false
let seenErrors = ''
const watcherFailures = new Map<string, WatcherFailures>()
let noMotion = false
const DEFAULTS_TIMEOUT_MS = 3000

/** Read once per session.start: the `PROMPT_BAR_NO_ANIMATION` variable and macOS "Reduce motion". */
async function readMotion($: EngineInterface): Promise<boolean> {
  let output: string | null = null
  try {
    const r = await $.process.run(['defaults', 'read', 'com.apple.Accessibility', 'ReduceMotionEnabled'], { timeoutMs: DEFAULTS_TIMEOUT_MS })
    if (r.exitCode === 0) output = r.stdout
  } catch {
    output = null
  }
  // shortcut: legacy Portuguese name, remove in Task 8 (orchestration PR) — BARRA_SEM_ANIMACAO.
  const variable = (await $.env.get('PROMPT_BAR_NO_ANIMATION')) || (await $.env.get('BARRA_SEM_ANIMACAO')) || undefined

  return wantsLessMotion(variable, output)
}

async function ichikawaFolder($: EngineInterface): Promise<string> {
  const own = await $.env.get('ICHIKAWA_HOME')
  if (own) return own.replace(/\/+$/, '')

  return `${await $.env.get('HOME')}/.claude/ichikawa`
}

async function claudeFolder($: EngineInterface): Promise<string> {
  const config = await $.env.get('CLAUDE_CONFIG_DIR')

  return config ? config.replace(/\/+$/, '') : `${await $.env.get('HOME')}/.claude`
}

async function readIfExists($: EngineInterface, path: string): Promise<string | null> {
  if (!(await $.fs.exists(path))) return null

  return (await $.fs.read(path)) as string
}

/** The first of the files that exists (the English name, then the legacy Portuguese one); `null` if none. */
async function readFirst($: EngineInterface, paths: readonly string[]): Promise<string | null> {
  for (const path of paths) {
    const text = await readIfExists($, path)
    if (text !== null) return text
  }

  return null
}

/** A state file in `~/.claude/ichikawa`, by its English name, with the legacy Portuguese one as a fallback. */
// shortcut: legacy Portuguese name, remove in Task 8 (orchestration PR) — ausente.json, tema.json, tema-do-app.json, efeitos.json.
const STATE_FILES = {
  away: ['away.json', 'ausente.json'],
  theme: ['theme.json', 'tema.json'],
  appTheme: ['app-theme.json', 'tema-do-app.json'],
  effects: ['effects.json', 'efeitos.json'],
} as const

async function readState($: EngineInterface, file: keyof typeof STATE_FILES): Promise<string | null> {
  const base = await ichikawaFolder($)

  return readFirst($, STATE_FILES[file].map(name => `${base}/${name}`))
}

/** Both away files, the newest wins: the old orchestration CLI still writes `ausente.json`. */
async function readNewestAway($: EngineInterface): Promise<string | null> {
  const base = await ichikawaFolder($)
  const files: AwayFile[] = []
  for (const name of STATE_FILES.away) {
    const path = `${base}/${name}`
    const text = await readIfExists($, path)
    if (text !== null) files.push({ text, mtimeMs: (await $.fs.stat(path).catch(() => null))?.mtimeMs ?? 0 })
  }

  return newestAway(files)
}

async function writeState($: EngineInterface, file: keyof typeof STATE_FILES, text: string): Promise<void> {
  await $.fs.write(`${await ichikawaFolder($)}/${STATE_FILES[file][0]}`, text)
}

// ---- away ----

async function readMode($: EngineInterface): Promise<void> {
  const generation = awayGeneration
  let value: Away | null = null
  try {
    value = readAway(await readNewestAway($))
  } catch (err) {
    log($, `away.json: ${message(err)}`)
  }
  // A click during the read wins: the old read doesn't write over it.
  if (generation === awayGeneration && !(await read($, switching))) await update($, away, () => value)
}

export async function toggleAway($: EngineInterface): Promise<void> {
  if (await read($, switching)) return
  const before = await read($, away)
  const turningOn = !(before?.on ?? false)
  await update($, switching, () => true)
  awayGeneration++
  try {
    const now = await $.clock.now()
    const text = awayText(turningOn, now, before ?? undefined)
    await writeState($, 'away', text)
    await update($, away, () => readAway(text))
    $.ui.toast(turningOn ? 'Away mode on.' : 'Away mode off.')
  } catch (err) {
    $.ui.toast(`Couldn't turn away mode ${turningOn ? 'on' : 'off'} (${message(err)}).`)
  } finally {
    awayGeneration++
    await update($, switching, () => false)
  }
}

// ---- theme ----

/** The choice saved in `theme.json` (the bar writes and rereads it). */
async function readThemeChoice($: EngineInterface): Promise<void> {
  const generation = themeGeneration
  let value: ThemeChoice = DEFAULT_THEME
  try {
    value = readTheme(await readState($, 'theme'))
  } catch (err) {
    log($, `theme.json: ${message(err)}`)
  }
  // A click during the read wins: the old read doesn't write over it.
  if (generation === themeGeneration && !(await read($, switchingTheme))) await update($, chosenTheme, () => value)
}

export async function toggleTheme($: EngineInterface): Promise<void> {
  if (await read($, switchingTheme)) return
  const next = oppositeTheme(await read($, chosenTheme))
  await update($, switchingTheme, () => true)
  themeGeneration++
  try {
    await writeState($, 'theme', themeText(next, await $.clock.now()))
    await update($, chosenTheme, () => next)
    await applyTheme($)
  } catch (err) {
    $.ui.toast(`Couldn't save the ${next} theme (${message(err)}).`)
  } finally {
    themeGeneration++
    await update($, switchingTheme, () => false)
  }
}

// ---- app theme: the sky behind the conversation and the palette, following the theme button ----
// The sky turns on and off, and the effects change level, through bar buttons (each writes its own file).

/** How often `theme.json` and `app-theme.json` are reread: a choice made by another session arrives within 2 s. */
export const THEME_INTERVAL_MS = 2000

/** The scenes the `Backdrop` hook draws: one per mode and effects level (`kit-night-some`). */
const SCENE_BASE: Record<Mode, string> = { night: 'kit-night', day: 'kit-day' }
export const sceneOf = (mode: Mode, level: Effects): string => `${SCENE_BASE[mode]}-${level}`

/** The panels' frosted glass inherits the palette's color (no `tint`). */
const GLASS = { blur: 14, opacity: 0.55 }
const COLORS: Record<Mode, ThemeSetArgs['colors']> = { night: NIGHT_COLORS.theme, day: DAY_COLORS.theme }
const lookOf = (mode: Mode, level: Effects): ThemeSetArgs => ({ colors: COLORS[mode], backdrop: { scene: sceneOf(mode, level), glass: GLASS } })

const ALT: Record<Mode, string> = {
  night: 'Night sky with the Milky Way, galaxies and stars, and a violet planet rising at the bottom',
  day: 'Blue day sky with clouds and a huge sun rising at the bottom',
}
const LEVELS: readonly Effects[] = ['none', 'some', 'full']
// Built once per load: the night's shooting stars (full only) pick place and rhythm on every load.
const BACKGROUNDS: Record<string, { source: string; alt: string }> = Object.fromEntries(
  LEVELS.flatMap(level => [
    [sceneOf('night', level), { source: nightSvg(level), alt: ALT.night }],
    [sceneOf('day', level), { source: daySvg(level), alt: ALT.day }],
  ]),
)

/** What this session applied: `null` before the first time (nothing to clear), `off` after clearing or when born off. */
let applied: string | null = null
let warnedNotDrawn = false

/** Applies the theme the atoms ask for, only when it changes. Clears only after having applied: doesn't erase another plugin's theme on open. */
async function applyTheme($: EngineInterface): Promise<void> {
  const mode: Mode | null = (await read($, appTheme)) ? themeMode(await read($, chosenTheme)) : null
  const level = await read($, effects)
  const wanted = mode ? sceneOf(mode, level) : 'off'
  if (wanted === applied) return
  const before = applied
  applied = wanted
  try {
    if (!mode) {
      if (before !== null) await $.theme.clear()
      return
    }
    const r = await $.theme.set(lookOf(mode, level))
    // In the terminal the theme isn't drawn: warn in the log only once.
    if (!r.isDrawn && !warnedNotDrawn) {
      warnedNotDrawn = true
      log($, `app theme: ${r.reason}`)
    }
  } catch (err) {
    applied = before
    log($, `app theme: ${message(err)}`)
  }
}

/** The app theme on/off: `app-theme.json`, written by the sky button. */
async function readSavedAppTheme($: EngineInterface): Promise<void> {
  const generation = skyGeneration
  let value = true
  try {
    value = readAppTheme(await readState($, 'appTheme'))
  } catch (err) {
    log($, `app-theme.json: ${message(err)}`)
  }
  // A click during the read wins: the old read doesn't write over it.
  if (generation === skyGeneration && !(await read($, switchingSky))) await update($, appTheme, () => value)
}

/** The effects level: `effects.json`, written by the effects button. */
async function readSavedEffects($: EngineInterface): Promise<void> {
  const generation = effectsGeneration
  let value: Effects = DEFAULT_EFFECTS
  try {
    value = readEffects(await readState($, 'effects'))
  } catch (err) {
    log($, `effects.json: ${message(err)}`)
  }
  if (generation === effectsGeneration && !(await read($, switchingEffects)) && (await read($, effects)) !== value) await update($, effects, () => value)
}

export async function toggleAppTheme($: EngineInterface): Promise<void> {
  if (await read($, switchingSky)) return
  const next = !(await read($, appTheme))
  await update($, switchingSky, () => true)
  skyGeneration++
  try {
    await writeState($, 'appTheme', appThemeText(next, await $.clock.now()))
    await update($, appTheme, () => next)
    await applyTheme($)
  } catch (err) {
    $.ui.toast(`Couldn't save the app sky ${next ? 'on' : 'off'} (${message(err)}).`)
  } finally {
    skyGeneration++
    await update($, switchingSky, () => false)
  }
}

export async function cycleEffects($: EngineInterface): Promise<void> {
  if (await read($, switchingEffects)) return
  const next = nextEffects(await read($, effects))
  await update($, switchingEffects, () => true)
  effectsGeneration++
  try {
    await writeState($, 'effects', effectsText(next, await $.clock.now()))
    await update($, effects, () => next)
    await applyTheme($)
  } catch (err) {
    $.ui.toast(`Couldn't save the ${EFFECTS_LABEL[next]} effects (${message(err)}).`)
  } finally {
    effectsGeneration++
    await update($, switchingEffects, () => false)
  }
}

/** The 2 s read: the saved choices and the app theme they ask for. */
export async function readThemes($: EngineInterface): Promise<void> {
  if (readingTheme) return
  readingTheme = true
  try {
    await readThemeChoice($)
    await readSavedAppTheme($)
    await readSavedEffects($)
    await applyTheme($)
  } finally {
    readingTheme = false
  }
}

// ---- button discovery ----

/** The plugins installed and enabled in this project and the buttons of their `bar.json`. */
export async function discover($: EngineInterface): Promise<{ buttons: Button[]; watchers: Watcher[]; errors: string[] }> {
  const errors: string[] = []
  let installed: unknown = null
  try {
    const text = await readIfExists($, `${await claudeFolder($)}/plugins/installed_plugins.json`)
    installed = text === null ? null : JSON.parse(text)
  } catch (err) {
    errors.push(`installed_plugins.json: ${message(err)}`)
  }
  const layers = await Promise.all(
    SETTINGS_SOURCES.map(source => $.settings.read({ key: 'enabledPlugins', source }).catch(() => undefined)),
  )
  const found: Button[] = []
  const watchers: Watcher[] = []
  for (const plugin of enabledPlugins(installed, mergeEnabled(layers), project)) {
    let file: string = BAR_JSON
    try {
      let text = await readIfExists($, `${plugin.root}/${BAR_JSON}`)
      // shortcut: legacy Portuguese name, remove in Task 8 (orchestration PR) — barra.json.
      if (text === null) {
        file = LEGACY_BAR_JSON
        text = await readIfExists($, `${plugin.root}/${LEGACY_BAR_JSON}`)
      }
      if (text === null) continue
      const result = readBarJson(text, plugin, file)
      found.push(...result.buttons)
      watchers.push(...result.watchers)
      errors.push(...result.errors)
    } catch (err) {
      errors.push(`${plugin.id}: ${file}: ${message(err)}`)
    }
  }

  return { buttons: sortButtons(found), watchers, errors }
}

async function count($: EngineInterface, b: Button): Promise<number | null> {
  if (!b.counter) return null
  try {
    return readCounter(await $.process.run(b.counter, { timeoutMs: COUNTER_TIMEOUT_MS, env: { CLAUDE_PLUGIN_ROOT: b.root } }))
  } catch {
    return null
  }
}

/** Runs a watcher: the output is ignored (`perguntas contar` delivers the Inari answers as it runs). Only a repeated failure reaches the log (`watcherWarning`). */
async function watch($: EngineInterface, w: Watcher): Promise<void> {
  let error = ''
  try {
    const r = await $.process.run(w.command, { timeoutMs: WATCHER_TIMEOUT_MS, env: { CLAUDE_PLUGIN_ROOT: w.root } })
    if (r.exitCode !== 0) error = `exit ${r.exitCode}: ${(r.stderr ?? '').trim().split('\n')[0] ?? ''}`.trimEnd()
  } catch (err) {
    error = message(err)
  }
  const { state, warning } = watcherWarning(watcherFailures.get(w.key), error)
  if (state) watcherFailures.set(w.key, state)
  else watcherFailures.delete(w.key)
  if (warning !== null) log($, `watcher ${w.key}: ${warning}`)
}

/** The 30 s read: away mode, the buttons, the counters and the watchers. One at a time. The theme has its own, every 2 s (`readThemes`). */
export async function readAll($: EngineInterface): Promise<void> {
  if (reading) return
  reading = true
  try {
    await readMode($)
    const found = await discover($)
    await update($, buttons, () => found.buttons)
    const joined = found.errors.join('\n')
    if (joined !== seenErrors) {
      seenErrors = joined
      for (const e of found.errors) log($, e)
    }
    const [counted] = await Promise.all([
      Promise.all(found.buttons.map(async b => [b.key, await count($, b)] as const)),
      Promise.all(found.watchers.map(w => watch($, w))),
    ])
    await update($, badges, () => Object.fromEntries(counted))
  } catch (err) {
    log($, `read: ${message(err)}`)
  } finally {
    reading = false
  }
}

/**
 * Opens the page in the app's browser pane. Without the tool (the terminal, or the app without the pane), falls back to
 * the system browser; a refusal or error from the app becomes a toast.
 */
async function openInApp($: EngineInterface, b: Button, url: string): Promise<void> {
  let r: { text?: string; isError?: boolean; deny?: string }
  try {
    r = (await $.tool.call({ tool: APP_BROWSER_TOOL, url } as never)) as typeof r
  } catch {
    await $.process.run(['open', url], { timeoutMs: COUNTER_TIMEOUT_MS })
    return
  }
  if (r.deny !== undefined) $.ui.toast(`"${b.label}": the app didn't open the browser (${r.deny || 'denied'}).`)
  else if (r.isError) $.ui.toast(`"${b.label}": the app didn't open the browser (${r.text || 'error with no text'}).`)
}

export async function press($: EngineInterface, b: Button): Promise<void> {
  try {
    // With `url`, the command starts the page and the bar waits for it to finish before opening the app's browser.
    const argv = b.url ? b.command : detachedArgv(b.command)
    const timeout = b.url ? URL_COMMAND_TIMEOUT_MS : COUNTER_TIMEOUT_MS
    const r = await $.process.run(argv, { timeoutMs: timeout, env: { CLAUDE_PLUGIN_ROOT: b.root } })
    if (r.exitCode !== 0) return void $.ui.toast(`Couldn't run "${b.label}" (${r.stderr.trim() || `exit ${r.exitCode}`}).`)
    if (b.url) await openInApp($, b, b.url)
  } catch (err) {
    $.ui.toast(`Couldn't run "${b.label}" (${message(err)}).`)
  }
}

// ---- the app's sessions ----
// Mod interface, outside the conversation: nothing enters the model's context. Only the app sees `list_sessions`;
// `perguntas` reads the file written here to know whether the session that asked is still alive (answer delivery).

type Reply = { text?: string; isError?: boolean; deny?: string }

async function call($: EngineInterface, input: Record<string, unknown>): Promise<Reply> {
  return (await $.tool.call(input as never)) as Reply
}

/**
 * Writes `app-sessions.json`: the app's list, the session itself (which the list doesn't bring) and the sought owners
 * (`sought-sessions.json`: archived, which the list doesn't bring; `get_session` for each, a refusal is left out). Skips
 * when another session wrote less than 50 s ago. Atomic write (writes alongside and renames). A failure doesn't delete the file: readers see its age.
 */
export async function writeSessions($: EngineInterface): Promise<void> {
  if (writingSessions) return
  writingSessions = true
  try {
    const base = await ichikawaFolder($)
    const target = `${base}/${SESSIONS_FILE}`
    if (stillFresh(await readIfExists($, target), await $.clock.now())) return
    const [list, me] = await Promise.all([
      call($, { tool: 'mcp__ccd_session_mgmt__list_sessions', limit: SESSIONS_LIMIT }),
      call($, { tool: 'mcp__ccd_session_mgmt__get_session', session_id: 'self' }).catch(() => ({}) as Reply),
    ])
    const raw = toolJson(list)
    if (list.deny !== undefined || list.isError || !Array.isArray(raw)) throw new Error(list.deny || list.text || 'the session list failed')
    const own = readSessions(toolJson(me))
    const listed = readSessions(raw)
    const seen = new Set([...own, ...listed].map(s => s.sessionId))
    // shortcut: legacy Portuguese name, remove in Task 8 (orchestration PR) — sessoes-procuradas.json.
    const soughtText = await readFirst($, [`${base}/${SOUGHT_FILE}`, `${base}/${LEGACY_SOUGHT_FILE}`]).catch(() => null)
    const sought = soughtIds(soughtText).filter(id => !seen.has(id))
    const found = await Promise.all(
      sought.map(async id => {
        const r = await call($, { tool: 'mcp__ccd_session_mgmt__get_session', session_id: id }).catch(() => ({}) as Reply)

        return r.deny !== undefined || r.isError ? [] : readSessions(toolJson(r))
      }),
    )
    const temp = `${target}.${own[0]?.sessionId ?? 'prompt-bar'}.tmp`
    await $.fs.write(temp, fileText(mergeSessions(own, [...listed, ...found.flat()]), await $.clock.now(), own[0]?.sessionId ?? null))
    const r = await $.process.run(['mv', temp, target], { timeoutMs: COUNTER_TIMEOUT_MS })
    if (r.exitCode !== 0) throw new Error(r.stderr.trim() || `mv exited with ${r.exitCode}`)
    sessionsError = ''
  } catch (err) {
    // The same error every minute reaches the log only once.
    const m = message(err)
    if (m !== sessionsError) log($, `sessions: ${m}`)
    sessionsError = m
  } finally {
    writingSessions = false
  }
}

// ---- clocks ----

async function tick($: EngineInterface): Promise<void> {
  if (!noMotion && (await read($, effects)) !== 'none') await update($, frame, f => ((f ?? 0) + 1) % TWINKLE_CYCLE)
  const c = await read($, cache)
  if (c.expiresAt === null) return
  const seconds = secondsLeft(c.expiresAt, await $.clock.now())
  if (seconds !== c.seconds) await update($, cache, x => ({ ...x, seconds }))
}

async function requestsTurn($: EngineInterface): Promise<void> {
  if (serving) return
  serving = true
  try {
    await serveRequests($, await ichikawaFolder($), (await $.env.get('CLAUDE_CODE_HOST_SESSION_ID')) || undefined)
  } catch (err) {
    log($, `requests: ${message(err)}`)
  } finally {
    serving = false
  }
}

function startClocks($: EngineInterface): void {
  for (const t of timers) t.cancel()
  timers = [
    $.clock.every(1000, () => void tick($).catch(() => undefined)),
    $.clock.every(THEME_INTERVAL_MS, () => void readThemes($).catch(() => undefined)),
    $.clock.every(COUNTER_INTERVAL_MS, () => void readAll($)),
    $.clock.every(REQUESTS_INTERVAL_MS, () => void requestsTurn($)),
    $.clock.every(SESSIONS_INTERVAL_MS, () => void writeSessions($)),
  ]
}

// ---- the drawing ----

const AWAY_LABEL = (a: Away | null, changing: boolean): string =>
  changing ? `${ICONS.saving} Saving…` : a?.on ? `${ICONS.awayOn} I'm back` : `${ICONS.awayOff} Go away`

/** A plugin button's label: the `bar.json` icon (or the default), the label and the badge. */
const buttonLabel = (b: Button, badge: number | null | undefined): string =>
  `${b.icon ?? ICONS.default} ${labelWithBadge(b.label, badge)}`

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    const r = await next(e)
    project = e.cwd ?? null
    applied = null
    warnedNotDrawn = false
    noMotion = await readMotion($)
    await update($, frame, f => (noMotion ? null : (f ?? 0)))
    startClocks($)
    await readThemes($)
    await readAll($)
    void requestsTurn($)
    void writeSessions($)

    return r
  })

  on('turn.complete', async ($, e, next) => {
    const r = await next(e)
    if ((e as { agentId?: string }).agentId) return r
    const now = await $.clock.now()
    await update($, cache, () => ({ expiresAt: now + CACHE_TTL_MS, seconds: Math.ceil(CACHE_TTL_MS / 1000) }))

    return r
  })

  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    if (e.props.hasSurvey) return next(e)
    const table = $.ui.resolve(e)
    const { Box, Text, Button } = table
    // The desktop (and mobile/vscode) has `Svg`: the sky is drawn and the twinkle is the app's own CSS.
    // The terminal doesn't: stars in characters, twinkling on the 1 s clock. Decided by surface: the terminal's
    // table answers `'Svg' in` with an empty marker.
    const Svg = e.surface === 'terminal' ? null : ((table as { Svg?: ElementConstructor<SvgProps> }).Svg ?? null)
    const c = await read($, cache)
    const a = await read($, away)
    const changing = await read($, switching)
    const list = await read($, buttons)
    const s = await read($, badges)
    const currentFrame = Svg ? null : await read($, frame)
    const effectsLevel = await read($, effects)
    // The sky follows only the theme button's choice (`theme.json`); with no choice, dark.
    const choice = await read($, chosenTheme)
    const mode = themeMode(choice)
    const theme = THEMES[mode]
    const level = cacheLevel(c.seconds, e.props.isWorking)
    const text = `⧗ ${e.props.isWorking ? 'active' : clock(c.seconds)}`
    // In the terminal the label takes the theme color; on desktop the button is native and paints itself (text color ignored).
    const label = (key: string, t: string) => (Svg ? t : <Text key={key} color={theme.text}>{t}</Text>)
    const awayLabel = AWAY_LABEL(a, changing)
    // The theme button shows only the icon of where it goes: the sun leads to light, the moon to dark.
    const skyOn = await read($, appTheme)
    const skyLabel = (await read($, switchingSky))
      ? ICONS.saving
      : skyOn
        ? `${ICONS.skyOn} Turn sky off`
        : `${ICONS.skyOff} Turn sky on`
    const effectsLabel = (await read($, switchingEffects)) ? ICONS.saving : `${ICONS.effects} Effects: ${EFFECTS_LABEL[effectsLevel]}`
    const themeLabel = (await read($, switchingTheme)) ? ICONS.saving : choice === 'light' ? ICONS.toDark : ICONS.toLight
    const labels = list.map(b => buttonLabel(b, s[b.key]))
    const cacheClock =
      level === 'alert' || level === 'expired' ? (
        <Text key="cache" inverse bold color="error">{` ${text} `}</Text>
      ) : (
        <Text key="cache" bold color={level === 'warn' ? theme.warn : theme.text}>
          {text}
        </Text>
      )
    // Always secondary: the desktop's primary paints with the theme's strongest text tone (by day, navy
    // #1f3a5f), and the mod doesn't choose the button's color. Secondary is translucent and lets the sky show: by day, baby
    // blue with navy text, like the pages' primary; by night, dark.
    const variant = 'secondary'
    const barButtons = [
      <Button key="theme" variant={variant} onPress={() => void toggleTheme($)}>
        {label('l-theme', themeLabel)}
      </Button>,
      <Button key="app-sky" variant={variant} onPress={() => void toggleAppTheme($)}>
        {label('l-app-sky', skyLabel)}
      </Button>,
      <Button key="effects" variant={variant} onPress={() => void cycleEffects($)}>
        {label('l-effects', effectsLabel)}
      </Button>,
      <Button key="away" variant={variant} onPress={() => void toggleAway($)}>
        {label('l-away', awayLabel)}
      </Button>,
      ...list.map((b, i) => (
        <Button key={b.key} variant={variant} onPress={() => void press($, b)}>
          {label(`l-${b.key}`, labels[i] ?? b.label)}
        </Button>
      )),
    ]

    // Desktop: clock on the left, the scene in the flow in the middle (the app doesn't paint Svg in a layer) with the sun or the planet
    // at the right end and 50 px of sky before the buttons, and the buttons against the right. No `overflow`/`flexWrap`: with
    // them the app stopped painting the scene.
    if (Svg) {
      const width = sceneWidth(e.props.bodyColumns, text, [themeLabel, skyLabel, effectsLabel, awayLabel, ...labels])

      return (
        <Box key={`bar-${mode}`} flexDirection="row" alignItems="center" columnGap={1} paddingX={1} paddingY="xs" backgroundColor={theme.background}>
          {cacheClock}
          <Box key="sky" flexGrow={1} flexDirection="row" justifyContent="flex-end">
            {width ? <Svg source={sceneSvg(mode, width, noMotion || effectsLevel === 'none')} alt={mode === 'night' ? 'Starry sky with the moon' : 'Sky with the sun'} width={width} height={SVG_HEIGHT} /> : null}
          </Box>
          {barButtons}
        </Box>
      )
    }

    // Terminal: the line of stars or clouds in a layer behind everything, as before.
    return (
      <Box key={`bar-${mode}`} flexDirection="row" flexWrap="wrap" columnGap={1} alignItems="center" paddingX={1} backgroundColor={theme.background} overflow="hidden">
        <Box key="sky" position="absolute" top={0} left={0}>
          <Text color={theme.terminalDetail} wrap="truncate-end">
            {skyLine(mode, e.props.bodyColumns, currentFrame)}
          </Text>
        </Box>
        {cacheClock}
        {barButtons}
      </Box>
    )
  })

  on('ui.render', { component: 'Backdrop' }, ($, e, next) => {
    // Only the bar's scenes: another plugin's background goes on to whoever draws it.
    const background = BACKGROUNDS[e.props.scene]
    if (!background) return next(e)
    // The background is only requested on desktop and mobile, which have `Svg`; the table is the union of every surface.
    const Svg = ($.ui.resolve(e) as { Svg?: ElementConstructor<SvgProps> }).Svg
    if (!Svg) return next(e)

    return <Svg source={background.source} alt={background.alt} isInteractive />
  })
}
