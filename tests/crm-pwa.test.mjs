import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {PUBLIC_FILES} from '../scripts/lib/public-build.mjs';
import {canRegister} from '../web/crm-pwa.mjs';

const read=name=>fs.readFileSync(new URL('../web/'+name,import.meta.url),'utf8');
const html=read('crm.html'),manifest=JSON.parse(read('manifest.webmanifest')),sw=read('sw.js');

test('CRM page declares the home-screen app: manifest, iOS meta tags, icon, safe area',()=>{
 for(const needle of ['rel="manifest" href="/manifest.webmanifest"','rel="apple-touch-icon" href="/assets/lf-app-icon-180.png"','apple-mobile-web-app-capable','viewport-fit=cover','name="theme-color"','env(safe-area-inset-bottom)','/crm-pwa.mjs'])assert.ok(html.includes(needle),needle);
});
test('manifest starts the CRM full screen with the official logo icons',()=>{
 assert.equal(manifest.display,'standalone');assert.equal(manifest.start_url,'/crm');assert.equal(manifest.lang,'sk');
 for(const size of ['192x192','512x512'])assert.ok(manifest.icons.some(i=>i.sizes===size&&i.purpose==='any'));
 assert.ok(manifest.icons.some(i=>i.purpose==='maskable'));
 for(const icon of manifest.icons){assert.ok(PUBLIC_FILES.includes(icon.src.slice(1)),icon.src+' is shipped');const png=fs.readFileSync(new URL('../web'+icon.src,import.meta.url));assert.equal(png.readUInt32BE(16),Number(icon.sizes.split('x')[0]));}
});
test('every PWA file is shipped in the public build',()=>{for(const f of ['manifest.webmanifest','sw.js','offline.html','crm-pwa.mjs','assets/lf-app-icon-180.png'])assert.ok(PUBLIC_FILES.includes(f),f);});
test('service worker never stores API answers, pages or foreign requests',async()=>{
 const listeners={},stored=[],cache={add:async()=>{},put:async(req)=>{stored.push(req.url);}};
 const ctx={self:{location:{origin:'https://crm.test'},addEventListener:(n,f)=>{listeners[n]=f;},skipWaiting(){},clients:{claim(){}}},caches:{open:async()=>cache,keys:async()=>[],match:async()=>undefined,delete:async()=>true},URL,Response,fetch:async()=>new Response('x',{status:200}),Promise};
 vm.runInNewContext(sw,ctx);
 const run=async(url,{method='GET',mode='no-cors'}={})=>{let responded=false;listeners.fetch({request:{url,method,mode},respondWith:p=>{responded=true;return p;}});await new Promise(r=>setTimeout(r,5));return responded;};
 assert.equal(await run('https://crm.test/api/crm/read'),false,'API');
 assert.equal(await run('https://crm.test/api/crm/read?x=1',{method:'POST'}),false,'POST');
 assert.equal(await run('https://other.test/crm.css'),false,'foreign origin');
 assert.equal(await run('https://crm.test/crm/profil',{mode:'navigate'}),true,'navigation gets offline fallback only');
 assert.deepEqual(stored,[],'nothing stored for navigation');
 assert.equal(await run('https://crm.test/crm.css'),true);
 assert.deepEqual(stored,[],'response is a synthetic non-basic one in this stub');
});
test('service worker is registered only on https or localhost',()=>{
 assert.equal(canRegister({serviceWorker:{}},{protocol:'https:',hostname:'x.example'}),true);
 assert.equal(canRegister({serviceWorker:{}},{protocol:'http:',hostname:'localhost'}),true);
 assert.equal(canRegister({serviceWorker:{}},{protocol:'http:',hostname:'x.example'}),false);
 assert.equal(canRegister({},{protocol:'https:',hostname:'x.example'}),false);
});
test('idle logout code is untouched by the app shell',()=>{assert.ok(!/crm-session-idle|logout/.test(read('crm-pwa.mjs')+sw));});
test('Viac menu has a reload button because the home-screen app has no browser bar',()=>{assert.match(html,/<div id="crm-more-menu"[\s\S]*?id="crm-reload"[^>]*>Obnoviť stránku</);assert.match(read('crm-pwa.mjs'),/crm-reload[\s\S]*location\.reload/);});
