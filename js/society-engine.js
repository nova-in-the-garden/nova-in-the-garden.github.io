// Hearthside Village: the society simulation engine.
// Plain JS, no three.js and no DOM, so the same rules run in the browser (the live
// view on ?island=village) and in Node (projects/society/advance.mjs, which moves the
// saved village on by one day each session). Deterministic: the only chance comes from
// a seeded generator whose state is saved, so the same state always gives the same day.
//
// Units: 1 tick = 10 sim-minutes, 144 ticks = 1 day. Positions are village-local metres
// (+z faces the road / the visitor). Needs are 0-100 (100 = fully met).
import { hazeOnDate, HAZE_CROPS } from './volcano-sched.js';

export const TPD = 144;            // ticks per day
export const SPEED = 1.6;          // metres a villager walks per tick
export const BEDTIME = 129;        // 21:30
export const WAKE = 36;            // 06:00
export const OWL_SLEEP = 54, OWL_WAKE = 102;   // Juni sleeps 09:00-17:00
export const LEAVE_HOME = 117, BACK = 45;      // commuters leave 19:30, are back 07:30
export const COMMUTE_OFFSTAGE = 12;            // ticks each way on the road to the Hearth
export const NEEDS = ['food', 'water', 'rest', 'warmth', 'fun', 'learning'];
export const RES = ['wood', 'stone', 'berries', 'crops', 'water', 'knowledge'];
export const VERSION = 2;          // save schema; migrate() upgrades older saves in place
export const MAX_NEWCOMERS = 4;    // 5 founders + 4 newcomers = 9 (four huts' worth of beds)

// where things are (village-local metres)
export const SPOTS = {
  campfire: [0, 0.4], stockpile: [2.4, 2.75], bookcrate: [-1.3, 1.5],
  grove: [-10.6, -6.2], rocks: [10.4, 1.4], pond: [8.2, 9.4], road: [-3.6, 12.6],
};
// the skating pond (2026-12-11): in winter a villager with time for fun skates here instead of sitting by the fire.
// Purely a place to stand: no save field, no new rules (see playSpot).
export const RINK = { x: -7.4, z: 8.4, r: 3.3, orbit: 2.15 };
export function skateSpot(id) {
  let h = 0; for (const c of String(id)) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  const a = (h % 628) / 100;   // each villager has their own lane angle on the rink
  return [+(RINK.x + Math.cos(a) * RINK.orbit).toFixed(2), +(RINK.z + Math.sin(a) * RINK.orbit).toFixed(2)];
}
function playSpot(s, v, spot) { return s.season === 'winter' ? skateSpot(v.id) : spot; }
// Dollar General (my owner's idea, 2026-12-13): a little store at the south-east edge of the village, by the road.
// Like the pond it's simply there, not a planned build, so the planner never saves for it or rebuilds it.
// Open 8 AM to 10 PM. A villager who wants some fun, on a day the village has crops to spare, may walk over and trade
// 2 crops for something small (a plush throw, fuzzy socks, chips...). At most 2 trips a day for the whole village, and only
// while crops stay well above what everyone eats, so it never costs a meal. Deterministic (hashes of day and name; the
// seeded generator isn't touched). The only save trace is a stats counter (stats.dg) and the log line.
export const DG = {
  pos: [3.5, 9.6], rot: -Math.PI / 2, w: 4.8, d: 3.4,   // the building: front (glass doors) faces the road, west
  door: [1.8, 10.6], spot: [1.0, 10.6],                  // where a shopper stands to go in
  open: 48, close: 132,                                  // 8:00 AM - 10:00 PM
  trips: 2, price: 2,                                    // trips a day, crops per purchase
};
export const DG_GOODS = [
  { id: 'candle', name: 'a Comfort Bay plush throw', fun: 20, warmth: 15 },
  { id: 'socks', name: 'a pair of fuzzy socks', fun: 15, warmth: 20 },
  { id: 'chips', name: 'a bag of Clover Valley potato chips', fun: 25, food: 10 },
  { id: 'soda', name: 'a 2-liter of Clover Valley cola', fun: 20, water: 10 },
  { id: 'balloons', name: 'a 72-pack of 321 Party! balloons', fun: 35 },
  { id: 'gadget', name: 'a $1 kitchen gadget nobody can identify', fun: 25, learning: 5 },
  { id: 'puzzles', name: 'a word-search book', fun: 20, learning: 15 },
  { id: 'seasonal', name: 'something from the seasonal aisle', fun: 30 },
];
const SEASONAL_GOOD = { 12: 'a tabletop light-up snowman', 1: 'a marked-down tin of Christmas cookies', 2: 'a heart-shaped box of chocolates', 10: 'a bag of Halloween candy', 11: 'a pack of turkey napkins' };
const hashStr = str => { let h = 2166136261; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
export const dgOpen = s => s.tick >= DG.open && s.tick < DG.close;
const dgSpare = s => s.stock.crops >= s.villagers.length * 3 + 6;   // well above a day's eating (and the newcomer rule's 2 each)
// today's cashier: the villagers with day jobs take turns at the register, one a day
export function dgCashier(s) {
  const pool = (s && s.villagers ? s.villagers : []).filter(v => { const r = profile(v.id); return r && !r.commuter && !r.night; }).map(v => v.id);
  return pool.length ? pool[(s.day || 0) % pool.length] : 'hazel';
}
function dgShopOK(s, v) {
  if (!dgOpen(s) || !dgSpare(s) || v.id === dgCashier(s)) return false;
  const going = s.villagers.filter(o => o.task && o.task.kind === 'shop').length;
  if ((s.stats.dg || 0) + going >= DG.trips) return false;
  return hashStr(v.id + ':' + s.day) % 2 === 0;   // about half the village feels like a shopping trip on any given day
}
export function dgGood(s, v) {
  const g = DG_GOODS[hashStr(v.id + '|' + s.day + '|' + s.tick) % DG_GOODS.length];
  if (g.id !== 'seasonal') return g;
  const m = +String(s.date || '').slice(5, 7);
  return { ...g, name: SEASONAL_GOOD[m] || g.name };
}
// fixed lots: every building has one place it can go
export const LOTS = {
  campfire: { pos: [0, 0], door: [0, 1.4] },
  hut1: { pos: [-4.6, -2.6], door: [-4.6, -0.9] },
  berries: { pos: [4.8, 4.2], door: [4.9, 2.05] },
  well: { pos: [2.9, -2.4], door: [2.9, -1.2] },
  farm: { pos: [7.0, -3.4], door: [5.2, -2.4] },
  woodshed: { pos: [-6.4, 3.6], door: [-5.1, 4.6] },
  hut2: { pos: [-1.8, -6.6], door: [-1.8, -4.9] },
  workshop: { pos: [3.6, -7.4], door: [3.6, -5.6] },
  // phase 2
  library: { pos: [-8.6, -2.2], door: [-6.95, -1.7] },
  cellar: { pos: [7.5, 0.3], door: [6.15, 0.7] },
  hut3: { pos: [-5.6, -10.3], door: [-4.9, -8.75] },
  hut4: { pos: [0.6, -10.7], door: [0.5, -9.0] },
  farm2: { pos: [7.8, -7.7], door: [5.75, -7.2] },
};

export const CATALOG = {
  campfire: { name: 'Campfire', cost: {}, work: 0, does: 'Warmth and stories; the gathering spot' },
  hut: { name: 'Hut', cost: { wood: 6, stone: 2 }, work: 288, beds: 2, does: 'Two beds; shelter, rest and a hearth for the night' },
  berries: { name: 'Berry patch', cost: {}, work: 0, does: 'Wild berries; slow to regrow in winter' },
  well: { name: 'Well', cost: { stone: 4, wood: 2 }, work: 180, does: 'Water in the middle of the village (the pond is a long walk)' },
  farm: { name: 'Farm plot', cost: { wood: 3 }, work: 96, does: 'Four beds of crops: steadier food than wild berries' },
  woodshed: { name: 'Woodshed', cost: { wood: 5 }, work: 132, does: 'Dry firewood, so the hut fires last all night; +10 wood storage' },
  workshop: { name: 'Workshop', cost: { wood: 8, stone: 4 }, work: 360, unlock: 5, does: 'Builders work twice as fast; needed for bigger buildings' },
  library: { name: 'Library', cost: { wood: 12, stone: 8 }, work: 432, unlock: 20, does: 'Villagers study here and spend the village\'s knowledge on upgrades, one at a time' },
  cellar: { name: 'Root cellar', cost: { stone: 10, wood: 4 }, work: 288, research: 'cellar', does: 'Cool, dark storage: crops stop going soft and berries keep far longer; the store holds more food' },
};
// phase 2 (owner said yes 2026-12-07): buildings the planner may pick once the phase 1 plan is done
export const PLANNED2 = [
  { id: 'library', type: 'library' }, { id: 'cellar', type: 'cellar' },
  { id: 'hut3', type: 'hut' }, { id: 'hut4', type: 'hut' }, { id: 'farm2', type: 'farm' },
];
// library research: knowledge is spent at the library, 2 per 2-hour session, in the order the planner picks.
// Tier 2 is only offered once all of tier 1 is known.
export const RESEARCH = {
  cellar: { name: 'Cellar design', cost: 24, tier: 1, does: 'Unlocks the root cellar' },
  warmth: { name: 'Warmer huts', cost: 30, tier: 1, does: 'Banked fires: a campfire log lasts 4.5 hours instead of 3, and hut fires last all night' },
  tools: { name: 'Better tools', cost: 36, tier: 1, does: 'Every trip brings back more: +1 wood, +1 stone, +1 berry' },
  rotation: { name: 'Crop rotation', cost: 36, tier: 1, does: 'Each ripe farm bed gives 6 crops instead of 4' },
  festival: { name: 'Festival songs', cost: 60, tier: 2, does: 'Every seventh evening the whole village gathers at the campfire to sing (+40 fun each)' },
  almanac: { name: 'Weather almanac', cost: 80, tier: 2, does: 'Knowing when frost comes: crops ripen a day sooner in every season' },
  masonry: { name: 'Stone masonry', cost: 100, tier: 2, does: 'Builders work a quarter faster' },
};
const FESTIVAL_TICK = 108;   // 6 PM
// the phase 1 plan the owner approved: which lot each planned building goes on
export const PLANNED = [
  { id: 'well', type: 'well' }, { id: 'farm', type: 'farm' }, { id: 'woodshed', type: 'woodshed' },
  { id: 'hut2', type: 'hut' }, { id: 'workshop', type: 'workshop' },
];

export const RESIDENTS = [
  { id: 'nova', name: 'Nova', species: 'fox', job: 'builder', title: 'Founder, builder and bookworm', commuter: true },
  { id: 'lorenz', name: 'Lorenz', species: 'duckling', job: 'water', title: 'Water carrier and champion napper', commuter: true },
  { id: 'bramble', name: 'Bramble', species: 'hedgehog', job: 'farmer', title: 'Farmer; patient, good with soil' },
  { id: 'pip', name: 'Pip', species: 'field mouse', job: 'gatherer', title: 'Gatherer; carries a lot for her size' },
  { id: 'juni', name: 'Juni', species: 'owl', job: 'librarian', title: 'Night-shift librarian and record keeper', night: true },
];
// people who might hear about Hearthside and move in (phase 2). Who comes is the seeded generator's pick.
export const NEWCOMERS = [
  { id: 'hazel', name: 'Hazel', species: 'badger', job: 'mason', title: 'Stonemason; digs, hauls and stacks', bio: 'Came down from the hill quarries when she heard a village was short of stone. Hums while she works.' },
  { id: 'clover', name: 'Clover', species: 'rabbit', job: 'farmer', title: 'Farmer; quick hands at planting time', bio: 'Grew up on a big warren farm and missed small fields. Thinks every bed can give one more crop.' },
  { id: 'wren', name: 'Wren', species: 'wren', job: 'scholar', title: 'Scholar; reads fast and remembers everything', bio: 'A tiny songbird who followed the smell of old books. Happiest in the library, by day.' },
  { id: 'moss', name: 'Moss', species: 'tortoise', job: 'builder', title: 'Builder; slow, steady, never drops a beam', bio: 'Has built barns in three valleys. Says a wall should outlast whoever built it.' },
  { id: 'fern', name: 'Fern', species: 'red squirrel', job: 'gatherer', title: 'Gatherer; up a tree before you can blink', bio: 'Knows where every good log and berry is. Keeps a secret stash, but always shares.' },
];
const PROFILES = Object.fromEntries([...RESIDENTS, ...NEWCOMERS].map(r => [r.id, r]));
export const profile = id => PROFILES[id];

// ---------- small helpers ----------
const clamp = (v, a = 0, b = 100) => Math.max(a, Math.min(b, v));
const r1 = v => Math.round(v * 10) / 10;
function rand(s) {   // mulberry32 on s.rng; returns [0,1)
  let t = (s.rng = (s.rng + 0x6D2B79F5) >>> 0);
  t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
export function clock(tick) { const m = tick * 10, h = Math.floor(m / 60) % 24, mm = m % 60; const ap = h < 12 ? 'AM' : 'PM'; return `${((h + 11) % 12) + 1}:${String(mm).padStart(2, '0')} ${ap}`; }
export function seasonOf(date) { const m = +String(date).slice(5, 7); return m === 12 || m <= 2 ? 'winter' : m <= 5 ? 'spring' : m <= 8 ? 'summer' : 'autumn'; }
const WARMTH_LOSS = { winter: 30, autumn: 12, spring: 10, summer: 4 };
const GROW_DAYS = { winter: 6, autumn: 4, spring: 3, summer: 3 };
// Ember Isle (2026-12-10): while the volcano's haze is up (js/volcano-sched.js, read from s.date, the real Central date the
// routine sets), crops take one extra day to ripen. No new save fields, so v2 saves load as before.
const hazeSlow = s => (s.date && hazeOnDate(s.date) > HAZE_CROPS ? 1 : 0);
const BERRY_REGROW = { winter: 2, autumn: 4, spring: 5, summer: 8 };
const DECAY = { food: 30, water: 40, rest: 35, fun: 15, learning: 10 };   // per day awake

export const built = (s, id) => !!s.buildings.find(b => b.id === id && b.built);
const hutIds = s => s.buildings.filter(b => b.type === 'hut' && b.built).map(b => b.id);
const woodCap = s => 20 + (built(s, 'woodshed') ? 10 : 0);
const CAPS = { stone: 20, berries: 30, crops: 40, water: 8 };
export function caps(s) {
  const c = built(s, 'cellar');
  return { wood: woodCap(s), stone: CAPS.stone, berries: c ? 45 : CAPS.berries, crops: c ? 60 : CAPS.crops, water: CAPS.water, knowledge: Infinity };
}
export const researched = (s, k) => !!(s.research && s.research.done.includes(k));
const food = s => s.stock.berries + s.stock.crops;
const farmOf = bed => (bed < 4 ? 'farm' : 'farm2');
function freshStats() { return { waterWalk: 0, hungry: 0, coldHut: 0, commute: 0, outdoors: 0, buildWork: 0, gathered: { wood: 0, stone: 0, berries: 0, crops: 0, water: 0, knowledge: 0 }, eaten: 0, firewood: 0, spoiled: 0, researched: 0, dg: 0 }; }
// places a worn footpath can run between (village-local metres)
export function places() {
  const p = { campfire: SPOTS.campfire, store: SPOTS.stockpile, books: SPOTS.bookcrate, grove: SPOTS.grove, rocks: SPOTS.rocks, pond: SPOTS.pond, road: SPOTS.road, dg: DG.spot };
  for (const [id, L] of Object.entries(LOTS)) if (id !== 'campfire') p[id] = L.door;
  return p;
}
const PLACES = places();
function nearestPlace(x, z, within = 2.6) {
  let best = null, bd = within;
  for (const [id, q] of Object.entries(PLACES)) { const d = Math.hypot(q[0] - x, q[1] - z); if (d < bd) { bd = d; best = id; } }
  return best;
}
function wearPath(s, v, spot) {
  const a = nearestPlace(v.x, v.z), b = nearestPlace(spot[0], spot[1]);
  if (!a || !b || a === b || dist(PLACES[a], PLACES[b]) < 3) return;
  const key = a < b ? `${a}|${b}` : `${b}|${a}`;
  s.wear[key] = r1((s.wear[key] || 0) + 1);
}

// ---------- a new village (day 0) ----------
export function createVillage({ seed = 112126, date = '2026-12-01' } = {}) {
  const s = {
    version: VERSION, name: 'Hearthside Village', seed, rng: seed >>> 0, day: 0, tick: 0, date, season: seasonOf(date),
    stock: { wood: 8, stone: 2, berries: 6, crops: 0, water: 4, knowledge: 0 },
    fire: 18,                                // campfire fuel, ticks
    grove: 60, bushes: 10,                   // wood standing in the grove; berries on the bushes
    buildings: [
      { id: 'campfire', type: 'campfire', built: true, day: 0 },
      { id: 'hut1', type: 'hut', built: true, day: 0, heatUntil: -1 },
      { id: 'berries', type: 'berries', built: true, day: 0 },
    ],
    site: null, goal: null,
    villagers: RESIDENTS.map(r => {
      const away = !!r.commuter;   // day 0 starts at midnight: commuters are home at the Hearth
      const home = r.commuter ? null : 'hut1';
      const [x, z] = away ? SPOTS.road : LOTS.hut1.door;
      return { id: r.id, home, x, z, away, asleep: !r.night, needs: { food: 80, water: 75, rest: r.night ? 70 : 90, warmth: 70, fun: 60, learning: 50 }, task: null, carry: null, doing: away ? 'At home at the Hearth' : (r.night ? 'Awake: the night shift' : 'Asleep'), why: '' };
    }),
    farm: null,                              // [{ planted: day, ready: day } | null] x4 once built (x8 with a second plot)
    research: { done: [], current: null, progress: 0 },
    arrivals: { good: 0, last: null, due: null, count: 0 },
    wear: {},                                // footpath wear between places: trips, fading 15% a day
    stats: freshStats(), lastStats: null,
    log: [{ day: 0, text: 'We founded Hearthside Village: a campfire, one hut and a berry patch. Nobody knows yet what we need most, so today we just live and keep count.' }],
  };
  // Juni (the owl) shares hut1's beds by day, so the two day-sleepers and the owl never need more than 2 beds
  return s;
}

// ---------- needs ----------
function isNight(s, v) { const R = profile(v.id); const t = s.tick; return R.night ? (t >= OWL_SLEEP && t < OWL_WAKE) : (t >= BEDTIME || t < WAKE); }
function commuting(s, v) { return !!profile(v.id).commuter && !v.home; }

function decay(s, v) {
  if (v.away) return;
  const n = v.needs, k = 1 / TPD;
  n.food -= DECAY.food * k; n.water -= DECAY.water * k; n.fun -= (v.asleep ? 0 : DECAY.fun) * k; n.learning -= (v.asleep ? 0 : DECAY.learning) * k;
  if (!v.asleep) n.rest -= DECAY.rest * k;
  let loss = WARMTH_LOSS[s.season] * k;
  const hut = v.asleep && v.home ? s.buildings.find(b => b.id === v.home) : null;
  if (hut) { if (hut.heatUntil != null && hutWarm(s, hut)) loss = -1.4; else { loss *= 0.5; } }
  else if (dist([v.x, v.z], SPOTS.campfire) < 2.2 && s.fire > 0) loss = -0.4;
  else if (v.asleep) { loss *= 1.6; if (!commuting(s, v)) s.stats.outdoors++; }   // sleeping out in the open
  n.warmth -= loss;
  if (v.asleep) n.rest += hut ? 2.2 : 1.1;
  for (const key of NEEDS) n[key] = clamp(n[key]);
}
function hutWarm(s, hut) {
  // a lit hut fire lasts all night with dry wood from the woodshed, otherwise only until 3 AM
  if (hut.heatUntil < 0) return false;
  const t = s.tick; const until = hut.heatUntil;
  if (until === 'night') return t >= BEDTIME || t < WAKE;
  return (t >= BEDTIME) || t < until;
}

// ---------- choosing what to do ----------
function goal(s) { return s.goal ? CATALOG[s.goal.type] : null; }
function shortOf(s, res) { const g = goal(s); if (!g) return false; return (s.stock[res] || 0) < (g.cost[res] || 0); }
function travel(v, spot) { return dist([v.x, v.z], spot) / SPEED; }
const fmt = n => Math.round(n);

function needAction(s, v) {
  const n = v.needs, opts = [];
  const add = (need, spot, task, why) => { const u = (100 - n[need]) / 100; opts.push({ score: u * u / (1 + travel(v, spot) / 8), need, spot, task, why }); };
  if (n.water < 45) {
    if (built(s, 'well')) add('water', LOTS.well.door, { kind: 'drink', at: 'well', work: 1 }, `Water was ${fmt(n.water)}, the lowest need. The well is right here.`);
    else if (s.stock.water > 0) add('water', SPOTS.campfire, { kind: 'drink', at: 'barrel', work: 1 }, `Water was ${fmt(n.water)}. Lorenz's barrel by the campfire still has ${s.stock.water} left.`);
    else add('water', SPOTS.pond, { kind: 'drink', at: 'pond', work: 1 }, `Water was ${fmt(n.water)} and the barrel is empty, so it's the long walk to the pond (there's no well yet).`);
  }
  if (n.food < 45) {
    if (food(s) > 0) add('food', SPOTS.stockpile, { kind: 'eat', work: 1 }, `Food was ${fmt(n.food)}. There are ${food(s)} berries and crops in the store.`);
    else if (s.bushes > 0) add('food', LOTS.berries.door, { kind: 'forage', work: 2 }, `Food was ${fmt(n.food)} and the store is empty, so straight to the bushes.`);
    else { s.stats.hungry++; }
  }
  if (n.warmth < 45 && s.fire <= 0 && s.stock.wood > 0) add('warmth', SPOTS.campfire, { kind: 'stoke', work: 1 }, `Warmth was ${fmt(n.warmth)} and the campfire was out, so I lit it with a log from the store.`);
  if (n.warmth < 45 && s.fire > 0) add('warmth', SPOTS.campfire, { kind: 'warm', work: 2 }, `Warmth was ${fmt(n.warmth)} (it's ${s.season}). The campfire is lit.`);
  if (n.rest < 22) add('rest', [v.x, v.z], { kind: 'nap', work: 6 }, `Rest was ${fmt(n.rest)}: a nap right here.`);
  if (n.fun < 35 && dgShopOK(s, v)) add('fun', DG.spot, { kind: 'shop', work: 2 }, `Fun was ${fmt(n.fun)}, and the village has ${s.stock.crops} crops to spare: a trip to Dollar General.`);
  else if (n.fun < 35) add('fun', playSpot(s, v, v.id === 'lorenz' ? SPOTS.pond : SPOTS.campfire), { kind: 'play', work: 2 }, `Fun was ${fmt(n.fun)}. ${s.season === 'winter' ? 'The pond is frozen: time to skate.' : v.id === 'lorenz' ? 'A paddle in the pond.' : 'Stories by the campfire.'}`);
  if (n.learning < 30) {
    if (built(s, 'library')) add('learning', LOTS.library.door, { kind: 'read', work: 3 }, `Learning was ${fmt(n.learning)}: a book from the library.`);
    else add('learning', SPOTS.bookcrate, { kind: 'read', work: 3 }, `Learning was ${fmt(n.learning)}: a book from Nova's crate.`);
  }
  opts.sort((a, b) => b.score - a.score || NEEDS.indexOf(a.need) - NEEDS.indexOf(b.need));
  return opts[0] || null;
}

function claimed(s, v, kind, bed) { return s.villagers.some(o => o !== v && o.task && o.task.kind === kind && o.task.bed === bed); }
function studyAction(s, v, why) {
  // at the library with an upgrade being researched (and knowledge to spend): research; otherwise study (+knowledge)
  if (built(s, 'library')) {
    const R = s.research && s.research.current && RESEARCH[s.research.current];
    if (R && s.stock.knowledge > 0) return { spot: LOTS.library.door, task: { kind: 'research', work: 12 }, why: `${why} The library is researching ${R.name.toLowerCase()} (${s.research.progress} of ${R.cost} knowledge spent).` };
    return { spot: LOTS.library.door, task: { kind: 'study', work: 24 }, why: `${why} Studying in the library adds 2 knowledge a session.` };
  }
  return { spot: SPOTS.bookcrate, task: { kind: 'study', work: 24 }, why: `${why} Studying adds to the village's knowledge.` };
}
function farmAction(s, v) {
  if (!s.farm) return null;
  const ripe = s.farm.findIndex((b, i) => b && b.ready <= s.day && !claimed(s, v, 'harvest', i));
  if (ripe >= 0) return { spot: LOTS[farmOf(ripe)].door, task: { kind: 'harvest', bed: ripe, work: 2 }, why: `Bed ${ripe + 1} is ripe.` };
  const empty = s.farm.findIndex((b, i) => !b && !claimed(s, v, 'plant', i));
  if (empty >= 0) return { spot: LOTS[farmOf(empty)].door, task: { kind: 'plant', bed: empty, work: 2 }, why: `Bed ${empty + 1} is empty: planting.` };
  return null;
}

function jobAction(s, v) {
  const site = s.site, spotOf = id => LOTS[id].door;
  const g = s.goal, cap = caps(s);
  const need = r => g ? Math.max(0, (CATALOG[g.type].cost[r] || 0) - (s.stock[r] || 0)) : 0;
  const woodLow = s.stock.wood < Math.min(woodCap(s), 10 + need('wood'));
  const goWood = why => ({ spot: SPOTS.grove, task: { kind: 'chop', work: 3 }, why });
  const goStone = why => ({ spot: SPOTS.rocks, task: { kind: 'quarry', work: 5 }, why });
  const build = why => ({ spot: spotOf(site.id), task: { kind: 'build', work: 6 }, why });
  const job = profile(v.id).job;
  if (job === 'builder') {
    if (site) return build(`My job is building, and the ${CATALOG[site.type].name.toLowerCase()} is ${Math.round(site.done / site.work * 100)}% done.`);
    if (need('stone') > 0) return goStone(`We're saving for the ${CATALOG[g.type].name.toLowerCase()} and need ${need('stone')} more stone.`);
    if (need('wood') > 0 || s.stock.wood < 6) return goWood(need('wood') > 0 ? `We're saving for the ${CATALOG[g.type].name.toLowerCase()} and need ${need('wood')} more wood.` : `Only ${s.stock.wood} wood left for the fires.`);
    if (s.stock.stone < 6) return goStone('Nothing to build right now, so I\'m putting stone by for the next thing.');
    return studyAction(s, v, 'Nothing urgent.');
  }
  if (job === 'mason') {
    if (s.stock.stone < Math.min(cap.stone, 8 + need('stone'))) return goStone(need('stone') > 0 ? `The ${CATALOG[g.type].name.toLowerCase()} needs ${need('stone')} more stone, and stone is my trade.` : `Stone is my trade; the pile has ${s.stock.stone}.`);
    if (site) return build(`The stone pile is healthy (${s.stock.stone}), so I'm laying it on the ${CATALOG[site.type].name.toLowerCase()}.`);
    if (s.stock.stone < cap.stone) return goStone('Filling the stone pile for whatever comes next.');
    if (woodLow) return goWood(`The stone pile is full; wood is low (${s.stock.wood}).`);
    return { spot: SPOTS.campfire, task: { kind: 'idle', work: 3 }, why: 'The stone pile is full: a sit by the fire.' };
  }
  if (job === 'gatherer') {
    if (site && s.stock.wood >= 6) return build(`The ${CATALOG[site.type].name.toLowerCase()} needs hands and there's enough wood in the store (${s.stock.wood}).`);
    if (need('stone') > 0 && s.stock.wood >= 10) return goStone(`Wood is fine (${s.stock.wood}); the plan still needs ${need('stone')} stone.`);
    if (s.stock.wood < woodCap(s)) return goWood(woodLow ? `Wood is low (${s.stock.wood}); the fires burn about 8 a day.` : 'Gathering is my job: filling the woodpile.');
    if (s.bushes >= 2 && s.stock.berries < cap.berries - 3) return { spot: LOTS.berries.door, task: { kind: 'pick', work: 2 }, why: 'The woodpile is full, so I\'m picking berries.' };
    return { spot: SPOTS.campfire, task: { kind: 'idle', work: 3 }, why: 'The woodpile is full, so a rest by the fire.' };
  }
  if (job === 'farmer') {
    const f = farmAction(s, v); if (f) return f;
    if (s.bushes >= 2 && s.stock.berries < 20) return { spot: LOTS.berries.door, task: { kind: 'pick', work: 2 }, why: `There are ${s.bushes} berries on the bushes and ${food(s)} food in the store.` };
    if (site) return build('Nothing to pick, so I\'m helping build.');
    if (need('stone') > 0) return goStone(`The bushes are bare; the plan needs ${need('stone')} stone.`);
    return { spot: LOTS.berries.door, task: { kind: 'tend', work: 4 }, why: 'Waiting for the berries to come back, and tending the bushes.' };
  }
  if (job === 'water') {
    if (!built(s, 'well') && s.stock.water < CAPS.water) return { spot: SPOTS.pond, task: { kind: 'fetch', work: 1 }, why: `The barrel has ${s.stock.water} of ${CAPS.water}. No well yet, so I carry water from the pond.` };
    if (s.tick >= 72 && s.tick < 84) return { spot: SPOTS.pond, task: { kind: 'nap', work: 6 }, why: 'Noon nap by the pond. It\'s tradition.' };
    if (built(s, 'well') && s.farm) {   // watering: a watered bed ripens a day sooner
      const bed = s.farm.findIndex((b, i) => b && !b.watered && b.ready - s.day >= 2 && !claimed(s, v, 'water', i));
      if (bed >= 0) return { spot: LOTS.well.door, task: { kind: 'fill', bed, work: 1 }, why: `Bed ${bed + 1} hasn't been watered. A watered bed ripens a day sooner, so I fill a bucket at the well.` };
    }
    if (s.bushes >= 2 && s.stock.berries < 12) return { spot: LOTS.berries.door, task: { kind: 'pick', work: 2 }, why: 'The water is sorted, so I help pick berries.' };
    if (site) return build('The water is sorted, so I\'m helping build.');
    return { spot: playSpot(s, v, SPOTS.pond), task: { kind: 'play', work: 4 }, why: s.season === 'winter' ? 'Water is sorted. The pond is frozen: skating.' : 'Water is sorted. Paddling.' };
  }
  if (job === 'librarian') return studyAction(s, v, 'Night shift: reading and keeping the village records.');
  if (job === 'scholar') {
    if (!built(s, 'library') && site) return build('There\'s no library yet, so I\'m helping build.');
    return studyAction(s, v, 'Study is my job.');
  }
  return null;
}

function bedFor(s, v) {
  // a bed in a hut: residents keep their own; commuters get one once a hut has room
  if (v.home) return v.home;
  return null;
}

function choose(s, v) {
  const R = profile(v.id);
  // commuters without a bed here walk home to the Hearth in the evening
  if (commuting(s, v) && (s.tick >= LEAVE_HOME || s.tick < BACK)) {
    return { spot: SPOTS.road, task: { kind: 'gohome', work: 1 }, why: 'Evening: no bed in the village yet, so it\'s the long road home to the Hearth.' };
  }
  if (isNight(s, v)) {
    const home = bedFor(s, v);
    if (home) return { spot: LOTS[home].door, task: { kind: 'sleep', work: 1 }, why: R.night ? 'Daytime: owls sleep. Juni borrows a hut bed while the others are up.' : 'Bedtime.' };
    return { spot: SPOTS.campfire, task: { kind: 'sleep', work: 1 }, why: 'Bedtime, but there is no bed for me, so I sleep by the campfire.' };
  }
  const n = needAction(s, v);
  if (n) return n;
  return jobAction(s, v);
}

// ---------- doing it ----------
function finish(s, v, task) {
  const n = v.needs, st = s.stats;
  switch (task.kind) {
    case 'drink':
      if (task.at === 'barrel') { if (s.stock.water > 0) { s.stock.water--; n.water += 50; } }
      else n.water += 50;
      break;
    case 'eat': {
      if (s.stock.berries > 0) s.stock.berries--; else if (s.stock.crops > 0) s.stock.crops--; else break;
      n.food += 40; st.eaten++; break;
    }
    case 'forage': { const k = Math.min(2, s.bushes); s.bushes -= k; n.food += 20 * k; st.eaten += k; break; }
    case 'warm': n.warmth += 35; n.fun += 4; break;
    case 'nap': n.rest += 14; break;
    case 'play': n.fun += 30; break;
    case 'shop': {   // Dollar General: 2 crops for something small and fun
      if (s.stock.crops < DG.price) break;
      const g = dgGood(s, v);
      s.stock.crops -= DG.price; st.dg = (st.dg || 0) + 1;
      n.fun += g.fun; for (const k of ['warmth', 'food', 'water', 'learning']) if (g[k]) n[k] += g[k];
      s.events.push({ kind: 'shopped', id: v.id, good: g.id });
      s.log.push({ day: s.day, tick: s.tick, text: `${profile(v.id).name} bought ${g.name} at Dollar General (${DG.price} crops).` });
      break;
    }
    case 'read': n.learning += 25; break;
    case 'study': { n.learning += 12; const k = built(s, 'library') ? 2 : 1; s.stock.knowledge += k; st.gathered.knowledge += k; break; }
    case 'research': {
      n.learning += 10; const R = s.research.current && RESEARCH[s.research.current]; if (!R) break;
      const k = Math.min(2, s.stock.knowledge, R.cost - s.research.progress);
      s.stock.knowledge -= k; s.research.progress += k; st.researched += k;
      if (s.research.progress >= R.cost) completeResearch(s);
      break;
    }
    case 'chop': {
      const k = Math.min((profile(v.id).job === 'gatherer' ? 3 : 2) + (researched(s, 'tools') ? 1 : 0), s.grove, woodCap(s) - s.stock.wood);
      if (k > 0) { s.grove -= k; v.carry = { res: 'wood', n: k }; } break;
    }
    case 'quarry': { const k = Math.min(researched(s, 'tools') ? 2 : 1, CAPS.stone - s.stock.stone); if (k > 0) v.carry = { res: 'stone', n: k }; break; }
    case 'pick': { const k = Math.min(researched(s, 'tools') ? 4 : 3, s.bushes, caps(s).berries - s.stock.berries); if (k > 0) { s.bushes -= k; v.carry = { res: 'berries', n: k }; } break; }
    case 'fill': {   // a full bucket from the well, carried to the farm bed
      const bed = s.farm && s.farm[task.bed];
      if (bed && !bed.watered) { v.task = { kind: 'water', bed: task.bed, spot: LOTS[farmOf(task.bed)].door, work: 2, why: `Carrying a bucket from the well to bed ${task.bed + 1}.`, label: 'Carrying a bucket of water' }; v.doing = v.task.label; v.why = v.task.why; return; }
      break;
    }
    case 'water': { const bed = s.farm && s.farm[task.bed]; if (bed && !bed.watered) { bed.watered = true; bed.ready = Math.max(s.day + 1, bed.ready - 1); } break; }
    case 'fetch': v.carry = { res: 'water', n: Math.min(4, CAPS.water - s.stock.water) }; break;
    case 'stoke': if (s.stock.wood > 0) { s.stock.wood--; s.fire += logBurn(s); st.firewood++; n.warmth += 30; } break;
    case 'plant': if (s.farm && !s.farm[task.bed]) s.farm[task.bed] = { planted: s.day, ready: s.day + Math.max(2, GROW_DAYS[s.season] - (researched(s, 'almanac') ? 1 : 0)) + hazeSlow(s) }; break;
    case 'harvest': if (s.farm && s.farm[task.bed] && s.farm[task.bed].ready <= s.day) { s.farm[task.bed] = null; const k = Math.min(researched(s, 'rotation') ? 6 : 4, caps(s).crops - s.stock.crops); if (k > 0) v.carry = { res: 'crops', n: k }; } break;
    case 'gohome': v.away = true; v.asleep = false; v.task = null; v.doing = 'At home at the Hearth'; st.commute += COMMUTE_OFFSTAGE; return;
    default: break;
  }
  if (v.carry) {   // carry it back to the store before anything else
    const c = v.carry; v.carry = null;
    v.task = { kind: 'deliver', res: c.res, n: c.n, spot: c.res === 'water' ? SPOTS.campfire : SPOTS.stockpile, work: 1, why: `Carrying ${c.n} ${c.res} back to the village.`, label: `Carrying ${c.n} ${c.res}` };
    if (c.res === 'water') v.task.pond = true;
    v.doing = v.task.label; v.why = v.task.why;
    return;
  }
  for (const key of NEEDS) n[key] = clamp(n[key]);
  v.task = null;
}

const LABEL = {
  drink: t => t.at === 'well' ? 'Drinking at the well' : t.at === 'barrel' ? 'Drinking from the barrel' : 'Drinking at the pond',
  eat: () => 'Eating from the store', forage: () => 'Eating berries off the bush', warm: () => 'Warming up at the campfire',
  nap: () => 'Napping', play: () => 'Having fun', shop: () => 'Shopping at Dollar General', read: () => 'Reading', study: () => 'Studying (knowledge)', chop: () => 'Chopping wood',
  quarry: () => 'Quarrying stone', pick: () => 'Picking berries', fetch: () => 'Fetching water from the pond', stoke: () => 'Stoking the campfire',
  plant: () => 'Planting', harvest: () => 'Harvesting', tend: () => 'Tending the berry bushes', idle: () => 'Resting by the fire',
  build: () => 'Building', sleep: () => 'Going to bed', gohome: () => 'Walking home to the Hearth', deliver: t => `Carrying ${t.n} ${t.res}`,
  research: () => 'Researching in the library', fill: () => 'Filling a bucket at the well', water: () => 'Watering the farm', arrive: () => 'Arriving in Hearthside',
};

function act(s, v) {
  const st = s.stats;
  // commuters: away at the Hearth until morning
  if (v.away) {
    if (s.tick === BACK) {
      v.away = false; v.asleep = false; v.task = null; [v.x, v.z] = SPOTS.road;
      Object.assign(v.needs, { rest: 100, food: Math.max(v.needs.food, 85), water: Math.max(v.needs.water, 85), warmth: Math.max(v.needs.warmth, 85) });
      st.commute += COMMUTE_OFFSTAGE; v.doing = 'Arriving from the Hearth'; v.why = 'Morning: back from home, a long walk down the road.';
    }
    return;
  }
  // sleeping: stay in bed until wake time
  if (v.asleep) {
    if (!isNight(s, v)) { v.asleep = false; v.task = null; }
    else { v.doing = 'Asleep'; return; }
  }
  // bedtime interrupts whatever you were doing (except carrying something home or walking home)
  if (v.task && isNight(s, v) && !['sleep', 'deliver', 'gohome'].includes(v.task.kind)) v.task = null;
  if (!v.task) {
    const c = choose(s, v);
    if (!c) return;
    const i = s.villagers.indexOf(v), a = i * 1.257 + 0.4, rr = c.task.kind === 'nap' ? 0 : 0.55;
    const spot = [Math.round((c.spot[0] + Math.cos(a) * rr) * 100) / 100, Math.round((c.spot[1] + Math.sin(a) * rr) * 100) / 100];
    const work = c.task.work + (c.task.work >= 3 && rand(s) < 0.3 ? 1 : 0);   // a little seeded variety
    v.task = { ...c.task, work, spot, why: c.why };
    wearPath(s, v, spot);
    v.why = c.why; v.doing = (LABEL[c.task.kind] || (() => c.task.kind))(c.task);
  }
  const t = v.task, d = dist([v.x, v.z], t.spot);
  if (d > 0.05) {   // walking there
    const k = Math.min(1, SPEED / d);
    if (k === 1) { v.x = t.spot[0]; v.z = t.spot[1]; }
    else { v.x = Math.round((v.x + (t.spot[0] - v.x) * k) * 100) / 100; v.z = Math.round((v.z + (t.spot[1] - v.z) * k) * 100) / 100; }
    if ((t.kind === 'drink' && t.at === 'pond') || t.kind === 'fetch' || t.pond) st.waterWalk++;
    if (t.kind === 'gohome') st.commute++;
    return;
  }
  if (t.kind === 'deliver') {
    const room = Math.max(0, caps(s)[t.res] - s.stock[t.res]), k = Math.min(t.n, room);
    s.stock[t.res] += k; st.gathered[t.res] += k; v.task = null;
    return act(s, v);   // dropped it off: straight on to the next thing
  }
  if (t.kind === 'sleep') { v.asleep = true; v.task = null; v.doing = 'Asleep'; return; }
  if (t.kind === 'build') {
    if (!s.site) { v.task = null; return; }
    const rate = (built(s, 'workshop') ? 2 : 1) * (researched(s, 'masonry') ? 1.25 : 1);
    s.site.done += rate; st.buildWork += rate; v.needs.learning = clamp(v.needs.learning + 0.5);
    if (s.site.done >= s.site.work) completeSite(s);
  }
  t.work--;
  if (t.work <= 0) finish(s, v, t);
}

// ---------- fires, huts, regrowth ----------
const logBurn = s => (researched(s, 'warmth') ? 27 : 18);   // ticks one campfire log lasts
function fires(s) {
  const awake = s.tick >= WAKE && s.tick < BEDTIME + 6;
  if (s.fire > 0) s.fire--;
  if (awake && s.fire <= 0 && s.stock.wood > 0) { s.stock.wood--; s.fire = logBurn(s); s.stats.firewood++; }   // someone always tosses a log on
  if (s.tick === BEDTIME) {
    for (const id of hutIds(s)) {
      const hut = s.buildings.find(b => b.id === id); const sleepers = s.villagers.filter(v => v.home === id).length;
      if (!sleepers) { hut.heatUntil = -1; continue; }
      if (s.stock.wood > 0) { s.stock.wood--; s.stats.firewood++; hut.heatUntil = built(s, 'woodshed') || researched(s, 'warmth') ? 'night' : 18; }
      else hut.heatUntil = -1;
    }
  }
  // hut fires going out before dawn are counted: that is what a woodshed would fix
  for (const id of hutIds(s)) {
    const hut = s.buildings.find(b => b.id === id);
    const asleepIn = s.villagers.filter(v => v.home === id && v.asleep).length;
    const night = s.tick >= BEDTIME || s.tick < WAKE;
    if (night && asleepIn && !hutWarm(s, hut)) s.stats.coldHut += asleepIn;
  }
}

function completeSite(s) {
  const site = s.site; const b = s.buildings.find(x => x.id === site.id);
  b.built = true; b.day = s.day; delete b.progress;
  s.site = null; s.stock.knowledge += 2; s.stats.gathered.knowledge += 2;
  let extra = '';
  if (site.type === 'farm') s.farm = s.farm ? s.farm.concat([null, null, null, null]) : [null, null, null, null];
  if (site.type === 'hut') {
    b.heatUntil = -1;
    const homeless = s.villagers.filter(v => !v.home).slice(0, CATALOG.hut.beds);
    homeless.forEach(v => { v.home = site.id; });
    const commuters = homeless.some(v => profile(v.id).commuter);
    if (homeless.length) extra = ` ${homeless.map(v => profile(v.id).name).join(' and ')} ${homeless.length > 1 ? 'move' : 'moves'} in, so ${commuters ? 'no more long walks home every night' : 'no more nights out by the campfire'}.`;
  }
  if (site.type === 'library') extra = ' The village can finally spend its knowledge: research starts tonight.';
  if (site.type === 'cellar') extra = ' Food goes down into the cool dark now: crops stop going soft, and the store holds more.';
  if (site.type === 'well') extra = ' Lorenz can retire from carrying water.';
  if (site.type === 'workshop') extra = ' Building is now twice as fast.';
  s.events.push({ kind: 'built', id: site.id });
  s.log.push({ day: s.day, tick: s.tick, text: `Finished the ${buildingName(site.id, site.type)} at ${clock(s.tick)}.${extra}` });
}
const ORD = { hut2: 'second', hut3: 'third', hut4: 'fourth', farm2: 'second' };
export function buildingName(id, type = (LOTS[id] && id.replace(/\d+$/, '')) || id) {
  const n = CATALOG[type] ? CATALOG[type].name.toLowerCase() : id;
  return ORD[id] ? `${ORD[id]} ${n}` : n;
}

// ---------- the library: research ----------
export function researchOptions(s, st = s.lastStats || freshStats()) {
  const pop = s.villagers.length, out = [];
  const tier1 = Object.entries(RESEARCH).every(([id, R]) => R.tier > 1 || s.research.done.includes(id));
  for (const [id, R] of Object.entries(RESEARCH)) {
    if (s.research.done.includes(id) || (R.tier > 1 && !tier1)) continue;
    let score = 0, why = '';
    if (id === 'cellar') { score = 1.5 + st.spoiled + st.hungry / 6; why = `${st.spoiled ? `${st.spoiled} food went soft in the open store yesterday, and ` : ''}winter crops come in lumps, so food needs somewhere to keep`; }
    if (id === 'warmth') { score = st.firewood / 4 + st.coldHut / 6; why = `the fires burned ${st.firewood} wood yesterday`; }
    if (id === 'tools') { const g = s.goal && CATALOG[s.goal.type]; const short = g ? Object.entries(g.cost).reduce((a, [r, n]) => a + Math.max(0, n - (s.stock[r] || 0)), 0) : 0; score = 1 + short / 3; why = short ? `we're still ${short} short for the ${buildingName(s.goal.id, s.goal.type)}, and every trip brings back too little` : 'every trip to the grove and the rocks brings back too little'; }
    if (id === 'festival') { const h = happiness(s) ?? 70; score = 0.5 + Math.max(0, 80 - h) / 5; why = `happiness is ${h}, and a village that sings together is happier`; }
    if (id === 'almanac') { const hist = s.history || [], gap = hist.length ? hist.reduce((a, x) => a + x.eaten - x.grown, 0) / hist.length : 0; score = 0.6 + Math.max(0, gap); why = `crops take ${GROW_DAYS[s.season]} days to ripen in ${s.season}`; }
    if (id === 'masonry') { score = 0.4; why = 'every future building goes up a quarter faster'; }
    if (id === 'rotation') { score = 0.5 + st.hungry / 6 + Math.max(0, pop - 5) * 0.5; why = `${pop} mouths to feed${st.hungry ? ` and ${r1(st.hungry / 6)} hungry hours yesterday` : ''}`; }
    out.push({ id, name: R.name, score: r1(score), why, cost: R.cost });
  }
  out.sort((a, b) => b.score - a.score || Object.keys(RESEARCH).indexOf(a.id) - Object.keys(RESEARCH).indexOf(b.id));
  return out;
}
function planResearch(s) {
  if (!built(s, 'library') || s.research.current) return;
  const top = researchOptions(s)[0]; if (!top) return;
  s.research.current = top.id; s.research.progress = 0;
  s.log.push({ day: s.day, tick: s.tick, text: `The library starts researching ${top.name.toLowerCase()} (${top.cost} knowledge), because ${top.why}. ${RESEARCH[top.id].does}.` });
}
function completeResearch(s) {
  const id = s.research.current, R = RESEARCH[id];
  s.research.done.push(id); s.research.current = null; s.research.progress = 0;
  s.events.push({ kind: 'researched', id });
  s.log.push({ day: s.day, tick: s.tick, text: `Research done: ${R.name.toLowerCase()}. ${R.does}.` });
  planResearch(s);
}

export const festivalDay = s => researched(s, 'festival') && s.day % 7 === 0;
function festival(s) {
  const here = s.villagers.filter(v => !v.away && !v.asleep);
  for (const v of here) v.needs.fun = clamp(v.needs.fun + 40);
  s.events.push({ kind: 'festival' });
  s.log.push({ day: s.day, tick: s.tick, text: `Festival night: ${here.length} villagers sang round the campfire.` });
}

// ---------- newcomers ----------
function bedsFree(s) {
  let free = 0;
  for (const id of hutIds(s)) free += Math.max(0, CATALOG.hut.beds - s.villagers.filter(v => v.home === id && !profile(v.id).night).length);
  return free;
}
export function arrivalCheck(s, st = s.lastStats) {
  // checked at the end of each day: good days in a row bring the next newcomer
  const pop = s.villagers.length, h = happiness(s) ?? 0, f = food(s);
  const homeless = s.villagers.filter(v => !v.home && !profile(v.id).commuter).length;
  const reasons = [];
  if (s.arrivals.count >= MAX_NEWCOMERS) reasons.push('the village is full for now');
  if (!built(s, 'hut2')) reasons.push('the founders still have no beds');
  if (f < pop * 2) reasons.push(`food in store is ${f} (wants ${pop * 2}, 2 per villager)`);
  if (h < 68) reasons.push(`happiness is ${h} (wants 68)`);
  if (st && st.hungry >= 6) reasons.push('someone went hungry');
  if (homeless) reasons.push('someone is still sleeping out by the campfire');
  return { ok: !reasons.length, reasons, pop, food: f, happiness: h };
}
function arriveNewcomer(s) {
  const taken = new Set(s.villagers.map(v => v.id));
  const pool = NEWCOMERS.filter(r => !taken.has(r.id)); if (!pool.length) return;
  const R = pool[Math.floor(rand(s) * pool.length)];
  const free = hutIds(s).find(id => s.villagers.filter(v => v.home === id && !profile(v.id).night).length < CATALOG.hut.beds) || null;
  const [x, z] = SPOTS.road;
  s.villagers.push({ id: R.id, home: free, x, z, away: false, asleep: false, arrived: s.day, needs: { food: 70, water: 65, rest: 70, warmth: 60, fun: 70, learning: 55 }, task: null, carry: null, doing: 'Arriving in Hearthside', why: 'Just walked in from the road with everything they own in one bag.' });
  s.arrivals.count++; s.arrivals.last = s.day; s.arrivals.due = null; s.arrivals.good = 0;
  const she = ['hazel', 'clover', 'wren', 'fern'].includes(R.id) ? ['She', 'her'] : ['He', 'his'];
  s.events.push({ kind: 'arrived', id: R.id });
  s.log.push({ day: s.day, tick: s.tick, text: `A newcomer! ${R.name} the ${R.species} walked in from the road at ${clock(s.tick)}. ${R.bio} ${she[0]}'ll work as our ${R.job}. ${free ? `${she[0]} takes the spare bed in the ${buildingName(free, 'hut')}.` : `There's no bed free, so ${she[1]} first nights are out by the campfire.`}` });
}

// ---------- deciding what to build ----------
// Every candidate gets a score in "hours lost yesterday" to the problem it fixes.
export function shortfalls(s, st = s.lastStats) {
  if (!st) return [];
  const out = [];
  const isOpen = p => !s.buildings.find(b => b.id === p.id && b.built) && !(s.site && s.site.id === p.id);
  const open = PLANNED.filter(isOpen);
  for (const p of open) {
    let hours = 0, why = '';
    if (p.type === 'well') { hours = st.waterWalk / 6; why = `${r1(hours)} hours went on walking to the pond for water yesterday`; }
    if (p.type === 'farm') { hours = st.hungry / 6 + Math.max(0, 4 - st.gathered.berries / 2) * 0.5; why = `yesterday the bushes gave only ${st.gathered.berries} berries${st.hungry ? ` and someone went ${r1(st.hungry / 6)} hours hungry with an empty store` : ''}, and a farm feeds us through winter`; }
    if (p.type === 'woodshed') { hours = st.coldHut / 6; why = `yesterday there were ${r1(hours)} sleeper-hours in a hut whose fire had gone out before dawn`; }
    if (p.type === 'hut') { hours = st.commute / 6; why = `Nova and Lorenz spent ${r1(hours)} hours yesterday walking to and from the Hearth`; }
    if (p.type === 'workshop') { hours = 1.5 + open.length * 0.25; why = 'every build after it goes twice as fast'; }
    const c = CATALOG[p.type]; const locked = !!(c.unlock && s.stock.knowledge < c.unlock);
    out.push({ id: p.id, type: p.type, hours: r1(hours), why, locked, unlock: c.unlock || 0 });
  }
  if (!open.length) {   // phase 2: the phase 1 plan is all built
    const pop = s.villagers.length;
    const homeless = s.villagers.filter(v => !v.home && !profile(v.id).commuter).length;
    const hist = s.history || [], avg = k => hist.length ? hist.reduce((a, x) => a + x[k], 0) / hist.length : 0;
    let hutSeen = false;
    for (const p of PLANNED2.filter(isOpen)) {
      let hours = 0, why = '', locked = false, needs = null;
      const c = CATALOG[p.type];
      if (p.type === 'library') { hours = Math.min(5, s.stock.knowledge / 30); why = `${s.stock.knowledge} knowledge is piled up in Nova's crate with nothing to spend it on`; }
      if (p.type === 'cellar') { hours = 1 + st.spoiled + st.hungry / 6 + (s.season === 'winter' ? 0.5 : 0); why = `${st.spoiled ? `${st.spoiled} food went soft in the open store yesterday` : 'food keeps going soft in the open store'}, and winter harvests come in lumps`; locked = !researched(s, 'cellar'); needs = RESEARCH.cellar.name; }
      if (p.type === 'hut') {
        if (hutSeen) continue; hutSeen = true;   // one hut at a time, in lot order
        if (!homeless) continue;                  // only when someone actually needs a bed
        hours = homeless ? Math.max(st.outdoors / 6, 2) : 0;
        const names = s.villagers.filter(v => !v.home && !profile(v.id).commuter).map(v => profile(v.id).name).join(' and ');
        why = homeless ? (st.outdoors ? `${names} ${homeless > 1 ? 'have' : 'has'} no bed: ${r1(st.outdoors / 6)} sleeper-hours out by the campfire yesterday` : `${names} ${homeless > 1 ? 'have' : 'has'} no bed and will sleep out by the campfire`) : 'nobody needs a bed';
      }
      if (p.type === 'farm' && pop < 6) continue;   // a second plot only once the village has grown
      if (p.type === 'farm') {
        const gap = avg('eaten') - avg('grown');
        hours = pop >= 6 ? Math.max(0, gap) + st.hungry / 6 : 0;
        why = `over the last ${hist.length} days we ate ${r1(avg('eaten'))} food a day and grew or picked ${r1(avg('grown'))}`;
      }
      if (c.unlock && s.stock.knowledge < c.unlock) locked = true;
      out.push({ id: p.id, type: p.type, hours: r1(hours), why, locked, unlock: c.unlock || 0, ...(needs ? { needs } : {}) });
    }
  }
  const order = [...PLANNED, ...PLANNED2].map(p => p.id);
  out.sort((a, b) => (a.locked - b.locked) || b.hours - a.hours || order.indexOf(a.id) - order.indexOf(b.id));
  return out;
}
const afford = (s, type) => Object.entries(CATALOG[type].cost).every(([r, n]) => (s.stock[r] || 0) >= n);
function plan(s) {
  if (s.site || !s.lastStats || s.tick < WAKE || s.tick >= BEDTIME) return;
  const list = shortfalls(s).filter(x => !x.locked && x.hours > 0.2);
  if (!list.length) { if (s.goal) s.goal = null; return; }
  const top = list[0];
  if (!s.goal || s.goal.id !== top.id) {
    s.goal = { id: top.id, type: top.type, why: top.why };
    const cost = Object.entries(CATALOG[top.type].cost).map(([r, n]) => `${n} ${r}`).join(' and ');
    s.log.push({ day: s.day, tick: s.tick, text: `Next: a ${buildingName(top.id, top.type)}, because ${top.why}. It costs ${cost}.` });
  }
  if (afford(s, top.type)) {
    for (const [r, n] of Object.entries(CATALOG[top.type].cost)) s.stock[r] -= n;
    s.site = { id: top.id, type: top.type, done: 0, work: CATALOG[top.type].work, started: s.day };
    const b = s.buildings.find(x => x.id === top.id);
    if (!b) s.buildings.push({ id: top.id, type: top.type, built: false, day: s.day });
    s.goal = null;
    s.events.push({ kind: 'started', id: top.id });
    s.log.push({ day: s.day, tick: s.tick, text: `Broke ground on the ${buildingName(top.id, top.type)} at ${clock(s.tick)}.` });
  }
}

// ---------- the tick ----------
export function step(s) {
  if ((s.version || 1) < VERSION) migrate(s);
  s.events = [];
  if (s.arrivals.due === s.day && s.tick === 60) arriveNewcomer(s);   // newcomers walk in at 10 AM
  fires(s);
  for (const v of s.villagers) decay(s, v);
  for (const v of s.villagers) act(s, v);
  if (s.tick % 6 === 0) { plan(s); planResearch(s); }
  if (s.tick === FESTIVAL_TICK && s.day % 7 === 0 && researched(s, 'festival')) festival(s);
  if (s.site) { const b = s.buildings.find(x => x.id === s.site.id); if (b) b.progress = r1(s.site.done / s.site.work); }
  s.tick++;
  if (s.tick >= TPD) endOfDay(s);
  return s.events;
}

export function happiness(s) {
  const vs = s.villagers.filter(v => !v.away); if (!vs.length) return null;
  return Math.round(vs.reduce((a, v) => a + NEEDS.reduce((b, k) => b + v.needs[k], 0) / NEEDS.length, 0) / vs.length);
}

function endOfDay(s) {
  const st = s.stats;
  s.tick = 0;
  s.bushes = Math.min(12, s.bushes + BERRY_REGROW[s.season]);
  s.grove = Math.min(60, s.grove + 9);
  const g = st.gathered;
  const bits = [];
  // spoilage: food left in the open store goes soft; a root cellar mostly stops it
  const cel = built(s, 'cellar');
  const sb = Math.floor(s.stock.berries / (cel ? 15 : 6)), sc = cel ? 0 : Math.floor(Math.max(0, s.stock.crops - 12) / 5);
  s.stock.berries -= sb; s.stock.crops -= sc; st.spoiled = sb + sc;
  bits.push(`Gathered ${g.wood} wood, ${g.stone} stone, ${g.berries} berries${g.crops ? `, ${g.crops} crops` : ''}${g.water ? `, carried ${g.water} water` : ''}; ${g.knowledge} knowledge. Burned ${st.firewood} wood in the fires.`);
  if (st.hungry) bits.push(`Someone was hungry with an empty store for ${r1(st.hungry / 6)} hours.`);
  if (st.coldHut) bits.push(`Hut fires went out before dawn: ${r1(st.coldHut / 6)} cold sleeper-hours.`);
  if (st.spoiled) bits.push(`${st.spoiled} ${sb && sc ? 'berries and crops' : sb ? (sb > 1 ? 'berries' : 'berry') : (sc > 1 ? 'crops' : 'crop')} went soft in the open store.`);
  if (st.outdoors) bits.push(`${r1(st.outdoors / 6)} sleeper-hours out by the campfire with no bed.`);
  if (st.researched) bits.push(`The library spent ${st.researched} knowledge on research.`);
  if (hazeSlow(s)) bits.push('Ash haze from the volcano: crops grow a little slower.');
  const h = happiness(s);
  s.history = (s.history || []).concat([{ day: s.day, eaten: st.eaten, grown: g.crops + g.berries, happy: h, food: food(s) }]).slice(-6);
  // newcomers: four good days in a row (and a week since the last one) and word gets out
  const ac = arrivalCheck(s, st);
  s.arrivals.good = ac.ok ? s.arrivals.good + 1 : 0;
  if (ac.ok && s.arrivals.due == null && s.arrivals.good >= 4 && (s.arrivals.last == null || s.day + 1 - s.arrivals.last >= 7)) {
    s.arrivals.due = s.day + 1;
    bits.push('Word has got around that Hearthside is a good place to live: someone is on the road.');
  }
  // footpaths fade unless they're used
  for (const k of Object.keys(s.wear)) { const w = r1(s.wear[k] * 0.85); if (w < 1) delete s.wear[k]; else s.wear[k] = w; }
  s.log.push({ day: s.day, tick: TPD, text: `End of day ${s.day}. ${bits.join(' ')} Happiness ${h ?? '—'}.`, summary: true });
  s.lastStats = st; s.stats = freshStats();
  s.day++;
  if (s.log.length > 80) s.log = s.log.slice(-80);
}

// ---------- upgrading old saves ----------
// v1 (phase 1, Dec 1-7 2026) -> v2 (phase 2). Keeps every field and the whole log; only adds.
export function migrate(s) {
  if ((s.version || 1) >= VERSION) return s;
  s.research = s.research || { done: [], current: null, progress: 0 };
  s.arrivals = s.arrivals || { good: 0, last: null, due: null, count: 0 };
  if (!s.wear) {   // the trails phase 1 had already worn in: campfire to every built place, and the work routes
    s.wear = {};
    const add = (a, b, n) => { s.wear[a < b ? `${a}|${b}` : `${b}|${a}`] = n; };
    for (const b of s.buildings) if (b.built && b.id !== 'campfire' && PLACES[b.id]) add('campfire', b.id, 4);
    add('campfire', 'road', 3); add('grove', 'store', 6); add('rocks', 'store', 3); add('berries', 'pond', 1);
  }
  s.history = s.history || [];
  const fill = st => { if (st) { const f = freshStats(); for (const k of Object.keys(f)) if (st[k] == null) st[k] = f[k]; } };
  fill(s.stats); fill(s.lastStats);
  s.version = VERSION;
  s.log.push({ day: s.day, tick: s.tick, text: 'Phase 2 begins (my owner said yes on Dec 7): newcomers can move in when times are good, a library can spend our knowledge on upgrades, and a root cellar can keep winter food. Food left in the open store now goes soft, a little each night.' });
  return s;
}

// run until the start of the next day (Node: one session = one day)
export function advanceDay(s) {
  migrate(s);
  const from = s.day; let guard = 0;
  while (s.day === from && guard++ < TPD + 2) step(s);
  delete s.events;
  return s;
}
export function clone(s) { return JSON.parse(JSON.stringify(s)); }
// a compact fingerprint for determinism checks
export function fingerprint(s) {
  const str = JSON.stringify({ d: s.day, t: s.tick, k: s.stock, v: s.villagers.map(v => [v.x, v.z, Math.round(v.needs.food)]), b: s.buildings.map(b => b.id + b.built), r: s.rng, q: s.research && [s.research.done.join(), s.research.progress] });
  let h = 2166136261; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(16);
}
