// Owner screens after sign-in, dark and light: the current tab matches the screen, and axe finds no contrast error.
// Synthetic API only. Run after `npm run build`: node scripts/qa-crm-contrast.mjs. Screenshots go to LF_SHOT_DIR when it is set.
import {chromium,expect} from '@playwright/test';
import {createRequire} from 'node:module';
import fs from 'node:fs/promises';
import path from 'node:path';
import {fixture} from '../tests/fixtures/ux-v2.mjs';
import {historyFixture} from '../tests/fixtures/report-history.mjs';

const axe=await fs.readFile(createRequire(import.meta.url).resolve('axe-core/axe.min.js'),'utf8');
const root=path.resolve(process.env.LF_QA_ROOT||path.resolve(import.meta.dirname,'../dist')),shots=process.env.LF_SHOT_DIR;
const id=n=>'70000000-0000-4000-8000-'+String(n).padStart(12,'0');
const day='2026-12-21',at=t=>day+'T'+t+':00Z';
const pass=(expires_on,consumed)=>({type:'VISIT_COUNT',activated_on:'2026-10-01',expires_on,included_units:'10',consumed});
const clients=[['TEST Anna Vzorová',pass('2027-03-01','3')],['TEST Berta Vzorová',pass('2026-12-23','9')],['TEST Cecília Vzorová',null]].map(([name,membership],i)=>({id:id(i+1),name,phone:null,email:'klientka'+i+'@example.com',status:'ACTIVE',revision:'1',membership,last_visit_on:day,owner_summary:{registered_on:'2026-11-01',total_spent_eur:'57.00'}}));
const price=(n,name,category,current_price_eur)=>({id:id(n),business_id:'LF-SVC-90'+n,name,category,current_price_eur,unit:'vstup',description:'Syntetický opis',requires_customer:false,catalogue_fingerprint:'a'.repeat(64)});
const reads={
 TODAY:{date:day,day:{opening_status:'OPEN',visits_completeness:'PARTIAL',sales_completeness:'PARTIAL',payments_completeness:'PARTIAL'},next:null,
  summary:{people:3,visits:3,single_entry:1,multisport:1,entitlement:1,passes:[{name:'10-vstupová permanentka',count:1}],services:[],services_total:0,products:[{name:'Syntetický nápoj',count:2}],products_total:2,
   records:[{type:'VISIT',time:at('08:05'),status:'POSTED',client:'TEST Anna Vzorová',known:true,customer_id:id(1),detail:'10-vstupová permanentka',total:null},{type:'SALE',time:at('09:10'),status:'CANCELLED',client:null,known:false,detail:'Syntetický nápoj',total:'2.80'}]},
  items:[]},
 STOCK:{read_only:true,truncated:false,items:[['OK','14','5'],['LOW','3','6'],['OUT','0','2'],['UNCOUNTED',null,null]].map(([status,quantity,minimum],i)=>({id:id(10+i),business_id:'LF-PROD-90'+i,name:'Syntetický produkt '+(i+1),variant_package:'60 g',unit:'ks',lifecycle:'ACTIVE',counted:status!=='UNCOUNTED',quantity,minimum,status,last_kind:quantity?'SALE':null,last_movement_at:quantity?at('09:15'):null,last_receipt_on:null}))},
 CUSTOMERS:{items:clients,next:null},OWN_CHECKOUTS:{items:[],next:null},CANCELLED_TODAY:{date:day,items:[]},
 OWNER_CONTROL_CENTER:{dashboard:fixture()},HISTORICAL_REPORT:{snapshot:historyFixture({daily:false})},SOCIAL_MEDIA_REPORT:{social:{weekly:[],accounts:{},posts:[],covered_through:null,last_synced_at:null},read_only:true},
 PRICE_LIST:{kind:'SERVICES',read_only:true,next:null,items:[price(4,'Syntetický vstup','Vstup','6.00'),price(5,'Syntetická permanentka','Permanentka','57.00')]}
};
const summary=(from,to)=>({period:{from,to},coverage:{recorded_days:'0',missing_days:'2',complete_days:'0',open_days:'0',unknown_opening_days:'0',incomplete_days:'0'},attendance:[],items:[],
 sales:{confirmed_sales:'0',confirmed_sales_eur:'0',confirmed_receipts_eur:'0',confirmed_refunds_eur:'0',net_confirmed_payments_eur:'0',multisport_receipts_eur:'0',multisport_confirmed_visits:'0',total_recognized_receipts_eur:'0'},
 limitations:{costs:'NOT_CONNECTED',profit:'NOT_CALCULATED',multisport_receipts:'COMPLETE'}});
const tabs=[['reception','Recepcia'],['today','Dnešné záznamy'],['tasks','Úlohy'],['stock','Sklad'],['reporting','Reporting']];
const browser=await chromium.launch(),problems=[];
if(shots)await fs.mkdir(shots,{recursive:true});
try{
 const run=async(theme,width)=>{
  const page=await browser.newPage({viewport:{width,height:900},deviceScaleFactor:shots?2:1}),errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/*',async route=>{
   const url=new URL(route.request().url()),json=(data,status=200)=>route.fulfill({status,contentType:'application/json',body:JSON.stringify(data)});
   if(url.origin!=='https://crm.test')return route.abort();
   const session={expires_at:new Date(Date.now()+900000).toISOString()};
   if(url.pathname==='/config.json')return json({connectionMode:'same-origin',eventServiceUrl:'',scope:'Synthetic browser QA'});
   if(url.pathname==='/api/health')return json({ok:true,configured:true});
   if(url.pathname==='/api/crm/session')return json({...session,active:true,role:'OWNER_ADMIN',actor_id:'synthetic',workspace_enabled:true,price_list_enabled:true,report_summary_enabled:true,owner_tasks_enabled:true,stock_enabled:true,csrf_token:'synthetic'});
   if(url.pathname==='/api/crm/read'){const {view,date_from,date_to}=route.request().postDataJSON();if(view==='REPORT_SUMMARY')return json(summary(date_from,date_to));return view==='SESSION_ACTIVITY'?json({...session,read_only:true}):reads[view]?json(reads[view]):json({code:'POLICY_BLOCKED'},422);}
   if(url.pathname.startsWith('/api/'))return json({code:'NOT_FOUND'},404);
   const file=path.resolve(root,'.'+(url.pathname==='/crm'?'/crm.html':url.pathname));
   try{return await route.fulfill({body:await fs.readFile(file),contentType:({'.html':'text/html','.mjs':'text/javascript','.css':'text/css','.woff':'font/woff','.woff2':'font/woff2','.png':'image/png'})[path.extname(file)]||'application/octet-stream'});}catch{return route.fulfill({status:404,body:''});}
  });
  await page.goto('https://crm.test/crm');await expect(page.locator('#crm-workspace')).toBeVisible();
  if(theme==='light')await page.evaluate(()=>document.documentElement.dataset.theme='light');
  await page.addStyleTag({content:'*{transition:none!important;animation:none!important}'});await page.addScriptTag({content:axe});
  const check=async name=>{
   await page.waitForTimeout(250);
   const found=await page.evaluate(async()=>(await window.axe.run(document,{runOnly:['color-contrast']})).violations.flatMap(v=>v.nodes.map(n=>n.target.join(' ')+' | '+(n.any[0]?.message||''))));
   for(const f of found)problems.push(`${theme} ${width} ${name}: ${f}`);
   if(shots)await page.screenshot({path:`${shots}/${theme}-${width}-${name}.png`});
  };
  const open=view=>page.evaluate(v=>document.querySelector(`[data-view="${v}"]`).click(),view);
  const tile=name=>page.locator('.crm-reception-action').filter({has:page.getByRole('heading',{name,exact:true})}).getByRole('button').click({timeout:5000});
  for(const [view,label] of tabs){
   await open(view);
   const current=await page.evaluate(()=>[...document.querySelectorAll('[data-view][aria-current=page]')].map(b=>b.dataset.view).join());
   if(current!==view)problems.push(`${theme} ${width}: tab "${label}" is open but "${current}" is marked`);
   await check(view);
  }
  await open('reception');await tile('Cenník');await check('cennik');
  await open('reception');await tile('Zoznam klientov');await check('klientky');
  if(errors.length)problems.push(`${theme} ${width}: ${errors.join('; ')}`);
  await page.close();
 };
 await Promise.all(['dark','light'].map(async theme=>{for(const width of [1440,768,375])await run(theme,width);}));
}finally{await browser.close();}
if(problems.length){console.error('CONTRAST FAIL '+problems.length+'\n'+problems.join('\n'));process.exit(1);}
console.log('CONTRAST PASS');
