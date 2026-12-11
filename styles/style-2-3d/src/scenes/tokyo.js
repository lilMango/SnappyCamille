import * as THREE from 'three';
import { Reflector } from 'three/examples/jsm/objects/Reflector.js';
import { rng, canvasTex, noiseTex, figure, fbm } from '../lib.js';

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

  scene.add(new THREE.HemisphereLight('#3a3470', '#0c0a10', 0.5));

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
  const asphaltCol = noiseTex(256, 256, { scale: 50, lo: 20, hi: 60, seed: 4, repeat: [40, 40], oct: 3 });
  const asphalt = new THREE.Mesh(
    new THREE.PlaneGeometry(400, 400),
    new THREE.MeshStandardMaterial({ map: asphaltCol, color: '#5a5868', roughness: 0.32, metalness: 0.1, transparent: true, opacity: 0.8, alphaMap: puddles, depthWrite: false })
  );
  asphalt.rotation.x = -Math.PI / 2;
  asphalt.position.y = 0.004;
  asphalt.receiveShadow = true;
  scene.add(asphalt);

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
  const curbMat = new THREE.MeshStandardMaterial({ color: '#2a2a33', roughness: 0.5 });
  for (const sx of [-1, 1])
    for (const [z0, z1] of [[13, 140], [-13, -260]]) {
      const len = Math.abs(z1 - z0);
      const c = new THREE.Mesh(new THREE.BoxGeometry(3, 0.15, len), curbMat);
      c.position.set(sx * 9.5, 0.075, (z0 + z1) / 2);
      c.receiveShadow = true;
      scene.add(c);
    }

  // buildings
  const facades = Array.from({ length: 8 }, (_, i) => facadeTex(100 + i, { warm: 0.4 + (i % 3) * 0.2, lit: 0.35 + (i % 4) * 0.12 }));
  const addBuilding = (x, z, w, d, h, sx) => {
    const f = facades[Math.floor(R() * facades.length)];
    const map = f.map.clone(), em = f.emissive.clone();
    for (const t of [map, em]) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(Math.max(1, Math.round(w / 5)), Math.max(1, Math.round(h / 30))); t.needsUpdate = true; }
    const mat = new THREE.MeshStandardMaterial({ map, emissiveMap: em, emissive: '#ffffff', emissiveIntensity: 0.7 + R() * 1.0, roughness: 0.55, metalness: 0.2 });
    const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    b.position.set(x, h / 2, z);
    scene.add(b);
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
      if (R() < 0.6) {
        const pl = new THREE.PointLight(col, 60, 26, 2);
        pl.position.copy(sign.position).add(new THREE.Vector3(-sx * 2, -3, 0));
        scene.add(pl);
      }
    }
    // a wide billboard on the street face
    if (R() < 0.35 && h > 20) {
      const bb = new THREE.Mesh(new THREE.PlaneGeometry(Math.min(d - 2, 14), 7), new THREE.MeshBasicMaterial({ map: screenTex(Math.floor(R() * 1e6)), color: new THREE.Color(1.9, 1.9, 1.9) }));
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
  const big = new THREE.Mesh(new THREE.PlaneGeometry(15, 9), new THREE.MeshBasicMaterial({ map: screenTex(7), color: new THREE.Color(2.4, 2.4, 2.4) }));
  big.position.set(-20, 26, -9.9);
  scene.add(big);
  const bigLight = new THREE.PointLight('#a06aff', 300, 60, 2);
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

  // cars far down the street (tail/head lights)
  const carMat = new THREE.MeshStandardMaterial({ color: '#0d0d12', roughness: 0.25, metalness: 0.7 });
  const car = (x, z, away) => {
    const b = new THREE.Mesh(new THREE.BoxGeometry(1.8, 1.2, 4.4), carMat);
    b.position.set(x, 0.75, z);
    scene.add(b);
    for (const s of [-0.7, 0.7]) {
      const l = new THREE.Mesh(new THREE.CircleGeometry(0.13, 12), new THREE.MeshBasicMaterial({ color: new THREE.Color(away ? '#ff2020' : '#fff4d8').multiplyScalar(away ? 7 : 10) }));
      l.position.set(x + s, 0.85, z + (away ? 2.21 : -2.21));
      if (!away) l.rotation.y = Math.PI;
      scene.add(l);
    }
  };
  car(3.2, -34, true); car(3.4, -58, true); car(-3.3, -46, false); car(-3.1, -80, false); car(3.1, -95, true);

  // people at the crossing
  const umbrellas = ['clear', '#14141c', 'clear', '#2a2f45', 'clear', '#5a1a24'];
  const coats = ['#1e1e26', '#3a3428', '#14161e', '#4a2a2a', '#2a3040', '#262626'];
  for (let i = 0; i < 16; i++) {
    const f = figure({ height: 1.58 + R() * 0.22, coat: coats[i % coats.length], pants: '#121218', umbrella: umbrellas[i % umbrellas.length], stride: (R() - 0.5) * 0.5, shoes: '#222' });
    f.position.set((R() - 0.5) * 14, 0, -6 + R() * 18);
    f.rotation.y = R() < 0.5 ? Math.PI / 2 + (R() - 0.5) * 0.6 : -Math.PI / 2 + (R() - 0.5) * 0.6;
    scene.add(f);
  }
  // hero figure in the foreground, back to camera, clear umbrella
  const hero = figure({ coat: '#b8862f', pants: '#2f3542', scarf: '#7d1f2c', bun: true, umbrella: 'clear', stride: 0.18 });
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
    exposure: 1.1,
    bloom: { strength: 0.8, radius: 0.65, threshold: 0.72 },
    grade: { uSat: 1.18, uContrast: 1.1, uSplit: 0.07, uVignette: 0.45, uShadow: new THREE.Vector3(-0.1, 0.1, 0.45), uHigh: new THREE.Vector3(0.4, 0.1, 0.2) },
    readyFrames: 15,
  };
}
