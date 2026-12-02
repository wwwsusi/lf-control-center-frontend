import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const html=fs.readFileSync(new URL('../web/crm.html',import.meta.url),'utf8'),js=fs.readFileSync(new URL('../web/crm.mjs',import.meta.url),'utf8'),css=fs.readFileSync(new URL('../web/crm.css',import.meta.url),'utf8');
test('C4: logout and the auto-logout countdown live in one account menu; privacy toggle stays separate',()=>{
 const menu=html.match(/<div id="crm-account-menu"[\s\S]*?<\/div><\/div><\/div>/)[0];
 assert.ok(menu.includes('id="crm-logout"')&&menu.includes('id="crm-idle-timer"'));
 const outside=html.replace(menu,'');
 assert.ok(!outside.includes('id="crm-logout"')&&!outside.includes('id="crm-idle-timer"'),'logout/timer only in the menu');
 assert.match(html,/id="crm-account"[^>]*aria-haspopup="true"[^>]*aria-expanded="false"/);
 assert.match(html,/id="crm-hide"[^>]*class="crm-privacy"[^>]*>Skryť údaje</);
});
test('C4: menu closes on Escape and outside click; timer warning is mirrored on the closed button; "Späť na úvod" only while signed out',()=>{
 assert.ok(js.includes("e.key==='Escape'")&&js.includes('closeAccountMenu'));
 assert.ok(js.includes('accountBtn.dataset.state=idleTimer.dataset.state'));
 assert.ok(js.includes('backLink.hidden=!workspace.hidden'));
 assert.match(css,/\.crm-account-btn\[data-state=danger\]/);
});
test('C9: on a phone small reception tiles are two per row and every tile is fully clickable; no "draft" wording on screen',()=>{
 assert.match(css,/@media\(max-width:600px\)\{\s*\.crm-main \.crm-reception-grid\{grid-template-columns:repeat\(2,minmax\(0,1fr\)\)/);
 assert.ok((js.match(/card\.addEventListener\('click',e=>\{if\(!e\.target\.closest\('button'\)\)/g)||[]).length===2);
 const screen=js.split('\n').filter(l=>/node\('(h3|p|span)',['"]/.test(l)).join('\n');
 assert.ok(!/draft/i.test(screen));
});
