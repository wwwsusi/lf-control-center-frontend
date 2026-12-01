import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';import test from 'node:test';
import {FIELDS,parseField,readValues,summary,delta,bmi,fatBands,bandPosition,VISCERAL_BANDS,visceralBand,PHYSIQUE,PHYSIQUE_TEXT} from '../web/crm-body-model.mjs';
const field=k=>FIELDS.find(f=>f[0]===k);
test('input: comma accepted, typing errors and under-age refused, optional empty is null',()=>{
 assert.deepEqual(parseField(field('weight_kg'),' 68,4 '),{value:'68.4'});
 assert.deepEqual(parseField(field('fat_pct'),''),{value:null});
 for(const [k,v] of [['weight_kg','684'],['weight_kg',''],['weight_kg','68,45'],['age_years','17'],['bmr_kcal','1420,5'],['fat_pct','abc'],['height_cm','1,65']])assert.ok(parseField(field(k),v).error,k+' '+v);
 const {values,errors}=readValues({age_years:'35',height_cm:'165',weight_kg:'68,4'});
 assert.equal(errors.length,0);assert.equal(Object.keys(values).length,21);assert.equal(values.seg_tr_fat_pct,null);
});
test('summary distinguishes first measurement, missing values and a real change',()=>{
 const now={fat_pct:'29.5',muscle_kg:'45.2',visceral:'6'};
 assert.match(summary(now,null),/Prvé meranie/);
 assert.match(summary(now,{fat_pct:null,muscle_kg:'44.3'}),/niektoré hodnoty chýbajú/);
 assert.doesNotMatch(summary(now,{fat_pct:null}),/Prvé meranie/);
 assert.match(summary(now,{fat_pct:'31.6',muscle_kg:'44.3'}),/znížiť telesný tuk.*Celková skladba tela sa zlepšuje/);
 for(const [v,words] of [['6',/v dobrom pásme/],['10',/v strednom pásme/],['14',/vo vysokom pásme/],['31',/v alarmujúcom pásme/]])assert.match(summary({visceral:v},null),words);
});
test('differences, BMI and range position',()=>{
 assert.deepEqual(delta(68.4,70.2,1),{sign:-1,text:'−1,8'});assert.deepEqual(delta(2.5,2.5,1),{sign:0,text:'±0,0'});assert.equal(delta(1,NaN,1),null);
 assert.equal(bmi({weight_kg:'68.4',height_cm:'165'}).toFixed(1),'25.1');
 assert.equal(fatBands(35).group,'20–39');assert.equal(fatBands(40).group,'40–59');assert.equal(fatBands(60).group,'60–79');
 for(const [value,name] of [[1,'dobrý'],[6.5,'dobrý'],[7,'stredný'],[12.5,'stredný'],[13,'vysoký'],[30,'vysoký'],[30.5,'alarmujúci'],[59,'alarmujúci']])assert.equal(visceralBand(value).name,name,String(value));
 assert.deepEqual(VISCERAL_BANDS.map(b=>b.label),['1 – 6','7 – 12','13 – 30','nad 30']);
 assert.equal(bandPosition(VISCERAL_BANDS,59).percent,100);assert.equal(visceralBand(NaN),null);assert.equal(bandPosition(VISCERAL_BANDS,NaN),null);
});
test('body screens keep nothing in the browser and never parse markup',()=>{
 const src=['crm-body.mjs','crm-body-report.mjs','crm-body-model.mjs'].map(f=>readFileSync(new URL('../web/'+f,import.meta.url),'utf8')).join('\n');
 assert(!/innerHTML|outerHTML|insertAdjacentHTML|localStorage|sessionStorage|indexedDB|fonts\.googleapis|cdnjs/.test(src));
 for(const type of ['RECORD_BODY_CONSENT','WITHDRAW_BODY_CONSENT','RECORD_BODY_MEASUREMENT','VOID_BODY_MEASUREMENT'])assert(src.includes("'"+type+"'"),type);
});

test('a new measurement is offered only with an unused one when the server limits measurements',async()=>{
 const {readFile}=await import('node:fs/promises');
 const src=await readFile(new URL('../web/crm-body.mjs',import.meta.url),'utf8');
 assert.match(src,/const credit=data\.measurement_credit,locked=Number\.isInteger\(credit\)&&credit<=0;/);
 assert.match(src,/if\(active&&locked\)nodes\.push\(el\('p','Nové meranie sa sprístupní po kúpe/);
 assert.match(src,/else if\(active\)nodes\.push\(actions\(button\('Nové meranie'/);
});

test('the report shows all nine body types once and marks the measured one',async()=>{
 assert.deepEqual(Object.keys(PHYSIQUE),['1','2','3','4','5','6','7','8','9']);assert.deepEqual(Object.keys(PHYSIQUE_TEXT),Object.keys(PHYSIQUE));
 const src=readFileSync(new URL('../web/crm-body-report.mjs',import.meta.url),'utf8');
 assert.match(src,/\[1,2,3,4,5,6,7,8,9\]\.map\(n=>el\('div',n===rating\?'btc on':'btc'/);
 assert.equal(src.match(/bodyType\(m,previous\)/g).length,2,'defined and used once');
 assert.match(src,/scale\('Viscerálny tuk',Number\.isFinite\(p\('visceral'\)\)\?'\(minule '/,'the earlier visceral value stays visible');
});
