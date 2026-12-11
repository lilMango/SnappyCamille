// Style 5 characters: sculpted heads with eyes, painted skin, strand hair,
// tailored coats (collar, lapels, placket, buttons, belt, pockets), jointed
// limbs with real hands, knees, sneakers. Units: metres, feet at y = 0, facing +z.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { rng, pbrMaps, pfbm, PBR, makeTranslucent } from './lib.js';

const sm = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const HEAD = { w: 0.081, h: 0.11, d: 0.098 };

/** Deform a unit-sphere point into a face. Returns [x, y, z] in unit space. */
function faceDeform(x, y, z, male, plain = false) {
  const front = Math.max(0, z);
  const t = sm(0.05, -0.95, y); // 0 upper head .. 1 chin
  x *= 1 - (male ? 0.16 : 0.21) * t * t;
  z *= 1 - 0.08 * t;
  if (plain) { if (z < 0) z *= 1.07; return [x, y, z]; }
  const f2 = Math.max(0, z);
  // nose: a tall narrow ridge with a rounder tip
  z += Math.exp(-(x * x) / 0.008 - ((y + 0.12) ** 2) / 0.05) * f2 * 0.16;
  z += Math.exp(-(x * x) / 0.02 - ((y + 0.3) ** 2) / 0.006) * f2 * 0.1;
  // brow ridge
  z += Math.exp(-((y - 0.2) ** 2) / 0.008) * f2 * (male ? 0.06 : 0.035) * Math.max(0, 1 - x * x * 1.5);
  // eye sockets
  for (const s of [-1, 1]) z -= Math.exp(-((x - s * 0.37) ** 2) / 0.018 - ((y - 0.06) ** 2) / 0.01) * f2 * 0.075;
  // cheekbones
  for (const s of [-1, 1]) { const k = Math.exp(-((x - s * 0.58) ** 2) / 0.03 - ((y + 0.12) ** 2) / 0.02) * front; x += s * k * 0.04; z += k * 0.03; }
  // lips and chin
  z += Math.exp(-(x * x) / 0.035 - ((y + 0.53) ** 2) / 0.006) * f2 * 0.045;
  z += Math.exp(-(x * x) / 0.05 - ((y + 0.86) ** 2) / 0.015) * f2 * (male ? 0.07 : 0.05);
  if (z < 0) z *= 1.07; // fuller skull at the back
  return [x, y, z];
}

function skinTexture({ skin, lip, brow, blush, male, hairCol, seed }) {
  const W = 1024, H = 512;
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d');
  const img = g.createImageData(W, H);
  const S = new THREE.Color(skin), L = new THREE.Color(lip), B = new THREE.Color(brow), BL = new THREE.Color(blush), HC = new THREE.Color(hairCol);
  const col = new THREE.Color();
  for (let py = 0; py < H; py++) {
    const theta = (py / H) * Math.PI;
    for (let px = 0; px < W; px++) {
      const phi = (px / W) * Math.PI * 2;
      const dx = -Math.cos(phi) * Math.sin(theta), dy = Math.cos(theta), dz = Math.sin(phi) * Math.sin(theta);
      col.copy(S);
      const n = pfbm(px / W, py / H, 64, 3, seed);
      col.offsetHSL(0, 0, (n - 0.5) * 0.04);
      const front = Math.max(0, dz);
      // blush on the cheeks, warmer nose tip and ears
      for (const s of [-1, 1]) col.lerp(BL, Math.exp(-((dx - s * 0.48) ** 2) / 0.02 - ((dy + 0.2) ** 2) / 0.015) * front * 0.45);
      col.lerp(BL, Math.exp(-(dx * dx) / 0.01 - ((dy + 0.3) ** 2) / 0.006) * front * 0.25);
      // lips
      const lipShape = Math.exp(-(dx * dx) / (male ? 0.02 : 0.03) - ((dy + 0.53) ** 2) / (male ? 0.0016 : 0.0032)) * front;
      col.lerp(L, Math.min(1, lipShape * 2.4));
      // eye socket shading (soft)
      for (const s of [-1, 1]) col.multiplyScalar(1 - Math.exp(-((dx - s * 0.37) ** 2) / 0.02 - ((dy - 0.08) ** 2) / 0.012) * front * 0.12);
      // brows: arched strokes
      for (const s of [-1, 1]) {
        const u = (dx - s * 0.36) * s; // outward from centre
        const arch = 0.21 + 0.05 * Math.exp(-((u + 0.02) ** 2) / 0.02) - 0.02 * u;
        const thick = male ? 0.026 : 0.017;
        const k = Math.exp(-((dy - arch) ** 2) / (thick * thick)) * sm(0.2, 0.12, Math.abs(u)) * front;
        col.lerp(B, Math.min(1, k * 1.3));
      }
      // stubble shadow for him
      if (male) col.multiplyScalar(1 - sm(-0.25, -0.65, dy) * front * 0.12 * (0.7 + n * 0.6));
      // scalp under the hairline
      const hairline = (male ? 0.56 : 0.52) - (male ? 0.16 : 0.22) * dx * dx;
      if ((dy > hairline && dz > -0.2) || (dz < 0.1 && dy > -0.1)) col.lerp(HC, 0.85);
      const i = (py * W + px) * 4;
      img.data[i] = Math.min(255, col.r * 255); img.data[i + 1] = Math.min(255, col.g * 255); img.data[i + 2] = Math.min(255, col.b * 255); img.data[i + 3] = 255;
    }
  }
  // the texture is filled in linear-ish space from sRGB inputs: treat as sRGB
  const fix = new THREE.Color();
  for (let i = 0; i < img.data.length; i += 4) {
    fix.setRGB(img.data[i] / 255, img.data[i + 1] / 255, img.data[i + 2] / 255, THREE.LinearSRGBColorSpace).convertLinearToSRGB();
    img.data[i] = fix.r * 255; img.data[i + 1] = fix.g * 255; img.data[i + 2] = fix.b * 255;
  }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

function irisTexture(color) {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  const base = new THREE.Color(color);
  g.fillStyle = '#' + base.getHexString();
  g.beginPath(); g.arc(64, 64, 62, 0, 6.28); g.fill();
  for (let i = 0; i < 180; i++) {
    const a = Math.random() * 6.28, l = 0.5 + Math.random() * 0.5;
    g.strokeStyle = `rgba(${Math.random() < 0.5 ? '255,220,160' : '30,18,10'},${0.1 + Math.random() * 0.25})`;
    g.lineWidth = 1 + Math.random();
    g.beginPath(); g.moveTo(64 + Math.cos(a) * 18, 64 + Math.sin(a) * 18); g.lineTo(64 + Math.cos(a) * 60 * l, 64 + Math.sin(a) * 60 * l); g.stroke();
  }
  const ring = g.createRadialGradient(64, 64, 44, 64, 64, 63);
  ring.addColorStop(0, 'rgba(0,0,0,0)'); ring.addColorStop(1, 'rgba(10,6,4,0.85)');
  g.fillStyle = ring; g.beginPath(); g.arc(64, 64, 63, 0, 6.28); g.fill();
  g.fillStyle = '#050304'; g.beginPath(); g.arc(64, 64, 20, 0, 6.28); g.fill();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

const strandCache = new Map();
function hairMaterial(color, seed = 1) {
  const key = color + seed;
  if (strandCache.has(key)) return strandCache.get(key);
  const base = new THREE.Color(color);
  const maps = pbrMaps(256, (u, v) => {
    const s1 = pfbm(u, v, 2, 3, seed, 48, 1), s2 = pfbm(u, v, 4, 2, seed + 3, 96, 1);
    const h = 0.6 * s1 + 0.4 * s2;
    const k = 0.6 + h * 0.7;
    return { h, c: [base.r * 255 * k * 1.6, base.g * 255 * k * 1.6, base.b * 255 * k * 1.6], r: 0.5 - h * 0.15 };
  }, { strength: 6, repeat: [3, 2] });
  const m = new THREE.MeshPhysicalMaterial({ map: maps.map, normalMap: maps.normalMap, roughnessMap: maps.roughnessMap, roughness: 1, sheen: 0.8, sheenColor: base.clone().lerp(new THREE.Color('#ffffff'), 0.25), sheenRoughness: 0.3, anisotropy: 0.6, side: THREE.DoubleSide });
  strandCache.set(key, m);
  return m;
}

let _wool, _denim, _seam;
function fabric(color, kind = 'wool') {
  _wool = _wool || pbrMaps(256, (u, v) => {
    const tw = Math.sin((u * 96 + v * 96) * Math.PI) * 0.5 + 0.5, n = pfbm(u, v, 32, 3, 71);
    return { h: tw * 0.5 + n * 0.5, c: [255, 255, 255], r: 0.9 };
  }, { strength: 1.4, repeat: [5, 5] });
  _denim = _denim || pbrMaps(256, (u, v) => {
    const tw = Math.sin((u * 128 - v * 128) * Math.PI) * 0.5 + 0.5, n = pfbm(u, v, 16, 3, 72, 1, 4);
    return { h: tw * 0.6 + n * 0.4, c: [200 + n * 55, 200 + n * 55, 210 + n * 45], r: 0.8 };
  }, { strength: 1.6, repeat: [4, 8] });
  const m = kind === 'denim' ? _denim : _wool;
  const c = new THREE.Color(color);
  return new THREE.MeshPhysicalMaterial({ color: c, map: kind === 'denim' ? m.map : null, normalMap: m.normalMap, normalScale: new THREE.Vector2(0.5, 0.5), roughness: 0.88, sheen: 0.7, sheenRoughness: 0.75, sheenColor: c.clone().lerp(new THREE.Color('#ffffff'), 0.3), side: THREE.DoubleSide });
}

function mesh(geo, mat, parent, pos = [0, 0, 0], rot = [0, 0, 0], scl = [1, 1, 1]) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(...pos); m.rotation.set(...rot); m.scale.set(...scl);
  m.castShadow = m.receiveShadow = true;
  parent.add(m);
  return m;
}

const skinCache = new Map();
function makeHead(o) {
  const { skin, male, eye = '#5a3a22', hair, hairStyle } = o;
  const g = new THREE.Group();
  const geo = new THREE.SphereGeometry(1, 120, 90);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const [x, y, z] = faceDeform(p.getX(i), p.getY(i), p.getZ(i), male);
    p.setXYZ(i, x * HEAD.w, y * HEAD.h, z * HEAD.d);
  }
  geo.computeVertexNormals();
  const texKey = [skin, male, hair, o.lip].join('|');
  if (!skinCache.has(texKey)) skinCache.set(texKey, skinTexture({ skin, lip: o.lip ?? (male ? '#b07a6a' : '#c0605e'), brow: o.brow ?? hair, blush: o.blush ?? '#e08a7a', male, hairCol: hair, seed: o.seed ?? 3 }));
  const skinTex = skinCache.get(texKey);
  const skinM = makeTranslucent(new THREE.MeshPhysicalMaterial({ map: skinTex, roughness: 0.48, sheen: 0.35, sheenColor: new THREE.Color('#ffc8b0'), sheenRoughness: 0.5, clearcoat: 0.08, clearcoatRoughness: 0.5 }), 0.08, new THREE.Color('#ff8060'));
  mesh(geo, skinM, g);
  // eyes
  const eyeR = 0.0127;
  const scl = new THREE.MeshPhysicalMaterial({ color: '#f2ece6', roughness: 0.25 });
  const iris = new THREE.MeshPhysicalMaterial({ map: irisTexture(eye), roughness: 0.3 });
  const cornea = new THREE.MeshPhysicalMaterial({ color: '#ffffff', roughness: 0, clearcoat: 1, transparent: true, opacity: 0.12, depthWrite: false });
  for (const s of [-1, 1]) {
    const ux = s * 0.37, uy = 0.06;
    const uz = Math.sqrt(Math.max(0, 1 - ux * ux - uy * uy));
    const [fx, fy, fz] = faceDeform(ux, uy, uz, male);
    const c = new THREE.Vector3(fx * HEAD.w, fy * HEAD.h, fz * HEAD.d - eyeR * 0.72);
    const eg = new THREE.Group();
    eg.position.copy(c);
    eg.rotation.y = s * 0.06;
    g.add(eg);
    mesh(new THREE.SphereGeometry(eyeR, 24, 18), scl, eg);
    const ir = mesh(new THREE.CircleGeometry(eyeR * 0.6, 32), iris, eg, [0, 0, eyeR * 0.97]);
    ir.castShadow = false;
    mesh(new THREE.SphereGeometry(eyeR * 1.02, 24, 18), cornea, eg).castShadow = false;
    // eyelids (skin shells over the top and bottom of the eyeball)
    const lidTop = mesh(new THREE.SphereGeometry(eyeR * 1.1, 24, 12, 0, Math.PI * 2, 0, Math.PI * 0.42), skinM, eg, [0, 0, 0], [-0.22, 0, 0]);
    lidTop.castShadow = false;
    mesh(new THREE.SphereGeometry(eyeR * 1.08, 24, 12, 0, Math.PI * 2, Math.PI * 0.64, Math.PI * 0.36), skinM, eg, [0, 0, 0], [0.05, 0, 0]).castShadow = false;
    // lash line
    mesh(new THREE.TorusGeometry(eyeR * 1.06, 0.0011, 6, 24, Math.PI * 0.9), new THREE.MeshStandardMaterial({ color: '#14100c', roughness: 0.6 }), eg, [0, eyeR * 0.08, 0.002], [0.22, 0, Math.PI * 0.05]).castShadow = false;
  }
  // ears
  for (const s of [-1, 1]) {
    mesh(new THREE.TorusGeometry(0.019, 0.0065, 10, 20), skinM, g, [s * HEAD.w * 0.97, 0.005, -0.012], [0, s * 1.35, 0], [0.6, 1.15, 1]);
    mesh(new THREE.SphereGeometry(0.011, 12, 10), skinM, g, [s * HEAD.w * 0.96, 0.0, -0.01], [0, 0, 0], [0.5, 1, 0.8]);
  }
  // hair: a shell over the scalp following the head shape, plus style pieces
  const hm = hairMaterial(hair, male ? 5 : 9);
  const hGeo = new THREE.SphereGeometry(1, 80, 60);
  const hp = hGeo.attributes.position;
  const sc = male ? 1.075 : 1.09;
  for (let i = 0; i < hp.count; i++) {
    const x = hp.getX(i), y = hp.getY(i), z = hp.getZ(i);
    const bump = male ? 1 + 0.12 * Math.max(0, y) ** 2 + 0.06 * Math.max(0, y) * (pfbm((x + 1) / 2, (z + 1) / 2, 6, 3, 11) - 0.4) : 1 + 0.03 * Math.max(0, y);
    const [dx, dy, dz] = faceDeform(x, y, z, male, true);
    hp.setXYZ(i, dx * HEAD.w * sc * bump, dy * HEAD.h * sc * bump + 0.004, dz * HEAD.d * sc * bump - 0.003);
  }
  hGeo.computeVertexNormals();
  const mask = (() => {
    const W = 512, H = 256, c = document.createElement('canvas');
    c.width = W; c.height = H;
    const gg = c.getContext('2d'), im = gg.createImageData(W, H);
    for (let py = 0; py < H; py++) for (let px = 0; px < W; px++) {
      const th = (py / H) * Math.PI, ph = (px / W) * Math.PI * 2;
      const dx = -Math.cos(ph) * Math.sin(th), dy = Math.cos(th), dz = Math.sin(ph) * Math.sin(th);
      const jag = (pfbm(px / W, py / H, 32, 2, 21) - 0.5) * 0.08;
      const hairline = (male ? 0.5 : 0.46) - (male ? 0.16 : 0.22) * dx * dx + jag;
      let on;
      if (dz > 0.25) on = dy > hairline;                                       // forehead
      else if (dz > -0.25) on = dy > (male ? 0.22 : 0.05) + jag || (Math.abs(dx) > 0.75 && dy > (male ? 0.12 : -0.2) + jag); // temples/sides (clear of the ears for him)
      else on = dy > (male ? -0.35 : -0.55) + jag;                             // back / nape
      const v = on ? 255 : 0;
      im.data.set([v, v, v, 255], (py * W + px) * 4);
    }
    gg.putImageData(im, 0, 0);
    return new THREE.CanvasTexture(c);
  })();
  const shellM = hm.clone();
  shellM.alphaMap = mask;
  shellM.alphaTest = 0.5;
  mesh(hGeo, shellM, g);
  if (male) {
    // a soft fringe swept to one side
    mesh(new THREE.SphereGeometry(0.05, 24, 16), hm, g, [0.008, 0.078, 0.066], [1.05, 0, -0.2], [1.25, 0.16, 0.6]);
  } else {
    if (hairStyle === 'bun') {
      mesh(new THREE.SphereGeometry(0.042, 28, 20), hm, g, [0, 0.055, -0.1], [0.9, 0.3, 0], [1.05, 0.85, 1]);
      mesh(new THREE.TorusGeometry(0.027, 0.007, 8, 20), new THREE.MeshStandardMaterial({ color: '#3a2a20' }), g, [0, 0.048, -0.082], [1.35, 0, 0]);
    }
    // swept side pieces framing the face
    for (const sx of [-1, 1]) {
      const strand = new THREE.CatmullRomCurve3([new THREE.Vector3(sx * 0.055, 0.055, 0.068), new THREE.Vector3(sx * 0.078, 0.0, 0.05), new THREE.Vector3(sx * 0.07, -0.06, 0.04)]);
      mesh(new THREE.TubeGeometry(strand, 16, 0.0028, 5), hm, g);
    }
  }
  return g;
}

function hand(parent, skinM, side) {
  const h = new THREE.Group();
  parent.add(h);
  mesh(new RoundedBoxGeometry(0.068, 0.085, 0.026, 3, 0.012), skinM, h, [0, -0.042, 0]);
  for (let i = 0; i < 4; i++) {
    const len = [0.05, 0.058, 0.055, 0.044][i];
    const f = new THREE.Group();
    f.position.set(-0.025 + i * 0.0165, -0.085, 0.002);
    f.rotation.x = 0.35 + i * 0.05;
    h.add(f);
    mesh(new THREE.CapsuleGeometry(0.0078, len, 4, 8), skinM, f, [0, -len / 2, 0]);
  }
  const th = new THREE.Group();
  th.position.set(side * 0.036, -0.03, 0.012);
  th.rotation.set(0.5, 0, side * 0.7);
  h.add(th);
  mesh(new THREE.CapsuleGeometry(0.0095, 0.04, 4, 8), skinM, th, [0, -0.02, 0]);
  return h;
}

function sneaker(parent, colour, sole = '#f4f1ea') {
  const s = new THREE.Group();
  parent.add(s);
  const soleM = new THREE.MeshPhysicalMaterial({ color: sole, roughness: 0.6 });
  const upM = new THREE.MeshPhysicalMaterial({ color: colour, roughness: 0.55, sheen: 0.4, clearcoat: 0.15 });
  mesh(new RoundedBoxGeometry(0.095, 0.03, 0.27, 3, 0.012), soleM, s, [0, 0.015, 0.045]);
  mesh(new THREE.SphereGeometry(1, 24, 16, 0, Math.PI * 2, 0, Math.PI / 2), upM, s, [0, 0.028, 0.05], [0, 0, 0], [0.046, 0.065, 0.125]);
  mesh(new THREE.CylinderGeometry(0.04, 0.045, 0.06, 16), upM, s, [0, 0.06, -0.035]);
  const lace = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.8 });
  for (let i = 0; i < 4; i++) mesh(new THREE.BoxGeometry(0.05, 0.004, 0.006), lace, s, [0, 0.083 - i * 0.008, 0.035 + i * 0.022], [-0.5, 0, 0]);
  return s;
}

/** A dressed adult. Options as person() in lib.js, plus eye, lip, coatStyle ('trench' | 'bomber'). */
export function person5({ height = 1.64, male = false, coat = '#b8862f', coatStyle, pants = '#2f3542', pantsKind = 'wool', hair = '#1a120e', hairStyle = 'bun', skin = '#d9a988', eye, scarf = null, shoes = '#ece6da', stride = 0, armSwing = null, bag = null, umbrella = null, seed = 3, headTurn = 0, sit = false, lean = 0 } = {}) {
  coatStyle = coatStyle ?? (male ? 'bomber' : 'trench');
  const root = new THREE.Group();
  const g = new THREE.Group();
  g.scale.setScalar(height / 1.65);
  root.add(g);
  const skinM = makeTranslucent(new THREE.MeshPhysicalMaterial({ color: skin, roughness: 0.5, sheen: 0.3, sheenColor: new THREE.Color('#ffc8b0') }), 0.08, new THREE.Color('#ff8060'));
  const coatM = fabric(coat), pantsM = fabric(pants, pantsKind);
  const trim = new THREE.MeshPhysicalMaterial({ color: new THREE.Color(coat).multiplyScalar(0.7), roughness: 0.8, sheen: 0.5 });
  // legs: hip -> knee -> ankle, with a little knee bend in the stride
  for (const [side, sw] of [[-1, stride], [1, -stride]]) {
    const hip = new THREE.Group();
    hip.position.set(side * 0.085, 0.88, 0);
    hip.rotation.x = sit ? -1.42 + sw * 0.3 : sw;
    g.add(hip);
    mesh(new THREE.CylinderGeometry(0.074, 0.056, 0.42, 18), pantsM, hip, [0, -0.21, 0]);
    const knee = new THREE.Group();
    knee.position.y = -0.42;
    knee.rotation.x = sit ? 1.38 - sw * 0.3 : Math.max(0, -sw) * 0.6 + 0.03;
    hip.add(knee);
    mesh(new THREE.SphereGeometry(0.057, 16, 12), pantsM, knee);
    mesh(new THREE.CylinderGeometry(0.054, 0.045, 0.38, 18), pantsM, knee, [0, -0.19, 0]);
    mesh(new THREE.CylinderGeometry(0.048, 0.05, 0.03, 16), pantsM, knee, [0, -0.375, 0]); // hem
    const foot = new THREE.Group();
    foot.position.y = -0.4;
    foot.rotation.x = sit ? 0.05 : -(sw + knee.rotation.x) * 0.9;
    knee.add(foot);
    sneaker(foot, shoes);
  }
  // torso garment: lathe profile, elliptical section
  const prof = coatStyle === 'trench' && !sit
    ? [[0.238, 0.56], [0.22, 0.7], [0.195, 0.86], [0.17, 0.98], [0.158, 1.04], [0.172, 1.16], [0.188, 1.27], [0.19, 1.33], [0.17, 1.38], [0.11, 1.43], [0.07, 1.455]]
    : [[0.17, 0.86], [0.18, 0.9], [0.178, 1.0], [0.18, 1.12], [0.195, 1.25], [0.198, 1.33], [0.175, 1.38], [0.11, 1.43], [0.07, 1.455]];
  const DEPTH = 0.68;
  mesh(new THREE.LatheGeometry(prof.map(([r, y]) => new THREE.Vector2(r, y)), 40), coatM, g, [0, 0, 0], [0, 0, 0], [1, 1, DEPTH]);
  const rAt = (y) => { for (let i = 0; i < prof.length - 1; i++) if (y >= prof[i][1] && y <= prof[i + 1][1]) { const t = (y - prof[i][1]) / (prof[i + 1][1] - prof[i][1]); return prof[i][0] + (prof[i + 1][0] - prof[i][0]) * t; } return prof[0][0]; };
  // shoulders
  for (const s of [-1, 1]) mesh(new THREE.SphereGeometry(0.058, 18, 14), coatM, g, [s * 0.16, 1.35, 0], [0, 0, 0], [1.0, 0.6, 0.88]);
  // placket down the front, buttons, collar, lapels
  const y0 = prof[0][1] + 0.02, y1 = 1.4;
  const pts = [];
  for (let y = y0; y <= y1; y += 0.02) pts.push(new THREE.Vector3(0.018, y, rAt(y) * DEPTH + 0.002));
  mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 40, 0.006, 6), trim, g);
  const btn = new THREE.MeshPhysicalMaterial({ color: '#2a1e16', roughness: 0.3, clearcoat: 0.8 });
  for (const y of coatStyle === 'trench' ? [0.78, 0.92, 1.1, 1.22] : [1.0, 1.12, 1.24]) mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.005, 14), btn, g, [0.045, y, rAt(y) * DEPTH + 0.003], [Math.PI / 2, 0, 0]);
  mesh(new THREE.CylinderGeometry(0.078, 0.105, 0.1, 28, 1, true), coatM, g, [0, 1.455, -0.008], [0.14, 0, 0], [1, 1, 0.9]);
  mesh(new THREE.TorusGeometry(0.082, 0.012, 8, 28), coatM, g, [0, 1.503, -0.002], [Math.PI / 2 + 0.14, 0, 0], [1, 0.9, 1]);
  if (coatStyle === 'trench') {
    for (const s of [-1, 1]) {
      const shape = new THREE.Shape([new THREE.Vector2(0, 0), new THREE.Vector2(s * 0.085, 0.13), new THREE.Vector2(s * 0.02, 0.17), new THREE.Vector2(0, 0.14)]);
      mesh(new THREE.ExtrudeGeometry(shape, { depth: 0.008, bevelEnabled: false }), coatM, g, [s * 0.005, 1.25, rAt(1.3) * DEPTH - 0.004], [-0.12, 0, 0]);
    }
    // belt + buckle, pocket flaps
    mesh(new THREE.TorusGeometry(rAt(1.03) * 1.02, 0.014, 8, 40), trim, g, [0, 1.03, 0], [Math.PI / 2, 0, 0], [1, DEPTH, 1]);
    mesh(new RoundedBoxGeometry(0.05, 0.04, 0.012, 2, 0.004), new THREE.MeshStandardMaterial({ color: '#8a7a5a', metalness: 0.8, roughness: 0.3 }), g, [0.02, 1.03, rAt(1.03) * DEPTH + 0.012]);
    for (const s of [-1, 1]) mesh(new RoundedBoxGeometry(0.11, 0.04, 0.012, 2, 0.004), trim, g, [s * 0.11, 0.86, rAt(0.86) * DEPTH * 0.92], [0, s * 0.35, 0]);
  } else {
    // ribbed hem band and cuffs for the bomber
    mesh(new THREE.TorusGeometry(prof[0][0], 0.02, 8, 40), trim, g, [0, 0.875, 0], [Math.PI / 2, 0, 0], [1, DEPTH, 1]);
    for (const s of [-1, 1]) mesh(new RoundedBoxGeometry(0.03, 0.13, 0.012, 2, 0.004), trim, g, [s * 0.12, 1.02, rAt(1.02) * DEPTH * 0.95], [0, s * 0.4, 0]);
  }
  // arms: shoulder -> elbow -> wrist -> hand
  const swing = armSwing ?? stride * 0.8;
  for (const [side, sw] of [[-1, -swing], [1, swing]]) {
    const sh = new THREE.Group();
    sh.position.set(side * 0.19, 1.345, 0);
    sh.rotation.set(sw, 0, side * 0.08);
    g.add(sh);
    mesh(new THREE.SphereGeometry(0.056, 16, 12), coatM, sh, [0, -0.01, 0], [0, 0, 0], [1, 0.85, 0.92]);
    mesh(new THREE.CylinderGeometry(0.058, 0.05, 0.29, 16, 1, true), coatM, sh, [0, -0.145, 0]);
    const el = new THREE.Group();
    el.position.y = -0.29;
    el.rotation.x = -0.18 - Math.max(0, sw) * 0.5;
    sh.add(el);
    mesh(new THREE.SphereGeometry(0.05, 14, 12), coatM, el);
    mesh(new THREE.CylinderGeometry(0.05, 0.044, 0.25, 16, 1, true), coatM, el, [0, -0.125, 0]);
    mesh(new THREE.TorusGeometry(0.044, 0.008, 8, 20), trim, el, [0, -0.25, 0], [Math.PI / 2, 0, 0]);
    const wr = new THREE.Group();
    wr.position.y = -0.255;
    wr.rotation.y = side * 1.35; // palms toward the thighs
    el.add(wr);
    mesh(new THREE.CylinderGeometry(0.026, 0.028, 0.03, 12), skinM, wr, [0, -0.005, 0]);
    hand(wr, skinM, side).position.y = -0.01;
  }
  // neck + head
  mesh(new THREE.CylinderGeometry(0.05, 0.056, 0.1, 16), skinM, g, [0, 1.48, 0.0]);
  const head = makeHead({ skin, male, eye, hair, hairStyle, seed, lip: male ? '#b47c6c' : '#c25e5c' });
  head.position.set(0, 1.6, 0.012);
  head.rotation.y = headTurn;
  g.add(head);
  if (scarf) {
    const sM = fabric(scarf);
    mesh(new THREE.TorusGeometry(0.074, 0.02, 14, 30), sM, g, [0, 1.44, 0.004], [Math.PI / 2 - 0.12, 0, 0], [1, 1, 0.82]);
    mesh(new THREE.TorusGeometry(0.079, 0.017, 14, 30), sM, g, [0, 1.475, 0.0], [Math.PI / 2 - 0.2, 0.1, 0], [1, 1, 0.82]);
    mesh(new THREE.SphereGeometry(0.03, 14, 12), sM, g, [0.04, 1.42, 0.085], [0, 0, 0], [1.1, 0.85, 0.75]);
    for (const [dx, rz, len] of [[0.03, 0.12, 0.2], [0.06, -0.05, 0.16]]) {
      const tail = mesh(new THREE.CapsuleGeometry(0.02, len, 4, 10), sM, g, [dx, 1.42 - len / 2 - 0.02, rAt(1.3) * DEPTH + 0.03], [0.12, 0, rz], [1.05, 1, 0.3]);
      tail.castShadow = true;
    }
  }
  if (bag) {
    const leather = new THREE.MeshPhysicalMaterial({ color: bag, roughness: 0.4, clearcoat: 0.4, sheen: 0.3 });
    const strap = [];
    for (let t = 0; t <= 1; t += 0.05) { const y = 1.38 - t * 0.42, x = -0.17 + t * 0.36; strap.push(new THREE.Vector3(x, y, rAt(Math.max(prof[0][1], y)) * DEPTH + 0.012)); }
    mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(strap), 30, 0.008, 6), leather, g);
    mesh(new RoundedBoxGeometry(0.22, 0.16, 0.06, 3, 0.02), leather, g, [0.21, 0.92, 0.05], [0, -0.4, 0.05]);
  }
  if (umbrella) {
    const um = umbrella === 'clear'
      ? new THREE.MeshPhysicalMaterial({ color: '#ffffff', roughness: 0.05, transparent: true, opacity: 0.2, side: THREE.DoubleSide, clearcoat: 1, depthWrite: false })
      : new THREE.MeshPhysicalMaterial({ color: umbrella, roughness: 0.5, sheen: 0.4, side: THREE.DoubleSide, clearcoat: 0.5 });
    mesh(new THREE.SphereGeometry(0.56, 48, 14, 0, Math.PI * 2, 0, Math.PI * 0.4), um, g, [0.12, 2.0, 0.08]).castShadow = umbrella !== 'clear';
    const rib = new THREE.MeshStandardMaterial({ color: '#999', metalness: 0.8, roughness: 0.3 });
    for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; mesh(new THREE.CylinderGeometry(0.003, 0.003, 0.62, 4), rib, g, [0.12 + Math.cos(a) * 0.27, 2.06, 0.08 + Math.sin(a) * 0.27], [0, -a, Math.PI / 2 - 0.55]); }
    mesh(new THREE.CylinderGeometry(0.007, 0.007, 0.95, 6), rib, g, [0.12, 1.55, 0.08]);
    mesh(new THREE.TorusGeometry(0.035, 0.009, 8, 16, Math.PI), new THREE.MeshStandardMaterial({ color: '#2a2a2a' }), g, [0.12 + 0.035, 1.08, 0.08], [0, 0, Math.PI]);
  }
  if (sit) { g.position.y = -0.4 * (height / 1.65); g.rotation.x = lean; }
  return root;
}
