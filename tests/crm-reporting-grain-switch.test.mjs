import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs/promises';
const src=await fs.readFile(new URL('../web/crm-reporting.mjs',import.meta.url),'utf8');
test('one shared Dni/Týždne/Mesiace switch sits in the report bar for every section',()=>{
 assert.equal(src.split("label:'Dni'").length-1,1,'exactly one switch definition');
 assert.match(src,/period\.append\(monthLabel,weekLabel,form,grainSwitch\)/);
 assert.doesNotMatch(src,/salesGrain/);
});
test('sales sections without daily data fall back to weeks and say so',()=>{
 assert.match(src,/weeklyOnly=selectedSection==='sales'\|\|selectedSection==='catalogue'/);
 assert.match(src,/Predaj máme zapísaný len po týždňoch/);
});
