import { test } from 'node:test';
import assert from 'node:assert/strict';
import { decidir } from '../hooks/laco-sem-prazo.mjs';

const bash = (command, extra = {}) => ({ tool_name: 'Bash', tool_input: { command, ...extra } });
const L = '/private/tmp/claude-501/x/scratchpad/gate.log';

// Os dois fundos que a dona IZA-F624 deixou vivos em 01/12 (4h28 depois do build acabar).
const REAIS = [
  `L=${L}; until grep -q '^exit=' $L; do sleep 15; done; tail -1 $L`,
  `until ! ps -axo command | grep "na-fila" | grep -v grep | grep -q "shared build"; do sleep 10; done; tail -30 ${L}`,
];

test('os dois laços reais da F624 são recusados, com o comando certo na mensagem', () => {
  for (const c of REAIS) {
    const motivo = decidir(bash(c, { run_in_background: true }));
    assert.match(motivo ?? '', /sem prazo/, c);
    assert.match(motivo, /timeout 600/);
    assert.match(motivo, /Monitor/);
  }
});

test('while true e while sleep sem prazo também são recusados', () => {
  for (const c of [
    'while true; do curl -s localhost:3000 && break; sleep 2; done',
    'while sleep 5; do date; done',
    'while ! test -f pronto\ndo\n  sleep 3\ndone',
  ]) assert.match(decidir(bash(c)) ?? '', /sem prazo/, c);
});

test('laço com prazo passa: timeout por fora, contador, SECONDS', () => {
  for (const c of [
    `timeout 600 bash -c 'until grep -q "^exit=" ${L}; do sleep 15; done'; tail -1 ${L}`,
    `gtimeout -k 5 600 sh -c "until test -f pronto; do sleep 5; done"`,
    'i=0; until curl -sf localhost:3000; do i=$((i+1)); [ $i -ge 60 ] && exit 1; sleep 2; done',
    'for i in $(seq 60); do curl -sf localhost:3000 && break; sleep 2; done',
    'fim=$((SECONDS+600)); while [ $SECONDS -lt $fim ]; do test -f pronto && break; sleep 5; done',
  ]) assert.equal(decidir(bash(c)), null, c);
});

test('o que não é laço de espera passa', () => {
  for (const c of [
    // O kill da F624: `while read` termina com a entrada, e o sleep está fora do laço.
    'kill 14736 14757; sleep 2; pgrep -f vitest | while read p; do lsof -a -p $p -d cwd -Fn | grep -q ecstatic && echo "vivo $p"; done; echo ok',
    'while IFS= read -r l; do echo "$l"; sleep 1; done < lista.txt',
    'git log --grep "until done" -n 3',
    'echo "while x; do sleep 1; done" > nota.md',
  ]) assert.equal(decidir(bash(c)), null, c);
  assert.equal(decidir({ tool_name: 'Edit', tool_input: { command: REAIS[0] } }), null);
});

test('timeout dentro da condição não conta como prazo do laço', () => {
  assert.match(decidir(bash('until timeout 5 curl -sf localhost:3000; do sleep 2; done')) ?? '', /sem prazo/);
});

test('bash -c sem timeout por fora é olhado por dentro; heredoc é dado e passa', () => {
  assert.match(decidir(bash(`nohup bash -c 'until test -f pronto; do sleep 5; done' &`)) ?? '', /sem prazo/);
  const heredoc = "cat > t.test.mjs <<'FIM'\nconst c = 'until x; do sleep 1; done';\nwhile true; do sleep 1; done\nFIM\nnode --test t.test.mjs";
  assert.equal(decidir(bash(heredoc)), null);
  assert.match(decidir(bash(`${heredoc}\nwhile true; do sleep 1; done`)) ?? '', /sem prazo/);
});
