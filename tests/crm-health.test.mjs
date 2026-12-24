import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {healthState,mountHealth,HEALTH_EVERY,HEALTH_RETRY,HEALTH_TIMEOUT} from '../web/crm-header-info.mjs';
const html=fs.readFileSync(new URL('../web/crm.html',import.meta.url),'utf8'),js=fs.readFileSync(new URL('../web/crm.mjs',import.meta.url),'utf8');
const good={ok:true,json:async()=>({ok:true,configured:true})};
function setup(answer,{online=()=>true,visible=()=>true}={}){
 const root={dataset:{},textContent:''},timers=[],calls=[];let time=0;
 const health=mountHealth({root,online,visible,clock:()=>time,setTimer:(fn,ms)=>{const t={fn,ms,on:true};timers.push(t);return t;},clearTimer:t=>{if(t)t.on=false;},fetchImpl:async(url,opt)=>{calls.push([url,opt]);return answer({advance:ms=>{time+=ms;}});}});
 return {root,health,calls,pending:()=>timers.filter(t=>t.on)};
}
test('green, slow and failed answers map to the right state; only the second failure in a row is red',()=>{
 assert.equal(healthState({answered:true,healthy:true,ms:300}),'ok');
 assert.equal(healthState({answered:true,healthy:true,ms:6000}),'slow');
 assert.equal(healthState({failures:1}),'retry');
 assert.equal(healthState({failures:2}),'unreachable');
 assert.equal(healthState({answered:true,failures:2}),'fault');
 assert.equal(healthState({online:false,answered:true,healthy:true}),'offline');
});
test('a healthy check is green, carries no session cookie and is repeated every three minutes',async()=>{
 const t=setup(()=>good);assert.equal(t.root.textContent,'Overujem…');await t.health.check();
 assert.deepEqual([t.root.dataset.tone,t.root.textContent],['success','Funguje']);
 assert.equal(t.calls[0][0],'/api/health');assert.equal(t.calls[0][1].credentials,'omit');assert.equal(t.calls[0][1].cache,'no-store');
 assert.deepEqual(t.pending().map(x=>x.ms),[HEALTH_EVERY]);
});
test('a failure is yellow with a quick retry, then red, and turns green again after recovery',async()=>{
 let up=false;const t=setup(()=>{if(!up)throw Error('down');return good;});
 await t.health.check();assert.equal(t.root.dataset.tone,'warning');assert.deepEqual(t.pending().map(x=>x.ms),[HEALTH_RETRY]);
 await t.health.check();assert.deepEqual([t.root.dataset.tone,t.root.textContent],['danger','Nedá sa spojiť']);assert.deepEqual(t.pending().map(x=>x.ms),[HEALTH_EVERY]);
 up=true;await t.health.check();assert.equal(t.root.dataset.tone,'success');
});
test('a server that answers but is not set up, or answers with an error, is never green',async()=>{
 for(const reply of [{ok:true,json:async()=>({ok:true,configured:false})},{ok:false},{ok:true,json:async()=>{throw Error('not json');}}]){
  const t=setup(()=>reply);await t.health.check();await t.health.check();assert.equal(t.root.textContent,'CRM má poruchu');assert.equal(t.root.dataset.tone,'danger');
 }
});
test('no request while offline or while the page is hidden; a hanging request has a time limit',async()=>{
 const off=setup(()=>good,{online:()=>false});await off.health.check();assert.equal(off.root.textContent,'Bez internetu');assert.equal(off.calls.length,0);
 const hidden=setup(()=>good,{visible:()=>false});await hidden.health.check();assert.equal(hidden.calls.length,0);assert.equal(hidden.pending().length,0);
 const hang=setup(()=>new Promise(()=>{}));hang.health.check();assert.deepEqual(hang.pending().map(x=>x.ms),[HEALTH_TIMEOUT]);
});
test('the light replaces the old "CRM · pripojené" text and stays outside the status line with messages',()=>{
 assert.match(html,/id="crm-health"[^>]*data-tone="neutral"[\s\S]*id="crm-status"/);
 assert.ok(!js.includes('CRM · pripojené'));
});
