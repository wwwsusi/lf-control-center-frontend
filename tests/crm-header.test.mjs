import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const html=fs.readFileSync(new URL('../web/crm.html',import.meta.url),'utf8'),js=fs.readFileSync(new URL('../web/crm.mjs',import.meta.url),'utf8'),css=fs.readFileSync(new URL('../web/crm.css',import.meta.url),'utf8');
test('logout and the auto-logout countdown are always visible in the header, not in a menu; the "Späť" button stays separate',()=>{
 const panel=html.match(/<div id="crm-account-panel"[\s\S]*?<\/div>/)[0];
 assert.ok(panel.includes('id="crm-logout"')&&panel.includes('id="crm-idle-timer"'));
 assert.ok(!/<div id="crm-account-panel"[^>]*hidden/.test(html),'not hidden behind a toggle');
 assert.ok(!html.includes('crm-account-menu'));
 const menu=html.match(/<div id="crm-more-menu"[\s\S]*?<\/div>/)[0];
 assert.ok(!menu.includes('crm-logout')&&!menu.includes('crm-idle-timer')&&!menu.includes('crm-step-back'),'logout, countdown and back stay outside the Viac menu');
 assert.ok(menu.includes('id="crm-theme"')&&menu.includes('id="crm-refresh"')&&menu.includes('id="crm-back"'));
 assert.match(html,/id="crm-step-back"[^>]*class="crm-step-back"[^>]*>Späť</);
 assert.ok(!html.includes('Skryť údaje')&&!html.includes('crm-hide')&&!js.includes('crm-hide'),'the old hide button is gone');
});
test('the countdown warning colours the box; "Späť na úvod" only while signed out',()=>{
 assert.ok(!js.includes('closeAccountMenu')&&!js.includes('accountBtn'));
 assert.ok(js.includes('backLink.hidden=!workspace.hidden'));
 assert.match(css,/\.crm-account-panel:has\(\.crm-idle-timer\[data-state=danger\]\)/);
});
test('C9: on a phone small reception tiles are two per row and every tile is fully clickable; no "draft" wording on screen',()=>{
 assert.match(css,/@media\(max-width:600px\)\{\s*\.crm-main \.crm-reception-grid\{grid-template-columns:repeat\(2,minmax\(0,1fr\)\)/);
 assert.ok((js.match(/card\.addEventListener\('click',e=>\{if\(!e\.target\.closest\('button'\)\)/g)||[]).length===2);
 const screen=js.split('\n').filter(l=>/node\('(h3|p|span)',['"]/.test(l)).join('\n');
 assert.ok(!/draft/i.test(screen));
});
test('the logo leads to the CRM start, not to the public page',()=>{
 assert.match(html,/<a class="brand" href="\/crm"/);
 assert.ok(js.includes("querySelector('.home-header .brand')")&&js.includes("show('reception')"));
});
