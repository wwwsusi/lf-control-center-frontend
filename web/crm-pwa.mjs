// Registers the service worker of the app shell. Pure progressive enhancement: without it the CRM works as before.
export function canRegister(nav=globalThis.navigator,loc=globalThis.location){return Boolean(nav&&'serviceWorker' in nav&&loc&&(loc.protocol==='https:'||loc.hostname==='localhost'||loc.hostname==='127.0.0.1'));}
if(canRegister())globalThis.addEventListener('load',()=>{navigator.serviceWorker.register('/sw.js',{scope:'/'}).catch(()=>{});});
// The home-screen app has no browser reload button: "Obnoviť stránku" in the Viac menu loads the newest version of the page.
globalThis.document?.getElementById('crm-reload')?.addEventListener('click',()=>globalThis.location.reload());
