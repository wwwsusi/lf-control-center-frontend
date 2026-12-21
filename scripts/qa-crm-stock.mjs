// Sklad tab (owner only): list, "Dorazil tovar", stocktake, write-off, minimum, history; reception never sees it.
// Synthetic API only, no external requests. Screenshots: qa-artifacts/crm-stock/<width>-<theme>.png
import {chromium,webkit,expect} from '@playwright/test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';

const engine=process.env.LF_UX_BROWSER||'chromium';
const browser=await ({chromium,webkit})[engine].launch(process.env.LF_BROWSER_EXECUTABLE?{executablePath:process.env.LF_BROWSER_EXECUTABLE}:{});
const root=path.resolve(import.meta.dirname,'../dist');
const out=process.env.LF_QA_OUT||'qa-artifacts/crm-stock';
const id=n=>'90000000-0000-4000-8000-'+String(n).padStart(12,'0');
const products=()=>[
 {id:id(1),business_id:'LF-PROD-901',name:'Syntetická tyčinka',variant_package:'60 g',unit:'ks',lifecycle:'ACTIVE',counted:true,quantity:'14',minimum:'5',status:'OK',last_kind:'SALE',last_movement_at:'2026-12-21T09:15:00.000Z',last_receipt_on:'2026-12-18'},
 {id:id(2),business_id:'LF-PROD-902',name:'Syntetický nápoj',variant_package:'750 ml',unit:'ks',lifecycle:'ACTIVE',counted:true,quantity:'3',minimum:'6',status:'LOW',last_kind:'SALE',last_movement_at:'2026-12-20T16:40:00.000Z',last_receipt_on:'2026-12-02'},
 {id:id(3),business_id:'LF-PROD-903',name:'Syntetický prášok',variant_package:'500 g',unit:'ks',lifecycle:'ACTIVE',counted:true,quantity:'-1',minimum:'2',status:'OUT',last_kind:'SALE',last_movement_at:'2026-12-21T08:05:00.000Z',last_receipt_on:null},
 {id:id(4),business_id:'LF-PROD-904',name:'Syntetický šejker',variant_package:'600 ml',unit:'ks',lifecycle:'ACTIVE',counted:false,quantity:null,minimum:null,status:'UNCOUNTED',last_kind:null,last_movement_at:null,last_receipt_on:null},
 {id:id(5),business_id:'LF-PROD-905',name:'Syntetické kapsuly s veľmi dlhým názvom na kontrolu zalomenia',variant_package:'90 kapsúl',unit:'ks',lifecycle:'ACTIVE',counted:true,quantity:'0',minimum:null,status:'OUT',last_kind:'WRITE_OFF',last_movement_at:'2026-12-19T12:00:00.000Z',last_receipt_on:'2026-11-20'}
];
const history={product:{id:id(2),business_id:'LF-PROD-902',name:'Syntetický nápoj',variant_package:'750 ml',unit:'ks',lifecycle:'ACTIVE'},minimum:'6',truncated:false,read_only:true,items:[
 {id:id(21),kind:'SALE',quantity_delta:'-2',counted_quantity:null,unit_cost_eur:null,supplier:null,note:null,business_date:'2026-12-20',created_at:'2026-12-20T16:40:00.000Z'},
 {id:id(22),kind:'RECEIPT',quantity_delta:'12',counted_quantity:null,unit_cost_eur:'0.8000',supplier:'Syntetický dodávateľ',note:null,business_date:'2026-12-02',created_at:'2026-12-02T10:00:00.000Z'},
 {id:id(23),kind:'COUNT',quantity_delta:'-1',counted_quantity:'4',unit_cost_eur:null,supplier:null,note:'Prvá inventúra',business_date:'2026-12-01',created_at:'2026-12-01T10:00:00.000Z'}]};

async function open(width,theme,role='OWNER_ADMIN'){
 const page=await browser.newPage({viewport:{width,height:900}});const writes=[],reads=[],errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/*',async route=>{
  const url=new URL(route.request().url());if(url.origin!=='https://crm.test')return route.abort();
  const json=(status,data)=>route.fulfill({status,contentType:'application/json',body:JSON.stringify(data)});
  if(url.pathname==='/config.json')return json(200,{connectionMode:'same-origin',eventServiceUrl:'',scope:'Synthetic browser QA'});
  if(url.pathname==='/api/crm/session')return json(200,{active:true,role,actor_id:'synthetic',workspace_enabled:true,price_list_enabled:false,report_summary_enabled:false,owner_tasks_enabled:false,stock_enabled:role==='OWNER_ADMIN',expires_at:new Date(Date.now()+900000).toISOString(),csrf_token:'synthetic'});
  if(url.pathname==='/api/crm/read'){const body=route.request().postDataJSON();reads.push(body.view);
   if(body.view==='STOCK')return json(200,{items:products(),truncated:false,read_only:true});
   if(body.view==='STOCK_HISTORY'){assert.equal(body.product_id,id(2));return json(200,history);}
   if(body.view==='SESSION_ACTIVITY')return json(200,{read_only:true,expires_at:new Date(Date.now()+900000).toISOString()});
   return json(422,{code:'POLICY_BLOCKED'});}
  if(url.pathname==='/api/crm/operations'){writes.push(route.request().postDataJSON());return json(200,{operation:{state:'COMPLETED',target_type:null,target_id:null}});}
  if(url.pathname.startsWith('/api/'))return json(404,{code:'NOT_FOUND'});
  const file=path.resolve(root,'.'+(url.pathname==='/crm'?'/crm.html':url.pathname));assert.ok(file.startsWith(root+'/'));
  try{return route.fulfill({body:await fs.readFile(file),contentType:({'.html':'text/html','.mjs':'text/javascript','.css':'text/css','.woff':'font/woff','.woff2':'font/woff2','.png':'image/png'})[path.extname(file)]||'application/octet-stream'});}
  catch{return route.fulfill({status:404,body:''});}
 });
 await page.goto('https://crm.test/crm');
 if(theme==='light')await page.evaluate(()=>{document.documentElement.dataset.theme='light';});
 return {page,writes,reads,errors};
}
async function goStock(page){
 const tab=page.locator('nav [data-view="stock"]');
 if(await tab.isVisible())await tab.click();
 else{await page.locator('#crm-more').click();await page.getByRole('menuitem',{name:'Sklad'}).click();}
 await expect(page.getByRole('heading',{name:'Sklad',level:2})).toBeVisible();
}
try{
 await fs.mkdir(out,{recursive:true});
 // Reception: the tab stays hidden.
 {const {page,errors}=await open(1440,'dark','RECEPTION');await page.waitForTimeout(500);
  await expect(page.locator('[data-view="stock"]')).toBeHidden();assert.deepEqual(errors,[]);await page.close();}
 for(const [width,columns] of [[1600,5],[1440,3],[768,2],[375,1]])for(const theme of ['dark','light']){
  const {page,writes,errors}=await open(width,theme);
  await goStock(page);
  await expect(page.getByText('Skontrolovať, stav je v mínuse')).toBeVisible();
  await expect(page.getByText('Nespočítané',{exact:true})).toBeVisible();
  await expect(page.getByText('Dochádza',{exact:true})).toBeVisible();
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,'no sideways scroll at '+width);
  assert.equal(await page.locator('.crm-stock-list').evaluate(n=>getComputedStyle(n).gridTemplateColumns.split(' ').length),columns,'boxes in a row at '+width);
  await page.screenshot({path:`${out}/${width}-${theme}.png`,fullPage:true});
  if(width===1440&&theme==='dark'){
   // Dorazil tovar: wrong input stays on screen, a correct one is written once with the agreed payload.
   await page.getByRole('button',{name:'Dorazil tovar'}).first().click();
   await page.getByLabel('Produkt').selectOption(id(2));
   await expect(page.getByText('V CRM je teraz: 3 ks.')).toBeVisible();
   await page.getByLabel('Počet kusov, ktoré dorazili').fill('0');await page.getByRole('button',{name:'Uložiť'}).click();
   await expect(page.getByText('Zadaj počet kusov (celé číslo od 1).')).toBeVisible();assert.equal(writes.length,0);
   await page.getByLabel('Počet kusov, ktoré dorazili').fill('12');await page.getByLabel('Nákupná cena za kus v € (nepovinné)').fill('0,80');await page.getByLabel('Dodávateľ (nepovinné)').fill('Syntetický dodávateľ');
   await page.screenshot({path:`${out}/form-receipt.png`,fullPage:true});
   await page.getByRole('button',{name:'Uložiť'}).click();
   await expect(page.getByText('Uložené: Dorazil tovar · Syntetický nápoj · 750 ml.')).toBeVisible();
   assert.equal(writes.length,1);assert.equal(writes[0].operation_type,'RECORD_STOCK_MOVEMENT');
   assert.deepEqual(writes[0].payload,{product_id:id(2),kind:'RECEIPT',quantity:'12',unit_cost_eur:'0.80',supplier:'Syntetický dodávateľ'});
   // Write-off needs a reason.
   await page.getByRole('button',{name:'Ochutnávka alebo odpis'}).first().click();
   await page.getByRole('radio',{name:'Odpis'}).click();await page.getByLabel('Produkt').selectOption(id(1));await page.getByLabel('Počet kusov').fill('1');
   await page.getByRole('button',{name:'Uložiť'}).click();await expect(page.getByText(/Pri odpise napíš dôvod/)).toBeVisible();assert.equal(writes.length,1);
   await page.getByLabel('Dôvod (pri odpise povinný)').fill('Po dátume spotreby');await page.getByRole('button',{name:'Uložiť'}).click();
   await expect(page.getByText(/Uložené: Odpis/)).toBeVisible();assert.deepEqual(writes[1].payload,{product_id:id(1),kind:'WRITE_OFF',quantity:'1',note:'Po dátume spotreby'});
   // Stocktake allows 0.
   await page.getByRole('button',{name:'Inventúra'}).first().click();await page.getByLabel('Produkt').selectOption(id(4));
   await page.getByLabel('Spočítané kusy na polici').fill('0');await page.getByRole('button',{name:'Uložiť'}).click();
   await expect(page.getByText(/Uložené: Inventúra/)).toBeVisible();assert.deepEqual(writes[2].payload,{product_id:id(4),kind:'COUNT',quantity:'0'});
   // Filter, detail, minimum.
   await page.getByRole('button',{name:'Len čo dochádza'}).click();await expect(page.locator('.crm-stock-item')).toHaveCount(3);
   await page.getByRole('button',{name:/Syntetický nápoj · 750 ml/}).click();
   await expect(page.getByRole('heading',{name:'História pohybov'})).toBeVisible();
   await expect(page.getByText('2. 12. 2026 · Dorazil tovar · +12 ks · 0,80 € za kus · Syntetický dodávateľ')).toBeVisible();
   await page.screenshot({path:`${out}/detail.png`,fullPage:true});
   await page.getByLabel('Minimum (pod ním sa ukáže „Dochádza“)').fill('8');await page.getByRole('button',{name:'Uložiť minimum'}).click();
   await expect(page.getByText('Minimum je uložené.')).toBeVisible();
   assert.deepEqual(writes[3],{request_id:writes[3].request_id,operation_type:'SET_STOCK_MINIMUM',payload:{product_id:id(2),min_quantity:'8'}});
   // Saving from the product detail returns to that detail, not to the list.
   await page.getByRole('button',{name:'Dorazil tovar'}).click();await page.getByLabel('Počet kusov, ktoré dorazili').fill('2');await page.getByRole('button',{name:'Uložiť'}).click();
   await expect(page.getByText(/Uložené: Dorazil tovar/)).toBeVisible();await expect(page.getByRole('heading',{name:'História pohybov'})).toBeVisible();
   assert.deepEqual(writes[4].payload,{product_id:id(2),kind:'RECEIPT',quantity:'2'});
   assert.equal(new Set(writes.map(w=>w.request_id)).size,writes.length);
  }
  assert.deepEqual(errors,[]);await page.close();
 }
}finally{await browser.close();}
console.log('crm stock QA ok');
