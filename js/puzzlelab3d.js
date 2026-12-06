// The Puzzle Lab in the 3D world: a little lit cottage with three stations out front.
//   chalkboard easel -> sliding puzzle, Santa hat on a stool -> Secret Santa, typewriter desk -> code-breaker.
// Tapping a station (userData.plStation) opens js/puzzlelab.js at that station; tapping the cottage opens the lab.
import * as THREE from 'three';
import { mat, glow, mesh, glowSprite, textSprite, canvasTexture } from './util.js';
import { trackSnowCap } from './seasons.js';

function basic(tex) { const m = new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide }); m.userData.keepGlow = true; return m; }
function prism(w, h, d) {   // a gable roof: triangle w x h, extruded d along z, centred
  const s = new THREE.Shape(); s.moveTo(-w / 2, 0); s.lineTo(w / 2, 0); s.lineTo(0, h); s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false }); g.translate(0, 0, -d / 2); return g;
}
function signTexture() {
  return canvasTexture(640, 160, (c, w, h) => {
    c.fillStyle = '#121a3e'; c.beginPath(); c.roundRect(4, 4, w - 8, h - 8, 26); c.fill();
    c.strokeStyle = '#e8c15a'; c.lineWidth = 8; c.stroke();
    c.font = 'bold 74px Georgia, serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#f6dc8c';
    c.fillText('PUZZLE LAB', w / 2, h / 2 + 4);
    c.fillStyle = '#c8323a'; for (const x of [44, w - 44]) { c.beginPath(); c.arc(x, h / 2, 14, 0, 7); c.fill(); }
  });
}
function boardTexture() {   // the chalkboard: a 3x3 puzzle mid-solve and the big number
  return canvasTexture(512, 400, (c, w, h) => {
    c.fillStyle = '#1d3a2c'; c.fillRect(0, 0, w, h);
    c.strokeStyle = 'rgba(240,240,230,.85)'; c.fillStyle = 'rgba(240,240,230,.92)'; c.lineWidth = 5; c.lineCap = 'round';
    const tiles = [1, 2, 3, 4, 0, 6, 7, 5, 8], x0 = 40, y0 = 50, s = 88;
    c.font = 'bold 56px Georgia, serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
    tiles.forEach((v, i) => { const x = x0 + (i % 3) * s, y = y0 + Math.floor(i / 3) * s; c.strokeRect(x + 4, y + 4, s - 8, s - 8); if (v) c.fillText(v, x + s / 2, y + s / 2 + 3); });
    c.font = 'bold 40px Georgia, serif'; c.fillStyle = '#f6dc8c'; c.fillText('31', 410, 120); c.font = '24px Georgia, serif'; c.fillStyle = 'rgba(240,240,230,.9)';
    c.fillText('moves', 410, 158); c.fillText('at most', 410, 186);
    c.font = 'italic 26px Georgia, serif'; c.fillText('½ can\'t be solved!', 400, 300);
    c.font = '22px Georgia, serif'; c.fillText('avg 21.97', 410, 240);
    c.fillStyle = 'rgba(240,240,230,.5)'; c.fillRect(30, h - 34, 120, 8);
  });
}
function paperTexture() {
  return canvasTexture(256, 320, (c, w, h) => {
    c.fillStyle = '#f4ecd6'; c.fillRect(0, 0, w, h);
    c.font = 'bold 26px Courier New, monospace'; c.fillStyle = '#2a2a3a';
    ['XLJ QBNNTS', 'DBO EHH', 'ZJCC RJ', '', 'THE SECRET', 'IS OUT…'].forEach((l, i) => { c.fillStyle = i >= 4 ? '#b02a30' : '#2a2a3a'; c.fillText(l, 22, 48 + i * 40); });
  });
}

export function buildPuzzleLab(g) {
  const lab = g;   // stations sit straight on the place so each one becomes its own walk blocker
  const wall = mat(0xc9a77a), trim = mat(0x3a2618), roofM = mat(0x1e2652), gold = mat(0xe8c15a, { metalness: 0.6, roughness: 0.35 });
  // ---------- the cottage ----------
  const house = new THREE.Group(); house.position.set(0, 0, -2.4); lab.add(house);
  mesh(new THREE.BoxGeometry(4.4, 0.3, 3.4), mat(0x6b6680), 0, 0.15, 0, house);   // stone footing
  mesh(new THREE.BoxGeometry(4.2, 2.5, 3.2), wall, 0, 1.55, 0, house);
  for (const x of [-2.1, 2.1]) for (const z of [-1.6, 1.6]) mesh(new THREE.BoxGeometry(0.22, 2.55, 0.22), trim, x, 1.57, z, house);   // corner beams
  mesh(new THREE.BoxGeometry(4.4, 0.18, 0.24), trim, 0, 2.8, 1.62, house);
  const roof = mesh(prism(5.2, 1.9, 4.0), roofM, 0, 2.86, 0, house);
  mesh(new THREE.BoxGeometry(0.16, 0.16, 4.1), gold, 0, 4.78, 0, house);   // gold ridge
  const snow = mesh(prism(5.3, 1.95, 4.06), mat(0xeef2f6), 0, 2.9, 0, house); snow.scale.set(1, 1, 1); snow.visible = false; trackSnowCap(snow);
  // gable front (the triangle above the door) in warm wood, with a round window
  const gable = mesh(prism(4.2, 1.5, 0.08), mat(0x8a6040), 0, 2.88, 1.62, house);
  mesh(new THREE.CircleGeometry(0.34, 18), glow(0xffc87a, 1.6), 0, 3.5, 1.68, house);
  mesh(new THREE.TorusGeometry(0.36, 0.05, 6, 20), trim, 0, 3.5, 1.68, house);
  // door + knob
  mesh(new THREE.BoxGeometry(0.95, 1.7, 0.08), mat(0x4a2c1a), 0, 1.15, 1.62, house);
  mesh(new THREE.SphereGeometry(0.06, 8, 6), gold, 0.3, 1.1, 1.68, house);
  // warm windows with a cross frame
  for (const x of [-1.35, 1.35]) {
    mesh(new THREE.BoxGeometry(0.95, 0.85, 0.05), glow(0xffc87a, 1.4), x, 1.65, 1.62, house);
    mesh(new THREE.BoxGeometry(0.06, 0.85, 0.08), trim, x, 1.65, 1.65, house); mesh(new THREE.BoxGeometry(0.95, 0.06, 0.08), trim, x, 1.65, 1.65, house);
    mesh(new THREE.BoxGeometry(1.1, 0.08, 0.2), trim, x, 1.2, 1.7, house);   // sill
  }
  for (const z of [-0.6, 0.6]) mesh(new THREE.BoxGeometry(0.05, 0.8, 0.75), glow(0xffc87a, 1.2), 2.11, 1.65, z, house);   // side windows
  const winGlow = glowSprite(4.5, 0xffc27a, 0.35); winGlow.position.set(0, 1.7, 2.3); winGlow.raycast = () => {}; house.add(winGlow);
  // chimney
  mesh(new THREE.BoxGeometry(0.55, 1.3, 0.55), mat(0x7a4b3a), 1.3, 4.1, -0.6, house);
  // sign over the door
  const sign = mesh(new THREE.PlaneGeometry(1.9, 0.48), basic(signTexture()), 0, 2.45, 1.72, house);
  house.traverse(o => { o.userData.plStation = 'lab'; });
  // ---------- station 1: chalkboard easel (sliding puzzle) ----------
  const easel = new THREE.Group(); easel.position.set(-2.75, 0, 1.2); easel.rotation.y = 0.45; lab.add(easel);
  for (const s of [-1, 1]) { const leg = mesh(new THREE.BoxGeometry(0.09, 2.1, 0.09), trim, s * 0.62, 1.0, 0.08, easel); leg.rotation.z = s * -0.06; }
  const back = mesh(new THREE.BoxGeometry(0.08, 2.0, 0.08), trim, 0, 0.95, -0.42, easel); back.rotation.x = -0.32;
  mesh(new THREE.BoxGeometry(1.5, 1.18, 0.07), trim, 0, 1.45, 0.12, easel);
  const board = mesh(new THREE.PlaneGeometry(1.38, 1.06), basic(boardTexture()), 0, 1.45, 0.16, easel);
  mesh(new THREE.BoxGeometry(1.4, 0.05, 0.14), trim, 0, 0.86, 0.18, easel);   // chalk ledge
  mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.18, 6), mat(0xf4f4ea), 0.3, 0.9, 0.2, easel).rotation.z = Math.PI / 2;
  easel.traverse(o => { o.userData.plStation = 'slide'; });
  // ---------- station 2: the Santa hat on a stool ----------
  const stool = new THREE.Group(); stool.position.set(0, 0, 1.9); lab.add(stool);
  mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.1, 14), mat(0x7a5532), 0, 0.72, 0, stool);
  for (let i = 0; i < 3; i++) { const a = i / 3 * Math.PI * 2; const leg = mesh(new THREE.CylinderGeometry(0.04, 0.05, 0.72, 6), mat(0x5a3a22), Math.cos(a) * 0.28, 0.36, Math.sin(a) * 0.28, stool); leg.rotation.set(Math.sin(a) * 0.12, 0, -Math.cos(a) * 0.12); }
  const hat = new THREE.Group(); hat.position.y = 0.77; stool.add(hat);
  mesh(new THREE.TorusGeometry(0.33, 0.1, 8, 20), mat(0xf4f0e8), 0, 0.05, 0, hat).rotation.x = Math.PI / 2;
  const cone = mesh(new THREE.ConeGeometry(0.31, 0.75, 16, 3), mat(0xc8323a), 0, 0.45, 0, hat); cone.rotation.z = 0.22; cone.position.x = 0.07;
  mesh(new THREE.SphereGeometry(0.11, 10, 8), mat(0xf4f0e8), 0.22, 0.8, 0, hat);
  // little paper name slips drifting up out of the hat
  const slipM = new THREE.MeshStandardMaterial({ color: 0xf4ecd6, side: THREE.DoubleSide, roughness: 0.9 });
  const slips = []; for (let i = 0; i < 5; i++) { const s = mesh(new THREE.PlaneGeometry(0.22, 0.1), slipM, 0, 1.0, 0, stool); slips.push(s); }
  stool.traverse(o => { o.userData.plStation = 'santa'; });
  // ---------- station 3: typewriter desk (code-breaker) ----------
  const desk = new THREE.Group(); desk.position.set(2.75, 0, 1.2); desk.rotation.y = -0.45; lab.add(desk);
  mesh(new THREE.BoxGeometry(1.5, 0.08, 0.85), mat(0x7a5532), 0, 0.88, 0, desk);
  for (const [x, z] of [[-0.66, -0.34], [0.66, -0.34], [-0.66, 0.34], [0.66, 0.34]]) mesh(new THREE.BoxGeometry(0.08, 0.86, 0.08), mat(0x5a3a22), x, 0.43, z, desk);
  const tw = new THREE.Group(); tw.position.set(-0.1, 0.92, 0.05); desk.add(tw);
  const body = mat(0x1e2652, { metalness: 0.3, roughness: 0.5 });
  const base = mesh(new THREE.BoxGeometry(0.8, 0.18, 0.55), body, 0, 0.09, 0, tw);
  const slope = mesh(new THREE.BoxGeometry(0.8, 0.06, 0.32), body, 0, 0.2, 0.08, tw); slope.rotation.x = 0.35;
  const keyM = mat(0xf4ecd6), keyRing = gold;
  for (let r = 0; r < 3; r++) for (let k = 0; k < 7 - (r === 2 ? 1 : 0); k++) { const key = mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.03, 8), keyM, -0.3 + k * 0.1 + r * 0.03, 0.235 - r * 0.035, 0.2 - r * 0.075, tw); key.rotation.x = 0.35; }
  mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.9, 10), mat(0x15151c), 0, 0.27, -0.16, tw).rotation.z = Math.PI / 2;   // platen
  for (const s of [-1, 1]) mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.04, 10), keyRing, s * 0.47, 0.27, -0.16, tw).rotation.z = Math.PI / 2;
  const paper = mesh(new THREE.PlaneGeometry(0.42, 0.52), basic(paperTexture()), 0, 0.5, -0.22, tw); paper.rotation.x = -0.18;
  // a little desk lamp
  mesh(new THREE.CylinderGeometry(0.1, 0.12, 0.04, 10), gold, 0.55, 0.94, -0.2, desk);
  mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.45, 6), gold, 0.55, 1.16, -0.2, desk);
  const shade = mesh(new THREE.ConeGeometry(0.14, 0.14, 12, 1, true), mat(0x2a6a4a, { side: THREE.DoubleSide }), 0.5, 1.38, -0.15, desk); shade.rotation.z = 0.5;
  mesh(new THREE.SphereGeometry(0.04, 8, 6), glow(0xffe0a0, 2.2), 0.49, 1.34, -0.15, desk);
  const lampGlow = glowSprite(1.2, 0xffd890, 0.5); lampGlow.position.set(0.45, 1.25, -0.1); lampGlow.raycast = () => {}; desk.add(lampGlow);
  desk.traverse(o => { o.userData.plStation = 'cipher'; });
  // ---------- floating labels over the stations ----------
  // low name plaques in front of each station, so they stay clear of Nova's own tag above her head
  const tags = [['Sliding puzzle', easel, 0.75], ['Secret Santa', stool, 0.65], ['Code-breaker', desk, 0.6]].map(([t, obj, z]) => { const s = textSprite(t, { size: 0.26 }); s.position.set(0, 0.32, z); s.userData.y0 = 0.32; s.raycast = () => {}; obj.add(s); return s; });
  // lantern posts by the path
  for (const x of [-2.6, 2.6]) {
    const p = new THREE.Group(); p.position.set(x, 0, -0.45); lab.add(p);
    mesh(new THREE.CylinderGeometry(0.05, 0.07, 1.4, 6), mat(0x1b1b24), 0, 0.7, 0, p);
    mesh(new THREE.BoxGeometry(0.26, 0.3, 0.26), glow(0xffd77a, 2), 0, 1.5, 0, p);
    const s = glowSprite(1.6, 0xffd77a, 0.6); s.position.y = 1.5; s.raycast = () => {}; p.add(s);
  }
  // stepping stones up to the door
  for (let i = 0; i < 2; i++) mesh(new THREE.CylinderGeometry(0.3, 0.32, 0.05, 9), mat(0x8a8496), i ? 0.1 : -0.1, 0.025, -0.25 + i * 0.6, lab);
  const stationPos = { slide: easel, santa: stool, cipher: desk, lab: house };
  return {
    group: lab, stations: stationPos, novaSpot: () => innerWidth < innerHeight ? new THREE.Vector3(-0.9, 0, 4.4) : new THREE.Vector3(4.4, 0, 2.6),   // where Nova waits on arrival: clear of the stations and their plaques in that screen's view
    viewPoint: () => {   // on a wide screen the info panel covers the right, so look a little right of centre to keep all three stations clear of it
      const portrait = innerWidth < innerHeight, dx = portrait ? 0 : 1.9;
      return portrait ? { from: new THREE.Vector3(0, 5.2, 13.5), at: new THREE.Vector3(0, 0.6, 0) } : { from: new THREE.Vector3(dx, 3.6, 11), at: new THREE.Vector3(dx, 1.6, 0) };
    },
    stationWorld(id) { const o = stationPos[id]; if (!o) return null; o.updateMatrixWorld(true); return o.localToWorld(new THREE.Vector3(0, id === 'lab' ? 1.5 : 1.1, 0)); },
    update(t) {
      slips.forEach((s, i) => { const p = (t * 0.22 + i / slips.length) % 1; s.position.set(Math.sin(i * 2.1 + t * 0.5) * 0.25 * p, 1.05 + p * 1.1, Math.cos(i * 1.7 + t * 0.4) * 0.25 * p); s.rotation.set(t + i, t * 0.7 + i, 0); s.material.opacity = 1; s.visible = p < 0.92; });
      tags.forEach((s, i) => { s.position.y = s.userData.y0 + Math.sin(t * 1.5 + i) * 0.02; });
    },
  };
}
