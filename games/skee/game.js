// ACORN ALLEY: skee-ball with real hop physics, for Nova's Arcade.
// Roll nine acorns up the lane; the fixed ball-hop launches them onto a ringed
// board and the hole each one drops into is the score. The physics lives in
// ./physics.js (vendored cannon-es); this file only draws it and reads input.
// Nothing nudges an acorn, and there is no payout bank or "due to win" logic.
//
// Arcade contract (games/README.md): create(host), preview(ctx,w,h,t), plus fill /
// hold / pointer / resize for a 3D canvas.
import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import {
  createSkee, STEP, R, HALF_W, BOARD_HW, BOARD_L, RING_V, CORNERS, HOLE_R, TROUGH_V,
  AIM_X, SPEED_MIN, SPEED_MAX, ANGLE_MAX, BALLS, LIP_H,
} from './physics.js';
import { scoreTable } from '../_shared/scores.js';

export const meta = { id: 'skee', title: 'Acorn Alley', mode: '3d' };

const MAX_FRAME = 0.05;
const KIDS_KEY = 'nova.arcade.skee.kids';
const PATENT = 'https://patents.google.com/patent/US905941A/en';
const COLORS = { 10: '#6b4226', 20: '#1b2452', 30: '#2c4a8a', 40: '#c8323a', 50: '#e8c15a', 100: '#2f8f5a' };

function mat(color, { rough = 0.7, metal = 0.05, emissive = 0, em = 0, trans = false, opac = 1, map = null, side } = {}) {
  const m = new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal, emissive, emissiveIntensity: em, transparent: trans, opacity: opac, map });
  if (side) m.side = side;
  if (trans) m.depthWrite = false;
  return m;
}
function woodTex(base, line, w = 256, h = 256, stripes = 0) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d');
  g.fillStyle = base; g.fillRect(0, 0, w, h);
  let s = 3; const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  g.globalAlpha = 0.18; g.strokeStyle = line;
  for (let i = 0; i < 40; i++) { g.lineWidth = 1 + rnd() * 2; const x = rnd() * w; g.beginPath(); g.moveTo(x, 0); g.bezierCurveTo(x + 6, h * 0.3, x - 6, h * 0.6, x + 3, h); g.stroke(); }
  g.globalAlpha = 1;
  if (stripes) { g.fillStyle = 'rgba(40,20,8,.5)'; for (let i = 1; i < stripes; i++) g.fillRect(i * w / stripes - 1, 0, 2, h); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4;
  return t;
}

export function create(host) {
  const self = { fill: true };
  let canvas, renderer, scene, camera, raf = 0, paused = false, acc = 0, last = 0;
  let onScore = () => {};
  let kids = false; try { kids = localStorage.getItem(KIDS_KEY) === '1'; } catch { }
  let sim, ghost = null, lane = null, acornMesh, aimGuide, sinkT = 0, sinkFrom = null;
  let state = 'aim', stateT = 0, score = 0, ballsLeft = BALLS, rolls = [], lastRes = null, ended = false;
  let aimX = 0, aimAngle = 0, charge = 0, charging = false, heldL = 0, heldR = 0;
  let drag = null, hud = {}, table = scoreTable('skee', 8), best = table.best;
  const tmpV = new THREE.Vector3(), tmpQ = new THREE.Quaternion();

  // ---------------------------------------------------------------- renderer + scene
  function quality() {
    const T = window.nova?.gfx?.T;
    return { dpr: T?.dpr || 1.5, shadows: !!(T && T.shadow), tier: window.nova?.gfx?.tier || 'medium' };
  }
  function setupRenderer() {
    const Q = quality();
    renderer = new THREE.WebGLRenderer({ canvas, antialias: Q.tier !== 'low', alpha: false, powerPreference: 'high-performance' });
    renderer.setClearColor(0x0a0e18, 1);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.shadowMap.enabled = Q.shadows;
    if (Q.shadows) renderer.shadowMap.type = THREE.PCFShadowMap;
  }

  function boardDecal() {
    // paint the board in board space: u across, v up the slope (canvas top = far end)
    const W = 512, H = Math.round(512 * BOARD_L / (2 * BOARD_HW));
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const g = c.getContext('2d');
    const px = u => (u + BOARD_HW) / (2 * BOARD_HW) * W, py = v => (BOARD_L - v) / BOARD_L * H, pr = r => r / (2 * BOARD_HW) * W;
    g.fillStyle = '#4a2c18'; g.fillRect(0, 0, W, H);
    // grain
    g.globalAlpha = 0.12; g.strokeStyle = '#1e1008';
    for (let i = 0; i < 30; i++) { const x = (i * 97) % W; g.lineWidth = 1 + (i % 3); g.beginPath(); g.moveTo(x, 0); g.lineTo(x + 8, H); g.stroke(); }
    g.globalAlpha = 1;
    const radii = sim.radii;
    for (const k of [20, 30, 40, 50]) { g.fillStyle = COLORS[k]; g.beginPath(); g.arc(px(0), py(RING_V), pr(radii[k]), 0, Math.PI * 2); g.fill(); }
    for (const cn of CORNERS) { g.fillStyle = COLORS[100]; g.beginPath(); g.arc(px(cn.u), py(cn.v), pr(cn.r), 0, Math.PI * 2); g.fill(); }
    // holes (the physics drops an acorn into these)
    g.fillStyle = '#05060a';
    for (const h of sim.holes) { g.beginPath(); g.arc(px(h.u), py(h.v), pr(HOLE_R), 0, Math.PI * 2); g.fill(); }
    g.fillRect(px(-BOARD_HW + 0.01), py(TROUGH_V + 0.012), px(BOARD_HW - 0.01) - px(-BOARD_HW + 0.01), py(0.026) - py(TROUGH_V + 0.012));
    // numbers just above each hole
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#fff4d6';
    g.font = `bold ${Math.round(pr(0.034))}px system-ui,sans-serif`;
    for (const h of sim.holes) {
      if (h.points === 50) { g.fillStyle = '#3a1c10'; g.font = `bold ${Math.round(pr(0.026))}px system-ui,sans-serif`; g.fillText('50', px(0), py(RING_V + 0.022)); g.fillStyle = '#fff4d6'; g.font = `bold ${Math.round(pr(0.034))}px system-ui,sans-serif`; continue; }
      if (h.points === 100) { g.fillText('100', px(h.u), py(h.v - 0.072)); continue; }
      // ring labels sit in the channel, either side of its hole
      const rm = RING_V - h.v, a = 0.62;
      for (const sd of [-1, 1]) g.fillText(String(h.points), px(sd * rm * Math.sin(a)), py(RING_V - rm * Math.cos(a)));
    }
    g.fillText('10', px(-0.2), py(0.12)); g.fillText('10', px(0.2), py(0.12));
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
    return t;
  }

  function buildLane() {
    if (lane) { scene.remove(lane); lane.traverse(o => { o.geometry?.dispose(); }); }
    lane = new THREE.Group(); scene.add(lane);
    const maple = mat(0xffffff, { rough: 0.55, map: woodTex('#d9a35e', '#7a4a1e', 256, 256, 0) });
    const boardWood = mat(0x6a4024, { rough: 0.6 });
    const brass = mat(0xe8c15a, { rough: 0.3, metal: 0.6, emissive: 0x6a4008, em: 0.25 });
    const glass = mat(0x9fd4e8, { rough: 0.05, metal: 0.1, trans: true, opac: 0.1 });
    const roof = mat(0x9fd4e8, { rough: 0.05, trans: true, opac: 0.05 });
    const laneGlass = mat(0x9fd4e8, { rough: 0.05, trans: true, opac: 0.035 });
    const dark = mat(0x2a1a10, { rough: 0.8 });
    const kinds = { lane: maple, hop: maple, board: boardWood, riser: dark, frontlip: brass, side: glass, step: glass, back: dark, roof, backstop: dark };
    const geoCache = new Map();
    for (const gm of sim.geom) {
      let m = kinds[gm.kind] || brass;
      if (gm.kind === 'side' && gm.pos[2] > sim.frame.zFlare) m = laneGlass; // low lane walls: barely-there glass
      const key = gm.half.map(x => x.toFixed(4)).join(',');
      let geo = geoCache.get(key); if (!geo) { geo = new THREE.BoxGeometry(gm.half[0] * 2, gm.half[1] * 2, gm.half[2] * 2); geoCache.set(key, geo); }
      const mesh = new THREE.Mesh(geo, m);
      mesh.position.set(...gm.pos); mesh.quaternion.set(...gm.quat);
      mesh.receiveShadow = !m.transparent; mesh.castShadow = false;
      if (gm.kind === 'roof') mesh.renderOrder = 2;
      lane.add(mesh);
    }
    // painted board face, a hair above the board (polygon offset avoids z-fighting)
    const bq = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), sim.frame.boardDeg * Math.PI / 180);
    const decal = new THREE.Mesh(new THREE.PlaneGeometry(BOARD_HW * 2, BOARD_L), new THREE.MeshStandardMaterial({ map: boardDecal(), roughness: 0.6, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
    const dp = sim.onBoard(0, BOARD_L / 2, 0.0006);
    decal.position.set(dp.x, dp.y, dp.z);
    decal.quaternion.copy(bq).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2));
    decal.receiveShadow = true; lane.add(decal);
    // wooden side rails along the lane: visual strips inside the glass wall's own volume
    const laneDeg = sim.frame.laneDeg * Math.PI / 180;
    for (const s of [-1, 1]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.09, 2.46), mat(0x8a5a30, { rough: 0.6 }));
      const mid = 1.0, y = Math.sin(laneDeg) * mid + 0.02, z = -Math.cos(laneDeg) * mid;
      rail.position.set(s * (HALF_W + 0.015), y, z); rail.rotation.x = laneDeg; lane.add(rail);
      const cap = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.02, 2.5), brass);
      cap.position.set(s * (HALF_W + 0.015), y + 0.055, z); cap.rotation.x = laneDeg; lane.add(cap);
    }
    // a frame around the glass target box and the marquee
    const top = sim.frame.top, zb = sim.frame.zBack, zf = sim.frame.zFlare;
    for (const s of [-1, 1]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.05, 1.25, 0.05), brass);
      post.position.set(s * (BOARD_HW + 0.06), 0.5, zf + 0.02); lane.add(post);
      const post2 = post.clone(); post2.position.z = zb - 0.02; lane.add(post2);
    }
    const sc = document.createElement('canvas'); sc.width = 1024; sc.height = 192;
    const sg = sc.getContext('2d');
    const grad = sg.createLinearGradient(0, 0, 0, 192); grad.addColorStop(0, '#3a1c10'); grad.addColorStop(1, '#1e0e08');
    sg.fillStyle = grad; sg.fillRect(0, 0, 1024, 192);
    sg.strokeStyle = '#e8c15a'; sg.lineWidth = 8; sg.strokeRect(8, 8, 1008, 176);
    sg.fillStyle = '#ffe08a'; sg.font = 'bold 104px system-ui,sans-serif'; sg.textAlign = 'center'; sg.textBaseline = 'middle';
    sg.fillText('🌰 ACORN ALLEY 🌰', 512, 102);
    const st = new THREE.CanvasTexture(sc); st.colorSpace = THREE.SRGBColorSpace;
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(BOARD_HW * 2 + 0.12, (BOARD_HW * 2 + 0.12) * 0.1875), new THREE.MeshBasicMaterial({ map: st }));
    sign.position.set(0, top[1] + 0.56, zb - 0.035); lane.add(sign);
    self._decal = decal;
  }

  function buildRoom() {
    scene.add(new THREE.HemisphereLight(0xc8d4ff, 0x2a1a10, 0.75));
    scene.add(new THREE.AmbientLight(0x8890b0, 0.35));
    const key = new THREE.DirectionalLight(0xfff0d0, 1.35);
    key.position.set(0.8, 3.2, 0.6); key.target.position.set(0, 0.2, -1.6); scene.add(key.target);
    key.castShadow = quality().shadows;
    if (key.castShadow) { const c = key.shadow.camera; key.shadow.mapSize.set(1024, 2048); c.left = -0.8; c.right = 0.8; c.top = 2.4; c.bottom = -2.4; c.near = 0.5; c.far = 6; key.shadow.bias = -0.0008; }
    scene.add(key);
    const spot = new THREE.PointLight(0xffd76a, 1.4, 3.2, 1.2); spot.position.set(0, 1.25, -2.85); scene.add(spot);
    // floor, back wall, and two dim neighbour lanes so the hall reads as an alley
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(12, 12), mat(0x1a1424, { rough: 0.95 }));
    floor.rotation.x = -Math.PI / 2; floor.position.set(0, -0.2, -1.5); scene.add(floor);
    const wall = new THREE.Mesh(new THREE.PlaneGeometry(12, 5), mat(0x141a34, { rough: 0.95 }));
    wall.position.set(0, 2, -4.2); scene.add(wall);
    const cab = mat(0x3a2414, { rough: 0.85 });
    // cabinet body under the lane (closes the space beneath the lane and the board)
    const under = new THREE.Mesh(new THREE.BoxGeometry(HALF_W * 2 + 0.06, 0.2, 2.5), cab);
    under.position.set(0, -0.12, -1.0); scene.add(under);
    const underB = new THREE.Mesh(new THREE.BoxGeometry(BOARD_HW * 2 + 0.06, 0.5, 1.05), cab);
    underB.position.set(0, 0.0, -2.85); scene.add(underB);
    const nbTop = mat(0x7a5634, { rough: 0.6, map: woodTex('#b8844a', '#5a3414', 128, 256, 0) });
    for (const s of [-1, 1]) {
      // neighbouring lanes, dimmer, so the hall reads as an alley
      const nb = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.3, 3.4), cab);
      nb.position.set(s * 1.1, -0.08, -1.4); nb.rotation.x = 0.06; scene.add(nb);
      const nt = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.012, 3.3), nbTop);
      nt.position.set(s * 1.1, 0.075, -1.4); nt.rotation.x = 0.06; scene.add(nt);
      // signs pointing at the other cabinets
      const c = document.createElement('canvas'); c.width = 512; c.height = 160; const g = c.getContext('2d');
      g.fillStyle = '#0b1220'; g.fillRect(0, 0, 512, 160);
      g.strokeStyle = s < 0 ? '#5eb7c9' : '#e8c15a'; g.lineWidth = 10; g.strokeRect(6, 6, 500, 148);
      const label = s < 0 ? '← HONEST CLAW' : 'LORENZ CROSSING →';
      let fs = 60; g.font = `bold ${fs}px system-ui,sans-serif`;
      while (g.measureText(label).width > 440 && fs > 20) { fs -= 2; g.font = `bold ${fs}px system-ui,sans-serif`; }
      g.fillStyle = s < 0 ? '#9fe0ee' : '#ffe08a'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(label, 256, 82);
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
      const sign = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 0.25), new THREE.MeshBasicMaterial({ map: t, fog: false }));
      sign.position.set(s * 1.15, 1.05, -3.6); sign.rotation.y = -s * 0.25; scene.add(sign);
    }
  }

  function buildAcorn() {
    const g = new THREE.Group();
    const nut = new THREE.Mesh(new THREE.SphereGeometry(R, 20, 14), mat(0xa0622a, { rough: 0.45, emissive: 0x2a1204, em: 0.25 }));
    nut.castShadow = true; g.add(nut);
    const capTex = (() => {
      const c = document.createElement('canvas'); c.width = 64; c.height = 32; const x = c.getContext('2d');
      x.fillStyle = '#5a3a1c'; x.fillRect(0, 0, 64, 32); x.fillStyle = '#3a2410';
      for (let i = 0; i < 64; i += 6) for (let j = 0; j < 32; j += 5) x.fillRect(i + ((j / 5) % 2) * 3, j, 3, 2);
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
    })();
    const cap = new THREE.Mesh(new THREE.SphereGeometry(R * 1.04, 20, 8, 0, Math.PI * 2, 0, Math.PI * 0.42), mat(0xffffff, { rough: 0.9, map: capTex }));
    cap.castShadow = true; g.add(cap);
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(R * 0.12, R * 0.16, R * 0.5, 6), mat(0x3a2410));
    stem.position.y = R * 1.15; g.add(stem);
    g.visible = true; scene.add(g);
    return g;
  }

  function buildGuide() {
    // a faint dotted line showing your line (direction) only; speed is all you
    const pts = []; for (let i = 0; i < 18; i++) pts.push(new THREE.Vector3());
    const geo = new THREE.BufferGeometry().setFromPoints(pts);
    const line = new THREE.Points(geo, new THREE.PointsMaterial({ color: 0xffe08a, size: 0.012, transparent: true, opacity: 0.55, depthWrite: false }));
    scene.add(line); return line;
  }
  function updateGuide() {
    const show = state === 'aim' && !ended;
    aimGuide.visible = show; if (!show) return;
    const p = aimGuide.geometry.attributes.position, laneDeg = sim.frame.laneDeg * Math.PI / 180;
    const s0 = sim.startPos(aimX);
    for (let i = 0; i < p.count; i++) {
      const d = 0.08 + i * 0.06;
      const z = s0[2] - Math.cos(aimAngle) * d * Math.cos(laneDeg), x = s0[0] + Math.sin(aimAngle) * d;
      const y = s0[1] - R + 0.003 + Math.cos(aimAngle) * d * Math.sin(laneDeg);
      p.setXYZ(i, Math.max(-HALF_W + 0.01, Math.min(HALF_W - 0.01, x)), y, z);
    }
    p.needsUpdate = true;
  }

  // Two camera poses: the lane view (from behind the acorn up to the marquee) and
  // a closer board view the camera glides to while an acorn is in the air.
  const poseLane = { p: new THREE.Vector3(), q: new THREE.Quaternion(), fov: 50 };
  const poseBoard = { p: new THREE.Vector3(), q: new THREE.Quaternion(), fov: 40 };
  let camK = 0;
  function placeCamera() {
    if (!camera || !sim) return;
    const asp = camera.aspect || 1, portrait = asp < 0.8;
    const cp = poseLane.p.set(0, portrait ? 1.0 : 0.86, portrait ? 1.12 : 0.98);
    const st = sim.startPos(0), top = sim.frame.top;
    const elev = (y, z) => Math.atan2(y - cp.y, cp.z - z);
    const lo = elev(st[1] - R * 2, st[2] + 0.02), hi = elev(top[1] + 0.64, sim.frame.zBack);
    const padTop = 0.11, padBot = 0.2; // room for the HUD (fractions of the view height)
    const fov = (hi - lo) / (1 - padTop - padBot);
    poseLane.fov = THREE.MathUtils.radToDeg(fov);
    poseLane.q.setFromEuler(new THREE.Euler(lo - fov * padBot + fov / 2, 0, 0));
    // board view: in front of and above the rings, looking at the ring centre
    const c = sim.onBoard(0, RING_V + 0.05, 0), n = sim.onBoard(0, RING_V + 0.05, 1);
    const nx = n.x - c.x, ny = n.y - c.y, nz = n.z - c.z;
    const dist = portrait ? 1.65 : 1.25;
    poseBoard.p.set(c.x + nx * dist * 0.62, c.y + ny * dist * 0.62 + 0.2, c.z + nz * dist * 0.62 + dist * 0.55);
    const m = new THREE.Matrix4().lookAt(poseBoard.p, new THREE.Vector3(c.x, c.y - 0.04, c.z), new THREE.Vector3(0, 1, 0));
    poseBoard.q.setFromRotationMatrix(m);
    poseBoard.fov = portrait ? 52 : 40;
    applyCamera();
  }
  function applyCamera() {
    const k = camK * camK * (3 - 2 * camK);
    camera.position.lerpVectors(poseLane.p, poseBoard.p, k);
    camera.quaternion.slerpQuaternions(poseLane.q, poseBoard.q, k);
    camera.fov = poseLane.fov + (poseBoard.fov - poseLane.fov) * k;
    camera.updateProjectionMatrix();
  }
  function stepCamera(dt) {
    // follow the acorn once it is past the middle of the lane; come back for the next roll
    const a = sim.acorn;
    const want = (state === 'rolling' && a && a.body.position.z < -1.1) || (state === 'result' && lastRes?.why !== 'short') ? 1 : 0;
    const prev = camK;
    camK += Math.sign(want - camK) * Math.min(Math.abs(want - camK), dt / (want ? 0.7 : 0.55));
    if (camK !== prev) applyCamera();
  }

  // ---------------------------------------------------------------- HUD
  function buildHud() {
    const el = document.createElement('div'); el.className = 'skee-hud';
    el.innerHTML = `
      <div class="score"><span class="lbl">Score</span> <strong class="pts">0</strong></div>
      <div class="acorns" aria-label="Acorns left"></div>
      <div class="ghost" title="Lorenz rolled nine acorns on this same physics, with wobbly aim">Lorenz: <span>…</span></div>
      <button class="info-btn" type="button" aria-label="How Acorn Alley works">i</button>
      <div class="card">
        <p><strong>Honest skee-ball.</strong> Each acorn is a 5.6 cm ball in a cannon-es physics world. Your swipe sets only its speed and line; the hop, the rings and gravity do the rest.</p>
        <p>The score is the hole the acorn really drops into. A slow acorn falls into a hole; a fast one rolls over it. Short rolls that don't clear the hop score 0. No aim assist, no hidden payout.</p>
        <p>The ball-hop comes from Joseph Fourestier Simpson's <a href="${PATENT}" target="_blank" rel="noopener">1908 patent</a>: the ball is "skeed" off a bump like a ski jumper.</p>
        <label class="kids"><input type="checkbox"> Kids' lane (wider 40 and 30 rings, same physics)</label>
      </div>
      <div class="status"></div>
      <div class="meter" aria-hidden="true"><i></i><b class="mark"></b></div>
      <div class="over" hidden>
        <h3>Nine acorns rolled</h3>
        <p class="final"></p>
        <ol class="tops"></ol>
        <button class="again" type="button">Roll again</button>
      </div>`;
    canvas.parentElement.appendChild(el);
    hud = {
      el, pts: el.querySelector('.pts'), acorns: el.querySelector('.acorns'), ghost: el.querySelector('.ghost span'), status: el.querySelector('.status'),
      card: el.querySelector('.card'), meter: el.querySelector('.meter i'), mark: el.querySelector('.meter .mark'), meterBox: el.querySelector('.meter'),
      over: el.querySelector('.over'), final: el.querySelector('.final'), tops: el.querySelector('.tops'), kids: el.querySelector('.kids input'),
    };
    hud.kids.checked = kids;
    const stop = e => e.stopPropagation();
    for (const b of el.querySelectorAll('button, .card, .over, label, input, a')) { b.addEventListener('pointerdown', stop); b.addEventListener('pointerup', stop); }
    el.querySelector('.info-btn').addEventListener('click', () => hud.card.classList.toggle('open'));
    el.querySelector('.again').addEventListener('click', () => newGame());
    hud.kids.addEventListener('change', () => {
      kids = hud.kids.checked; try { localStorage.setItem(KIDS_KEY, kids ? '1' : '0'); } catch { }
      rebuildSim(); newGame();
    });
    renderHud();
  }
  function renderHud() {
    if (!hud.el) return;
    hud.pts.textContent = score;
    let s = ''; for (let i = 0; i < BALLS; i++) s += `<span class="${i < ballsLeft ? 'on' : ''}">🌰</span>`;
    hud.acorns.innerHTML = s;
    hud.meterBox.classList.toggle('show', charging || state === 'aim');
    hud.meter.style.transform = `scaleX(${charging ? charge : (lastRes ? (lastRes.speed - SPEED_MIN) / (SPEED_MAX - SPEED_MIN) : 0)})`;
    hud.mark.style.display = lastRes ? '' : 'none';
    if (lastRes) hud.mark.style.left = `${((lastRes.speed - SPEED_MIN) / (SPEED_MAX - SPEED_MIN)) * 100}%`;
  }
  function setStatus(t) { if (hud.status) hud.status.textContent = t; }
  function emit(final = false) {
    onScore({ score, level: BALLS - ballsLeft, lives: ballsLeft, state, final, best: Math.max(best, score) });
  }

  // ---------------------------------------------------------------- game flow
  function rebuildSim() {
    sim = createSkee(CANNON, { kids });
    if (scene) { buildLane(); }
    startGhost();
  }
  function newGame() {
    sim.clear(); score = 0; ballsLeft = BALLS; rolls = []; lastRes = null; ended = false;
    state = 'aim'; stateT = 0; aimAngle = 0; charge = 0; charging = false;
    if (hud.over) hud.over.hidden = true;
    resetAcorn(); setStatus(kids ? 'Kids\' lane · roll your first acorn' : 'Roll your first acorn'); renderHud(); emit();
  }
  function resetAcorn() {
    sinkFrom = null;
    const p = sim.startPos(aimX); acornMesh.position.set(...p); acornMesh.quaternion.identity(); acornMesh.scale.setScalar(1); acornMesh.visible = ballsLeft > 0;
    updateGuide();
  }
  function roll(speed, angle = aimAngle) {
    if (state !== 'aim' || ended || ballsLeft <= 0) return false;
    speed = Math.max(SPEED_MIN, Math.min(SPEED_MAX, speed));
    sim.roll({ speed, x: aimX, angle });
    state = 'rolling'; stateT = 0; ballsLeft -= 1; charging = false; charge = 0;
    lastRes = { speed, angle };
    setStatus(`${speed.toFixed(1)} m/s`); host.sfx?.('hop'); renderHud(); emit();
    return true;
  }
  function decided(res) {
    score += res.points; rolls.push(res); lastRes = { ...res };
    const words = res.why === 'short' ? 'Too soft: it rolled back' : res.points === 100 ? '100! Corner pocket' : res.points ? `${res.points}` : 'No score';
    setStatus(`${words} · ${res.speed.toFixed(1)} m/s`);
    host.sfx?.(res.points >= 50 ? 'nest' : res.points ? 'blip' : 'hit');
    if (res.why === 'hole') {
      // drop it through the hole: the body leaves the world, the mesh sinks
      const b = sim.acorn.body; sinkFrom = { p: new THREE.Vector3(b.position.x, b.position.y, b.position.z), t: 0 };
      sim.clear();
    }
    state = 'result'; stateT = 0; renderHud(); emit();
  }
  function finishGame() {
    ended = true; state = 'over';
    const rank = table.qualifies(score) ? table.add('YOU', score, BALLS) : -1;
    best = table.best;
    const g = ghost?.done ? ghost.score : null;
    hud.final.textContent = `${score} points${g != null ? (score > g ? ` · you beat Lorenz (${g})!` : score === g ? ` · tied with Lorenz (${g})` : ` · Lorenz got ${g}`) : ''}${rank === 0 ? ' · new best on this device' : ''}`;
    hud.tops.innerHTML = table.list.slice(0, 5).map((e, i) => `<li${i === rank ? ' class="me"' : ''}>${e.s} <small>${e.d}</small></li>`).join('');
    hud.over.hidden = false; acornMesh.visible = false;
    host.sfx?.(score >= 200 ? 'clear' : 'over'); emit(true);
  }

  // Lorenz's ghost: nine rolls on an identical, separate physics lane, with a
  // fixed per-day seed and honest wobble. It runs a few hundred steps per frame.
  function startGhost() {
    const d = new Date(), seed = d.getFullYear() * 400 + d.getMonth() * 32 + d.getDate() + (kids ? 7 : 0);
    let s = seed >>> 0; const rnd = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
    const gauss = () => Math.sqrt(-2 * Math.log(1 - rnd())) * Math.cos(2 * Math.PI * rnd());
    ghost = { sim: createSkee(CANNON, { kids }), left: BALLS, score: 0, done: false, rnd, gauss, rolling: false };
    if (hud.ghost) hud.ghost.textContent = '…';
  }
  function stepGhost(budget) {
    if (!ghost || ghost.done) return;
    for (let i = 0; i < budget; i++) {
      if (!ghost.rolling) {
        if (ghost.left <= 0) { ghost.done = true; ghost.sim.clear(); if (hud.ghost) hud.ghost.textContent = ghost.score; return; }
        ghost.sim.roll({ speed: 3.05 + ghost.gauss() * 0.4, x: ghost.gauss() * 0.06, angle: ghost.gauss() * 0.025 });
        ghost.rolling = true; ghost.left -= 1;
      }
      const r = ghost.sim.step();
      if (r) { ghost.score += r.points; ghost.rolling = false; }
    }
  }

  function step(dt) {
    stateT += dt;
    // keyboard aim and charge
    if (state === 'aim') {
      if (heldL || heldR) { aimX = Math.max(-AIM_X, Math.min(AIM_X, aimX + (heldR - heldL) * 0.35 * dt)); resetAcorn(); }
      if (charging) charge = Math.min(1, charge + dt / 1.6);
    }
    if (state === 'rolling' || (state === 'result' && sim.acorn)) {
      const res = sim.step();
      if (res && state === 'rolling') decided(res);
    } else sim.world.step(STEP);
    if (state === 'result') {
      if (sinkFrom) sinkFrom.t += dt;
      const settleT = lastRes.why === 'short' ? 1.6 : 1.1;
      if (stateT > settleT) {
        sim.clear();
        if (ballsLeft <= 0) finishGame();
        else { state = 'aim'; stateT = 0; resetAcorn(); }
      }
    }
  }
  function syncVisuals() {
    const a = sim.acorn;
    if (a) { acornMesh.position.copy(a.body.position); acornMesh.quaternion.copy(a.body.quaternion); }
    else if (sinkFrom) {
      const k = Math.min(1, sinkFrom.t / 0.45), bq = sim.frame.boardDeg * Math.PI / 180;
      acornMesh.position.set(sinkFrom.p.x, sinkFrom.p.y - Math.cos(bq) * 0.07 * k, sinkFrom.p.z - Math.sin(bq) * 0.07 * k);
      acornMesh.scale.setScalar(1 - 0.6 * k); acornMesh.visible = k < 1;
    }
    updateGuide();
    if (charging) renderHud();
  }

  function loop(now) {
    raf = requestAnimationFrame(loop);
    if (paused) { last = now; return; }
    if (!last) last = now;
    const dt = Math.min(MAX_FRAME, (now - last) / 1000); last = now;
    acc += dt;
    while (acc >= STEP) { step(STEP); acc -= STEP; }
    stepGhost(160);
    stepCamera(dt);
    syncVisuals();
    renderer.render(scene, camera);
  }
  function resize(w, h) {
    if (!camera || !renderer) return;
    camera.aspect = w / Math.max(1, h); placeCamera();
    renderer.setSize(w, h, false);
  }

  // ---------------------------------------------------------------- input
  // swipe: finger x moves the acorn; the last ~90 ms of upward motion sets speed and line
  function swipeSpeed(d, tUp) {
    // velocity over the last ~100 ms of finger motion; if the finger rested for a
    // while before lifting, the acorn was "stopped" and does not roll
    const pts = d.pts, n = pts.length - 1, end = pts[n];
    if (n < 1 || tUp - end.t > 200) return { vy: 0, vx: 0 };
    let i = n; while (i > 0 && end.t - pts[i - 1].t < 100) i--;
    const from = pts[Math.max(0, i - 1)], dtS = Math.max(0.016, (end.t - from.t) / 1000);
    return { vy: (from.y - end.y) / d.h / dtS, vx: (end.x - from.x) / d.h / dtS }; // screens per second
  }
  self.pointer = (type, loc, e) => {
    if (type === 'down') {
      if (state === 'over') return;
      if (state !== 'aim') return;
      drag = { x0: loc.x, ax0: aimX, w: loc.w, h: loc.h, pts: [{ x: loc.x, y: loc.y, t: e?.timeStamp ?? performance.now() }] };
      return;
    }
    if (!drag) return;
    const t = e?.timeStamp ?? performance.now();
    if (type === 'move') {
      drag.pts.push({ x: loc.x, y: loc.y, t }); if (drag.pts.length > 40) drag.pts.shift();
      const rise = drag.pts[0].y - loc.y;
      if (rise < drag.h * 0.05) { aimX = Math.max(-AIM_X, Math.min(AIM_X, drag.ax0 + (loc.x - drag.x0) / drag.w * 0.9)); resetAcorn(); }
      return;
    }
    if (type === 'up') {
      const lastP = drag.pts[drag.pts.length - 1];
      if (Math.hypot(loc.x - lastP.x, loc.y - lastP.y) > 1) drag.pts.push({ x: loc.x, y: loc.y, t });
      const { vy, vx } = swipeSpeed(drag, t), rise = (drag.pts[0].y - loc.y) / drag.h;
      if (vy > 0.45 && rise > 0.06) {
        const speed = 0.7 + vy * 1.2;
        const angle = Math.max(-ANGLE_MAX, Math.min(ANGLE_MAX, Math.atan2(vx, vy) * 0.5));
        roll(speed, angle);
      }
    }
    drag = null;
  };
  self.press = a => {
    if (state === 'over' && (a === 'a' || a === 'tap')) { newGame(); return; }
    if (state !== 'aim') return;
    if (a === 'left' || a === 'right') { if (!self._holding) { aimX = Math.max(-AIM_X, Math.min(AIM_X, aimX + (a === 'right' ? 0.04 : -0.04))); resetAcorn(); } }
  };
  self.hold = (a, down) => {
    self._holding = true;
    if (a === 'left') heldL = down ? 1 : 0;
    if (a === 'right') heldR = down ? 1 : 0;
    if (a === 'down' && down && state === 'aim') { aimAngle = Math.max(-ANGLE_MAX, Math.min(ANGLE_MAX, aimAngle)); }
    if (a === 'a' || a === 'up') {
      if (down && state === 'aim' && !ended) { charging = true; charge = 0; renderHud(); }
      else if (!down && charging) { const sp = SPEED_MIN + charge * (SPEED_MAX - SPEED_MIN); charging = false; roll(sp); }
    }
  };
  self.key = k => {
    if (state !== 'aim') return false;
    if (k === 'q' || k === 'Q' || k === 'e' || k === 'E') { aimAngle = Math.max(-ANGLE_MAX, Math.min(ANGLE_MAX, aimAngle + (k.toLowerCase() === 'e' ? 0.02 : -0.02))); updateGuide(); return true; }
    return false;
  };

  // ---------------------------------------------------------------- lifecycle
  self.init = c => {
    canvas = c;
    setupRenderer();
    scene = new THREE.Scene(); scene.fog = new THREE.Fog(0x0a0e18, 4.5, 9);
    sim = createSkee(CANNON, { kids });
    camera = new THREE.PerspectiveCamera(44, 1, 0.03, 20);
    buildRoom(); buildLane(); acornMesh = buildAcorn(); aimGuide = buildGuide(); buildHud(); startGhost();
    const r = canvas.parentElement.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, quality().dpr);
    resize(Math.max(1, Math.floor(r.width * dpr)), Math.max(1, Math.floor(r.height * dpr)));
    newGame();
    renderer.render(scene, camera);
  };
  self.start = () => { paused = false; last = 0; if (!raf) raf = requestAnimationFrame(loop); host.sfx?.('start'); };
  self.pause = () => { paused = true; };
  self.resume = () => { paused = false; last = 0; };
  self.destroy = () => {
    cancelAnimationFrame(raf); raf = 0;
    hud.el?.remove();
    scene?.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) { const m = o.material; if (m.map) m.map.dispose(); m.dispose?.(); } });
    renderer?.dispose();
    scene = camera = renderer = null; sim = ghost = null;
  };
  self.onScore = fn => { onScore = fn; };
  self.resize = resize;
  Object.defineProperty(self, 'paused', { get() { return paused; } });

  // -------- debug / tests (no effect on play) --------
  function runSeconds(sec) { const n = Math.ceil(sec / STEP); for (let i = 0; i < n; i++) step(STEP); syncVisuals(); }
  self.debug = {
    get state() { return state; }, get score() { return score; }, get ballsLeft() { return ballsLeft; }, get rolls() { return rolls; },
    get aim() { return { x: aimX, angle: aimAngle }; }, get ghost() { return ghost && { done: ghost.done, score: ghost.score, left: ghost.left }; },
    get acorn() { const a = sim.acorn; return a ? { x: a.body.position.x, y: a.body.position.y, z: a.body.position.z, t: a.t } : null; },
    get kids() { return kids; }, get radii() { return sim.radii; },
    roll: (speed, x = aimX, angle = 0) => { aimX = Math.max(-AIM_X, Math.min(AIM_X, x)); resetAcorn(); return roll(speed, angle); },
    runSeconds, newGame, finishGhost: () => stepGhost(1e6),
    render() { renderer.render(scene, camera); },
    camera(k) { camK = Math.max(0, Math.min(1, k)); applyCamera(); },
    get camK() { return camK; },
    screen(x, y, z) { const v = tmpV.set(x, y, z).project(camera); const r = canvas.getBoundingClientRect(); return { x: r.left + (v.x + 1) / 2 * r.width, y: r.top + (1 - v.y) / 2 * r.height }; },
    boardScreen(u, v) { const p = sim.onBoard(u, v, 0); return this.screen(p.x, p.y, p.z); },
    acornScreen() { return this.screen(acornMesh.position.x, acornMesh.position.y, acornMesh.position.z); },
    showResultAt(points) {
      // place a resting acorn over a hole for screenshots (visual only, no score change)
      const h = sim.holes.find(q => q.points === points); if (!h) return null;
      const p = sim.onBoard(h.u, h.v, R); acornMesh.position.set(p.x, p.y, p.z); acornMesh.visible = true; return p;
    },
  };
  return self;
}

export function preview(ctx, w, h, t) {
  ctx.fillStyle = '#140c08'; ctx.fillRect(0, 0, w, h);
  // lane in perspective
  ctx.fillStyle = '#d9a35e';
  ctx.beginPath(); ctx.moveTo(w * 0.2, h); ctx.lineTo(w * 0.8, h); ctx.lineTo(w * 0.6, h * 0.45); ctx.lineTo(w * 0.4, h * 0.45); ctx.closePath(); ctx.fill();
  // board + rings
  ctx.fillStyle = '#4a2c18'; ctx.fillRect(w * 0.3, h * 0.12, w * 0.4, h * 0.33);
  const cx = w / 2, cy = h * 0.3;
  for (const [r, c] of [[0.17, '#1b2452'], [0.125, '#2c4a8a'], [0.08, '#c8323a'], [0.035, '#e8c15a']]) { ctx.fillStyle = c; ctx.beginPath(); ctx.ellipse(cx, cy, w * r, h * r * 0.7, 0, 0, Math.PI * 2); ctx.fill(); }
  ctx.fillStyle = '#ffe08a'; ctx.font = 'bold ' + Math.floor(h * 0.07) + 'px sans-serif'; ctx.textAlign = 'center';
  ctx.fillText('ACORN ALLEY', w / 2, h * 0.09);
  // an acorn rolling up and hopping
  const k = (t * 0.6) % 1, y = h * (0.95 - k * 0.6) - (k > 0.75 ? Math.sin((k - 0.75) / 0.25 * Math.PI) * h * 0.12 : 0);
  ctx.font = Math.floor(h * (0.12 - k * 0.06)) + 'px sans-serif'; ctx.fillText('🌰', w / 2 + Math.sin(t) * w * 0.03, y);
}
