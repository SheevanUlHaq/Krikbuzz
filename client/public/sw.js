const cacheName="krikbuzz-shell-v1";
self.addEventListener("install", e => e.waitUntil((async()=>{
 const cache=await caches.open(cacheName);
 const shell=await fetch("/",{cache:"reload"});
 const html=await shell.clone().text();
 const assets=[...html.matchAll(/(?:src|href)="(\/assets\/[^"]+)"/g)].map(m=>m[1]);
 await cache.addAll([...assets,"/manifest.webmanifest","/ball.svg","/stadium.png"]);
 for(const file of assets.filter(path=>path.endsWith(".css"))){
   const css=await (await cache.match(file)).text();
   const fonts=Array.from(css.matchAll(/\/assets\/[\w.-]+-latin(?:-ext)?-[\w.-]+\.woff2/g),m=>m[0]);
   await cache.addAll([...new Set(fonts)]);
 }
 await cache.put("/",shell);
 await self.skipWaiting();
})()));
self.addEventListener("activate",e=>e.waitUntil(self.clients.claim()));
self.addEventListener("fetch", e=>{
 const url=new URL(e.request.url);
 if(e.request.method!=="GET"||url.origin!==location.origin)return;
 if(e.request.mode==="navigate"){
   e.respondWith(fetch(e.request).catch(()=>caches.match("/")));
 }else if(url.pathname.startsWith("/assets/")||["/manifest.webmanifest","/ball.svg","/stadium.png"].includes(url.pathname)){
   e.respondWith((async()=>{
    const cache=await caches.open(cacheName);
    // Public assets are identical even when the browser varies the Origin header.
    const saved=await cache.match(e.request, { ignoreVary: true });
    if(saved)return saved;
    const response=await fetch(e.request);
    if(response.ok)await cache.put(e.request,response.clone());
    return response;
   })());
 }
});
self.addEventListener("notificationclick",e=>{
 e.notification.close();
 e.waitUntil(self.clients.openWindow("/"));
});
self.addEventListener("push",event=>{
 const {body,tag}=event.data.json();
 event.waitUntil(self.registration.showNotification("Wicket!",{body,tag,icon:"/ball.svg"}));
});
