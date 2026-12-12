#!/usr/bin/env node
// PreToolUse (Bash): príkazy, na ktoré treba výslovné áno majiteľky, sa nespustia potichu.
import { readInput, pre, git } from './lib.mjs';

const input = readInput();
const cmd = String(input.tool_input?.command ?? '');
const cwd = input.cwd || process.cwd();
if (!cmd) process.exit(0);

const branch = git(['rev-parse', '--abbrev-ref', 'HEAD'], cwd).trim();
const rules = [
  [/\bgit\s+push\b[^|;&\n]*\b(?:origin\s+)?(?:HEAD:|[^\s:]+:)?(?:refs\/heads\/)?(?:main|master)\b/, 'push do main'],
  [/\bgit\s+push\s*(?:-[a-zA-Z-]+\s*)*(?:origin\s*)?(?:$|[|;&\n])/, null], // holý push: rozhoduje vetva nižšie
  [/\bgh\s+pr\s+merge\b/, 'zlúčenie PR'],
  [/\bgh\s+api\b[^|;\n]*\/pulls\/\d+\/merge\b/, 'zlúčenie PR cez API'],
  [/\bgit\s+push\b[^|;\n]*(?:--delete\b|\s-d\b|\s:[^\s:]+)/, 'zmazanie vetvy na GitHube'],
  [/\bgit\s+branch\b[^|;\n]*\s-D\b/, 'zmazanie vetvy (git branch -D)'],
  [/\bgh\s+api\b[^|;\n]*-X\s*DELETE\b[^|;\n]*\/git\/refs\//i, 'zmazanie vetvy cez API'],
  [/\bgh\s+workflow\s+run\b|\bgh\s+api\b[^|;\n]*\/dispatches\b|\bgh\s+run\s+(?:approve|rerun)\b/, 'spustenie alebo schválenie workflowu (pin)'],
  [/\b(?:supabase|psql|pg_dump|pg_restore)\b|\bdb\s+(?:push|reset)\b/, 'príkaz na databázu'],
];

for (const [re, label] of rules) {
  if (!re.test(cmd)) continue;
  if (label === null) {
    if (branch === 'main' || branch === 'master') {
      pre('ask', 'Push z vetvy main: pravidlo hovorí, že do main sa nepushuje. Pokračuj len s výslovným áno majiteľky.');
    }
    continue;
  }
  pre('ask', `Vyžaduje výslovné áno majiteľky v chate: ${label}. Opýtaj sa jej a pokračuj až po odpovedi.`);
}
process.exit(0);
