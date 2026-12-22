// Accessibility QA (axe-core) for the reception CRM shell. Synthetic only: no login, no live data.
// Scans the signed-out CRM screen at 375/768/1440 px in dark and light. Fails on colour contrast
// and on any serious or critical axe finding. Run after `npm run build`: `npm run qa:a11y`.
import {chromium} from '@playwright/test';
import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import {createRequire} from 'node:module';
const axeSource=await fs.readFile(createRequire(import.meta.url).resolve('axe-core/axe.min.js'),'utf8');
const root=path.resolve(import.meta.dirname,'../dist');
const types={'.mjs':'text/javascript','.css':'text/css','.html':'text/html','.json':'application/json','.png':'image/png','.svg':'image/svg+xml','.webmanifest':'application/json'};
const server=http.createServer(async(req,res)=>{try{let p=new URL(req.url,'http://localhost').pathname;if(p==='/crm')p='/crm.html';const file=path.resolve(root,'.'+(p==='/'?'/index.html':p));if(!file.startsWith(root+path.sep))throw Error('path');res.setHeader('Content-Type',types[path.extname(file)]||'application/octet-stream');res.end(await fs.readFile(file));}catch{res.statusCode=404;res.end();}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const base='http://127.0.0.1:'+server.address().port;
const browser=await chromium.launch(process.env.LF_CHROMIUM_PATH?{executablePath:process.env.LF_CHROMIUM_PATH}:{});
const problems=[];
for(const width of [375,768,1440]){
 for(const theme of ['dark','light']){
  const context=await browser.newContext({viewport:{width,height:900},colorScheme:theme});
  const page=await context.newPage();
  await page.route('**/api/**',route=>route.fulfill({status:401,json:{error:'Synthetic signed-out'}}));
  await page.route('**/config.json',route=>route.fulfill({json:{connectionMode:'same-origin',eventServiceUrl:'',scope:'Synthetic a11y QA'}}));
  await page.goto(base+'/crm');await page.waitForLoadState('networkidle');
  await page.addScriptTag({content:axeSource});
  const result=await page.evaluate(()=>axe.run(document,{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21aa']}}));
  for(const v of result.violations){
   if(v.impact==='serious'||v.impact==='critical'||v.id==='color-contrast')problems.push(`${width}px ${theme}: ${v.id} (${v.impact}) ${v.nodes.length}x ${v.nodes[0]?.target?.join(' ')}`);
  }
  console.log(`${width}px ${theme}: ${result.violations.length} findings, ${result.passes.length} rules passed`);
  await context.close();
 }
}
await browser.close();server.close();
if(problems.length){console.error('A11Y FAIL\n'+problems.join('\n'));process.exit(1);}
console.log('A11Y PASS');
