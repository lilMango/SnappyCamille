import * as THREE from 'three';
import { Sky } from 'three/examples/jsm/objects/Sky.js';
import { Reflector } from 'three/examples/jsm/objects/Reflector.js';
import { rng, canvasTex, noiseTex, waterNormals, tree, leaves, leafTex, figure } from '../lib.js';

// lattice (koshi): dark slats over warm paper light
function latticeTex(emis) {
  return canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = emis ? '#ffb468' : '#2a1a10';
    g.fillRect(0, 0, w, h);
    if (emis) {
      const gr = g.createRadialGradient(w / 2, h * 0.6, 10, w / 2, h * 0.6, w * 0.8);
      gr.addColorStop(0, '#ffd8a0'); gr.addColorStop(1, '#a8521e');
      g.fillStyle = gr; g.fillRect(0, 0, w, h);
    }
    g.fillStyle = emis ? '#000' : '#3b2414';
    for (let x = 0; x < w; x += 16) g.fillRect(x, 0, 10, h);
    g.fillRect(0, 0, w, 10); g.fillRect(0, h - 14, w, 14); g.fillRect(0, h * 0.45, w, 6);
  });
}
function plasterTex() {
  return canvasTex(256, 128, (g, w, h) => {
    g.fillStyle = '#d9cdb6'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#2a1a10';
    for (let x = 30; x < w - 30; x += 12) g.fillRect(x, 34, 6, 60); // mushiko vents
    g.fillStyle = 'rgba(90,70,50,0.25)';
    for (let i = 0; i < 300; i++) g.fillRect(Math.random() * w, Math.random() * h, 2, 2);
  });
}
function tileTex() {
  return canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#3c434c'; g.fillRect(0, 0, w, h);
    for (let x = 0; x < w; x += 18) {
      const gr = g.createLinearGradient(x, 0, x + 18, 0);
      gr.addColorStop(0, '#22272e'); gr.addColorStop(0.5, '#5a636e'); gr.addColorStop(1, '#22272e');
      g.fillStyle = gr; g.fillRect(x, 0, 18, h);
    }
    g.fillStyle = 'rgba(0,0,0,0.35)';
    for (let y = 0; y < h; y += 22) g.fillRect(0, y, w, 3);
  }, { repeat: [1, 1] });
}
function lanternTex() {
  return canvasTex(128, 128, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, 0, h);
    gr.addColorStop(0, '#ff9a4a'); gr.addColorStop(0.5, '#ffd27a'); gr.addColorStop(1, '#ff8a3a');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(140,40,10,0.5)'; g.lineWidth = 2;
    for (let y = 8; y < h; y += 10) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
  });
}

export async function build({ scene, camera, W, H, DPR }) {
  const R = rng(51);
  const elev = THREE.MathUtils.degToRad(-0.2), azim = THREE.MathUtils.degToRad(-115);
  void 0;
  const sunDir = new THREE.Vector3(Math.sin(azim) * Math.cos(elev), Math.sin(elev), -Math.cos(azim) * Math.cos(elev)).normalize();
  const sky = new Sky();
  sky.scale.setScalar(450000);
  Object.assign(sky.material.uniforms.turbidity, { value: 4 });
  sky.material.uniforms.rayleigh.value = 3.2;
  sky.material.uniforms.mieCoefficient.value = 0.004;
  sky.material.uniforms.mieDirectionalG.value = 0.8;
  sky.material.uniforms.sunPosition.value.copy(sunDir);
  scene.add(sky);
  scene.fog = new THREE.FogExp2('#39406e', 0.012);

  scene.add(new THREE.HemisphereLight('#8a98e0', '#3a2a24', 1.4));
  const dusk = new THREE.DirectionalLight('#ff9a70', 0.6);
  dusk.position.copy(sunDir).multiplyScalar(50).add(new THREE.Vector3(0, 10, 0));
  scene.add(dusk);

  // canal along x. water at y = -1.2, between z = -2.6 and 2.6
  const mirror = new Reflector(new THREE.PlaneGeometry(200, 5.2), { clipBias: 0.002, textureWidth: W * DPR * 0.8, textureHeight: H * DPR * 0.8, color: 0x7a7a88 });
  mirror.rotation.x = -Math.PI / 2;
  mirror.position.y = -1.2;
  scene.add(mirror);
  const rip = waterNormals(256);
  rip.repeat.set(60, 2);
  const film = new THREE.Mesh(new THREE.PlaneGeometry(200, 5.2), new THREE.MeshPhysicalMaterial({ color: '#141c2a', roughness: 0.08, normalMap: rip, normalScale: new THREE.Vector2(0.5, 0.5), transparent: true, opacity: 0.42, depthWrite: false }));
  film.rotation.x = -Math.PI / 2;
  film.position.y = -1.19;
  scene.add(film);

  // stone embankments + walkways
  const stone = noiseTex(256, 128, { scale: 10, lo: 90, hi: 200, seed: 3, repeat: [40, 1] });
  const stoneMat = new THREE.MeshStandardMaterial({ map: stone, color: '#8a8070', roughness: 1, metalness: 0 });
  for (const s of [-1, 1]) {
    const wall = new THREE.Mesh(new THREE.BoxGeometry(200, 1.5, 0.5), stoneMat);
    wall.position.set(0, -0.6, s * 2.85);
    wall.receiveShadow = true;
    scene.add(wall);
    const walk = new THREE.Mesh(new THREE.BoxGeometry(200, 0.2, s < 0 ? 3.4 : 5), new THREE.MeshStandardMaterial({ map: noiseTex(256, 256, { scale: 30, lo: 80, hi: 150, seed: 7, repeat: [60, 2] }), color: '#7a7066', roughness: 0.95 }));
    walk.position.set(0, 0.05, s * (s < 0 ? 4.8 : 5.6));
    walk.receiveShadow = true;
    scene.add(walk);
  }

  // machiya row on the north side (z < 0), fronts at z = -6.5
  const wood = noiseTex(64, 256, { scale: 4, lo: 40, hi: 110, tint: [150, 100, 70], seed: 9, repeat: [4, 1] });
  const woodMat = new THREE.MeshStandardMaterial({ map: wood, color: '#5a3a24', roughness: 0.8 });
  const lattMap = latticeTex(false), lattEm = latticeTex(true);
  const plaster = new THREE.MeshStandardMaterial({ map: plasterTex(), color: '#a89c88', roughness: 0.95 });
  const tiles = new THREE.MeshStandardMaterial({ map: tileTex(), roughness: 0.6, metalness: 0.2 });
  const lantTex = lanternTex();
  for (let x = -60; x < 60; x += 6.2) {
    const g = new THREE.Group();
    g.position.set(x, 0.15, -6.5);
    // ground floor lattice front, warm light behind
    const front = new THREE.Mesh(new THREE.PlaneGeometry(5.8, 2.6), new THREE.MeshStandardMaterial({ map: lattMap, emissiveMap: lattEm, emissive: '#ffffff', emissiveIntensity: 0.45 + R() * 0.8, roughness: 0.8 }));
    front.position.set(0, 1.3, 0);
    g.add(front);
    // posts
    for (const px of [-2.95, 2.95]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.18, 5.2, 0.18), woodMat);
      post.position.set(px, 2.6, 0.05);
      g.add(post);
    }
    // awning roof (hisashi)
    const aw = new THREE.Mesh(new THREE.BoxGeometry(6.3, 0.08, 1.2), tiles);
    aw.position.set(0, 2.85, 0.55);
    aw.rotation.x = 0.32;
    aw.castShadow = true;
    g.add(aw);
    // upper floor plaster with vents
    const up = new THREE.Mesh(new THREE.PlaneGeometry(5.8, 1.9), plaster);
    up.position.set(0, 3.95, -0.1);
    g.add(up);
    // main roof
    const roof = new THREE.Mesh(new THREE.BoxGeometry(6.4, 0.1, 3.2), tiles);
    roof.position.set(0, 5.35, -0.9);
    roof.rotation.x = 0.42;
    g.add(roof);
    // building body behind
    const body = new THREE.Mesh(new THREE.BoxGeometry(6.2, 5.2, 8), woodMat);
    body.position.set(0, 2.6, -4.2);
    g.add(body);
    // noren curtain on some doors (indigo, no lettering)
    if (R() < 0.45) {
      const noren = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 0.9), new THREE.MeshStandardMaterial({ color: '#23365c', roughness: 0.9, emissive: '#101a2a', side: THREE.DoubleSide }));
      noren.position.set((R() - 0.5) * 2, 2.05, 0.12);
      g.add(noren);
    }
    // lantern under the eave
    const lant = new THREE.Mesh(new THREE.SphereGeometry(0.26, 20, 16), new THREE.MeshStandardMaterial({ map: lantTex, emissiveMap: lantTex, emissive: '#ffffff', emissiveIntensity: 4.5 }));
    lant.scale.set(1, 1.35, 1);
    lant.position.set(2.3, 2.25, 0.8);
    g.add(lant);
    const pl = new THREE.PointLight('#ffa860', 14, 12, 2);
    pl.position.set(2.3, 2.1, 1.2);
    g.add(pl);
    scene.add(g);
  }

  // south bank: maples overhanging the water, stone lanterns
  const maple = leafTex('maple', 128);
  const clusters = [];
  for (let i = 0; i < 9; i++) {
    const x = -34 + i * 8.5 + (R() - 0.5) * 3;
    const t = tree(new THREE.Vector3(x, 0.15, 5.4), { h: 6.5 + R() * 2, r: 0.2, crown: 3.4, seed: 40 + i, lean: 0, nLeaves: 6000 });
    t.group.rotation.x = -0.18; // lean over the canal
    scene.add(t.group);
    for (const c of t.clusters) { c.c.z -= 1.6; clusters.push(c); }
  }
  scene.add(leaves({ clusters, palette: ['#c81f12', '#e2361a', '#f2641e', '#9e1a10', '#ff8a24'], tex: maple, size: [0.1, 0.19], seed: 5, transl: 0.9, sunColor: new THREE.Color('#ff9a60') }));
  // leaves floating on the water
  scene.add(leaves({ clusters: [{ c: new THREE.Vector3(0, -1.17, 0), r: new THREE.Vector3(40, 0, 2.3), n: 700 }], palette: ['#a8300f', '#8a200c', '#b8601a', '#a8821e'], tex: maple, size: [0.09, 0.15], seed: 8, mode: 'ground', transl: 0.0, castShadow: false }));

  // stone lanterns (toro) along the south bank
  const toroMat = new THREE.MeshStandardMaterial({ map: stone, color: '#9a9284', roughness: 0.9 });
  for (let x = -30; x < 40; x += 9) {
    const g = new THREE.Group();
    g.position.set(x + 4, 0.15, 3.6);
    const parts = [
      [new THREE.CylinderGeometry(0.28, 0.34, 0.2, 6), 0.1],
      [new THREE.CylinderGeometry(0.1, 0.12, 0.7, 10), 0.55],
      [new THREE.BoxGeometry(0.5, 0.1, 0.5), 0.95],
      [new THREE.ConeGeometry(0.46, 0.32, 6), 1.44],
      [new THREE.SphereGeometry(0.07, 8, 8), 1.64],
    ];
    for (const [geo, y] of parts) { const m = new THREE.Mesh(geo, toroMat); m.position.y = y; g.add(m); }
    const fire = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.3, 0.34), new THREE.MeshStandardMaterial({ color: '#000', emissive: '#ffb060', emissiveIntensity: 3.5 }));
    fire.position.y = 1.15;
    g.add(fire);
    const l = new THREE.PointLight('#ffb070', 9, 9, 2);
    l.position.y = 1.2;
    g.add(l);
    scene.add(g);
  }

  // small stone bridge further along
  const arch = new THREE.Mesh(new THREE.TorusGeometry(3.3, 0.35, 10, 40, Math.PI), stoneMat);
  arch.position.set(24, -1.6, 0);
  arch.rotation.y = Math.PI / 2;
  scene.add(arch);
  const deck = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.25, 7.4), stoneMat);
  deck.position.set(24, 0.35, 0);
  scene.add(deck);

  // a couple strolling on the north walkway
  const her = figure({ coat: '#b8862f', pants: '#2f3542', scarf: '#7d1f2c', bun: true, stride: 0.2 });
  her.position.set(5.5, 0.15, -4.6);
  her.rotation.y = Math.PI / 2 + 0.25;
  const him = figure({ height: 1.76, coat: '#2b3346', pants: '#c3b08a', stride: -0.2, long: false });
  him.position.set(6.1, 0.15, -3.95);
  him.rotation.y = Math.PI / 2 + 0.25;
  scene.add(her, him);

  camera.fov = 42;
  camera.position.set(-11, 1.45, 0.7);
  camera.lookAt(14, 0.9, -0.9);
  camera.updateProjectionMatrix();

  return {
    sunDir,
    exposure: 0.75,
    bloom: { strength: 0.7, radius: 0.6, threshold: 0.75 },
    grade: { uSat: 1.12, uContrast: 1.08, uSplit: 0.08, uVignette: 0.45, uShadow: new THREE.Vector3(-0.15, 0.05, 0.4), uHigh: new THREE.Vector3(0.45, 0.15, -0.25) },
    readyFrames: 15,
  };
}
