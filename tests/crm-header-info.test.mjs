import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {nameDayFor,weatherView,parseForecast,fetchForecast,infoModel,todayIso,addDays} from '../web/crm-header-info.mjs';
import {NAMEDAYS_SK} from '../web/crm-namedays-sk.mjs';
const html=fs.readFileSync(new URL('../web/crm.html',import.meta.url),'utf8');
test('name day calendar covers every day of the year (leap day included) and the four holiday labels',()=>{
 assert.equal(Object.keys(NAMEDAYS_SK).length,366);
 assert.deepEqual(nameDayFor('2026-12-12'),{names:['Otília']});
 assert.deepEqual(nameDayFor('2026-12-13'),{names:['Lucia']});
 assert.deepEqual(nameDayFor('2028-02-29'),{names:['Radomír']});
 for(const d of ['01-01','05-01','11-02','12-25'])assert.ok(nameDayFor('2026-'+d).label,d);
 assert.equal(nameDayFor('2026-12-26').names[0],'Štefan');
});
test('weather codes map to an icon and everyday Slovak text; unknown codes give nothing',()=>{
 assert.equal(weatherView(0).text,'Jasno');assert.equal(weatherView(61).icon,'🌧️');assert.equal(weatherView(95).text,'Búrka');
 assert.equal(weatherView(1234),null);assert.equal(weatherView(null),null);assert.equal(weatherView('x'),null);
});
const body=(codes,max,min)=>({daily:{time:['2026-12-12','2026-12-13'],weather_code:codes,temperature_2m_max:max,temperature_2m_min:min}});
test('forecast parsing rounds and signs temperatures, and rejects anything incomplete instead of guessing',()=>{
 const f=parseForecast(body([3,61],[2.4,-0.6],[-3.2,-4.9]));
 assert.deepEqual(f.map(d=>[d.date,d.min,d.max]),[['2026-12-12','-3°','+2°'],['2026-12-13','-5°','-1°']]);
 assert.equal(parseForecast(body([3,61],[2.4,null],[-3.2,-4.9])),null);
 assert.equal(parseForecast(body([3,999],[1,2],[0,1])),null);
 assert.equal(parseForecast({}),null);assert.equal(parseForecast(null),null);
});
test('the forecast request carries only the town coordinates and no cookies or referrer; a failed request gives null',async()=>{
 let seen;
 const ok=await fetchForecast({fetchImpl:async(url,opt)=>{seen={url,opt};return {ok:true,json:async()=>body([0,1],[1,2],[0,1])};}});
 assert.equal(ok.length,2);
 const u=new URL(seen.url);assert.equal(u.host,'api.open-meteo.com');
 assert.deepEqual([...u.searchParams.keys()].sort(),['daily','forecast_days','latitude','longitude','timezone']);
 assert.equal(seen.opt.credentials,'omit');assert.equal(seen.opt.referrerPolicy,'no-referrer');
 assert.equal(await fetchForecast({fetchImpl:async()=>({ok:false})}),null);
});
test('the info model shows name days without a forecast, and adds weather only for the matching dates',()=>{
 const now=new Date('2026-12-12T10:00:00Z');
 assert.equal(todayIso(now),'2026-12-12');assert.equal(addDays('2026-12-31',1),'2027-01-01');
 const none=infoModel({forecast:null,now});
 assert.deepEqual(none.map(d=>[d.label,d.weather]),[['Dnes',null],['Zajtra',null]]);
 assert.equal(none[1].nameDay.names[0],'Lucia');
 const f=parseForecast(body([3,61],[2,-1],[-3,-5]));
 const m=infoModel({forecast:f,now});
 assert.equal(m[0].weather.icon,'☁️');assert.equal(m[1].weather.text,'Dážď');
 assert.equal(infoModel({forecast:f,now:new Date('2026-12-20T10:00:00Z')})[0].weather,null,'stale forecast is not shown for another day');
});
test('the info strip sits in the header before "Skryť údaje" and has a quiet line under the header for narrow screens',()=>{
 assert.ok(html.indexOf('id="crm-info"')>0&&html.indexOf('id="crm-info"')<html.indexOf('id="crm-hide"'));
 assert.match(html,/<\/header><div id="crm-info-line"/);
});
