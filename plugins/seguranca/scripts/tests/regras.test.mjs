import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, writeFileSync, mkdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { montarFixture } from './fixture.mjs'
import { temComando } from '../ferramentas.mjs'

const REGRAS = fileURLToPath(new URL('../../regras/casa.yaml', import.meta.url))
const motor = ['opengrep', 'semgrep'].find(temComando)

test('regras da casa acham o corpo, o erro cru e a credencial, e poupam a rota que confere sessão', { skip: !motor && 'semgrep/opengrep não instalado' }, () => {
  const raiz = montarFixture(mkdtempSync(join(tmpdir(), 'seguranca-regras-')))
  mkdirSync(join(raiz, 'react'), { recursive: true })
  writeFileSync(join(raiz, 'react/Checkout.tsx'), "export const h = { 'X-VTEX-API-AppKey': process.env.K }\nexport const C = ({ t }) => <div dangerouslySetInnerHTML={{ __html: t }} />\n")
  const r = spawnSync(motor, ['scan', '--config', REGRAS, '--json', '--metrics=off', '--quiet', '.'], { cwd: raiz, encoding: 'utf8' })
  assert.ok([0, 1].includes(r.status), r.stderr)
  const achados = JSON.parse(r.stdout).results.map((a) => `${a.check_id.split('.').pop()} ${a.path}`)
  const tem = (id, arquivo) => assert.ok(achados.includes(`${id} ${arquivo}`), `${id} em ${arquivo}: ${achados.join(', ')}`)
  tem('casa-corpo-sensivel', 'node/middlewares/clubeAutorizar.ts')
  tem('casa-erro-cru', 'node/middlewares/clubeAutorizar.ts')
  tem('casa-credencial-literal', 'node/clients/clube.ts')
  tem('casa-appkey-front', 'react/Checkout.tsx')
  tem('casa-html-nao-literal', 'react/Checkout.tsx')
  assert.ok(!achados.some((a) => a.endsWith('parcelas.ts')), achados.join(', '))
})
