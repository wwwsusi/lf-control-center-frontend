// Client profile: purchase and visit dates copied from paper cards; synthetic data only, no external requests.
import {chromium,webkit,expect} from '@playwright/test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const types={css:'text/css',mjs:'text/javascript',woff:'font/woff'};
const browser=await (process.env.LF_UX_BROWSER==='webkit'?webkit:chromium).launch(process.env.LF_BROWSER_EXECUTABLE?{executablePath:process.env.LF_BROWSER_EXECUTABLE}:{});
const customer={id:'c1',name:'Testovacia Klientka',status:'ACTIVE',revision:'1',phone:null,email:null};
const pass=(id,service_name,units,used,o={})=>({id,service_id:'s'+id,service_name,status:'ENABLED',revision:'1',origin:'OPENING_BALANCE',type_at_purchase:'VISIT_COUNT',included_units_at_purchase:String(units),consumed:'0',opening_used_units:String(used),activated_on:'2026-09-21',expires_on:'2099-03-22',...o});
const entitlements=[pass('e1','Osobné tréningy 10+1',11,7,{service_unit:'balík tréningov'}),pass('e2','15 vstupov',15,3)];
const paper_history=[{entitlement_id:'e1',service_name:'Osobné tréningy 10+1',purchased_on:'2026-09-21',bought:true,amount_eur:'180.00',visits:['2026-09-21','2026-09-29','2026-10-06','2026-10-13','2026-10-20','2026-11-03','2026-11-10']},{entitlement_id:'e2',service_name:'15 vstupov',purchased_on:null,bought:true,amount_eur:'81.00',visits:['2026-09-18','2026-09-25','2026-09-25']}];
const crmVisits=[{id:'v1',business_date:'2026-12-28',admission_code:'ENTITLEMENT',service_name:null}],crmBuys=[{sale_id:'p1',business_date:'2026-12-28',lines:[{name:'Shaker 700 ml',quantity:'1'}],total:'7.00',state:'SOLD'}];
const priced={paper_spent_eur:'261.00',paper_unpriced:'0'};
const cases={'len-papier':{spent:priced,paper_history,visits:[],purchases:[]},'papier-a-crm':{spent:priced,paper_history,visits:crmVisits,purchases:crmBuys},'chyba-suma':{spent:{paper_spent_eur:'180.00',paper_unpriced:'1'},paper_history:[paper_history[0],{...paper_history[1],amount_eur:null}],visits:[],purchases:[]},'bez-papiera':{spent:{paper_spent_eur:'0',paper_unpriced:'0'},paper_history:[],visits:[],purchases:[]},'stary-server':{visits:[],purchases:[]}};
try{
 for(const theme of ['dark','light'])for(const width of [1440,768,375])for(const [mode,history] of Object.entries(cases)){
  const page=await browser.newPage({viewport:{width,height:700},deviceScaleFactor:process.env.LF_SHOT_DIR?2:1}),errors=[];page.setDefaultTimeout(5000);page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/*',async route=>{const url=new URL(route.request().url());assert.equal(url.origin,'https://crm.test');const type=types[url.pathname.split('.').pop()];
   if(type)return route.fulfill({contentType:type,body:await readFile(new URL('../web'+url.pathname,import.meta.url))});
   if(url.pathname!=='/')return route.fulfill({status:204,body:''});
   await route.fulfill({contentType:'text/html',body:`<!doctype html><html lang="sk" data-theme="${theme}"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><link rel="stylesheet" href="/home.css"><link rel="stylesheet" href="/crm.css"><body><div class="home-shell"><main id="root" class="crm-main"></main></div><script type="module">
    import {mountClientProfile} from '/crm-client-view.mjs';window.calls=[];const log=name=>x=>window.calls.push([name,x?.id??x?.sale_id??null]);
    mountClientProfile({root:document.querySelector('#root'),api:async()=>({items:[]}),owner:true,data:${JSON.stringify({customer,entitlements,owner_summary:{registered_on:'2026-12-27',total_spent_eur:history.purchases.length?'7.00':'0',purchases_count:'0',...history.spent},...history})},onVisit(){},onShop(){},onEdit(){},onBack(){},onAuthFailure(){throw Error('auth');},onAddPass(){},onEditPass:log('edit'),onCancelPurchase:log('cancel')});
   </script>`});});
  await page.goto('https://crm.test/');await page.evaluate(()=>document.fonts.ready);
  const paper=page.locator('.crm-paper-history:visible'),box=page.locator('.crm-profile-history'),shot=n=>process.env.LF_SHOT_DIR?page.locator('.crm-profile').screenshot({path:`${process.env.LF_SHOT_DIR}/${theme}-${width}-${mode}-${n}.png`}):null;
  if(!history.paper_history?.length){await expect(page.locator('.crm-paper-history')).toHaveCount(0);await expect(box).toContainText('Zatiaľ žiadne nákupy.');await expect(page.locator('.crm-profile')).not.toContainText('papiera');}
  else{
   const spent={'len-papier':'261,00 €z papiera','papier-a-crm':'268,00 €z toho 261,00 € z papiera','chyba-suma':'180,00 €z papiera · 1 nákup z papiera bez sumy'}[mode];
   await expect(page.locator('.crm-data-grid>strong').last()).toHaveText(spent);
   await expect(paper.locator('li')).toHaveText(['21. 9. 2026Osobné tréningy 10+1 · 180,00 €','Bez dátumu15 vstupov'+(mode==='chyba-suma'?'':' · 81,00 €')]);
   if(mode!=='papier-a-crm')await expect(box).toContainText('Cez CRM zatiaľ žiadne nákupy.');else await expect(box.locator('tbody tr')).toHaveCount(1);
   await shot('nakupy');await page.getByRole('button',{name:'Návštevy',exact:true}).click();
   await expect(paper.locator('li')).toHaveCount(5);await expect(paper.locator('li').first()).toHaveText('10. 11. 2026Osobné tréningy 10+1');await shot('navstevy');
   await paper.getByRole('button',{name:'Zobraziť všetky z papiera (10)'}).click();await expect(paper.locator('li')).toHaveCount(10);await expect(paper.getByRole('button')).toHaveCount(0);
  }
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth),true,mode+' '+width);
  assert.deepEqual(errors,[]);await page.close();
 }
}finally{await browser.close();}
console.log('crm paper history QA ok');
