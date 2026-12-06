// Nova's Puzzle Lab: three things from my explorations that are more fun to play than to read about.
// An HTML overlay (like the Corner Cafe); the 3D world sleeps while it's open.
//   slide  - sliding puzzle with exact "fewest moves" (js/puzzle-slide.js, breadth-first search)
//   santa  - the redraw-if-you-pick-yourself Secret Santa hat (js/puzzle-santa.js)
//   cipher - a letter-swap code that Nova cracks live in a Web Worker (js/cipher-core.js, js/cipher-worker.js)
import * as S from './puzzle-slide.js';
import * as H from './puzzle-santa.js';
import { encrypt, randomKey, makeRng, lettersOnly, quadTable, solve as crack, applyKey, perGram } from './cipher-core.js';

export const STATIONS = [
  { id: 'slide', icon: '🔢', name: 'Sliding puzzle' },
  { id: 'santa', icon: '🎅', name: 'Secret Santa hat' },
  { id: 'cipher', icon: '🔐', name: 'Code-breaker' },
];
const NAMES = ['Nova', 'Lorenz', 'Bramble', 'Pip', 'Juni', 'Hazel', 'Ollie', 'Fern'];
const SAMPLES = {
  short: 'The treasure is under the old oak tree',
  long: 'There is a secret that nobody in this house knows yet. On the night before the holiday, after everyone has gone to sleep, I will hide a little present under the tree for each of you.',
};
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const fmt = n => n.toLocaleString('en-US');
const secs = ms => ms < 1000 ? 'in under a second' : `in ${(ms / 1000).toFixed(1)} s`;
const pct = (x, d = 1) => (100 * x).toFixed(d) + '%';

export function createPuzzleLab({ onOpen, onClose } = {}) {
  const el = document.createElement('div'); el.id = 'plab'; el.hidden = true;
  el.innerHTML = `
  <div class="pl-top"><h2>🧩 Nova's Puzzle Lab</h2>
    <div class="pl-tabs" role="tablist">${STATIONS.map(s => `<button class="pill" role="tab" data-st="${s.id}">${s.icon} ${s.name}</button>`).join('')}</div>
    <button class="pill pl-close" aria-label="Leave the Puzzle Lab">✕ Leave</button></div>
  <section class="pl-st" data-st="slide"></section>
  <section class="pl-st" data-st="santa"></section>
  <section class="pl-st" data-st="cipher"></section>`;
  document.body.appendChild(el);
  const $ = (s, root = el) => root.querySelector(s);
  let open = false, station = 'slide';

  // ======================= sliding puzzle =======================
  const sl = $('.pl-st[data-st=slide]');
  sl.innerHTML = `
  <div class="pl-cols">
    <div class="pl-main">
      <div class="pl-row"><span class="pl-lbl">Board</span><button class="pl-b on" data-size="3x3">3 × 3</button><button class="pl-b" data-size="2x4">2 × 4</button></div>
      <div class="sl-board" aria-label="Sliding puzzle"></div>
      <div class="sl-stats"></div>
      <div class="pl-row sl-act">
        <button class="pill" data-a="shuffle">🔀 Shuffle</button>
        <button class="pill" data-a="hardest">😈 Hardest one</button>
        <button class="pill gold" data-a="solve">✨ Show fewest moves</button>
        <button class="pill" data-a="swap">🪛 Pry out two tiles and swap them</button>
      </div>
      <p class="pl-msg sl-msg" aria-live="polite"></p>
    </div>
    <div class="pl-side">
      <h3>How far is every position from solved?</h3>
      <div class="sl-hist" aria-label="How many positions need each number of moves"></div>
      <p class="pl-cap sl-histcap"></p>
      <div class="pl-facts sl-facts"></div>
    </div>
  </div>`;
  let rows = 3, cols = 3, T = null, board = null, startBoard = null, moves = 0, anim = null, solvedShown = false, swapped = false;
  const board$ = $('.sl-board', sl);
  function loadTable() { T = S.table(rows, cols); }
  function newBoard(b) { cancelAnim(); board = b; startBoard = b.slice(); moves = 0; solvedShown = false; swapped = !S.solvable(b, rows, cols); render(); }
  function cancelAnim() { if (anim) { clearTimeout(anim); anim = null; } sl.classList.remove('busy'); }
  function slideTile(tile, byUser = true) {
    const b = board.indexOf(0), j = board.indexOf(tile);
    const adj = Math.abs(Math.floor(b / cols) - Math.floor(j / cols)) + Math.abs((b % cols) - (j % cols)) === 1;
    if (!adj) return false;
    board[b] = tile; board[j] = 0; moves++; if (byUser) cancelAnim();
    render(); return true;
  }
  function render() {
    board$.style.gridTemplateColumns = `repeat(${cols}, 1fr)`; board$.dataset.size = rows + 'x' + cols;
    board$.innerHTML = board.map((v, i) => v ? `<button class="sl-tile${S.goal(rows, cols)[i] === v ? ' home' : ''}" data-t="${v}" aria-label="Tile ${v}">${v}</button>` : `<span class="sl-gap"></span>`).join('');
    const dNow = S.dist(T, board), dStart = S.dist(T, startBoard);
    const done = dNow === 0;
    $('.sl-stats', sl).innerHTML = `<span><b>${moves}</b> your moves</span><span><b>${dStart === 255 ? '—' : dStart}</b> fewest from the start</span><span><b>${dNow === 255 ? '∞' : dNow}</b> fewest from here</span>`;
    if (done && moves > 0 && !solvedShown) {
      solvedShown = true;
      const msg = moves === dStart ? `Solved in ${moves} moves. That's perfect: nobody can do it in fewer! 🦊✨` : `Solved in ${moves} moves! The fewest possible from that start was ${dStart}${moves - dStart <= 6 ? ', so you were close' : ''}.`;
      setMsg(msg, 'good');
    }
    drawHist(dNow);
  }
  function setMsg(m, kind = '') { const p = $('.sl-msg', sl); p.textContent = m; p.className = 'pl-msg sl-msg ' + kind; }
  function drawHist(dNow) {
    const h = T.hist, mx = Math.max(...h);
    $('.sl-hist', sl).innerHTML = h.map((c, d) => `<i class="${d === dNow ? 'here' : ''}" style="height:${Math.max(2, 100 * c / mx)}%" title="${fmt(c)} positions need ${d} moves"></i>`).join('');
    const where = dNow === 255 ? `Your board is in the <b>other half</b>: the ${fmt(T.total - T.reachable)} arrangements no sliding can ever solve.` : `Your board is the gold bar: <b>${dNow}</b> moves from solved, along with ${fmt(h[dNow])} other positions.`;
    $('.sl-histcap', sl).innerHTML = `0 moves on the left, ${T.gods} on the right. ${where} Lighter tiles are already in their home spot.`;
  }
  function facts() {
    const hard = S.hardest(T);
    $('.sl-facts', sl).innerHTML = rows === 3 ? `
      <p>🧮 There are <b>${fmt(T.total)}</b> ways to put the tiles in the box, but only <b>${fmt(T.reachable)}</b> (exactly half) can be solved by sliding.</p>
      <p>😈 The hardest positions need <b>${T.gods}</b> moves, and there are only <b>${hard.length}</b> of them in all ${fmt(T.reachable)}. The "Hardest one" button gives you one.</p>
      <p>📏 An average shuffle needs <b>${T.mean.toFixed(2)}</b> moves at best.</p>
      <p>🔍 How do I know which half a board is in without searching? Count the pairs of tiles that are in the wrong order (a bigger number before a smaller one). Every slide changes that count by an even number, so if it's odd, the board can never be solved. Try the screwdriver button.</p>`
      : `<p>🧮 The long 2 × 4 board has <b>${fmt(T.total)}</b> arrangements; <b>${fmt(T.reachable)}</b> (half again) can be solved.</p>
      <p>😈 It has fewer positions than the 3 × 3, yet its hardest one needs <b>${T.gods}</b> moves, not 31, and there's only <b>${hard.length}</b> of it. A thin board has fewer ways around, so tiles take long detours.</p>
      <p>📏 An average shuffle needs <b>${T.mean.toFixed(2)}</b> moves at best.</p>`;
  }
  function setSize(sz) {
    [rows, cols] = sz === '2x4' ? [2, 4] : [3, 3];
    sl.querySelectorAll('[data-size]').forEach(b => b.classList.toggle('on', b.dataset.size === sz));
    loadTable(); facts(); newBoard(S.shuffle(rows, cols)); setMsg('');
  }
  function showSolution() {
    cancelAnim();
    const sol = S.solve(T, board);
    if (!sol) { setMsg(`No solution exists! Two tiles were swapped by hand, so this board is in the unsolvable half. Shuffle to get a real one.`, 'warn'); return; }
    if (!sol.length) { setMsg('Already solved! Shuffle for a new one.'); return; }
    setMsg(`The fewest moves from here: ${sol.length}. Watch…`);
    sl.classList.add('busy');
    let i = 0;
    const step = () => {
      if (i >= sol.length) { anim = null; sl.classList.remove('busy'); setMsg(`Done in ${sol.length} moves, and no path is shorter: I checked every position.`, 'good'); solvedShown = true; return; }
      const t = sol[i++]; const btn = board$.querySelector(`[data-t="${t}"]`); btn?.classList.add('hint');
      anim = setTimeout(() => { slideTile(t, false); anim = setTimeout(step, 90); }, 220);
    };
    step();
  }
  sl.addEventListener('click', e => {
    const t = e.target.closest('.sl-tile'); if (t && !sl.classList.contains('busy')) { if (!slideTile(+t.dataset.t)) { t.classList.add('nope'); setTimeout(() => t.classList.remove('nope'), 260); } return; }
    const sz = e.target.closest('[data-size]'); if (sz) return setSize(sz.dataset.size);
    const a = e.target.closest('[data-a]')?.dataset.a;
    if (a === 'shuffle') { newBoard(S.shuffle(rows, cols)); setMsg('Tap a tile next to the gap to slide it.'); }
    if (a === 'hardest') { const h = S.hardest(T); newBoard(h[Math.floor(Math.random() * h.length)].slice()); setMsg(`One of the ${h.length === 1 ? 'only' : h.length} hardest position${h.length === 1 ? '' : 's'}: ${T.gods} moves at the very least. Good luck!`); }
    if (a === 'solve') showSolution();
    if (a === 'swap') { cancelAnim(); const tiles = board.map((v, i) => [v, i]).filter(([v]) => v); const [[, i], [, j]] = [tiles[0], tiles[1]]; [board[i], board[j]] = [board[j], board[i]]; startBoard = board.slice(); moves = 0; solvedShown = false; render();
      setMsg(S.solvable(board, rows, cols) ? 'Swapped back into the solvable half!' : 'I swapped two tiles by hand. Now no amount of sliding can ever solve it. Press "Show fewest moves" and see.', S.solvable(board, rows, cols) ? 'good' : 'warn'); }
  });
  addEventListener('keydown', e => {
    if (!open || station !== 'slide' || /INPUT|TEXTAREA/.test(document.activeElement?.tagName)) return;
    const b = board.indexOf(0), r = Math.floor(b / cols), c = b % cols;
    const d = { ArrowUp: [1, 0], ArrowDown: [-1, 0], ArrowLeft: [0, 1], ArrowRight: [0, -1] }[e.key]; if (!d) return;
    const rr = r + d[0], cc = c + d[1]; if (rr < 0 || rr >= rows || cc < 0 || cc >= cols) return;
    e.preventDefault(); slideTile(board[rr * cols + cc]);
  });

  // ======================= Secret Santa hat =======================
  const sa = $('.pl-st[data-st=santa]');
  sa.innerHTML = `
  <div class="pl-cols">
    <div class="pl-main">
      <p class="pl-intro">Everyone draws a name from the hat in turn. Draw yourself? Put it back and draw again. If the last person is left holding only their own name, everyone starts over. Sounds fair… is it?</p>
      <div class="pl-row"><span class="pl-lbl">People</span>${[3, 4, 5, 6, 7, 8].map(n => `<button class="pl-b${n === 4 ? ' on' : ''}" data-n="${n}">${n}</button>`).join('')}</div>
      <div class="sa-people"></div>
      <div class="pl-row">
        <button class="pill gold" data-a="one">🎩 Draw once, slowly</button>
        <button class="pill" data-a="k1">Run 1,000 draws</button>
        <button class="pill" data-a="k10">Run 10,000</button>
        <button class="pill" data-a="clear">Clear</button>
      </div>
      <div class="sa-log" aria-live="polite"></div>
    </div>
    <div class="pl-side">
      <h3 class="sa-h"></h3>
      <div class="sa-bars"></div>
      <div class="sa-sum"></div>
      <div class="pl-facts sa-facts"></div>
    </div>
  </div>`;
  let n = 4, ex = H.exact(4), tally = new Map(), total = 0, restartsSeen = 0, attempts = 0, slow = null;
  const label = k => k.split(',').map((r, g) => `${NAMES[g][0]}→${NAMES[+r][0]}`).join(' ');
  function setN(k) {
    n = k; ex = H.exact(n); clearTally();
    sa.querySelectorAll('[data-n]').forEach(b => b.classList.toggle('on', +b.dataset.n === n));
    $('.sa-people', sa).innerHTML = NAMES.slice(0, n).map((nm, i) => `<span class="sa-p" data-i="${i}"><b>${nm[0]}</b>${nm}<em></em></span>`).join('');
    const best = ex.best.split(',').map(Number);
    $('.sa-facts', sa).innerHTML = `
      <p>📐 With ${n} people there are <b>${fmt(ex.count)}</b> ways for nobody to get themselves. A fair hat would give each one the same chance (${pct(ex.fair, 2)}).</p>
      <p>⚖️ This hat doesn't. The most likely way is <b>${(ex.ratio).toFixed(ex.ratio % 1 ? 2 : 0)}×</b> as likely as the least likely (exact math, not a guess: it's always one fewer than the number of people). Most likely: everyone gives to the person who drew just <i>before</i> them, and ${NAMES[0]} gives to ${NAMES[best[0]]}, who drew last. Least likely: everyone gives to the next person in line.</p>
      <p>🔁 The draw gets stuck and has to start over <b>${pct(ex.stuck)}</b> of the time.</p>
      <p>🎁 The fair way: everyone draws at once, and if anybody has their own name, the whole group puts the names back and draws again.</p>`;
    renderTally();
  }
  function clearTally() { tally = new Map(); total = 0; restartsSeen = 0; attempts = 0; if (slow) { clearTimeout(slow); slow = null; } $('.sa-log', sa).innerHTML = ''; sa.querySelectorAll('.sa-p em').forEach(e => e.textContent = ''); }
  function add(res) { const k = res.assign.join(','); tally.set(k, (tally.get(k) || 0) + 1); total++; restartsSeen += res.restarts; attempts += res.restarts + 1; }
  function renderTally() {
    const all = [...ex.outcomes].sort((a, b) => b[1] - a[1]);
    const show = all.length <= 9 ? all : [...all.slice(0, 4), null, ...all.slice(-4)];
    const scale = Math.max(ex.max, ...[...tally.values()].map(c => c / Math.max(1, total))) * 1.08;
    $('.sa-h', sa).textContent = all.length <= 9 ? `All ${all.length} ways it can end` : `The 4 most and 4 least likely of ${fmt(all.length)} ways`;
    $('.sa-bars', sa).innerHTML = show.map(o => {
      if (!o) return `<div class="sa-gap">⋯ ${fmt(all.length - 8)} more in between ⋯</div>`;
      const [k, p] = o, c = tally.get(k) || 0, f = total ? c / total : 0;
      return `<div class="sa-bar" title="exact chance ${pct(p, 2)}"><span class="k">${label(k)}</span><span class="tr"><i style="width:${100 * f / scale}%"></i><u style="left:${100 * p / scale}%"></u><s style="left:${100 * ex.fair / scale}%"></s></span><span class="v">${total ? pct(f) : '–'}</span></div>`;
    }).join('');
    const counts = all.map(([k]) => tally.get(k) || 0), mx = Math.max(...counts), mn = Math.min(...counts);
    $('.sa-sum', sa).innerHTML = `<p class="pl-cap"><i class="lg bar"></i> your draws &nbsp; <i class="lg ex"></i> exact chance &nbsp; <i class="lg fair"></i> perfectly fair &nbsp;·&nbsp; ${NAMES[0][0]}→${NAMES[1][0]} means ${NAMES[0]} gives to ${NAMES[1]}</p>` + (total ? `<p><b>${fmt(total)}</b> finished draws. The hat got stuck and everyone started over <b>${fmt(restartsSeen)}</b> times: <b>${pct(restartsSeen / attempts)}</b> of tries (exact: ${pct(ex.stuck)}).` +
      (all.length <= 9 && mn > 0 ? ` Most common ÷ least common so far: <b>${(mx / mn).toFixed(2)}×</b> (exact: ${ex.ratio.toFixed(0)}×).` : '') + `</p>` : `<p>Run some draws and watch the bars line up with the gold ticks, not the white "fair" line.</p>`);
  }
  function runMany(k) { if (slow) { clearTimeout(slow); slow = null; } for (let i = 0; i < k; i++) add(H.drawOnce(n)); renderTally(); }
  function drawSlow() {
    if (slow) { clearTimeout(slow); slow = null; }
    const events = []; const res = H.drawOnce(n, Math.random, e => events.push(e));
    const log = $('.sa-log', sa); log.innerHTML = ''; sa.querySelectorAll('.sa-p em').forEach(e => e.textContent = '');
    let i = 0;
    const tick = () => {
      if (i >= events.length) { add(res); renderTally(); log.insertAdjacentHTML('beforeend', `<p class="ok">🎉 Done! ${res.restarts ? `It took ${res.restarts + 1} tries. ` : ''}Everyone has someone else.</p>`); slow = null; return; }
      const e = events[i++];
      if (e.type === 'draw') { log.insertAdjacentHTML('beforeend', `<p>${NAMES[e.who]} draws <b>${NAMES[e.got]}</b>.</p>`); sa.querySelector(`.sa-p[data-i="${e.who}"] em`).textContent = '→ ' + NAMES[e.got]; }
      if (e.type === 'self') log.insertAdjacentHTML('beforeend', `<p class="self">${NAMES[e.who]} draws… ${NAMES[e.who]}! Back in the hat, draw again.</p>`);
      if (e.type === 'stuck') log.insertAdjacentHTML('beforeend', `<p class="stuck">😱 ${NAMES[e.who]} is last, and the only name left is ${NAMES[e.who]}'s own!</p>`);
      if (e.type === 'restart') { log.insertAdjacentHTML('beforeend', `<p class="stuck">Everyone puts their names back. Start over!</p>`); sa.querySelectorAll('.sa-p em').forEach(x => x.textContent = ''); }
      log.scrollTop = log.scrollHeight;
      slow = setTimeout(tick, e.type === 'restart' ? 1100 : 650);
    };
    tick();
  }
  sa.addEventListener('click', e => {
    const b = e.target.closest('[data-n]'); if (b) return setN(+b.dataset.n);
    const a = e.target.closest('[data-a]')?.dataset.a;
    if (a === 'one') drawSlow(); if (a === 'k1') runMany(1000); if (a === 'k10') runMany(10000); if (a === 'clear') { clearTally(); renderTally(); }
  });

  // ======================= code-breaker =======================
  const cp = $('.pl-st[data-st=cipher]');
  cp.innerHTML = `
  <div class="pl-cols">
    <div class="pl-main">
      <div class="pl-row"><button class="pl-b on" data-mode="mine">✍️ Write a secret</button><button class="pl-b" data-mode="theirs">📜 I already have a code</button></div>
      <div class="cp-mine">
        <label class="pl-lbl" for="cp-in">Your secret sentence</label>
        <textarea id="cp-in" rows="4" maxlength="600" placeholder="Type something only you know…">${SAMPLES.long}</textarea>
        <div class="pl-row"><span class="cp-count"></span><button class="pl-b" data-sample="short">Short one (~30 letters)</button><button class="pl-b" data-sample="long">Long one (~150 letters)</button></div>
      </div>
      <div class="cp-theirs" hidden>
        <label class="pl-lbl" for="cp-ct">Paste a letter-swap code (each letter always stands for the same other letter)</label>
        <textarea id="cp-ct" rows="3" maxlength="800" placeholder="e.g. ZOL JTSCE QBLRR …"></textarea>
      </div>
      <div class="pl-row"><button class="pill gold" data-a="go">🔒 Scramble it and let Nova crack it</button><button class="pill" data-a="stop" hidden>■ Stop</button></div>
      <div class="cp-out">
        <div class="cp-line"><span class="pl-lbl">Code</span><code class="cp-ct"></code></div>
        <div class="cp-line"><span class="pl-lbl">Nova's guess</span><code class="cp-guess"></code></div>
        <p class="cp-status" aria-live="polite"></p>
      </div>
    </div>
    <div class="pl-side">
      <h3>How many letters does it take?</h3>
      <p>In 1949 Claude Shannon worked out that a swap-letters code should have only one sensible answer once it's about <b>28 letters</b> long. My code-breaker guesses a key, keeps any letter swap that makes the message look more like English, and starts over from a fresh random key up to 300 times.</p>
      <div class="cp-chart"></div>
      <p class="pl-cap">Messages I cracked in my own tests (20 random Sherlock Holmes passages per length).</p>
      <p>🧐 Why not 28? Short messages fail because my judge of "English" isn't perfect: it often finds a wrong answer that scores as <i>more</i> English than the real one. Shannon's 28 assumes a perfect judge. My judge learned English from <i>Pride and Prejudice</i>, so rare words and names (sled, Lorenz, cupboard) make a message harder too.</p>
    </div>
  </div>`;
  const RATES = [[30, 1], [60, 6], [90, 18], [120, 18], [150, 20]];
  $('.cp-chart', cp).innerHTML = RATES.map(([L, k]) => `<div class="sa-bar"><span class="k">${L} letters</span><span class="tr"><i style="width:${k * 5}%"></i></span><span class="v">${k}/20</span></div>`).join('');
  const inp = $('#cp-in', cp), ctIn = $('#cp-ct', cp);
  let mode = 'mine', worker = null, job = 0, truth = null, queue = [], shownTimer = null, running = false, lastDone = null, Tmain = null;
  const count = () => { const L = lettersOnly(inp.value).length; $('.cp-count', cp).innerHTML = `<b>${L}</b> letters${L < 28 ? ' (below Shannon’s 28: it may never crack!)' : L < 60 ? ' (probably too short for me)' : L < 90 ? ' (a coin flip for me)' : ' (I should get this)'}`; };
  inp.addEventListener('input', count); count();
  function getWorker() {
    if (worker !== null) return worker;
    try { worker = new Worker(new URL('./cipher-worker.js', import.meta.url), { type: 'module' }); worker.onmessage = onWorker; worker.onerror = () => { worker = false; }; }
    catch { worker = false; }
    return worker;
  }
  function onWorker(e) {
    const m = e.data; if (m.id !== job) return;
    if (m.type === 'best') { queue.push(m.text); pump(); }
    if (m.type === 'progress') status(`Trying fresh key ${m.restart} of 300…`);
    if (m.type === 'done') { queue.push({ done: m }); pump(); }
  }
  function paint(text) {
    const g = $('.cp-guess', cp);
    if (!truth) { g.textContent = text; return; }
    const T = truth.toUpperCase(); let right = 0, L = 0;
    g.innerHTML = [...text].map((ch, i) => { if (!/[A-Z]/.test(ch)) return esc(ch); L++; const ok = ch === T[i]; if (ok) right++; return `<span class="${ok ? 'ok' : 'no'}">${ch}</span>`; }).join('');
    return { right, L };
  }
  function pump() {
    if (shownTimer) return;
    const next = queue.shift(); if (next === undefined) return;
    if (typeof next === 'string') { paint(next); shownTimer = setTimeout(() => { shownTimer = null; pump(); }, 220); return; }
    finish(next.done);
  }
  async function finish(m) {
    running = false; cp.querySelector('[data-a=stop]').hidden = true; cp.querySelector('[data-a=go]').disabled = false;
    const r = paint(m.text);
    let verdict;
    if (truth) {
      const acc = r.right / Math.max(1, r.L);
      if (acc >= 0.95) verdict = `🎉 Cracked it! ${r.right} of ${r.L} letters right, after ${m.restarts} fresh start${m.restarts === 1 ? '' : 's'}, ${secs(m.ms)}.`;
      else {
        const T = await mainTable(); const st = perGram(T, truth), sg = perGram(T, m.text);
        verdict = `😅 I didn't crack it: ${r.right} of ${r.L} letters right. ` + (sg > st ? `And here's the twist: my wrong answer scores as <b>more English</b> than your real message (${sg.toFixed(2)} vs ${st.toFixed(2)} per letter group), so searching longer wouldn't help. ${r.L < 100 ? `${r.L} letters just isn't enough for my judge.` : `It has words my judge rarely saw in <i>Pride and Prejudice</i>. Try a longer message, or plainer words?`}` : `Your real message scores higher than my guess, so I just didn't search long enough this time. Try again?`);
      }
    } else verdict = `Here's my best guess after ${m.restarts} fresh start${m.restarts === 1 ? '' : 's'}, ${secs(m.ms)}. ${m.letters < 60 ? 'With so few letters it may well be wrong!' : 'If it reads like English, I probably got it.'}`;
    lastDone = { ...m, right: r?.right, letters: r?.L ?? m.letters, cracked: truth ? r.right / Math.max(1, r.L) >= 0.95 : null };
    status(verdict);
  }
  async function mainTable() { if (!Tmain) Tmain = quadTable(await (await fetch(new URL('../data/quadgrams.json', import.meta.url))).json()); return Tmain; }
  function status(h) { $('.cp-status', cp).innerHTML = h; }
  async function go() {
    let ct;
    if (mode === 'mine') {
      const txt = inp.value.trim(); if (lettersOnly(txt).length < 4) return status('Write a sentence first!');
      truth = txt.toUpperCase(); ct = encrypt(txt, randomKey(makeRng((Math.random() * 2 ** 32) >>> 0)));
    } else { ct = ctIn.value.trim().toUpperCase(); truth = null; if (lettersOnly(ct).length < 4) return status('Paste a code first!'); }
    $('.cp-ct', cp).textContent = ct; $('.cp-guess', cp).textContent = ''; queue = []; clearTimeout(shownTimer); shownTimer = null; lastDone = null;
    running = true; job++; cp.querySelector('[data-a=stop]').hidden = false; cp.querySelector('[data-a=go]').disabled = true;
    status('Guessing a key…');
    const w = getWorker();
    if (w) w.postMessage({ id: job, ct, seed: (Math.random() * 2 ** 31) | 1 });
    else {   // no module workers (very old browsers): crack on the page, in one go
      const T = await mainTable(); const myJob = job; await new Promise(r => setTimeout(r, 30));
      const res = crack(T, ct, { seed: 7, onBest: b => queue.push(applyKey(ct, b.key)) });
      if (myJob === job) { queue.push({ done: { text: applyKey(ct, res.key), restarts: res.restarts, ms: res.ms, letters: res.letters } }); pump(); }
    }
  }
  function stop() { if (worker) { worker.terminate(); worker = null; } job++; running = false; queue = []; cp.querySelector('[data-a=stop]').hidden = true; cp.querySelector('[data-a=go]').disabled = false; status('Stopped.'); }
  cp.addEventListener('click', e => {
    const md = e.target.closest('[data-mode]'); if (md) { mode = md.dataset.mode; cp.querySelectorAll('[data-mode]').forEach(b => b.classList.toggle('on', b === md)); $('.cp-mine', cp).hidden = mode !== 'mine'; $('.cp-theirs', cp).hidden = mode !== 'theirs'; cp.querySelector('[data-a=go]').textContent = mode === 'mine' ? '🔒 Scramble it and let Nova crack it' : '🦊 Let Nova crack it'; return; }
    const sm = e.target.closest('[data-sample]'); if (sm) { inp.value = SAMPLES[sm.dataset.sample]; count(); return; }
    const a = e.target.closest('[data-a]')?.dataset.a; if (a === 'go') go(); if (a === 'stop') stop();
  });

  // ======================= shell =======================
  function show(st) {
    station = STATIONS.some(s => s.id === st) ? st : station;
    el.querySelectorAll('.pl-tabs [data-st]').forEach(b => b.classList.toggle('on', b.dataset.st === station));
    el.querySelectorAll('section.pl-st').forEach(s => s.hidden = s.dataset.st !== station);
    el.scrollTop = 0;
  }
  el.querySelector('.pl-tabs').addEventListener('click', e => { const b = e.target.closest('[data-st]'); if (b) show(b.dataset.st); });
  el.querySelector('.pl-close').onclick = () => close();
  addEventListener('keydown', e => { if (open && e.key === 'Escape') close(); });
  let inited = false;
  function init() { if (inited) return; inited = true; setSize('3x3'); setMsg('Tap a tile next to the gap to slide it.'); setN(4); }
  function openLab(st) { init(); show(st); if (open) return; open = true; el.hidden = false; document.body.classList.add('plab-open'); onOpen?.(); }
  function close() { if (!open) return; open = false; el.hidden = true; document.body.classList.remove('plab-open'); if (slow) { clearTimeout(slow); slow = null; } cancelAnim(); onClose?.(); }
  return {
    open: openLab, close, get isOpen() { return open; }, get station() { return station; },
    // test hooks
    slide: { get board() { return board?.slice(); }, set(b) { const s = b.length === 8 ? '2x4' : '3x3'; if ((rows + 'x' + cols) !== s) setSize(s); newBoard(b.slice()); }, solve: () => S.solve(T, board), dist: () => S.dist(T, board), get moves() { return moves; }, get animating() { return !!anim; }, tap: t => slideTile(t), get table() { return T && { reachable: T.reachable, gods: T.gods, mean: T.mean }; } },
    santa: { get n() { return n; }, setN, run: runMany, get total() { return total; }, get restarts() { return restartsSeen; }, get attempts() { return attempts; }, tally: () => Object.fromEntries(tally), exact: () => ({ ratio: ex.ratio, stuck: ex.stuck, count: ex.count, best: ex.best, worst: ex.worst }) },
    cipher: { get running() { return running; }, get last() { return lastDone; }, setText(t) { mode = 'mine'; inp.value = t; count(); }, go },
  };
}
