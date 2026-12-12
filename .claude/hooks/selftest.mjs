#!/usr/bin/env node
// Samotest hooks: zámerné porušenia a bežná práca, len so vymyslenými hodnotami.
// Spustenie: node .claude/hooks/selftest.mjs
import { spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const run = (script, input, cwd) => spawnSync('node', [join(here, script)], { input: JSON.stringify(input), cwd, encoding: 'utf8' });
const decision = (r) => { try { return JSON.parse(r.stdout).hookSpecificOutput.permissionDecision; } catch { return 'none'; } };

// pomocný repozitár na vetve a commity
const repo = mkdtempSync(join(tmpdir(), 'hooks-'));
const g = (...a) => spawnSync('git', a, { cwd: repo, encoding: 'utf8' });
g('init', '-q', '-b', 'main'); g('config', 'user.email', 'test@example.com'); g('config', 'user.name', 't');
writeFileSync(join(repo, 'a.txt'), 'x\n'); g('add', '.'); g('commit', '-qm', 'init'); g('checkout', '-qb', 'feature');

let fail = 0;
const t = (name, ok) => { console.log(`${ok ? 'OK  ' : 'CHYBA'} ${name}`); if (!ok) fail++; };
const bash = (command, cwd = repo) => ({ hook_event_name: 'PreToolUse', tool_name: 'Bash', cwd, tool_input: { command } });

// 1. stráž príkazov: musí sa opýtať
for (const c of [
  'git push origin main', 'git push origin HEAD:main', 'git push -u origin feature:main',
  'gh pr merge 12 --squash', 'gh api -X PUT repos/o/r/pulls/12/merge -f merge_method=squash',
  'git push origin --delete feature', 'git push origin :feature', 'git branch -D feature',
  'gh workflow run pin.yml', 'gh api -X POST repos/o/r/actions/workflows/1/dispatches -f ref=main',
  'psql -h db -c "select 1"', 'supabase db push', 'ls && git push origin main',
]) t(`stráž pýta potvrdenie: ${c}`, decision(run('guard-bash.mjs', bash(c))) === 'ask');
// bežná práca prejde ticho
for (const c of [
  'git push -u origin feature', 'git status', 'npm run check', 'git commit -m "oprava"', 'git checkout -b nova-vetva',
  'gh pr create --title x', 'git push origin claude-hooks-pilot', 'ls tests',
]) t(`bežný príkaz prejde: ${c}`, decision(run('guard-bash.mjs', bash(c))) === 'none');
// holý push z main sa pýta, z vetvy nie
g('checkout', '-q', 'main');
t('holý `git push` z main sa pýta', decision(run('guard-bash.mjs', bash('git push'))) === 'ask');
g('checkout', '-q', 'feature');
t('holý `git push` z vetvy prejde', decision(run('guard-bash.mjs', bash('git push'))) === 'none');

// 2. chránené súbory: exit 2
const edit = (file_path) => ({ hook_event_name: 'PreToolUse', tool_name: 'Write', cwd: repo, tool_input: { file_path } });
for (const f of ['/x/.env', '/x/.env.local', '/x/server.key', '/x/cert.pem', '/x/secrets.json', '/x/credentials.json', '/x/.github/workflows/ci.yml'])
  t(`zápis zablokovaný: ${f}`, run('protect-files.mjs', edit(f)).status === 2);
for (const f of ['/x/web/crm.mjs', '/x/tests/a.test.mjs', '/x/.env.example', '/x/README.md', '/x/.claude/settings.json'])
  t(`zápis prejde: ${f}`, run('protect-files.mjs', edit(f)).status === 0);
t('správa pre Claude vysvetľuje dôvod', /zablokovaný/.test(run('protect-files.mjs', edit('/x/.env')).stderr));

// 3. sken tajných údajov pred commitom (vymyslené hodnoty skladané za behu)
const stage = (text) => { writeFileSync(join(repo, 'b.txt'), text + '\n'); g('add', 'b.txt'); };
const fake = { key: 'sk-' + 'a1B2c3D4e5F6g7H8i9J0k1L2', pat: 'ghp_' + 'A1b2C3d4E5f6G7h8I9j0K1l2M3n4O5p6Q7', mail: 'jana.novakova' + '@gmail.com', jwt: ['eyJ' + 'hbGciOiJIUzI1', 'eyJzdWIiOiIx' + 'MjM0NTY3', 'abcDEF123' + '456ghiJKL'].join('.') };
const commit = (cmd = 'git commit -m "test"') => decision(run('scan-secrets.mjs', bash(cmd)));
stage(`const k = "${fake.key}";`); t('commit s kľúčom sk-… sa zablokuje', commit() === 'deny');
stage(`token ${fake.pat}`); t('commit s GitHub tokenom sa zablokuje', commit() === 'deny');
stage(`kontakt ${fake.mail}`); t('commit s e-mailom sa zablokuje', commit() === 'deny');
stage(`jwt ${fake.jwt}`); t('commit s JWT sa zablokuje', commit() === 'deny');
stage('-----BEGIN ' + 'PRIVATE KEY-----'); t('commit so súkromným kľúčom sa zablokuje', commit() === 'deny');
stage('klientka@example.com a lady.fitness.he@gmail.com'); t('vymyslený e-mail a firemná adresa prejdú', commit() === 'none');
stage('const total = 12; // bežný kód'); t('bežný commit prejde', commit() === 'none');
stage(`const k = "${fake.key}";`); t('iný príkaz ako commit sa neskenuje', decision(run('scan-secrets.mjs', bash('git status'))) === 'none');

// 4. automatická kontrola: Stop s poistkou proti zacykleniu
const bad = mkdtempSync(join(tmpdir(), 'chk-'));
const sh = (...a) => spawnSync(a[0], a.slice(1), { cwd: bad, encoding: 'utf8' });
sh('git', 'init', '-q'); writeFileSync(join(bad, 'package.json'), JSON.stringify({ scripts: { check: 'node -e "process.exit(1)"' } })); writeFileSync(join(bad, 'f.txt'), 'x');
const stop = (active) => run('run-check.mjs', { hook_event_name: 'Stop', cwd: bad, stop_hook_active: active }, bad);
t('Stop blokuje, keď kontrola zlyhá', (() => { try { return JSON.parse(stop(false).stdout).decision === 'block'; } catch { return false; } })());
t('Stop sa druhýkrát nezacyklí (stop_hook_active)', stop(true).stdout === '' && stop(true).status === 0);
writeFileSync(join(bad, 'package.json'), JSON.stringify({ scripts: { check: 'node -e "process.exit(0)"' } }));
t('Stop pustí, keď je kontrola zelená', stop(false).stdout === '');
const post = (p) => run('run-check.mjs', { hook_event_name: 'PostToolUse', cwd: bad, tool_input: { file_path: p } }, bad);
t('PostToolUse preskočí súbor mimo web/tests/scripts', post('/x/README.md').stdout === '');

console.log(fail ? `\n${fail} test(ov) zlyhalo` : '\nVšetky testy hooks prešli');
process.exit(fail ? 1 : 0);
