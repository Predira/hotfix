/* Hotfix offline edition. BUILD and FILES are inserted by build-release.mjs. */
'use strict';
const SCOPE=self.registration.scope;
const PREFIX=`hotfix:${SCOPE}:`;
const SHELF=PREFIX+BUILD;
const files=new Map(Object.entries(FILES).map(([name,digest])=>[new URL(name,SCOPE).href,digest]));
const home=new URL('index.html',SCOPE).href;

async function verified(url,expected) {
  // A new sw.js can reach a CDN edge before the other files. Do not mix
  // deployments or replace the last working edition on a partial download.
  const source=new URL(url);
  source.searchParams.set('hotfix',expected.slice(0,16));
  const result=await fetch(source.href,{cache:'no-store',credentials:'omit',redirect:'error'});
  if(result.status!==200)throw new Error('Hotfix download failed: '+url);
  const bytes=await result.arrayBuffer();
  const sha=await crypto.subtle.digest('SHA-256',bytes);
  const hex=Array.from(new Uint8Array(sha),n=>n.toString(16).padStart(2,'0')).join('');
  if(expected!==hex)throw new Error('Hotfix version mismatch: '+url);
  // Rebuild a canonical response. Browser fetch decodes HTTP compression,
  // so its transport headers and original query URL must not be replayed.
  const headers=new Headers(result.headers);
  for(const name of ['content-encoding','content-length','transfer-encoding','vary'])headers.delete(name);
  headers.set('Content-Length',String(bytes.byteLength));
  headers.set('X-Hotfix-Digest',expected);
  return new Response(bytes,{headers});
}

async function prepare() {
  const cache=await caches.open(SHELF);
  const previous=(await caches.keys()).filter(key=>key.startsWith(PREFIX)&&key!==SHELF).at(-1);
  const old=previous&&await caches.open(previous);
  const queue=files.entries();
  let failed;
  async function fill() {
    for(const [url,digest] of queue) {
      if(failed)return;
      try {
        const existing=old&&await old.match(url);
        const same=existing?.headers.get('X-Hotfix-Digest')===digest;
        await cache.put(url,same?existing:await verified(url,digest));
      } catch(error) { failed=error;return; }
    }
  }
  await Promise.all(Array.from({length:5},()=>fill()));
  if(failed) {
    await caches.delete(SHELF);
    throw failed;
  }
  await self.skipWaiting();
}
self.addEventListener('install',event=>event.waitUntil(prepare()));
self.addEventListener('activate',event=>event.waitUntil((async()=>{
  // Other Predira games on the same origin have their own storage.
  const old=(await caches.keys()).filter(key=>key.startsWith(PREFIX)&&key!==SHELF);
  // Keep the most recent prior edition in case an older tab is still playing.
  await Promise.all(old.slice(0,-1).map(key=>caches.delete(key)));
  await self.clients.claim();
})()));

self.addEventListener('message',event=>{
  if(event.data?.type==='HOTFIX_BUILD')event.source?.postMessage({type:'HOTFIX_BUILD',build:BUILD});
});

// Chrome can ask for audio in chunks, even on a completely offline launch.
async function partial(response,value) {
  const match=/^bytes=(\d*)-(\d*)$/i.exec(value.trim());
  if(!match||(!match[1]&&!match[2]))return response;
  const bytes=await response.arrayBuffer();
  const total=bytes.byteLength;
  const start=match[1]?Number(match[1]):Math.max(0,total-Number(match[2]));
  const last=match[1]&&match[2]?Math.min(total-1,Number(match[2])):total-1;
  if(!Number.isSafeInteger(start)||start<0||start>last||start>=total)
    return new Response(null,{status:416,headers:{'Content-Range':`bytes */${total}`}});
  const headers=new Headers(response.headers);
  headers.set('Accept-Ranges','bytes');
  headers.set('Content-Range',`bytes ${start}-${last}/${total}`);
  headers.set('Content-Length',String(last-start+1));
  return new Response(bytes.slice(start,last+1),{status:206,headers});
}

self.addEventListener('fetch',event=>{
  const request=event.request;
  if(request.method!=='GET')return;
  const url=new URL(request.url);
  url.hash='';url.search='';
  const key=url.href===SCOPE?home:url.href;
  if(!files.has(key))return;
  event.respondWith((async()=>{
    const cache=await caches.open(SHELF);
    let response=await cache.match(key);
    if(!response) {
      response=await verified(key,files.get(key));
      await cache.put(key,response.clone());
    }
    const range=request.headers.get('Range');
    if(range&&/\.(?:ogg|m4a)$/.test(key))return partial(response,range);
    return response;
  })());
});
