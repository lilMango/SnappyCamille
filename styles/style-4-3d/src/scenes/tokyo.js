import * as THREE from 'three';
import { Reflector } from 'three/examples/jsm/objects/Reflector.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { rng, canvasTex, noiseTex, fbm, person, PBR, pbrMaps, pbrMaterial, pfbm, envFrom, carModel } from '../lib.js';

const NEON = ['#ff2e88', '#22e1ff', '#ffd23a', '#8f5bff', '#ff7a2a', '#5cff8a', '#ff4d4d'];

function facadeTex(seed, { cols = 6, rows = 14, warm = 0.6, lit = 0.55, wall = '#15141d' } = {}) {
  const R = rng(seed);
  const W = 256, H = 512, cw = W / cols, rh = H / rows;
  const cells = [];
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++)
      cells.push({
        x: c * cw + cw * 0.14, y: r * rh + rh * 0.2, w: cw * 0.72, h: rh * 0.6,
        on: R() < lit, a: 0.35 + R() * 0.65,
        col: R() < warm ? (R() < 0.5 ? '#ffd9a0' : '#ffc070') : R() < 0.5 ? '#cfe6ff' : '#a8d8ff',
      });
  const map = canvasTex(W, H, (g) => {
    g.fillStyle = wall; g.fillRect(0, 0, W, H);
    for (const k of cells) { g.fillStyle = k.on ? '#3a3440' : '#0c0c12'; g.fillRect(k.x, k.y, k.w, k.h); }
  });
  const emissive = canvasTex(W, H, (g) => {
    g.fillStyle = '#000'; g.fillRect(0, 0, W, H);
    for (const k of cells) if (k.on) { g.globalAlpha = k.a; g.fillStyle = k.col; g.fillRect(k.x, k.y, k.w, k.h); }
  });
  return { map, emissive };
}

function signTex(seed, color, w = 128, h = 512) {
  const R = rng(seed);
  return canvasTex(w, h, (g) => {
    g.fillStyle = '#05040a';
    g.fillRect(0, 0, w, h);
    g.strokeStyle = color;
    g.fillStyle = color;
    g.lineWidth = w * 0.07;
    g.shadowColor = color;
    g.shadowBlur = w * 0.15;
    g.strokeRect(w * 0.08, w * 0.08, w * 0.84, h - w * 0.16);
    let y = w * 0.3;
    while (y < h - w * 0.4) {
      const k = R();
      const s = w * (0.28 + R() * 0.12);
      g.beginPath();
      if (k < 0.3) g.arc(w / 2, y + s / 2, s / 2, 0, 6.28);
      else if (k < 0.55) { g.moveTo(w / 2 - s / 2, y + s / 2); g.lineTo(w / 2 + s / 2, y + s / 2); g.moveTo(w / 2, y); g.lineTo(w / 2, y + s); }
      else if (k < 0.8) { g.rect(w / 2 - s / 2, y, s, s); }
      else { g.moveTo(w / 2 - s / 2, y); g.lineTo(w / 2 + s / 2, y + s * 0.5); g.lineTo(w / 2 - s / 2, y + s); }
      g.stroke();
      y += s * 1.45;
    }
  });
}

function screenTex(seed) {
  const R = rng(seed);
  return canvasTex(512, 320, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, w, h);
    gr.addColorStop(0, '#ff3d8a'); gr.addColorStop(0.5, '#6a3dff'); gr.addColorStop(1, '#14d6ff');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 14; i++) {
      g.globalAlpha = 0.25 + R() * 0.4;
      g.fillStyle = ['#ffffff', '#ffd23a', '#0a0620'][i % 3];
      g.beginPath();
      g.arc(R() * w, R() * h, 20 + R() * 90, 0, 6.28);
      g.fill();
    }
    g.globalAlpha = 1;
  });
}

export async function build({ scene, camera, renderer, W, H, DPR }) {
  const R = rng(21);
  scene.background = new THREE.Color('#0a0916');
  scene.fog = new THREE.FogExp2('#1c1630', 0.0115);

  {
    const env = new THREE.Scene();
    env.background = new THREE.Color('#06050c');
    const E = rng(5);
    for (let i = 0; i < 70; i++) {
      const col = new THREE.Color(NEON[i % NEON.length]).multiplyScalar(2 + E() * 4);
      const m = new THREE.Mesh(new THREE.PlaneGeometry(2 + E() * 6, 4 + E() * 10), new THREE.MeshBasicMaterial({ color: col, side: THREE.DoubleSide }));
      const a = E() * 6.28, d = 30 + E() * 30;
      m.position.set(Math.cos(a) * d, -5 + E() * 40, Math.sin(a) * d);
      m.lookAt(0, m.position.y, 0);
      env.add(m);
    }
    for (let i = 0; i < 120; i++) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1), new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffd9a0').multiplyScalar(0.6 + E()), side: THREE.DoubleSide }));
      const a = E() * 6.28, d = 25 + E() * 30;
      m.position.set(Math.cos(a) * d, E() * 50, Math.sin(a) * d);
      m.lookAt(0, m.position.y, 0);
      env.add(m);
    }
    scene.environment = envFrom(renderer, env, 0.03);
    scene.environmentIntensity = 0.35;
  }
  scene.add(new THREE.HemisphereLight('#3a3470', '#0c0a10', 0.25));

  // mirror under a partly transparent asphalt: puddles show the mirror
  const mirror = new Reflector(new THREE.PlaneGeometry(400, 400), { clipBias: 0.003, textureWidth: W * DPR * 0.75, textureHeight: H * DPR * 0.75, color: 0x8a8a96 });
  mirror.rotation.x = -Math.PI / 2;
  scene.add(mirror);
  const puddles = canvasTex(512, 512, (g, w, h) => {
    const img = g.createImageData(w, h);
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const n = fbm(x / 60, y / 60, 5, 3);
        const a = Math.min(1, Math.max(0, (n - 0.38) * 3.2)); // low n = puddle (see-through)
        const i = (y * w + x) * 4;
        img.data[i] = img.data[i + 1] = img.data[i + 2] = 40 + a * 215;
        img.data[i + 3] = 255;
      }
    g.putImageData(img, 0, 0);
  }, { srgb: false, repeat: [10, 10] });
  const asp = PBR.asphalt(0.42, 512);
  for (const t of [asp.map, asp.normalMap, asp.roughnessMap]) t.repeat.set(60, 60);
  const pud = canvasTex(256, 256, (g, w, h) => {
    const img = g.createImageData(w, h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const big = pfbm(x / w, y / h, 3, 4, 2);
      const wet = Math.min(1, Math.max(0, ((1 - big) - 0.38) / 0.08));
      const a = 255 * (0.9 - wet * 0.72);
      img.data.set([a, a, a, 255], (y * w + x) * 4);
    }
    g.putImageData(img, 0, 0);
  }, { srgb: false, repeat: [60, 60] });
  const asphalt = new THREE.Mesh(
    new THREE.PlaneGeometry(400, 400),
    new THREE.MeshStandardMaterial({ map: asp.map, normalMap: asp.normalMap, roughnessMap: asp.roughnessMap, roughness: 1, color: '#6e6c78', transparent: true, alphaMap: pud, depthWrite: false, envMapIntensity: 0.12 })
  );
  asphalt.rotation.x = -Math.PI / 2;
  asphalt.position.y = 0.004;
  asphalt.receiveShadow = true;
  asphalt.material.envMap = scene.environment;
  if (!new URLSearchParams(location.search).has('noasp')) scene.add(asphalt);
  if (new URLSearchParams(location.search).has('nomirror')) mirror.visible = false;

  // (curbs set below)
  // crosswalks (main street along z, x in [-8, 8]; cross street along x, z in [-8, 8])
  const stripeMat = new THREE.MeshStandardMaterial({ color: '#a9a7b6', roughness: 0.3, transparent: true, opacity: 0.55, depthWrite: false });
  const stripe = (x, z, w, l, rot = 0) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, l), stripeMat);
    m.rotation.set(-Math.PI / 2, 0, rot);
    m.position.set(x, 0.008, z);
    scene.add(m);
  };
  for (let x = -7.5; x <= 7.5; x += 1.1) { stripe(x, 10.5, 0.55, 4); stripe(x, -10.5, 0.55, 4); }
  for (let z = -7.5; z <= 7.5; z += 1.1) { stripe(10.5, z, 4, 0.55); stripe(-10.5, z, 4, 0.55); }
  // diagonal scramble
  for (let t = -6; t <= 6; t += 1.1) stripe(t * 0.707, t * 0.707, 0.55, 3, Math.PI / 4);

  // sidewalks/curbs
  const pav = PBR.setts([70, 68, 72], 512);
  for (const t of [pav.map, pav.normalMap, pav.roughnessMap]) t.repeat.set(1, 60);
  const curbMat = pbrMaterial(pav, { color: '#8a8890', envMap: scene.environment, envMapIntensity: 0.15 });
  for (const sx of [-1, 1])
    for (const [z0, z1] of [[13, 140], [-13, -260]]) {
      const len = Math.abs(z1 - z0);
      const c = new THREE.Mesh(new THREE.BoxGeometry(3, 0.15, len), curbMat);
      c.position.set(sx * 9.5, 0.075, (z0 + z1) / 2);
      c.receiveShadow = true;
      scene.add(c);
    }

  // buildings
  // window recesses + glass smoothness (matches the 6×14 window grid)
  const facadeNormal = pbrMaps(256, (u, v) => {
    const cu = u * 6, cv = v * 14;
    const fx = cu - Math.floor(cu), fy = cv - Math.floor(cv);
    const win = fx > 0.14 && fx < 0.86 && fy > 0.2 && fy < 0.8;
    const frame = !win && fx > 0.1 && fx < 0.9 && fy > 0.16 && fy < 0.84;
    const n = pfbm(u, v, 16, 3, 9);
    return { h: win ? 0.1 : frame ? 0.55 : 0.8 + n * 0.15, c: [255, 255, 255], r: win ? 0.35 : 0.8 + n * 0.15 };
  }, { strength: 6 });
  const facades = Array.from({ length: 8 }, (_, i) => facadeTex(100 + i, { warm: 0.4 + (i % 3) * 0.2, lit: 0.35 + (i % 4) * 0.12 }));
  const addBuilding = (x, z, w, d, h, sx) => {
    const f = facades[Math.floor(R() * facades.length)];
    const map = f.map.clone(), em = f.emissive.clone();
    for (const t of [map, em]) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(Math.max(1, Math.round(w / 5)), Math.max(1, Math.round(h / 30))); t.needsUpdate = true; }
    const nm = facadeNormal.normalMap.clone(), rm = facadeNormal.roughnessMap.clone();
    for (const t of [nm, rm]) { t.repeat.copy(map.repeat); t.needsUpdate = true; }
    const mat = new THREE.MeshStandardMaterial({ map, emissiveMap: em, emissive: '#ffffff', emissiveIntensity: 0.7 + R() * 1.0, normalMap: nm, roughnessMap: rm, roughness: 1, metalness: 0.15 });
    const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    b.position.set(x, h / 2, z);
    scene.add(b);
    // air-conditioner units and rooftop tanks
    const acMat = new THREE.MeshStandardMaterial({ color: '#c8c8c0', roughness: 0.6, metalness: 0.3 });
    for (let k = 0; k < 3 + R() * 6; k++) {
      const ac = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.6, 0.8), acMat);
      ac.position.set(x - sx * (w / 2 + 0.18), 3 + R() * (h - 6), z + (R() - 0.5) * (d - 2));
      scene.add(ac);
    }
    if (R() < 0.5) {
      const tank = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 1.2, 2.2, 16), acMat);
      tank.position.set(x + (R() - 0.5) * 4, h + 1.1, z + (R() - 0.5) * 4);
      scene.add(tank);
    }
    // rooftop red aviation light
    if (h > 45) {
      const l = new THREE.Mesh(new THREE.SphereGeometry(0.4, 8, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color('#ff2a2a').multiplyScalar(6) }));
      l.position.set(x, h + 0.6, z);
      scene.add(l);
    }
    // blade signs sticking out toward the street, facing along z
    const n = Math.floor(R() * 3);
    for (let i = 0; i < n; i++) {
      const col = NEON[Math.floor(R() * NEON.length)];
      const sh = 6 + R() * 8;
      const sign = new THREE.Mesh(
        new THREE.BoxGeometry(1.6, sh, 0.25),
        new THREE.MeshStandardMaterial({ color: '#000', emissive: '#ffffff', emissiveMap: signTex(Math.floor(R() * 1e6), col), emissiveIntensity: 3.2 + R() * 2 })
      );
      sign.position.set(x - sx * (w / 2 + 0.9), 5 + sh / 2 + R() * 10, z + (R() - 0.5) * (d - 2));
      scene.add(sign);
      const frame = new THREE.Mesh(new THREE.BoxGeometry(1.75, sh + 0.2, 0.18), new THREE.MeshStandardMaterial({ color: '#2a2a30', metalness: 0.7, roughness: 0.35 }));
      frame.position.copy(sign.position);
      scene.add(frame);
      for (const yy of [sh / 2 - 0.3, -sh / 2 + 0.3]) {
        const arm = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.08, 0.08), frame.material);
        arm.position.copy(sign.position).add(new THREE.Vector3(sx * 0.95, yy, 0));
        scene.add(arm);
      }
      if (R() < 0.3) {
        const pl = new THREE.PointLight(col, 10, 14, 2);
        pl.position.copy(sign.position).add(new THREE.Vector3(-sx * 2, -3, 0));
        scene.add(pl);
      }
    }
    // a wide billboard on the street face
    if (R() < 0.35 && h > 20) {
      const bb = new THREE.Mesh(new THREE.PlaneGeometry(Math.min(d - 2, 14), 7), new THREE.MeshBasicMaterial({ map: screenTex(Math.floor(R() * 1e6)), color: new THREE.Color(1.1, 1.1, 1.1) }));
      bb.position.set(x - sx * (w / 2 + 0.05), 12 + R() * (h - 22), z);
      bb.rotation.y = sx > 0 ? -Math.PI / 2 : Math.PI / 2;
      scene.add(bb);
    }
  };
  for (const sx of [-1, 1]) {
    for (let z = 22; z < 120; z += 14 + R() * 6) addBuilding(sx * (11 + 6), z, 12, 12 + R() * 3, 20 + R() * 50, sx);
    for (let z = -22; z > -240; z -= 13 + R() * 6) addBuilding(sx * (11 + 6 + R() * 2), z, 12, 11 + R() * 3, 18 + R() * 70, sx);
  }
  // corner towers around the crossing, one with a big screen facing the crossing
  addBuilding(-22, -16, 18, 12, 64, -1);
  addBuilding(22, -17, 18, 14, 48, 1);
  const big = new THREE.Mesh(new THREE.PlaneGeometry(15, 9), new THREE.MeshBasicMaterial({ map: screenTex(7), color: new THREE.Color(1.2, 1.2, 1.2) }));
  big.position.set(-20, 26, -9.9);
  scene.add(big);
  const bigLight = new THREE.PointLight('#a06aff', 25, 30, 2);
  bigLight.position.set(-18, 20, -4);
  scene.add(bigLight);

  // street lights + traffic lights
  const poleMat = new THREE.MeshStandardMaterial({ color: '#1a1a22', roughness: 0.5, metalness: 0.6 });
  for (const sx of [-1, 1])
    for (let z = 30; z > -160; z -= 24) {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.12, 7, 8), poleMat);
      pole.position.set(sx * 8.4, 3.5, z);
      scene.add(pole);
      const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.18, 0.4), new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffe3b0').multiplyScalar(5) }));
      lamp.position.set(sx * 7.8, 7, z);
      scene.add(lamp);
      const pl = new THREE.PointLight('#ffd6a0', 45, 18, 2);
      pl.position.set(sx * 7.6, 6.6, z);
      scene.add(pl);
    }
  const tl = (x, z, green) => {
    const box = new THREE.Mesh(new THREE.BoxGeometry(0.4, 1.1, 0.3), poleMat);
    box.position.set(x, 3.6, z);
    scene.add(box);
    const lamp = new THREE.Mesh(new THREE.CircleGeometry(0.12, 16), new THREE.MeshBasicMaterial({ color: new THREE.Color(green ? '#3dffb0' : '#ff3030').multiplyScalar(8) }));
    lamp.position.set(x, green ? 3.3 : 3.9, z + 0.16);
    scene.add(lamp);
  };
  tl(-8.4, -8.6, true); tl(8.4, -8.6, true); tl(-8.4, 8.6, false);

  // utility poles with sagging wires (both sidewalks)
  const conc = new THREE.MeshStandardMaterial({ color: '#8a8a88', roughness: 0.85 });
  const wireMat = new THREE.MeshStandardMaterial({ color: '#0a0a0c', roughness: 0.6 });
  for (const sx of [-1, 1]) {
    const tops = [];
    for (let z = 24; z > -170; z -= 19) {
      const x = sx * 9.0;
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.18, 11.5, 12), conc);
      pole.position.set(x, 5.75, z);
      scene.add(pole);
      for (const [yy, len] of [[10.4, 1.8], [9.4, 1.4]]) {
        const arm = new THREE.Mesh(new THREE.BoxGeometry(len, 0.1, 0.1), conc);
        arm.position.set(x, yy, z);
        scene.add(arm);
      }
      const tr = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.9, 14), new THREE.MeshStandardMaterial({ color: '#7a7f86', roughness: 0.5, metalness: 0.5 }));
      tr.position.set(x - sx * 0.42, 8.3, z);
      if (R() < 0.6) scene.add(tr);
      tops.push(new THREE.Vector3(x, 0, z));
    }
    for (let i = 0; i < tops.length - 1; i++)
      for (const [dx, yy] of [[-0.8, 10.45], [-0.3, 10.45], [0.3, 10.45], [0.8, 10.45], [-0.6, 9.45], [0.6, 9.45]]) {
        const a = tops[i].clone().add(new THREE.Vector3(dx, yy, 0)), b = tops[i + 1].clone().add(new THREE.Vector3(dx, yy, 0));
        const mid = a.clone().lerp(b, 0.5); mid.y -= 0.55;
        const c = new THREE.QuadraticBezierCurve3(a, mid, b);
        scene.add(new THREE.Mesh(new THREE.TubeGeometry(c, 16, 0.014, 4), wireMat));
      }
  }
  // vending machines on the sidewalks
  const vendFront = canvasTex(128, 256, (g, w, h) => {
    g.fillStyle = '#e8f4ff'; g.fillRect(0, 0, w, h);
    const cols = ['#e2381f', '#2a9d8f', '#f5c518', '#5b6dd8', '#7bc47f', '#e98a4f', '#b24a6a', '#3f8fd2'];
    for (let r = 0; r < 4; r++) for (let c = 0; c < 6; c++) { g.fillStyle = cols[(r * 6 + c) % cols.length]; g.fillRect(8 + c * 19, 14 + r * 34, 13, 26); }
    g.fillStyle = '#1a2132'; g.fillRect(10, 170, 108, 22); g.fillRect(20, 210, 88, 30);
    g.fillStyle = '#62ff9a'; g.fillRect(14, 176, 30, 8);
  });
  for (const [vx, vz] of [[-10.2, 15], [-10.2, 16.1], [10.2, -24], [10.2, 22], [-10.2, -30]]) {
    const vm = new THREE.Mesh(new RoundedBoxGeometry(1.0, 1.85, 0.75, 3, 0.04), new THREE.MeshPhysicalMaterial({ color: '#f2f4f6', roughness: 0.3, clearcoat: 0.6 }));
    vm.position.set(vx, 0.15 + 0.925, vz);
    vm.rotation.y = vx < 0 ? Math.PI / 2 : -Math.PI / 2;
    scene.add(vm);
    const face = new THREE.Mesh(new THREE.PlaneGeometry(0.86, 1.6), new THREE.MeshStandardMaterial({ map: vendFront, emissiveMap: vendFront, emissive: '#ffffff', emissiveIntensity: 1.6 }));
    face.position.set(vx + (vx < 0 ? 0.38 : -0.38), 1.1, vz);
    face.rotation.y = vm.rotation.y;
    scene.add(face);
    const l = new THREE.PointLight('#d8f0ff', 10, 6, 2);
    l.position.set(vx + (vx < 0 ? 1.2 : -1.2), 1.2, vz);
    scene.add(l);
  }

  // cars far down the street (tail/head lights)
  const paints = ['#0d0d12', '#e8e6e0', '#1a2a4a', '#6a0f14', '#2a2a2c'];
  const glass = new THREE.MeshPhysicalMaterial({ color: '#0a0c10', roughness: 0.05, metalness: 0.2, clearcoat: 1 });
  const tyre = new THREE.MeshStandardMaterial({ color: '#111', roughness: 0.8 });
  const car = (x, z, away) => {
    const paint = new THREE.MeshPhysicalMaterial({ color: paints[Math.floor(R() * paints.length)], roughness: 0.35, metalness: 0.5, clearcoat: 1, clearcoatRoughness: 0.05 });
    const b = new THREE.Mesh(new RoundedBoxGeometry(1.75, 0.7, 4.4, 4, 0.18), paint);
    b.position.set(x, 0.62, z);
    scene.add(b);
    const cab = new THREE.Mesh(new RoundedBoxGeometry(1.55, 0.55, 2.3, 4, 0.16), glass);
    cab.position.set(x, 1.18, z + (away ? 0.15 : -0.15));
    scene.add(cab);
    for (const wx of [-0.82, 0.82]) for (const wz of [-1.4, 1.4]) {
      const w = new THREE.Mesh(new THREE.CylinderGeometry(0.33, 0.33, 0.24, 18), tyre);
      w.rotation.z = Math.PI / 2;
      w.position.set(x + wx, 0.33, z + wz);
      scene.add(w);
    }
    for (const s of [-0.7, 0.7]) {
      const l = new THREE.Mesh(new THREE.CircleGeometry(0.13, 12), new THREE.MeshBasicMaterial({ color: new THREE.Color(away ? '#ff2020' : '#fff4d8').multiplyScalar(away ? 7 : 10) }));
      l.position.set(x + s, 0.85, z + (away ? 2.21 : -2.21));
      if (!away) l.rotation.y = Math.PI;
      scene.add(l);
    }
  };
  car(3.2, -34, true); car(3.4, -58, true); car(-3.3, -46, false); car(-3.1, -80, false); car(3.1, -95, true);

  // lit shop fronts with awnings at street level
  const shopTex = (seed) => canvasTex(256, 128, (g, w, h) => {
    const R2 = rng(seed);
    const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#fff2d8'); gr.addColorStop(1, '#ffd8a0');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    for (let y = 24; y < h - 10; y += 26) { g.fillStyle = '#6a5a4a'; g.fillRect(0, y, w, 3); for (let x = 4; x < w; x += 8 + R2() * 10) { g.fillStyle = ['#e2381f', '#2a9d8f', '#f5c518', '#5b6dd8', '#e8e8e8', '#b24a6a'][Math.floor(R2() * 6)]; g.fillRect(x, y - 14 - R2() * 6, 5 + R2() * 4, 14 + R2() * 6); } }
    g.fillStyle = 'rgba(20,18,24,0.9)'; for (let x = 0; x < w; x += 64) g.fillRect(x, 0, 4, h);
  });
  const awnCols = ['#1e3a5a', '#7a1a1a', '#2a4a2a', '#4a3a2a', '#1a1a1e'];
  for (const sx of [-1, 1])
    for (let z = 34; z > -90; z -= 7 + R() * 4) {
      if (Math.abs(z) < 14) continue;
      const w2 = 5 + R() * 2;
      const shop = new THREE.Mesh(new THREE.PlaneGeometry(w2, 2.8), new THREE.MeshStandardMaterial({ map: shopTex(Math.floor(R() * 1e6)), emissiveMap: shopTex(Math.floor(R() * 1e6)), emissive: '#ffffff', emissiveIntensity: 1.1, roughness: 0.15, metalness: 0.1 }));
      shop.position.set(sx * 10.97, 1.55, z);
      shop.rotation.y = sx > 0 ? -Math.PI / 2 : Math.PI / 2;
      scene.add(shop);
      const awn = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.06, w2), new THREE.MeshPhysicalMaterial({ color: awnCols[Math.floor(R() * awnCols.length)], roughness: 0.6, sheen: 0.5 }));
      awn.position.set(sx * 10.4, 3.2, z);
      awn.rotation.z = sx * 0.3;
      scene.add(awn);
    }
  // white guardrails along the curbs
  {
    const railMat = new THREE.MeshPhysicalMaterial({ color: '#e8e8e4', roughness: 0.35, metalness: 0.4, clearcoat: 0.6 });
    const posts = [];
    for (const sx of [-1, 1]) for (const [z0, z1] of [[14, 80], [-14, -120]]) {
      const len = Math.abs(z1 - z0);
      for (const y of [0.62, 0.95]) {
        const r = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, len, 8), railMat);
        r.rotation.x = Math.PI / 2; r.position.set(sx * 8.15, 0.15 + y, (z0 + z1) / 2);
        scene.add(r);
      }
      for (let z = Math.min(z0, z1); z < Math.max(z0, z1); z += 2) posts.push([sx * 8.15, z]);
    }
    const pm = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.04, 0.04, 1.0, 8), railMat, posts.length);
    posts.forEach(([x, z], i) => { pm.setMatrixAt(i, new THREE.Matrix4().makeTranslation(x, 0.65, z)); });
    scene.add(pm);
  }
  // lane markings: dashed centre line, lane lines, stop lines, arrows
  {
    const paint = new THREE.MeshStandardMaterial({ color: '#cfcdd6', roughness: 0.45, transparent: true, opacity: 0.7, depthWrite: false });
    const flat = (x, z, w2, l, rot = 0) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w2, l), paint); m.rotation.set(-Math.PI / 2, 0, rot); m.position.set(x, 0.009, z); scene.add(m); };
    for (let z = -16; z > -200; z -= 9) { flat(0, z, 0.15, 5); flat(-4, z - 3, 0.12, 4); flat(4, z - 3, 0.12, 4); }
    flat(4, -13.2, 7.6, 0.4); flat(-4, 13.2, 7.6, 0.4);
    const arrow = new THREE.Shape([new THREE.Vector2(0, 1.6), new THREE.Vector2(0.5, 0.6), new THREE.Vector2(0.18, 0.6), new THREE.Vector2(0.18, -1.6), new THREE.Vector2(-0.18, -1.6), new THREE.Vector2(-0.18, 0.6), new THREE.Vector2(-0.5, 0.6)]);
    for (const [x, z] of [[2, -22], [6, -22], [-2, -30], [-6, -30]]) { const m = new THREE.Mesh(new THREE.ShapeGeometry(arrow), paint); m.rotation.set(-Math.PI / 2, 0, x > 0 ? Math.PI : 0); m.position.set(x, 0.009, z); scene.add(m); }
  }
  // a taxi waiting at the light, headlights on, plus traffic further back
  {
    const taxi = carModel({ paint: '#2a2a3a', lights: 'on', taxi: true });
    taxi.position.set(-2.4, 0, -16.5); taxi.rotation.y = 0;
    scene.add(taxi);
    const hl = new THREE.SpotLight('#fff0d0', 120, 40, 0.5, 0.6, 2);
    hl.position.set(-2.4, 0.8, -18.8); hl.target.position.set(-2.4, 0, -4); scene.add(hl, hl.target);
    for (const [x, z, away] of [[2.6, -40, true], [-2.6, -60, false], [2.4, -75, true]]) {
      const c = carModel({ paint: ['#e8e6e0', '#1a1a20', '#6a0f14'][Math.floor(R() * 3)], lights: 'on' });
      c.position.set(x, 0, z); c.rotation.y = away ? Math.PI : 0; scene.add(c);
    }
  }
  // raindrop splash rings on the wet street
  {
    const n = 2200;
    const rings = new THREE.InstancedMesh(new THREE.RingGeometry(0.6, 1, 20), new THREE.MeshBasicMaterial({ color: new THREE.Color('#b8c4ff').multiplyScalar(0.5), transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false }), n);
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, 0));
    for (let i = 0; i < n; i++) {
      const sz = 0.02 + R() * 0.07;
      m4.compose(new THREE.Vector3((R() - 0.5) * 18, 0.012, 18 - R() * 40), q, new THREE.Vector3(sz, sz, sz));
      rings.setMatrixAt(i, m4);
    }
    scene.add(rings);
  }

  // people at the crossing
  const umbrellas = ['clear', '#14141c', 'clear', '#2a2f45', 'clear', '#5a1a24'];
  const coats = ['#1e1e26', '#3a3428', '#14161e', '#4a2a2a', '#2a3040', '#262626'];
  for (let i = 0; i < 16; i++) {
    const f = person({ height: 1.58 + R() * 0.22, coat: coats[i % coats.length], coatLen: R() < 0.5 ? 'long' : 'short', pants: '#121218', hairStyle: R() < 0.4 ? 'long' : 'short', umbrella: umbrellas[i % umbrellas.length], stride: (R() - 0.5) * 0.5, shoes: '#222' });
    f.position.set((R() - 0.5) * 14, 0, -6 + R() * 18);
    f.rotation.y = R() < 0.5 ? Math.PI / 2 + (R() - 0.5) * 0.6 : -Math.PI / 2 + (R() - 0.5) * 0.6;
    scene.add(f);
  }
  // hero figure in the foreground, back to camera, clear umbrella
  const hero = person({ coat: '#b8862f', pants: '#2f3542', scarf: '#7d1f2c', hairStyle: 'bun', umbrella: 'clear', stride: 0.18, bag: '#2a1a12' });
  hero.position.set(1.6, 0, 9.5);
  hero.rotation.y = Math.PI + 0.15;
  scene.add(hero);
  const rim = new THREE.PointLight('#22e1ff', 25, 8, 2);
  rim.position.set(4.5, 2.4, 7.5);
  scene.add(rim);

  // rain
  const N = 6000;
  const pos = new Float32Array(N * 6);
  for (let i = 0; i < N; i++) {
    const x = (R() - 0.5) * 50, y = R() * 32, z = 22 - R() * 70, l = 0.35 + R() * 0.35;
    pos.set([x, y, z, x - 0.04, y - l, z + 0.02], i * 6);
  }
  const rainGeo = new THREE.BufferGeometry();
  rainGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const rain = new THREE.LineSegments(rainGeo, new THREE.LineBasicMaterial({ color: '#b8c6ff', transparent: true, opacity: 0.2, blending: THREE.AdditiveBlending, depthWrite: false }));
  scene.add(rain);

  camera.fov = 38;
  camera.position.set(0.4, 1.75, 17);
  camera.lookAt(0, 5.5, -60);
  camera.updateProjectionMatrix();

  return {
    exposure: 1.05,
    toneMapping: 'agx',
    ao: new URLSearchParams(location.search).has('noao') ? null : { radius: 0.8, intensity: 1.0, thickness: 2 },
    bloom: { strength: 0.75, radius: 0.65, threshold: 0.75 },
    grade: { uSat: 1.2, uContrast: 1.1, uGrain: 0.03, uCA: 0.0015, uSplit: 0.07, uVignette: 0.45, uShadow: new THREE.Vector3(-0.1, 0.1, 0.45), uHigh: new THREE.Vector3(0.4, 0.1, 0.2) },
    readyFrames: 15,
  };
}
