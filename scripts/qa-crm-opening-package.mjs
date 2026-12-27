// "Pridať existujúcu službu" with packages; synthetic API only, no external requests.
import {chromium,webkit,expect} from '@playwright/test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const css=await readFile(new URL('../web/crm.css',import.meta.url),'utf8'),module=await readFile(new URL('../web/crm-opening-pass.mjs',import.meta.url),'utf8');
const viewModule=await readFile(new URL('../web/crm-client-view.mjs',import.meta.url),'utf8');
const browser=await (process.env.LF_UX_BROWSER==='webkit'?webkit:chromium).launch(process.env.LF_BROWSER_EXECUTABLE?{executablePath:process.env.LF_BROWSER_EXECUTABLE}:{});
const visit=(name,units,...nos)=>({name,type:'VISIT_COUNT',months:null,units,grants:nos.map(grant_no=>({grant_no,units:units/nos.length}))}),time=(name,months)=>({name,type:'TIME_ACCESS',months,units:null,grants:[{grant_no:1,units:null}]});
const id=n=>'80000000-0000-4000-8000-00000000000'+n;
const packages=usable_now=>[
 {id:id(7),name:'Balíček IMPULZ',usable_from:usable_now?'2026-01-01':'2099-01-01',usable_now,start_months:3,parts:[{...visit('Lady Fitness START',1,2)},visit('Skupinové tréningy na hudbu',3,3),time('Mesačná permanentka',1)]},
 {id:id(9),name:'Balíček PREMENA',usable_from:usable_now?'2026-01-01':'2099-01-01',usable_now,start_months:3,parts:[time('3-mesačná permanentka',3),visit('Seminár',1,2),visit('Tréningový plán na mieru',1,3),visit('Osobný tréning',3,4),visit('Meranie tela',3,5,6,7)]}];
const services=[{id:id(2),name:'Mesačná permanentka',type:'TIME_ACCESS',months:1,included:null}];
const today=new Date().toISOString().slice(0,10);
try{
 for(const theme of ['dark','light'])for(const width of [1440,768,375])for(const mode of ['before','after','off','edit','refused']){
  const page=await browser.newPage({viewport:{width,height:mode==='after'?1250:900},deviceScaleFactor:process.env.LF_SHOT_DIR?2:1}),writes=[],errors=[];
  page.setDefaultTimeout(5000);page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>{assert.match(d.message(),/celého balíčka/);d.accept();});
  const entitlement=['edit','refused'].includes(mode)?{id:id(5),revision:'1',service_id:id(4),service_name:'Osobný tréning',type_at_purchase:'VISIT_COUNT',validity_value_at_purchase:null,included_units_at_purchase:'3',opening_used_units:'0',consumed:'0',activated_on:today,package:{name:'Balíček PREMENA'}}:null;
  await page.route('**/*',async route=>{const url=new URL(route.request().url());assert.equal(url.origin,'https://crm.test');
   if(url.pathname==='/crm.css')return route.fulfill({contentType:'text/css',body:css});
   if(url.pathname==='/crm-opening-pass.mjs')return route.fulfill({contentType:'text/javascript',body:module});
   if(url.pathname==='/crm-client-view.mjs')return route.fulfill({contentType:'text/javascript',body:viewModule});
   await route.fulfill({contentType:'text/html',body:`<!doctype html><html lang="sk" data-theme="${theme}"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><link rel="stylesheet" href="/crm.css"><style>*{box-sizing:border-box}body{margin:0;padding:16px;background:#0b1a2e;color:#f2f4f8;font:18px Inter,system-ui,sans-serif}html[data-theme=light] body{background:#fff;color:#14213a}</style><body><main id="root" class="crm-main"></main><script type="module">
    import {mountOpeningPass} from '/crm-opening-pass.mjs';
    mountOpeningPass({root:document.querySelector('#root'),customer:{id:'${id(1)}',revision:'3',name:'Testovacia Klientka'},services:${JSON.stringify(services)},packages:${JSON.stringify(mode==='off'?[]:packages(mode==='after'))},entitlement:${JSON.stringify(entitlement)},onBack(){},onSaved(){document.title='saved';},onAuthFailure(){throw Error('auth');},
     api:async(path,{body})=>{await window.recordWrite(body);if(${mode==='refused'})throw Object.assign(Error('x'),{code:'BUSINESS_REJECTED'});return {operation:{state:'COMPLETED',target_type:'entitlement'}};}});
   </script>`});});
  await page.exposeFunction('recordWrite',b=>{writes.push(b);});await page.goto('https://crm.test/');
  const select=page.getByLabel('Služba'),shot=async tag=>{if(process.env.LF_SHOT_DIR)await page.screenshot({path:`${process.env.LF_SHOT_DIR}/${theme}-${width}-${tag}.png`});};
  if(mode==='off'){await expect(select.locator('option')).toHaveCount(2);await expect(page.getByLabel('Dátum nákupu')).toBeHidden();}
  else if(mode==='refused'){
   await page.getByRole('button',{name:'Zrušiť zápis celého balíčka'}).click();await expect(page.getByRole('status')).toContainText('už čerpala');await shot('zrusenie-odmietnute');
  }
  else if(mode==='edit'){
   await expect(page.getByText('Balíček PREMENA · Osobný tréning')).toBeVisible();await expect(page.getByRole('button',{name:'Uložiť opravu'})).toHaveCount(0);await shot('zrusenie');
   await page.getByRole('button',{name:'Zrušiť zápis celého balíčka'}).click();await expect(page).toHaveTitle('saved');
   assert.deepEqual(writes[0].payload,{entitlement_id:id(5),expected_revision:'1',action:'CANCEL'});
  }else{
   await select.selectOption({label:'Balíček PREMENA'});await expect(page.getByText('Meranie tela 3×')).toBeVisible();
   await page.getByRole('button',{name:'Uložiť službu'}).click();await expect(page.getByRole('status')).toHaveText('Zadaj dátum nákupu.');assert.equal(writes.length,0);
   await page.getByLabel('Dátum nákupu').fill(today);
   if(mode==='before'){await expect(page.getByLabel(/Prvý vstup/)).toBeHidden();await expect(page.getByLabel(/už použité/)).toHaveCount(0);}
   else{await page.getByLabel('Osobný tréning · už použité (z 3)').fill('4');await page.getByRole('button',{name:'Uložiť službu'}).click();await expect(page.getByRole('status')).toContainText('od 0 do 3');await page.getByLabel('Osobný tréning · už použité (z 3)').fill('1');await page.getByLabel('Meranie tela · už použité (z 3)').fill('2');
    const ago=n=>new Date(Date.now()-n*864e5).toISOString().slice(0,10);
    await page.getByLabel('Dátum nákupu').fill(ago(200));await page.getByLabel(/Prvý vstup/).fill(ago(30));await expect(page.getByText(/Pozor, prvý vstup je neskôr/)).toBeVisible();await shot('neskory-vstup');
    await page.getByLabel(/Prvý vstup/).fill('');await page.getByLabel('Dátum nákupu').fill(today);await expect(page.getByText(/Pozor, prvý vstup/)).toHaveCount(0);}
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth),true);await shot(mode==='before'?'balicek':'balicek-od-januara');
   await page.getByRole('button',{name:'Uložiť službu'}).click();await expect(page).toHaveTitle('saved');
   assert.equal(writes.length,1);assert.equal(writes[0].operation_type,'IMPORT_ENTITLEMENT');
   assert.deepEqual(writes[0].payload,{customer_id:id(1),expected_revision:'3',package_id:id(9),purchased_on:today,first_visit_on:null,used:mode==='before'?[]:[{grant_no:4,used_units:'1'},{grant_no:5,used_units:'1'},{grant_no:6,used_units:'1'}]});
   // switching back to a single pass shows the old fields only
   await page.reload();await select.selectOption({label:'Balíček IMPULZ'});await select.selectOption({label:'Mesačná permanentka'});await expect(page.getByLabel('Dátum nákupu')).toBeHidden();await expect(page.getByLabel('Dátum začiatku')).toBeVisible();await expect(page.getByText('Balíček obsahuje:')).toBeHidden();
  }
  assert.deepEqual(errors,[]);await page.close();
 }
}finally{await browser.close();}
console.log('crm opening package QA ok');
