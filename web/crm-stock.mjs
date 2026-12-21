// Sklad: owner-only tab. List of products with their stock, "Dorazil tovar", stocktake, tasting or write-off, minimum and history.
// Sales lower the stock by themselves on the server; nothing here touches a sale. Every write uses one request id, so an
// unverified result can be checked or repeated without writing the same thing twice. Nothing is kept in the browser.
import {KIND_LABEL,productLabel,statusView,quantityText,minimumText,lastText,summary,visibleItems,movementPayload,parsePieces,historyText} from './crm-stock-model.mjs';
const AUTH=['AUTH_REQUIRED','FORBIDDEN','CRM_NOT_ACTIVE'],FINAL=['VALIDATION_ERROR','POLICY_BLOCKED','BUSINESS_REJECTED','REVISION_CONFLICT','REQUEST_CONFLICT'];
const OFF='Sklad zatiaľ nie je zapnutý.';
export function mountStock({root,api,onAuthFailure=()=>{}}){
 let live=true,busy=false,pending=null,after=null,items=[],onlyLow=false;
 const controller=new AbortController();
 const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n;};
 const button=(label,fn,cls)=>{const b=el('button',label,cls);b.type='button';b.addEventListener('click',fn);return b;};
 const wrap=el('section',undefined,'crm-stock'),title=el('h2','Sklad'),screen=el('div'),notice=el('p',undefined,'crm-stock-notice');
 notice.setAttribute('role','status');
 const verify=button('Overiť výsledok',()=>send(true),'crm-stock-minor'),retry=button('Zopakovať tú istú požiadavku',()=>send(false),'crm-stock-minor'),pendingBar=el('div',undefined,'crm-stock-actions');
 pendingBar.append(verify,retry);pendingBar.hidden=true;
 wrap.append(title,notice,pendingBar,screen);root.replaceChildren(wrap);
 function lock(){if(!live)return;const locked=busy||!!pending;for(const n of screen.querySelectorAll('button,input,select'))n.disabled=locked;pendingBar.hidden=!pending;verify.disabled=retry.disabled=busy;}
 function show(...nodes){screen.replaceChildren(...nodes);lock();}
 const row=(...nodes)=>{const x=el('div',undefined,'crm-stock-actions');x.append(...nodes);return x;};
 const badge=item=>{const v=statusView(item),b=el('span',v.label,'crm-stock-badge');b.dataset.tone=v.tone;return b;};
 function failRead(error,again){
  if(!live||error.name==='AbortError')return;if(AUTH.includes(error.code)){onAuthFailure(error.code);return;}
  show(el('p',error.code==='POLICY_BLOCKED'?OFF:'Sklad sa nepodarilo načítať.','crm-note'),row(button('Skúsiť znova',again,'crm-stock-minor')));
 }
 async function load(message=''){
  busy=true;show(el('p','Načítavam sklad…','crm-note'));notice.textContent=message;
  try{const out=await api('/api/crm/read',{body:{view:'STOCK'},signal:controller.signal});if(!live)return;items=out.items;busy=false;list();}
  catch(error){busy=false;failRead(error,()=>load());}
 }
 function list(){
  const s=summary(items),head=el('p',s.text,'crm-note crm-stock-summary');
  const main=button('Dorazil tovar',()=>form('RECEIPT'),'crm-stock-main');
  const filter=button('Len čo dochádza',()=>{onlyLow=!onlyLow;list();},'crm-stock-minor crm-stock-filter');filter.setAttribute('aria-pressed',String(onlyLow));
  const actions=row(main,button('Inventúra',()=>form('COUNT'),'crm-stock-other'),button('Ochutnávka alebo odpis',()=>form('SAMPLE'),'crm-stock-other'));
  const shown=visibleItems(items,onlyLow),ul=el('ul',undefined,'crm-stock-list');
  for(const item of shown){
   const li=el('li',undefined,'crm-stock-item'),open=button('',()=>detail(item.id),'crm-stock-open');
   const name=el('span',productLabel(item),'crm-stock-name'),qty=el('span',quantityText(item),'crm-stock-qty');
   const meta=el('span','','crm-stock-meta');meta.append(el('span','Minimum: '+minimumText(item),'crm-stock-meta-line'),el('span',lastText(item),'crm-stock-meta-line'));
   open.dataset.tone=statusView(item).tone;open.append(badge(item),name,qty,meta);open.setAttribute('aria-label',productLabel(item)+', '+statusView(item).label+', '+quantityText(item)+'. Otvoriť detail.');
   li.append(open);ul.append(li);
  }
  const empty=items.length===0?el('p','Zatiaľ tu nie je žiadny aktívny produkt.','crm-note'):shown.length===0?el('p','Nič nedochádza.','crm-note'):null;
  const hint=s.counted<s.total?el('p','Produkty označené „Nespočítané“ ešte nemajú prvú inventúru. Spočítaj kusy na polici a zapíš ich cez „Inventúra“.','crm-note'):null;
  show(...[head,actions,hint,row(filter),empty??ul].filter(Boolean));
 }
 // One form for all owner records. kind: RECEIPT, COUNT, SAMPLE (tasting or write-off chosen inside).
 function form(kind,productId=null,fromDetail=false){
  const back=fromDetail?()=>detail(productId):()=>list();
  if(busy||pending)return;notice.textContent='';
  const titles={RECEIPT:'Dorazil tovar',COUNT:'Inventúra',SAMPLE:'Ochutnávka alebo odpis'};
  const box=el('form',undefined,'crm-stock-form');box.noValidate=true;
  const field=(label,input,help)=>{const l=el('label',undefined,'crm-stock-field');l.append(el('span',label,'crm-stock-label'),input);if(help)l.append(el('small',help,'crm-note'));return l;};
  const select=el('select');select.append(new Option('Vyber produkt',''));
  for(const item of [...items].sort((a,b)=>productLabel(a).localeCompare(productLabel(b),'sk')))select.append(new Option(productLabel(item),item.id));
  select.value=productId??'';
  const qty=el('input');qty.inputMode='numeric';qty.autocomplete='off';qty.pattern='[0-9]*';
  const current=el('p','',`crm-note crm-stock-current`);
  const showCurrent=()=>{const it=items.find(i=>i.id===select.value);current.textContent=it?'V CRM je teraz: '+quantityText(it)+'.':'';};
  select.addEventListener('change',showCurrent);showCurrent();
  const nodes=[el('h3',titles[kind]),field('Produkt',select)];
  let price,supplier,note,choice;
  if(kind==='RECEIPT'){
   price=el('input');price.inputMode='decimal';price.autocomplete='off';supplier=el('input');supplier.autocomplete='off';supplier.maxLength=120;
   nodes.push(current,field('Počet kusov, ktoré dorazili',qty),field('Nákupná cena za kus v € (nepovinné)',price),field('Dodávateľ (nepovinné)',supplier));
  }else if(kind==='COUNT'){
   note=el('input');note.maxLength=200;note.autocomplete='off';
   nodes.push(current,field('Spočítané kusy na polici',qty,'Zapíš, koľko kusov naozaj je. CRM si rozdiel vypočíta samo.'),field('Poznámka (nepovinné)',note));
  }else{
   choice=el('div',undefined,'crm-stock-choice');choice.setAttribute('role','radiogroup');choice.setAttribute('aria-label','Čo sa stalo');
   let picked='SAMPLE';
   const pick=(k,label)=>{const b=button(label,()=>{picked=k;for(const x of choice.children)x.setAttribute('aria-checked',String(x===b));},'crm-stock-other');b.setAttribute('role','radio');b.setAttribute('aria-checked',String(k===picked));return b;};
   choice.append(pick('SAMPLE','Ochutnávka'),pick('WRITE_OFF','Odpis'));choice.picked=()=>picked;
   note=el('input');note.maxLength=200;note.autocomplete='off';
   nodes.push(choice,current,field('Počet kusov',qty),field('Dôvod (pri odpise povinný)',note,'Napríklad: po dátume spotreby, poškodené balenie.'));
  }
  const error=el('p','','crm-stock-error');error.setAttribute('role','alert');
  const save=button('Uložiť',()=>submit(),'crm-stock-main');save.type='submit';
  nodes.push(error,row(save,button('Späť',()=>{if(!busy&&!pending)back();},'crm-stock-other')));
  box.append(...nodes);box.addEventListener('submit',e=>{e.preventDefault();submit();});
  function submit(){
   if(busy||pending)return;const k=kind==='SAMPLE'?choice.picked():kind;
   const out=movementPayload(k,select.value,{quantity:qty.value,price:price?.value,supplier:supplier?.value,note:note?.value});
   if(out.error){error.textContent=out.error;return;}error.textContent='';
   const name=productLabel(items.find(i=>i.id===select.value));
   const saved='Uložené: '+KIND_LABEL[k]+' · '+name+'.',savedId=select.value;
   begin('RECORD_STOCK_MOVEMENT',out.payload,fromDetail?()=>{load().then(()=>detail(savedId,saved));}:()=>load(saved));
  }
  show(box);(productId?qty:select).focus();
 }
 async function detail(id,message=''){
  if(busy||pending)return;busy=true;show(el('p','Načítavam produkt…','crm-note'));notice.textContent=message;
  try{
   const out=await api('/api/crm/read',{body:{view:'STOCK_HISTORY',product_id:id},signal:controller.signal});if(!live)return;busy=false;
   const item=items.find(i=>i.id===id)??{...out.product,status:'UNCOUNTED',quantity:null,minimum:out.minimum,counted:false};
   const unit=out.product.unit||'ks',head=el('div',undefined,'crm-stock-detail-head');
   head.append(el('h3',productLabel(out.product)),badge(item),el('p','Na sklade: '+quantityText(item),'crm-stock-qty'));
   const minInput=el('input');minInput.inputMode='numeric';minInput.autocomplete='off';minInput.value=out.minimum??'';
   const minError=el('p','','crm-stock-error');minError.setAttribute('role','alert');
   const minBox=el('form',undefined,'crm-stock-form crm-stock-min');minBox.noValidate=true;
   const minLabel=el('label',undefined,'crm-stock-field');minLabel.append(el('span','Minimum (pod ním sa ukáže „Dochádza“)','crm-stock-label'),minInput);
   const saveMin=()=>{if(busy||pending)return;const v=parsePieces(minInput.value,true);if(v===null){minError.textContent='Zadaj celé číslo, aj 0.';return;}minError.textContent='';
    begin('SET_STOCK_MINIMUM',{product_id:id,min_quantity:v},()=>{load().then(()=>detail(id,'Minimum je uložené.'));});};
   minBox.addEventListener('submit',e=>{e.preventDefault();saveMin();});
   minBox.append(minLabel,minError,row(button('Uložiť minimum',saveMin,'crm-stock-minor')));
   const actions=row(button('Dorazil tovar',()=>form('RECEIPT',id,true),'crm-stock-main'),button('Inventúra',()=>form('COUNT',id,true),'crm-stock-other'),button('Ochutnávka alebo odpis',()=>form('SAMPLE',id,true),'crm-stock-other'));
   const hist=el('ul',undefined,'crm-stock-history');
   for(const m of out.items){const li=el('li',historyText(m,unit));li.dataset.kind=m.kind;hist.append(li);}
   show(head,actions,minBox,el('h3','História pohybov'),out.items.length?hist:el('p','Zatiaľ bez pohybu.','crm-note'),
    ...(out.truncated?[el('p','Zobrazených je posledných 50 pohybov.','crm-note')]:[]),row(button('Späť na sklad',()=>{if(!busy&&!pending)list();},'crm-stock-other')));
  }catch(error){busy=false;failRead(error,()=>detail(id));}
 }
 function begin(operation_type,payload,done){
  if(busy||pending)return;after=done;pending={request_id:crypto.randomUUID(),operation_type,payload};send(false);
 }
 function refuse(code){
  pending=null;lock();
  notice.textContent=code==='POLICY_BLOCKED'?OFF:code==='FORBIDDEN'?'Sklad je dostupný iba majiteľke.':'Zápis sa neuložil. Skontroluj produkt a počet kusov.';
 }
 async function send(check){
  if(!live||busy||!pending)return;busy=true;notice.textContent=check?'Overujem výsledok…':'Ukladám…';lock();
  try{
   const out=await api(check?'/api/crm/readback?request_id='+encodeURIComponent(pending.request_id):'/api/crm/operations',{...(check?{}:{body:pending}),signal:controller.signal});
   if(!live)return;busy=false;const state=out.operation?.state;
   if(state==='REJECTED')refuse('BUSINESS_REJECTED');
   else if(state==='COMPLETED'){const done=after;pending=null;lock();done();}
   else throw Error('UNVERIFIED');
  }catch(error){
   busy=false;if(!live||error.name==='AbortError')return;
   if(AUTH.includes(error.code)&&error.code!=='FORBIDDEN'){onAuthFailure(error.code);return;}
   if(FINAL.includes(error.code)||error.code==='FORBIDDEN')refuse(error.code);
   else notice.textContent='Výsledok sa nepodarilo overiť. Over výsledok alebo zopakuj tú istú požiadavku.';
  }finally{lock();}
 }
 load();
 return {dispose(){live=false;controller.abort();},hasPending:()=>!!pending};
}
