import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { buildFixture, buildNextFixture } from './fixture.mjs'
import { mapSurface } from '../surface.mjs'

const fresh = () => mkdtempSync(join(tmpdir(), 'security-surface-'))

test('VTEX IO: the new route comes out public and without a session; the old one, with a session', () => {
  const { stack, entries } = mapSurface(buildFixture(fresh()))
  assert.deepEqual(stack, ['vtex-io'])
  const club = entries.find((e) => e.route === '/_v/api/clube/authorize')
  assert.deepEqual(
    { public: club.public, checksSession: club.checksSession, methods: club.methods, handler: club.handler, declaredIn: club.declaredIn },
    { public: true, checksSession: false, methods: ['POST'], handler: 'node/middlewares/clubeAutorizar.ts', declaredIn: 'node/service.json' },
  )
  assert.equal(entries.find((e) => e.route === '/_v/api/parcelas').checksSession, true)
})

test('Next: API routes under pages and app, with and without a session', () => {
  const { stack, entries } = mapSurface(buildNextFixture(fresh()))
  assert.deepEqual(stack, ['next'])
  const order = entries.find((e) => e.handler === 'pages/api/pedido.ts')
  assert.equal(order.route, '/api/pedido')
  assert.equal(order.checksSession, false)
  const account = entries.find((e) => e.handler === 'app/api/conta/route.ts')
  assert.deepEqual([account.route, account.methods, account.checksSession], ['/api/conta', ['GET'], true])
})

test('Express and an unrecognized stack', () => {
  const root = fresh()
  writeFileSync(join(root, 'server.js'), "const app = require('express')()\napp.post('/cupom', (req, res) => res.json({}))\n")
  const express = mapSurface(root)
  assert.deepEqual(express.stack, ['express'])
  assert.deepEqual(express.entries.map((e) => [e.route, e.methods]), [['/cupom', ['POST']]])

  const empty = fresh()
  writeFileSync(join(empty, 'README.md'), '# nothing\n')
  assert.deepEqual(mapSurface(empty), { stack: [], entries: [] })
})
