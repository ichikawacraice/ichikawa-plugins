// The `tailwind.config.*` of a project, read as TEXT: the measuring script does not run code of the audited project
// (the config does `require` of plugins that may not even be installed). It reads the object literal of `theme` with a
// tolerant parser: key, string, object, list; the rest becomes the raw text.

/** The index of the `}`/`]` that closes the block opened at `start`, skipping strings and comments. */
function blockEnd(text, start) {
  const open = text[start]
  const close = open === '{' ? '}' : ']'
  let level = 0
  for (let i = start; i < text.length; i++) {
    const c = text[i]
    if (c === '"' || c === "'" || c === '`') {
      for (i++; i < text.length && text[i] !== c; i++) if (text[i] === '\\') i++
    } else if (c === '/' && text[i + 1] === '/') {
      while (i < text.length && text[i] !== '\n') i++
    } else if (c === '/' && text[i + 1] === '*') {
      i = text.indexOf('*/', i + 2)
      if (i < 0) return text.length - 1
      i++
    } else if (c === open) level++
    else if (c === close && --level === 0) return i
  }
  return text.length - 1
}

/** An object literal (the text from `{` to `}`) into a JS object: a leaf is a string (unquoted) or the raw text. */
export function parseObject(text) {
  const obj = {}
  let i = 1
  const end = text.length - 1
  const skip = () => {
    for (;;) {
      while (i < end && /[\s,]/.test(text[i])) i++
      if (text.startsWith('//', i)) while (i < end && text[i] !== '\n') i++
      else if (text.startsWith('/*', i)) i = text.indexOf('*/', i) + 2
      else return
    }
  }
  while (i < end) {
    skip()
    if (i >= end) break
    let key
    const q = text[i]
    if (q === '"' || q === "'") {
      const f = text.indexOf(q, i + 1)
      key = text.slice(i + 1, f)
      i = f + 1
    } else if (q === '[') {
      const f = blockEnd(text, i)
      key = text.slice(i + 1, f).replace(/^["'`]|["'`]$/g, '')
      i = f + 1
    } else if (text.startsWith('...', i)) {
      while (i < end && !/[,\n}]/.test(text[i])) i++
      continue
    } else {
      const m = /^[\w$-]+/.exec(text.slice(i))
      if (!m) {
        i++
        continue
      }
      key = m[0]
      i += key.length
    }
    while (i < end && /\s/.test(text[i])) i++
    if (text[i] !== ':') {
      obj[key] = key // shorthand `{ a }`
      continue
    }
    i++
    while (i < end && /\s/.test(text[i])) i++
    const c = text[i]
    if (c === '{') {
      const f = blockEnd(text, i)
      obj[key] = parseObject(text.slice(i, f + 1))
      i = f + 1
    } else if (c === '"' || c === "'" || c === '`') {
      let f = i + 1
      while (f < end && text[f] !== c) f += text[f] === '\\' ? 2 : 1
      obj[key] = text.slice(i + 1, f)
      i = f + 1
    } else {
      // list or expression: the raw text up to the comma of the level above
      const start = i
      let level = 0
      for (; i < end; i++) {
        const d = text[i]
        if (d === '[' || d === '(' || d === '{') level++
        else if (d === ']' || d === ')' || d === '}') level--
        else if ((d === ',' || d === '\n') && level === 0) break
        else if (d === '"' || d === "'" || d === '`') for (i++; i < end && text[i] !== d; i++) if (text[i] === '\\') i++
      }
      obj[key] = text.slice(start, i).trim()
    }
  }
  return obj
}

/** The object of the first `name:` key that opens a block, inside `text`. */
export function blockOf(text, name) {
  const re = new RegExp(`(?<![\\w$-])["']?${name}["']?\\s*:\\s*\\{`, 'g')
  const m = re.exec(text)
  if (!m) return null
  const start = m.index + m[0].length - 1
  return parseObject(text.slice(start, blockEnd(text, start) + 1))
}

/** The leaves of a nested object, with the Tailwind name (`primary.DEFAULT` → `primary`). */
export function flatten(obj, prefix = '') {
  const out = {}
  for (const [k, v] of Object.entries(obj ?? {})) {
    const name = k === 'DEFAULT' ? prefix : prefix ? `${prefix}-${k}` : k
    if (v && typeof v === 'object') Object.assign(out, flatten(v, name))
    else out[name] = v
  }
  return out
}

/** What the config declares and the measurement uses: colors, radii, fonts, motion, dark mode, plugins. */
export function readTailwindConfig(text) {
  const theme = blockOf(text, 'theme') ?? {}
  const extend = theme.extend ?? {}
  const merge = (key) => ({ ...flatten(theme[key]), ...flatten(extend[key]) })
  const colors = merge('colors')
  // A theme color in `var(--x)` without `<alpha-value>`: in v3, `bg-x/10` generates no CSS at all.
  const withoutAlpha = Object.entries(colors)
    .filter(([, v]) => typeof v === 'string' && /var\(--/.test(v) && !v.includes('<alpha-value>'))
    .map(([k]) => k)
  const motion = []
  for (const key of ['animation', 'transitionDuration', 'transitionTimingFunction', 'transitionDelay']) {
    for (const [name, value] of Object.entries(merge(key))) {
      for (const m of String(value).matchAll(/(?<![\w-])(\d*\.?\d+m?s)(?![\w-])/g)) motion.push({ where: `${key}.${name}`, type: 'duration', value: m[1] })
      for (const m of String(value).matchAll(/(?<![\w-])(ease-in-out|ease-in|ease-out|ease|linear|cubic-bezier\([^)]*\))(?![\w-])/g)) motion.push({ where: `${key}.${name}`, type: 'curve', value: m[1] })
    }
  }
  const darkMode = /darkMode\s*:\s*(\[[^\]]*\]|["'][^"']*["'])/.exec(text)?.[1]?.replace(/\s+/g, '') ?? null
  return {
    colors,
    withoutAlpha,
    radii: merge('borderRadius'),
    fonts: merge('fontFamily'),
    motion,
    darkMode,
    plugins: [...text.matchAll(/require\(\s*["']([^"']+)["']\s*\)|import\s+\w+\s+from\s+["']([^"']+)["']/g)].map((m) => m[1] ?? m[2]).filter((p) => p !== 'tailwindcss'),
  }
}
