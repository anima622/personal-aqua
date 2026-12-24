// Change the release when changing any file in the offline set.
const root = self.registration.scope;
const prefix = 'pace-note:' + root + ':';
const cacheName = prefix + 'gauge-10';
const assets = ['index.html','pool.svg','deck.css?v=gauge-10','manifest.webmanifest','styles.css?v=gauge-10',
 'icons/pace-180.png','icons/pace-192.png','icons/pace-512.png',
 'app.mjs?v=gauge-10','training.mjs?v=gauge-10','pwa.mjs','core.mjs?v=movense-1',
 'training-core.mjs?v=gauge-10','handoff.mjs','models.json'].map(path=>new URL(path,root).href);
self.addEventListener('install',event=>{
 event.waitUntil(caches.open(cacheName).then(cache=>cache.addAll(assets.map(url=>new Request(url,{cache:'reload'})))).then(()=>self.skipWaiting()));
});
self.addEventListener('activate',event=>{
 event.waitUntil((async()=>{
  for(const key of await caches.keys())if(key.startsWith(prefix)&&key!==cacheName)await caches.delete(key);
  await self.clients.claim();
 })());
});
self.addEventListener('message',event=>{
 if(event.data!=='offline-check'||!event.ports[0])return;
 event.waitUntil((async()=>{
  const cache=await caches.open(cacheName);
  const files=new Set((await cache.keys()).map(req=>req.url));
  event.ports[0].postMessage(assets.every(url=>files.has(url)));
 })());
});
self.addEventListener('fetch',event=>{
 const req=event.request;
 if(req.method!=='GET')return;
 const url=new URL(req.url);
 if(req.mode==='navigate'){url.search='';url.hash='';}
 const key=url.href===root?assets[0]:url.href;
 if(!assets.includes(key))return;
 event.respondWith((async()=>{
  const cache=await caches.open(cacheName);
  const hit=await cache.match(key);
  if(hit)return hit;
  const res=await fetch(key);
  if(res.ok)await cache.put(key,res.clone());
  return res;
 })());
});
