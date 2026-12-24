import { OPS } from '../core/opcodes.js';
import { t } from './i18n.js';
import { escapeHTML as e, opIcon, icon } from './dom.js';
const pad=n=>String(n).padStart(2,'0');

// Tickets and races share exactly the same controls and patch semantics.
export function programHTML(robot,{
  selected=0,pending=null,busy=false,activeTick:tick=-1,hoverPatch=null,inspect=-1,hint=null,
  coach=false,callout='',badge='',controls='',canUndo=false,
}={}) {
  const op=robot.program[selected];
  const patch=pending ? e(`${robot.program[pending.slot]} → ${pending.op}`) : '';
  return `<aside class="console-panel">
    <div class="console-title"><h2>${t('playProgram')}</h2><code>v${robot.version}</code>${badge}</div>
    <div class="program-track" role="group" aria-label="${t('program')}">
    ${robot.program.map((original,i)=>{
      const patched=pending?.slot===i;
      const opcode=patched?pending.op:original;
      const marker=hint?.slot===i || (coach && i===2 && selected!==2 && !pending);
      return `<button type="button" class="step-button ${selected===i?'selected':''} ${patched?'patched':''} ${tick===i?'executing':''} ${inspect>=0 && inspect%6===i?'watching':''} ${marker?'suggested':''}" data-slot="${i}" ${busy?'disabled':''} aria-pressed="${selected===i}" aria-label="${e(t('selectSlot',{n:i+1,op:opcode}))}" title="${e(t('op'+opcode))}">
        <span>${pad(i+1)}${patched?' ●':''}</span>${opIcon(opcode,24)}<code>${opcode}</code></button>`;
    }).join('')}</div>
    <div class="choice-title"><h3>${t('nextPatch',{n:selected+1})}</h3>
      ${pending?`<span class="change-summary">${t('slotN',{n:pending.slot+1})} · ${patch}</span>`:`<span class="mini-key">1 — 6</span>`}</div>
    <div class="patch-options">${OPS.map(code=>`<button type="button" data-op="${code}" class="patch-option ${pending?.slot===selected&&pending.op===code?'chosen':''} ${coach&&selected===2&&code==='FWD'&&!pending?'suggested':''}" ${busy||op===code?'disabled':''} aria-label="${e(t('changeOp',{name:t('op'+code[0]),op:code}))}" title="${e(t('op'+code))}">
       ${opIcon(code,22)}<span>${t('op'+code[0])}</span><kbd>${code[0]}</kbd></button>`).join('')}
       <button class="patch-option undo-option" data-action="${pending?'cancel':'rewind'}" ${busy||(!pending&&!canUndo)?'disabled':''} title="${t(pending?'cancel':'rewind')}">${icon('rewind',21)}<span>${t(pending?'cancelShort':'undo')}</span></button>
    </div>
    <div class="coach ${callout?'coaching':''}" role="status">${icon(callout?'bulb':'info',17)}<span id="op-explanation">${busy?t('running'):callout||t('op'+(hoverPatch?.op||(pending?.slot===selected?pending.op:op)))}</span></div>
    <div class="commit-line">${pending?`<span>${t('patchReady',{n:pending.slot+1})}</span><code>${patch}</code>`:`<span>${busy?t('running'):t('unchanged')}</span>`}</div>
    <button class="button primary launch console-deploy" data-action="deploy" ${busy?'disabled':''}>${icon(busy?'loop':'play',19)} ${t(busy?'running':pending?'deployPatch':'runUnchanged')}<kbd>↵</kbd></button>
    ${controls}
  </aside>`;
}
