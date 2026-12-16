import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, symlinkSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { checkTools } from '../tools.mjs'

const SCRIPT = fileURLToPath(new URL('../tools.mjs', import.meta.url))

function pathWithOnlyGitAndNode() {
  const bin = join(mkdtempSync(join(tmpdir(), 'security-tools-')), 'bin')
  mkdirSync(bin)
  for (const cmd of ['git', 'node']) symlinkSync(execFileSync('which', [cmd], { encoding: 'utf8' }).trim(), join(bin, cmd))
  return bin
}

test("with nothing installed, each tool comes with the platform's install command", () => {
  const bin = pathWithOnlyGitAndNode()
  const r = spawnSync(join(bin, 'node'), [SCRIPT, 'darwin'], { encoding: 'utf8', env: { ...process.env, PATH: bin } })
  assert.equal(r.status, 0, r.stderr)
  const list = JSON.parse(r.stdout)
  assert.deepEqual(list.map((f) => [f.name, f.installed, f.install]), [
    ['gitleaks', false, 'brew install gitleaks'],
    ['trufflehog', false, 'brew install trufflehog'],
    ['semgrep', false, 'brew install semgrep'],
    ['osv-scanner', false, 'brew install osv-scanner'],
  ])
  const win = JSON.parse(spawnSync(join(bin, 'node'), [SCRIPT, 'win32'], { encoding: 'utf8', env: { ...process.env, PATH: bin } }).stdout)
  assert.match(win.find((f) => f.name === 'gitleaks').install, /^winget install/)
  assert.match(win.find((f) => f.name === 'semgrep').install, /pip install semgrep/)
})

test("with the machine's PATH, the installed gitleaks shows as installed", () => {
  assert.equal(checkTools('darwin').find((f) => f.name === 'gitleaks').installed, true)
})
