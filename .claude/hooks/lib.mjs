// Spoločné pomôcky pre hooks (len Node, žiadne ďalšie programy).
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

export function readInput() {
  let raw = '';
  try { raw = readFileSync(0, 'utf8'); } catch { raw = ''; }
  try { return JSON.parse(raw || '{}'); } catch { return {}; }
}

export function pre(decision, reason) {
  process.stdout.write(JSON.stringify({
    hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: decision, permissionDecisionReason: reason },
  }));
  process.exit(0);
}

export function git(args, cwd) {
  try { return execFileSync('git', args, { cwd, stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 20e6 }).toString(); } catch { return ''; }
}
