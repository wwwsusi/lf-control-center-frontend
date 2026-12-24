// Header info for reception and owner: weather forecast for Humenné (today and tomorrow) and Slovak name days.
// The forecast request carries only the town's coordinates (Open-Meteo, no key, no cookies, no referrer); no CRM or client data leaves the browser.
// If the forecast cannot be loaded the weather part stays hidden (never a guess); name days are local data and always work.
import {NAMEDAYS_SK} from './crm-namedays-sk.mjs';
import {HUMENNE} from './crm-report-context.mjs';
const TZ='Europe/Bratislava';
const pad=n=>String(n).padStart(2,'0');
export function todayIso(now=new Date()){
 const p=new Intl.DateTimeFormat('en-CA',{timeZone:TZ,year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(now);
 const g=t=>p.find(x=>x.type===t).value;
 return g('year')+'-'+g('month')+'-'+g('day');
}
export const addDays=(iso,n)=>new Date(Date.parse(iso+'T00:00:00Z')+n*864e5).toISOString().slice(0,10);
// WMO weather codes as returned by Open-Meteo -> icon and everyday Slovak wording.
const GROUPS=[[[0],'☀️','Jasno'],[[1],'🌤️','Prevažne jasno'],[[2],'⛅','Polooblačno'],[[3],'☁️','Zamračené'],[[45,48],'🌫️','Hmla'],[[51,53,55,56,57],'🌦️','Mrholenie'],[[61,63,80],'🌧️','Dážď'],[[65,81,82,66,67],'🌧️','Silný dážď'],[[71,73,75,77,85,86],'🌨️','Sneženie'],[[95,96,99],'⛈️','Búrka']];
export function weatherView(code){
 if(!Number.isInteger(code))return null;
 const c=code;
 const g=GROUPS.find(([codes])=>codes.includes(c));
 return g?{icon:g[1],text:g[2]}:null;
}
const whole=v=>Math.round(v);
const temp=v=>(whole(v)>0?'+':'')+whole(v)+'°';
export function parseForecast(body){
 const d=body?.daily;
 if(!d||!Array.isArray(d.time)||!Array.isArray(d.weather_code)||!Array.isArray(d.temperature_2m_max)||!Array.isArray(d.temperature_2m_min))return null;
 const days=[];
 for(let i=0;i<Math.min(2,d.time.length);i++){
  const w=weatherView(d.weather_code[i]),max=d.temperature_2m_max[i],min=d.temperature_2m_min[i];
  if(!w||typeof max!=='number'||typeof min!=='number'||!Number.isFinite(max)||!Number.isFinite(min))return null;
  days.push({date:String(d.time[i]),icon:w.icon,text:w.text,min:temp(min),max:temp(max)});
 }
 return days.length===2?days:null;
}
export async function fetchForecast({fetchImpl=globalThis.fetch,signal}={}){
 const url='https://api.open-meteo.com/v1/forecast?latitude='+HUMENNE.latitude+'&longitude='+HUMENNE.longitude+'&daily=weather_code,temperature_2m_max,temperature_2m_min&timezone='+encodeURIComponent(TZ)+'&forecast_days=2';
 const response=await fetchImpl(url,{signal,credentials:'omit',referrerPolicy:'no-referrer'});
 if(!response.ok)return null;
 return parseForecast(await response.json());
}
// Name day (or holiday label) for an ISO date; null if the calendar has nothing for it.
export function nameDayFor(iso){
 const e=NAMEDAYS_SK[iso.slice(5)];
 if(!e)return null;
 return Array.isArray(e)?{names:e}:{label:e.label};
}
const nameText=nd=>!nd?'':nd.label?nd.label:nd.names.join(', ');
const nameShort=nd=>!nd?'':nd.label?nd.label:nd.names.slice(0,2).join(', ');
export function infoModel({forecast=null,now=new Date()}={}){
 const today=todayIso(now),tomorrow=addDays(today,1);
 const wx=d=>forecast?.find(x=>x.date===d)||null;
 return [['Dnes',today],['Zajtra',tomorrow]].map(([label,date])=>({label,date,weather:wx(date),nameDay:nameDayFor(date)}));
}
const node=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n;};
export function renderInfo(root,model){
 root.replaceChildren();
 for(const day of model){
  const item=node('span','crm-info-day');
  item.append(node('span','crm-info-label',day.label));
  if(day.weather){
   const w=node('span','crm-info-weather');
   const icon=node('span','crm-info-icon',day.weather.icon);icon.setAttribute('role','img');icon.setAttribute('aria-label',day.weather.text);
   w.append(icon,node('span','crm-info-temp',day.weather.min+' / '+day.weather.max));
   w.title=day.weather.text+', najnižšia '+day.weather.min+', najvyššia '+day.weather.max;
   item.append(w);
  }
  if(day.nameDay){
   const n=node('span','crm-info-name',(day.nameDay.label?'':'Meniny: ')+nameShort(day.nameDay));
   n.title=day.nameDay.label?day.nameDay.label:'Meniny: '+nameText(day.nameDay);
   item.append(n);
  }
  root.append(item);
 }
}
// Mounts the same content into every root; refreshes the forecast every 30 minutes and the day when midnight passes.
export function mountHeaderInfo({roots,fetchImpl,now=()=>new Date(),setIntervalImpl=globalThis.setInterval,clearIntervalImpl=globalThis.clearInterval}={}){
 let forecast=null,timer=null;
 const paint=()=>{const m=infoModel({forecast,now:now()});for(const r of roots)renderInfo(r,m);};
 async function load(){try{const f=await fetchForecast({fetchImpl});if(timer&&f){forecast=f;paint();}}catch{/* weather stays hidden; name days still show */}}
 paint();
 return {
  start(){if(timer)return;paint();load();timer=setIntervalImpl(()=>{paint();load();},30*60*1000);},
  stop(){if(timer){clearIntervalImpl(timer);timer=null;}},
  paint,
 };
}
// Live "traffic light" under the logo: the browser asks the CRM server every few minutes whether it answers.
// It reads only /api/health (no session, no client data) and stores nothing. It shows whether the CRM server answers and is set up; it does not test the database.
// One failed answer is only a warning (yellow) and is retried soon; two in a row, or no internet, are red.
export const HEALTH_EVERY=3*60*1000,HEALTH_RETRY=15*1000,HEALTH_SLOW=4000,HEALTH_TIMEOUT=10000;
export const HEALTH_VIEWS={
 checking:{tone:'neutral',text:'Overujem…'},
 ok:{tone:'success',text:'Funguje'},
 slow:{tone:'warning',text:'Funguje pomaly'},
 retry:{tone:'warning',text:'Overujem spojenie'},
 fault:{tone:'danger',text:'CRM má poruchu'},
 unreachable:{tone:'danger',text:'Nedá sa spojiť'},
 offline:{tone:'danger',text:'Bez internetu'},
};
export function healthState({online=true,answered=false,healthy=false,ms=0,failures=0}={}){
 if(!online)return 'offline';
 if(answered&&healthy)return ms>HEALTH_SLOW?'slow':'ok';
 if(failures<2)return 'retry';
 return answered?'fault':'unreachable';
}
export function mountHealth({root,fetchImpl=(...args)=>globalThis.fetch(...args),clock=()=>Date.now(),online=()=>globalThis.navigator?.onLine!==false,visible=()=>!globalThis.document?.hidden,setTimer=(fn,ms)=>setTimeout(fn,ms),clearTimer=id=>clearTimeout(id)}){
 let failures=0,timer=null,run=0;
 const paint=state=>{const view=HEALTH_VIEWS[state];root.dataset.tone=view.tone;if(root.textContent!==view.text)root.textContent=view.text;};
 async function check(){
  clearTimer(timer);timer=null;const mine=++run;
  if(!visible())return;
  if(!online()){failures=0;paint('offline');return;}
  const started=clock();let answered=false,healthy=false;
  const abort=new AbortController(),limit=setTimer(()=>abort.abort(),HEALTH_TIMEOUT);
  try{const response=await fetchImpl('/api/health',{signal:abort.signal,cache:'no-store',credentials:'omit'});answered=true;const body=response.ok?await response.json():null;healthy=body?.ok===true&&body?.configured===true;}catch{/* counted as a failed check below */}
  clearTimer(limit);if(mine!==run)return;
  failures=healthy?0:failures+1;
  const state=healthState({online:online(),answered,healthy,ms:clock()-started,failures});paint(state);
  timer=setTimer(check,state==='retry'?HEALTH_RETRY:HEALTH_EVERY);
 }
 paint('checking');
 return {check};
}
