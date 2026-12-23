import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {rules,withoutBlock,END} from '../scripts/gen-crm-light.mjs';

const css=await fs.readFile(new URL('../web/crm.css',import.meta.url),'utf8');

test('every colour-mix rule in crm.css has a plain-colour fallback for older browsers',()=>{
 const at=css.indexOf('@supports not (color:color-mix(');
 assert.ok(at>css.indexOf(END),'the fallback block stays after the generated light block');
 const fallback=css.slice(at);
 // Rules written by hand: without the generated light block and without the fallback itself (rules() skips @supports).
 const mixed=rules(withoutBlock(css)).filter(r=>r.body.includes('color-mix('));
 assert.ok(mixed.length>0);
 for(const {selector} of mixed){const plain=selector.replace(/^html(\[data-theme=light\])+ /,'');assert.ok(fallback.includes(plain),'no fallback for '+selector);}
});
