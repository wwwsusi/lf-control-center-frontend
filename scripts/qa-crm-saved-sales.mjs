// Synthetic QA: the saved-sales list shows every status; the "Nedokončené predaje" shortcut shows drafts only.
// Isolated browser, in-page fake API, no network, no real client data.
import {chromium,webkit} from '@playwright/test';import assert from 'node:assert/strict';import {readFile} from 'node:fs/promises';
const root=new URL('../web/',import.meta.url);
const browser=await (process.env.LF_UX_BROWSER==='webkit'?webkit:chromium).launch(process.env.LF_BROWSER_EXECUTABLE?{executablePath:process.env.LF_BROWSER_EXECUTABLE}:{});
const html=`<!doctype html><meta charset="utf-8"><div id="root"></div><script type="module">
import {mountPurchase} from '/crm-purchase.mjs';
const pages={first:{items:[{id:'s1',status:'CONFIRMED',business_date:'2026-11-26',total:'6.00'},{id:'s2',status:'DRAFT',business_date:'2026-12-01',total:'2.50'},{id:'s3',status:'CANCELLED',business_date:'2026-11-30',total:'49.00'}],next:'p2'},p2:{items:[{id:'s4',status:'CONFIRMED',business_date:'2026-11-25',total:'6.00'}],next:null}};
window.calls=[];const api=async(path,{body})=>{window.calls.push(body);if(body.view==='OWN_CHECKOUT')throw Error('stop');if(body.view!=='OWN_CHECKOUTS')throw Error('unexpected view '+body.view);return structuredClone(body.after?pages[body.after]:pages.first);};
window.open=(draftsOnly,source=pages)=>{if(source!==pages)Object.assign(pages,source);const r=document.getElementById('root');r.replaceChildren();window.p?.dispose();window.p=mountPurchase({root:r,api,saved:true,draftsOnly,onAuthFailure(){}});};
</script>`;
try{for(const width of [1280,375]){
 const page=await browser.newPage({viewport:{width,height:900}});const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/*',async r=>{const u=new URL(r.request().url());if(u.origin==='https://api.open-meteo.com'){assert.equal(route.request().method(),'GET');return route.abort();}assert.equal(u.origin,'https://crm.test');if(u.pathname==='/')return r.fulfill({contentType:'text/html',body:html});return r.fulfill({contentType:'text/javascript',body:await readFile(new URL('.'+u.pathname,root),'utf8')});});
 await page.goto('https://crm.test/');await page.waitForFunction(()=>typeof window.open==='function');
 const rows=()=>page.locator('tr.crm-sale-row').allTextContents();
 // All saved sales (opened from the "Nedokončené predaje" chip).
 await page.evaluate(()=>window.open(false));await page.getByRole('heading',{name:'Uložené predaje',exact:true}).waitFor();
 let r=await rows();assert.equal(r.length,3);assert.ok(r[0].includes('Potvrdené')&&r[1].includes('Nedokončené')&&r[2].includes('Stornované'));
 // Table: header + each row is clickable (whole row and its button), opens that sale.
 assert.deepEqual(await page.locator('th').allTextContents(),['Dátum','Klientka','Stav','Suma','']);
 await page.locator('tr.crm-sale-row').nth(2).locator('td').first().click();await page.waitForFunction(()=>window.calls.some(c=>c.view==='OWN_CHECKOUT'&&c.sale_id==='s3'));
 await page.evaluate(()=>window.open(false));await page.getByRole('heading',{name:'Uložené predaje',exact:true}).waitFor();await page.getByRole('button',{name:'Otvoriť uložený predaj'}).first().click();await page.waitForFunction(()=>window.calls.some(c=>c.view==='OWN_CHECKOUT'&&c.sale_id==='s1'));
 await page.evaluate(()=>window.open(false));await page.getByRole('heading',{name:'Uložené predaje',exact:true}).waitFor();
 // Drafts only (Dnes shortcut "Nedokončené predaje").
 await page.evaluate(()=>window.open(true));await page.getByRole('heading',{name:'Nedokončené predaje',exact:true}).waitFor();
 r=await rows();assert.equal(r.length,1);assert.ok(r[0].includes('Nedokončené')&&r[0].includes('2026-12-01'));
 assert.equal(await page.getByRole('button',{name:'Otvoriť uložený predaj',exact:true}).count(),1);
 // Next page without drafts: clear hint, still pageable.
 await page.getByRole('button',{name:'Ďalšie predaje',exact:true}).click();await page.getByText('Nie sú žiadne nedokončené predaje.').waitFor();assert.equal((await rows()).length,0);
 // No drafts at all: plain message, no empty list of other statuses.
 await page.evaluate(()=>window.open(true,{first:{items:[{id:'a',status:'CONFIRMED',business_date:'2026-11-26',total:'6.00'}],next:null}}));
 await page.getByText('Nie sú žiadne nedokončené predaje.').waitFor();assert.equal((await rows()).length,0);
 assert.deepEqual(errors,[]);await page.close();
}
console.log('PASS saved sales: table lists every status, each row opens its sale; Nedokončené predaje shortcut lists drafts only with its own heading and empty text; desktop/mobile.');
}finally{await browser.close();}
