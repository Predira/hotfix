import { t } from './i18n.js';
import { escapeHTML as e, icon, starsHTML } from './dom.js';
import { MISSIONS, campaignProgress, campaignIndex } from '../tickets/campaign.js';

const pad = n => String(n).padStart(2, '0');
const completed = count => t(count===1?'oneMissionDone':'mapSummary',{count});

export function titleHTML({save, dailyScore=null, date=''}) {
  const { solved, scores, next } = campaignProgress(save);
  const resume = save.campaign && campaignIndex(save.campaign.seed);
  const current = resume ?? next;
  const started = solved > 0 || save.campaign;
  const cta = current === -1 ? 'chooseMission' : started ? 'continueCampaign' : 'startCampaign';
  const detail = (action,description) => {
    if(action==='daily'&&dailyScore!==null)return `${dailyScore} / 15 ★`;
    const active=action==='sprint'?save.sprint:action==='daily'&&save.daily?.seed===`daily-${date}`?save.daily.session:null;
    if(active)return t('seriesProgress',{n:active.run.index+1,total:active.run.tiers.length});
    if(action==='sprint'&&save.lastSprint)return t('lastScore',{n:save.lastSprint.results.reduce((sum,r)=>sum+r.stars,0)});
    return t(description);
  };
  const modes = [
    ['backlog','ticket','freeMode','freeDetail'],
    ['daily','calendar','dailyShort','todayDetail'],
    ['sprint','bolt','sprint','sprintDetail'],
    ['prod','race','prod','raceDetail'],
  ];
  return `<main class="hub">
    <section class="hub-banner">
      <div class="hub-art">
        <canvas id="hero-arena" aria-hidden="true"></canvas>
        <img src="./assets/img/hotfix-v2.png" alt="${e(t('heroAlt'))}" width="1536" height="1024" fetchpriority="high">
      </div>
      <div class="hub-copy">
        <p class="station-label"><span></span>${t('campaign')}<i>/</i>${t('tagline')}</p>
        <h1>${t('frontA')}<br><em>${t('frontB')}</em></h1>
        <p class="intro">${t('frontText')}</p>
        <div class="launch-row"><button data-action="campaign" class="button primary launch">${icon('play',20)} ${t(cta)}${current>=0 && started?`<span>${pad(current+1)}</span>`:''}</button>
        <button data-action="map" class="map-link" aria-label="${t('map')}">${icon('grid',19)} ${t('map')}</button></div>
        <div class="mission-progress" aria-label="${completed(solved)}"><span>${pad(solved)} / 12</span><div>${scores.map((score,i)=>`<i class="${score?'done':i===current?'here':''}"></i>`).join('')}</div></div>
      </div>
    </section>
    <div class="more-modes"><h2>${t('modes')}</h2>
      ${save.session && save.session.run.kind!=='campaign'?`<button data-action="resume" class="last-run">${icon('loop',16)}${t('resume')} · ${t(save.session.run.kind)}</button>`:''}
    </div>
    <section class="mode-list">${modes.map(([action,symbol,label,description])=>`<button class="mode mode-${action}" data-action="${action}" ${action==='daily'?`title="${e(t('dailyDate',{date}))}"`:''}>
       <span class="mode-mark">${icon(symbol,24)}</span><span class="mode-name">${t(label)}<small>${detail(action,description)}</small></span>${icon('chevron',17)}</button>`).join('')}
    </section>
  </main>`;
}

export function mapHTML(save) {
  const {scores, next, solved, stars} = campaignProgress(save);
  return `<main class="map-page"><div class="map-header"><button class="map-link" data-action="home">${icon('back',20)} ${t('home')}</button><span>${icon('star',18)} ${stars} / 36</span></div>
    <p class="station-label"><span></span>${t('campaign')} · ${completed(solved)}</p><h1>${t(next===-1?'campaignDone':'mapTitle')}</h1>
    <div class="chapters">${[1,2,3,4].map(ch=>`<section><h2><code>0${ch}</code>${t('chapter'+ch)}</h2><div class="missions">${[0,1,2].map(n=>{
      const i=(ch-1)*3+n;
      return `<button data-mission="${i}" class="mission ${i===next?'current':''}"><canvas data-mini="${i}" aria-hidden="true"></canvas>
        <span><b>${pad(i+1)}<strong>${t('mission.'+MISSIONS[i].key)}</strong></b>${starsHTML(scores[i])}${icon('chevron',16)}</span></button>`;
    }).join('')}</div></section>`).join('')}</div></main>`;
}

export function backlogHTML(tier, save) {
  return `<div class="modal-intro"><p class="eyebrow">${t('backlog')}</p><h2>${t('freeMode')}</h2><p>${t('freeHelp')}</p></div>
    <div class="difficulty" role="group" aria-label="${t('chooseTier')}">${[1,2,3,4].map(n=>`<button data-tier="${n}" aria-pressed="${tier===n}"><span>${t('tiers'+n)}</span><small>${['P3','P2','P1','SEV-1'][n-1]}</small></button>`).join('')}</div>
    <button class="button primary launch" data-action="new-ticket">${t('start')}${icon('arrow')}</button>
    ${save.session?.run.kind==='backlog'?`<button class="map-link" data-action="resume">${icon('loop',16)} ${t('resume')}</button>`:''}
    <form id="seed-form"><label for="seed-input">${t('seedLabel')}</label><div class="seed-entry"><input id="seed-input" name="seed" placeholder="${t('seedPlaceholder')}" maxlength="120" autocomplete="off"><button type="submit" aria-label="${t('seedPlay')}">${icon('arrow',20)}</button></div></form>`;
}
