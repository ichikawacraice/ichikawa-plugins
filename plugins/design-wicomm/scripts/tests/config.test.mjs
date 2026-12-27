// The project configuration: the file under both names.
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { projectConfig, projectFile } from '../lib/config.mjs';

const temporaries = [];
after(() => temporaries.forEach((d) => rmSync(d, { recursive: true, force: true })));
const folder = () => {
  const d = realpathSync(mkdtempSync(join(tmpdir(), 'design-wicomm-config-')));
  temporaries.push(d);
  return d;
};
const write = (root, rel, obj) => {
  mkdirSync(join(root, rel, '..'), { recursive: true });
  writeFileSync(join(root, rel), typeof obj === 'string' ? obj : JSON.stringify(obj));
};

describe('the project file, under both names', () => {
  it('without a file, the name is the new one (it is what gets created)', () => {
    const r = folder();
    assert.equal(projectFile(r), join(r, 'design', 'design-system.json'));
  });

  it('with only the old one, the old one counts — a project that already has it does not need to rename', () => {
    const r = folder();
    write(r, 'design/wicomm.json', { pasta: 'web', densidade: 'site' });
    assert.equal(projectFile(r), join(r, 'design', 'wicomm.json'));
    const c = projectConfig(r);
    assert.equal(c.pasta, 'web');
    assert.equal(c.hasFile, true);
  });

  it('with both, the new one counts, and the old one sits under it: the new file does not erase what the old one says', () => {
    const r = folder();
    write(r, 'design/wicomm.json', { pasta: 'old', densidade: 'site', pecas: ['button'] });
    write(r, 'design/design-system.json', { pasta: 'new', pecas: ['button', 'card'] });
    const c = projectConfig(r);
    assert.equal(c.pasta, 'new');
    assert.equal(c.densidade, 'site');
    assert.deepEqual(c.pecas, ['button', 'card']);
    assert.equal(projectFile(r), join(r, 'design', 'design-system.json'));
  });
});
