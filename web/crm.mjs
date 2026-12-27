import {mountCatalogue,catalogueIcon,cataloguePreferences,clearCataloguePreferences} from './crm-catalogue.mjs';
import {mountPrivacySummary} from './crm-privacy-summary.mjs';
import {mountHeaderInfo,mountHealth} from './crm-header-info.mjs';
import {mountReporting} from './crm-reporting.mjs';
import {mountCheckin,membershipValidityLabel} from './crm-checkin.mjs';
import {mountAccess} from './crm-access.mjs';
import {mountCustomer} from './crm-customer.mjs';
import {mountOpeningPass} from './crm-opening-pass.mjs';
import {mountOwner,mountDayPrompt} from './crm-owner.mjs';
import {mountCancellation,mountPurchaseCancellation} from './crm-cancel.mjs';
import {showToast} from './crm-toast.mjs';
import {mountPurchase} from './crm-purchase.mjs?v=20261021-customer-link';
import {mountSingleEntry} from './crm-single-entry.mjs';
import {mountSale} from './crm-sale.mjs';
import {skDate,lastValidDay,membershipView,unitWords,mountClientProfile,detectSearchMode} from './crm-client-view.mjs';
import {clientAlertBox} from './crm-client-alert.mjs';
import {mountClientTable} from './crm-client-table.mjs';
import {pinKeyFor,mountScanner,attachReader,parseCardCode} from './crm-scan.mjs';
import {mountCard} from './crm-card.mjs';
import {mountBodyMeasurements} from './crm-body.mjs';
import {mountCalculators,clearPackageDraft} from './crm-packages.mjs';
import {mountControlCenter} from './crm-control-center.mjs?v=20261108-integrated-views';
import {idleRemaining,isTrustedUserActivity,formatIdleRemaining,idleState,logoutRemaining} from './crm-session-idle.mjs?v=20261109-session-bar';
import {todaySummaryModel,TODAY_COLUMNS} from './crm-report-view.mjs';
import {mountTodayStrip} from './crm-today-strip.mjs';
import {mountStock} from './crm-stock.mjs';
// Dark/light switch. The choice lives only in this page: the CRM stores nothing in the browser, so a reload starts dark again.
const themeButton=document.getElementById('crm-theme');
if(themeButton)themeButton.onclick=()=>{const light=document.documentElement.dataset.theme!=='light';if(light)document.documentElement.dataset.theme='light';else delete document.documentElement.dataset.theme;themeButton.textContent=light?'☾ Tmavý režim':'☀ Svetlý režim';themeButton.setAttribute('aria-pressed',String(light));document.querySelector('meta[name="color-scheme"]')?.setAttribute('content',light?'light':'dark');};
// CRM data stays transient: no browser storage, URL contacts, dashboard imports or analytics.
const byId=id=>document.getElementById(id),workspace=byId('crm-workspace'),content=byId('crm-content'),status=byId('crm-status');
let purchase=null,access=null,dayPrompt=null,workspaceEnabled=true,priceListEnabled=false,reportSummaryEnabled=false,ownerTasksEnabled=false,stockEnabled=false;
let controller=null,epoch=0,expiryDeadline=0,expiry=null,idleExpiry=null,poll=null,active=false,actor=null,role=null,view='reception',csrfToken=null,lastUserActivityAt=0,lastActivityRequestAt=0;
const sessionChannel=typeof BroadcastChannel==='function'?new BroadcastChannel('lf-crm-session'):null;
const stateLabel=value=>({ACTIVE:'Aktívna',INACTIVE:'Neaktívna',ENABLED:'Platný',CANCELLED:'Stornované',OPEN:'Otvorené',CLOSED:'Zatvorené',UNKNOWN:'Otvorenosť neznáma',MISSING:'Chýbajú údaje',PARTIAL:'Čiastočné údaje',COMPLETE:'Úplné údaje',DRAFT:'Nedokončené',CONFIRMED:'Potvrdené',PENDING:'Čaká na potvrdenie',POSTED:'Zaúčtované',VISIT_COUNT:'Počet vstupov',TIME_ACCESS:'Časový prístup'})[value]||'Neznámy stav';
let pinDigits='',pinBusy=false;
let cancelUi=null,detachReader=null;
const pinLabels={AUTH_REQUIRED:'Nesprávny PIN. Skús to znova.',RATE_LIMITED:'Príliš veľa pokusov. Počkaj 15 minút alebo sa prihlás e-mailom.',POLICY_BLOCKED:'Prihlásenie PIN-om zatiaľ nie je zapnuté.',AUTH_PROVIDER_UNAVAILABLE:'Prihlasovacia služba je dočasne nedostupná.'};
const labels={AUTH_REQUIRED:'Prihlásenie sa nepodarilo alebo vypršalo. Skontroluj e-mail a heslo a skús to znova.',FORBIDDEN:'Pre tento CRM pohľad nemáš oprávnenie.',POLICY_BLOCKED:'Tento postup čaká na schválené pravidlá.',CRM_NOT_ACTIVE:'Prihlásenie a práca s CRM zatiaľ nie sú dostupné.',VALIDATION_ERROR:'Skontroluj zadané údaje.',AUTH_PROVIDER_UNAVAILABLE:'Prihlasovacia služba je dočasne nedostupná.'};
function node(tag,text,className){const el=document.createElement(tag);if(text!==undefined)el.textContent=String(text);if(className)el.className=className;return el;}
// An unconfirmed write lives only in memory. While one exists, losing the network or hiding the page must not
// discard it: reception would not know whether it was recorded and could enter it twice. Logout, the idle limit,
// session expiry, rejected authorization and leaving the page still wipe everything.
let held=false;
const pendingWrite=()=>active&&Boolean(purchase?.hasPending?.()||cancelUi?.hasPending?.());
// "Späť" in the header: one step back along the screens reception actually visited in this sign-in.
// A screen already on the list cuts the list back to itself, so saving a form and returning to the client does not stack up.
let navStack=[];
const navButton=()=>byId('crm-step-back');
function navSync(){const b=navButton();if(b)b.hidden=!active||navStack.length<2;}
function navRecord(key,run){const at=navStack.findIndex(x=>x.key===key);if(at>=0){navStack.length=at+1;navStack[at]={key,run};}else navStack.push({key,run});navSync();}
// While arriving, the loaded client goes straight to the visit or cart screen; that one screen replaces the loading step.
function navSwap(id){if(navStack[navStack.length-1]?.key==='customer:'+id)navStack.pop();}
function navClear(){navStack=[];navSync();}
function navBack(){
 if(!active)return;
 if(pendingWrite()){status.textContent='Najprv over rozpracovaný zápis.';return;}
 if(navStack.length<2)return;
 navStack.pop();navSync();
 navStack[navStack.length-1].run();
}
function tracked(fn,keyOf,cleanArgs=()=>[]){return function(...args){if(active&&!purchase?.hasPending?.()){const key=keyOf(...args);if(key){const again=cleanArgs(...args);navRecord(key,()=>fn(...again));}}return fn.apply(this,args);};}
function trackScreens(){
 const cid=d=>d?.customer?.id;
 show=tracked(show,n=>n==='reception'?'reception':'view:'+n,n=>[n]);
 accessReady=tracked(accessReady,()=>'reception');
 customerSearch=tracked(customerSearch,()=>'search');
 customer=tracked(customer,id=>id?'customer:'+id:null,id=>[id]);
 arrival=tracked(arrival,i=>'arrival:'+(i==='shop'?'shop':'visit'),i=>[i==='shop'?'shop':'visit']);
 walkIn=tracked(walkIn,()=>'walkin');
 openProducts=tracked(openProducts,()=>'products');
 openSingleEntry=tracked(openSingleEntry,()=>'single');
 openMultisport=tracked(openMultisport,()=>'multisport');
 scanScreen=tracked(scanScreen,()=>'scan',f=>f===true?[true]:[]);
 openCheckin=tracked(openCheckin,c=>c?.id?'checkin:'+c.id:null,c=>[c]);
 openCatalogue=tracked(openCatalogue,(k,m)=>'catalogue:'+k+':'+m,(k,m)=>[k,m]);
 openCard=tracked(openCard,d=>cid(d)?'card:'+cid(d):null,d=>[d]);
 openBody=tracked(openBody,d=>cid(d)?'body:'+cid(d):null,d=>[d]);
 openPurchaseCancel=tracked(openPurchaseCancel,(d,c)=>cid(d)?'cancel:'+cid(d)+':'+(c?.purchase_id||c?.id||''):null,(d,c)=>[d,c]);
 openPassForm=tracked(openPassForm,(d,e)=>cid(d)?'pass:'+cid(d)+':'+(e?.id||e?.entitlement_id||''):null,(d,e)=>[d,e??null]);
 openCustomerForm=tracked(openCustomerForm,c=>'customer-form:'+(c?.id||'new'),c=>[c?.id?c:null]);
 clientVisit=tracked(clientVisit,d=>cid(d)?'visit:'+cid(d):null,(d,o)=>[d,o]);
 clientCart=tracked(clientCart,d=>cid(d)?'cart:'+cid(d):null,(d,o)=>[d,o]);
}
trackScreens();
const HELD_TEXT='Bez spojenia. Rozpracovaný zápis čaká, zostaň na tejto obrazovke.';
const isUnreachable=error=>!error?.code||error.code==='UNAVAILABLE'||error.code==='AUTH_PROVIDER_UNAVAILABLE';
function resume(){held=false;if(lastUserActivityAt&&idleRemaining(lastUserActivityAt)<=0){endForInactivity();return;}if(expiryDeadline&&expiryDeadline<=Date.now()){wipe(labels.AUTH_REQUIRED);return;}workspace.hidden=false;verify();}
function wipe(message='Údaje sú skryté. Obnov prístup.',preserveCatalogue=false){navClear();held=false;detachReader?.();detachReader=null;if(!preserveCatalogue){clearCataloguePreferences();clearPackageDraft();}cancelUi?.dispose();cancelUi=null;access?.dispose();access=null;dayPrompt?.dispose();dayPrompt=null;byId('crm-access').hidden=true;byId('crm-mfa').value='';purchase?.dispose();purchase=null;epoch++;controller?.abort();controller=null;clearTimeout(expiry);clearTimeout(idleExpiry);clearInterval(poll);expiry=idleExpiry=poll=null;expiryDeadline=0;active=false;actor=null;role=null;csrfToken=null;if(!preserveCatalogue){lastUserActivityAt=0;lastActivityRequestAt=0;}priceListEnabled=false;reportSummaryEnabled=false;ownerTasksEnabled=false;view='reception';byId('crm-password').value='';resetPin();workspace.hidden=true;content.replaceChildren();byId('crm-identity').textContent='';status.textContent=message;byId('crm-heading').textContent='CRM · individuálne prihlásenie';showLogin('choice');}
function scheduleExpiry(value){const end=Date.parse(value);if(!Number.isFinite(end)){wipe(labels.AUTH_REQUIRED);return;}if(end<=expiryDeadline)return;if(end<=Date.now()){wipe(labels.AUTH_REQUIRED);return;}expiryDeadline=end;clearTimeout(expiry);expiry=setTimeout(()=>wipe(labels.AUTH_REQUIRED),Math.min(end-Date.now(),2147483647));}
function scheduleIdleExpiry(){clearTimeout(idleExpiry);if(!active||!lastUserActivityAt)return;const remaining=idleRemaining(lastUserActivityAt);if(remaining<=0){endForInactivity();return;}idleExpiry=setTimeout(endForInactivity,Math.min(remaining,2147483647));}
function adoptActivity(at,remote=false){if(!active||!Number.isFinite(at)||at>Date.now()+5000||idleRemaining(at)<=0)return;lastUserActivityAt=Math.max(lastUserActivityAt,at);scheduleIdleExpiry();if(!remote)sessionChannel?.postMessage({type:'activity',at});if((workspaceEnabled||priceListEnabled||reportSummaryEnabled||ownerTasksEnabled)&&Date.now()-lastActivityRequestAt>=15000){lastActivityRequestAt=Date.now();api('/api/crm/read',{body:{view:'SESSION_ACTIVITY'},userActivity:true}).catch(error=>{if(active&&['AUTH_REQUIRED','FORBIDDEN','CRM_NOT_ACTIVE'].includes(error.code))wipe(labels[error.code]);});}}
function markUserActivity(event){if(!isTrustedUserActivity(event))return;adoptActivity(Date.now());}
function endForInactivity(){if(!active)return;sessionChannel?.postMessage({type:'logout'});const request=api('/api/crm/logout',{body:{},userActivity:false});wipe('CRM ťa odhlásilo po 15 minútach nečinnosti.');request.catch(()=>{});}
sessionChannel?.addEventListener('message',event=>{const value=event.data;if(value?.type==='activity')adoptActivity(value.at,true);else if(value?.type==='logout'&&active)wipe('Bola si odhlásená v inej karte.');});
for(const name of ['pointerdown','keydown','touchstart','wheel'])document.addEventListener(name,markUserActivity,{capture:true,passive:true});
async function api(path,{body,signal,userActivity=false,responseType='json'}={}){const requestEpoch=epoch,headers={...(body?{'Content-Type':'application/json'}:{}),...(csrfToken?{'X-CSRF-Token':csrfToken}:{})},recentActivity=Date.now()-lastUserActivityAt<15000;if((userActivity||recentActivity)&&active)headers['X-CRM-User-Activity']='1';const response=await fetch(path,{method:body?'POST':'GET',credentials:'same-origin',cache:'no-store',headers,...(body?{body:JSON.stringify(body)}:{}),signal});if(response.status===204)return {};let data;try{data=responseType==='arrayBuffer'?{body:await response.arrayBuffer(),headers:response.headers}:await response.json();}catch{throw Object.assign(new Error(),{code:'UNAVAILABLE'});}if(!response.ok){const errorBody=responseType==='arrayBuffer'?await new Response(data.body).json():data;throw Object.assign(new Error(),{code:errorBody.code||'UNAVAILABLE'});}if(active&&requestEpoch===epoch){const expires=response.headers.get('X-CRM-Expires-At')||(responseType==='arrayBuffer'?null:data.expires_at);if(expires)scheduleExpiry(expires);}return data;}
function button(text,action){const el=node('button',text);el.type='button';el.addEventListener('click',action);return el;}
function heading(text,mode){content.classList.add('crm-big');if(mode)content.dataset.mode=mode;else delete content.dataset.mode;content.replaceChildren(node('h2',text));}
async function read(body,render){if(!active)return;const version=++epoch;controller?.abort();controller=new AbortController();status.textContent='Načítavam CRM údaje…';try{const data=await api('/api/crm/read',{body,signal:controller.signal});if(version!==epoch||!active)return;render(data);status.textContent='';}catch(error){if(error.name==='AbortError'||version!==epoch)return;if(['AUTH_REQUIRED','FORBIDDEN','CRM_NOT_ACTIVE'].includes(error.code)){wipe(labels[error.code]);return;}content.replaceChildren(node('p',labels[error.code]||'Načítanie zlyhalo. Obnov údaje.','crm-error'));status.textContent='Údaje nie sú dostupné.';}}
function listing(items,render,next,more){const list=node('ul',undefined,'crm-list');for(const item of items)list.append(render(item));content.append(list);if(!items.length)content.append(node('p','V tomto pohľade nie sú záznamy. Nula neznamená potvrdenú úplnosť dňa.','crm-note'));if(next)content.append(button('Ďalšie záznamy',()=>more(next)));}
function clientCard(item){
 // Compact card in the style of the client profile: name and status, contact, pass with what is left, last visit. The whole card opens the client.
 const card=node('article',undefined,'crm-client-card'),view=membershipView(item.membership);
 const head=node('div',undefined,'crm-client-head'),chip=node('span',view.chip,'crm-chip-status');chip.dataset.tone=view.tone;head.append(node('h3',item.name),chip);card.append(head);
 const contact=node('p',undefined,'crm-client-contact'),bits=[item.phone,item.email].filter(Boolean);
 if(bits.length)contact.append(...bits.map(v=>node('span',v)));else contact.textContent='Bez kontaktu';
 card.append(contact);
 if(view.rows.length){const row=l=>view.rows.find(r=>r[0]===l)?.[1],pass=node('div',undefined,'crm-client-pass');
  pass.append(node('span',view.rows[0][0]));if(!item.membership.package)pass.append(node('strong',row('Zostáva')||'—'));card.append(pass);}
 const foot=node('div',undefined,'crm-client-foot'),until=item.membership?.package?.start_expired?'':item.membership?.expires_on?'Platí do '+skDate(lastValidDay(item.membership.expires_on)):item.membership&&!item.membership.activated_on?'Začne platiť prvým '+unitWords(item.membership.service_unit).by:'';
 foot.append(node('span','Naposledy '+(item.last_visit_on?skDate(item.last_visit_on):'—')));if(until)foot.append(node('span',until));
 foot.append(button('Otvoriť klientku',()=>customer(item.id)));card.append(foot);return card;
}
let clientView='cards';
function customerSearch(){
 if(purchase?.hasPending?.()){status.textContent='Najprv over rozpracovaný nákup.';return;}purchase?.dispose();purchase=null;
 content.classList.add('crm-big');delete content.dataset.mode;content.replaceChildren();
 const owner=role==='OWNER_ADMIN';if(!owner)clientView='cards';
 const head=node('div',undefined,'crm-screen-head crm-list-head');head.append(node('h2','Zoznam klientov'));
 const views=node('div',undefined,'crm-view-switch');views.setAttribute('role','group');views.setAttribute('aria-label','Zobrazenie zoznamu');
 if(owner){for(const [key,label] of [['cards','Karty'],['table','Tabuľka']]){const b=button(label,()=>{clientView=key;for(const x of views.children)x.setAttribute('aria-pressed',String(x.dataset.view===clientView));draw();});b.dataset.view=key;b.setAttribute('aria-pressed',String(clientView===key));views.append(b);}}
 const scanRoot=node('div');let scanning=null;
 const openScan=()=>{if(scanning?.isActive())return;scanning=mountScanner({root:scanRoot,onCode:token=>{scanning=null;openByCard(token);},onClose:()=>{scanning=null;}});};
 head.append(button('Skenovať kartu',openScan),button('Založiť novú klientku',()=>openCustomerForm()));content.append(head,scanRoot);
 detachReader?.();detachReader=attachReader({onCode:token=>{scanning?.dispose();scanning=null;openByCard(token);}});
 const form=node('form',undefined,'crm-search crm-client-search'),label=node('label','Meno alebo kontakt'),input=node('input');input.minLength=2;input.maxLength=200;input.autocomplete='off';input.placeholder='meno, telefón alebo e-mail';label.append(input);
 const submit=node('button','Vyhľadať');submit.type='submit';form.append(label,submit);content.append(form);if(owner)content.append(views);
 const grid=node('div',undefined,'crm-client-grid'),tableRoot=node('div'),more=node('div');content.append(grid,tableRoot,more);
 const state={items:[],next:null,query:'',mode:'NAME',empty:false,tstate:{}};let token=0,table=null;
 const openItem=i=>customer(i.id);
 function draw(){
  const asTable=owner&&clientView==='table';grid.hidden=asTable;tableRoot.hidden=!asTable;more.replaceChildren();
  const moreButtons=node('div',undefined,'crm-more');
  if(state.next){moreButtons.append(button('Ďalšie klientky',()=>load(state.query,state.mode,state.next)));if(asTable)moreButtons.append(button('Načítať všetky',loadAll));}
  if(asTable){table??=mountClientTable({root:tableRoot,state:state.tstate,onOpen:openItem});table.update(state.items,moreButtons.children.length?moreButtons:null);return;}
  grid.replaceChildren(...state.items.map(clientCard));
  if(state.empty)more.append(node('p','Nenašla sa žiadna klientka.','crm-note'));
  if(moreButtons.children.length)more.append(moreButtons);
 }
 function load(query,mode,after){const mine=after?token:++token;if(!after){state.items=[];state.next=null;state.empty=false;state.query=query;state.mode=mode;}
  read({view:'CUSTOMERS',query,mode,...(after?{after}:{})},data=>{if(mine!==token)return;state.items=[...state.items,...data.items];state.next=data.next;state.empty=!state.items.length;draw();});}
 function loadAll(){const mine=token;let pages=0;const step=after=>read({view:'CUSTOMERS',query:state.query,mode:state.mode,...(after?{after}:{})},data=>{if(mine!==token)return;state.items=[...state.items,...data.items];state.next=data.next;if(data.next&&++pages<50)step(data.next);else draw();});if(state.next)step(state.next);}
 form.addEventListener('submit',e=>{e.preventDefault();const card=parseCardCode(input.value);if(card){input.value='';openByCard(card);return;}if(form.reportValidity())load(input.value.trim(),detectSearchMode(input.value));});
 load('','NAME');
}
function customer(id){
 if(purchase?.hasPending?.()){status.textContent='Najprv over rozpracovaný nákup.';return;}purchase?.dispose();purchase=null;
 read({view:'CUSTOMER',customer_id:id},data=>{
  const active=data.customer.status==='ACTIVE';
  if(cartFlow&&active){navSwap(data.customer.id);clientCart(data,{back:()=>{cartFlow=true;customerSearch();}});return;}
  if(visitFlow&&active){navSwap(data.customer.id);clientVisit(data);return;}
  content.classList.add('crm-big');delete content.dataset.mode;
  const toList=()=>{visitFlow=false;cartFlow=false;customerSearch();},toProfile=()=>{visitFlow=false;cartFlow=false;customer(id);};
  purchase=mountClientProfile({root:content,api,data,owner:role==='OWNER_ADMIN',onAuthFailure:code=>wipe(labels[code]),onBack:toList,
   onEdit:data.can_edit===true?()=>openCustomerForm(data.customer):null,
   onAddPass:data.can_manage_passes===true&&active?()=>openPassForm(data):null,onEditPass:data.can_manage_passes===true?e=>openPassForm(data,e):null,
   onCancelPurchase:cancel=>openPurchaseCancel(data,cancel),
   onCard:data.card_codes_enabled===true?()=>openCard(data):null,
   onBody:data.body_measurements_enabled===true?()=>openBody(data):null,
   onVisit:active?()=>{visitFlow=true;clientVisit(data,{back:toProfile,backLabel:'Späť na klientku'});}:null,
   onShop:active?()=>clientCart(data,{back:toProfile}):null});
  const alert=active?clientAlertBox({data,api,onAuthFailure:code=>wipe(labels[code]),onRenew:item=>clientCart(data,{back:toProfile,renew:item})}):null;
  if(alert)content.querySelector('.crm-profile-top').after(alert);
 });
}
// The highlighted tab always follows the screen that is open.
function markView(next){for(const b of document.querySelectorAll('[data-view]')){if(b.dataset.view===next)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current');}}
function ownerTasks(){
 if(purchase?.hasPending?.()){status.textContent='Najprv over rozpracovaný zápis.';return;}
 if(!active||!ownerTasksEnabled)return;purchase?.dispose();purchase=null;view='tasks';markView(view);
 epoch++;controller?.abort();purchase=mountControlCenter({root:content,api,onAuthFailure:code=>wipe(labels[code]),onBack:()=>show('reception')});
}
function openCatalogue(kind,mode){
 if(purchase?.hasPending?.()){status.textContent='Najprv over rozpracovaný zápis.';return;}
 if(!active||mode==='PRICE_LIST'&&!priceListEnabled)return;
 purchase?.dispose();purchase=null;epoch++;controller?.abort();view=mode==='PRICE_LIST'?'pricelist':'catalogue';
 purchase=mountCatalogue({root:content,api,kind,mode,preferences:cataloguePreferences(actor,mode),onBack:()=>show('reception'),onAuthFailure:code=>wipe(labels[code])});
}
function priceList(after,kind='SERVICES'){openCatalogue(kind,'PRICE_LIST');}
function catalogue(after,kind='services'){openCatalogue(kind==='products'?'PRODUCTS':'SERVICES','CATALOGUE');}
function openPurchaseCancel(data,cancel){if(!active)return;if(purchase?.hasPending?.()){status.textContent='Najprv over rozpracovaný zápis.';return;}purchase?.dispose();epoch++;controller?.abort();const back=()=>{purchase?.dispose();purchase=null;customer(data.customer.id);};purchase=mountPurchaseCancellation({root:content,api,customer:data.customer,purchase:cancel,onAuthFailure:code=>wipe(labels[code]),onBack:back,onDone:back});}
function openPassForm(data,entitlement=null){if(!active)return;if(purchase?.hasPending?.()){status.textContent='Najprv over rozpracovaný zápis.';return;}purchase?.dispose();epoch++;controller?.abort();purchase=mountOpeningPass({root:content,api,customer:data.customer,services:data.pass_services||[],packages:data.pass_packages||[],entitlement,onAuthFailure:code=>wipe(labels[code]),onBack:()=>customer(data.customer.id),onSaved:()=>{purchase?.dispose();purchase=null;customer(data.customer.id);}});}
function openCustomerForm(selected=null){if(!active)return;if(purchase?.hasPending?.()){status.textContent='Najprv over rozpracovaný zápis.';return;}purchase?.dispose();epoch++;controller?.abort();purchase=mountCustomer({root:content,api,customer:selected,onAuthFailure:code=>wipe(labels[code]),onBack:()=>selected?customer(selected.id):customerSearch(),onSaved:id=>{purchase?.dispose();purchase=null;customer(id);}});}
function choice(label,title,hint,action,tone){const b=button('',action);b.className='crm-choice';b.dataset.tone=tone;b.setAttribute('aria-label',label);b.append(node('strong',title),node('span',hint));return b;}
let visitFlow=false,cartFlow=false;
// R1 (owner approval LF-CRM-R1-2026-11) has no permanentky: the entry is hidden until R2 enables entitlements.
const PERMANENTKY_ENABLED=false;
// Both arrival tiles ask the same question first; the tile only remembers what reception came to do (LF-TASK-122).
let arrivalIntent='visit';
function arrival(intent){arrivalIntent=intent==='shop'?'shop':'visit';visitFlow=false;cartFlow=false;if(purchase?.hasPending?.()){status.textContent='Najprv over rozpracovaný zápis, nákup.';return;}purchase?.dispose();purchase=null;heading('Kto je to?');content.firstChild.before(node('p',arrivalIntent==='shop'?'Prišla nakupovať':'Prišla cvičiť','crm-arrival-activity'));const grid=node('div',undefined,'crm-choice-grid crm-choice-grid-2');grid.append(choice('Klientka v evidencii','Klientka v evidencii','Vyhľadaj ju v zozname. Vstup alebo nákup sa zapíše na jej meno.',()=>{visitFlow=arrivalIntent==='visit';cartFlow=arrivalIntent==='shop';customerSearch();},'cyan'),choice('Bez registrácie','Bez registrácie','Jednorazový vstup, MultiSport alebo nákup. Meno sa nezapisuje.',walkIn,'amber'));content.append(grid);if(!PERMANENTKY_ENABLED&&arrivalIntent==='visit')content.append(passBanner());}
function admissions(){arrival('visit');}
function shopping(){arrival('shop');}
function walkIn(){visitFlow=false;cartFlow=false;if(purchase?.hasPending?.()){status.textContent='Najprv over rozpracovaný zápis, nákup.';return;}purchase?.dispose();purchase=null;heading('Bez registrácie');const grid=node('div',undefined,'crm-choice-grid crm-choice-grid-3');grid.append(choice('Jednorazový vstup','Jednorazový vstup','Platba na pokladni. Bez zápisu mena.',openSingleEntry,'cyan'),choice('MultiSport','MultiSport','Zapíš vstup cez MultiSport.',openMultisport,'amber'),choice('Jednorazový nákup','Jednorazový nákup','Rýchly nákup produktu alebo služby. Meno sa nezapisuje.',openProducts,'pink'));content.append(grid,button('Späť',()=>arrival(arrivalIntent)));}
// A client with a pass is recorded by name: both buttons lead straight to the check-in of the chosen client.
function passBanner(){const box=node('section',undefined,'crm-card crm-pass-banner'),actions=node('div',undefined,'crm-pass-banner-actions');actions.append(button('Skenovať kartu',()=>scanScreen(true)),button('Vyhľadať klientku',()=>{visitFlow=true;cartFlow=false;customerSearch();}));box.append(node('h3','Má klientka permanentku?'),node('p','Pre zápis vstupu naskenuj jej QR kartu alebo ju vyhľadaj podľa mena.'),actions);return box;}
const ENTRY_LEAD='Vyber vstup. Jedno kliknutie ho zapíše bez mena.',ENTRY_LEAD_CLIENT='Vyber vstup. Jedno kliknutie ho zapíše.';
function entryScreen(title,{lead=ENTRY_LEAD,sub=null,extra=[],back=walkIn,backLabel='Späť na výber',action=null}={}){content.classList.add('crm-big');content.dataset.mode='accent';content.replaceChildren();const box=node('section',undefined,'crm-card'),root=node('div',undefined,'crm-mode-box');if(action){const head=node('div',undefined,'crm-screen-head');head.append(node('h2',title),action);box.append(head);}else box.append(node('h2',title));if(sub)box.append(node('p',sub,'crm-sub'));box.append(node('p',lead,'crm-lead'),root);content.append(box,...extra,button(backLabel,back));return root;}
function clientVisit(data,{back=customerSearch,backLabel='Späť na hľadanie'}={}){
 const failed=code=>wipe(labels[code]);let checkin;
 const toggle=button('Kúpiť permanentku alebo produkt',()=>clientCart(data,{back:()=>clientVisit(data,{back,backLabel})}));
 const edit=data.can_edit===true?button('Opraviť osobné údaje',()=>openCustomerForm(data.customer)):null;
 const root=entryScreen(data.customer.name,{lead:ENTRY_LEAD_CLIENT,sub:[data.customer.phone,data.customer.email].filter(Boolean).join(' · ')||null,extra:[toggle,...(edit?[edit]:[])],back,backLabel});
 const alert=clientAlertBox({data,api,compact:true,onAuthFailure:failed,onRenew:item=>clientCart(data,{back:()=>clientVisit(data,{back,backLabel}),renew:item})});
 if(alert)root.parentElement.querySelector('.crm-lead').before(alert);
 checkin=mountCheckin({root,api,customer:data.customer,only:['ENTITLEMENT'],quick:true,onDone:()=>show('reception'),onBack:()=>show('reception'),onAuthFailure:failed});
 purchase={hasPending:()=>checkin.hasPending(),dispose(){checkin.dispose();}};
}
function openProducts(){
 if(!active)return;if(purchase?.hasPending?.()){status.textContent='Najprv over rozpracovaný zápis, nákup.';return;}
 purchase?.dispose();purchase=null;epoch++;controller?.abort();visitFlow=false;cartFlow=false;
 const root=entryScreen('Jednorazový nákup',{lead:'Vyber, čo kupuje. Jedno kliknutie ho zapíše bez mena.',back:walkIn,backLabel:'Späť na výber'});
 purchase=mountSale({root,api,customer:null,cart:false,kinds:['products','services'],onAuthFailure:code=>wipe(labels[code]),onDone:()=>show('reception')});}
function clientCart(data,{back,renew=null}){
 purchase?.dispose();purchase=null;epoch++;controller?.abort();cartFlow=false;
 const root=entryScreen('Nákup · '+data.customer.name,{lead:'Vyber, čo kupuje. Všetko sa zapíše naraz.',back,backLabel:'Späť'});
 purchase=mountSale({root,api,customer:data.customer,cart:true,preset:renew,kinds:['products','services'],onAuthFailure:code=>wipe(labels[code]),onDone:()=>show('reception')});}
function openSingleEntry(){if(!active)return;purchase?.dispose();purchase=null;epoch++;controller?.abort();const root=entryScreen('Jednorazový vstup');
 purchase=mountSingleEntry({root,api,onAuthFailure:code=>wipe(labels[code]),onDone:()=>show('reception')});}
function openMultisport(){if(!active)return;purchase?.dispose();purchase=null;epoch++;controller?.abort();const root=entryScreen('MultiSport');
 purchase=mountCheckin({root,api,customer:null,only:['MULTISPORT'],quick:true,onDone:()=>show('reception'),onBack:()=>openMultisport(),onAuthFailure:code=>wipe(labels[code])});}
function openCheckin(customer){if(!active)return;purchase?.dispose();epoch++;controller?.abort();purchase=mountCheckin({root:content,api,customer,onBack:()=>show('reception'),onAuthFailure:code=>wipe(labels[code])});}
// Name in a day record opens the client profile in a window over the list; the list underneath stays as it was. Only reading: no edit, visit or shop buttons, and the e-mail choice is text, not a checkbox.
let profileDialog=null;
async function openProfileDialog(id){
 if(!active||profileDialog)return;
 const dialog=document.createElement('dialog');dialog.className='crm-profile-dialog';dialog.setAttribute('aria-label','Profil klientky');profileDialog=dialog;
 const root=node('div'),close=button('Zavrieť',()=>dialog.close());close.className='crm-profile-dialog-close';let profile=null;
 root.append(node('p','Načítavam profil…','crm-note'));dialog.append(close,root);(content.closest('.crm-main')||document.body).append(dialog);
 dialog.addEventListener('close',()=>{profile?.dispose();dialog.remove();if(profileDialog===dialog)profileDialog=null;});
 if(typeof dialog.showModal==='function')dialog.showModal();else dialog.setAttribute('open','');
 try{const data=await api('/api/crm/read',{body:{view:'CUSTOMER',customer_id:id}});if(!dialog.isConnected)return;
  profile=mountClientProfile({root,api,data,owner:role==='OWNER_ADMIN',onAuthFailure:code=>{dialog.close();wipe(labels[code]);},onBack:()=>dialog.close(),backLabel:'Zavrieť',readOnly:true});}
 catch(error){if(!dialog.isConnected)return;if(['AUTH_REQUIRED','FORBIDDEN','CRM_NOT_ACTIVE'].includes(error.code)){dialog.close();wipe(labels[error.code]);return;}root.replaceChildren(node('p','Profil sa nepodarilo načítať.','crm-error'));}
}
// One row per visit and sale, newest first.
const TODAY_FILTERS=[['all','Všetky',()=>true],['visits','Vstupy',r=>r.kind==='VISIT'],['sales','Predaje',r=>r.kind==='SALE'],['unfinished','Nedokončené',r=>r.unfinished]];
function todayTable(model){const card=node('article',undefined,'crm-card crm-today-records');card.append(node('h3','Všetky záznamy dňa'));if(!model.table.length){card.append(node('p','Dnes zatiaľ nie sú žiadne záznamy.','crm-note'));return card;}const filters=node('div',undefined,'crm-today-filters');filters.setAttribute('role','group');filters.setAttribute('aria-label','Čo zobraziť');const wrap=node('div',undefined,'crm-today-scroll');let current='all';const draw=()=>{const pick=TODAY_FILTERS.find(f=>f[0]===current)[2],rows=model.table.filter(pick);wrap.replaceChildren();if(!rows.length){wrap.append(node('p','Nič na zobrazenie.','crm-note'));return;}const table=node('table'),head=node('thead'),headRow=node('tr');for(const title of TODAY_COLUMNS){const th=node('th',title);th.scope='col';headRow.append(th);}head.append(headRow);const body=node('tbody');for(const row of rows){const tr=node('tr',undefined,row.cancelled?'crm-today-cancelled':undefined);row.cells.forEach((cell,i)=>{const td=node('td');if(i===2&&row.customerId){const link=button(cell,()=>openProfileDialog(row.customerId));link.className='crm-today-client';link.setAttribute('aria-label','Otvoriť profil: '+cell);td.append(link);}else td.textContent=cell;tr.append(td);});body.append(tr);}table.append(head,body);wrap.append(table);};for(const [key,label,pick] of TODAY_FILTERS){const count=key==='unfinished'?model.table.filter(pick).length:null,b=button(label+(count?' ('+count+')':''),()=>{current=key;for(const x of filters.children)x.setAttribute('aria-pressed',String(x.dataset.key===key));draw();});b.className='crm-today-filter';b.dataset.key=key;b.setAttribute('aria-pressed',String(key===current));filters.append(b);}card.append(filters,wrap);draw();if(model.truncated)card.append(node('p','Zobrazuje sa 300 najnovších záznamov.','crm-note'));return card;}
// Counts for the day: three big numbers, then entry types, used passes, sold products and services.
function showTodaySummary(summary){const model=todaySummaryModel(summary);if(!model)return;const box=node('section',undefined,'crm-today');box.setAttribute('aria-label','Súhrn dňa');const tiles=node('div',undefined,'crm-today-tiles');for(const [label,value] of model.tiles){const tile=node('article',undefined,'crm-card crm-today-tile');tile.append(node('strong',value),node('span',label));tiles.append(tile);}box.append(tiles);if(model.note)box.append(node('p',model.note,'crm-note'));const grid=node('div',undefined,'crm-today-grid');for(const part of model.sections){const card=node('article',undefined,'crm-card crm-today-list');card.append(node('h3',part.title));if(part.rows.length){const list=node('dl');for(const [name,value] of part.rows){const row=node('div');row.append(node('dt',name),node('dd',value));list.append(row);}card.append(list);}else card.append(node('p',part.empty,'crm-note'));grid.append(card);}box.append(grid);if(model.table)box.append(todayTable(model));content.append(box);}
function today(after){read({view:'TODAY',...(after?{after}:{})},data=>{heading('Dnešné záznamy · '+data.date);const day=data.day;content.append(node('p',day?'Otvorenosť: '+stateLabel(day.opening_status)+' · Návštevy: '+stateLabel(day.visits_completeness)+' · Predaj: '+stateLabel(day.sales_completeness)+' · Platby: '+stateLabel(day.payments_completeness):'Otvorenosť a úplnosť dňa nie sú potvrdené.','crm-note'));showTodaySummary(data.summary);if(role==='OWNER_ADMIN'||role==='RECEPTION'){purchase?.dispose();purchase=mountOwner({root:content,api,onAuthFailure:code=>wipe(labels[code]),mode:'day',day,date:data.date});}cancelUi?.dispose();cancelUi=mountCancellation({root:content,api,role,date:data.date,onAuthFailure:code=>wipe(labels[code]),onChanged:()=>today()});if(!Array.isArray(data.summary?.records))listing(data.items,item=>{const li=node('li');const date=new Date(item.occurred_at);li.append(node('strong',({VISIT:'Vstup',SALE:'Predaj',PAYMENT:'Platba'})[item.type]),node('p',(Number.isFinite(date.getTime())?date.toLocaleTimeString('sk-SK',{timeZone:'Europe/Prague'}):'Čas nie je dostupný')+' · '+stateLabel(item.status)),node('p',item.amount===null?'':item.amount+' EUR'));return li;},data.next,today);});}
async function staff(after){const version=epoch;heading('Správa prístupov');try{const data=await api('/api/crm/staff'+(after?'?after='+encodeURIComponent(after):''));if(version!==epoch||!active)return;const list=node('ul',undefined,'crm-list');for(const item of data.items){const li=node('li');li.append(node('strong',item.role==='OWNER_ADMIN'?'Majiteľka':'Recepcia'),node('p','ID zamestnankyne: '+item.actor_id),node('p',item.active?'Aktívny prístup':'Neaktívny prístup'));if(item.active&&item.actor_id!==actor)li.append(button('Deaktivovať prístup',()=>deactivateStaff(item.actor_id)));list.append(li);}content.append(list);if(!data.items.length)content.append(node('p','Nie sú evidované účty.','crm-note'));if(data.next)content.append(button('Ďalší zamestnanci',()=>staff(data.next)));content.append(node('p','Pozývanie účtov, zmena rolí a zobrazovanie mien čakajú na schválenie pravidiel.','crm-note'));}catch(error){if(version!==epoch)return;if(['AUTH_REQUIRED','FORBIDDEN'].includes(error.code)){wipe(labels[error.code]);return;}content.append(node('p',labels[error.code]||'Zoznam prístupov nie je dostupný.','crm-error'));}}
async function deactivateStaff(actorId){if(!window.confirm('Deaktivovať prístup tejto zamestnankyne? Jej CRM relácie budú zrušené.'))return;const version=epoch;try{await api('/api/crm/staff',{body:{action:'DEACTIVATE',actor_id:actorId}});if(version!==epoch||!active||view!=='staff')return;staff();}catch(error){if(version!==epoch||!active)return;if(['AUTH_REQUIRED','FORBIDDEN','CRM_NOT_ACTIVE'].includes(error.code)){wipe(labels[error.code]);return;}status.textContent=labels[error.code]||'Deaktivácia prístupu zlyhala.';}}
function accessReady(){markView('reception');
 purchase?.dispose();purchase=null;epoch++;controller?.abort();controller=null;view='reception';
 heading(role==='OWNER_ADMIN'?'Tvoj prehľad CRM':'Recepcia');
 const banner=node('section',undefined,'crm-access-banner');banner.setAttribute('aria-label','Stav prístupu');
 banner.append(node('strong','Prístup je nastavený'),node('p','Si prihlásený. Prevádzka CRM zatiaľ nie je spustená. Klientske údaje a obchodné funkcie sú zablokované.'));
 content.append(banner);
 const cards=[['Recepcia','Príchody, permanentky, predaj a platby.'],['Cenník','Služby, produkty a ich aktuálne ceny.']];
 if(role==='OWNER_ADMIN')cards.push(['Reporting','Existujúce prehľady návštevnosti, predaja a platieb.'],['Úlohy','Pracovné úlohy a termíny.'],['Prevádzka a náklady','Prevádzkový prehľad a sledovanie nákladov.'],['Správa a ochrana údajov','Prístupy pracovníkov a pravidlá ochrany klientskych údajov.']);
 const grid=node('div',undefined,'crm-grid crm-home-grid');grid.setAttribute('aria-label','Časti CRM');
 for(const [title,text] of cards){const card=node('article',undefined,'crm-card');const available=title==='Cenník'&&priceListEnabled||title==='Reporting'&&reportSummaryEnabled||title==='Úlohy'&&ownerTasksEnabled;card.append(node('span',available?'Iba prezeranie':'Zatiaľ nesprístupnené','crm-home-state'),node('h3',title),node('p',text));if(available)card.append(title==='Cenník'?button('Otvoriť cenník',()=>priceList()):title==='Reporting'?button('Otvoriť reporting',()=>show('reporting')):button('Otvoriť úlohy',ownerTasks));grid.append(card);}
 content.append(grid,node('p','Časti budeme sprístupňovať postupne. Zatiaľ môžeš obnoviť prístup alebo sa odhlásiť.','crm-note'));
 byId('crm-heading').textContent=role==='OWNER_ADMIN'?'CRM · Administrácia':'CRM · Recepcia';
}
function applyWorkspaceMode(data){priceListEnabled=data.price_list_enabled===true;reportSummaryEnabled=data.report_summary_enabled===true&&role==='OWNER_ADMIN';ownerTasksEnabled=data.owner_tasks_enabled===true&&role==='OWNER_ADMIN';stockEnabled=data.stock_enabled===true&&role==='OWNER_ADMIN';const previous=workspaceEnabled;workspaceEnabled=data.workspace_enabled!==false;if(previous&&!workspaceEnabled){epoch++;controller?.abort();controller=null;purchase?.dispose();purchase=null;}for(const b of document.querySelectorAll('[data-view]'))b.hidden=b.dataset.view==='tasks'?!ownerTasksEnabled:b.dataset.view==='stock'?!stockEnabled||!workspaceEnabled:b.dataset.view==='reporting'?!reportSummaryEnabled:!workspaceEnabled||(['staff','privacy'].includes(b.dataset.view)&&role!=='OWNER_ADMIN')||(b.dataset.view==='calculator'&&(role!=='OWNER_ADMIN'||!priceListEnabled));placeNav();}
function show(next){if(!active)return;if(next==='reporting'||next==='tasks')content.classList.remove('crm-big');if(purchase?.hasPending?.()){status.textContent='Najprv over rozpracovaný zápis, nákup.';return;}if(next==='tasks'&&ownerTasksEnabled){ownerTasks();return;}if(next==='scan'){if(workspaceEnabled)scanScreen();else accessReady();return;}if(next==='reporting'&&!reportSummaryEnabled){status.textContent='Reporting nie je sprístupnený tomuto účtu.';return;}if(next==='reporting'&&!workspaceEnabled&&reportSummaryEnabled){purchase?.dispose();purchase=null;epoch++;controller?.abort();view=next;markView(next);purchase=mountReporting({root:content,api,onAuthFailure:code=>wipe(labels[code]),onBack:()=>show('reception')});return;}if(next==='pricelist'&&priceListEnabled){priceList();return;}if(!workspaceEnabled){accessReady();return;}if(purchase?.hasPending?.()){status.textContent='Najprv over rozpracovaný nákup.';return;}if(next==='stock'&&!stockEnabled){status.textContent='Sklad je dostupný iba majiteľke.';return;}if(['staff','reporting','privacy','calculator','stock'].includes(next)&&role!=='OWNER_ADMIN'){status.textContent='Táto ponuka je dostupná iba majiteľke.';return;}purchase?.dispose();purchase=null;epoch++;controller?.abort();view=next;markView(next);if(next==='today'){today();return;}if(next==='calculator'){content.classList.remove('crm-big');purchase=mountCalculators({root:content,api,actor,onAuthFailure:code=>wipe(labels[code])});return;}if(next==='staff'){staff();return;}if(next==='stock'){content.classList.remove('crm-big');purchase=mountStock({root:content,api,onAuthFailure:code=>wipe(labels[code])});return;}if(next==='privacy'){heading('Ochrana údajov');purchase=mountPrivacySummary(content,{api,onAuthFailure:code=>wipe(labels[code])});return;}if(next==='reporting'){purchase=mountReporting({root:content,api,onAuthFailure:code=>wipe(labels[code])});return;}heading('Recepcia');purchase=mountTodayStrip({root:content,api,onAuthFailure:code=>wipe(labels[code]),onOpenSales:()=>openPurchase(true),onOpenToday:()=>show('today')});const grid=node('div',undefined,'crm-grid crm-reception-grid');for(const [title,text,action] of [['Skenovať kartu','Načítaj QR kód z karty klientky kamerou alebo čítačkou.',scanScreen],['Prišla cvičiť','Permanentka, jednorazový vstup alebo MultiSport.',admissions],['Prišla nakupovať','Klientka v evidencii alebo nákup bez registrácie.',shopping],priceListEnabled?['Cenník','Aktuálny cenník služieb a produktov.',()=>priceList()]:['Cenník predaja','Služby a produkty schválené na predaj.',()=>catalogue()],['Zoznam klientov','Zoznam klientiek a založenie novej klientky.',()=>{visitFlow=false;cartFlow=false;customerSearch();}]]){const card=node('article',undefined,'crm-card crm-reception-action');const visual={'Skenovať kartu':['grid','cyan'],'Prišla cvičiť':['entry','cyan'],'Prišla nakupovať':['product','pink'],'Cenník predaja':['ticket','amber'],'Cenník':['ticket','amber'],'Zoznam klientov':['people','green']}[title];card.dataset.tone=visual[1];card.classList.add(['Skenovať kartu','Prišla cvičiť','Prišla nakupovať'].includes(title)?'crm-reception-primary':'crm-reception-small');if(title==='Skenovať kartu')card.classList.add('crm-scan-tile');card.append(catalogueIcon(visual[0]),node('h3',title),node('p',text),button('Otvoriť',action));card.addEventListener('click',e=>{if(!e.target.closest('button'))action();});grid.append(card);}if(role==='OWNER_ADMIN')for(const [title,text,icon,mode] of [['Kontrola nedokončených predajov','Skontroluj nedokončené predaje a zruš chyby.','ticket','drafts'],['Zrušené dnes','Prehľad predajov, ktoré si dnes zrušila.','clock','history']]){const card=node('article',undefined,'crm-card crm-reception-action crm-reception-small');card.dataset.tone='slate';card.append(catalogueIcon(icon),node('h3',title),node('p',text),button('Otvoriť',()=>openOwner(mode)));card.addEventListener('click',e=>{if(!e.target.closest('button'))openOwner(mode);});grid.append(card);}const strip=content.querySelector('.crm-today-strip');if(strip)grid.prepend(strip);content.append(grid);}
// Opens a client by scanned card code. An unknown or replaced code is reported; nothing is written.
async function openByCard(token){
 if(!active)return;
 if(purchase?.hasPending?.()){status.textContent='Najprv over rozpracovaný nákup.';return;}
 const version=++epoch;controller?.abort();controller=new AbortController();status.textContent='Overujem kartu…';
 try{const found=await api('/api/crm/read',{body:{view:'CARD_LOOKUP',token},signal:controller.signal});if(version!==epoch||!active)return;customer(found.customer_id);}
 catch(error){if(error.name==='AbortError'||version!==epoch)return;
  if(['AUTH_REQUIRED','FORBIDDEN','CRM_NOT_ACTIVE'].includes(error.code)){wipe(labels[error.code]);return;}
  status.textContent=error.code==='BUSINESS_REJECTED'?'Táto karta nie je platná. Mohla byť nahradená novou. Vyhľadaj klientku podľa mena.':error.code==='POLICY_BLOCKED'?'Karty s QR kódom zatiaľ nie sú zapnuté.':'Kartu sa nepodarilo overiť. Skús znova alebo vyhľadaj klientku podľa mena.';}
}
function openCard(data){
 if(!active)return;if(purchase?.hasPending?.()){status.textContent='Najprv over rozpracovaný zápis.';return;}
 purchase?.dispose();epoch++;controller?.abort();
 purchase=mountCard({root:content,api,customer:data.customer,card:data.card,onAuthFailure:code=>wipe(labels[code]),onBack:()=>customer(data.customer.id),
  onIssued:()=>{purchase?.dispose();purchase=null;read({view:'CUSTOMER',customer_id:data.customer.id},fresh=>openCard(fresh));}});
}
function openBody(data){
 if(!active)return;if(purchase?.hasPending?.()){status.textContent='Najprv over rozpracovaný zápis.';return;}
 purchase?.dispose();epoch++;controller?.abort();
 purchase=mountBodyMeasurements({root:content,api,customer:data.customer,onAuthFailure:code=>wipe(labels[code]),onBack:()=>{purchase?.dispose();purchase=null;customer(data.customer.id);}});
}
// forVisit is true only when opened from the check-in screen; click events passed by other buttons do not count.
function scanScreen(forVisit){
 if(!active)return;visitFlow=forVisit===true;cartFlow=false;
 if(purchase?.hasPending?.()){status.textContent='Najprv over rozpracovaný nákup.';return;}
 purchase?.dispose();purchase=null;epoch++;controller?.abort();heading('Skenovať kartu');
 const root=node('div');content.append(root);
 const open=token=>{detachReader?.();detachReader=null;openByCard(token);};
 const scan=mountScanner({root,onCode:open,onClose:()=>show('reception')});
 purchase={hasPending:()=>false,dispose:()=>scan.dispose()};
 detachReader?.();detachReader=attachReader({onCode:open});
 content.append(button('Späť na recepciu',()=>show('reception')));
}
function openOwner(mode){if(!active||role!=='OWNER_ADMIN')return;purchase?.dispose();epoch++;controller?.abort();purchase=mountOwner({root:content,api,mode,onAuthFailure:code=>wipe(labels[code])});}
function openPurchase(saved,customer=null,anonymous=false,draftsOnly=false){if(!active)return;if(!saved&&!customer&&!anonymous){purchase?.dispose();purchase=null;epoch++;controller?.abort();heading('Komu patrí nákup?');content.append(button('Vybrať klientku',customerSearch),button('Nákup bez identifikovanej klientky',()=>openPurchase(false,null,true)));return;}purchase?.dispose();epoch++;controller?.abort();purchase=mountPurchase({root:content,api,saved,draftsOnly,customer,anonymous,onAuthFailure:code=>wipe(labels[code])});}
async function boot(){if(pendingWrite()){status.textContent='Najprv over rozpracovaný zápis.';return;}wipe('Overujem dostupnosť CRM…',true);const version=epoch;try{const data=await api('/api/crm/session');if(version!==epoch||document.hidden)return;csrfToken=data.csrf_token;const end=Date.parse(data.expires_at);if(data.active!==true||!['OWNER_ADMIN','RECEPTION'].includes(data.role)||!Number.isFinite(end)||end<=Date.now())throw Object.assign(new Error(),{code:'AUTH_REQUIRED'});active=true;actor=data.actor_id;role=data.role;workspace.hidden=false;applyWorkspaceMode(data);hideLogin();byId('crm-heading').textContent='CRM · Recepcia';byId('crm-identity').textContent=data.role==='OWNER_ADMIN'?'Majiteľka':'Recepcia';status.textContent='';scheduleExpiry(data.expires_at);scheduleIdleExpiry();poll=setInterval(()=>{if(active)verify();},60000);show(view);dayPrompt?.dispose();dayPrompt=workspaceEnabled?mountDayPrompt({api,onAuthFailure:code=>wipe(labels[code]),onOpened:()=>{showToast({text:'Deň je otvorený'});if(active)show(view);}}):null;}catch(error){if(version===epoch)wipe(labels[error.code]||'CRM nie je dostupné. Skontroluj pripojenie.');}}
async function verify(){const version=epoch;try{const data=await api('/api/crm/session');if(version!==epoch)return;csrfToken=data.csrf_token;if(data.active!==true||data.actor_id!==actor||data.role!==role||!['OWNER_ADMIN','RECEPTION'].includes(data.role)||!Number.isFinite(Date.parse(data.expires_at)))wipe(labels.AUTH_REQUIRED);else {const previous=workspaceEnabled,previousPriceList=priceListEnabled,previousReportSummary=reportSummaryEnabled,previousOwnerTasks=ownerTasksEnabled;applyWorkspaceMode(data);scheduleExpiry(data.expires_at);if(previous!==workspaceEnabled||previousPriceList!==priceListEnabled||previousReportSummary!==reportSummaryEnabled||previousOwnerTasks!==ownerTasksEnabled)show(view);}}catch(error){if(version!==epoch)return;if(isUnreachable(error)&&pendingWrite()){status.textContent=HELD_TEXT;return;}wipe(labels[error.code]||'Spojenie sa prerušilo. Údaje sú skryté.');}}
function pinRender(){byId('crm-pin-dots').textContent='●'.repeat(pinDigits.length)+'○'.repeat(6-pinDigits.length);}
function resetPin(){pinDigits='';pinBusy=false;pinRender();}
const loginParts=['crm-login-choice','crm-login-reception','crm-login','crm-access-actions'];
function hideLogin(){for(const id of loginParts)byId(id).hidden=true;}
function showLogin(mode){byId('crm-login-choice').hidden=mode!=='choice';byId('crm-login-reception').hidden=mode!=='reception';byId('crm-login').hidden=mode!=='admin';byId('crm-access-actions').hidden=mode!=='admin';pinDigits='';pinBusy=false;pinRender();if(mode==='reception')status.textContent='Zadaj 6-miestny PIN recepcie.';if(mode==='admin'){status.textContent='Prihlás sa e-mailom a heslom.';byId('crm-email').focus();}}
async function pinSubmit(){if(pinBusy||!/^\d{6}$/.test(pinDigits))return;pinBusy=true;const version=epoch,pin=pinDigits;status.textContent='Overujem PIN…';try{const result=await api('/api/crm/login',{body:{pin}});if(version!==epoch)return;csrfToken=result.csrf_token;lastUserActivityAt=Date.now();lastActivityRequestAt=0;sessionChannel?.postMessage({type:'activity',at:lastUserActivityAt});pinDigits='';pinRender();await boot();}catch(error){if(version!==epoch)return;pinDigits='';pinRender();status.textContent=pinLabels[error.code]||'Prihlásenie zlyhalo.';}finally{pinBusy=false;}}
for(const key of ['1','2','3','4','5','6','7','8','9','⌫','0','Zrušiť']){const button=document.createElement('button');button.type='button';button.textContent=key;button.dataset.key=key;byId('crm-pin-keys').append(button);}
function pinPress(key){if(pinBusy)return;if(key==='⌫')pinDigits=pinDigits.slice(0,-1);else if(key==='Zrušiť'){pinDigits='';pinRender();return;}else if(pinDigits.length<6)pinDigits+=key;pinRender();if(pinDigits.length===6)pinSubmit();}
byId('crm-pin-keys').addEventListener('click',event=>{const button=event.target.closest('button');if(button)pinPress(button.dataset.key);});
// The same PIN entry from a computer keyboard (including the numeric pad), only while the PIN screen is shown.
document.addEventListener('keydown',event=>{if(byId('crm-login-reception').hidden)return;const key=pinKeyFor(event);if(!key)return;event.preventDefault();pinPress(key);});
byId('crm-choice-reception').addEventListener('click',()=>showLogin('reception'));byId('crm-choice-admin').addEventListener('click',()=>showLogin('admin'));byId('crm-pin-back').addEventListener('click',()=>{showLogin('choice');status.textContent='Vyber prihlásenie.';});byId('crm-login-back').addEventListener('click',()=>{showLogin('choice');status.textContent='Vyber prihlásenie.';});
byId('crm-login').addEventListener('submit',async event=>{event.preventDefault();const form=event.currentTarget,submit=byId('crm-login-submit'),password=byId('crm-password');if(!form.reportValidity())return;const version=epoch;submit.disabled=true;status.textContent='Overujem prihlasovacie údaje…';try{const result=await api('/api/crm/login',{body:{email:byId('crm-email').value,password:password.value,...(byId('crm-mfa').value?{mfa_code:byId('crm-mfa').value}:{})}});if(version!==epoch)return;csrfToken=result.csrf_token;lastUserActivityAt=Date.now();lastActivityRequestAt=0;sessionChannel?.postMessage({type:'activity',at:lastUserActivityAt});password.value='';byId('crm-mfa').value='';await boot();}catch(error){if(version!==epoch)return;password.value='';byId('crm-mfa').value='';status.textContent=labels[error.code]||'Prihlásenie zlyhalo.';}finally{submit.disabled=false;}});
function openAccess(purpose){wipe('Nastavenie pracovného prístupu');hideLogin();byId('crm-access').hidden=false;access=mountAccess({root:byId('crm-access'),purpose,onBack:()=>{wipe('Prihlás sa pracovným účtom.');showLogin('admin');}});}
byId('crm-first-access').addEventListener('click',()=>openAccess('SETUP'));byId('crm-recovery').addEventListener('click',()=>openAccess('RECOVERY'));
byId('crm-logout').addEventListener('click',async()=>{sessionChannel?.postMessage({type:'logout'});const pending=api('/api/crm/logout',{body:{}});wipe('Odhlasujem… Údaje sú skryté.');const version=epoch;try{await pending;if(version===epoch)wipe('Bola si odhlásená.');}catch{if(version===epoch)wipe('Lokálne údaje sú skryté, ale odhlásenie sa nepodarilo potvrdiť. Skús to znova.');}});
// "Viac" menu in the header: theme, refresh access, back to start, plus navigation items that do not fit (more than 5 visible, more than 3 on a phone).
const navOrder=[...document.querySelectorAll('.crm-nav [data-view]')],moreButton=byId('crm-more'),moreMenu=byId('crm-more-menu');
const narrowScreen=matchMedia('(max-width:640px)');
function placeNav(){const nav=document.querySelector('.crm-nav'),keep=new Set(navOrder.filter(b=>!b.hidden).slice(0,narrowScreen.matches?3:5)),inNav=navOrder.filter(b=>b.hidden||keep.has(b)),extra=navOrder.filter(b=>!inNav.includes(b));for(const b of inNav)b.removeAttribute('role');for(const b of extra)b.setAttribute('role','menuitem');nav.append(...inNav);moreMenu.prepend(...extra);}
function menuItems(){return [...moreMenu.querySelectorAll('button,a')].filter(x=>!x.hidden&&x.offsetParent!==null);}
function setMore(open,focusButton=false){moreMenu.hidden=!open;moreButton.setAttribute('aria-expanded',String(open));if(!open&&focusButton)moreButton.focus();}
moreButton.addEventListener('click',()=>{const open=moreMenu.hidden;setMore(open);if(open)menuItems()[0]?.focus();});
moreMenu.addEventListener('click',()=>setMore(false));
document.addEventListener('click',e=>{if(!moreMenu.hidden&&!moreButton.parentElement.contains(e.target))setMore(false);});
document.addEventListener('keydown',e=>{if(moreMenu.hidden)return;if(e.key==='Escape'){setMore(false,true);return;}if(e.key==='ArrowDown'||e.key==='ArrowUp'){const items=menuItems(),i=items.indexOf(document.activeElement);if(!items.length)return;e.preventDefault();items[(i+(e.key==='ArrowDown'?1:-1)+items.length)%items.length].focus();}});
placeNav();narrowScreen.addEventListener('change',placeNav);
for(const b of document.querySelectorAll('[data-view]'))b.addEventListener('click',()=>show(b.dataset.view));byId('crm-step-back').addEventListener('click',navBack);byId('crm-refresh').addEventListener('click',boot);window.addEventListener('offline',()=>{if(pendingWrite()){status.textContent=HELD_TEXT;return;}wipe('Bez pripojenia. Údaje sú skryté.');});window.addEventListener('pagehide',()=>wipe());document.addEventListener('visibilitychange',()=>{if(document.hidden){if(held)return;if(pendingWrite()){held=true;workspace.hidden=true;}else wipe(undefined,true);}else if(held&&active)resume();else boot();});boot();
// Session bar (top right): identity, countdown to the inactivity logout, log-out and hide buttons. It follows the workspace visibility.
const sessionBar=byId('crm-session'),idleTimer=byId('crm-idle-timer');
const backLink=byId('crm-back');
// The logo leads to the CRM start (reception), never to the public page: signed in it opens reception without a reload, signed out it is a plain link to /crm.
document.querySelector('.home-header .brand')?.addEventListener('click',e=>{if(workspace.hidden||!active)return;e.preventDefault();show('reception');});
let idleTicker=null;
function tickIdleTimer(){const remaining=active?logoutRemaining(lastUserActivityAt,expiryDeadline):null;if(remaining===null){idleTimer.textContent='—';idleTimer.dataset.state='ok';return;}idleTimer.textContent=formatIdleRemaining(remaining);idleTimer.dataset.state=idleState(remaining);}
const headerInfo=mountHeaderInfo({roots:[byId('crm-info'),byId('crm-info-line')]}),infoLine=byId('crm-info-line');
function syncSessionBar(){sessionBar.hidden=workspace.hidden;infoLine.hidden=workspace.hidden;if(workspace.hidden)headerInfo.stop();else headerInfo.start();backLink.hidden=!workspace.hidden;clearInterval(idleTicker);idleTicker=null;if(!workspace.hidden){tickIdleTimer();idleTicker=setInterval(tickIdleTimer,1000);}}
new MutationObserver(syncSessionBar).observe(workspace,{attributes:true,attributeFilter:['hidden']});syncSessionBar();
document.addEventListener('visibilitychange',()=>{if(!workspace.hidden)tickIdleTimer();});
const health=mountHealth({root:byId('crm-health')});health.check();document.addEventListener('visibilitychange',health.check);window.addEventListener('online',health.check);window.addEventListener('offline',health.check);
