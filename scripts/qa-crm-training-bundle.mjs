// "Osobné tréningy 10+1" next to an entry pass: profile, arrival and purchase; synthetic data only, no external requests.
import {chromium,webkit,expect} from '@playwright/test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const types={css:'text/css',mjs:'text/javascript',woff:'font/woff'},id=n=>'80000000-0000-4000-8000-'+String(n).padStart(12,'0');
const browser=await (process.env.LF_UX_BROWSER==='webkit'?webkit:chromium).launch(process.env.LF_BROWSER_EXECUTABLE?{executablePath:process.env.LF_BROWSER_EXECUTABLE}:{});
const customer={id:id(1),name:'Testovacia Klientka',status:'ACTIVE',revision:'1',phone:null,email:null};
const base={status:'ENABLED',revision:'1',origin:'PURCHASE',type_at_purchase:'VISIT_COUNT',validity_value_at_purchase:6,validity_unit_at_purchase:'MONTH',opening_used_units:'0',activated_on:'2027-01-04',expires_on:'2099-07-05'};
const entitlements=[{...base,id:id(3),service_id:id(42),service_name:'Osobné tréningy 10+1',service_unit:'balík tréningov',included_units_at_purchase:'11',consumed:'3'},{...base,id:id(4),service_id:id(5),service_name:'10-vstupová permanentka',service_unit:'vstup',included_units_at_purchase:'10',consumed:'4'}];
const item={id:id(42),business_id:'LF-SVC-042',name:'Osobné tréningy 10+1',category:'Skupinové cvičenia a služby',unit:'balík tréningov',current_price_eur:'180.00',currency:'EUR',catalogue_fingerprint:'a'.repeat(64),requires_customer:true,pass:{type:'VISIT_COUNT',units:11},units_sold_90d:0};
const screens={
 profil:"import {mountClientProfile} from '/crm-client-view.mjs';mountClientProfile({root,api,data:{customer,entitlements,visits:[],purchases:[]},onVisit(){},onShop(){},onEdit(){},onBack(){},onAuthFailure});",
 prichod:"import {mountCheckin} from '/crm-checkin.mjs';mountCheckin({root,api,customer,quick:true,onBack(){},onAuthFailure});",
 nakup:"import {mountPurchase} from '/crm-purchase.mjs';mountPurchase({root,api,customer,kinds:['services'],onAuthFailure});"};
try{
 for(const theme of ['dark','light'])for(const width of [1440,768,375])for(const [mode,script] of Object.entries(screens)){
  const page=await browser.newPage({viewport:{width,height:800},deviceScaleFactor:process.env.LF_SHOT_DIR?2:1}),errors=[];page.setDefaultTimeout(5000);page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/*',async route=>{const url=new URL(route.request().url());assert.equal(url.origin,'https://crm.test');const type=types[url.pathname.split('.').pop()];
   if(type)return route.fulfill({contentType:type,body:await readFile(new URL('../web'+url.pathname,import.meta.url))});
   if(url.pathname!=='/')return route.fulfill({status:204,body:''});
   await route.fulfill({contentType:'text/html',body:`<!doctype html><html lang="sk" data-theme="${theme}"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><link rel="stylesheet" href="/home.css"><link rel="stylesheet" href="/crm.css"><body><div class="home-shell"><main id="root" class="crm-main crm-big"></main></div><script type="module">
    const root=document.querySelector('#root'),customer=${JSON.stringify(customer)},entitlements=${JSON.stringify(entitlements)},onAuthFailure=()=>{throw Error('auth');};
    const api=async(path,{body}={})=>body?.view==='ADMISSIONS'?{items:[{id:'${id(2)}',revision:'1',code:'ENTITLEMENT',label_sk:'Permanentka'}]}:body?.view==='CUSTOMER'?{customer,entitlements}:{items:body?.view==='CATALOGUE'?[${JSON.stringify(item)}]:[],next:null};
    ${script}
   </script>`});});
  await page.goto('https://crm.test/');await page.evaluate(()=>document.fonts.ready);
  if(mode==='profil'){await expect(page.locator('body')).toContainText('8 z 11 tréningov');await expect(page.locator('body')).toContainText('6 z 10 vstupov');}
  if(mode==='prichod'){await expect(page.getByRole('button',{name:'Zapísať tréning · Osobné tréningy 10+1'})).toContainText('Zostáva 8 z 11 tréningov');await expect(page.getByRole('button',{name:'Zapísať vstup · permanentka na vstupy'})).toContainText('Zostáva 6 z 10 vstupov');}
  if(mode==='nakup')await expect(page.locator('body')).toContainText(/180,00\s€ \/ balík tréningov/);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth),true,mode+' '+width);
  if(process.env.LF_SHOT_DIR)await page.locator('#root').screenshot({path:`${process.env.LF_SHOT_DIR}/${theme}-${width}-${mode}.png`});
  assert.deepEqual(errors,[]);await page.close();
 }
}finally{await browser.close();}
console.log('crm training bundle QA ok');
