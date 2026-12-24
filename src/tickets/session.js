import { worldFromTicket } from '../core/world.js';
import { runCycle } from '../core/sim.js';
import { summarizeTrace } from '../core/trace.js';
import { solveTicketAsync } from './generator.js';

// Every retry, undo, resume and postmortem uses the same deployment log.
export function appendCycle(session, patch) {
  const before = session.world;
  if (before.status !== 'playing') throw new RangeError('Ticket already closed');
  const result = runCycle(before,patch?[{robotId:'r0',...patch}]:[]);
  if (patch) {
    const robot = before.robots[0];
    session.log.push({kind:'patch', version:robot.version+1, slot:patch.slot, from:robot.program[patch.slot], to:patch.op});
  }
  for(const {events} of result.trace) for(const event of events) {
    if(event.type==='erased') session.log.push({kind:'erased',slot:event.slot,op:event.op});
  }
  session.log.push({kind:'cycle',n:result.world.cycle,...summarizeTrace(result.trace,'r0')});
  session.world=result.world;
  session.history.push(patch);
  session.frames.push(...result.trace);
  return result;
}

export function startSession(ticket,run,restore=null) {
  const session={
    ticket,run,world:worldFromTicket(ticket),history:[],frames:[],log:[],
    elapsed:restore?.elapsed||0,startedAt:Date.now(),displayWorld:null,
    result:restore?.result||null,announcement:'',assisted:restore?.assisted===true,
  };
  for (const patch of restore?.history||[]) appendCycle(session,patch);
  return session;
}

export const elapsedTime = session => session.elapsed + Date.now() - session.startedAt;

export function rewindSession(session) {
  if(!['campaign','backlog'].includes(session.run.kind) || session.result || !session.history.length) return session;
  return startSession(session.ticket,session.run,{
    history:session.history.slice(0,-1),assisted:session.assisted,elapsed:elapsedTime(session),
  });
}

export async function findHint(session,onProgress) {
  if(!['campaign','backlog'].includes(session.run.kind) || session.world.status!=='playing')return null;
  const {ticket,history,world}=session;
  // A solution suffix remains optimal after a matching prefix. Otherwise
  // solve from the actual board, including filled holes, ports and erased ops.
  const matches=history.every((p,i)=>p===ticket.solution[i]||
    (p&&p.slot===ticket.solution[i]?.slot&&p.op===ticket.solution[i].op));
  let solution;
  if(matches) solution=ticket.solution.slice(history.length);
  else {
    const remaining = ticket.cycles-world.cycle;
    // Keep an off-script request bounded even on a low-memory tablet.
    // An interrupted search is not proof of failure and never costs a star.
    const limit=Symbol('hint-limit');
    try {
      const proof=await solveTicketAsync(ticket,{
        initialWorld:world,maxPatches:Math.min(3,remaining),preferredSolution:ticket.solution,
        onProgress(stats) {
          onProgress?.(stats);
          if(stats.cycles>16000)throw limit;
        },
      });
      solution=proof?.solution;
    }catch(error){
      if(error===limit)return {key:'hintLimit'};
      throw error;
    }
  }
  if(!solution?.length) return {key:'hintImpossible'};
  return solution[0]? {key:'hintSlot',slot:solution[0].slot}:{key:'hintSkip'};
}
