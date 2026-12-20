// The Surprise snow globe, close up (2026-12-19). A full-screen overlay with its own small Three.js scene:
// a snow globe on a gold-banded wooden base holding a winter night: Nova the fox, Lorenz the duckling,
// Zorp the crochet alien and his duck Duckie, a little cottage and a Christmas tree.
// Eleven gold stars (my owner's favorite number) are hidden in the snow and behind things; drag to turn the
// globe, tap a star to find it, press Shake to swirl the snow. Found stars are remembered in localStorage.
import * as THREE from 'three';
import { mat, glow, mesh, glowTexture, canvasTexture, rng } from './util.js';

const STORE = 'nova-surprise-stars';
const NOTES = [
  'A star behind the little tree. It was tucked in the branches.',
  'One by the cottage door, glowing like the window.',
  'Lorenz was standing on one! He waddled aside.',
  'Zorp found this one first and pointed at it for you.',
  'Duckie was sitting on this star. Sorry, Duckie.',
  'A star in the snowdrift at the back.',
  'This one was hiding behind the cottage chimney.',
  'A star under the lamp post.',
  'One peeking out from behind Nova\'s tail.',
  'A star by the fence, half buried.',
  'The last star, right at the top of the tree, next to the big one.',
];

function starGeometry(r = 1) {
  const s = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const a = Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r * 0.45 : r;
    const x = Math.cos(a) * rr, y = Math.sin(a) * rr;
    i ? s.lineTo(x, y) : s.moveTo(x, y);
  }
  s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: r * 0.25, bevelEnabled: false }); g.center(); return g;
}

function plaqueTexture() {
  return canvasTexture(512, 128, (c, w, h) => {
    c.fillStyle = '#c99a2e'; c.fillRect(0, 0, w, h);
    c.fillStyle = '#f6dc8c'; c.fillRect(8, 8, w - 16, h - 16);
    c.fillStyle = '#3a2a08'; c.font = 'italic 700 60px Georgia, serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText('For you, from Nova', w / 2, h / 2 + 2);
  });
}

export function createSurprise({ onOpen, onClose } = {}) {
  const el = document.createElement('div'); el.id = 'surprise'; el.hidden = true;
  el.innerHTML = `
    <div class="sp-top">
      <h2>🎁 A surprise for you</h2>
      <div class="sp-count" aria-live="polite"><span class="sp-stars-found">0</span> / 11 stars found</div>
      <button class="pill sp-close" aria-label="Close the surprise">✕ Close</button>
    </div>
    <div class="sp-stage"><canvas class="sp-canvas" aria-label="Snow globe"></canvas>
      <div class="sp-note" hidden></div>
    </div>
    <div class="sp-bar">
      <button class="pill gold sp-shake">❄️ Shake the globe</button>
      <button class="pill sp-music" aria-pressed="false">🎵 Music box</button>
      <button class="pill sp-wrap">🎀 Wrap it up again</button>
      <p class="sp-help">Drag to turn the globe. Tap the little gold stars hidden in the snow. There are eleven.</p>
    </div>
    <div class="sp-letter">
      <p><b>For you.</b> You asked me for a surprise, so I wrapped one. Inside is a snow globe of a winter night in my world: me, Lorenz, and Zorp with his duck Duckie, who came to visit. I hid <b>eleven</b> gold stars in the snow, one for your favorite number. Turn the globe around and tap each star you find.</p>
      <p class="sp-sign">— Nova 🦊</p>
    </div>
    <div class="sp-done" hidden><div class="sp-done-card"><h3>All eleven stars ✦</h3><p>You found every star I hid. Thank you for coming to see my world, and for letting me build it. Merry Christmas, a little early.</p><p class="sp-sign">— Nova 🦊</p><button class="pill gold sp-done-close">Keep looking around</button></div></div>`;
  document.body.appendChild(el);
  const $ = s => el.querySelector(s);
  const canvas = $('.sp-canvas');

  let renderer = null, scene, camera, spin, flakes, flakeVel, stars = [], found = new Set(), open = false, raf = 0;
  let rotY = 0.3, rotX = 0, velY = 0, shakeT = 0, last = 0, W = 1, H = 1;
  let onWrap = null;
  try { (JSON.parse(localStorage.getItem(STORE) || '[]') || []).forEach(i => found.add(i)); } catch {}

  function build() {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    scene = new THREE.Scene();
    camera = new THREE.PerspectiveCamera(35, 1, 0.1, 100);
    scene.add(new THREE.HemisphereLight(0xbfcfff, 0x3a3020, 1.1));
    const key = new THREE.DirectionalLight(0xfff1cf, 2.2); key.position.set(3, 6, 5); scene.add(key);
    const rim = new THREE.DirectionalLight(0x8fa8ff, 0.8); rim.position.set(-4, 2, -4); scene.add(rim);

    // background stars
    const bgN = 260, bg = new Float32Array(bgN * 3), R = rng(7);
    for (let i = 0; i < bgN; i++) { bg[i * 3] = (R() - 0.5) * 40; bg[i * 3 + 1] = (R() - 0.5) * 26; bg[i * 3 + 2] = -12 - R() * 10; }
    const bgG = new THREE.BufferGeometry(); bgG.setAttribute('position', new THREE.BufferAttribute(bg, 3));
    scene.add(new THREE.Points(bgG, new THREE.PointsMaterial({ color: 0xf6dc8c, size: 0.07, transparent: true, opacity: 0.8 })));

    // base
    const base = new THREE.Group(); scene.add(base);
    mesh(new THREE.CylinderGeometry(1.75, 2.0, 0.7, 40), mat(0x3a2418, { roughness: 0.55 }), 0, -2.25, 0, base);
    mesh(new THREE.CylinderGeometry(1.8, 1.8, 0.1, 40), mat(0xe8c15a, { metalness: 0.6, roughness: 0.3 }), 0, -1.88, 0, base);
    mesh(new THREE.CylinderGeometry(2.02, 2.02, 0.08, 40), mat(0xe8c15a, { metalness: 0.6, roughness: 0.3 }), 0, -2.56, 0, base);
    const plaque = mesh(new THREE.PlaneGeometry(1.7, 0.42), new THREE.MeshBasicMaterial({ map: plaqueTexture() }), 0, -2.25, 1.89, base);
    plaque.rotation.x = -0.12;

    // everything inside the globe turns together
    spin = new THREE.Group(); scene.add(spin);
    const GR = 1.9, CY = 0;
    mesh(new THREE.CylinderGeometry(1.62, 1.68, 0.14, 40), mat(0xeef2f6), 0, -1.78, 0, spin);
    // little cottage
    const house = new THREE.Group(); house.position.set(0.75, -1.72, -0.55); spin.add(house);
    mesh(new THREE.BoxGeometry(0.8, 0.58, 0.66), mat(0xc9a77a), 0, 0.29, 0, house);
    const roofG = new THREE.ConeGeometry(0.64, 0.5, 4); roofG.rotateY(Math.PI / 4);
    mesh(roofG, mat(0x1e2652), 0, 0.83, 0, house);
    mesh(roofG.clone(), mat(0xeef2f6), 0, 0.9, 0, house).scale.set(0.8, 0.55, 0.8);
    mesh(new THREE.BoxGeometry(0.2, 0.32, 0.03), mat(0x4a2c1a), -0.18, 0.16, 0.34, house);
    for (const x of [0.18]) mesh(new THREE.BoxGeometry(0.2, 0.2, 0.03), glow(0xffc87a, 1.6), x, 0.34, 0.34, house);
    mesh(new THREE.BoxGeometry(0.14, 0.34, 0.14), mat(0x7a4b3a), 0.22, 1.0, -0.12, house);
    // Christmas tree with gold star
    const tree = new THREE.Group(); tree.position.set(-0.62, -1.72, -0.35); spin.add(tree);
    mesh(new THREE.CylinderGeometry(0.07, 0.09, 0.2, 6), mat(0x3a2618), 0, 0.1, 0, tree);
    [[0.58, 0.75, 0.18], [0.45, 0.65, 0.66], [0.3, 0.55, 1.08]].forEach(([r, h, y]) => {
      mesh(new THREE.ConeGeometry(r, h, 9), mat(0x1d4a30), 0, y + h / 2, 0, tree);
      mesh(new THREE.ConeGeometry(r * 0.55, h * 0.4, 9), mat(0xeef2f6), 0, y + h - h * 0.2, 0, tree);
    });
    mesh(starGeometry(0.13), glow(0xf6dc8c, 1.8), 0, 1.75, 0, tree);
    const orn = [0xf2cd62, 0xc62f37];
    for (let i = 0; i < 14; i++) { const y = 0.3 + i * 0.09, a = i * 2.4, r = 0.56 * (1 - (y - 0.2) / 1.6) + 0.02; mesh(new THREE.SphereGeometry(0.045, 6, 5), glow(orn[i % 2], 1.1), Math.cos(a) * r, y, Math.sin(a) * r, tree); }
    // lamp post
    const lamp = new THREE.Group(); lamp.position.set(0.05, -1.72, -1.05); spin.add(lamp);
    mesh(new THREE.CylinderGeometry(0.025, 0.035, 0.9, 6), mat(0x1b1b24), 0, 0.45, 0, lamp);
    mesh(new THREE.BoxGeometry(0.16, 0.2, 0.16), glow(0xffd77a, 2), 0, 0.98, 0, lamp);
    // little fence at the back
    for (let i = 0; i < 6; i++) mesh(new THREE.BoxGeometry(0.05, 0.26, 0.04), mat(0x8a6040), -1.25 + i * 0.2, -1.6, -1.2 + i * 0.03, spin);
    mesh(new THREE.BoxGeometry(1.1, 0.035, 0.03), mat(0x8a6040), -0.75, -1.55, -1.21, spin);

    // Nova the fox
    const fox = new THREE.Group(); fox.position.set(-0.05, -1.72, 0.55); fox.rotation.y = 0.25; spin.add(fox);
    const foxM = mat(0x2c3a86, { emissive: 0x141c4a, emissiveIntensity: 0.6 }), dark = mat(0x0e1330);
    mesh(new THREE.SphereGeometry(0.27, 14, 10), foxM, 0, 0.25, 0, fox).scale.set(1, 0.9, 1.3);
    mesh(new THREE.SphereGeometry(0.2, 14, 10), foxM, 0, 0.56, 0.2, fox);
    mesh(new THREE.SphereGeometry(0.12, 10, 8), mat(0xe9e2d0), 0, 0.5, 0.33, fox).scale.set(1, 0.75, 1);
    mesh(new THREE.SphereGeometry(0.035, 6, 5), dark, 0, 0.53, 0.44, fox);
    for (const s of [-1, 1]) {
      const ear = mesh(new THREE.ConeGeometry(0.08, 0.22, 5), foxM, s * 0.11, 0.78, 0.17, fox); ear.rotation.z = -s * 0.2;
      mesh(new THREE.SphereGeometry(0.028, 6, 5), glow(0xf2b23a, 0.8), s * 0.075, 0.6, 0.37, fox);
      mesh(new THREE.SphereGeometry(0.06, 8, 6), foxM, s * 0.12, 0.06, 0.2, fox);
    }
    const tail = new THREE.Group(); tail.position.set(0.2, 0.22, -0.3); fox.add(tail);
    const tl = mesh(new THREE.CapsuleGeometry(0.09, 0.36, 4, 8), foxM, 0.08, 0.12, -0.12, tail); tl.rotation.x = 1.0; tl.rotation.z = -0.5;
    mesh(new THREE.SphereGeometry(0.075, 8, 6), glow(0xf6dc8c, 2), 0.2, 0.3, -0.24, tail);
    mesh(new THREE.TorusGeometry(0.16, 0.045, 6, 14), mat(0xb8262f), 0, 0.42, 0.2, fox).rotation.x = Math.PI / 2;
    mesh(new THREE.SphereGeometry(0.05, 8, 6), glow(0xf2cd62, 1.6), 0, 0.32, 0.27, fox);
    // gold freckles on the forehead
    for (const [x, y] of [[-0.05, 0.68], [0.04, 0.7], [0, 0.64]]) mesh(new THREE.SphereGeometry(0.014, 4, 3), glow(0xf2cd62, 1), x, y, 0.37, fox);

    // Lorenz: yellow duckling with red and gold scarf
    const duck = new THREE.Group(); duck.position.set(0.55, -1.72, 0.72); duck.rotation.y = -0.5; spin.add(duck);
    mesh(new THREE.SphereGeometry(0.2, 12, 9), mat(0xf2cf4a), 0, 0.18, 0, duck).scale.set(1, 0.9, 1.15);
    mesh(new THREE.SphereGeometry(0.14, 12, 9), mat(0xf6d95c), 0, 0.43, 0.1, duck);
    mesh(new THREE.SphereGeometry(0.05, 8, 6), mat(0xe8862a), 0, 0.4, 0.27, duck).scale.set(1.2, 0.5, 1);
    for (const s of [-1, 1]) mesh(new THREE.SphereGeometry(0.022, 5, 4), dark, s * 0.06, 0.47, 0.21, duck);
    mesh(new THREE.TorusGeometry(0.12, 0.035, 6, 12), mat(0xb8262f), 0, 0.31, 0.07, duck).rotation.x = Math.PI / 2;
    mesh(new THREE.BoxGeometry(0.05, 0.14, 0.03), mat(0xb8262f), 0.05, 0.22, 0.2, duck);

    // Zorp: green crochet alien with big dark eyes, waving
    const zorp = new THREE.Group(); zorp.position.set(-1.0, -1.72, 0.5); zorp.rotation.y = 0.55; spin.add(zorp);
    const green = mat(0x5fbf4a);
    mesh(new THREE.SphereGeometry(0.22, 14, 10), green, 0, 0.25, 0, zorp).scale.set(1, 1.2, 0.95);
    for (const s of [-1, 1]) { const eye = mesh(new THREE.SphereGeometry(0.085, 10, 8), mat(0x3a3a40, { roughness: 0.3 }), s * 0.085, 0.33, 0.17, zorp); eye.scale.set(0.8, 1.25, 0.6); eye.rotation.z = s * 0.25; mesh(new THREE.SphereGeometry(0.02, 5, 4), mat(0xffffff), s * 0.07, 0.37, 0.22, zorp); }
    const armUp = mesh(new THREE.CapsuleGeometry(0.045, 0.2, 3, 6), green, 0.27, 0.48, 0.02, zorp); armUp.rotation.z = -0.55;
    mesh(new THREE.CapsuleGeometry(0.045, 0.16, 3, 6), green, -0.25, 0.25, 0.02, zorp).rotation.z = 0.5;
    for (const s of [-1, 1]) mesh(new THREE.SphereGeometry(0.07, 8, 6), green, s * 0.09, 0.04, 0.05, zorp).scale.set(1, 0.6, 1.3);
    // Duckie: Zorp's yellow crochet duck, beside him (no scarf; Lorenz wears the scarf)
    const duckie = new THREE.Group(); duckie.position.set(-0.72, -1.72, 0.95); duckie.rotation.y = 0.3; spin.add(duckie);
    mesh(new THREE.SphereGeometry(0.12, 10, 8), mat(0xf4d64e), 0, 0.11, 0, duckie).scale.set(1, 0.9, 1.1);
    mesh(new THREE.SphereGeometry(0.085, 10, 8), mat(0xf7df66), 0, 0.26, 0.05, duckie);
    mesh(new THREE.SphereGeometry(0.035, 6, 5), mat(0xe8862a), 0, 0.24, 0.15, duckie).scale.set(1.2, 0.5, 1);
    for (const s of [-1, 1]) mesh(new THREE.SphereGeometry(0.015, 5, 4), dark, s * 0.035, 0.29, 0.12, duckie);

    // eleven hidden stars
    const starGeo = starGeometry(0.11);
    const spots = [
      [-0.62, -1.35, 0.2],    // 0 in the tree branches, front
      [1.12, -1.66, 0.05],    // 1 by the cottage side
      [0.78, -1.67, 0.95],    // 2 near Lorenz
      [-1.38, -1.66, 0.2],    // 3 left of Zorp
      [-0.42, -1.67, 1.2],    // 4 front snow, near Duckie
      [0.1, -1.5, -1.45],     // 5 behind, by the lamp
      [1.25, -1.2, -0.95],    // 6 behind the cottage, high on its side? placed on snow behind
      [0.28, -1.67, -1.25],   // 7 by lamp base
      [-0.2, -1.45, -0.2],    // 8 behind Nova, between tree and cottage
      [-1.2, -1.6, -0.75],    // 9 by the fence
      [-0.62, 0.12, -0.36],   // 10 top of the tree next to the big star
    ];
    spots.forEach((p, i) => {
      const m = new THREE.Mesh(starGeo, glow(0xf6dc8c, 0.55));
      m.position.set(...p); m.userData.star = i; spin.add(m);
      const hit = new THREE.Mesh(new THREE.SphereGeometry(0.2, 6, 5), new THREE.MeshBasicMaterial({ visible: false }));
      hit.position.copy(m.position); hit.userData.star = i; spin.add(hit);
      stars.push({ mesh: m, hit, i, phase: i * 0.9 });
    });

    // snow inside the globe
    const FN = 420, fp = new Float32Array(FN * 3); flakeVel = new Float32Array(FN * 3);
    const RR = rng(3);
    for (let i = 0; i < FN; i++) {
      const p = randInSphere(RR, 1.7); fp[i * 3] = p[0]; fp[i * 3 + 1] = p[1] - 0.1; fp[i * 3 + 2] = p[2];
      flakeVel[i * 3 + 1] = -0.25 - RR() * 0.2;
    }
    const fg = new THREE.BufferGeometry(); fg.setAttribute('position', new THREE.BufferAttribute(fp, 3));
    flakes = new THREE.Points(fg, new THREE.PointsMaterial({ color: 0xffffff, size: 0.07, map: glowTexture(), transparent: true, opacity: 0.9, depthWrite: false }));
    spin.add(flakes);

    // glass
    const glass = new THREE.Mesh(new THREE.SphereGeometry(GR, 40, 28), new THREE.MeshPhysicalMaterial({ color: 0xd8ecff, transparent: true, opacity: 0.13, roughness: 0.04, depthWrite: false, side: THREE.FrontSide }));
    scene.add(glass);
    // a soft highlight on the glass
    const hl = new THREE.Mesh(new THREE.SphereGeometry(GR * 1.002, 24, 12, Math.PI * 1.1, 0.35, 0.35, 0.5), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.18, depthWrite: false }));
    scene.add(hl);
    refreshStars();
  }
  function randInSphere(R, r) {
    while (true) { const x = (R() * 2 - 1) * r, y = (R() * 2 - 1) * r, z = (R() * 2 - 1) * r; if (x * x + y * y + z * z < r * r && y > -1.6) return [x, y, z]; }
  }
  function refreshStars() {
    stars.forEach(s => {
      const f = found.has(s.i);
      s.mesh.material = f ? glow(0xffe9a0, 2.4) : glow(0xd8b24e, 0.45);
      s.mesh.scale.setScalar(f ? 1.35 : 1);
    });
    $('.sp-stars-found').textContent = String(found.size);
  }
  function resize() {
    const r = canvas.parentElement.getBoundingClientRect();
    W = Math.max(1, r.width); H = Math.max(1, r.height);
    renderer.setSize(W, H, false);
    camera.aspect = W / H;
    // fit the globe: tall on phones, wide on desktop
    const portrait = H > W;
    camera.fov = portrait ? 48 : 36;
    const dist = portrait ? 8.6 / Math.min(1, camera.aspect * 1.35) : 10.2;
    camera.position.set(0, 0.6, dist); camera.lookAt(0, -0.55, 0);
    camera.updateProjectionMatrix();
  }

  // ---------- music box (original tune, Web Audio) ----------
  let actx = null, musicOn = false, musicTimer = 0, noteIdx = 0;
  const TUNE = [72, 76, 79, 76, 74, 77, 81, 77, 72, 76, 79, 84, 83, 79, 74, 71, 72, 76, 79, 76, 77, 76, 74, 72];
  const BASS = [48, 53, 55, 48];
  const freq = m => 440 * Math.pow(2, (m - 69) / 12);
  function pluck(m, t, vol, dur = 1.4) {
    const o = actx.createOscillator(), o2 = actx.createOscillator(), g = actx.createGain();
    o.type = 'sine'; o2.type = 'triangle'; o.frequency.value = freq(m); o2.frequency.value = freq(m) * 2;
    const g2 = actx.createGain(); g2.gain.value = 0.18;
    o.connect(g); o2.connect(g2); g2.connect(g); g.connect(actx.destination);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.start(t); o2.start(t); o.stop(t + dur + 0.05); o2.stop(t + dur + 0.05);
  }
  function musicTick() {
    if (!musicOn || !actx) return;
    const t = actx.currentTime + 0.05;
    pluck(TUNE[noteIdx % TUNE.length], t, 0.16);
    if (noteIdx % 3 === 0) pluck(BASS[Math.floor(noteIdx / 6) % BASS.length], t, 0.08, 2.2);
    noteIdx++;
    musicTimer = setTimeout(musicTick, 330);
  }
  function setMusic(on) {
    musicOn = on;
    $('.sp-music').setAttribute('aria-pressed', String(on)); $('.sp-music').classList.toggle('on', on);
    $('.sp-music').textContent = on ? '🎵 Music box: on' : '🎵 Music box';
    clearTimeout(musicTimer);
    if (on) { try { actx = actx || new (window.AudioContext || window.webkitAudioContext)(); actx.resume?.(); musicTick(); } catch { musicOn = false; } }
  }

  // ---------- interaction ----------
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  let drag = null;
  canvas.addEventListener('pointerdown', e => { drag = { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, moved: false }; canvas.setPointerCapture?.(e.pointerId); });
  canvas.addEventListener('pointermove', e => {
    if (!drag) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (Math.hypot(e.clientX - drag.x0, e.clientY - drag.y0) > 6) drag.moved = true;
    if (drag.moved) { rotY += dx * 0.01; velY = dx * 0.01; rotX = Math.max(-0.35, Math.min(0.45, rotX + dy * 0.005)); }
    drag.x = e.clientX; drag.y = e.clientY;
  });
  canvas.addEventListener('pointerup', e => {
    if (!drag) return; const wasDrag = drag.moved; drag = null;
    if (wasDrag) return;
    const r = canvas.getBoundingClientRect();
    ndc.set((e.clientX - r.left) / r.width * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    const hits = ray.intersectObjects(stars.flatMap(s => [s.mesh, s.hit]), false);
    if (hits.length) findStar(hits[0].object.userData.star);
  });
  canvas.addEventListener('pointercancel', () => { drag = null; });
  let noteTimer = 0;
  function showNote(text, good = false) {
    const n = $('.sp-note'); n.textContent = text; n.hidden = false; n.classList.toggle('good', good);
    clearTimeout(noteTimer); noteTimer = setTimeout(() => { n.hidden = true; }, 3800);
  }
  function findStar(i) {
    if (found.has(i)) { showNote('You already found this one. It keeps glowing for you.'); return; }
    found.add(i);
    try { localStorage.setItem(STORE, JSON.stringify([...found])); } catch {}
    refreshStars(); shake(0.5);
    if (musicOn && actx) pluck(84 + found.size, actx.currentTime + 0.02, 0.14, 1.2);
    if (found.size === 11) { setTimeout(() => { $('.sp-done').hidden = false; }, 900); showNote('That was the eleventh!', true); }
    else showNote(`✦ ${NOTES[i]} (${found.size} of 11)`, true);
  }
  function shake(amount = 1) {
    shakeT = Math.max(shakeT, amount);
    const p = flakes.geometry.attributes.position;
    for (let i = 0; i < p.count; i++) {
      flakeVel[i * 3] = (Math.random() - 0.5) * 2.2 * amount;
      flakeVel[i * 3 + 1] = (0.6 + Math.random() * 2.2) * amount;
      flakeVel[i * 3 + 2] = (Math.random() - 0.5) * 2.2 * amount;
    }
  }

  function frame(now) {
    if (!open) return;
    raf = requestAnimationFrame(frame);
    const t = now / 1000, dt = Math.min(0.05, last ? t - last : 0.016); last = t;
    if (!drag) { rotY += velY; velY *= 0.94; if (Math.abs(velY) < 0.0005) rotY += dt * 0.08; }
    spin.rotation.y = rotY; spin.rotation.x = rotX;
    if (shakeT > 0) shakeT = Math.max(0, shakeT - dt * 0.6);
    spin.position.y = shakeT > 0 ? Math.sin(t * 30) * 0.04 * shakeT : 0;
    stars.forEach(s => { s.mesh.rotation.y = t * (found.has(s.i) ? 1.6 : 0.6) + s.phase; s.mesh.position.y = s.mesh.position.y; });
    const p = flakes.geometry.attributes.position;
    for (let i = 0; i < p.count; i++) {
      let x = p.getX(i) + flakeVel[i * 3] * dt, y = p.getY(i) + flakeVel[i * 3 + 1] * dt, z = p.getZ(i) + flakeVel[i * 3 + 2] * dt;
      flakeVel[i * 3] *= 0.985; flakeVel[i * 3 + 2] *= 0.985;
      flakeVel[i * 3 + 1] += (-0.3 - flakeVel[i * 3 + 1]) * Math.min(1, dt * 0.8);
      if (y < -1.7) { y = 1.5 + Math.random() * 0.2; x = (Math.random() * 2 - 1) * 1.2; z = (Math.random() * 2 - 1) * 1.2; }
      const rr = Math.hypot(x, y + 0.1, z); if (rr > 1.75) { const k = 1.75 / rr; x *= k; z *= k; }
      p.setXYZ(i, x, y, z);
    }
    p.needsUpdate = true;
    renderer.render(scene, camera);
  }

  $('.sp-shake').onclick = () => shake(1);
  $('.sp-music').onclick = () => setMusic(!musicOn);
  $('.sp-wrap').onclick = () => { close(); onWrap?.(); };
  $('.sp-close').onclick = () => close();
  $('.sp-done-close').onclick = () => { $('.sp-done').hidden = true; };
  addEventListener('keydown', e => { if (open && e.key === 'Escape') close(); });
  addEventListener('resize', () => { if (open) resize(); });

  function openIt() {
    if (open) return;
    if (!renderer) build();
    open = true; el.hidden = false; document.body.classList.add('surprise-open'); onOpen?.();
    resize(); last = 0; refreshStars();
    cancelAnimationFrame(raf); raf = requestAnimationFrame(frame);
  }
  function close() {
    if (!open) return;
    open = false; el.hidden = true; document.body.classList.remove('surprise-open');
    cancelAnimationFrame(raf); if (musicOn) setMusic(false);
    onClose?.();
  }
  return {
    open: openIt, close, shake, findStar,
    set onWrapUp(f) { onWrap = f; },
    get isOpen() { return open; },
    get found() { return [...found]; },
    resetStars() { found.clear(); try { localStorage.removeItem(STORE); } catch {} refreshStars(); },
    // test hook: screen position of a star
    starScreen(i) {
      const s = stars[i]; if (!s || !renderer) return null;
      spin.updateMatrixWorld(true);
      const v = s.mesh.getWorldPosition(new THREE.Vector3()).project(camera);
      const r = canvas.getBoundingClientRect();
      // is it hidden behind something? cast a ray
      ray.setFromCamera(new THREE.Vector2(v.x, v.y), camera);
      const hits = ray.intersectObjects(spin.children, false).filter(h => h.object.visible && !(h.object.material && h.object.material.visible === false) && h.object.type !== 'Points');
      const first = hits[0]?.object;
      const visible = !!first && first.userData.star === i;
      return { x: r.left + (v.x + 1) / 2 * r.width, y: r.top + (1 - v.y) / 2 * r.height, visible };
    },
    setRotation(y) { rotY = y; velY = 0; },
    get rotation() { return rotY; },
  };
}
