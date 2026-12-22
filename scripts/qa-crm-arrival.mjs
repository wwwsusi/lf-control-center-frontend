// Synthetic UI fixtures only. LF-TASK-122: both arrival tiles ask the same "Kto je to?" question.
import {chromium,webkit} from '@playwright/test';import fs from 'node:fs/promises';import path from 'node:path';import assert from 'node:assert/strict';
const root=path.resolve(import.meta.dirname,'../dist'),base='https://crm.test',shots=process.env.LF_QA_SHOTS||'';
const browser=await (process.env.LF_UX_BROWSER==='webkit'?webkit:chromium).launch(process.env.LF_BROWSER_EXECUTABLE?{executablePath:process.env.LF_BROWSER_EXECUTABLE}:{});
const customerId='00000000-0000-4000-8000-000000000001';
const replies={CUSTOMERS:{items:[{id:customerId,name:'Synthetic client',phone:null,email:null,status:'ACTIVE'}],next:null},
 CUSTOMER:{customer:{id:customerId,name:'Synthetic client',phone:null,email:null,status:'ACTIVE'},entitlements:[]},
 CATALOGUE:{items:[],next:null},PRODUCT_CATALOGUE:{items:[],next:null},ADMISSIONS:{items:[]},TODAY:{date:'2026-12-08',day:null,items:[],next:null}};
try{for(const viewport of [{width:1440,height:900},{width:375,height:812}]){
 const page=await browser.newPage({viewport}),errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.route(base+'/**',async route=>{const url=new URL(route.request().url());
  if(url.pathname==='/api/crm/session'){await route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({active:true,actor_id:'synthetic-actor',role:'RECEPTION',expires_at:new Date(Date.now()+600000).toISOString()})});return;}
  if(url.pathname==='/api/crm/read'){const v=route.request().postDataJSON().view;await route.fulfill({status:v in replies?200:404,contentType:'application/json',body:JSON.stringify(replies[v]||{code:'NOT_FOUND'})});return;}
  if(url.pathname.startsWith('/api/')){await route.fulfill({status:404,contentType:'application/json',body:'{"code":"NOT_FOUND"}'});return;}
  try{const file=path.resolve(root,'.'+(url.pathname==='/crm'?'/crm.html':url.pathname));if(!file.startsWith(root+'/'))throw Error();await route.fulfill({contentType:({'.mjs':'text/javascript','.css':'text/css','.html':'text/html'})[path.extname(file)]||'application/octet-stream',body:await fs.readFile(file)});}catch{await route.fulfill({status:404,body:''});}
 });
 await page.goto(base+'/crm');await page.getByRole('heading',{name:'CRM · Recepcia'}).waitFor();
 const later=page.getByRole('button',{name:'Neskôr',exact:true});if(await later.waitFor({timeout:3000}).then(()=>true,()=>false))await later.click();
 const tile=name=>page.locator('.crm-reception-action').filter({has:page.getByRole('heading',{name,exact:true})}).getByRole('button',{name:'Otvoriť',exact:true});
 const home=async()=>{await page.getByRole('button',{name:'Recepcia',exact:true}).click();await page.getByRole('heading',{name:'Prišla cvičiť',exact:true}).waitFor();};
 const tag=viewport.width<600?'phone':'desktop';
 for(const [name,intent] of [['Prišla cvičiť','visit'],['Prišla nakupovať','shop']]){
  await tile(name).click();
  await page.getByRole('heading',{name:'Kto je to?',exact:true}).waitFor();
  assert.equal(await page.locator('#crm-content>.crm-arrival-activity').textContent(),name);
  assert.equal(await page.locator('#crm-content>.crm-arrival-activity+h2').textContent(),'Kto je to?');
  assert.equal(await page.getByRole('heading',{name:'Ako vstupuje?'}).count(),0);assert.equal(await page.getByRole('heading',{name:'Kto nakupuje?'}).count(),0);
  assert.deepEqual(await page.locator('.crm-choice strong').allTextContents(),['Klientka v evidencii','Bez registrácie']);
  assert.equal(await page.getByRole('heading',{name:'Má klientka permanentku?'}).count(),intent==='visit'?1:0);
  if(shots)await page.screenshot({path:path.join(shots,`${tag}-${intent}-who.png`),fullPage:true});
  await page.getByRole('button',{name:'Bez registrácie',exact:true}).click();
  await page.getByRole('heading',{name:'Bez registrácie',exact:true}).waitFor();
  assert.deepEqual(await page.locator('.crm-choice strong').allTextContents(),['Jednorazový vstup','MultiSport','Jednorazový nákup']);
  if(shots&&intent==='visit')await page.screenshot({path:path.join(shots,`${tag}-walkin.png`),fullPage:true});
  await page.getByRole('button',{name:'Jednorazový nákup',exact:true}).click();await page.getByRole('heading',{name:'Jednorazový nákup',exact:true}).waitFor();
  await page.getByRole('button',{name:'Späť na výber',exact:true}).click();await page.getByRole('heading',{name:'Bez registrácie',exact:true}).waitFor();
  await page.locator('#crm-content').getByRole('button',{name:'Späť',exact:true}).click();await page.getByRole('heading',{name:'Kto je to?',exact:true}).waitFor();
  await page.getByRole('button',{name:'Klientka v evidencii',exact:true}).click();await page.getByRole('heading',{name:'Zoznam klientov',exact:true}).waitFor();
  await page.getByRole('button',{name:'Otvoriť klientku',exact:true}).click();
  // the tile pre-selects what happens next with the chosen client
  if(intent==='shop')await page.getByRole('heading',{name:'Nákup · Synthetic client',exact:true}).waitFor();
  else await page.getByRole('button',{name:'Kúpiť permanentku alebo produkt',exact:true}).waitFor();
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await home();
 }
 assert.deepEqual(errors,[]);await page.close();
}console.log('Synthetic arrival QA: both tiles share "Kto je to?", the same three walk-in choices, back navigation and tile pre-selection PASS');}finally{await browser.close();}
