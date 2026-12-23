import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {todaySummaryModel,todayRows,TODAY_COLUMNS} from '../web/crm-report-view.mjs';

const summary={people:9,visits:10,single_entry:3,multisport:2,entitlement:5,passes:[{name:'Mesačná permanentka',count:3},{name:'10-vstupová permanentka',count:2}],services:[{name:'Mesačná permanentka',count:2}],services_total:2,products:[{name:'PRO8',count:2},{name:'Uterák',count:1}],products_total:3};

test('day summary boxes: three numbers, entry types, passes, products and services',()=>{
 const m=todaySummaryModel(summary);
 assert.deepEqual(m.tiles,[['Ľudia dnes vo fitku',9],['Predané služby',2],['Predané produkty',3]]);
 assert.match(m.note,/Vstupov spolu: 10/);
 assert.deepEqual(m.sections.map(s=>s.title),['Jednorazové vstupy','Cvičili na permanentku','Predané produkty','Predané služby']);
 assert.deepEqual(m.sections[0].rows,[['Jednorazové vstupy',3],['MultiSport vstupy',2]]);
 assert.deepEqual(m.sections[1].rows,[['Mesačná permanentka',3],['10-vstupová permanentka',2]]);
 assert.deepEqual(m.sections[2].rows,[['PRO8',2],['Uterák',1]]);
});

test('empty day shows zeros and friendly texts; an older server without a summary shows nothing',()=>{
 const m=todaySummaryModel({people:0,visits:0,single_entry:0,multisport:0,entitlement:0,passes:[],services:[],services_total:0,products:[],products_total:0});
 assert.deepEqual(m.sections[0].rows,[['Jednorazové vstupy',0],['MultiSport vstupy',0]]);
 assert.equal(m.note,'');assert.equal(m.sections[1].rows.length,0);assert.ok(m.sections[1].empty);
 assert.equal(todaySummaryModel(undefined),null);assert.equal(todaySummaryModel({}),null);
});

test('the today screen renders the summary above the day controls',async()=>{
 const js=await fs.readFile(new URL('../web/crm.mjs',import.meta.url),'utf8');
 assert.match(js,/function showTodaySummary\(summary\)/);
 assert.ok(js.indexOf('showTodaySummary(data.summary)')<js.indexOf("mode:'day',day,date:data.date"),'summary comes before the day controls');
});

test('records table: one row per record with Prague time, client, amount and state; no payment column',()=>{
 assert.deepEqual(TODAY_COLUMNS,['Čas','Typ','Klientka','Záznam','Suma','Stav']);
 const rows=todayRows([
  {type:'VISIT',time:'2026-11-27T07:05:00Z',status:'POSTED',client:'Anna Nováková',known:true,customer_id:'11111111-1111-4111-8111-111111111111',detail:'10-vstupová permanentka',total:null},
  {type:'VISIT',time:'2026-11-27T07:10:00Z',status:'POSTED',client:null,known:false,detail:'MultiSport',total:null},
  {type:'SALE',time:'2026-11-27T08:00:00Z',status:'CONFIRMED',client:null,known:true,detail:'Uterák',total:'3.50'},
  {type:'SALE',time:'2026-11-27T09:00:00Z',status:'CANCELLED',client:null,known:false,detail:'Tyčinky',total:'1.00'}]);
 assert.deepEqual(rows[0].cells.slice(0,4),['08:05','Vstup','Anna Nováková','10-vstupová permanentka']);
 assert.ok(rows.every(r=>r.cells.length===6));
 assert.equal(rows[1].cells[2],'Bez mena');
 assert.equal(rows[2].cells[2],'Klientka');
 assert.match(rows[2].cells[4],/3,50/);
 assert.equal(rows[3].cells[5],'Zrušený');assert.equal(rows[3].cancelled,true);
 assert.equal(rows[0].customerId,'11111111-1111-4111-8111-111111111111','a record with a client id can open the profile');
 assert.deepEqual(rows.slice(1).map(r=>r.customerId),[null,null,null],'no id, no link');
 assert.equal(todayRows(undefined),null);
});

test('today turnover tile appears only when the server sends it, right after the people tile',()=>{
 const withTurnover=todaySummaryModel({...summary,turnover:'123.40'});
 assert.equal(withTurnover.tiles.length,4);
 assert.equal(withTurnover.tiles[1][0],'Dnešný obrat');
 assert.match(withTurnover.tiles[1][1],/123,40/);
 assert.equal(todaySummaryModel(summary).tiles.length,3);
 assert.equal(todaySummaryModel({...summary,turnover:'abc'}).tiles.length,3);
});

test('day records carry their kind and an unfinished flag for the filters',()=>{
 const rows=todayRows([{type:'SALE',time:'2026-12-12T13:49:00Z',status:'CONFIRMED',client:null,known:false,detail:'Voda',total:'1.50'},{type:'SALE',time:'2026-12-12T12:00:00Z',status:'DRAFT',client:null,known:false,detail:'Karta',total:'20.00'},{type:'VISIT',time:'2026-12-12T11:00:00Z',status:'POSTED',client:null,known:false,detail:'Jednorazový vstup'}]);
 assert.deepEqual(rows.map(r=>[r.kind,r.unfinished]),[['SALE',false],['SALE',true],['VISIT',false]]);
});
