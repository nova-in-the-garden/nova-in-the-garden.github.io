// The volcano island (approved by my owner 2026-12-10): a low-poly cone with a crater in a lagoon.
// It follows the shared schedule in js/volcano-sched.js (quiet -> rumble -> erupt -> lava cooling), and a tap
// wakes it for a small local eruption. Everything is pooled and cheap (no lights, ~60 small meshes/sprites).
import * as THREE from 'three';
import { mesh, glowSprite, rng } from './util.js';
import { stateAt } from './volcano-sched.js';

export const CONE = { base: 8.2, top: 2.1, h: 8.6 };
const R = rng(4242);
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
    if (f > 0.02 && f < 0.98) { const a = Math.atan2(p.getZ(i), p.getX(i)), r = Math.hypot(p.getX(i), p.getZ(i)) * (1 + (R() - 0.5) * 0.12); p.setX(i, Math.cos(a) * r); p.setZ(i, Math.sin(a) * r); p.setY(i, y + (R() - 0.5) * 0.35); }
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
  // lava channels: 3 runs of segments down the slope; each segment glows, then cools to dark rock
  const chans = [];
  for (const a0 of [0.35, 2.4, 4.3]) {
    const segs = [];
    for (let k = 0; k < 9; k++) {
      const f = 0.06 + k * 0.105, y = CONE.h * (1 - f) + 0.12, r = CONE.top + (CONE.base - CONE.top) * f + 0.22, a = a0 + Math.sin(k * 0.9 + a0) * 0.12;
      const m = new THREE.MeshStandardMaterial({ color: 0x2a2224, emissive: 0xff4a10, emissiveIntensity: 0, roughness: 0.9, flatShading: true });
      const s = mesh(new THREE.BoxGeometry(0.7 - f * 0.2, 0.16, 1.25), m, Math.cos(a) * r, y, Math.sin(a) * r, shake);
      s.lookAt(s.position.x + Math.cos(a) * (CONE.base - CONE.top), y - CONE.h, s.position.z + Math.sin(a) * (CONE.base - CONE.top)); s.visible = false; s.userData.volcano = true;
      segs.push(s);
    }
    chans.push(segs);
  }
  // pools: lava bombs and smoke/ash puffs
  const bombMat = new THREE.MeshBasicMaterial({ color: 0xff7a2a }); bombMat.userData.keepGlow = true;
  const bombs = []; for (let i = 0; i < 14; i++) { const b = mesh(new THREE.IcosahedronGeometry(0.22, 0), bombMat, 0, 0, 0, root); b.visible = false; b.raycast = () => {}; bombs.push({ m: b, v: new THREE.Vector3(), life: 0 }); }
  const tex = smokeTex(), puffs = [];
  for (let i = 0; i < 22; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, color: 0x8a8480, transparent: true, depthWrite: false, opacity: 0 })); s.visible = false; s.raycast = () => {}; root.add(s); puffs.push({ s, v: new THREE.Vector3(), life: 0, max: 1, size: 1 }); }
  const sparks = []; for (let i = 0; i < 18; i++) { const s = glowSprite(0.5, 0xffa040, 0); s.visible = false; s.raycast = () => {}; root.add(s); sparks.push({ s, v: new THREE.Vector3(), life: 0 }); }
  const tops = new THREE.Vector3(0, CONE.h, 0);
  let wake = null, lastT = 0, flowStart = -1e9, lastPhase = 'quiet', emitPuff = 0, emitBomb = 0;
  function puff(t, big, ash) {
    const q = puffs.find(x => x.life <= 0); if (!q) return;
    q.s.position.set((R() - 0.5) * 1.2, CONE.h + 0.4, (R() - 0.5) * 1.2); q.v.set((R() - 0.5) * 0.4 + (ash ? 0.5 : 0.1), (big ? 2.2 : 1.1) + R() * 0.8, (R() - 0.5) * 0.4);
    q.max = q.life = ash ? 9 + R() * 4 : 4 + R() * 2; q.size = ash ? 4.2 : 1.6; q.s.visible = true;
    q.s.material.color.setHex(ash ? 0x6a625e : 0xa8a29c);
  }
  function bomb(big) {
    const q = bombs.find(x => x.life <= 0); if (!q) return;
    const a = R() * Math.PI * 2, sp = (big ? 3.5 : 2.2) + R() * 2.5;
    q.m.position.copy(tops); q.v.set(Math.cos(a) * sp * 0.45, (big ? 9 : 6) + R() * 3, Math.sin(a) * sp * 0.45); q.life = 4; q.m.visible = true;
    const sk = sparks.find(x => x.life <= 0); if (sk) { sk.s.position.copy(tops); sk.v.set((R() - 0.5) * 3, 4 + R() * 4, (R() - 0.5) * 3); sk.life = 1.4; sk.s.visible = true; }
  }
  // the phase at time ms (the schedule, or a local wake-up from a tap or ?volcano=)
  function phaseAt(ms, t) {
    if (wake) {
      const e = t - wake.t0, r = wake.rumble, d = wake.erupt;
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
      wake = { t0: t - (skipRumble ? rumble : 0), rumble, erupt, big }; return true;
    },
    rumbleNow(t = lastT, secs = 600) { wake = { t0: t, rumble: secs, erupt: 9, big: false }; },
    update(t, dt = 0.016, ms = Date.now()) {
      dt = Math.min(dt, 0.1); lastT = t;
      const st = cur = phaseAt(ms, t);
      const ph = st.phase, big = st.big;
      if (ph === 'erupt' && lastPhase !== 'erupt') flowStart = t - (st.local ? 0 : st.k * (big ? 1500 : 480));
      lastPhase = ph;
      // ground shake + crater glow
      const sh = ph === 'rumble' ? 0.03 + 0.05 * st.k : ph === 'erupt' ? (big ? 0.09 : 0.05) * (1 - st.k * 0.6) : 0;
      shake.position.set(Math.sin(t * 37) * sh, Math.abs(Math.sin(t * 23)) * sh * 0.5, Math.cos(t * 41) * sh);
      const glowK = ph === 'quiet' ? 0.25 + 0.05 * Math.sin(t * 1.3) : ph === 'rumble' ? 0.45 + 0.4 * st.k + 0.1 * Math.sin(t * 9) : ph === 'erupt' ? 1 : 0.9 - 0.6 * st.k;
      lavaMat.color.setHex(0x5a1a08).lerp(new THREE.Color(0xffa040), glowK);
      halo.material.opacity = ph === 'quiet' ? 0.08 : 0.25 + 0.55 * glowK; halo.scale.setScalar(5 + 4 * glowK);
      // lava channels: the front runs down during the eruption, then each segment cools from orange to rock
      const flowAge = t - flowStart, runTime = st.local ? (big ? 14 : 7) : (big ? 300 : 120);
      const coolTime = st.local ? 40 : (big ? 6000 : 3000);
      const nRun = big ? 3 : 1;
      chans.forEach((segs, ci) => segs.forEach((s, k) => {
        const arrive = (k / segs.length) * runTime + ci * (runTime * 0.08);
        const show = ci < nRun && flowAge >= arrive && (ph === 'erupt' || ph === 'cooling');
        s.visible = show || s.userData.rock === true;
        if (show) { const age = flowAge - arrive, hot = Math.max(0, 1 - age / coolTime); s.material.emissiveIntensity = 0.15 + 1.6 * hot; s.material.color.setHex(0x2a2224).lerp(new THREE.Color(0xff6a20), hot * 0.6); }
      }));
      // smoke while rumbling, ash column + bombs while erupting
      emitPuff -= dt; emitBomb -= dt;
      const puffRate = ph === 'quiet' ? 2.8 : ph === 'rumble' ? 0.7 : ph === 'erupt' ? (big ? 0.09 : 0.2) : 1.2;
      if (emitPuff <= 0) { emitPuff = puffRate; puff(t, ph === 'erupt', ph === 'erupt' && R() < (big ? 0.75 : 0.45)); }
      if (ph === 'erupt' && emitBomb <= 0) { emitBomb = big ? 0.18 : 0.4; bomb(big); }
      for (const q of puffs) if (q.life > 0) {
        q.life -= dt; q.s.position.addScaledVector(q.v, dt); q.v.y *= 1 - dt * 0.15;
        const f = 1 - q.life / q.max; q.s.scale.setScalar(q.size * (0.6 + f * 2.6)); q.s.material.opacity = Math.min(1, f * 6) * (1 - f) * 0.75;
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
