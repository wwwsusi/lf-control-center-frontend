#!/usr/bin/env node
// PreToolUse (Bash, len `git commit`): sken pridaných riadkov na kľúče, tokeny a e-maily.
import { readInput, pre, git } from './lib.mjs';

const input = readInput();
const cmd = String(input.tool_input?.command ?? '');
const cwd = input.cwd || process.cwd();
if (!/\bgit\s+(?:-[^\s]+\s+)*commit\b/.test(cmd)) process.exit(0);

const withAll = /\bgit\s+commit\b[^|;\n]*\s-[a-zA-Z]*a/.test(cmd) || /--all\b/.test(cmd);
const diff = git(['diff', '--cached', '-U0', '--no-color'], cwd) + (withAll ? git(['diff', '-U0', '--no-color'], cwd) : '');
const added = diff.split('\n').filter((l) => l.startsWith('+') && !l.startsWith('+++'));

const ALLOWED_EMAILS = new Set(['lady.fitness.he@gmail.com', 'noreply@anthropic.com']);
const ALLOWED_DOMAINS = /@(?:example\.(?:com|org|sk)|test|localhost|crm\.test|users\.noreply\.github\.com)$/i;
const patterns = [
  [/-----BEGIN [A-Z ]*PRIVATE KEY-----/, 'súkromný kľúč'],
  [/\bsk-(?:ant-|proj-|live-|test-)?[A-Za-z0-9_-]{20,}/, 'API kľúč (sk-...)'],
  [/\bgh[pousr]_[A-Za-z0-9]{30,}|\bgithub_pat_[A-Za-z0-9_]{30,}/, 'GitHub token'],
  [/\bAKIA[0-9A-Z]{16}\b/, 'AWS kľúč'],
  [/\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/, 'JWT token'],
  [/\b(?:api[_-]?key|secret|token|passw(?:or)?d)\b\s*[:=]\s*['"][A-Za-z0-9+\/_=.-]{16,}['"]/i, 'priradenie kľúča alebo hesla'],
];
const hits = [];
for (const line of added) {
  for (const [re, label] of patterns) if (re.test(line)) hits.push(label);
  for (const m of line.matchAll(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g)) {
    const e = m[0].toLowerCase();
    if (!ALLOWED_EMAILS.has(e) && !ALLOWED_DOMAINS.test(e)) hits.push('e-mailová adresa');
  }
}
if (!hits.length) process.exit(0);

const uniq = [...new Set(hits)].join(', ');
pre('deny', `Commit zablokovaný: v pridaných riadkoch je ${uniq}. Repozitár je verejný, skutočné kľúče, tokeny, e-maily ani údaje klientok tam nepatria. Nahraď to vymyslenou hodnotou (napr. klientka@example.com) a skús znova.`);
