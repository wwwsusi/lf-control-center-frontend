// One-click anonymous single entry: sale -> confirmation -> visit, driven by one explicit click.
// Every mutation has its own stable request_id, so a lost response is verified with a readback and never replayed as a new operation.
import {purchaseLine} from './crm-purchase.mjs';
import {isConnectionLoss,createReconnect,WAITING_TEXT,visitPayload,entryTile} from './crm-checkin.mjs';
import {showToast} from './crm-toast.mjs';
import {loadCataloguePages} from './crm-catalogue.mjs';
const AUTH=['AUTH_REQUIRED','FORBIDDEN','CRM_NOT_ACTIVE'],DEFINITIVE=['VALIDATION_ERROR','POLICY_BLOCKED','REVISION_CONFLICT','BUSINESS_REJECTED'];
const eur=v=>new Intl.NumberFormat('sk-SK',{style:'currency',currency:'EUR'}).format(Number(v));
const el=(tag,value,cls)=>{const x=document.createElement(tag);if(value!==undefined)x.textContent=String(value);if(cls)x.className=cls;return x;};
// Both single-entry services are named "Jednorazový vstup"; the catalogue category tells them apart.
export function entryAudience(item){
 const category=String(item?.category??'').trim();
 if(/študent|senior/i.test(category))return 'Študent / senior';
 if(/^dospel/i.test(category))return 'Dospelí';
 return category;
}
export const entryTitle=item=>{const audience=entryAudience(item);return audience?item.name+' · '+audience:item.name;};
// Only services sold by the entry belong on this screen. Training, plans, measurements and Zumba are sold under "Prišla nakupovať".
export const isSingleEntryService=item=>item?.requires_customer!==true&&item?.unit==='vstup';
export function mountSingleEntry({root,api,onAuthFailure,onDone=()=>{},bannerMs=3000}){
 let live=true,busy=false,items=[],admission=null,leftovers=[],loading=true,ctx=null,notice=null,bannerTimer=0,toast=null,celebrating=false;
 const controller=new AbortController(),signal=controller.signal;
 const read=body=>api('/api/crm/read',{body,signal});
 function clearToast(){clearTimeout(bannerTimer);toast?.close(true);toast=null;}
 function finish(){if(!live||!celebrating)return;celebrating=false;toast=null;onDone();}
 function say(kind,text,sub){
  if(kind==='ok'){celebrating=true;notice=null;toast?.close(true);toast=showToast({text,sub,ms:bannerMs,onClose:finish});return;}
  notice={kind,text,sub};
 }
 async function load(){
  try{
   const [a,c]=await Promise.all([read({view:'ADMISSIONS'}),loadCataloguePages(api,{kind:'SERVICES',mode:'CATALOGUE',signal})]);if(!live)return;
   admission=a.items.find(x=>x.code==='SINGLE_ENTRY')??null;items=c.filter(isSingleEntryService);
   if(admission){const e=await read({view:'ENTRY_PURCHASES',admission_id:admission.id});if(!live)return;leftovers=e.items.filter(x=>x.customer_id===null);}
  }catch(error){if(!live||error.name==='AbortError')return;if(AUTH.includes(error.code)){onAuthFailure(error.code);return;}say('error','Možnosti vstupu sa nepodarilo načítať.');}
  finally{if(live){loading=false;render();}}
 }
 async function stageResult(stage,verify){
  const request_id=ctx.req[stage]??=crypto.randomUUID();
  if(verify)return api('/api/crm/readback?request_id='+encodeURIComponent(request_id),{signal});
  let payload;
  if(stage==='create')payload={customer_id:null,customer_revision:null,lines:[purchaseLine(ctx.item,'services',1,{customer_id:null,customer_revision:null})]};
  else if(stage==='confirm'){
   if(!ctx.checkout){ctx.checkout=await read({view:'OWN_CHECKOUT',sale_id:ctx.saleId});if(!live)return null;}
   const {sale,catalogue,resume_blocked}=ctx.checkout;if(resume_blocked)throw Object.assign(Error('BLOCKED'),{code:'BUSINESS_REJECTED'});
   payload={sale_id:sale.id,expected_revision:sale.revision,customer_revision:null,line_fingerprint:sale.line_fingerprint,catalogue};
  }else{
   const page=await read({view:'ENTRY_PURCHASES',admission_id:admission.id});if(!live)return null;
   const purchase=page.items.find(x=>x.sale_id===ctx.saleId&&x.customer_id===null);if(!purchase)throw Object.assign(Error('NOT_FOUND'),{code:'BUSINESS_REJECTED'});
   payload=visitPayload(admission,null,null,purchase);
  }
  return api('/api/crm/operations',{body:{request_id,operation_type:{create:'CREATE_SALE',confirm:'CONFIRM_SALE',visit:'CHECK_IN'}[stage],payload},signal});
 }
 const reconnect=createReconnect({isLive:()=>live&&Boolean(ctx?.unverified),isBusy:()=>busy,run:()=>drive(false),onGiveUp:()=>{if(live&&ctx){say('error','Spojenie sa neobnovilo. Zápis zostáva nepotvrdený, over ho tlačidlom.');render();}}});
 async function drive(verify=false){
  if(!live||busy||!ctx)return;busy=true;ctx.unverified=false;notice=null;render();let verifying=false;
  try{
   while(ctx.stage!=='done'){
    verifying=verify;const data=await stageResult(ctx.stage,verify);verifying=false;if(!live||!data)return;verify=false;
    if(data.operation?.state==='REJECTED')throw Object.assign(Error('REJECTED'),{code:'BUSINESS_REJECTED'});
    if(data.operation?.state!=='COMPLETED')throw Error('UNVERIFIED');
    if(ctx.stage==='create'){if(typeof data.projection?.id!=='string')throw Error('UNVERIFIED');ctx.saleId=data.projection.id;ctx.stage='confirm';}
    else if(ctx.stage==='confirm')ctx.stage='visit';
    else{if(data.operation.target_type!=='visit'||data.projection?.status!=='POSTED')throw Error('UNVERIFIED');ctx.stage='done';}
   }
   say('ok','Návšteva bola uložená a overená.',ctx.label);ctx=null;
  }catch(error){
   if(!live||error.name==='AbortError')return;
   if(AUTH.includes(error.code)){onAuthFailure(error.code);return;}
   if(verifying&&error.code==='BUSINESS_REJECTED'){say('error',ctx?.saleId?'Vstup nie je dokončený. Dokonči ho v časti Kúpený, ale nezapísaný vstup.':'Zápis sa na serveri nenašiel. Nič sa nezapísalo, vstup môžeš zopakovať.');ctx=null;}
   else if(DEFINITIVE.includes(error.code)||error.code==='BUSINESS_REJECTED'){say('error',ctx?.stage==='visit'?'Platba je zapísaná, vstup nie. Nezačínaj odznova: dokonči ho nižšie alebo zruš predaj v časti Dnešné záznamy.':'Vstup sa nepodarilo zapísať. Skontroluj pravidlá a skús znova.');ctx=null;}
   else{ctx.unverified=true;if(isConnectionLoss(error)){reconnect.start();say('error',WAITING_TEXT);}else{reconnect.stop();say('error','Výsledok nie je potvrdený. Over ho, nezapisuj vstup znova.');}}
  }finally{
   busy=false;
   if(live){if(!ctx&&admission){try{const e=await read({view:'ENTRY_PURCHASES',admission_id:admission.id});if(live)leftovers=e.items.filter(x=>x.customer_id===null);}catch{}}render();}
  }
 }
 function start(item){if(busy||ctx||celebrating)return;ctx={item,saleId:null,stage:'create',req:{},label:entryTitle(item)+' · '+eur(item.current_price_eur)};drive();}
 function useLeftover(x){if(busy||ctx||celebrating)return;ctx={item:null,saleId:x.sale_id,stage:'visit',req:{},label:x.display_name_at_sale+' · '+eur(x.actual_unit_price)};drive();}
 function render(){
  if(!live)return;root.replaceChildren();
  if(notice){const b=el('div',undefined,'crm-banner');b.dataset.kind=notice.kind;b.setAttribute('role',notice.kind==='ok'?'status':'alert');b.append(el('strong',notice.text));if(notice.sub)b.append(el('span',notice.sub));root.append(b);}
  if(ctx?.unverified){const row=el('div',undefined,'crm-recovery');for(const [label,fn] of [['Overiť výsledok',()=>drive(true)],['Zopakovať ten istý zápis',()=>drive(false)]]){const b=el('button',label);b.type='button';b.disabled=busy;b.addEventListener('click',fn);row.append(b);}root.append(row);return;}
  if(loading){root.append(el('p','Načítavam možnosti vstupu…'));return;}
  if(!admission||!items.length){root.append(el('p','Jednorazový vstup nie je dostupný.'));return;}
  const grid=el('div',undefined,'crm-price-grid');
  for(const item of items)grid.append(entryTile({name:entryTitle(item),detail:eur(item.current_price_eur),label:'Zapísať · '+entryTitle(item)+' · '+eur(item.current_price_eur),disabled:busy||celebrating,onClick:()=>start(item)}));
  root.append(grid);
  if(busy)root.append(el('p','Zapisujem vstup…','crm-lead'));
  if(leftovers.length){const box=el('section',undefined,'crm-leftover');box.append(el('h3','Kúpený, ale nezapísaný vstup'),el('p','Predchádzajúci zápis sa nedokončil. Zapíš vstup alebo ho nechaj na kontrolu.'));for(const x of leftovers){const service=items.find(i=>i.id===x.service_id),b=el('button','Zapísať vstup · '+(service?entryTitle({...service,name:x.display_name_at_sale}):x.display_name_at_sale)+' · '+eur(x.actual_unit_price));b.type='button';b.disabled=busy;b.addEventListener('click',()=>useLeftover(x));box.append(b);}root.append(box);}
 }
 render();load();
 return {hasPending:()=>busy||Boolean(ctx),dispose(){live=false;reconnect.stop();clearToast();controller.abort();root.replaceChildren();}};
}
