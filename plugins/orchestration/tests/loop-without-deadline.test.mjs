import { test } from 'node:test';
import assert from 'node:assert/strict';
import { decide } from '../hooks/loop-without-deadline.mjs';

const bash = (command, extra = {}) => ({ tool_name: 'Bash', tool_input: { command, ...extra } });
const L = '/private/tmp/claude-501/x/scratchpad/gate.log';

// The two background tasks owner IZA-F624 left alive on 01/12 (4h28 after the build finished).
const REAL = [
  `L=${L}; until grep -q '^exit=' $L; do sleep 15; done; tail -1 $L`,
  `until ! ps -axo command | grep "in-queue" | grep -v grep | grep -q "shared build"; do sleep 10; done; tail -30 ${L}`,
];

test("F624's two real loops are refused, with the right command in the message", () => {
  for (const c of REAL) {
    const reason = decide(bash(c, { run_in_background: true }));
    assert.match(reason ?? '', /without a deadline/, c);
    assert.match(reason, /timeout 600/);
    assert.match(reason, /Monitor/);
  }
});

test('while true and while sleep without a deadline are refused too', () => {
  for (const c of [
    'while true; do curl -s localhost:3000 && break; sleep 2; done',
    'while sleep 5; do date; done',
    'while ! test -f ready\ndo\n  sleep 3\ndone',
  ]) assert.match(decide(bash(c)) ?? '', /without a deadline/, c);
});

test('a loop with a deadline passes: outer timeout, counter, SECONDS', () => {
  for (const c of [
    `timeout 600 bash -c 'until grep -q "^exit=" ${L}; do sleep 15; done'; tail -1 ${L}`,
    `gtimeout -k 5 600 sh -c "until test -f ready; do sleep 5; done"`,
    'i=0; until curl -sf localhost:3000; do i=$((i+1)); [ $i -ge 60 ] && exit 1; sleep 2; done',
    'for i in $(seq 60); do curl -sf localhost:3000 && break; sleep 2; done',
    'end=$((SECONDS+600)); while [ $SECONDS -lt $end ]; do test -f ready && break; sleep 5; done',
  ]) assert.equal(decide(bash(c)), null, c);
});

test("what isn't a wait loop passes", () => {
  for (const c of [
    // F624's kill: `while read` ends with the input, and the sleep is outside the loop.
    'kill 14736 14757; sleep 2; pgrep -f vitest | while read p; do lsof -a -p $p -d cwd -Fn | grep -q ecstatic && echo "alive $p"; done; echo ok',
    'while IFS= read -r l; do echo "$l"; sleep 1; done < list.txt',
    'git log --grep "until done" -n 3',
    'echo "while x; do sleep 1; done" > note.md',
  ]) assert.equal(decide(bash(c)), null, c);
  assert.equal(decide({ tool_name: 'Edit', tool_input: { command: REAL[0] } }), null);
});

test("a timeout inside the condition doesn't count as the loop's deadline", () => {
  assert.match(decide(bash('until timeout 5 curl -sf localhost:3000; do sleep 2; done')) ?? '', /without a deadline/);
});

test('bash -c without an outer timeout is looked into; a heredoc is data and passes', () => {
  assert.match(decide(bash(`nohup bash -c 'until test -f ready; do sleep 5; done' &`)) ?? '', /without a deadline/);
  const heredoc = "cat > t.test.mjs <<'END'\nconst c = 'until x; do sleep 1; done';\nwhile true; do sleep 1; done\nEND\nnode --test t.test.mjs";
  assert.equal(decide(bash(heredoc)), null);
  assert.match(decide(bash(`${heredoc}\nwhile true; do sleep 1; done`)) ?? '', /without a deadline/);
});
