import test from 'node:test';
import assert from 'node:assert/strict';
import {purchaseLine,packageSummary} from '../web/crm-purchase.mjs';
import {packageBlock} from '../web/crm-checkin.mjs';
import {entitlementView,profileItems,packageView} from '../web/crm-client-view.mjs';
const offer={usable_from:'2027-01-01',start_months:3,contents:[{name:'Osobný tréning',units:2,months:null},{name:'2-mesačná permanentka',units:null,months:2}]};
const item={id:'a0000000-0000-4000-8000-000000000001',catalogue_fingerprint:'a'.repeat(64),requires_customer:true,package:offer};
const buyer={customer_id:'80000000-0000-4000-8000-000000000001'};
test('a package line needs a client and is sold one at a time',()=>{
 assert.equal(purchaseLine(item,'services',1,buyer).quantity,'1');
 assert.throws(()=>purchaseLine(item,'services',2,buyer));
 assert.throws(()=>purchaseLine(item,'services',1,{customer_id:null}));
});
test('the sale card names the content and the first day of use',()=>{
 assert.deepEqual(packageSummary(offer),['Obsahuje: Osobný tréning × 2, 2-mesačná permanentka','Využívanie od 1. 1. 2027, prvý vstup najneskôr do 3 mesiacov od nákupu.']);
});
const terms={name:'MOTIVÁCIA',usable_from:'2027-01-01',not_yet_usable:false,start_by:'2027-02-28',start_expired:false};
test('package entitlements are blocked before the first day and after a missed start',()=>{
 assert.equal(packageBlock({}),null);
 assert.equal(packageBlock({package:terms}),null);
 assert.equal(packageBlock({package:{...terms,not_yet_usable:true}}),'Využitie od 1. 1. 2027');
 assert.equal(packageBlock({package:{...terms,start_expired:true}}),'Nezačaté do 28. 2. 2027');
});
test('the client profile shows which package an entitlement came from',()=>{
 const e={status:'ENABLED',type_at_purchase:'VISIT_COUNT',included_units_at_purchase:'2',consumed:'0',service_name:'Osobný tréning',package:{...terms,not_yet_usable:true}};
 const view=entitlementView(e,'2026-11-28');
 assert.equal(view.tone,'neutral');
 assert.match(view.chip,/^Využitie od /);
 assert.deepEqual(view.rows.at(-1),['Z balíčka','MOTIVÁCIA']);
});
const part=(n,o={})=>({id:'e'+n,status:'ENABLED',service_id:'s'+n,service_name:'Služba '+n,type_at_purchase:'VISIT_COUNT',included_units_at_purchase:'1',consumed:'0',opening_used_units:'0',activated_on:'2026-12-22',expires_on:null,...o,package:{name:'Balíček PREMENA',usable_from:'2027-01-01',not_yet_usable:false,start_by:'2027-03-22',start_expired:false,key:'k1',part:n,bought_on:'2026-12-22',started:false,...o.package}});
test('parts of one package are one profile item; two packages with the same name stay apart',()=>{
 const single={...part(9),package:undefined},other=part(1,{id:'o1',package:{key:'k2'}}),list=[part(2),single,other,part(1,{consumed:'1'})];
 const items=profileItems(list,'2027-01-10');
 assert.deepEqual(items.map(i=>i.group?.map(e=>e.id)??i.entitlement.id),[['e2','e1'],'e9',['o1']]);
 // older server without a key: separate items as before
 assert.deepEqual(profileItems([part(1,{package:{key:undefined}}),part(2,{package:{key:undefined}})],'2027-01-10').map(i=>i.entitlement?.id),['e1','e2']);
 // nothing left, cancelled or not started in time: not listed
 for(const o of [{consumed:'1'},{status:'CANCELLED'},{package:{start_expired:true}}])assert.deepEqual(profileItems([part(1,o),part(2,o)],'2027-04-10'),[]);
});
test('a package box: time pass first, equal parts merged, used-up part stays, short service names',()=>{
 const m=n=>part(n,{service_id:'m',service_name:'Meranie tela'}),pass=o=>part(4,{type_at_purchase:'TIME_ACCESS',included_units_at_purchase:null,activated_on:null,service_name:'Mesačná permanentka',...o});
 const parts=[m(6),part(1,{service_name:'Lady Fitness START — onboarding produkt',opening_used_units:'1'}),m(5),pass()];
 const v=packageView(parts,'2027-01-10');
 assert.deepEqual(v.rows.map(r=>[r.name,r.value,r.off]),[['Mesačná permanentka','začne 1. vstupom',false],['Lady Fitness START','Využité',true],['Meranie tela','2 z 2',false]]);
 assert.equal(v.chip,'Platný');assert.equal(v.note,'Kúpený 22. 12. 2026 · prvá návšteva najneskôr 22. 3. 2027');
 assert.equal(packageView([part(1,{package:{not_yet_usable:true}})],'2026-12-24').chip,'Využitie od 1. 1. 2027');
 const begun=expires_on=>packageView([pass({activated_on:'2027-01-05',expires_on,package:{started:true}}),m(5)],'2027-02-01');
 assert.equal(begun('2027-02-20').rows[0].value,'do 19. 2. 2027');assert.equal(begun('2027-02-20').note,'Kúpený 22. 12. 2026');
 assert.equal(begun('2027-02-06').tone,'warning');
 assert.deepEqual([begun('2027-02-01').rows[0].value,begun('2027-02-01').rows[0].off,begun('2027-02-01').tone],['Vypršala 31. 1. 2027',true,'success']);
});
