// Client profile: one package = one box with its services; synthetic data only, no external requests.
import {chromium,webkit,expect} from '@playwright/test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const types={css:'text/css',mjs:'text/javascript',woff:'font/woff'};
const browser=await (process.env.LF_UX_BROWSER==='webkit'?webkit:chromium).launch(process.env.LF_BROWSER_EXECUTABLE?{executablePath:process.env.LF_BROWSER_EXECUTABLE}:{});
const customer={id:'c1',name:'Testovacia Klientka',status:'ACTIVE',revision:'1',phone:null,email:null};
const terms={name:'Balíček IMPULZ',usable_from:'2027-01-01',not_yet_usable:true,start_by:'2099-03-22',start_expired:false,key:'k1',bought_on:'2026-12-22',started:false};
const part=(n,service_name,units,pkg,o={})=>({id:pkg.key+n,service_id:'s'+service_name,service_name,status:'ENABLED',revision:'1',origin:'OPENING_BALANCE',type_at_purchase:units?'VISIT_COUNT':'TIME_ACCESS',included_units_at_purchase:units?String(units):null,consumed:'0',opening_used_units:'0',activated_on:units?'2026-12-22':null,expires_on:null,package:{...pkg,part:n},...o});
const impulz=(pkg,used={},pass={})=>[part(2,'Skupinové tréningy na hudbu',3,pkg,used[2]),part(1,'Lady Fitness START — onboarding produkt',1,pkg,used[1]),part(3,'Mesačná permanentka',null,pkg,pass)];
const begun={...terms,not_yet_usable:false,started:true};
const single={id:'x1',service_id:'x',service_name:'10-vstupová permanentka',status:'ENABLED',revision:'1',origin:'PURCHASE',type_at_purchase:'VISIT_COUNT',included_units_at_purchase:'10',consumed:'4',opening_used_units:'0',activated_on:'2026-12-01',expires_on:'2099-06-02',cancel:null};
const sold={...terms,name:'Balíček PREMENA',key:'k2'},cancel={sale_id:'sale1'};
const premena=[part(5,'Meranie tela (InBody)',1,sold),part(1,'3-mesačná permanentka',null,sold),part(2,'Seminár „Poznaj svoje telo" / komplexný zdravotno-vzdelávací seminár',1,sold),part(6,'Meranie tela (InBody)',1,sold),part(4,'Osobný tréning',3,sold),part(3,'Tréningový plán na mieru',1,sold),part(7,'Meranie tela (InBody)',1,sold)].map(e=>({...e,origin:'PURCHASE',cancel}));
const old=impulz(terms).map(e=>{const {key,part:p,bought_on,started,...rest}=e.package;return {...e,package:rest};});
const cases={'pred-zaciatkom':impulz(terms),'vyuziva-a-ina':[...impulz(begun,{1:{consumed:'1'},2:{consumed:'1'}},{activated_on:'2027-01-05',expires_on:'2099-02-06'}),single],'premena-predana':premena,'stary-server':old};
try{
 for(const theme of ['dark','light'])for(const width of [1440,768,375])for(const [mode,entitlements] of Object.entries(cases)){
  const page=await browser.newPage({viewport:{width,height:700},deviceScaleFactor:process.env.LF_SHOT_DIR?2:1}),errors=[];page.setDefaultTimeout(5000);page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/*',async route=>{const url=new URL(route.request().url());assert.equal(url.origin,'https://crm.test');const type=types[url.pathname.split('.').pop()];
   if(type)return route.fulfill({contentType:type,body:await readFile(new URL('../web'+url.pathname,import.meta.url))});
   if(url.pathname!=='/')return route.fulfill({status:204,body:''});
   await route.fulfill({contentType:'text/html',body:`<!doctype html><html lang="sk" data-theme="${theme}"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><link rel="stylesheet" href="/home.css"><link rel="stylesheet" href="/crm.css"><body><div class="home-shell"><main id="root" class="crm-main"></main></div><script type="module">
    import {mountClientProfile} from '/crm-client-view.mjs';window.calls=[];const log=name=>x=>window.calls.push([name,x?.id??x?.sale_id??null]);
    mountClientProfile({root:document.querySelector('#root'),api:async()=>({items:[]}),data:${JSON.stringify({customer,entitlements,visits:[],purchases:[]})},onVisit(){},onShop(){},onEdit(){},onBack(){},onAuthFailure(){throw Error('auth');},onAddPass(){},onEditPass:log('edit'),onCancelPurchase:log('cancel')});
   </script>`});});
  await page.goto('https://crm.test/');await page.evaluate(()=>document.fonts.ready);
  const boxes=page.locator('.crm-profile-package'),rows=boxes.locator('li');
  if(mode==='stary-server'){await expect(boxes).toHaveCount(0);await expect(page.locator('.crm-profile-ent')).toHaveCount(3);}
  else{
   await expect(boxes).toHaveCount(1);await expect(page.getByRole('heading',{name:'Permanentky a balíčky'})).toBeVisible();
   if(mode==='pred-zaciatkom'){await expect(rows).toHaveText(['Mesačná permanentkazačne 1. vstupom','Lady Fitness START1 z 1','Skupinové tréningy na hudbu3 z 3']);await expect(boxes).toContainText('Využitie od 1. 1. 2027');await page.getByRole('button',{name:'Upraviť balíček'}).click();assert.deepEqual(await page.evaluate(()=>window.calls),[['edit','k12']]);}
   if(mode==='vyuziva-a-ina'){await expect(rows).toHaveText(['Mesačná permanentkado 5. 2. 2099','Lady Fitness STARTVyužité','Skupinové tréningy na hudbu2 z 3']);await expect(page.locator('.crm-profile-ent')).toHaveCount(1);}
   if(mode==='premena-predana'){await expect(rows).toHaveCount(5);await expect(rows.last()).toHaveText('Meranie tela (InBody)3 z 3');await expect(page.getByRole('button',{name:'Zrušiť nákup'})).toHaveCount(1);await page.getByRole('button',{name:'Zrušiť nákup'}).click();assert.deepEqual(await page.evaluate(()=>window.calls),[['cancel','sale1']]);}
  }
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth),true,mode+' '+width);
  if(process.env.LF_SHOT_DIR)await page.locator('.crm-profile').screenshot({path:`${process.env.LF_SHOT_DIR}/${theme}-${width}-${mode}.png`});
  assert.deepEqual(errors,[]);await page.close();
 }
}finally{await browser.close();}
console.log('crm profile package QA ok');
