import test from 'node:test';
import assert from 'node:assert/strict';
import {monthChanges,percentChange,formatPercent,formatEuro,formatCount,normalizeFacts,weekModel,sumKnown,changes,dailySeries,weekdayAverages,productRanking,salesSplitSeries,monthKeyOfWeek,aggregateByMonth,visitsSeries,mixSeries,tableModel,TABLE_METRICS,dailyMix,tableMetricsFor,formatCompactNumber,weekdayChartData,formatOneDecimal,SERIES_COLORS,axisLabels,shortAxisLabel} from '../web/crm-report-view.mjs';

const row=(week,start,extra={})=>({week,period_start:start,period_end:start,visits:100,membership:50,single:40,multisport:10,recorded_sales:500,report_value:550,multisport_receivable:50,product_cost:null,product_profit:null,...extra});

test('percent change never invents a value from a missing or zero base',()=>{
 assert.equal(percentChange(110,100),10);
 assert.equal(percentChange(90,100),-10);
 for(const [a,b] of [[1,0],[1,null],[null,1],[undefined,5],[NaN,5]])assert.equal(percentChange(a,b),null);
 assert.equal(formatPercent(null),'N/A');
 assert.match(formatPercent(8.333),/^\+8,33\s%$/);
 assert.match(formatPercent(-7.142),/^−7,14\s%$/);
 assert.equal(formatPercent(0),'0 %');
 assert.equal(formatPercent(12.5,{trim:true}).replace(/\s/g,' '),'+12,5 %');assert.equal(formatPercent(45.4545,{trim:true}).replace(/\s/g,' '),'+45,45 %');assert.equal(formatPercent(12.5).replace(/\s/g,' '),'+12,50 %');
 assert.equal(formatEuro(null),'N/A');assert.equal(formatCount(undefined),'N/A');
});

test('weekly and cumulative changes compare latest vs previous and vs first week',()=>{
 const weeks=weekModel([row(41,'2026-10-05',{visits:200}),row(40,'2026-09-28',{visits:100}),row(42,'2026-10-12',{visits:150})]);
 assert.deepEqual(weeks.map(w=>w.label),['W40','W41','W42']);
 const c=changes(weeks,'visits');
 assert.equal(c.weekly,-25);assert.equal(c.cumulative,50);assert.equal(c.latest,'W42');assert.equal(c.previous,'W41');assert.equal(c.first,'W40');
 assert.deepEqual([changes(weeks.slice(0,1),'visits').weekly,changes([],'visits').latest],[null,null]);
});

test('sums stay unknown when any week has an unknown value',()=>{
 const weeks=weekModel([row(40,'2026-09-28'),row(41,'2026-10-05',{product_cost:12})]);
 assert.equal(sumKnown(weeks,'visits'),200);
 assert.equal(sumKnown(weeks,'cost'),null);
 assert.equal(sumKnown([],'visits'),null);
});

test('facts are accepted only when every row is well formed',()=>{
 const good={period_start:'2026-10-26',dimension:'DAY',key:'2026-10-26',label:'26.10.2026',units:5,value_eur:null,cost_eur:null};
 assert.equal(normalizeFacts({facts:[good]}).length,1);
 assert.deepEqual(normalizeFacts({}),[]);
 assert.deepEqual(normalizeFacts({facts:[good,{...good,dimension:'CUSTOMER'}]}),[]);
 assert.deepEqual(normalizeFacts({facts:[{...good,units:'5'}]}),[]);
 assert.deepEqual(normalizeFacts({facts:[{...good,period_start:'x'}]}),[]);
});

test('weekday averages use only observed days and mark weekends',()=>{
 const weeks=weekModel([row(44,'2026-10-26')]);
 const facts=normalizeFacts({facts:[
  {period_start:'2026-10-26',dimension:'DAY',key:'2026-10-26',label:'26.10.2026',units:40},
  {period_start:'2026-10-26',dimension:'DAY',key:'2026-11-02',label:'02.11.2026',units:60},
  {period_start:'2026-10-26',dimension:'DAY',key:'2026-10-31',label:'31.10.2026',units:10}]});
 const daily=dailySeries(facts,weeks);
 assert.equal(daily.length,3);assert.equal(daily.find(d=>d.date==='2026-10-31').weekend,true);
 const avg=weekdayAverages(daily);
 assert.equal(avg[0].average,50);assert.equal(avg[0].days,2);
 assert.equal(avg[1].average,null);assert.equal(avg[1].days,0);
 assert.equal(avg[5].weekend,true);
});

test('product ranking hides profit that depends on an unknown cost',()=>{
 const weeks=weekModel([row(44,'2026-10-26')]);
 const facts=normalizeFacts({facts:[
  {period_start:'2026-10-26',dimension:'PRODUCT',key:'LF-PROD-003',label:'PRO8',units:2,value_eur:90,cost_eur:67.5},
  {period_start:'2026-10-26',dimension:'PRODUCT',key:'LF-PROD-014',label:'Uterák',units:1,value_eur:3.5,cost_eur:null},
  {period_start:'2026-10-26',dimension:'SERVICE',key:'LF-SVC-001',label:'Tréning',units:3,value_eur:60,cost_eur:null}]});
 assert.deepEqual(productRanking(facts,weeks,'sales').map(r=>r.key),['LF-PROD-003','LF-SVC-001','LF-PROD-014']);
 assert.deepEqual(productRanking(facts,weeks,'profit').map(r=>[r.key,r.value]),[['LF-PROD-003',22.5]]);
 assert.deepEqual(productRanking(facts,[],'sales'),[]);
});

test('a week belongs to the month that contains its Thursday',()=>{
 assert.equal(monthKeyOfWeek('2026-09-28'),'2026-10');
 assert.equal(monthKeyOfWeek('2026-10-26'),'2026-10');
 assert.equal(monthKeyOfWeek('2026-11-02'),'2026-11');
 assert.equal(monthKeyOfWeek('2026-12-28'),'2026-12');
 assert.equal(monthKeyOfWeek('nope'),null);
});

test('month aggregation sums whole weeks and keeps unknown sums unknown',()=>{
 const weeks=weekModel([row(40,'2026-09-28',{visits:216,membership:126,single:59,multisport:31}),row(44,'2026-10-26',{visits:234,membership:131,single:72,multisport:31}),row(45,'2026-11-02',{visits:285,membership:154,single:96,multisport:35})]);
 const months=aggregateByMonth(weeks);
 assert.deepEqual(months.map(m=>[m.key,m.weeks,m.visits,m.membership]),[['2026-10',2,450,257],['2026-11',1,285,154]]);
 const unknown=aggregateByMonth(weekModel([row(41,'2026-10-05',{visits:null}),row(42,'2026-10-12')]));
 assert.equal(unknown[0].visits,null);
});

test('visit and mix series follow the chosen grain; mix per day is not offered',()=>{
 const weeks=weekModel([row(44,'2026-10-26',{visits:234}),row(45,'2026-11-02',{visits:285})]);
 const daily=[{date:'2026-10-31',label:'31.10.2026',value:20,weekend:true},{date:'2026-11-02',label:'02.11.2026',value:58,weekend:false}];
 assert.deepEqual(visitsSeries(weeks,daily,'week'),{labels:['W44','W45'],values:[234,285],bands:[]});
 assert.deepEqual(visitsSeries(weeks,daily,'day'),{labels:['31.10','02.11'],values:[20,58],bands:[0]});
 assert.equal(visitsSeries(weeks,[],'day'),null);
 assert.deepEqual(visitsSeries(weeks,daily,'month').values,[234,285]);
 assert.equal(mixSeries(weeks,'day'),null);
 assert.deepEqual(mixSeries(weeks,'week').labels,['W44','W45']);
 assert.equal(mixSeries(weeks,'month').labels.length,2);
});

const sheet=[[40,'2026-09-28',216,1472.5,18,21,11],[41,'2026-10-05',242,2234.9,22,31,16],[42,'2026-10-12',251,1882.9,17,17,18],[43,'2026-10-19',252,2091.6,14,24,19],[44,'2026-10-26',234,1888.4,12,22,12]]
 .map(([week,start,visits,total,products,trainings,passes])=>row(week,start,{visits,report_value:total,product_units:products,training_units:trainings,pass_units:passes}));

test('table reproduces the original report: changes follow the selected metric',()=>{
 const weeks=weekModel(sheet);
 const model=tableModel(weeks,[],'week','passUnits');
 assert.deepEqual(model.rows.map(r=>r.label),['W44','W43','W42','W41','W40']);   // newest week first
 assert.deepEqual(model.rows[4].values,{visits:216,total:1472.5,productUnits:18,trainingUnits:21,passUnits:11});
 assert.equal(model.rows[4].changePrev,null);assert.equal(model.rows[4].changeFirst,0);
 const prev=model.rows.map(r=>r.changePrev===null?null:Math.round(r.changePrev*100)/100),first=model.rows.map(r=>Math.round(r.changeFirst*100)/100);
 assert.deepEqual(prev,[-36.84,5.56,12.5,45.45,null]);
 assert.deepEqual(first,[9.09,72.73,63.64,45.45,0]);
 assert.deepEqual(model.headers,{prev:'Zmena týždenná',first:'Zmena kum'});
 assert.match(model.note,/Zmena kum = oproti W40/);
 assert.equal(tableModel(weeks,[],'week','visits').metricKey,'visits');
 assert.equal(tableModel(weeks,[],'week','bogus').metricKey,'visits');
});

test('table in month grain sums whole weeks; in day grain only visits exist',()=>{
 const weeks=weekModel(sheet.concat([row(45,'2026-11-02',{visits:285,report_value:2110.3,product_units:16,training_units:42,pass_units:10})]));
 const months=tableModel(weeks,[],'month','visits');
 assert.deepEqual(months.rows.map(r=>[r.label,r.values.visits,r.values.passUnits]),[['november 2026',285,10],['október 2026',1195,76]]);
 assert.equal(months.headers.prev,'Zmena mesačná');
 assert.equal(Math.round(months.rows[0].changePrev*100)/100,Math.round((285-1195)/1195*10000)/100);
 const daily=[{date:'2026-10-26',label:'26.10.2026',value:51,weekend:false},{date:'2026-10-31',label:'31.10.2026',value:20,weekend:true}];
 const days=tableModel(weeks,daily,'day','passUnits');
 assert.equal(days.metricKey,'visits');
 assert.deepEqual(days.columns.map(c=>c.key),['visits']);
 assert.deepEqual(days.rows.map(r=>r.label),['So 31.10','Po 26.10']);
 assert.equal(days.headers.prev,'Zmena denná');
});

test('unknown values keep their changes unknown',()=>{
 const weeks=weekModel([row(40,'2026-09-28',{pass_units:null}),row(41,'2026-10-05',{pass_units:5})]);
 const model=tableModel(weeks,[],'week','passUnits');
 assert.equal(model.rows[1].changePrev,null);assert.equal(model.rows[1].changeFirst,null);
 assert.equal(TABLE_METRICS.length,5);
});

const mixFact=(date,code,units,start='2026-10-26')=>({period_start:start,dimension:'DAY_ADMISSION',key:date+':'+code,label:code,units,value_eur:null,cost_eur:null});

test('daily mix is read from DAY_ADMISSION facts and never fills a missing type with zero',()=>{
 const weeks=weekModel([row(44,'2026-10-26')]);
 const facts=normalizeFacts({facts:[mixFact('2026-10-27','ENTITLEMENT',20),mixFact('2026-10-27','SINGLE_ENTRY',10),mixFact('2026-10-27','MULTISPORT',13),mixFact('2026-10-26','ENTITLEMENT',30),mixFact('2026-11-09','ENTITLEMENT',5,'2026-11-09')]});
 assert.equal(facts.length,5);
 const mix=dailyMix(facts,weeks);
 assert.deepEqual(mix,[{date:'2026-10-26',membership:30,single:null,multisport:null},{date:'2026-10-27',membership:20,single:10,multisport:13}]);
 assert.deepEqual(dailyMix([],weeks),[]);
 assert.equal(normalizeFacts({facts:[{...mixFact('2026-10-27','ENTITLEMENT',1),dimension:'DAY_MIX'}]}).length,0);
});

test('mix series per day carries weekend bands; without daily data the day grain stays unavailable',()=>{
 const weeks=weekModel([row(44,'2026-10-26')]);
 const mix=[{date:'2026-10-30',membership:20,single:10,multisport:10},{date:'2026-10-31',membership:8,single:7,multisport:5}];
 const day=mixSeries(weeks,'day',mix);
 assert.deepEqual(day.labels,['30.10','31.10']);assert.deepEqual(day.membership,[20,8]);assert.deepEqual(day.bands,[1]);
 assert.equal(mixSeries(weeks,'day',[]),null);assert.equal(mixSeries(weeks,'day'),null);
 assert.equal(mixSeries(weeks,'week').labels.length,1);
});

test('day-grain table gains the three entry types and lets the change follow any of them',()=>{
 const weeks=weekModel([row(44,'2026-10-26')]);
 const daily=[{date:'2026-10-26',label:'26.10.2026',value:51,weekend:false},{date:'2026-10-27',label:'27.10.2026',value:43,weekend:false}];
 const mix=[{date:'2026-10-26',membership:30,single:15,multisport:6},{date:'2026-10-27',membership:20,single:15,multisport:8}];
 assert.deepEqual(tableMetricsFor('day',false).map(m=>m.key),['visits']);
 assert.deepEqual(tableMetricsFor('day',true).map(m=>m.key),['visits','membershipEntries','singleEntries','multisportEntries']);
 assert.equal(tableMetricsFor('week').length,5);
 const model=tableModel(weeks,daily,'day','membershipEntries',mix);
 assert.equal(model.metricKey,'membershipEntries');
 assert.deepEqual(model.rows[0].values,{visits:43,membershipEntries:20,singleEntries:15,multisportEntries:8});
 assert.equal(Math.round(model.rows[0].changePrev*100)/100,-33.33);
 assert.equal(tableModel(weeks,daily,'day','membershipEntries').metricKey,'visits');   // without daily mix only visits exist
});

test('a single selected week is compared with the history: previous week and the first week of all data',()=>{
 const all=weekModel(sheet.concat([row(45,'2026-11-02',{visits:285,report_value:2110.3,product_units:16,training_units:42,pass_units:10})]));
 const selected=all.slice(-1);
 const c=changes(selected,'visits',all);
 assert.equal(Math.round(c.weekly*100)/100,Math.round((285-234)/234*10000)/100);
 assert.equal(Math.round(c.cumulative*100)/100,Math.round((285-216)/216*10000)/100);
 assert.deepEqual([c.latest,c.previous,c.first],['W45','W44','W40']);
 // the first week of all data has no previous week; a week that is not in the history gets no change at all
 assert.equal(changes(all.slice(0,1),'visits',all).weekly,null);
 assert.equal(changes([{...all[1],period_start:'2030-01-01'}],'visits',all).cumulative,null);
 assert.deepEqual(changes([],'visits',all),{weekly:null,cumulative:null,latest:null,previous:null,first:null});
});

test('table rows of a short selection still get their change from the full history',()=>{
 const all=weekModel(sheet.concat([row(45,'2026-11-02',{visits:285,report_value:2110.3,product_units:16,training_units:42,pass_units:10})]));
 const only45=tableModel(all.slice(-1),[],'week','visits',[],{weeks:all});
 assert.deepEqual(only45.rows.map(r=>r.label),['W45']);
 assert.equal(Math.round(only45.rows[0].changePrev*100)/100,Math.round((285-234)/234*10000)/100);
 assert.equal(Math.round(only45.rows[0].changeFirst*100)/100,Math.round((285-216)/216*10000)/100);
 assert.match(only45.note,/Zmena kum = oproti W40/);
 const w42to44=tableModel(all.slice(2,5),[],'week','passUnits',[],{weeks:all});
 assert.deepEqual(w42to44.rows.map(r=>r.label),['W44','W43','W42']);
 assert.equal(Math.round(w42to44.rows[2].changePrev*100)/100,12.5);          // W42 vs W41, although W41 is not shown
 assert.equal(Math.round(w42to44.rows[2].changeFirst*100)/100,63.64);        // vs W40
 const fullDaily=[{date:'2026-10-26',label:'26.10.2026',value:51,weekend:false},{date:'2026-10-27',label:'27.10.2026',value:43,weekend:false},{date:'2026-10-28',label:'28.10.2026',value:38,weekend:false}];
 const day=tableModel(all,fullDaily.slice(1,3),'day','visits',[],{weeks:all,daily:fullDaily});
 assert.deepEqual(day.rows.map(r=>r.label),['St 28.10','Ut 27.10']);
 assert.equal(Math.round(day.rows[1].changePrev*100)/100,Math.round((43-51)/51*10000)/100);
 assert.equal(Math.round(day.rows[0].changeFirst*100)/100,Math.round((38-51)/51*10000)/100);
});

test('compact number format keeps small chart labels short',()=>{
 assert.equal(formatCompactNumber(63.76),'64');
 assert.equal(formatCompactNumber(152.9),'153');
 assert.equal(formatCompactNumber(999.4),'999');
 assert.equal(formatCompactNumber(1472.5).replace(/\s/g,''),'1,5k');
 assert.equal(formatCompactNumber(2234.9).replace(/\s/g,''),'2,2k');
 assert.equal(formatCompactNumber(null),'N/A');
});

test('weekday chart data: full and short names, one decimal, weekend colour, unknown days stay null',()=>{
 const daily=[{date:'2026-10-26',label:'26.10.2026',value:51,weekend:false},{date:'2026-11-02',label:'02.11.2026',value:58,weekend:false},{date:'2026-10-31',label:'31.10.2026',value:20,weekend:true},{date:'2026-10-27',label:'27.10.2026',value:43,weekend:false}];
 const d=weekdayChartData(daily);
 assert.equal(d.labels.length,7);assert.equal(d.labels[0],'Pondelok');assert.equal(d.shortLabels[6],'Ne');
 assert.deepEqual(d.values,[54.5,43,null,null,null,20,null]);          // Monday average of 51 and 58; no record = null
 assert.equal(d.colors[0],SERIES_COLORS.visits);assert.equal(d.colors[5],SERIES_COLORS.weekend);assert.equal(d.colors[6],SERIES_COLORS.weekend);
 assert.deepEqual(d.days,[2,1,0,0,0,1,0]);
 assert.equal(formatOneDecimal(54.5),'54,5');assert.equal(formatOneDecimal(null),'N/A');
});

test('sales split: services vs products per week and month, day grain unavailable, unknown values stay null',()=>{
 const weeks=weekModel([row(40,'2026-09-28'),row(41,'2026-10-05'),row(45,'2026-11-02')]);
 const f=(period_start,dimension,key,value_eur)=>({dimension,period_start,key,label:key,units:1,value_eur,cost_eur:null});
 const facts=[f('2026-09-28','SERVICE','S1',100),f('2026-09-28','SERVICE','S2',50),f('2026-09-28','PRODUCT','P1',20),f('2026-10-05','SERVICE','S1',70),f('2026-10-05','PRODUCT','P1',null),f('2026-11-02','SERVICE','S1',10),f('2026-11-02','PRODUCT','P1',5)];
 assert.equal(salesSplitSeries(facts,weeks,'day'),null);
 const w=salesSplitSeries(facts,weeks,'week');
 assert.deepEqual(w.labels,['W40','W41','W45']);assert.deepEqual(w.services,[150,70,10]);assert.deepEqual(w.products,[20,null,5]);
 const m=salesSplitSeries(facts,weeks,'month');
 assert.deepEqual(m.services,[220,10]);assert.deepEqual(m.products,[null,5]);
 assert.equal(salesSplitSeries([],weeks,'week'),null);
 assert.deepEqual(productRanking(facts,weeks,'sales','SERVICE').map(r=>r.key),['S1','S2']);
 assert.deepEqual(productRanking(facts,weeks,'sales','PRODUCT').map(r=>r.key),[]); // P1 has an unknown week, so it is not ranked
});
test('a selection that cuts a hand-written week counts its recorded days exactly and never prorates money',async()=>{
 const {partialVisitRows,selectHistoricalPeriods}=await import('../web/crm-report-history.mjs');
 const day=(d,u)=>({period_start:'2026-10-26',dimension:'DAY',key:d,label:d,units:u,value_eur:null,cost_eur:null});
 const adm=(d,c,u)=>({period_start:'2026-10-26',dimension:'DAY_ADMISSION',key:d+':'+c,label:c,units:u,value_eur:null,cost_eur:null});
 const days=['2026-10-26','2026-10-27','2026-10-28','2026-10-29','2026-10-30','2026-10-31','2026-11-01'],units=[51,43,38,42,40,20,0];
 const facts=[...days.map((d,i)=>day(d,units[i])),...days.flatMap((d,i)=>[adm(d,'ENTITLEMENT',units[i]-5),adm(d,'SINGLE_ENTRY',3),adm(d,'MULTISPORT',2)].map(f=>units[i]===0?{...f,units:0}:f))];
 const snapshot={weekly:[{week:44,period_start:'2026-10-26',period_end:'2026-11-01',visits:234,recorded_sales:1742.7}],facts};
 const sel=selectHistoricalPeriods(snapshot,'2026-10-01','2026-10-31');
 assert.equal(sel.included.length,0);assert.equal(sel.partial.length,1);
 const {rows,unavailable}=partialVisitRows(snapshot,sel.partial,'2026-10-01','2026-10-31');
 assert.equal(unavailable.length,0);assert.equal(rows.length,1);
 assert.equal(rows[0].visits,51+43+38+42+40+20);assert.equal(rows[0].from,'2026-10-26');assert.equal(rows[0].to,'2026-10-31');
 assert.equal(rows[0].single,18);assert.equal(rows[0].multisport,12);
 assert.equal(rows[0].recorded_sales,undefined,'sales are not prorated');
 const model=weekModel(rows);assert.equal(model[0].partial,true);assert.match(model[0].label,/^W44 · 26\. 10\.–31\. 10\.$/);assert.equal(model[0].sales,null);
 assert.equal(dailySeries(normalizeFacts({facts}),model).length,6,'only days inside the selection');
 assert.equal(dailyMix(normalizeFacts({facts}),model).length,6);
 // a missing day makes the part unavailable instead of a silent undercount
 const gap=partialVisitRows({...snapshot,facts:facts.filter(f=>f.key!=='2026-10-28'||f.dimension!=='DAY')},sel.partial,'2026-10-01','2026-10-31');
 assert.equal(gap.rows.length,0);assert.equal(gap.unavailable.length,1);
});

test('monthChanges compares the last selected month with the previous month and with the first month',()=>{
 const w=(start,visits)=>({period_start:start,visits});
 const all=[w('2026-09-07',100),w('2026-09-14',100),w('2026-09-21',100),w('2026-09-28',100),w('2026-10-05',50),w('2026-10-12',50),w('2026-10-19',50),w('2026-10-26',50),w('2026-11-02',200),w('2026-11-09',200)];
 const result=monthChanges(all.slice(8),'visits',all);
 assert.equal(result.rows[0][0],'Zmena mesačná');
 assert.equal(result.rows[1][0],'Zmena kum');
 assert.equal(Math.round(result.weekly*100)/100,33.33);// November 400 vs October 300; week 09-28 has its Thursday in October
 assert.equal(result.previous,'okt');
 assert.equal(result.latest.includes('(2 týž.)'),true);
 assert.equal(Math.round(result.cumulative*100)/100,33.33);// first month September is also 300
 assert.deepEqual(monthChanges([],'visits',all).weekly,null);
});

test('monthChanges with one selected week compares the whole month of that week, not the single week',()=>{
 const w=(start,visits)=>({period_start:start,visits});
 const all=[w('2026-10-05',50),w('2026-10-12',50),w('2026-10-19',50),w('2026-10-26',50),w('2026-11-02',200),w('2026-11-09',200)];
 const result=monthChanges([all[5]],'visits',all);
 assert.equal(Math.round(result.weekly*100)/100,100);// November 400 vs October 200, not 200 vs 200
 assert.equal(result.latest.includes('(2 týž.)'),true);
});

test('every column gets a label: full, short, then vertical; labels are skipped only without room',()=>{
 const weeks=['W50','W51','W52'],months=['november 2026','december 2026'];
 assert.deepEqual(axisLabels(weeks,undefined,80),{shown:weeks,every:1,vertical:false,padB:28});
 const narrow=axisLabels(weeks,undefined,18);assert.equal(narrow.every,1);assert.equal(narrow.vertical,true);
 assert.deepEqual(axisLabels(months,undefined,200).shown,['11/2026','12/2026']);
 assert.ok(axisLabels(weeks,undefined,5).every>1);
 assert.equal(shortAxisLabel('W50'),'W50');assert.equal(shortAxisLabel('01.12'),'01.12');
});

test('a cut week in the table shows only its own days and no change against whole weeks',()=>{
 const whole=weekModel([{week:48,period_start:'2026-11-23',period_end:'2026-11-29',visits:100},{week:49,period_start:'2026-11-30',period_end:'2026-12-06',visits:140}]);
 const cut=weekModel([{week:49,period_start:'2026-11-30',period_end:'2026-12-06',from:'2026-12-01',to:'2026-12-06',partial:true,visits:88}]);
 const [row]=tableModel(cut,[],'week','visits',[],{weeks:whole}).rows;
 assert.equal(row.values.visits,88);assert.match(row.label,/^W49 · 1\. 12\./);assert.equal(row.changePrev,null);assert.equal(row.changeFirst,null);
});

test('daily labels come from the date, whatever label the imported week stored',()=>{
 const facts=[{period_start:'2026-12-21',dimension:'DAY',key:'2026-12-21',label:'Deň 2026-12-21',units:26}],weeks=[{period_start:'2026-12-21'}];
 assert.deepEqual(visitsSeries(weeks,dailySeries(facts,weeks),'day').labels,['21.12']);
});
