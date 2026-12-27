import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

import { checkTools } from '../tools.mjs'
import { pathWithOnlyGitAndNode, NO_GITLEAKS } from './environment.mjs'

const SCRIPT = fileURLToPath(new URL('../tools.mjs', import.meta.url))

test("with nothing installed, each tool comes with the platform's install command", () => {
  const { path, node } = pathWithOnlyGitAndNode()
  const r = spawnSync(node, [SCRIPT, 'darwin'], { encoding: 'utf8', env: { ...process.env, PATH: path } })
  assert.equal(r.status, 0, r.stderr)
  const list = JSON.parse(r.stdout)
  assert.deepEqual(list.map((f) => [f.name, f.installed, f.install]), [
    ['gitleaks', false, 'brew install gitleaks'],
    ['trufflehog', false, 'brew install trufflehog'],
    ['semgrep', false, 'brew install semgrep'],
    ['osv-scanner', false, 'brew install osv-scanner'],
  ])
  const win = JSON.parse(spawnSync(node, [SCRIPT, 'win32'], { encoding: 'utf8', env: { ...process.env, PATH: path } }).stdout)
  assert.match(win.find((f) => f.name === 'gitleaks').install, /^winget install/)
  assert.match(win.find((f) => f.name === 'semgrep').install, /pip install semgrep/)
  const linux = JSON.parse(spawnSync(node, [SCRIPT, 'linux'], { encoding: 'utf8', env: { ...process.env, PATH: path } }).stdout)
  assert.ok(linux.every((f) => !/brew install/.test(f.install)), JSON.stringify(linux))
  assert.match(linux.find((f) => f.name === 'gitleaks').install, /github\.com\/gitleaks\/gitleaks\/releases/)
})

test("with the machine's PATH, the installed gitleaks shows as installed", { skip: NO_GITLEAKS }, () => {
  assert.equal(checkTools('darwin').find((f) => f.name === 'gitleaks').installed, true)
})
