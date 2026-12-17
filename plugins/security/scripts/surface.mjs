// The attack-surface map, without a model: each entry point (route, API route, HTTP function),
// whether it is public and whether its code checks the session. `checksSession` is a heuristic (it
// looks for the check call in the handler and in the middlewares of the same chain); the AI confirms.
//   node surface.mjs [root]  → JSON
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { dirname, join, relative, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

const SKIP = new Set(['node_modules', '.git', 'dist', 'build', '.next', '.security', 'coverage', '.turbo', '.vercel', '.cache'])
const CODE = /\.(m?[jt]sx?|cjs)$/
const SESSION = /getShopperIdentity|vtexId|getAuthenticatedUser|VtexIdclientAutCookie|getUser\(|getSession\(|getServerSession|\bauth\(\)|verifyIdToken|requireAuth|isAuthenticated|jwt\.verify|currentUser/
const VERBS = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE']

export function listFiles(root, limit = 20000) {
  const out = []
  const stack = ['']
  while (stack.length && out.length < limit) {
    const rel = stack.pop()
    for (const name of readdirSync(join(root, rel))) {
      if (SKIP.has(name)) continue
      const path = rel ? `${rel}/${name}` : name
      const st = statSync(join(root, path), { throwIfNoEntry: false })
      if (st?.isDirectory()) stack.push(path)
      else if (st?.isFile()) out.push(path)
    }
  }
  return out.sort()
}

const read = (root, rel) => readFileSync(join(root, rel), 'utf8')

function resolveImport(root, fromFile, specifier) {
  const base = join(dirname(fromFile), specifier)
  const candidates = [base, ...['.ts', '.js', '.tsx', '.mjs'].map((e) => base + e), ...['index.ts', 'index.js'].map((i) => join(base, i))]
  for (const c of candidates) {
    if (existsSync(join(root, c)) && statSync(join(root, c)).isFile()) return c.split(sep).join('/')
  }
  return null
}

function vtexIo(root, files) {
  if (!files.includes('node/service.json')) return []
  const routes = JSON.parse(read(root, 'node/service.json')).routes ?? {}
  const index = files.find((a) => /^node\/index\.[jt]s$/.test(a))
  const text = index ? read(root, index) : ''
  const imports = new Map()
  for (const m of text.matchAll(/import\s*\{([^}]*)\}\s*from\s*['"](\.[^'"]+)['"]/g)) {
    for (const name of m[1].split(',').map((n) => n.trim().split(/\s+as\s+/).pop()).filter(Boolean)) imports.set(name, resolveImport(root, index, m[2]))
  }
  return Object.entries(routes).map(([name, def]) => {
    const block = new RegExp(`\\b${name}\\s*:\\s*method\\(\\s*\\{([\\s\\S]*?)\\}\\s*\\)`).exec(text)?.[1] ?? ''
    const methods = []
    const chain = []
    for (const m of block.matchAll(/\b(GET|POST|PUT|PATCH|DELETE)\s*:\s*\[([^\]]*)\]/g)) {
      methods.push(m[1])
      chain.push(...m[2].split(',').map((s) => s.trim()).filter(Boolean))
    }
    const chainFiles = [...new Set(chain.map((mw) => imports.get(mw)).filter(Boolean))]
    return {
      route: def.path,
      methods,
      public: def.public === true,
      checksSession: chainFiles.some((a) => SESSION.test(read(root, a))),
      handler: imports.get(chain.at(-1)) ?? null,
      declaredIn: 'node/service.json',
    }
  })
}

function next(root, files) {
  return files
    .filter((a) => CODE.test(a) && (/^(src\/)?pages\/api\//.test(a) || /^(src\/)?app\/(.+\/)?route\.[jt]s$/.test(a)))
    .map((a) => {
      const text = read(root, a)
      const isApp = /route\.[jt]s$/.test(a)
      const route = isApp
        ? '/' + a.replace(/^(src\/)?app\//, '').replace(/\/?route\.[jt]s$/, '')
        : '/' + a.replace(/^(src\/)?pages\//, '').replace(/\.[^.]+$/, '').replace(/\/index$/, '')
      const methods = isApp ? VERBS.filter((v) => new RegExp(`export\\s+(async\\s+)?(function|const)\\s+${v}\\b`).test(text)) : ['*']
      return { route, methods, public: true, checksSession: SESSION.test(text), handler: a, declaredIn: a }
    })
}

function express(root, files) {
  const entries = []
  for (const a of files.filter((f) => CODE.test(f) && !/(^|\/)(tests?|__tests__)\//.test(f))) {
    const text = read(root, a)
    for (const m of text.matchAll(/\b(app|router|server)\.(get|post|put|patch|delete)\(\s*['"`]([^'"`]+)['"`]/g)) {
      entries.push({ route: m[3], methods: [m[2].toUpperCase()], public: true, checksSession: SESSION.test(text), handler: a, declaredIn: a })
    }
  }
  return entries
}

function supabase(root, files) {
  return files
    .filter((a) => /^supabase\/functions\/[^/_][^/]*\/index\.[jt]s$/.test(a))
    .map((a) => ({ route: `/functions/v1/${a.split('/')[2]}`, methods: ['*'], public: true, checksSession: SESSION.test(read(root, a)), handler: a, declaredIn: a }))
}

function cloudFunctions(root, files) {
  const entries = []
  for (const a of files.filter((f) => CODE.test(f))) {
    const text = read(root, a)
    for (const m of text.matchAll(/exports\.(\w+)\s*=\s*(?:functions\.)?(?:https\.)?(onRequest|onCall)\b|functions\.http\(\s*['"](\w+)['"]/g)) {
      entries.push({ route: m[1] ?? m[3], methods: ['*'], public: true, checksSession: SESSION.test(text), handler: a, declaredIn: a })
    }
  }
  return entries
}

const DETECTORS = { 'vtex-io': vtexIo, next, express, supabase, 'cloud-functions': cloudFunctions }

export function mapSurface(root) {
  const files = listFiles(root)
  const stack = []
  const entries = []
  for (const [name, detect] of Object.entries(DETECTORS)) {
    const found = detect(root, files)
    if (found.length) {
      stack.push(name)
      entries.push(...found)
    }
  }
  return { stack, entries }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const root = process.argv[2] ?? process.cwd()
  console.log(JSON.stringify({ root: relative(process.cwd(), root) || '.', ...mapSurface(root) }, null, 2))
}
