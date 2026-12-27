// Presentation layer for owner Reporting: KPI cards, week-over-week changes and dependency-free SVG charts.
// The model functions are pure and unit-tested; renderers only build DOM from a model. Unknown stays unknown:
// null is never drawn as a zero bar and never produces a percentage change.
const SVG_NS='http://www.w3.org/2000/svg';
const finite=v=>typeof v==='number'&&Number.isFinite(v);
const WEEKDAYS=['Po','Ut','St','Št','Pi','So','Ne'];
const DIMENSIONS=['DAY','DAY_ADMISSION','ADMISSION','PRODUCT','SERVICE'];
// The hex is the dark-mode colour; light mode sets --chart-* in scripts/gen-crm-light.mjs (3:1 or more on a white card).
export const SERIES_COLORS={weekend:'var(--chart-grey,#8f9aa8)',visits:'var(--chart-pink,#ff6398)',membership:'var(--chart-cyan,#64d8df)',single:'var(--chart-violet,#b9a1ff)',multisport:'var(--chart-amber,#f5cb77)',sales:'var(--chart-green,#82d5ad)',services:'var(--chart-stone,#b0b0b0)',products:'var(--chart-blue,#a9cbff)',cost:'var(--chart-amber,#f5cb77)',profit:'var(--chart-cyan,#64d8df)'};

const nf=(max=0)=>new Intl.NumberFormat('sk-SK',{maximumFractionDigits:max});
export const formatCount=v=>finite(v)?nf().format(v):'N/A';
export const formatEuroShort=v=>finite(v)?nf().format(v)+' €':'N/A';
export const formatEuro=v=>finite(v)?new Intl.NumberFormat('sk-SK',{style:'currency',currency:'EUR'}).format(v):'N/A';
export function formatPercent(value,{trim=false}={}){
 if(!finite(value))return 'N/A';
 const rounded=Math.round(value*100)/100;
 if(rounded===0)return '0 %';
 return (rounded>0?'+':rounded<0?'−':'')+new Intl.NumberFormat('sk-SK',{minimumFractionDigits:trim?0:2,maximumFractionDigits:2}).format(Math.abs(rounded))+' %';
}
// Missing or zero base means no meaningful change: report N/A, never an invented 0 % or infinity.
export function percentChange(current,base){return finite(current)&&finite(base)&&base!==0?(current-base)/Math.abs(base)*100:null;}

export function normalizeFacts(snapshot){
 const facts=snapshot?.facts;
 if(!Array.isArray(facts)||facts.length>5000)return [];
 const ok=f=>f&&typeof f==='object'&&/^\d{4}-\d{2}-\d{2}$/.test(f.period_start)&&DIMENSIONS.includes(f.dimension)&&typeof f.key==='string'&&typeof f.label==='string'&&['units','value_eur','cost_eur'].every(k=>f[k]===null||f[k]===undefined||finite(f[k]));
 return facts.every(ok)?facts.map(f=>({period_start:f.period_start,dimension:f.dimension,key:f.key,label:f.label,units:f.units??null,value_eur:f.value_eur??null,cost_eur:f.cost_eur??null})):[];
}
export function weekModel(rows){
 const dm=d=>Number(d.slice(8,10))+'. '+Number(d.slice(5,7))+'.';
 return [...rows].sort((a,b)=>a.period_start<b.period_start?-1:1).map(r=>({week:r.week,label:'W'+r.week+(r.partial?' · '+dm(r.from)+'–'+dm(r.to):''),partial:Boolean(r.partial),from:r.from??r.period_start,to:r.to??r.period_end,period_start:r.period_start,period_end:r.period_end,visits:r.visits??null,membership:r.membership??null,single:r.single??null,multisport:r.multisport??null,sales:r.recorded_sales??null,multisportValue:r.multisport_receivable??null,total:r.report_value??null,cost:r.product_cost??null,profit:r.product_profit??null,productUnits:r.product_units??null,passUnits:r.pass_units??null,trainingUnits:r.training_units??null}));
}
export function sumKnown(weeks,key){return weeks.length&&weeks.every(w=>finite(w[key]))?weeks.reduce((n,w)=>n+w[key],0):null;}
// Changes use the whole history, not only the selected weeks, so a single selected week still has something to compare to:
// weekly = latest selected week vs the week before it in all data; cumulative = vs the first week of all data.
export function changes(weeks,key,allWeeks=weeks){
 const last=weeks.at(-1);
 if(!last)return {weekly:null,cumulative:null,latest:null,previous:null,first:null};
 const index=allWeeks.findIndex(w=>w.period_start===last.period_start),prev=index>0?allWeeks[index-1]:null,first=index>=0?allWeeks[0]:null;
 return {weekly:prev?percentChange(last[key],prev[key]):null,cumulative:first?percentChange(last[key],first[key]):null,latest:last.label,previous:prev?.label??null,first:first?.label??null};
}
// Same as changes(), but per month (owner request): the last selected month against the month before it in all data, and against the first month.
// Months follow the Thursday rule of aggregateByMonth; a month with fewer than 4 weeks says so in its label, because it is not a full month.
export function monthChanges(weeks,key,allWeeks=weeks){
 const part=m=>m.label.split(' ')[0].slice(0,3)+(m.weeks<4?' ('+m.weeks+' týž.)':''),sel=aggregateByMonth(weeks),all=aggregateByMonth(allWeeks),last=all.find(m=>m.key===sel.at(-1)?.key)??sel.at(-1);// the whole month of the selection, so one selected week is compared with a full month, not with a part of it
 if(!last)return {weekly:null,cumulative:null,latest:null,previous:null,first:null,rows:[['Zmena mesačná',null,''],['Zmena kum',null,'']]};
 const index=all.findIndex(m=>m.key===last.key),prev=index>0?all[index-1]:null,first=index>0?all[0]:null;
 const weekly=prev?percentChange(last[key],prev[key]):null,cumulative=first?percentChange(last[key],first[key]):null;
 return {weekly,cumulative,latest:part(last),previous:prev?part(prev):null,first:first?part(first):null,rows:[['Zmena mesačná',weekly,prev?part(last)+' / '+part(prev):''],['Zmena kum',cumulative,first?part(last)+' / '+part(first):'']]};
}
const weekdayIndex=date=>(new Date(date+'T00:00:00Z').getUTCDay()+6)%7;
// The label comes from the date itself: stored labels differ between imported weeks ("Deň 2026-12-21" and others).
export function dailySeries(facts,weeks){
 const win=new Map(weeks.map(w=>[w.period_start,w]));
 return facts.filter(f=>f.dimension==='DAY'&&win.has(f.period_start)&&(!win.get(f.period_start).partial||(f.key>=win.get(f.period_start).from&&f.key<=win.get(f.period_start).to))).sort((a,b)=>a.key<b.key?-1:1).map(f=>({date:f.key,label:f.key.split('-').reverse().join('.'),value:f.units,weekend:weekdayIndex(f.key)>=5}));
}
// Entry mix per day (key "YYYY-MM-DD:CODE"). A missing type stays null; it is never treated as zero.
const MIX_CODES={ENTITLEMENT:'membership',SINGLE_ENTRY:'single',MULTISPORT:'multisport'};
export function dailyMix(facts,weeks){
 const win=new Map(weeks.map(w=>[w.period_start,w])),byDate=new Map();
 for(const f of facts){
  if(f.dimension!=='DAY_ADMISSION'||!win.has(f.period_start))continue;
  const [date,code]=f.key.split(':'),field=MIX_CODES[code],w=win.get(f.period_start);
  if(!field||!/^\d{4}-\d{2}-\d{2}$/.test(date)||(w.partial&&(date<w.from||date>w.to)))continue;
  const row=byDate.get(date)??{date,membership:null,single:null,multisport:null};row[field]=f.units;byDate.set(date,row);
 }
 return [...byDate.values()].sort((a,b)=>a.date<b.date?-1:1);
}
// Averages use only observed days: a day without a record is not a zero-visit day.
export function weekdayAverages(daily){
 return WEEKDAYS.map((label,i)=>{const days=daily.filter(d=>weekdayIndex(d.date)===i&&finite(d.value));return {label,days:days.length,average:days.length?days.reduce((n,d)=>n+d.value,0)/days.length:null,weekend:i>=5};});
}
// Average visits per weekday for the chart: full and short names, one decimal, weekends in grey. Days without a record are not zeros.
const WEEKDAY_FULL=['Pondelok','Utorok','Streda','Štvrtok','Piatok','Sobota','Nedeľa'];
export function weekdayChartData(daily){
 const avg=weekdayAverages(daily);
 return {labels:WEEKDAY_FULL,shortLabels:avg.map(a=>a.label),values:avg.map(a=>a.average===null?null:Math.round(a.average*10)/10),colors:avg.map(a=>a.weekend?SERIES_COLORS.weekend:SERIES_COLORS.visits),days:avg.map(a=>a.days)};
}
export const formatOneDecimal=v=>finite(v)?new Intl.NumberFormat('sk-SK',{maximumFractionDigits:1}).format(v):'N/A';
// ---- Time grain (days / weeks / months). Months follow the week-based convention: a week belongs to the month that
// contains its Thursday (ISO style), because weekly sheets cannot be split across months.
const MONTH_FORMAT=new Intl.DateTimeFormat('sk-SK',{month:'long',year:'numeric',timeZone:'UTC'});
export function monthKeyOfWeek(periodStart){
 const date=new Date(Date.parse(periodStart+'T00:00:00Z')+3*86400000);
 return Number.isFinite(date.getTime())?date.toISOString().slice(0,7):null;
}
export function monthLabel(key){return MONTH_FORMAT.format(new Date(key+'-01T00:00:00Z'));}
// "december 2026" -> "12/2026" for a narrow axis; any other label stays as it is.
const MONTH_SHORT=new Map(Array.from({length:12},(_,i)=>[monthLabel('2026-'+String(i+1).padStart(2,'0')).split(' ')[0],i+1]));
export function shortAxisLabel(label){const [name,year]=String(label).split(' '),month=MONTH_SHORT.get(name);return month&&/^\d{4}$/.test(year??'')?month+'/'+year:String(label);}
export function aggregateByMonth(weeks){
 const groups=new Map();
 for(const w of weeks){const key=monthKeyOfWeek(w.period_start);if(!key)continue;if(!groups.has(key))groups.set(key,[]);groups.get(key).push(w);}
 return [...groups.entries()].sort(([a],[b])=>a<b?-1:1).map(([key,rows])=>{
  const sum=name=>rows.every(r=>finite(r[name]))?rows.reduce((n,r)=>n+r[name],0):null;
  return {key,label:monthLabel(key),weeks:rows.length,visits:sum('visits'),membership:sum('membership'),single:sum('single'),multisport:sum('multisport'),total:sum('total'),cost:sum('cost'),profit:sum('profit'),sales:sum('sales'),reach:sum('reach'),igReach:sum('igReach'),multisportValue:sum('multisportValue'),productUnits:sum('productUnits'),trainingUnits:sum('trainingUnits'),passUnits:sum('passUnits')};
 });
}
export function visitsSeries(weeks,daily,grain){
 if(grain==='day')return daily.length?{labels:daily.map(d=>d.label.slice(0,5)),values:daily.map(d=>d.value),bands:daily.flatMap((d,i)=>d.weekend?[i]:[])}:null;
 if(grain==='month'){const m=aggregateByMonth(weeks);return {labels:m.map(r=>r.label),values:m.map(r=>r.visits),bands:[]};}
 return {labels:weeks.map(w=>w.label),values:weeks.map(w=>w.visits),bands:[]};
}
// Entry mix per day is not stored yet, so the day grain returns null (the UI disables it instead of guessing).
export function mixSeries(weeks,grain,daily=[]){
 if(grain==='day'){
  if(!daily.length)return null;
  return {labels:daily.map(d=>d.date.slice(8,10)+'.'+d.date.slice(5,7)),membership:daily.map(d=>d.membership),single:daily.map(d=>d.single),multisport:daily.map(d=>d.multisport),bands:daily.flatMap((d,i)=>weekdayIndex(d.date)>=5?[i]:[])};
 }
 const rows=grain==='month'?aggregateByMonth(weeks):weeks;
 return {labels:rows.map(r=>r.label),membership:rows.map(r=>r.membership),single:rows.map(r=>r.single),multisport:rows.map(r=>r.multisport)};
}
// ---- Data table under the charts. Same time grain as the charts; the two change columns refer to the chosen metric.
export const TABLE_METRICS=[{key:'visits',label:'Návštevy'},{key:'total',label:'Predaj + MultiSport'},{key:'productUnits',label:'Produkty ks'},{key:'trainingUnits',label:'Tréningy'},{key:'passUnits',label:'Permanentky'}];
// Per day only visits and, when stored, the entry mix exist; sales, products and trainings are weekly figures.
const DAY_MIX_COLUMNS=[{key:'membershipEntries',label:'S permanentkou'},{key:'singleEntries',label:'Jednorazové'},{key:'multisportEntries',label:'MultiSport'}];
export function tableMetricsFor(grain,hasDailyMix=false){return grain==='day'?[TABLE_METRICS[0],...(hasDailyMix?DAY_MIX_COLUMNS:[])]:TABLE_METRICS;}
const GRAIN_WORDS={day:{adj:'denná',dative:'dňu'},week:{adj:'týždenná',dative:'týždňu'},month:{adj:'mesačná',dative:'mesiacu'}};
const WEEKDAY_SHORT=['Po','Ut','St','Št','Pi','So','Ne'];
// context = {weeks, daily, dailyMix} of the whole history: change columns of the shown rows are computed against the neighbouring rows of the
// full series (so a single shown week still gets its change); months only use the selected weeks.
export function tableModel(weeks,daily,grain,metric,dailyMixRows=[],context={}){
 const allWeeks=context.weeks?.length?context.weeks:weeks,allDaily=context.daily?.length?context.daily:daily,allMix=context.dailyMix?.length?context.dailyMix:dailyMixRows;
 const mixByDate=new Map(allMix.map(r=>[r.date,r]));
 let full,shown;
 if(grain==='day'){
  full=allDaily.map(d=>{const m=mixByDate.get(d.date);return {id:d.date,label:WEEKDAY_SHORT[weekdayIndex(d.date)]+' '+d.label.slice(0,5),visits:d.value,membershipEntries:m?.membership??null,singleEntries:m?.single??null,multisportEntries:m?.multisport??null};});
  shown=new Set(daily.map(d=>d.date));
 }else if(grain==='month'){
  full=aggregateByMonth(weeks).map(r=>({...r,id:r.key}));shown=new Set(full.map(r=>r.id));
 }else{
  const cut=new Map(weeks.filter(w=>w.partial).map(w=>[w.period_start,w])); // a cut week shows its own days, never the whole week's numbers
  full=allWeeks.map(w=>cut.get(w.period_start)??w).map(w=>({partial:Boolean(w.partial),id:w.period_start,label:w.label,visits:w.visits,total:w.total,productUnits:w.productUnits,trainingUnits:w.trainingUnits,passUnits:w.passUnits}));
  shown=new Set(weeks.map(w=>w.period_start));
 }
 const columns=tableMetricsFor(grain,allMix.length>0);
 const metricKey=columns.some(m=>m.key===metric)?metric:'visits';
 const out=[];
 full.forEach((r,i)=>{if(!shown.has(r.id))return;out.push({label:r.label,values:Object.fromEntries(columns.map(c=>[c.key,r[c.key]??null])),changePrev:i===0||r.partial?null:percentChange(r[metricKey],full[i-1][metricKey]),changeFirst:r.partial?null:percentChange(r[metricKey],full[0][metricKey])});});
 out.reverse(); // newest first; full is ordered by period_start, so year boundaries sort correctly; changes were computed above
 const words=GRAIN_WORDS[grain]??GRAIN_WORDS.week;
 return {rows:out,columns,metricKey,headers:{prev:'Zmena '+words.adj,first:'Zmena kum'},note:'Zmena '+words.adj+' = oproti predchádzajúcemu '+(grain==='month'?'mesiacu':grain==='day'?'dňu':'týždňu')+'; Zmena kum = oproti '+(full[0]?.label??'prvému riadku')+'. Oba stĺpce sa vzťahujú na ukazovateľ vybraný nad tabuľkou. N/A = chýbajúci alebo nulový základ.',firstLabel:full[0]?.label??null};
}
export function productRanking(facts,weeks,metric,kind='all'){
 const starts=new Set(weeks.map(w=>w.period_start)),by=new Map();
 for(const f of facts){if(!(kind==='all'?['PRODUCT','SERVICE']:[kind]).includes(f.dimension)||!starts.has(f.period_start))continue;const row=by.get(f.key)??{key:f.key,label:f.label,units:0,value:0,cost:0,costKnown:true,valueKnown:true};row.units+=f.units??0;if(finite(f.value_eur))row.value+=f.value_eur;else row.valueKnown=false;if(finite(f.cost_eur))row.cost+=f.cost_eur;else row.costKnown=false;by.set(f.key,row);}
 // Profit is shown only when every contributing value and cost is known.
 const rows=[...by.values()].map(r=>({...r,profit:r.costKnown&&r.valueKnown?r.value-r.cost:null}));
 const pick=metric==='profit'?r=>r.profit:r=>r.valueKnown?r.value:null;
 return rows.filter(r=>pick(r)!==null).sort((a,b)=>pick(b)-pick(a)).slice(0,10).map(r=>({label:r.label,key:r.key,value:pick(r),units:r.units}));
}

// Sales of services vs products per period (EUR). Weekly facts only: day grain returns null (there is no per-day item split).
export function salesSplitSeries(facts,weeks,grain){
 if(grain==='day')return null;
 const sumFor=(week,dimension)=>{const rows=facts.filter(f=>f.dimension===dimension&&f.period_start===week.period_start);return rows.length&&rows.every(r=>finite(r.value_eur))?rows.reduce((n,r)=>n+r.value_eur,0):null;};
 const unitsFor=(week,dimension)=>{const rows=facts.filter(f=>f.dimension===dimension&&f.period_start===week.period_start);return rows.length&&rows.every(r=>finite(r.units))?rows.reduce((n,r)=>n+r.units,0):null;};
 const perWeek=weeks.map(w=>({...w,services:sumFor(w,'SERVICE'),products:sumFor(w,'PRODUCT'),profitValue:finite(w.profit)?w.profit:null,productUnitsValue:unitsFor(w,'PRODUCT'),serviceUnitsValue:unitsFor(w,'SERVICE')}));
 if(!perWeek.some(w=>w.services!==null||w.products!==null))return null;
 if(grain==='month'){
  const groups=new Map();for(const w of perWeek){const key=monthKeyOfWeek(w.period_start);if(!key)continue;if(!groups.has(key))groups.set(key,[]);groups.get(key).push(w);}
  const sum=(rows,k)=>rows.every(r=>finite(r[k]))?rows.reduce((n,r)=>n+r[k],0):null;
  const months=[...groups.entries()].sort(([a],[b])=>a<b?-1:1);
  return {labels:months.map(([k])=>monthLabel(k)),services:months.map(([,r])=>sum(r,'services')),products:months.map(([,r])=>sum(r,'products')),profit:months.map(([,r])=>sum(r,'profitValue')),productUnits:months.map(([,r])=>sum(r,'productUnitsValue')),serviceUnits:months.map(([,r])=>sum(r,'serviceUnitsValue'))};
 }
 return {labels:perWeek.map(w=>w.label),services:perWeek.map(w=>w.services),products:perWeek.map(w=>w.products),profit:perWeek.map(w=>w.profitValue),productUnits:perWeek.map(w=>w.productUnitsValue),serviceUnits:perWeek.map(w=>w.serviceUnitsValue)};
}
// Axis with round tick values (1, 2, 2.5, 5 x 10^n) so labels are readable.
export function niceScale(min,max,ticks=4){
 const lo=Math.min(0,min),hi=Math.max(max,lo+1),raw=(hi-lo)/ticks,pow=10**Math.floor(Math.log10(raw)),f=raw/pow;
 const step=(f<=1?1:f<=2?2:f<=2.5?2.5:f<=5?5:10)*pow;
 return {min:Math.floor(lo/step)*step,max:Math.ceil(hi/step)*step,step};
}

// ---- DOM helpers
const node=(tag,text,className)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=String(text);if(className)e.className=className;return e;};
const svgNode=(tag,attrs={},text)=>{const e=document.createElementNS(SVG_NS,tag);for(const [k,v] of Object.entries(attrs))e.setAttribute(k,String(v));if(text!==undefined)e.textContent=String(text);return e;};

export function kpiCard({title,value,note,hint,change,neutral=false}){
 const card=node('article',undefined,'crm-card crm-kpi');if(hint)card.title=hint;card.append(node('h3',title),node('p',value,'crm-kpi-value'),node('p',note,'crm-note'));
 if(change){
  const row=node('div',undefined,'crm-kpi-changes');
  // change.rows ([label,pct,basis]) lets a caller name its own comparisons; default is weekly + cumulative.
  for(const [label,pct,basis] of change.rows??[['Zmena týždenná',change.weekly,change.latest&&change.previous?change.latest+' / '+change.previous:''],['Zmena kum',change.cumulative,change.latest&&change.first?change.latest+' / '+change.first:'']]){
   const cell=node('div'),strong=node('strong',formatPercent(pct),'crm-kpi-delta');
   strong.dataset.direction=pct===null?'none':neutral?'neutral':pct>0?'up':pct<0?'down':'flat';
   cell.append(node('span',label),strong,node('small',basis));row.append(cell);
  }
  card.append(row);
 }
 return card;
}

// Charts are drawn at the real pixel width of their container (ResizeObserver), so text keeps a constant 12 px
// whatever the card width is, and value labels are shown whenever they fit without overlapping.
const CHAR_W=7; // average glyph width in px at 12 px Inter (digits)
const ROT_CHAR_W=8.4; // bold digits and the thin gap in 11 156 are wider than the average glyph; vertical numbers need this much headroom
const LABEL_CHAR_W=6.4; // letters are narrower than digits
export const formatNumberRound=v=>finite(v)?nf().format(Math.round(v)):'N/A';
// Short form for small charts: 64, 153, 1,5k, 2,2k.
export const formatCompactNumber=v=>!finite(v)?'N/A':Math.abs(v)>=1000?new Intl.NumberFormat('sk-SK',{maximumFractionDigits:1}).format(Math.round(v/100)/10)+'k':nf().format(Math.round(v));
// Every column gets its own label: full text (months always as 12/2026, so neighbouring charts match), else short text, else written vertically. Labels are skipped only when even a
// vertical one has no room (many days on a phone).
const MIN_LABEL_SLOT=14;
export function axisLabels(labels,shortLabels,slot){
 const width=list=>Math.max(0,...list.map(l=>String(l).length))*LABEL_CHAR_W+12,full=labels.map(shortAxisLabel),short=shortLabels??full;
 if(width(full)<=slot)return {shown:full,every:1,vertical:false,padB:28};
 if(width(short)<=slot)return {shown:short,every:1,vertical:false,padB:28};
 if(slot>=MIN_LABEL_SLOT)return {shown:short,every:1,vertical:true,padB:Math.ceil(width(short))+4};
 return {shown:short,every:Math.ceil(width(short)/slot),vertical:false,padB:28};
}
function putAxisLabel(svg,axis,i,x,H){
 if(i%axis.every!==0)return;
 const top=H-axis.padB+8;
 svg.append(axis.vertical?svgNode('text',{x:x+4,y:top,transform:'rotate(-90 '+(x+4)+' '+top+')','text-anchor':'end',class:'crm-chart-axis'},axis.shown[i]):svgNode('text',{x,y:H-8,'text-anchor':'middle',class:'crm-chart-axis'},axis.shown[i]));
}
function responsive(wrap,baseWidth,draw){
 draw(baseWidth);
 if(typeof ResizeObserver!=='function')return;
 let last=baseWidth,frame=0;
 // Redraw on the next animation frame: drawing inside the observer callback changes the observed element in the same frame,
 // which WebKit reports as "ResizeObserver loop completed with undelivered notifications".
 new ResizeObserver(entries=>{const width=Math.floor(entries[0].contentRect.width);if(width>=160&&Math.abs(width-last)>=2){last=width;cancelAnimationFrame(frame);frame=requestAnimationFrame(()=>draw(width));}}).observe(wrap);
}
// series: [{name,color,values:[number|null]}]; stacked stacks them; bands marks weekend columns.
export function columnChart({labels,shortLabels,series,stacked=false,format=formatCount,axisFormat,valueFormat,bands=[],ariaLabel,size='normal'}){
 const compact=size==='compact',wrap=node('div',undefined,'crm-chart'),plotH=compact?142:242,vf=valueFormat??format;
 const legend=node('ul',undefined,'crm-legend');for(const s of series){const li=node('li');const sw=node('i');sw.style.background=s.color;li.append(sw,s.name);legend.append(li);}
 const all=series.flatMap(s=>s.values.filter(finite)),sums=stacked?labels.map((_,i)=>series.every(s=>finite(s.values[i]))?series.reduce((n,s)=>n+s.values[i],0):null):[];
 const scale=niceScale(all.length?Math.min(...all):0,Math.max(1,...sums.filter(finite),...all)),min=scale.min,span=(scale.max-scale.min)||1;
 const ticks=[];for(let t=scale.min;t<=scale.max+scale.step/2;t+=scale.step)ticks.push(Math.round(t*100)/100);
 const tickText=ticks.map(t=>(axisFormat??format)(t)),padL=Math.max(30,Math.max(...tickText.map(t=>t.length))*CHAR_W+12),padR=8;
 // Value texts of the bars (and of the column totals when stacked), used to decide how to write them.
 const texts=series.flatMap(s=>s.values.filter(finite).map(v=>vf(v))),sumTexts=sums.filter(finite).map(v=>vf(v));
 const longest=Math.max(0,...texts.map(t=>t.length),...sumTexts.map(t=>t.length));
 const group=stacked?1:series.length,MIN_BAR=14; // 14 px is the narrowest bar that can carry a 12 px vertical number
 const draw=W0=>{
  // Numbers are written flat above the bar when they all fit; otherwise (3 bars next to each other, many weeks)
  // every number of this chart is written vertically above its bar, and a very narrow screen scrolls sideways
  // instead of letting numbers overlap.
  const flatSlot=(W0-padL-padR)/Math.max(labels.length,1),flatRoom=stacked||group===1?flatSlot-2:flatSlot*0.7/group,flat=(stacked?[...sumTexts]:[...texts]).every(t=>t.length*CHAR_W+2<=flatRoom);
  const minBar=compact?12:MIN_BAR,needW=padL+padR+Math.max(labels.length,1)*(group*minBar/0.7),rotated=!flat&&longest>0&&(!compact||needW<=W0+2),W=rotated&&!compact?Math.max(W0,Math.ceil(needW)):W0; // small charts never scroll: they drop the numbers (hover shows them) when 12 px per bar is not available
  const slot=(W-padL-padR)/Math.max(labels.length,1),axis=axisLabels(labels,shortLabels,slot),padB=axis.padB,H=plotH+padB;
  const padT=rotated?Math.min(130,Math.ceil(longest*ROT_CHAR_W)+14):24,innerH=H-padT-padB,y=t=>padT+innerH-((t-min)/span)*innerH;
  const innerW=W-padL-padR,svg=svgNode('svg',{viewBox:'0 0 '+W+' '+H,role:'img','aria-label':ariaLabel,class:'crm-chart-svg'});
  if(W>W0)svg.style.width=W+'px';
  wrap.style.overflowX=W>W0?'auto':'';
  ticks.forEach((t,i)=>{const yy=y(t);svg.append(svgNode('line',{x1:padL,x2:W-padR,y1:yy,y2:yy,class:'crm-chart-grid'}),svgNode('text',{x:padL-6,y:yy+4,'text-anchor':'end',class:'crm-chart-axis'},tickText[i]));});
  if(!all.length){svg.append(svgNode('text',{x:padL+innerW/2,y:padT+innerH/2,'text-anchor':'middle',class:'crm-chart-na'},'N/A · údaje zatiaľ nemáme'));wrap.replaceChildren(...(series.length>1?[legend]:[]),svg);return;}
  const bar=Math.max(2,Math.min(56,slot*0.7/group));
  const fits=(text,room)=>text.length*CHAR_W+2<=room;
  // Writes one value above (or, for a negative bar, below) its bar: flat if the chart is flat, else vertical.
  const put=(text,cx,yTop,yBase,neg,room)=>{
   if(rotated){const t=svgNode('text',{x:cx+4,y:neg?yBase+5:yTop-5,transform:'rotate(-90 '+(cx+4)+' '+(neg?yBase+5:yTop-5)+')','text-anchor':neg?'end':'start',class:'crm-chart-value'},text);svg.append(t);}
   else if(fits(text,room))svg.append(svgNode('text',{x:cx,y:neg?yBase+14:yTop-6,'text-anchor':'middle',class:'crm-chart-value'},text));
  };
  labels.forEach((label,i)=>{
   const x0=padL+slot*i+slot/2;
   if(bands.includes(i))svg.append(svgNode('rect',{x:padL+slot*i,y:padT,width:slot,height:innerH,class:'crm-chart-band'}));
   let stack=0;
   series.forEach((s,k)=>{
    const val=s.values[i],x=stacked?x0-bar/2:x0-(group*bar)/2+k*bar;
    if(!finite(val)){const nx=x+bar/2,ny=y(0)-4;svg.append(bar<28?svgNode('text',{x:nx+4,y:ny,transform:'rotate(-90 '+(nx+4)+' '+ny+')','text-anchor':'start',class:'crm-chart-na'},'N/A'):svgNode('text',{x:nx,y:ny,'text-anchor':'middle',class:'crm-chart-na'},'N/A'));return;}
    const top=stacked?stack+val:val,base=stacked?stack:0,yTop=y(Math.max(top,base)),yBase=y(Math.min(top,base)),h=Math.max(1,yBase-yTop);
    const rect=svgNode('rect',{x,y:yTop,width:bar,height:h,rx:3,fill:s.colors?.[i]??s.color});rect.append(svgNode('title',{},label+' · '+s.name+': '+format(val)));svg.append(rect);
    const text=vf(val);
    if(stacked){if(h>=16&&fits(text,bar))svg.append(svgNode('text',{x:x+bar/2,y:yTop+h/2+4,'text-anchor':'middle',class:'crm-chart-seg'},text));stack+=val;}
    else put(text,x+bar/2,yTop,yBase,val<0,group===1?slot-2:bar);
   });
   if(stacked&&finite(sums[i])){const yt=y(sums[i]);put(vf(sums[i]),x0,yt,yt,false,slot-2);}
   putAxisLabel(svg,axis,i,x0,H);
  });
  wrap.replaceChildren(...(series.length>1?[legend]:[]),svg);
 };
 responsive(wrap,compact?300:600,draw);
 return wrap;
}

// Line chart for rates over time. series: [{name,color,values:[number|null]}]. A null value breaks the line (never drawn as zero).
export function lineChart({labels,series,format=formatCount,axisFormat,valueFormat,ariaLabel}){
 const wrap=node('div',undefined,'crm-chart'),innerH=218,vf=valueFormat??format;
 const legend=node('ul',undefined,'crm-legend');for(const s of series){const li=node('li');const sw=node('i');sw.style.background=s.color;li.append(sw,s.name);legend.append(li);}
 const all=series.flatMap(s=>s.values.filter(finite));
 const scale=niceScale(all.length?Math.min(...all):0,Math.max(1,...all)),min=scale.min,span=(scale.max-scale.min)||1;
 const ticks=[];for(let t=scale.min;t<=scale.max+scale.step/2;t+=scale.step)ticks.push(Math.round(t*100)/100);
 const tickText=ticks.map(t=>(axisFormat??format)(t)),padL=Math.max(30,Math.max(...tickText.map(t=>t.length))*CHAR_W+12),padR=14,padT=24,y=t=>padT+innerH-((t-min)/span)*innerH;
 const draw=W=>{
  const slot=(W-padL-padR)/Math.max(labels.length,1),axis=axisLabels(labels,undefined,slot),H=padT+innerH+axis.padB,x=i=>padL+slot*i+slot/2,svg=svgNode('svg',{viewBox:'0 0 '+W+' '+H,role:'img','aria-label':ariaLabel,class:'crm-chart-svg'});
  ticks.forEach((t,i)=>{const yy=y(t);svg.append(svgNode('line',{x1:padL,x2:W-padR,y1:yy,y2:yy,class:'crm-chart-grid'}),svgNode('text',{x:padL-6,y:yy+4,'text-anchor':'end',class:'crm-chart-axis'},tickText[i]));});
  labels.forEach((_,i)=>putAxisLabel(svg,axis,i,x(i),H));
  for(const s of series){
   let run=[];const flush=()=>{if(run.length>1)svg.append(svgNode('polyline',{points:run.map(p=>p[0]+','+p[1]).join(' '),fill:'none',stroke:s.color,'stroke-width':2.5,'stroke-linejoin':'round','stroke-linecap':'round'}));run=[];};
   s.values.forEach((v,i)=>{if(finite(v))run.push([x(i),y(v)]);else flush();});flush();
  }
  series.forEach((s,k)=>s.values.forEach((v,i)=>{
   if(!finite(v))return;
   const dot=svgNode('circle',{cx:x(i),cy:y(v),r:4,fill:s.color});dot.append(svgNode('title',{},labels[i]+' · '+s.name+': '+format(v)));svg.append(dot);
   // The higher value of the week is labelled above its point, the others below, so two lines do not write over each other.
   const others=series.filter((o,j)=>j!==k&&finite(o.values[i])),higher=others.every(o=>v>=o.values[i]),text=vf(v);
   if(text.length*CHAR_W+2<=slot)svg.append(svgNode('text',{x:x(i),y:higher?y(v)-9:y(v)+17,'text-anchor':'middle',class:'crm-chart-value'},text));
  }));
  wrap.replaceChildren(...(series.length>1?[legend]:[]),svg);
 };
 responsive(wrap,600,draw);
 return wrap;
}

// rows: [{label,value,color?}]; a row colour overrides `color`; `legend` ([{name,color}]) explains row colours.
export function rankingChart({rows,format=formatEuro,color=SERIES_COLORS.sales,legend:legendItems,ariaLabel}){
 const wrap=node('div',undefined,'crm-chart'),rowH=32,H=Math.max(rows.length,1)*rowH+8,max=Math.max(1,...rows.map(r=>r.value)),valueW=Math.max(...rows.map(r=>format(r.value).length),1)*CHAR_W+12;
 const legend=node('ul',undefined,'crm-legend');for(const s of legendItems??[]){const li=node('li');const sw=node('i');sw.style.background=s.color;li.append(sw,s.name);legend.append(li);}
 const draw=W=>{
  const padL=Math.min(210,Math.max(110,Math.round(W*0.34))),chars=Math.floor((padL-12)/CHAR_W),svg=svgNode('svg',{viewBox:'0 0 '+W+' '+H,role:'img','aria-label':ariaLabel,class:'crm-chart-svg'});
  rows.forEach((r,i)=>{
   const yy=4+i*rowH,w=Math.max(2,(W-padL-valueW)*r.value/max),label=r.label.length>chars?r.label.slice(0,chars-1)+'…':r.label;
   svg.append(svgNode('text',{x:padL-8,y:yy+rowH/2+4,'text-anchor':'end',class:'crm-chart-axis'},label));
   const rect=svgNode('rect',{x:padL,y:yy+5,width:w,height:rowH-12,rx:3,fill:r.color??color});rect.append(svgNode('title',{},(r.title??r.label)+': '+format(r.value)));svg.append(rect);
   svg.append(svgNode('text',{x:padL+w+6,y:yy+rowH/2+4,class:'crm-chart-value-end'},format(r.value)));
  });
  wrap.replaceChildren(...((legendItems??[]).length?[legend]:[]),svg);
 };
 responsive(wrap,560,draw);
 return wrap;
}

export function chartCard(title,body,note,actions){
 const card=node('section',undefined,'crm-chart-card');const head=node('div',undefined,'crm-chart-head');head.append(node('h3',title));if(actions)head.append(actions);card.append(head);
 if(note)card.append(node('p',note,'crm-note'));
 card.append(body);return card;
}
export function unavailable(text){return node('p',text,'crm-note crm-chart-empty');}

// Small segmented switch (days / weeks / months). A disabled option explains why it is unavailable.
export function segmentControl({options,value,onPick,ariaLabel}){
 const wrap=node('div',undefined,'crm-segment');wrap.setAttribute('role','group');wrap.setAttribute('aria-label',ariaLabel);
 for(const o of options){const b=node('button',o.label);b.type='button';b.setAttribute('aria-pressed',String(o.key===value));if(o.disabled){b.disabled=true;b.title=o.title??'';}else b.addEventListener('click',()=>onPick(o.key));wrap.append(b);}
 return wrap;
}

export function reportTable(model,{rowHeader}){
 const wrap=node('div',undefined,'crm-table-scroll crm-data-table'),table=node('table',undefined,'crm-report-table');table.setAttribute('aria-label','Tabuľka vývoja');
 const head=node('thead'),tr=node('tr');
 for(const label of [rowHeader,...model.columns.map(c=>c.label),model.headers.prev,model.headers.first]){const th=node('th',label);th.scope='col';tr.append(th);}
 head.append(tr);
 const body=node('tbody');
 for(const row of model.rows){
  const r=node('tr'),th=node('th',row.label);th.scope='row';r.append(th);
  for(const c of model.columns)r.append(node('td',c.key==='total'?formatEuro(row.values[c.key]):formatCount(row.values[c.key]),'num'));
  for(const pct of [row.changePrev,row.changeFirst]){const td=node('td',formatPercent(pct,{trim:true}),'num delta');td.dataset.direction=pct===null?'none':pct>0?'up':pct<0?'down':'flat';r.append(td);}
  body.append(r);
 }
 table.append(head,body);wrap.append(table);return wrap;
}

// "Dnešné záznamy": turns the server's day summary (counts only) into the boxes the screen shows. Null when there is no summary.
export function todaySummaryModel(s){
 if(!s||!Number.isFinite(s.people))return null;
 const rows=list=>(Array.isArray(list)?list:[]).filter(x=>x&&typeof x.name==='string'&&Number.isFinite(x.count)&&x.count>0).map(x=>[x.name,x.count]);
 return {
  table:todayRows(s.records),truncated:s.records_truncated===true,
  // Dnešný obrat: server ho pošle len majiteľke; recepcia ho nevidí a dlaždica sa nezobrazí.
  tiles:[['Ľudia dnes vo fitku',s.people],...(typeof s.turnover==='string'&&Number.isFinite(Number(s.turnover))?[['Dnešný obrat',formatEuro(Number(s.turnover))]]:[]),['Predané služby',s.services_total??0],['Predané produkty',s.products_total??0]],
  note:s.visits>s.people?'Vstupov spolu: '+s.visits+' (jedna klientka môže prísť viackrát).':'',
  sections:[
   {title:'Jednorazové vstupy',rows:[['Jednorazové vstupy',s.single_entry??0],['MultiSport vstupy',s.multisport??0]],empty:''},
   {title:'Cvičili na permanentku',rows:rows(s.passes),empty:'Dnes zatiaľ nikto na permanentku.'},
   {title:'Predané produkty',rows:rows(s.products),empty:'Dnes sa zatiaľ nepredal žiadny produkt.'},
   {title:'Predané služby',rows:rows(s.services),empty:'Dnes sa zatiaľ nepredala žiadna služba.'}
  ]
 };
}

// One table row per visit or sale: [time, type, client, what, amount, state]. Null when the server sends no rows list.
export const TODAY_COLUMNS=['Čas','Typ','Klientka','Záznam','Suma','Stav'];
const STATE_LABEL={POSTED:'Platný',CONFIRMED:'Platný',CANCELLED:'Zrušený',DRAFT:'Rozpracovaný'};
const clock=new Intl.DateTimeFormat('sk-SK',{hour:'2-digit',minute:'2-digit',timeZone:'Europe/Prague'});
const eur=new Intl.NumberFormat('sk-SK',{style:'currency',currency:'EUR'});
export function todayRows(records){
 if(!Array.isArray(records))return null;
 return records.map(r=>{
  const at=new Date(r.time),sale=r.type==='SALE',total=r.total===null||r.total===undefined?null:Number(r.total);
  return {cancelled:r.status==='CANCELLED',kind:sale?'SALE':'VISIT',unfinished:r.status==='DRAFT',customerId:typeof r.customer_id==='string'&&r.customer_id?r.customer_id:null,cells:[Number.isFinite(at.getTime())?clock.format(at):'—',sale?'Predaj':'Vstup',r.client||(r.known?'Klientka':'Bez mena'),r.detail||'—',sale&&total!==null?eur.format(total):'—',STATE_LABEL[r.status]??r.status]};
 });
}
