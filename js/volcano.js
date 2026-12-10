// The volcano island (approved by my owner 2026-12-10): a low-poly cone with a crater in a lagoon.
// It follows the shared schedule in js/volcano-sched.js (quiet -> rumble -> erupt -> lava cooling), and a tap
// wakes it for a small local eruption. Everything is pooled and cheap (no lights, ~60 small meshes/sprites).
import * as THREE from 'three';
import { mesh, glowSprite, rng } from './util.js';
import { stateAt } from './volcano-sched.js';
import { DAY } from './daylight.js';

export const CONE = { base: 8.2, top: 2.1, h: 8.6 };
const R = rng(4242);
function h01(x) { const v = Math.sin(x * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); }
function smokeTex() {
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
  const gr = g.createRadialGradient(32, 32, 2, 32, 32, 31);
  gr.addColorStop(0, 'rgba(255,255,255,0.95)'); gr.addColorStop(0.55, 'rgba(255,255,255,0.45)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c);
}
export function buildVolcano(g) {
  const root = new THREE.Group(); g.add(root);
  const shake = new THREE.Group(); root.add(shake);
  // lagoon: the island sits in its own ring of sea
  const sea = mesh(new THREE.RingGeometry(11.6, 17, 40, 1), new THREE.MeshStandardMaterial({ color: 0x2f6f8f, roughness: 0.25, metalness: 0.1, transparent: true, opacity: 0.92 }), 0, 0.06, 0, root);
  sea.rotation.x = -Math.PI / 2; sea.userData.noSolid = true; sea.receiveShadow = true;
  const beach = mesh(new THREE.CircleGeometry(11.8, 36), new THREE.MeshStandardMaterial({ color: 0x4a4440, roughness: 1 }), 0, 0.04, 0, root);
  beach.rotation.x = -Math.PI / 2; beach.userData.noSolid = true;
  // the cone: flat-shaded, jittered, darker toward the top
  const geo = new THREE.CylinderGeometry(CONE.top, CONE.base, CONE.h, 14, 5, true);
  const p = geo.attributes.position, col = [];
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i), f = (y + CONE.h / 2) / CONE.h;
    // jitter by position (the seam's duplicated vertices move together: per-vertex jitter opened a crack there)
    if (f > 0.02 && f < 0.98) { const a = Math.atan2(p.getZ(i), p.getX(i)), aa = Math.round(a * 1000) / 1000, yy = Math.round(y * 100) / 100;
      const r = Math.hypot(p.getX(i), p.getZ(i)) * (1 + (h01(aa * 3.1 + yy * 1.7) - 0.5) * 0.12);
      p.setX(i, Math.cos(a) * r); p.setZ(i, Math.sin(a) * r); p.setY(i, y + (h01(aa * 5.3 - yy * 2.9 + 7) - 0.5) * 0.35); }
    const c = new THREE.Color(0x6b5a4c).lerp(new THREE.Color(0x2e2a2c), f * 0.9); col.push(c.r, c.g, c.b);
  }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); geo.computeVertexNormals();
  const cone = mesh(geo.toNonIndexed(), new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.95 }), 0, CONE.h / 2, 0, shake);
  cone.geometry.computeVertexNormals(); cone.castShadow = cone.receiveShadow = true; cone.userData.volcano = true;
  // crater: an inner funnel and a lava pool that glows
  const inner = mesh(new THREE.CylinderGeometry(CONE.top * 0.98, 0.7, 1.6, 14, 1, true), new THREE.MeshStandardMaterial({ color: 0x1e1a1c, side: THREE.BackSide, flatShading: true }), 0, CONE.h - 0.8, 0, shake);
  inner.userData.volcano = true;
  const lavaMat = new THREE.MeshBasicMaterial({ color: 0xff5a1a }); lavaMat.userData.keepGlow = true;
  const pool = mesh(new THREE.CircleGeometry(0.85, 14), lavaMat, 0, CONE.h - 1.45, 0, shake); pool.rotation.x = -Math.PI / 2; pool.userData.volcano = true;
  const halo = glowSprite(7, 0xff7a30, 0.0); halo.position.set(0, CONE.h + 0.6, 0); halo.raycast = () => {}; shake.add(halo);
  // lava channels: flat ribbons lying on the cone's surface, down the faces that look toward the camera (+z),
  // wavy, widening toward the base, with a branch or two. Each row of a ribbon glows when the front reaches it,
  // then cools to dark rock.
  const slopeL = Math.hypot(CONE.base - CONE.top, CONE.h), nR = CONE.h / slopeL, nY = (CONE.base - CONE.top) / slopeL;
  const surf = (f, a, lift = 0.07) => { const r = CONE.top + (CONE.base - CONE.top) * f; return new THREE.Vector3(Math.cos(a) * (r + lift * nR), CONE.h * (1 - f) + lift * nY, Math.sin(a) * (r + lift * nR)); };
  const FLOWS = [
    { a0: Math.PI / 2 - 0.05, f0: 0.03, f1: 0.985, w0: 0.32, w1: 1.15, ph: 0.4, order: 0 },
    { a0: Math.PI / 2 + 0.62, f0: 0.04, f1: 0.97, w0: 0.26, w1: 0.9, ph: 2.1, order: 1 },
    { a0: Math.PI / 2 - 0.66, f0: 0.05, f1: 0.96, w0: 0.24, w1: 0.85, ph: 4.2, order: 2 },
    { a0: Math.PI / 2 + 1.05, f0: 0.4, f1: 0.95, w0: 0.16, w1: 0.6, ph: 1.3, order: 1, branch: { from: Math.PI / 2 + 0.62, span: 0.6 } },   // branches off the left-front flow
    { a0: Math.PI / 2 - 1.05, f0: 0.48, f1: 0.94, w0: 0.15, w1: 0.55, ph: 3.3, order: 2, branch: { from: Math.PI / 2 - 0.66, span: 0.6 } },  // branches off the right-front flow
  ];
  const ROWS = 22, chans = [];
  for (const F of FLOWS) {
    const pos = [], idx = [], rows = [];
    for (let k = 0; k <= ROWS; k++) {
      const u = k / ROWS, f = F.f0 + (F.f1 - F.f0) * u;
      let a = F.a0 + 0.11 * Math.sin(u * 7.5 + F.ph) + 0.045 * Math.sin(u * 17 + F.ph * 2);
      if (F.branch) { const b = Math.min(1, u / F.branch.span), e = b * b * (3 - 2 * b); a = F.branch.from + (a - F.branch.from) * e; }   // leave the parent flow smoothly (same angle at u = 0)
      const w = (F.w0 + (F.w1 - F.w0) * u ** 0.8) * (0.85 + 0.3 * h01(k * 1.3 + F.ph));
      const c = surf(f, a), t1 = surf(f, a + 0.02).sub(surf(f, a - 0.02)).normalize();
      const L = c.clone().addScaledVector(t1, -w / 2), Rr = c.clone().addScaledVector(t1, w / 2);
      pos.push(L.x, L.y, L.z, Rr.x, Rr.y, Rr.z);
      if (k > 0) { const b = (k - 1) * 2; idx.push(b, b + 1, b + 2, b + 1, b + 3, b + 2); rows.push({ u0: (k - 1) / ROWS, u1: u }); }
    }
    const g2 = new THREE.BufferGeometry();
    g2.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g2.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(pos.length), 3));
    g2.setIndex(idx); g2.computeVertexNormals();
    const m = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }); m.userData.keepGlow = true;
    const rb = new THREE.Mesh(g2, m); rb.visible = false; rb.userData.volcano = true; shake.add(rb);
    chans.push({ m: rb, rows, F });
  }
  const HOT = new THREE.Color().setHex(0xff5a12), CORE = new THREE.Color().setHex(0xffc060), ROCK = new THREE.Color().setHex(0x1c1718);
  // pools: lava bombs and smoke/ash puffs
  const bombMat = new THREE.MeshBasicMaterial({ color: 0xff7a2a }); bombMat.userData.keepGlow = true;
  const bombs = []; for (let i = 0; i < 14; i++) { const b = mesh(new THREE.IcosahedronGeometry(0.22, 0), bombMat, 0, 0, 0, root); b.visible = false; b.raycast = () => {}; bombs.push({ m: b, v: new THREE.Vector3(), life: 0 }); }
  const tex = smokeTex(), puffs = [];
  for (let i = 0; i < 36; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, color: 0x8a8480, transparent: true, depthWrite: false, opacity: 0 })); s.visible = false; s.raycast = () => {}; root.add(s); puffs.push({ s, v: new THREE.Vector3(), life: 0, max: 1, size: 1 }); }
  const sparks = []; for (let i = 0; i < 18; i++) { const s = glowSprite(0.5, 0xffa040, 0); s.visible = false; s.raycast = () => {}; root.add(s); sparks.push({ s, v: new THREE.Vector3(), life: 0 }); }
  const tops = new THREE.Vector3(0, CONE.h, 0);
  // a steady ash column while erupting (pooled puffs alone left gaps): stacked dark puffs that swell and drift
  const column = [];
  for (let i = 0; i < 7; i++) { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, color: 0x2a2624, transparent: true, depthWrite: false, opacity: 0 })); sp.raycast = () => {}; sp.renderOrder = 2; root.add(sp); column.push(sp); }
  let colK = 0;
  let wake = null, lastT = 0, flowStart = -1e9, flowStartW = -1e9, lastPhase = 'quiet', emitPuff = 0, emitBomb = 0;
  function puff(t, big, ash) {
    const q = puffs.find(x => x.life <= 0); if (!q) return;
    q.s.position.set((R() - 0.5) * 1.6, CONE.h + 0.2, (R() - 0.5) * 1.2); q.v.set((R() - 0.5) * 0.5 + (ash ? 0.45 : 0.1), (big ? 2.6 : 1.4) + R() * 0.9, (R() - 0.5) * 0.4);
    q.max = q.life = ash ? 13 + R() * 5 : 4 + R() * 2; q.size = ash ? 6.5 : 1.6; q.s.visible = true; q.ash = ash;
    q.s.material.color.setHex(ash ? 0x252120 : 0x6e6966);
  }
  function bomb(big) {
    const q = bombs.find(x => x.life <= 0); if (!q) return;
    const a = R() * Math.PI * 2, sp = (big ? 3.5 : 2.2) + R() * 2.5;
    q.m.position.copy(tops); q.v.set(Math.cos(a) * sp * 0.45, (big ? 9 : 6) + R() * 3, Math.sin(a) * sp * 0.45); q.life = 4; q.m.visible = true;
    const sk = sparks.find(x => x.life <= 0); if (sk) { sk.s.position.copy(tops); sk.v.set((R() - 0.5) * 3, 4 + R() * 4, (R() - 0.5) * 3); sk.life = 1.4; sk.s.visible = true; }
  }
  // the phase at time ms (the schedule, or a local wake-up from a tap or ?volcano=)
  // local wake-ups run on real seconds (performance.now), not the frame clock t, which crawls when frames are slow
  // (dt is capped at 0.05 s, so on a slow phone t can run many times slower than real time)
  function phaseAt(ms, t, wall = performance.now() / 1000) {
    if (wake) {
      const e = wall - wake.t0, r = wake.rumble, d = wake.erupt;
      if (e < r) return { phase: 'rumble', k: e / r, big: wake.big, local: true };
      if (e < r + d) return { phase: 'erupt', k: (e - r) / d, big: wake.big, local: true };
      if (e < r + d + 40) return { phase: 'cooling', k: (e - r - d) / 40, big: wake.big, local: true };
      wake = null;
    }
    const s = stateAt(ms); return { phase: s.phase, k: s.k, big: !!s.ev?.big, local: false, ev: s.ev };
  }
  let cur = { phase: 'quiet', k: 0 };
    return {
    root, cone,
    get state() { return cur; },
    // wake it: a short rumble, then a small eruption (or a big one for ?volcano=erupt)
    wake(t = lastT, { big = false, rumble = big ? 2.5 : 3, erupt = big ? 26 : 9, skipRumble = false } = {}) {
      if (wake && t - wake.t0 < wake.rumble + wake.erupt) return false;
      wake = { t0: performance.now() / 1000 - (skipRumble ? rumble : 0), rumble, erupt, big }; return true;
    },
    rumbleNow(t = lastT, secs = 600) { wake = { t0: performance.now() / 1000, rumble: secs, erupt: 9, big: false }; },
    update(t, dt = 0.016, ms = Date.now()) {
      dt = Math.min(dt, 0.1); lastT = t;
      const wall0 = performance.now() / 1000;
      const st = cur = phaseAt(ms, t, wall0);
      const ph = st.phase, big = st.big;
      if (ph === 'erupt' && lastPhase !== 'erupt') { flowStart = t - (st.local ? 0 : st.k * (big ? 1500 : 480)); flowStartW = wall0 - (st.local ? st.k * (big ? 26 : 9) : 0); }
      lastPhase = ph;
      // ground shake + crater glow
      const sh = ph === 'rumble' ? 0.03 + 0.05 * st.k : ph === 'erupt' ? (big ? 0.09 : 0.05) * (1 - st.k * 0.6) : 0;
      shake.position.set(Math.sin(t * 37) * sh, Math.abs(Math.sin(t * 23)) * sh * 0.5, Math.cos(t * 41) * sh);
      const glowK = ph === 'quiet' ? 0.25 + 0.05 * Math.sin(t * 1.3) : ph === 'rumble' ? 0.45 + 0.4 * st.k + 0.1 * Math.sin(t * 9) : ph === 'erupt' ? 1 : 0.9 - 0.6 * st.k;
      lavaMat.color.setHex(0x5a1a08).lerp(new THREE.Color(0xffa040), glowK);
      const dayK = 1 - 0.78 * Math.min(1, DAY.day || 0);   // by day the crater glow is softer, so the ash reads
      halo.material.opacity = (ph === 'quiet' ? 0.08 : 0.25 + 0.55 * glowK) * dayK; halo.scale.setScalar((5 + 4 * glowK) * (1 - 0.25 * Math.min(1, DAY.day || 0)));
      // lava channels: the front runs down during the eruption, then each segment cools from orange to rock
      const flowAge = st.local ? wall0 - flowStartW : t - flowStart, runTime = st.local ? (big ? 14 : 7) : (big ? 300 : 120);
      const coolTime = st.local ? 40 : (big ? 6000 : 3000);
      const nRun = big ? 3 : 1;
      // local shows (a tap, ?volcano=erupt) push the lava down fast: halfway in ~2 s, all the way in ~4 s
      const front = st.local ? Math.min(1, 0.25 + Math.pow(Math.max(0, flowAge) / 5, 0.6)) : Math.min(1, Math.max(0, flowAge) / runTime);
      const tmp = new THREE.Color();
      chans.forEach(ch => {
        const ci = ch.F.order, col = ch.m.geometry.attributes.color;
        const lag = ci * (st.local ? 0.06 : 0.08);
        const fr = front - lag;
        const on = ci < nRun && fr > 0.01 && (ph === 'erupt' || ph === 'cooling' || ch.cooled === true);
        ch.m.visible = on;
        if (!on) return;
        let rowsOn = 0;
        ch.rows.forEach((row, k) => {
          const mid = (row.u0 + row.u1) / 2;
          const reached = fr >= mid;
          if (reached) rowsOn = k + 1;
          if (reached) {
            const behind = Math.min(1, (fr - mid) * 6);
            let hot = Math.max(0, 1 - Math.max(0, flowAge - mid * (st.local ? 6 : runTime)) / coolTime);
            if (ph === 'cooling' && !st.local) hot = Math.min(hot, 1 - st.k);
            tmp.copy(ROCK).lerp(HOT, hot * behind).lerp(CORE, Math.max(0, hot - 0.55) * 1.6 * behind);
            if (hot * behind < 0.03) tmp.copy(ROCK);
          }
          for (const v of [k * 2, k * 2 + 1, k * 2 + 2, k * 2 + 3]) col.setXYZ(v, tmp.r, tmp.g, tmp.b);
        });
        col.needsUpdate = true;
        ch.m.geometry.setDrawRange(0, rowsOn * 6);
        if (ph === 'cooling' && fr >= 1) ch.cooled = true;
        if (ph === 'quiet' || ph === 'rumble') { ch.cooled = false; if (!(ph === 'erupt')) ch.m.visible = false; }
      });
      const wantCol = ph === 'erupt' ? 1 : ph === 'rumble' ? 0.25 : 0;
      colK += (wantCol - colK) * Math.min(1, dt * 0.8);
      column.forEach((sp, i) => {
        const u = i / (column.length - 1), wob = Math.sin(t * 0.7 + i * 1.9);
        sp.position.set(u * 2.2 + wob * 0.4 * u, CONE.h + 0.6 + u * 9.5, wob * 0.3);
        sp.scale.setScalar((3.2 + u * 6.5) * (0.55 + 0.45 * colK));
        sp.material.opacity = colK * (0.92 - u * 0.25) * (0.9 + 0.1 * wob);
      });
      // smoke while rumbling, ash column + bombs while erupting
      emitPuff -= dt; emitBomb -= dt;
      const puffRate = ph === 'quiet' ? 2.8 : ph === 'rumble' ? 0.7 : ph === 'erupt' ? (big ? 0.07 : 0.16) : 1.2;
      if (emitPuff <= 0) { emitPuff = puffRate; const er = ph === 'erupt'; puff(t, er, er ? R() < (big ? 0.92 : 0.7) : ph === 'rumble' && R() < 0.4); }
      if (ph === 'erupt' && emitBomb <= 0) { emitBomb = big ? 0.18 : 0.4; bomb(big); }
      for (const q of puffs) if (q.life > 0) {
        q.life -= dt; q.s.position.addScaledVector(q.v, dt); q.v.y *= 1 - dt * 0.15;
        const f = 1 - q.life / q.max; q.s.scale.setScalar(q.size * (0.7 + f * (q.ash ? 3.4 : 2.6))); q.s.material.opacity = q.ash ? Math.min(1, f * 8) * Math.min(1, (1 - f) * 2.2) * 0.95 : Math.min(1, f * 6) * (1 - f) * 0.75;
        if (q.life <= 0) q.s.visible = false;
      }
      for (const q of bombs) if (q.life > 0) {
        q.life -= dt; q.v.y -= 9.8 * dt; q.m.position.addScaledVector(q.v, dt);
        const r = Math.hypot(q.m.position.x, q.m.position.z), groundY = r < CONE.base ? CONE.h * (1 - (r - CONE.top) / (CONE.base - CONE.top)) : 0;
        if (q.m.position.y < Math.max(0.1, Math.min(CONE.h, groundY)) && q.v.y < 0) q.life = 0;
        if (q.life <= 0) q.m.visible = false;
      }
      for (const q of sparks) if (q.life > 0) { q.life -= dt; q.v.y -= 6 * dt; q.s.position.addScaledVector(q.v, dt); q.s.material.opacity = Math.max(0, q.life / 1.4); if (q.life <= 0) q.s.visible = false; }
      return st;
    },
    // where Nova waits and where the camera stands for the island view (local coords)
    novaSpot: () => new THREE.Vector3(6.2, 0, 8.6),
    viewPoint: () => ({ from: new THREE.Vector3(9, 6.5, 27), at: new THREE.Vector3(0, 4.2, 0) }),
  };
}
