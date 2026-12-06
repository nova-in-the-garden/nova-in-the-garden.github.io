// Web Worker for the Puzzle Lab code-breaker: loads the quadgram table once, then cracks on request,
// posting the best decryption so far so the page can animate it.
import { quadTable, solve, applyKey, A } from './cipher-core.js';
let T = null;
async function table() { if (!T) { const r = await fetch(new URL('../data/quadgrams.json', import.meta.url)); T = quadTable(await r.json()); } return T; }
self.onmessage = async e => {
  const { id, ct, restarts = 300, seed = 7, agree = 4 } = e.data;
  const Tq = await table();
  let lastPost = 0;
  const res = solve(Tq, ct, { restarts, seed, agree, onBest: (b, r) => self.postMessage({ id, type: 'best', text: applyKey(ct, b.key), score: b.score, restart: r }),
    onRestart: (r, b, hits) => { const now = Date.now(); if (now - lastPost > 120) { lastPost = now; self.postMessage({ id, type: 'progress', restart: r, hits }); } } });
  self.postMessage({ id, type: 'done', text: applyKey(ct, res.key), key: res.key.map(i => A[i]).join(''), score: res.score, restarts: res.restarts, hits: res.hits, letters: res.letters, ms: res.ms });
};
