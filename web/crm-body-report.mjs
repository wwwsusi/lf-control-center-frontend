// The A4 client report, built only from DOM nodes. Client-entered text is always set as text, never parsed as markup.
import logo from './crm-logo.mjs';
import {SEGMENTS,RECOMMENDATIONS,num,fmt,bmi,delta,summary,fatBands,BMI_BANDS,VISCERAL_BANDS,visceralBand,WATER_BANDS,bandPosition,PHYSIQUE,PHYSIQUE_TEXT} from './crm-body-model.mjs';
export const DISCLAIMER='Hodnoty sú orientačné a nenahrádzajú lekárske vyšetrenie.';
const NS='http://www.w3.org/2000/svg';
const el=(tag,cls,...children)=>{const n=document.createElement(tag);if(cls)n.className=cls;n.append(...children.filter(c=>c!==null&&c!==undefined&&c!==''));return n;};
const svg=(tag,attrs)=>{const n=document.createElementNS(NS,tag);for(const [k,v] of Object.entries(attrs))n.setAttribute(k,String(v));return n;};
const skDay=v=>{const [y,m,d]=String(v).split('-').map(Number);return d+'. '+m+'. '+y;};
const h3=text=>el('h3','',text);
const pill=(tone,text)=>el('span','pill '+tone,text);
function change(current,previous,decimals,unit,good){
 const d=delta(current,previous,decimals);if(!d)return null;
 const tone=d.sign===0||!good?'neu':d.sign===good?'good':'warn';
 return pill(tone,d.text+(unit?' '+unit:''));
}
function donut(m,previous){
 const w=num(m.weight_kg),fat=num(m.fat_pct),R=82,C=2*Math.PI*R,arc=Number.isFinite(fat)?Math.max(0,Math.min(100,fat)):0;
 const ring=svg('svg',{viewBox:'0 0 200 200'});
 ring.append(svg('circle',{cx:100,cy:100,r:R,fill:'none',stroke:'#ece3e6','stroke-width':22}),svg('circle',{cx:100,cy:100,r:R,fill:'none',stroke:'#b0406f','stroke-width':22,'stroke-dasharray':(C*arc/100)+' '+C,transform:'rotate(-90 100 100)'}));
 const center=el('div','c',el('span','','Hmotnosť'),el('b','',fmt(w,1)+' ',el('small','','kg')));
 const d=delta(w,num(previous?.weight_kg),1);
 if(d)center.append(pill('bw',(d.sign<0?'↓ ':d.sign>0?'↑ ':'±')+d.text.slice(1)+' kg'),el('div','cap','oproti minulému meraniu'));
 else if(!previous)center.append(pill('neu','prvé meranie'));
 return el('div','',el('div','donut',ring,center));
}
function scale(title,sub,valueText,bands,value){
 const at=bandPosition(bands,value),columns='repeat('+bands.length+',1fr)';
 const bar=el('div','rgbar'),names=el('div','rgn');bar.style.gridTemplateColumns=names.style.gridTemplateColumns=columns;
 if(at){const mark=el('span','mk');mark.style.left=at.percent+'%';bar.append(mark);}
 for(const [i,b] of bands.entries()){const cell=el('div','',b.label);cell.style.background=b.color;bar.append(cell);names.append(el('span',at?.index===i?'on':'',b.name));}
 return el('div','rg',el('div','rgh',el('b','',title),el('span','',sub),el('em','',valueText)),bar,names);
}
function segmentCard(m,key,name){
 const kg=num(m['seg_'+key+'_muscle_kg']),pc=num(m['seg_'+key+'_fat_pct']),max=key==='tr'?30:key==='la'||key==='ra'?4:14;
 const line=(text,value,limit,cls)=>{const fill=el('i',cls);fill.style.width=(Number.isFinite(value)?Math.min(100,value/limit*100):0)+'%';return el('div','sl',el('span','',text),el('div','bar',fill));};
 return el('div','sc',el('b','',name),line(fmt(kg,1)+' kg',kg,max,'m'),line(fmt(pc,1)+' %',pc,50,'f'));
}
// Own drawing: light shape = body fat, dark shape = muscle.
const SHAPE='M-4 0C-7 1 -6 6 -3.5 10C-3 12 -7 15 -6.5 19L-4 32L-1.2 32L-.4 21L.4 21L1.2 32L4 32L6.5 19C7 15 3 12 3.5 10C6 6 7 1 4 0Z';
function bodyShape(rating){
 const row=Math.floor((rating-1)/3),col=(rating-1)%3,picture=svg('svg',{viewBox:'-15 -9 30 42','aria-hidden':'true'});
 picture.append(svg('circle',{cx:0,cy:-4.5,r:3.4,fill:'#b0406f'}),svg('path',{d:SHAPE,fill:'#f3b8cc',transform:'scale('+[1.9,1.4,1][row]+' 1)'}),svg('path',{d:SHAPE,fill:'#b0406f',transform:'translate(0 1) scale('+[.3,.55,.82][col]+' .94)'}));
 return picture;
}
function bodyType(m,previous){
 const rating=num(m.physique),before=num(previous?.physique),known=Boolean(PHYSIQUE[rating]);
 const cells=[1,2,3,4,5,6,7,8,9].map(n=>el('div',n===rating?'btc on':'btc',bodyShape(n),el('div','',el('i','',String(n)),el('span','',PHYSIQUE[n]))));
 return el('div','bt',h3('Skladba tela'),el('div','btg',el('div','bty',el('span','','viac tuku'),el('span','','menej tuku')),el('div','btm',...cells),el('div',''),el('div','btx',el('span','','← menej svalov'),el('span','','viac svalov →'))),
  known?el('div','btr',el('b','','Tvoj výsledok: '+rating+' · '+PHYSIQUE[rating]),el('div','',PHYSIQUE_TEXT[rating]+(PHYSIQUE[before]&&before!==rating?' Minule: '+before+' · '+PHYSIQUE[before]+'.':''))):el('div','btr',el('div','','Typ postavy pri tomto meraní nebol zapísaný.')));
}
export function buildReport({name,measurement:m,previous=null}){
 const w=num(m.weight_kg),f=num(m.fat_pct),mu=num(m.muscle_kg),wa=num(m.water_pct),b=num(m.bone_kg),v=num(m.visceral),age=num(m.age_years),index=bmi(m),p=k=>num(previous?.[k]);
 const root=el('div','lf-report');
 const brand=el('img','logoimg');brand.src=logo;brand.alt='Lady Fitness';
 root.append(el('div','hd',el('div','tx',el('div','kicker','ANALÝZA TELESNEJ KOMPOZÍCIE'),el('div','ttl','BODY COMPOSITION REPORT')),brand,el('div','tag','…krok po kroku bližšie k žene, ktorou chceš byť…')));
 const info=(label,value)=>el('div','',el('small','',label),el('b','',value));
 root.append(el('div','info',info('Klientka',name),info('Dátum merania',skDay(m.measured_on)),info('Výška',fmt(num(m.height_cm),Number.isInteger(num(m.height_cm))?0:1)+' cm'),info('Vek',fmt(age,0)+' rokov')));
 const row=(label,value,mark)=>el('div','crow',el('span','',label),el('b','',value),mark);
 const more=(label,value)=>el('div','mrow',el('span','',label),el('b','',...[].concat(value)));
 const physique=num(m.physique),rating=el('div','mrow tall',el('span','','Physique Rating'),el('b','',Number.isFinite(physique)?physique+'/9':'–'),PHYSIQUE[physique]?el('div','mnote',PHYSIQUE[physique]):null);
 root.append(el('div','main',donut(m,previous),
  el('div','',h3('Zloženie tela'),el('div','comp',row('Telesný tuk',fmt(f,1)+' %',change(f,p('fat_pct'),1,'%',-1)),row('Svalová hmota',fmt(mu,1)+' kg',change(mu,p('muscle_kg'),1,'kg',1)),row('Voda v tele',fmt(wa,1)+' %',change(wa,p('water_pct'),1,'%',1)),row('Kostná hmota',fmt(b,1)+' kg',change(b,p('bone_kg'),1,'kg',0)))),
  el('div','more',h3('Ďalšie hodnoty'),more('BMI',fmt(index,1)),more('Viscerálny tuk',[fmt(v,Number.isInteger(v)?0:1)+' ',Number.isFinite(v)?pill(visceralBand(v).tone,visceralBand(v).name):null].filter(Boolean)),
   more('Bazálny metabolizmus',Number.isFinite(num(m.bmr_kcal))?fmt(num(m.bmr_kcal),0)+' kcal':'–'),more('Metabolický vek',Number.isFinite(num(m.metabolic_age))?fmt(num(m.metabolic_age),0)+' rokov':'–'),rating)));
 const fat=fatBands(age);
 root.append(el('div','ranges',h3('Kde sa nachádzaš'),el('div','rgrid',scale('Telesný tuk','(vek '+fat.group+')',fmt(f,1)+' %',fat.bands,f),scale('BMI','',fmt(index,1),BMI_BANDS,index),
  scale('Viscerálny tuk',Number.isFinite(p('visceral'))?'(minule '+fmt(p('visceral'),Number.isInteger(p('visceral'))?0:1)+')':'',fmt(v,Number.isInteger(v)?0:1),VISCERAL_BANDS,v),scale('Voda v tele','(štandardné pásmo)',fmt(wa,1)+' %',WATER_BANDS,wa))));
 const names=Object.fromEntries(SEGMENTS);
 const dot=(color,text)=>{const i=el('i','');i.style.background=color;return el('span','',i,text);};
 const card=k=>segmentCard(m,k,names[k]);
 root.append(el('div','seg',el('div','',h3('Segmentálna analýza'),el('div','legend',dot('#b0406f','Svalová hmota (kg)'),dot('#f3b8cc','Tuk (%)')),
  el('div','segw',...['la','ra','tr','ll','rl'].map(k=>{const c=card(k);if(k==='tr')c.className='sc wide';return c;}))),bodyType(m,previous)));
 const texts=Object.fromEntries(RECOMMENDATIONS),list=[...(m.recommendation_codes??[]).map(c=>texts[c]).filter(Boolean),...(m.custom_recommendation?[m.custom_recommendation]:[])].slice(0,5);
 root.append(el('div','eval',el('div','evl',h3('Vyhodnotenie'),el('div','sum',el('i','','✓'),el('div','',el('b','','Zhrnutie: '),summary(m,previous)))),
  el('div','evr',h3('Odporúčania trénerky'),...list.map(t=>el('div','rec',el('i','','✓'),el('span','',t))))));
 root.append(el('div','disc',DISCLAIMER));
 return root;
}
