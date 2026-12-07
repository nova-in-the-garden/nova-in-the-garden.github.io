// Hearthside Village, phase 2 models: the newcomers, the library, the root cellar, things villagers carry,
// chimney smoke and worn-footpath ribbons. Low-poly, flat-shaded, Night and Gold palette; cheap enough for phones.
import * as THREE from 'three';
import { mat, glow, mesh, canvasTexture } from './util.js';

const eye = (g, x, y, z, r = 0.022) => mesh(new THREE.SphereGeometry(r, 6, 5), mat(0x0a0a0a), x, y, z, g);

// ---------- newcomers (each about the size of the hedgehog; the holder scales them x1.8) ----------
export function badger() {   // Hazel, stonemason
  const g = new THREE.Group(), grey = mat(0x6e6a70), dark = mat(0x26222a), white = mat(0xeeeae0);
  const body = mesh(new THREE.SphereGeometry(0.24, 10, 8), grey, 0, 0.25, -0.02, g); body.scale.set(1.05, 0.85, 1.3);
  const head = mesh(new THREE.SphereGeometry(0.14, 10, 8), white, 0, 0.32, 0.27, g); head.scale.set(1, 0.9, 1.25);
  for (const sx of [-1, 1]) {   // the two dark stripes through the eyes
    const st = mesh(new THREE.SphereGeometry(0.06, 8, 6), dark, sx * 0.075, 0.34, 0.28, g); st.scale.set(0.7, 0.9, 2.1);
    mesh(new THREE.SphereGeometry(0.04, 6, 5), dark, sx * 0.1, 0.43, 0.2, g);   // ears
    eye(g, sx * 0.07, 0.355, 0.4, 0.018);
  }
  mesh(new THREE.SphereGeometry(0.03, 6, 5), dark, 0, 0.3, 0.44, g);
  for (const [x, z] of [[-0.13, 0.17], [0.13, 0.17], [-0.13, -0.2], [0.13, -0.2]]) mesh(new THREE.CylinderGeometry(0.05, 0.055, 0.12, 6), dark, x, 0.06, z, g);
  // leather apron and a little mallet
  const apron = mesh(new THREE.BoxGeometry(0.3, 0.2, 0.03), mat(0x8a5a30), 0, 0.2, 0.25, g); apron.rotation.x = -0.35;
  mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.2, 5), mat(0x6a4a2a), 0.25, 0.2, 0.05, g).rotation.z = 0.5;
  mesh(new THREE.BoxGeometry(0.07, 0.05, 0.05), mat(0x8a8898), 0.3, 0.29, 0.05, g);
  return g;
}
export function rabbit() {   // Clover, farmer
  const g = new THREE.Group(), fur = mat(0xc8ae8a), cream = mat(0xf2e8d4), pink = mat(0xe8a0a8);
  const body = mesh(new THREE.SphereGeometry(0.19, 10, 8), fur, 0, 0.2, -0.02, g); body.scale.set(0.95, 1.05, 1.15);
  mesh(new THREE.SphereGeometry(0.12, 10, 8), cream, 0, 0.19, 0.08, g).scale.set(0.9, 1, 0.8);
  const head = mesh(new THREE.SphereGeometry(0.12, 10, 8), fur, 0, 0.39, 0.12, g); head.scale.set(1, 0.95, 1.05);
  for (const sx of [-1, 1]) {
    const ear = new THREE.Group(); ear.position.set(sx * 0.055, 0.48, 0.08); ear.rotation.set(-0.15, 0, -sx * 0.18); g.add(ear);
    mesh(new THREE.SphereGeometry(0.045, 8, 6), fur, 0, 0.13, 0, ear).scale.set(0.8, 3.0, 0.5);
    mesh(new THREE.SphereGeometry(0.03, 8, 6), pink, 0, 0.13, 0.015, ear).scale.set(0.7, 2.6, 0.3);
    eye(g, sx * 0.06, 0.42, 0.22, 0.018);
  }
  mesh(new THREE.SphereGeometry(0.02, 6, 5), pink, 0, 0.38, 0.235, g);
  mesh(new THREE.SphereGeometry(0.06, 8, 6), cream, 0, 0.17, -0.22, g);   // cotton tail
  for (const sx of [-1, 1]) mesh(new THREE.SphereGeometry(0.06, 6, 5), fur, sx * 0.1, 0.04, 0.08, g).scale.set(0.8, 0.5, 1.6);
  // a green kerchief
  const k = mesh(new THREE.TorusGeometry(0.1, 0.025, 5, 12), mat(0x4a8a4a), 0, 0.3, 0.1, g); k.rotation.x = Math.PI / 2;
  return g;
}
export function wren() {   // Wren, scholar: a tiny round songbird with a cocked tail and round spectacles
  const g = new THREE.Group(), brown = mat(0x8a6038), light = mat(0xd8b888), bar = mat(0x5a3a20);
  const body = mesh(new THREE.SphereGeometry(0.17, 12, 10), brown, 0, 0.26, 0, g); body.scale.set(1, 0.95, 1.1);
  mesh(new THREE.SphereGeometry(0.12, 10, 8), light, 0, 0.23, 0.07, g).scale.set(1, 1, 0.7);
  const tail = mesh(new THREE.BoxGeometry(0.08, 0.24, 0.025), bar, 0, 0.42, -0.17, g); tail.rotation.x = -0.45;
  const beak = mesh(new THREE.ConeGeometry(0.022, 0.1, 5), mat(0x3a2a1a), 0, 0.3, 0.2, g); beak.rotation.x = Math.PI / 2;
  const specM = mat(0xe8c15a, { metalness: 0.6, roughness: 0.3 });
  for (const sx of [-1, 1]) {
    eye(g, sx * 0.065, 0.33, 0.14, 0.017);
    const sp = mesh(new THREE.TorusGeometry(0.032, 0.006, 4, 12), specM, sx * 0.065, 0.33, 0.155, g); sp.rotation.y = sx * 0.3;
    const wing = mesh(new THREE.SphereGeometry(0.08, 8, 6), bar, sx * 0.14, 0.27, -0.02, g); wing.scale.set(0.35, 0.9, 1.2);
    mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.12, 4), mat(0xc89050), sx * 0.05, 0.06, 0, g);
  }
  return g;
}
export function tortoise() {   // Moss, builder
  const g = new THREE.Group(), skin = mat(0x8a9a5a), shellM = mat(0x5a6a38), rim = mat(0x7a6a3a);
  const shell = mesh(new THREE.SphereGeometry(0.26, 9, 6, 0, Math.PI * 2, 0, Math.PI / 2), shellM, 0, 0.12, 0, g); shell.scale.set(1, 0.85, 1.15);
  mesh(new THREE.CylinderGeometry(0.27, 0.27, 0.05, 14), rim, 0, 0.12, 0, g).scale.set(1, 1, 1.15);
  for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; const sc = mesh(new THREE.CylinderGeometry(0.06, 0.07, 0.03, 6), mat(0x6e7e44), Math.cos(a) * 0.14, 0.3, Math.sin(a) * 0.16, g); sc.rotation.set(Math.sin(a) * 0.6, 0, -Math.cos(a) * 0.6); }
  mesh(new THREE.CylinderGeometry(0.07, 0.075, 0.03, 6), mat(0x6e7e44), 0, 0.35, 0, g);
  const neck = mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.16, 7), skin, 0, 0.17, 0.3, g); neck.rotation.x = 1.0;
  mesh(new THREE.SphereGeometry(0.075, 9, 7), skin, 0, 0.23, 0.38, g).scale.set(1, 0.9, 1.2);
  for (const sx of [-1, 1]) eye(g, sx * 0.045, 0.255, 0.44, 0.014);
  for (const [x, z] of [[-0.18, 0.16], [0.18, 0.16], [-0.18, -0.16], [0.18, -0.16]]) mesh(new THREE.CylinderGeometry(0.045, 0.05, 0.12, 6), skin, x, 0.06, z, g);
  // a yellow builder's cap
  mesh(new THREE.SphereGeometry(0.06, 8, 5, 0, Math.PI * 2, 0, Math.PI / 2), mat(0xe8b830), 0, 0.28, 0.37, g);
  mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.01, 10), mat(0xe8b830), 0, 0.28, 0.39, g);
  return g;
}
export function squirrel() {   // Fern, gatherer
  const g = new THREE.Group(), fur = mat(0xb4522a), cream = mat(0xf0dcc0);
  const body = mesh(new THREE.SphereGeometry(0.15, 10, 8), fur, 0, 0.2, 0, g); body.scale.set(0.9, 1.15, 1.05);
  mesh(new THREE.SphereGeometry(0.1, 8, 6), cream, 0, 0.19, 0.07, g).scale.set(0.9, 1.1, 0.6);
  const head = mesh(new THREE.SphereGeometry(0.1, 10, 8), fur, 0, 0.36, 0.08, g); head.scale.set(1, 0.95, 1.1);
  for (const sx of [-1, 1]) {
    const ear = mesh(new THREE.ConeGeometry(0.03, 0.09, 5), fur, sx * 0.055, 0.46, 0.05, g); ear.rotation.z = -sx * 0.2;
    mesh(new THREE.ConeGeometry(0.012, 0.05, 4), mat(0x6a2a10), sx * 0.06, 0.52, 0.05, g);   // ear tufts
    eye(g, sx * 0.05, 0.38, 0.17, 0.017);
  }
  mesh(new THREE.SphereGeometry(0.018, 6, 5), mat(0x2a1a10), 0, 0.35, 0.19, g);
  // the big bushy tail, a curl of overlapping puffs
  const pts = [[0, 0.14, -0.17, 0.09], [0, 0.25, -0.27, 0.11], [0, 0.38, -0.31, 0.125], [0, 0.51, -0.27, 0.115], [0, 0.6, -0.18, 0.1], [0, 0.63, -0.08, 0.075]];
  pts.forEach(([x, y, z, r], i) => mesh(new THREE.SphereGeometry(r, 9, 7), mat(i % 2 ? 0xc0602e : 0xb4522a), x, y, z, g).scale.set(0.85, 1.15, 1));
  for (const sx of [-1, 1]) mesh(new THREE.SphereGeometry(0.05, 6, 5), fur, sx * 0.08, 0.04, 0.06, g).scale.set(0.8, 0.5, 1.5);
  return g;
}
export const NEWCOMER_MODELS = { hazel: badger, clover: rabbit, wren, moss: tortoise, fern: squirrel };

// ---------- things carried (held in front, in the holder's local frame) ----------
export function carryProps() {
  const g = new THREE.Group(); g.position.set(0, 0.32, 0.26);
  const add = (name, build) => { const o = new THREE.Group(); o.name = name; o.visible = false; build(o); g.add(o); return o; };
  add('wood', o => { for (const [y, z] of [[0, 0], [0.07, 0.04], [0, 0.08]]) { const l = mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.32, 6), mat(0x8a5a34), 0, y, z, o); l.rotation.z = Math.PI / 2; } });
  add('stone', o => { const s = mesh(new THREE.DodecahedronGeometry(0.08, 0), mat(0x8a8898), 0, 0.02, 0.02, o); s.rotation.set(0.4, 0.7, 0); });
  add('berries', o => { mesh(new THREE.CylinderGeometry(0.08, 0.06, 0.08, 9, 1, true), mat(0xb08a50, { side: THREE.DoubleSide }), 0, 0, 0.02, o); for (let i = 0; i < 5; i++) mesh(new THREE.SphereGeometry(0.03, 5, 4), mat(0xc0284a), Math.cos(i * 1.3) * 0.04, 0.04, 0.02 + Math.sin(i * 1.3) * 0.04, o); });
  add('crops', o => { for (let i = 0; i < 5; i++) { const c = mesh(new THREE.ConeGeometry(0.025, 0.26, 4), mat(0xe0c060), (i - 2) * 0.025, 0.06, 0.03, o); c.rotation.z = (i - 2) * 0.12; } mesh(new THREE.TorusGeometry(0.04, 0.01, 4, 8), mat(0x8a5a30), 0, 0.02, 0.03, o).rotation.x = Math.PI / 2; });
  add('water', o => { mesh(new THREE.CylinderGeometry(0.07, 0.055, 0.1, 10), mat(0x7a5a3a), 0, 0, 0.03, o); const t = mesh(new THREE.CircleGeometry(0.062, 10), new THREE.MeshStandardMaterial({ color: 0x2a6ab0, emissive: 0x0a2040, roughness: 0.2 }), 0, 0.045, 0.03, o); t.rotation.x = -Math.PI / 2; const h = mesh(new THREE.TorusGeometry(0.065, 0.006, 4, 10, Math.PI), mat(0x3a3a44), 0, 0.05, 0.03, o); h.rotation.y = Math.PI / 2; });
  add('book', o => { mesh(new THREE.BoxGeometry(0.14, 0.04, 0.1), mat(0x3a6ab0), 0, 0, 0.03, o); mesh(new THREE.BoxGeometry(0.13, 0.03, 0.09), mat(0xf0e8d0), 0.005, 0, 0.03, o); });
  return g;
}

// ---------- chimney smoke: a few soft puffs that rise, drift and fade ----------
let puffTex;
function puffTexture() {
  if (!puffTex) puffTex = canvasTexture(64, 64, (c, w, h) => { const gr = c.createRadialGradient(w / 2, h / 2, 2, w / 2, h / 2, w / 2); gr.addColorStop(0, 'rgba(245,243,250,1)'); gr.addColorStop(0.5, 'rgba(235,233,242,0.6)'); gr.addColorStop(1, 'rgba(230,228,238,0)'); c.fillStyle = gr; c.fillRect(0, 0, w, h); });
  return puffTex;
}
export function smoke(parent, x, y, z, n = 8) {
  const g = new THREE.Group(); g.position.set(x, y, z); parent.add(g);
  const puffs = [];
  for (let i = 0; i < n; i++) {
    const m = new THREE.SpriteMaterial({ map: puffTexture(), transparent: true, depthWrite: false, opacity: 0, fog: false }); m.userData.anim = true;
    const s = new THREE.Sprite(m); s.raycast = () => {}; g.add(s); puffs.push({ s, ph: i / n });
  }
  let level = 0;
  return {
    g, set on(v) { this.target = v ? 1 : 0; }, target: 0,
    // shade: 0 = daylight (smoke reads as grey against bright snow), 1 = night (pale smoke against dark snow)
    update(t, dt, shade = 1) {
      level += (this.target - level) * Math.min(1, dt * 1.5);
      g.visible = level > 0.02;
      if (!g.visible) return;
      const c = 0.42 + 0.58 * shade;
      for (const p of puffs) {
        const k = (t * 0.22 + p.ph) % 1;
        p.s.position.set(Math.sin(k * 5 + p.ph * 9) * 0.08 + k * 0.35, 0.05 + k * 1.6, Math.cos(k * 4 + p.ph * 7) * 0.06);
        p.s.scale.setScalar(0.32 + k * 1.0);
        p.s.material.opacity = level * Math.min(1, 1.25 * (k < 0.1 ? k / 0.1 : (1 - k) / 0.9));
        p.s.material.color.setScalar(c);
      }
    },
  };
}

// ---------- worn footpaths ----------
let pathTex;
export function pathTexture() {
  if (!pathTex) pathTex = canvasTexture(64, 64, (c, w, h) => {
    const gr = c.createLinearGradient(0, 0, w, 0);
    gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.25, 'rgba(255,255,255,0.85)'); gr.addColorStop(0.5, 'rgba(255,255,255,1)'); gr.addColorStop(0.75, 'rgba(255,255,255,0.85)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = gr; c.fillRect(0, 0, w, h);
  });
  return pathTex;
}
export function pathRibbon(parent, a, b, y) {
  const dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz);
  const m = new THREE.MeshStandardMaterial({ color: 0x6a5440, map: pathTexture(), transparent: true, depthWrite: false, roughness: 1, opacity: 0, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4 });
  const p = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), m);
  p.rotation.order = 'YXZ'; p.rotation.y = Math.atan2(dx, dz); p.rotation.x = -Math.PI / 2;
  p.position.set((a[0] + b[0]) / 2, y, (a[1] + b[1]) / 2); p.scale.set(0.6, L, 1); p.renderOrder = 1;
  p.userData.ground = true; p.raycast = () => {};
  parent.add(p); return p;
}

// ---------- the library ----------
export function libraryModel(windows) {
  const g = new THREE.Group(), parts = [];
  const add = (m, at) => { parts.push({ m, at }); return m; };
  const stone = mat(0x6a6070), plaster = mat(0xe4d6b8), beam = mat(0x4a3020), slate = mat(0x2a3a64), gold = mat(0xe8c15a, { metalness: 0.5, roughness: 0.35 });
  add(mesh(new THREE.BoxGeometry(3.4, 0.3, 2.6), stone, 0, 0.15, 0, g), 0);
  add(mesh(new THREE.BoxGeometry(3.0, 1.7, 2.2), plaster, 0, 1.15, 0, g), 0.25);
  // timber frame on the front and sides
  for (const x of [-1.5, -0.5, 0.5, 1.5]) add(mesh(new THREE.BoxGeometry(0.1, 1.7, 0.06), beam, x, 1.15, 1.115, g), 0.4);
  add(mesh(new THREE.BoxGeometry(3.05, 0.1, 0.07), beam, 0, 1.95, 1.115, g), 0.4);
  for (const sx of [-1, 1]) for (const z of [-1.1, 0, 1.1]) add(mesh(new THREE.BoxGeometry(0.06, 1.7, 0.1), beam, sx * 1.515, 1.15, z, g), 0.4);
  // door with a stone step and an arch
  add(mesh(new THREE.BoxGeometry(0.7, 1.15, 0.06), mat(0x5a3418), 0, 0.88, 1.13, g), 0.45);
  add(mesh(new THREE.TorusGeometry(0.36, 0.06, 5, 12, Math.PI), stone, 0, 1.45, 1.14, g), 0.45);
  add(mesh(new THREE.BoxGeometry(1.0, 0.12, 0.4), stone, 0, 0.06, 1.45, g), 0.45);
  add(mesh(new THREE.SphereGeometry(0.035, 6, 5), gold, 0.22, 0.9, 1.17, g), 0.45);
  // arched windows that glow gold when someone's studying inside
  const win = new THREE.MeshStandardMaterial({ color: 0x2a2010, emissive: 0xffc860, emissiveIntensity: 0, roughness: 0.6 }); win.userData.keepGlow = true; windows.push(win);
  for (const x of [-0.95, 0.95]) { add(mesh(new THREE.BoxGeometry(0.42, 0.62, 0.05), win, x, 1.15, 1.12, g), 0.55); add(mesh(new THREE.CircleGeometry(0.21, 10, 0, Math.PI), win, x, 1.46, 1.146, g), 0.55); }
  for (const sx of [-1, 1]) for (const z of [-0.55, 0.55]) add(mesh(new THREE.BoxGeometry(0.05, 0.6, 0.38), win, sx * 1.53, 1.2, z, g), 0.55);
  // steep slate roof, gables, a round gold window and a bell cote
  for (const sx of [-1, 1]) { const r = add(mesh(new THREE.BoxGeometry(1.95, 0.12, 2.75), slate, sx * 0.8, 2.55, 0, g), 0.75); r.rotation.z = -sx * 0.72; }
  const gable = new THREE.Shape(); gable.moveTo(-1.5, 0); gable.lineTo(1.5, 0); gable.lineTo(0, 1.25); gable.lineTo(-1.5, 0);
  for (const z of [-1.1, 1.1]) add(mesh(new THREE.ShapeGeometry(gable), plaster, 0, 2.0, z * 1.0 + (z > 0 ? 0.005 : -0.005), g), 0.7).material.side = THREE.DoubleSide;
  add(mesh(new THREE.CircleGeometry(0.26, 16), win, 0, 2.5, 1.12, g), 0.75);
  add(mesh(new THREE.TorusGeometry(0.27, 0.04, 5, 16), gold, 0, 2.5, 1.125, g), 0.75);
  add(mesh(new THREE.BoxGeometry(0.42, 0.5, 0.42), plaster, 0, 3.45, -0.3, g), 0.85);
  const cap = add(mesh(new THREE.ConeGeometry(0.4, 0.5, 4), slate, 0, 3.95, -0.3, g), 0.85); cap.rotation.y = Math.PI / 4;
  add(mesh(new THREE.SphereGeometry(0.1, 8, 6), gold, 0, 3.4, -0.08, g), 0.9);
  add(mesh(new THREE.BoxGeometry(0.3, 0.75, 0.3), stone, -1.0, 3.0, -0.6, g), 0.85);   // chimney
  // a hanging sign: an open book
  add(mesh(new THREE.BoxGeometry(0.04, 0.04, 0.5), beam, 1.25, 1.85, 1.35, g), 0.95);
  const bk = add(mesh(new THREE.BoxGeometry(0.34, 0.24, 0.03), mat(0x3a6ab0), 1.25, 1.65, 1.5, g), 0.95); bk.rotation.y = Math.PI / 2;
  const pg = add(mesh(new THREE.BoxGeometry(0.3, 0.2, 0.035), mat(0xf0e8d0), 1.25, 1.65, 1.5, g), 0.95); pg.rotation.y = Math.PI / 2;
  // lantern by the door
  const lm = glow(0xffc860, 1.6); add(mesh(new THREE.BoxGeometry(0.12, 0.16, 0.12), lm, -0.6, 1.35, 1.2, g), 0.95);
  return { g, parts, chimney: [-1.0, 3.45, -0.6] };
}

// ---------- the root cellar: a grassy mound with a stone arch door ----------
export function cellarModel(crates) {
  const g = new THREE.Group(), parts = [];
  const add = (m, at) => { parts.push({ m, at }); return m; };
  const stone = mat(0x7a7888), earth = mat(0x4a3a2a), turf = mat(0x3a5a34), wood = mat(0x6a4626);
  add(mesh(new THREE.CylinderGeometry(1.5, 1.6, 0.12, 14), earth, 0, 0.06, -0.3, g), 0);
  const mound = add(mesh(new THREE.SphereGeometry(1.45, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), earth, 0, 0.05, -0.35, g), 0.35); mound.scale.set(1, 0.62, 0.95);
  const top = add(mesh(new THREE.SphereGeometry(1.47, 14, 6, 0, Math.PI * 2, 0, Math.PI / 4.2), turf, 0, 0.06, -0.35, g), 0.6); top.scale.set(1, 0.62, 0.95);
  // stone face and arch
  add(mesh(new THREE.BoxGeometry(1.5, 0.95, 0.3), stone, 0, 0.5, 0.95, g), 0.5);
  add(mesh(new THREE.CylinderGeometry(0.75, 0.75, 0.3, 12, 1, false, 0, Math.PI), stone, 0, 0.97, 0.95, g), 0.55).rotation.set(Math.PI / 2, 0, -Math.PI / 2);
  add(mesh(new THREE.BoxGeometry(0.62, 0.9, 0.05), wood, 0, 0.52, 1.11, g), 0.7);
  add(mesh(new THREE.CylinderGeometry(0.31, 0.31, 0.05, 12, 1, false, 0, Math.PI), wood, 0, 0.97, 1.11, g), 0.7).rotation.set(Math.PI / 2, 0, -Math.PI / 2);
  for (const y of [0.3, 0.75]) add(mesh(new THREE.BoxGeometry(0.64, 0.05, 0.03), mat(0x3a3a44, { metalness: 0.5 }), 0, y, 1.14, g), 0.75);
  add(mesh(new THREE.SphereGeometry(0.03, 6, 5), mat(0xe8c15a, { metalness: 0.6 }), 0.2, 0.55, 1.15, g), 0.75);
  // the air vent and a lantern
  add(mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.6, 7), stone, 0.45, 0.95, -0.6, g), 0.85);
  add(mesh(new THREE.ConeGeometry(0.14, 0.12, 7), mat(0x5a5868), 0.45, 1.3, -0.6, g), 0.85);
  const lm = glow(0xffc860, 1.6); add(mesh(new THREE.BoxGeometry(0.1, 0.14, 0.1), lm, -0.55, 0.85, 1.14, g), 0.9);
  // crates by the door (how many show = how full the store is)
  const cm = mat(0x9a7448);
  for (const [x, z, s] of [[1.0, 1.25, 0.32], [1.05, 1.25, 0.28], [-1.05, 1.3, 0.3]]) { const c = mesh(new THREE.BoxGeometry(s, s, s), cm, x, s / 2, z, g); crates.push(c); }
  crates[1].position.set(1.02, 0.32 + 0.14, 1.25); crates[1].rotation.y = 0.4;
  const pk = mesh(new THREE.SphereGeometry(0.14, 10, 7), mat(0xd87a2a), -0.75, 0.12, 1.45, g); pk.scale.y = 0.75; crates.push(pk);
  crates.forEach(c => parts.push({ m: c, at: 0.95 }));
  return { g, parts };
}
