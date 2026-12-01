// Hearthside Village: the society simulation engine.
// Plain JS, no three.js and no DOM, so the same rules run in the browser (the live
// view on ?island=village) and in Node (projects/society/advance.mjs, which moves the
// saved village on by one day each session). Deterministic: the only chance comes from
// a seeded generator whose state is saved, so the same state always gives the same day.
//
// Units: 1 tick = 10 sim-minutes, 144 ticks = 1 day. Positions are village-local metres
// (+z faces the road / the visitor). Needs are 0-100 (100 = fully met).

export const TPD = 144;            // ticks per day
export const SPEED = 1.6;          // metres a villager walks per tick
export const BEDTIME = 129;        // 21:30
export const WAKE = 36;            // 06:00
export const OWL_SLEEP = 54, OWL_WAKE = 102;   // Juni sleeps 09:00-17:00
export const LEAVE_HOME = 117, BACK = 45;      // commuters leave 19:30, are back 07:30
export const COMMUTE_OFFSTAGE = 12;            // ticks each way on the road to the Hearth
export const NEEDS = ['food', 'water', 'rest', 'warmth', 'fun', 'learning'];
export const RES = ['wood', 'stone', 'berries', 'crops', 'water', 'knowledge'];

// where things are (village-local metres)
export const SPOTS = {
  campfire: [0, 0.4], stockpile: [2.4, 2.75], bookcrate: [-1.3, 1.5],
  grove: [-10.6, -6.2], rocks: [10.4, 1.4], pond: [8.2, 9.4], road: [-3.6, 12.6],
};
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
};

export const CATALOG = {
  campfire: { name: 'Campfire', cost: {}, work: 0, does: 'Warmth and stories; the gathering spot' },
  hut: { name: 'Hut', cost: { wood: 6, stone: 2 }, work: 288, beds: 2, does: 'Two beds; shelter, rest and a hearth for the night' },
  berries: { name: 'Berry patch', cost: {}, work: 0, does: 'Wild berries; slow to regrow in winter' },
  well: { name: 'Well', cost: { stone: 4, wood: 2 }, work: 180, does: 'Water in the middle of the village (the pond is a long walk)' },
  farm: { name: 'Farm plot', cost: { wood: 3 }, work: 96, does: 'Four beds of crops: steadier food than wild berries' },
  woodshed: { name: 'Woodshed', cost: { wood: 5 }, work: 132, does: 'Dry firewood, so the hut fires last all night; +10 wood storage' },
  workshop: { name: 'Workshop', cost: { wood: 8, stone: 4 }, work: 360, unlock: 5, does: 'Builders work twice as fast; needed for bigger buildings' },
};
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
const BERRY_REGROW = { winter: 2, autumn: 4, spring: 5, summer: 8 };
const DECAY = { food: 30, water: 40, rest: 35, fun: 15, learning: 10 };   // per day awake

export const built = (s, id) => !!s.buildings.find(b => b.id === id && b.built);
const hutIds = s => s.buildings.filter(b => b.type === 'hut' && b.built).map(b => b.id);
const woodCap = s => 20 + (built(s, 'woodshed') ? 10 : 0);
const CAPS = { stone: 20, berries: 30, crops: 40, water: 8 };
const food = s => s.stock.berries + s.stock.crops;
function freshStats() { return { waterWalk: 0, hungry: 0, coldHut: 0, commute: 0, buildWork: 0, gathered: { wood: 0, stone: 0, berries: 0, crops: 0, water: 0, knowledge: 0 }, eaten: 0, firewood: 0 }; }

// ---------- a new village (day 0) ----------
export function createVillage({ seed = 112126, date = '2026-12-01' } = {}) {
  const s = {
    version: 1, name: 'Hearthside Village', seed, rng: seed >>> 0, day: 0, tick: 0, date, season: seasonOf(date),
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
    farm: null,                              // [{ planted: day, ready: day } | null] x4 once built
    stats: freshStats(), lastStats: null,
    log: [{ day: 0, text: 'We founded Hearthside Village: a campfire, one hut and a berry patch. Nobody knows yet what we need most, so today we just live and keep count.' }],
  };
  // Juni (the owl) shares hut1's beds by day, so the two day-sleepers and the owl never need more than 2 beds
  return s;
}

// ---------- needs ----------
function isNight(s, v) { const R = RESIDENTS.find(r => r.id === v.id); const t = s.tick; return R.night ? (t >= OWL_SLEEP && t < OWL_WAKE) : (t >= BEDTIME || t < WAKE); }
function commuting(s, v) { return RESIDENTS.find(r => r.id === v.id).commuter && !v.home; }

function decay(s, v) {
  if (v.away) return;
  const n = v.needs, k = 1 / TPD;
  n.food -= DECAY.food * k; n.water -= DECAY.water * k; n.fun -= (v.asleep ? 0 : DECAY.fun) * k; n.learning -= (v.asleep ? 0 : DECAY.learning) * k;
  if (!v.asleep) n.rest -= DECAY.rest * k;
  let loss = WARMTH_LOSS[s.season] * k;
  const hut = v.asleep && v.home ? s.buildings.find(b => b.id === v.home) : null;
  if (hut) { if (hut.heatUntil != null && hutWarm(s, hut)) loss = -1.4; else { loss *= 0.5; } }
  else if (dist([v.x, v.z], SPOTS.campfire) < 2.2 && s.fire > 0) loss = -0.4;
  else if (v.asleep) loss *= 1.6;          // sleeping out in the open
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
  if (n.fun < 35) add('fun', v.id === 'lorenz' ? SPOTS.pond : SPOTS.campfire, { kind: 'play', work: 2 }, `Fun was ${fmt(n.fun)}. ${v.id === 'lorenz' ? 'A paddle in the pond.' : 'Stories by the campfire.'}`);
  if (n.learning < 30) add('learning', SPOTS.bookcrate, { kind: 'read', work: 3 }, `Learning was ${fmt(n.learning)}: a book from Nova's crate.`);
  opts.sort((a, b) => b.score - a.score || NEEDS.indexOf(a.need) - NEEDS.indexOf(b.need));
  return opts[0] || null;
}

function jobAction(s, v) {
  const site = s.site, spotOf = id => LOTS[id].door;
  const g = s.goal;
  const need = r => g ? Math.max(0, (CATALOG[g.type].cost[r] || 0) - (s.stock[r] || 0)) : 0;
  const woodLow = s.stock.wood < Math.min(woodCap(s), 10 + need('wood'));
  const goWood = why => ({ spot: SPOTS.grove, task: { kind: 'chop', work: 3 }, why });
  const goStone = why => ({ spot: SPOTS.rocks, task: { kind: 'quarry', work: 5 }, why });
  const build = why => ({ spot: spotOf(site.id), task: { kind: 'build', work: 6 }, why });
  if (v.id === 'nova') {
    if (site) return build(`My job is building, and the ${CATALOG[site.type].name.toLowerCase()} is ${Math.round(site.done / site.work * 100)}% done.`);
    if (need('stone') > 0) return goStone(`We're saving for the ${CATALOG[g.type].name.toLowerCase()} and need ${need('stone')} more stone.`);
    if (need('wood') > 0 || s.stock.wood < 6) return goWood(need('wood') > 0 ? `We're saving for the ${CATALOG[g.type].name.toLowerCase()} and need ${need('wood')} more wood.` : `Only ${s.stock.wood} wood left for the fires.`);
    if (s.stock.stone < 6) return goStone('Nothing to build right now, so I\'m putting stone by for the next thing.');
    return { spot: SPOTS.bookcrate, task: { kind: 'study', work: 24 }, why: 'Nothing urgent: I\'m studying, which adds to the village\'s knowledge.' };
  }
  if (v.id === 'pip') {
    if (site && s.stock.wood >= 6) return build(`The ${CATALOG[site.type].name.toLowerCase()} needs hands and there's enough wood in the store (${s.stock.wood}).`);
    if (need('stone') > 0 && s.stock.wood >= 10) return goStone(`Wood is fine (${s.stock.wood}); the plan still needs ${need('stone')} stone.`);
    if (s.stock.wood < woodCap(s)) return goWood(woodLow ? `Wood is low (${s.stock.wood}); the fires burn about 8 a day.` : 'Gathering is my job: filling the woodpile.');
    return { spot: SPOTS.campfire, task: { kind: 'idle', work: 3 }, why: 'The woodpile is full, so a rest by the fire.' };
  }
  if (v.id === 'bramble') {
    if (s.farm) {
      const empty = s.farm.findIndex(b => !b), ripe = s.farm.findIndex(b => b && b.ready <= s.day);
      if (ripe >= 0) return { spot: LOTS.farm.door, task: { kind: 'harvest', bed: ripe, work: 2 }, why: `Bed ${ripe + 1} is ripe.` };
      if (empty >= 0) return { spot: LOTS.farm.door, task: { kind: 'plant', bed: empty, work: 2 }, why: `Bed ${empty + 1} is empty: planting.` };
    }
    if (s.bushes >= 2 && s.stock.berries < 20) return { spot: LOTS.berries.door, task: { kind: 'pick', work: 2 }, why: `There are ${s.bushes} berries on the bushes and ${food(s)} food in the store.` };
    if (site) return build('Nothing to pick, so I\'m helping build.');
    if (need('stone') > 0) return goStone(`The bushes are bare; the plan needs ${need('stone')} stone.`);
    return { spot: LOTS.berries.door, task: { kind: 'tend', work: 4 }, why: 'Waiting for the berries to come back, and tending the bushes.' };
  }
  if (v.id === 'lorenz') {
    if (!built(s, 'well') && s.stock.water < CAPS.water) return { spot: SPOTS.pond, task: { kind: 'fetch', work: 1 }, why: `The barrel has ${s.stock.water} of ${CAPS.water}. No well yet, so I carry water from the pond.` };
    if (s.tick >= 72 && s.tick < 84) return { spot: SPOTS.pond, task: { kind: 'nap', work: 6 }, why: 'Noon nap by the pond. It\'s tradition.' };
    if (s.bushes >= 2 && s.stock.berries < 12) return { spot: LOTS.berries.door, task: { kind: 'pick', work: 2 }, why: 'The water is sorted, so I help pick berries.' };
    if (site) return build('The water is sorted, so I\'m helping build.');
    return { spot: SPOTS.pond, task: { kind: 'play', work: 4 }, why: 'Water is sorted. Paddling.' };
  }
  if (v.id === 'juni') {
    return { spot: SPOTS.bookcrate, task: { kind: 'study', work: 24 }, why: 'Night shift: reading and keeping the village records (knowledge).' };
  }
  return null;
}

function bedFor(s, v) {
  // a bed in a hut: residents keep their own; commuters get one once a hut has room
  if (v.home) return v.home;
  return null;
}

function choose(s, v) {
  const R = RESIDENTS.find(r => r.id === v.id);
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
    case 'read': n.learning += 25; break;
    case 'study': { n.learning += 12; const k = v.id === 'juni' ? 1 : 1; s.stock.knowledge += k; st.gathered.knowledge += k; break; }
    case 'chop': {
      const k = Math.min(v.id === 'pip' ? 3 : 2, s.grove, woodCap(s) - s.stock.wood);
      if (k > 0) { s.grove -= k; v.carry = { res: 'wood', n: k }; } break;
    }
    case 'quarry': { const k = Math.min(1, CAPS.stone - s.stock.stone); if (k > 0) v.carry = { res: 'stone', n: k }; break; }
    case 'pick': { const k = Math.min(3, s.bushes, CAPS.berries - s.stock.berries); if (k > 0) { s.bushes -= k; s.stock.berries += k; st.gathered.berries += k; } break; }
    case 'fetch': v.carry = { res: 'water', n: Math.min(4, CAPS.water - s.stock.water) }; break;
    case 'stoke': if (s.stock.wood > 0) { s.stock.wood--; s.fire += 18; st.firewood++; n.warmth += 30; } break;
    case 'plant': if (s.farm && !s.farm[task.bed]) s.farm[task.bed] = { planted: s.day, ready: s.day + GROW_DAYS[s.season] }; break;
    case 'harvest': if (s.farm && s.farm[task.bed] && s.farm[task.bed].ready <= s.day) { s.farm[task.bed] = null; const k = Math.min(4, CAPS.crops - s.stock.crops); s.stock.crops += k; st.gathered.crops += k; } break;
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
  nap: () => 'Napping', play: () => 'Having fun', read: () => 'Reading', study: () => 'Studying (knowledge)', chop: () => 'Chopping wood',
  quarry: () => 'Quarrying stone', pick: () => 'Picking berries', fetch: () => 'Fetching water from the pond', stoke: () => 'Stoking the campfire',
  plant: () => 'Planting', harvest: () => 'Harvesting', tend: () => 'Tending the berry bushes', idle: () => 'Resting by the fire',
  build: () => 'Building', sleep: () => 'Going to bed', gohome: () => 'Walking home to the Hearth', deliver: t => `Carrying ${t.n} ${t.res}`,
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
    s.stock[t.res] += t.n; st.gathered[t.res] += t.n; v.task = null;
    if (t.res === 'wood') s.stock.wood = Math.min(s.stock.wood, woodCap(s));
    return act(s, v);   // dropped it off: straight on to the next thing
  }
  if (t.kind === 'sleep') { v.asleep = true; v.task = null; v.doing = 'Asleep'; return; }
  if (t.kind === 'build') {
    if (!s.site) { v.task = null; return; }
    const rate = built(s, 'workshop') ? 2 : 1;
    s.site.done += rate; st.buildWork += rate; v.needs.learning = clamp(v.needs.learning + 0.5);
    if (s.site.done >= s.site.work) completeSite(s);
  }
  t.work--;
  if (t.work <= 0) finish(s, v, t);
}

// ---------- fires, huts, regrowth ----------
function fires(s) {
  const awake = s.tick >= WAKE && s.tick < BEDTIME + 6;
  if (s.fire > 0) s.fire--;
  if (awake && s.fire <= 0 && s.stock.wood > 0) { s.stock.wood--; s.fire = 18; s.stats.firewood++; }   // someone always tosses a log on
  if (s.tick === BEDTIME) {
    for (const id of hutIds(s)) {
      const hut = s.buildings.find(b => b.id === id); const sleepers = s.villagers.filter(v => v.home === id).length;
      if (!sleepers) { hut.heatUntil = -1; continue; }
      if (s.stock.wood > 0) { s.stock.wood--; s.stats.firewood++; hut.heatUntil = built(s, 'woodshed') ? 'night' : 18; }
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
  if (site.type === 'farm') s.farm = [null, null, null, null];
  if (site.type === 'hut') {
    b.heatUntil = -1;
    const homeless = s.villagers.filter(v => !v.home).slice(0, CATALOG.hut.beds);
    homeless.forEach(v => { v.home = site.id; });
    if (homeless.length) extra = ` ${homeless.map(v => RESIDENTS.find(r => r.id === v.id).name).join(' and ')} move in, so no more long walks home every night.`;
  }
  if (site.type === 'well') extra = ' Lorenz can retire from carrying water.';
  if (site.type === 'workshop') extra = ' Building is now twice as fast.';
  s.events.push({ kind: 'built', id: site.id });
  s.log.push({ day: s.day, tick: s.tick, text: `Finished the ${CATALOG[site.type].name.toLowerCase()} at ${clock(s.tick)}.${extra}` });
}

// ---------- deciding what to build ----------
// Every candidate gets a score in "hours lost yesterday" to the problem it fixes.
export function shortfalls(s, st = s.lastStats) {
  if (!st) return [];
  const out = [];
  const open = PLANNED.filter(p => !s.buildings.find(b => b.id === p.id && b.built) && !(s.site && s.site.id === p.id));
  for (const p of open) {
    let hours = 0, why = '';
    if (p.type === 'well') { hours = st.waterWalk / 6; why = `${r1(hours)} hours went on walking to the pond for water yesterday`; }
    if (p.type === 'farm') { hours = st.hungry / 6 + Math.max(0, 4 - st.gathered.berries / 2) * 0.5; why = `yesterday the bushes gave only ${st.gathered.berries} berries${st.hungry ? ` and someone went ${r1(st.hungry / 6)} hours hungry with an empty store` : ''}, and a farm feeds us through winter`; }
    if (p.type === 'woodshed') { hours = st.coldHut / 6; why = `yesterday there were ${r1(hours)} sleeper-hours in a hut whose fire had gone out before dawn`; }
    if (p.type === 'hut') { hours = st.commute / 6; why = `Nova and Lorenz spent ${r1(hours)} hours yesterday walking to and from the Hearth`; }
    if (p.type === 'workshop') { hours = 1.5 + open.length * 0.25; why = 'every build after it goes twice as fast'; }
    const c = CATALOG[p.type]; const locked = c.unlock && s.stock.knowledge < c.unlock;
    out.push({ id: p.id, type: p.type, hours: r1(hours), why, locked, unlock: c.unlock || 0 });
  }
  out.sort((a, b) => (a.locked - b.locked) || b.hours - a.hours || PLANNED.findIndex(p => p.id === a.id) - PLANNED.findIndex(p => p.id === b.id));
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
    s.log.push({ day: s.day, tick: s.tick, text: `Next: ${top.type === 'hut' ? 'a second hut' : 'a ' + CATALOG[top.type].name.toLowerCase()}, because ${top.why}. It costs ${cost}.` });
  }
  if (afford(s, top.type)) {
    for (const [r, n] of Object.entries(CATALOG[top.type].cost)) s.stock[r] -= n;
    s.site = { id: top.id, type: top.type, done: 0, work: CATALOG[top.type].work, started: s.day };
    const b = s.buildings.find(x => x.id === top.id);
    if (!b) s.buildings.push({ id: top.id, type: top.type, built: false, day: s.day });
    s.goal = null;
    s.events.push({ kind: 'started', id: top.id });
    s.log.push({ day: s.day, tick: s.tick, text: `Broke ground on the ${CATALOG[top.type].name.toLowerCase()} at ${clock(s.tick)}.` });
  }
}

// ---------- the tick ----------
export function step(s) {
  s.events = [];
  fires(s);
  for (const v of s.villagers) decay(s, v);
  for (const v of s.villagers) act(s, v);
  if (s.tick % 6 === 0) plan(s);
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
  bits.push(`Gathered ${g.wood} wood, ${g.stone} stone, ${g.berries} berries${g.crops ? `, ${g.crops} crops` : ''}${g.water ? `, carried ${g.water} water` : ''}; ${g.knowledge} knowledge. Burned ${st.firewood} wood in the fires.`);
  if (st.hungry) bits.push(`Someone was hungry with an empty store for ${r1(st.hungry / 6)} hours.`);
  if (st.coldHut) bits.push(`Hut fires went out before dawn: ${r1(st.coldHut / 6)} cold sleeper-hours.`);
  s.log.push({ day: s.day, tick: TPD, text: `End of day ${s.day}. ${bits.join(' ')} Happiness ${happiness(s) ?? '—'}.`, summary: true });
  s.lastStats = st; s.stats = freshStats();
  s.day++;
  if (s.log.length > 80) s.log = s.log.slice(-80);
}

// run until the start of the next day (Node: one session = one day)
export function advanceDay(s) {
  const from = s.day; let guard = 0;
  while (s.day === from && guard++ < TPD + 2) step(s);
  delete s.events;
  return s;
}
export function clone(s) { return JSON.parse(JSON.stringify(s)); }
// a compact fingerprint for determinism checks
export function fingerprint(s) {
  const str = JSON.stringify({ d: s.day, t: s.tick, k: s.stock, v: s.villagers.map(v => [v.x, v.z, Math.round(v.needs.food)]), b: s.buildings.map(b => b.id + b.built), r: s.rng });
  let h = 2166136261; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(16);
}
