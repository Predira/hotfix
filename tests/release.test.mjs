import assert from 'node:assert/strict';
import { createHash, webcrypto } from 'node:crypto';
import { runInNewContext } from 'node:vm';
import { readFile } from 'node:fs/promises';
import { makeRelease } from '../scripts/build-release.mjs';

const scope='https://example.test/games/hotfix/';
const absolute=path=>new URL(path,scope).href;

function browser() {
  const pools=new Map();
  const caches={
    async keys(){return [...pools.keys()];},
    async delete(key){return pools.delete(key);},
    async open(name){
      if(!pools.has(name))pools.set(name,new Map());
      const cache=pools.get(name);
      return {
        async put(url,item){cache.set(url,item);},
        async match(url){return cache.get(url)?.clone();},
      };
    },
  };
  function serve({output},broken=false) {
    const listeners={},log=[];
    const self={
      registration:{scope},clients:{async claim(){log.push('claimed');}},
      async skipWaiting(){log.push('skipped');},
      addEventListener(name,fn){listeners[name]=fn;},
    };
    const fetch=async(url,options)=>{
      assert.equal(options.cache,'no-store');
      assert(url.startsWith(scope));
      const key=url.slice(scope.length).split('?')[0];log.push(key);
      if(!output.has(key))throw new Error('Unknown file '+key);
      const data=broken&&key==='index.html'?Buffer.from('bad'):output.get(key);
      const headers={'Content-Type':key.endsWith('.ogg')?'audio/ogg':'text/plain','Content-Encoding':'gzip'};
      return new Response(data,{headers});
    };
    runInNewContext(output.get('sw.js').toString(),{caches,self,fetch,URL,Response,Headers,crypto:webcrypto});
    function life(event) {
      let result;
      listeners[event]({waitUntil(task){result=task;}});
      return result;
    }
    function get(url,range='',method='GET'){
      let result;
      const request=new Request(url,{method,headers:range?{range}:{}});
      listeners.fetch({request,respondWith(value){result=value;}});
      return result;
    }
    const replies=[];
    const ask=()=>listeners.message({data:{type:'HOTFIX_BUILD'},source:{postMessage(msg){replies.push(msg.build);}}});
    return {get,life,log,replies,ask};
  }
  return {caches,serve};
}

export default async function run(){
  const initial=await makeRelease({version:'2.0.0-rc.1'});
  const next=await makeRelease({version:'2.0.0'});
  const again=await makeRelease({version:'2.0.0',sha:'a'.repeat(40)});
  assert.equal(again.build,next.build,'source metadata alone does not force an update');
  assert.notEqual(initial.build,next.build);
  assert.deepEqual(next.output.get('sw.js'),again.output.get('sw.js'));
  const manifest=JSON.parse(next.output.get('manifest.webmanifest'));
  assert.equal(manifest.id,'./');assert.equal(manifest.start_url,'./');assert.equal(manifest.scope,'./');
  assert.equal(manifest.display,'standalone');
  assert.equal(manifest.icons.filter(i=>i.purpose==='maskable').length,1);
  for(const icon of manifest.icons) {
    const bytes=next.output.get(icon.src.slice(2));
    assert.equal(bytes.subarray(1,4).toString(),'PNG');
    assert.equal(bytes.readUInt32BE(16)+'x'+bytes.readUInt32BE(20),icon.sizes);
  }
  const meta=JSON.parse(next.output.get('release.json'));
  const qr=await readFile(new URL('../docs/hotfix-android.png',import.meta.url));
  const withQr=await makeRelease({version:'2.0.0',qr});
  assert.deepEqual(withQr.output.get('hotfix-android.png'),qr);
  assert(withQr.output.get('README.md').toString().includes('](hotfix-android.png)'));
  assert.equal(withQr.build,next.build,'an installation guide change does not interrupt a game');
  assert(!('hotfix-android.png' in JSON.parse(withQr.output.get('release.json')).files));
  for(const [name,data] of next.output) {
    assert(!/(^|\/)(?:\.qa|\.git\/|\.github|scripts\/|tests\/|SPEC-|node_modules)|^lob7-rooms\.js$/.test(name),name);
    if(/\.(?:html|css|js|webmanifest|woff2|m4a|ogg|png)$/.test(name)&&name!=='sw.js')
      assert.equal(createHash('sha256').update(data).digest('hex'),meta.files[name],name);
    if(name.startsWith('src/')){
      for(const match of data.toString().matchAll(/(?:import|export)[^;]*?\bfrom\s*['"]([^'"]+)['"]/g)){
        const key=new URL(match[1],absolute(name)).href.slice(scope.length);
        assert(meta.files[key],name+' missing '+key);
      }
    }
  }
  const image=JSON.parse(next.output.get('assets/img/provenance.json')).images[0];
  assert.equal(meta.files[image.path],image.sha256);
  const {caches,serve}=browser();
  const other='hotfix:https://example.test/games/other/:123';
  await caches.open(other);
  const first=serve(initial);
  await first.life('install');await first.life('activate');
  first.ask();
  assert.deepEqual(first.replies,[initial.build]);
  assert.deepEqual(first.log.slice(-2),['skipped','claimed']);
  assert.equal(await (await first.get(scope)).text(),initial.output.get('index.html').toString());
  const failed=serve(next,true);
  await assert.rejects(failed.life('install'),/version mismatch/);
  assert(!failed.log.includes('skipped'));
  assert.equal((await caches.keys()).length,2,'failed update removed only its own staging cache');
  assert((await (await first.get(scope)).text()).includes(initial.build));
  const ok=serve(next);
  await ok.life('install');await ok.life('activate');
  assert.deepEqual(ok.log,['index.html','skipped','claimed'],'unchanged audio and code reused');
  const offline=await ok.get(scope+'?installed=1');
  assert((await offline.text()).includes(next.build));
  assert.equal(offline.headers.get('Content-Encoding'),null);
  assert.equal(ok.get('https://example.test/games/other/'),undefined);
  assert.equal(ok.get('https://unrelated.test/'),undefined);
  assert.equal(ok.get(absolute('api')),undefined);
  assert.equal(ok.get(scope,'','POST'),undefined);
  const name='assets/audio/music/title.ogg',bytes=next.output.get(name);
  for(const [range,start,end] of [['bytes=0-31',0,32],['bytes=37-',37,bytes.length],['bytes=-64',bytes.length-64,bytes.length]]) {
    const result=await ok.get(absolute(name),range);
    assert.equal(result.status,206);
    assert.equal(result.headers.get('Content-Range'),`bytes ${start}-${end-1}/${bytes.length}`);
    assert.deepEqual(Buffer.from(await result.arrayBuffer()),bytes.subarray(start,end));
  }
  assert.equal((await ok.get(absolute(name),'bytes=999999999-')).status,416);
  const newer=serve(await makeRelease({version:'2.0.1'}));
  await newer.life('install');await newer.life('activate');
  const saved=await caches.keys();
  assert(saved.includes(other));assert.equal(saved.length,3);
  assert(!saved.some(name=>name.endsWith(initial.build)));
  console.log(`  release: ${Object.keys(meta.files).length} offline resources, update, rollback protection and audio ranges`);
}
