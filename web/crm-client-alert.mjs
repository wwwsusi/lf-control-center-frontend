// What reception should tell the client on arrival: the pass ends soon, the last visits are left, today is her name day.
// Reads only. The offer opens a purchase with the pass prepared; nothing is written until reception confirms that purchase.
import {entitlementView,isTraining,lastValidDay,skDate,unitWords} from './crm-client-view.mjs';
import {packageBlock,passName} from './crm-checkin.mjs';
import {todayIso} from './crm-header-info.mjs';
import {NAMEDAYS_SK} from './crm-namedays-sk.mjs';
const DAY=86400000;
const eur=v=>new Intl.NumberFormat('sk-SK',{style:'currency',currency:'EUR'}).format(Number(v));
const plain=v=>String(v??'').normalize('NFD').replace(/\p{M}/gu,'').toLocaleLowerCase('sk');
// Reception writes the first name first; a surname that is also a first name must not match.
export function hasNameDay(name,today){
 const names=NAMEDAYS_SK[String(today).slice(5)],first=plain(String(name??'').trim().split(/\s+/)[0]);
 return Array.isArray(names)&&first!==''&&names.some(n=>plain(n)===first);
}
const isTime=e=>e.type_at_purchase==='TIME_ACCESS';
const unitsLeft=e=>Number(e.included_units_at_purchase)-Number(e.consumed||0)-Number(e.opening_used_units||0);
// Passes for training only: a single service (START, a body measurement) or a counted part of a package is not a pass to extend.
const isPass=e=>(!e.status||e.status==='ENABLED')&&(isTime(e)||!e.package&&Number(e.included_units_at_purchase)>2);
const daysText=n=>n<=0?'dnes':n===1?'zajtra':'o '+n+' '+(n<5?'dni':'dní');
// Pure. "Soon" is the rule of the status chip (membershipView), so the alert and the chip can never disagree.
export function clientAlert({customer,entitlements},today=todayIso()){
 const nameday=hasNameDay(customer?.name,today),usable=(Array.isArray(entitlements)?entitlements:[]).filter(isPass).map(e=>({e,view:entitlementView(e,today)})).filter(x=>x.view.tone!=='danger');
 const ending=usable.filter(x=>x.view.tone==='warning'&&!packageBlock(x.e)).sort((a,b)=>String(a.e.expires_on??'9').localeCompare(String(b.e.expires_on??'9')))[0]?.e;
 if(!ending)return nameday?{nameday,pass:null}:null;
 const left=isTime(ending)?null:unitsLeft(ending),last=ending.expires_on?lastValidDay(ending.expires_on):null;
 const training=isTraining(ending.service_unit),words=unitWords(ending.service_unit);
 const title=left!==null&&left<=2?(left===1?'Zostáva posledný '+words.one:'Zostávajú posledné '+left+' '+words.few):(training?'Tréningy končia ':'Permanentka končí ')+daysText(Math.round((Date.parse(last)-Date.parse(today))/DAY));
 // Paid trainings do not include the entry, so they never stand in for a pass, and a pass never for trainings.
 const covered=usable.some(x=>x.e!==ending&&x.view.tone!=='warning'&&isTraining(x.e.service_unit)===training);
 return {nameday,pass:{title,detail:passName(ending)+(last?', platí do '+skDate(last).replace(/ /g,'\u00a0'):'')+'.',covered,training,entitlement:covered||ending.package?null:ending}};
}
// Pure: the same pass again and, when it is cheaper per month or per visit, one bigger pass of the same category (at most three times the size;
// the smallest one when several cost the same). Every price and size comes from the catalogue; without the size only the same pass is offered.
export function renewalOffers(entitlement,catalogue){
 const items=Array.isArray(catalogue)?catalogue:[],same=items.find(i=>i.id===entitlement?.service_id);if(!same)return [];
 const size=i=>{const n=Number(i.pass?.type==='TIME_ACCESS'?i.pass.months:i.pass?.units);return Number.isFinite(n)&&n>0?n:null;};
 const price=i=>Number(i.current_price_eur),each=i=>price(i)/size(i),time=isTime(entitlement),base=size(same);
 const perVisit=i=>time||!size(i)?null:eur(each(i))+' za '+unitWords(i.unit).one;
 const offers=[{item:same,note:perVisit(same)??(same.activation_choices?'Začne platiť až prvým vstupom':null)}];
 if(!base)return offers;
 const better=items.filter(i=>i.id!==same.id&&i.category===same.category&&isTraining(i.unit)===isTraining(same.unit)&&i.pass?.type===same.pass.type&&size(i)>base&&size(i)<=base*3&&each(i)<each(same)-0.004)
  .sort((a,b)=>Math.abs(each(a)-each(b))<0.004?size(a)-size(b):each(a)-each(b))[0];
 if(better)offers.push({item:better,note:perVisit(better)??'Ušetrí '+eur(price(same)*size(better)/base-price(better))+' za rovnaký čas'});
 return offers;
}
const el=(tag,value,cls)=>{const x=document.createElement(tag);if(value!==undefined)x.textContent=String(value);if(cls)x.className=cls;return x;};
// Returns the box, or null when there is nothing to say. compact: the offer opens on a click, so that the visit tiles stay close.
export function clientAlertBox({data,api,onRenew,onAuthFailure,compact=false,today}){
 const alert=clientAlert(data,today);if(!alert)return null;
 const box=el('section',undefined,'crm-client-alert'),{pass}=alert;box.setAttribute('aria-label','Upozornenie pre recepciu');box.dataset.tone=pass?'warning':'info';
 if(!pass){box.append(el('h3','Dnes má meniny'));return box;}
 box.append(el('h3',pass.title),el('p',pass.detail));
 if(pass.covered)box.append(el('p',pass.training?'Ďalšie tréningy už má kúpené.':'Ďalšiu permanentku už má kúpenú.'));
 if(pass.entitlement&&onRenew){
  const row=el('div',undefined,'crm-client-alert-offers');box.append(row);
  const load=async()=>{
   try{
    // The catalogue comes in pages of 20.
    const items=[];let after=null;
    for(let i=0;i<10;i++){const page=await api('/api/crm/read',{body:{view:'CATALOGUE',...(after?{after}:{})}});if(!box.isConnected)return;items.push(...page.items);after=page.next;if(!after)break;}
    const offers=renewalOffers(pass.entitlement,items);
    row.replaceChildren(...offers.map(({item,note},i)=>{const b=el('button');b.type='button';b.append(el('span',(i?'':'Predĺžiť · ')+item.name+' · '+eur(item.current_price_eur)));if(note)b.append(el('small',note));b.addEventListener('click',()=>onRenew(item));return b;}));
    if(!offers.length)row.replaceWith(el('p','Túto permanentku teraz v ponuke nemáme. Vyber inú v nákupe.'));
   }catch(error){
    if(!box.isConnected||error?.name==='AbortError')return;
    if(['AUTH_REQUIRED','FORBIDDEN','CRM_NOT_ACTIVE'].includes(error?.code)){onAuthFailure(error.code);return;}
    row.replaceWith(el('p','Ponuku predĺženia sa nepodarilo načítať. Permanentku pridáš cez nákup.'));
   }
  };
  if(compact){const b=el('button','Ponúknuť predĺženie');b.type='button';b.addEventListener('click',()=>{b.disabled=true;load();});row.append(b);}
  else queueMicrotask(load);
 }
 if(alert.nameday)box.append(el('p','Dnes má meniny.','crm-client-alert-nameday'));
 return box;
}
