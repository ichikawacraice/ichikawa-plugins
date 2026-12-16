import { expect, test } from 'claude-code/testing'

import { stillFresh, soughtIds, toolJson, mergeSessions, readSessions, fileText } from '../hooks/sessions'

const NOW = Date.UTC(2026, 10, 13, 15, 0)
const at = (msAgo: number) => JSON.stringify({ readAt: new Date(NOW - msAgo).toISOString() })

test("readSessions: doesn't trust the answer; accepts a single object (get_session) and a list; drops fields the page doesn't use", () => {
  expect(readSessions(null)).toEqual([])
  expect(readSessions([{ title: 'no id' }, 3, { sessionId: 'local_a', isRunning: 'yes', prNumber: '2', group: 'g' }])).toEqual([
    { sessionId: 'local_a', title: undefined, cwd: undefined, originCwd: undefined, isArchived: false, isRunning: false, prNumber: undefined, prState: undefined, lastActivityAt: undefined, link: undefined },
  ])
  expect(readSessions({ sessionId: 'local_me' })[0]?.sessionId).toBe('local_me')
  expect(toolJson({ text: 'not json' })).toBe(null)
})

test('soughtIds: app ids only, no repeats, up to 20; missing or unreadable is none (ICH-F52)', () => {
  const id = (n: number) => `local_${String(n).padStart(8, '0')}-0000-4000-8000-000000000000`
  expect(soughtIds(null)).toEqual([])
  expect(soughtIds('{')).toEqual([])
  expect(soughtIds('{"sessions": "local_x"}')).toEqual([])
  expect(soughtIds(JSON.stringify({ sessions: [id(1), id(1), 'local_short', 'b82d761a-df18-4096-9c8a-362d942e037a', 7] }))).toEqual([id(1)])
  expect(soughtIds(JSON.stringify({ sessions: Array.from({ length: 25 }, (_, n) => id(n)) }))).toHaveLength(20)
  expect(soughtIds(JSON.stringify({ sessoes: [id(2)] })), 'the legacy sessoes-procuradas.json key').toEqual([id(2)])
})

test('stillFresh: under 50 s is fresh; missing, unreadable, old or from the future is not', () => {
  expect(stillFresh(at(20_000), NOW)).toBe(true)
  expect(stillFresh(at(50_000), NOW)).toBe(false)
  expect(stillFresh(at(-5_000), NOW)).toBe(false)
  expect(stillFresh(null, NOW)).toBe(false)
  expect(stillFresh('{', NOW)).toBe(false)
  expect(stillFresh('{}', NOW)).toBe(false)
})

test('mergeSessions and fileText: own session first, no repeats; readAt in ISO and who wrote it', () => {
  const merged = mergeSessions([{ sessionId: 'me' }], [{ sessionId: 'a' }, { sessionId: 'me', title: 'repeated' }])
  expect(merged.map(s => s.sessionId)).toEqual(['me', 'a'])
  expect(JSON.parse(fileText(merged, NOW, 'me'))).toEqual({ readAt: new Date(NOW).toISOString(), by: 'me', sessions: merged })
})
