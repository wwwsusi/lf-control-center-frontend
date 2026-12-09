import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';
const js=fs.readFileSync(new URL('../web/crm.mjs',import.meta.url),'utf8');
test('both arrival tiles open the same "Kto je to?" screen (LF-TASK-122)',()=>{
 assert.match(js,/function admissions\(\)\{arrival\('visit'\);\}/);
 assert.match(js,/function shopping\(\)\{arrival\('shop'\);\}/);
 assert.match(js,/heading\('Kto je to\?'\)/);
 assert.ok(!js.includes("heading('Ako vstupuje?')")&&!js.includes("heading('Kto nakupuje?')"),'old per-tile screens are gone');
 assert.ok(js.includes("heading('Kto je to?');content.firstChild.before(node('p',arrivalIntent==='shop'?'Prišla nakupovať':'Prišla cvičiť','crm-arrival-activity'));"),'activity name above the question');
 assert.match(js,/visitFlow=arrivalIntent==='visit';cartFlow=arrivalIntent==='shop';customerSearch\(\);/);
});
test('without registration always offers the same three choices and returns to the question',()=>{
 const walk=js.slice(js.indexOf('function walkIn(){'),js.indexOf('\n',js.indexOf('function walkIn(){')));
 for(const t of ["choice('Jednorazový vstup'","choice('MultiSport'","choice('Jednorazový nákup'"])assert.ok(walk.includes(t),t);
 assert.ok(!walk.includes('arrivalIntent==='),'choices do not depend on the tile');
 assert.ok(walk.includes("button('Späť',()=>arrival(arrivalIntent))"));
 assert.ok(walk.includes('purchase?.hasPending?.()'));
});
