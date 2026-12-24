import test from 'node:test';
import assert from 'node:assert/strict';
import {validThrough,buildPayload,passRuleLabel,remainingLabel,buildPackagePayload,packageProblem,packagePartLabel,lateFirstVisit} from '../web/crm-opening-pass.mjs';
import {entitlementView} from '../web/crm-client-view.mjs';

test('valid-through follows the database rule (start + N months, clamped to month end)',()=>{
 assert.equal(validThrough('2026-10-20',3),'2027-01-20');
 assert.equal(validThrough('2026-01-31',1),'2026-02-28');
 assert.equal(validThrough('2028-01-31',1),'2028-02-29');
 assert.equal(validThrough('2026-10-05',6),'2027-04-05');
 assert.equal(validThrough('2026-11-18',12),'2027-11-18');
 assert.equal(validThrough('2026-13-01',3),null);
 assert.equal(validThrough('',3),null);
});

test('payloads match the backend contract; time passes never carry used units',()=>{
 const customer={id:'c1',revision:'4'},time={type:'TIME_ACCESS',months:3,included:null},visit={type:'VISIT_COUNT',months:6,included:10};
 assert.deepEqual(buildPayload({customer,rule:time,serviceId:'s1',start:'2026-10-20',used:7}),{customer_id:'c1',expected_revision:'4',service_id:'s1',start_date:'2026-10-20',used_units:'0'});
 assert.deepEqual(buildPayload({customer,rule:visit,serviceId:'s2',start:'2026-10-05',used:4}),{customer_id:'c1',expected_revision:'4',service_id:'s2',start_date:'2026-10-05',used_units:'4'});
 assert.deepEqual(buildPayload({customer,rule:visit,serviceId:'s2',start:'',used:0}),{customer_id:'c1',expected_revision:'4',service_id:'s2',start_date:null,used_units:'0'});
 const entitlement={id:'e1',revision:'2'};
 assert.deepEqual(buildPayload({entitlement,rule:visit,start:'2026-10-01',used:6}),{entitlement_id:'e1',expected_revision:'2',action:'UPDATE',start_date:'2026-10-01',used_units:'6'});
 assert.deepEqual(buildPayload({entitlement,cancel:true}),{entitlement_id:'e1',expected_revision:'2',action:'CANCEL'});
});

test('rule labels are plain Slovak',()=>{
 assert.match(passRuleLabel({type:'TIME_ACCESS',months:1}),/1 mesiac$/);
 assert.match(passRuleLabel({type:'TIME_ACCESS',months:3}),/3 mesiace$/);
 assert.match(passRuleLabel({type:'TIME_ACCESS',months:12}),/12 mesiacov$/);
 assert.match(passRuleLabel({type:'VISIT_COUNT',included:10}),/10 vstupov/);
});

test('entitlement view counts opening used entries with CRM visits and marks taken-over passes',()=>{
 const e={type_at_purchase:'VISIT_COUNT',activated_on:'2026-10-05',expires_on:'2027-04-06',included_units_at_purchase:'10',consumed:'1',opening_used_units:'4',origin:'OPENING_BALANCE',service_name:'10-vstupová permanentka',status:'ENABLED'};
 const v=entitlementView(e,'2026-11-18');
 assert.equal(v.rows[0][0],'10-vstupová permanentka · prevzatá');
 const left=v.rows.find(r=>/Zostáva|Zostatok/i.test(r[0]));
 assert.ok(left,'remaining row present');assert.match(String(left[1]),/5/);
 assert.equal(entitlementView({...e,status:'CANCELLED'},'2026-11-18').chip,'Zrušená');
});

test('profile shows the last valid day, not the exclusive database end',async()=>{
 const {lastValidDay,membershipView}=await import('../web/crm-client-view.mjs');
 assert.equal(lastValidDay('2027-01-21'),'2027-01-20');
 assert.equal(lastValidDay('2026-03-01'),'2026-02-28');
 const v=membershipView({type:'TIME_ACCESS',activated_on:'2026-10-20',expires_on:'2027-01-21',included_units:null,consumed:'0'},'2026-11-18');
 assert.equal(v.rows.find(r=>r[0]==='Do')[1],'20. 1. 2027');
 // expires_on is the first invalid day: on that day the pass is already expired
 assert.match(membershipView({type:'TIME_ACCESS',activated_on:'2026-10-20',expires_on:'2026-11-18',included_units:null,consumed:'0'},'2026-11-18').chip,/vypršala/);
});

test('remaining entries use correct Slovak inflection',()=>{
 assert.equal(remainingLabel(0),'Zostáva 0 vstupov');
 assert.equal(remainingLabel(1),'Zostáva 1 vstup');
 for(const n of [2,3,4])assert.equal(remainingLabel(n),'Zostávajú '+n+' vstupy');
 for(const n of [5,6,10,30])assert.equal(remainingLabel(n),'Zostáva '+n+' vstupov');
});

test('single-use service: no expiry, no used entries, labelled as one-time',()=>{
 const rule={type:'VISIT_COUNT',months:null,included:1};
 assert.equal(passRuleLabel(rule),'Jednorazová služba · bez konca platnosti');
 assert.equal(validThrough('2026-11-01',null),null);
 assert.deepEqual(buildPayload({customer:{id:'c1',revision:'4'},rule,serviceId:'s3',start:'2026-11-01',used:0}),{customer_id:'c1',expected_revision:'4',service_id:'s3',start_date:'2026-11-01',used_units:'0'});
});

const pkg={id:'p1',name:'Balíček PREMENA',usable_from:'2027-01-01',usable_now:true,start_months:3,parts:[
 {name:'3-mesačná permanentka',type:'TIME_ACCESS',months:3,units:null,grants:[{grant_no:1,units:null}]},
 {name:'Osobný tréning',type:'VISIT_COUNT',months:null,units:3,grants:[{grant_no:4,units:3}]},
 {name:'Meranie tela',type:'VISIT_COUNT',months:null,units:3,grants:[{grant_no:5,units:1},{grant_no:6,units:1},{grant_no:7,units:1}]}]};
test('package payload: used units are spread over the grants; nothing used is sent before the first day of use',()=>{
 const customer={id:'c1',revision:'4'},values={customer,pkg,purchased:'2026-12-10',firstVisit:'2027-01-05',used:{1:'2',2:'2'}};
 assert.deepEqual(buildPackagePayload(values),{customer_id:'c1',expected_revision:'4',package_id:'p1',purchased_on:'2026-12-10',first_visit_on:'2027-01-05',used:[{grant_no:4,used_units:'2'},{grant_no:5,used_units:'1'},{grant_no:6,used_units:'1'}]});
 assert.deepEqual(buildPackagePayload({...values,pkg:{...pkg,usable_now:false}}),{customer_id:'c1',expected_revision:'4',package_id:'p1',purchased_on:'2026-12-10',first_visit_on:null,used:[]});
});
test('package form names the wrong field in plain Slovak',()=>{
 const ok={pkg,purchased:'2026-12-10',firstVisit:'2027-01-05',used:{1:'3'},today:'2027-01-10'};
 assert.equal(packageProblem(ok),null);assert.equal(packageProblem({...ok,firstVisit:'',used:{}}),null);
 for(const [change,field] of [[{purchased:''},'purchased'],[{purchased:'2027-01-11'},'purchased'],[{firstVisit:'2027-01-11'},'firstVisit'],[{firstVisit:'2026-12-09'},'firstVisit'],[{firstVisit:'2026-12-20'},'firstVisit'],[{used:{1:'4'}},1],[{used:{2:'1.5'}},2],[{used:{2:'-1'}},2]])assert.equal(packageProblem({...ok,...change})?.[0],field,JSON.stringify(change));
 assert.equal(packagePartLabel(pkg.parts[2]),'Meranie tela 3×');assert.equal(packagePartLabel(pkg.parts[0]),'3-mesačná permanentka');
});
test('a first visit after the package limit only warns',()=>{
 const v={purchased:'2026-12-10',firstVisit:'2027-03-11',months:3};
 assert.match(lateFirstVisit(v),/najneskôr 10\. 3\. 2027/);
 for(const ok of [{firstVisit:'2027-03-10'},{firstVisit:''},{purchased:''}])assert.equal(lateFirstVisit({...v,...ok}),'');
});
