// WCAG 2.1 contrast arithmetic and the reading of the colors a CSS token can have. `luminance`, `ratio` and `over`
// are a translated copy (same logic, English names) of `packages/tokens/lib/contraste.mjs` (the plugin installs on
// its own); keep the logic in sync by hand, not the text. The rest belongs to this plugin: reading `#hex`, `rgb()`, `hsl()`, the loose
// shadcn channels (`222 84% 5%`) and `oklch()`.

/** Relative luminance (WCAG 2.1) of a 6-digit hex. */
export function luminance(hex) {
  const channels = hex.replace('#', '').match(/../g).map((c) => parseInt(c, 16) / 255)
  const lin = channels.map((c) => (c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4)))
  return 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2]
}

/** The ratio between two inks, rounded to two decimals. */
export function ratio(a, b) {
  const [x, y] = [luminance(a), luminance(b)]
  return Number(((Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05)).toFixed(2))
}

/** Composites `color` at `alpha` over `background`. */
export function over(color, alpha, background) {
  const p = (h) => h.replace('#', '').match(/../g).map((c) => parseInt(c, 16))
  const [f, b] = [p(color), p(background)]
  return '#' + f.map((v, i) => Math.round(v * alpha + b[i] * (1 - alpha)).toString(16).padStart(2, '0')).join('')
}

const hex2 = (n) => Math.round(Math.min(255, Math.max(0, n))).toString(16).padStart(2, '0')
const fromRgb = (r, g, b) => `#${hex2(r)}${hex2(g)}${hex2(b)}`.toUpperCase()
const toNumber = (s, scale = 1) => (s.endsWith('%') ? (parseFloat(s) / 100) * scale : parseFloat(s))
const alphaOf = (s) => (s === undefined ? 1 : s.endsWith('%') ? parseFloat(s) / 100 : parseFloat(s))

function hslToRgb(h, s, l) {
  const k = (n) => (n + h / 30) % 12
  const a = s * Math.min(l, 1 - l)
  const f = (n) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)))
  return [f(0) * 255, f(8) * 255, f(4) * 255]
}

function oklchToRgb(L, C, h) {
  const a = C * Math.cos((h * Math.PI) / 180)
  const b = C * Math.sin((h * Math.PI) / 180)
  const l_ = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3
  const m_ = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3
  const s_ = (L - 0.0894841775 * a - 1.291485548 * b) ** 3
  const lin = [
    4.0767416621 * l_ - 3.3077115913 * m_ + 0.2309699292 * s_,
    -1.2684380046 * l_ + 2.6097574011 * m_ - 0.3413193965 * s_,
    -0.0041960863 * l_ - 0.7034186147 * m_ + 1.707614701 * s_,
  ]
  return lin.map((c) => 255 * (c <= 0.0031308 ? 12.92 * c : 1.055 * Math.pow(Math.max(c, 0), 1 / 2.4) - 0.055))
}

/** The arguments of a color function, with the alpha apart (`a b c / d` or `a, b, c, d`). */
function functionArguments(body) {
  const [color, slash] = body.split('/')
  const parts = color.trim().split(/[\s,]+/).filter(Boolean)
  return { parts: parts.slice(0, 3), alpha: slash?.trim() ?? parts[3] }
}

/**
 * The color of a token value: `{ hex, alpha }`, or `null` when it is not a color that can be measured (gradient,
 * `currentColor`…). `transparent` is alpha 0. `var(--x)` resolves through `vars`, up to 8 hops.
 */
export function readColor(value, vars = {}, hops = 0) {
  const v = String(value ?? '').trim()
  if (!v) return null
  const ref = /^var\(\s*(--[\w-]+)\s*(?:,\s*(.+))?\)$/.exec(v)
  if (ref) return hops > 8 ? null : readColor(vars[ref[1]] ?? ref[2], vars, hops + 1)
  if (/^transparent$/i.test(v)) return { hex: '#000000', alpha: 0 }
  if (/^white$/i.test(v)) return { hex: '#FFFFFF', alpha: 1 }
  if (/^black$/i.test(v)) return { hex: '#000000', alpha: 1 }
  let m = /^#([0-9a-f]{3,8})$/i.exec(v)
  if (m) {
    let h = m[1]
    if (h.length === 3 || h.length === 4) h = [...h].map((c) => c + c).join('')
    if (h.length !== 6 && h.length !== 8) return null
    return { hex: `#${h.slice(0, 6)}`.toUpperCase(), alpha: h.length === 8 ? parseInt(h.slice(6), 16) / 255 : 1 }
  }
  m = /^(rgba?|hsla?|oklch)\((.+)\)$/i.exec(v)
  const bare = !m && /^-?[\d.]+(?:deg)?\s+[\d.]+%\s+[\d.]+%(?:\s*\/\s*[\d.]+%?)?$/.test(v)
  if (!m && !bare) return null
  const fn = m ? m[1].toLowerCase() : 'hsl'
  const { parts, alpha } = functionArguments(m ? m[2] : v)
  if (parts.length < 3) return null
  let rgb
  if (fn.startsWith('rgb')) rgb = parts.map((p) => toNumber(p, 255))
  else if (fn.startsWith('hsl')) rgb = hslToRgb(parseFloat(parts[0]), toNumber(parts[1], 1) / (parts[1].endsWith('%') ? 1 : 100), toNumber(parts[2], 1) / (parts[2].endsWith('%') ? 1 : 100))
  else rgb = oklchToRgb(toNumber(parts[0], 1), toNumber(parts[1], 0.4), parseFloat(parts[2]) || 0)
  if (rgb.some((n) => Number.isNaN(n))) return null
  return { hex: fromRgb(...rgb), alpha: alphaOf(alpha) }
}

/** The color that is seen: composites the alpha over the background (opaque). */
export const opaque = (color, background) => (color.alpha >= 1 ? color.hex : over(color.hex, color.alpha, background))
