import { expect, mock, test } from 'claude-code/testing'
import type { On } from 'claude-code'
import type { TestBody } from 'claude-code/testing'

import { SENDER_NOTICE } from '../hooks/logic'

// Temporary in-memory HOME: nothing touches the real ~/.claude.
const HOME = '/tmp/test-home'
const ICH = `${HOME}/.claude/ichikawa`
const INSTALLED = `${HOME}/.claude/plugins/installed_plugins.json`
const PROJECT = '/work/project'
const ORC = `${HOME}/.claude/plugins/cache/ichikawa/orquestracao/1.0.0`
const EXTRA = `${HOME}/.claude/plugins/cache/ichikawa/extra/1.0.0`
const ME = 'local_me'
const NOW = Date.UTC(2026, 10, 14, 0, 15)

type Run = { exitCode: number; stdout?: string; stderr?: string }
type Options = {
  files?: Record<string, string>
  settings?: Partial<Record<'user' | 'project' | 'local' | 'flag' | 'policy', Record<string, unknown>>>
  counter?: (argv: string[]) => Run | 'hang'
  tool?: (tool: string, e: Record<string, unknown>) => { text?: string; isError?: boolean; deny?: string }
  mvFails?: boolean
  env?: Record<string, string>
  mtimes?: Record<string, number>
}

const BAR_JSON_ORC = JSON.stringify({
  buttons: [{ id: 'questions', label: 'Questions', command: ['node', '${CLAUDE_PLUGIN_ROOT}/bin/questions.mjs', 'page', '--open'], counter: ['node', '${CLAUDE_PLUGIN_ROOT}/bin/questions.mjs', 'count'], order: 20 }],
})
const BAR_JSON_EXTRA = JSON.stringify({ buttons: [{ id: 'extra', label: 'Extra', icon: '◉', command: ['node', '${CLAUDE_PLUGIN_ROOT}/bin/extra.mjs'], order: 10 }] })
const INSTALLED_JSON = JSON.stringify({
  version: 2,
  plugins: {
    'orquestracao@ichikawa': [{ scope: 'user', installPath: ORC, version: '1.0.0' }],
    'extra@ichikawa': [{ scope: 'project', projectPath: PROJECT, installPath: EXTRA, version: '1.0.0' }],
  },
})

function engine(on: On, opt: Options = {}) {
  const files = new Map<string, string>(Object.entries({
    [INSTALLED]: INSTALLED_JSON,
    [`${ORC}/bar.json`]: BAR_JSON_ORC,
    [`${EXTRA}/bar.json`]: BAR_JSON_EXTRA,
    ...opt.files,
  }))
  const settings = opt.settings ?? { user: { enabledPlugins: { 'orquestracao@ichikawa': true } }, project: { enabledPlugins: { 'extra@ichikawa': true } } }
  const clock = mock.clock(on, { now: NOW })
  mock.env(on, { HOME, CLAUDE_CODE_HOST_SESSION_ID: ME, ...opt.env })
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('turn.complete', (_, e) => ({ text: e.answer }))
  const toasts: string[] = []
  on('ui.toast', (_, e) => {
    toasts.push(String((e as unknown as { message?: string; text?: string }).message ?? (e as unknown as { text?: string }).text))
    return { value: undefined }
  })
  const logs: string[] = []
  on('ui.log', (_, e) => {
    logs.push(JSON.stringify(e))
    return { value: undefined }
  })
  on('settings.read', (_, e) => ({ value: (e.source ? settings[e.source] : {}) ?? {} }) as never)
  const children = (dir: string) => [...files.keys()].filter(k => k.startsWith(`${dir}/`) && !k.slice(dir.length + 1).includes('/'))
  on('fs.exists', (_, e) => ({ value: files.has(e.path) || [...files.keys()].some(k => k.startsWith(`${e.path}/`)) }))
  on('fs.list', (_, e) => ({ value: children(e.path ?? '').map(k => ({ name: k.slice((e.path ?? '').length + 1), kind: 'file' as const, size: 1, mtimeMs: 0, isLink: false })) }))
  on('fs.read', (_, e) => {
    const t = files.get(e.path)
    if (t === undefined) throw new Error(`ENOENT ${e.path}`)
    return { value: t }
  })
  on('fs.stat', (_, e) => {
    if (!files.has(e.path)) throw new Error(`ENOENT ${e.path}`)
    return { value: { kind: 'file' as const, size: files.get(e.path)?.length ?? 0, mtimeMs: opt.mtimes?.[e.path] ?? 0, isLink: false } } as never
  })
  on('fs.write', (_, e) => {
    files.set(e.path, e.text)
    return { value: undefined }
  })
  const runs: string[][] = []
  const timeouts: Array<number | undefined> = []
  const ok = (r: Run) => ({ value: { exitCode: r.exitCode, stdout: r.stdout ?? '', stderr: r.stderr ?? '', isStdoutTruncated: false, isStderrTruncated: false } })
  on('process.run', (_, e) => {
    const argv = [...e.argv]
    runs.push(argv)
    timeouts.push((e as { init?: { timeoutMs?: number } }).init?.timeoutMs)
    if (argv[0] === 'mkdir') return ok({ exitCode: 0 })
    if (argv[0] === 'mv') {
      const t = files.get(argv[1] as string)
      if (opt.mvFails || t === undefined) return ok({ exitCode: 1, stderr: 'No such file' })
      files.delete(argv[1] as string)
      files.set(argv[2] as string, t)
      return ok({ exitCode: 0 })
    }
    if (argv[0] === 'rm') {
      for (const a of argv.slice(2)) files.delete(a)
      return ok({ exitCode: 0 })
    }
    if (argv[0] === '/bin/sh') return ok({ exitCode: 0 })
    const r = opt.counter?.(argv) ?? { exitCode: 0, stdout: '3\n' }
    if (r === 'hang') throw new Error('timeout')
    return ok(r)
  })
  const calls: Array<Record<string, unknown>> = []
  on('tool.call', (_, e) => {
    const input = e as unknown as Record<string, unknown>
    calls.push(input)
    const r = opt.tool?.(e.tool, input) ?? { text: 'delivered' }
    if (r.deny !== undefined) return { deny: r.deny }
    return r.isError ? { result: {}, text: r.text, isError: true as const } : { result: {}, text: r.text }
  })
  // The app theme: each set records the scene (or `cleared`), and answers like a client that draws.
  const themes: string[] = []
  on('theme.set', (_, e) => {
    themes.push(String((e as unknown as { backdrop?: { scene?: string } }).backdrop?.scene))
    return { value: { isDrawn: true as const, requestId: `theme-${themes.length}` } }
  })
  on('theme.clear', () => {
    themes.push('cleared')
    return { value: { isDrawn: false as const, reason: 'cleared' } } as never
  })
  const prompts: string[] = []
  on('prompt.submit', (_, e) => {
    prompts.push(e.text)
    return { text: e.text }
  })

  return { files, clock, toasts, logs, runs, timeouts, calls, prompts, themes }
}

async function start($: Parameters<TestBody>[0], on: On, opt: Options = {}) {
  const m = engine(on, opt)
  await $.session.start({ cwd: PROJECT, surface: 'desktop', isInteractive: true })
  await m.clock.settle()
  return m
}

const BAR = {
  plugin: 'prompt-bar',
  component: 'AbovePrompt',
  props: { hasSurvey: false, isCollapsed: false, isWorking: false, maxRows: 20, bodyColumns: 140, scroll: { offset: 0, bodyRows: 20 }, view: {} },
} as const
const SURFACES = ['terminal', 'desktop'] as const
const mount = ($: Parameters<TestBody>[0], surface: (typeof SURFACES)[number], props: Record<string, unknown> = {}) =>
  $.ui.mount({ ...BAR, surface, props: { ...BAR.props, ...props } } as never)
const texts = async (ui: { findAll: (q: object) => Promise<Array<{ text: string }>> }) => (await ui.findAll({})).map(x => x.text).join('\n')
/** The session read for the page, which runs in every session: doesn't count as a request action. */
const APP_READ = /list_sessions|get_session/
const turn = (extra: Record<string, unknown> = {}) => ({ answer: 'ok', durationMs: 1, isAborted: false, turnId: 't1', reason: 'answer', ...extra }) as never

// ---- cache ----

test("cache: — with no answer; 60:00 after a main turn; a subagent's doesn't restart it; counts down", async ($, on) => {
  const m = await start($, on)
  for (const surface of SURFACES) {
    const ui = await mount($, surface)
    expect(await texts(ui)).toMatch(/⧗ —/)
    await ui.unmount()
  }
  await $.turn.complete(turn({ agentId: 'sub' }))
  await m.clock.settle()
  let ui = await mount($, 'terminal')
  expect(await texts(ui)).toMatch(/⧗ —/)
  await ui.unmount()
  await $.turn.complete(turn())
  await m.clock.settle()
  for (const surface of SURFACES) {
    const u = await mount($, surface)
    expect(await texts(u)).toMatch(/⧗ 60:00/)
    await u.unmount()
  }
  await m.clock.advance(61_000)
  ui = await mount($, 'terminal')
  expect(await texts(ui)).toMatch(/⧗ 58:59/)
  await ui.unmount()
  ui = await mount($, 'terminal', { isWorking: true })
  expect(await texts(ui), 'with the turn running').toMatch(/⧗ active/)
  await ui.unmount()
})

// ---- other plugins' buttons ----

test("buttons: both enabled plugins show up in bar.json order, with the counter's badge", async ($, on) => {
  const m = await start($, on)
  for (const surface of SURFACES) {
    const ui = await mount($, surface)
    const t = await texts(ui)
    expect(t).toMatch(/Go away/)
    expect(t).toMatch(/Extra/)
    expect(t).toMatch(/Questions · 3/)
    expect(t.indexOf('Go away'), "the bar's own come first").toBeLessThan(t.indexOf('Extra'))
    expect(t.indexOf('Extra'), 'order 10 before 20').toBeLessThan(t.indexOf('Questions'))
    await ui.unmount()
  }
  expect(m.runs.some(a => a[0] === 'node' && a[1] === `${ORC}/bin/questions.mjs` && a[2] === 'count'), 'the counter runs with the root replaced').toBe(true)
})

test('buttons: a plugin with only the legacy barra.json (Portuguese keys) still shows its button', async ($, on) => {
  const legacy = JSON.stringify({ botoes: [{ id: 'perguntas', rotulo: 'Perguntas', comando: ['true'], contador: ['node', '${CLAUDE_PLUGIN_ROOT}/bin/perguntas.mjs', 'contar'], ordem: 20 }] })
  const m = engine(on, { files: { [`${ORC}/barra.json`]: legacy } })
  m.files.delete(`${ORC}/bar.json`)
  await $.session.start({ cwd: PROJECT, surface: 'desktop', isInteractive: true })
  await m.clock.settle()
  const ui = await mount($, 'desktop')
  expect(await texts(ui)).toMatch(/Perguntas · 3/)
  await ui.unmount()
})

test('buttons: bar.json wins over the legacy barra.json in the same plugin', async ($, on) => {
  const legacy = JSON.stringify({ botoes: [{ id: 'perguntas', rotulo: 'Perguntas', comando: ['true'] }] })
  await start($, on, { files: { [`${ORC}/barra.json`]: legacy } })
  const ui = await mount($, 'desktop')
  const t = await texts(ui)
  expect(t).toMatch(/Questions/)
  expect(t).not.toMatch(/Perguntas/)
  await ui.unmount()
})

test('buttons: a plugin disabled in a higher-precedence source does not show up', async ($, on) => {
  await start($, on, {
    settings: {
      user: { enabledPlugins: { 'orquestracao@ichikawa': true } },
      project: { enabledPlugins: { 'extra@ichikawa': true } },
      local: { enabledPlugins: { 'orquestracao@ichikawa': false } },
    },
  })
  const ui = await mount($, 'desktop')
  const t = await texts(ui)
  expect(t).toMatch(/Extra/)
  expect(t).not.toMatch(/Questions/)
  await ui.unmount()
})

test('buttons: a project install counts only in its own project', async ($, on) => {
  engine(on)
  await $.session.start({ cwd: '/work/other', surface: 'desktop', isInteractive: true })
  const ui = await mount($, 'desktop')
  const t = await texts(ui)
  expect(t).toMatch(/Questions/)
  expect(t).not.toMatch(/Extra/)
  await ui.unmount()
})

test('buttons: the click runs the command detached, with the root replaced', async ($, on) => {
  const m = await start($, on)
  const ui = await mount($, 'desktop')
  await ui.press({ key: 'orquestracao@ichikawa/questions' })
  const sh = m.runs.find(a => a[0] === '/bin/sh')
  expect(sh?.slice(4)).toEqual(['node', `${ORC}/bin/questions.mjs`, 'page', '--open'])
  expect(m.toasts).toEqual([])
  await ui.unmount()
})

const BAR_JSON_WITH_URL = JSON.stringify({
  buttons: [{ id: 'questions', label: 'Questions', command: ['node', '${CLAUDE_PLUGIN_ROOT}/lib/cli.mjs', 'serve'], url: 'http://127.0.0.1:4800', order: 20 }],
})

test("buttons: with url, waits for the command to start the page and opens it in the app's browser", async ($, on) => {
  const m = await start($, on, { files: { [`${ORC}/bar.json`]: BAR_JSON_WITH_URL } })
  const ui = await mount($, 'desktop')
  await ui.press({ key: 'orquestracao@ichikawa/questions' })
  expect(m.runs).toContainEqual(['node', `${ORC}/lib/cli.mjs`, 'serve'])
  expect(m.runs.find(a => a[0] === '/bin/sh')).toBeUndefined()
  const browser = m.calls.find(c => c.tool === 'mcp__Claude_Browser__preview_start')
  expect(browser?.url).toBe('http://127.0.0.1:4800')
  expect(m.runs.find(a => a[0] === 'open')).toBeUndefined()
  expect(m.toasts).toEqual([])
  await ui.unmount()
})

test("buttons: with url and without the app's browser (terminal), opens in the system browser", async ($, on) => {
  const m = await start($, on, {
    files: { [`${ORC}/bar.json`]: BAR_JSON_WITH_URL },
    tool: tool => {
      if (tool === 'mcp__Claude_Browser__preview_start') throw new Error('no tool named mcp__Claude_Browser__preview_start')
      return { text: 'ok' }
    },
  })
  const ui = await mount($, 'terminal')
  await ui.press({ key: 'orquestracao@ichikawa/questions' })
  expect(m.runs).toContainEqual(['open', 'http://127.0.0.1:4800'])
  expect(m.toasts).toEqual([])
  await ui.unmount()
})

test("buttons: with url, a failing command doesn't open the browser and shows a toast", async ($, on) => {
  const m = await start($, on, {
    files: { [`${ORC}/bar.json`]: BAR_JSON_WITH_URL },
    counter: argv => (argv.includes('serve') ? { exitCode: 1, stderr: 'port in use' } : { exitCode: 0, stdout: '3' }),
  })
  const ui = await mount($, 'desktop')
  await ui.press({ key: 'orquestracao@ichikawa/questions' })
  expect(m.calls.find(c => c.tool === 'mcp__Claude_Browser__preview_start')).toBeUndefined()
  expect(m.toasts.join('\n')).toMatch(/port in use/)
  await ui.unmount()
})

test('buttons: a counter that fails or hangs gets no badge, and the button stays', async ($, on) => {
  await start($, on, { counter: () => 'hang' })
  const ui = await mount($, 'terminal')
  const t = await texts(ui)
  expect(t).toMatch(/Questions/)
  expect(t).not.toMatch(/Questions ·/)
  await ui.unmount()
})

test('buttons: the counter runs again only after 30 s', async ($, on) => {
  const m = await start($, on)
  const counts = () => m.runs.filter(a => a[2] === 'count').length
  const before = counts()
  await m.clock.advance(29_000)
  expect(counts()).toBe(before)
  await m.clock.advance(1_000)
  expect(counts()).toBe(before + 1)
})

// ---- away ----

test('away: the click turns it on writing the contract, and the next one turns it off', async ($, on) => {
  const m = await start($, on)
  for (const surface of SURFACES) {
    const ui = await mount($, surface)
    expect(await texts(ui)).toMatch(/Go away/)
    await ui.unmount()
  }
  let ui = await mount($, 'desktop')
  await ui.press({ key: 'away' })
  await ui.unmount()
  expect(JSON.parse(m.files.get(`${ICH}/away.json`) as string)).toEqual({ on: true, since: '2026-11-13T21:15:00-03:00', by: 'prompt-bar' })
  ui = await mount($, 'desktop')
  expect(await texts(ui)).toMatch(/I'm back/)
  // 1 min is enough for `until` to differ from `since`. Advancing 1 h fires every bar
  // timer (the 1 s tick, 3,600 times) and took the test to ~4 s, near the 5 s ceiling (ICH-F60).
  await m.clock.advance(60_000)
  await ui.press({ key: 'away' })
  await ui.unmount()
  expect(JSON.parse(m.files.get(`${ICH}/away.json`) as string)).toEqual({
    on: false,
    since: '2026-11-13T21:15:00-03:00',
    until: '2026-11-13T21:16:00-03:00',
    by: 'prompt-bar',
  })
  ui = await mount($, 'terminal')
  expect(await texts(ui)).toMatch(/Go away/)
  await ui.unmount()
})

test('away: the file written by another session shows up on the 30 s read', async ($, on) => {
  const m = await start($, on)
  m.files.set(`${ICH}/away.json`, '{"on": true, "since": "2026-11-13T20:00:00-03:00", "by": "orchestration"}')
  await m.clock.advance(30_000)
  const ui = await mount($, 'desktop')
  expect(await texts(ui)).toMatch(/I'm back/)
  await ui.unmount()
})

test('away: the legacy ausente.json still reads; the click writes away.json and the period keeps its since', async ($, on) => {
  const m = await start($, on, { files: { [`${ICH}/ausente.json`]: '{"ligado": true, "desde": "2026-11-13T20:00:00-03:00", "por": "orquestracao"}' } })
  let ui = await mount($, 'desktop')
  expect(await texts(ui)).toMatch(/I'm back/)
  await ui.press({ key: 'away' })
  await ui.unmount()
  expect(JSON.parse(m.files.get(`${ICH}/away.json`) as string)).toEqual({ on: false, since: '2026-11-13T20:00:00-03:00', until: '2026-11-13T21:15:00-03:00', by: 'prompt-bar' })
  await m.clock.advance(30_000)
  ui = await mount($, 'desktop')
  expect(await texts(ui), 'away.json wins over the old ausente.json').toMatch(/Go away/)
  await ui.unmount()
})

test('away: an ausente.json newer than away.json (the old perguntas ausente on) wins, and the other way round', async ($, on) => {
  const m = await start($, on, {
    files: {
      [`${ICH}/away.json`]: '{"on": false, "since": "2026-11-13T19:00:00-03:00", "until": "2026-11-13T20:00:00-03:00", "by": "prompt-bar"}',
      [`${ICH}/ausente.json`]: '{"ligado": true, "desde": "2026-11-13T21:00:00-03:00", "por": "orquestracao"}',
    },
  })
  let ui = await mount($, 'desktop')
  expect(await texts(ui), 'the old CLI turned it on after the bar turned it off').toMatch(/I'm back/)
  await ui.unmount()
  m.files.set(`${ICH}/ausente.json`, '{"ligado": false, "desde": "2026-11-13T21:00:00-03:00", "ate": "2026-11-13T21:10:00-03:00", "por": "orquestracao"}')
  m.files.set(`${ICH}/away.json`, '{"on": true, "since": "2026-11-13T21:12:00-03:00", "by": "prompt-bar"}')
  await m.clock.advance(30_000)
  ui = await mount($, 'desktop')
  expect(await texts(ui), 'the bar turned it on after the old CLI turned it off').toMatch(/I'm back/)
  await ui.unmount()
})

test("away: a file with no time (turned off with no period) is dated by its mtime", async ($, on) => {
  await start($, on, {
    files: {
      [`${ICH}/away.json`]: '{"on": false, "by": "prompt-bar"}',
      [`${ICH}/ausente.json`]: '{"ligado": true, "desde": "2026-11-13T20:00:00-03:00", "por": "orquestracao"}',
    },
    mtimes: { [`${ICH}/away.json`]: Date.parse('2026-11-13T20:30:00-03:00') },
  })
  const ui = await mount($, 'desktop')
  expect(await texts(ui)).toMatch(/Go away/)
  await ui.unmount()
})

test('away: ICHIKAWA_HOME changes the folder', async ($, on) => {
  const m = await start($, on, { env: { ICHIKAWA_HOME: '/tmp/other/' } })
  const ui = await mount($, 'desktop')
  await ui.press({ key: 'away' })
  await ui.unmount()
  expect(m.files.has('/tmp/other/away.json')).toBe(true)
})

// ---- the page's requests ----

const request = (extra: Record<string, unknown> = {}) =>
  JSON.stringify({ type: 'reply', session: 'local_other', text: 'Go ahead and delete.', createdAt: new Date(NOW - 60_000).toISOString(), ...extra })

test('requests: replying to another session sends send_message and deletes the request', async ($, on) => {
  const m = await start($, on, { files: { [`${ICH}/requests/r1.json`]: request() } })
  await m.clock.advance(5_000)
  const sent = m.calls.find(c => c.tool === 'mcp__ccd_session_mgmt__send_message')
  expect(sent?.session_id).toBe('local_other')
  expect(sent?.message).toBe(`${SENDER_NOTICE}\n\nGo ahead and delete.`)
  expect(m.runs.some(a => a[0] === 'mv' && a[2] === `${ICH}/requests/taken/r1.json`), 'taken by mv').toBe(true)
  expect([...m.files.keys()].filter(k => k.includes('/requests/'))).toEqual([])
})

test('requests: the legacy pedidos/ folder with Portuguese keys is still served, and taken within it', async ($, on) => {
  const legacy = JSON.stringify({ tipo: 'responder', sessao: 'local_other', texto: 'Pode apagar.', criadoEm: new Date(NOW - 60_000).toISOString() })
  const m = await start($, on, { files: { [`${ICH}/pedidos/p1.json`]: legacy } })
  await m.clock.advance(5_000)
  const sent = m.calls.find(c => c.tool === 'mcp__ccd_session_mgmt__send_message')
  expect(sent?.message).toBe(`${SENDER_NOTICE}\n\nPode apagar.`)
  expect(m.runs.some(a => a[0] === 'mv' && a[2] === `${ICH}/pedidos/tomados/p1.json`)).toBe(true)
  expect([...m.files.keys()].filter(k => k.includes('/pedidos/'))).toEqual([])
})

test("requests: replying to the session itself becomes a prompt, with no send_message", async ($, on) => {
  const m = await start($, on, { files: { [`${ICH}/requests/r1.json`]: request({ session: ME }) } })
  await m.clock.advance(5_000)
  expect(m.prompts).toEqual(['Go ahead and delete.'])
  expect(m.calls.some(c => c.tool === 'mcp__ccd_session_mgmt__send_message')).toBe(false)
})

test("requests: a new answer goes through the owner's bar, as a prompt; another session's waits its turn", async ($, on) => {
  const createdAt = new Date(NOW - 1000).toISOString()
  const m = await start($, on, {
    files: {
      [`${ICH}/requests/mine.json`]: request({ session: ME, createdAt }),
      [`${ICH}/requests/from-another-project.json`]: request({ createdAt }),
    },
  })
  await m.clock.advance(5_000)
  expect(m.prompts).toEqual(['Go ahead and delete.'])
  expect(m.calls.some(c => c.tool === 'mcp__ccd_session_mgmt__send_message'), "didn't take another session's").toBe(false)
  expect(m.files.has(`${ICH}/requests/from-another-project.json`)).toBe(true)
  await m.clock.advance(40_000)
  const sent = m.calls.find(c => c.tool === 'mcp__ccd_session_mgmt__send_message')
  expect(sent?.session_id, 'after the delay, it steps in as a backup').toBe('local_other')
  expect(String(sent?.message)).toMatch(/^\[The operator's answer via Inari.*don't reply to it\.\]/)
})

test("requests: the fallback's orchestrator steps in before any other and receives it as a prompt if the owner is gone", async ($, on) => {
  const createdAt = new Date(NOW - 1000).toISOString()
  const m = await start($, on, {
    files: { [`${ICH}/requests/r1.json`]: request({ createdAt, fallback: { session: ME, text: "The owner won't receive it: Go ahead and delete." } }) },
    tool: () => ({ isError: true, text: 'session is archived' }),
  })
  await m.clock.advance(5_000)
  expect(m.calls.some(c => c.tool === 'mcp__ccd_session_mgmt__send_message')).toBe(false)
  await m.clock.advance(20_000)
  expect(m.calls.find(c => c.tool === 'mcp__ccd_session_mgmt__send_message')?.session_id).toBe('local_other')
  expect(m.prompts).toEqual(["The owner won't receive it: Go ahead and delete."])
})

test('requests: another session took it first (mv fails): nothing is sent', async ($, on) => {
  const m = await start($, on, { files: { [`${ICH}/requests/r1.json`]: request() }, mvFails: true })
  await m.clock.advance(5_000)
  expect(m.calls.filter(c => !APP_READ.test(String(c.tool))).length).toBe(0)
  expect(m.prompts.length).toBe(0)
})

test('requests: expired or invalid goes to failed with the reason, without running', async ($, on) => {
  const m = await start($, on, {
    files: {
      [`${ICH}/requests/old.json`]: request({ createdAt: new Date(NOW - 31 * 60_000).toISOString() }),
      [`${ICH}/requests/bad.json`]: request({ type: 'delete' }),
    },
  })
  await m.clock.advance(5_000)
  expect(m.calls.filter(c => !APP_READ.test(String(c.tool))).length).toBe(0)
  expect(JSON.parse(m.files.get(`${ICH}/requests/failed/old.json`) as string).reason).toBe('expired (over 30 min)')
  expect(JSON.parse(m.files.get(`${ICH}/requests/failed/bad.json`) as string).reason).toMatch(/unknown type/)
  expect(m.files.has(`${ICH}/requests/taken/old.json`)).toBe(false)
})

test("requests: a refused send goes to failed with the app's text", async ($, on) => {
  const m = await start($, on, {
    files: { [`${ICH}/requests/r1.json`]: request() },
    tool: () => ({ isError: true, text: 'session not found' }),
  })
  await m.clock.advance(5_000)
  expect(JSON.parse(m.files.get(`${ICH}/requests/failed/r1.json`) as string).reason).toBe('session not found')
})

test('requests: open-session calls open_session_in with focus ("self" when it is its own)', async ($, on) => {
  // Over 40 s: another session's is already past the owner's turn.
  const createdAt = new Date(NOW - 60_000).toISOString()
  const m = await start($, on, {
    files: {
      [`${ICH}/requests/a.json`]: JSON.stringify({ type: 'open-session', session: 'local_other', createdAt }),
      [`${ICH}/requests/b.json`]: JSON.stringify({ type: 'open-session', session: ME, createdAt }),
    },
  })
  await m.clock.advance(5_000)
  const opened = m.calls.filter(c => c.tool === 'mcp__ccd_window__open_session_in').map(c => `${c.session_id}:${c.target}`)
  expect(opened.sort()).toEqual(['local_other:focus', 'self:focus'])
})

test("requests: without the folder it reads nothing beyond checking it doesn't exist", async ($, on) => {
  const m = await start($, on)
  const before = m.runs.length
  await m.clock.advance(5_000)
  expect(m.runs.filter(a => a[0] === 'mv' || a[0] === 'mkdir').length).toBe(0)
  expect(m.runs.length).toBe(before)
})

// ---- sessions for the page ----

const SESSIONS_PATH = `${ICH}/app-sessions.json`
const LIST = JSON.stringify([
  { sessionId: 'local_f7', title: 'ICH-F7 · Delivered', cwd: `${PROJECT}/.claude/worktrees/w`, isRunning: true, prNumber: 9, prState: 'OPEN', lastActivityAt: new Date(NOW - 180_000).toISOString(), link: 'claude://x/local_f7', group: null },
  { sessionId: ME, title: 'repeated' },
])
const ME_JSON = JSON.stringify({ sessionId: ME, title: 'ICH-F8 · Panel', cwd: PROJECT, originCwd: PROJECT, isRunning: true, model: 'x' })
const appTool = (tool: string) => {
  if (tool === 'mcp__ccd_session_mgmt__list_sessions') return { text: LIST }
  if (tool === 'mcp__ccd_session_mgmt__get_session') return { text: ME_JSON }
  return { text: 'ok' }
}
const listReads = (m: { calls: Array<Record<string, unknown>> }) => m.calls.filter(c => c.tool === 'mcp__ccd_session_mgmt__list_sessions').length

test('sessions: the bar no longer has the Sessions button or the pane', async ($, on) => {
  await start($, on, { tool: appTool })
  for (const surface of SURFACES) {
    const ui = await mount($, surface)
    expect(await texts(ui)).not.toMatch(/Sessions/)
    await ui.unmount()
  }
})

test('sessions: on open and every 60 s writes app-sessions.json with its own session first, atomically', async ($, on) => {
  const m = await start($, on, { tool: appTool })
  expect(listReads(m)).toBe(1)
  const written = JSON.parse(m.files.get(SESSIONS_PATH) as string)
  expect(written.readAt).toBe(new Date(NOW).toISOString())
  expect(written.by).toBe(ME)
  expect(written.sessions.map((s: { sessionId: string }) => s.sessionId)).toEqual([ME, 'local_f7'])
  expect(written.sessions[1]).toMatchObject({ isRunning: true, prNumber: 9, prState: 'OPEN', link: 'claude://x/local_f7' })
  expect(written.sessions[1].group).toBeUndefined()
  expect(m.runs.some(a => a[0] === 'mv' && String(a[1]).endsWith('.tmp') && a[2] === SESSIONS_PATH)).toBe(true)
  expect([...m.files.keys()].some(k => k.endsWith('.tmp'))).toBe(false)
  await m.clock.advance(61_000)
  expect(listReads(m)).toBe(2)
})

const ARCHIVED = 'local_00000000-0000-4000-8000-0000000000aa'
const GONE = 'local_00000000-0000-4000-8000-0000000000bb'
const LISTED = 'local_00000000-0000-4000-8000-0000000000cc'
const soughtTool = (tool: string, e: Record<string, unknown>) => {
  if (tool === 'mcp__ccd_session_mgmt__list_sessions') return { text: JSON.stringify([{ sessionId: LISTED, title: 'ICH-F3 · Alive', isRunning: true }]) }
  if (e.session_id === 'self') return { text: ME_JSON }
  if (e.session_id === ARCHIVED) return { text: JSON.stringify({ sessionId: ARCHIVED, title: 'ICH-F2 · Delivered', isArchived: true, prNumber: 12, prState: 'MERGED' }) }
  return { isError: true, text: 'session not found' }
}

test('sessions: asks the app for the owners the page looks for and adds the archived one; refused and repeated stay out (ICH-F52)', async ($, on) => {
  const sought = JSON.stringify({ at: new Date(NOW).toISOString(), sessions: [ARCHIVED, GONE, LISTED, 'not-an-id'] })
  const m = await start($, on, { files: { [`${ICH}/sought-sessions.json`]: sought }, tool: soughtTool })
  const asked = m.calls.filter(c => c.tool === 'mcp__ccd_session_mgmt__get_session').map(c => c.session_id)
  expect(asked.sort()).toEqual([ARCHIVED, GONE, 'self'].sort())
  const written = JSON.parse(m.files.get(SESSIONS_PATH) as string)
  expect(written.sessions.map((s: { sessionId: string }) => s.sessionId)).toEqual([ME, LISTED, ARCHIVED])
  expect(written.sessions[2]).toMatchObject({ isArchived: true, prNumber: 12, prState: 'MERGED' })
})

test('sessions: the legacy sessoes-procuradas.json (Portuguese keys) is still read', async ($, on) => {
  const sought = JSON.stringify({ em: new Date(NOW).toISOString(), sessoes: [ARCHIVED] })
  const m = await start($, on, { files: { [`${ICH}/sessoes-procuradas.json`]: sought }, tool: soughtTool })
  const written = JSON.parse(m.files.get(SESSIONS_PATH) as string)
  expect(written.sessions.map((s: { sessionId: string }) => s.sessionId)).toEqual([ME, LISTED, ARCHIVED])
})

test("sessions: another session wrote less than 50 s ago: doesn't read the app again", async ($, on) => {
  const recent = JSON.stringify({ readAt: new Date(NOW - 20_000).toISOString(), by: 'local_other', sessions: [] })
  const m = await start($, on, { tool: appTool, files: { [SESSIONS_PATH]: recent } })
  expect(listReads(m)).toBe(0)
  expect(m.files.get(SESSIONS_PATH)).toBe(recent)
})

test("sessions: the app's list failed: the old file stays and the error reaches the log once", async ($, on) => {
  const old = JSON.stringify({ readAt: new Date(NOW - 10 * 60_000).toISOString(), by: 'x', sessions: [] })
  const m = await start($, on, { tool: t => (t === 'mcp__ccd_session_mgmt__list_sessions' ? { isError: true, text: 'app down' } : { text: '{}' }), files: { [SESSIONS_PATH]: old } })
  await m.clock.advance(61_000)
  expect(listReads(m)).toBe(2)
  expect(m.files.get(SESSIONS_PATH)).toBe(old)
  expect(m.logs.filter(l => /sessions: app down/.test(l))).toHaveLength(1)
})

// ---- sky ----

const stars = async (ui: { findAll: (q: object) => Promise<Array<{ text: string }>> }) =>
  (await ui.findAll({ type: 'Text' })).map(x => x.text).find(t => /[·✦⋆]/.test(t) && !/⧗/.test(t)) ?? ''

const LIGHT = { [`${ICH}/theme.json`]: '{"theme": "light", "at": "2026-11-13T09:00:00-03:00", "by": "painel"}' }

test('sky: light theme saved — blue background, sun scene between the clock and the buttons on desktop, clouds in the terminal', async ($, on) => {
  await start($, on, { files: LIGHT })
  for (const surface of SURFACES) {
    const ui = await mount($, surface)
    const root = (await ui.findAll({ type: 'Box' }))[0]
    expect(root?.props.backgroundColor).toBe('#74b6ef')
    const svg = await ui.find({ type: 'Svg' })
    if (surface === 'desktop') {
      expect(String(svg?.props.source)).toMatch(/radialGradient id="sun"/)
      expect((await ui.find({ key: 'sky' }))?.props.position, "the app doesn't paint Svg in a layer").toBeUndefined()
      const t = await texts(ui)
      expect(t.indexOf('Extra'), 'the scene comes before the buttons').toBeGreaterThan(-1)
    } else {
      expect(svg).toBeUndefined()
      expect((await texts(ui))).toMatch(/☁/)
    }
    expect(await ui.find({ type: 'Button', text: /^☾$/ }), 'on light, the moon leads to dark').toBeDefined()
    expect(await ui.find({ type: 'Button', text: /◌ Go away/ })).toBeDefined()
    await ui.unmount()
  }
})

test('sky: the legacy tema.json with "claro" is still the light theme', async ($, on) => {
  await start($, on, { files: { [`${ICH}/tema.json`]: '{"tema": "claro"}' } })
  const ui = await mount($, 'desktop')
  expect((await ui.findAll({ type: 'Box' }))[0]?.props.backgroundColor).toBe('#74b6ef')
  await ui.unmount()
})

const DARKS: Array<[string, Record<string, string>]> = [
  ['no theme.json', {}],
  ['with away mode on', { [`${ICH}/away.json`]: '{"on": true}' }],
  ['an unreadable theme.json', { [`${ICH}/theme.json`]: 'junk' }],
]
for (const [label, files] of DARKS) {
  test(`sky: ${label} is dark — the panel's background, the moon on desktop, stars in the terminal`, async ($, on) => {
    await start($, on, { files })
    for (const surface of SURFACES) {
      const ui = await mount($, surface)
      expect((await ui.findAll({ type: 'Box' }))[0]?.props.backgroundColor).toBe('#030014')
      if (surface === 'desktop') expect(String((await ui.find({ type: 'Svg' }))?.props.source)).toMatch(/mask id="crescent"/)
      else expect(await stars(ui)).toMatch(/[·✦⋆]/)
      expect(await ui.find({ type: 'Button', text: /^☀$/ }), 'on dark, the sun leads to light').toBeDefined()
      await ui.unmount()
    }
  })
}

test('theme: the click switches at once and writes theme.json; the next one switches back', async ($, on) => {
  const m = await start($, on)
  const ui = await mount($, 'desktop')
  await ui.press({ key: 'theme' })
  await m.clock.settle()
  expect(JSON.parse(m.files.get(`${ICH}/theme.json`) as string)).toEqual({ theme: 'light', at: '2026-11-13T21:15:00-03:00', by: 'prompt-bar' })
  expect((await ui.findAll({ type: 'Box' }))[0]?.props.backgroundColor).toBe('#74b6ef')
  await ui.press({ key: 'theme' })
  await m.clock.settle()
  expect(JSON.parse(m.files.get(`${ICH}/theme.json`) as string).theme).toBe('dark')
  expect((await ui.findAll({ type: 'Box' }))[0]?.props.backgroundColor).toBe('#030014')
  await ui.unmount()
})

test('theme: a choice made on a page shows up on the 2 s read', async ($, on) => {
  const m = await start($, on)
  const ui = await mount($, 'desktop')
  m.files.set(`${ICH}/theme.json`, '{"theme": "light"}')
  await m.clock.advance(2_000)
  expect((await ui.findAll({ type: 'Box' }))[0]?.props.backgroundColor).toBe('#74b6ef')
  await ui.unmount()
})

test('theme: ICHIKAWA_HOME changes the folder', async ($, on) => {
  const m = await start($, on, { env: { ICHIKAWA_HOME: '/tmp/other' } })
  const ui = await mount($, 'desktop')
  await ui.press({ key: 'theme' })
  await m.clock.settle()
  expect(m.files.has('/tmp/other/theme.json')).toBe(true)
  await ui.unmount()
})

test("icons: every button opens with a glyph — the bar.json one, or the default", async ($, on) => {
  await start($, on)
  const ui = await mount($, 'desktop')
  const t = await texts(ui)
  expect(t).toMatch(/◉ Extra/)
  expect(t).toMatch(/✦ Questions · 3/)
  await ui.unmount()
})

test('sky: in the terminal the stars twinkle every second', async ($, on) => {
  const m = await start($, on, { files: { [`${ICH}/away.json`]: '{"on": true}' } })
  const ui = await mount($, 'terminal')
  const seen = new Set<string>()
  for (let i = 0; i < 4; i++) {
    seen.add(await stars(ui))
    await m.clock.advance(1000)
  }
  expect(seen.size).toBeGreaterThan(1)
  await ui.unmount()
})

for (const variable of ['PROMPT_BAR_NO_ANIMATION', 'BARRA_SEM_ANIMACAO']) {
  test(`sky: ${variable} (less motion requested) keeps the stars still and the SVG unanimated`, async ($, on) => {
    const m = await start($, on, { env: { [variable]: '1' }, files: { [`${ICH}/away.json`]: '{"on": true}' } })
    const ui = await mount($, 'terminal')
    const before = await stars(ui)
    await m.clock.advance(3000)
    expect(await stars(ui)).toBe(before)
    await ui.unmount()
    const d = await mount($, 'desktop')
    expect(String((await d.find({ type: 'Svg' }))?.props.source)).not.toMatch(/animation/)
    await d.unmount()
  })
}

test('sky: macOS "Reduce motion" stops it too', async ($, on) => {
  const m = await start($, on, { files: { [`${ICH}/away.json`]: '{"on": true}' }, counter: argv => (argv[0] === 'defaults' ? { exitCode: 0, stdout: '1\n' } : { exitCode: 0, stdout: '3\n' }) })
  const ui = await mount($, 'terminal')
  const before = await stars(ui)
  await m.clock.advance(2000)
  expect(await stars(ui)).toBe(before)
  await ui.unmount()
})

// ---- app theme ----

test('app theme: on by default in dark — the night on open, the day on the theme click, without repeating', async ($, on) => {
  const m = await start($, on)
  expect(m.themes).toEqual(['kit-night-some'])
  await m.clock.advance(10_000)
  expect(m.themes, "the 2 s read doesn't reapply the same").toEqual(['kit-night-some'])
  const ui = await mount($, 'desktop')
  await ui.press({ key: 'theme' })
  await m.clock.settle()
  expect(m.themes).toEqual(['kit-night-some', 'kit-day-some'])
  await ui.unmount()
})

test('app theme: turned off by a page, clears within 2 s; turned back on, returns', async ($, on) => {
  const m = await start($, on)
  const ui = await mount($, 'desktop')
  expect(await ui.find({ type: 'Svg' }), "the bar's scene stays").toBeDefined()
  m.files.set(`${ICH}/app-theme.json`, '{"on": false, "by": "painel"}')
  await m.clock.advance(2_000)
  expect(m.themes).toEqual(['kit-night-some', 'cleared'])
  await ui.press({ key: 'theme' })
  await m.clock.settle()
  expect(m.themes, "off, the theme click doesn't apply anything").toEqual(['kit-night-some', 'cleared'])
  m.files.set(`${ICH}/app-theme.json`, '{"on": true, "by": "cotas"}')
  await m.clock.advance(2_000)
  expect(m.themes).toEqual(['kit-night-some', 'cleared', 'kit-day-some'])
  await ui.unmount()
})

test("app sky: the button turns it off and on, writes the contract, and the 2 s read doesn't undo the click", async ($, on) => {
  const m = await start($, on)
  const ui = await mount($, 'desktop')
  expect(await texts(ui)).toMatch(/◐ Turn sky off/)
  await ui.press({ key: 'app-sky' })
  await m.clock.settle()
  expect(JSON.parse(m.files.get(`${ICH}/app-theme.json`) as string)).toEqual({ on: false, at: '2026-11-13T21:15:00-03:00', by: 'prompt-bar' })
  expect(m.themes).toEqual(['kit-night-some', 'cleared'])
  expect(await texts(ui)).toMatch(/◑ Turn sky on/)
  await m.clock.advance(2_000)
  expect(await texts(ui), 'the read rereads what the click wrote').toMatch(/◑ Turn sky on/)
  await ui.press({ key: 'app-sky' })
  await m.clock.settle()
  expect(JSON.parse(m.files.get(`${ICH}/app-theme.json`) as string).on).toBe(true)
  expect(m.themes).toEqual(['kit-night-some', 'cleared', 'kit-night-some'])
  expect(await texts(ui)).toMatch(/◐ Turn sky off/)
  await ui.unmount()
})

test('effects: the button cycles some, full, none and some, writes the contract and switches the scene', async ($, on) => {
  const m = await start($, on)
  const ui = await mount($, 'desktop')
  expect(await texts(ui)).toMatch(/✺ Effects: some/)
  await ui.press({ key: 'effects' })
  await m.clock.settle()
  expect(JSON.parse(m.files.get(`${ICH}/effects.json`) as string)).toEqual({ effects: 'full', at: '2026-11-13T21:15:00-03:00', by: 'prompt-bar' })
  expect(m.themes.at(-1)).toMatch(/-full$/)
  expect(await texts(ui)).toMatch(/✺ Effects: full/)
  await ui.press({ key: 'effects' })
  await m.clock.settle()
  expect(m.themes.at(-1)).toMatch(/-none$/)
  expect(await texts(ui)).toMatch(/✺ Effects: minimal/)
  await ui.press({ key: 'effects' })
  await m.clock.settle()
  expect(m.themes.at(-1)).toMatch(/-some$/)
  await ui.unmount()
})

test("fixed buttons: theme, app sky, effects and away, in that order, before the plugins' ones", async ($, on) => {
  await start($, on)
  for (const surface of SURFACES) {
    const ui = await mount($, surface)
    const t = await texts(ui)
    const order = ['☀', '◐ Turn sky off', '✺ Effects: some', 'Go away', 'Extra'].map(x => t.indexOf(x))
    expect(order.every(n => n >= 0), t).toBe(true)
    expect([...order].sort((a, b) => a - b)).toEqual(order)
    await ui.unmount()
  }
})

test("watchers: the 30 s read runs each watcher's command with the root in env; the one that fails doesn't take down the read", async ($, on) => {
  const bar = JSON.stringify({
    buttons: [{ id: 'questions', label: 'Questions', command: ['true'], order: 20 }],
    watchers: [
      { id: 'answers', command: ['node', '${CLAUDE_PLUGIN_ROOT}/lib/cli.mjs', 'count'] },
      { id: 'broken', command: ['node', '${CLAUDE_PLUGIN_ROOT}/lib/broken.mjs'] },
    ],
  })
  const m = await start($, on, {
    files: { [`${ORC}/bar.json`]: bar },
    counter: argv => (argv[1] === `${ORC}/lib/broken.mjs` ? 'hang' : { exitCode: 0, stdout: '3\n' }),
  })
  const ran = (file: string) => m.runs.filter(a => a[0] === 'node' && a[1] === `${ORC}/lib/${file}`).length
  expect(ran('cli.mjs')).toBe(1)
  expect(ran('broken.mjs')).toBe(1)
  const ui = await mount($, 'terminal')
  expect(await texts(ui), 'the button stays in the bar').toMatch(/Questions/)
  await ui.unmount()
  await m.clock.advance(30_000)
  expect(ran('cli.mjs'), 'again every 30 s').toBe(2)
})

test("watchers: the legacy barra.json vigias (orquestracao's respostas) still run", async ($, on) => {
  const legacy = JSON.stringify({ vigias: [{ id: 'respostas', comando: ['node', '${CLAUDE_PLUGIN_ROOT}/lib/cli.mjs', 'vigiar'] }] })
  const m = engine(on, { files: { [`${ORC}/barra.json`]: legacy } })
  m.files.delete(`${ORC}/bar.json`)
  await $.session.start({ cwd: PROJECT, surface: 'desktop', isInteractive: true })
  await m.clock.settle()
  expect(m.runs.some(a => a[1] === `${ORC}/lib/cli.mjs` && a[2] === 'vigiar')).toBe(true)
})

test("watchers: the watcher runs with a 20 s deadline; a button's counter keeps 3 s (ICH-F65)", async ($, on) => {
  const bar = JSON.stringify({
    buttons: [{ id: 'questions', label: 'Questions', command: ['true'], counter: ['node', '${CLAUDE_PLUGIN_ROOT}/bin/questions.mjs', 'count'], order: 20 }],
    watchers: [{ id: 'answers', command: ['node', '${CLAUDE_PLUGIN_ROOT}/lib/cli.mjs', 'count'] }],
  })
  const m = await start($, on, { files: { [`${ORC}/bar.json`]: bar } })
  const timeoutOf = (file: string) => m.timeouts[m.runs.findIndex(a => a[1] === `${ORC}/${file}`)]
  expect(timeoutOf('lib/cli.mjs'), 'the watcher: `contar` under load 39 took 4.35 s in the app').toBe(20_000)
  expect(timeoutOf('bin/questions.mjs'), "the button's counter").toBe(3_000)
})

test("watchers: a bar.json with only watchers (no buttons) counts, and the watcher doesn't become a button", async ($, on) => {
  const bar = JSON.stringify({ watchers: [{ id: 'answers', command: ['node', '${CLAUDE_PLUGIN_ROOT}/lib/cli.mjs', 'count'] }] })
  const m = await start($, on, { files: { [`${ORC}/bar.json`]: bar } })
  expect(m.runs.some(a => a[1] === `${ORC}/lib/cli.mjs` && a[2] === 'count')).toBe(true)
  const ui = await mount($, 'desktop')
  expect(await texts(ui)).not.toMatch(/answers/i)
  await ui.unmount()
})

test("watchers: a start-up-only failure doesn't reach the log; one repeated for 3 rounds does, once, and again after working (ICH-F65)", async ($, on) => {
  const bar = JSON.stringify({ watchers: [{ id: 'answers', command: ['node', '${CLAUDE_PLUGIN_ROOT}/lib/cli.mjs', 'count'] }] })
  let failing = true
  const m = await start($, on, {
    files: { [`${ORC}/bar.json`]: bar },
    counter: argv => (argv[1] === `${ORC}/lib/cli.mjs` && failing ? { exitCode: 1, stderr: 'x\nrest' } : { exitCode: 0, stdout: '3\n' }),
  })
  const lines = () => m.logs.filter(l => /watcher .*answers/.test(l))
  expect(lines(), 'failed only on the session.start round').toHaveLength(0)
  failing = false
  await m.clock.advance(30_000)
  expect(lines(), 'the next round worked: nothing in the log').toHaveLength(0)
  failing = true
  await m.clock.advance(30_000)
  await m.clock.advance(30_000)
  expect(lines(), 'two failures in a row, not yet').toHaveLength(0)
  await m.clock.advance(30_000)
  expect(lines(), 'three failures in a row warn').toHaveLength(1)
  expect(lines()[0]).toMatch(/answers: exit 1: x \(3 rounds in a row\)/)
  await m.clock.advance(30_000)
  expect(lines(), "the same text doesn't repeat").toHaveLength(1)
  failing = false
  await m.clock.advance(30_000)
  failing = true
  for (let i = 0; i < 3; i++) await m.clock.advance(30_000)
  expect(lines(), 'worked again and failed again for 3 rounds: warns again').toHaveLength(2)
})

test('app theme: off in the file, opens without applying or clearing; turned on by another session, applies within 2 s', async ($, on) => {
  const m = await start($, on, { files: { [`${ICH}/app-theme.json`]: '{"on": false}' } })
  expect(m.themes, "doesn't erase another plugin's theme on open").toEqual([])
  m.files.set(`${ICH}/app-theme.json`, '{"on": true}')
  await m.clock.advance(2_000)
  expect(m.themes).toEqual(['kit-night-some'])
})

test('app theme: the legacy tema-do-app.json off still keeps it off', async ($, on) => {
  const m = await start($, on, { files: { [`${ICH}/tema-do-app.json`]: '{"ligado": false}' } })
  expect(m.themes).toEqual([])
})

test("app theme: the background draws only the bar's scenes", async ($, on) => {
  await start($, on)
  for (const [scene, mark] of [['kit-night-some', /id="atmosphere"/], ['kit-day-some', /id="sun"/]] as const) {
    const ui = await $.ui.mount({ plugin: 'prompt-bar', component: 'Backdrop', surface: 'desktop', props: { scene, plugin: 'prompt-bar', glass: { blur: 14, opacity: 0.55 } } } as never)
    const svg = await ui.find({ type: 'Svg' })
    expect(String(svg?.props.source)).toMatch(mark)
    expect(String(svg?.props.source).length).toBeLessThanOrEqual(131_072)
    await ui.unmount()
  }
})

test('effects: effects.json switches the app scene within 2 s, and with no effects the bar stops the stars', async ($, on) => {
  const m = await start($, on)
  expect(m.themes, 'no file, some').toEqual(['kit-night-some'])
  m.files.set(`${ICH}/effects.json`, '{"effects": "full", "by": "painel"}')
  await m.clock.advance(2_000)
  expect(m.themes).toEqual(['kit-night-some', 'kit-night-full'])
  m.files.set(`${ICH}/effects.json`, '{"effects": "none", "by": "painel"}')
  await m.clock.advance(2_000)
  expect(m.themes).toEqual(['kit-night-some', 'kit-night-full', 'kit-night-none'])
  m.files.set(`${ICH}/effects.json`, '{"effects": "everything"}')
  await m.clock.advance(2_000)
  expect(m.themes.at(-1), 'an unknown value goes back to some').toBe('kit-night-some')
})

test('effects: the legacy efeitos.json still sets the level', async ($, on) => {
  const m = await start($, on, { files: { [`${ICH}/efeitos.json`]: '{"efeitos": "completo"}' } })
  expect(m.themes).toEqual(['kit-night-full'])
})

test('effects: the background has the three scenes of each mode, and only full has shooting stars', async ($, on) => {
  await start($, on)
  for (const level of ['none', 'some', 'full'] as const) {
    const ui = await $.ui.mount({ plugin: 'prompt-bar', component: 'Backdrop', surface: 'desktop', props: { scene: `kit-night-${level}`, plugin: 'prompt-bar', glass: { blur: 14, opacity: 0.55 } } } as never)
    const source = String((await ui.find({ type: 'Svg' }))?.props.source)
    expect(source.includes('class="sh"'), level).toBe(level === 'full')
    await ui.unmount()
  }
})
