import test from 'node:test';
import assert from 'node:assert/strict';
import {packageDetail,catalogueGroup} from '../web/crm-catalogue.mjs';

test('package detail shows server contents and start rule, nothing for plain items',()=>{
 const d=packageDetail({usable_from:'2027-01-01',start_months:3,contents:[{name:'Mesačná permanentka',units:null,months:1},{name:'Skupinové tréningy',units:3,months:null}]});
 assert.deepEqual(d.contents,['Mesačná permanentka','3× Skupinové tréningy']);
 assert.equal(d.validity[0],'Využívať sa dá od 1. 1. 2027.');
 assert.equal(d.validity[1],'Začať treba do 3 mesiacov od nákupu.');
 assert.equal(packageDetail(undefined),null);
 assert.equal(catalogueGroup({business_id:'LF-SVC-037'},'SERVICES').label,'Balíčky');
});
