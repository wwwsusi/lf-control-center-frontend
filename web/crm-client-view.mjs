// Client profile for the reception: contact, permanentky and their validity, latest visits, past purchases, two actions.
// Visit and purchase history are optional fields of the CUSTOMER read (visits, purchases, with cursors); when the server does not
// send them the profile says so instead of showing an empty list.
export const skDate=v=>{const d=typeof v==='string'&&/^\d{4}-\d{2}-\d{2}/.test(v)?new Date(v.slice(0,10)+'T12:00:00Z'):null;return d&&Number.isFinite(d.getTime())?new Intl.DateTimeFormat('sk-SK',{timeZone:'UTC'}).format(d):'—';};
// The database stores an exclusive end (expires_on = first day the pass is no longer valid); people read the last valid day.
export const lastValidDay=v=>{const d=typeof v==='string'&&/^\d{4}-\d{2}-\d{2}/.test(v)?new Date(v.slice(0,10)+'T12:00:00Z'):null;if(!d||!Number.isFinite(d.getTime()))return v;d.setUTCDate(d.getUTCDate()-1);return d.toISOString().slice(0,10);};
// Counted passes hold entries or, by the unit of the service in the catalogue, trainings. An older server sends no unit: entries.
const ENTRY_WORDS={one:'vstup',few:'vstupy',many:'vstupov',by:'vstupom',verb:'Zapísať vstup'},TRAINING_WORDS={one:'tréning',few:'tréningy',many:'tréningov',by:'tréningom',verb:'Zapísať tréning'};
export const isTraining=unit=>unit==='tréning'||unit==='balík tréningov';
export const unitWords=unit=>isTraining(unit)?TRAINING_WORDS:ENTRY_WORDS;
export function membershipView(m,today=new Date().toISOString().slice(0,10)){
 if(m===undefined)return {tone:'neutral',chip:'Údaje o permanentke nie sú v zozname',rows:[]};
 if(m===null)return {tone:'neutral',chip:'Bez permanentky',rows:[]};
 const time=m.type==='TIME_ACCESS',total=Number(m.included_units),used=Number(m.consumed),left=time?null:total-used,expired=typeof m.expires_on==='string'&&m.expires_on<=today;
 const words=unitWords(m.service_unit);
 const soon=!expired&&typeof m.expires_on==='string'&&Date.parse(m.expires_on)-Date.parse(today)<=7*86400000;
 const exhausted=!time&&Number.isFinite(left)&&left<=0,low=!time&&Number.isFinite(left)&&Number.isFinite(total)&&total>2&&left>0&&left<=2;
 // A package in the client list: its first day of use and a missed start matter more than the dates of its time pass.
 const pack=m.package?.start_expired?['danger','Nezačatý do '+skDate(m.package.start_by)]:m.package?.not_yet_usable?['neutral','Využitie od '+skDate(m.package.usable_from)]:null;
 const tone=pack?pack[0]:expired||exhausted?'danger':soon||low?'warning':'success';
 const gauge=!time&&Number.isFinite(left)&&Number.isFinite(total)&&total>0?{left:Math.max(left,0),total,...(isTraining(m.service_unit)?{words}:{}),tone:exhausted?'danger':soon||low?'warning':'success'}:null;
 return {tone,gauge,chip:pack?pack[1]:expired?'Neplatná · vypršala':exhausted?'Neplatná · vyčerpaná':soon||low?'Platná · končí čoskoro':'Platná',rows:[[typeof m.service_name==='string'&&m.service_name.trim()?m.service_name.trim():time?'Časová permanentka':'Permanentka na vstupy',null],['Od',m.activated_on?skDate(m.activated_on):'Aktivuje sa prvým '+words.by],['Do',m.expires_on?skDate(lastValidDay(m.expires_on)):m.activated_on?'—':'Určí sa prvým '+words.by],['Zostáva',time?'Bez limitu vstupov':Number.isFinite(left)?Math.max(left,0)+' z '+total+' '+words.many:'—']]};
}

const el=(tag,value,cls)=>{const x=document.createElement(tag);if(value!==undefined)x.textContent=String(value);if(cls)x.className=cls;return x;};
// Entry gauge: remaining entries as segments (up to 12, then one bar), both ends labelled, colour by the same rule as the validity chip.
export const gaugeLabel=g=>'Zostáva '+g.left+' z '+g.total+' '+(g.words??ENTRY_WORDS).many;
function gaugeEl(g){
 const wrap=el('div',undefined,'crm-gauge-wrap'),track=el('div',undefined,'crm-gauge'),label=gaugeLabel(g);
 track.setAttribute('role','meter');track.setAttribute('aria-label',label);track.setAttribute('aria-valuetext',label);track.setAttribute('aria-valuemin','0');track.setAttribute('aria-valuemax',String(g.total));track.setAttribute('aria-valuenow',String(g.left));track.dataset.tone=g.tone;
 if(g.total<=12){for(let i=0;i<g.total;i++){const seg=el('span',undefined,'crm-gauge-seg');if(i<g.left)seg.dataset.on='1';track.append(seg);}}
 else{const fill=el('span',undefined,'crm-gauge-fill');fill.style.width=(g.left/g.total*100)+'%';track.append(fill);}
 wrap.append(el('span','0','crm-gauge-end'),track,el('span',String(g.total),'crm-gauge-end'));return wrap;
}
function packageEl(view){
 const box=el('div',undefined,'crm-profile-package'),top=el('div',undefined,'crm-ent-top'),chip=el('span',view.chip,'crm-chip-status'),list=el('ul');chip.dataset.tone=view.tone;
 top.append(el('strong',view.name,'crm-package-title'),chip);box.append(top);if(view.note)box.append(el('p',view.note,'crm-note'));
 for(const r of view.rows){
  const li=el('li'),bar=el('span',undefined,'crm-package-bar');if(r.off)li.dataset.off='1';
  // The number next to it says the same, so the bar is hidden from screen readers.
  bar.setAttribute('aria-hidden','true');if(r.total&&r.total<=12)for(let i=0;i<r.total;i++){const seg=el('i');if(i<r.left)seg.dataset.on='1';bar.append(seg);}
  li.append(el('span',r.name),bar,el('strong',r.value));list.append(li);
 }
 box.append(list);return box;
}
const eur=v=>new Intl.NumberFormat('sk-SK',{style:'currency',currency:'EUR'}).format(Number(v));
const ADMISSION={ENTITLEMENT:'Permanentka',SINGLE_ENTRY:'Jednorazový vstup',MULTISPORT:'MultiSport'};
export const visitLabel=v=>typeof v.service_name==='string'&&v.service_name.trim()?v.service_name.trim():ADMISSION[v.admission_code]??'Návšteva';
// State of a purchase, sent by the server (old servers send none: no chip).
export const PURCHASE_STATE={ACTIVE:['Platná','success'],USED:['Využitá','neutral'],EXPIRED:['Vypršala','danger'],CANCELLED:['Zrušená','neutral'],SOLD:['Predané','neutral']};
export const purchaseState=p=>PURCHASE_STATE[p?.state]??null;
// Dates copied from paper cards: shown under the CRM history, never mixed into it (they are not CRM sales or visits).
export function paperRows(paper){
 const list=Array.isArray(paper)?paper:[],name=p=>p.service_name??'Permanentka',newest=(a,b)=>(a.date??'')<(b.date??'')?1:(a.date??'')>(b.date??'')?-1:0;
 // A purchase without a date on paper (often a gift) is still listed, after the dated ones.
 return {buys:list.filter(p=>p.purchased_on||p.bought).map(p=>({date:p.purchased_on??null,what:name(p),amount:p.amount_eur??null})).sort(newest),
  visits:list.flatMap(p=>(p.visits??[]).map(date=>({date,what:name(p)}))).sort(newest)};
}
// "Minula spolu" = purchases made in CRM plus the amounts paid on paper cards. The server keeps the two apart, because Reporting has
// the paper sales in its weekly totals already. An older server does not send paper_spent_eur; then only CRM purchases are known.
export function clientSpent(o,hasPaper=false){
 if(!o||o.total_spent_eur===undefined||o.total_spent_eur===null)return null;
 const cents=v=>Math.round(Number(v||0)*100),paper=cents(o.paper_spent_eur),unpriced=Number(o.paper_unpriced||0),notes=[];
 if(o.paper_spent_eur===undefined){if(hasPaper)notes.push('bez nákupov z papiera');}
 else{
  if(paper>0)notes.push(cents(o.total_spent_eur)?'z toho '+eur(paper/100)+' z papiera':'z papiera');
  if(unpriced>0)notes.push(unpriced+' '+(unpriced===1?'nákup':unpriced<5?'nákupy':'nákupov')+' z papiera bez sumy');
 }
 return {total:(cents(o.total_spent_eur)+paper)/100,note:notes.join(' · ')};
}
export const purchaseLabel=p=>(p.lines??[]).map(l=>l.name+(Number(l.quantity)>1?' × '+Number(l.quantity):'')).join(', ')||'Nákup';
// The profile box lists only services the client can use now. Cancelled, expired and used-up ones stay in the purchase history.
export const isCurrentEntitlement=(e,today)=>(!e.status||e.status==='ENABLED')&&entitlementView(e,today).tone!=='danger';
export function entitlementView(e,today){
 // Entries used before CRM start (opening balance) count together with the visits recorded in CRM.
 const consumed=String(Number(e.consumed||0)+Number(e.opening_used_units||0));
 const view=membershipView({type:e.type_at_purchase,activated_on:e.activated_on,expires_on:e.expires_on,included_units:e.included_units_at_purchase,service_name:e.service_name,service_unit:e.service_unit,consumed},today);
 const named=e.service_name?{...view,rows:[[e.service_name+(e.origin==='OPENING_BALANCE'?' · prevzatá':''),null],...view.rows.slice(1)]}:view;
 if(e.status&&e.status!=='ENABLED')return {...named,tone:'neutral',chip:'Zrušená'};
 if(!e.package)return named;
 const packaged={...named,rows:[...named.rows,['Z balíčka',e.package.name]]};
 if(e.package.not_yet_usable)return {...packaged,tone:'neutral',chip:'Využitie od '+skDate(e.package.usable_from)};
 return e.package.start_expired?{...packaged,tone:'danger',chip:'Nezačatá do '+skDate(e.package.start_by)}:packaged;
}
// One package = one box. The server marks its parts with the same package.key; without it (older server) each part stays a separate item.
// Returns the profile items in the server's order: {entitlement} or {group:[parts]}, each package at the place of its first part.
export function profileItems(list,today){
 const items=[],groups=new Map();
 for(const e of list){
  const key=(!e.status||e.status==='ENABLED')&&e.package?.key;
  if(!key){if(isCurrentEntitlement(e,today))items.push({entitlement:e});continue;}
  if(!groups.has(key)){const group=[];groups.set(key,group);items.push({group});}
  groups.get(key).push(e);
 }
 // A package is listed while at least one part can still be used; its used-up parts stay in the box.
 return items.filter(i=>!i.group||i.group.some(e=>isCurrentEntitlement(e,today)));
}
export function packageView(parts,today=new Date().toISOString().slice(0,10)){
 const p=parts[0].package,rows=[];
 for(const e of [...parts].sort((a,b)=>(b.type_at_purchase==='TIME_ACCESS')-(a.type_at_purchase==='TIME_ACCESS')||a.package.part-b.package.part)){
  const time=e.type_at_purchase==='TIME_ACCESS',total=time?null:Number(e.included_units_at_purchase),left=time?null:Math.max(total-Number(e.consumed||0)-Number(e.opening_used_units||0),0);
  // Equal parts (three single measurements) are one row.
  const same=time?null:rows.find(r=>!r.time&&r.service===e.service_id&&r.expires===e.expires_on);
  if(same){same.total+=total;same.left+=left;}else rows.push({time,service:e.service_id,expires:e.expires_on,total,left,name:(e.service_name||'Služba').split(' — ')[0].trim()});
 }
 let soon=false;
 const out=rows.map(({time,expires,total,left,name})=>{
  const ended=typeof expires==='string'&&expires<=today,off=ended||(!time&&left<=0),until=expires?skDate(lastValidDay(expires)):null;
  if(!off&&expires&&Date.parse(expires)-Date.parse(today)<=7*86400000)soon=true;
  return {name,off,left,total,value:!time&&left<=0?'Využité':ended?'Vypršala '+until:time?(until?'do '+until:'začne 1. vstupom'):left+' z '+total+(until?' · do '+until:'')};
 });
 const chip=p.not_yet_usable?['neutral','Využitie od '+skDate(p.usable_from)]:soon?['warning','Platný · končí čoskoro']:['success','Platný'];
 return {name:p.name,tone:chip[0],chip:chip[1],note:[p.bought_on?'Kúpený '+skDate(p.bought_on):'',!p.started&&p.start_by?'prvá návšteva najneskôr '+skDate(p.start_by):''].filter(Boolean).join(' · '),rows:out};
}
// "Klientka chce e-maily": the server sends data.email_consent only while the rule is on. No answer means "no".
// Pure: what the card shows and whether the switch can be turned on.
export function emailConsentView(consent,customer){
 if(!consent||typeof consent!=='object')return null;
 const wants=consent.wants_email===true,hasEmail=typeof customer?.email==='string'&&customer.email.trim()!=='',active=customer?.status==='ACTIVE';
 const blocked=!wants&&(!hasEmail||!active);
 return {wants,label:'Klientka chce e-maily',blocked,
  hint:blocked?(!active?'Klientka nie je aktívna.':'Najprv doplň e-mail klientky cez „Opraviť osobné údaje“.'):'Zaškrtni len vtedy, keď o e-maily klientka sama požiadala.'};
}

const AUTH=['AUTH_REQUIRED','FORBIDDEN','CRM_NOT_ACTIVE'];
export function mountClientProfile({root,api,data,owner=false,onVisit,onShop,onEdit,onBack,onAuthFailure,onAddPass=null,onEditPass=null,onCard=null,onBody=null,onCancelPurchase=null,backLabel='Späť na zoznam',readOnly=false}){
 let live=true;const controller=new AbortController(),c=data.customer,paper=paperRows(data.paper_history);
 const button=(label,fn,cls)=>{const b=el('button',label,cls);b.type='button';b.addEventListener('click',fn);return b;};
 const link=(label,fn,cls)=>button(label,fn,'crm-link'+(cls?' '+cls:''));
 const card=(title,cls)=>{const x=el('section',undefined,'crm-card '+(cls||''));if(title)x.append(el('h3',title));return x;};
 root.replaceChildren();
 const page=el('div',undefined,'crm-profile');root.append(page);
 // 1) top row: way back and name on the left, the two arrival actions on the right (the only prominent buttons on the profile)
 const top=el('div',undefined,'crm-profile-top'),who=el('div',undefined,'crm-profile-who');
 who.append(link(backLabel,onBack,'crm-profile-back'),el('h2',c.name));top.append(who);
 if(onVisit&&onShop){const actions=el('div',undefined,'crm-profile-arrive'),v=button('Prišla cvičiť',onVisit,'crm-profile-go'),h=button('Prišla nakupovať',onShop,'crm-profile-go');v.dataset.tone='main';h.dataset.tone='second';actions.append(v,h);top.append(actions);}
 page.append(top);
 const boxes=el('div',undefined,'crm-profile-boxes');page.append(boxes);
 // 2a) services first
 const ents=card(null,'crm-profile-pass'),entHead=el('div',undefined,'crm-profile-boxhead'),entTitle=el('h3','Permanentka');entHead.append(entTitle);ents.append(entHead);
 const list=Array.isArray(data.entitlements)?data.entitlements:null;
 if(!list)ents.append(el('p','Údaje o zaplatených službách nie sú dostupné.','crm-note'));
 else if(!list.length)ents.append(el('p','Klientka zatiaľ nemá zaplatenú službu ani balíček.','crm-note'));
 else if(!profileItems(list).length)ents.append(el('p','Klientka teraz nemá platnú službu. Staršie nákupy sú v histórii nákupov.','crm-note'));
 // One item per paid service or package. A package lists what it contains (e.components) when the server sends it; a single pass has no components.
 else{const items=profileItems(list);
  // One link per sale, at the first item of that sale: a package or a multi-line purchase is cancelled as a whole.
  const saleShown=new Set(),cancelOf=parts=>{const e=parts.find(x=>x.cancel);if(!onCancelPurchase||!e||saleShown.has(e.cancel.sale_id))return null;saleShown.add(e.cancel.sale_id);return e.cancel;};
  const cancelLink=cancel=>link('Zrušiť nákup',()=>onCancelPurchase(cancel),'crm-pass-edit crm-purchase-cancel crm-danger');
  for(const {entitlement:e,group} of items){
  if(group){const box=packageEl(packageView(group)),foot=el('div',undefined,'crm-ent-foot'),own=group[0],cancel=cancelOf(group);
   if(onEditPass&&own.origin==='OPENING_BALANCE')foot.append(link('Upraviť balíček',()=>onEditPass(own),'crm-pass-edit'));
   if(cancel)foot.append(cancelLink(cancel));if(foot.children.length)box.append(foot);ents.append(box);continue;}
  const view=entitlementView(e),box=el('div',undefined,'crm-profile-ent');
  const top2=el('div',undefined,'crm-ent-top'),chip=el('span',view.chip,'crm-chip-status');chip.dataset.tone=view.tone;
  top2.append(el('strong',view.rows[0]?.[0]??'Služba','crm-ent-title'),chip);box.append(top2);
  const rows=el('div',undefined,'crm-ent-rows');for(const [label,value] of view.rows.slice(1)){const r=el('div',undefined,'crm-ent-row');r.append(el('span',label),el('strong',value||'—'));rows.append(r);}
  if(rows.children.length)box.append(rows);
  if(view.gauge)box.append(gaugeEl(view.gauge));
  if(Array.isArray(e.components)&&e.components.length){const inner=el('ul',undefined,'crm-ent-components');for(const k of e.components){const limited=k.total!==null&&k.total!==undefined&&Number.isFinite(Number(k.total)),total=Number(k.total),used=Number(k.used||0),li=el('li');li.append(el('span',String(k.name)),el('strong',limited?Math.max(total-used,0)+' z '+total:'Bez limitu'));inner.append(li);}box.append(el('p','Obsahuje','crm-kv-title'),inner);}
  const foot=el('div',undefined,'crm-ent-foot');
  if(onEditPass&&e.origin==='OPENING_BALANCE'&&(!e.status||e.status==='ENABLED'))foot.append(link('Upraviť službu',()=>onEditPass(e),'crm-pass-edit'));
  // A rare and risky action, so a quiet text link.
  const cancel=cancelOf([e]);if(cancel)foot.append(cancelLink(cancel));
  if(foot.children.length)box.append(foot);ents.append(box);}
  if(items.some(i=>i.group))entTitle.textContent='Permanentky a balíčky';else if(items.length>1)entTitle.textContent='Permanentky';}
 if(data.entitlements_truncated)ents.append(el('p','Zobrazených je prvých 20 permanentiek.','crm-note'));
 if(onAddPass){const add=el('div',undefined,'crm-ent-foot crm-ent-add');add.append(link('+ Pridať službu',onAddPass,'crm-pass-add'));ents.append(add);}
 // 2b) personal data: one grid, label left, value right
 const info=card(null,'crm-profile-data'),infoHead=el('div',undefined,'crm-profile-boxhead');infoHead.append(el('h3','Údaje'));if(onEdit)infoHead.append(link('Upraviť',onEdit,'crm-profile-edit'));info.append(infoHead);
 const grid2=el('div',undefined,'crm-data-grid');
 const row=(label,value,empty='—')=>grid2.append(el('span',label),el('strong',value||empty));
 row('Telefón',c.phone,'Nezadané');row('E-mail',c.email,'Nezadané');
 // E-mail choice: a checkbox in the same grid, saved at once; a failed or unverified save keeps the same request so a retry cannot double-write.
 // A read-only profile (window over the day records) only states the choice.
 const consent=emailConsentView(data.email_consent,c);
 if(consent&&readOnly)row('Novinky',consent.wants?'Chce e-maily':'Bez súhlasu');
 else if(consent){
  let current=data.email_consent,busy=false,pending=null;
  const wrap=el('div',undefined,'crm-email-consent'),label=el('label',undefined,'crm-check'),box=document.createElement('input'),text=el('span',undefined,'crm-check-text'),hint=el('p',undefined,'crm-note'),notice=el('p'),retry=button('Skúsiť uložiť znova',()=>{if(!busy&&pending)send();},'crm-link');
  box.type='checkbox';notice.setAttribute('role','status');notice.className='crm-note';retry.hidden=true;
  const draw=()=>{if(!live)return;const v=emailConsentView(current,c);text.textContent=v.label;hint.textContent=v.hint;box.checked=pending?pending.payload.wants_email:v.wants;box.disabled=busy||!!pending||(v.blocked&&!pending);retry.hidden=!pending||busy;};
  box.addEventListener('change',()=>{if(busy||pending){draw();return;}const v=emailConsentView(current,c);if(v.blocked){draw();return;}pending={request_id:crypto.randomUUID(),operation_type:'SET_EMAIL_CONSENT',payload:{customer_id:c.id,expected_revision:String(c.revision),wants_email:box.checked}};send();});
  async function send(){
   busy=true;notice.textContent='Ukladám…';draw();
   try{
    const out=await api('/api/crm/operations',{body:pending,signal:controller.signal});if(!live)return;
    const state=out.operation?.state;
    if(state==='REJECTED'){pending=null;notice.textContent='Zmena sa neuložila. Skontroluj e-mail klientky a skús znova.';}
    else if(state==='COMPLETED'&&out.operation?.target_type==='customer'){current={wants_email:pending.payload.wants_email,changed_at:null};pending=null;notice.textContent='Uložené.';}
    else throw Error('UNVERIFIED');
   }catch(error){
    if(!live||error.name==='AbortError')return;
    if(AUTH.includes(error.code)){onAuthFailure(error.code);return;}
    if(['VALIDATION_ERROR','POLICY_BLOCKED','BUSINESS_REJECTED','REVISION_CONFLICT'].includes(error.code)){pending=null;notice.textContent=error.code==='POLICY_BLOCKED'?'E-maily zatiaľ nie sú zapnuté.':'Zmena sa neuložila. Otvor klientku znova a skús to ešte raz.';}
    else notice.textContent='Výsledok sa nepodarilo overiť. Skús uloženie zopakovať.';
   }finally{busy=false;draw();}
  }
  label.append(box,text);wrap.append(label,hint,notice,retry);grid2.append(el('span','Novinky'),wrap);draw();
 }
 if(owner){const o=data.owner_summary;
  row('Klientkou od',o?.registered_on?skDate(o.registered_on):null);
  const spent=clientSpent(o,paper.buys.length>0),value=el('strong',spent?eur(spent.total):'—');if(spent?.note)value.append(el('span',spent.note,'crm-note crm-spent-note'));grid2.append(el('span','Minula spolu'),value);
  if(!o)grid2.append(el('p','Údaje o registrácii a útrate zatiaľ server neposiela.','crm-note crm-data-wide'));}
 info.append(grid2);
 if(onCard||onBody){const foot=el('div',undefined,'crm-profile-links');if(onCard)foot.append(link('Karta s QR kódom',onCard));if(onBody)foot.append(link('Meranie tela',onBody));info.append(foot);}
 boxes.append(ents,info);
 // 3) history: one box, two tabs
 function pane(kind,first,next,row2,more,empty,columns=null){
  const body=el('div'),foot=el('div',undefined,'crm-history-foot'),wrap=el('div');wrap.append(body,foot);
  const fill=(items,cursor,append)=>{if(!append)body.replaceChildren();let ul=body.querySelector('ul,tbody');if(!ul){if(columns){const sc=body.appendChild(el('div',undefined,'crm-table-scroll')),t=sc.appendChild(el('table',undefined,'crm-report-table crm-purchase-history')),hr=el('tr');for(const h of columns)hr.append(el('th',h));t.append(el('thead'),el('tbody'));t.firstChild.append(hr);ul=t.lastChild;}else ul=body.appendChild(el('ul',undefined,'crm-history'));}for(const it of items)ul.append(row2(it));
   foot.replaceChildren();if(cursor)foot.append(button('Ďalšie záznamy',()=>load(cursor,true),'crm-link'));};
  async function load(after,append){try{const page2=await api('/api/crm/read',{body:{view:'CUSTOMER_HISTORY',customer_id:c.id,kind,...(after?{after}:{})},signal:controller.signal});if(live)fill(page2.items,page2.next,append);}
   catch(error){if(!live||error.name==='AbortError')return;if(AUTH.includes(error.code)){onAuthFailure(error.code);return;}foot.replaceChildren(el('p','História sa nepodarila načítať.','crm-note'));}}
  if(first===undefined)body.append(el('p','Údaje nie sú dostupné.','crm-note'));
  else{if(!first.length)body.append(el('p',empty,'crm-note'));else fill(first,null,false);if(next||first.length)foot.append(button(more,()=>load(undefined,false),'crm-link'));}
  return wrap;
 }
 const visitRow=v=>{const li=el('li');li.append(el('strong',skDate(v.business_date)),el('span',visitLabel(v)));if(onCancelPurchase&&v.cancel)li.append(link('Zrušiť vstup',()=>onCancelPurchase(v.cancel),'crm-pass-edit crm-history-cancel crm-danger'));return li;};
 const buyRow=p=>{const tr=el('tr'),st=purchaseState(p),state=el('td');if(p?.state==='CANCELLED')tr.dataset.state='cancelled';if(st){const chip=el('span',st[0],'crm-chip-status');chip.dataset.tone=st[1];state.append(chip);}else state.textContent='—';const what=el('td',purchaseLabel(p));if(onCancelPurchase&&p.cancel)what.append(link('Zrušiť predaj',()=>onCancelPurchase(p.cancel),'crm-pass-edit crm-history-cancel crm-danger'));tr.append(el('td',skDate(p.business_date)),what,state,el('td',p.total!==undefined?eur(p.total):'—','crm-amount'));return tr;};
 function paperPart(rows,title){
  const box=el('div',undefined,'crm-paper-history'),ul=el('ul',undefined,'crm-history'),foot=el('div',undefined,'crm-history-foot');
  const item=r=>{const li=el('li');li.append(el('strong',r.date?skDate(r.date):'Bez dátumu'),el('span',r.what+(r.amount!==null&&r.amount!==undefined?' · '+eur(r.amount):'')));return li;};
  ul.append(...rows.slice(0,5).map(item));box.append(el('h3',title),ul);
  if(rows.length>5){foot.append(button('Zobraziť všetky z papiera ('+rows.length+')',()=>{ul.replaceChildren(...rows.map(item));foot.remove();},'crm-link'));box.append(foot);}
  return box;
 }
 const hist=card(null,'crm-profile-history'),tabs=el('div',undefined,'crm-tabs'),panes={};
 tabs.setAttribute('role','group');tabs.setAttribute('aria-label','História klientky');
 panes.buys=pane('PURCHASES',data.purchases,data.purchases_next,buyRow,'Zobraziť všetky nákupy',paper.buys.length?'Cez CRM zatiaľ žiadne nákupy.':'Zatiaľ žiadne nákupy.',['Dátum','Čo sa kúpilo','Stav','Suma']);
 panes.visits=pane('VISITS',data.visits,data.visits_next,visitRow,'Zobraziť všetky návštevy',paper.visits.length?'Cez CRM zatiaľ žiadne návštevy.':'Zatiaľ žiadne návštevy.');
 if(paper.buys.length)panes.buys.append(paperPart(paper.buys,'Nákupy z papierovej karty'));
 if(paper.visits.length)panes.visits.append(paperPart(paper.visits,'Návštevy z papierovej karty'));
 const tabButtons={};
 const select=key=>{for(const k of Object.keys(panes)){panes[k].hidden=k!==key;tabButtons[k].setAttribute('aria-pressed',String(k===key));}};
 for(const [key,label] of [['buys','Nákupy'],['visits','Návštevy']]){const b=button(label,()=>select(key),'crm-tab');tabButtons[key]=b;tabs.append(b);}
 hist.append(tabs,panes.buys,panes.visits);select('buys');page.append(hist);
 return {hasPending:()=>false,dispose(){live=false;controller.abort();root.replaceChildren();}};
}

// One search box for the customer list: the lookup mode follows from what was typed.
export function detectSearchMode(value){
 const v=String(value??'').trim();
 if(v.includes('@'))return 'EMAIL';
 if(/^\+?[\d\s()\-]+$/.test(v)&&v.replace(/\D/g,'').length>=6)return 'PHONE';
 return 'NAME';
}
export function clientCountLabel(shown,total){
 const word=n=>n===1?'klientka':n>=2&&n<=4?'klientky':'klientok';
 return shown===total?total+' '+word(total):shown+' z '+total+' '+word(total);
}

