// Client profile "E-maily" switch; synthetic API only, no external requests.
import {chromium,webkit,expect} from '@playwright/test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const module=await readFile(new URL('../web/crm-client-view.mjs',import.meta.url),'utf8');
const browserType=process.env.LF_UX_BROWSER==='webkit'?webkit:chromium;
const browser=await browserType.launch(process.env.LF_BROWSER_EXECUTABLE?{executablePath:process.env.LF_BROWSER_EXECUTABLE}:{});
const scenarios=[
 {name:'on then off',email:'synthetic@example.invalid',consent:{wants_email:false,changed_at:null}},
 {name:'no e-mail on file',email:null,consent:{wants_email:false,changed_at:null}},
 {name:'rule off',email:'synthetic@example.invalid',consent:undefined}
];
try{
 for(const width of [1440,390]){
  for(const sc of scenarios){
   const page=await browser.newPage({viewport:{width,height:900}});const writes=[],errors=[];
   page.on('pageerror',e=>errors.push(e.message));
   await page.route('**/*',async route=>{
    const url=new URL(route.request().url());if(url.origin==='https://api.open-meteo.com'){return route.abort();}assert.equal(url.origin,'https://crm.test');
    if(url.pathname==='/crm-client-view.mjs')return route.fulfill({contentType:'text/javascript',body:module});
    await route.fulfill({contentType:'text/html',body:`<meta name="viewport" content="width=device-width"><main id="root"></main><script type="module">
     import {mountClientProfile} from '/crm-client-view.mjs';
     const customer={id:'80000000-0000-4000-8000-000000000001',revision:'3',status:'ACTIVE',name:'Synthetic client',phone:null,email:${JSON.stringify(sc.email)}};
     const data={customer,entitlements:[],visits:[],purchases:[],${sc.consent?'email_consent:'+JSON.stringify(sc.consent)+',':''}};
     mountClientProfile({root:document.querySelector('#root'),data,onVisit(){},onShop(){},onBack(){},onAuthFailure(){throw Error('Unexpected auth failure')},api:async(path,{body}={})=>{
      if(path==='/api/crm/operations'){await window.recordWrite(body);return {operation:{state:'COMPLETED',target_type:'customer'}};}
      throw Error('Unexpected API route '+path);
     }});
    </script>`});
   });
   await page.exposeFunction('recordWrite',body=>{writes.push(body);});
   await page.goto('https://crm.test/');
   const toggle=page.getByRole('button',{name:/e-maily$/});
   if(sc.name==='rule off'){await expect(page.getByRole('heading',{name:'E-maily'})).toHaveCount(0);assert.equal(writes.length,0);}
   else if(sc.name==='no e-mail on file'){
    await expect(page.getByText('Nie, klientka e-maily nechce.')).toBeVisible();await expect(page.getByText(/Najprv doplň e-mail/)).toBeVisible();await expect(toggle).toBeDisabled();assert.equal(writes.length,0);
   }else{
    await expect(page.getByText('Nie, klientka e-maily nechce.')).toBeVisible();
    await toggle.click();await expect(page.getByText('Áno, klientka chce e-maily.')).toBeVisible();await expect(page.getByRole('button',{name:'Vypnúť e-maily'})).toBeVisible();
    assert.equal(writes.length,1);assert.equal(writes[0].operation_type,'SET_EMAIL_CONSENT');assert.deepEqual(writes[0].payload,{customer_id:'80000000-0000-4000-8000-000000000001',expected_revision:'3',wants_email:true});
    await page.getByRole('button',{name:'Vypnúť e-maily'}).click();await expect(page.getByText('Nie, klientka e-maily nechce.')).toBeVisible();
    assert.equal(writes.length,2);assert.equal(writes[1].payload.wants_email,false);assert.notEqual(writes[0].request_id,writes[1].request_id);
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth),true);
   }
   assert.deepEqual(errors,[]);await page.close();
  }
 }
}finally{await browser.close();}
console.log('crm email consent QA ok');
