import { expect, test } from 'claude-code/testing'
import { DAY_COLORS, NIGHT_COLORS } from '../hooks/palette'

const light = (DAY_COLORS.theme as unknown as { inputs: { light: Record<string, string> } }).inputs.light

test("the day accent is the pages' baby blue, with navy text on top (ICH-F35)", () => {
  expect(light['role-accent-fill']).toBe('#b8dcf7')
  expect(light['role-accent-fill-hover']).toBe('#a6d2f4')
  expect(light['role-accent-on']).toBe('#1f3a5f')
})

test('both palettes paint on desktop (no problem the app refuses)', () => {
  for (const p of [DAY_COLORS, NIGHT_COLORS]) expect(p.problems.filter((l) => /won't paint/.test(l))).toEqual([])
})
