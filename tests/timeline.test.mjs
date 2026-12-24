import assert from 'node:assert/strict';
import { playTimeline } from '../src/ui/timeline.js';

function fakeClock(){
  let now=0,id=0;
  const frames=new Map(),timers=new Map();
  return {
    performance:{now:()=>now},
    requestAnimationFrame(fn){frames.set(++id,fn);return id;},
    cancelAnimationFrame(key){frames.delete(key);},
    setTimeout(fn,delay){timers.set(++id,{fn,due:now+delay});return id;},
    clearTimeout(key){timers.delete(key);},
    tick(t,paint=true){
      now=t;
      if(paint)for(const fn of [...frames.values()])fn(now);
      for(const {fn,due} of [...timers.values()])if(due<=now)fn();
    },
    pending:()=>frames.size+timers.size,
  };
}

export default async function run(){
  const trace=[0,1,2,3,4,5],steps=[],drawn=[];
  let speed=1;
  const opts={duration:340,speed:()=>speed,onStep(n){steps.push(n);},paint(n,p){drawn.push([n,p]);}};
  const clock=fakeClock();
  const slow=playTimeline(trace,opts,clock);
  clock.tick(700);clock.tick(1560);clock.tick(2040);
  assert.deepEqual(steps,trace,'a delayed frame cannot skip simulation bookkeeping');
  assert.equal(clock.pending(),0,'one cycle ends at six tick durations without cumulative drift');
  await slow;
  assert.deepEqual(drawn.map(([n])=>n),[0,2,4]);
  steps.length=drawn.length=0;
  const fast=playTimeline(trace,opts,clock);
  clock.tick(2380);speed=4;clock.tick(2805);
  assert.equal(clock.pending(),0,'speed changes take effect in the same deployment');
  await fast;
  assert.deepEqual(steps,trace);
  steps.length=drawn.length=0;
  const paused=playTimeline(trace,opts,clock);
  clock.tick(3315,false);
  assert.equal(clock.pending(),0,'timer can finish a deployment when screen updates are suspended');
  await paused;
  assert.deepEqual(steps,trace);
  const controller=new AbortController();
  const stopped=playTimeline(trace,{...opts,signal:controller.signal},clock);
  controller.abort();
  assert.equal(clock.pending(),0);
  await stopped;
  steps.length=drawn.length=0;
  await playTimeline(trace,{...opts,duration:0},clock);
  assert.deepEqual(steps,trace);
  assert.equal(drawn.length,0);
}
