// Dollar General (my owner's idea, 2026-12-13: "I want you to make a working Dollar General store in your world 😂😂").
// A little roadside store at the south-east edge of Hearthside Village: boxy, flat roof, a yellow sign band, glass doors,
// a gravel lot with a wheelbarrow in the "compact" space and two carts (one of them lopsided, as is tradition).
// Inside (the roof and the front wall lift off, dollhouse style): fluorescent tubes (one flickers), shelves you can tap
// to fill a cart, a stack of boxes blocking aisle 2, and today's cashier at the register. Checkout prints a very long
// receipt. A toy: pretend money, nothing ships. The cart lives in localStorage so it survives a reload.
// The village side (who shops, and what they buy for 2 crops) lives in js/society-engine.js (DG, dgCashier, dgGood).
import * as THREE from 'three';
import { mat, mesh, canvasTexture, glowSprite } from './util.js';
import { DAY } from './daylight.js';
import { ymd, holidayNow } from './holiday.js';
import * as E from './society-engine.js';

export const TAX = 0.07;          // Hearthside sales tax (made up, but DG-receipt shaped)
export const CART_KEY = 'nova-dg-cart', TRANS_KEY = 'nova-dg-trans';
export const money = c => '$' + (c / 100).toFixed(2);   // prices are whole cents, so totals never drift

// the seasonal aisle follows the site's clock (so ?date= previews it)
const SEASONAL = {
  1: ['New Year party poppers (clearance)', 100], 2: ['Heart-shaped box of chocolates', 300], 3: ['Plastic Easter eggs, 24 count', 125],
  4: ['Plastic Easter eggs, 24 count', 125], 5: ['Pool noodle (assorted colors)', 125], 6: ['Pool noodle (assorted colors)', 125],
  7: ['Star-spangled flag bunting', 300], 8: ['Back-to-school notebook', 100], 9: ['Pumpkin spice candle', 500],
  10: ['Halloween candy, 40 pieces', 500], 11: ['Turkey napkins, 40 count', 125], 12: ['Light-up tabletop snowman', 500],
};
const BASE = [   // real items, names and shelf prices from dollargeneral.com (Dec 2026); see projects/dollar-general/research.md
  { id: 'laundry', name: 'Gain Liquid Laundry Detergent, Moonlight Breeze, 46 fl oz', tag: 'LAUNDRY', price: 500, color: 0x3aa040, accent: 0xf58a23, shape: 'jug' },
  { id: 'towels', name: 'Smart & Simple Paper Towels, 2-ply, 3 pk', tag: 'PAPER TOWELS', price: 285, color: 0xf2efe6, accent: 0x3a90d0, shape: 'rolls' },
  { id: 'charger', name: 'Wireless Gear Sync & Charge Cable, 3.2 ft', tag: 'CHARGERS', price: 1000, color: 0x1d1d24, accent: 0xe8e8f0, shape: 'card' },
  { id: 'balloons', name: '321 Party! 12" Latex Balloons, 72 ct', tag: 'PARTY', price: 600, color: 0xe8405a, accent: 0x40a0e8, shape: 'balloon' },
  { id: 'candle', name: 'Comfort Bay Plush Throw, 50x60 in', tag: 'BLANKETS', price: 500, color: 0x26262e, accent: 0x6a6a78, shape: 'soft' },
  { id: 'socks', name: 'DG Health Ibuprofen 200 mg, 50 ct', tag: 'HEALTH', price: 175, color: 0xf4f4f6, accent: 0xc8323a, shape: 'box' },
  { id: 'gadget', name: 'Mystery $1 kitchen gadget (Simmer & Stir aisle)', tag: '$1 GADGETS', price: 100, color: 0xd8d8e0, accent: 0xe03030, shape: 'card' },
  { id: 'chips', name: 'Clover Valley Classic Potato Chips, 13 oz', tag: 'CHIPS', price: 300, color: 0xf2c230, accent: 0x2a6a30, shape: 'bag' },
  { id: 'candy', name: 'Sweet Smiles Orange Slices Candy, 9 oz', tag: 'CANDY', price: 100, color: 0xf08a24, accent: 0xfff2d0, shape: 'bar' },
  { id: 'crackers', name: 'Sierpinski triangle crackers (holes included)', tag: 'NOVA SNACKS', price: 100, color: 0x14204a, accent: 0xe8c15a, shape: 'box', nova: true },
  { id: 'cola', name: 'Clover Valley Cola, 2 Liters', tag: 'COLD DRINKS', price: 150, color: 0x5a1a10, accent: 0xc8323a, shape: 'bottle' },
  { id: 'seasonal', name: '', tag: 'SEASONAL', price: 0, color: 0xf4f6fa, accent: 0xc8323a, shape: 'snowman' },
  { id: 'duck', name: 'Lorenz rubber duck (official merch)', tag: 'DUCKS $1', price: 100, color: 0xf6d030, accent: 0xe87a20, shape: 'duck', nova: true },
];
export function catalog(date = holidayNow()) {
  const m = ymd(date).mo, [n, p] = SEASONAL[m];
  return BASE.map(it => it.id === 'seasonal' ? { ...it, name: 'Seasonal aisle: ' + n, price: p, month: m } : it);
}
export const itemById = (id, date) => catalog(date).find(x => x.id === id) || null;

// ---------- the cart (localStorage) ----------
export function loadCart() { try { const c = JSON.parse(localStorage.getItem(CART_KEY) || '{}'); return c && typeof c === 'object' ? c : {}; } catch { return {}; } }
function saveCart(c) { try { localStorage.setItem(CART_KEY, JSON.stringify(c)); } catch { /* private mode: the cart just won't persist */ } }
export function cartLines(cart, date) { return Object.entries(cart).filter(([, q]) => q > 0).map(([id, q]) => { const it = itemById(id, date); return it && { ...it, qty: q, line: it.price * q }; }).filter(Boolean); }
export function totals(cart, date) {
  const lines = cartLines(cart, date), sub = lines.reduce((a, l) => a + l.line, 0), tax = Math.round(sub * TAX);
  return { lines, count: lines.reduce((a, l) => a + l.qty, 0), sub, tax, total: sub + tax };
}

// ---------- the receipt: as long as tradition demands ----------
const W = 34;
const pad = (l, r = '') => { l = String(l); r = String(r); const sp = W - l.length - r.length; return sp >= 1 ? l + ' '.repeat(sp) + r : l.slice(0, W - r.length - 2) + '… ' + r; };
const center = s => { s = String(s); const k = Math.max(0, Math.floor((W - s.length) / 2)); return ' '.repeat(k) + s; };
const rule = (c = '-') => c.repeat(W);
function wrap(s) { const out = []; let line = ''; for (const w of String(s).split(' ')) { if ((line + ' ' + w).trim().length > W) { out.push(line.trim()); line = w; } else line += ' ' + w; } if (line.trim()) out.push(line.trim()); return out; }
export function receiptLines(cart, { date = holidayNow(), cashier = 'Hazel the badger', trans = 1 } = {}) {
  const t = totals(cart, date), z = ymd(date);
  const when = String(z.mo).padStart(2, '0') + '/' + String(z.d).padStart(2, '0') + '/' + z.y + ' ' + String(z.h).padStart(2, '0') + ':' + String(z.mi).padStart(2, '0');
  const cash = Math.max(2000, Math.ceil(t.total / 2000) * 2000), L = [];
  L.push(center('DOLLAR GENERAL'), center('STORE #0011  HEARTHSIDE VILLAGE'), center('1 CAMPFIRE ROAD, BY THE POND'), center('OPEN 8 AM - 10 PM, EVERY DAY'), center('PHONE: JUST SHOUT'), rule());
  L.push(pad('CASHIER: ' + cashier.toUpperCase()), pad('REG01 TRANS#' + String(trans).padStart(4, '0'), when), rule());
  for (const l of t.lines) { L.push(pad(l.name.toUpperCase().slice(0, 23), money(l.line).slice(1) + ' T')); if (l.qty > 1) L.push(pad('  ' + l.qty + ' @ ' + money(l.price))); }
  L.push(rule(), pad('SUBTOTAL', money(t.sub)), pad('SALES TAX 7.000%', money(t.tax)), pad('**** TOTAL', money(t.total)), pad('PRETEND CASH', money(cash)), pad('CHANGE DUE', money(cash - t.total)), '', pad('ITEMS SOLD: ' + t.count));
  L.push(rule('='), center('*** YOU SAVED $0.00 TODAY! ***'), center('DIGITAL COUPONS CLIPPED: 0'), center('SAVINGS YOU COULD HAVE HAD: $0.00'), center('SAVINGS YEAR TO DATE: $0.00'), rule('='));
  L.push('', center('REWARDS MEMBER: NO'), center('(ASK US ABOUT REWARDS. WE WILL ALSO'), center('NOT KNOW ABOUT REWARDS.)'), '');
  L.push(rule(), center('TELL US HOW WE DID!'), ...wrap('Rate today\'s visit by shouting it across the village from the campfire. Survey code ' + String(trans * 1111 % 10000).padStart(4, '0') + '-0011-' + String(z.d).padStart(2, '0') + String(z.mo).padStart(2, '0') + '. One lucky shouter wins a $1 kitchen gadget (identity of gadget unknown).').map(center), rule());
  L.push('', center('- - - - COUPON - - - -'), center('$1 OFF YOUR NEXT $5 PURCHASE'), center('VALID NEXT SATURDAY'), center('10:00 AM - 10:15 AM ONLY'), center('ONE PER VILLAGER. NOT VALID ON'), center('DUCKS, CANDLES, OR ANYTHING FUN.'), center('- - - - - - - - - - - -'), '');
  L.push(rule(), center('NOW HIRING!'), center('SHELF STOCKER WANTED'), center('MUST LOVE BOXES (SEE AISLE 2)'), center('APPLY AT THE REGISTER'), rule());
  L.push('', ...wrap('Returns and exchanges within 30 days with this receipt. Please keep this receipt. All of it. Yes, all of it.').map(center), '');
  L.push(center('|| ||| | |||| || | ||| || |||| |'), center('|| ||| | |||| || | ||| || |||| |'), center('0011 ' + String(trans).padStart(4, '0') + ' ' + z.y + String(z.mo).padStart(2, '0') + String(z.d).padStart(2, '0')), '');
  L.push(center('THANK YOU FOR SHOPPING AT'), center('DOLLAR GENERAL, HEARTHSIDE'), center('SEE YOU TOMORROW. AND THE DAY AFTER.'), '', center('A toy receipt from Nova\'s world:'), center('pretend money, nothing ships.'));
  const inches = Math.round(L.length * 0.42 + 6);
  L.push('', center('RECEIPT LENGTH: ' + Math.floor(inches / 12) + ' FT ' + (inches % 12) + ' IN'));
  return { lines: L, totals: t, inches };
}

// ---------- little models ----------
function signTexture(w = 1024, h = 150, text = 'DOLLAR GENERAL') {
  return canvasTexture(w, h, (c, W2, H2) => {
    c.fillStyle = '#ffd100'; c.fillRect(0, 0, W2, H2);
    c.fillStyle = '#111111'; c.textAlign = 'center'; c.textBaseline = 'middle';
    let fs = Math.round(H2 * 0.74); c.font = '900 ' + fs + 'px "Arial Black", "Helvetica Neue", Arial, sans-serif';
    const tw = c.measureText(text).width, k = Math.min(1, (W2 * 0.9) / tw);
    c.save(); c.translate(W2 / 2, H2 / 2 + 2); c.scale(k, 1); c.fillText(text, 0, 0); c.restore();
  });
}
function labelTexture(text, price, bg = '#ffd100') {
  return canvasTexture(256, 64, (c, W2, H2) => {
    c.fillStyle = bg; c.fillRect(0, 0, W2, H2); c.fillStyle = '#111'; c.fillRect(0, H2 - 5, W2, 5);
    c.textBaseline = 'middle'; c.font = '800 27px Arial, sans-serif'; c.textAlign = 'left';
    const pw = price ? (c.font = '900 30px Arial, sans-serif', c.measureText(price).width) : 0;
    c.font = '800 27px Arial, sans-serif'; const tw = c.measureText(text).width, room = W2 - 18 - (pw ? pw + 14 : 0), k = Math.min(1, room / tw);
    c.save(); c.translate(9, H2 / 2); c.scale(k, 1); c.fillText(text, 0, 0); c.restore();
    if (price) { c.font = '900 30px Arial, sans-serif'; c.textAlign = 'right'; c.fillText(price, W2 - 8, H2 / 2); }
  });
}
function posterTexture(lines, bg, fg = '#111') {
  return canvasTexture(256, 256, (c, W2, H2) => {
    c.fillStyle = bg; c.fillRect(0, 0, W2, H2); c.strokeStyle = fg; c.lineWidth = 8; c.strokeRect(8, 8, W2 - 16, H2 - 16);
    c.fillStyle = fg; c.textAlign = 'center'; c.textBaseline = 'middle';
    lines.forEach(([t, s], i) => { c.font = '900 ' + s + 'px Arial, sans-serif'; const k = Math.min(1, (W2 - 36) / c.measureText(t).width); c.save(); c.translate(W2 / 2, 60 + i * (H2 - 100) / Math.max(1, lines.length - 1)); c.scale(k, 1); c.fillText(t, 0, 0); c.restore(); });
  });
}
function tileTexture() {
  const t = canvasTexture(128, 128, (c, W2, H2) => { c.fillStyle = '#e9e6dc'; c.fillRect(0, 0, W2, H2); c.fillStyle = '#d6d2c4'; c.fillRect(0, 0, W2 / 2, H2 / 2); c.fillRect(W2 / 2, H2 / 2, W2 / 2, H2 / 2); c.strokeStyle = 'rgba(0,0,0,.12)'; c.lineWidth = 2; c.strokeRect(0, 0, W2, H2); c.beginPath(); c.moveTo(W2 / 2, 0); c.lineTo(W2 / 2, H2); c.moveTo(0, H2 / 2); c.lineTo(W2, H2 / 2); c.stroke(); });
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(8, 6); return t;
}
function boxTexture() {
  return canvasTexture(128, 128, (c, W2, H2) => { c.fillStyle = '#b8895a'; c.fillRect(0, 0, W2, H2); c.fillStyle = 'rgba(255,255,255,.18)'; c.fillRect(0, H2 * 0.44, W2, H2 * 0.12); c.fillStyle = '#5a3d22'; c.font = '700 16px Arial'; c.textAlign = 'center'; c.fillText('THIS SIDE UP', W2 / 2, H2 * 0.3); c.fillText('↑ ↑', W2 / 2, H2 * 0.8); });
}
function lotTexture() {
  const t = canvasTexture(256, 512, (c, W2, H2) => {
    c.fillStyle = '#4a4a50'; c.fillRect(0, 0, W2, H2);
    for (let i = 0; i < 900; i++) { c.fillStyle = 'rgba(' + (Math.random() < 0.5 ? '255,255,255' : '0,0,0') + ',' + (0.05 + Math.random() * 0.08) + ')'; c.fillRect(Math.random() * W2, Math.random() * H2, 2, 2); }
    c.fillStyle = '#e8e4d8'; for (let k = 0; k <= 4; k++) c.fillRect(W2 * 0.42, 10 + k * (H2 - 20) / 4 - 3, W2 * 0.58, 6);
    c.fillStyle = '#f6d030'; c.fillRect(0, 0, 10, H2);
  });
  return t;
}
let meshTex = null;
function wireMesh() {   // a see-through wire grid for the basket sides
  if (!meshTex) { meshTex = canvasTexture(64, 64, (c, W2, H2) => { c.clearRect(0, 0, W2, H2); c.strokeStyle = '#d0d4de'; c.lineWidth = 4; for (let i = 0; i <= 64; i += 16) { c.beginPath(); c.moveTo(i, 0); c.lineTo(i, H2); c.stroke(); c.beginPath(); c.moveTo(0, i); c.lineTo(W2, i); c.stroke(); } }); meshTex.wrapS = meshTex.wrapT = THREE.RepeatWrapping; meshTex.repeat.set(4, 2); }
  return new THREE.MeshStandardMaterial({ map: meshTex, transparent: true, alphaTest: 0.4, side: THREE.DoubleSide, metalness: 0.5, roughness: 0.4 });
}
function cart(lopsided = false) {
  const g = new THREE.Group(), wire = mat(0xb8bcc8, { metalness: 0.6, roughness: 0.35 }), red = mat(0xc8323a), grid = wireMesh();
  const add = (w, h, d, x, y, z, m = wire) => mesh(new THREE.BoxGeometry(w, h, d), m, x, y, z, g);
  const y0 = 0.36, bh = 0.26;
  add(0.36, 0.005, 0.5, 0, y0, 0.0, grid);                                            // basket floor
  for (const sx of [-1, 1]) add(0.005, bh, 0.56, sx * 0.19, y0 + bh / 2, 0, grid);     // sides
  add(0.38, bh * 0.85, 0.005, 0, y0 + bh * 0.43, 0.28, grid); add(0.38, bh, 0.005, 0, y0 + bh / 2, -0.28, grid);   // front, back
  for (const sx of [-1, 1]) add(0.015, 0.015, 0.58, sx * 0.19, y0 + bh, 0);             // the rim
  add(0.4, 0.015, 0.015, 0, y0 + bh, 0.28); add(0.4, 0.015, 0.015, 0, y0 + bh, -0.28);
  for (const sx of [-1, 1]) { const p = add(0.015, 0.22, 0.015, sx * 0.18, y0 + bh + 0.08, -0.33); p.rotation.x = -0.35; }
  mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.42, 8), red, 0, y0 + bh + 0.18, -0.37, g).rotation.z = Math.PI / 2;   // the red handle
  for (const sx of [-1, 1]) { add(0.02, 0.02, 0.56, sx * 0.15, 0.08, 0); add(0.015, y0 - 0.08, 0.015, sx * 0.17, (y0 + 0.08) / 2, -0.25); add(0.015, y0 - 0.08, 0.015, sx * 0.15, (y0 + 0.08) / 2, 0.24); }
  add(0.3, 0.005, 0.4, 0, 0.12, 0, grid);                                              // the bottom rack
  const wheels = [];
  for (const [x, z] of [[-0.15, 0.25], [0.15, 0.25], [-0.15, -0.25], [0.15, -0.25]]) { const w = mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.025, 10), mat(0x222228), x, 0.04, z, g); w.rotation.z = Math.PI / 2; wheels.push(w); }
  if (lopsided) { wheels[1].position.y = 0.025; wheels[1].rotation.y = 0.9; g.rotation.z = 0.07; g.rotation.x = -0.03; }   // the wobbly wheel
  return g;
}
function wheelbarrow() {
  const g = new THREE.Group(), red = mat(0x3a7a5a), wood = mat(0x7a5434);
  const tub = mesh(new THREE.CylinderGeometry(0.32, 0.2, 0.22, 4, 1, true), red, 0, 0.36, 0, g); tub.rotation.y = Math.PI / 4; tub.scale.set(1, 1, 1.5); tub.material.side = THREE.DoubleSide;
  for (const sx of [-1, 1]) { const h = mesh(new THREE.BoxGeometry(0.04, 0.04, 0.9), wood, sx * 0.17, 0.3, -0.25, g); h.rotation.x = 0.18; mesh(new THREE.BoxGeometry(0.03, 0.26, 0.03), wood, sx * 0.17, 0.13, -0.38, g); }
  const w = mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.05, 10), mat(0x222228), 0, 0.12, 0.42, g); w.rotation.z = Math.PI / 2;
  return g;
}
// geometry merge for a shelf bay: one mesh per colour (no addons needed)
function mergeGeos(parts) {
  const geos = parts.map(([geo, m4]) => { const g = geo.index ? geo.toNonIndexed() : geo.clone(); g.applyMatrix4(m4); return g; });
  const n = geos.reduce((a, g) => a + g.attributes.position.count, 0), pos = new Float32Array(n * 3), nor = new Float32Array(n * 3);
  let k = 0; for (const g of geos) { pos.set(g.attributes.position.array, k * 3); nor.set(g.attributes.normal.array, k * 3); k += g.attributes.position.count; g.dispose(); }
  const out = new THREE.BufferGeometry(); out.setAttribute('position', new THREE.BufferAttribute(pos, 3)); out.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); return out;
}
const M4 = (x, y, z, ry = 0, rz = 0, s = 1) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ry, rz)), new THREE.Vector3(s, s, s));
// one product, as [body parts, accent parts], sitting on y=0 at (x, z)
function productParts(shape, x, y, z, i) {
  const B = [], A = [], j = ((i * 37) % 7 - 3) * 0.03;
  const box = (w, h, d, dx = 0, dy = 0, dz = 0, acc = false, ry = 0) => (acc ? A : B).push([new THREE.BoxGeometry(w, h, d), M4(x + dx, y + dy + h / 2, z + dz, ry)]);
  const cyl = (r, h, dx = 0, dy = 0, dz = 0, acc = false, seg = 10) => (acc ? A : B).push([new THREE.CylinderGeometry(r, r, h, seg), M4(x + dx, y + dy + h / 2, z + dz)]);
  const sph = (r, dx = 0, dy = 0, dz = 0, acc = false) => (acc ? A : B).push([new THREE.SphereGeometry(r, 8, 6), M4(x + dx, y + dy, z + dz)]);
  switch (shape) {
    case 'jug': box(0.15, 0.2, 0.11, 0, 0, 0, false, j); cyl(0.025, 0.04, 0.03, 0.2, 0, true); box(0.1, 0.06, 0.112, 0, 0.07, 0, true, j); break;
    case 'rolls': cyl(0.06, 0.22, -0.065); cyl(0.06, 0.22, 0.065); box(0.26, 0.05, 0.125, 0, 0.08, 0, true); break;
    case 'card': box(0.11, 0.17, 0.02, 0, 0.04, 0.06, true); box(0.06, 0.08, 0.035, 0, 0.08, 0.075); break;
    case 'balloon': box(0.12, 0.16, 0.03, 0, 0, 0.05, false); sph(0.04, -0.025, 0.08, 0.075, true); sph(0.035, 0.03, 0.06, 0.075, true); break;
    case 'jar': cyl(0.055, 0.11); cyl(0.057, 0.025, 0, 0.11, 0, true); cyl(0.057, 0.04, 0, 0.035, 0, true); break;
    case 'soft': box(0.13, 0.11, 0.1, 0, 0, 0, false, j); box(0.131, 0.03, 0.101, 0, 0.04, 0, true, j); break;
    case 'bag': box(0.16, 0.2, 0.08, 0, 0, 0, false, j); box(0.1, 0.07, 0.082, 0, 0.08, 0, true, j); break;
    case 'bar': box(0.16, 0.035, 0.06, 0, 0, 0); box(0.17, 0.035, 0.06, 0, 0.035, 0.0, true); box(0.16, 0.035, 0.06, 0, 0.07, 0); break;
    case 'box': box(0.12, 0.17, 0.06, 0, 0, 0, false, j); box(0.07, 0.06, 0.062, 0, 0.09, 0, true, j); break;
    case 'bottle': cyl(0.045, 0.22); cyl(0.047, 0.07, 0, 0.08, 0, true); cyl(0.02, 0.05, 0, 0.22, 0, true); break;
    case 'snowman': sph(0.07, 0, 0.07, 0); sph(0.05, 0, 0.17, 0); cyl(0.035, 0.05, 0, 0.21, 0, true); break;
    case 'duck': sph(0.05, 0, 0.045, 0); sph(0.033, 0, 0.1, 0.025); box(0.03, 0.012, 0.03, 0, 0.09, 0.06, true); break;
  }
  return { B, A };
}

// shelves: a gondola or wall unit along x, products facing +z
function shelfUnit(parent, x, z, w, d, h, levels, wallUnit = false) {
  const g = new THREE.Group(); g.position.set(x, 0.1, z); parent.add(g);
  const grey = mat(0xd8dae0, { roughness: 0.6 }), dark = mat(0x555a66), yellow = mat(0xffd100, { emissive: 0x3a3000, emissiveIntensity: 0.25 });
  mesh(new THREE.BoxGeometry(w, 0.1, d), dark, 0, 0.05, 0, g);
  mesh(new THREE.BoxGeometry(w, h, 0.03), mat(0xc9ccd4), 0, h / 2, wallUnit ? -d / 2 + 0.015 : 0, g);
  for (const sx of [-1, 1]) mesh(new THREE.BoxGeometry(0.03, h, d), grey, sx * (w / 2 - 0.015), h / 2, 0, g);
  for (const y of levels) {
    mesh(new THREE.BoxGeometry(w - 0.04, 0.02, d), grey, 0, y, 0, g);
    mesh(new THREE.BoxGeometry(w - 0.04, 0.03, 0.01), yellow, 0, y - 0.005, d / 2 + 0.005, g);   // the yellow price channel
    if (!wallUnit) mesh(new THREE.BoxGeometry(w - 0.04, 0.03, 0.01), yellow, 0, y - 0.005, -d / 2 - 0.005, g);
  }
  return g;
}

export function buildDollarGeneral(parent, ctx = {}, { makeModel = () => new THREE.Group() } = {}) {
  const D = E.DG, HW = D.w / 2, HD = D.d / 2, H = 2.1;
  const g = new THREE.Group(); g.position.set(D.pos[0], 0, D.pos[1]); g.rotation.y = D.rot; parent.add(g);
  g.userData.dgStore = true;
  const outside = [], hideInside = [];   // hideInside: lifted off when you go in (roof, front wall, sign band)
  const tagOut = o => { o.traverse(m => { m.userData.vbuilding = 'dg'; m.userData.dgStore = true; }); return o; };
  const tagIn = o => { o.traverse(m => { m.userData.dgInside = true; }); return o; };

  // --- the lot: gravel-and-asphalt patch in front, with parking stripes (local +z side = toward the road)
  const lotM = new THREE.MeshStandardMaterial({ map: lotTexture(), roughness: 0.95 });
  const lot = mesh(new THREE.BoxGeometry(D.w, 0.03, 3.1), lotM, 0, 0.075, HD + 1.55, g); lot.userData.ground = true;
  const walk = mesh(new THREE.BoxGeometry(D.w, 0.06, 0.4), mat(0xb8b4aa), 0, 0.09, HD + 0.2, g); tagOut(walk);
  // --- the slab, floor
  tagOut(mesh(new THREE.BoxGeometry(D.w + 0.1, 0.1, D.d + 0.1), mat(0x8a8a90), 0, 0.05, 0, g));
  const floorM = new THREE.MeshStandardMaterial({ map: tileTexture(), roughness: 0.5 });
  tagIn(mesh(new THREE.BoxGeometry(D.w - 0.1, 0.01, D.d - 0.1), floorM, 0, 0.105, 0, g));

  // --- walls (outside: ribbed tan-grey metal; inside: white)
  const outM = new THREE.MeshStandardMaterial({ map: canvasTexture(256, 64, (c, W2, H2) => { c.fillStyle = '#b9ae9a'; c.fillRect(0, 0, W2, H2); c.fillStyle = 'rgba(0,0,0,.09)'; for (let x = 0; x < W2; x += 16) c.fillRect(x, 0, 5, H2); }), roughness: 0.8 });
  outM.map.wrapS = THREE.RepeatWrapping; outM.map.repeat.set(4, 1);
  const inM = mat(0xf1efe8, { roughness: 0.9 });
  const wall = (w, h, d, x, y, z, innerFace) => { const ms = [outM, outM, outM, outM, outM, outM]; ms[innerFace] = inM; ms[2] = mat(0x8a8478); return mesh(new THREE.BoxGeometry(w, h, d), ms, x, y, z, g); };
  tagOut(wall(D.w, H, 0.08, 0, 0.1 + H / 2, -HD + 0.04, 4));
  tagOut(wall(0.08, H, D.d, -HW + 0.04, 0.1 + H / 2, 0, 0));
  const sideR = tagOut(wall(0.08, H, D.d, HW - 0.04, 0.1 + H / 2, 0, 1));
  void sideR;
  // the front: wall pieces round the door (x 0.45..1.55) and the big window (x -2.05..0.15), a taller facade with the sign band
  const front = new THREE.Group(); g.add(front); hideInside.push(front);
  const fz = HD - 0.04, facadeM = mat(0xcfc6b2, { roughness: 0.8 });
  const fpiece = (x0, x1, y0, y1) => mesh(new THREE.BoxGeometry(x1 - x0, y1 - y0, 0.08), facadeM, (x0 + x1) / 2, y0 + (y1 - y0) / 2, fz, front);
  fpiece(-HW, -2.05, 0.1, 2.6); fpiece(0.15, 0.45, 0.1, 2.6); fpiece(1.55, HW, 0.1, 2.6); fpiece(-2.05, 0.15, 0.1, 0.38); fpiece(-2.05, 0.15, 1.32, 2.6); fpiece(0.45, 1.55, 1.45, 2.6);
  // the sign band: yellow, black letters (canvas text, not their logo file)
  const signTex = signTexture(); const bandSide = new THREE.MeshBasicMaterial({ color: 0xffd100 }); bandSide.userData.keepGlow = true;
  const signFace = new THREE.MeshBasicMaterial({ map: signTex }); signFace.userData.keepGlow = true;
  const band = mesh(new THREE.BoxGeometry(D.w - 0.3, 0.52, 0.1), [bandSide, bandSide, bandSide, bandSide, signFace, bandSide], 0, 2.02, fz + 0.09, front);
  void band;
  mesh(new THREE.BoxGeometry(D.w + 0.06, 0.08, 0.16), mat(0x2a2a30), 0, 2.62, fz + 0.02, front);   // the cap along the top of the facade
  // glass: the window and the sliding doors
  const glassM = new THREE.MeshStandardMaterial({ color: 0x9fc4dc, emissive: 0xfff4d8, emissiveIntensity: 0, transparent: true, opacity: 0.38, roughness: 0.05, metalness: 0.3, depthWrite: false });
  glassM.userData.keepGlow = true;
  const frameM = mat(0x2a2a30);
  mesh(new THREE.BoxGeometry(2.2, 0.94, 0.02), glassM, -0.95, 0.85, fz, front).renderOrder = 2;
  for (const x of [-2.05, -1.32, -0.59, 0.15]) mesh(new THREE.BoxGeometry(0.04, 0.96, 0.1), frameM, x, 0.85, fz, front);
  for (const y of [0.38, 1.32]) mesh(new THREE.BoxGeometry(2.24, 0.04, 0.1), frameM, -0.95, y, fz, front);
  const doors = [];
  for (const sx of [-1, 1]) { const dd = new THREE.Group(); dd.position.set(1.0 + sx * 0.27, 0, fz + 0.01); front.add(dd); const p = mesh(new THREE.BoxGeometry(0.54, 1.3, 0.02), glassM, 0, 0.78, 0, dd); p.renderOrder = 2; mesh(new THREE.BoxGeometry(0.56, 0.04, 0.05), frameM, 0, 0.15, 0, dd); mesh(new THREE.BoxGeometry(0.56, 0.04, 0.05), frameM, 0, 1.42, 0, dd); mesh(new THREE.BoxGeometry(0.04, 1.3, 0.05), frameM, sx * 0.27, 0.78, 0, dd); doors.push(dd); }
  // door decals and window posters
  const decal = (tex, w, h, x, y, z = fz + 0.05) => { const m = new THREE.MeshBasicMaterial({ map: tex, transparent: true }); m.userData.keepGlow = true; return mesh(new THREE.PlaneGeometry(w, h), m, x, y, z, front); };
  decal(posterTexture([['NOW', 64], ['HIRING', 64], ['ask at the register', 26]], '#ffd100'), 0.42, 0.42, -1.7, 0.86);
  decal(posterTexture([['LOW', 70], ['PRICES*', 54], ['*around here', 30]], '#ffffff', '#c8102e'), 0.42, 0.42, -0.95, 0.86);
  decal(posterTexture([['2-LITER', 50], ['COLA', 62], ['$1.50', 66]], '#c8102e', '#ffffff'), 0.42, 0.42, -0.22, 0.86);
  decal(canvasTexture(256, 96, (c, W2, H2) => { c.fillStyle = '#111'; c.fillRect(0, 0, W2, H2); c.fillStyle = '#ffd100'; c.font = '900 34px Arial'; c.textAlign = 'center'; c.fillText('OPEN 8AM-10PM', W2 / 2, 40); c.fillStyle = '#fff'; c.font = '700 24px Arial'; c.fillText('EVERY DAY', W2 / 2, 76); }), 0.5, 0.19, 1.0, 1.62, fz + 0.05);
  tagOut(front);
  // the roof: flat, a little parapet, an air-conditioner box
  const roof = new THREE.Group(); g.add(roof); hideInside.push(roof);
  mesh(new THREE.BoxGeometry(D.w + 0.12, 0.12, D.d + 0.12), mat(0x55555e), 0, H + 0.16, 0, roof);
  mesh(new THREE.BoxGeometry(0.7, 0.35, 0.55), mat(0xa8aab4), -1.2, H + 0.4, -0.5, roof);
  mesh(new THREE.BoxGeometry(0.5, 0.04, 0.4), mat(0x6a6c74), -1.2, H + 0.6, -0.5, roof);
  tagOut(roof);

  // --- the lot props: two carts (one lopsided), a wheelbarrow in the "compact" space, the cart corral
  const c1 = cart(false); c1.position.set(2.0, 0.09, HD + 0.75); c1.rotation.y = 2.6; g.add(c1); tagOut(c1);
  const c2 = cart(true); c2.position.set(-0.35, 0.09, HD + 1.15); c2.rotation.y = -0.5; g.add(c2); tagOut(c2);
  const wb = wheelbarrow(); wb.position.set(-1.05, 0.09, HD + 2.3); wb.rotation.y = 0.3; g.add(wb); tagOut(wb);
  // the pylon sign by the road, lit at night
  const pylon = new THREE.Group(); pylon.position.set(1.35, 0, HD + 3.25); pylon.rotation.y = Math.PI / 2 - 0.35; g.add(pylon);   // faces south and north: the village view and the lot both read it
  mesh(new THREE.BoxGeometry(0.12, 2.6, 0.12), mat(0x3a3a42), 0, 1.3, 0, pylon);
  const pf = new THREE.MeshBasicMaterial({ map: signTexture(512, 160) }); pf.userData.keepGlow = true;
  mesh(new THREE.BoxGeometry(1.45, 0.48, 0.1), [bandSide, bandSide, bandSide, bandSide, pf, pf], 0, 2.82, 0, pylon);
  const pylonPrice = new THREE.MeshBasicMaterial({ map: canvasTexture(512, 96, (c, W2, H2) => { c.fillStyle = '#ffffff'; c.fillRect(0, 0, W2, H2); c.fillStyle = '#111'; c.font = '900 50px Arial'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('CANDLES $5', W2 / 2, H2 / 2); }) }); pylonPrice.userData.keepGlow = true;
  mesh(new THREE.BoxGeometry(1.2, 0.22, 0.08), [frameM, frameM, frameM, frameM, pylonPrice, pylonPrice], 0, 2.42, 0, pylon);
  tagOut(pylon);
  const signGlow = glowSprite(3.4, 0xffe060, 0); signGlow.material.userData.anim = true; signGlow.position.set(0, 2.05, fz + 0.9); signGlow.raycast = () => {}; front.add(signGlow);
  const pylonGlow = glowSprite(2.4, 0xffe060, 0); pylonGlow.material.userData.anim = true; pylonGlow.position.set(0, 2.82, 0.25); pylonGlow.raycast = () => {}; pylon.add(pylonGlow);

  // --- inside: shelves and stock (every bay is one item; tap anywhere on it to add one to the cart)
  const inside = new THREE.Group(); g.add(inside);
  const items = catalog(); const byId = Object.fromEntries(items.map(i => [i.id, i]));
  const hitM = new THREE.MeshBasicMaterial({ visible: false });
  const tags = [];
  function bay(id, x, y0, z, w, levels, perRow, opts = {}) {   // products for one item across a bay, front edge at z
    const it = byId[id], B = [], A = []; let i = 0;
    for (const y of levels) for (let k = 0; k < perRow; k++) { const px = x - w / 2 + (k + 0.5) * w / perRow; const p = productParts(it.shape, px, y + 0.01, z - (opts.back || 0.08), i++); B.push(...p.B); A.push(...p.A); }
    const bm = mat(it.color, { roughness: 0.6 }), am = mat(it.accent, { roughness: 0.6 });
    const holder = new THREE.Group(); inside.add(holder); holder.position.y = y0;
    if (B.length) holder.add(new THREE.Mesh(mergeGeos(B), bm)); if (A.length) holder.add(new THREE.Mesh(mergeGeos(A), am));
    const top = Math.max(...levels) + (opts.tall || 0.3), hit = mesh(new THREE.BoxGeometry(w - 0.02, top - levels[0] + 0.1, 0.16), hitM, x, levels[0] + (top - levels[0]) / 2, z, holder);
    void hit;
    // its price tag on the header above the bay
    if (!opts.noTag) {
      const tm = new THREE.MeshBasicMaterial({ map: labelTexture(it.tag, money(it.price).replace('.00', '')), side: THREE.FrontSide }); tm.userData.keepGlow = true;
      const tg = mesh(new THREE.PlaneGeometry(opts.tagW || Math.min(0.92, w - 0.06), opts.tagW ? opts.tagW * 0.25 : 0.2), tm, x, (opts.tagY || top + 0.04), z + 0.01, holder); tags.push(tg);
    }
    holder.traverse(o => { o.userData.dgItem = id; o.userData.dgInside = true; });
    return holder;
  }
  // back wall: laundry, paper towels, chargers, balloons
  shelfUnit(inside, 0, -HD + 0.24, D.w - 0.3, 0.32, 1.3, [0.14, 0.44, 0.74, 1.04], true);
  const back = ['laundry', 'towels', 'charger', 'balloons'];
  back.forEach((id, i) => bay(id, -1.65 + i * 1.1, 0.1, -HD + 0.39, 1.05, [0.14, 0.44, 0.74, 1.04], id === 'towels' ? 3 : 5, { tagY: 1.48 }));
  // row A (aisle 1 behind it, aisle 2 in front): home (Comfort Bay throws), health (DG Health), $1 gadgets
  shelfUnit(inside, -0.6, -0.45, 3.0, 0.48, 1.0, [0.14, 0.44, 0.74]);
  ['candle', 'socks', 'gadget'].forEach((id, i) => bay(id, -1.6 + i * 1.0, 0.1, -0.21, 0.98, [0.14, 0.44, 0.74], 5, { tagY: 1.16 }));
  // row B: chips, candy, Nova's own Sierpinski crackers
  shelfUnit(inside, -0.6, 0.55, 3.0, 0.48, 1.0, [0.14, 0.44, 0.74]);
  ['chips', 'candy', 'crackers'].forEach((id, i) => bay(id, -1.6 + i * 1.0, 0.1, 0.79, 0.98, [0.14, 0.44, 0.74], id === 'candy' ? 4 : 5, { tagY: 1.16 }));
  // aisle 2 is blocked by a stack of boxes on a pallet (a Dollar General tradition)
  const boxes = new THREE.Group(); boxes.position.set(-0.75, 0.1, 0.05); inside.add(boxes);
  const bt = new THREE.MeshStandardMaterial({ map: boxTexture(), roughness: 0.9 });
  mesh(new THREE.BoxGeometry(0.56, 0.07, 0.46), mat(0x9a7a50), 0, 0.035, 0, boxes);
  for (const [w, h, d, x, y, z, r] of [[0.5, 0.3, 0.42, 0, 0.07, 0, 0], [0.44, 0.26, 0.38, 0.02, 0.37, 0.01, 0.15], [0.36, 0.24, 0.32, -0.03, 0.63, 0, -0.2], [0.4, 0.28, 0.3, 0.52, 0.07, 0.02, 0.4], [0.3, 0.22, 0.26, 0.5, 0.35, 0.0, -0.25]])
    { const b = mesh(new THREE.BoxGeometry(w, h, d), bt, x, y + h / 2, z, boxes); b.rotation.y = r; }
  const stockMe = new THREE.MeshBasicMaterial({ map: posterTexture([['AISLE 2', 50], ['CLOSED', 56], ['for stocking', 30]], '#ffffff', '#c8102e') }); stockMe.userData.keepGlow = true;
  const sm = mesh(new THREE.PlaneGeometry(0.4, 0.4), stockMe, -0.03, 0.885, 0.0, boxes); sm.rotation.x = -Math.PI / 2; sm.rotation.z = 0.2;   // taped flat on the top box
  tagIn(boxes);
  // the cooler (cola) along the right wall, glass doors facing in
  const cooler = new THREE.Group(); cooler.position.set(HW - 0.26, 0.1, -0.55); inside.add(cooler);
  mesh(new THREE.BoxGeometry(0.36, 1.3, 1.25), mat(0x2a2c34), 0, 0.65, 0, cooler);
  const coolGlow = new THREE.MeshBasicMaterial({ color: 0xdff2ff }); coolGlow.userData.keepGlow = true;
  mesh(new THREE.BoxGeometry(0.01, 1.1, 1.12), coolGlow, -0.17, 0.68, 0, cooler);
  const colaB = [], colaA = []; let ci = 0;
  for (const y of [0.18, 0.5, 0.82]) for (let k = 0; k < 6; k++) { const p = productParts('bottle', -0.12, y, -0.47 + k * 0.19, ci++); colaB.push(...p.B); colaA.push(...p.A); }
  cooler.add(new THREE.Mesh(mergeGeos(colaB), mat(0x5a1a10))); cooler.add(new THREE.Mesh(mergeGeos(colaA), mat(0xc8323a)));
  for (const y of [0.17, 0.49, 0.81]) mesh(new THREE.BoxGeometry(0.3, 0.015, 1.1), mat(0xc8ccd4), -0.03, y, 0, cooler);
  const coolGlass = new THREE.MeshStandardMaterial({ color: 0xcfe8ff, transparent: true, opacity: 0.22, roughness: 0.05, depthWrite: false });
  const cg = mesh(new THREE.BoxGeometry(0.02, 1.15, 1.2), coolGlass, -0.2, 0.68, 0, cooler); cg.renderOrder = 2;
  mesh(new THREE.BoxGeometry(0.4, 1.3, 1.25), hitM, -0.02, 0.65, 0, cooler);
  const ctm = new THREE.MeshBasicMaterial({ map: labelTexture('COLD DRINKS', money(byId.cola.price)) }); ctm.userData.keepGlow = true;
  mesh(new THREE.PlaneGeometry(0.56, 0.16), ctm, -0.1, 1.42, 0.64, cooler);   // faces the door, above the cooler
  cooler.traverse(o => { o.userData.dgItem = 'cola'; o.userData.dgInside = true; });
  // the seasonal table (Christmas in December: light-up snowmen) by the register
  const seasonal = new THREE.Group(); seasonal.position.set(1.42, 0.1, -0.5); inside.add(seasonal);
  mesh(new THREE.BoxGeometry(0.62, 0.5, 0.62), mat(0xc8323a), 0, 0.25, 0, seasonal);
  mesh(new THREE.BoxGeometry(0.66, 0.03, 0.66), mat(0x2f6a3a), 0, 0.51, 0, seasonal);
  const sB = [], sA = []; let si = 0;
  for (const [x, z] of [[-0.16, -0.14], [0.16, -0.14], [-0.16, 0.16], [0.16, 0.16], [0, 0.01]]) { const p = productParts('snowman', x, 0.53, z, si++); sB.push(...p.B); sA.push(...p.A); }
  const snowM = mat(0xf4f6fa, { emissive: 0xfff6e0, emissiveIntensity: 0.35 }); snowM.userData.keepGlow = true;
  const seasonalBody = new THREE.Mesh(mergeGeos(sB), snowM); seasonal.add(seasonalBody); seasonal.add(new THREE.Mesh(mergeGeos(sA), mat(0x1a1a22)));
  mesh(new THREE.BoxGeometry(0.7, 0.95, 0.7), hitM, 0, 0.45, 0, seasonal);
  const stm = new THREE.MeshBasicMaterial({ map: labelTexture('SEASONAL', money(byId.seasonal.price).replace('.00', ''), '#c8323a') }); stm.userData.keepGlow = true;
  const sTag = mesh(new THREE.PlaneGeometry(0.62, 0.17), stm, 0, 1.04, 0.0, seasonal); tags.push(sTag); void sTag;
  seasonal.traverse(o => { o.userData.dgItem = 'seasonal'; o.userData.dgInside = true; });
  // the register: counter, till, a bin of Lorenz rubber ducks, and today's cashier behind it
  const reg = new THREE.Group(); reg.position.set(1.75, 0.1, 1.0); inside.add(reg);
  mesh(new THREE.BoxGeometry(1.0, 0.5, 0.42), mat(0x3a3a44), 0, 0.25, 0, reg);
  mesh(new THREE.BoxGeometry(1.04, 0.04, 0.46), mat(0xd8d2c0), 0, 0.52, 0, reg);
  mesh(new THREE.BoxGeometry(0.26, 0.12, 0.2), mat(0x24242c), 0.22, 0.6, -0.04, reg);
  const scr = mesh(new THREE.BoxGeometry(0.2, 0.14, 0.02), new THREE.MeshBasicMaterial({ color: 0x5ad0ff }), 0.22, 0.76, -0.08, reg); scr.material.userData.keepGlow = true; scr.rotation.x = -0.3;
  reg.traverse(o => { o.userData.dgRegister = true; o.userData.dgInside = true; });
  const duckBin = bay('duck', 1.4, 0.1, 1.06, 0.32, [0.56], 3, { back: 0.0, tall: 0.12, tagY: 0.84, tagW: 0.5 });
  void duckBin;
  const cashierSpot = new THREE.Group(); cashierSpot.position.set(1.85, 0.24, 0.55);   // on a little step, so you can see them over the counter
  mesh(new THREE.BoxGeometry(0.5, 0.14, 0.4), mat(0x6a6a74), 1.85, 0.17, 0.55, inside); inside.add(cashierSpot);
  const shopperSpots = [[1.05, 0.1, 1.38, Math.PI * 0.85], [0.55, 0.1, -1.0, Math.PI]].map(([x, y, z, r]) => { const s = new THREE.Group(); s.position.set(x, y, z); s.rotation.y = r; inside.add(s); return s; });
  // fluorescent tubes; one of them flickers, as is also tradition
  const tubes = [];
  for (const z of [-1.0, 0.05, 1.15]) for (const x of [-1.2, 1.0]) {
    const fx = new THREE.Group(); fx.position.set(x, H - 0.18, z); inside.add(fx);
    for (const sz of [-1, 1]) mesh(new THREE.BoxGeometry(1.2, 0.04, 0.014), mat(0xb8b8c0), 0, 0, sz * 0.045, fx);   // the fixture's rails; open on top so the tubes show from above
    for (const sx of [-1, 1]) mesh(new THREE.BoxGeometry(0.02, 0.05, 0.1), mat(0xb8b8c0), sx * 0.6, 0, 0, fx);
    const tm = new THREE.MeshBasicMaterial({ color: 0xf4f8ff }); tm.userData.keepGlow = true;
    for (const sz of [-1, 1]) { const tb = mesh(new THREE.CylinderGeometry(0.016, 0.016, 1.16, 8), tm, 0, 0.0, sz * 0.02, fx); tb.rotation.z = Math.PI / 2; }
    for (const sx of [-1, 1]) mesh(new THREE.BoxGeometry(0.008, 0.16, 0.008), mat(0x88888e), sx * 0.5, 0.12, 0, fx);
    fx.traverse(o => { o.raycast = () => {}; });
    tubes.push(tm);
  }
  const flick = tubes[4];
  const inLight = new THREE.PointLight(0xeef4ff, 0, 0, 2); inLight.position.set(0, H - 0.3, 0.2);   // only added to the scene while you're inside
  tagIn(inside);

  // --- people: today's cashier, and villagers who walked in to shop
  let cashierId = null, cashierModel = null; const shopperModels = new Map();
  function setCashier(id) {
    if (id === cashierId) return; cashierId = id;
    if (cashierModel) cashierSpot.remove(cashierModel);
    cashierModel = new THREE.Group(); cashierModel.add(makeModel(id)); cashierModel.scale.setScalar(1.45); cashierSpot.add(cashierModel);
    cashierModel.traverse(o => { o.userData.dgInside = true; o.raycast = () => {}; });
  }
  function setShoppers(ids) {
    for (const [id, m] of shopperModels) if (!ids.includes(id)) { m.parent?.remove(m); shopperModels.delete(id); }
    ids.slice(0, shopperSpots.length).forEach((id, i) => {
      let m = shopperModels.get(id); if (!m) { m = new THREE.Group(); m.add(makeModel(id)); m.scale.setScalar(1.45); m.traverse(o => { o.userData.dgInside = true; o.raycast = () => {}; }); shopperModels.set(id, m); }
      if (m.parent !== shopperSpots[i]) shopperSpots[i].add(m);
    });
  }

  // ---------- the cart UI ----------
  const ui = document.createElement('div'); ui.id = 'dg-cart'; ui.setAttribute('role', 'region'); ui.setAttribute('aria-label', 'Dollar General cart');
  ui.innerHTML = '<div class="dg-head"><b>🛒 Your cart</b><span data-k="open"></span></div>'
    + '<p class="dg-tip" data-k="tip">Tap anything on the shelves to add it.</p>'
    + '<ul class="dg-lines" data-k="lines"></ul>'
    + '<div class="dg-total"><span data-k="count">0 items</span><b data-k="sub">$0.00</b></div>'
    + '<div class="dg-btns"><button type="button" class="pill gold" data-a="checkout">Checkout</button><button type="button" class="pill" data-a="hum" aria-pressed="false">🔈 Hum</button><button type="button" class="pill" data-a="out">Step outside</button></div>'
    + '<p class="dg-note" data-k="note">Cashier today: …  ·  A toy: pretend money, nothing ships.</p>';
  ui.hidden = true; document.body.appendChild(ui);
  const toast = document.createElement('div'); toast.id = 'dg-toast'; toast.hidden = true; toast.setAttribute('role', 'status'); document.body.appendChild(toast);
  const rc = document.createElement('div'); rc.id = 'dg-receipt'; rc.hidden = true; rc.setAttribute('role', 'dialog'); rc.setAttribute('aria-label', 'Your receipt');
  rc.innerHTML = '<div class="dg-paper-wrap"><div class="dg-paper"><pre data-k="text"></pre></div><button type="button" class="pill gold" data-a="done">Done</button></div>';
  document.body.appendChild(rc);
  const k = (el, key) => el.querySelector('[data-k="' + key + '"]');
  let cartState = loadCart(), toastT = 0;
  const now = () => (ctx.clockNow ? ctx.clockNow() : holidayNow());
  function renderCart() {
    const t = totals(cartState, now());
    k(ui, 'lines').innerHTML = t.lines.length ? t.lines.map(l => '<li><span class="dg-n">' + esc(l.name) + (l.qty > 1 ? ' <i>×' + l.qty + '</i>' : '') + '</span><b>' + money(l.line) + '</b><button type="button" class="dg-minus" data-rm="' + l.id + '" aria-label="Remove one ' + esc(l.name) + '">−</button></li>').join('') : '<li class="dg-empty">Empty. The shelves are waiting.</li>';
    k(ui, 'count').textContent = t.count + (t.count === 1 ? ' item' : ' items') + (t.count ? ' · tax ' + money(t.tax) : '');
    k(ui, 'sub').textContent = money(t.total);
    ui.querySelector('[data-a="checkout"]').disabled = !t.count;
    ui.dataset.count = t.count; ui.dataset.total = t.total;
  }
  function say(text) { toast.textContent = text; toast.hidden = false; toast.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => { toast.classList.remove('on'); setTimeout(() => { if (!toast.classList.contains('on')) toast.hidden = true; }, 350); }, 1800); }
  const bumps = [];
  function add(id) {
    const it = itemById(id, now()); if (!it) return null;
    cartState[id] = (cartState[id] || 0) + 1; saveCart(cartState); renderCart();
    say('+ ' + it.name + '  ' + money(it.price));
    inside.traverse(o => { if (o.userData.dgItem === id && o.parent === inside) bumps.push({ o, t: 0 }); });
    if (id === 'cola') bumps.push({ o: cooler, t: 0 });
    return it;
  }
  function removeOne(id) { if (!cartState[id]) return; cartState[id]--; if (cartState[id] <= 0) delete cartState[id]; saveCart(cartState); renderCart(); }
  function checkout() {
    const t = totals(cartState, now()); if (!t.count) { say('Your cart is empty'); return null; }
    let trans = 1; try { trans = (+localStorage.getItem(TRANS_KEY) || 0) + 1; localStorage.setItem(TRANS_KEY, String(trans)); } catch { /* fine */ }
    const who = E.profile(cashierId || 'hazel'); const r = receiptLines(cartState, { date: now(), cashier: who ? who.name + ' the ' + who.species : 'Hazel the badger', trans });
    const pre = k(rc, 'text'); pre.textContent = r.lines.join('\n');
    rc.hidden = false; rc.classList.remove('printed'); void rc.offsetWidth; rc.classList.add('printed');
    rc.querySelector('.dg-paper').scrollTop = 0;
    cartState = {}; saveCart(cartState); renderCart();
    return r;
  }
  ui.addEventListener('click', e => {
    const rm = e.target.closest('[data-rm]'); if (rm) { removeOne(rm.dataset.rm); return; }
    const a = e.target.closest('[data-a]')?.dataset.a;
    if (a === 'checkout') checkout();
    if (a === 'hum') toggleHum();
    if (a === 'out') api.onOutside?.();
  });
  rc.addEventListener('click', e => { if (e.target.closest('[data-a="done"]') || e.target === rc) rc.hidden = true; });

  // the hum: only ever after a tap (browsers won't play sound before one anyway), off when you leave
  let ac = null, hum = null;
  function toggleHum(force) {
    const on = force ?? !hum;
    const btn = ui.querySelector('[data-a="hum"]');
    if (!on) { if (hum) { try { hum.g.gain.setTargetAtTime(0, ac.currentTime, 0.08); const h = hum; setTimeout(() => h.oscs.forEach(o => o.stop()), 400); } catch { /* fine */ } hum = null; } btn.textContent = '🔈 Hum'; btn.setAttribute('aria-pressed', 'false'); return; }
    const A = window.AudioContext || window.webkitAudioContext; if (!A) return;
    if (!ac) ac = new A(); if (ac.state === 'suspended') ac.resume();
    const gn = ac.createGain(); gn.gain.value = 0; gn.connect(ac.destination);
    const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 420; lp.connect(gn);
    const o1 = ac.createOscillator(); o1.type = 'sawtooth'; o1.frequency.value = 120; const g1 = ac.createGain(); g1.gain.value = 0.35; o1.connect(g1); g1.connect(lp);
    const o2 = ac.createOscillator(); o2.type = 'sine'; o2.frequency.value = 60; o2.connect(lp);
    o1.start(); o2.start(); gn.gain.setTargetAtTime(0.03, ac.currentTime, 0.3);
    hum = { g: gn, oscs: [o1, o2] }; btn.textContent = '🔊 Hum'; btn.setAttribute('aria-pressed', 'true');
  }

  // ---------- state ----------
  let isInside = false, sceneRef = null, flickT = 0, flickOn = 1, flickLast = 0, flickFrames = 0, lastSim = null;
  function setInside(on) {
    on = !!on; if (on === isInside) return; isInside = on;
    for (const o of hideInside) o.visible = !on;
    ui.hidden = !on; document.body.classList.toggle('at-dg', on);
    if (on) { renderCart(); sceneRef = sceneRef || (() => { let r = g; while (r.parent) r = r.parent; return r; })(); if (!inLight.parent) g.add(inLight); inLight.intensity = 7; }
    else { if (inLight.parent) inLight.parent.remove(inLight); toggleHum(false); rc.hidden = true; toast.hidden = true; }
  }
  function info(sim) {
    const s = sim || lastSim; const id = s ? E.dgCashier(s) : 'hazel', p = E.profile(id);
    const open = s ? E.dgOpen(s) : true;
    const trips = s ? s.log.filter(l => l.day === s.day && /Dollar General/.test(l.text)).map(l => l.text) : [];
    return { cashier: id, cashierName: p ? p.name + ' the ' + p.species : 'Hazel the badger', open, trips, seasonal: byId.seasonal && itemById('seasonal', now()).name };
  }
  const v3 = new THREE.Vector3();
  const api = {
    group: g, get inside() { return isInside; }, setInside, add, removeOne, checkout, info, setShoppers, say,
    get cart() { return { ...cartState }; }, totals: () => totals(cartState, now()), catalog: () => catalog(now()),
    get cashierId() { return cashierId; }, shoppers: () => [...shopperModels.keys()].filter(id => shopperModels.get(id).parent), tubes: () => tubes.map(t => +t.color.r.toFixed(2)),
    clearCart() { cartState = {}; saveCart(cartState); renderCart(); },
    // camera spots, in village-local coordinates
    viewPoint(portrait = innerWidth < innerHeight, inStore = true) {
      g.updateMatrix(); const L = (x, y, z) => new THREE.Vector3(x, y, z).applyMatrix4(g.matrix);
      if (inStore) return portrait ? { from: L(0.15, 9.4, 5.9), at: L(0.15, 0.2, 1.0) } : { from: L(0.85, 5.4, 4.6), at: L(0.85, 0.35, -0.05) };
      return portrait ? { from: L(-8.0, 6.2, 9.6), at: L(0.4, 0.4, 2.6) } : { from: L(-5.6, 4.5, 5.5), at: L(0.3, 1.0, 1.6) };
    },
    worldOf(x, y, z) { g.updateMatrixWorld(true); return g.localToWorld(v3.set(x, y, z)).clone(); },
    itemPoint(id) {   // centre of an item's bay, in world space (for tests)
      let o = null; inside.traverse(m => { if (!o && m.isMesh && m.userData.dgItem === id && m.geometry.type === 'BoxGeometry' && m.material === hitM) o = m; });
      if (!o) return null; o.updateMatrixWorld(true); return new THREE.Box3().setFromObject(o).getCenter(new THREE.Vector3());
    },
    update(t, dt, sim) {
      if (sim) { lastSim = sim; setCashier(E.dgCashier(sim)); }
      else if (!cashierId) setCashier('hazel');
      const open = sim ? E.dgOpen(sim) : true;
      const night = DAY.night;
      signGlow.material.opacity = 0.16 * night; pylonGlow.material.opacity = 0.22 * night;
      glassM.emissiveIntensity = open ? 0.2 * night : 0;
      // the flickering tube: mostly steady, now and then a stutter
      // (timed on the wall clock, and held dark for at least 2 frames, so slow devices still see the stutter)
      const nowR = performance.now() / 1000, rdt = flickLast ? Math.min(1, nowR - flickLast) : dt; flickLast = nowR;
      flickT -= rdt; flickFrames++;
      if (flickT <= 0 && (flickOn || flickFrames >= 2)) { flickOn = flickOn ? 0 : 1; flickFrames = 0; flickT = flickOn ? 1.5 + Math.random() * 4 : 0.06 + Math.random() * 0.14; }
      const f = flickOn ? 1 : 0.25;
      flick.color.setRGB(0.96 * f, 0.97 * f, f);
      if (inLight.parent) inLight.intensity = 6.5 + (flickOn ? 0.5 : -0.6);
      for (let i = bumps.length - 1; i >= 0; i--) { const b = bumps[i]; b.t += dt; const s = 1 + 0.06 * Math.sin(Math.min(1, b.t / 0.35) * Math.PI); b.o.scale.setScalar(s); if (b.t > 0.35) { b.o.scale.setScalar(1); bumps.splice(i, 1); } }
      if (isInside) { const o = k(ui, 'open'); const txt = open ? 'Open · 8 AM–10 PM' : 'After hours: the night stocker let you in'; if (o.textContent !== txt) o.textContent = txt; const nt = k(ui, 'note'); const i2 = info(sim); const n2 = 'Cashier today: ' + i2.cashierName + ' · A toy: pretend money, nothing ships.'; if (nt.textContent !== n2) nt.textContent = n2; }
    },
  };
  renderCart();
  if (ctx) ctx.dg = api;
  return api;
}
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
