#!/usr/bin/env node
// PostToolUse (Edit|Write) a Stop: spustí `npm run check`.
// PostToolUse len upozorní; Stop nepustí „hotovo“, kým kontrola nie je zelená (s poistkou proti zacykleniu).
import { spawnSync } from 'node:child_process';
import { readInput, git } from './lib.mjs';

const input = readInput();
const cwd = input.cwd || process.cwd();
const event = input.hook_event_name || process.argv[2] || '';

if (event === 'PostToolUse') {
  const p = String(input.tool_input?.file_path ?? '').replace(/\\/g, '/');
  if (!/(^|\/)(web|tests|scripts)\/.+\.(mjs|js|css|html)$/.test(p)) process.exit(0);
}
if (event === 'Stop') {
  if (input.stop_hook_active) process.exit(0); // poistka: už raz sme blokovali, nezacykli sa
  if (!git(['status', '--porcelain'], cwd).trim()) process.exit(0); // nič sa nezmenilo
}

const r = spawnSync('npm', ['run', 'check', '--silent'], { cwd, encoding: 'utf8', timeout: 170000 });
if (r.status === 0) process.exit(0);

const out = `${r.stdout || ''}${r.stderr || ''}`.split('\n').filter((l) => /not ok|error|Error|fail|SyntaxError/i.test(l)).slice(0, 12).join('\n') || 'kontrola zlyhala';
const msg = `npm run check zlyhal. Oprav chybu a spusti ho znova pred hlásením „hotovo“.\n${out}`;
if (event === 'Stop') {
  process.stdout.write(JSON.stringify({ decision: 'block', reason: msg }));
} else {
  process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName: 'PostToolUse', additionalContext: msg } }));
}
process.exit(0);
