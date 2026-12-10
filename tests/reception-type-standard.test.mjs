import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';
const css=fs.readFileSync(new URL('../web/crm.css',import.meta.url),'utf8');
test('reception type standard defines every token and only labels (15px) and level-3 buttons (16px) are below 18px',()=>{
 const tokens=Object.fromEntries([...css.matchAll(/--rc-([a-z]+):([^;}]+)[;}]/g)].map(m=>[m[1],m[2]]));
 for(const name of ['page','box','card','text','meta','label','btnmain','btn','btnminor','nav','price'])assert.ok(tokens[name],'missing token --rc-'+name);
 for(const [name,value] of Object.entries(tokens)){const px=Number(value.match(/(\d+)px\//)?.[1]);const min={label:15,btnminor:16}[name]??18;assert.ok(px>=min,'--rc-'+name+' is '+px+'px, minimum is '+min+'px');}
 assert.match(tokens.page,/Oswald/);assert.match(tokens.text,/Inter/);
});
