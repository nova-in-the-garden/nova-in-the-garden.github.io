// The skating pond (the owner said yes 2026-12-11): a small pond beside Hearthside Village that freezes in
// winter and thaws in spring, with a stone you can slide across the ice. A stylized toy, not a simulation:
// how far the stone glides depends on the temperature (farthest near -7 C, shorter as it nears 0 C, a bit
// shorter when it's very cold), after what I learned about ice friction (Weber et al. 2018; the 2019 CNRS film).
// The temperature is modeled here (the site had none): a seasonal curve + time of day + the day's weather +
// the volcanic haze cooling, all deterministic for a given date, so ?date= and ?time= previews are honest.
import * as THREE from 'three';
import { mat, mesh, rng } from './util.js';
import { ymd } from './holiday.js';
import { RINK } from './society-engine.js';

export { RINK };
export const BEST_T = -7;           // friction is lowest around here (Weber et al. 2018)
export const BEST_GLIDE = 10.2;     // metres, at the best temperature (a toy number)
const WEIGHT = { clear: [0.5, -1.5], cloud: [1.2, 1.2], snow: [0.2, 0.2], fog: [0.3, 0.3], rain: [0.8, 0.8] };   // [day, night] offsets, C

const hash = n => { let x = (n >>> 0) + 0x9e3779b9; x = Math.imul(x ^ (x >>> 16), 0x21f0aaad); x = Math.imul(x ^ (x >>> 15), 0x735a2d97); return ((x ^ (x >>> 15)) >>> 0) / 4294967295; };

// how far a stone glides at temperature T (C), metres. A bump around -7 C: steep on the warm side (the film turns
// sticky as ice nears 0 C), gentle on the cold side (the surface layer thins a little when it's very cold).
export function glideAt(T) {
  const s = T > BEST_T ? 4.2 : 17;
  return BEST_GLIDE * Math.exp(-0.5 * ((T - BEST_T) / s) ** 2);
}

// 0 = open water, 1 = solid ice. Freezes over in the last week of November, solid all winter, goes out in early March.
export function iceAmount(date) {
  const z = ymd(date), md = z.mo * 100 + z.d;
  if (md >= 1201 || md <= 228) return 1;
  if (md >= 1124 && md <= 1130) return Math.max(0, (z.d - 23) / 8);
  if (md >= 301 && md <= 310) return Math.max(0, 1 - z.d / 10);
  return 0;
}

// the world's temperature at the pond, C
export function pondTemp(date, kind = 'clear', dT = 0, hourOverride) {
  const q = new URLSearchParams(typeof location !== 'undefined' ? location.search : '').get('temp');
  if (q != null && q !== '' && isFinite(+q)) return +q;
  const z = ymd(date), doy = Math.round((Date.UTC(z.y, z.mo - 1, z.d) - Date.UTC(z.y, 0, 0)) / 864e5);
  const hour = hourOverride ?? (z.h + z.mi / 60);
  const base = 11 - 16 * Math.cos(2 * Math.PI * (doy - 15) / 365);                  // coldest mid-January, warmest mid-July
  const diurnal = 3.5 * Math.cos(2 * Math.PI * (hour - 15.5) / 24);                   // warmest mid-afternoon, coldest before dawn
  const dayNoise = (hash(z.y * 10000 + z.mo * 100 + z.d + 77) * 2 - 1) * 3;           // some days run colder or warmer
  const w = WEIGHT[kind] || WEIGHT.clear, night = hour < 7 || hour >= 18;
  return base + diurnal + dayNoise + (night ? w[1] : w[0]) + dT;
}

export const fmtT = T => { const r = Math.round(T); return (r < 0 ? '−' + (-r) : String(r === 0 ? 0 : r)) + ' °C'; };

// the lumpy outline of the pond, so it isn't a perfect circle
const edge = a => RINK.r * (1 + 0.055 * Math.sin(3 * a + 0.7) + 0.04 * Math.sin(5 * a + 2.1) + 0.02 * Math.sin(9 * a));
function blob(r0 = 1, seg = 72) {
  const sh = new THREE.Shape();
  for (let i = 0; i <= seg; i++) { const a = i / seg * Math.PI * 2, r = edge(a) * r0; i ? sh.lineTo(Math.cos(a) * r, -Math.sin(a) * r) : sh.moveTo(Math.cos(a) * r, -Math.sin(a) * r); }
  return new THREE.ShapeGeometry(sh, 1);
}

function iceTexture() {
  const S = 512, c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d'), R = rng(2026);
  const grd = g.createRadialGradient(S / 2, S / 2, 20, S / 2, S / 2, S / 2);
  grd.addColorStop(0, '#c9ecf8'); grd.addColorStop(0.7, '#a8dcf0'); grd.addColorStop(1, '#7ec0de');
  g.fillStyle = grd; g.fillRect(0, 0, S, S);
  for (let i = 0; i < 90; i++) { g.fillStyle = `rgba(255,255,255,${0.05 + R() * 0.1})`; g.beginPath(); g.ellipse(R() * S, R() * S, 10 + R() * 40, 4 + R() * 14, R() * 3, 0, 7); g.fill(); }   // frosty patches
  g.lineCap = 'round';
  for (let i = 0; i < 9; i++) {   // cracks: jagged white lines, thin ones branching off
    let x = S / 2 + (R() - 0.5) * 220, y = S / 2 + (R() - 0.5) * 220, a = R() * 6.28;
    const walk = (x, y, a, n, w) => { g.beginPath(); g.moveTo(x, y); for (let k = 0; k < n; k++) { a += (R() - 0.5) * 0.9; x += Math.cos(a) * (12 + R() * 22); y += Math.sin(a) * (12 + R() * 22); g.lineTo(x, y); if (R() < 0.12 && w > 0.8) walk(x, y, a + (R() < 0.5 ? 1 : -1) * 0.8, 4, w * 0.6); } g.strokeStyle = `rgba(255,255,255,${0.5 + R() * 0.3})`; g.lineWidth = w; g.stroke(); };
    walk(x, y, a, 9 + Math.floor(R() * 8), 1.4 + R() * 1.2);
  }
  for (let i = 0; i < 14; i++) {   // skate scratches: long shallow arcs
    g.strokeStyle = `rgba(255,255,255,${0.12 + R() * 0.16})`; g.lineWidth = 1 + R() * 1.2; g.beginPath();
    g.arc(S / 2 + (R() - 0.5) * 160, S / 2 + (R() - 0.5) * 160, 70 + R() * 170, R() * 6.28, R() * 6.28 + 1.4 + R() * 1.6); g.stroke();
  }
  for (let i = 0; i < 40; i++) { g.fillStyle = `rgba(120,170,200,${0.15 + R() * 0.2})`; g.beginPath(); g.arc(R() * S, R() * S, 1 + R() * 3.2, 0, 7); g.fill(); }   // trapped bubbles
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}

export function buildPond(parent, ctx = {}) {
  const g = new THREE.Group(); g.position.set(RINK.x, 0, RINK.z); parent.add(g);
  const R = rng(1211);
  const worldNow = () => (ctx.pondWorld ? ctx.pondWorld() : { date: new Date(), kind: 'clear', dT: 0 });

  // open water: always there under the ice
  const waterM = new THREE.MeshStandardMaterial({ color: 0x2a5a98, emissive: 0x0a2244, emissiveIntensity: 0.9, roughness: 0.1, metalness: 0.25 });
  const water = new THREE.Mesh(blob(1), waterM); water.rotation.x = -Math.PI / 2; water.position.y = 0.075; g.add(water);
  water.userData.pondIce = true;   // the tap target (ice or water)
  // ripples drifting across open water
  const ripples = []; const ringGeo = new THREE.RingGeometry(0.92, 1, 40);
  for (let i = 0; i < 4; i++) { const m = new THREE.MeshBasicMaterial({ color: 0xcfe8ff, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide }); const r = new THREE.Mesh(ringGeo, m); r.rotation.x = -Math.PI / 2; r.position.set((R() - 0.5) * 3.2, 0.082, (R() - 0.5) * 3.2); r.userData.ph = i * 1.7 + R(); r.raycast = () => {}; g.add(r); ripples.push(r); }

  // the ice sheet
  const iceM = new THREE.MeshStandardMaterial({ map: iceTexture(), color: 0xffffff, emissive: 0x16303c, emissiveIntensity: 0.55, roughness: 0.14, metalness: 0.15, transparent: true, opacity: 0.94, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const iceGeo = blob(0.985); { const p = iceGeo.attributes.position, uv = iceGeo.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / (RINK.r * 2.2) + 0.5, p.getY(i) / (RINK.r * 2.2) + 0.5); }
  const ice = new THREE.Mesh(iceGeo, iceM); ice.rotation.x = -Math.PI / 2; ice.position.y = 0.11; ice.renderOrder = 2; g.add(ice);
  ice.userData.pondIce = true;

  // the bank: stones all around, with a cap of snow in winter, reeds and lily pads in the warm months
  const bankStone = mat(0x6f6c7a), snowM = mat(0xeaf2f8, { flatShading: false, roughness: 0.9 });
  const snow = [], reeds = [], pads = [];
  const N = 40;
  for (let i = 0; i < N; i++) {
    const a = i / N * Math.PI * 2 + (R() - 0.5) * 0.08, r = edge(a) + 0.12 + R() * 0.12, s = 0.2 + R() * 0.2;
    const st = mesh(new THREE.DodecahedronGeometry(s, 0), bankStone, Math.cos(a) * r, s * 0.45, Math.sin(a) * r, g); st.rotation.set(R() * 3, R() * 3, R() * 3); st.scale.y = 0.7;
    st.raycast = () => {};
    const cap = mesh(new THREE.SphereGeometry(s * 0.85, 8, 5), snowM, st.position.x, s * 0.82, st.position.z, g); cap.scale.set(1, 0.42, 1); cap.visible = false; cap.raycast = () => {}; snow.push(cap);
  }
  for (let i = 0; i < 7; i++) {
    const a = 0.6 + i * 0.32 + R() * 0.2 + 2.3, r = edge(a) - 0.1, cl = new THREE.Group(); cl.position.set(Math.cos(a) * r, 0.07, Math.sin(a) * r); g.add(cl);
    for (let k = 0; k < 4; k++) { const h = 0.7 + R() * 0.55, x = (R() - 0.5) * 0.25, z = (R() - 0.5) * 0.25; const b = mesh(new THREE.CylinderGeometry(0.012, 0.02, h, 4), mat(0x5a7a3a), x, h / 2, z, cl); b.rotation.set((R() - 0.5) * 0.25, 0, (R() - 0.5) * 0.25); b.raycast = () => {}; const top = mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.2, 6), mat(0x6a4426), x + b.rotation.z * -h * 0.5, h, z, cl); top.raycast = () => {}; }
    cl.visible = false; reeds.push(cl);
  }
  for (let i = 0; i < 9; i++) { const a = R() * 6.28, r = R() * RINK.r * 0.6; const p = mesh(new THREE.CircleGeometry(0.22 + R() * 0.14, 10), mat(0x3f8a4a, { side: THREE.DoubleSide, flatShading: false }), Math.cos(a) * r, 0.09, Math.sin(a) * r, g); p.rotation.x = -Math.PI / 2; p.visible = false; p.raycast = () => {}; pads.push(p); }

  // the stones you slide, their tracks, and the splash for when there's no ice
  const stoneGeo = new THREE.CylinderGeometry(0.17, 0.2, 0.12, 12), capGeo = new THREE.CylinderGeometry(0.1, 0.1, 0.04, 10);
  const stoneM = mat(0x8a8898, { flatShading: false, roughness: 0.6 }), capM = [mat(0xc8323a, { flatShading: false }), mat(0x3a6ab0, { flatShading: false })];
  const mkStone = n => { const s = new THREE.Group(); s.scale.setScalar(1.35); s.add(mesh(stoneGeo, stoneM, 0, 0.06, 0)); s.add(mesh(capGeo, capM[n % 2], 0, 0.14, 0)); s.traverse(o => { o.raycast = () => {}; }); return s; };
  const stones = [], tracks = []; let thrown = 0;
  const trackM = () => new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.6, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
  function newTrack() {
    const MAXP = 360, geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(MAXP * 2 * 3), 3));
    const idx = []; for (let i = 0; i < MAXP - 1; i++) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); geo.setIndex(idx); geo.setDrawRange(0, 0);
    const m = new THREE.Mesh(geo, trackM()); m.frustumCulled = false; m.renderOrder = 3; m.raycast = () => {}; g.add(m);
    return { m, geo, n: 0, MAXP, age: 0, last: null, done: false };
  }
  function pushTrack(tr, x, z) {
    if (tr.last && Math.hypot(x - tr.last[0], z - tr.last[1]) < 0.06) return;
    if (tr.n >= tr.MAXP) return;
    const p = tr.geo.attributes.position, w = 0.045; let dx = 0, dz = 1;
    if (tr.last) { dx = x - tr.last[0]; dz = z - tr.last[1]; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l; }
    const i = tr.n++; p.setXYZ(i * 2, x - dz * w, 0.118, z + dx * w); p.setXYZ(i * 2 + 1, x + dz * w, 0.118, z - dx * w);
    p.needsUpdate = true; tr.geo.setDrawRange(0, Math.max(0, (tr.n - 1) * 6)); tr.last = [x, z];
  }
  const splashes = [];
  function splash(x, z, delay = 0) { const m = new THREE.MeshBasicMaterial({ color: 0xdff0ff, transparent: true, opacity: 0.8, depthWrite: false, side: THREE.DoubleSide }); const r = new THREE.Mesh(ringGeo, m); r.rotation.x = -Math.PI / 2; r.position.set(x, 0.09, z); r.raycast = () => {}; g.add(r); splashes.push({ r, age: 0, delay }); }

  // ---- state ----
  let signIce = null;
  let iceK = 1, frozen = true, lastW = null, T = -5, lastCheck = -9, last = null;
  let lastWall = 0;
  const A = 1.3;   // deceleration, m/s^2: a longer glide is a faster start
  function refresh(t, force) {
    if (!force && t - lastCheck < 0.4) return; lastCheck = t;
    const w = worldNow(); lastW = w;
    iceK = typeof w.iceK === 'number' ? w.iceK : iceAmount(w.date);
    const q = new URLSearchParams(location.search).get('ice'); if (q === 'thaw') iceK = 0; else if (q === 'frozen') iceK = 1;   // preview switch
    T = pondTemp(w.date, w.kind, w.dT);
    frozen = iceK >= 0.5;
    if (iceK > 0) T = Math.min(T, 0);   // ice can't be warmer than its melting point
    const season = ymd(w.date).mo; const warm = iceK === 0 && season >= 5 && season <= 9, cold = iceK > 0.3;
    ice.visible = iceK > 0.02; const sc = Math.sqrt(iceK); ice.scale.set(sc, sc, 1); iceM.opacity = 0.62 + 0.32 * iceK;
    snow.forEach(s => { s.visible = cold; }); reeds.forEach(r => { r.visible = iceK === 0; }); pads.forEach(p => { p.visible = warm; });
    if (!frozen) stones.forEach(s => { s.m.visible = false; });
    if (frozen !== signIce) { signIce = frozen; document.body.dataset.pondSign = frozen ? 'tap the ice to slide a stone' : 'open water until winter'; api.onIce?.(frozen); }
  }
  const readout = document.createElement('div'); readout.id = 'pond-readout'; readout.hidden = true; readout.setAttribute('role', 'status'); document.body.appendChild(readout);
  let readoutT = 0;
  function say(text) { readout.textContent = text; readout.hidden = false; readout.classList.add('on'); clearTimeout(readoutT); readoutT = setTimeout(() => { readout.classList.remove('on'); setTimeout(() => { if (!readout.classList.contains('on')) readout.hidden = true; }, 400); }, 6500); }

  function tap(worldPoint) {
    refresh(0, true);
    g.updateWorldMatrix(true, false);
    const p = g.worldToLocal(worldPoint.clone());
    const d = Math.hypot(p.x, p.z);
    if (!frozen) { for (let i = 0; i < 3; i++) splash(p.x, p.z, i * 0.22); return { ok: false, thawed: true }; }   // open water: just gentle ripples, no stone
    // thrown from the bank on the far side, across the tapped spot
    let ux = p.x, uz = p.z; const L = Math.hypot(ux, uz);
    if (L < 0.3) { ux = 0; uz = 1; } else { ux /= L; uz /= L; }
    const sx = -ux * (RINK.r - 0.55), sz = -uz * (RINK.r - 0.55);
    const D = glideAt(T) * (0.96 + R() * 0.08);   // a little variation between throws
    const stone = { m: mkStone(thrown++), x: sx, z: sz, dx: ux, dz: uz, D, s: 0, T, done: false, tr: newTrack(), ang: 0 };
    stone.m.position.set(sx, 0.11, sz); g.add(stone.m); stones.push(stone); tracks.push(stone.tr); pushTrack(stone.tr, sx, sz);
    while (stones.filter(s => s.done).length > 4) { const o = stones.find(s => s.done); g.remove(o.m); stones.splice(stones.indexOf(o), 1); }
    return { ok: true, T, D };
  }

  function stepStone(s, dt) {
    if (s.done) return;
    const left = s.D - s.s, v = Math.sqrt(2 * A * Math.max(0, left)) + 0.12;
    let ds = Math.min(v * dt, left);
    const sub = Math.ceil(ds / 0.12), step = ds / Math.max(1, sub);
    for (let i = 0; i < Math.max(1, sub); i++) {
      s.x += s.dx * step; s.z += s.dz * step; s.s += step;
      const rr = Math.hypot(s.x, s.z), lim = edge(Math.atan2(s.z, s.x)) - 0.42;   // the snowbank: it bounces, losing nothing (a toy)
      if (rr > lim) { const nx = s.x / rr, nz = s.z / rr, dot = s.dx * nx + s.dz * nz; s.dx -= 2 * dot * nx; s.dz -= 2 * dot * nz; s.x = nx * (lim - 0.02); s.z = nz * (lim - 0.02); }
      pushTrack(s.tr, s.x, s.z);
    }
    if (!s.done && (s.sayT = (s.sayT || 0) + dt) > 0.12) { s.sayT = 0; say(`${fmtT(s.T)}: stone glided ${s.s.toFixed(1)} m`); }   // counts up as it slides
    s.ang += v * dt * 0.9; s.m.rotation.y = s.ang; s.m.position.set(s.x, 0.11, s.z);
    if (s.D - s.s <= 1e-3) {
      s.done = true; last = { T: s.T, d: s.D }; window.__pondLast = last;
      say(`${fmtT(s.T)}: stone glided ${s.D.toFixed(1)} m`);
      api.onGlide?.(last);
    }
  }

  const api = {
    group: g, ice, tap, glideAt, ripples: () => splashes.length, get frozen() { return frozen; }, get iceK() { return iceK; }, get last() { return last; },
    slide() { g.updateWorldMatrix(true, false); const a = R() * 6.28, r = Math.sqrt(R()) * RINK.r * 0.5; return tap(g.localToWorld(new THREE.Vector3(Math.cos(a) * r, 0.11, Math.sin(a) * r))); },
    info() { refresh(0, true); return { T, iceK, frozen, last, world: lastW }; },
    stones: () => stones, say,
    // for villagers: skating is just an orbit of the rink, blended in and out of the position the sim gives them
    skaters: new Map(),
    skate(id, want, sx, sz, t, dt) {
      let k = this.skaters.get(id);
      if (!k) { let h = 0; for (const c of String(id)) h = (h * 31 + c.charCodeAt(0)) >>> 0; k = { k: 0, ang: 0, dir: h % 2 ? 1 : -1, sp: 1.1 + (h % 7) / 7 * 1.1, lane: 0.62 + ((h >> 3) % 9) / 9 * 0.36, ph: h % 13 }; this.skaters.set(id, k); }
      if (want && frozen) { if (k.k === 0) k.ang = Math.atan2(sz - RINK.z, sx - RINK.x); k.k = Math.min(1, k.k + dt * 1.2); }
      else k.k = Math.max(0, k.k - dt * 2.2);
      if (k.k <= 0) return null;
      const r = RINK.orbit * k.lane * (1 + 0.1 * Math.sin(t * 0.6 + k.ph));
      k.ang += k.dir * (k.sp / Math.max(1.2, r)) * dt;
      const e = k.k * k.k * (3 - 2 * k.k);
      const ox = RINK.x + Math.cos(k.ang) * r, oz = RINK.z + Math.sin(k.ang) * r;
      const dx = -Math.sin(k.ang) * k.dir, dz = Math.cos(k.ang) * k.dir;
      return { x: sx + (ox - sx) * e, z: sz + (oz - sz) * e, yaw: Math.atan2(dx, dz), lean: -k.dir * 0.2 * e, k: k.k };
    },
    update(t, dt) {
      refresh(t);
      const nowW = performance.now() / 1000, real = lastWall ? Math.min(0.5, nowW - lastWall) : (dt || 0.016); lastWall = nowW; dt = real;   // wall-clock time, so a slow phone slides at the same pace
      for (const s of stones) stepStone(s, dt);
      for (const tr of tracks) if (tr.m.parent && stones.every(s => s.tr !== tr || s.done)) { tr.age += dt || 0.016; tr.m.material.opacity = Math.max(0, 0.6 * (1 - tr.age / 14)); if (tr.age > 14) { g.remove(tr.m); tr.geo.dispose(); } }
      for (let i = splashes.length - 1; i >= 0; i--) { const sp = splashes[i]; sp.age += dt || 0.016; if (sp.age < sp.delay) { sp.r.visible = false; continue; } sp.r.visible = true; const k = (sp.age - sp.delay) / 1.4; sp.r.scale.setScalar(0.08 + k * 0.85); sp.r.material.opacity = 0.55 * (1 - k); if (k >= 1) { g.remove(sp.r); splashes.splice(i, 1); } }
      const open = iceK < 0.98;
      for (const r of ripples) { r.visible = open; if (open) { const k = ((t * 0.35 + r.userData.ph) % 1); r.scale.setScalar(0.15 + k * 0.7); r.material.opacity = 0.35 * Math.sin(Math.PI * k) * (1 - iceK); } }
      waterM.emissiveIntensity = 0.8 + 0.15 * Math.sin(t * 0.8);
    },
    viewPoint(portrait = innerWidth < innerHeight, panelOpen = true) {   // on a phone the panel covers the bottom half, so the pond sits higher only while it is open
      if (portrait && !panelOpen) return { from: new THREE.Vector3(RINK.x + 2.0, 15, RINK.z + 20), at: new THREE.Vector3(RINK.x - 0.2, 0, RINK.z - 2.6) };
      return portrait ? { from: new THREE.Vector3(RINK.x + 2.0, 15, RINK.z + 20), at: new THREE.Vector3(RINK.x - 0.2, 0, RINK.z + 7.2) }
        : { from: new THREE.Vector3(RINK.x + 6.2, 9.2, RINK.z + 13.2), at: new THREE.Vector3(RINK.x + 0.6, 0, RINK.z - 0.4) };
    },
  };
  refresh(0, true);
  if (ctx) ctx.pond = api;
  return api;
}
