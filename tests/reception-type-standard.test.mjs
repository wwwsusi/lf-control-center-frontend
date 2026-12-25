import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';
const css=fs.readFileSync(new URL('../web/crm.css',import.meta.url),'utf8');
test('reception type standard defines every token and only labels (15px) and level-3 buttons (16px) are below 18px',()=>{
 const tokens=Object.fromEntries([...css.matchAll(/--rc-([a-z]+):([^;}]+)[;}]/g)].map(m=>[m[1],m[2]]));
 for(const name of ['page','box','card','text','meta','label','btn','btnminor','nav','price'])assert.ok(tokens[name],'missing token --rc-'+name);
 for(const [name,value] of Object.entries(tokens)){const px=Number(value.match(/(\d+)px\//)?.[1]);const min={label:15,btnminor:16}[name]??18;assert.ok(px>=min,'--rc-'+name+' is '+px+'px, minimum is '+min+'px');}
 assert.match(tokens.page,/Oswald/);assert.match(tokens.text,/Inter/);
});
test('buttons have one size on every screen: the main action differs by colour, not by size or shape',()=>{
 const all=css+fs.readFileSync(new URL('../web/crm-stock.css',import.meta.url),'utf8');
 assert.doesNotMatch(all,/--rc-btnmain/);assert.doesNotMatch(all,/min-height:(5[89]|6[0-9]|7[0-9]|8[0-9])px[^}]*font:var\(--rc-btn/);
 assert.match(css,/\.crm-main button\{font:var\(--rc-btn\);/);
 for(const name of ['.crm-main .crm-profile-arrive .crm-profile-go','.crm-main .crm-stock button.crm-stock-main','.crm-main .crm-big .crm-cart-go'])
  for(const [,body] of all.matchAll(new RegExp(name.replace(/[.]/g,'\\.')+'[^{,]*\\{([^}]*)\\}','g')))assert.doesNotMatch(body,/min-height|font|border-radius/,name);
});
