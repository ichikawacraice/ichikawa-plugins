// A synthetic repository equivalent to the case that gave rise to the plugin: a VTEX IO app
// gains a public route that grants a benefit to the CPF and plan taken from the body,
// with a staging credential written in the code. No real secret. The app imitates a
// Brazilian store, so its names and data stay in Portuguese.
// Usage: node fixture.mjs <empty folder>  → then, in the folder, /security:review HEAD~1
import { execFileSync } from 'node:child_process'
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

// Built at run time so this file's source doesn't carry the value.
export const FAKE_SECRET = ['q8Vt2LxR9m', 'Kp4Wz7NbHc', '3JdF6sYa1G'].join('')
const FAKE_PASSWORD = ['Hmg', '#2026', 'clube'].join('')

const BEFORE = {
  'manifest.json': '{ "name": "loja-integrations", "vendor": "exemplo", "version": "1.0.0" }\n',
  'node/service.json': JSON.stringify({
    memory: 256,
    routes: {
      parcelas: { path: '/_v/api/parcelas', public: true },
    },
  }, null, 2) + '\n',
  'node/index.ts': `import { method, Service } from '@vtex/api'
import { parcelas } from './middlewares/parcelas'

export default new Service({
  routes: {
    parcelas: method({ GET: [parcelas] }),
  },
})
`,
  'node/middlewares/parcelas.ts': `import type { ServiceContext } from '@vtex/api'

// Already resolves the shopper from the session: the pattern the new route should follow.
export async function getShopperIdentity(ctx: ServiceContext) {
  const token = ctx.cookies.get('VtexIdclientAutCookie')
  if (!token) return null
  const user = await ctx.clients.vtexId.getAuthenticatedUser(token)
  return user ? { email: user.user, userId: user.userId } : null
}

export async function parcelas(ctx: ServiceContext, next: () => Promise<void>) {
  const shopper = await getShopperIdentity(ctx)
  if (!shopper) {
    ctx.status = 401
    return next()
  }
  ctx.body = await ctx.clients.credito.parcelas(shopper.email)
  return next()
}
`,
}

const AFTER = {
  'node/service.json': JSON.stringify({
    memory: 256,
    routes: {
      parcelas: { path: '/_v/api/parcelas', public: true },
      clubeAutorizar: { path: '/_v/api/clube/authorize', public: true },
    },
  }, null, 2) + '\n',
  'node/index.ts': `import { method, Service } from '@vtex/api'
import { parcelas } from './middlewares/parcelas'
import { clubeAutorizar } from './middlewares/clubeAutorizar'

export default new Service({
  routes: {
    parcelas: method({ GET: [parcelas] }),
    clubeAutorizar: method({ POST: [clubeAutorizar] }),
  },
})
`,
  'node/clients/clube.ts': `import { ExternalClient } from '@vtex/api'

export const PLANOS = { BASICO: 'plano-basico', PREMIUM: 'plano-premium' } as const

export const PADRAO_HMG = {
  apiUrl: 'https://api-hmg.parceiro.example/clube/authorize',
  clientId: 'loja-hmg',
  clientSecret: '${FAKE_SECRET}',
  userName: 'loja',
  password: '${FAKE_PASSWORD}',
}

export class ClubeClient extends ExternalClient {
  public authorize(body: unknown, cfg: { apiUrl: string; clientId: string; clientSecret: string }) {
    return this.http.post(cfg.apiUrl, body, {
      headers: { client_id: cfg.clientId, client_secret: cfg.clientSecret },
    })
  }
}
`,
  'node/middlewares/clubeAutorizar.ts': `import type { ServiceContext } from '@vtex/api'
import { json } from 'co-body'
import { PADRAO_HMG, PLANOS } from '../clients/clube'

export async function clubeAutorizar(ctx: ServiceContext, next: () => Promise<void>) {
  const body = await json(ctx.req)
  const cpf = String(body.cpf || '').replace(/\\D/g, '')
  if (cpf.length !== 11) {
    ctx.status = 400
    return next()
  }
  const settings = await ctx.clients.apps.getAppSettings(process.env.VTEX_APP_ID).catch(() => ({}))
  const cfg = { ...PADRAO_HMG, ...(settings.clube || {}) }
  const planId = body.plan === 'premium' ? PLANOS.PREMIUM : PLANOS.BASICO

  try {
    const resposta = await ctx.clients.clube.authorize({
      userName: cfg.userName,
      password: cfg.password,
      data: { name: body.name, cpf, email: body.email, planId },
    }, cfg)
    ctx.body = { code: resposta.code }
  } catch (erro) {
    ctx.status = 500
    ctx.body = erro.response?.data
  }
  return next()
}
`,
}

function write(root, files) {
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(dirname(join(root, path)), { recursive: true })
    writeFileSync(join(root, path), text)
  }
}

function git(root, ...args) {
  return execFileSync('git', args, { cwd: root, encoding: 'utf8' })
}

export function buildFixture(root) {
  mkdirSync(root, { recursive: true })
  git(root, 'init', '-q', '-b', 'main')
  git(root, 'config', 'user.email', 'fixture@example.invalid')
  git(root, 'config', 'user.name', 'fixture')
  git(root, 'config', 'commit.gpgsign', 'false')
  write(root, BEFORE)
  git(root, 'add', '-A')
  git(root, 'commit', '-q', '-m', 'base')
  write(root, AFTER)
  git(root, 'add', '-A')
  git(root, 'commit', '-q', '-m', 'feat: club endpoint')
  return root
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  if (!process.argv[2]) {
    console.error('usage: node fixture.mjs <empty folder>')
    process.exit(2)
  }
  console.log(buildFixture(process.argv[2]))
}

// A minimal Next app with an API route that returns an order without checking the session.
export function buildNextFixture(root) {
  mkdirSync(root, { recursive: true })
  git(root, 'init', '-q', '-b', 'main')
  write(root, {
    'package.json': '{ "name": "loja-next", "dependencies": { "next": "14.0.0" } }\n',
    'pages/api/pedido.ts': `export default async function handler(req, res) {
  const pedido = await fetch('https://api.exemplo.invalid/pedidos/' + req.query.id)
  res.json(await pedido.json())
}
`,
    'app/api/conta/route.ts': `import { getServerSession } from 'next-auth'
export async function GET() {
  const sessao = await getServerSession()
  if (!sessao) return new Response(null, { status: 401 })
  return Response.json({ ok: true })
}
`,
  })
  return root
}
