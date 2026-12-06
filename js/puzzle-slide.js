// Puzzle Lab sliding puzzle core: exact optimal solutions by breadth-first search from the goal.
// Every solvable 3x3 position (181,440) or 2x4 position (20,160) gets its true distance to the goal,
// so "fewest moves" is exact, not a guess. Same facts as projects/puzzles/sliding.py.
// A board is an array in row-major order with 0 for the blank; the goal is 1..n-1 then the blank.
const FACT = [1, 1, 2, 6, 24, 120, 720, 5040, 40320, 362880];
export function rank(p) {   // Lehmer code: permutation -> 0..n!-1
  const n = p.length; let r = 0;
  for (let i = 0; i < n; i++) { let c = 0; for (let j = i + 1; j < n; j++) if (p[j] < p[i]) c++; r += c * FACT[n - 1 - i]; }
  return r;
}
export function unrank(r, n) {
  const left = [...Array(n).keys()], p = [];
  for (let i = 0; i < n; i++) { const f = FACT[n - 1 - i], k = Math.floor(r / f); r %= f; p.push(left.splice(k, 1)[0]); }
  return p;
}
export const goal = (rows, cols) => [...Array(rows * cols - 1).keys()].map(i => i + 1).concat(0);
export function neighbors(p, rows, cols) {   // boards one slide away, with the tile that moved
  const b = p.indexOf(0), r = Math.floor(b / cols), c = b % cols, out = [];
  for (const [dr, dc] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
    const rr = r + dr, cc = c + dc; if (rr < 0 || rr >= rows || cc < 0 || cc >= cols) continue;
    const j = rr * cols + cc, q = p.slice(); q[b] = q[j]; q[j] = 0; out.push({ board: q, tile: p[j] });
  }
  return out;
}
const cache = new Map();
// distance table: Uint8Array over all n! ranks, 255 = unreachable (the other half)
export function table(rows, cols) {
  const k = rows + 'x' + cols; if (cache.has(k)) return cache.get(k);
  const n = rows * cols, D = new Uint8Array(FACT[n]).fill(255);
  const g = goal(rows, cols); let frontier = [g]; D[rank(g)] = 0; let d = 0, count = 1;
  const hist = [1];
  while (frontier.length) {
    const next = [];
    for (const p of frontier) for (const { board } of neighbors(p, rows, cols)) { const r = rank(board); if (D[r] === 255) { D[r] = d + 1; next.push(board); } }
    d++; if (next.length) { hist.push(next.length); count += next.length; } frontier = next;
  }
  const t = { rows, cols, D, reachable: count, total: FACT[n], hist, gods: hist.length - 1, mean: hist.reduce((s, c, i) => s + c * i, 0) / count };
  cache.set(k, t); return t;
}
export const dist = (t, p) => t.D[rank(p)];
// exact shortest solution: always step to a neighbour one closer to the goal. Returns the tiles to tap.
export function solve(t, p) {
  let d = dist(t, p); if (d === 255) return null;
  const moves = []; let cur = p;
  while (d > 0) { const nb = neighbors(cur, t.rows, t.cols).find(x => dist(t, x.board) === d - 1); moves.push(nb.tile); cur = nb.board; d--; }
  return moves;
}
// inversion parity rule: solvable or not, without any search
export function solvable(p, rows, cols) {
  const tiles = p.filter(x => x); let inv = 0;
  for (let i = 0; i < tiles.length; i++) for (let j = i + 1; j < tiles.length; j++) if (tiles[i] > tiles[j]) inv++;
  if (cols % 2) return inv % 2 === 0;
  const blankRowFromBottom = rows - Math.floor(p.indexOf(0) / cols);
  return (inv + blankRowFromBottom) % 2 === 1;
}
export function shuffle(rows, cols, rnd = Math.random) {   // uniform over solvable positions
  const n = rows * cols;
  for (;;) { const p = [...Array(n).keys()]; for (let i = n - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [p[i], p[j]] = [p[j], p[i]]; } if (solvable(p, rows, cols) && rank(p) !== rank(goal(rows, cols))) return p; }
}
export function hardest(t) {   // all positions at God's number
  const out = []; for (let r = 0; r < t.D.length; r++) if (t.D[r] === t.gods) out.push(unrank(r, t.rows * t.cols)); return out;
}
