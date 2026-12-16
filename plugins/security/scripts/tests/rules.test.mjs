import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, writeFileSync, mkdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { buildFixture } from './fixture.mjs'
import { hasCommand } from '../tools.mjs'

const RULES = fileURLToPath(new URL('../../rules/house.yaml', import.meta.url))
const engine = ['opengrep', 'semgrep'].find(hasCommand)

test('house rules catch the body, the raw error and the credential, and spare the route that checks the session', { skip: !engine && 'semgrep/opengrep not installed' }, () => {
  const root = buildFixture(mkdtempSync(join(tmpdir(), 'security-rules-')))
  mkdirSync(join(root, 'react'), { recursive: true })
  writeFileSync(join(root, 'react/Checkout.tsx'), "export const h = { 'X-VTEX-API-AppKey': process.env.K }\nexport const C = ({ t }) => <div dangerouslySetInnerHTML={{ __html: t }} />\n")
  mkdirSync(join(root, 'node/constants'), { recursive: true })
  // a loose constant whose name ends in app_key/app_token: gitleaks doesn't catch this shape
  writeFileSync(join(root, 'node/constants/auth.ts'), `export const LOJA_APP_KEY = '${'k'.repeat(12)}'\nexport const LOJA_APP_TOKEN =\n  '${'t'.repeat(40)}'\nexport const TOKEN_TTL = '3600s'\n`)
  const r = spawnSync(engine, ['scan', '--config', RULES, '--json', '--metrics=off', '--quiet', '.'], { cwd: root, encoding: 'utf8' })
  assert.ok([0, 1].includes(r.status), r.stderr)
  const findings = JSON.parse(r.stdout).results.map((a) => `${a.check_id.split('.').pop()} ${a.path}`)
  const has = (id, file) => assert.ok(findings.includes(`${id} ${file}`), `${id} in ${file}: ${findings.join(', ')}`)
  has('house-sensitive-body', 'node/middlewares/clubeAutorizar.ts')
  has('house-raw-error', 'node/middlewares/clubeAutorizar.ts')
  has('house-literal-credential', 'node/clients/clube.ts')
  has('house-literal-credential', 'node/constants/auth.ts')
  assert.equal(findings.filter((a) => a === 'house-literal-credential node/constants/auth.ts').length, 2, findings.join(', '))
  has('house-appkey-front', 'react/Checkout.tsx')
  has('house-non-literal-html', 'react/Checkout.tsx')
  assert.ok(!findings.some((a) => a.endsWith('parcelas.ts')), findings.join(', '))
})
