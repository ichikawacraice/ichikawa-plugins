// The model-free house rules (rules/house.yaml), run with Semgrep or Opengrep.
import { existsSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const RULES = fileURLToPath(new URL('../rules/house.yaml', import.meta.url))

// Only id, file, line and message: the engine's JSON carries the line of code, which may hold a secret.
// The path always comes out with /: on Windows the engine returns it with \, and the scan compares it with git's file list.
export function summarizeRules(json) {
  return (json.results ?? []).map((a) => ({ rule: a.check_id.split('.').pop(), file: a.path.replaceAll('\\', '/'), line: a.start.line, message: a.extra?.message ?? '' }))
}

export function runRules(engine, targets) {
  if (!engine) return { status: 'skipped: semgrep/opengrep not installed (brew install semgrep)', findings: [] }
  const existing = targets.filter((a) => existsSync(a))
  if (!existing.length) return { status: 'ran', findings: [] }
  const r = spawnSync(engine, ['scan', '--config', RULES, '--json', '--metrics=off', '--quiet', ...existing], { encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 })
  if (![0, 1].includes(r.status)) return { status: `skipped: ${engine} failed (exit ${r.status})`, findings: [] }
  return { status: 'ran', findings: summarizeRules(JSON.parse(r.stdout)) }
}
