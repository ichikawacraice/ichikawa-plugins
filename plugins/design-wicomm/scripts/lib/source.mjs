// Reading source code without a compiler, for the plugin's measuring scripts.
// COPY of `packages/guardas/lib/fonte.mjs` and of pieces of two guards (`o-movimento-tem-escape`,
// `os-tokens-pagam-o-piso`): the plugin installs on its own, without the repository packages. The agreement test
// lives in the design system repository, where the packages live, and compares the two copies.

/**
 * The string literals of the source (`"…"`, `'…'`, `` `…` ``), with the line where they start. Whole-line comments and
 * block comments are left out; a literal with `${}` comes in whole, with the expression inside, because the class may
 * live in a ternary.
 */
export function sourceLiterals(source) {
  const found = []
  let line = 1
  let i = 0
  while (i < source.length) {
    const c = source[i]
    const two = source.slice(i, i + 2)
    if (c === '\n') {
      line++
      i++
    } else if (two === '//' && source[i - 1] !== ':') {
      while (i < source.length && source[i] !== '\n') i++
    } else if (two === '/*') {
      const end = source.indexOf('*/', i + 2)
      const until = end === -1 ? source.length : end + 2
      line += (source.slice(i, until).match(/\n/g) ?? []).length
      i = until
    } else if (c === '"' || c === "'" || c === '`') {
      const start = line
      let j = i + 1
      let text = ''
      let closed = false
      let linesInside = 0
      while (j < source.length) {
        const d = source[j]
        if (d === '\\') {
          text += source.slice(j, j + 2)
          j += 2
          continue
        }
        if (d === c) {
          closed = true
          break
        }
        if (d === '\n') {
          if (c !== '`') break
          linesInside++
        }
        text += d
        j++
      }
      if (closed) {
        found.push({ line: start, text })
        line += linesInside
        i = j + 1
      } else {
        i++
      }
    } else {
      i++
    }
  }
  return found
}

/**
 * Splits the variants from the base class: `dark:hover:!bg-x` → variants `['dark','hover']`, base `bg-x`. A `:` inside
 * brackets (`data-[a=b]:`) does not split.
 */
export function splitVariant(token) {
  const parts = []
  let current = ''
  let depth = 0
  for (const ch of token) {
    if (ch === '[') depth++
    if (ch === ']') depth--
    if (ch === ':' && depth === 0) {
      parts.push(current)
      current = ''
    } else {
      current += ch
    }
  }
  return { variants: parts, base: current.replace(/^[!-]+/, '') }
}

/**
 * The opening tags of a component, whole: crosses the arrow of `onClick={() => …}` by counting braces, and does not
 * confuse `<ButtonGroup>` with `<Button>`.
 */
export function openingTags(source, name) {
  const tags = []
  const open = new RegExp(`<${name}(?=[\\s>/])`, 'g')
  for (let m = open.exec(source); m; m = open.exec(source)) {
    let braces = 0
    let i = m.index + m[0].length
    for (; i < source.length; i++) {
      const c = source[i]
      if (c === '{') braces++
      else if (c === '}') braces--
      else if (c === '>' && braces === 0) break
    }
    tags.push({ index: m.index, tag: source.slice(m.index, i + 1) })
  }
  return tags
}

export const ANIMATE = /^animate-(?!none$)/
export const TRANSITION = /^transition(?:-all|-transform|-opacity|-\[.+\])?$/

/** The CSS rules that declare an animation, with the selector and whether they live under `prefers-reduced-motion: reduce`. */
export function animationRules(css) {
  const clean = css.replace(/\/\*[\s\S]*?\*\//g, ' ')
  const found = []
  const stack = []
  let head = ''
  const close = () => {
    const decl = head.trim()
    head = ''
    if (stack.length === 0 || !decl) return
    let value = null
    const m = /^animation(?:-name)?\s*:\s*(.+?)\s*$/.exec(decl)
    if (m) value = m[1]
    const ap = /^@apply\s+(.+)$/.exec(decl)
    if (ap) {
      const animated = ap[1].split(/\s+/).filter((t) => /^animate-/.test(t))
      if (animated.length > 0) value = animated.includes('animate-none') ? 'none' : animated[0]
    }
    if (value === null) return
    const inEscape = stack.some((h) => /^@media\s*\(\s*prefers-reduced-motion\s*:\s*reduce\s*\)$/.test(h))
    for (const selector of stack[stack.length - 1].split(',').map((x) => x.trim()).filter(Boolean)) found.push({ selector, value, inEscape })
  }
  for (const ch of clean) {
    if (ch === '{') {
      stack.push(head.trim())
      head = ''
    } else if (ch === '}') {
      close()
      stack.pop()
    } else if (ch === ';') close()
    else head += ch
  }
  return found
}

export function animationsWithoutEscape(css) {
  const rules = animationRules(css)
  const disabled = new Set(rules.filter((r) => r.value === 'none' && r.inEscape).map((r) => r.selector))
  // `@keyframes` also opens a block, but the step (`0%`, `to`) is not the selector of whoever animates.
  return [...new Set(rules.filter((r) => r.value !== 'none' && !r.inEscape && !disabled.has(r.selector)).map((r) => r.selector))]
}

/**
 * The variable declarations of the stylesheet, IN ORDER, with the theme of each: `light` (in the light selector),
 * `dark` (in the dark selector, or in the light one inside `@media (prefers-color-scheme: dark)`). Order matters: the
 * two selectors have the same specificity, and in dark the last one wins.
 */
export function declarations(css, { light = ':root', dark = '.dark' } = {}) {
  const clean = css.replace(/\/\*[\s\S]*?\*\//g, ' ')
  const out = []
  const stack = []
  let head = ''
  const hasSelector = (h, sel) => h.split(',').map((x) => x.trim()).includes(sel)
  const close = () => {
    const decl = head.trim()
    head = ''
    const m = /^(--[\w-]+)\s*:\s*([\s\S]+)$/.exec(decl)
    if (!m || stack.length === 0) return
    const top = stack[stack.length - 1]
    const darkMedia = stack.some((h) => /^@media\s*\(\s*prefers-color-scheme\s*:\s*dark\s*\)/.test(h))
    const theme = hasSelector(top, dark) || (darkMedia && hasSelector(top, light)) ? 'dark' : hasSelector(top, light) ? 'light' : null
    if (theme) out.push({ theme, name: m[1], value: m[2].trim() })
  }
  for (const ch of clean) {
    if (ch === '{') {
      stack.push(head.trim())
      head = ''
    } else if (ch === '}') {
      close()
      stack.pop()
    } else if (ch === ';') close()
    else head += ch
  }
  return out
}

/** The variables that hold in a theme: light reads only light; dark reads both, and the last one wins. */
export function themeVars(declared, theme) {
  const vars = {}
  for (const d of declared) if (d.theme === 'light' || d.theme === theme) vars[d.name] = d.value
  return vars
}
/** The classes of a literal, without the template punctuation (`${`, `}`, quotes). */
export function literalTokens(text) {
  return text
    .split(/\s+/)
    .map((t) => t.replace(/^["'`{}()$]+/, '').replace(/["'`{}()$]+$/, ''))
    .filter(Boolean)
}
