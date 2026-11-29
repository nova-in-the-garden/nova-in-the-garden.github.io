// ACORN ALLEY physics: a skee-ball lane built from plain cannon-es shapes.
// No three.js here, so the same file runs in the browser and in Node tuning
// scripts. CANNON is passed in (the site uses the vendored cannon-es 0.20.0).
//
// Honest rules: the score is read from where the acorn physically comes to
// rest (or drops), using the same ring radii that build the collision lips.
// Nothing nudges the acorn, and there is no payout bank or difficulty knob.
//
// Frame: x across the lane, y up, z toward the player (+z). The player stands
// at z = 0; the lane climbs toward -z.

export const STEP = 1 / 240;
export const R = 0.028;                 // acorn collision radius (a sphere, m)
export const MASS = 0.06;
export const HALF_W = 0.33;             // inner half width of the lane
export const BOARD_HW = 0.40;           // inner half width of the target board (it flares out)
export const LANE_L = 2.2;              // lane length along the slope
export const LANE_DEG = 7;              // lane rise toward the hop
export const HOP_R = 0.32;              // radius of the curved ball-hop
export const HOP_DEG = 40;              // fixed launch angle at the top of the hop
export const BOARD_DEG = 24;            // target board tilt
export const BOARD_L = 1.05;            // board length (up-slope)
export const BOARD_DROP = 0.045;        // board front edge sits this far below the hop lip
export const RING_V = 0.45;             // ring centre, measured up the board
export const LIP_H = 0.042, LIP_T = 0.008;
export const RADII = { 50: 0.05, 40: 0.13, 30: 0.21, 20: 0.29 };
export const RADII_KIDS = { 50: 0.05, 40: 0.15, 30: 0.225, 20: 0.30 };
export const CORNERS = [{ u: -0.28, v: 0.92, r: 0.05 }, { u: 0.28, v: 0.92, r: 0.05 }];
export const START_S = 0.06;            // where the acorn is set down, along the lane
export const AIM_X = 0.24;              // how far left/right you can set the acorn
export const SPEED_MIN = 1.2, SPEED_MAX = 5.6;
export const ANGLE_MAX = 0.12;          // radians of sideways line
export const BALLS = 9;
export const HOLE_R = 0.034;            // scoring holes at the low point of each ring
export const HOLE_SPEED = 1.1;          // a faster acorn rolls over a hole instead of dropping in
export const TROUGH_V = 0.075;          // the long "10" trough along the front lip

const D = Math.PI / 180;

export function createSkee(CANNON, { kids = false } = {}) {
  const radii = kids ? RADII_KIDS : RADII;
  const world = new CANNON.World({ gravity: new CANNON.Vec3(0, -9.82, 0) });
  world.broadphase = new CANNON.NaiveBroadphase();
  world.solver.iterations = 14;
  world.allowSleep = false;

  const wood = new CANNON.Material('wood');
  const lip = new CANNON.Material('lip');
  const glass = new CANNON.Material('glass');
  const acornMat = new CANNON.Material('acorn');
  const cm = (a, friction, restitution) => world.addContactMaterial(new CANNON.ContactMaterial(a, acornMat, {
    friction, restitution, contactEquationStiffness: 1e8, contactEquationRelaxation: 3, frictionEquationStiffness: 1e8,
  }));
  cm(wood, 0.35, 0.18);
  cm(lip, 0.06, 0.3);   // varnished ring lips are slick
  cm(glass, 0.1, 0.35);

  const stat = new CANNON.Body({ mass: 0, type: CANNON.Body.STATIC });
  const geom = [];   // for the renderer: every collision box, exactly as built
  const qb = new CANNON.Quaternion();
  const X = new CANNON.Vec3(1, 0, 0), Y = new CANNON.Vec3(0, 1, 0);
  function box(kind, hx, hy, hz, pos, quat, mat = wood) {
    const s = new CANNON.Box(new CANNON.Vec3(hx, hy, hz)); s.material = mat;
    stat.addShape(s, new CANNON.Vec3(pos.x, pos.y, pos.z), quat.clone());
    geom.push({ kind, half: [hx, hy, hz], pos: [pos.x, pos.y, pos.z], quat: [quat.x, quat.y, quat.z, quat.w] });
  }
  const tiltX = deg => { const r = new CANNON.Quaternion(); r.setFromAxisAngle(X, deg * D); return r; };
  const dirAt = deg => new CANNON.Vec3(0, Math.sin(deg * D), -Math.cos(deg * D));      // up the slope
  const nrmAt = deg => new CANNON.Vec3(0, Math.cos(deg * D), Math.sin(deg * D));       // surface normal
  const TH = 0.04; // surface thickness

  // ---- lane: from a little behind the player to the foot of the hop
  const laneD = dirAt(LANE_DEG), laneN = nrmAt(LANE_DEG);
  const s0 = -0.22, s1 = LANE_L;
  const laneMid = laneD.scale((s0 + s1) / 2).vsub(laneN.scale(TH / 2));
  box('lane', HALF_W, TH / 2, (s1 - s0) / 2, laneMid, tiltX(LANE_DEG));
  const S = laneD.scale(LANE_L); // foot of the hop (lane surface)

  // ---- ball-hop: a concave arc from the lane angle up to HOP_DEG, as thin boxes
  const C = S.vadd(laneN.scale(HOP_R));
  const N = 12, dDeg = (HOP_DEG - LANE_DEG) / N;
  for (let i = 0; i < N; i++) {
    const a = LANE_DEG + dDeg * (i + 0.5);
    const p = C.vsub(nrmAt(a).scale(HOP_R)).vsub(nrmAt(a).scale(TH / 2));
    const len = HOP_R * dDeg * D;
    box('hop', HALF_W, TH / 2, len / 2 + 0.002, p, tiltX(a));
  }
  const E = C.vsub(nrmAt(HOP_DEG).scale(HOP_R)); // hop lip (surface point)

  // ---- board: tilted, front edge right under the hop lip
  const bD = dirAt(BOARD_DEG), bN = nrmAt(BOARD_DEG), bQ = tiltX(BOARD_DEG);
  const O = new CANNON.Vec3(0, E.y - BOARD_DROP, E.z - 0.012);
  const onBoard = (u, v, h = 0) => new CANNON.Vec3(u, O.y + bD.y * v + bN.y * h, O.z + bD.z * v + bN.z * h);
  box('board', BOARD_HW, TH / 2, BOARD_L / 2, onBoard(0, BOARD_L / 2, -TH / 2), bQ);
  // a riser under the hop lip so nothing falls into the seam
  box('riser', BOARD_HW, 0.06, 0.012, new CANNON.Vec3(0, E.y - 0.08, E.z - 0.006), new CANNON.Quaternion());
  // front catch lip (keeps "10" acorns on the board)
  box('frontlip', BOARD_HW, 0.012, LIP_T / 2, onBoard(0, 0.02, 0.012), bQ, lip);

  // ring lips: segmented boxes in board space
  function ring(kind, uc, vc, r, segs) {
    // outer faces meet exactly at each joint (no little notches for an acorn to sit in)
    const half = (r + LIP_T / 2) * Math.tan(Math.PI / segs);
    for (let k = 0; k < segs; k++) {
      const phi = Math.PI / 2 + 0.035 + k / segs * Math.PI * 2 + Math.PI / segs; // a joint sits just off the top (hand-built, not perfectly symmetric)
      const u = uc + r * Math.cos(phi), v = vc + r * Math.sin(phi);
      // tangent in board plane at angle phi: (-sin phi) along u, (cos phi) along v (v = -local z)
      qb.setFromAxisAngle(Y, Math.atan2(Math.cos(phi), -Math.sin(phi)));
      const qq = bQ.mult(qb);
      box(kind, half, LIP_H / 2, LIP_T / 2, onBoard(u, v, LIP_H / 2), qq, lip);
    }
  }
  const segsFor = r => Math.max(14, Math.round(r * 120));
  for (const k of [50, 40, 30, 20]) ring('ring' + k, 0, RING_V, radii[k], segsFor(radii[k]));
  for (const c of CORNERS) ring('ring100', c.u, c.v, c.r, 16);

  // ---- enclosure: glass side walls (narrow along the lane, wider at the board), back wall, glass roof
  const top = onBoard(0, BOARD_L, 0);
  const zBack = top.z - 0.01, zFront = 0.25, zFlare = O.z + 0.02;
  const I = new CANNON.Quaternion();
  for (const s of [-1, 1]) {
    box('side', 0.015, 0.33, (zFront - zFlare) / 2, new CANNON.Vec3(s * (HALF_W + 0.015), 0.23, (zFront + zFlare) / 2), I, glass);
    box('side', 0.015, 0.62, (zFlare - zBack) / 2, new CANNON.Vec3(s * (BOARD_HW + 0.015), 0.5, (zFlare + zBack) / 2), I, glass);
    box('step', (BOARD_HW - HALF_W) / 2 + 0.015, 0.62, 0.015, new CANNON.Vec3(s * (HALF_W + BOARD_HW) / 2, 0.5, zFlare + 0.015), I, glass);
  }
  box('back', BOARD_HW + 0.04, 0.45, 0.02, new CANNON.Vec3(0, top.y + 0.25, zBack - 0.02), I);
  box('roof', BOARD_HW + 0.04, 0.01, (zFlare - zBack) / 2 + 0.03, new CANNON.Vec3(0, top.y + 0.42, (zFlare + zBack) / 2), I, glass);
  box('backstop', HALF_W + 0.04, 0.06, 0.02, new CANNON.Vec3(0, 0.03, zFront + 0.02), I);
  world.addBody(stat);

  // ---- board-space helpers
  function toBoard(p) {
    const rel = new CANNON.Vec3(p.x - O.x, p.y - O.y, p.z - O.z);
    return { u: rel.x, v: rel.dot(bD), h: rel.dot(bN) };
  }
  function regionAt(p) {
    const b = toBoard(p);
    if (b.v > -0.01 && b.v < BOARD_L + 0.05 && b.h > -0.02 && b.h < 0.5) {
      for (const c of CORNERS) if (Math.hypot(b.u - c.u, b.v - c.v) < c.r) return 100;
      const d = Math.hypot(b.u, b.v - RING_V);
      if (d < radii[50]) return 50; if (d < radii[40]) return 40; if (d < radii[30]) return 30; if (d < radii[20]) return 20;
      return 10;
    }
    return 0;
  }

  // ---- acorns
  let acorn = null;
  function roll({ speed, x = 0, angle = 0 }) {
    if (acorn) { world.removeBody(acorn.body); acorn = null; }
    speed = Math.max(SPEED_MIN, Math.min(SPEED_MAX, speed));
    x = Math.max(-AIM_X, Math.min(AIM_X, x));
    angle = Math.max(-ANGLE_MAX, Math.min(ANGLE_MAX, angle));
    const body = new CANNON.Body({ mass: MASS, material: acornMat, shape: new CANNON.Sphere(R), linearDamping: 0.01, angularDamping: 0.02 });
    const p = laneD.scale(START_S).vadd(laneN.scale(R + 0.0005));
    body.position.set(x, p.y, p.z);
    // velocity along the lane, turned by the line angle
    const v = new CANNON.Vec3(Math.sin(angle) * speed, laneD.y * Math.cos(angle) * speed, laneD.z * Math.cos(angle) * speed);
    body.velocity.copy(v);
    // already rolling (no skid): w = (n x v) / R, so the contact point is at rest
    const w = laneN.cross(v).scale(1 / R); body.angularVelocity.copy(w);
    world.addBody(body);
    acorn = { body, t: 0, still: 0, maxV: 0, flew: false, done: false, result: null, speed, x, angle };
    return acorn;
  }

  // advance one fixed step; returns a result object once the acorn is decided
  function step() {
    world.step(STEP);
    const a = acorn; if (!a || a.done) return null;
    a.t += STEP;
    const b = a.body, p = b.position, sp = b.velocity.length();
    const bp = toBoard(p);
    if (bp.v > 0.02 && bp.h > -0.01) a.flew = true;
    a.maxV = Math.max(a.maxV, bp.v);
    a.still = sp < 0.02 ? a.still + STEP : 0;
    let res = null;
    // scoring holes: an acorn that is on the board surface, over a hole and slow enough drops in
    if (a.flew && bp.h < R + 0.012 && sp < HOLE_SPEED) {
      if (bp.v < TROUGH_V && bp.v > 0) res = { points: 10, why: 'hole' };
      else for (const H of holes) if (Math.hypot(bp.u - H.u, bp.v - H.v) < HOLE_R) { res = { points: H.points, why: 'hole' }; break; }
    }
    if (res) { /* decided */ }
    else if (p.y < -0.5 || !Number.isFinite(p.y)) res = { points: 0, why: 'lost' };
    else if (!a.flew && b.velocity.z > 0.05 && a.t > 0.25) res = { points: 0, why: 'short' };
    else if (!a.flew && a.still > 0.4) res = { points: 0, why: 'short' };
    else if (a.flew && a.still > 0.8) res = { points: regionAt(p), why: 'rest' };
    else if (a.t > 10) res = { points: regionAt(p), why: 'timeout' };
    if (res) {
      a.done = true; a.result = { ...res, pos: [p.x, p.y, p.z], t: +a.t.toFixed(2), at: toBoard(p), speed: a.speed, x: a.x, angle: a.angle, peakV: +a.maxV.toFixed(3) };
      return a.result;
    }
    return null;
  }
  function clear() { if (acorn) { world.removeBody(acorn.body); acorn = null; } }

  // the low point of each scoring ring, where its hole is drawn
  function holeFor(points, u = 0) {
    if (points === 100) { const c = CORNERS[u < 0 ? 0 : 1]; return { u: c.u, v: c.v - c.r + R * 0.9 }; }
    if (points === 10) return { u, v: 0.02 + R + 0.01 };
    const inner = { 50: 0, 40: radii[50], 30: radii[40], 20: radii[30] }[points];
    return { u: 0, v: RING_V - (inner + radii[points]) / 2 };
  }

  const holes = [50, 40, 30, 20].map(points => ({ points, ...holeFor(points) }))
    .concat(CORNERS.map(c => ({ points: 100, ...holeFor(100, c.u) })));

  return {
    world, geom, holes, step, roll, clear, regionAt, toBoard, holeFor, onBoard, radii, kids,
    get acorn() { return acorn; },
    frame: { O: [O.x, O.y, O.z], E: [E.x, E.y, E.z], boardDeg: BOARD_DEG, laneDeg: LANE_DEG, top: [top.x, top.y, top.z], zBack, zFront, zFlare },
    startPos(x = 0) { const p = laneD.scale(START_S).vadd(laneN.scale(R + 0.0005)); return [x, p.y, p.z]; },
  };
}
