import { test } from 'node:test';
import assert from 'node:assert/strict';
import { globSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = join(import.meta.dirname, '..', '..', '..');
const files = globSync(['plugins/*/commands/*.md', 'plugins/*/skills/*/SKILL.md'], { cwd: ROOT });

// The terminal shows `argument-hint` beside the command; the desktop app was reported to show only the description.
test('a command that takes options shows them in argument-hint and at the start of its description', () => {
  assert.ok(files.length > 20, `found only ${files.length} files: the scan got lost`);
  const withOptions = [];
  for (const file of files) {
    const [, frontmatter, ...body] = readFileSync(join(ROOT, file), 'utf8').split(/^---$/m);
    const hint = frontmatter.match(/^argument-hint: "(.+)"$/m)?.[1];
    if (!hint) {
      assert.ok(!body.join('').includes('$ARGUMENTS'), `${file} reads $ARGUMENTS and has no argument-hint`);
      continue;
    }
    withOptions.push(file);
    assert.ok(frontmatter.includes(`\ndescription: '${hint} `), `${file}: the description must start with ${hint}`);
  }
  assert.ok(withOptions.includes('plugins/toolkit/skills/handoff/SKILL.md'));
});
