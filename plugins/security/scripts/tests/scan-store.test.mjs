import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { createServer } from 'node:http'
import { mkdtempSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { FAKE_SECRET } from './fixture.mjs'
import { personalFields, looksLikeIdentifierOrHash, request, apiUrls } from '../scan-store.mjs'

const SCRIPT = fileURLToPath(new URL('../scan-store.mjs', import.meta.url))
const FAKE_CPF = ['123', '456', '789', '09'].join('')
const FAKE_EMAIL = ['cliente', 'exemplo.com'].join('@')

// A fake Brazilian store: its paths and fields stay in Portuguese.
function store() {
  const methods = []
  const paths = []
  const page = (body) => `<!doctype html><html><head><script src="/static/app.js"></script></head><body>${body}</body></html>`
  const routes = {
    '/': ['text/html', page('<a href="/camiseta-azul/p">PDP</a> <a href="/masculino">PLP</a> <a href="https://outro.example/x">fora</a>')],
    '/camiseta-azul/p': ['text/html', page('<script src="/static/pdp.js"></script>')],
    '/masculino': ['text/html', page('')],
    '/static/app.js': ['application/javascript', `var a=1;const cfg={appToken:"${FAKE_SECRET}"};fetch("/api/clientes").then(r=>r.json());fetch("/api/fechada");\n//# sourceMappingURL=app.js.map`],
    '/static/app.js.map': ['application/json', JSON.stringify({ version: 3, sources: ['app.ts'], sourcesContent: ['export const x = 1'] })],
    '/static/pdp.js': ['application/javascript', 'console.log("pdp")'],
    '/api/clientes': ['application/json', JSON.stringify([{ id: 1, cpf: FAKE_CPF, email: FAKE_EMAIL, pedido: { orderId: 'v123' } }])],
  }
  const server = createServer((req, res) => {
    methods.push(req.method)
    paths.push(req.url)
    if (req.url === '/api/fechada') return res.writeHead(401).end()
    const r = routes[req.url.split('?')[0]]
    if (!r) return res.writeHead(404).end()
    res.writeHead(200, { 'content-type': r[0] }).end(req.method === 'OPTIONS' ? '' : r[1])
  })
  return new Promise((ok) => server.listen(0, '127.0.0.1', () => ok({ server, methods, paths, url: `http://127.0.0.1:${server.address().port}/` })))
}

function run(args, cwd) {
  return new Promise((ok) => {
    const p = spawn('node', [SCRIPT, ...args], { cwd, env: { ...process.env, SECURITY_STORE_PAUSE_MS: '0' } })
    let out = ''
    let err = ''
    p.stdout.on('data', (d) => (out += d))
    p.stderr.on('data', (d) => (err += d))
    p.on('close', (status) => ok({ status, out, err }))
  })
}

test('request refuses any method other than GET and OPTIONS', async () => {
  await assert.rejects(request('http://127.0.0.1:1/', 'POST'), /GET and OPTIONS only/)
})

test('request tries once more when the connection drops, and gives up on the second drop', async () => {
  let drops = 1
  let hits = 0
  const server = createServer((req, res) => {
    hits++
    if (drops-- > 0) return req.socket.destroy()
    res.end('ok')
  })
  await new Promise((ok) => server.listen(0, '127.0.0.1', ok))
  const url = `http://127.0.0.1:${server.address().port}/`
  try {
    assert.equal((await request(url)).status, 200)
    drops = 9
    hits = 0
    await assert.rejects(request(url))
    assert.equal(hits, 2)
  } finally {
    server.close()
  }
})

test("in published JS, an enum constant and a build hash aren't secrets; an asset isn't an API", () => {
  assert.ok(looksLikeIdentifierOrHash('forgotPassword'))
  assert.ok(looksLikeIdentifierOrHash('a'.repeat(64)))
  assert.ok(looksLikeIdentifierOrHash('#log_in_password'))
  assert.ok(looksLikeIdentifierOrHash(Buffer.from('{"campaigns":null,"channel":"1"}').toString('base64')))
  assert.ok(!looksLikeIdentifierOrHash(FAKE_SECRET))
  const urls = apiUrls('"https://x.vtexassets.com/_v/public/assets/v1/npm/react.js" "/_v/public/vtex.styles-graphql/v1/fonts/abc" "/api/sessions?token=1"', 'https://loja.com')
  assert.deepEqual(urls, ['https://loja.com/api/sessions'])
})

test('personalFields gives the field, never the value', () => {
  const fields = personalFields(JSON.stringify({ cliente: { cpf: FAKE_CPF, email: FAKE_EMAIL }, nome: 'x' }))
  assert.deepEqual(fields.sort(), ['CPF in cliente.cpf', 'email in cliente.email'])
  assert.deepEqual(personalFields('{"produto":"camiseta"}'), [])
  assert.deepEqual(personalFields(`<p>SAC: ${FAKE_EMAIL}</p>`), [], "a loose email on a page isn't customer data")
})

test('scans the store: finds the key in the JS and the API without login, with GET and OPTIONS only', async () => {
  const { server, methods, paths, url } = await store()
  const cwd = mkdtempSync(join(tmpdir(), 'security-store-'))
  try {
    const { status, out, err } = await run([url], cwd)
    assert.equal(status, 0, err)
    assert.equal(err, '')
    const json = JSON.parse(out)
    const report = readFileSync(join(cwd, json.report), 'utf8')

    assert.deepEqual([...new Set(methods)].sort(), ['GET', 'OPTIONS'])
    for (const c of ['/camiseta-azul/p', '/masculino', '/static/pdp.js', '/static/app.js.map']) assert.ok(paths.includes(c), c)

    const key = json.findings.find((a) => a.rule === 'FRONT-1')
    assert.ok(key, 'appToken in the JS')
    assert.match(key.where, /\/static\/app\.js:1:\d+$/)
    const api = json.apis.find((a) => a.url.endsWith('/api/clientes'))
    assert.equal(api.get, 200)
    assert.deepEqual(api.personalData.sort(), ['CPF in [].cpf', 'email in [].email', 'order in [].pedido'])
    assert.equal(json.apis.find((a) => a.url.endsWith('/api/fechada')).get, 401)
    assert.ok(json.findings.some((a) => a.rule === 'FRONT-API' && a.severity === 'critical'))

    assert.match(report, /🔴/)
    assert.match(report, /returns CPF, email, order without login/)
    for (const text of [out, err, report]) {
      for (const value of [FAKE_SECRET, FAKE_CPF, FAKE_EMAIL]) assert.ok(!text.includes(value), `leaked ${value.slice(0, 3)}…`)
    }
  } finally {
    server.close()
  }
})
