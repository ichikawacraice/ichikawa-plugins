#!/usr/bin/env node
// Fills the empty names of a variables.env without ever printing a value.
// Usage: node fill-env.mjs <variables.env> [--from-env] [source .env files...]
import { chmodSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const ENTRY = /^\s*(?:export\s+)?([A-Za-z_]\w*)\s*=[ \t]*(.*)$/;

/** Entries of a .env text: name, value and the line where it starts. */
export function parseEnv(text) {
  const lines = text.split(/\r?\n/);
  const entries = [];
  for (let i = 0; i < lines.length; i++) {
    const m = lines[i].match(ENTRY);
    if (!m) continue;
    const start = i;
    let raw = m[2];
    const quote = raw[0];
    let value;
    if (quote === '"' || quote === "'" || quote === '`') {
      const closed = (s) => {
        for (let k = 1; k < s.length; k++) {
          if (quote === '"' && s[k] === '\\') k++;
          else if (s[k] === quote) return k;
        }
        return -1;
      };
      let end = closed(raw);
      while (end < 0 && i + 1 < lines.length) {
        raw += `\n${lines[++i]}`;
        end = closed(raw);
      }
      if (end < 0) { // the quote never closes: an ordinary character of a one-line value
        i = start;
        value = m[2].trim();
      } else {
        raw = raw.slice(0, end + 1);
        value = raw.slice(1, -1);
        if (quote === '"') value = value.replace(/\\([nr"\\])/g, (_, c) => ({ n: '\n', r: '\r' })[c] ?? c);
      }
    } else {
      value = raw.replace(/(^|\s)#.*$/, '').trim();
    }
    entries.push({ name: m[1], value, start });
  }
  return entries;
}

/** Written the way the environment's screen reads it: real line breaks inside quotes, escapes only as a last resort. */
export function format(value) {
  if (/^[\w.:/@%+=,~?&-]*$/.test(value)) return value;
  if (!value.includes("'")) return `'${value}'`;
  if (!/["\\]/.test(value)) return `"${value}"`;
  return `"${value.replace(/["\\]/g, '\\$&').replace(/\n/g, '\\n').replace(/\r/g, '\\r')}"`;
}

/**
 * Fills only what is empty. A name with different values in the sources stays empty: choosing is a decision.
 * sources: [{ label, entries: [{ name, value }] }]
 */
export function fill(target, sources) {
  const lines = target.split('\n');
  const report = { filled: [], kept: [], conflict: [], missing: [] };
  for (const { name, value, start } of parseEnv(target)) {
    if (value !== '') {
      report.kept.push({ name });
      continue;
    }
    const found = sources.flatMap((s) => s.entries.filter((e) => e.name === name && e.value !== '').slice(-1).map((e) => ({ ...e, label: s.label })));
    if (!found.length) report.missing.push({ name });
    else if (new Set(found.map((f) => f.value)).size > 1) report.conflict.push({ name, from: found.map((f) => f.label) });
    else {
      lines[start] = `${name}=${format(found[0].value)}`;
      report.filled.push({ name, from: [found[0].label] });
    }
  }
  return { text: lines.join('\n'), report };
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const [file, ...files] = args.filter((a) => a !== '--from-env');
  const fromEnv = args.includes('--from-env');
  if (!file || (!files.length && !fromEnv)) {
    console.error('Usage: node fill-env.mjs <variables.env> [--from-env] [source .env files...]');
    process.exit(2);
  }
  const sources = files.map((f) => ({ label: f, entries: parseEnv(readFileSync(f, 'utf8')) }));
  if (fromEnv) sources.push({ label: 'this session', entries: Object.entries(process.env).map(([name, value]) => ({ name, value })) });
  const { text, report } = fill(readFileSync(file, 'utf8'), sources);
  writeFileSync(file, text);
  chmodSync(file, 0o600);
  for (const [status, items] of Object.entries(report)) {
    for (const { name, from } of items) console.log(`${status}\t${name}${from ? `\t${from.join(' | ')}` : ''}`);
  }
}
