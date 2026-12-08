import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';
const js=fs.readFileSync(new URL('../web/crm.mjs',import.meta.url),'utf8');
test('R1 keeps permanentky off: no permanentka card, the scan/search banner stays on the arrival screen',()=>{
 assert.match(js,/const PERMANENTKY_ENABLED=false;/);
 assert.ok(!js.includes("choice('Má permanentku'"),'no separate permanentka card');
 assert.match(js,/if\(!PERMANENTKY_ENABLED&&arrivalIntent==='visit'\)content\.append\(passBanner\(\)\);/);
});
