const CACHE='brackets-20261214-quick-roster-refresh';
const CORE=['/','/index.html','/app.js?v=20261214-quick-roster-refresh','/portal.js?v=20261214-quick-roster-refresh','/link-identity.mjs','/competition-qr.mjs','/save-merge.js?v=20261214-quick-roster-refresh','/assets/marathon-pdf.js?v=20261214-quick-roster-refresh','/marathon.js?v=20261214-quick-roster-refresh','/portal-config.js','/manifest.webmanifest','/assets/brackets-logo.png?v=20260922','/assets/app-icon.svg'];
self.addEventListener('install',e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(CORE)).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch', event=>{
  const request=event.request, url=new URL(request.url);
  // Only public app files are cached. Account and API responses stay live.
  if(request.method!=='GET'||url.origin!==self.location.origin||request.headers.has('Authorization')||
     !CORE.includes(url.pathname+url.search)) return;
  event.respondWith(fetch(request).then(response=>{
    if(response.ok && !/no-store|private/i.test(response.headers.get('Cache-Control')||'')){
      const copy=response.clone();
      event.waitUntil(caches.open(CACHE).then(cache=>cache.put(request,copy)));
    }
    return response;
  }).catch(async()=> (await caches.open(CACHE)).match(request)));
});
self.addEventListener('push',e=>{const d=e.data?.json()||{};e.waitUntil(self.registration.showNotification(d.title||'Brackets update',{body:d.body||'New results are available.',icon:'/assets/app-icon.svg',data:{url:d.url||'/'}}))});
self.addEventListener('notificationclick',e=>{e.notification.close();e.waitUntil(clients.openWindow(e.notification.data?.url||'/'))});

