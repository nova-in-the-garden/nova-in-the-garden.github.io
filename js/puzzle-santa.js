// Puzzle Lab Secret Santa hat core. Same procedure as projects/probability/secret_santa.py:
// people draw in order; if you draw your own name you put it back and draw again;
// if the last person is left holding only their own name, everyone starts over.
export function drawOnce(n, rnd = Math.random, log) {   // -> { assign, restarts }
  let restarts = 0;
  for (;;) {
    const hat = [...Array(n).keys()], assign = []; let stuck = false;
    for (let i = 0; i < n && !stuck; i++) {
      if (hat.length === 1 && hat[0] === i) { stuck = true; log?.({ type: 'stuck', who: i }); break; }
      for (;;) {
        const k = Math.floor(rnd() * hat.length), name = hat[k];
        if (name === i) { log?.({ type: 'self', who: i }); continue; }   // put it back, draw again
        hat.splice(k, 1); assign.push(name); log?.({ type: 'draw', who: i, got: name }); break;
      }
    }
    if (!stuck) return { assign, restarts };
    restarts++; log?.({ type: 'restart' });
  }
}
// exact chances of every final assignment (conditioned on finishing) and of getting stuck
export function exact(n) {
  const dist = new Map(); let fail = 0;
  const rec = (i, remaining, assign, p) => {
    if (i === n) { const k = assign.join(','); dist.set(k, (dist.get(k) || 0) + p); return; }
    const choices = remaining.filter(r => r !== i);
    if (!choices.length) { fail += p; return; }
    for (const c of choices) rec(i + 1, remaining.filter(r => r !== c), [...assign, c], p / choices.length);
  };
  rec(0, [...Array(n).keys()], [], 1);
  const ok = 1 - fail, probs = new Map([...dist].map(([k, p]) => [k, p / ok]));
  const vals = [...probs.values()], mx = Math.max(...vals), mn = Math.min(...vals);
  return { n, outcomes: probs, count: probs.size, stuck: fail, ratio: mx / mn, max: mx, min: mn, fair: 1 / probs.size,
    best: [...probs].find(([, p]) => p === mx)[0], worst: [...probs].find(([, p]) => p === mn)[0] };
}
export function derangements(n) { const d = [1, 0]; for (let k = 2; k <= n; k++) d.push((k - 1) * (d[k - 1] + d[k - 2])); return d[n]; }
