import { playTimeline } from './ui/timeline.js';
import { worldFromTicket } from './core/world.js';
import { preview } from './core/trace.js';
import { KEY_TO_OP } from './core/opcodes.js';
import { dailySeed, cachedTicket, dailyTickets, dailyTiers, sprintTiers } from './tickets/daily.js';
import { MISSIONS,campaignIndex,campaignProgress,missionTicket } from './tickets/campaign.js';
import { appendCycle,startSession,elapsedTime,rewindSession,findHint } from './tickets/session.js';
import { starsFor } from './tickets/ticket.js';
import { t,getLanguage,setLanguage } from './ui/i18n.js';
import { icon } from './ui/dom.js';
import { titleHTML,backlogHTML,mapHTML } from './ui/title.js';
import { deskHTML,forecastHTML,programDesk,allowsHelp,erasureNotice } from './ui/desk.js';
import { drawArena,describeArena } from './ui/arena.js';
import { logText } from './ui/log.js';
import { rulesHTML } from './ui/rules.js';
import { postmortemHTML,makePostmortemCard,renderReplay,seriesDialog } from './ui/postmortem.js';
import { readSave,writeSave,validateSave,recordBest,checkpoint } from './ui/storage.js';
import { loadAssets } from './ui/assets.js';
import { createAudio } from './ui/audio.js';
import { createProdUI } from './ui/prod.js';
import { cacheLabel,releaseLabel,installButton,installGame,startUpdates,applyAtMenu } from './ui/pwa.js';
import { settingsHTML,deviceRules,confirmHTML } from './ui/panels.js';

const app=document.querySelector('#app');
const audio=createAudio();
let save=readSave(),screen='title',session=null,tier=1,prodUI=null;
let loadToken=0, hintToken=0, warmingDaily=false, replayIndex=0, replayTimer=null, toastTimer;
let audioRecall={music:0.18,sfx:0.45};
let savedOK=true;
const newEditor=()=>({selected:0,pending:null,hoverPatch:null,inspect:-1,horizon:1,busy:false,activeTick:-1,hint:null,hintBusy:false});
let editor=newEditor();
const muted=()=>!save.settings.music&&!save.settings.sfx;
const dialogOpen=()=>document.querySelector('dialog[open]');
const inPlay=()=>screen==='play'&&!editor.busy;
function syncSettings(){
  setLanguage(save.settings.lang || getLanguage());
  save.settings.lang=getLanguage();
  audio.setVolumes(save.settings.music,save.settings.sfx);
  document.body.classList.toggle('motion-reduced',save.settings.reduceMotion);
}
if(matchMedia('(prefers-reduced-motion: reduce)').matches)save.settings.reduceMotion=true;
syncSettings();
function warmDaily() {
  if(warmingDaily||screen!=='title')return;
  warmingDaily=true;
  dailyTickets(new Date(),{onProgress(){if(screen!=='title')throw new Error('Background triage paused');}})
    .catch(()=>{}).finally(()=>{warmingDaily=false;});
}

function header() {
  const title=screen==='title';
  const stars=save.progress.stars.reduce((a,b)=>a+b,0);
  return `<header class="site-header mast">
    <button class="brand" data-action="home" aria-label="Hotfix · ${t('home')}"><span class="brand-icon">${icon('code',23)}</span><span>hotfix<span class="brand-period">.</span></span></button>
    <div class="build-tag">V2</div>
    <nav>${title?installButton():''}${title?`<span class="star-wallet" title="${t('starsTotal',{count:stars})}">${icon('star',18)} ${stars}</span>`:''}
      <button class="header-link" data-action="rules" aria-label="${t('rules')}">${icon('book',19)}<span>${t('rules')}</span></button>
      <button class="icon-button" data-action="mute" aria-label="${t(muted()?'unmute':'mute')}">${icon(muted()?'muted':'sound',21)}</button>
      <button class="icon-button" data-action="settings" aria-label="${t('settings')}">${icon('settings',21)}</button>
      <button class="language-button" data-action="language" aria-label="${t('language')}">${getLanguage().toUpperCase()}</button>
    </nav></header>`;
}
function footer(){
  return `<footer class="site-footer base">
    <button data-action="about">${t('about')}</button>
    <button data-action="export">${t('export')}</button>
    <button data-action="import" ${editor.busy||screen==='prod'?'disabled':''}>${t('import')}</button>
    ${cacheLabel()}<code>${releaseLabel()}</code></footer>
    <div id="toast" role="status" aria-live="polite"></div><input type="file" id="import-file" accept="application/json,.json" hidden>`;
}

function viewState() {
  if(editor.busy)return {...editor,trace:[],comparison:false};
  const {world}=session;
  const patch=editor.hoverPatch||editor.pending;
  const base=preview(world,'r0',null,editor.horizon);
  const proposed=patch?preview(world,'r0',patch,editor.horizon):null;
  const trace=(proposed||base).trace;
  if(editor.inspect>=trace.length)editor.inspect=trace.length-1;
  return {...editor,base,proposed,trace,comparison:!!patch,wins:(proposed||base).world.status==='success'};
}

function drawGame(state=viewState(),options={}) {
  const canvas=document.querySelector('#game-arena');
  if(!canvas)return;
  const inspected=state.inspect>=0 ? state.trace[state.inspect] : null;
  const world=session.displayWorld||inspected?.world||session.world;
  const routes=state.busy?options:inspected?
    {patchTrace:state.trace.slice(0,state.inspect+1)}:
    {baseTrace:state.base.trace,patchTrace:state.proposed?.trace};
  drawArena(canvas,world,{desk:true,...routes});
  canvas.setAttribute('aria-label',describeArena(world));
}
function refreshEditor(focusSelector) {
  if(!inPlay())return;
  const state=viewState();
  document.querySelector('#program-container').innerHTML=programDesk(session,state);
  document.querySelector('#future').innerHTML=forecastHTML(session,state);
  drawGame(state);
  if(focusSelector)document.querySelector(focusSelector)?.focus({preventScroll:true});
}
function redraw() {
  if(screen==='play') drawGame();
  if(screen==='result') renderReplay(session,replayIndex);
  if(screen==='map') {
    for(const canvas of document.querySelectorAll('[data-mini]')) drawArena(canvas,worldFromTicket(missionTicket(Number(canvas.dataset.mini))),{desk:true,compact:true});
  }
  if(screen==='title'){
    const canvas=document.querySelector('#hero-arena');
    const art=canvas?.nextElementSibling;
    if(!canvas||!art)return;
    const fallback=()=>{art.hidden=true;drawArena(canvas,worldFromTicket(missionTicket(10)),{compact:true,desk:true});};
    art.onerror=fallback;
    if(art.complete&&!art.naturalWidth)fallback();
  }
}
function render() {
  clearReplay();
  app.dataset.screen=screen;
  let content='';
  if(screen==='title') {
    const today=dailySeed();
    content=titleHTML({save,date:today.replace('daily-',''),dailyScore:save.daily?.seed===today&&save.daily.complete?save.daily.results.reduce((s,r)=>s+r.stars,0):null});
    warmDaily();
  } else if(screen==='map')content=mapHTML(save);
  else if(screen==='play')content=deskHTML(session,viewState(),save.settings.speed);
  else if(screen==='prod')content='<div id="prod-container"></div>';
  else if(screen==='result') {
    const done=!allowsHelp(session.run)&&session.run.index===session.run.tiers.length-1;
    content=postmortemHTML(session,{seriesDone:done,progress:campaignProgress(save)});
  } else content=`<main class="loading-page"><div class="triage-spinner">${icon('loop',36)}</div><p class="eyebrow">${t('triage')}</p><h1>${t('titleRuleB')}</h1><p>${t('triageDetail')}</p><div class="triage-line"></div></main>`;
  app.innerHTML=header()+content+footer();
  if(screen==='prod'){
    const container=document.querySelector('#prod-container');
    if(prodUI)prodUI.mount(container);
    else prodUI=createProdUI(container,{onHome:home,onSettings:settings,settings:save.settings,audio,onProgress:prodProgress,
      onClose:()=>modal(confirmHTML('quitRace','quitRaceInfo','end-race','leaveRace'))});
  }
  redraw();
  if(!document.hidden)audio.play(['title','map'].includes(screen)?'title':'gameplay');
  if(screen==='title')applyAtMenu();
  if(!savedOK)toast(t('saveUnavailable'));
}
function persist() {
  save.settings.lang=getLanguage();
  if(session&&(screen==='play'||screen==='result')){
    checkpoint(save,{seed:session.ticket.seed,tier:session.ticket.tier,history:session.history,run:session.run,
      elapsed:elapsedTime(session),phase:screen==='result'?'result':'play',result:session.result,
      selected:editor.selected,pending:editor.pending,assisted:session.assisted});
  }
  savedOK=writeSave(save);
  return savedOK;
}
function top(){window.scrollTo({top:0,behavior:'instant'});}
const freshSeed=kind=>`${kind}-${Date.now().toString(36)}`;
function newRun(kind,seed=null){
  if(kind==='sprint'&&save.sprint)return restoreSession(save.sprint);
  const isDaily=kind==='daily',seedValue=seed||(isDaily?dailySeed():freshSeed(kind));
  const tiers=kind==='sprint'?sprintTiers:isDaily?dailyTiers:[tier];
  const practice=isDaily&&save.daily?.seed===seedValue&&save.daily.complete;
  if(isDaily&&!practice&&save.daily?.seed===seedValue&&save.daily.session)return restoreSession(save.daily.session);
  const run={kind,seed:seedValue,index:0,tiers,results:[],practice};
  if(kind==='backlog' && seed && campaignIndex(seed)>=0)return startMission(campaignIndex(seed));
  const ticketSeed=kind==='backlog'?(seed||(!save.progress.best['1:onboarding']&&tier===1?'onboarding':seedValue)):`${seedValue}:0`;
  return loadTicket(ticketSeed,tiers[0],run);
}

function startMission(index,reset=false) {
  const ticket=missionTicket(index);
  if(!reset&&save.campaign?.seed===ticket.seed)return restoreSession(save.campaign);
  return loadTicket(ticket.seed,ticket.tier,{kind:'campaign',seed:ticket.seed,index:0,tiers:[ticket.tier],results:[],practice:false});
}
function campaign() {
  if(save.campaign)return restoreSession(save.campaign);
  const {next}=campaignProgress(save);
  if(next<0)return showMap();
  return startMission(next);
}

async function loadTicket(seed,priority,run,restore=null){
  const token=++loadToken;
  ++hintToken;
  editor=newEditor();
  replayIndex=0;
  screen='loading';
  if(run.kind!=='campaign') {
    render();
    await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
  }
  try{
    const generationStart=performance.now();
    const ticket=run.kind==='campaign'?missionTicket(campaignIndex(seed)):await cachedTicket(seed,priority);
    if(token!==loadToken)return;
    app.dataset.generationMs=String(Math.round(performance.now()-generationStart));
    app.dataset.ticketSeed=seed;
    app.dataset.generatorVersion=String(ticket.generatorVersion);
    session=startSession(ticket,run,restore);
    editor.selected=restore?.selected??0;
    const patch=restore?.pending;
    if(patch&&session.world.robots[0].program[patch.slot]!==patch.op)editor.pending=patch;
    screen=restore?.phase==='result'?'result':'play';
    if(screen==='play'&&session.world.status!=='playing')return finish(session.world.status==='success');
    persist();render();top();
  }catch(error){
    if(token!==loadToken)return;
    console.error('Ticket generation failed',error);screen='title';render();toast(t('generationError'));
  }
}
function restoreSession(saved){return loadTicket(saved.seed,saved.tier,saved.run,saved);}
function resume(){if(save.session)return restoreSession(save.session);}
function cancelAnalysis() {
  ++hintToken;
  editor.hintBusy=false;
  editor.hint=null;
}
function navigate(destination) {
  if(editor.busy||prodUI?.isBusy())return;
  ++loadToken;
  cancelAnalysis();
  if(screen==='play')persist();
  prodUI?.dispose();prodUI=null;
  screen=destination;render();top();
}
function home(){
  if(prodUI?.getPhase()==='play'){
    if(!prodUI.isBusy())modal(confirmHTML('quitRace','quitRaceInfo','leave-race','leaveRace'));
    return;
  }
  navigate('title');
}
function showMap(){navigate('map');}
function prodProgress(event) {
  if(event.type==='settings')Object.assign(save.settings,event.settings);
  if(event.type==='prod-result'&&!event.closedEarly){
    save.prod.games[event.level]++;
    if(event.won)save.prod.wins[event.level]++;
  }
  persist();
}

async function deploy() {
  if(!inPlay())return;
  cancelAnalysis();
  audio.unlock();audio.play('deploy');
  const patch=editor.pending;
  editor={...newEditor(),selected:editor.selected,busy:true,activeTick:0};
  const result=appendCycle(session,patch);
  persist();
  if(!save.settings.reduceMotion) {
    session.displayWorld=result.trace[0].before;
    render();
    let state,op;
    await playTimeline(result.trace,{
      duration:340,speed:()=>save.settings.speed,
      onStep(frame,index,visible){
        if(!visible)return;
        editor.activeTick=frame.tick;
        session.displayWorld=frame.world;
        op=frame.before.robots[0].program[frame.tick];
        state=viewState();
        for(const event of frame.events)audio.play(event.type);
      },
      paint(frame,progress,changed){
        if(changed){
          document.querySelector('#program-container').innerHTML=programDesk(session,state);
          document.querySelector('#future').innerHTML=forecastHTML(session,state);
        }
        drawGame(state,{from:frame.before,progress,op,events:frame.events});
      },
    });
  }
  session.displayWorld=null;
  editor.busy=false;editor.activeTick=-1;
  session.announcement=t('logCycle',session.log.at(-1));
  if(session.world.status!=='playing')return finish(session.world.status==='success');
  persist();render();
  document.querySelector('[data-action="deploy"]')?.focus({preventScroll:true});
  const notice=erasureNotice(result.trace);
  if(notice)toast(notice);
}

function finish(success){
  if(session.result)return;
  cancelAnalysis();
  const patches=session.history.filter(Boolean).length,stars=starsFor(session.ticket,patches,success,session.assisted);
  session.result={stars,patches,cycles:session.world.cycle,falls:session.world.robots[0].falls,elapsed:elapsedTime(session),seed:session.ticket.seed,tier:session.ticket.tier};
  session.run.results.push(session.result);
  recordBest(save,session.ticket.seed,session.ticket.tier,stars);
  screen='result';replayIndex=0;persist();render();top();
  audio.play(success?'victory':'failure');
}
function next() {
  const {run,ticket,result}=session;
  if(run.kind==='campaign') {
    if(!result.stars)return startMission(ticket.mission,true);
    if(ticket.mission===MISSIONS.length-1)return showMap();
    return startMission(ticket.mission+1);
  }
  if(run.kind!=='backlog' && run.index<run.tiers.length-1){
    const nextRun={...run,index:run.index+1};
    return loadTicket(`${run.seed}:${nextRun.index}`,run.tiers[nextRun.index],nextRun);
  }
  if(run.kind!=='backlog')return home();
  tier=ticket.tier;return newRun('backlog',freshSeed('backlog'));
}
function retry() {
  const {run,ticket}=session;
  if(run.kind==='campaign')return startMission(ticket.mission,true);
  if(run.kind!=='backlog' && run.index<run.tiers.length-1)return;
  const replayRun={kind:'backlog',seed:ticket.seed,index:0,tiers:[ticket.tier],results:[],practice:run.kind==='daily'||run.practice};
  return loadTicket(ticket.seed,ticket.tier,replayRun);
}
function openSeries(kind){
  const daily=kind==='daily', last=daily?save.daily:save.lastSprint;
  const tiers=daily?dailyTiers:sprintTiers;
  if((daily?(!last?.complete||last.seed!==dailySeed()):save.sprint)||last?.results.length!==tiers.length)return newRun(kind);
  const run={kind,tiers,seed:last.seed,results:last.results};
  modal(seriesDialog(kind,last.results),index=>practiceIncident(index,run));
}
function practiceIncident(index,run=session?.run){
  if(!run||allowsHelp(run))return;
  if(run.results.length!==run.tiers.length||!Number.isInteger(index)||!run.results[index])return;
  const seed=`${run.seed}:${index}`;
  const priority=run.tiers[index];
  return loadTicket(seed,priority,{kind:'backlog',seed,index:0,tiers:[priority],results:[],practice:true});
}

function selectSlot(slot,focus=false) {
  if(!inPlay())return;
  editor.selected=slot;editor.hoverPatch=null;editor.inspect=-1;
  refreshEditor(focus?`[data-slot="${slot}"]`:null);
  persist();
}
function chooseOp(op){
  if(!inPlay())return;
  const current=session.world.robots[0].program[editor.selected];
  editor.pending=op===current?null:{slot:editor.selected,op};
  editor.hoverPatch=null;editor.inspect=-1;
  audio.unlock();audio.play('patch');refreshEditor();persist();
}
function rewind(){
  if(!inPlay()||!allowsHelp(session.run))return;
  cancelAnalysis();
  session=rewindSession(session);
  editor=newEditor();
  persist();render();
}
async function requestHint() {
  if(!inPlay()||!allowsHelp(session.run)||editor.hintBusy)return;
  if(!session.assisted) {
    modal(confirmHTML('hintConfirm','hintWarning','reveal','hintYes','hintNo'));
  }else await reveal();
}
async function reveal(){
  if(!inPlay()||!allowsHelp(session.run)||editor.hintBusy)return;
  const token=++hintToken;
  editor.hintBusy=true;refreshEditor();
  try{
    const hint=await findHint(session,()=>{if(token!==hintToken)throw new Error('Analysis cancelled');});
    if(token!==hintToken||!hint)return;
    editor.hint=hint;
    if(hint.key==='hintSlot'||hint.key==='hintSkip')session.assisted=true;
    if(hint.slot!==undefined)editor.selected=hint.slot;
    editor.hoverPatch=null;editor.inspect=-1;
    persist();
  }catch(error){if(token===hintToken)toast(t('generationError'));}
  finally{if(token===hintToken){editor.hintBusy=false;refreshEditor();}}
}

function clearReplay(){
  if(replayTimer)clearInterval(replayTimer);
  replayTimer=null;
}
function seekReplay(index){
  clearReplay();replayIndex=Math.max(0,Math.min(index,session.frames.length));
  renderReplay(session,replayIndex);
}
function playReplay() {
  if(!session.frames.length)return;
  if(replayTimer)return seekReplay(replayIndex);
  if(replayIndex===session.frames.length)replayIndex=0;
  renderReplay(session,replayIndex,true);
  replayTimer=setInterval(()=>{
    replayIndex++;
    if(replayIndex>=session.frames.length)clearReplay();
    renderReplay(session,replayIndex,!!replayTimer);
  },420/save.settings.speed);
}

function modal(content,onPractice){
  dialogOpen()?.close();
  const dialog=document.createElement('dialog');
  dialog.className='info-dialog';
  dialog.innerHTML=`<button class="dialog-close icon-button" aria-label="${t('close')}">${icon('close',24)}</button>${content}`;
  document.body.append(dialog);
  dialog.addEventListener('click',event=>{
    if(event.target===dialog){
      const r=dialog.getBoundingClientRect();
      if(event.clientX<r.left||event.clientX>r.right||event.clientY<r.top||event.clientY>r.bottom)dialog.close();
      return;
    }
    const button=event.target.closest('button');
    if(!button)return;
    if(button.dataset.tier){
      tier=Number(button.dataset.tier);
      dialog.querySelectorAll('[data-tier]').forEach(item=>item.setAttribute('aria-pressed',String(item===button)));
      return;
    }
    if(button.type==='submit'&&button.form)return;
    dialog.close();
    if(button.dataset.practice!==undefined)return onPractice?.(Number(button.dataset.practice));
    if(button.dataset.action)actions[button.dataset.action]?.();
  });
  dialog.addEventListener('submit',event=>{
    if(event.target.id!=='seed-form')return;
    event.preventDefault();
    const seed=new FormData(event.target).get('seed').trim();
    if(!seed){event.target.querySelector('input').focus();return;}
    dialog.close();newRun('backlog',seed);
  });
  dialog.addEventListener('close',()=>{dialog.remove();applyAtMenu();});
  dialog.showModal();
  return dialog;
}
function settings(){
  const dialog=modal(settingsHTML(save.settings));
  dialog.addEventListener('change',({target})=>{
    if(target.id==='setting-motion')save.settings.reduceMotion=target.checked;
    if(target.id==='setting-speed')save.settings.speed=Number(target.value);
    if(target.id==='setting-music')save.settings.music=Number(target.value);
    if(target.id==='setting-sfx')save.settings.sfx=Number(target.value);
    audio.unlock();syncSettings();persist();
    refreshHeader();
    if(inPlay()||prodUI?.getPhase()==='play'){
      const rate=document.querySelector('.rate');
      rate.textContent='×'+save.settings.speed;
      rate.setAttribute('aria-label',t('speed')+' ×'+save.settings.speed);
    }
  });
}
function refreshHeader(){
  document.querySelector('.mast').outerHTML=header();
}
function mute() {
  if(muted())Object.assign(save.settings,audioRecall);
  else{
    const {music,sfx}=save.settings;
    audioRecall={music,sfx};save.settings.music=0;save.settings.sfx=0;
  }
  audio.unlock();syncSettings();persist();refreshHeader();
  document.querySelector('[data-action="mute"]')?.focus({preventScroll:true});
  toast(t(muted()?'soundOff':'soundOn'));
}
function changeSpeed(speed){
  save.settings.speed=speed;persist();
  const button=document.querySelector('.rate');
  if(button){
    button.textContent='×'+speed;
    button.setAttribute('aria-label',t('speed')+' ×'+speed);
  }
}
function toast(message){
  const el=document.querySelector('#toast');if(!el)return;
  el.textContent=message;el.classList.add('visible');
  clearTimeout(toastTimer);
  toastTimer=setTimeout(()=>el.classList.remove('visible'),3200);
}
function download(blob,name){
  const url=URL.createObjectURL(blob),a=document.createElement('a');
  a.href=url;a.download=name;a.click();
  setTimeout(()=>URL.revokeObjectURL(url),2000);
}
async function copy(text) {
  try{await navigator.clipboard.writeText(text);toast(t('copied'));}catch{toast(t('clipboardError'));}
}
function card(copyImage=false){
  const canvas=makePostmortemCard(session);
  canvas.toBlob(async blob=>{
    if(!blob)return;
    if(copyImage){
      try{await navigator.clipboard.write([new ClipboardItem({'image/png':blob})]);toast(t('copied'));}
      catch{toast(t('clipboardError'));}
    }else{download(blob,`hotfix-${session.ticket.id}.png`);toast(t('downloaded'));}
  },'image/png');
}
const actions={
  home, campaign, map:showMap, resume, settings, mute, retry, next, rewind, reveal,
  backlog:()=>modal(backlogHTML(tier,save)),'new-ticket':()=>newRun('backlog'),
  sprint:()=>openSeries('sprint'),daily:()=>openSeries('daily'),prod:()=>navigate('prod'),
  'start-sprint':()=>newRun('sprint'),'start-daily':()=>newRun('daily'),
  'leave-race':()=>navigate('title'),'end-race':()=>prodUI?.closeEarly(),
  about:()=>modal(`<div class="modal-intro"><p class="eyebrow">${releaseLabel()}</p><h2>${t('titleCaption')}</h2><p>${t('aboutText')}</p><p>${t('aboutEdition')}</p><p>${t('aboutPrivacy')}</p></div>`),
  install:()=>installGame(modal),rules:()=>modal(rulesHTML()+deviceRules()),
  language:()=>{setLanguage(getLanguage()==='fr'?'en':'fr');persist();render();},
  deploy:()=>deploy(),hint:requestHint,
  restart:()=>{if(inPlay()&&allowsHelp(session.run))retry();},
  cancel:()=>{if(inPlay()){editor.pending=null;editor.hoverPatch=null;editor.inspect=-1;refreshEditor();persist();}},
  speed:()=>changeSpeed(save.settings.speed===4?1:save.settings.speed*2),
  horizon:()=>{
    if(!inPlay())return;
    editor.horizon=editor.horizon===1?2:1;
    editor.inspect=-1;refreshEditor('[data-action="horizon"]');
  },
  abandon:()=>{if(inPlay())modal(confirmHTML('closeTicket',allowsHelp(session.run)?'closeSingle':'closeSeries','close-ticket','abandon'));},
  'close-ticket':()=>{if(inPlay())finish(false);},'replay-ticket':retry,
  'copy-seed':()=>copy(session.ticket.seed),'copy-log':()=>copy(`${session.ticket.id}\n${t('seed')}: ${session.ticket.seed}\n${logText(session.log)}`),
  'download-card':()=>card(),'copy-card':()=>card(true),
  'prev-tick':()=>seekReplay(replayIndex-1),'next-tick':()=>seekReplay(replayIndex+1),'play-replay':playReplay,
  export:()=>{persist();download(new Blob([JSON.stringify(save,null,2)],{type:'application/json'}),'hotfix-save.json');},
  import:()=>document.querySelector('#import-file').click(),
};

app.addEventListener('click',event=>{
  const button=event.target.closest('button');
  if(!button||button.disabled)return;
  if(editor.busy&&!['speed','mute'].includes(button.dataset.action))return;
  if(button.dataset.action){actions[button.dataset.action]?.();return;}
  if(button.dataset.practice!==undefined)return practiceIncident(Number(button.dataset.practice));
  if(button.dataset.mission!==undefined&&screen==='map')return startMission(Number(button.dataset.mission));
  if(!inPlay())return;
  if(button.dataset.slot!==undefined)return selectSlot(Number(button.dataset.slot),true);
  if(button.dataset.op)return chooseOp(button.dataset.op);
  if(button.dataset.inspect!==undefined){
    const value=Number(button.dataset.inspect);
    editor.inspect=value===editor.inspect?-1:value;
    refreshEditor(`[data-inspect="${value}"]`);
  }
});

function hover(op){
  if(!inPlay())return;
  if(op&&editor.pending?.slot===editor.selected&&editor.pending.op===op)op=null;
  if((editor.hoverPatch?.op||null)===op)return;
  editor.hoverPatch=op?{slot:editor.selected,op}:null;
  const state=viewState();
  const caption=document.querySelector('#op-explanation');
  if(caption&&!caption.parentElement.classList.contains('coaching')){
    const current=session.world.robots[0].program[editor.selected];
    caption.textContent=t('op'+(op||(editor.pending?.slot===editor.selected?editor.pending.op:current)));
  }
  document.querySelector('#future').innerHTML=forecastHTML(session,state);
  drawGame(state);
}
app.addEventListener('pointermove',event=>{
  const button=event.target.closest('[data-op]');
  if(event.pointerType==='touch'||!button||button.disabled||!inPlay()||editor.inspect>=0)return;
  hover(button.dataset.op);
});
app.addEventListener('pointerout',event=>{
  const button=event.target.closest('[data-op]');
  if(button&&!button.contains(event.relatedTarget)&&editor.hoverPatch)hover(null);
});
app.addEventListener('input',event=>{if(event.target.id==='replay-range')seekReplay(Number(event.target.value));});
app.addEventListener('change',async event=>{
  if(event.target.id!=='import-file'||!event.target.files?.[0])return;
  try{
    const file=event.target.files[0];if(file.size>2e6)throw new Error('Too large');
    const imported=validateSave(JSON.parse(await file.text()));
    ++loadToken;cancelAnalysis();
    save=imported;syncSettings();savedOK=writeSave(save);
    screen='title';session=null;editor=newEditor();render();top();toast(t(savedOK?'importOk':'saveUnavailable'));
  }catch{toast(t('importError'));}
});

document.addEventListener('keydown',event=>{
  if(dialogOpen()||/INPUT|TEXTAREA|SELECT/.test(event.target.tagName)||event.ctrlKey||event.altKey||event.metaKey)return;
  if(screen==='title'){
    const buttons=[...document.querySelectorAll('.hub [data-action]')];
    if(event.key==='ArrowRight'||event.key==='ArrowLeft'){
      event.preventDefault();const index=Math.max(0,buttons.indexOf(document.activeElement));
      buttons[(index+(event.key==='ArrowRight'?1:-1)+buttons.length)%buttons.length]?.focus();
    }
    if(event.code==='Space'&&!event.repeat){
      event.preventDefault();
      if(document.activeElement?.tagName==='BUTTON')document.activeElement.click();
      else campaign();
    }
    return;
  }
  if(screen==='map'&&event.key==='Escape')return home();
  if(!inPlay())return;
  if((event.key==='Enter'||event.code==='Space')&&event.target.closest('button,a,summary')){
    if(event.repeat)event.preventDefault();
    return;
  }
  const digit=/^[1-6]$/.test(event.key)?event.key:event.code.match(/^Digit([1-6])$/)?.[1];
  if(digit){event.preventDefault();selectSlot(Number(digit)-1);}
  else if(KEY_TO_OP[event.key.toLowerCase()]){event.preventDefault();chooseOp(KEY_TO_OP[event.key.toLowerCase()]);}
  else if(event.key==='Enter'||event.code==='Space'){event.preventDefault();if(!event.repeat)deploy();}
  else if(event.key==='Escape')actions.cancel();
  else if(['ArrowRight','ArrowDown','ArrowLeft','ArrowUp'].includes(event.key)){
    event.preventDefault();selectSlot((editor.selected+(['ArrowRight','ArrowDown'].includes(event.key)?1:5))%6,true);
  } else if(event.key==='+'||event.key==='=')changeSpeed(Math.min(4,save.settings.speed*2));
  else if(event.key==='-')changeSpeed(Math.max(1,save.settings.speed/2));
});
window.addEventListener('resize',redraw);
window.addEventListener('pagehide',event=>{if(screen==='play')persist();if(!event.persisted)audio.dispose();});
document.addEventListener('visibilitychange',()=>{
  if(document.hidden){if(screen==='play')persist();audio.stopMusic();}
  else audio.play(['title','map'].includes(screen)?'title':'gameplay');
});
const unlockAudio=()=>audio.unlock().then(()=>audio.play(['title','map'].includes(screen)?'title':'gameplay'));
document.addEventListener('pointerdown',unlockAudio,{once:true});
document.addEventListener('keydown',unlockAudio,{once:true});
render();
startUpdates({canRefresh:()=>screen==='title'&&savedOK,notify:toast});
loadAssets().then(redraw).catch(error=>console.warn('Optional assets unavailable',error));
document.fonts?.ready.then(redraw);
