import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {statusView,quantityText,minimumText,deltaText,summary,visibleItems,parsePieces,parsePrice,movementPayload,historyText,lastText,productLabel} from '../web/crm-stock-model.mjs';
const P='00000000-0000-4000-8000-000000000003';
const item=(over={})=>({id:P,name:'Syntetický produkt',variant_package:null,unit:'ks',counted:true,quantity:'5',minimum:'2',status:'OK',last_kind:null,last_movement_at:null,...over});

test('status always has words; below zero asks the owner to check',()=>{
 assert.deepEqual(statusView(item()),{label:'Na sklade',tone:'success'});
 assert.deepEqual(statusView(item({status:'LOW'})),{label:'Dochádza',tone:'warning'});
 assert.deepEqual(statusView(item({status:'OUT',quantity:'0'})),{label:'Nie je na sklade',tone:'danger'});
 assert.deepEqual(statusView(item({status:'OUT',quantity:'-3'})),{label:'Skontrolovať, stav je v mínuse',tone:'danger'});
 assert.deepEqual(statusView(item({status:'UNCOUNTED',quantity:null,counted:false})),{label:'Nespočítané',tone:'neutral'});
});

test('numbers: unknown stays unknown, minus sign, pieces',()=>{
 assert.equal(quantityText(item({quantity:null})),'treba spočítať');
 assert.equal(quantityText(item({quantity:'-3'})),'−3 ks');
 assert.equal(minimumText(item({minimum:null})),'treba doplniť');
 assert.equal(deltaText('5'),'+5 ks');assert.equal(deltaText('-2'),'−2 ks');assert.equal(deltaText('0'),'0 ks');
 assert.equal(productLabel(item({variant_package:'500 g'})),'Syntetický produkt · 500 g');
 assert.equal(productLabel(item({name:'Syntetický nápoj 1 liter',variant_package:'1 liter'})),'Syntetický nápoj 1 liter');
 assert.equal(productLabel(item({name:'Syntetický krém 500 ML',variant_package:'500 ml'})),'Syntetický krém 500 ML');
 assert.equal(lastText(item()),'Zatiaľ bez pohybu');
});

test('summary and "Len čo dochádza" put the worst first',()=>{
 const items=[item({id:'a',name:'C'}),item({id:'b',name:'B',status:'LOW'}),item({id:'c',name:'A',status:'OUT',quantity:'0'}),item({id:'d',name:'D',status:'UNCOUNTED',counted:false,quantity:null})];
 const s=summary(items);assert.equal(s.counted,3);assert.equal(s.total,4);assert.equal(s.low,1);assert.equal(s.out,1);
 assert.deepEqual(visibleItems(items,true).map(i=>i.id),['c','b']);
 assert.equal(visibleItems(items,false).length,4);
});

test('typed values: whole pieces only, zero only for stocktake, price with comma',()=>{
 assert.equal(parsePieces('5'),'5');assert.equal(parsePieces(' 007 '),'7');
 for(const bad of ['','0','-1','1.5','1,5','abc','100000'])assert.equal(parsePieces(bad),null,bad);
 assert.equal(parsePieces('0',true),'0');
 assert.equal(parsePrice(''),undefined);assert.equal(parsePrice('1,5'),'1.50');assert.equal(parsePrice('12.30'),'12.30');assert.equal(parsePrice('1,555'),null);assert.equal(parsePrice('-1'),null);
});

test('payloads match the server contract',()=>{
 assert.deepEqual(movementPayload('RECEIPT',P,{quantity:'5',price:'1,25',supplier:'  Dodávateľ  ',note:''}).payload,{product_id:P,kind:'RECEIPT',quantity:'5',unit_cost_eur:'1.25',supplier:'Dodávateľ'});
 assert.deepEqual(movementPayload('RECEIPT',P,{quantity:'5',price:'',supplier:''}).payload,{product_id:P,kind:'RECEIPT',quantity:'5'});
 assert.deepEqual(movementPayload('COUNT',P,{quantity:'0'}).payload,{product_id:P,kind:'COUNT',quantity:'0'});
 assert.deepEqual(movementPayload('SAMPLE',P,{quantity:'1',price:'9',supplier:'x'}).payload,{product_id:P,kind:'SAMPLE',quantity:'1'});
 assert.match(movementPayload('WRITE_OFF',P,{quantity:'1',note:' '}).error,/dôvod/);
 assert.deepEqual(movementPayload('WRITE_OFF',P,{quantity:'1',note:'Po záruke'}).payload,{product_id:P,kind:'WRITE_OFF',quantity:'1',note:'Po záruke'});
 assert.match(movementPayload('RECEIPT','',{quantity:'1'}).error,/produkt/);
 assert.match(movementPayload('RECEIPT',P,{quantity:'0'}).error,/kusov/);
 assert.match(movementPayload('RECEIPT',P,{quantity:'1',price:'x'}).error,/cena/);
});

test('history reads like a sentence',()=>{
 assert.equal(historyText({kind:'COUNT',quantity_delta:'-3',counted_quantity:'12',business_date:'2026-12-21'}),'21. 12. 2026 · Inventúra · spočítané 12 ks (rozdiel −3 ks)');
 assert.equal(historyText({kind:'RECEIPT',quantity_delta:'5',unit_cost_eur:'1.2500',supplier:'Dodávateľ',business_date:'2026-12-20'}),'20. 12. 2026 · Dorazil tovar · +5 ks · 1,25 € za kus · Dodávateľ');
 assert.equal(historyText({kind:'SALE',quantity_delta:'-2',business_date:'2026-12-21'}),'21. 12. 2026 · Predaj · −2 ks');
});

test('tab is owner-only, hidden until the server turns it on, and uses no technical words',()=>{
 const html=fs.readFileSync(new URL('../web/crm.html',import.meta.url),'utf8'),main=fs.readFileSync(new URL('../web/crm.mjs',import.meta.url),'utf8');
 assert.match(html,/<button data-view="stock" hidden>Sklad<\/button>/);
 assert.match(main,/stockEnabled=data\.stock_enabled===true&&role==='OWNER_ADMIN'/);
 const ui=fs.readFileSync(new URL('../web/crm-stock.mjs',import.meta.url),'utf8')+fs.readFileSync(new URL('../web/crm-stock-model.mjs',import.meta.url),'utf8');
 const texts=[...ui.matchAll(/'([^'\n]*[a-záäčďéíĺľňóôŕšťúýž][^'\n]*)'/g)].map(m=>m[1]).filter(t=>/\s/.test(t));
 for(const word of ['draft','Draft','Supabase','API','STOCK','request'])assert.ok(!texts.some(t=>t.includes(word)),word);
 assert.ok(ui.includes("'Dorazil tovar'"));
});
