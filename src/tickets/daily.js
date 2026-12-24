import { GENERATOR_VERSION, generateTicket } from './generator.js';
import { validateTicket } from './ticket.js';

export const dailyTiers = Object.freeze([1, 2, 2, 3, 4]);
export const sprintTiers = Object.freeze([1, 1, 2, 2, 3, 3, 4, 4]);
export function dailySeed(date = new Date()) { return `daily-${new Date(date).toISOString().slice(0, 10)}`; }
export function ticketSeed(seed, index) { return `${seed}:${index}`; }

// Keep space for the non-reconstructible save. These are only deterministic
// puzzle copies and can be regenerated from a checkpoint's seed and tier.
const prefix=`hotfix.ticket.v${GENERATOR_VERSION}:`;
const limit=96;
export function trimTicketCache(storage,keep=limit) {
  if(typeof storage?.key!=='function'||typeof storage.removeItem!=='function')return 0;
  const keys=[];
  for(let i=0;i<storage.length;i++){
    const key=storage.key(i);
    if(/^hotfix\.ticket\.v\d+:[1-4]:/.test(key))keys.push(key);
  }
  const toDrop=keys.slice(0,Math.max(0,keys.length-keep));
  for(const key of toDrop)storage.removeItem(key);
  return toDrop.length;
}

export function readTicketCache(seed, tier, storage) {
  try {
    storage ??= globalThis.localStorage;
    const data = JSON.parse(storage?.getItem(`${prefix}${tier}:${seed}`) ?? 'null');
    return data?.seed===seed&&data.tier===tier&&data.generatorVersion===GENERATOR_VERSION&&validateTicket(data) ? data : null;
  } catch { return null; }
}

export function writeTicketCache(ticket, storage) {
  try {
    storage ??= globalThis.localStorage;
    if(storage?.length>=limit)trimTicketCache(storage,limit-1);
    storage?.setItem(`${prefix}${ticket.tier}:${ticket.seed}`, JSON.stringify(ticket));
  } catch { /* Private browsing and a full quota must not prevent playing. */ }
  return ticket;
}

export async function cachedTicket(seed, tier, options = {}) {
  return readTicketCache(seed, tier) ?? writeTicketCache(await generateTicket(seed, tier, options));
}

export function dailyTickets(date = new Date(), options = {}) {
  const seed = dailySeed(date);
  // Sequential generation yields to rendering instead of competing searches.
  return dailyTiers.reduce(async (previous, tier, index) => {
    const result = await previous;
    result.push(await cachedTicket(ticketSeed(seed, index), tier, options));
    return result;
  }, Promise.resolve([]));
}
