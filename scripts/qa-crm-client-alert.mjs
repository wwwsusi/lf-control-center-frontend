// Reception alert (LF-TASK-134 B1+B2): pass ends soon, last visits, name day, and the offer that prepares a purchase. Synthetic data only.
import {chromium,webkit} from '@playwright/test';import fs from 'node:fs/promises';import path from 'node:path';import assert from 'node:assert/strict';
const root=path.resolve(import.meta.dirname,'../dist'),base='https://crm.test',shots=process.env.LF_QA_SHOTS||'';
const browser=await (process.env.LF_UX_BROWSER==='webkit'?webkit:chromium).launch(process.env.LF_BROWSER_EXECUTABLE?{executablePath:process.env.LF_BROWSER_EXECUTABLE}:{});
const now=new Date('2027-01-03T10:00:00+01:00'),id=n=>'80000000-0000-4000-8000-'+String(n).padStart(12,'0');
const customer={id:id(1),name:'Daniela Testovacia',phone:null,email:null,status:'ACTIVE',revision:'1'};
const ent=o=>({revision:'1',status:'ENABLED',origin:'PURCHASE',opening_used_units:'0',consumed:'0',included_units_at_purchase:null,type_at_purchase:'TIME_ACCESS',...o});
const monthly=ent({id:id(3),service_id:id(11),service_name:'Mesačná permanentka',activated_on:'2026-12-07',expires_on:'2027-01-07'});
const next=ent({id:id(4),service_id:id(11),service_name:'Mesačná permanentka',activated_on:null,expires_on:null});
const tenth=ent({id:id(5),service_id:id(13),service_name:'10-vstupová permanentka',type_at_purchase:'VISIT_COUNT',included_units_at_purchase:'10',consumed:'8',activated_on:'2026-12-01',expires_on:'2027-06-01'});
const offer=(n,name,price,pass,more={})=>({id:id(n),business_id:'SYN-'+n,name,category:'Dospelí',unit:'ks',current_price_eur:price,currency:'EUR',catalogue_fingerprint:'a'.repeat(64),requires_customer:true,units_sold_90d:0,pass,...more});
const choices={activation_choices:['PURCHASE_DATE','FIRST_USE']};
// Two pages, as the server sends more than 20 services.
const pages=[{items:[offer(11,'Mesačná permanentka','40.00',{type:'TIME_ACCESS',months:1},choices),offer(13,'10-vstupová permanentka','50.00',{type:'VISIT_COUNT',units:10})],next:id(13)},
 {items:[offer(12,'3-mesačná permanentka','108.00',{type:'TIME_ACCESS',months:3},choices),offer(14,'15-vstupová permanentka','60.00',{type:'VISIT_COUNT',units:15})],next:null}];
const cases={end:[monthly],covered:[next,monthly],visits:[tenth],calm:[{...monthly,expires_on:'2027-03-07'}]};
try{for(const [theme,width] of [['dark',1440],['light',1440],['dark',768],['light',768],['light',375],['dark',375]]){
 let current='end',failCatalogue=false;const writes=[],errors=[];
 const page=await browser.newPage({viewport:{width,height:width<600?812:900},deviceScaleFactor:shots?2:1});page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(8000);
 await page.clock.setFixedTime(now);
 await page.route('**/*',async route=>{const url=new URL(route.request().url()),json=(body,status=200)=>route.fulfill({status,contentType:'application/json',body:JSON.stringify(body)});
  if(url.origin!==base)return route.abort();
  if(url.pathname==='/api/crm/session')return json({active:true,actor_id:'synthetic-actor',role:'RECEPTION',expires_at:new Date(+now+600000).toISOString()});
  if(url.pathname==='/api/crm/read'){const b=route.request().postDataJSON();
   if(b.view==='CUSTOMERS')return json({items:[customer],next:null});
   if(b.view==='CUSTOMER')return json({customer,entitlements:cases[current]});
   if(b.view==='CATALOGUE')return failCatalogue?json({code:'NOT_FOUND'},404):json(b.after?pages[1]:pages[0]);
   if(b.view==='PRODUCT_CATALOGUE')return json({items:[],next:null});
   if(b.view==='ADMISSIONS')return json({items:[{id:id(2),revision:'1',code:'ENTITLEMENT',label_sk:'Permanentka'}]});
   return json({code:'NOT_FOUND'},404);}
  if(url.pathname==='/api/crm/operations'){writes.push(route.request().postDataJSON());return json({operation:{state:'REJECTED',result_code:'BUSINESS_REJECTED'}});}
  if(url.pathname.startsWith('/api/'))return json({code:'NOT_FOUND'},404);
  try{const file=path.resolve(root,'.'+(url.pathname==='/crm'?'/crm.html':url.pathname));if(!file.startsWith(root+'/'))throw Error();await route.fulfill({contentType:({'.mjs':'text/javascript','.css':'text/css','.html':'text/html'})[path.extname(file)]||'application/octet-stream',body:await fs.readFile(file)});}catch{await route.fulfill({status:404,body:''});}
 });
 await page.goto(base+'/crm');await page.getByRole('heading',{name:'CRM · Recepcia'}).waitFor();
 const later=page.getByRole('button',{name:'Neskôr',exact:true});if(await later.waitFor({timeout:1500}).then(()=>true,()=>false))await later.click();
 if(theme==='light')await page.evaluate(()=>{document.documentElement.dataset.theme='light';});
 const box=page.locator('.crm-client-alert'),shot=async name=>{if(shots)await page.screenshot({path:path.join(shots,`${name}-${theme}-${width}.png`),fullPage:true});};
 const fits=async()=>assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'horizontal overflow');
 const open=async(which,visit)=>{current=which;await page.getByRole('button',{name:'Recepcia',exact:true}).click();
  if(visit){await page.locator('.crm-reception-action').filter({has:page.getByRole('heading',{name:'Prišla cvičiť',exact:true})}).getByRole('button',{name:'Otvoriť',exact:true}).click();await page.getByRole('button',{name:'Klientka v evidencii',exact:true}).click();}
  else await page.locator('.crm-reception-action').filter({has:page.getByRole('heading',{name:/klient/i})}).getByRole('button',{name:'Otvoriť',exact:true}).first().click();
  await page.getByRole('button',{name:'Otvoriť klientku',exact:true}).click();await page.getByRole(visit?'button':'heading',visit?{name:/^Zapísať vstup/}:{name:customer.name}).first().waitFor();};
 // Profile: the alert with both offers; the offer prepares the cart, starts with the first visit and writes nothing by itself.
 await open('end',false);
 await box.getByRole('heading',{name:'Permanentka končí o 3 dni'}).waitFor();
 const offers=box.locator('.crm-client-alert-offers button');await offers.nth(1).waitFor();
 assert.match(await offers.nth(0).innerText(),/Predĺžiť · Mesačná permanentka · 40,00\s€\s+Začne platiť až prvým vstupom/);
 assert.match(await offers.nth(1).innerText(),/3-mesačná permanentka · 108,00\s€\s+Ušetrí 12,00\s€ za rovnaký čas/);
 assert.equal(await box.getByText('Dnes má meniny.').count(),1);await fits();await shot('profil');
 await offers.nth(1).click();await page.getByRole('heading',{name:'Nákup · '+customer.name}).waitFor();
 assert.equal(await page.getByLabel('Aktivácia 3-mesačná permanentka').inputValue(),'FIRST_USE');assert.equal(writes.length,0);await fits();await shot('nakup');
 await page.getByRole('button',{name:'Zapísať nákup'}).click();await page.locator('.crm-banner[data-kind=error]').waitFor();
 assert.equal(writes.length,1);assert.match(JSON.stringify(writes[0]),/FIRST_USE/);assert.ok(JSON.stringify(writes[0]).includes(id(12)));
 // Visit screen: short alert, the offer opens on a click; the old pass is the first tile.
 await open('visits',true);await box.getByRole('heading',{name:'Zostávajú posledné 2 vstupy'}).waitFor();await fits();await shot('vstup');
 await box.getByRole('button',{name:'Ponúknuť predĺženie'}).click();await offers.nth(1).waitFor();assert.match(await offers.nth(1).innerText(),/15-vstupová permanentka · 60,00\s€\s+4,00\s€ za vstup/);
 await open('covered',true);await box.getByText('Ďalšiu permanentku už má kúpenú.').waitFor();assert.equal(await box.getByRole('button').count(),0);
 assert.match(await page.locator('.crm-price-btn').first().innerText(),/Platí do 6\. 1\. 2027/);
 // Nothing to warn about: the name day only. A failed catalogue leaves the warning readable.
 await open('calm',false);await box.getByRole('heading',{name:'Dnes má meniny'}).waitFor();assert.equal(await box.getByRole('button').count(),0);await shot('meniny');
 failCatalogue=true;await open('end',false);await box.getByText('Ponuku predĺženia sa nepodarilo načítať. Permanentku pridáš cez nákup.').waitFor();
 assert.deepEqual(errors,[]);await page.close();
}console.log('Synthetic client alert QA: rules, offers, prepared purchase, visit order, name day and failure PASS');}finally{await browser.close();}
