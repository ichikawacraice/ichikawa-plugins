import { expect, test } from 'claude-code/testing'

import { SCENE_MAX, TWINKLE_CYCLE, SUN_BUTTONS_GAP, SVG_HEIGHT, THEMES, lineStars, sceneWidth, starLine, cloudLine, skyLine, themeMode, wantsLessMotion, sceneSvg } from '../hooks/sky'
import { daySvg } from '../hooks/day-background'
import { nightSvg } from '../hooks/night-background'

test('terminal stars: the line has the requested width, the same sky on every draw and only stars where there are any', () => {
  const line = starLine(80, 0)
  expect([...line]).toHaveLength(80)
  expect(starLine(80, 0)).toBe(line)
  expect(line.replace(/[ ·✦⋆]/g, '')).toBe('')
  expect(lineStars(80).length).toBeGreaterThan(5)
  expect(starLine(0, 0)).toBe('')
})

test('terminal stars: they twinkle by frame and, when still, stay lit and the same', () => {
  const frames = Array.from({ length: TWINKLE_CYCLE }, (_, f) => starLine(120, f))
  expect(new Set(frames).size).toBeGreaterThan(1)
  expect(starLine(120, TWINKLE_CYCLE)).toBe(frames[0])
  const still = starLine(120, null)
  expect(still).toBe(starLine(120, null))
  expect(still).not.toMatch(/⋆/)
})

test("night scene: starts on the panel's background, crescent moon, twinkle in 1 s steps, and still", () => {
  const svg = sceneSvg('night', 960, false)
  expect(svg.startsWith('<svg')).toBe(true)
  expect(svg).toContain(`fill="${THEMES.night.background}"`)
  expect(svg).toMatch(/mask id="crescent"/)
  expect(svg).toMatch(new RegExp(`animation:twinkle ${TWINKLE_CYCLE}s steps\\(${TWINKLE_CYCLE}`))
  expect(svg).toMatch(/prefers-reduced-motion:reduce/)
  expect(svg).not.toMatch(/<script|on[a-z]+=/i)
  expect(sceneSvg('night', 960, false)).toBe(svg)
  const still = sceneSvg('night', 960, true)
  expect(still).not.toMatch(/animation/)
  expect(still).toMatch(/<circle/)
})

test("day scene: the bar's flat blue, still clouds behind the sun, no animation", () => {
  const svg = sceneSvg('day', 960, false)
  expect(svg).toContain(`fill="${THEMES.day.background}"`)
  expect(svg).toMatch(/radialGradient id="sun"/)
  expect(svg.indexOf('class="clouds"')).toBeLessThan(svg.indexOf('fill="url(#sun)"'))
  expect(svg).not.toMatch(/animation|<style/)
  expect(svg).not.toMatch(/<script|on[a-z]+=/i)
  expect(sceneSvg('day', 960, true)).not.toMatch(/animation/)
  expect(sceneSvg('day', 50, false)).toMatch(/width="200"/)
})

test('mode: only the theme choice decides — light is day, dark is night', () => {
  expect(themeMode('light')).toBe('day')
  expect(themeMode('dark')).toBe('night')
})

test('day terminal: clouds and the sun near the end, right width and no twinkle', () => {
  const line = cloudLine(80)
  expect([...line]).toHaveLength(80)
  expect(line.replace(/[ ☁☀]/g, '')).toBe('')
  expect([...line][77]).toBe('☀')
  expect(skyLine('day', 80, 0)).toBe(skyLine('day', 80, 1))
  expect(skyLine('night', 80, 0)).toBe(starLine(80, 0))
  expect(cloudLine(0)).toBe('')
})

test('less motion: the variable turns it on (0/false/no turn it off), and macOS with 1', () => {
  expect(wantsLessMotion(undefined, null)).toBe(false)
  expect(wantsLessMotion('1', null)).toBe(true)
  expect(wantsLessMotion('yes', '0')).toBe(true)
  expect(wantsLessMotion('0', null)).toBe(false)
  expect(wantsLessMotion('no', null)).toBe(false)
  expect(wantsLessMotion('não', null), 'the legacy off value').toBe(false)
  expect(wantsLessMotion('false', '1\n')).toBe(true)
  expect(wantsLessMotion(undefined, '1\n')).toBe(true)
  expect(wantsLessMotion(undefined, '0\n')).toBe(false)
})

test("day scene: the sun at the right end, before the buttons, and the scene the bar's height", () => {
  const svg = sceneSvg('day', 300, true)
  expect(svg).toContain(`height="${SVG_HEIGHT}"`)
  expect(svg).toContain(`<circle cx="${300 - SUN_BUTTONS_GAP - 6}" cy="${SVG_HEIGHT / 2}" r="6" fill="url(#sun)"/>`)
})

test("scene width: what is left between the clock and the buttons, capped, and nothing when it doesn't fit", () => {
  const labels = ['◑ Turn sky on', '✺ Effects: some', '◌ Go away']
  expect(sceneWidth(200, '⧗ 59:00', labels)).toBe(SCENE_MAX)
  const middle = sceneWidth(95, '⧗ 59:00', labels)
  expect(middle !== null && middle < SCENE_MAX && middle >= 140).toBe(true)
  expect(sceneWidth(50, '⧗ 59:00', labels)).toBe(null)
})

test('night effect levels: full animates everything; some only the stars blinking in steps; none stops everything', () => {
  const full = nightSvg('full', () => 0.5)
  const some = nightSvg('some', () => 0.5)
  const none = nightSvg('none', () => 0.5)
  expect(full).toContain('class="sh"')
  expect(full).not.toContain('.tw,.halo,.sp{animation:none')
  expect(some).not.toContain('class="sh"')
  expect(some).toContain('.tw,.halo,.sp{animation:none!important}')
  expect(some).not.toContain('}.b{animation:none')
  expect(none).toContain('}.b{animation:none!important}')
  expect(none).not.toContain('class="sh"')
})

test('day effect levels: some puts the clouds in small steps and stops halo and glints; none stops the clouds', () => {
  expect(daySvg('full')).not.toContain('steps(')
  expect(daySvg('some')).toMatch(/class="dr"[^>]*animation-timing-function:steps\(\d+\)/)
  expect(daySvg('some')).toContain('.halo,.gl{animation-play-state:paused}')
  expect(daySvg('some')).not.toContain('}.dr{animation-play-state:paused}')
  expect(daySvg('none')).toContain('}.dr{animation-play-state:paused}')
})
