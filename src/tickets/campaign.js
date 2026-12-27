// The map and six opcodes are the whole puzzle. The short solutions below
// are verified against the exhaustive solver in tests/campaign.test.mjs.
// S starts facing east. X exit, # wall, o pit, c crate, * beacon,
// ^>v< conveyors, + clockwise plate, @ paired gates, ! instruction eraser.
import { KEY_TO_OP } from '../core/opcodes.js';

export const MISSIONS = [
  {
    key:'contact', code:'FFWFFW', cycles:1, solve:'3F',
    rows:[
      '########',
      '#...#..#',
      '#S....X#',
      '#..#...#',
      '########',
    ],
  },
  {
    key:'corner', code:'FFLFFW', cycles:1, solve:'3R',
    rows:[
      '#######',
      '#S..#.#',
      '#.#...#',
      '#..X..#',
      '#######',
    ],
  },
  {
    key:'repeat', code:'FBFWWW', cycles:2, solve:'2F -',
    rows:[
      '#########',
      '#..#..#.#',
      '#S.....X#',
      '#.#..#..#',
      '#########',
    ],
  },
  {
    key:'gap', code:'FFFRFF', cycles:2, solve:'2J',
    rows:[
      '########',
      '#..o..##',
      '#S.o...#',
      '#..o#..#',
      '##.o.X.#',
      '########',
    ],
  },
  {
    key:'bridge', code:'WFFLFF', cycles:2, solve:'4F -',
    rows:[
      '##########',
      '#..#oo.#.#',
      '#Sco....X#',
      '#.#.oo...#',
      '##########',
    ],
  },
  {
    key:'freight', code:'FFLFFW', cycles:2, solve:'3R 3L',
    rows:[
      '#########',
      '#...#...#',
      '#S.>>..##',
      '###oo.#.#',
      '#..oo...#',
      '#...#..X#',
      '#########',
    ],
  },
  {
    key:'signal', code:'FFLFFW', cycles:3, solve:'1J 5L -',
    rows:[
      '########',
      '#S..*.##',
      '#.#..o.#',
      '#.#..o.#',
      '#..X...#',
      '########',
    ],
  },
  {
    key:'spin', code:'FFWFLF', cycles:2, solve:'3J -',
    rows:[
      '########',
      '#S.+...#',
      '###.####',
      '#.#..#.#',
      '#..*..X#',
      '########',
    ],
  },
  {
    key:'gates', code:'FRFFFB', cycles:2, solve:'2F 2R',
    rows:[
      '##########',
      '#S.@##...#',
      '#...##@..#',
      '#.o.##.#.#',
      '#..###...#',
      '##..##..X#',
      '##########',
    ],
  },
  {
    key:'erase', code:'FFFRFF', cycles:3, solve:'- 1L 2F',
    rows:[
      '#########',
      '#S.!.*###',
      '#.###.###',
      '#..##!..#',
      '#..##..X#',
      '#########',
    ],
  },
  {
    key:'switch', code:'WBBFFJ', cycles:3, solve:'2F 1F 1L',
    rows:[
      '##########',
      '#S.>+##@.#',
      '#.#..##.##',
      '#..#.##c.#',
      '#..#*##o.#',
      '#..#@##.X#',
      '##########',
    ],
  },
  {
    key:'midnight', code:'FBFLFF', cycles:4, solve:'1J 2R - 2F',
    rows:[
      '###########',
      '#S..+##.@.#',
      '##.#.##!###',
      '#..#*##!!##',
      '#..#.##.###',
      '#..#@##.+.#',
      '##...##X..#',
      '###########',
    ],
  },
];

const deviceNames = { '+':'turntable', '@':'portal', '!':'laser' };
export const campaignSeed = index => `hf2-${String(index + 1).padStart(2,'0')}-${MISSIONS[index].key}`;
export const campaignIndex = seed => MISSIONS.findIndex((_, index) => campaignSeed(index) === seed);
export const missionTier = index => 1 + Math.floor(index / 3);
export const missionKey = index => `${missionTier(index)}:${campaignSeed(index)}`;

export function missionTicket(index) {
  const level = MISSIONS[index];
  if (!level) throw new RangeError('Unknown campaign mission');
  const w = level.rows[0].length, h = level.rows.length;
  const arena = { w, h, tiles:[], conveyors:[], crates:[], devices:[] };
  const beacons = [];
  let start, exit;
  level.rows.forEach((row, y) => {
    if (row.length !== w) throw new RangeError(level.key + ' map width');
    [...row].forEach((ch, x) => {
      const tile = { x, y };
      arena.tiles.push(ch === '#' ? 1 : ch === 'o' ? 2 : 0);
      if (ch === 'S') start = { ...tile, dir:1 };
      if (ch === 'X') exit = tile;
      if (ch === 'c') arena.crates.push(tile);
      if (ch === '*') beacons.push(tile);
      if ('^>v<'.includes(ch)) arena.conveyors.push([y*w+x, '^>v<'.indexOf(ch)]);
      if (deviceNames[ch]) arena.devices.push({ ...tile, kind:deviceNames[ch] });
    });
  });
  const solution = level.solve.split(' ').map(item => item === '-' ? null :
    { slot:Number(item[0])-1, op:KEY_TO_OP[item[1].toLowerCase()] });
  return {
    id:`HF-${String(index+1).padStart(2,'0')}`, seed:campaignSeed(index), tier:missionTier(index),
    arena, start, exit, beacons, requiredClaims:beacons.length, program:[...level.code].map(ch=>KEY_TO_OP[ch.toLowerCase()]),
    cycles:level.cycles, solution, par:solution.filter(Boolean).length, mission:index,
    titleKey:`mission.${level.key}`, briefKey:`brief.${level.key}`, generatorVersion:'campaign-1',
  };
}

export function campaignProgress(save) {
  const scores = MISSIONS.map((_, index) => save.progress.best[missionKey(index)]?.stars || 0);
  const next = scores.findIndex(score => !score);
  return { scores, next, solved:scores.filter(Boolean).length, stars:scores.reduce((a,b)=>a+b,0) };
}
