// The volcano's schedule and Nova's Pinatubo model (no three.js, no DOM: the site and Node share it,
// so js/society-engine.js reads the same haze the sky shows).
//
// Schedule: deterministic from the date and time, so every visitor sees the same volcano.
//  - Big eruptions (world haze + cooling): the first is Fri Dec 11 2026, 7:00 PM CT, then one every
//    8-12 days at a seeded hour between 10 AM and 9 PM CT.
//  - Small eruptions (a local show, no world haze): on about 40% of the other days, at a seeded hour.
//  Times use a fixed UTC-6 offset (Central standard time; during daylight time they land an hour later
//  on the clock). Phases: rumble (big 40 min, small 15 min) -> erupt (big 25 min, small 8 min) -> the lava
//  cools over the next 3 hours.
//
// World cooling: Nova's one-box model (projects/volcanology/pinatubo_box.py):
//   C dT/dt = F(t) - lam*T,  F = -F0 * exp(-t / tau),  tau = 1 yr, 70 m mixed layer over 70% of the planet,
//   lam = 1.2 W/m2/K, F0 = 3 W/m2 (peak -0.32 K about 25 months after the eruption).
// Stylized for the site: ONE MODEL YEAR = ONE DAY HERE, so the haze fades over ~3 days and the cooling
// peaks ~2 days after an eruption, then recovers over the next week or two. Eruptions add up (the model is linear).
export const TZ_OFF_H = -6;
export const DAY_MS = 86400e3;
const HOUR = 3600e3;
export const MODEL = { rho: 1025, cp: 3990, depth: 70, ocean: 0.7, lam: 1.2, tau: 1, F0: 3 };
const YEAR_S = 365.25 * 86400;
export const C = MODEL.rho * MODEL.cp * MODEL.depth * MODEL.ocean / YEAR_S;   // W yr m-2 K-1 (~6.4)
const K = MODEL.lam / C;                                                        // 1/yr: the ocean's relaxation rate
const A = MODEL.F0 / (C * (1 / MODEL.tau - K));
export const BIG = { rumble: 40 * 60e3, erupt: 25 * 60e3 };
export const SMALL = { rumble: 15 * 60e3, erupt: 8 * 60e3 };
export const COOL_MS = 3 * HOUR;
// the first big eruption: Fri 2026-12-11 19:00 CT
const FIRST = Date.UTC(2026, 11, 11, 19 - TZ_OFF_H, 0);
const EPOCH_DAY = Math.floor((Date.UTC(2026, 11, 10) ) / DAY_MS);   // Dec 10 2026, the day the owner said yes

function hash(n) { let h = (n * 2654435761) >>> 0; h ^= h >>> 15; h = Math.imul(h, 2246822519) >>> 0; h ^= h >>> 13; h = Math.imul(h, 3266489917) >>> 0; h ^= h >>> 16; return (h >>> 0) / 4294967296; }
const localDay = ms => Math.floor((ms + TZ_OFF_H * HOUR) / DAY_MS);           // whole Central days since 1970
const atLocal = (day, hours) => day * DAY_MS + hours * HOUR - TZ_OFF_H * HOUR;

const bigCache = [FIRST];
function bigUpTo(ms) {   // all big eruptions up to (and just past) ms
  while (bigCache[bigCache.length - 1] <= ms + 20 * DAY_MS) {
    const i = bigCache.length, prev = bigCache[i - 1];
    const gap = 8 + Math.floor(hash(i * 31 + 7) * 5);                         // 8-12 days
    const hr = 10 + Math.floor(hash(i * 17 + 3) * 12) + (hash(i * 5 + 1) < 0.5 ? 0 : 0.5);   // 10:00-21:30
    bigCache.push(atLocal(localDay(prev) + gap, hr));
  }
  return bigCache;
}
export function bigEruptions(fromMs, toMs) { return bigUpTo(toMs).filter(t => t >= fromMs && t <= toMs); }
function smallOn(day) {
  if (day <= EPOCH_DAY) return null;
  if (hash(day * 97 + 11) >= 0.42) return null;
  const t = atLocal(day, 9 + Math.floor(hash(day * 13 + 5) * 13) + 0.25 * Math.floor(hash(day * 7 + 2) * 4));
  if (bigUpTo(t).some(b => Math.abs(b - t) < 1.5 * DAY_MS)) return null;     // not right next to a big one
  return t;
}
export function eruptions(fromMs, toMs) {
  const out = bigEruptions(fromMs, toMs).map(t => ({ t, big: true }));
  for (let d = localDay(fromMs) - 1; d <= localDay(toMs) + 1; d++) { const t = smallOn(d); if (t != null && t >= fromMs && t <= toMs) out.push({ t, big: false }); }
  return out.sort((a, b) => a.t - b.t);
}
export function nextEruption(ms, { big = false } = {}) {
  const l = (big ? bigEruptions(ms, ms + 40 * DAY_MS).map(t => ({ t, big: true })) : eruptions(ms, ms + 40 * DAY_MS));
  return l[0] || null;
}
// what the volcano is doing at time ms: { phase: 'quiet'|'rumble'|'erupt'|'cooling', k: 0-1 through the phase, ev }
export function stateAt(ms) {
  const evs = eruptions(ms - DAY_MS, ms + DAY_MS);
  for (const ev of evs) {
    const P = ev.big ? BIG : SMALL;
    if (ms >= ev.t - P.rumble && ms < ev.t) return { phase: 'rumble', k: (ms - (ev.t - P.rumble)) / P.rumble, ev };
    if (ms >= ev.t && ms < ev.t + P.erupt) return { phase: 'erupt', k: (ms - ev.t) / P.erupt, ev };
    if (ms >= ev.t + P.erupt && ms < ev.t + P.erupt + COOL_MS) return { phase: 'cooling', k: (ms - ev.t - P.erupt) / COOL_MS, ev };
  }
  return { phase: 'quiet', k: 0, ev: null };
}
// one eruption's haze (0-1, = aerosol forcing / F0) and cooling (K, negative) tau model-years after it
export const pulseHaze = y => (y < 0 ? 0 : Math.exp(-y / MODEL.tau));
export const pulseT = y => (y <= 0 ? 0 : -A * (Math.exp(-K * y) - Math.exp(-y / MODEL.tau)));
export const PEAK_Y = Math.log((1 / MODEL.tau) / K) / (1 / MODEL.tau - K);    // ~2.06 model years
export const PEAK_T = pulseT(PEAK_Y);                                          // ~-0.32 K
// the whole world at time ms: haze 0-1 (sum of fading eruptions, capped at 1), dT in K, and the last big eruption
export function climateAt(ms) {
  let haze = 0, dT = 0, last = null;
  for (const t of bigEruptions(ms - 40 * DAY_MS, ms)) { const y = (ms - t) / DAY_MS; haze += pulseHaze(y); dT += pulseT(y); last = t; }
  return { haze: Math.min(1, haze), dT, last };
}
// a date string 'YYYY-MM-DD' (Central) -> haze at noon that day (for the village's crops)
export function hazeOnDate(date) {
  const [y, m, d] = String(date || '').split('-').map(Number); if (!y) return 0;
  return climateAt(Date.UTC(y, m - 1, d, 12 - TZ_OFF_H)).haze;
}
export const HAZE_CROPS = 0.25;   // above this, the village's crops take one extra day to ripen
