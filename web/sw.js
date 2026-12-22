// Service worker of the CRM app shell. It stores ONLY static files (styles, scripts, fonts, icons).
// It never touches /api/*, HTML pages, POST requests or other origins, so no client data can ever land on the phone.
const CACHE='lf-crm-shell-v1';
const OFFLINE='/offline.html';
const STATIC=/\.(?:css|mjs|woff2?|png|webmanifest)$/;
self.addEventListener('install',event=>{event.waitUntil(caches.open(CACHE).then(cache=>cache.add(OFFLINE)).then(()=>self.skipWaiting()));});
self.addEventListener('activate',event=>{event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(key=>key!==CACHE).map(key=>caches.delete(key)))).then(()=>self.clients.claim()));});
self.addEventListener('fetch',event=>{
 const request=event.request,url=new URL(request.url);
 if(request.method!=='GET'||url.origin!==self.location.origin||url.pathname.startsWith('/api/'))return;
 if(request.mode==='navigate'){event.respondWith(fetch(request).catch(()=>caches.match(OFFLINE)));return;}
 if(!STATIC.test(url.pathname)||url.search&&/token|session|code/i.test(url.search))return;
 event.respondWith(fetch(request).then(response=>{if(response.ok&&response.type==='basic'){const copy=response.clone();caches.open(CACHE).then(cache=>cache.put(request,copy));}return response;}).catch(()=>caches.match(request).then(hit=>hit||Response.error())));
});
