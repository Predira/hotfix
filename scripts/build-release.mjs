import { createHash } from 'node:crypto';
import { readFile, mkdir, writeFile, readdir, lstat } from 'node:fs/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, join, posix, resolve } from 'node:path';
import { execFileSync } from 'node:child_process';

const root=fileURLToPath(new URL('../',import.meta.url));
export const VERSION='2.0.0';
export const SITE='https://predira.github.io/hotfix-releases/';
const source='https://github.com/Predira/hotfix';
const digest=bytes=>createHash('sha256').update(bytes).digest('hex');
const json=data=>JSON.stringify(data,null,2)+'\n';
const read=name=>readFile(join(root,name));
const text=async name=>(await read(name)).toString('utf8').replace(/\r\n/g,'\n');
const validName=name=>/^[\w.-]+(?:\/[\w.-]+)*$/.test(name)&&!name.split('/').some(s=>s.startsWith('.'));
const icons=[
  {src:'./assets/icons/hotfix-192.png',sizes:'192x192',type:'image/png',purpose:'any'},
  {src:'./assets/icons/hotfix-512.png',sizes:'512x512',type:'image/png',purpose:'any'},
  {src:'./assets/icons/hotfix-maskable-512.png',sizes:'512x512',type:'image/png',purpose:'maskable'},
];

export async function makeRelease({version=VERSION,sha,site=SITE,qr}={}) {
  if(!/^\d+\.\d+\.\d+(?:-[a-z0-9.-]+)?$/.test(version))throw new Error('Invalid release number');
  if(sha&&!/^[a-f0-9]{40}$/.test(sha))throw new Error('Invalid source revision');
  if(!/^https:\/\/[a-z0-9.-]+\/(?:[a-z0-9-]+\/)*$/i.test(site))throw new Error('Invalid Pages site');
  const output=new Map(),precache=new Set();
  function add(name,data,offline=true) {
    if(name!=='.nojekyll'&&name!=='.gitattributes'&&!validName(name))throw new Error('Invalid output '+name);
    output.set(name,Buffer.from(data));
    if(offline)precache.add(name);
  }
  async function include(name,offline=true) {
    const binary=/\.(png|woff2|ogg|m4a|txt)$/.test(name);
    add(name,binary?await read(name):await text(name),offline);
  }
  // Follow only modules actually used by this standalone game. Never export
  // a complete checkout, test data, drafts, .git, or local development tools.
  async function includeModule(name) {
    if(output.has(name))return;
    if(!/^src\/[a-z0-9/-]+\.js$/i.test(name)||!validName(name))throw new Error('Invalid module '+name);
    const code=await text(name);
    add(name,code);
    for(const entry of code.matchAll(/^\s*(?:import|export)\s+(?:[^;'"]*?\s+from\s*)?['"]([^'"]+)['"]/gm)) {
      if(!entry[1].startsWith('.'))throw new Error('Nonlocal import '+entry[1]);
      await includeModule(posix.join(posix.dirname(name),entry[1]));
    }
  }
  await includeModule('src/boot.js');
  await includeModule('src/main.js');
  for(const name of ['styles.css','prod.css','v2.css','favicon.svg','assets/manifest.json'])await include(name);
  for(const icon of icons)await include(icon.src.slice(2));
  for(const name of ['LICENSE','ASSETS-LICENSE.md','THIRD_PARTY_NOTICES.md','assets/img/provenance.json',
    'assets/icons/rover.svg','assets/audio/provenance.json','assets/fonts/provenance.json'])await include(name,false);
  const fonts=JSON.parse(output.get('assets/fonts/provenance.json'));
  for(const font of fonts.files) {
    if(!font.path.startsWith('assets/fonts/')||!validName(font.path))throw new Error('Invalid font path');
    await include(font.path,font.path.endsWith('.woff2'));
    if(digest(output.get(font.path))!==font.sha256)throw new Error('Modified font '+font.path);
  }
  const assets=JSON.parse(output.get('assets/manifest.json'));
  const art=Object.values(assets.images).map(im=>typeof im==='string'?im:im.src);
  const tracks=[...Object.values(assets.audio.music).flat(),...Object.values(assets.audio.sfx).flat()];
  for(const path of [...art,...tracks]){
    if(!validName(path)||! /^(?:img|audio)\/.*\.(?:png|ogg|m4a)$/.test(path))throw new Error('Invalid asset '+path);
    await include('assets/'+path);
  }
  for(const image of JSON.parse(output.get('assets/img/provenance.json')).images){
    if(!output.has(image.path)||digest(output.get(image.path))!==image.sha256)throw new Error('Artwork mismatch '+image.path);
  }
  for(const item of JSON.parse(output.get('assets/audio/provenance.json')).entries) {
    if(!validName(item.conversionAudit)||!item.conversionAudit.endsWith('.audit.json'))throw new Error('Invalid audit');
    await include('assets/audio/'+item.conversionAudit,false);
  }
  const manifest={
    id:'./',name:'Hotfix',short_name:'Hotfix',description:'Guide ton robot dans l’entrepôt avec un seul patch par cycle.',
    lang:'fr',start_url:'./',scope:'./',display:'standalone',background_color:'#f5f4ef',theme_color:'#f5f4ef',
    orientation:'any',categories:['games','education'],icons,
  };
  add('manifest.webmanifest',json(manifest));
  const html=(await text('index.html')).replace(/^ *<script src="\.\/lob7-rooms\.js" defer><\/script>\n/m,'');
  const worker=await text('scripts/service-worker.js');
  const template=html.replace('  <title>',`  <meta name="hotfix-version" content="${version}">
  <meta name="hotfix-build" content="__BUILD__">
  <link rel="manifest" href="./manifest.webmanifest">
  <link rel="apple-touch-icon" href="${icons[0].src}">
  <title>`);
  if(!template.includes('__BUILD__')||template.includes('lob7-rooms.js'))throw new Error('Check HTML entry point');
  const hashes=()=>Object.fromEntries([...precache].sort().map(key=>[key,digest(output.get(key))]));
  const build=digest(json({version,template,worker,assets:hashes()})).slice(0,20);
  add('index.html',template.replace('__BUILD__',build));
  add('sw.js',`const BUILD=${JSON.stringify(build)};\nconst FILES=${JSON.stringify(hashes())};\n${worker}`,false);
  add('release.json',json({name:'Hotfix',version,build,source:sha?source+'/tree/'+sha:null,site,files:hashes()}),false);
  add('.nojekyll','',false);
  add('.gitattributes','* -text\n*.png binary\n*.ogg binary\n*.m4a binary\n*.woff2 binary\n',false);
  if(qr)add('hotfix-android.png',qr,false);
  add('README.md',`# Hotfix ${version}

**[Jouer ou installer Hotfix](${site})** · [Versions publiques](https://github.com/Predira/hotfix-releases/releases)

Un petit robot, six instructions et un seul changement par cycle. Résous les douze missions de l’Entrepôt 07 ou lance un défi du jour, un Sprint, un ticket libre ou une course contre des robots. Disponible en français et en anglais.
${qr?'\n[![Scanner pour ouvrir Hotfix sur Android](hotfix-android.png)]('+site+')\n':''}
## Installer sur une tablette Android

1. Ouvre le jeu dans Chrome et touche **Installer**. Tu peux aussi passer par le menu ⋮ et choisir l’installation ou l’ajout à l’écran d’accueil.
2. Attends **Prêt hors ligne** avant de couper Internet. L’icône du robot ouvre le jeu en plein écran d’application.
3. Rouvre le jeu avec une connexion pour recevoir les nouvelles versions. Elles s’appliquent automatiquement à l’accueil, sans interrompre une mission. Le même lien reste valable.

Ta progression reste sur cet appareil dans ce profil de navigateur. Pour changer d’appareil ou reprendre une partie d’une autre édition, utilise **Exporter la sauvegarde**, puis **Importer une sauvegarde** sur l’autre appareil. Les parties Prod en direct ne sont pas sauvegardées.

## Play in English

Open [Hotfix](${site}) in Android Chrome, choose **Install** and wait for **Ready offline**. Use the language control in the top bar to switch languages. Reopen online to get new versions. Updates apply at the home screen.

## Publication

Cette édition statique est construite depuis [les sources de Hotfix](${sha?source+'/tree/'+sha:source}). Le fichier [release.json](release.json) identifie les fichiers du jeu et leurs empreintes. Le dossier de développement, les tests et les outils de publication restent dans le dépôt source.

[Licence du code](LICENSE) · [Illustration et sons](ASSETS-LICENSE.md) · [Polices et crédits](THIRD_PARTY_NOTICES.md)
`,false);
  return {version,build,output};
}

export async function exportRelease(destination,options) {
  // A separate release repository may contain Git metadata. Refuse to
  // overwrite unrelated files or to follow links outside the target.
  const path=resolve(destination);
  if(path===resolve(root))throw new Error('Use a separate release directory');
  const {version,build,output}=await makeRelease(options);
  await mkdir(path,{recursive:true});
  if((await lstat(path)).isSymbolicLink())throw new Error('Release folder is a link');
  const entries=await readdir(path);
  const existing=entries.includes('release.json')&&JSON.parse(await readFile(join(path,'release.json'),'utf8'));
  if(entries.some(entry=>entry!=='.git')&&existing?.name!=='Hotfix')throw new Error('Expected an empty folder or a Hotfix release');
  async function audit(dir=''){
    for(const entry of await readdir(join(path,dir),{withFileTypes:true})){
      if(!dir&&entry.name==='.git')continue;
      const name=posix.join(dir,entry.name);
      if(entry.isSymbolicLink())throw new Error('Refusing linked destination '+name);
      if(entry.isDirectory())await audit(name);
      else if(!output.has(name))throw new Error('Review obsolete or unknown file before publishing: '+name);
    }
  }
  await audit();
  for(const [name,data] of output) {
    await mkdir(dirname(join(path,name)),{recursive:true});
    await writeFile(join(path,name),data);
  }
  return {version,build,files:output.size,bytes:[...output.values()].reduce((n,b)=>n+b.length,0)};
}

if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url) {
  const [destination,version=VERSION,site=SITE,qrPath]=process.argv.slice(2);
  if(!destination)throw new Error('node scripts/build-release.mjs <empty-directory> [version] [site] [qr.png]');
  const sha=execFileSync('git',['rev-parse','HEAD'],{cwd:root,encoding:'utf8'}).trim();
  const dirty=execFileSync('git',['status','--porcelain'],{cwd:root,encoding:'utf8'}).trim();
  const qr=qrPath?await readFile(qrPath):site===SITE?await read('docs/hotfix-android.png'):null;
  console.log(await exportRelease(destination,{version,site,sha:dirty?null:sha,qr}));
  if(dirty)console.warn('Uncommitted source. This test build has no source revision.');
}
