import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { testsNotice } from '../hooks/session-start.mjs';

function repo({ pkg, claude } = {}) {
  const root = mkdtempSync(join(tmpdir(), 'repo-'));
  mkdirSync(join(root, '.git'));
  mkdirSync(join(root, 'src', 'deep'), { recursive: true });
  if (pkg) writeFileSync(join(root, 'package.json'), JSON.stringify(pkg));
  if (claude) writeFileSync(join(root, 'CLAUDE.md'), claude);
  return root;
}

test("testsNotice asks for the affected-tests command only in a project with tests and a CLAUDE.md that doesn't declare it", () => {
  const without = repo({ pkg: { scripts: { test: 'vitest run' } }, claude: '# Project\\nnpm test runs everything' });
  assert.match(testsNotice(join(without, 'src', 'deep')), /orchestration:lean-tests/);
  assert.equal(testsNotice(repo({ pkg: { scripts: { test: 'vitest run' } }, claude: '- Affected tests: `pnpm test:affected`' })), null);
  assert.equal(testsNotice(repo({ pkg: { scripts: { test: 'echo "Error: no test specified" && exit 1' } } })), null);
  assert.equal(testsNotice(repo({ pkg: { scripts: { build: 'tsc' } } })), null);
  assert.equal(testsNotice(repo()), null);
  assert.equal(testsNotice(mkdtempSync(join(tmpdir(), 'loose-'))), null);
});
