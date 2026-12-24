#!/usr/bin/env node
// PreToolUse (Bash): when the session opens a PR, names the skills the changed files call for and the session never
// called. Warns and never blocks (measured on 22/12/2026 in Izanagi: 16 of 19 workers opened the first PR without
// calling the verification skill, and each worker merges its own PR, so nobody else notices).
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { calledSkills } from './session-start.mjs';

// At a command position, so a grep or a text that mentions it doesn't match.
const OPENS_PR = /(?:^|[;&|(])\s*gh\s+pr\s+create\b/m;
const BASE = /\s(?:--base|-B)[\s=]+["']?([\w./-]+)/;
const RULES = [
  { skill: 'superpowers:verification-before-completion', files: /\.(?:[cm]?[jt]sx?|vue|svelte|py|gd|sql|css|scss|html|sh)$/ },
  { skill: 'toolkit:ui-tests', files: /\.(?:tsx|jsx|vue|svelte)$/ },
  { skill: 'toolkit:safe-migrations', files: /(?:^|\/)migrations\/.*\.sql$/ },
];
const EXAMPLES = 3;

const git = (cwd, ...args) => execFileSync('git', args, { cwd, encoding: 'utf8', timeout: 5000, stdio: ['ignore', 'pipe', 'ignore'] }).trim();

/** Files that differ from where the branch left the trunk, uncommitted ones included: the same command may commit them. */
function changedFiles(cwd, command) {
  for (const base of [command.match(BASE)?.[1], 'develop', 'main'].filter(Boolean)) {
    try {
      const start = git(cwd, 'merge-base', `origin/${base}`, 'HEAD');
      return [git(cwd, 'diff', '--name-only', start), git(cwd, 'ls-files', '--others', '--exclude-standard')].join('\n').split('\n').filter(Boolean);
    } catch { /* no such trunk, or not a repo */ }
  }
  return [];
}

async function warning({ cwd, transcript_path: transcript, tool_input: { command = '' } = {} }) {
  if (!cwd || !transcript || !OPENS_PR.test(command)) return null;
  const files = changedFiles(cwd, command);
  const wanted = RULES.map(({ skill, files: pattern }) => ({ skill, hits: files.filter((f) => pattern.test(f)) })).filter(({ hits }) => hits.length);
  if (!wanted.length) return null;
  const called = await calledSkills(transcript);
  const missing = wanted.filter(({ skill }) => !called.includes(skill));
  if (!missing.length) return null;
  const list = missing.map(({ skill, hits }) => `- \`${skill}\`: ${hits.slice(0, EXAMPLES).join(', ')}${hits.length > EXAMPLES ? ` and ${hits.length - EXAMPLES} more` : ''}`);
  return `This PR changes files that call for skills this session has not called:\n${list.join('\n')}\nBefore merging, call each one that applies and do what it asks; if one doesn't apply, say why in the PR body. This is a warning: the PR was not blocked.`;
}

try {
  const additionalContext = await warning(JSON.parse(readFileSync(0, 'utf8') || '{}'));
  if (additionalContext) process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName: 'PreToolUse', additionalContext } }));
} catch (err) {
  process.stderr.write(`toolkit pr-skills: ${err.message}\n`); // a broken hook must not stop the PR
}
