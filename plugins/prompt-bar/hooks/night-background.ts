// The app's background scene at night: the same sky as the kit's former page (the old orquestracao/lib/publico/ceu.js and planeta.js), ported from canvas to SVG.
// A diagonal Milky Way, nebulae, two spiral galaxies, constellations and twinkling stars, shooting stars now and then
// and the planet rising at the bottom, with the breathing halo and the sparks rising from its limb. CSS only: the scene runs no script.

/** Drawing size. The root uses `xMidYMax slice`: a wide window crops the top, and the planet always stays at the bottom. */
const L = 1600
const A = 1000

const DUST_ATTEMPTS = 2400
const TWINKLERS = 45
const CONSTELLATIONS = 4
const SPARKS = 28

// Planet (the same numbers as planeta.js, on a 1600 × 1000 canvas).
const PLANET_HEIGHT = 210
const RADIUS = 1280
const HALO = 70
const ATMOSPHERE = 60
const CX = L / 2
const TOP = A - PLANET_HEIGHT
const CY = TOP + RADIUS

/** Shooting stars: each has its own cycle (random between 30 and 80 s) and walks through random points of the sky, so they fall from places and at intervals that don't repeat. Average: one every ~9 s. */
const SHOOTERS = 6
const POINTS_PER_SHOOTER = 7
const CYCLE_MIN = 30
const CYCLE_RANGE = 50
/** How long the fall lasts, in seconds. */
const FALL = 1.1

/** Stars that blink like the bar's: in 1 s steps on a 4 s cycle, one in every 3. */
const BLINKERS = 160
const BLINK_CYCLE = 4
const BLINK_EVERY = 3
const BLINK_COLORS = ['#ffffff', '#d9d0ff', '#c8a8ff', '#9fb4ff']

/** Deterministic generator (the same as ceu.js): the sky is the same on every load. */
export function seededRng(seed: number): () => number {
  let s = seed >>> 0
  return () => {
    s = (s + 0x6d2b79f5) >>> 0
    let t = s
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

import type { Effects } from './logic'

const n1 = (n: number) => (Math.round(n * 10) / 10).toString()
const n2 = (n: number) => (Math.round(n * 100) / 100).toString()

/** Closeness (0 to 1) of the point to the Milky Way band, which crosses from bottom left to top right. */
function nearBand(x: number, y: number): number {
  const d = Math.abs((x / L) * 0.9 + y / A - 1.05) / 1.35
  return Math.max(0, 1 - d * 3.2)
}

const STYLE =
  '@keyframes tw{0%,100%{opacity:.25}50%{opacity:.85}}' +
  '.tw{animation:tw ease-in-out infinite}' +
  '@keyframes halo{0%,100%{opacity:.4}50%{opacity:1}}' +
  '.halo{animation:halo 14s ease-in-out infinite}' +
  '@keyframes rise{0%{transform:translate(0,0);opacity:0}50%{opacity:.9}100%{transform:translate(0,var(--d));opacity:0}}' +
  '.sp{opacity:0;animation:rise linear infinite}' +
  '.sh{opacity:0}' +
  '@keyframes blink{0%{opacity:1}25%{opacity:.35}50%{opacity:.85}75%{opacity:.2}100%{opacity:1}}' +
  `.b{animation:blink ${BLINK_CYCLE}s steps(${BLINK_CYCLE},jump-none) infinite}` +
  Array.from({ length: BLINK_CYCLE - 1 }, (_, k) => `.b${k + 1}{animation-delay:-${k + 1}s}`).join('') +
  '@media (prefers-reduced-motion:reduce){.tw,.halo,.sp,.sh,.route,.b{animation:none!important}.sp{opacity:.6}}'

/** What each level turns off. Some keeps only what changes in steps (the blinking stars): the rest redrew the screen every frame. */
const STILL = '.tw,.halo,.sp{animation:none!important}.halo{opacity:.7}.sp{opacity:.6}'
const LEVEL_STYLE: Record<Effects, string> = {
  full: '',
  some: STILL,
  none: `${STILL}.b{animation:none!important}`,
}

function defs(): string {
  return (
    '<defs>' +
    '<linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#01000b"/><stop offset=".55" stop-color="#020110"/><stop offset="1" stop-color="#050218"/></linearGradient>' +
    '<radialGradient id="neb1"><stop offset="0" stop-color="#4c3cdc" stop-opacity=".045"/><stop offset="1" stop-color="#4c3cdc" stop-opacity="0"/></radialGradient>' +
    '<radialGradient id="neb2"><stop offset="0" stop-color="#8b46ff" stop-opacity=".055"/><stop offset="1" stop-color="#8b46ff" stop-opacity="0"/></radialGradient>' +
    '<radialGradient id="neb3"><stop offset="0" stop-color="#6e46e6" stop-opacity=".025"/><stop offset="1" stop-color="#6e46e6" stop-opacity="0"/></radialGradient>' +
    `<linearGradient id="band" gradientUnits="userSpaceOnUse" x1="0" y1="${A}" x2="${L}" y2="0"><stop offset=".3" stop-color="#788cff" stop-opacity="0"/><stop offset=".52" stop-color="#967dff" stop-opacity=".09"/><stop offset=".75" stop-color="#788cff" stop-opacity="0"/></linearGradient>` +
    '<radialGradient id="glow"><stop offset="0" stop-color="#ebeeff"/><stop offset=".25" stop-color="#aaa0ff" stop-opacity=".35"/><stop offset="1" stop-color="#786eff" stop-opacity="0"/></radialGradient>' +
    '<radialGradient id="core"><stop offset="0" stop-color="#fff6ea" stop-opacity=".95"/><stop offset=".12" stop-color="#e6d2ff" stop-opacity=".55"/><stop offset=".45" stop-color="#8f7cff" stop-opacity=".14"/><stop offset="1" stop-color="#5b3fd6" stop-opacity="0"/></radialGradient>' +
    '<filter id="haze" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="2.2"/></filter>' +
    '<linearGradient id="trail" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="160" y2="0"><stop offset="0" stop-color="#ffffff"/><stop offset=".25" stop-color="#d9d0ff" stop-opacity=".6"/><stop offset="1" stop-color="#9fb4ff" stop-opacity="0"/></linearGradient>' +
    // Planet
    `<radialGradient id="aura" gradientUnits="userSpaceOnUse" cx="${CX}" cy="${CY}" r="${RADIUS + HALO * 2.2}" fr="${RADIUS * 0.97}"><stop offset="0" stop-color="#a83cdc" stop-opacity=".24"/><stop offset=".18" stop-color="#8b46f0" stop-opacity=".16"/><stop offset=".5" stop-color="#5b3fd6" stop-opacity=".08"/><stop offset="1" stop-color="#5b3fd6" stop-opacity="0"/></radialGradient>` +
    `<radialGradient id="halo" gradientUnits="userSpaceOnUse" cx="${CX}" cy="${CY}" r="${RADIUS + HALO}" fr="${RADIUS * 0.995}"><stop offset="0" stop-color="#e1b4ff" stop-opacity=".55"/><stop offset=".12" stop-color="#a855f7" stop-opacity=".32"/><stop offset=".45" stop-color="#8f7cff" stop-opacity=".1"/><stop offset="1" stop-color="#8f7cff" stop-opacity="0"/></radialGradient>` +
    `<linearGradient id="body" gradientUnits="userSpaceOnUse" x1="0" y1="${TOP}" x2="0" y2="${A}"><stop offset="0" stop-color="#120a26"/><stop offset=".35" stop-color="#090718"/><stop offset="1" stop-color="#05050f"/></linearGradient>` +
    `<radialGradient id="atmosphere" gradientUnits="userSpaceOnUse" cx="${CX}" cy="${CY}" r="${RADIUS}" fr="${RADIUS - ATMOSPHERE}"><stop offset="0" stop-color="#5b3fd6" stop-opacity="0"/><stop offset=".5" stop-color="#6e3cdc" stop-opacity=".1"/><stop offset=".82" stop-color="#9346e6" stop-opacity=".3"/><stop offset=".96" stop-color="#c882fa" stop-opacity=".62"/><stop offset="1" stop-color="#f5e1ff" stop-opacity=".9"/></radialGradient>` +
    `<linearGradient id="shadow" gradientUnits="userSpaceOnUse" x1="0" y1="${TOP}" x2="0" y2="${A}"><stop offset="0" stop-color="#05050f" stop-opacity="0"/><stop offset=".45" stop-color="#05050f" stop-opacity=".35"/><stop offset="1" stop-color="#05050f" stop-opacity=".85"/></linearGradient>` +
    '</defs>'
  )
}

function fixedSky(): string {
  const m = Math.max(L, A)
  let s =
    `<rect width="${L}" height="${A}" fill="url(#bg)"/>` +
    `<circle cx="${L * 0.15}" cy="${A * 0.85}" r="${m * 0.55}" fill="url(#neb1)"/>` +
    `<circle cx="${L * 0.85}" cy="${A * 0.12}" r="${m * 0.5}" fill="url(#neb2)"/>` +
    `<circle cx="${L * 0.5}" cy="${A * 0.5}" r="${m * 0.35}" fill="url(#neb3)"/>`

  // The dust of the galaxy's arm: tiny stars, denser near the band. Two colors, one <g> per color.
  const r = seededRng(7)
  const groups: [string[], string[]] = [[], []]
  for (let i = 0; i < DUST_ATTEMPTS; i++) {
    const x = r() * L
    const y = r() * A
    const near = nearBand(x, y)
    if (r() > 0.18 + near * 0.82) continue
    const a = Math.min(1, 0.35 + r() * 0.6 * (0.4 + near))
    const radius = r() < 0.05 ? 1.1 : 0.65
    groups[r() < 0.5 ? 0 : 1].push(`<circle cx="${n1(x)}" cy="${n1(y)}" r="${radius}" opacity="${n2(a)}"/>`)
  }
  s += `<g fill="#c8d2ff">${groups[0].join('')}</g><g fill="#dcc8ff">${groups[1].join('')}</g>`
  s += `<rect width="${L}" height="${A}" fill="url(#band)"/>`

  return s + galaxy(1270, 230, 1, -28, 11) + galaxy(300, 360, 0.6, 34, 23)
}

/** A distant spiral galaxy: a bright core and two hazy arms, seen at an angle (flattened on the y axis). */
function galaxy(x: number, y: number, scale: number, turn: number, seed: number): string {
  const r = seededRng(seed)
  const arms: string[] = []
  for (let b = 0; b < 2; b++) {
    const pts: string[] = []
    for (let k = 0; k <= 24; k++) {
      const t = k / 24
      const ang = b * Math.PI + t * Math.PI * 1.6
      const radius = 6 + t * 58
      pts.push(`${n1(Math.cos(ang) * radius)} ${n1(Math.sin(ang) * radius)}`)
    }
    arms.push(`<path d="M${pts.join(' L')}" fill="none" stroke="#b9a8ff" stroke-width="${n1(9 - b)}" stroke-linecap="round" opacity=".22" filter="url(#haze)"/>`)
  }
  const points = Array.from({ length: 26 }, () => {
    const ang = r() * Math.PI * 2
    const d = 8 + r() * 58

    return `<circle cx="${n1(Math.cos(ang) * d)}" cy="${n1(Math.sin(ang) * d)}" r=".7" fill="#e8e0ff" opacity="${n2(0.3 + r() * 0.5)}"/>`
  }).join('')

  return (
    `<g transform="translate(${x} ${y}) rotate(${turn}) scale(${scale} ${n2(scale * 0.42)})">` +
    `<circle r="80" fill="url(#core)" opacity=".55"/>${arms.join('')}${points}<circle r="22" fill="url(#core)"/></g>`
  )
}

/** A glowing star that twinkles: its own cycle and phase, as in ceu.js (rate from 0.4 to 1.3 rad/s). */
function twinkler(x: number, y: number, radius: number, rate: number, phase: number): string {
  const cycle = (Math.PI * 2) / rate
  const delay = (phase / (Math.PI * 2)) * cycle

  return `<circle class="tw" cx="${n1(x)}" cy="${n1(y)}" r="${n1(radius * 4)}" fill="url(#glow)" style="animation-duration:${n1(cycle)}s;animation-delay:-${n1(delay)}s"/>`
}

function liveStars(): string {
  const r = seededRng(42)
  let s = ''
  for (let c = 0; c < CONSTELLATIONS; c++) {
    let x = (0.12 + r() * 0.76) * L
    let y = ((c + 0.5) / CONSTELLATIONS) * TOP * 0.95 + (r() - 0.5) * A * 0.1
    const pts: Array<[number, number, number]> = []
    const n = 4 + Math.floor(r() * 3)
    for (let i = 0; i < n; i++) {
      pts.push([x, y, r() * Math.PI * 2])
      x += (r() - 0.5) * 420 * 0.32
      y += (r() - 0.35) * 46
    }
    s += `<polyline points="${pts.map(p => `${n1(p[0])},${n1(p[1])}`).join(' ')}" fill="none" stroke="#a0aaff" stroke-opacity=".16" stroke-width=".6"/>`
    s += pts.map(p => twinkler(p[0], p[1], 1.3, 0.8, p[2])).join('')
  }
  const q = seededRng(99)
  for (let i = 0; i < TWINKLERS; i++) {
    const x = q() * L
    const y = q() * TOP
    const phase = q() * Math.PI * 2
    const rate = 0.4 + q() * 0.9
    s += twinkler(x, y, 0.8 + q() * 1.1, rate, phase)
  }

  return s
}

/** Stars like the bar's: sharp dots in four colors; one in every 3 blinks in steps, each on a frame of the cycle. */
function blinkers(): string {
  const r = seededRng(77)
  let s = ''
  for (let i = 0; i < BLINKERS; i++) {
    const x = n1(r() * L)
    const y = n1(r() * TOP)
    const radius = (0.6 + r() * 0.9).toFixed(2)
    const color = BLINK_COLORS[Math.floor(r() * BLINK_COLORS.length)]
    const frame = Math.floor(r() * BLINK_CYCLE)
    const cls = i % BLINK_EVERY === 1 ? ` class="b${frame ? ` b${frame}` : ''}"` : ''
    s += `<circle cx="${x}" cy="${y}" r="${radius}" fill="${color}"${cls}/>`
  }

  return s
}

/**
 * Each shooting star: an outer group that jumps between random points (without sliding) and, inside, the fall on its cycle.
 * The outer group's period is not a multiple of the cycle, so each fall starts from a different point.
 * `chance` is `Math.random` in real life: a new sky every session.
 */
function shooters(chance: () => number): string {
  let style = ''
  let body = ''
  for (let i = 0; i < SHOOTERS; i++) {
    const cycle = CYCLE_MIN + chance() * CYCLE_RANGE
    const walk = POINTS_PER_SHOOTER * cycle * (1.21 + chance() * 0.5)
    const points = Array.from({ length: POINTS_PER_SHOOTER }, (_, k) => {
      const x = 200 + chance() * (L - 200)
      const y = 20 + chance() * 520

      return `${n2((k / POINTS_PER_SHOOTER) * 100)}%{transform:translate(${n1(x)}px,${n1(y)}px)}`
    })
    const angle = 15 + chance() * 25
    const mirror = chance() < 0.5 ? 'scale(-1 1) ' : ''
    const path = 380 + chance() * 220
    const end = n2((FALL / cycle) * 100)
    style +=
      `@keyframes r${i}{${points.join('')}}` +
      `@keyframes c${i}{0%{transform:translate(0,0);opacity:0}${n2(Number(end) * 0.12)}%{opacity:1}${end}%{transform:translate(-${n1(path)}px,0);opacity:0}100%{transform:translate(-${n1(path)}px,0);opacity:0}}`
    body +=
      `<g class="route" style="animation:r${i} ${n1(walk)}s step-end infinite;animation-delay:-${n1(chance() * walk)}s">` +
      `<g transform="${mirror}rotate(-${n1(angle)})">` +
      `<g class="sh" style="animation:c${i} ${n1(cycle)}s linear infinite;animation-delay:${n1(2 + chance() * cycle)}s">` +
      '<path d="M0 0 L160 0" stroke="url(#trail)" stroke-width="1.6" stroke-linecap="round"/>' +
      '<circle r="1.8" fill="#ffffff"/><circle r="6" fill="url(#glow)"/></g></g></g>'
  }

  return `<style>${style}</style>${body}`
}

function planet(): string {
  const r = seededRng(1234)
  const sparks = Array.from({ length: SPARKS }, () => {
    const x = r() * L
    const phase = r()
    const rate = 0.012 + r() * 0.02
    const climb = 30 + r() * 70
    const size = r() < 0.25 ? 1.7 : 1.1
    const dx = x - CX
    const limb = CY - Math.sqrt(RADIUS * RADIUS - dx * dx) - 4
    const cycle = 1 / rate

    return `<rect class="sp" x="${n1(x)}" y="${n1(limb)}" width="${size}" height="${size}" fill="#ebdcff" style="--d:-${n1(climb)}px;animation-duration:${n1(cycle)}s;animation-delay:-${n1(phase * cycle)}s"/>`
  }).join('')

  return (
    `<circle cx="${CX}" cy="${CY}" r="${RADIUS + HALO * 2.2}" fill="url(#aura)"/>` +
    `<circle class="halo" cx="${CX}" cy="${CY}" r="${RADIUS + HALO}" fill="url(#halo)"/>` +
    `<circle cx="${CX}" cy="${CY}" r="${RADIUS}" fill="url(#body)"/>` +
    `<circle cx="${CX}" cy="${CY}" r="${RADIUS}" fill="url(#atmosphere)"/>` +
    `<circle cx="${CX}" cy="${CY}" r="${RADIUS}" fill="url(#shadow)"/>` +
    `<circle cx="${CX}" cy="${CY}" r="${RADIUS}" fill="none" stroke="#f0e1ff" stroke-opacity=".85" stroke-width="1.2"/>` +
    sparks
  )
}

/** The whole scene's SVG. The sky is fixed; only the shooting stars change with `chance`, and they only exist at the full level. */
export function nightSvg(effects: Effects = 'full', chance: () => number = Math.random): string {
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${L} ${A}" preserveAspectRatio="xMidYMax slice">` +
    `<style>${STYLE}${LEVEL_STYLE[effects]}</style>` +
    defs() +
    fixedSky() +
    blinkers() +
    liveStars() +
    (effects === 'full' ? shooters(chance) : '') +
    planet() +
    '</svg>'
  )
}
