// Where Zorp is on a given day. Pure (no three.js), so the site and projects/zorp/new_file.mjs share it.
//   * A Zorp File dated that day wins: its spot is where he went.
//   * Otherwise the spot comes from the date alone: every cycle of N days visits every spot once, in an
//     order shuffled by a seed and the cycle number, never the same spot two days running.
// Dates are 'YYYY-MM-DD' calendar days in Central time (the site's clock), so every visitor sees the same spot.
export const dayNum = key => { const [y, m, d] = key.split('-').map(Number); return Math.round(Date.UTC(y, m - 1, d) / 864e5); };
export const keyOf = n => new Date(n * 864e5).toISOString().slice(0, 10);
function rand(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function cycle(ids, seed, c) {
  const r = rand(seed * 7919 + c * 104729 + 11), a = ids.slice();
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
// the date-only spot (ignores Zorp Files)
export function baseSpot(Z, key) {
  const ids = Z.spots.map(s => s.id), d = dayNum(key) - dayNum(Z.arrived);
  if (d <= 0) return Z.home;
  const N = ids.length, c = Math.floor((d - 1) / N), i = (d - 1) % N;
  const cur = cycle(ids, Z.seed, c);
  if (cur[0] === (c ? cycle(ids, Z.seed, c - 1)[N - 1] : Z.home)) [cur[0], cur[1]] = [cur[1], cur[0]];
  return cur[i];
}
const fileOn = (Z, key) => (Z.files || []).filter(f => f.date === key).slice(-1)[0];
export function spotFor(Z, key) {
  const f = fileOn(Z, key); if (f) return f.spot;
  let s = baseSpot(Z, key);
  const prev = keyOf(dayNum(key) - 1), pf = fileOn(Z, prev);
  if (pf && pf.spot === s) {   // yesterday's file sent him here already: go one further along the cycle
    const ids = Z.spots.map(x => x.id); s = ids[(ids.indexOf(s) + 1) % ids.length];
  }
  return s;
}
export const spotInfo = (Z, id) => Z.spots.find(s => s.id === id) || { id, name: id };
// files whose day has come (later ones are sealed until their date)
export const released = (Z, key) => (Z.files || []).filter(f => f.date <= key).sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.n - b.n));
