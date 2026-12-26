import test from 'node:test';import assert from 'node:assert/strict';import {readFile} from 'node:fs/promises';
import {loadCataloguePages} from '../web/crm-catalogue.mjs';
import {isSingleEntryService} from '../web/crm-single-entry.mjs';
import {purchaseCancelText} from '../web/crm-cancel.mjs';
const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
test('a catalogue longer than one page is read to the end',async()=>{
 const all=Array.from({length:22},(_,i)=>({id:id(i+1),name:'Služba '+(i+1)})),asked=[];
 const api=async(_,{body})=>{asked.push(body);const from=body.after?all.findIndex(x=>x.id===body.after)+1:0,items=all.slice(from,from+20);return {items,next:from+20<all.length?items.at(-1).id:null};};
 const got=await loadCataloguePages(api,{kind:'SERVICES',mode:'CATALOGUE'});
 assert.equal(got.length,22);assert.deepEqual(asked,[{view:'CATALOGUE'},{view:'CATALOGUE',after:id(20)}]);
});
test('the sale and single-entry screens read every catalogue page',async()=>{
 for(const file of ['crm-sale.mjs','crm-single-entry.mjs']){
  const source=await readFile(new URL('../web/'+file,import.meta.url),'utf8');
  assert.match(source,/loadCataloguePages\(api,/,file);assert.doesNotMatch(source,/view:'(PRODUCT_)?CATALOGUE'/,file);
 }
});
test('only services sold by the entry are offered as a single entry',()=>{
 assert.equal(isSingleEntryService({unit:'vstup',requires_customer:false}),true);
 for(const unit of ['tréning','hodina','plán','meranie','balíček',null])assert.equal(isSingleEntryService({unit,requires_customer:false}),false,String(unit));
 assert.equal(isSingleEntryService({unit:'vstup',requires_customer:true}),false,'a pass needs a client');
});
test('cancelling an entry from a pass says what happens to the pass',()=>{
 const c={visit_id:id(1),visit_on:'2026-12-26',pass_name:'10-vstupová permanentka',pass_units:true,pass_restarts:true};
 assert.deepEqual(purchaseCancelText(c),['Zruší sa vstup zo 26. 12. 2026: 10-vstupová permanentka.','Vstup sa vráti na permanentku. Jej platnosť začne až ďalším vstupom.','Záznam ostane v histórii ako stornovaný.']);
 assert.equal(purchaseCancelText({...c,pass_units:false,pass_restarts:false})[1],'Permanentka ostáva platná.');
});
