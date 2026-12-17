import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';

const ROOT = join(import.meta.dirname, '..', '..', '..');
const TEST_FOLDERS = /(^|\/)(tests?)(\/|$)/;
const TEST_FILE = /\.(test|serial)\.(mjs|ts|tsx)$/;

function testFiles(folder) {
  return readdirSync(folder, { withFileTypes: true }).flatMap((e) => {
    const path = join(folder, e.name);
    if (e.isDirectory()) return e.name === 'node_modules' || e.name === 'fixtures' ? [] : testFiles(path);
    // With `/`: on Windows relative returns `\` and the regex expects `/`.
    const rel = relative(ROOT, path).replaceAll('\\', '/');
    return TEST_FILE.test(e.name) && TEST_FOLDERS.test(rel) ? [rel] : [];
  });
}

test('a test server asks for port 0 instead of drawing one (a draw collides between sessions and lands on 5060, which fetch refuses)', () => {
  const all = testFiles(join(ROOT, 'plugins'));
  assert.ok(all.length > 20, `found only ${all.length} test files: the scan got lost`);
  const breaking = all
    .filter((rel) => readFileSync(join(ROOT, rel), 'utf8').split('\n').some((l) => /port/i.test(l) && /Math\.random\(\)/.test(l)));
  assert.deepEqual(breaking, []);
});
