// Never cache a signed-in response, identity, invitation, API or payment code.
const cacheName="chia-offline-v2";
self.addEventListener("install",event=>event.waitUntil((async()=>{
  const cache=await caches.open(cacheName);
  await cache.addAll(["/offline.html","/offline.js","/offline.css"]);
  await self.skipWaiting();
})()));
self.addEventListener("activate",event=>event.waitUntil(self.clients.claim()));
self.addEventListener("fetch",event=>{
  const url=new URL(event.request.url);
  if(url.origin!==self.location.origin||event.request.method!=="GET")return;
  if(event.request.mode==="navigate"&&url.pathname==="/"){
    event.respondWith(fetch(event.request).catch(async()=> (await caches.open(cacheName)).match("/offline.html")));
  }else if(["/offline.html","/offline.js","/offline.css"].includes(url.pathname)){
    event.respondWith(caches.open(cacheName).then(async cache=>await cache.match(url.pathname)||fetch(event.request)));
  }
});
