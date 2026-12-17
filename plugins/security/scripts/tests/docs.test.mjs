import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const read = (rel) => readFileSync(new URL(`../../${rel}`, import.meta.url), 'utf8')

test('format and commands speak the same language', () => {
  const format = read('format.md')
  for (const mark of ['🔴', '🟠', '🟡', '⚪', 'fix before merge', 'fix before the next deploy']) assert.ok(format.includes(mark), mark)
  for (const cmd of ['commands/review.md', 'commands/scan.md']) {
    const text = read(cmd)
    assert.ok(text.includes('${CLAUDE_PLUGIN_ROOT}/format.md'), cmd)
    assert.ok(text.includes('--check'), cmd)
    assert.match(text, /light.*medium.*deep/s, cmd)
  }
  // The hook decides "high finding" from the verdict text.
  assert.match(read('scripts/standalone.mjs'), /fix before \(merge\|the next deploy\)/)
})
