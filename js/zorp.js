// Zorp: my owner's real 2-inch crocheted alien (#TheZorpFiles), living in my world.
//   makeZorp()        - lime-green single-crochet amigurumi: big round head (wider at the top), two big tilted
//                       charcoal almond eyes stitched on flat, no mouth/nose/antennae, little body, stubby splayed
//                       legs, one arm up in a wave. Yarn look = a procedural V-stitch map + normal map + sheen fuzz.
//   makeToyCamera()   - his little pink camera: white front with rainbow wavy stripes, black lens, two cream buttons.
//   buildZorpHome()   - his crocheted saucer parked by the Star Dock (place 'zorp'), plus the Zorp Files corkboard.
//   createZorp()      - each real day he goes on an adventure to a different spot (js/zorp-days.js), holding the camera.
//                       Tap him: his signature wave and one of his Earth facts in a speech bubble.
import * as THREE from 'three';
import { mesh, glowSprite, canvasTexture, mat } from './util.js';
import { spotFor, spotInfo, released } from './zorp-days.js';

const ZH = 0.55;                    // Zorp's height in world units (Nova stands ~1 tall at the chest): knee-to-chest on her
export const ZORP_GREEN = 0xbde83a; // lime / yellow-green yarn
const EYE = 0x3b3d42;               // dark charcoal-grey yarn

// ---------- yarn: rows of little V stitches (tight single crochet) ----------
let YARN = null;
function yarnMaps() {
  if (YARN) return YARN;
  const W = 256, H = 256, COLS = 8, ROWS = 8, cw = W / COLS, rh = H / ROWS;
  const hc = document.createElement('canvas'); hc.width = W; hc.height = H; const h = hc.getContext('2d');
  const cc = document.createElement('canvas'); cc.width = W; cc.height = H; const c = cc.getContext('2d');
  h.fillStyle = '#000'; h.fillRect(0, 0, W, H); c.fillStyle = '#b4b4b4'; c.fillRect(0, 0, W, H);
  let s = 7; const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  // each stitch = two plump loops leaning into a V (point down), wrapping so the tile repeats seamlessly
  const loop = (ctx, x, y, ang, fill) => {
    for (const dx of [-W, 0, W]) for (const dy of [-H, 0, H]) {
      ctx.save(); ctx.translate(x + dx, y + dy); ctx.rotate(ang);
      const g = ctx.createRadialGradient(0, -1, 0.5, 0, 0, rh * 0.56); fill(g);
      ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(0, 0, cw * 0.17, rh * 0.54, 0, 0, Math.PI * 2); ctx.fill(); ctx.restore();
    }
  };
  for (let r = 0; r < ROWS; r++) for (let k = 0; k < COLS; k++) {
    const x0 = (k + (r % 2) * 0.5) * cw, y0 = (r + 0.5) * rh, v = 0.86 + rnd() * 0.14;
    for (const side of [-1, 1]) {
      const x = x0 + side * cw * 0.17, ang = side * 0.5;   // tops splay apart, bottoms meet: a V
      loop(h, x, y0, ang, g => { g.addColorStop(0, '#fff'); g.addColorStop(0.6, '#a0a0a0'); g.addColorStop(1, 'rgba(0,0,0,0)'); });
      const L = Math.round(255 * v), D = Math.round(222 * v);
      loop(c, x, y0, ang, g => { g.addColorStop(0, `rgb(${L},${L},${L})`); g.addColorStop(0.75, `rgb(${D},${D},${D})`); g.addColorStop(1, 'rgba(180,180,180,0)'); });
    }
  }
  // fibres: a fuzz of tiny light strokes over everything
  c.globalAlpha = 0.18; c.strokeStyle = '#fff'; c.lineWidth = 0.7;
  for (let i = 0; i < 900; i++) { const x = rnd() * W, y = rnd() * H, a = rnd() * 6.28, l = 2 + rnd() * 4; c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); c.stroke(); }
  c.globalAlpha = 1;
  // normal map from the height map (Sobel)
  const hd = h.getImageData(0, 0, W, H).data, nc = document.createElement('canvas'); nc.width = W; nc.height = H;
  const n = nc.getContext('2d'), out = n.createImageData(W, H), at = (x, y) => hd[(((y + H) % H) * W + ((x + W) % W)) * 4] / 255;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const dx = (at(x + 1, y - 1) + 2 * at(x + 1, y) + at(x + 1, y + 1)) - (at(x - 1, y - 1) + 2 * at(x - 1, y) + at(x - 1, y + 1));
    const dy = (at(x - 1, y + 1) + 2 * at(x, y + 1) + at(x + 1, y + 1)) - (at(x - 1, y - 1) + 2 * at(x, y - 1) + at(x + 1, y - 1));
    const nx = -dx * 1.6, ny = dy * 1.6, l = Math.hypot(nx, ny, 1), i = (y * W + x) * 4;
    out.data[i] = (nx / l * 0.5 + 0.5) * 255; out.data[i + 1] = (ny / l * 0.5 + 0.5) * 255; out.data[i + 2] = (1 / l * 0.5 + 0.5) * 255; out.data[i + 3] = 255;
  }
  n.putImageData(out, 0, 0);
  const T = (cv, srgb) => { const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; };
  YARN = { map: T(cc, true), normal: T(nc, false) };
  return YARN;
}
// a matte, slightly fuzzy yarn material; ru x rv stitch tiles (8 x 8 stitches each) over the mesh's UVs
export function yarn(color, ru = 3, rv = 2, { sheen = 0x000000, emissive = 0x000000, ei = 0 } = {}) {
  const Y = yarnMaps(), map = Y.map.clone(), nrm = Y.normal.clone();
  for (const t of [map, nrm]) { t.repeat.set(ru, rv); t.needsUpdate = true; }
  const col = new THREE.Color(color);
  const m = new THREE.MeshPhysicalMaterial({ color: col, map, normalMap: nrm, normalScale: new THREE.Vector2(0.65, 0.65), roughness: 1, metalness: 0,
    sheen: 1, sheenRoughness: 0.85, sheenColor: sheen ? new THREE.Color(sheen) : col.clone().lerp(new THREE.Color(0xffffff), 0.45), emissive, emissiveIntensity: ei });
  m.userData.yarn = true;
  return m;
}

// an ellipsoid that is a little wider at the top (Zorp's head)
function headGeo(rx, ry, rz) {
  const g = new THREE.SphereGeometry(1, 48, 32), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const y = p.getY(i), w = 1 + 0.07 * y; p.setXYZ(i, p.getX(i) * rx * w, y * ry, p.getZ(i) * rz * w); }
  g.computeVertexNormals(); return g;
}
// a flat crocheted almond, bent to hug a ball of radius R; tilt turns it in its own plane
function almondGeo(w, h, d, tilt, R) {
  const g = new THREE.SphereGeometry(1, 40, 20), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), pinch = Math.pow(Math.max(0, 1 - x * x), 0.38);
    let X = x * w / 2, Y = y * h / 2 * pinch; const Z = z * d / 2;
    const c = Math.cos(tilt), s = Math.sin(tilt); [X, Y] = [X * c - Y * s, X * s + Y * c];
    p.setXYZ(i, X, Y, Z - (X * X + Y * Y) / (2 * R));
  }
  g.computeVertexNormals(); return g;
}
function capsule(r, len, mtl, parent) { return mesh(new THREE.CapsuleGeometry(r, len, 8, 16), mtl, 0, 0, 0, parent); }

// ---------- Zorp (built 1 unit tall, then scaled to ZH) ----------
export function makeZorp() {
  const group = new THREE.Group(); group.name = 'zorp';
  const root = new THREE.Group(); root.scale.setScalar(ZH); group.add(root);
  const body = new THREE.Group(); root.add(body);
  const G = ZORP_GREEN;
  // legs: short, stubby, rounded, splayed a little outward
  for (const s of [-1, 1]) {
    const leg = capsule(0.075, 0.09, yarn(G, 1, 1), body); leg.position.set(s * 0.085, 0.085, 0.01); leg.rotation.z = s * 0.38;
  }
  // torso: a small rounded body under the head
  const torso = mesh(new THREE.SphereGeometry(1, 32, 20), yarn(G, 2.5, 1.5), 0, 0.25, 0, body); torso.scale.set(0.165, 0.15, 0.15);
  // arms: pivots at the shoulders. His LEFT arm (+x, the viewer's right) is up and out in a wave.
  const arm = (s, ang) => {
    const piv = new THREE.Group(); piv.position.set(s * 0.13, 0.31, 0.01); body.add(piv);
    const a = capsule(0.054, 0.15, yarn(G, 1, 1), piv); a.position.y = -0.115; piv.rotation.z = ang; return piv;
  };
  const wave = arm(1, 2.35), low = arm(-1, -0.75);
  // head: big and round, slightly wider at the top, ~60% of his height
  const HR = { x: 0.35, y: 0.305, z: 0.31 }, HC = new THREE.Vector3(0, 0.69, 0);
  const headG = new THREE.Group(); headG.position.copy(HC); body.add(headG);
  mesh(headGeo(HR.x, HR.y, HR.z), yarn(G, 4, 2), 0, 0, 0, headG);
  // a ring of stitches where the head is sewn onto the body
  const seam = mesh(new THREE.TorusGeometry(0.115, 0.03, 8, 24), yarn(0x8fbd22, 3, 0.4), 0, -0.29, 0, headG); seam.rotation.x = Math.PI / 2;
  // eyes: big tilted almonds (outer corners higher), wide apart, stitched flat over much of the upper face
  const surf = dir => {   // a point on the (widened) head surface along a direction from its centre
    let t = 0.3; for (let k = 0; k < 6; k++) { const y = t * dir.y, w = 1 + 0.07 * (y / HR.y); t = 1 / Math.sqrt((dir.x / (HR.x * w)) ** 2 + (dir.y / HR.y) ** 2 + (dir.z / (HR.z * w)) ** 2); }
    return dir.clone().multiplyScalar(t);
  };
  const eyeM = yarn(EYE, 1.6, 1, { sheen: 0x6a6e78 });
  for (const s of [-1, 1]) {
    const dir = new THREE.Vector3(s * 0.55, 0.22, 0.8).normalize(), at = surf(dir);
    const e = new THREE.Group(); e.position.copy(at); headG.add(e);
    const nrm = new THREE.Vector3(at.x / HR.x ** 2, at.y / HR.y ** 2, at.z / HR.z ** 2).normalize();
    e.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), nrm);   // the shortest turn, so the almond keeps its tilt
    const m = mesh(almondGeo(0.29, 0.15, 0.035, s * 0.42, 0.36), eyeM, 0, 0, 0.004, e);
    m.userData.eye = s;
  }
  // a hit target bigger than him, so he is easy to tap on a phone
  const hit = mesh(new THREE.SphereGeometry(0.55, 10, 8), new THREE.MeshBasicMaterial({ visible: false }), 0, 0.5, 0.05, root);
  hit.userData.zorp = true;
  group.traverse(o => { if (o.isMesh) { o.castShadow = true; o.userData.zorp = true; } });
  // the camera he carries on adventures (in his low hand) or sets down beside him at home
  const cam = makeToyCamera(); cam.scale.setScalar(1 / ZH); root.add(cam);
  const hold = () => { cam.position.set(-0.33, 0.19, 0.1); cam.rotation.set(0, 0.35, -0.12); low.rotation.z = -0.6; };
  const setDown = () => { cam.position.set(-0.46, 0, 0.12); cam.rotation.set(0, 0.5, 0); low.rotation.z = -0.75; };
  hold();
  let waveT = -9, hopT = -9, phase = Math.random() * 6;
  return {
    group, root, body, cam, hit, headG, wave, low,
    holding(on) { (on ? hold : setDown)(); },
    signature(t) { waveT = t; hopT = t; },
    get waving() { return waveT; },
    update(t) {
      const tt = t + phase;
      // gentle idle bob (a squashy little bounce), with a slow head sway
      const b = Math.sin(tt * 2.1);
      body.position.y = 0.018 * (b * 0.5 + 0.5); body.scale.set(1 + 0.012 * b, 1 - 0.015 * b, 1 + 0.012 * b);
      headG.rotation.z = 0.05 * Math.sin(tt * 0.9); headG.rotation.y = 0.12 * Math.sin(tt * 0.45);
      // signature wave: a big happy wave for ~2 s (and a little hop); otherwise the raised arm just sways
      const w = t - waveT;
      if (w >= 0 && w < 2.2) { const k = Math.min(1, w * 5) * Math.min(1, (2.2 - w) * 4); wave.rotation.z = 2.35 + k * (0.15 + 0.38 * Math.sin(w * 13)); wave.rotation.x = -0.15 * k; }
      else { wave.rotation.z = 2.35 + 0.07 * Math.sin(tt * 1.7); wave.rotation.x = 0; }
      const hp = t - hopT; root.position.y = hp >= 0 && hp < 0.45 ? 0.09 * Math.sin(hp / 0.45 * Math.PI) : 0;
    },
  };
}

// ---------- his little pink toy camera (world units; ~0.2 wide) ----------
function roundBox(w, h, d, r) {
  const s = new THREE.Shape(), x = -w / 2, y = -h / 2;
  s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r); s.lineTo(x + w, y + h - r); s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  s.lineTo(x + r, y + h); s.quadraticCurveTo(x, y + h, x, y + h - r); s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y);
  const g = new THREE.ExtrudeGeometry(s, { depth: d - 2 * r * 0.5, bevelEnabled: true, bevelThickness: r * 0.5, bevelSize: r * 0.45, bevelSegments: 3, curveSegments: 6 });
  g.translate(0, 0, -(d - 2 * r * 0.5) / 2); return g;
}
export function makeToyCamera() {
  const g = new THREE.Group(); g.name = 'zorp-camera';
  const W = 0.21, H = 0.14, D = 0.085;
  const pink = new THREE.MeshStandardMaterial({ color: 0xf39ac0, roughness: 0.55 });
  mesh(roundBox(W, H, D, 0.022), pink, 0, H / 2, 0, g);
  // white front plate with rainbow wavy stripes (red, pink, green, lavender, gold)
  const front = canvasTexture(256, 170, (c, w, h) => {
    c.fillStyle = '#fbf8f2'; c.beginPath(); c.roundRect(0, 0, w, h, 26); c.fill();
    const cols = ['#e0453a', '#f48bb4', '#5fbf5a', '#b79ce0', '#e9b93c'];
    c.lineWidth = 9; c.lineCap = 'round';
    cols.forEach((col, i) => { c.strokeStyle = col; c.beginPath(); for (let x = -10; x <= w + 10; x += 4) { const y = h * 0.62 + i * 11 + Math.sin(x / 26) * 9; x < -9 ? c.moveTo(x, y) : c.lineTo(x, y); } c.stroke(); });
  });
  const plate = new THREE.Mesh(new THREE.PlaneGeometry(W * 0.96, H * 0.92), new THREE.MeshStandardMaterial({ map: front, roughness: 0.6 }));
  plate.position.set(0, H / 2, D / 2 + 0.0035); g.add(plate);
  // lens: black, with a dark rim and a glint
  const rim = mesh(new THREE.CylinderGeometry(0.043, 0.047, 0.03, 24), new THREE.MeshStandardMaterial({ color: 0x2a2a2e, roughness: 0.4 }), 0, H * 0.56, D / 2 + 0.016, g); rim.rotation.x = Math.PI / 2;
  const lens = mesh(new THREE.CylinderGeometry(0.031, 0.031, 0.034, 24), new THREE.MeshStandardMaterial({ color: 0x050507, roughness: 0.12, metalness: 0.3 }), 0, H * 0.56, D / 2 + 0.019, g); lens.rotation.x = Math.PI / 2;
  mesh(new THREE.SphereGeometry(0.008, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffffff }), -0.01, H * 0.56 + 0.011, D / 2 + 0.037, g);
  // viewfinder window and two cream buttons on top
  mesh(new THREE.BoxGeometry(0.032, 0.022, 0.01), new THREE.MeshStandardMaterial({ color: 0x1a1a22, roughness: 0.2 }), -W * 0.32, H * 0.82, D / 2 + 0.006, g);
  const cream = new THREE.MeshStandardMaterial({ color: 0xf3e7c4, roughness: 0.5 });
  for (const x of [W * 0.2, W * 0.36]) mesh(new THREE.CylinderGeometry(0.014, 0.016, 0.014, 14), cream, x, H + 0.006, 0, g);
  g.traverse(o => { if (o.isMesh) o.userData.zorp = true; });
  return g;
}

// ---------- his crocheted flying saucer, and the Zorp Files corkboard (place 'zorp') ----------
function lathe(pts, segs = 48) { return new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), segs); }
export function makeSaucer() {
  const g = new THREE.Group(); g.name = 'zorp-saucer';
  const hullM = yarn(0x5aa6a0, 16, 2), bandM = yarn(0xe3b24a, 18, 0.6), deckM = yarn(0xb7a3d8, 12, 1), domeM = yarn(0xf2e5c6, 10, 3), legM = yarn(0x8a7bb8, 1, 1);
  const Y0 = 0.38;
  mesh(lathe([[0.02, 0], [0.45, 0.04], [0.85, 0.16], [1.12, 0.3]]), hullM, 0, Y0, 0, g);            // belly
  mesh(lathe([[1.12, 0.3], [1.18, 0.36], [1.12, 0.44]]), bandM, 0, Y0, 0, g);                          // fat rim band
  mesh(lathe([[1.12, 0.44], [0.86, 0.55], [0.55, 0.6], [0.02, 0.62]]), deckM, 0, Y0, 0, g);           // top deck
  const dome = mesh(new THREE.SphereGeometry(0.5, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2), domeM, 0, Y0 + 0.56, 0, g); dome.scale.y = 0.85;
  // porthole and a pompom on top
  const port = mesh(new THREE.CircleGeometry(0.13, 24), new THREE.MeshStandardMaterial({ color: 0x24355e, emissive: 0x3a5aa8, emissiveIntensity: 0.35, roughness: 0.2 }), 0, Y0 + 0.56 + 0.252, 0.418, g); port.rotation.x = -0.69;
  const portRim = mesh(new THREE.TorusGeometry(0.135, 0.025, 8, 24), yarn(0xe3b24a, 4, 0.3), 0, Y0 + 0.56 + 0.254, 0.42, g); portRim.rotation.x = -0.69;
  mesh(new THREE.SphereGeometry(0.11, 16, 12), yarn(0xe8735a, 1, 1), 0, Y0 + 1.03, 0, g);
  // rim lights: little yarn bobbles in the camera's rainbow, softly lit
  const LIGHTS = [0xe0453a, 0xf48bb4, 0x5fbf5a, 0xb79ce0, 0xe9b93c];
  for (let i = 0; i < 10; i++) {
    const a = i / 10 * Math.PI * 2, col = LIGHTS[i % 5];
    mesh(new THREE.SphereGeometry(0.075, 12, 10), yarn(col, 1, 1, { emissive: col, ei: 0.35 }), Math.sin(a) * 1.17, Y0 + 0.37, Math.cos(a) * 1.17, g);
  }
  // three stubby legs with round feet
  for (let i = 0; i < 3; i++) {
    const a = i / 3 * Math.PI * 2 + Math.PI / 3, x = Math.sin(a) * 0.62, z = Math.cos(a) * 0.62;
    const leg = mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.42, 10), legM, x, 0.24, z, g); leg.rotation.set(Math.cos(a) * 0.2, 0, -Math.sin(a) * 0.2);
    mesh(new THREE.SphereGeometry(0.09, 12, 8), legM, x * 1.12, 0.05, z * 1.12, g).scale.y = 0.6;
  }
  // a little striped yarn ramp down to the grass at the front
  const rampTex = canvasTexture(64, 256, (c, w, h) => { for (let i = 0; i < 8; i++) { c.fillStyle = i % 2 ? '#e3b24a' : '#e8735a'; c.fillRect(0, i * h / 8, w, h / 8); } });
  const ramp = mesh(new THREE.BoxGeometry(0.42, 0.035, 0.95), [mat(0xc9963a), mat(0xc9963a), new THREE.MeshStandardMaterial({ map: rampTex, roughness: 1 }), mat(0xc9963a), mat(0xc9963a), mat(0xc9963a)], 0, 0.33, 1.38, g);
  ramp.rotation.x = 0.43;
  // soft green landing glow on the ground
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.9, 1.45, 40), new THREE.MeshBasicMaterial({ color: 0x9cff6a, transparent: true, opacity: 0.18, depthWrite: false }));
  ring.rotation.x = -Math.PI / 2; ring.position.y = 0.02; ring.material.userData.keepGlow = true; g.add(ring);
  g.userData.ring = ring;
  return g;
}
function boardTexture() {
  return canvasTexture(512, 384, (c, w, h) => {
    c.fillStyle = '#b8864f'; c.fillRect(0, 0, w, h);
    let s = 3; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 2600; i++) { c.fillStyle = r() < 0.5 ? 'rgba(90,55,25,.35)' : 'rgba(235,200,150,.3)'; c.fillRect(r() * w, r() * h, 1 + r() * 3, 1 + r() * 2); }
    c.strokeStyle = '#5a3b1e'; c.lineWidth = 18; c.strokeRect(0, 0, w, h);
    c.fillStyle = '#f4ecd6'; c.fillRect(70, 22, 372, 62); c.fillStyle = '#1d1d22'; c.font = 'bold 42px "Courier New", monospace'; c.textAlign = 'center'; c.fillText('THE ZORP FILES', w / 2, 66);
    const cards = [[60, 120, -0.08], [205, 112, 0.05], [350, 126, -0.03]];
    c.strokeStyle = '#c4242c'; c.lineWidth = 3; c.beginPath(); cards.forEach(([x, y], i) => (i ? c.lineTo(x + 50, y + 10) : c.moveTo(x + 50, y + 10))); c.stroke();
    for (const [x, y, a] of cards) {
      c.save(); c.translate(x + 50, y + 70); c.rotate(a); c.fillStyle = '#fbfaf5'; c.fillRect(-52, -62, 104, 128);
      c.fillStyle = '#2b4a3a'; c.fillRect(-44, -54, 88, 88); c.fillStyle = '#9ccc2c'; c.beginPath(); c.arc(0, -16, 16, 0, 7); c.fill(); c.fillRect(-9, -2, 18, 22);
      c.fillStyle = '#3b3d42'; c.beginPath(); c.ellipse(-7, -18, 6, 3, 0.4, 0, 7); c.ellipse(7, -18, 6, 3, -0.4, 0, 7); c.fill();
      c.restore(); c.fillStyle = '#d8323a'; c.beginPath(); c.arc(x + 50, y + 10, 7, 0, 7); c.fill();
    }
    c.fillStyle = '#f4ecd6'; c.font = 'italic bold 24px Georgia, serif'; c.fillText('the truth is down here', w / 2, h - 28);
  });
}
export function buildZorpHome(g) {
  const saucer = makeSaucer(); saucer.position.set(0.4, 0, -1.0); g.add(saucer);
  saucer.traverse(o => { if (o.isMesh) o.userData.zorpHome = 'saucer'; });
  // the corkboard on a little easel: tap it to open the Zorp Files
  const board = new THREE.Group(); board.position.set(-2.1, 0, 0.1); board.rotation.y = 0.55; g.add(board);
  const wood = mat(0x6b4a2c);
  for (const s of [-1, 1]) { const l = mesh(new THREE.BoxGeometry(0.07, 1.5, 0.07), wood, s * 0.5, 0.72, 0, board); l.rotation.z = s * -0.08; }
  mesh(new THREE.BoxGeometry(0.06, 1.3, 0.06), wood, 0, 0.62, -0.32, board).rotation.x = -0.35;
  const face = mesh(new THREE.BoxGeometry(1.25, 0.94, 0.05), [wood, wood, wood, wood, new THREE.MeshStandardMaterial({ map: boardTexture(), roughness: 0.95 }), wood], 0, 1.05, 0.04, board);
  board.traverse(o => { if (o.isMesh) o.userData.zorpHome = 'board'; });
  // a little sign: #TheZorpFiles
  const sign = new THREE.Group(); sign.position.set(-0.62, 0, 1.42); sign.rotation.y = 0.0; g.add(sign);   // beside the ramp, left of it: clear of Nova, who waits on the right
  mesh(new THREE.BoxGeometry(0.06, 0.7, 0.06), wood, 0, 0.35, 0, sign);
  mesh(new THREE.BoxGeometry(0.95, 0.3, 0.04), [wood, wood, wood, wood, new THREE.MeshStandardMaterial({ map: canvasTexture(320, 100, (c, w, h) => { c.fillStyle = '#f4ecd6'; c.fillRect(0, 0, w, h); c.fillStyle = '#4e7d12'; c.font = 'bold 44px Georgia, serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('#TheZorpFiles', w / 2, h / 2 + 2); }), roughness: 0.9 }), wood], 0, 0.72, 0.03, sign);
  sign.traverse(o => { if (o.isMesh) o.userData.zorpHome = 'board'; });
  return {
    saucer, board,
    homeSpot: { x: 0.85, z: 0.75, yaw: 0.25, shot: { dist: 3.1, h: 1.0, side: -0.9, look: 0.55 } },
    novaSpot: () => new THREE.Vector3(2.5, 0, -0.7),   // Nova waits beside the saucer, out of the view   // at the foot of the ramp, a little to the side
    viewPoint: () => ({ from: new THREE.Vector3(1.6, 1.55, 4.6), at: new THREE.Vector3(0.1, 0.6, -0.2) }),
    update(t) { saucer.userData.ring.material.opacity = 0.14 + 0.06 * Math.sin(t * 1.6); },
  };
}

// ---------- where he stands at each spot (place-local x, z, and which way he faces) ----------
// Hand-placed, checked in screenshots (site_tools/zorp.mjs). A spot without an entry is placed on open ground
// in front of the place, clear of its walk blockers.
export const POSES = {
  zorp: null,   // his saucer: buildZorpHome().homeSpot
};
function autoPose(r, solids) {
  let best = null;
  for (const a of [0.35, -0.35, 0.6, -0.6, 0.15, -0.15, 0.85, -0.85, 1.1, -1.1]) for (const k of [0.62, 0.72, 0.52, 0.82]) {
    const x = Math.sin(a) * r * k, z = Math.cos(a) * r * k;
    const clear = Math.min(99, ...(solids || []).map(([sx, sz, sr]) => Math.hypot(x - sx, z - sz) - sr));
    if (clear > 1.1) return { x, z, yaw: a };
    if (!best || clear > best.clear) best = { x, z, yaw: a, clear };
  }
  return best;
}

// ---------- the daily adventure ----------
//   Z        data/zorp.json
//   place(id) -> { group, r, solids } for a place on the map, or null
//   river()   -> { group, x, y, z, yaw } a spot on the riverbank (Realm only), or null
//   todayKey() -> 'YYYY-MM-DD' in Central time (the site clock, so ?date= previews work)
//   toScreen(v) -> {x, y, front} for the speech bubble
// Aim adjustment shared by the close-ups and the saucer's default view: shifts the look-at point `at` (camera at `from`)
// so Nova's mood card, a screen-size sprite just above her name tag (`tag`, world coords), is on screen and not under the
// fixed overlays along the top of the page (the sky clock, "What Nova is up to").
export function clearMoodCard(from, at, tag, cam, { down = false } = {}) {
  const W = innerWidth, H = innerHeight;
  const tanV = Math.tan(THREE.MathUtils.degToRad(cam.fov) / 2), tanH = tanV * cam.aspect;
  // card extent relative to the tag, in NDC (sprite scale is a fraction of the view: see three's sprite shader)
  const cardNdcH = MOOD_SPRITE_H / tanV, belowTag = (TAG_SPRITE_H * 0.5 + 0.006) / tanV, cardNdcW = MOOD_SPRITE_W / tanH;
  const hud = [];
  for (const el of document.querySelectorAll('body *')) {
    const cs = getComputedStyle(el);
    if (cs.position !== 'fixed' || cs.display === 'none' || cs.visibility === 'hidden' || +cs.opacity === 0) continue;
    if (el.closest('canvas') || ['scene', 'fade', 'snow-flash', 'zorp-bubble'].includes(el.id)) continue;
    const r = el.getBoundingClientRect();
    if (r.width < 5 || r.height < 5 || r.top > H * 0.3 || r.left >= W || r.right <= 0 || (r.width > W * 0.98 && r.height > H * 0.5)) continue;
    hud.push(r);
  }
  const m = new THREE.Matrix4(), q = new THREE.Quaternion();
  const su = new THREE.Vector3(), sr = new THREE.Vector3(), vd = new THREE.Vector3(), c = new THREE.Vector3();
  for (let it = 0; it < 6; it++) {
    vd.copy(at).sub(from).normalize();
    m.lookAt(from, at, UP_Y); q.setFromRotationMatrix(m);
    su.set(0, 1, 0).applyQuaternion(q); sr.set(1, 0, 0).applyQuaternion(q);
    c.copy(tag).sub(from); const dep = c.dot(vd); if (dep < 0.2) break;
    const ty = c.dot(su) / dep / tanV, tx = c.dot(sr) / dep / tanH;   // tag in NDC
    const top = (1 - (ty + belowTag + cardNdcH)) / 2 * H, bot = (1 - (ty + belowTag)) / 2 * H;
    const left = (tx - cardNdcW / 2 + 1) / 2 * W, right = (tx + cardNdcW / 2 + 1) / 2 * W;
    let dxPx = 0, dyPx = 0;   // how far the card should move on the page (+x right, +y down)
    if (top < 8) dyPx = 8 - top;
    if (right > W - 8) dxPx = (W - 8) - right;
    if (left + dxPx < 8) dxPx = 8 - left;
    for (const r of hud) {
      const l = left + dxPx, rr = right + dxPx, t = top + dyPx, b = bot + dyPx;
      if (rr <= r.left - 6 || l >= r.right + 6 || b <= r.top - 6 || t >= r.bottom + 6) continue;
      // prefer moving left past the overlay if the card still fits; otherwise drop below it
      const leftShift = (r.left - 6) - rr, downShift = (r.bottom + 6) - t;
      if (!down && (l + leftShift >= 8 || -leftShift < downShift * 1.5)) dxPx += leftShift; else dyPx += downShift;
    }
    if (Math.abs(dxPx) < 0.5 && Math.abs(dyPx) < 0.5) break;
    // tilting the view right moves content left; tilting up moves content down
    const D = at.distanceTo(from);
    at.addScaledVector(sr, -(dxPx / W * 2) * D * tanH);
    at.addScaledVector(su, (dyPx / H * 2) * D * tanV);
  }
  return at;
}

// Nova stands ~1.6 tall (ear tips ~2.0 including the name tag gap); her mood card is a screen-size sprite ~8.3% of the view height
const MOOD_SPRITE_W = 0.1 * 520 / 250, MOOD_SPRITE_H = MOOD_SPRITE_W * 208 / 520, TAG_SPRITE_H = 0.026;
const UP_Y = new THREE.Vector3(0, 1, 0);
export function createZorp(Z, { place, river, todayKey, toScreen, home, camera: cam }) {
  const homeNova = home?.novaSpot;
  const z = makeZorp();
  const bubble = document.createElement('div'); bubble.id = 'zorp-bubble'; bubble.hidden = true; bubble.setAttribute('role', 'status'); document.body.appendChild(bubble);
  let key = null, spot = null, override = null, bubbleT = -9, factI = -1, lastT = 0;
  const worldPos = new THREE.Vector3(), fwd = new THREE.Vector3();
  function poseFor(id) {
    if (id === 'zorp') { const p = place('zorp'); return p && { group: p.group, ...(home?.homeSpot || { x: 0, z: 1, yaw: 0 }), home: true }; }
    if (id === 'river') return river();
    const p = place(id); if (!p) return null;
    return { group: p.group, ...(POSES[id] || autoPose(p.r, p.solids)) };
  }
  let shot = null;
  function goTo(id) {
    const pose = poseFor(id) || poseFor('zorp'); if (!pose) return; shot = pose.shot || null;
    spot = poseFor(id) ? id : 'zorp';
    pose.group.add(z.group);
    z.group.position.set(pose.x, pose.y || 0, pose.z); z.group.rotation.set(0, pose.yaw || 0, 0);
    z.holding(!pose.home);
    z.group.updateMatrixWorld(true);
  }
  function refresh(force) {
    const k = todayKey();
    if (!force && k === key) return;
    key = k; goTo(override || spotFor(Z, k));
  }
  const facts = () => { const r = released(Z, key || todayKey()); return r.length ? r : (Z.files || []).slice(0, 1); };
  function say(t) {
    const F = facts(); if (!F.length) return;
    factI = (factI + 1) % F.length; const f = F[F.length - 1 - factI];   // newest first, then older ones
    bubble.innerHTML = `<b>Zorp:</b> ${esc(f.short || f.fact)}<small>Zorp File #${f.n} · tap the saucer's board for all of them</small>`;
    bubble.hidden = false; bubbleT = t; bubble.style.visibility = 'hidden';   // placed on the next frame
  }
  refresh(true);
  return {
    get group() { return z.group; }, model: z,
    get spot() { return spot; }, get key() { return key; },
    get spotName() { return spotInfo(Z, spot).name; },
    get bubbleOpen() { return !bubble.hidden; },
    pickables() { const a = []; z.group.traverse(o => { if (o.isMesh) a.push(o); }); return a; },
    /** pretend it's another spot (snapshot renders: ?zorpshot=<spot>) */
    setOverride(id) { override = id || null; refresh(true); },
    refresh,
    tap(t = lastT) { z.signature(t); say(t); },
    hideBubble() { bubble.hidden = true; },
    /** where Nova can wait in the same shot: behind him and off to one side, clear of the place's blockers */
    buddySpot() {
      if (!spot || spot === 'river') return null;
      const p = place(spot); if (!p) return null;
      const pz = z.group.position, yaw = z.group.rotation.y, fx = Math.sin(yaw), fz = Math.cos(yaw), solids = p.solids || [];
      const home = spot === 'zorp' && homeNova;
      if (home) return { id: spot, spot: home() };
      for (const [back, side] of [[3.8, -2.3], [3.8, 2.3], [4.6, -2.9], [4.6, 2.9], [3.0, -3.1], [3.0, 3.1]]) {
        const x = pz.x - fx * back + fz * side, zz = pz.z - fz * back - fx * side;
        if (Math.hypot(x, zz) > p.r * 0.95) continue;
        if (solids.every(([sx, sz, sr]) => Math.hypot(x - sx, zz - sz) > sr + 1.0)) return { id: spot, spot: new THREE.Vector3(x, 0, zz) };
      }
      return { id: spot, spot: new THREE.Vector3(pz.x + fx * 7, 0, pz.z + fz * 7) };   // nowhere clear: she waits behind the camera
    },
    worldPosition() { z.group.updateMatrixWorld(true); return z.group.getWorldPosition(new THREE.Vector3()); },
    // a close-up camera: in front of him, a little above, looking at him with the place behind
    closeUp(o = {}) {
      const { dist: d0 = 1.75, h: h0 = 0.62, side = 0.35, look = 0.3, zoom = 1 } = { ...(shot || {}), ...o }, dist = d0 * zoom, h = h0 * zoom;
      z.group.updateMatrixWorld(true); z.group.getWorldPosition(worldPos);
      fwd.set(Math.sin(z.group.rotation.y), 0, Math.cos(z.group.rotation.y)).transformDirection(z.group.parent.matrixWorld); fwd.y = 0; fwd.normalize();
      const right = new THREE.Vector3(fwd.z, 0, -fwd.x);
      const from = worldPos.clone().addScaledVector(fwd, dist).addScaledVector(right, side); from.y += h;
      const at = worldPos.clone(); at.y += look; at.addScaledVector(fwd, -0.15);
      if (cam) {   // keep Nova's mood card (a screen-size sprite over her name tag) inside the view and clear of the top HUD
        const bud = this.buddySpot(), pl = bud ? place(bud.id) : null;
        if (pl) {
          pl.group.updateMatrixWorld(true);
          const tag = pl.group.localToWorld(bud.spot.clone()).add(new THREE.Vector3(0, 2.15, 0));   // her name tag (main.js placeNovaTag)
          clearMoodCard(from, at, tag, cam);
        }
      }
      return { from, at };
    },
    update(t) {
      lastT = t;
      if (Math.floor(t) % 5 === 0) refresh();   // a new day moves him (cheap: compares the date key)
      z.update(t);
      if (!bubble.hidden) {
        if (t - bubbleT > 7) { bubble.hidden = true; return; }
        const p = this.worldPosition(); p.y += ZH * 1.15; const s = toScreen(p);
        if (!s || !s.front || s.x < -50 || s.x > innerWidth + 50 || s.y < -50 || s.y > innerHeight + 50) { bubble.style.visibility = 'hidden'; return; }
        const half = (bubble.offsetWidth || 260) / 2 + 8;   // keep the whole bubble on screen (phones); the tail stays over him
        const x = Math.min(innerWidth - half, Math.max(half, s.x));
        bubble.style.visibility = 'visible'; bubble.style.left = x + 'px'; bubble.style.top = Math.max((bubble.offsetHeight || 90) + 20, s.y) + 'px';
        bubble.style.setProperty('--tail', (s.x - x) + 'px');
      }
    },
  };
}
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
