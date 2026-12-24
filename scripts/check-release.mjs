import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import { makeRelease, SITE } from './build-release.mjs';

// Compare the Git blobs that will be served, independently of working-tree
// filters or platform line endings. Online checks use the public Pages URL.
const [directory,mode]=process.argv.slice(2);
if(!directory||mode&&mode!=='--online')throw new Error('node scripts/check-release.mjs <release-repository> [--online]');
const root=fileURLToPath(new URL('../',import.meta.url));
const git=(cwd,...args)=>execFileSync('git',args,{cwd,maxBuffer:16*1024*1024});
const path=resolve(directory);
const release=git(path,'rev-parse','HEAD').toString().trim();
const meta=JSON.parse(git(path,'show','HEAD:release.json'));
const revision=meta.source?.match(/^https:\/\/github\.com\/Predira\/hotfix\/tree\/([0-9a-f]{40})$/)?.[1];
if(!revision||meta.site!==SITE)throw new Error('Wrong source commit or site');
// The verifier can be improved after publication. Check ancestry, then
// require a rebuild to reproduce every single byte of the public tree.
git(root,'merge-base','--is-ancestor',revision,'HEAD');
if(git(root,'status','--porcelain').length||git(path,'status','--porcelain').length)throw new Error('Commit or review pending changes first');
const qr=await readFile(new URL('../docs/hotfix-android.png',import.meta.url));
const {build,output}=await makeRelease({version:meta.version,sha:revision,qr});
const paths=git(path,'ls-tree','-r','--name-only','HEAD').toString().trim().split('\n');
if(paths.length!==output.size||paths.some(p=>!output.has(p)))throw new Error('Unexpected public file list');
for(const [file,expected] of output){
  if(!expected.equals(git(path,'show','HEAD:'+file)))throw new Error('Git file differs: '+file);
}
console.log('Git OK',meta.version,build,release,output.size,'files');
if(mode==='--online'){
  const paths=['','sw.js','release.json','hotfix-android.png',...Object.keys(meta.files)];
  const digest=data=>createHash('sha256').update(data).digest('hex');
  const tasks=paths.values();
  async function check(){
    for(const name of tasks){
      const url=new URL(name, SITE),expected=output.get(name||'index.html');
      if(name&&meta.files[name])url.searchParams.set('hotfix',meta.files[name].slice(0,16));
      const media=/\.(?:ogg|m4a)$/.test(name);
      const response=await fetch(url,{method:media?'HEAD':'GET',redirect:'error',signal:AbortSignal.timeout(30000)});
      if(response.status!==200)throw new Error(url+' HTTP '+response.status);
      const type=response.headers.get('content-type')||'';
      if(name.endsWith('.js')&&!type.includes('javascript'))throw new Error(name+' MIME '+type);
      if(name.endsWith('.webmanifest')&&!type.includes('json'))throw new Error(name+' MIME '+type);
      if(media){
        if(!type.startsWith('audio/')||Number(response.headers.get('content-length'))!==expected.length)throw new Error(name+' audio metadata differs');
      }else if(digest(new Uint8Array(await response.arrayBuffer()))!==digest(expected))throw new Error('Published bytes differ: '+url);
    }
  }
  await Promise.all(Array.from({length:5},check));
  console.log('Pages OK',SITE,paths.length,'requests, GET with SHA-256 for app and HEAD for audio');
}
