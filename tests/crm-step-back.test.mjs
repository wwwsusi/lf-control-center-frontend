import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const js=fs.readFileSync(new URL('../web/crm.mjs',import.meta.url),'utf8'),html=fs.readFileSync(new URL('../web/crm.html',import.meta.url),'utf8');
test('header "Späť" goes one screen back and is wired next to the automatic logout, which stays',()=>{
 assert.match(html,/<button id="crm-step-back"[^>]*hidden>Späť<\/button>/);
 assert.ok(js.includes("byId('crm-step-back').addEventListener('click',navBack)"));
 assert.ok(js.includes('crm-session-idle')&&html.includes('id="crm-idle-timer"')&&html.includes('id="crm-logout"'));
});
test('"Späť" does not run while an unconfirmed write exists and the list is cleared on every wipe',()=>{
 const back=js.match(/function navBack\(\)\{[\s\S]*?\n\}/)[0];
 assert.ok(back.indexOf('pendingWrite()')>0&&back.indexOf('pendingWrite()')<back.indexOf('navStack.pop()'));
 assert.match(js,/function wipe\([^)]*\)\{navClear\(\);/);
});
