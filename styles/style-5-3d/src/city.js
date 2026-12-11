// Style 5 Tokyo buildings: modular facades with varied lit interiors, ledges,
// fins, balconies, shopfronts, stacked tenant signs, rooftop plant, AC units, pipes.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { rng, canvasTex, pbrMaps, pfbm, PBR, pbrMaterial } from './lib.js';

const BAY = 2.4, FLOOR = 3.3, TB = 4, TF = 6; // a facade tile = 4 bays x 6 floors

/** Facade tile textures for a cladding type: color, emissive (interiors), normal, roughness. */
function facadeTile(type, seed) {
  const R = rng(seed);
  const W = 512, H = 768, cw = W / TB, ch = H / TF;
  const cells = [];
  for (let f = 0; f < TF; f++) for (let b = 0; b < TB; b++) {
    const r = R();
    cells.push({
      kind: r < 0.32 ? 'off' : r < 0.55 ? 'home' : r < 0.78 ? 'office' : r < 0.9 ? 'blinds' : 'tv',
      a: 0.55 + R() * 0.45, curtain: ['#c8a878', '#8a3a3a', '#3a5a7a', '#d8d0c0', '#6a7a4a'][Math.floor(R() * 5)], blind: 0.2 + R() * 0.6, lamp: R(),
    });
  }
  const glass = type === 'glass';
  const win = (b, f) => glass
    ? { x: b * cw + cw * 0.04, y: f * ch + ch * 0.06, w: cw * 0.92, h: ch * 0.78 }
    : type === 'apartment'
      ? { x: b * cw + cw * 0.12, y: f * ch + ch * 0.12, w: cw * 0.76, h: ch * 0.74 }
      : { x: b * cw + cw * 0.16, y: f * ch + ch * 0.22, w: cw * 0.68, h: ch * 0.56 };
  const clad = (g) => {
    if (type === 'tile') {
      g.fillStyle = '#c8bca8'; g.fillRect(0, 0, W, H);
      g.strokeStyle = 'rgba(120,110,96,0.55)'; g.lineWidth = 1;
      for (let y = 0; y < H; y += 6) { g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); }
      for (let y = 0; y < H; y += 6) for (let x = (y / 6) % 2 ? 0 : 10; x < W; x += 20) { g.beginPath(); g.moveTo(x, y); g.lineTo(x, y + 6); g.stroke(); }
    } else if (type === 'glass') {
      g.fillStyle = '#20262e'; g.fillRect(0, 0, W, H);
    } else if (type === 'apartment') {
      g.fillStyle = '#d8d2c6'; g.fillRect(0, 0, W, H);
    } else {
      g.fillStyle = '#8a8680'; g.fillRect(0, 0, W, H);
      g.strokeStyle = 'rgba(40,40,40,0.4)';
      for (let y = 0; y < H; y += ch / 2) { g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); }
      for (let x = 0; x < W; x += cw / 2) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, H); g.stroke(); }
      for (let i = 0; i < 60; i++) { g.fillStyle = 'rgba(30,30,30,0.06)'; const x = Math.random() * W; g.fillRect(x, Math.random() * H, 3 + Math.random() * 6, 40 + Math.random() * 120); } // rain streaks
    }
  };
  const interior = (g, c, r, emis) => {
    const { x, y, w, h } = r;
    if (c.kind === 'off') {
      if (!emis) { const gr = g.createLinearGradient(x, y, x + w, y + h); gr.addColorStop(0, '#1a2030'); gr.addColorStop(1, '#0a0c12'); g.fillStyle = gr; g.fillRect(x, y, w, h); }
      else { g.fillStyle = '#000'; g.fillRect(x, y, w, h); }
      return;
    }
    const warm = c.kind === 'home' || c.kind === 'blinds';
    const col = c.kind === 'tv' ? '#5a78d8' : warm ? (c.lamp < 0.5 ? '#ffcf8a' : '#ffb870') : '#dff0ff';
    const gr = g.createLinearGradient(x, y, x, y + h);
    gr.addColorStop(0, col); gr.addColorStop(1, emis ? '#3a2a1a' : '#2a2a2a');
    g.globalAlpha = emis ? c.a : 1;
    g.fillStyle = gr; g.fillRect(x, y, w, h);
    if (c.kind === 'office') { g.fillStyle = emis ? '#ffffff' : '#e8f0ff'; for (let i = 0; i < 3; i++) g.fillRect(x + w * (0.1 + i * 0.32), y + h * 0.06, w * 0.2, h * 0.04); g.fillStyle = 'rgba(20,24,30,0.7)'; g.fillRect(x, y + h * 0.62, w, h * 0.38); }
    if (c.kind === 'home') { g.fillStyle = c.curtain; g.globalAlpha = (emis ? c.a : 1) * 0.85; g.fillRect(x, y, w * 0.22, h); g.fillRect(x + w * 0.78, y, w * 0.22, h); g.globalAlpha = emis ? c.a : 1; if (c.lamp > 0.6) { g.fillStyle = 'rgba(30,20,14,0.8)'; g.fillRect(x + w * 0.4, y + h * 0.55, w * 0.18, h * 0.45); } }
    if (c.kind === 'blinds') { g.fillStyle = emis ? 'rgba(60,40,20,0.85)' : '#c8c0b0'; for (let yy = y; yy < y + h * c.blind; yy += 4) g.fillRect(x, yy, w, 2.5); }
    g.globalAlpha = 1;
  };
  const frame = (g, r) => { g.strokeStyle = glass ? '#3a4048' : '#5a5650'; g.lineWidth = 3; g.strokeRect(r.x, r.y, r.w, r.h); g.beginPath(); g.moveTo(r.x + r.w / 2, r.y); g.lineTo(r.x + r.w / 2, r.y + r.h); g.stroke(); };
  const map = canvasTex(W, H, (g) => { clad(g); cells.forEach((c, i) => { const r = win(i % TB, Math.floor(i / TB)); interior(g, c, r, false); frame(g, r); }); }, { repeat: [1, 1] });
  const emissive = canvasTex(W, H, (g) => { g.fillStyle = '#000'; g.fillRect(0, 0, W, H); cells.forEach((c, i) => interior(g, c, win(i % TB, Math.floor(i / TB)), true)); }, { repeat: [1, 1] });
  const nr = pbrMaps(256, (u, v) => {
    const bx = u * TB, fy = v * TF, fx = bx - Math.floor(bx), ffy = fy - Math.floor(fy);
    const inWin = glass ? fx > 0.04 && fx < 0.96 && ffy > 0.06 && ffy < 0.84 : type === 'apartment' ? fx > 0.12 && fx < 0.88 && ffy > 0.12 && ffy < 0.86 : fx > 0.16 && fx < 0.84 && ffy > 0.22 && ffy < 0.78;
    const n = pfbm(u, v, 24, 3, seed);
    return { h: inWin ? 0.05 : 0.8 + n * 0.1, c: [255, 255, 255], r: inWin ? 0.06 : type === 'tile' ? 0.45 : 0.8 };
  }, { strength: 8 });
  return { map, emissive, normalMap: nr.normalMap, roughnessMap: nr.roughnessMap };
}

const tileCache = new Map();
function tile(type, variant) {
  const k = type + variant;
  if (!tileCache.has(k)) tileCache.set(k, facadeTile(type, 1000 + variant * 37 + type.length));
  return tileCache.get(k);
}

function signGlyph(seed) {
  const R = rng(seed);
  return canvasTex(128, 96, (g, w, h) => {
    g.fillStyle = '#ffffff'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#1a1a1a'; g.strokeStyle = '#1a1a1a'; g.lineWidth = 7;
    const k = R();
    if (k < 0.33) { g.beginPath(); g.arc(w * 0.32, h / 2, 22, 0, 6.28); g.fill(); g.fillRect(w * 0.55, h * 0.3, w * 0.3, 10); g.fillRect(w * 0.55, h * 0.55, w * 0.22, 10); }
    else if (k < 0.66) { g.strokeRect(w * 0.18, h * 0.22, w * 0.3, h * 0.56); g.beginPath(); g.moveTo(w * 0.58, h * 0.25); g.lineTo(w * 0.85, h * 0.75); g.stroke(); }
    else { for (let i = 0; i < 3; i++) g.fillRect(w * (0.15 + i * 0.25), h * 0.3, w * 0.14, h * 0.4); }
  });
}

/**
 * Build a block of buildings. specs: [{ x, z, w, d, h, rotY, type: 'tile'|'concrete'|'glass'|'apartment', variant, shop, signs, seed }]
 * Front face is local +z. Returns a Group.
 */
export function buildCity(specs, { signColors = ['#ff2e88', '#22e1ff', '#ffd23a', '#8f5bff', '#ff7a2a', '#5cff8a', '#ffffff'], emissive = 1.2, shopStyle = 'store', shopGlow = 1.3 } = {}) {
  const city = new THREE.Group();
  const B = { concrete: [], metal: [], rail: [], ac: [], awning: [], pipe: [], glassFin: [] };
  const signs = [];   // { m: Matrix4, color }
  const shops = [];
  const box = (bucket, w, h, d, x, y, z, M) => { const g = new THREE.BoxGeometry(w, h, d); g.applyMatrix4(new THREE.Matrix4().makeTranslation(x, y, z).premultiply(M)); B[bucket].push(g); };
  const cyl = (bucket, r, h, x, y, z, M, seg = 10) => { const g = new THREE.CylinderGeometry(r, r, h, seg); g.applyMatrix4(new THREE.Matrix4().makeTranslation(x, y, z).premultiply(M)); B[bucket].push(g); };
  const sideMat = pbrMaterial(PBR.stoneBlock([120, 116, 110], 256, 77), { color: '#6a6864' });
  for (const s of specs) {
    const R = rng(s.seed ?? 1);
    const M = new THREE.Matrix4().makeRotationY(s.rotY ?? 0).premultiply(new THREE.Matrix4().makeTranslation(s.x, 0, s.z));
    const { w, d, h } = s;
    const podium = s.shop === false ? 0 : 4.2;
    const t = tile(s.type, s.variant ?? 0);
    const rep = [w / (BAY * TB), (h - podium) / (FLOOR * TF)];
    const mk = (tex) => { const c = tex.clone(); c.repeat.set(rep[0], rep[1]); c.offset.set(R(), R()); c.needsUpdate = true; return c; };
    const front = new THREE.MeshStandardMaterial({ map: mk(t.map), emissiveMap: mk(t.emissive), emissive: '#ffffff', emissiveIntensity: emissive * (0.7 + R() * 0.6), normalMap: mk(t.normalMap), roughnessMap: mk(t.roughnessMap), roughness: 1, metalness: s.type === 'glass' ? 0.4 : 0.05 });
    const upper = new THREE.Mesh(new THREE.BoxGeometry(w, h - podium, d), [sideMat, sideMat, sideMat, sideMat, front, sideMat]);
    upper.position.set(0, podium + (h - podium) / 2, 0);
    upper.applyMatrix4(M);
    upper.castShadow = upper.receiveShadow = true;
    city.add(upper);
    if (podium) {
      box('concrete', w, podium, d - 0.6, 0, podium / 2, -0.3, M);
      shops.push({ M, w, podium, d, seed: s.seed });
      box('awning', w - 0.4, 0.08, 1.4, 0, podium - 0.9, d / 2 + 0.55, M);
      box('concrete', w + 0.2, 0.5, 0.5, 0, podium + 0.05, d / 2 + 0.05, M);
    }
    const floors = Math.floor((h - podium) / FLOOR);
    // ledges / fins / balconies per type
    if (s.type === 'tile' || s.type === 'concrete') for (let f = 1; f <= floors; f++) box('concrete', w + 0.3, 0.16, 0.34, 0, podium + f * FLOOR - 0.08, d / 2 + 0.1, M);
    if (s.type === 'glass') for (let b = 0; b <= Math.round(w / BAY); b++) box('glassFin', 0.12, h - podium, 0.45, -w / 2 + b * (w / Math.round(w / BAY)), podium + (h - podium) / 2, d / 2 + 0.2, M);
    if (s.type === 'apartment') {
      const nb = Math.round(w / BAY);
      for (let f = 0; f < floors; f++) for (let b = 0; b < nb; b++) {
        const bx = -w / 2 + (b + 0.5) * (w / nb), by = podium + f * FLOOR;
        box('concrete', w / nb - 0.08, 0.14, 1.1, bx, by + 0.07, d / 2 + 0.55, M);
        box('rail', w / nb - 0.12, 1.0, 0.05, bx, by + 0.62, d / 2 + 1.08, M);
        if (b > 0) box('concrete', 0.06, FLOOR - 0.3, 1.1, bx - w / nb / 2, by + FLOOR / 2, d / 2 + 0.55, M);
        if (R() < 0.45) box('ac', 0.7, 0.55, 0.28, bx + (R() - 0.5) * 0.6, by + 0.42, d / 2 + 0.75, M);
      }
    }
    // AC units scattered on concrete/tile facades, drainpipes on the corners
    if (s.type !== 'glass' && s.type !== 'apartment') for (let k = 0; k < floors * 0.8; k++) box('ac', 0.75, 0.55, 0.3, -w / 2 + 0.6 + R() * (w - 1.2), podium + 1 + Math.floor(R() * floors) * FLOOR, d / 2 + 0.3, M);
    for (const sx of [-1, 1]) cyl('pipe', 0.06, h, sx * (w / 2 - 0.15), h / 2, d / 2 + 0.12, M, 8);
    // stacked tenant signs up one edge
    if (s.signs) {
      const sx = R() < 0.5 ? -1 : 1, n = Math.min(floors, 4 + Math.floor(R() * 7));
      box('metal', 0.12, n * 1.2 + 0.4, 0.12, sx * (w / 2 + 0.75), podium + 1 + (n * 1.2) / 2, d / 2 + 0.4, M);
      for (let i = 0; i < n; i++) {
        const y = podium + 1.2 + i * 1.2;
        box('metal', 1.25, 0.95, 0.32, sx * (w / 2 + 0.75), y, d / 2 + 0.4, M);
        for (const face of [1, -1]) {
          const m = new THREE.Matrix4().makeRotationY(face > 0 ? 0 : Math.PI).premultiply(new THREE.Matrix4().makeTranslation(sx * (w / 2 + 0.75), y, d / 2 + 0.4 + face * 0.165)).premultiply(M);
          signs.push({ m, color: signColors[Math.floor(R() * signColors.length)], glyph: Math.floor(R() * 4) });
        }
      }
    }
    // rooftop: penthouse, water tank on legs, antenna, AC grid
    box('concrete', Math.min(5, w * 0.4), 3, Math.min(5, d * 0.4), (R() - 0.5) * w * 0.3, h + 1.5, (R() - 0.5) * d * 0.3, M);
    if (R() < 0.6) { cyl('metal', 1.1, 2.2, w * 0.25, h + 2.4, -d * 0.2, M, 16); for (const [lx, lz] of [[-0.8, -0.8], [0.8, -0.8], [-0.8, 0.8], [0.8, 0.8]]) box('metal', 0.1, 1.3, 0.1, w * 0.25 + lx, h + 0.65, -d * 0.2 + lz, M); }
    if (R() < 0.5) box('metal', 0.08, 6 + R() * 6, 0.08, -w * 0.3, h + 4, d * 0.2, M);
    for (let k = 0; k < 4; k++) box('ac', 1.1, 0.8, 0.9, (R() - 0.5) * (w - 2), h + 0.4, (R() - 0.5) * (d - 2), M);
    box('concrete', w, 1.0, 0.18, 0, h + 0.5, d / 2 - 0.09, M); // parapet
  }
  const mats = {
    concrete: pbrMaterial(PBR.stoneBlock([150, 146, 140], 256, 91), { color: '#9a968e' }),
    metal: new THREE.MeshStandardMaterial({ color: '#3a3c40', roughness: 0.45, metalness: 0.7 }),
    rail: new THREE.MeshPhysicalMaterial({ color: '#c8d0d8', roughness: 0.25, transmission: 0, transparent: true, opacity: 0.55, metalness: 0.1 }),
    ac: new THREE.MeshStandardMaterial({ color: '#d4d4cc', roughness: 0.55, metalness: 0.25 }),
    awning: new THREE.MeshPhysicalMaterial({ color: '#2a3a52', roughness: 0.6, sheen: 0.5 }),
    pipe: new THREE.MeshStandardMaterial({ color: '#7a7a74', roughness: 0.5, metalness: 0.5 }),
    glassFin: new THREE.MeshStandardMaterial({ color: '#4a5058', roughness: 0.3, metalness: 0.8 }),
  };
  for (const k of Object.keys(B)) {
    if (!B[k].length) continue;
    const m = new THREE.Mesh(mergeGeometries(B[k], false), mats[k]);
    m.castShadow = m.receiveShadow = k !== 'rail';
    city.add(m);
  }
  // shopfronts: lit glass at street level
  const izakaya = (i) => canvasTex(256, 128, (g, w2, h2) => {
    const R2 = rng(700 + i);
    g.fillStyle = '#2a1a10'; g.fillRect(0, 0, w2, h2);
    for (let x = 0; x < w2; x += 9) { const k = R2() * 10; g.fillStyle = `rgb(${46 + k},${30 + k * 0.6},${20 + k * 0.4})`; g.fillRect(x, 0, 7, h2); }
    const dx = 30 + R2() * 120;
    const gr = g.createLinearGradient(0, 20, 0, h2); gr.addColorStop(0, '#ffcf8a'); gr.addColorStop(1, '#a0582a');
    g.fillStyle = gr; g.fillRect(dx, 22, 46, h2 - 22);
    g.fillStyle = 'rgba(40,24,14,0.9)'; for (let x = dx; x < dx + 46; x += 7) g.fillRect(x, 22, 2, h2 - 22);
    g.fillStyle = '#ffd8a0'; g.fillRect(dx + 70, 34, 60, 34);
    g.fillStyle = '#3a2414'; for (let x = dx + 70; x < dx + 130; x += 6) g.fillRect(x, 34, 2, 34); for (let y = 34; y < 68; y += 8) g.fillRect(dx + 70, y, 60, 2);
  });
  const shopTexes = [0, 1, 2, 3].map((i) => shopStyle === 'izakaya' ? izakaya(i) : canvasTex(256, 128, (g, w2, h2) => {
    const R2 = rng(500 + i);
    const gr = g.createLinearGradient(0, 0, 0, h2); gr.addColorStop(0, '#fff4dc'); gr.addColorStop(1, '#ffcf98');
    g.fillStyle = gr; g.fillRect(0, 0, w2, h2);
    for (let y = 28; y < h2 - 8; y += 24) { g.fillStyle = '#5a4a3a'; g.fillRect(0, y, w2, 3); for (let x = 4; x < w2; x += 7 + R2() * 9) { g.fillStyle = ['#e2381f', '#2a9d8f', '#f5c518', '#5b6dd8', '#eee', '#b24a6a', '#7a5a3a'][Math.floor(R2() * 7)]; g.fillRect(x, y - 12 - R2() * 8, 4 + R2() * 4, 12 + R2() * 8); } }
    g.fillStyle = 'rgba(18,16,20,0.9)'; for (let x = 0; x < w2; x += 64) g.fillRect(x, 0, 4, h2);
    g.fillStyle = 'rgba(40,30,20,0.6)'; g.fillRect(0, h2 * 0.82, w2, h2 * 0.18);
  }));
  for (const sh of shops) {
    const tex = shopTexes[sh.seed % 4].clone();
    tex.repeat.set(Math.max(1, Math.round(sh.w / 6)), 1); tex.wrapS = THREE.RepeatWrapping; tex.needsUpdate = true;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(sh.w - 0.6, 3.1), new THREE.MeshStandardMaterial({ map: tex, emissiveMap: tex, emissive: '#ffffff', emissiveIntensity: shopGlow, roughness: shopStyle === 'izakaya' ? 0.7 : 0.1, metalness: shopStyle === 'izakaya' ? 0 : 0.2 }));
    m.position.set(0, 1.65, sh.d / 2 - 0.58);
    m.applyMatrix4(sh.M);
    city.add(m);
  }
  // sign faces: instanced, HDR colours
  if (signs.length) {
    const glyphs = [0, 1, 2, 3].map((i) => signGlyph(900 + i));
    for (let gi = 0; gi < 4; gi++) {
      const list = signs.filter((s) => s.glyph === gi);
      if (!list.length) continue;
      const im = new THREE.InstancedMesh(new THREE.PlaneGeometry(1.15, 0.85), new THREE.MeshBasicMaterial({ map: glyphs[gi], toneMapped: true }), list.length);
      list.forEach((s, i) => { im.setMatrixAt(i, s.m); im.setColorAt(i, new THREE.Color(s.color).multiplyScalar(2.2)); });
      city.add(im);
    }
  }
  return city;
}
