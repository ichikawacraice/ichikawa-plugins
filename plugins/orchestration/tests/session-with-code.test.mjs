import { test } from 'node:test';
import assert from 'node:assert/strict';
import { decide } from '../hooks/session-with-code.mjs';

const open = (input) => decide({ tool_name: 'mcp__ccd_session__start_session', tool_input: input });

test("opening a session without the item's code in the title is refused, with the missing command", () => {
  const reason = open({ initiation: 'user_asked', title: 'Remove the US$ 40 cost ceiling from the product', prompt: 'x' });
  assert.match(reason, /questions item new "Remove the US\$ 40 cost ceiling from the product"/);
  assert.match(reason, /SIG-F7 · /);
});

test("a title with the item's code passes, for any prefix", () => {
  assert.equal(open({ initiation: 'user_asked', title: 'IZA-F16 · Remove the cost ceiling', prompt: 'x' }), null);
  assert.equal(open({ initiation: 'own_initiative', title: 'ICH-F26 · AI bar', prompt: 'x' }), null);
});

test('starting an existing proposal (only proposal_id) passes: the title came from the proposal', () => {
  assert.equal(open({ proposal_id: 'task_f2c77cd2' }), null);
});

test('handing the task off to another session asks for the code too', () => {
  const reason = decide({ tool_name: 'mcp__ccd_session__hand_off_to_session', tool_input: { title: 'Parts batch', remaining_plan: 'x' } });
  assert.match(reason, /questions item new/);
  assert.equal(decide({ tool_name: 'mcp__ccd_session__hand_off_to_session', tool_input: { title: 'ICH-F27 · Batch', remaining_plan: 'x' } }), null);
});

test("other tools aren't this hook's business", () => {
  assert.equal(decide({ tool_name: 'SendMessage', tool_input: { to: 'x', message: 'no code' } }), null);
});
