import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {todayStripModel,openTaskCount} from '../web/crm-today-strip.mjs';

const today={day:{visits_completeness:'COMPLETE'},summary:{people:12}};
const drafts={items:[{status:'DRAFT'},{status:'CONFIRMED'},{status:'DRAFT'}],next:null};

test('reception row shows visits and unfinished sales; tasks chip is hidden without a source',()=>{
 const m=todayStripModel({today,checkouts:drafts});
 assert.deepEqual(m.map(c=>[c.key,c.value]),[['visits','12'],['sales','2']]);
 assert.equal(m[0].note,'');assert.equal(m[1].attention,true);
});
test('incomplete day data is flagged, a failed read shows a dash and never a guess',()=>{
 const m=todayStripModel({today:{day:{visits_completeness:'PARTIAL'},summary:{people:3}},checkouts:null});
 assert.match(m[0].note,/neúplné/);assert.equal(m[1].value,null);
 assert.equal(todayStripModel({today:null,checkouts:null})[0].value,null);
});
test('a further page of unfinished sales is shown as "N+"',()=>{
 assert.equal(todayStripModel({today,checkouts:{items:[{status:'DRAFT'}],next:'x'}})[1].value,'1+');
});
test('tasks chip appears only when asked for; it counts open tasks only',()=>{
 const r={dashboard:{items:[{kind:'task',fields:{task_status:'to-do'}},{kind:'task',fields:{task_status:'PREBIEHA'}},{kind:'task',fields:{task_status:'done'}},{kind:'campaign',fields:{}}]}};
 assert.equal(openTaskCount(r),2);assert.equal(openTaskCount({}),null);
 assert.equal(todayStripModel({today,checkouts:drafts,tasks:2})[2].value,'2');
 assert.equal(todayStripModel({today,checkouts:drafts,tasks:null})[2].value,null);
});
test('home wires the row with the existing views only',()=>{
 const js=fs.readFileSync(new URL('../web/crm.mjs',import.meta.url),'utf8');
 assert.ok(js.includes("heading('Recepcia');purchase=mountTodayStrip("));
 const mod=fs.readFileSync(new URL('../web/crm-today-strip.mjs',import.meta.url),'utf8');
 assert.ok(!/method|POST|body:\s*\{\s*action/.test(mod),'read-only');
});
