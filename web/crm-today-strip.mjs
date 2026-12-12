// Small "today" row on the reception home: visits today, unfinished sales, open tasks. Read-only; every number comes from an existing server view.
const OPEN_TASK=new Set(['to-do','preparing','running','NEZAČATÉ','V PRÍPRAVE','PREBIEHA']);
const count=value=>Number.isInteger(value)&&value>=0;

// Pure: turns the raw answers (or null for a failed/absent one) into the chips to show. A chip with value null shows a dash, never a guess.
export function todayStripModel({today=null,checkouts=null,tasks=undefined}={}){
 const people=today?.summary?.people;
 const complete=today?.day?.visits_completeness==='COMPLETE';
 const chips=[{key:'visits',label:'Ľudia dnes',value:count(people)?String(people):null,note:count(people)&&!complete?'údaje môžu byť neúplné':''}];
 const drafts=Array.isArray(checkouts?.items)?checkouts.items.filter(s=>s&&s.status==='DRAFT').length:null;
 chips.push({key:'sales',label:'Nedokončené predaje',value:drafts===null?null:String(drafts)+(checkouts.next?'+':''),note:'',attention:drafts>0});
 // Tasks have no reception source yet: undefined hides the chip; null means "asked, failed".
 if(tasks!==undefined)chips.push({key:'tasks',label:'Otvorené úlohy',value:count(tasks)?String(tasks):null,note:''});
 return chips;
}

// Pure: open tasks in the owner control-centre answer.
export function openTaskCount(result){
 const items=result?.dashboard?.items;
 return Array.isArray(items)?items.filter(i=>i&&i.kind==='task'&&OPEN_TASK.has(i.fields?.task_status)).length:null;
}

export function mountTodayStrip({root,api,onAuthFailure,onOpenSales=null,onOpenToday=null,loadTasks=null}){
 let live=true;const controller=new AbortController(),{signal}=controller;
 const box=document.createElement('section');box.className='crm-today-strip';box.setAttribute('aria-label','Dnes');root.append(box);
 const read=body=>api('/api/crm/read',{body,signal});
 const draw=model=>{
  if(!live)return;box.replaceChildren();
  for(const c of model){
   // Both numbers are shortcuts, not second copies: people opens Dnešné záznamy, unfinished sales opens the list to resume them.
   const go=c.key==='sales'?onOpenSales:c.key==='visits'?onOpenToday:null,el=document.createElement(go?'button':'div');
   if(go){el.type='button';el.addEventListener('click',go);}
   el.className='crm-today-chip'+(c.attention?' crm-today-chip-attention':'');el.dataset.key=c.key;
   const n=document.createElement('strong');n.textContent=c.value??(c.key==='visits'?'Zatiaľ bez údajov':'—');if(c.value==null&&c.key==='visits')n.className='crm-today-empty';const l=document.createElement('span');l.textContent=c.label;el.append(n,l);
   if(c.note){const s=document.createElement('small');s.textContent=c.note;el.append(s);}
   box.append(el);
  }
 };
 const settle=async promise=>{try{return await promise;}catch(error){if(error?.name==='AbortError')throw error;if(['AUTH_REQUIRED','FORBIDDEN','CRM_NOT_ACTIVE'].includes(error?.code)){onAuthFailure(error.code);throw error;}return null;}};
 (async()=>{
  draw(todayStripModel({tasks:loadTasks?null:undefined}));
  try{
   const [today,checkouts,tasks]=await Promise.all([settle(read({view:'TODAY'})),settle(read({view:'OWN_CHECKOUTS'})),loadTasks?settle(loadTasks(signal)):Promise.resolve(undefined)]);
   draw(todayStripModel({today,checkouts,tasks:loadTasks?(tasks===null?null:openTaskCount(tasks)):undefined}));
  }catch{/* aborted or signed out: leave the placeholders */}
 })();
 return {hasPending:()=>false,dispose(){live=false;controller.abort();box.remove();}};
}
