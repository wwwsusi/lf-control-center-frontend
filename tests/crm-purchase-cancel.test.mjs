import test from 'node:test';
import assert from 'node:assert/strict';
import {purchaseCancelText,purchaseCancelRequest,purchaseErrorText,CANCEL_REASON_LABELS} from '../web/crm-cancel.mjs';
const c={sale_id:'11111111-1111-4111-8111-111111111111',revision:'2',line_fingerprint:'a'.repeat(64),total:'49.00',names:'Lady Fitness START',sold_on:'2026-11-29',business_date:'2026-11-30'};
test('the confirmation names the whole purchase and the amount to return',()=>{
 const text=purchaseCancelText(c).join(' ');
 assert.match(text,/29\. 11\. 2026: Lady Fitness START/);assert.match(text,/49,00\s€/);
});
test('cancelling sends the sale cancellation dated today with a listed reason',()=>{
 assert.deepEqual(purchaseCancelRequest(c,'REFUND','r'),{request_id:'r',operation_type:'CANCEL_SALE',payload:{sale_id:c.sale_id,business_date:'2026-11-30',expected_revision:'2',line_fingerprint:c.line_fingerprint,reason_code:'REFUND'}});
 assert.throws(()=>purchaseCancelRequest(c,'OTHER','r'));
 assert.equal(CANCEL_REASON_LABELS.REFUND,'Vrátené peniaze');
 assert.match(purchaseErrorText('BUSINESS_REJECTED'),/nedá zrušiť/);
});
test('an earlier sale with entries says the entries go with it',()=>{
 const text=purchaseCancelText({...c,entries:2}).join(' ');
 assert.match(text,/zapísané vstupy.*počet: 2/);
 assert.doesNotMatch(purchaseCancelText({...c,entries:0}).join(' '),/zapísané vstupy/);
});
test('cancelling an earlier standalone entry sends the entry cancellation dated today',()=>{
 const v={visit_id:'22222222-2222-4222-8222-222222222222',revision:'3',visit_on:'2026-12-01',business_date:'2026-12-14'};
 assert.match(purchaseCancelText(v).join(' '),/vstup zo 1\. 12\. 2026/);
 assert.deepEqual(purchaseCancelRequest(v,'ENTRY_ERROR','r'),{request_id:'r',operation_type:'CANCEL_VISIT',payload:{visit_id:v.visit_id,business_date:'2026-12-14',expected_revision:'3',reason_code:'ENTRY_ERROR'}});
});
