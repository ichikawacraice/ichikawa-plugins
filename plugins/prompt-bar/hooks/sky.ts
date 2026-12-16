// The bar's sky, pure and tested directly. Two themes, by the person's choice (the theme button, saved in `theme.json`):
// night for dark (the panel's palette, #030014, stars and the moon) and day for light (blue sky, sun and clouds). Positions come from a fixed seed: the bar doesn't
// "jump" on every draw.
//
// The app doesn't paint `Svg` inside a `position="absolute"` box (measured in ICH-F22): the desktop gets the sky's flat
// color behind the buttons and the scene in an in-flow `Svg`, in the space left on the right.

export type Mode = 'night' | 'day'

export type Theme = {
  /** Bar background, behind the buttons. */
  background: string
  /** Cache clock and terminal labels. */
  text: string
  /** Clock at 20 min. */
  warn: string
  /** Terminal stars or clouds. */
  terminalDetail: string
}

export const THEMES: Record<Mode, Theme> = {
  night: { background: '#030014', text: '#d9d0ff', warn: '#f5b84a', terminalDetail: '#5b3fd6' },
  // Day: the ICH-F21 palette (sky #74b6ef → #9ccdf4 → #d6ebfb, text #0b1f3a, warning in dark amber #744700, AA on the sky).
  day: { background: '#74b6ef', text: '#0b1f3a', warn: '#744700', terminalDetail: '#e3f1fd' },
}

/** The sky for each `theme.json` choice: light is day; dark (the default) is night. */
export const themeMode = (choice: 'light' | 'dark'): Mode => (choice === 'light' ? 'day' : 'night')

/** Each button's icon: a glyph before the label (the app draws the native button, text only). */
export const ICONS = {
  /** The theme button shows where it goes: the sun leads to light, the moon to dark. */
  toLight: '☀',
  toDark: '☾',
  awayOn: '↩',
  awayOff: '◌',
  /** The app-sky button shows the action: turn off what is on, turn on what is off. */
  skyOn: '◐',
  skyOff: '◑',
  effects: '✺',
  saving: '⋯',
  default: '✦',
} as const

/** One star every so many columns, in the terminal. */
const COLUMNS_PER_STAR = 7
/** One cloud every so many columns, in the day terminal. */
const COLUMNS_PER_CLOUD = 23
/** One in every so many stars twinkles. */
const TWINKLE_EVERY = 3
/** Frames of the twinkle cycle: one per second, the star lights up in one of them. */
export const TWINKLE_CYCLE = 4

/** Deterministic generator (mulberry32): the same seed draws the same sky. */
export function seededRandom(seed: number): () => number {
  let a = seed >>> 0

  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)

    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296
  }
}

const SEED = 1503

export type TextStar = { column: number; twinkles: boolean; offset: number }

/** Where the stars go on a line of `columns` cells: one per band, at a random position within it. */
export function lineStars(columns: number): TextStar[] {
  const random = seededRandom(SEED)
  const stars: TextStar[] = []
  for (let start = 0, i = 0; start < columns; start += COLUMNS_PER_STAR, i++) {
    const column = start + Math.floor(random() * COLUMNS_PER_STAR)
    if (column >= columns) break
    stars.push({ column, twinkles: i % TWINKLE_EVERY === 1, offset: Math.floor(random() * TWINKLE_CYCLE) })
  }

  return stars
}

/**
 * The terminal's star line at frame `frame`. Still (`frame` `null`), every twinkling star stays lit
 * and nothing changes between draws.
 */
export function starLine(columns: number, frame: number | null): string {
  const cells = Array.from({ length: Math.max(0, columns) }, () => ' ')
  for (const e of lineStars(columns)) {
    if (!e.twinkles) cells[e.column] = '·'
    else cells[e.column] = frame === null || (frame + e.offset) % TWINKLE_CYCLE === 0 ? '✦' : '⋆'
  }

  return cells.join('')
}

/** The day terminal's line: spaced clouds and the sun near the right end. Still: the day doesn't twinkle. */
export function cloudLine(columns: number): string {
  const cells = Array.from({ length: Math.max(0, columns) }, () => ' ')
  const random = seededRandom(SEED)
  for (let start = 0; start < columns; start += COLUMNS_PER_CLOUD) {
    const column = start + Math.floor(random() * COLUMNS_PER_CLOUD)
    if (column < columns) cells[column] = '☁'
  }
  if (columns >= 4) cells[columns - 3] = '☀'

  return cells.join('')
}

/** The terminal's sky line for the mode. */
export const skyLine = (mode: Mode, columns: number, frame: number | null): string =>
  mode === 'night' ? starLine(columns, frame) : cloudLine(columns)

// ---- desktop: the SVG scene ----

/** Scene height, in CSS pixels: that of an app button, so the bar stays thin. */
export const SVG_HEIGHT = 26
/** Free sky between the edge of the sun (or moon) and the right end of the scene, next to the buttons, in pixels. */
export const SUN_BUTTONS_GAP = 14
/** Radius of the glow around the sun and moon: fades before the scene's edge, so no cut shows. */
const GLOW_RADIUS = 18
const SUN_RADIUS = 6
/** Minimum and maximum scene width; below the minimum the bar has no scene. */
export const SCENE_MIN = 140
export const SCENE_MAX = 480
/** Each native button's slack beyond the text (padding and border), in pixels. */
const PX_BUTTON_SLACK = 28
const PX_GAP = 8
/** Pixels per column of the app's code font: only to size the scene by the bar's width. */
export const PX_PER_COLUMN = 8

const STAR_COLORS = ['#ffffff', '#d9d0ff', '#c8a8ff', '#9fb4ff']
const PX_PER_STAR = 14

const d1 = (n: number) => (Math.round(n * 10) / 10).toString()

const NIGHT_STYLE =
  `@keyframes twinkle{0%{opacity:1}25%{opacity:.35}50%{opacity:.85}75%{opacity:.2}100%{opacity:1}}` +
  `.c{animation:twinkle ${TWINKLE_CYCLE}s steps(${TWINKLE_CYCLE},jump-none) infinite}` +
  Array.from({ length: TWINKLE_CYCLE - 1 }, (_, k) => `.c${k + 1}{animation-delay:-${k + 1}s}`).join('') +
  `@media (prefers-reduced-motion:reduce){.c{animation:none}}`

/** Night: the background darkens to the right, stars and the crescent moon at the right end, where the sun goes by day. */
function nightScene(l: number, still: boolean): string {
  const a = SVG_HEIGHT
  const random = seededRandom(SEED)
  const stars: string[] = []
  for (let i = 0; i < Math.round(l / PX_PER_STAR); i++) {
    const x = d1(random() * l)
    const y = d1(2 + random() * (a - 4))
    const r = (0.45 + random() * 0.8).toFixed(2)
    const color = STAR_COLORS[Math.floor(random() * STAR_COLORS.length)]
    const frame = Math.floor(random() * TWINKLE_CYCLE)
    const cls = i % TWINKLE_EVERY === 1 ? ` class="c${frame ? ` c${frame}` : ''}"` : ''
    stars.push(`<circle cx="${x}" cy="${y}" r="${r}" fill="${color}"${cls}/>`)
  }
  // The moon in the sun's place: a crescent with a soft glow, next to the first button.
  const mx = l - SUN_BUTTONS_GAP - SUN_RADIUS
  const my = Math.round(a / 2)

  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${l}" height="${a}" viewBox="0 0 ${l} ${a}">` +
    (still ? '' : `<style>${NIGHT_STYLE}</style>`) +
    `<defs><radialGradient id="moonlight" cx="${mx}" cy="${my}" r="${GLOW_RADIUS}" gradientUnits="userSpaceOnUse">` +
    `<stop offset="0" stop-color="#e1d6ff" stop-opacity=".55"/><stop offset=".5" stop-color="#a78bfa" stop-opacity=".2"/>` +
    `<stop offset="1" stop-color="#8f7cff" stop-opacity="0"/></radialGradient>` +
    `<radialGradient id="moon" cx="35%" cy="35%" r="75%"><stop offset="0" stop-color="#ffffff"/>` +
    `<stop offset=".7" stop-color="#e9e3ff"/><stop offset="1" stop-color="#c8b8ff"/></radialGradient>` +
    `<mask id="crescent"><rect width="${l}" height="${a}" fill="#fff"/>` +
    `<circle cx="${mx + 3}" cy="${my - 2}" r="${SUN_RADIUS}" fill="#000"/></mask></defs>` +
    `<rect width="${l}" height="${a}" fill="${THEMES.night.background}"/>` +
    stars.join('') +
    `<circle cx="${mx}" cy="${my}" r="${GLOW_RADIUS}" fill="url(#moonlight)"/>` +
    `<circle cx="${mx}" cy="${my}" r="${SUN_RADIUS}" fill="url(#moon)" mask="url(#crescent)"/>` +
    `</svg>`
  )
}

function cloud(x: number, y: number, scale: number, opacity: number): string {
  return (
    `<g transform="translate(${d1(x)} ${d1(y)}) scale(${scale})" opacity="${opacity}">` +
    `<ellipse cx="0" cy="6" rx="34" ry="5" fill="#b4cdeb" opacity=".22"/><g fill="url(#cloud)">` +
    `<circle cx="-18" cy="0" r="9"/><circle cx="-4" cy="-6" r="13"/><circle cx="13" cy="-2" r="10"/>` +
    `<circle cx="25" cy="2" r="7"/><rect x="-27" y="0" width="58" height="8" rx="4"/></g></g>`
  )
}

/** Day: the bar's flat blue, still clouds in the background and the sun with glow and rays at the right end, next to the buttons. */
function dayScene(l: number): string {
  const a = SVG_HEIGHT
  const sx = l - SUN_BUTTONS_GAP - SUN_RADIUS
  const sy = Math.round(a / 2)
  const rays = Array.from({ length: 12 }, (_, k) => {
    const ang = (k * Math.PI) / 6
    const p = (d: number) => `${d1(sx + Math.cos(ang + d) * 11)} ${d1(sy + Math.sin(ang + d) * 11)}`

    return `<path d="M${sx} ${sy} L${p(-0.16)} L${p(0.16)}Z"/>`
  }).join('')
  // Clouds in the background, spread across the whole scene and behind the sun; fainter the farther from it.
  const clouds = [
    cloud(l - 34, 18, 0.32, 0.9),
    cloud(l - 95, 15, 0.4, 0.85),
    cloud(l - 165, 18, 0.32, 0.7),
    cloud(l - 235, 13, 0.36, 0.6),
    cloud(l - 315, 17, 0.3, 0.5),
    cloud(l - 390, 14, 0.28, 0.4),
  ].join('')

  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${l}" height="${a}" viewBox="0 0 ${l} ${a}">` +
    `<defs><radialGradient id="glow" cx="${sx}" cy="${sy}" r="${GLOW_RADIUS}" gradientUnits="userSpaceOnUse">` +
    `<stop offset="0" stop-color="#fff6d6" stop-opacity=".95"/><stop offset=".45" stop-color="#ffe7a0" stop-opacity=".45"/>` +
    `<stop offset="1" stop-color="#ffe7a0" stop-opacity="0"/></radialGradient>` +
    `<radialGradient id="sun" cx="35%" cy="35%" r="70%"><stop offset="0" stop-color="#fff3c8"/>` +
    `<stop offset=".6" stop-color="#ffe08a"/><stop offset="1" stop-color="#ffb83f"/></radialGradient>` +
    `<linearGradient id="cloud" x1="0" y1="-20" x2="0" y2="10" gradientUnits="userSpaceOnUse">` +
    `<stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#e3f1fd"/></linearGradient></defs>` +
    `<rect width="${l}" height="${a}" fill="${THEMES.day.background}"/>` +
    `<g class="clouds">${clouds}</g>` +
    `<circle cx="${sx}" cy="${sy}" r="${GLOW_RADIUS}" fill="url(#glow)"/>` +
    `<g fill="#fff4c4" opacity=".7">${rays}</g><circle cx="${sx}" cy="${sy}" r="${SUN_RADIUS}" fill="url(#sun)"/></svg>`
  )
}

/**
 * How many pixels are left for the scene between the cache clock and the buttons: the strip's width minus the text and
 * the buttons estimated by the font. `null` when a decent scene doesn't fit (the bar keeps the flat background).
 */
export function sceneWidth(columns: number, text: string, labels: string[]): number | null {
  const used =
    PX_PER_COLUMN * (2 + [...text].length) +
    labels.reduce((t, r) => t + [...r].length * PX_PER_COLUMN + PX_BUTTON_SLACK, 0) +
    PX_GAP * (labels.length + 1)
  const left = columns * PX_PER_COLUMN - used

  return left < SCENE_MIN ? null : Math.min(SCENE_MAX, left)
}

/**
 * The desktop scene for the mode, `width` pixels wide: it sits between the clock and the buttons, with the sun (or the moon) at the
 * right end, next to the buttons; the background is the bar's flat color, to join without an edge. The animation is the SVG's own CSS (only the stars, in 1 s steps; the day is still); `prefers-reduced-motion` stops it in the app, and `still` removes it from the drawing.
 */
export function sceneSvg(mode: Mode, width: number, still: boolean): string {
  const l = Math.max(200, Math.round(width))

  return mode === 'night' ? nightScene(l, still) : dayScene(l)
}

/** Asks for less motion: `PROMPT_BAR_NO_ANIMATION` set, or macOS "Reduce motion" (`defaults` prints 1). */
export function wantsLessMotion(variable: string | undefined, defaultsOutput: string | null): boolean {
  // shortcut: legacy Portuguese name, remove in Task 8 (orchestration PR) — "nao"/"não" were the off values of BARRA_SEM_ANIMACAO.
  if (variable && !['0', 'false', 'no', 'nao', 'não'].includes(variable.trim().toLowerCase())) return true

  return defaultsOutput?.trim() === '1'
}
