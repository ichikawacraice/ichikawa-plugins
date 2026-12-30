import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { findSecrets, problems, publish, repoIsPublic } from '../skills/project-handoff/scripts/publish.mjs';

const ID = ['-c', 'user.name=t', '-c', 'user.email=t@example.com'];
const git = (cwd, ...args) => execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();

function folderWith(root, name, files) {
  const folder = join(root, name);
  for (const [file, text] of Object.entries(files)) {
    mkdirSync(dirname(join(folder, file)), { recursive: true });
    writeFileSync(join(folder, file), text);
  }
  return folder;
}

function setup(t) {
  const root = mkdtempSync(join(tmpdir(), 'handoff-test-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const remote = join(root, 'remote.git');
  const repo = join(root, 'repo');
  git(root, 'init', '-q', '--bare', '-b', 'main', remote);
  git(root, 'init', '-q', '-b', 'main', repo);
  git(repo, 'config', 'user.name', 't');
  git(repo, 'config', 'user.email', 't@example.com');
  writeFileSync(join(repo, 'code.js'), '1\n');
  git(repo, 'add', '.');
  git(repo, ...ID, 'commit', '-q', '-m', 'code');
  git(repo, 'remote', 'add', 'origin', remote);
  git(repo, 'push', '-q', 'origin', 'main');
  return { root, remote, repo };
}

test('publishes a branch without shared history and leaves the working tree alone', (t) => {
  const { root, remote, repo } = setup(t);
  writeFileSync(join(repo, 'unsaved.js'), 'work in progress\n');
  git(repo, 'add', 'unsaved.js');
  const folder = folderWith(root, 'a', { 'HANDOFF.md': 'one\n', 'PROJECT.md': 'p\n', 'memory/MEMORY.md': 'm\n' });
  publish({ repo, folder, isPublic: false });
  assert.equal(git(remote, 'ls-tree', '-r', '--name-only', 'handoff'), 'HANDOFF.md\nPROJECT.md\nmemory/MEMORY.md');
  assert.throws(() => git(remote, 'merge-base', 'main', 'handoff'));
  assert.equal(git(repo, 'status', '--short'), 'A  unsaved.js');
  assert.equal(git(repo, 'branch', '--show-current'), 'main');
});

test('a second handoff replaces the content and keeps the first in the history', (t) => {
  const { root, remote, repo } = setup(t);
  publish({ repo, folder: folderWith(root, 'a', { 'HANDOFF.md': 'one\n', 'memory/old.md': 'x\n' }), isPublic: false });
  const second = folderWith(root, 'b', { 'HANDOFF.md': 'two\n' });
  assert.equal(publish({ repo, folder: second, isPublic: false }).changed, true);
  assert.equal(git(remote, 'ls-tree', '-r', '--name-only', 'handoff'), 'HANDOFF.md');
  assert.equal(git(remote, 'rev-list', '--count', 'handoff'), '2');
  assert.equal(publish({ repo, folder: second, isPublic: false }).changed, false);
  assert.equal(git(remote, 'rev-list', '--count', 'handoff'), '2');
});

test('in a public repository only HANDOFF.md goes out', (t) => {
  const { root, remote, repo } = setup(t);
  const folder = folderWith(root, 'a', { 'HANDOFF.md': 'one\n', 'PROJECT.md': 'p\n', 'memory/MEMORY.md': 'm\n' });
  assert.throws(() => publish({ repo, folder, isPublic: true }), /PROJECT\.md: the repository is public[\s\S]*memory\/MEMORY\.md: the repository is public/);
  assert.equal(git(remote, 'branch', '--list', 'handoff'), '');
});

test('visibility that GitHub did not confirm counts as public', () => {
  const answers = (gh) => (cmd) => (cmd === 'git' ? { stdout: 'https://github.com/me/app.git\n' } : gh);
  assert.equal(repoIsPublic('.', answers({ status: 0, stdout: 'true\n' })), false);
  assert.equal(repoIsPublic('.', answers({ status: 0, stdout: 'false\n' })), true);
  assert.equal(repoIsPublic('.', answers({ status: 1, stdout: '' })), true);
  assert.equal(repoIsPublic('.', answers({ status: null, stdout: undefined, error: new Error('no gh') })), true);
});

test('refuses secrets and stray files, without printing the value', (t) => {
  const { root } = setup(t);
  const key = ['sk', 'live', 'a1b2c3d4e5f6g7h8i9'].join('_');
  const folder = folderWith(root, 'a', { 'HANDOFF.md': `ok\nKEY=${key}\n`, '.env': 'A=1\n' });
  const found = problems(folder, false).join('\n');
  assert.match(found, /HANDOFF\.md:2: looks like a Stripe key/);
  assert.match(found, /\.env: not a handoff file/);
  assert.ok(!found.includes(key));
  assert.deepEqual(findSecrets('STRIPE_KEY: in the Stripe dashboard, https://dashboard.stripe.com/apikeys'), []);
  assert.deepEqual(findSecrets('postgres://<user>:<password>@host/db'), []);
});

test('the template carries the entry steps, for an account that does not have the kit yet', () => {
  const templates = readFileSync(join(import.meta.dirname, '../skills/project-handoff/references/templates.md'), 'utf8');
  const skill = readFileSync(join(import.meta.dirname, '../skills/project-handoff/SKILL.md'), 'utf8');
  assert.match(skill, /siga a seção "Entering"/);
  assert.match(templates, /^## Entering/m);
});
