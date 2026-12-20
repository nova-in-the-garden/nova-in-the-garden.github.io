// The Surprise (2026-12-19): a giant wrapped present on its own snowy clearing, west of the Hearth.
// My owner said "You should build me a surprise", so a big midnight-blue box with a gold ribbon waits here.
// Tap it (userData.surprise) and it unwraps: the bow pops off, the ribbons slide away, the lid lifts and tips
// aside, and a snow globe rises out of the box in a burst of gold sparkles. Tapping the globe opens the
// close-up snow globe (js/surprise.js), where eleven gold stars are hidden.
import * as THREE from 'three';
import { mat, glow, mesh, glowSprite, glowTexture, textSprite, canvasTexture, rng } from './util.js';
import { trackSnowCap } from './seasons.js';

const NAVY = 0x161d45, GOLD = 0xe8c15a, RED = 0xb8262f;
const STORE = 'nova-surprise-opened';

function paperTexture() {
  return canvasTexture(512, 512, (c, w, h) => {
    c.fillStyle = '#161d45'; c.fillRect(0, 0, w, h);
    // faint gold dots and tiny four-point stars, like wrapping paper
    const R = rng(19);
    for (let i = 0; i < 90; i++) {
      const x = R() * w, y = R() * h, s = 2 + R() * 3;
      c.fillStyle = 'rgba(232,193,90,' + (0.25 + R() * 0.35).toFixed(2) + ')';
      c.beginPath(); c.arc(x, y, s, 0, 7); c.fill();
    }
    for (let i = 0; i < 26; i++) {
      const x = R() * w, y = R() * h, s = 7 + R() * 6;
      c.fillStyle = 'rgba(246,220,140,0.55)';
      c.beginPath();
      c.moveTo(x, y - s); c.lineTo(x + s * 0.28, y - s * 0.28); c.lineTo(x + s, y); c.lineTo(x + s * 0.28, y + s * 0.28);
      c.lineTo(x, y + s); c.lineTo(x - s * 0.28, y + s * 0.28); c.lineTo(x - s, y); c.lineTo(x - s * 0.28, y - s * 0.28);
      c.closePath(); c.fill();
    }
  });
}
function tagTexture() {
  return canvasTexture(320, 200, (c, w, h) => {
    c.fillStyle = '#f6ecd2'; c.beginPath(); c.roundRect(4, 4, w - 8, h - 8, 22); c.fill();
    c.strokeStyle = '#c99a2e'; c.lineWidth = 8; c.stroke();
    c.fillStyle = '#161d45'; c.beginPath(); c.arc(44, h / 2, 13, 0, 7); c.fill();
    c.fillStyle = '#7a1a22'; c.font = 'italic 700 58px Georgia, serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText('For you', w / 2 + 16, h / 2 - 22);
    c.fillStyle = '#3a2a08'; c.font = 'italic 34px Georgia, serif';
    c.fillText('from Nova', w / 2 + 16, h / 2 + 40);
  });
}

function bow(gold) {
  const g = new THREE.Group();
  for (const s of [-1, 1]) {
    const loop = mesh(new THREE.TorusGeometry(0.34, 0.1, 8, 18), gold, s * 0.36, 0.12, 0, g);
    loop.rotation.y = s * 0.55; loop.scale.set(1, 0.75, 1);
    const tail = mesh(new THREE.BoxGeometry(0.16, 0.62, 0.05), gold, s * 0.2, -0.28, 0.08, g);
    tail.rotation.z = s * 0.35;
  }
  mesh(new THREE.SphereGeometry(0.16, 10, 8), gold, 0, 0.1, 0.04, g);
  return g;
}

function fir(parent, x, z, s, snowy = true) {
  const g = new THREE.Group(); g.position.set(x, 0, z); g.scale.setScalar(s); parent.add(g);
  mesh(new THREE.CylinderGeometry(0.12, 0.16, 0.5, 6), mat(0x3a2618), 0, 0.25, 0, g);
  const green = mat(0x1d3f2c);
  [[1.0, 1.1, 0.7], [0.8, 0.95, 1.45], [0.55, 0.8, 2.1]].forEach(([r, h, y]) => {
    mesh(new THREE.ConeGeometry(r, h, 8), green, 0, y + h / 2 - 0.1, 0, g);
    if (snowy) { const cap = mesh(new THREE.ConeGeometry(r * 0.62, h * 0.5, 8), mat(0xeef2f6), 0, y + h - 0.1 - h * 0.22, 0, g); trackSnowCap(cap); }
  });
  return g;
}

export function buildSurprise(g) {
  const root = new THREE.Group(); g.add(root);
  const paper = new THREE.MeshStandardMaterial({ map: paperTexture(), roughness: 0.7, flatShading: false });
  const gold = mat(GOLD, { metalness: 0.55, roughness: 0.32, emissive: 0x3a2a08, emissiveIntensity: 0.3 });
  const goldGlow = glow(0xf2cd62, 0.9);

  // ---------- a snowy round clearing with a ring of little firs ----------
  const pad = mesh(new THREE.CylinderGeometry(4.6, 4.9, 0.16, 36), mat(0xdfe6f0), 0, 0.08, 0, root); pad.userData.pad = true;
  trackSnowCap(pad);
  const firs = [[-5.4, -3.2, 1.1], [-6.2, 0.6, 0.85], [-4.6, 3.6, 0.7], [5.3, -3.4, 1.0], [6.1, 0.2, 0.8], [4.9, 3.3, 0.72], [-1.8, -5.6, 1.25], [1.9, -5.8, 1.05]];
  firs.forEach(([x, z, s]) => fir(root, x, z, s));
  // string of lights between two posts behind the present
  const postM = mat(0x2a1e16);
  for (const x of [-4.2, 4.2]) { mesh(new THREE.CylinderGeometry(0.07, 0.09, 3.4, 6), postM, x, 1.7, -3.6, root); }
  const bulbs = [];
  const N = 15;
  for (let i = 0; i <= N; i++) {
    const u = i / N, x = -4.2 + 8.4 * u, y = 3.3 - Math.sin(u * Math.PI) * 0.7;
    if (i === 0 || i === N) continue;
    bulbs.push(mesh(new THREE.SphereGeometry(0.09, 7, 6), i % 2 ? glow(0xc62f37, 1.2) : goldGlow, x, y, -3.6, root));
  }
  {
    const pts = []; for (let i = 0; i <= 30; i++) { const u = i / 30; pts.push(new THREE.Vector3(-4.2 + 8.4 * u, 3.3 - Math.sin(u * Math.PI) * 0.7, -3.6)); }
    root.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: 0x1a1a22 })));
  }
  // lantern posts in front
  for (const x of [-3.6, 3.6]) {
    mesh(new THREE.CylinderGeometry(0.06, 0.08, 1.7, 6), mat(0x1b1b24), x, 0.85, 3.4, root);
    mesh(new THREE.BoxGeometry(0.3, 0.36, 0.3), glow(0xffd77a, 2), x, 1.85, 3.4, root);
    const s = glowSprite(1.9, 0xffd77a, 0.6); s.position.set(x, 1.85, 3.4); s.raycast = () => {}; root.add(s);
  }

  // ---------- the present ----------
  const W = 3.0, H = 2.3, D = 3.0;
  const gift = new THREE.Group(); root.add(gift);
  const box = new THREE.Group(); gift.add(box);
  mesh(new THREE.BoxGeometry(W, H, D), paper, 0, H / 2 + 0.16, 0, box);
  // inside of the box: dark lining, visible once the lid is off
  const lining = mat(0x0b0f26);
  const t = 0.08;
  mesh(new THREE.BoxGeometry(W - 0.1, t, D - 0.1), lining, 0, H + 0.16 - 0.25, 0, box);
  // ribbons on the box
  const ribV1 = mesh(new THREE.BoxGeometry(0.42, H + 0.02, D + 0.04), gold, 0, H / 2 + 0.16, 0, box);
  const ribV2 = mesh(new THREE.BoxGeometry(W + 0.04, H + 0.02, 0.42), gold, 0, H / 2 + 0.16, 0, box);
  // the lid
  const lid = new THREE.Group(); lid.position.set(0, H + 0.16, 0); gift.add(lid);
  const LH = 0.42;
  mesh(new THREE.BoxGeometry(W + 0.18, LH, D + 0.18), paper, 0, LH / 2, 0, lid);
  mesh(new THREE.BoxGeometry(0.44, LH + 0.03, D + 0.22), gold, 0, LH / 2, 0, lid);
  mesh(new THREE.BoxGeometry(W + 0.22, LH + 0.03, 0.44), gold, 0, LH / 2, 0, lid);
  const theBow = bow(gold); theBow.position.set(0, H + 0.16 + LH + 0.05, 0); gift.add(theBow);   // on the gift, not the lid, so it can fly off on its own
  // gift tag hanging off the bow, on the front
  const tag = new THREE.Group(); tag.position.set(0.95, LH - 0.05, D / 2 + 0.14); lid.add(tag);
  const tagMesh = mesh(new THREE.PlaneGeometry(0.95, 0.6), new THREE.MeshBasicMaterial({ map: tagTexture(), side: THREE.DoubleSide }), 0, -0.42, 0, tag);
  tagMesh.material.userData.keepGlow = true; tag.rotation.z = -0.18;
  const str = mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.5, 4), mat(0xc99a2e), -0.25, 0.05, 0, tag); str.rotation.z = 0.6;

  // ---------- the snow globe inside ----------
  const globe = new THREE.Group(); globe.position.set(0, 0.4, 0); gift.add(globe);
  const baseM = mat(0x3a2418, { roughness: 0.6 });
  mesh(new THREE.CylinderGeometry(1.05, 1.2, 0.5, 24), baseM, 0, 0.25, 0, globe);
  mesh(new THREE.CylinderGeometry(1.22, 1.22, 0.08, 24), gold, 0, 0.5, 0, globe);
  const GR = 1.15, GY = 0.54 + GR * 0.92;
  // inside the globe: snow mound, tiny tree, tiny cottage, figures
  const inside = new THREE.Group(); globe.add(inside);
  mesh(new THREE.CylinderGeometry(1.0, 1.05, 0.12, 24), mat(0xeef2f6), 0, 0.58, 0, inside);
  const miniTree = new THREE.Group(); miniTree.position.set(-0.35, 0.62, -0.1); inside.add(miniTree);
  [[0.36, 0.5, 0], [0.28, 0.42, 0.32], [0.18, 0.34, 0.6]].forEach(([r, h, y]) => mesh(new THREE.ConeGeometry(r, h, 8), mat(0x1d4a30), 0, y + h / 2, 0, miniTree));
  mesh(new THREE.OctahedronGeometry(0.08, 0), glow(0xf6dc8c, 1.8), 0, 1.0, 0, miniTree);
  for (let i = 0; i < 7; i++) { const a = i * 2.4, y = 0.12 + i * 0.1, r = 0.33 * (1 - y / 1.1); mesh(new THREE.SphereGeometry(0.035, 5, 4), glow(i % 2 ? 0xc62f37 : 0xf2cd62, 1.3), Math.cos(a) * r, y, Math.sin(a) * r, miniTree); }
  const miniHouse = new THREE.Group(); miniHouse.position.set(0.42, 0.62, -0.25); inside.add(miniHouse);
  mesh(new THREE.BoxGeometry(0.5, 0.36, 0.42), mat(0xc9a77a), 0, 0.18, 0, miniHouse);
  const roofG = new THREE.ConeGeometry(0.4, 0.32, 4); roofG.rotateY(Math.PI / 4);
  mesh(roofG, mat(0x1e2652), 0, 0.52, 0, miniHouse);
  mesh(new THREE.BoxGeometry(0.14, 0.14, 0.02), glow(0xffc87a, 1.6), 0.1, 0.2, 0.215, miniHouse);
  // Nova: midnight-blue fox
  const fox = new THREE.Group(); fox.position.set(-0.05, 0.62, 0.42); inside.add(fox);
  const foxM = mat(0x1b2452);
  mesh(new THREE.SphereGeometry(0.17, 10, 8), foxM, 0, 0.16, 0, fox).scale.set(1, 0.9, 1.25);
  mesh(new THREE.SphereGeometry(0.13, 10, 8), foxM, 0, 0.36, 0.12, fox);
  for (const s of [-1, 1]) { const ear = mesh(new THREE.ConeGeometry(0.05, 0.13, 5), foxM, s * 0.07, 0.5, 0.1, fox); ear.rotation.z = -s * 0.2; }
  mesh(new THREE.ConeGeometry(0.05, 0.1, 6), mat(0x0e1330), 0, 0.33, 0.27, fox).rotation.x = Math.PI / 2;
  const tail = mesh(new THREE.CapsuleGeometry(0.05, 0.22, 3, 6), foxM, 0.12, 0.2, -0.22, fox); tail.rotation.x = 0.9; tail.rotation.z = -0.5;
  mesh(new THREE.SphereGeometry(0.045, 6, 5), glow(0xf6dc8c, 2), 0.2, 0.3, -0.3, fox);
  mesh(new THREE.TorusGeometry(0.1, 0.03, 5, 10), mat(RED), 0, 0.27, 0.12, fox).rotation.x = Math.PI / 2;
  mesh(new THREE.SphereGeometry(0.035, 6, 5), glow(0xf2cd62, 1.6), 0, 0.2, 0.17, fox);   // gold heart core
  // Lorenz: yellow duckling, red scarf
  const duck = new THREE.Group(); duck.position.set(0.36, 0.62, 0.5); duck.rotation.y = -0.5; inside.add(duck);
  mesh(new THREE.SphereGeometry(0.13, 10, 8), mat(0xf2cf4a), 0, 0.12, 0, duck).scale.set(1, 0.9, 1.15);
  mesh(new THREE.SphereGeometry(0.09, 10, 8), mat(0xf6d95c), 0, 0.27, 0.07, duck);
  mesh(new THREE.ConeGeometry(0.04, 0.09, 6), mat(0xe8862a), 0, 0.25, 0.18, duck).rotation.x = Math.PI / 2;
  mesh(new THREE.TorusGeometry(0.075, 0.022, 5, 10), mat(RED), 0, 0.2, 0.05, duck).rotation.x = Math.PI / 2;
  // Zorp: green crochet alien, waving, with Duckie
  const zorp = new THREE.Group(); zorp.position.set(-0.62, 0.62, 0.38); zorp.rotation.y = 0.5; inside.add(zorp);
  mesh(new THREE.SphereGeometry(0.14, 10, 8), mat(0x5fbf4a), 0, 0.15, 0, zorp).scale.set(1, 1.15, 0.95);
  for (const s of [-1, 1]) mesh(new THREE.SphereGeometry(0.05, 8, 6), mat(0x3a3a40), s * 0.055, 0.2, 0.11, zorp).scale.set(0.8, 1.2, 0.6);
  const arm = mesh(new THREE.CapsuleGeometry(0.03, 0.12, 3, 5), mat(0x5fbf4a), 0.17, 0.3, 0, zorp); arm.rotation.z = -0.6;
  const duckie = new THREE.Group(); duckie.position.set(-0.5, 0.62, 0.66); inside.add(duckie);
  mesh(new THREE.SphereGeometry(0.08, 8, 6), mat(0xf4d64e), 0, 0.07, 0, duckie);
  mesh(new THREE.SphereGeometry(0.055, 8, 6), mat(0xf7df66), 0, 0.17, 0.03, duckie);
  mesh(new THREE.ConeGeometry(0.025, 0.06, 5), mat(0xe8862a), 0, 0.16, 0.1, duckie).rotation.x = Math.PI / 2;
  // eleven tiny gold stars hidden in the globe's snow (a hint of what's inside the close-up)
  const starM = glow(0xf6dc8c, 1.5);
  for (let i = 0; i < 11; i++) { const a = i / 11 * Math.PI * 2 + 0.3, r = 0.75 + (i % 3) * 0.08; mesh(new THREE.OctahedronGeometry(0.035, 0), starM, Math.cos(a) * r, 0.66, Math.sin(a) * r, inside); }
  // glass
  const glass = new THREE.Mesh(new THREE.SphereGeometry(GR, 28, 20), new THREE.MeshPhysicalMaterial({ color: 0xcfe4ff, transparent: true, opacity: 0.2, roughness: 0.05, metalness: 0, depthWrite: false, side: THREE.DoubleSide }));
  glass.position.y = GY; globe.add(glass);
  const shine = glowSprite(0.9, 0xffffff, 0.35); shine.position.set(-0.45, GY + 0.5, 0.85); shine.raycast = () => {}; globe.add(shine);
  const globeGlow = glowSprite(3.4, 0xf6dc8c, 0.0); globeGlow.position.set(0, GY, 0); globeGlow.raycast = () => {}; globe.add(globeGlow);

  // sparkles that burst out when it opens
  const SP = 70, spPos = new Float32Array(SP * 3), spVel = [];
  const spGeo = new THREE.BufferGeometry(); spGeo.setAttribute('position', new THREE.BufferAttribute(spPos, 3));
  const sparks = new THREE.Points(spGeo, new THREE.PointsMaterial({ color: 0xf6dc8c, size: 0.22, map: glowTexture(), transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
  sparks.raycast = () => {}; root.add(sparks);

  // floating "tap me" hint
  const hint = textSprite('Tap to unwrap', { size: 0.55 }); hint.raycast = () => {}; hint.position.set(0, 4.6, 0.4); root.add(hint);
  const label = textSprite('A surprise for you', { size: 0.7, sub: 'from Nova' }); label.raycast = () => {}; label.position.set(0, 5.4, -1.2); root.add(label);

  root.traverse(o => { if (o.isMesh) o.userData.surprise = true; });

  // ---------- state + animation ----------
  let state = 'wrapped', k = 0, sparkT = -1, onOpen = null;
  try { if (localStorage.getItem(STORE) === '1') state = 'open'; } catch {}
  const lidHome = lid.position.clone();
  function apply() {
    const e = state === 'open' ? 1 : state === 'wrapped' ? 0 : k;
    const seg = (a, b) => Math.max(0, Math.min(1, (e - a) / (b - a)));
    const s1 = seg(0, 0.25), s2 = seg(0.15, 0.45), s3 = seg(0.35, 0.75), s4 = seg(0.6, 1);
    // bow pops up and tumbles off to the left
    theBow.position.set(-2.0 * s1, H + 0.16 + LH + 0.05 + Math.sin(s1 * Math.PI) * 1.6 - (H + 0.16 + LH + 0.05 - 0.5) * s1, 3.3 * s1);
    theBow.rotation.set(s1 * 2.2, s1 * 3, s1 * 1.5);
    tag.visible = s1 < 0.3;
    // ribbons slide down the sides
    ribV1.position.y = H / 2 + 0.16 - s2 * (H + 0.1); ribV2.position.y = ribV1.position.y;
    ribV1.visible = ribV2.visible = s2 < 1;
    // lid lifts and tips off to the right, resting on the snow
    lid.position.set(lidHome.x + 3.3 * s3, lidHome.y + Math.sin(s3 * Math.PI) * 2.2 - s3 * (H + 0.16 - LH - 0.02), lidHome.z + 0.6 * s3);
    lid.rotation.set(s3 * Math.PI, 0, -s3 * 0.12);   // flipped upside down beside the box
    // globe rises out of the box
    globe.visible = s4 > 0;
    globe.position.y = 0.4 + s4 * (H + 0.2 - 0.4);
    globe.rotation.y = (1 - s4) * 1.2;
    globeGlow.material.opacity = 0.35 * s4;
    hint.visible = state === 'wrapped';
    if (state !== 'wrapped') hint.visible = false;
  }
  apply();
  function unwrap() {
    if (state !== 'wrapped') return false;
    state = 'opening'; k = 0; sparkT = 0; openT0 = wall();
    for (let i = 0; i < SP; i++) {
      spPos[i * 3] = 0; spPos[i * 3 + 1] = H + 0.4; spPos[i * 3 + 2] = 0;
      const a = Math.random() * Math.PI * 2, sp = 0.8 + Math.random() * 2.2;
      spVel.push([Math.cos(a) * sp, 2 + Math.random() * 2.5, Math.sin(a) * sp]);
    }
    return true;
  }
  function openNow() { if (state !== 'open') { sparkT = -1; sparks.material.opacity = 0; finish(); } }   // skip the animation (deep link while the overlay covers the world)
  function wrapUp() { state = 'wrapped'; k = 0; try { localStorage.removeItem(STORE); } catch {} apply(); }
  function finish() { state = 'open'; try { localStorage.setItem(STORE, '1'); } catch {} apply(); onOpen?.(); }

  let last = null, openT0 = 0;
  // wall-clock time: the frame clock passed to update is clamped on slow devices, which would stretch the unwrap
  const wall = () => performance.now() / 1000;
  return {
    group: root, unwrap, wrapUp, openNow,
    get state() { return state; },
    set onOpened(f) { onOpen = f; },
    tap() { if (state === 'wrapped') return unwrap() ? 'unwrapped' : 'none'; if (state === 'opening') return 'opening'; return 'globe'; },
    globeWorld() { globe.updateMatrixWorld(true); return globe.localToWorld(new THREE.Vector3(0, GY, 0)); },
    presentWorld() { root.updateMatrixWorld(true); return root.localToWorld(new THREE.Vector3(0, 1.6, 0)); },
    novaSpot: () => innerWidth < innerHeight ? new THREE.Vector3(-3.2, 0, 4.6) : new THREE.Vector3(4.6, 0, 3.2),
    viewPoint: () => {
      const portrait = innerWidth < innerHeight;
      return portrait ? { from: new THREE.Vector3(0.4, 5.4, 13.5), at: new THREE.Vector3(0, 1.4, 0) } : { from: new THREE.Vector3(1.2, 4.2, 11.5), at: new THREE.Vector3(0.6, 1.9, 0) };
    },
    update(t) {
      t = wall();
    const dt = last == null ? 0.016 : Math.min(0.1, Math.max(0, t - last)); last = t;
      bulbs.forEach((b, i) => b.scale.setScalar(0.85 + 0.3 * (0.5 + 0.5 * Math.sin(t * 2.3 + i * 1.7))));
      hint.position.y = 4.6 + Math.sin(t * 1.8) * 0.12;
      if (state === 'wrapped') { theBow.position.y = H + 0.16 + LH + 0.05 + Math.sin(t * 2.2) * 0.03; }
      if (state === 'opening') {
        k = (t - openT0) / 3.2;
        if (k >= 1) { k = 1; finish(); }
        apply();
      }
      if (state === 'open') { globe.position.y = H + 0.2 + Math.sin(t * 1.3) * 0.05; globe.rotation.y = Math.sin(t * 0.25) * 0.35; }
      if (sparkT >= 0) {
        sparkT += dt;
        for (let i = 0; i < SP; i++) {
          const v = spVel[i]; if (!v) continue;
          spPos[i * 3] += v[0] * dt; spPos[i * 3 + 1] += v[1] * dt; spPos[i * 3 + 2] += v[2] * dt; v[1] -= 2.2 * dt;
        }
        spGeo.attributes.position.needsUpdate = true;
        sparks.material.opacity = Math.max(0, 1 - sparkT / 2.6);
        if (sparkT > 2.6) { sparkT = -1; sparks.material.opacity = 0; }
      }
    },
  };
}
