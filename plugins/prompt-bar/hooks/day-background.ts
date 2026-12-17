// The day scene: the light sky of the kit's former page (the old orquestracao/lib/publico/ceu-dia.js), ported from canvas to SVG.
// Blue that lightens toward the horizon, the top corners a shade deeper, clouds drifting slowly and the huge sun
// rising at the bottom, with the breathing halo and glints rising from its edge. Same geometry as the night's planet.

import { seededRng } from './night-background'
import type { Effects } from './logic'

const L = 1600
const A = 1000

const CLOUDS = 7
/** The clouds stay in the top half, away from the sun, and very light over the blue. */
const CLOUD_TOP = 0.04
const CLOUD_BAND = 0.42
const CLOUD_ALPHA_MIN = 0.35
const CLOUD_ALPHA_RANGE = 0.3

// Sun (the numbers from ceu-dia.js on a 1600 × 1000 canvas).
const SUN_HEIGHT = 210
const RADIUS = 1280
const HALO = 90
const GLINTS = 24
const CX = L / 2
const TOP = A - SUN_HEIGHT
const CY = TOP + RADIUS

const n1 = (n: number) => (Math.round(n * 10) / 10).toString()
const n2 = (n: number) => (Math.round(n * 100) / 100).toString()

// With less motion requested, everything stops where it is (the clouds stay spread out, not piled at the start of their path).
const STYLE =
  '@keyframes halo{0%,100%{opacity:.4}50%{opacity:1}}' +
  '.halo{animation:halo 14s ease-in-out infinite}' +
  '@keyframes rise{0%{transform:translate(0,0);opacity:0}50%{opacity:.95}100%{transform:translate(0,var(--d));opacity:0}}' +
  '.gl{opacity:0;animation:rise linear infinite}' +
  '@keyframes drift{from{transform:translate(var(--from),0)}to{transform:translate(var(--to),0)}}' +
  '.dr{animation:drift linear infinite}' +
  '@media (prefers-reduced-motion:reduce){.halo,.gl,.dr{animation-play-state:paused}}'

/** Some: the clouds drift in small steps (a few per second) and the halo and glints stop; none: everything stops where it is. */
const STEPS_PER_SECOND = 2
const STILL = '.halo,.gl{animation-play-state:paused}'
const LEVEL_STYLE: Record<Effects, string> = {
  full: '',
  some: STILL,
  none: `${STILL}.dr{animation-play-state:paused}`,
}

function defs(): string {
  return (
    '<defs>' +
    '<linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#74b6ef"/><stop offset=".45" stop-color="#9ccdf4"/><stop offset=".78" stop-color="#d6ebfb"/><stop offset="1" stop-color="#ffeccb"/></linearGradient>' +
    '<radialGradient id="corner"><stop offset="0" stop-color="#2878d7" stop-opacity=".2"/><stop offset="1" stop-color="#2878d7" stop-opacity="0"/></radialGradient>' +
    '<radialGradient id="puff" fx=".5" fy=".4"><stop offset="0" stop-color="#ffffff" stop-opacity=".95"/><stop offset=".6" stop-color="#fafcff" stop-opacity=".75"/><stop offset="1" stop-color="#ebf4ff" stop-opacity="0"/></radialGradient>' +
    '<radialGradient id="cloud-shadow"><stop offset="0" stop-color="#b4cdeb" stop-opacity=".3"/><stop offset="1" stop-color="#b4cdeb" stop-opacity="0"/></radialGradient>' +
    `<radialGradient id="aura" gradientUnits="userSpaceOnUse" cx="${CX}" cy="${CY}" r="${RADIUS + HALO * 2.6}" fr="${RADIUS * 0.97}"><stop offset="0" stop-color="#ffc45c" stop-opacity=".42"/><stop offset=".2" stop-color="#ffd282" stop-opacity=".26"/><stop offset=".55" stop-color="#ffe4af" stop-opacity=".1"/><stop offset="1" stop-color="#ffecc8" stop-opacity="0"/></radialGradient>` +
    `<radialGradient id="halo" gradientUnits="userSpaceOnUse" cx="${CX}" cy="${CY}" r="${RADIUS + HALO}" fr="${RADIUS * 0.995}"><stop offset="0" stop-color="#fff4c8" stop-opacity=".85"/><stop offset=".15" stop-color="#ffd678" stop-opacity=".45"/><stop offset=".5" stop-color="#ffd28c" stop-opacity=".12"/><stop offset="1" stop-color="#ffd28c" stop-opacity="0"/></radialGradient>` +
    `<radialGradient id="sun" gradientUnits="userSpaceOnUse" cx="${CX}" cy="${CY}" r="${RADIUS}" fr="${RADIUS * 0.55}"><stop offset="0" stop-color="#fffdf4"/><stop offset=".7" stop-color="#fff3c8"/><stop offset=".9" stop-color="#ffe08a"/><stop offset=".97" stop-color="#ffc95c"/><stop offset="1" stop-color="#ffb83f"/></radialGradient>` +
    '</defs>'
  )
}

function fixedSky(): string {
  const m = Math.max(L, A) * 0.55

  return (
    `<rect width="${L}" height="${A}" fill="url(#sky)"/>` +
    `<circle cx="0" cy="0" r="${m}" fill="url(#corner)"/><circle cx="${L}" cy="0" r="${m}" fill="url(#corner)"/>`
  )
}

/** A cloud: overlapping white puffs, the middle one higher, and a flattened bluish shadow at the base. */
function cloud(r: () => number, width: number): string {
  const tall = width * 0.5
  const n = 5 + Math.floor(r() * 3)
  let puffs = `<ellipse cx="${n1(width / 2)}" cy="${n1(tall * 0.68)}" rx="${n1(width * 0.42)}" ry="${n1(tall * 0.12)}" fill="url(#cloud-shadow)"/>`
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n
    const x = width * (0.14 + t * 0.72)
    const middle = 1 - Math.abs(t - 0.5) * 1.4
    const radius = width * (0.1 + middle * 0.12 + r() * 0.05)
    const y = tall * 0.68 - radius * (0.35 + middle * 0.4)
    puffs += `<circle cx="${n1(x)}" cy="${n1(y)}" r="${n1(radius)}" fill="url(#puff)"/>`
  }

  return puffs
}

/** The clouds cross from left to right and come back in from the left, each at its own pace. */
function clouds(effects: Effects): string {
  const r = seededRng(21)

  return Array.from({ length: CLOUDS }, (_, i) => {
    const width = Math.min(L * 0.55, 260) * (0.55 + r() * 0.6)
    const drawing = cloud(r, width)
    const start = r()
    const y = (CLOUD_TOP + ((i + 0.3 + r() * 0.4) / CLOUDS) * CLOUD_BAND) * A
    const speed = 1.5 + r() * 3.5
    const alpha = CLOUD_ALPHA_MIN + r() * CLOUD_ALPHA_RANGE
    const lap = (L + width) / speed

    return (
      `<g transform="translate(0 ${n1(y)})" opacity="${n2(alpha)}">` +
      `<g class="dr" style="--from:-${n1(width)}px;--to:${L}px;animation-duration:${n1(lap)}s;animation-delay:-${n1(start * lap)}s${effects === 'some' ? `;animation-timing-function:steps(${Math.round(lap * STEPS_PER_SECOND)})` : ''}">${drawing}</g></g>`
    )
  }).join('')
}

function sun(): string {
  const r = seededRng(1234)
  const glints = Array.from({ length: GLINTS }, () => {
    const x = r() * L
    const phase = r()
    const rate = 0.012 + r() * 0.02
    const climb = 30 + r() * 70
    const size = r() < 0.25 ? 2 : 1.3
    const dx = x - CX
    const limb = CY - Math.sqrt(RADIUS * RADIUS - dx * dx) - 4
    const cycle = 1 / rate

    return `<rect class="gl" x="${n1(x)}" y="${n1(limb)}" width="${size}" height="${size}" fill="#fffceb" style="--d:-${n1(climb)}px;animation-duration:${n1(cycle)}s;animation-delay:-${n1(phase * cycle)}s"/>`
  }).join('')

  return (
    `<circle cx="${CX}" cy="${CY}" r="${RADIUS + HALO * 2.6}" fill="url(#aura)"/>` +
    `<circle class="halo" cx="${CX}" cy="${CY}" r="${RADIUS + HALO}" fill="url(#halo)"/>` +
    `<circle cx="${CX}" cy="${CY}" r="${RADIUS}" fill="url(#sun)"/>` +
    `<circle cx="${CX}" cy="${CY}" r="${RADIUS}" fill="none" stroke="#fffae1" stroke-opacity=".95" stroke-width="1.2"/>` +
    glints
  )
}

/** The whole day SVG. Deterministic. */
export function daySvg(effects: Effects = 'full'): string {
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${L} ${A}" preserveAspectRatio="xMidYMax slice">` +
    `<style>${STYLE}${LEVEL_STYLE[effects]}</style>` +
    defs() +
    fixedSky() +
    clouds(effects) +
    sun() +
    '</svg>'
  )
}
