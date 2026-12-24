import assert from 'node:assert/strict';
import { createWorld, worldFromTicket } from '../src/core/world.js';
import { runCycle, step } from '../src/core/sim.js';
import { preview } from '../src/core/trace.js';
import { OPS } from '../src/core/opcodes.js';
import { campaignIndex, campaignProgress, MISSIONS, missionTicket } from '../src/tickets/campaign.js';
import { solveTicket } from '../src/tickets/generator.js';
import { appendCycle, startSession, rewindSession, findHint } from '../src/tickets/session.js';
import { starsFor } from '../src/tickets/ticket.js';
import { checkpoint, validateSave, recordBest } from '../src/ui/storage.js';
import { getLanguage, setLanguage, t } from '../src/ui/i18n.js';
import { describeArena } from '../src/ui/arena.js';
import { deskHTML, eventDescription, forecastHTML, erasureNotice } from '../src/ui/desk.js';
import { solutionHTML } from '../src/ui/postmortem.js';

const makeRun = (ticket,kind='campaign') => ({
  kind, seed:ticket.seed, index:0, tiers:[ticket.tier], results:[],
});

function testEquipment() {
  const tile = (kind,x=2) => ({x,y:1,kind});
  const board = (devices,opts={}) => createWorld({
    w:8,h:4,devices,robots:[{x:1,y:1,dir:1,program:['FWD','WAIT','FWD','LEFT','WAIT','WAIT']}],...opts,
  });
  const gates = [tile('portal'),tile('portal',5)];
  for(const invalid of [[tile('portal')], [tile('laser'),tile('turntable')], [tile('ice')], [tile('laser',8)]]){
    assert.throws(()=>board(invalid),RangeError);
  }
  assert.throws(()=>board(gates,{conveyors:[[10,1]]}),RangeError);
  const initial=board(gates),out=step(initial,0);
  assert.equal(out.world.robots[0].x,5);
  assert.equal(out.world.robots[0].dir,1);
  assert.deepEqual(out.events.find(e=>e.type==='teleported').from,{x:2,y:1});
  assert.equal(step(out.world,1).world.robots[0].x,5,'portal does not bounce when waiting');
  assert.equal(step(board(gates,{crates:[{x:5,y:1}]}),0).world.robots[0].x,2,'blocked target');
  assert.equal(step(board(gates,{exit:{x:5,y:1}}),0).world.status,'success','check exit after teleporting');
  const plate=step(board([tile('turntable')]),0);
  assert.equal(plate.world.robots[0].dir,2);
  assert.equal(step(plate.world,1).world.robots[0].dir,3,'a turntable also rotates on WAIT');
  const belt=step(board([tile('turntable',3)],{conveyors:[[10,1]]}),0);
  assert.equal(belt.world.robots[0].dir,2,'check devices after conveyors');
  const start=board([tile('laser')]),laser=step(start,0);
  assert.equal(start.robots[0].program[0],'FWD');
  assert.equal(laser.world.robots[0].program[0],'WAIT');
  assert.equal(laser.world.robots[0].version,1);
  assert.equal(step(laser.world,1).world.robots[0].version,1,'no extra revision when already idle');
  assert.deepEqual(step(start,0,{events:false}).world,laser.world);
  assert.equal(Object.hasOwn(createWorld(),'devices'),false,'preserve legacy world shape');
}

async function testCheckpoint() {
  const ticket=missionTicket(6),run=makeRun(ticket),session=startSession(ticket,run);
  const wrong={slot:2,op:'FWD'};
  appendCycle(session,wrong);
  const hint=await findHint(session);
  assert.deepEqual(hint,{key:'hintSlot',slot:1},'search starts at F2 after a detour');
  const save=validateSave({schemaVersion:1}),pending={slot:1,op:'RIGHT'};
  checkpoint(save,{...ticket,history:session.history,run,selected:1,pending,assisted:true,phase:'play'});
  const imported=validateSave(JSON.parse(JSON.stringify(save)));
  assert.deepEqual(imported.campaign.pending,pending);
  assert.equal(imported.campaign.selected,1);
  const restored=startSession(ticket,imported.campaign.run,imported.campaign);
  assert.deepEqual(restored.world,session.world);
  appendCycle(restored,imported.campaign.pending);
  assert.equal(restored.world.robots[0].falls,1);
  assert.equal(restored.world.robots[0].claims,1);
  const earlier=rewindSession(restored);
  assert.equal(earlier.assisted,true);
  assert.deepEqual(earlier.frames,session.frames);
  appendCycle(restored,{slot:0,op:'WAIT'});
  assert.equal(restored.world.status,'success');
  assert.equal(starsFor(ticket,3,true,true),1);
  assert.equal(starsFor(ticket,2,true,true),2);
  assert.equal(starsFor(ticket,1,false,true),0);
  assert.throws(()=>appendCycle(restored,null),RangeError);
  for(const kind of ['sprint','daily']) {
    const locked=startSession(ticket,makeRun(ticket,kind));
    appendCycle(locked,wrong);
    assert.equal(await findHint(locked),null);
    assert.equal(rewindSession(locked),locked);
    checkpoint(save,{seed:ticket.seed,tier:ticket.tier,run:locked.run,history:locked.history,phase:'play'});
    assert.deepEqual(validateSave(save).campaign,imported.campaign);
  }
  const dirty=JSON.parse(JSON.stringify(save));
  dirty.campaign.pending={slot:6,op:'FWD'};
  assert.equal(validateSave(dirty).campaign.pending,null);
  dirty.campaign.seed='hf2-99-fake';
  assert.equal(validateSave(dirty).campaign,null);
  const original=validateSave({schemaVersion:1,progress:{best:{'1:onboarding':{tier:1,stars:3}}}});
  assert.equal(campaignProgress(original).solved,0);
  assert.equal(original.progress.stars[0],3);
}

export default async function run() {
  testEquipment();
  await testCheckpoint();
  const previous=getLanguage();
  const save=validateSave({schemaVersion:1});
  const keys=new Set();
  let checked=0;
  try {
    assert.equal(MISSIONS.length,12);
    for(const [index] of MISSIONS.entries()) {
      const ticket=missionTicket(index);
      assert.equal(campaignIndex(ticket.seed),index);
      const proof=solveTicket(ticket,{maxPatches:ticket.par,preferredSolution:ticket.solution});
      assert.equal(proof?.par,ticket.par,ticket.id+' minimum patch count');
      const session=startSession(ticket,makeRun(ticket));
      for(const patch of ticket.solution) {
        const input=structuredClone(session.world);
        const hint=await findHint(session);
        assert.deepEqual(hint,patch?{key:'hintSlot',slot:patch.slot}:{key:'hintSkip'});
        const options=[null,...input.robots[0].program.flatMap((original,slot)=>
          OPS.filter(op=>op!==original).map(op=>({slot,op})))];
        for(const candidate of options) {
          const prediction=preview(session.world,'r0',candidate,2);
          const first=runCycle(input,candidate?[candidate]:[]);
          const second=runCycle(first.world);
          assert.deepEqual(prediction.world,second.world);
          assert.deepEqual(prediction.trace,first.trace.concat(second.trace));
          checked++;
        }
        assert.deepEqual(session.world,input,'forecast never commits');
        const result=appendCycle(session,patch);
        for(const f of result.trace) for(const evt of f.events)keys.add(evt.source||evt.type);
      }
      assert.equal(session.world.status,'success',ticket.id);
      if(index===11)assert.match(erasureNotice(session.frames.filter(frame=>frame.before.cycle===2)),/5, 6/);
      const replay=startSession(ticket,makeRun(ticket),{history:ticket.solution});
      assert.deepEqual(replay.frames,session.frames);
      assert.deepEqual(replay.log,session.log);
      assert.equal(await findHint(replay),null);
      recordBest(save,ticket.seed,ticket.tier,3);
      recordBest(save,ticket.seed,ticket.tier,1);
      for(const language of ['fr','en']) {
        setLanguage(language);
        for(const key of [ticket.titleKey,ticket.briefKey])assert.notEqual(t(key),key);
        for(const frame of session.frames)assert.doesNotMatch(eventDescription(frame),/evt\./);
        assert.doesNotMatch(describeArena(worldFromTicket(ticket)),/grid\.|[{}]/);
        assert.doesNotMatch(solutionHTML(ticket),/[{}]/);
        const start=startSession(ticket,makeRun(ticket));
        const trace=preview(start.world,'r0',ticket.solution[0],2).trace;
        const state={inspect:-1,selected:0,pending:ticket.solution[0],trace,horizon:2,comparison:true};
        const html=deskHTML(start,state,1);
        assert.equal((html.match(/data-action="cancel"/g)||[]).length,Number(!!state.pending));
        assert.equal((html.match(/data-slot="/g)||[]).length,6);
        assert.equal((html.match(/data-op="/g)||[]).length,7);
        assert.doesNotMatch(html,/\{\w+\}|undefined/);
        assert.equal((forecastHTML(start,state).match(/class="preview-step/g)||[]).length,trace.length);
      }
    }
    for(const type of ['turntable','teleported','erased','conveyed','filled','claimed'])assert(keys.has(type),type);
    const progress=campaignProgress(validateSave(save));
    assert.deepEqual([progress.solved,progress.stars,progress.next],[12,36,-1]);
    console.log(`  campaign: 12 certified solutions and ${checked} two-cycle predictions`);
  } finally {setLanguage(previous);}
}
