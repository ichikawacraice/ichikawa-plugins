import { expect, test } from 'claude-code/testing'

import {
  detachedArgv,
  watcherWarning,
  installHere,
  saoPauloIso,
  validIcon,
  readAway,
  newestAway,
  readBarJson,
  readCounter,
  readEffects,
  readRequest,
  readTheme,
  readAppTheme,
  mergeEnabled,
  cacheLevel,
  sortButtons,
  enabledPlugins,
  nextEffects,
  clock,
  labelWithBadge,
  sessionGone,
  oppositeTheme,
  awayText,
  themeText,
  appThemeText,
  effectsText,
  replaceRoot,
  WATCHER_FAILURES_TO_WARN,
} from '../hooks/logic.js'

const ROOT = '/cache/ichikawa/orquestracao/1.0.0'
const PLUGIN = { id: 'orquestracao@ichikawa', root: ROOT }

test('mergeEnabled: the highest-precedence source wins key by key; a non-boolean value is ignored', () => {
  const user = { 'a@m': true, 'b@m': true, 'c@m': false }
  const project = { 'b@m': false, 'c@m': 'yes' }
  const local = { 'c@m': true }
  expect(mergeEnabled([user, project, local, undefined, null])).toEqual({ 'a@m': true, 'b@m': false, 'c@m': true })
  expect(mergeEnabled([local, user]), 'the order is the precedence').toEqual({ 'a@m': true, 'b@m': true, 'c@m': false })
  expect(mergeEnabled([[], 'x', 3])).toEqual({})
})

test('installHere: local and project only for their own project; else user; else managed', () => {
  const entries = [
    { scope: 'user', installPath: '/c/u' },
    { scope: 'project', projectPath: '/p/other', installPath: '/c/other' },
    { scope: 'project', projectPath: '/p/this', installPath: '/c/proj' },
    { scope: 'local', projectPath: '/p/this/', installPath: '/c/local/' },
  ]
  expect(installHere(entries, '/p/this')).toBe('/c/local')
  expect(installHere(entries.slice(0, 3), '/p/this')).toBe('/c/proj')
  expect(installHere(entries.slice(0, 2), '/p/this'), "another project's doesn't count").toBe('/c/u')
  expect(installHere([entries[1]], '/p/this')).toBeNull()
  expect(installHere([{ scope: 'managed', installPath: '/c/m' }], null)).toBe('/c/m')
  expect(installHere('junk', '/p')).toBeNull()
})

test('enabledPlugins: only installed and enabled; disabled or not installed here is left out', () => {
  const installed = {
    version: 2,
    plugins: {
      'extra@ichikawa': [{ scope: 'user', installPath: '/c/extra' }],
      'orquestracao@ichikawa': [{ scope: 'user', installPath: ROOT }],
      'disabled@ichikawa': [{ scope: 'user', installPath: '/c/d' }],
      'other-project@ichikawa': [{ scope: 'project', projectPath: '/p/x', installPath: '/c/x' }],
    },
  }
  const enabled = { 'extra@ichikawa': true, 'orquestracao@ichikawa': true, 'disabled@ichikawa': false, 'other-project@ichikawa': true, 'not-installed@ichikawa': true }
  expect(enabledPlugins(installed, enabled, '/p/this')).toEqual([
    { id: 'extra@ichikawa', root: '/c/extra' },
    { id: 'orquestracao@ichikawa', root: ROOT },
  ])
  expect(enabledPlugins(null, enabled, '/p')).toEqual([])
})

test('replaceRoot: replaces every occurrence, in each argument, and nothing else', () => {
  expect(replaceRoot(['node', '${CLAUDE_PLUGIN_ROOT}/bin/a.mjs', '--x=${CLAUDE_PLUGIN_ROOT}:${CLAUDE_PLUGIN_ROOT}', '$HOME', '`id`'], '/r')).toEqual([
    'node',
    '/r/bin/a.mjs',
    '--x=/r:/r',
    '$HOME',
    '`id`',
  ])
})

test('readBarJson: valid buttons with the root replaced; the invalid ones become errors and don\'t take down the others', () => {
  const text = JSON.stringify({
    buttons: [
      { id: 'questions', label: 'Questions', hint: 'Opens the page', command: ['node', '${CLAUDE_PLUGIN_ROOT}/bin/p.mjs', 'page'], counter: ['node', '${CLAUDE_PLUGIN_ROOT}/bin/p.mjs', 'count'], order: 20 },
      { id: 'no-command', label: 'X' },
      { id: 'questions', label: 'Repeated', command: ['true'] },
      { id: 'a b', label: 'bad id', command: ['true'] },
      { id: 'shell', label: 'Shell', command: 'node x' },
      { id: 'simple', label: '  Simple  ', command: ['open', '.'] },
      { id: 'page', label: 'Page', command: ['true'], url: 'http://127.0.0.1:4800' },
      { id: 'outside', label: 'Outside', command: ['true'], url: 'https://evil.test' },
    ],
  })
  const { buttons, errors } = readBarJson(text, PLUGIN)
  expect(buttons.map(b => b.key)).toEqual(['orquestracao@ichikawa/questions', 'orquestracao@ichikawa/simple', 'orquestracao@ichikawa/page'])
  expect(buttons[2]?.url).toBe('http://127.0.0.1:4800')
  expect(buttons[0]?.url, 'no url: nothing').toBeUndefined()
  expect(buttons[0]?.command).toEqual(['node', `${ROOT}/bin/p.mjs`, 'page'])
  expect(buttons[0]?.counter).toEqual(['node', `${ROOT}/bin/p.mjs`, 'count'])
  expect(buttons[0]?.hint).toBe('Opens the page')
  expect(buttons[1]?.label).toBe('Simple')
  expect(buttons[1]?.order, 'no order: 100').toBe(100)
  expect(errors.length).toBe(5)
  expect(errors.some(e => /"url" is not a local page/.test(e))).toBe(true)
  expect(readBarJson('{', PLUGIN).errors[0]).toMatch(/bar\.json is not JSON/)
  expect(readBarJson('{}', PLUGIN).errors).toEqual([`${PLUGIN.id}: bar.json has neither "buttons" nor "watchers"`])
})

test('readBarJson: the legacy barra.json keys (botoes, rotulo, comando, contador, icone, dica, ordem, vigias) still read', () => {
  const text = JSON.stringify({
    botoes: [{ id: 'perguntas', rotulo: 'Perguntas', icone: '◫', dica: 'Abre', comando: ['node', '${CLAUDE_PLUGIN_ROOT}/bin/p.mjs'], contador: ['node', '${CLAUDE_PLUGIN_ROOT}/bin/c.mjs'], ordem: 20 }],
    vigias: [{ id: 'respostas', comando: ['node', '${CLAUDE_PLUGIN_ROOT}/lib/cli.mjs', 'vigiar'] }],
  })
  const { buttons, watchers, errors } = readBarJson(text, PLUGIN, 'barra.json')
  expect(errors).toEqual([])
  expect(buttons).toEqual([
    {
      key: `${PLUGIN.id}/perguntas`,
      plugin: PLUGIN.id,
      root: ROOT,
      label: 'Perguntas',
      icon: '◫',
      hint: 'Abre',
      command: ['node', `${ROOT}/bin/p.mjs`],
      counter: ['node', `${ROOT}/bin/c.mjs`],
      order: 20,
    },
  ])
  expect(watchers).toEqual([{ key: `${PLUGIN.id}/respostas`, plugin: PLUGIN.id, root: ROOT, command: ['node', `${ROOT}/lib/cli.mjs`, 'vigiar'] }])
  expect(readBarJson('{', PLUGIN, 'barra.json').errors[0], 'the error names the file read').toMatch(/barra\.json is not JSON/)
})

test('sortButtons: lowest order on the left; ties by key', () => {
  const b = (key: string, order: number) => ({ key, plugin: 'p', root: '/', label: key, command: ['x'], order })
  expect(sortButtons([b('z/extra', 30), b('b/x', 20), b('a/y', 20)]).map(x => x.key)).toEqual(['a/y', 'b/x', 'z/extra'])
})

test('readCounter and labelWithBadge: a lone integer becomes a badge; zero, failure or text, no badge', () => {
  expect(readCounter({ exitCode: 0, stdout: ' 3\n' })).toBe(3)
  expect(readCounter({ exitCode: 1, stdout: '3' })).toBeNull()
  expect(readCounter({ exitCode: 0, stdout: '3 questions' })).toBeNull()
  expect(readCounter({ exitCode: 0, stdout: '1.5' })).toBeNull()
  expect(readCounter({ exitCode: 0, stdout: '' })).toBeNull()
  expect(labelWithBadge('Questions', 3)).toBe('Questions · 3')
  expect(labelWithBadge('Questions', 0)).toBe('Questions')
  expect(labelWithBadge('Questions', null)).toBe('Questions')
})

test('detachedArgv: the command goes as "$@", not interpreted by the shell', () => {
  const argv = detachedArgv(['node', '/r/a b.mjs', '; rm -rf /'])
  expect(argv.slice(0, 4)).toEqual(['/bin/sh', '-c', 'nohup "$@" </dev/null >/dev/null 2>&1 &', 'prompt-bar'])
  expect(argv.slice(4)).toEqual(['node', '/r/a b.mjs', '; rm -rf /'])
})

test('cache: mm:ss clock, frame at 20 and 10 min, none while the turn runs', () => {
  expect(clock(3600)).toBe('60:00')
  expect(clock(59)).toBe('00:59')
  expect(clock(0)).toBe('expired')
  expect(clock(null)).toBe('—')
  expect(cacheLevel(1201, false)).toBeNull()
  expect(cacheLevel(1200, false)).toBe('warn')
  expect(cacheLevel(600, false)).toBe('alert')
  expect(cacheLevel(0, false)).toBe('expired')
  expect(cacheLevel(0, true)).toBeNull()
})

test('away: no file or on != true is present; the written text follows the contract, in SP time', () => {
  expect(readAway(null)).toEqual({ on: false })
  expect(readAway('{"on": false}')).toEqual({ on: false })
  expect(readAway('{"on": "yes"}')).toEqual({ on: false })
  expect(readAway('{"on": true, "since": "x"}')).toEqual({ on: true, since: 'x' })
  expect(() => readAway('{')).toThrow()
  expect(() => readAway('[]')).toThrow()
  const now = Date.UTC(2026, 10, 14, 0, 15)
  expect(saoPauloIso(now)).toBe('2026-11-13T21:15:00-03:00')
  expect(JSON.parse(awayText(true, now))).toEqual({ on: true, since: '2026-11-13T21:15:00-03:00', by: 'prompt-bar' })
})

test('away: the legacy ausente.json keys (ligado, desde) still read', () => {
  expect(readAway('{"ligado": true, "desde": "x", "por": "orquestracao"}')).toEqual({ on: true, since: 'x' })
  expect(readAway('{"ligado": "sim"}')).toEqual({ on: false })
  expect(readAway('{"on": false, "ligado": true}'), 'the English key wins').toEqual({ on: false })
})

test('turning off keeps the since of turning on and the until', () => {
  const now = Date.UTC(2026, 10, 14, 1, 15)
  const on = { on: true, since: '2026-11-13T21:15:00-03:00' }
  expect(JSON.parse(awayText(false, now, on))).toEqual({ on: false, since: '2026-11-13T21:15:00-03:00', until: '2026-11-13T22:15:00-03:00', by: 'prompt-bar' })
  expect(JSON.parse(awayText(false, now))).toEqual({ on: false, by: 'prompt-bar' })
  expect(JSON.parse(awayText(false, now, { on: false }))).toEqual({ on: false, by: 'prompt-bar' })
})

test('readRequest: types, session, text and the 30 min deadline', () => {
  const now = Date.UTC(2026, 10, 14, 0, 0)
  const createdAt = new Date(now - 60_000).toISOString()
  const ok = { type: 'reply', session: 'local_abc-123', text: 'yes', createdAt }
  expect(readRequest(JSON.stringify(ok), now)).toEqual({ request: ok })
  expect(readRequest(JSON.stringify({ type: 'open-session', session: 'local_a', createdAt, text: 'ignored' }), now)).toEqual({ request: { type: 'open-session', session: 'local_a', createdAt } })
  expect(readRequest(JSON.stringify({ ...ok, text: ' ' }), now)).toEqual({ reason: 'reply without text' })
  expect(readRequest(JSON.stringify({ ...ok, session: '../x' }), now)).toEqual({ reason: 'invalid session' })
  expect(readRequest(JSON.stringify({ ...ok, type: 'delete' }), now)).toEqual({ reason: 'unknown type: delete' })
  expect(readRequest(JSON.stringify({ ...ok, type: 'constructor' }), now)).toEqual({ reason: 'unknown type: constructor' })
  expect(readRequest(JSON.stringify({ ...ok, createdAt: new Date(now - 31 * 60_000).toISOString() }), now)).toEqual({ reason: 'expired (over 30 min)' })
  expect(readRequest('{', now)).toEqual({ reason: 'not JSON' })
})

test('readRequest: the legacy pedidos/ keys and values (tipo, sessao, texto, criadoEm, reserva) still read', () => {
  const now = Date.UTC(2026, 10, 14, 0, 0)
  const criadoEm = new Date(now - 60_000).toISOString()
  const legacy = { tipo: 'responder', sessao: 'local_abc-123', texto: 'sim', criadoEm, reserva: { sessao: 'local_orq-1', texto: 'for the orchestrator' } }
  expect(readRequest(JSON.stringify(legacy), now)).toEqual({
    request: { type: 'reply', session: 'local_abc-123', text: 'sim', createdAt: criadoEm, fallback: { session: 'local_orq-1', text: 'for the orchestrator' } },
  })
  expect(readRequest(JSON.stringify({ tipo: 'abrir-sessao', sessao: 'local_a', criadoEm }), now)).toEqual({ request: { type: 'open-session', session: 'local_a', createdAt: criadoEm } })
  expect(readRequest(JSON.stringify({ ...legacy, tipo: 'apagar' }), now)).toEqual({ reason: 'unknown type: apagar' })
})

test('readRequest: the fallback (orchestrator) only gets in well formed; a delivery that failed on an archived or deleted session tries the fallback', () => {
  const now = Date.UTC(2026, 10, 14, 0, 0)
  const createdAt = new Date(now - 60_000).toISOString()
  const ok = { type: 'reply', session: 'local_abc-123', text: 'yes', createdAt }
  const fallback = { session: 'local_orc-1', text: 'for the orchestrator' }
  expect(readRequest(JSON.stringify({ ...ok, fallback }), now)).toEqual({ request: { ...ok, fallback } })
  expect(readRequest(JSON.stringify({ ...ok, fallback: { ...fallback, session: '../x' } }), now)).toEqual({ request: ok })
  expect(readRequest(JSON.stringify({ ...ok, fallback: { ...fallback, session: ok.session } }), now)).toEqual({ request: ok })
  expect(sessionGone('Message not delivered: session local_x is archived; unarchive it first.')).toBe(true)
  expect(sessionGone('Message not delivered: session local_x not found.')).toBe(true)
  expect(sessionGone('no answer in 60 s')).toBe(false)
})

test('validIcon: accepts a short glyph and rejects empty, whitespace, long text and non-text', () => {
  expect(validIcon('◫')).toBe('◫')
  expect(validIcon(' ◉ ')).toBe('◉')
  expect(validIcon('')).toBeNull()
  expect(validIcon('a b')).toBeNull()
  expect(validIcon('icon')).toBeNull()
  expect(validIcon(3)).toBeNull()
  const { buttons } = readBarJson(JSON.stringify({ buttons: [{ id: 'a', label: 'A', icon: '◫', command: ['x'] }, { id: 'b', label: 'B', icon: 'long', command: ['x'] }] }), PLUGIN)
  expect(buttons.map(b => b.icon)).toEqual(['◫', undefined])
})

test('theme.json: light only with "light"; no file, unreadable or another value, dark', () => {
  expect(readTheme(null)).toBe('dark')
  expect(readTheme('{"theme":"light"}')).toBe('light')
  expect(readTheme('{"theme":"dark"}')).toBe('dark')
  expect(readTheme('{"theme":"blue"}')).toBe('dark')
  expect(readTheme('not json')).toBe('dark')
  expect(readTheme('null')).toBe('dark')
  expect(readTheme('{"tema":"claro"}'), 'the legacy tema.json').toBe('light')
  expect(readTheme('{"tema":"escuro"}')).toBe('dark')
  expect(oppositeTheme('light')).toBe('dark')
  expect(oppositeTheme('dark')).toBe('light')
  const text = themeText('light', Date.UTC(2026, 10, 14, 0, 15))
  expect(JSON.parse(text)).toEqual({ theme: 'light', at: '2026-11-13T21:15:00-03:00', by: 'prompt-bar' })
  expect(readTheme(text)).toBe('light')
})

test('app-theme.json: only `"on": false` turns it off; no file, unreadable or another value, on', () => {
  expect(readAppTheme(null)).toBe(true)
  expect(readAppTheme('{"on":false}')).toBe(false)
  expect(readAppTheme('{"on":true}')).toBe(true)
  expect(readAppTheme('{"on":"false"}')).toBe(true)
  expect(readAppTheme('junk')).toBe(true)
  expect(readAppTheme('null')).toBe(true)
  expect(readAppTheme('{"on":false,"at":"2026-11-13T21:15:00-03:00","by":"painel"}')).toBe(false)
  expect(readAppTheme('{"ligado":false}'), 'the legacy tema-do-app.json').toBe(false)
  expect(readAppTheme('{"ligado":true}')).toBe(true)
})

test('readEffects: the three levels; no file, unreadable or unknown value, some', () => {
  expect(readEffects('{"effects":"none"}')).toBe('none')
  expect(readEffects('{"effects":"full"}')).toBe('full')
  expect(readEffects('{"effects":"some"}')).toBe('some')
  expect(readEffects(null)).toBe('some')
  expect(readEffects('{')).toBe('some')
  expect(readEffects('{"effects":"everything"}')).toBe('some')
  expect(readEffects('null')).toBe('some')
})

test('readEffects: the legacy efeitos.json values map to the English levels', () => {
  expect(readEffects('{"efeitos":"nenhum"}')).toBe('none')
  expect(readEffects('{"efeitos":"poucos"}')).toBe('some')
  expect(readEffects('{"efeitos":"completo"}')).toBe('full')
  expect(readEffects('{"efeitos":"tudo"}')).toBe('some')
  expect(readEffects('{"efeitos":"constructor"}')).toBe('some')
})

test('readBarJson: watchers only, no buttons; the root is replaced, the invalid becomes an error and the valid goes on', () => {
  const text = JSON.stringify({
    watchers: [
      { id: 'answers', command: ['node', '${CLAUDE_PLUGIN_ROOT}/lib/cli.mjs', 'count'] },
      { id: 'no-command' },
      { id: 'answers', command: ['true'] },
      { id: 'a b', command: ['true'] },
    ],
  })
  const { buttons, watchers, errors } = readBarJson(text, PLUGIN)
  expect(buttons).toEqual([])
  expect(watchers).toHaveLength(1)
  expect(watchers[0]).toEqual({ key: `${PLUGIN.id}/answers`, plugin: PLUGIN.id, root: ROOT, command: ['node', `${ROOT}/lib/cli.mjs`, 'count'] })
  expect(errors).toHaveLength(3)
  expect(errors.every(e => e.startsWith(`${PLUGIN.id}: watcher `))).toBe(true)
  expect(readBarJson(JSON.stringify({ buttons: [{ id: 'a', label: 'A', command: ['x'] }] }), PLUGIN).watchers, 'bar.json without watchers').toEqual([])
})

const OVERRUN = 'prompt-bar: $.process.run(node) aborted: still running after 3000ms'

/** Runs the rounds through `watcherWarning` as `watch` does and returns the warnings that would reach the log. */
function roundWarnings(rounds: string[]): string[] {
  let state
  const warnings: string[] = []
  for (const error of rounds) {
    const r = watcherWarning(state, error)
    state = r.state
    if (r.warning !== null) warnings.push(r.warning)
  }
  return warnings
}

test('watcherWarning: a single overrun, as on app start-up, doesn\'t become a warning (ICH-F65)', () => {
  expect(roundWarnings([OVERRUN, '', OVERRUN, OVERRUN, '', ''])).toEqual([])
})

test('watcherWarning: a failure repeated for WATCHER_FAILURES_TO_WARN rounds in a row warns once', () => {
  const streak = Array.from({ length: WATCHER_FAILURES_TO_WARN + 2 }, () => OVERRUN)
  expect(roundWarnings(streak)).toEqual([`${OVERRUN} (${WATCHER_FAILURES_TO_WARN} rounds in a row)`])
  expect(roundWarnings([...streak, '', ...streak]), 'failed again after working: warns again').toHaveLength(2)
})

test('nextEffects: some → full → none → some', () => {
  expect(nextEffects('some')).toBe('full')
  expect(nextEffects('full')).toBe('none')
  expect(nextEffects('none')).toBe('some')
})

test('appThemeText and effectsText: the format the page wrote, read back by the contract', () => {
  const t = Date.UTC(2026, 10, 14, 0, 15)
  const a = appThemeText(false, t)
  expect(a.endsWith('}\n')).toBe(true)
  expect(JSON.parse(a)).toEqual({ on: false, at: '2026-11-13T21:15:00-03:00', by: 'prompt-bar' })
  expect(readAppTheme(a)).toBe(false)
  const e = effectsText('full', t)
  expect(e).toBe(`${JSON.stringify({ effects: 'full', at: '2026-11-13T21:15:00-03:00', by: 'prompt-bar' }, null, 2)}\n`)
  expect(readEffects(e)).toBe('full')
})

test('newestAway: the newest by until/since (or ate/desde), else by mtime; a tie keeps the first', () => {
  const bar = { text: '{"on": false, "since": "2026-11-13T19:00:00-03:00", "until": "2026-11-13T20:00:00-03:00"}', mtimeMs: 0 }
  const old = { text: '{"ligado": true, "desde": "2026-11-13T21:00:00-03:00"}', mtimeMs: 0 }
  expect(newestAway([bar, old])).toBe(old.text)
  expect(newestAway([old, bar])).toBe(old.text)
  const noTime = { text: '{"on": false}', mtimeMs: Date.parse('2026-11-13T22:00:00-03:00') }
  expect(newestAway([noTime, old])).toBe(noTime.text)
  expect(newestAway([{ text: 'x', mtimeMs: 5 }, { text: 'y', mtimeMs: 5 }])).toBe('x')
  expect(newestAway([])).toBeNull()
})
