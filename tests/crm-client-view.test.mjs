import fs from 'node:fs';
import test from 'node:test';import assert from 'node:assert/strict';
import {visitLabel,purchaseLabel,entitlementView,skDate,membershipView,isCurrentEntitlement,purchaseState,paperRows,clientSpent} from '../web/crm-client-view.mjs';
test('visit and purchase labels read like the counter speaks',()=>{
 assert.equal(visitLabel({admission_code:'ENTITLEMENT'}),'Permanentka');assert.equal(visitLabel({admission_code:'SINGLE_ENTRY'}),'Jednorazový vstup');assert.equal(visitLabel({admission_code:'MULTISPORT'}),'MultiSport');assert.equal(visitLabel({admission_code:'X'}),'Návšteva');
 assert.equal(purchaseLabel({lines:[{name:'PRO8 500 g',quantity:'2.000'},{name:'Shaker 600 ml',quantity:'1'}]}),'PRO8 500 g × 2, Shaker 600 ml');assert.equal(purchaseLabel({lines:[]}),'Nákup');
});
test('entitlement view marks valid, soon, exhausted, expired and cancelled rights',()=>{
 const e=(over)=>({type_at_purchase:'VISIT_COUNT',status:'ENABLED',included_units_at_purchase:'10',consumed:'3',activated_on:'2026-10-01',expires_on:'2027-04-01',...over});
 const today='2026-11-10';
 assert.equal(entitlementView(e({}),today).tone,'success');
 assert.equal(entitlementView(e({consumed:'9'}),today).tone,'warning');
 assert.equal(entitlementView(e({consumed:'10'}),today).tone,'danger');
 assert.equal(entitlementView(e({expires_on:'2026-11-01'}),today).tone,'danger');
 assert.equal(entitlementView(e({expires_on:'2026-11-12'}),today).tone,'warning');
 assert.equal(entitlementView(e({status:'CANCELLED'}),today).chip,'Zrušená');
 assert.equal(entitlementView(e({type_at_purchase:'TIME_ACCESS',included_units_at_purchase:null}),today).rows.at(-1)[1],'Bez limitu vstupov');
 assert.equal(skDate('not a date'),'—');assert.equal(membershipView(undefined).rows.length,0);
});

test('time passes are never labelled with a fixed length',async()=>{
 const {passName}=await import('../web/crm-checkin.mjs');
 assert.equal(passName({type_at_purchase:'TIME_ACCESS',service_name:'3-mesačná permanentka'}),'3-mesačná permanentka');
 assert.equal(passName({type_at_purchase:'TIME_ACCESS'}),'Časová permanentka');
 assert.equal(passName({type_at_purchase:'VISIT_COUNT'}),'Permanentka na vstupy');
 assert.equal(membershipView({type:'TIME_ACCESS',activated_on:null}).rows[0][0],'Časová permanentka');
 assert.equal(membershipView({type:'VISIT_COUNT',included_units:'1',consumed:'0',service_name:' Lady Fitness START — onboarding produkt '}).rows[0][0],'Lady Fitness START — onboarding produkt');assert.equal(membershipView({type:'VISIT_COUNT',included_units:'10',consumed:'0',service_name:null}).rows[0][0],'Permanentka na vstupy');
});

test('e-mail switch: absent while the rule is off, default no, yes needs an active client with an e-mail',async()=>{
 const {emailConsentView}=await import('../web/crm-client-view.mjs');
 const c={status:'ACTIVE',email:'synthetic@example.invalid'};
 assert.equal(emailConsentView(undefined,c),null);assert.equal(emailConsentView(null,c),null);
 assert.deepEqual([emailConsentView({wants_email:false},c).wants,emailConsentView({wants_email:false},c).blocked,emailConsentView({wants_email:false},c).label],[false,false,'Klientka chce e-maily']);
 assert.deepEqual([emailConsentView({wants_email:true},c).wants,emailConsentView({wants_email:true},c).label],[true,'Klientka chce e-maily']);
 assert.equal(emailConsentView({},c).wants,false);assert.equal(emailConsentView({wants_email:'true'},c).wants,false);
 assert.equal(emailConsentView({wants_email:false},{...c,email:null}).blocked,true);assert.equal(emailConsentView({wants_email:false},{...c,email:'  '}).blocked,true);
 assert.equal(emailConsentView({wants_email:false},{...c,status:'INACTIVE'}).blocked,true);
 // Switching off is never blocked, even for a client who lost her e-mail or became inactive.
 assert.equal(emailConsentView({wants_email:true},{status:'INACTIVE',email:null}).blocked,false);
 assert.doesNotMatch(JSON.stringify(emailConsentView({wants_email:false},c)),/draft/i);
});

test('visit shows the paid service name; only usable services stay in the profile box',()=>{
 assert.equal(visitLabel({admission_code:'ENTITLEMENT',service_name:'Lady Fitness START — onboarding produkt'}),'Lady Fitness START — onboarding produkt');
 assert.equal(visitLabel({admission_code:'ENTITLEMENT',service_name:'  '}),'Permanentka');
 const ok={type_at_purchase:'VISIT_COUNT',included_units_at_purchase:'1',consumed:'0',status:'ENABLED',activated_on:'2026-12-01',expires_on:null};
 assert.equal(isCurrentEntitlement(ok),true);
 assert.equal(isCurrentEntitlement({...ok,consumed:'1'}),false);
 assert.equal(isCurrentEntitlement({...ok,status:'CANCELLED'}),false);
 assert.equal(isCurrentEntitlement({...ok,activated_on:'2026-01-01',expires_on:'2026-02-01'},'2026-12-08'),false);
});

test('purchase history shows the state the server sends',()=>{
 assert.deepEqual(purchaseState({state:'ACTIVE'}),['Platná','success']);
 assert.deepEqual(purchaseState({state:'CANCELLED'}),['Zrušená','neutral']);
 assert.equal(purchaseState({}),null);assert.equal(purchaseState({state:'X'}),null);
});
test('C5/C8: entry passes carry a gauge by the validity rule; time passes do not; empty values say what is missing',async()=>{
 const {membershipView,gaugeLabel}=await import('../web/crm-client-view.mjs');
 const base={type:'VISIT_COUNT',included_units:'8',activated_on:'2026-11-01',expires_on:'2027-05-01',service_name:'x'};
 const g=n=>membershipView({...base,consumed:String(n)},'2026-12-01').gauge;
 assert.deepEqual(g(2),{left:6,total:8,tone:'success'});assert.equal(g(6).tone,'warning');assert.equal(g(8).tone,'danger');assert.equal(g(8).left,0);
 assert.equal(gaugeLabel(g(2)),'Zostáva 6 z 8 vstupov');
 assert.equal(membershipView({...base,type:'TIME_ACCESS',consumed:'0'},'2026-12-01').gauge,null);
 const row=(m,label)=>membershipView(m,'2026-12-01').rows.find(r=>r[0]===label)[1];
 assert.equal(row({...base,activated_on:null,expires_on:null,consumed:'0'},'Do'),'Určí sa prvým vstupom');
 assert.equal(row({...base,activated_on:null,consumed:'0'},'Od'),'Aktivuje sa prvým vstupom');
 const src=fs.readFileSync(new URL('../web/crm-client-view.mjs',import.meta.url),'utf8');
 assert.ok(src.includes("row('Telefón',c.phone,'Nezadané')")&&src.includes("row('E-mail',c.email,'Nezadané')"));
 assert.ok(fs.readFileSync(new URL('../web/crm-today-strip.mjs',import.meta.url),'utf8').includes('Zatiaľ bez údajov'));
});

test('"končí čoskoro" only for the last 7 days or the last 2 visits of a multi-visit pass; colours go green, yellow, red',()=>{
 const today='2026-12-12';
 const start=(over={})=>membershipView({type:'VISIT_COUNT',included_units:'1',consumed:'0',activated_on:'2026-11-30',expires_on:'2027-03-02',...over},today);
 // one-visit service (START): green while unused, red once used
 assert.deepEqual([start().chip,start().tone],['Platná','success']);
 assert.deepEqual([start({consumed:'1'}).chip,start({consumed:'1'}).tone],['Neplatná · vyčerpaná','danger']);
 // multi-visit pass: yellow with 2 or fewer left, green with more
 const pass=(consumed)=>membershipView({type:'VISIT_COUNT',included_units:'10',consumed:String(consumed),activated_on:'2026-11-01',expires_on:'2027-06-01'},today);
 assert.deepEqual([pass(7).chip,pass(7).tone],['Platná','success']);
 assert.deepEqual([pass(8).chip,pass(8).tone],['Platná · končí čoskoro','warning']);
 // end date: 7 days is yellow, 8 days green, passed is red
 const timed=(expires)=>membershipView({type:'TIME_ACCESS',activated_on:'2026-11-01',expires_on:expires},today);
 assert.deepEqual([timed('2026-12-19').chip,timed('2026-12-19').tone],['Platná · končí čoskoro','warning']);
 assert.deepEqual([timed('2026-12-20').chip,timed('2026-12-20').tone],['Platná','success']);
 assert.deepEqual([timed('2026-12-12').chip,timed('2026-12-12').tone],['Neplatná · vypršala','danger']);
});
test('dates from paper cards are listed newest first and stay apart from CRM purchases and visits',()=>{
 assert.deepEqual(paperRows(undefined),{buys:[],visits:[]});
 const rows=paperRows([{service_name:'20 vstupov',purchased_on:'2026-08-30',amount_eur:null,visits:['2026-09-01','2026-09-03']},{service_name:'Osobné tréningy 10+1',purchased_on:'2026-09-02',amount_eur:'180.00',visits:['2026-09-02','2026-09-02']},{service_name:'Mesačná',purchased_on:null,visits:[]}]);
 assert.deepEqual(rows.buys,[{date:'2026-09-02',what:'Osobné tréningy 10+1',amount:'180.00'},{date:'2026-08-30',what:'20 vstupov',amount:null}]);
 assert.deepEqual(rows.visits.map(v=>v.date),['2026-09-03','2026-09-02','2026-09-02','2026-09-01']);
});
test('money spent adds paper purchases to CRM purchases and says what is missing',()=>{
 const plain=v=>v&&{...v,note:v.note.replace(/\u00a0/g,' ')};
 assert.equal(clientSpent(undefined),null);assert.equal(clientSpent({registered_on:'2026-01-01'}),null);
 assert.deepEqual(plain(clientSpent({total_spent_eur:'7.10',paper_spent_eur:'227.20',paper_unpriced:'0'},true)),{total:234.3,note:'z toho 227,20 € z papiera'});
 assert.deepEqual(plain(clientSpent({total_spent_eur:'7.00',paper_spent_eur:'47.00',paper_unpriced:'2'},true)),{total:54,note:'z toho 47,00 € z papiera · 2 nákupy z papiera bez sumy'});
 assert.deepEqual(clientSpent({total_spent_eur:'0',paper_spent_eur:'47.00',paper_unpriced:'0'},true),{total:47,note:'z papiera'});
 assert.deepEqual(clientSpent({total_spent_eur:'0',paper_spent_eur:'0',paper_unpriced:'0'},true),{total:0,note:''});
 assert.deepEqual(clientSpent({total_spent_eur:'7.00'},true),{total:7,note:'bez nákupov z papiera'});assert.deepEqual(clientSpent({total_spent_eur:'7.00'}),{total:7,note:''});
});
test('a paper purchase without a date is listed after the dated ones',()=>{
 const rows=paperRows([{service_name:'Mesačná',purchased_on:null,bought:true,amount_eur:'47.00',visits:[]},{service_name:'20 vstupov',purchased_on:'2026-08-30',bought:true,amount_eur:'108.00',visits:[]}]);
 assert.deepEqual(rows.buys,[{date:'2026-08-30',what:'20 vstupov',amount:'108.00'},{date:null,what:'Mesačná',amount:'47.00'}]);
});
