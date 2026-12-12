#!/usr/bin/env node
// PreToolUse (Edit|Write): zápis do súborov s kľúčmi a do workflowov sa zablokuje.
import { readInput } from './lib.mjs';

const input = readInput();
const p = String(input.tool_input?.file_path ?? input.tool_input?.notebook_path ?? '').replace(/\\/g, '/');
if (!p) process.exit(0);

const base = p.split('/').pop();
const reasons = [];
if (/^\.env(\..*)?$/i.test(base) && !/\.(example|sample|template)$/i.test(base)) {
  reasons.push('súbor s nastaveniami a kľúčmi (.env)');
}
if (/\.(pem|key|p12|pfx|keystore|jks)$/i.test(base) || /^id_(rsa|ed25519|ecdsa)(\.pub)?$/i.test(base) || /(^|[._-])(secrets?|credentials?)([._-]|$)/i.test(base)) {
  reasons.push('súbor s kľúčmi alebo prihlasovacími údajmi');
}
if (/(^|\/)\.github\/workflows\//.test(p)) {
  reasons.push('workflow v .github/workflows (zmena len so schválením majiteľky)');
}
if (!reasons.length) process.exit(0);

process.stderr.write(
  `Zápis do ${base} je zablokovaný: ${reasons.join('; ')}. ` +
  'Nezapisuj kľúče ani tokeny do repozitára. Ak je zmena naozaj potrebná, vysvetli to majiteľke v chate a požiadaj o výslovné áno; ' +
  'zmenu potom urobí ona sama alebo ju povolí.\n'
);
process.exit(2);
