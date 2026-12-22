import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { context, projectSlug, MEMORY_LINES } from '../hooks/session-start.mjs';

function setup({ transcript = [], memoryLines = 0 }) {
  const projects = mkdtempSync(join(tmpdir(), 'toolkit-ss-'));
  const cwd = mkdtempSync(join(tmpdir(), 'toolkit-cwd-')); // outside git: its own folder is the project
  const dir = join(projects, projectSlug(cwd));
  mkdirSync(join(dir, 'memory'), { recursive: true });
  const transcriptPath = join(dir, 's.jsonl');
  writeFileSync(transcriptPath, transcript.map((e) => JSON.stringify(e)).join('\n'));
  if (memoryLines) writeFileSync(join(dir, 'memory', 'MEMORY.md'), Array.from({ length: memoryLines }, (_, i) => `- m${i}`).join('\n') + '\n');
  return { cwd, transcript_path: transcriptPath };
}
const skillCall = (skill) => ({ message: { content: [{ type: 'tool_use', name: 'Skill', input: { skill } }] } });
const typed = (name) => ({ message: { content: `<command-name>/${name}</command-name>` } });

test('after a summary: lists each called skill once, typed plugin skills included, built-in commands and escaped mentions left out', async () => {
  const input = setup({ transcript: [skillCall('superpowers:brainstorming'), skillCall('orca-cli'), skillCall('superpowers:brainstorming'), typed('toolkit:lean-tests'), typed('compact'), { message: { content: 'call "name":"Skill" later' } }] });
  const text = await context({ ...input, source: 'compact' });
  assert.match(text, /`superpowers:brainstorming`, `orca-cli`, `toolkit:lean-tests`\./);
  assert.doesNotMatch(text, /compact`/);
});

test('a plain start does not list skills; nothing to say means no output', async () => {
  const input = setup({ transcript: [skillCall('orca-cli')] });
  assert.equal(await context({ ...input, source: 'startup' }), '');
  assert.equal(await context({ ...setup({}), source: 'compact' }), '');
});

test('MEMORY.md over the loaded limit gets the warning, at the limit it does not', async () => {
  assert.equal(await context({ ...setup({ memoryLines: MEMORY_LINES }), source: 'startup' }), '');
  assert.match(await context({ ...setup({ memoryLines: MEMORY_LINES + 4 }), source: 'startup' }), /has 204 lines/);
});
