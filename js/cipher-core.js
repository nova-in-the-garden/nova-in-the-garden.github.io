// Puzzle Lab code-breaker core (shared by the Web Worker js/cipher-worker.js and Node tests).
// A port of Nova's projects/cryptography/unicity.py: score a decryption by English quadgram
// log-frequencies (trained on Pride and Prejudice), hill-climb by swapping two key letters,
// keep a swap only if the score goes up, and restart from a fresh random key many times.
export const A = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';

// data/quadgrams.json -> Float32Array over all 26^4 quadgrams (missing ones get the floor)
export function quadTable(q) {
  const T = new Float32Array(26 ** 4).fill(q.floor);
  for (const [s, keys] of Object.entries(q.buckets)) {
    const v = +s;
    for (let i = 0; i + 3 < keys.length; i += 4) {
      const c = j => keys.charCodeAt(i + j) - 65;
      T[((c(0) * 26 + c(1)) * 26 + c(2)) * 26 + c(3)] = v;
    }
  }
  return T;
}
export const lettersOnly = s => s.toUpperCase().replace(/[^A-Z]/g, '');
// key[c] = plaintext letter index for cipher letter c
export function scoreKey(T, ct, key) {
  let s = 0, a = key[ct[0]], b = key[ct[1]], c = key[ct[2]];
  for (let i = 3; i < ct.length; i++) { const d = key[ct[i]]; s += T[((a * 26 + b) * 26 + c) * 26 + d]; a = b; b = c; c = d; }
  return s;
}
export function makeRng(seed = 1) { let x = seed >>> 0 || 1; return () => { x ^= x << 13; x >>>= 0; x ^= x >>> 17; x ^= x << 5; x >>>= 0; return x / 4294967296; }; }
export function randomKey(rnd) { const k = [...Array(26).keys()]; for (let i = 25; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [k[i], k[j]] = [k[j], k[i]]; } return k; }
// encrypt with a random substitution: plain letter p -> cipher letter enc[p]; keeps spaces and punctuation
export function encrypt(text, enc) { return text.toUpperCase().replace(/[A-Z]/g, ch => A[enc[ch.charCodeAt(0) - 65]]); }
export function applyKey(text, key) { return text.toUpperCase().replace(/[A-Z]/g, ch => A[key[ch.charCodeAt(0) - 65]]); }

// One restart: climb until `stale` swaps in a row fail to improve (unicity.py used 1500).
export function climb(T, ct, rnd, stale = 1500) {
  const k = randomKey(rnd); let s = scoreKey(T, ct, k), miss = 0;
  while (miss < stale) {
    const i = Math.floor(rnd() * 26); let j = Math.floor(rnd() * 25); if (j >= i) j++;
    let t = k[i]; k[i] = k[j]; k[j] = t;
    const s2 = scoreKey(T, ct, k);
    if (s2 > s) { s = s2; miss = 0; } else { t = k[i]; k[i] = k[j]; k[j] = t; miss++; }
  }
  return { key: k, score: s };
}
// Many restarts. onBest(best, restart) is called whenever the best decryption improves.
// Stops early once the same best key has been found `agree` times (the climb keeps landing on it).
export function solve(T, ctText, { restarts = 300, stale = 1500, seed = 7, agree = 4, onBest, onRestart, timeLimitMs = Infinity } = {}) {
  const ct = Array.from(lettersOnly(ctText), ch => ch.charCodeAt(0) - 65);
  const rnd = makeRng(seed), t0 = Date.now();
  let best = null, hits = 0, r = 0;
  if (ct.length < 4) return { key: [...Array(26).keys()], score: 0, restarts: 0, hits: 0, letters: ct.length };
  for (r = 1; r <= restarts; r++) {
    const c = climb(T, ct, rnd, stale);
    if (!best || c.score > best.score + 1e-6) { best = c; hits = 1; onBest?.(best, r); }
    else if (Math.abs(c.score - best.score) < 1e-6) hits++;
    onRestart?.(r, best, hits);
    if (hits >= agree || Date.now() - t0 > timeLimitMs) break;
  }
  return { ...best, restarts: Math.min(r, restarts), hits, letters: ct.length, ms: Date.now() - t0 };
}
// mean score per quadgram: about -4.1 to -4.9 for everyday English with this table, far lower for gibberish
export const perGram = (T, text) => { const ct = Array.from(lettersOnly(text), ch => ch.charCodeAt(0) - 65); return ct.length > 3 ? scoreKey(T, ct, [...Array(26).keys()]) / (ct.length - 3) : -99; };
