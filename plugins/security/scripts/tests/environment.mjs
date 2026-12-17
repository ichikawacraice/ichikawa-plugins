// What the tests need to know about the machine: whether gitleaks exists and how to build a PATH with only git and node.
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, symlinkSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { delimiter, dirname, join } from 'node:path'

import { hasCommand } from '../tools.mjs'

export const HAS_GITLEAKS = hasCommand('gitleaks')
// For node:test's `skip`: the reason when it's missing, false when it's there.
export const NO_GITLEAKS = !HAS_GITLEAKS && 'gitleaks not installed'

// A PATH where only git and node exist, to simulate the machine without the tools.
// On Windows a symlink needs administrator privilege (EPERM) and there is no `which`: use the git and node folders.
export function pathWithOnlyGitAndNode() {
  if (process.platform === 'win32') {
    const git = execFileSync('where.exe', ['git'], { encoding: 'utf8' }).split(/\r?\n/)[0].trim()
    return { path: [dirname(git), dirname(process.execPath)].join(delimiter), node: process.execPath }
  }
  const bin = join(mkdtempSync(join(tmpdir(), 'security-path-')), 'bin')
  mkdirSync(bin)
  for (const cmd of ['git', 'node']) symlinkSync(execFileSync('which', [cmd], { encoding: 'utf8' }).trim(), join(bin, cmd))
  return { path: bin, node: join(bin, 'node') }
}
