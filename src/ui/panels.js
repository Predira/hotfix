import { t } from './i18n.js';
import { icon } from './dom.js';
import { cacheLabel,releaseLabel,installButton } from './pwa.js';

export function settingsHTML(settings) {
  return `<div class="modal-intro"><p class="eyebrow">Hotfix</p><h2>${t('settings')}</h2></div>
    <div class="settings-list">
      <label><span>${t('reduceMotion')}</span><input type="checkbox" id="setting-motion" ${settings.reduceMotion?'checked':''}></label>
      <label><span>${t('speed')}</span><select id="setting-speed">${[1,2,4].map(n=>`<option value="${n}" ${settings.speed===n?'selected':''}>×${n}</option>`).join('')}</select></label>
      <label><span>${t('music')}</span><input type="range" id="setting-music" min="0" max="1" step="0.05" value="${settings.music}"></label>
      <label><span>${t('sound')}</span><input type="range" id="setting-sfx" min="0" max="1" step="0.05" value="${settings.sfx}"></label>
    </div><p class="settings-note">${t('silentMedia')}</p>
    <div class="settings-release">${installButton()}${cacheLabel()}<code>${releaseLabel()}</code></div>`;
}

export function confirmHTML(title,body,yes,label,no='keepPlaying') {
  return `<div class="modal-intro"><p class="eyebrow">Hotfix</p><h2>${t(title)}</h2><p>${t(body)}</p></div>
    <div class="confirm-actions"><button class="button outline" data-action="dismiss">${t(no)}</button>
    <button class="button primary launch" data-action="${yes}">${t(label)}${icon('arrow',18)}</button></div>`;
}

export function deviceRules() {
  return `<div class="tile-rules more-rules">${['Turntable','Portal','Laser'].map(name=>`<p><span class="tile-swatch ${name.toLowerCase()}">${name==='Turntable'?'↻':name==='Portal'?'◎':'≡'}</span>${t('rule'+name)}</p>`).join('')}</div>
  <div class="rule-notes"><p>${icon('route')}${t('ruleForecast')}</p><p>${icon('bulb')}${t('ruleUndo')}</p></div>`;
}
