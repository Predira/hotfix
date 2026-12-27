import {t,ticketTitle} from './i18n.js';
import {escapeHTML as e,icon,opIcon,starsHTML} from './dom.js';
import {drawArena} from './arena.js';
import {worldFromTicket} from '../core/world.js';
import {runCycle} from '../core/sim.js';
import {eventDescription,allowsHelp} from './desk.js';
import {MISSIONS} from '../tickets/campaign.js';

export function solutionHTML(ticket) {
  let world=worldFromTicket(ticket);
  return `<ol class="solution-list">${ticket.solution.map((patch,i)=>{
    const from=patch?world.robots[0].program[patch.slot]:null;
    const text=patch?t('optimalPatch',{n:i+1,slot:patch.slot+1,from,to:patch.op}):t('optimalSkip',{n:i+1});
    world=runCycle(world,patch?[patch]:[]).world;
    return `<li><code>${e(text)}</code></li>`;
  }).join('')}</ol>`;
}

export function seriesTotals(results) {
  const sum=key=>results.reduce((total,row)=>total+(row[key]||0),0);
  return {solved:results.filter(row=>row.stars>0).length,total:results.length,stars:sum('stars'),
    patches:sum('patches'),cycles:sum('cycles'),falls:sum('falls'),
    elapsed:results.every(row=>Number.isFinite(row.elapsed)&&row.elapsed>0)?sum('elapsed'):null};
}

function practiceHTML(results) {
  return `<p class="retry-guide">${t('practiceChoice')}</p><div class="series-results">${results.map((r,i)=>`<button data-practice="${i}" aria-label="${t('practiceNumber',{n:i+1,s:r.stars})}"><span>${String(i+1).padStart(2,'0')} · ${t('tiers'+r.tier)}</span>${starsHTML(r.stars)}${icon('loop',16)}</button>`).join('')}</div>`;
}

export function seriesDialog(kind,results) {
  const sprint=kind==='sprint', totals=seriesTotals(results);
  return `<div class="modal-intro report history"><p class="eyebrow">${t(sprint?'lastSeries':'dailyResult')}</p>
    <h2>${totals.stars} / ${totals.total*3} ★</h2><p>${t('solvedCount',totals)}</p>
    ${practiceHTML(results)}
    <button class="button primary launch" data-action="${sprint?'start-sprint':'start-daily'}">${t(sprint?'newSprint':'practiceDaily')}${icon('arrow',18)}</button></div>`;
}

export function postmortemHTML(session,{seriesDone=false,progress}={}) {
  const {ticket,result,run}=session;
  const series=!allowsHelp(run), campaign=run.kind==='campaign', showSolution=!series||seriesDone;
  const totals=seriesTotals(run.results);
  const win=result.stars>0;
  const stats=seriesDone?
    [['patches',totals.patches],['allCycles',totals.cycles],['falls',totals.falls],['time',totals.elapsed===null?'—':formatTime(totals.elapsed)]]:
    [['patches',result.patches,ticket.par],['cycle',result.cycles,ticket.cycles],['falls',result.falls],['time',formatTime(result.elapsed)]];
  const finalMission=campaign&&ticket.mission===MISSIONS.length-1;
  const heading=seriesDone?'seriesDone':!win?'resultLoss':campaign?(finalMission&&progress?.solved===MISSIONS.length?'campaignDone':'campaignWin'):'resultWin';
  const next=campaign?(!win?t('retryMission'):t(finalMission?'map':'nextMission')):series?(seriesDone?t('returnHome'):t('series',{n:run.index+2,total:run.tiers.length})):t('nextTicket');
  const label=seriesDone?t(run.kind==='daily'?'dailyResult':'sprintResult'):t(run.kind);
  return `<main class="postmortem-page report">
    <section class="result-sheet">
      <div class="result-topline"><span class="station-label"><span></span>${label}${seriesDone?'':` <i>/</i> ${e(ticket.id)}`}</span>
        <span class="result-stamp ${seriesDone||win?'success':'failure'}">${t(seriesDone?'seriesStamp':win?'resolved':'escalated')}</span></div>
      <div class="result-heading"><div><h1>${t(heading)}</h1><p>${seriesDone?t('solvedCount',totals):e(ticketTitle(ticket))}</p></div>
      <div class="result-stars">${seriesDone?`<strong>${totals.stars}<small> / ${run.tiers.length*3}</small></strong>`:starsHTML(result.stars)}
        <span>${seriesDone?t('score'):session.assisted?t('hintPenalty'):win?t(result.stars===3?'goalPar':'resultWinSub'):t('tryAgain')}</span></div></div>
      ${run.practice?`<p class="practice-note">${t('practice')}</p>`:''}
      <div class="result-stats">${stats.map(([label,n,max])=>`<div><span>${t(label)}</span><strong>${n}${max?`<small> / ${max}</small>`:''}</strong></div>`).join('')}</div>
      ${seriesDone?practiceHTML(run.results):''}
      <div class="result-actions">
        <button class="button primary launch" data-action="next">${next}${icon(campaign&&!win?'loop':'arrow',20)}</button>
        ${showSolution&&!series&&(!campaign||win)?`<button class="button outline" data-action="replay-ticket">${icon('loop',18)}${t('replayTicket')}</button>`:''}
        ${finalMission&&win||seriesDone?'':`<button class="text-button" data-action="${campaign?'map':'home'}">${t(campaign?'map':'returnHome')}</button>`}
      </div>
    </section>
    <section class="postmortem-detail"><div class="replay-panel">
      <div class="panel-topline"><h2>${t(seriesDone?'replayLast':'replay')}</h2><span class="mono"></span></div><canvas id="replay-arena" aria-label="${t('replay')}"></canvas>
      <p class="replay-caption"></p>
      <div class="replay-controls">
        <button class="icon-button" data-action="prev-tick" aria-label="${t('prevTick')}">←</button>
        <button class="button small outline" data-action="play-replay">${icon('play',17)}${t('playReplay')}</button>
        <button class="icon-button" data-action="next-tick" aria-label="${t('nextTick')}">→</button>
        <input type="range" id="replay-range" min="0" max="${session.frames.length}" value="0" aria-label="${t('replay')}"></div><div id="replay-program" class="replay-program"></div></div>
      <div class="solution-panel"><p class="eyebrow">${t('optimal')}</p><h2>${t('titleRuleB')}</h2>
      ${showSolution?`<details class="optimal-answer"><summary>${t('reviewFix')}</summary>${solutionHTML(ticket)}<p>${t('optimalDesc')}</p></details>`:`<p>${t('optimalHold')}</p>`}
      <div class="export-tools"><button data-action="copy-log">${icon('code',16)}${t('copyLog')}</button>
      <button data-action="copy-seed">${icon('copy',16)}${t('copySeed')}</button>
      ${showSolution?`<button data-action="download-card">${icon('download',16)}${t('downloadCard')}</button><button data-action="copy-card">${icon('copy',16)}${t('copyCard')}</button>`:''}</div>
      <p class="result-seed"><span>${t('seed')}</span><code>${e(ticket.seed)}</code></p></div>
    </section></main>`;
}

export function renderReplay(session,index,playing=false) {
  const {frames,ticket}=session;
  const canvas=document.querySelector('#replay-arena');
  if(!canvas)return;
  const frame=frames[index-1],world=frame?.world||worldFromTicket(ticket);
  drawArena(canvas,world,{desk:true});
  document.querySelector('.replay-panel .mono').textContent=t('tick',{n:index})+' / '+frames.length;
  document.querySelector('#replay-range').value=index;
  document.querySelector('.replay-caption').textContent=!frames.length?t('emptyReplay'):frame?
    `${t('inspecting',{c:frame.before.cycle+1,n:frame.tick+1})} · ${eventDescription(frame)}`:t('now');
  const play=document.querySelector('[data-action="play-replay"]');
  play.innerHTML=icon(playing?'pause':'play',16)+t(playing?'pauseReplay':'playReplay');
  play.disabled=!frames.length;
  document.querySelector('[data-action="prev-tick"]').disabled=index===0;
  document.querySelector('[data-action="next-tick"]').disabled=index===frames.length;
  document.querySelector('#replay-program').innerHTML=world.robots[0].program.map((op,i)=>`<span class="${frame?.tick===i?'active':''}"><small>${i+1}</small>${opIcon(op,15)}<code>${op}</code></span>`).join('');
}
export function formatTime(ms){const sec=Math.floor(ms/1000);return `${Math.floor(sec/60)}:${String(sec%60).padStart(2,'0')}`;}
export function makePostmortemCard(session){
  const canvas=document.createElement('canvas');canvas.width=1200;canvas.height=630;const ctx=canvas.getContext('2d');
  ctx.fillStyle='#E4E2DC';ctx.fillRect(0,0,1200,630);ctx.fillStyle='#23272E';ctx.fillRect(0,0,1200,13);
  const series=!allowsHelp(session.run),totals=seriesTotals(session.run.results);
  const score=series?totals.stars:session.result.stars,max=series?session.run.tiers.length*3:3;
  const label=series?t(session.run.kind==='daily'?'dailyResult':'sprintResult'):session.ticket.id;
  ctx.fillStyle='#1B1D21';ctx.font='800 56px Barlow,sans-serif';ctx.fillText('hotfix',46,83);ctx.font='500 16px "JetBrains Mono",monospace';ctx.fillText(label,47,120);
  ctx.fillStyle=series||score?'#32794D':'#D63A2F';ctx.font='800 44px Barlow,sans-serif';ctx.fillText(t(series?'seriesStamp':score?'resolved':'escalated'),46,203,460);
  ctx.fillStyle='#23272E';ctx.font='700 28px Barlow,sans-serif';wrapText(ctx,series?t('solvedCount',totals):ticketTitle(session.ticket),46,251,455,35);
  ctx.font='500 21px "JetBrains Mono",monospace';ctx.fillText(`${score} / ${max} ★`,46,367);
  ctx.font='400 18px Barlow,sans-serif';
  ctx.fillText(series?`${t('patches')} · ${totals.patches}     ${t('allCycles')} · ${totals.cycles}`:t('patchCount',{used:session.result.patches,par:session.ticket.par}),46,409);
  ctx.fillText(session.run.practice?t('practice'):series?t('replayLast'):t('cyclesCount',{used:session.result.cycles,max:session.ticket.cycles}),46,440,470);
  const small=document.createElement('canvas');drawArena(small,session.world,{width:620,height:450,dpr:1,compact:true,desk:true,patchTrace:session.frames.filter(frame=>frame.before.cycle===session.world.cycle-1)});ctx.drawImage(small,540,70,620,450);
  ctx.fillStyle='#23272E';ctx.font='500 15px "JetBrains Mono",monospace';ctx.fillText(`${t('seed')}: ${series?session.run.seed:session.ticket.seed}`.slice(0,100),46,567);ctx.fillText(new Date().toISOString().slice(0,10),1033,583);
  ctx.fillStyle='#F2652B';for(let x=-30;x<1200;x+=34){ctx.beginPath();ctx.moveTo(x,614);ctx.lineTo(x+18,614);ctx.lineTo(x+34,630);ctx.lineTo(x+16,630);ctx.fill();}
  return canvas;
}
function wrapText(ctx,text,x,y,width,lineHeight){let line='',lines=0;for(const word of text.split(' ')){if(ctx.measureText(line+word).width>width&&line){ctx.fillText(line,x,y);y+=lineHeight;line='';if(++lines===2)break;}line+=word+' ';}ctx.fillText(line,x,y);}
