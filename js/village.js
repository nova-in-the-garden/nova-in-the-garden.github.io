// Hearthside Village (?island=village): the society sim made visible.
// The rules live in js/society-engine.js (shared with projects/society/advance.mjs).
// This file loads the saved village (data/society.json), replays today's day from
// midnight up to the site's clock, then plays it forward on screen. Speed-up is a
// preview on this screen only: nothing here is ever saved.
import * as THREE from 'three';
import { mat, glow, mesh, canvasTexture, glowSprite, rng } from './util.js';
import { makeNova } from './novabody.js';
import { makeLorenz } from './lorenz.js';
import { DAY } from './daylight.js';
import { trackGrass } from './seasons.js';
import { buildPond, RINK } from './pond.js';
import * as E from './society-engine.js';
import { NEWCOMER_MODELS, carryProps, smoke, pathRibbon, libraryModel, cellarModel } from './village-models.js';
import { buildDollarGeneral } from './dollar.js';

const SECS_PER_TICK = 5;          // 1x: one 10-minute tick every 5 s (a village day in 12 minutes)
const SPEEDS = [1, 4, 16];
const ICON = { food: '🫐', water: '💧', rest: '💤', warmth: '🔥', fun: '🎈', learning: '📖' };
const KIND_ICON = { chop: '🪓', quarry: '⛏️', build: '🔨', pick: '🫐', fetch: '🪣', deliver: '📦', study: '📖', plant: '🌱', harvest: '🌾', tend: '🌿', gohome: '🏡', stoke: '🔥', drink: '💧', eat: '🍽️', forage: '🫐', warm: '🔥', nap: '💤', play: '🎈', read: '📖', idle: '☕', sleep: '🌙', research: '📚', fill: '🪣', water: '💧', shop: '🛒' };
const EMOJI = { nova: '🦊', lorenz: '🦆', bramble: '🦔', pip: '🐭', juni: '🦉', hazel: '🦡', clover: '🐰', wren: '🐦', moss: '🐢', fern: '🐿️' };
const cap1 = t => t.charAt(0).toUpperCase() + t.slice(1);
const STOCK_ICON = { wood: '🪵', stone: '🪨', berries: '🫐', crops: '🌾', water: '💧', knowledge: '📖' };
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// ---------- little models ----------
function emojiSprite(ch, size = 0.5) {
  const tex = canvasTexture(96, 96, (c, w, h) => {
    c.fillStyle = 'rgba(10,15,36,0.78)'; c.beginPath(); c.arc(w / 2, h / 2, 44, 0, Math.PI * 2); c.fill();
    c.strokeStyle = 'rgba(232,193,90,0.8)'; c.lineWidth = 4; c.stroke();
    c.font = '54px "Noto Color Emoji", "Apple Color Emoji", "Segoe UI Emoji", sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(ch, w / 2, h / 2 + 4);
  });
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
  s.scale.setScalar(size); s.raycast = () => {}; return s;
}
const iconCache = new Map();
function iconTex(ch) {
  if (!iconCache.has(ch)) iconCache.set(ch, emojiSprite(ch).material.map);
  return iconCache.get(ch);
}

function hedgehog() {
  const g = new THREE.Group();
  const body = mesh(new THREE.SphereGeometry(0.26, 10, 8), mat(0x6b4a2e), 0, 0.24, 0, g); body.scale.set(1, 0.8, 1.25);
  const R = rng(77);
  const spikeM = mat(0x3b2a1c);
  for (let i = 0; i < 26; i++) {
    const a = R() * Math.PI * 2, u = 0.15 + R() * 0.8;
    const dir = new THREE.Vector3(Math.cos(a) * Math.sin(u * 1.3), Math.cos(u * 1.3) * 0.9, -Math.abs(Math.sin(a)) * 0.3 - 0.2 * R()).normalize();
    if (dir.z > 0.35) continue;
    const s = mesh(new THREE.ConeGeometry(0.04, 0.16, 4), spikeM, dir.x * 0.25, 0.24 + dir.y * 0.2, dir.z * 0.3, g);
    s.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
  }
  const face = mesh(new THREE.ConeGeometry(0.12, 0.24, 8), mat(0xd9b98a), 0, 0.2, 0.34, g); face.rotation.x = Math.PI / 2;
  mesh(new THREE.SphereGeometry(0.035, 6, 5), mat(0x111111), 0, 0.2, 0.47, g);
  for (const sx of [-1, 1]) mesh(new THREE.SphereGeometry(0.025, 6, 5), mat(0x0a0a0a), sx * 0.07, 0.27, 0.36, g);
  for (const [x, z] of [[-0.12, 0.15], [0.12, 0.15], [-0.12, -0.15], [0.12, -0.15]]) mesh(new THREE.SphereGeometry(0.05, 6, 4), mat(0x4a3420), x, 0.05, z, g);
  // a tiny straw hat: Bramble is the farmer
  mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.02, 12), mat(0xd8b860), 0, 0.46, 0.02, g);
  mesh(new THREE.CylinderGeometry(0.08, 0.1, 0.08, 10), mat(0xd8b860), 0, 0.5, 0.02, g);
  return g;
}
function mouse() {
  const g = new THREE.Group(), fur = mat(0x9a8f86), pink = mat(0xe8a0a8);
  const body = mesh(new THREE.SphereGeometry(0.17, 10, 8), fur, 0, 0.17, 0, g); body.scale.set(0.9, 0.9, 1.3);
  const head = mesh(new THREE.SphereGeometry(0.11, 10, 8), fur, 0, 0.27, 0.2, g); head.scale.set(1, 0.95, 1.2);
  mesh(new THREE.SphereGeometry(0.025, 6, 5), pink, 0, 0.27, 0.34, g);
  for (const sx of [-1, 1]) {
    const ear = mesh(new THREE.CircleGeometry(0.08, 12), pink, sx * 0.09, 0.39, 0.18, g); ear.material.side = THREE.DoubleSide;
    mesh(new THREE.SphereGeometry(0.018, 6, 5), mat(0x0a0a0a), sx * 0.05, 0.3, 0.3, g);
  }
  const curve = new THREE.CatmullRomCurve3([new THREE.Vector3(0, 0.12, -0.2), new THREE.Vector3(0, 0.1, -0.4), new THREE.Vector3(0.1, 0.2, -0.55), new THREE.Vector3(0.05, 0.32, -0.6)]);
  mesh(new THREE.TubeGeometry(curve, 12, 0.015, 5), pink, 0, 0, 0, g);
  // a little satchel for carrying
  mesh(new THREE.BoxGeometry(0.12, 0.1, 0.08), mat(0x7a4a28), 0.17, 0.15, 0, g);
  return g;
}
function owl() {
  const g = new THREE.Group(), brown = mat(0x7a5a3c), cream = mat(0xe8d8b0);
  const body = mesh(new THREE.SphereGeometry(0.22, 12, 10), brown, 0, 0.3, 0, g); body.scale.set(1, 1.2, 0.95);
  mesh(new THREE.SphereGeometry(0.15, 10, 8), cream, 0, 0.27, 0.1, g).scale.set(1, 1.2, 0.6);
  for (const sx of [-1, 1]) {
    mesh(new THREE.CircleGeometry(0.075, 14), new THREE.MeshBasicMaterial({ color: 0xf4ead0 }), sx * 0.08, 0.42, 0.205, g);
    mesh(new THREE.CircleGeometry(0.045, 12), new THREE.MeshBasicMaterial({ color: 0xf0a020 }), sx * 0.08, 0.42, 0.21, g);
    mesh(new THREE.CircleGeometry(0.025, 10), new THREE.MeshBasicMaterial({ color: 0x0a0a0a }), sx * 0.08, 0.42, 0.215, g);
    const tuft = mesh(new THREE.ConeGeometry(0.04, 0.12, 4), brown, sx * 0.12, 0.6, 0, g); tuft.rotation.z = -sx * 0.4;
    const wing = mesh(new THREE.SphereGeometry(0.1, 8, 6), mat(0x5e442c), sx * 0.2, 0.28, -0.02, g); wing.scale.set(0.4, 1.2, 0.9);
  }
  const beak = mesh(new THREE.ConeGeometry(0.03, 0.08, 4), mat(0xd0a040), 0, 0.36, 0.22, g); beak.rotation.x = Math.PI / 2 + 0.4;
  for (const sx of [-1, 1]) mesh(new THREE.BoxGeometry(0.05, 0.03, 0.07), mat(0xd0a040), sx * 0.07, 0.03, 0.06, g);
  // tiny round spectacles: Juni is the librarian
  return g;
}
function miniNova() {
  const n = makeNova({ lights: 'none' });
  const drop = []; n.root.traverse(o => { if (o.isLight) drop.push(o); });
  drop.forEach(l => l.parent.remove(l));
  n.root.scale.setScalar(0.5);
  return n;
}

function tree(parent, x, z, s, R) {
  const g = new THREE.Group(); g.position.set(x, 0, z); parent.add(g);
  mesh(new THREE.CylinderGeometry(0.12 * s, 0.17 * s, 1.1 * s, 6), mat(0x5a3d24), 0, 0.55 * s, 0, g);
  const leaf = mat([0x2f5a3a, 0x356644, 0x2a5236][Math.floor(R() * 3)]);
  mesh(new THREE.ConeGeometry(0.85 * s, 1.5 * s, 7), leaf, 0, 1.6 * s, 0, g);
  mesh(new THREE.ConeGeometry(0.62 * s, 1.15 * s, 7), leaf, 0, 2.25 * s, 0, g);
  const stump = mesh(new THREE.CylinderGeometry(0.17 * s, 0.19 * s, 0.25 * s, 7), mat(0x6b4a2e), 0, 0.12 * s, 0, parent); stump.position.set(x, 0.12 * s, z); stump.visible = false;
  return { g, stump };
}

// ---------- buildings: parts appear as construction progresses ----------
function hutModel(windows) {
  const g = new THREE.Group(), parts = [];
  const add = (m, at) => { parts.push({ m, at }); return m; };
  add(mesh(new THREE.CylinderGeometry(1.35, 1.45, 0.16, 12), mat(0x6a6070), 0, 0.08, 0, g), 0);
  add(mesh(new THREE.CylinderGeometry(1.2, 1.25, 1.2, 12), mat(0xb08a5a), 0, 0.76, 0, g), 0.3);
  const door = add(mesh(new THREE.BoxGeometry(0.5, 0.8, 0.06), mat(0x4a3020), 0, 0.56, 1.22, g), 0.45);
  const win = new THREE.MeshStandardMaterial({ color: 0x2a2010, emissive: 0xffb84a, emissiveIntensity: 0, roughness: 0.6 }); win.userData.keepGlow = true;
  windows.push(win);
  for (const a of [0.9, -0.9]) { const w = add(mesh(new THREE.BoxGeometry(0.36, 0.4, 0.05), win, Math.sin(a) * 1.21, 0.85, Math.cos(a) * 1.21, g), 0.55); w.rotation.y = a; const f = add(mesh(new THREE.BoxGeometry(0.44, 0.06, 0.1), mat(0x6a4626), Math.sin(a) * 1.23, 0.63, Math.cos(a) * 1.23, g), 0.55); f.rotation.y = a; }
  add(mesh(new THREE.ConeGeometry(1.65, 1.15, 12), mat(0xc9a050), 0, 1.92, 0, g), 0.75);
  // thatch bands, a stone chimney with a cap, a lantern and an evergreen wreath on the door, stepping stones
  for (const [r, y] of [[1.6, 1.4], [1.05, 1.82]]) { const b = add(mesh(new THREE.TorusGeometry(r, 0.06, 4, 16), mat(0xa88038), 0, y, 0, g), 0.8); b.rotation.x = Math.PI / 2; }
  add(mesh(new THREE.CylinderGeometry(0.13, 0.15, 0.8, 6), mat(0x6a6070), 0.6, 2.35, -0.3, g), 0.9);
  add(mesh(new THREE.CylinderGeometry(0.19, 0.19, 0.06, 6), mat(0x4a4858), 0.6, 2.77, -0.3, g), 0.9);
  const lamp = glow(0xffc060, 1.5); add(mesh(new THREE.BoxGeometry(0.1, 0.14, 0.1), lamp, 0.42, 1.12, 1.24, g), 0.95);
  add(mesh(new THREE.BoxGeometry(0.03, 0.12, 0.03), mat(0x3a2a18), 0.42, 1.25, 1.22, g), 0.95);
  const wr = add(mesh(new THREE.TorusGeometry(0.12, 0.04, 5, 12), mat(0x2f6a3a), 0, 0.75, 1.27, g), 0.95); void wr;
  add(mesh(new THREE.SphereGeometry(0.03, 5, 4), mat(0xc8323a), 0, 0.64, 1.3, g), 0.95);
  for (const [x, z] of [[0.05, 1.62], [-0.08, 1.95]]) add(mesh(new THREE.CylinderGeometry(0.17, 0.18, 0.05, 7), mat(0x7a7888), x, 0.07, z, g), 0.95);
  return { g, parts, door, chimney: [0.6, 2.82, -0.3] };
}
function wellModel() {
  const g = new THREE.Group(), parts = [];
  const add = (m, at) => { parts.push({ m, at }); return m; };
  add(mesh(new THREE.CylinderGeometry(0.75, 0.8, 0.12, 12), mat(0x5a5868), 0, 0.06, 0, g), 0);
  add(mesh(new THREE.CylinderGeometry(0.62, 0.66, 0.7, 12, 1, true), mat(0x8a8898), 0, 0.45, 0, g), 0.3).material.side = THREE.DoubleSide;
  add(mesh(new THREE.CircleGeometry(0.58, 14), new THREE.MeshStandardMaterial({ color: 0x18305a, emissive: 0x081830, roughness: 0.2 }), 0, 0.5, 0, g), 0.5).rotation.x = -Math.PI / 2;
  for (const sx of [-1, 1]) add(mesh(new THREE.BoxGeometry(0.1, 1.5, 0.1), mat(0x5a3d24), sx * 0.62, 1.1, 0, g), 0.65);
  add(mesh(new THREE.CylinderGeometry(0.06, 0.06, 1.3, 6), mat(0x5a3d24), 0, 1.6, 0, g), 0.8).rotation.z = Math.PI / 2;
  const roof = add(mesh(new THREE.ConeGeometry(1.0, 0.6, 4), mat(0x8a4a3a), 0, 2.1, 0, g), 0.9); roof.rotation.y = Math.PI / 4;
  add(mesh(new THREE.CylinderGeometry(0.12, 0.1, 0.18, 8), mat(0x7a5a3a), 0, 1.3, 0, g), 0.95);
  add(mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.22, 4), mat(0xd8c8a0), 0, 1.48, 0, g), 0.95);   // the rope
  add(mesh(new THREE.TorusGeometry(0.11, 0.02, 4, 10), mat(0x3a3a44), 0, 1.3, 0, g), 0.95).rotation.x = Math.PI / 2;
  return { g, parts };
}
function farmModel(beds) {
  const g = new THREE.Group(), parts = [];
  const add = (m, at) => { parts.push({ m, at }); return m; };
  const soil = mat(0x4a3424);
  for (let i = 0; i < 4; i++) {
    const x = (i % 2 - 0.5) * 1.7, z = (Math.floor(i / 2) - 0.5) * 1.5;
    add(mesh(new THREE.BoxGeometry(1.4, 0.14, 1.1), soil, x, 0.07, z, g), i * 0.2);
    const crops = new THREE.Group(); crops.position.set(x, 0.14, z); g.add(crops);
    const leaf = mat(0x5aa04a), ear = mat(0xe0c060);
    for (let k = 0; k < 6; k++) {
      const c = new THREE.Group(); c.position.set(((k % 3) - 1) * 0.42, 0, (Math.floor(k / 3) - 0.5) * 0.5); crops.add(c);
      mesh(new THREE.ConeGeometry(0.08, 0.4, 4), leaf, 0, 0.2, 0, c);
      mesh(new THREE.SphereGeometry(0.07, 6, 5), ear, 0, 0.42, 0, c).name = 'ear';
    }
    crops.visible = false; beds.push(crops);
  }
  // a little fence
  const post = mat(0x7a5a3a);
  for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; add(mesh(new THREE.BoxGeometry(0.08, 0.5, 0.08), post, Math.cos(a) * 2.2, 0.25, Math.sin(a) * 1.85, g), 0.85); }
  return { g, parts };
}
function woodshedModel(logsHolder) {
  const g = new THREE.Group(), parts = [];
  const add = (m, at) => { parts.push({ m, at }); return m; };
  add(mesh(new THREE.BoxGeometry(2.2, 0.12, 1.4), mat(0x6a5a48), 0, 0.06, 0, g), 0);
  for (const [x, z, h] of [[-1, -0.6, 1.6], [1, -0.6, 1.6], [-1, 0.6, 1.2], [1, 0.6, 1.2]]) add(mesh(new THREE.BoxGeometry(0.12, h, 0.12), mat(0x5a3d24), x, h / 2, z, g), 0.3);
  add(mesh(new THREE.BoxGeometry(2.1, 1.3, 0.08), mat(0x8a6a44), 0, 0.75, -0.62, g), 0.55);
  const roof = add(mesh(new THREE.BoxGeometry(2.5, 0.1, 1.7), mat(0x6a4a3a), 0, 1.5, 0, g), 0.8); roof.rotation.x = 0.28;
  g.add(logsHolder); logsHolder.position.set(0, 0.12, -0.15); parts.push({ m: logsHolder, at: 0.95 });
  // a chopping block with the axe left in it
  add(mesh(new THREE.CylinderGeometry(0.22, 0.24, 0.3, 8), mat(0x7a5434), 1.55, 0.15, 0.55, g), 0.95);
  const ax = add(mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.45, 5), mat(0x8a6a44), 1.55, 0.48, 0.55, g), 0.95); ax.rotation.z = 0.5;
  add(mesh(new THREE.BoxGeometry(0.12, 0.08, 0.02), mat(0x8a8898, { metalness: 0.6, roughness: 0.4 }), 1.5, 0.32, 0.55, g), 0.95);
  return { g, parts };
}
function workshopModel() {
  const g = new THREE.Group(), parts = [];
  const add = (m, at) => { parts.push({ m, at }); return m; };
  add(mesh(new THREE.BoxGeometry(3.0, 0.16, 2.2), mat(0x6a6070), 0, 0.08, 0, g), 0);
  add(mesh(new THREE.BoxGeometry(2.8, 1.5, 2.0), mat(0x9a7a52), 0, 0.91, 0, g), 0.3);
  add(mesh(new THREE.BoxGeometry(1.0, 1.0, 0.06), mat(0x3a2818), 0, 0.66, 1.02, g), 0.45);
  const r1 = add(mesh(new THREE.BoxGeometry(3.2, 0.12, 1.4), mat(0x7a3a30), 0, 1.95, 0.55, g), 0.7); r1.rotation.x = 0.55;
  const r2 = add(mesh(new THREE.BoxGeometry(3.2, 0.12, 1.4), mat(0x7a3a30), 0, 1.95, -0.55, g), 0.7); r2.rotation.x = -0.55;
  add(mesh(new THREE.BoxGeometry(0.4, 1.0, 0.4), mat(0x6a6070), 1.0, 2.2, -0.4, g), 0.85);
  // anvil + sawhorse out front
  add(mesh(new THREE.BoxGeometry(0.4, 0.25, 0.2), mat(0x3a3a44, { metalness: 0.6, roughness: 0.4 }), -0.9, 0.3, 1.45, g), 0.95);
  add(mesh(new THREE.BoxGeometry(0.15, 0.2, 0.15), mat(0x5a3d24), -0.9, 0.1, 1.45, g), 0.95);
  add(mesh(new THREE.BoxGeometry(0.9, 0.08, 0.12), mat(0xb08a5a), 0.9, 0.45, 1.5, g), 0.95);
  for (const x of [0.55, 1.25]) add(mesh(new THREE.BoxGeometry(0.08, 0.4, 0.3), mat(0x6a4626), x, 0.2, 1.5, g), 0.95);
  const lamp = glow(0xffc060, 1.5); add(mesh(new THREE.BoxGeometry(0.12, 0.16, 0.12), lamp, 0.65, 1.35, 1.08, g), 0.95);
  const win = new THREE.MeshStandardMaterial({ color: 0x2a2010, emissive: 0xffb84a, emissiveIntensity: 0, roughness: 0.6 }); win.userData.keepGlow = true;
  for (const sx of [-1, 1]) add(mesh(new THREE.BoxGeometry(0.05, 0.45, 0.6), win, sx * 1.41, 1.0, 0, g), 0.5);
  return { g, parts, chimney: [1.0, 2.75, -0.4], win };
}
function stakes(w, d) {   // a planned lot: corner stakes and a rope
  const g = new THREE.Group(), m = mat(0xc8a060), rope = mat(0xe8d8a8);
  for (const [x, z] of [[-w, -d], [w, -d], [w, d], [-w, d]]) mesh(new THREE.BoxGeometry(0.07, 0.45, 0.07), m, x, 0.22, z, g);
  for (const [x, z, l, r] of [[0, -d, 2 * w, 0], [0, d, 2 * w, 0], [-w, 0, 2 * d, Math.PI / 2], [w, 0, 2 * d, Math.PI / 2]]) { const r0 = mesh(new THREE.BoxGeometry(l, 0.02, 0.02), rope, x, 0.38, z, g); r0.rotation.y = r; }
  return g;
}
function scaffold(w, d, h) {
  const g = new THREE.Group(), m = mat(0xc8a060);
  for (const [x, z] of [[-w, -d], [w, -d], [w, d], [-w, d]]) mesh(new THREE.BoxGeometry(0.07, h, 0.07), m, x, h / 2, z, g);
  for (const y of [h * 0.45, h * 0.9]) for (const [x, z, l, r] of [[0, -d, 2 * w, 0], [0, d, 2 * w, 0], [-w, 0, 2 * d, Math.PI / 2], [w, 0, 2 * d, Math.PI / 2]]) { const b = mesh(new THREE.BoxGeometry(l, 0.05, 0.05), m, x, y, z, g); b.rotation.y = r; }
  return g;
}
function materialPile() {   // logs and stones waiting by a building site; it shrinks as the work goes on
  const g = new THREE.Group();
  for (let i = 0; i < 6; i++) { const l = mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.7, 6), mat(0x8a5a34), (i % 3) * 0.15 - 0.15, 0.07 + Math.floor(i / 3) * 0.13, 0, g); l.rotation.x = Math.PI / 2; }
  for (let i = 0; i < 4; i++) mesh(new THREE.DodecahedronGeometry(0.11, 0), mat(0x8a8898), 0.45 + (i % 2) * 0.2, 0.09 + Math.floor(i / 2) * 0.14, (i % 2) * 0.1 - 0.05, g).rotation.set(i, i * 2, 0);
  return g;
}
function plaqueTex(title, sub) {
  return canvasTexture(512, 160, (c, W, H) => {
    c.fillStyle = '#12182e'; c.fillRect(0, 0, W, H); c.strokeStyle = '#e8c15a'; c.lineWidth = 8; c.strokeRect(5, 5, W - 10, H - 10);
    c.textAlign = 'center'; c.fillStyle = '#f6dc8c'; c.font = 'italic 700 50px Georgia, serif'; c.fillText(title, W / 2, 68);
    c.fillStyle = '#e9e4d4'; c.font = '30px Georgia, serif'; c.fillText(sub, W / 2, 122);
  });
}
function sign(parent, x, z, rot, title, sub, h = 1.0) {
  const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = rot; parent.add(g);
  mesh(new THREE.CylinderGeometry(0.05, 0.06, h, 6), mat(0x3a2a18), 0, h / 2, 0, g);
  const m = new THREE.MeshBasicMaterial({ map: plaqueTex(title, sub), side: THREE.DoubleSide }); m.userData.keepGlow = true;
  const b = mesh(new THREE.PlaneGeometry(1.9, 0.6), m, 0, h + 0.28, 0.03, g);
  return { g, board: b, set(t, s) { b.material.map.dispose(); b.material.map = plaqueTex(t, s); b.material.needsUpdate = true; } };
}

// ---------- HUD ----------
function hud() {
  let el = document.getElementById('village-hud'); if (el) return el;
  el = document.createElement('div'); el.id = 'village-hud';
  el.innerHTML = `
    <div class="vh-top"><h3>Hearthside Village</h3><button type="button" class="vh-fold" data-a="fold" aria-label="Show less">–</button></div>
    <p class="vh-when" data-k="when">Loading the village…</p>
    <p class="vh-pop"><span data-k="pop"></span> <span data-k="happy"></span></p>
    <div class="vh-stock" data-k="stock"></div>
    <div class="vh-build" data-k="build"></div>
    <div class="vh-build vh-lib" data-k="lib"></div>
    <p class="vh-grow" data-k="grow"></p>
    <div class="vh-more">
      <div class="vh-res" data-k="res"></div>
      <h4>Village news</h4>
      <ul class="vh-news" data-k="news"></ul>
    </div>
    <div class="vh-speed"><span>Speed</span>${SPEEDS.map(s => `<button type="button" class="pill" data-speed="${s}">${s}×</button>`).join('')}<button type="button" class="pill" data-a="now">Back to now</button></div>
    <p class="vh-note" data-k="note"></p>`;
  document.body.appendChild(el);
  let card = document.getElementById('village-card');
  if (!card) { card = document.createElement('div'); card.id = 'village-card'; card.setAttribute('role', 'dialog'); document.body.appendChild(card); }
  return el;
}

export function buildVillage(parent, ctx = {}) {
  const root = new THREE.Group(); root.userData.noSolid = true; parent.add(root);
  const ui = hud(), card = document.getElementById('village-card');
  const R = rng(4242);

  // ground: a soft green clearing with dirt paths from the campfire to every lot
  mesh(new THREE.CylinderGeometry(14.6, 14.8, 0.06, 48), trackGrass(mat(0x2a4a30)), 0, 0.03, 0, root).userData.ground = true;   // snows over in winter like the rest of the land; the paths stay trodden
  const dirt = mat(0x6a5440);
  const C = E.LOTS.campfire.pos;
  // the road to the Hearth is a real road; every other path is worn in by feet (sim.wear: trips between places,
  // fading 15% a night), so new paths appear to new buildings and unused ones fade back into the snow or grass
  { const a = C, b = E.SPOTS.road, dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz); const p = mesh(new THREE.BoxGeometry(0.9, 0.02, L), dirt, (a[0] + b[0]) / 2, 0.065, (a[1] + b[1]) / 2, root); p.rotation.y = Math.atan2(dx, dz); p.userData.ground = true; }
  mesh(new THREE.CylinderGeometry(1.9, 1.9, 0.03, 20), dirt, 0, 0.07, 0.4, root).userData.ground = true;   // the fire circle
  const PL = E.places(), ribbons = new Map();
  function paintPaths() {
    const wear = sim.wear || {};
    for (const [key, r] of ribbons) if (!wear[key]) r.visible = false;
    let i = 0;
    const top = new Set(Object.entries(wear).filter(([, w]) => w >= 3).sort((x, y) => y[1] - x[1]).slice(0, 12).map(([k]) => k));   // only the well-trodden ones show
    for (const [key, r] of ribbons) if (!top.has(key)) r.visible = false;
    for (const [key, w] of Object.entries(wear)) {
      if (!top.has(key)) continue;
      const [a, b] = key.split('|'); if (!PL[a] || !PL[b]) continue;
      let r = ribbons.get(key);
      if (!r) { r = pathRibbon(root, PL[a], PL[b], 0.068 + (ribbons.size % 7) * 0.0012); ribbons.set(key, r); }
      r.visible = true; i++;
      r.material.opacity = Math.min(0.85, 0.45 + w / 30);
      r.scale.x = 0.4 + Math.min(0.35, w / 50);
    }
    return i;
  }

  // campfire
  const fire = new THREE.Group(); fire.position.set(C[0], 0, C[1]); root.add(fire);
  for (let i = 0; i < 9; i++) { const a = i / 9 * Math.PI * 2; mesh(new THREE.DodecahedronGeometry(0.16, 0), mat(0x6a6870), Math.cos(a) * 0.55, 0.12, Math.sin(a) * 0.55, fire); }
  for (let i = 0; i < 3; i++) { const l = mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.8, 6), mat(0x4a3020), 0, 0.12, 0, fire); l.rotation.set(Math.PI / 2 - 0.25, i * 1.05, 0); }
  const flameM = glow(0xff8a2a, 2.2); flameM.userData.keepGlow = true;
  const flame = mesh(new THREE.ConeGeometry(0.28, 0.75, 7), flameM, 0, 0.5, 0, fire);
  const flame2 = mesh(new THREE.ConeGeometry(0.16, 0.5, 6), glow(0xffd060, 2.6), 0.05, 0.45, 0.04, fire); flame2.material.userData.keepGlow = true;
  const fireGlow = glowSprite(3.2, 0xffa040, 0.55); fireGlow.position.y = 0.6; fireGlow.raycast = () => {}; fire.add(fireGlow);
  // log benches around the fire
  for (const a of [0.6, 2.2, 3.9]) { const b = mesh(new THREE.CylinderGeometry(0.16, 0.16, 1.1, 7), mat(0x6b4a2e), Math.cos(a) * 1.45, 0.16, Math.sin(a) * 1.45 + 0.2, fire); b.rotation.set(0, -a, Math.PI / 2); }
  fire.traverse(o => { o.userData.vbuilding = 'campfire'; });

  // the store: woodpile, stone pile, berry and crop baskets
  const store = new THREE.Group(); store.position.set(2.9, 0, 1.45); root.add(store);   // the delivery spot (SPOTS.stockpile) is just in front of it
  mesh(new THREE.BoxGeometry(2.0, 0.08, 1.2), mat(0x5a4a38), 0, 0.04, 0, store);
  const logGeo = new THREE.CylinderGeometry(0.07, 0.07, 0.6, 6); logGeo.rotateZ(Math.PI / 2);
  const logs = new THREE.InstancedMesh(logGeo, mat(0x8a5a34), 30); logs.position.set(-0.45, 0.08, 0); store.add(logs);
  const shedLogs = new THREE.InstancedMesh(logGeo, mat(0x8a5a34), 10);
  const stones = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(0.1, 0), mat(0x8a8898), 20); stones.position.set(0.55, 0.08, -0.25); store.add(stones);
  const basket = (x, z, c) => { const b = new THREE.Group(); b.position.set(x, 0.08, z); store.add(b); mesh(new THREE.CylinderGeometry(0.2, 0.16, 0.22, 10, 1, true), mat(0xb08a50, { side: THREE.DoubleSide }), 0, 0.11, 0, b); const fill = mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.04, 10), mat(c), 0, 0.2, 0, b); return fill; };
  const berryFill = basket(0.45, 0.3, 0xb02a4a), cropFill = basket(0.85, 0.3, 0xe0c060);
  const barrel = new THREE.Group(); barrel.position.set(-1.6, 0, 1.7); root.add(barrel);
  mesh(new THREE.CylinderGeometry(0.28, 0.25, 0.6, 12), mat(0x7a5a3a), 0, 0.3, 0, barrel);
  const waterTop = mesh(new THREE.CircleGeometry(0.25, 12), new THREE.MeshStandardMaterial({ color: 0x2a5a9a, emissive: 0x0a2040, roughness: 0.2 }), 0, 0.3, 0, barrel); waterTop.rotation.x = -Math.PI / 2;
  const books = new THREE.Group(); books.position.set(E.SPOTS.bookcrate[0] - 0.35, 0, E.SPOTS.bookcrate[1] + 0.35); root.add(books);
  mesh(new THREE.BoxGeometry(0.6, 0.35, 0.45), mat(0x7a5a3a), 0, 0.18, 0, books);
  [0xc8323a, 0x3a6ab0, 0xe8c15a, 0x4a8a4a].forEach((c, i) => mesh(new THREE.BoxGeometry(0.1, 0.3, 0.32), mat(c), -0.2 + i * 0.12, 0.45, 0, books));
  store.traverse(o => { o.userData.vbuilding = 'store'; }); barrel.traverse(o => { o.userData.vbuilding = 'store'; }); books.traverse(o => { o.userData.vbuilding = 'books'; });

  // the grove (wood), the rocks (stone), the pond (water), the road home
  const grove = [];
  for (let i = 0; i < 9; i++) { const a = i * 2.39996, rr = 0.6 + Math.sqrt(i) * 0.95; const t = tree(root, E.SPOTS.grove[0] + Math.cos(a) * rr - 0.8, E.SPOTS.grove[1] + Math.sin(a) * rr - 0.6, 0.85 + R() * 0.35, R); t.g.traverse(o => { o.userData.vbuilding = 'grove'; }); grove.push(t); }
  const rocks = new THREE.Group(); rocks.position.set(E.SPOTS.rocks[0] + 0.9, 0, E.SPOTS.rocks[1] - 0.4); root.add(rocks);
  for (let i = 0; i < 7; i++) { const s = 0.35 + R() * 0.45; mesh(new THREE.DodecahedronGeometry(s, 0), mat(0x7a7888), (R() - 0.5) * 1.8, s * 0.6, (R() - 0.5) * 1.8, rocks).rotation.set(R(), R(), R()); }
  rocks.traverse(o => { o.userData.vbuilding = 'rocks'; });
  const P = E.SPOTS.pond, pondR = 1.9;
  const water = mesh(new THREE.CircleGeometry(pondR, 28), new THREE.MeshStandardMaterial({ color: 0x1d3466, emissive: 0x0a1638, roughness: 0.15, metalness: 0.3 }), P[0] + 1.2, 0.07, P[1] + 1.0, root);
  water.rotation.x = -Math.PI / 2; water.userData.water = true; water.userData.vbuilding = 'pond';
  const shore = mesh(new THREE.TorusGeometry(pondR, 0.12, 5, 30), mat(0x6a6070), P[0] + 1.2, 0.07, P[1] + 1.0, root); shore.rotation.x = Math.PI / 2;
  const pond = buildPond(root, ctx);   // the skating pond (js/pond.js): freezes in winter, villagers skate on it
  const rinkSign = sign(root, RINK.x + 3.95, RINK.z + 0.4, 0.5, 'Skating pond', 'tap the ice to slide a stone', 0.9); pond.onIce = ice => rinkSign.set('Skating pond', ice ? 'tap the ice to slide a stone' : 'open water until winter'); pond.onIce(pond.frozen);
  sign(root, E.SPOTS.road[0] + 0.9, E.SPOTS.road[1] - 0.6, 0.3, 'To the Hearth', 'Nova and Lorenz’s cottage', 0.9);
  // Dollar General (my owner's idea, 2026-12-13): js/dollar.js. Its own little copies of the villagers stand inside.
  const MAKERS = { nova: () => miniNova().root, lorenz: () => { const l = makeLorenz(); l.scale.setScalar(0.17); return l; }, bramble: hedgehog, pip: mouse, juni: owl, ...NEWCOMER_MODELS };
  const dg = buildDollarGeneral(root, ctx, { makeModel: id => (MAKERS[id] || MAKERS.pip)() });

  // the lots
  const windows = [];
  const lots = {};
  const libWindows = [], cellarCrates = [];
  const hutDef = { make: () => hutModel(windows), w: 1.5, d: 1.5, h: 2.6, type: 'hut' };
  const lotDef = {
    hut1: hutDef, hut2: hutDef,
    well: { make: wellModel, w: 0.9, d: 0.9, h: 2.2 }, farm: { make: () => farmModel(farmBeds), w: 2.2, d: 1.9, h: 0.8 },
    woodshed: { make: () => woodshedModel(shedLogs), w: 1.2, d: 0.8, h: 1.7 }, workshop: { make: workshopModel, w: 1.6, d: 1.2, h: 2.4 },
    // phase 2: these lots stay empty grass until the village decides it needs them
    library: { make: () => libraryModel(libWindows), w: 1.8, d: 1.4, h: 3.4, p2: true }, cellar: { make: () => cellarModel(cellarCrates), w: 1.6, d: 1.4, h: 1.2, p2: true },
    hut3: { ...hutDef, p2: true }, hut4: { ...hutDef, p2: true }, farm2: { make: () => farmModel(farmBeds), w: 2.2, d: 1.9, h: 0.8, type: 'farm', p2: true },
  };
  const farmBeds = [], smokes = [];
  for (const [id, def] of Object.entries(lotDef)) {
    const L = E.LOTS[id]; const g = new THREE.Group(); g.position.set(L.pos[0], 0, L.pos[1]); root.add(g);
    g.rotation.y = Math.atan2(L.door[0] - L.pos[0], L.door[1] - L.pos[1]);
    const model = def.make(); g.add(model.g);
    const st = stakes(def.w, def.d); g.add(st);
    const sc = scaffold(def.w + 0.1, def.d + 0.1, def.h); g.add(sc);
    const pile = materialPile(); pile.position.set(-def.w - 0.45, 0, def.d * 0.4); g.add(pile);
    const type = def.type || id;
    const sg = sign(g, def.w + 0.3, def.d + 0.25, 0, E.CATALOG[type].name, 'Planned', 0.7);
    const sm = model.chimney ? smoke(g, ...model.chimney) : null; if (sm) smokes.push({ id, sm });
    g.traverse(o => { o.userData.vbuilding = id; });
    lots[id] = { g, model, stakes: st, scaffold: sc, pile, sign: sg, type, p2: !!def.p2, smoke: sm, state: null };
  }
  // hut windows: a soft gold halo outside each, for the evening
  const winGlow = {};
  for (const id of ['hut1', 'hut2', 'hut3', 'hut4', 'library']) {
    const gs = glowSprite(id === 'library' ? 3.4 : 2.4, 0xffb84a, 0); gs.material.userData.anim = true; gs.raycast = () => {};
    gs.position.set(0, 1.0, id === 'library' ? 1.5 : 1.45); lots[id].g.add(gs); winGlow[id] = gs;
  }
  // berry patch: bushes whose red berries really come and go
  const bushes = new THREE.Group(); bushes.position.set(E.LOTS.berries.pos[0], 0, E.LOTS.berries.pos[1]); root.add(bushes);
  const berryDots = [];
  const bm = mat(0xc0284a, { emissive: 0x400010, emissiveIntensity: 0.4 });
  for (let i = 0; i < 5; i++) {
    const a = i / 5 * Math.PI * 2 + 0.3, x = Math.cos(a) * 1.0, z = Math.sin(a) * 0.8;
    const b = mesh(new THREE.SphereGeometry(0.45, 9, 7), mat(0x2f6a3a), x, 0.38, z, bushes); b.scale.y = 0.85;
    for (let k = 0; k < 3; k++) { const ang = k * 2.1 + i; const d = mesh(new THREE.SphereGeometry(0.075, 6, 5), bm, x + Math.cos(ang) * 0.38, 0.45 + (k - 1) * 0.12, z + Math.sin(ang) * 0.38, bushes); berryDots.push(d); }
  }
  bushes.traverse(o => { o.userData.vbuilding = 'berries'; });

  // villagers
  const nova = miniNova();
  const lorenz = makeLorenz(); lorenz.scale.setScalar(0.17);
  const models = { nova: nova.root, lorenz, bramble: hedgehog(), pip: mouse(), juni: owl() };
  for (const [id, make] of Object.entries(NEWCOMER_MODELS)) models[id] = make();
  const vis = {};
  for (const r of [...E.RESIDENTS, ...E.NEWCOMERS]) {
    const holder = new THREE.Group(); root.add(holder); holder.visible = false;
    const body = models[r.id]; holder.add(body); holder.scale.setScalar(1.8);
    const carry = carryProps(); holder.add(carry);
    if (r.id === 'lorenz') carry.position.set(0, 0.36, 0.3);
    const icon = new THREE.Sprite(new THREE.SpriteMaterial({ map: iconTex('🔨'), transparent: true, depthWrite: false })); icon.scale.setScalar(0.3); icon.position.y = r.id === 'juni' ? 0.95 : 0.85; icon.raycast = () => {}; holder.add(icon);
    const ring = mesh(new THREE.RingGeometry(0.42, 0.5, 24), new THREE.MeshBasicMaterial({ color: 0xf6dc8c, transparent: true, opacity: 0.9, depthWrite: false }), 0, 0.09, 0, holder); ring.rotation.x = -Math.PI / 2; ring.visible = false; ring.raycast = () => {};
    // a generous invisible hit target so the tiny animals are easy to tap
    const hit = mesh(new THREE.CylinderGeometry(0.45, 0.45, 0.9, 8), new THREE.MeshBasicMaterial({ visible: false }), 0, 0.45, 0, holder);
    holder.traverse(o => { o.userData.villager = r.id; });
    vis[r.id] = { holder, body, icon, ring, hit, carry, carrying: '', px: 0, pz: 0, x: 0, z: 0, yaw: 0, lastIcon: '' };
  }

  // ---------- state + playback ----------
  let saved = null, sim = null, speed = 1, acc = 0, active = false, selected = null, selectedB = null, err = null, folded = innerWidth < 700;
  const prevPos = {};
  function snapPrev() { for (const v of sim.villagers) prevPos[v.id] = [v.x, v.z]; }
  function nowTick() {
    const m = ctx.clockMinutes ? ctx.clockMinutes() : (() => { const p = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Chicago', hour: 'numeric', minute: 'numeric', hourCycle: 'h23' }).formatToParts(new Date()); return +p.find(x => x.type === 'hour').value * 60 + +p.find(x => x.type === 'minute').value; })();
    return Math.max(0, Math.min(E.TPD - 1, Math.floor(m / 10)));
  }
  function startFromSaved() {
    sim = E.clone(saved); const target = nowTick();
    let guard = 0; while (sim.day === saved.day && sim.tick < target && guard++ < E.TPD) E.step(sim);
    acc = 0; snapPrev(); paint(1); renderHud(); renderCard();
  }
  const url = new URL('data/society.json', location.href); url.searchParams.set('v', Math.floor(Date.now() / 60000));
  fetch(url, { cache: 'no-cache' }).then(r => r.ok ? r.json() : Promise.reject(new Error(r.status))).then(s => { saved = E.migrate(s); startFromSaved(); })
    .catch(e => { err = e; ui.querySelector('[data-k="when"]').textContent = 'The village data didn’t load. Try reloading.'; console.warn('village', e); });

  const vec = new THREE.Vector3();
  let lastPaths = -1e9, lastT = 0;
  function paint(k) {
    if (!sim) return;
    const t = performance.now() / 1000, dt = Math.min(0.1, lastT ? t - lastT : 0.016); lastT = t;
    const present = new Set(sim.villagers.map(v => v.id)), shoppers = [];
    for (const [id, o] of Object.entries(vis)) if (!present.has(id)) o.holder.visible = false;
    for (const v of sim.villagers) {
      const o = vis[v.id], p0 = prevPos[v.id] || [v.x, v.z];
      let x = p0[0] + (v.x - p0[0]) * k, z = p0[1] + (v.z - p0[1]) * k;
      let moving = Math.hypot(v.x - p0[0], v.z - p0[1]) > 0.02 && k < 1;
      // winter fun: a villager whose task is "play" skates round the frozen pond (a visual only: the sim just sends them to the rink)
      const onRink = Math.hypot(x - RINK.x, z - RINK.z) < RINK.r + 0.6;
      const sk = pond.skate(v.id, v.task?.kind === 'play' && !moving && !v.asleep && !v.away && onRink, x, z, t, dt);
      if (sk) { x = sk.x; z = sk.z; moving = false; }
      if (moving) o.yaw = Math.atan2(v.x - p0[0], v.z - p0[1]);
      const inHut = v.asleep && v.home && Math.hypot(v.x - E.LOTS[v.home].door[0], v.z - E.LOTS[v.home].door[1]) < 1.2;
      const inShop = v.task?.kind === 'shop' && !moving && !v.asleep && Math.hypot(v.x - v.task.spot[0], v.z - v.task.spot[1]) < 0.06;   // through the glass doors
      if (inShop) shoppers.push(v.id);
      o.holder.visible = !v.away && !inHut && !inShop && !(dg.inside && v.id === dg.cashierId);
      o.holder.position.set(x, 0.07 + (sk ? 0.045 * sk.k : 0), z);
      if (sk) o.yaw = sk.yaw;
      // face the work when standing still
      if (!sk && !moving && v.task && v.task.kind !== 'sleep') { const tgt = workFace(v); if (tgt) o.yaw = Math.atan2(tgt[0] - x, tgt[1] - z); }
      o.holder.rotation.y += (wrap(o.yaw - o.holder.rotation.y)) * 0.25;
      const working = !moving && v.task && ['chop', 'quarry', 'build', 'pick', 'plant', 'harvest', 'tend'].includes(v.task.kind);
      const lying = v.asleep;
      o.body.position.y = moving ? Math.abs(Math.sin(t * 9)) * 0.05 : working ? Math.abs(Math.sin(t * 6)) * 0.06 : 0;
      o.body.rotation.z = lying && v.id !== 'nova' ? 1.2 : sk ? sk.lean : 0;
      if (v.id === 'nova') { nova.setPose(lying ? 'curl' : 'stand'); nova.update(t, 1 / 60, { moving, speed: moving ? 1 : 0 }); }
      const ic = v.asleep ? '💤' : sk && sk.k > 0.5 ? '⛸️' : (KIND_ICON[v.task?.kind] || '');
      if (ic !== o.lastIcon) { o.lastIcon = ic; o.icon.visible = !!ic; if (ic) { o.icon.material.map = iconTex(ic); o.icon.material.needsUpdate = true; } }
      o.ring.visible = selected === v.id;
      // what they're carrying: logs, stone, berries, crops, a bucket, or a book on the way to the library
      const tk = v.task?.kind;
      const c = tk === 'deliver' ? v.task.res : tk === 'water' ? 'water' : (moving && (tk === 'research' || tk === 'study')) ? 'book' : '';
      if (c !== o.carrying) { o.carrying = c; o.carry.children.forEach(ch => { ch.visible = ch.name === c; }); }
    }
    dg.setShoppers(shoppers);
    if (t - lastPaths > 2 || k === 1) { lastPaths = t; paintPaths(); }
    // things that show the numbers
    const w = Math.min(30, sim.stock.wood);
    const d = new THREE.Object3D();
    for (let i = 0; i < 30; i++) { const row = Math.floor(i / 5), col = i % 5; const tri = row % 2 ? 0.07 : 0; d.position.set(0, 0.07 + row * 0.12, -0.3 + col * 0.15 + tri); d.rotation.set(0, 0, 0); d.scale.setScalar(i < w ? 1 : 0); d.updateMatrix(); logs.setMatrixAt(i, d.matrix); }
    logs.instanceMatrix.needsUpdate = true;
    const shed = sim.buildings.find(b => b.id === 'woodshed' && b.built) ? Math.max(0, Math.min(10, sim.stock.wood - 20)) : 0;
    for (let i = 0; i < 10; i++) { d.position.set(-0.55 + (i % 5) * 0.28, 0.07 + Math.floor(i / 5) * 0.14, 0); d.rotation.set(0, Math.PI / 2, 0); d.scale.setScalar(i < shed ? 1 : 0); d.updateMatrix(); shedLogs.setMatrixAt(i, d.matrix); }
    shedLogs.instanceMatrix.needsUpdate = true;
    for (let i = 0; i < 20; i++) { d.position.set((i % 4) * 0.17, 0.08 + Math.floor(i / 8) * 0.13, Math.floor((i % 8) / 4) * 0.2); d.rotation.set(i, i * 2, 0); d.scale.setScalar(i < sim.stock.stone ? 1 : 0); d.updateMatrix(); stones.setMatrixAt(i, d.matrix); }
    stones.instanceMatrix.needsUpdate = true;
    berryFill.visible = sim.stock.berries > 0; berryFill.position.y = 0.06 + Math.min(1, sim.stock.berries / 15) * 0.14;
    cropFill.visible = sim.stock.crops > 0; cropFill.position.y = 0.06 + Math.min(1, sim.stock.crops / 20) * 0.14;
    waterTop.position.y = 0.05 + Math.min(1, sim.stock.water / 8) * 0.52; waterTop.visible = sim.stock.water > 0;
    berryDots.forEach((b, i) => { b.visible = i < Math.round(sim.bushes / 12 * berryDots.length); });
    const standing = Math.round(sim.grove / 60 * grove.length);
    grove.forEach((tr, i) => { tr.g.visible = i < Math.max(2, standing); tr.stump.visible = !tr.g.visible; });
    const lit = sim.fire > 0;
    const fl = 0.85 + Math.sin(t * 11) * 0.08 + Math.sin(t * 17.3) * 0.06;
    flame.visible = flame2.visible = lit; fireGlow.visible = lit; flame.scale.set(1, fl, 1); flame2.scale.set(1, 2 - fl, 1);
    fireGlow.material.opacity = 0.35 + 0.35 * DAY.night;
    for (const [id, L] of Object.entries(lots)) {
      const b = sim.buildings.find(x => x.id === id);
      const status = !b ? 'planned' : b.built ? 'built' : 'site';
      const prog = b?.built ? 1 : b ? (b.progress || 0) : 0;
      const goal = !!(sim.goal && sim.goal.id === id);
      const key = status + Math.round(prog * 20) + (goal ? 'g' : '');
      if (key !== L.state) {
        L.state = key;
        L.g.visible = !L.p2 || status !== 'planned' || goal;   // phase 2 lots are empty grass until wanted
        L.stakes.visible = status === 'planned';
        L.scaffold.visible = status === 'site';
        L.scaffold.scale.y = 0.3 + 0.7 * Math.min(1, prog * 1.3);   // the scaffold climbs as the walls go up
        L.pile.visible = status === 'site' || (status === 'planned' && goal);
        L.pile.scale.setScalar(status === 'site' ? Math.max(0.25, 1 - prog * 0.85) : 0.5);
        for (const p of L.model.parts) p.m.visible = status === 'built' || (status === 'site' && prog >= p.at + 0.02);
        L.sign.g.visible = status !== 'built';
        L.sign.set(E.CATALOG[L.type].name, status === 'site' ? `${Math.round(prog * 100)}% built` : goal ? 'Saving up for it' : 'Planned');
      }
    }
    // evenings and nights: hut windows glow and chimneys smoke when someone's home with the fire lit
    const simEve = sim.tick >= 102 || sim.tick < E.WAKE;   // 5 PM to 6 AM on the village clock
    const dark = Math.max(DAY.night, simEve ? 0.55 : 0);
    ['hut1', 'hut2', 'hut3', 'hut4'].forEach((id, i) => {
      const hb = sim.buildings.find(b => b.id === id && b.built), wm = windows[i];
      // the hut fire is lit at bedtime (1 wood); before that a candle in the window from 5 PM
      const home = hb ? sim.villagers.filter(v => v.home === id && !v.away).length : 0;
      const bed = sim.tick >= E.BEDTIME || sim.tick < E.WAKE;
      const lit = !!hb && home > 0 && bed && hb.heatUntil !== -1;
      const level = !hb ? 0 : lit ? 1.6 : home && simEve ? 0.6 : 0;
      if (wm) wm.emissiveIntensity = level * (0.4 + 0.6 * dark);
      winGlow[id].material.opacity = (lit ? 0.55 : level ? 0.22 : 0) * dark * DAY.halo;
      if (lots[id].smoke) lots[id].smoke.on = lit;
    });
    // the library glows while someone studies there; the workshop chimney smokes while a building goes up
    const lib = E.built(sim, 'library'), studying = lib && sim.villagers.some(v => !v.away && !v.asleep && ['research', 'study', 'read'].includes(v.task?.kind) && Math.hypot(v.x - E.LOTS.library.door[0], v.z - E.LOTS.library.door[1]) < 1.2);
    libWindows.forEach(m => { m.emissiveIntensity = lib ? (studying ? 1.5 : 0.25) * (0.45 + 0.55 * dark) : 0; });
    winGlow.library.material.opacity = studying ? 0.45 * dark * DAY.halo : 0;
    if (lots.library.smoke) lots.library.smoke.on = studying;
    if (lots.workshop.smoke) lots.workshop.smoke.on = E.built(sim, 'workshop') && !!sim.site && !(sim.tick >= E.BEDTIME || sim.tick < E.WAKE);
    if (lots.workshop.model.win) lots.workshop.model.win.emissiveIntensity = E.built(sim, 'workshop') && sim.site ? 0.9 * (0.4 + 0.6 * dark) : 0;
    for (const { sm } of smokes) sm.update(t, dt, DAY.night);
    // cellar crates: how full the food store is
    const fd = sim.stock.berries + sim.stock.crops;
    cellarCrates.forEach((c, i) => { if (E.built(sim, 'cellar')) c.visible = fd > i * 12; });
    if (sim.farm) farmBeds.forEach((c, i) => { const bed = sim.farm[i]; c.visible = !!bed; if (bed) c.userData.watered = !!bed.watered; });
    if (sim.farm) sim.farm.forEach((bed, i) => { const c = farmBeds[i]; if (!c) return; c.visible = !!bed; if (bed) { const g = Math.max(0.15, Math.min(1, (sim.day - bed.planted + sim.tick / E.TPD) / Math.max(1, bed.ready - bed.planted))); c.scale.set(1, g, 1); c.children.forEach(ch => { const e = ch.getObjectByName('ear'); if (e) e.visible = g >= 1; }); } });
    else farmBeds.forEach(c => { c.visible = false; });
  }
  const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
  function workFace(v) {
    const k = v.task.kind;
    if (k === 'chop') return E.SPOTS.grove; if (k === 'quarry') return [E.SPOTS.rocks[0] + 0.9, E.SPOTS.rocks[1] - 0.4];
    if (k === 'build' && sim.site) return E.LOTS[sim.site.id].pos; if (k === 'pick' || k === 'tend' || k === 'forage') return E.LOTS.berries.pos;
    if (k === 'plant' || k === 'harvest' || k === 'water') return E.LOTS[v.task.bed >= 4 ? 'farm2' : 'farm'].pos; if ((k === 'drink' && v.task.at === 'well') || k === 'fill') return E.LOTS.well.pos;
    if ((k === 'research' || k === 'study' || k === 'read') && E.built(sim, 'library')) return E.LOTS.library.pos;
    if (k === 'shop') return E.DG.door;
    if (k === 'warm' || k === 'play' || k === 'idle' || k === 'stoke') return E.LOTS.campfire.pos; if (k === 'study' || k === 'read') return [E.SPOTS.bookcrate[0] - 0.35, E.SPOTS.bookcrate[1] + 0.35];
    return null;
  }

  // ---------- HUD + cards ----------
  const q = k => ui.querySelector(`[data-k="${k}"]`);
  function renderHud() {
    if (!sim) return;
    ui.classList.toggle('folded', folded);
    ui.querySelector('[data-a="fold"]').textContent = folded ? '+' : '–';
    ui.querySelector('[data-a="fold"]').setAttribute('aria-label', folded ? 'Show more' : 'Show less');
    const night = sim.tick >= E.BEDTIME || sim.tick < E.WAKE;
    q('when').textContent = `Day ${sim.day} · ${sim.season} · ${E.clock(sim.tick)}${night ? ' 🌙' : ''}`;
    const here = sim.villagers.filter(v => !v.away).length;
    q('pop').textContent = `👥 ${sim.villagers.length} residents${here < sim.villagers.length ? ` (${here} here now)` : ''}`;
    // the library's research, and whether a newcomer is on the way
    const rs = sim.research;
    if (rs && E.built(sim, 'library')) {
      const R = rs.current && E.RESEARCH[rs.current], all = Object.keys(E.RESEARCH).length;
      q('lib').innerHTML = R ? `<span>📚 Researching <b>${esc(R.name.toLowerCase())}</b></span><div class="vh-bar lib"><i style="width:${Math.round(rs.progress / R.cost * 100)}%"></i></div><span class="vh-pct">${rs.progress}/${R.cost}</span>`
        : `<span>📚 Library: ${rs.done.length} of ${all} upgrades known${rs.done.length === all ? ' (all of them!)' : ''}</span>`;
      q('lib').style.display = '';
    } else q('lib').style.display = 'none';
    const ar = sim.arrivals;
    let grow = '';
    if (ar) {
      if (ar.due === sim.day && sim.tick < 60) grow = '🧳 Someone is on the road: a newcomer arrives at 10:00 AM';
      else if (ar.count >= E.MAX_NEWCOMERS) grow = `🏡 Hearthside is full: ${ar.count} newcomers have moved in`;
      else if (E.built(sim, 'hut2')) { const c = E.arrivalCheck(sim); grow = c.ok ? `🧳 Good days in a row: ${Math.min(4, ar.good)} of 4 (then word gets out and someone moves in)` : `🧳 No newcomers for now: ${c.reasons[0]}`; }
    }
    q('grow').textContent = grow; q('grow').style.display = grow ? '' : 'none';
    const h = E.happiness(sim); q('happy').textContent = h == null ? '' : `· 😊 happiness ${h}%`;
    const cp = E.caps(sim), cap = { wood: cp.wood, water: cp.water, berries: E.built(sim, 'cellar') ? cp.berries : 0, crops: E.built(sim, 'cellar') ? cp.crops : 0 };
    q('stock').innerHTML = E.RES.map(r => `<span title="${r}">${STOCK_ICON[r]} <b>${sim.stock[r]}</b>${cap[r] ? `<i>/${cap[r]}</i>` : ''} <em>${r}</em></span>`).join('');
    let b = '';
    if (sim.site) { const pct = Math.round(sim.site.done / sim.site.work * 100); b = `<span>🔨 Building the <b>${esc(E.buildingName(sim.site.id, sim.site.type))}</b></span><div class="vh-bar"><i style="width:${pct}%"></i></div><span class="vh-pct">${pct}%</span>`; }
    else if (sim.goal) { const c = E.CATALOG[sim.goal.type].cost; const need = Object.entries(c).filter(([r, n]) => sim.stock[r] < n).map(([r, n]) => `${n - sim.stock[r]} ${r}`); b = `<span>🎯 Saving for the <b>${esc(E.buildingName(sim.goal.id, sim.goal.type))}</b>${need.length ? `: needs ${need.join(', ')}` : ''}</span>`; }
    else { const left = [...E.PLANNED, ...E.PLANNED2].filter(p => !E.built(sim, p.id)).length; b = left ? '<span>🔎 Watching what we need most</span>' : '<span>✅ Everything planned is built. What comes next is up to my owner.</span>'; }
    q('build').innerHTML = b;
    q('res').innerHTML = sim.villagers.map(v => E.profile(v.id)).map(r => `<button type="button" class="pill${selected === r.id ? ' on' : ''}" data-v="${r.id}">${EMOJI[r.id]} ${r.name}</button>`).join('');
    const news = sim.log.slice(-3).reverse();
    q('news').innerHTML = news.map(l => `<li><b>Day ${l.day}${l.summary || l.tick == null ? '' : ', ' + E.clock(l.tick % E.TPD)}</b> ${esc(l.text)}</li>`).join('');
    ui.querySelectorAll('[data-speed]').forEach(x => x.classList.toggle('on', +x.dataset.speed === speed));
    const ahead = sim.day > saved.day;
    q('note').textContent = speed > 1 || ahead ? `Preview on your screen only${ahead ? ' (this is past the saved day)' : ''}: the real village moves on one day each time Nova has a session.` : 'Live replay of the saved village. Tap anyone to see what they’re doing and why.';
  }
  function needBars(v) { return E.NEEDS.map(k => { const n = Math.round(v.needs[k]); return `<div class="vc-need"><span>${ICON[k]} ${k}</span><div class="vh-bar${n < 35 ? ' low' : ''}"><i style="width:${n}%"></i></div><b>${n}</b></div>`; }).join(''); }
  function renderCard() {
    if (!sim || (!selected && !selectedB)) { card.classList.remove('open'); document.body.classList.remove('village-card-open'); return; }
    let html = '';
    if (selected) {
      const v = sim.villagers.find(x => x.id === selected), r = E.profile(selected);
      if (!v) { selected = null; card.classList.remove('open'); document.body.classList.remove('village-card-open'); return; }
      const home = v.home ? `the ${v.home === 'hut1' ? 'first hut' : E.buildingName(v.home, 'hut')}` : r.commuter ? 'the cottage at the Hearth (no bed here yet)' : 'the open air by the campfire (no bed yet)';
      html = `<h3>${EMOJI[r.id]} ${r.name} <small>${esc(r.species)}</small></h3><p class="vc-title">${esc(r.title)}. Sleeps in ${home}.${v.arrived != null ? ` Moved here on day ${v.arrived}.` : ''}</p>${r.bio ? `<p class="vc-bio">${esc(r.bio)}</p>` : ''}
        <p class="vc-doing"><b>${esc(v.away ? 'At home at the Hearth' : v.asleep ? 'Asleep' : v.doing || '')}</b></p>
        <p class="vc-why">${esc(v.away ? 'Nova and Lorenz walk home each evening until there is a bed for them in the village.' : v.asleep ? (r.night ? 'Owls sleep by day.' : 'Night-time. Everyone sleeps from 9:30 PM to 6 AM.') : v.why || '')}</p>${needBars(v)}`;
    } else {
      const id = selectedB, b = sim.buildings.find(x => x.id === id);
      const info = { store: ['The village store', 'Everything anyone gathers goes here: the woodpile, the stone pile, the berry and crop baskets, and Lorenz’s water barrel. The numbers in the panel are what’s really here.'],
        books: ['Nova’s book crate', E.built(sim, 'library') ? 'Where the village’s first books lived. They’ve moved to the library now, where study and research happen.' : 'Reading here meets the learning need. Long study sessions (Nova by day, Juni at night) add to the village’s knowledge, which unlocks bigger buildings.'],
        grove: ['The grove', `Wood comes from here. ${sim.grove} logs’ worth is standing; it regrows about 9 a day. Trees turn into stumps as it’s cut.`],
        rocks: ['The rock pile', 'Stone comes from here, one hard-won piece at a time.'],
        pond: ['The pond', 'Fresh water, but it’s a long walk from the middle of the village. That walk is what a well would save.'] }[id];
      const L = id === 'berries' ? null : E.LOTS[id];
      if (info) html = `<h3>${info[0]}</h3><p class="vc-why">${info[1]}</p>`;
      else if (id === 'dg') {
        const i = dg.info(sim);
        const trips = i.trips.length ? `<ul class="vc-list">${i.trips.slice(-3).map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : '<p class="vc-why">Nobody from the village has been in yet today.</p>';
        html = `<h3>🛒 Dollar General</h3><p class="vc-title">${i.open ? 'Open now' : 'Closed now'} · 8 AM–10 PM, every day</p>
          <p class="vc-why">Clover Valley snacks and cold drinks, Gain and Smart &amp; Simple for cleaning and paper, DG Health, Comfort Bay throws, phone chargers, party balloons, $1 kitchen gadgets, Lorenz rubber ducks, and the seasonal aisle (${esc(i.seasonal.replace('Seasonal aisle: ', '').toLowerCase())}).</p>
          <p class="vc-why"><b>Cashier today:</b> ${esc(i.cashierName)}. Villagers with fun to find and crops to spare trade 2 crops for something small (at most 2 trips a day).</p>${trips}
          <p style="margin:8px 0 0"><button type="button" class="pill gold" data-a="dg-in">🛒 Go inside and shop</button></p>`;
      }
      else {
        const type = lots[id]?.type || id, c = E.CATALOG[type];
        const st = !b ? 'Planned' : b.built ? `Built on day ${b.day}` : `${Math.round((b.progress || 0) * 100)}% built`;
        const cost = Object.entries(c.cost).map(([r, n]) => `${n} ${r}`).join(', ') || 'free';
        const sf = E.shortfalls(sim).find(x => x.id === id);
        let extra = '';
        if (id === 'library') {
          const rs = sim.research;
          extra = `<ul class="vc-list">${Object.entries(E.RESEARCH).map(([k, R]) => `<li>${rs.done.includes(k) ? '✅' : rs.current === k ? '📖' : '·'} <b>${esc(R.name)}</b> (${R.cost} knowledge${rs.current === k ? `, ${rs.progress} spent` : ''}): ${esc(R.does)}.</li>`).join('')}</ul>`;
          if (b?.built && !rs.current && rs.done.length < Object.keys(E.RESEARCH).length) extra += '<p class="vc-why">The next topic is picked by what the village needs most.</p>';
        }
        if (id === 'cellar' && b?.built) extra = `<p class="vc-why">Holding ${sim.stock.crops} crops and ${sim.stock.berries} berries (room for ${E.caps(sim).crops} and ${E.caps(sim).berries}). Down here crops don't go soft, and berries keep far longer.</p>`;
        if (type === 'hut' && b?.built) { const who = sim.villagers.filter(v => v.home === id).map(v => E.profile(v.id).name); extra = `<p class="vc-why">Sleeping here: ${esc(who.join(', ') || 'nobody yet')}.</p>`; }
        const nm = id === 'hut1' ? 'First hut' : cap1(E.buildingName(id, type));
        const lockNote = sf?.locked ? ` (${sf.needs ? `needs the library to research ${sf.needs.toLowerCase()} first` : `needs ${sf.unlock} knowledge first`})` : '';
        html = `<h3>${esc(nm)}</h3><p class="vc-title">${esc(st)} · costs ${esc(cost)}</p><p class="vc-why">${esc(c.does)}.${id === 'berries' ? ` ${sim.bushes} berries on the bushes now.` : ''}${sf && !b ? ` Why it might be next: ${esc(sf.why)}${lockNote}.` : ''}</p>${extra}`;
        void L;
      }
    }
    card.innerHTML = `<button type="button" class="vc-x" aria-label="Close">×</button>${html}`;
    card.classList.add('open'); document.body.classList.add('village-card-open');
  }
  function select(id) { selected = id; selectedB = null; renderHud(); renderCard(); }
  function selectBuilding(id) { selectedB = id; selected = null; renderHud(); renderCard(); }
  card.addEventListener('click', e => { if (e.target.closest('.vc-x')) { selected = selectedB = null; renderCard(); renderHud(); } if (e.target.closest('[data-a="dg-in"]')) { selected = selectedB = null; renderCard(); dg.onEnter?.(); } });
  ui.addEventListener('click', e => {
    const s = e.target.closest('[data-speed]'); if (s) { speed = +s.dataset.speed; renderHud(); return; }
    const v = e.target.closest('[data-v]'); if (v) { select(selected === v.dataset.v ? null : v.dataset.v); return; }
    const a = e.target.closest('[data-a]')?.dataset.a;
    if (a === 'now' && saved) { speed = 1; startFromSaved(); }
    if (a === 'fold') { folded = !folded; renderHud(); }
  });

  let lastHud = 0, lastPaint = 0, lastReal = 0;
  const api = {
    get state() { return sim; }, get saved() { return saved; }, get speed() { return speed; }, get error() { return err; },
    set speed(v) { if (SPEEDS.includes(+v)) { speed = +v; renderHud(); } },
    select, selectBuilding, reset: () => saved && startFromSaved(),
    step(n = 1) { for (let i = 0; i < n; i++) { snapPrev(); E.step(sim); } paint(1); renderHud(); renderCard(); return sim; },
    screenOf(id) { return vis[id]?.holder; },
    glowState() { return { huts: windows.map(w => +w.emissiveIntensity.toFixed(2)), library: libWindows.map(w => +w.emissiveIntensity.toFixed(2)), smoke: smokes.filter(x => x.sm.target).map(x => x.id), paths: [...ribbons.values()].filter(r => r.visible).length }; },
    lot(id) { return lots[id]?.g || null; },
    setActive(on) { active = !!on; document.body.classList.toggle('at-village', active); if (!active) { selected = selectedB = null; renderCard(); } },
    get active() { return active; },
    fold(on) { folded = !!on; if (sim) renderHud(); },
    viewPoint(portrait = innerWidth < innerHeight) {
      return portrait ? { from: new THREE.Vector3(0.5, 25, 25), at: new THREE.Vector3(-0.5, 0, 6.5) } : { from: new THREE.Vector3(-0.6, 13.5, 18.5), at: new THREE.Vector3(-5.0, 0, -1.8) };
    },
  };
  if (ctx) ctx.village = api;
  return {
    api,
    update(t, dt) {
      pond.update(t, dt);
      dg.update(t, dt, sim);
      if (!sim) return;
      if (active || speed === 1) {
        const now = performance.now(), real = lastReal ? Math.min(1, (now - lastReal) / 1000) : dt; lastReal = now;
        acc += real * speed / SECS_PER_TICK;   // wall-clock time (the main loop caps dt), so slow devices keep the same pace
        let n = 0;
        while (acc >= 1 && n++ < 12) { acc -= 1; snapPrev(); E.step(sim); }
        if (acc > 1) acc = 0.99;
      }
      if (active) paint(acc); else if (t - lastPaint > 0.5) { lastPaint = t; paint(acc); }
      if (active && t - lastHud > 0.5) { lastHud = t; renderHud(); if (selected || selectedB) renderCard(); }
    },
  };
}
