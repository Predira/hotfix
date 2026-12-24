import { t } from './i18n.js';
import { icon } from './dom.js';

// A source checkout and an embedded LOB7 game stay independent of the
// installable edition. Only the release exporter stamps the build meta tag.
const build = document.querySelector('meta[name="hotfix-build"]')?.content;
const version = document.querySelector('meta[name="hotfix-version"]')?.content;
export const installable = !!build && window.top === window.self;
let installPrompt, registration, checking=false, refreshPending=false;
let cacheStatus='offlineWorking', isMenu=()=>false, message=()=>{};
let installed=matchMedia('(display-mode: standalone)').matches;
const recorded = () => {
  try {
    const key='hotfix.release';
    const old=localStorage.getItem(key);
    localStorage.setItem(key, build);
    return old && old!==build;
  } catch { return false; }
};

export function installButton() {
  return installable&&!installed?`<button class="install-game" data-action="install">${icon('download',17)}<span>${t('install')}</span></button>`:'';
}
export function cacheLabel() {
  return installable?`<span class="offline-label" role="status" data-cache-status="${cacheStatus}">${t(cacheStatus)}</span>`:'';
}
function status(value) {
  cacheStatus=value;
  for(const item of document.querySelectorAll('[data-cache-status]')){
    item.dataset.cacheStatus=value;
    if(item.textContent!==t(value))item.textContent=t(value);
  }
}
export function releaseLabel() {
  return build?`Hotfix ${version} · ${build.slice(0,7)}`:t('build');
}

export async function installGame(modal) {
  if(!installable || installed)return;
  if(installPrompt) {
    const prompt=installPrompt;
    installPrompt=null;
    try {
      await prompt.prompt();
      await prompt.userChoice;
      return;
    } catch { /* Android can expire a captured prompt. Keep the menu route. */ }
  }
  modal(`<div class="modal-intro"><p class="eyebrow">Hotfix · Android</p>
    <h2>${t('installTitle')}</h2><p>${t('installDesc')}</p><p>${t('installNote')}</p><p>${cacheLabel()}</p></div>`);
}

if (installable) {
  window.addEventListener('beforeinstallprompt',event=>{
    event.preventDefault();
    installPrompt=event;
  });
  window.addEventListener('appinstalled',()=>{
    installed=true;
    installPrompt=null;
    document.querySelectorAll('[data-action="install"]').forEach(button=>button.remove());
    message(t('installed'));
  });
}

let refreshing=false;
export function applyAtMenu() {
  if(!refreshPending || refreshing || !isMenu() || document.visibilityState!=='visible' || document.querySelector('dialog[open]')) return;
  refreshing=true;
  location.reload();
}

export async function startUpdates({canRefresh,notify}) {
  if(!installable)return;
  isMenu=canRefresh;
  message=notify;
  const changed=recorded();
  if(!('serviceWorker' in navigator)){status('offlineMissing');return;}
  const workers=navigator.serviceWorker;
  function verifyController() {
    // First install may claim this page without a new build. Only a
    // different controlling build is allowed to trigger a menu refresh.
    workers.controller?.postMessage({type:'HOTFIX_BUILD'});
  }
  workers.addEventListener('message',({data,source})=>{
    if(data?.type!=='HOTFIX_BUILD'||!data.build||source!==workers.controller)return;
    status('offlineReady');
    if(data.build===build || refreshPending)return;
    refreshPending=true;
    notify(t('updateReady'));
    applyAtMenu();
  });
  workers.addEventListener('controllerchange',verifyController);
  verifyController();
  const check=async()=>{
    if(document.visibilityState!=='visible')return;
    applyAtMenu();
    if(checking || refreshing || !navigator.onLine || !registration)return;
    checking=true;
    try{await registration.update();}catch{ /* Existing cached release remains usable. */ }
    finally{checking=false;}
  };
  try {
    registration=await workers.register('./sw.js',{scope:'./',updateViaCache:'none'});
    const watch=()=>{
      const worker=registration.installing;
      worker?.addEventListener('statechange',()=>{
        if(worker.state==='redundant'&&!registration.active)status('offlineMissing');
        if(worker.state==='activated')verifyController();
      });
    };
    registration.addEventListener('updatefound',watch);
    watch();
    workers.ready.then(()=>{
      if(changed&&!refreshPending)notify(t('updated'));
      status('offlineReady');
      verifyController();
    });
    if(!registration.installing)void check();
    window.addEventListener('online',check);
    window.addEventListener('pageshow',check);
    document.addEventListener('visibilitychange',check);
    window.setInterval(check, 5*60*1000);
  } catch {
    if(workers.controller)verifyController();
    else status('offlineMissing');
  }
}
