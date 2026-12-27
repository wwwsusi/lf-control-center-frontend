import test from 'node:test';
import assert from 'node:assert/strict';
import {entitlementView,gaugeLabel,unitWords} from '../web/crm-client-view.mjs';
import {entitlementDetail,entryMembershipLabel} from '../web/crm-checkin.mjs';
import {clientAlert,renewalOffers} from '../web/crm-client-alert.mjs';
import {passRuleLabel,remainingLabel} from '../web/crm-opening-pass.mjs';
import {catalogueGroup} from '../web/crm-catalogue.mjs';
const today='2027-01-15';
const bundle=(o={})=>({id:'b',service_id:'s42',status:'ENABLED',type_at_purchase:'VISIT_COUNT',activated_on:'2027-01-04',expires_on:'2027-07-05',included_units_at_purchase:'11',validity_value_at_purchase:6,validity_unit_at_purchase:'MONTH',consumed:'3',opening_used_units:'0',service_name:'Osobné tréningy 10+1',service_unit:'balík tréningov',...o});
const entries=(o={})=>bundle({id:'e',service_id:'s5',included_units_at_purchase:'10',service_name:'10-vstupová permanentka',service_unit:'vstup',...o});
const alert=list=>clientAlert({customer:{name:'Test Klientka'},entitlements:list},today)?.pass??null;
test('a bundle counts trainings, an entry pass still counts entries, an older server means entries',()=>{
 assert.equal(gaugeLabel(entitlementView(bundle(),today).gauge),'Zostáva 8 z 11 tréningov');
 assert.equal(gaugeLabel(entitlementView(entries(),today).gauge),'Zostáva 7 z 10 vstupov');
 assert.equal(unitWords(undefined).many,'vstupov');
 assert.equal(entitlementView(bundle({activated_on:null,expires_on:null}),today).rows[1][1],'Aktivuje sa prvým tréningom');
 assert.equal(entitlementDetail(bundle()).detail,'Zostáva 8 z 11 tréningov');
 assert.match(entryMembershipLabel(bundle()),/^Použiť tréning · čerpané 3 \/ 11/);
});
test('trainings used on paper are subtracted on the arrival screen too',()=>{
 assert.equal(entitlementDetail(bundle({consumed:'1',opening_used_units:'4'})).detail,'Zostáva 6 z 11 tréningov');
});
test('the alert speaks about trainings and never mixes them up with the entry pass',()=>{
 assert.equal(alert([bundle({consumed:'10'})]).title,'Zostáva posledný tréning');
 assert.equal(alert([bundle({consumed:'9'})]).title,'Zostávajú posledné 2 tréningy');
 assert.equal(alert([bundle({expires_on:'2027-01-18'})]).title,'Tréningy končia o 2 dni');
 assert.equal(alert([entries({consumed:'9'}),bundle()]).covered,false,'trainings are not another pass');
 assert.equal(alert([entries({consumed:'9'}),entries({id:'x'})]).covered,true);
});
test('the renewal offers the bundle again, never entries instead of trainings',()=>{
 const item=(id,unit,units,price)=>({id,name:id,category:'Tréningy',unit,current_price_eur:price,pass:{type:'VISIT_COUNT',units}});
 const offers=renewalOffers(bundle(),[item('s42','balík tréningov',11,'180'),item('s8','vstup',30,'162')]);
 assert.deepEqual(offers.map(o=>o.item.id),['s42']);assert.match(offers[0].note,/16,36\s€ za tréning/);
});
test('the form for services bought earlier and the price list know the bundle',()=>{
 assert.equal(passRuleLabel({type:'VISIT_COUNT',months:6,included:11,unit:'balík tréningov'}),'Osobné tréningy · 11 tréningov · platí 6 mesiacov od prvého použitia');
 assert.equal(passRuleLabel({type:'VISIT_COUNT',months:6,included:10}),'Vstupová permanentka · 10 vstupov · platí 6 mesiacov od prvého použitia');
 assert.equal(remainingLabel(3,unitWords('balík tréningov')),'Zostávajú 3 tréningy');assert.equal(remainingLabel(5),'Zostáva 5 vstupov');
 assert.equal(catalogueGroup({business_id:'LF-SVC-042'},'SERVICES').key,'training');
});
