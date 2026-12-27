import test from 'node:test';import assert from 'node:assert/strict';
import {filterClients,sortClients,statusKey,daysSince,unitsLeft} from '../web/crm-client-table.mjs';
import {membershipView} from '../web/crm-client-view.mjs';
const today='2026-11-10';
const row=(name,over={})=>({name,phone:'+421900000'+name.length,email:name.toLowerCase().replace(/\s/g,'')+'@x.test',membership:null,last_visit_on:null,owner_summary:{registered_on:'2026-01-01',total_spent_eur:'10.00'},...over});
const m=(over)=>({type:'VISIT_COUNT',activated_on:'2026-10-01',expires_on:'2027-03-01',included_units:'10',consumed:'3',...over});
const rows=[
 row('Anna Valid',{membership:m({}),last_visit_on:'2026-11-08',owner_summary:{registered_on:'2025-05-01',total_spent_eur:'250.50'}}),
 row('Berta Soon',{membership:m({expires_on:'2026-11-12'}),last_visit_on:'2026-10-01',owner_summary:{registered_on:'2026-03-01',total_spent_eur:'80.00'}}),
 row('Cecília Empty',{membership:m({consumed:'10'}),last_visit_on:'2026-08-01'}),
 row('Dana None',{membership:null,last_visit_on:null,owner_summary:{registered_on:'2026-11-01',total_spent_eur:'0.00'}}),
 row('Eva Unknown',{membership:undefined,last_visit_on:'2026-11-09'})
];
test('status key follows validity, exhaustion and absence',()=>{
 assert.deepEqual(rows.map(r=>statusKey(r.membership,today)),['active','soon','invalid','none','unknown']);
 assert.equal(unitsLeft(m({})),7);assert.equal(unitsLeft(m({type:'TIME_ACCESS'})),null);assert.equal(daysSince('2026-11-08',today),2);assert.equal(daysSince(null,today),null);
});
test('filters combine: text, status, last visit and minimum spent',()=>{
 const names=f=>filterClients(rows,{q:'',status:'',visit:'',minSpent:'',...f},today).map(r=>r.name);
 assert.equal(names({}).length,5);
 assert.deepEqual(names({q:'berta'}),['Berta Soon']);assert.deepEqual(names({q:'@x.test'}).length,5);
 assert.deepEqual(names({status:'invalid'}),['Cecília Empty']);assert.deepEqual(names({status:'none'}),['Dana None']);
 assert.deepEqual(names({visit:'7'}),['Anna Valid','Eva Unknown']);assert.deepEqual(names({visit:'over30'}),['Berta Soon','Cecília Empty']);assert.deepEqual(names({visit:'never'}),['Dana None']);
 assert.deepEqual(names({minSpent:'100'}),['Anna Valid']);assert.deepEqual(names({status:'active',visit:'7',minSpent:'100'}),['Anna Valid']);
 assert.deepEqual(names({minSpent:'abc'}).length,5);
});
test('sorting is stable, Slovak-aware and handles missing values',()=>{
 const by=(key,dir)=>sortClients(rows,key,dir,today).map(r=>r.name);
 assert.deepEqual(by('name',1),['Anna Valid','Berta Soon','Cecília Empty','Dana None','Eva Unknown']);assert.equal(by('name',-1)[0],'Eva Unknown');
 assert.equal(by('spent',-1)[0],'Anna Valid');assert.equal(by('last',-1)[0],'Eva Unknown');assert.deepEqual(by('status',1).slice(0,2),['Anna Valid','Berta Soon']);
});
test('the table and the cards show the last valid day, the same as the client profile',async()=>{
 const {readFile}=await import('node:fs/promises');const src=f=>readFile(new URL('../web/'+f,import.meta.url),'utf8');
 assert.ok((await src('crm-client-table.mjs')).includes('skDate(lastValidDay(m.expires_on))'));assert.ok((await src('crm.mjs')).includes("'Platí do '+skDate(lastValidDay(item.membership.expires_on))"));
});
test('a package that starts later is neither valid nor invalid, and shows no single number of entries',()=>{
 const pack={name:'Balíček IMPULZ',usable_from:'2027-01-01',not_yet_usable:true,start_by:'2027-02-10',start_expired:false},p=o=>m({type:'TIME_ACCESS',activated_on:null,expires_on:null,service_name:pack.name,package:{...pack,...o}});
 const v=membershipView(p({}),today);
 assert.deepEqual([v.tone,v.chip,v.rows[0][0]],['neutral','Využitie od 1. 1. 2027','Balíček IMPULZ']);assert.equal(statusKey(p({}),today),'waiting');
 assert.equal(statusKey(p({not_yet_usable:false}),today),'active');
 assert.equal(membershipView(p({not_yet_usable:false,start_expired:true}),today).chip,'Nezačatý do 10. 2. 2027');assert.equal(statusKey(p({not_yet_usable:false,start_expired:true}),today),'invalid');
 assert.equal(unitsLeft(m({package:pack})),null);
 assert.deepEqual(filterClients([row('A',{membership:p({})}),...rows],{status:'waiting'},today).map(r=>r.name),['A']);
});
test('money spent in the table, its filter and its order include paper purchases',()=>{
 const items=[row('Eva Papier',{owner_summary:{total_spent_eur:'0',paper_spent_eur:'227.00',paper_unpriced:'0'}}),row('Fero Iba CRM',{owner_summary:{total_spent_eur:'100.00',paper_spent_eur:'0',paper_unpriced:'0'}})];
 assert.deepEqual(filterClients(items,{q:'',status:'',visit:'',minSpent:'200'},'2026-11-10').map(i=>i.name),['Eva Papier']);
 assert.deepEqual(sortClients(items,'spent',-1,'2026-11-10').map(i=>i.name),['Eva Papier','Fero Iba CRM']);
});
