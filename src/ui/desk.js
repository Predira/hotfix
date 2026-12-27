import { t, ticketTitle } from './i18n.js';
import { escapeHTML as e, icon, opIcon, starsHTML } from './dom.js';
import { programHTML } from './program.js';
import { logHTML } from './log.js';
import { starsFor } from '../tickets/ticket.js';

export const allowsHelp = run => ['campaign','backlog'].includes(run.kind);
const pad = n => String(n).padStart(2,'0');
const coord = item => String.fromCharCode(65 + item.x) + (item.y + 1);
const eventTypes = ['exited','fell','claimed','erased','teleported','filled','turntable','conveyed','pushed','blocked','turned'];
const has = (frame, type) => frame.events.some(ev=>ev.type===type||ev.source===type);
const frameOp = frame => frame.before.robots[0].program[frame.tick];
export function frameEvent(frame) {
  const op = frameOp(frame);
  return eventTypes.find(event=>has(frame,event)) || (['WAIT','PUSH','JUMP','BACK'].includes(op)?op:'moved');
}
export function eventDescription(frame) {
  const events = eventTypes.filter(event=>has(frame,event)&&!(event==='turned'&&has(frame,'turntable')));
  return (events.length?events:[frameEvent(frame)]).map(event=>t('evt.'+event)).join(' · ');
}
export function erasureNotice(trace) {
  const slots=trace.flatMap(frame=>frame.events.filter(event=>event.type==='erased').map(event=>event.slot+1));
  if(!slots.length)return '';
  return t(slots.length===1?'eraseNotice':'eraseSeveral',{n:slots.join(', ')});
}

export function previewSummary(trace) {
  const end=trace.at(-1);
  if (!end) return '';
  if (end.world.status==='success') {
    const n=end.tick+1;
    return trace.length>6?t('previewSuccessLater',{c:end.before.cycle+1,n}):t('previewSuccess',{n});
  }
  for(const [type,key] of [['fell','previewFall'],['erased','previewReset'],['blocked','previewWall']]){
    const frame=trace.find(f=>has(f,type));
    if (frame) return (frame.before.cycle===trace[0].before.cycle?'':`C${frame.before.cycle+1} · `)+t(key,{n:frame.tick+1});
  }
  return end.world.cycle+1>=end.world.maxCycles?t('previewFail'):t('previewEnds',{cell:coord(end.world.robots[0])});
}

export function programDesk(session, state) {
  const { selected,pending,busy,hint }=state;
  const robot=(session.displayWorld||session.world).robots[0];
  const patches=session.history.filter(Boolean).length + (pending?1:0);
  const ceiling=starsFor(session.ticket,patches,true,session.assisted);
  const unit=t(session.ticket.par===1?'patchSingle':'patches').toLowerCase();
  const coach=session.ticket.mission===0;
  let callout='';
  if (coach) callout=t(state.wins?'firstGo':pending?'firstOther':selected===2?'firstReplace':'firstSelect');
  if (session.ticket.mission===2 && session.history.length && !pending && state.wins) callout=t('firstNext');
  if (hint) callout=t(hint.key, {n:hint.slot+1});
  const help=allowsHelp(session.run);
  const badge=`<span class="star-goal" title="${t('starsGoal',{n:session.ticket.par,unit})}">${starsHTML(ceiling)} <span>${patches} / ${session.ticket.par} ${unit}</span></span>`;
  const controls=`<div class="console-tools">${help?`<button data-action="hint" ${busy||state.hintBusy?'disabled':''}>${icon('bulb',17)}${t(state.hintBusy?'hintBusy':session.assisted?'hint':'hintCost')}</button>`:''}
      ${help?`<button data-action="restart" ${busy?'disabled':''}>${icon('undo',16)}${t('restart')}</button>`:`<span>${t('series',{n:session.run.index+1,total:session.run.tiers.length})}</span>`}
    </div>`;
  return programHTML(robot,{...state,coach,callout,badge,controls,canUndo:help&&session.history.length>0});
}

export function forecastHTML(session, state) {
  const {inspect,horizon,trace,busy,activeTick,comparison,hoverPatch}=state;
  const frame=inspect>=0 ? trace[inspect] : null;
  const won=trace.at(-1)?.world.status==='success';
  const nextAvailable=session.world.cycle+1 < session.ticket.cycles;
  const tickLabel=frame ? t('inspecting',{c:frame.before.cycle+1,n:frame.tick+1}) : t('ahead');
  const summary=frame ? `${frameOp(frame)} · ${eventDescription(frame)} · ${coord(frame.world.robots[0])}` : previewSummary(trace);
  const tabs=trace.map((frame,i)=>{
    const event=frameEvent(frame), op=frameOp(frame), label=t('inspectStep',{c:frame.before.cycle+1,n:frame.tick+1,op,event:eventDescription(frame)});
    return `<button data-inspect="${i}" class="preview-step event-${event} ${i===6?'cycle-break':''}" title="${e(label)}" aria-label="${e(label)}" aria-pressed="${inspect===i}"><span>${frame.tick+1}</span>${event==='exited'?icon('check',15):opIcon(op,15)}</button>`;
  }).join('');
  return `<div class="trace-info"><div class="forecast-header"><span>${busy?t('running'):tickLabel}</span><strong class="${won&&!frame?'good':''}">${busy?`${activeTick+1} / 6`:summary}</strong></div>
    <div class="forecast-controls ${trace.length>6?'double':''}">
      <button class="trace-reset" data-inspect="-1" aria-label="${t('forecastOverview')}" title="${t('forecastOverview')}" aria-pressed="${inspect<0}" ${busy?'disabled':''}>${icon('route',20)}</button>
      <div class="trace-steps">${busy?session.world.robots[0].program.map((op,i)=>`<span class="preview-step ${i===activeTick?'live-step':''}">${i+1} ${opIcon(op,15)}</span>`).join(''):tabs}</div>
      ${nextAvailable&&!busy?`<button class="two-cycles" data-action="horizon" aria-pressed="${horizon===2}" title="${t('nextLoop')}">${t('twoCycles')}</button>`:''}
    </div>
    <div class="trace-key">${frame?`<button data-inspect="-1">${icon('back',15)}${t('forecastOverview')}</button>`:`<span>${t('currentPath')}</span>${comparison?`<span class="orange">${t(hoverPatch?'previewPending':'patchView')}</span>`:''}${horizon===2&&trace.length>6?`<span class="blue">${t('nextLoop')}</span>`:''}`}</div>
  </div>`;
}

export function deskHTML(session,state,speed) {
  const {world,ticket,run}=session;
  const campaign=run.kind==='campaign',series=!allowsHelp(run);
  const locked=world.robots[0].claims<world.requiredClaims;
  const incident=campaign?t('mission',{n:pad(ticket.mission+1)}):series?t('series',{n:run.index+1,total:run.tiers.length}):e(ticket.id);
  const goal=t(locked?'workLocked':ticket.requiredClaims?'workUnlocked':'workGoal');
  const collected=ticket.requiredClaims>0&&!locked;
  const bridged=ticket.briefKey==='brief.bridge'&&!world.crates.length;
  const brief=collected||bridged||!ticket.briefKey?goal:t(ticket.briefKey);
  return `<main class="desk">
    <section class="work-head"><div class="work-name">
      <button class="go-up" data-action="${campaign?'map':'home'}" aria-label="${t(campaign?'map':'home')}" ${state.busy?'disabled':''}>${icon('back',19)}</button>
      <div><p class="station-label">${t(run.kind)} <i>/</i> ${incident}${run.practice?' · '+t('scoreLocked'):''}</p><h1>${e(ticketTitle(ticket))}</h1></div>
    </div><div class="cycle-gauge"><span>${t('cycle')}</span><strong>${Math.min(world.cycle+(state.busy?0:1),ticket.cycles)}<small> / ${ticket.cycles}</small></strong></div></section>
    <div class="station">
      <section class="work-board">
        <div class="board-guide">${icon(locked?'lock':'chip',22)}<p>${e(brief)}</p><button class="rate" data-action="speed" title="${t('speedHint')}" aria-label="${t('speed')} ×${speed}">×${speed}</button></div>
        <div class="board-stage"><canvas id="game-arena" role="img"></canvas></div>
        <div id="future">${forecastHTML(session,state)}</div>
      </section>
      <div id="program-container">${programDesk(session,state)}</div>
    </div>
    <div class="desk-meta"><span>${t('keyboard')}</span><span class="goal">${goal}</span><button data-action="abandon" ${state.busy?'disabled':''}>${t('abandon')}</button></div>
    ${logHTML(session.log)}<p id="cycle-announcement" class="sr-only" aria-live="polite">${e(session.announcement||'')}</p></main>`;
}
