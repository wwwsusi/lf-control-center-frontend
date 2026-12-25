import fs from 'node:fs';import path from 'node:path';
export const PUBLIC_FILES=['index.html','crm.html','crm-access.mjs','crm.css','crm.mjs','crm-control-center.css','crm-control-center.mjs','crm-session-idle.mjs','crm-catalogue.mjs','crm-purchase.mjs','crm-single-entry.mjs','crm-toast.mjs','crm-cancel.mjs','crm-sale.mjs','crm-client-view.mjs','crm-client-table.mjs','crm-client-alert.mjs','crm-opening-pass.mjs','crm-scan.mjs','crm-card.mjs','crm-body.mjs','crm-body-model.mjs','crm-body-report.mjs','crm-body.css','crm-packages.mjs','crm-packages-model.mjs','crm-packages.css','crm-stock.mjs','crm-stock-model.mjs','crm-stock.css','crm-logo.mjs','crm-vendor-jsqr.mjs','crm-vendor-qrcode.mjs','crm-owner.mjs','crm-today-strip.mjs','crm-customer.mjs','crm-checkin.mjs','crm-reporting.mjs','crm-report-view.mjs','crm-social.mjs','crm-google-calendar.mjs','crm-report-history.mjs','crm-report-context.mjs','crm-header-info.mjs','crm-namedays-sk.mjs','crm-privacy-summary.mjs','crm-privacy-summary-data.mjs','control-center.html','home.css','assets/lady-fitness-logo.png','assets/lf-app-icon-180.png','assets/lf-app-icon-192.png','assets/lf-app-icon-512.png','assets/lf-app-icon-maskable-512.png','manifest.webmanifest','sw.js','offline.html','crm-pwa.mjs','app.mjs','connection.mjs','drive-picker.mjs','model.mjs','dashboard.mjs','ux-model.mjs','ux.mjs','status-model.mjs','operational.mjs','dashboard-model.mjs','dashboard-demo.mjs','reporting.mjs','live-report.mjs','snapshot.mjs','style.css','README.html','config.json'];
export const FONT_FILES=['Inter.woff','Oswald.woff','OFL.txt'];
export function buildPublic({root,out=path.join(root,'dist'),profile='pages'}){
 if(!['pages','same-origin'].includes(profile))throw Error('Unsupported build profile');
 root=path.resolve(root);out=path.resolve(out);if(root===out||root.startsWith(out+path.sep)||out.startsWith(path.join(root,'web')+path.sep)||out===path.join(root,'web'))throw Error('Unsafe build destination');
 fs.rmSync(out,{recursive:true,force:true});fs.mkdirSync(path.join(out,'data'),{recursive:true});fs.mkdirSync(path.join(out,'assets'),{recursive:true});
 for(const f of PUBLIC_FILES)fs.copyFileSync(path.join(root,'web',f),path.join(out,f));
 const landing=path.join(out,'index.html');
 const crmEntry=profile==='same-origin'?'<a class="entry-box entry-crm" href="./crm"><span class="entry-kicker" aria-hidden="true">RECEPCIA A MAJITEĽKA</span><strong>CRM</strong><span class="entry-text">Klientky, predaj, cenník, úlohy a reporting.</span><span class="entry-go" aria-hidden="true">↗</span></a>':'';
 fs.writeFileSync(landing,fs.readFileSync(landing,'utf8').replace('<!-- LF_PRIVATE_CRM_ENTRY -->',crmEntry));
 fs.mkdirSync(path.join(out,'fonts'),{recursive:true});for(const f of FONT_FILES)fs.copyFileSync(path.join(root,'web/fonts',f),path.join(out,'fonts',f));
 if(profile==='same-origin'){
  const sourceConfig=JSON.parse(fs.readFileSync(path.join(root,'web/config.json'),'utf8'));
  const input=sourceConfig.googlePicker&&typeof sourceConfig.googlePicker==='object'?sourceConfig.googlePicker:{};
  const picker=Object.fromEntries(['clientId','apiKey','appId'].map(key=>[key,typeof input[key]==='string'?input[key]: '']));
  fs.writeFileSync(path.join(out,'config.json'),JSON.stringify({connectionMode:'same-origin',eventServiceUrl:'',scope:'Same-origin · prihlásená read-only služba; bez globálneho sledovania Codex.',googlePicker:picker}));
 }
 fs.writeFileSync(path.join(out,'data/graph.json'),JSON.stringify({schema_version:1,nodes:[],edges:[],coverage:{original_imported:false,scope:'Verejný shell bez interných dát.'}}));
 fs.mkdirSync(path.join(out,'crm'),{recursive:true});fs.copyFileSync(path.join(root,'web/crm.html'),path.join(out,'crm/index.html'));
 fs.writeFileSync(path.join(out,'.nojekyll'),'');return out;
}


