import test from 'node:test';
import assert from 'node:assert/strict';
import {clientAlert,renewalOffers,hasNameDay} from '../web/crm-client-alert.mjs';
import {runningFirst} from '../web/crm-checkin.mjs';
import {entitlementView} from '../web/crm-client-view.mjs';
const today='2027-02-10',customer={name:'Testovacia Klientka'};
const time=(expires_on,o={})=>({id:'t'+expires_on,service_id:'m1',service_name:'Mesačná permanentka',status:'ENABLED',type_at_purchase:'TIME_ACCESS',included_units_at_purchase:null,consumed:'0',opening_used_units:'0',activated_on:expires_on?'2027-01-11':null,expires_on,...o});
const visits=(consumed,o={})=>time('2027-06-01',{id:'v'+consumed,service_id:'v10',service_name:'10-vstupová permanentka',type_at_purchase:'VISIT_COUNT',included_units_at_purchase:'10',consumed:String(consumed),...o});
const title=list=>clientAlert({customer,entitlements:list},today)?.pass?.title??null;
test('time pass: warns in the last 7 days including today, with the last valid day',()=>{
 assert.equal(title([time('2027-02-18')]),null);
 assert.equal(title([time('2027-02-17')]),'Permanentka končí o 6 dní');
 assert.equal(title([time('2027-02-15')]),'Permanentka končí o 4 dni');
 assert.equal(title([time('2027-02-12')]),'Permanentka končí zajtra');
 assert.equal(title([time('2027-02-11')]),'Permanentka končí dnes');
 assert.equal(title([time('2027-02-10')]),null);
 assert.match(clientAlert({customer,entitlements:[time('2027-02-11')]},today).pass.detail,/platí do 10\.\s2\.\s2027\.$/);
});
test('the alert and the status chip follow the same rule',()=>{
 for(let d=10;d<=28;d++){const e=time('2027-02-'+d);assert.equal(title([e])!==null,entitlementView(e,today).tone==='warning',e.expires_on);}
});
test('counted pass: last two visits, visits used before CRM count too',()=>{
 assert.equal(title([visits(7)]),null);assert.equal(title([visits(8)]),'Zostávajú posledné 2 vstupy');
 assert.equal(title([visits(9)]),'Zostáva posledný vstup');assert.equal(title([visits(10)]),null);
 assert.equal(title([visits(1,{opening_used_units:'8'})]),'Zostáva posledný vstup');
 assert.equal(title([visits(2,{expires_on:'2027-02-13'})]),'Permanentka končí o 2 dni');
});
test('no offer when the next pass is already bought; a package only warns',()=>{
 const covered=clientAlert({customer,entitlements:[time(null),time('2027-02-12')]},today).pass;
 assert.equal(covered.covered,true);assert.equal(covered.entitlement,null);
 const pack=clientAlert({customer,entitlements:[time('2027-02-12',{package:{name:'Balíček IMPULZ'}})]},today).pass;
 assert.equal(pack.title,'Permanentka končí zajtra');assert.equal(pack.entitlement,null);
});
test('single services, package parts and cancelled passes are not passes to extend',()=>{
 assert.equal(title([visits(0,{included_units_at_purchase:'1',expires_on:'2027-02-12'})]),null);
 assert.equal(title([visits(2,{included_units_at_purchase:'3',package:{name:'Balíček IMPULZ'}})]),null);
 assert.equal(title([time('2027-02-12',{status:'CANCELLED'})]),null);
 assert.equal(clientAlert({customer,entitlements:undefined},today),null);
});
test('name day: first name only, accents do not matter, holidays never match',()=>{
 assert.equal(hasNameDay('Štefan Testovací','2026-12-26'),true);assert.equal(hasNameDay('stefan testovací','2026-12-26'),true);
 assert.equal(hasNameDay('Testovacia Štefan','2026-12-26'),false);assert.equal(hasNameDay('','2026-12-26'),false);
 assert.equal(hasNameDay('Deň','2027-01-01'),false);
 assert.deepEqual(clientAlert({customer:{name:'Daniela Testovacia'},entitlements:[]},'2027-01-03'),{nameday:true,pass:null});
});
const item=(id,price,pass,category='Dospelí',o={})=>({id,name:id,current_price_eur:price,category,pass,...o});
const T=n=>({type:'TIME_ACCESS',months:n}),V=n=>({type:'VISIT_COUNT',units:n}),choices={activation_choices:['PURCHASE_DATE','FIRST_USE']};
// Synthetic prices.
const catalogue=[item('m1','40.00',T(1),'Dospelí',choices),item('m2','78.00',T(2)),item('m3','108.00',T(3)),item('m6','200.00',T(6)),item('s1','30.00',T(1),'Študenti'),item('v10','50.00',V(10)),item('v15','60.00',V(15)),item('v30','120.00',V(30))];
test('offer: the same pass and the best value up to three times the size, from catalogue prices',()=>{
 const o=renewalOffers(time('2027-02-12'),catalogue);
 assert.deepEqual(o.map(x=>x.item.id),['m1','m3']);assert.equal(o[0].note,'Začne platiť až prvým vstupom');assert.match(o[1].note,/^Ušetrí 12,00\s€ za rovnaký čas$/);
 const v=renewalOffers(visits(9),catalogue);assert.deepEqual(v.map(x=>x.item.id),['v10','v15']);assert.match(v[1].note,/^4,00\s€ za vstup$/);
});
test('offer: another category is never mixed in; no sizes means the same pass only; nothing when it is not sold',()=>{
 assert.deepEqual(renewalOffers(time('2027-02-12',{service_id:'s1'}),catalogue).map(x=>x.item.id),['s1']);
 assert.deepEqual(renewalOffers(time('2027-02-12'),catalogue.map(({pass,...i})=>i)).map(x=>x.item.id),['m1']);
 assert.deepEqual(renewalOffers(time('2027-02-12',{service_id:'x'}),catalogue),[]);
});
test('visit tiles: the running pass comes before the new one, the sooner end first',()=>{
 assert.deepEqual([time(null),time('2027-03-01'),time('2027-02-12')].sort(runningFirst).map(e=>e.expires_on),['2027-02-12','2027-03-01',null]);
});
