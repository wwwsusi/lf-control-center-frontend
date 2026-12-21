// Sklad (owner only): words, numbers and checks for the stock tab. No DOM here, so it can be tested directly.
// The server sends the stock already counted; this file only shows it. Unknown stock (no stocktake yet) stays unknown.
export const KIND_LABEL=Object.freeze({COUNT:'Inventúra',RECEIPT:'Dorazil tovar',SALE:'Predaj',SALE_CANCEL:'Zrušený predaj',SAMPLE:'Ochutnávka',WRITE_OFF:'Odpis'});
// The size is shown only when the name does not already say it ("Carnitin 1 liter" + "1 liter" stays one phrase).
const plain=v=>String(v).normalize('NFD').replace(/\p{Diacritic}/gu,'').toLocaleLowerCase('sk').replace(/\s+/g,' ').trim();
export const productLabel=p=>p.name+(p.variant_package&&!plain(p.name).includes(plain(p.variant_package))?' · '+p.variant_package:'');
const unitOf=p=>p?.unit||'ks';
// Status always comes with words; colour is only a help. Below zero means a sale went through at 0 pcs: the owner checks it.
export function statusView(item){
 if(item.status==='UNCOUNTED')return {label:'Nespočítané',tone:'neutral'};
 if(item.status==='OUT')return Number(item.quantity)<0?{label:'Skontrolovať, stav je v mínuse',tone:'danger'}:{label:'Nie je na sklade',tone:'danger'};
 if(item.status==='LOW')return {label:'Dochádza',tone:'warning'};
 return {label:'Na sklade',tone:'success'};
}
const sk=n=>String(n).replace('-','−');
export const quantityText=item=>item.quantity===null||item.quantity===undefined?'treba spočítať':sk(item.quantity)+' '+unitOf(item);
export const minimumText=item=>item.minimum===null||item.minimum===undefined?'treba doplniť':item.minimum+' '+unitOf(item);
export const deltaText=(d,unit='ks')=>{const n=Number(d);return (n>0?'+':n<0?'−':'')+String(Math.abs(n))+' '+unit;};
export const skDate=v=>{if(!v)return '';const [y,m,d]=String(v).slice(0,10).split('-').map(Number);return d+'. '+m+'. '+y;};
export const skDateTime=v=>{if(!v)return '';const t=new Date(v);if(!Number.isFinite(t.getTime()))return '';
 return new Intl.DateTimeFormat('sk-SK',{timeZone:'Europe/Bratislava',day:'numeric',month:'numeric',year:'numeric'}).format(t);};
export function lastText(item){
 if(!item.last_kind)return 'Zatiaľ bez pohybu';
 return KIND_LABEL[item.last_kind]+(item.last_movement_at?' · '+skDateTime(item.last_movement_at):'');
}
export function summary(items){
 const counted=items.filter(i=>i.counted).length,low=items.filter(i=>i.status==='LOW').length,out=items.filter(i=>i.status==='OUT').length;
 return {counted,total:items.length,low,out,text:'Spočítané '+counted+' z '+items.length+' produktov · Dochádza: '+low+' · Nie je na sklade alebo v mínuse: '+out};
}
// "Len čo dochádza": under minimum, at zero or below. Order: worst first, then by name.
const RANK={OUT:0,LOW:1,UNCOUNTED:2,OK:3};
export function visibleItems(items,onlyLow){
 const list=onlyLow?items.filter(i=>i.status==='OUT'||i.status==='LOW'):[...items];
 return onlyLow?list.sort((a,b)=>RANK[a.status]-RANK[b.status]||productLabel(a).localeCompare(productLabel(b),'sk')):list;
}
// Typed whole pieces: "5" -> "5". Empty, decimals, signs or over 99 999 -> null. Zero only where allowed (stocktake, minimum).
export function parsePieces(text,allowZero=false){
 const v=String(text??'').trim();if(!/^\d{1,5}$/.test(v))return null;const n=Number(v);if(n===0&&!allowZero)return null;return String(n);
}
// Optional price per piece in euros, comma or dot: "1,5" -> "1.50". Empty -> undefined (not sent). Wrong -> null.
export function parsePrice(text){
 const v=String(text??'').trim().replace(',','.');if(v==='')return undefined;
 if(!/^(0|[1-9]\d{0,5})(\.\d{1,2})?$/.test(v))return null;const [a,b='']=v.split('.');return a+'.'+b.padEnd(2,'0');
}
const cleanText=(v,max)=>{const t=String(v??'').trim().replace(/\s+/g,' ');return t===''?undefined:t.length>max?null:t;};
// Builds the operation payload from what the owner typed, or returns {error} with a message for the screen.
export function movementPayload(kind,productId,{quantity,price,supplier,note}={}){
 if(!productId)return {error:'Vyber produkt.'};
 const q=parsePieces(quantity,kind==='COUNT');
 if(q===null)return {error:kind==='COUNT'?'Zadaj počet spočítaných kusov (celé číslo, aj 0).':'Zadaj počet kusov (celé číslo od 1).'};
 const payload={product_id:productId,kind,quantity:q};
 if(kind==='RECEIPT'){
  const p=parsePrice(price);if(p===null)return {error:'Nákupná cena za kus má byť číslo, napríklad 12,50. Môžeš ju nechať prázdnu.'};if(p!==undefined)payload.unit_cost_eur=p;
  const s=cleanText(supplier,120);if(s===null)return {error:'Dodávateľ môže mať najviac 120 znakov.'};if(s!==undefined)payload.supplier=s;
 }
 const n=cleanText(note,200);if(n===null)return {error:'Poznámka môže mať najviac 200 znakov.'};
 if(kind==='WRITE_OFF'&&n===undefined)return {error:'Pri odpise napíš dôvod (napríklad po dátume spotreby).'};
 if(n!==undefined)payload.note=n;
 return {payload};
}
export function historyText(m,unit='ks'){
 const parts=[skDate(m.business_date),KIND_LABEL[m.kind]??m.kind];
 if(m.kind==='COUNT')parts.push('spočítané '+m.counted_quantity+' '+unit+' (rozdiel '+deltaText(m.quantity_delta,unit)+')');else parts.push(deltaText(m.quantity_delta,unit));
 if(m.unit_cost_eur)parts.push(String(Number(m.unit_cost_eur).toFixed(2)).replace('.',',')+' € za kus');
 if(m.supplier)parts.push(m.supplier);
 if(m.note)parts.push(m.note);
 return parts.join(' · ');
}
