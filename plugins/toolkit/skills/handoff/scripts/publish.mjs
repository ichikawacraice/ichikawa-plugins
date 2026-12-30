#!/usr/bin/env node
// Publishes a handoff folder to the `handoff` branch without touching the working tree.
// Usage, from inside the repository: node publish.mjs <folder>
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync, rmSync, realpathSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

export const BRANCH = 'handoff';
const ALLOWED = /^(HANDOFF\.md|PROJECT\.md|memory\/.+\.md)$/;
const PUBLIC_ALLOWED = /^HANDOFF\.md$/;

const SECRETS = [
  [/-----BEGIN [A-Z ]*PRIVATE KEY-----/, 'private key'],
  [/\beyJ[\w-]{10,}\.eyJ[\w-]{10,}\.[\w-]+/, 'JWT'],
  [/\b(?:gh[pousr]_\w{30,}|github_pat_\w{30,})/, 'GitHub token'],
  [/\bsk-[\w-]{20,}/, 'API key'],
  [/\b[sr]k_(?:live|test)_\w{16,}/, 'Stripe key'],
  [/\bsb_secret_[\w-]{16,}/, 'Supabase key'],
  [/\bAIza[\w-]{35}/, 'Google key'],
  [/\bAKIA[A-Z0-9]{16}\b/, 'AWS key'],
  [/\bxox[abprs]-[\w-]{10,}/, 'Slack token'],
  [/\bsntry[su]_[\w=+/-]{20,}/, 'Sentry token'],
  [/\b[a-z][a-z0-9+]*:\/\/[^\s:/@<>]+:[^\s@<>]{3,}@/i, 'password in a URL'],
];

export function findSecrets(text) {
  return text.split('\n').flatMap((line, i) =>
    SECRETS.filter(([re]) => re.test(line)).map(([, kind]) => ({ line: i + 1, kind })));
}

function listFiles(folder) {
  return readdirSync(folder, { recursive: true, withFileTypes: true })
    .filter((e) => !e.isDirectory())
    .map((e) => ({ name: relative(folder, join(e.parentPath, e.name)).split(sep).join('/'), regular: e.isFile() }));
}

/** Reasons not to publish; empty when the folder is fine. Never includes a secret's value. */
export function problems(folder, isPublic) {
  const files = listFiles(folder);
  const out = [];
  if (!files.some((f) => f.name === 'HANDOFF.md')) out.push('HANDOFF.md is missing');
  for (const { name, regular } of files) {
    if (!regular || !ALLOWED.test(name)) out.push(`${name}: not a handoff file`);
    else if (isPublic && !PUBLIC_ALLOWED.test(name)) out.push(`${name}: the repository is public (or its visibility is unknown); keep this file in the local folder`);
    else for (const s of findSecrets(readFileSync(join(folder, name), 'utf8'))) out.push(`${name}:${s.line}: looks like a ${s.kind}`);
  }
  return out;
}

export function publish({ repo, folder, isPublic, date = new Date() }) {
  const bad = problems(folder, isPublic);
  if (bad.length) throw new Error(`Nothing was published.\n${bad.map((b) => `- ${b}`).join('\n')}`);

  const temp = mkdtempSync(join(tmpdir(), 'handoff-'));
  const env = { ...process.env, GIT_INDEX_FILE: join(temp, 'index') };
  const git = (...args) => execFileSync('git', args, { cwd: repo, env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
  try {
    const remote = git('ls-remote', 'origin', `refs/heads/${BRANCH}`).split(/\s/)[0];
    if (remote) git('fetch', '--quiet', 'origin', `refs/heads/${BRANCH}`);

    for (const { name } of listFiles(folder)) {
      const blob = git('hash-object', '-w', '--no-filters', join(folder, name));
      git('update-index', '--add', '--cacheinfo', `100644,${blob},${name}`);
    }
    const tree = git('write-tree');
    if (remote && git('rev-parse', `${remote}^{tree}`) === tree) return { sha: remote, changed: false };

    const day = date.toISOString().slice(0, 16).replace('T', ' ');
    const parent = remote ? ['-p', remote] : [];
    const sha = git('commit-tree', tree, ...parent, '-m', `docs: handoff ${day} UTC [skip ci]`, '-m', 'This branch never gets a PR or a merge.');
    // Not forced: if another session published meanwhile, the push is refused.
    git('push', '--quiet', 'origin', `${sha}:refs/heads/${BRANCH}`);
    return { sha, changed: true };
  } finally {
    rmSync(temp, { recursive: true, force: true });
  }
}

/** Public unless GitHub says otherwise. */
export function repoIsPublic(repo, run = spawnSync) {
  const url = run('git', ['remote', 'get-url', 'origin'], { cwd: repo, encoding: 'utf8' }).stdout ?? '';
  const slug = url.trim().match(/([\w.-]+\/[\w.-]+?)(?:\.git)?\/?$/)?.[1];
  if (!slug) return true;
  const answer = run('gh', ['api', `repos/${slug}`, '--jq', '.private'], { cwd: repo, encoding: 'utf8' });
  return !(answer.status === 0 && answer.stdout.trim() === 'true');
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const folder = process.argv[2];
  if (!folder) {
    console.error('Usage: node publish.mjs <folder>');
    process.exit(2);
  }
  try {
    const isPublic = repoIsPublic(process.cwd());
    const { sha, changed } = publish({ repo: process.cwd(), folder, isPublic });
    console.log(`${changed ? 'Published' : 'Already up to date'}: ${BRANCH} at ${sha.slice(0, 7)} (${isPublic ? 'public' : 'private'} repository)`);
  } catch (error) {
    console.error(error.stderr?.toString().trim() || error.message);
    process.exit(1);
  }
}
