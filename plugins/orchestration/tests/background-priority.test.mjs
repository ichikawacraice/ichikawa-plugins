import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sessionAncestor, lower } from '../hooks/background-priority.mjs';

const TABLE = `
  1     0 /sbin/launchd
 500     1 /Applications/Claude.app/Contents/MacOS/Claude
 600   500 /Applications/Claude.app/Contents/Helpers/disclaimer
 700   600 /Users/x/Library/Application Support/Claude/claude-code/2.1.331/abc/claude.app/Contents/MacOS/claude
 800   700 /bin/sh
 900   800 node
`;

test('finds the claude process climbing the tree, not the Claude app nor the disclaimer', () => {
  assert.equal(sessionAncestor(TABLE, 900), 700);
  assert.equal(sessionAncestor(TABLE, 600), null, 'there is no session above the session');
  assert.equal(sessionAncestor('', 900), null);
});

test('lowers the session with renice 10, without taskpolicy -b; off the Mac or switched off, nothing', () => {
  const calls = [];
  const exec = (cmd, args) => { calls.push([cmd, ...args].join(' ')); return cmd === 'ps' ? TABLE.replace(' 900   800', ` ${process.pid}   800`) : ''; };
  assert.equal(lower({ env: {}, platform: 'darwin', exec }), 700);
  assert.deepEqual(calls.slice(1), ['renice 10 -p 700']);
  calls.length = 0;
  assert.equal(lower({ env: {}, platform: 'linux', exec }), null);
  assert.equal(lower({ env: { ICHIKAWA_NORMAL_PRIORITY: '1' }, platform: 'darwin', exec }), null);
  assert.equal(calls.length, 0);
});
