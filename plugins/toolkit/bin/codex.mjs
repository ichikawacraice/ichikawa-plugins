#!/usr/bin/env node
// Codex install/update for the toolkit: the Codex marketplace plugins, plus the skill subsets
// Codex cannot express (strict:false entries of the Claude marketplace), cloned into
// ~/.agents/vendor/<owner>-<repo> and linked into ~/.agents/skills.
import { execFileSync } from 'node:child_process';
import { existsSync, lstatSync, readFileSync, readdirSync, readlinkSync, mkdirSync, symlinkSync, unlinkSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, dirname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const MARKETPLACE = 'ichikawa-plugins';
const DEFAULT_SOURCE = 'ichikawacraice/ichikawa-plugins';
const readJson = (file) => JSON.parse(readFileSync(file, 'utf8'));

export const readSubset = (root) => readJson(join(root, '.claude-plugin/marketplace.json')).plugins
  .filter((p) => p.strict === false)
  .map((p) => ({ url: p.source.url, path: p.source.path, skills: p.skills }));

export const readCodexPlugins = (root) => readJson(join(root, '.agents/plugins/marketplace.json')).plugins.map((p) => p.name);

const vendorName = (url) => url.replace(/\.git$/, '').split('/').slice(-2).join('-');

// state: { home, source, codexPlugins: string[], subset: {url,path,skills}[], vendors: string[],
//          links: { [name]: string (symlink target) | null (anything that is not a symlink) } }
export function codexPlan({ home, source, codexPlugins, subset, vendors, links }) {
  const vendorRoot = join(home, '.agents/vendor');
  const skillsDir = join(home, '.agents/skills');
  const inVendor = (target) => resolve(skillsDir, target).startsWith(vendorRoot + sep);
  const steps = [{ kind: 'marketplace', target: source }];
  for (const name of codexPlugins) steps.push({ kind: 'plugin', target: `${name}@${MARKETPLACE}` });

  const wanted = new Map();
  for (const { url, path, skills } of subset) {
    const dir = join(vendorRoot, vendorName(url));
    // shortcut: one sparse path per repo; two entries on the same repo would need `sparse-checkout add`.
    if (!steps.some((s) => s.target === dir)) {
      steps.push(vendors.includes(basename(dir)) ? { kind: 'pull', target: dir } : { kind: 'clone', target: dir, url, path });
    }
    for (const skill of skills) wanted.set(basename(skill), join(dir, path, skill));
  }
  for (const [name, from] of wanted) {
    const current = links[name];
    if (current === undefined || (current !== null && inVendor(current) && resolve(skillsDir, current) !== from)) {
      steps.push({ kind: 'link', target: join(skillsDir, name), from });
    }
  }
  for (const [name, current] of Object.entries(links)) {
    if (current !== null && inVendor(current) && !wanted.has(name)) steps.push({ kind: 'unlink', target: join(skillsDir, name) });
  }
  return steps;
}

function readState(home, source, root) {
  const vendorRoot = join(home, '.agents/vendor');
  const skillsDir = join(home, '.agents/skills');
  const links = {};
  for (const name of existsSync(skillsDir) ? readdirSync(skillsDir) : []) {
    const p = join(skillsDir, name);
    links[name] = lstatSync(p).isSymbolicLink() ? readlinkSync(p) : null;
  }
  return {
    home, source, links,
    codexPlugins: readCodexPlugins(root),
    subset: readSubset(root),
    vendors: existsSync(vendorRoot) ? readdirSync(vendorRoot) : [],
  };
}

function run(cmd, args) {
  console.log(`$ ${cmd} ${args.join(' ')}`);
  execFileSync(cmd, args, { stdio: 'inherit' });
}

function main(argv) {
  const mode = argv[0];
  if (mode !== 'install' && mode !== 'update') {
    console.error('usage: codex.mjs install|update [--source <owner/repo|local path>]');
    return 2;
  }
  const i = argv.indexOf('--source');
  const source = i > -1 ? argv[i + 1] : DEFAULT_SOURCE;
  for (const bin of ['git', 'codex']) {
    try { execFileSync(bin, ['--version'], { stdio: 'ignore' }); } catch {
      console.error(`${bin} not found`);
      return 1;
    }
  }
  const home = homedir();
  const root = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
  const state = readState(home, source, root);
  for (const step of codexPlan(state)) {
    if (step.kind === 'marketplace') {
      // A local marketplace is read live; `upgrade` only works for git ones.
      if (mode === 'install') run('codex', ['plugin', 'marketplace', 'add', source]);
      else if (!existsSync(source)) run('codex', ['plugin', 'marketplace', 'upgrade', MARKETPLACE]);
    } else if (step.kind === 'plugin') {
      run('codex', ['plugin', 'add', step.target]); // re-adding installs the marketplace's current version
    } else if (step.kind === 'clone') {
      mkdirSync(dirname(step.target), { recursive: true });
      run('git', ['clone', '--depth', '1', '--filter=blob:none', '--sparse', step.url, step.target]);
      run('git', ['-C', step.target, 'sparse-checkout', 'set', step.path]);
    } else if (step.kind === 'pull') {
      run('git', ['-C', step.target, 'pull', '--ff-only']);
    } else if (step.kind === 'link') {
      mkdirSync(dirname(step.target), { recursive: true });
      if (state.links[basename(step.target)] !== undefined) unlinkSync(step.target); // plan only relinks vendor symlinks
      console.log(`link ${step.target} -> ${step.from}`);
      symlinkSync(step.from, step.target);
    } else if (step.kind === 'unlink') {
      console.log(`unlink ${step.target}`);
      unlinkSync(step.target);
    }
  }
  for (const { skills } of state.subset) {
    for (const name of skills.map((s) => basename(s))) {
      const current = state.links[name];
      if (current === null || (current && !resolve(home, '.agents/skills', current).startsWith(join(home, '.agents/vendor') + sep))) {
        console.warn(`skip ${name}: ~/.agents/skills/${name} is not ours (remove it to get the toolkit's version)`);
      }
    }
  }
  return 0;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) process.exitCode = main(process.argv.slice(2));
