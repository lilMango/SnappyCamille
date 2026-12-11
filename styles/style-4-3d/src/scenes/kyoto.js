import * as THREE from 'three';
import { Sky } from 'three/examples/jsm/objects/Sky.js';
import { Reflector } from 'three/examples/jsm/objects/Reflector.js';
import { rng, canvasTex, noiseTex, waterNormals, tree, leaves, leafTex, person, PBR, pbrMaterial, envFrom, rockGeo, branchTree, treeMesh, bicycle } from '../lib.js';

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

export async function build({ scene, camera, renderer, W, H, DPR }) {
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
  {
    const env = new THREE.Scene();
    const s2 = new Sky(); s2.scale.setScalar(450000);
    for (const k of ['turbidity', 'rayleigh', 'mieCoefficient', 'mieDirectionalG', 'sunPosition']) s2.material.uniforms[k].value = sky.material.uniforms[k].value;
    env.add(s2);
    scene.environment = envFrom(renderer, env, 0.05);
    scene.environmentIntensity = 0.5;
  }
  scene.fog = new THREE.FogExp2('#39406e', 0.012);

  scene.add(new THREE.HemisphereLight('#8a98e0', '#3a2a24', 0.6));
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
  const stoneMat = pbrMaterial(PBR.stoneBlock([140, 132, 118], 256, 22));
  // stacked stone blocks on both canal walls
  {
    const blocks = [];
    for (const side of [-1, 1])
      for (let y = -1.3; y < 0.1; y += 0.34)
        for (let x = -60; x < 60; ) {
          const w = 0.5 + R() * 0.7;
          blocks.push([x + w / 2, y + 0.17, side * 2.62, w - 0.03, 0.31, 0.12 + R() * 0.08]);
          x += w;
        }
    const bm = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), stoneMat, blocks.length);
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
    blocks.forEach(([x, y, z, w, h, d], i) => {
      q.setFromEuler(e.set((R() - 0.5) * 0.04, (R() - 0.5) * 0.04, (R() - 0.5) * 0.03));
      m4.compose(new THREE.Vector3(x, y, z), q, new THREE.Vector3(w, h, d));
      bm.setMatrixAt(i, m4);
      bm.setColorAt(i, new THREE.Color().setHSL(0.08, 0.08 + R() * 0.08, 0.45 + R() * 0.25));
    });
    bm.castShadow = bm.receiveShadow = true;
    scene.add(bm);
  }
  for (const s of [-1, 1]) {
    const wall = new THREE.Mesh(new THREE.BoxGeometry(200, 1.5, 0.5), stoneMat);
    wall.position.set(0, -0.6, s * 2.85);
    wall.receiveShadow = true;
    scene.add(wall);
    const cob = PBR.cobble(12, [128, 120, 108], 512, 30 + s);
    for (const t of [cob.map, cob.normalMap, cob.roughnessMap]) t.repeat.set(70, s < 0 ? 1.4 : 2);
    const walk = new THREE.Mesh(new THREE.BoxGeometry(200, 0.2, s < 0 ? 3.4 : 5), pbrMaterial(cob));
    walk.position.set(0, 0.05, s * (s < 0 ? 4.8 : 5.6));
    walk.receiveShadow = true;
    scene.add(walk);
  }

  // machiya row on the north side (z < 0), fronts at z = -6.5
  const woodMaps = PBR.wood([96, 62, 40]);
  const woodMat = pbrMaterial(woodMaps);
  const slatMat = pbrMaterial(PBR.wood([70, 44, 28]));
  const tileMat = new THREE.MeshPhysicalMaterial({ color: '#4a525c', roughness: 0.45, metalness: 0.15, clearcoat: 0.3 });
  const tileGeo = new THREE.CylinderGeometry(0.11, 0.11, 0.34, 10, 1, true, 0, Math.PI);
  tileGeo.rotateX(Math.PI / 2);
  const tileXforms = [];
  // a tiled roof: rows of half-cylinder tiles across a sloped plane
  const addTiles = (origin, width, depth, slope) => {
    for (let r = 0; r * 0.3 < depth; r++)
      for (let c = 0; c * 0.22 < width; c++) {
        const x = origin.x - width / 2 + 0.11 + c * 0.22;
        const along = r * 0.3;
        const y = origin.y - Math.sin(slope) * along + 0.03;
        const z = origin.z + Math.cos(slope) * along;
        tileXforms.push([x, y, z, slope]);
      }
  };
  const lattMap = latticeTex(false), lattEm = latticeTex(true);
  const plaster = new THREE.MeshStandardMaterial({ map: plasterTex(), color: '#a89c88', roughness: 0.95 });
  const tiles = new THREE.MeshStandardMaterial({ map: tileTex(), roughness: 0.6, metalness: 0.2 });
  const lantTex = lanternTex();
  for (let x = -60; x < 60; x += 6.2) {
    const g = new THREE.Group();
    g.position.set(x, 0.15, -6.5);
    // ground floor lattice front, warm light behind
    // warm paper screen behind real wooden slats
    const glowI = 1.4 + R() * 1.4;
    const front = new THREE.Mesh(new THREE.PlaneGeometry(5.8, 2.6), new THREE.MeshStandardMaterial({ color: '#2a1a10', emissive: '#ffc078', emissiveIntensity: glowI, roughness: 0.9 }));
    front.position.set(0, 1.3, -0.12);
    g.add(front);
    for (let sx = -2.85; sx < 2.9; sx += 0.11) {
      const slat = new THREE.Mesh(new THREE.BoxGeometry(0.05, 2.6, 0.07), slatMat);
      slat.position.set(sx, 1.3, 0);
      slat.castShadow = true;
      g.add(slat);
    }
    for (const yy of [0.05, 1.15, 2.55]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(5.8, 0.08, 0.1), slatMat);
      rail.position.set(0, yy, 0.02);
      g.add(rail);
    }
    // posts
    for (const px of [-2.95, 2.95]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.18, 5.2, 0.18), woodMat);
      post.position.set(px, 2.6, 0.05);
      g.add(post);
    }
    // awning roof (hisashi)
    const aw = new THREE.Mesh(new THREE.BoxGeometry(6.3, 0.06, 1.2), woodMat);
    aw.position.set(0, 2.85, 0.55);
    aw.rotation.x = 0.32;
    aw.castShadow = true;
    g.add(aw);
    addTiles(new THREE.Vector3(x, 0.15 + 3.04, -6.5 - 0.02), 6.3, 1.15, 0.32);
    // upper floor plaster with vents
    const up = new THREE.Mesh(new THREE.PlaneGeometry(5.8, 1.9), plaster);
    up.position.set(0, 3.95, -0.1);
    g.add(up);
    // main roof
    const roof = new THREE.Mesh(new THREE.BoxGeometry(6.4, 0.08, 3.2), woodMat);
    roof.position.set(0, 5.35, -0.9);
    roof.rotation.x = 0.42;
    g.add(roof);
    addTiles(new THREE.Vector3(x, 0.15 + 5.35 + Math.sin(0.42) * 1.6 + 0.05, -6.5 - 0.9 - Math.cos(0.42) * 1.6), 6.4, 3.1, 0.42);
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

  // all roof tiles in one instanced mesh
  {
    const tm = new THREE.InstancedMesh(tileGeo, tileMat, tileXforms.length);
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
    tileXforms.forEach(([x, y, z, sl], i) => {
      q.setFromEuler(e.set(sl, 0, 0));
      m4.compose(new THREE.Vector3(x, y, z), q, new THREE.Vector3(1, 1, 1));
      tm.setMatrixAt(i, m4);
    });
    tm.castShadow = tm.receiveShadow = true;
    scene.add(tm);
  }
  // grown trees: a weeping willow (north bank) and maples leaning over the water (south bank)
  const maple = leafTex('maple', 128);
  const geoLists = [], clusters = [];
  {
    const w = branchTree(new THREE.Vector3(13, 0.15, -3.6), { seed: 7, height: 6.5, trunkR: 0.24, depth: 4, spread: 0.7, upBias: 0.35, kids: [3, 4], style: 'willow', clusterR: 0.3, perCluster: 10 });
    geoLists.push(w.geos);
    // hanging strands from every tip
    const n = w.tips.length * 14;
    const strands = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.03, 1), new THREE.MeshStandardMaterial({ color: '#ffffff', side: THREE.DoubleSide, roughness: 0.7 }), n);
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
    let k = 0;
    for (const tp of w.tips) for (let j = 0; j < 14; j++) {
      const len = 1.4 + R() * 2.4;
      const top = tp.clone().add(new THREE.Vector3((R() - 0.5) * 0.6, (R() - 0.5) * 0.3, (R() - 0.5) * 0.6));
      q.setFromEuler(e.set((R() - 0.5) * 0.1, R() * 6.28, (R() - 0.5) * 0.1));
      m4.compose(top.add(new THREE.Vector3(0, -len / 2, 0)), q, new THREE.Vector3(1, len, 1));
      strands.setMatrixAt(k, m4);
      strands.setColorAt(k++, new THREE.Color().setHSL(0.21 + R() * 0.06, 0.45, 0.18 + R() * 0.12));
    }
    strands.castShadow = true;
    strands.userData.noAO = true;
    scene.add(strands);
  }
  for (let i = 0; i < 13; i++) {
    const x = -36 + i * 6 + (R() - 0.5) * 2;
    const t = branchTree(new THREE.Vector3(x, 0.15, 5.6), { seed: 40 + i, height: 5.2 + R() * 1.6, trunkR: 0.2, depth: 5, spread: 0.8, upBias: 0.15, kids: [2, 3], lean: 0, clusterR: 0.5, perCluster: 95 });
    // lean the whole tree out over the canal
    const tilt = new THREE.Matrix4().makeTranslation(x, 0.15, 5.6).multiply(new THREE.Matrix4().makeRotationX(-0.3)).multiply(new THREE.Matrix4().makeTranslation(-x, -0.15, -5.6));
    t.geos.forEach((g) => g.applyMatrix4(tilt));
    t.clusters.forEach((c) => c.c.applyMatrix4(tilt));
    geoLists.push(t.geos);
    clusters.push(...t.clusters);
  }
  scene.add(treeMesh(geoLists));
  scene.add(leaves({ clusters, palette: ['#c81f12', '#e2361a', '#f2641e', '#9e1a10', '#ff8a24'], tex: maple, size: [0.09, 0.17], seed: 5, transl: 0.9, sunColor: new THREE.Color('#ff9a60') }));
  // a string of small lanterns across the canal
  {
    const cord = new THREE.QuadraticBezierCurve3(new THREE.Vector3(2, 4.2, -5.6), new THREE.Vector3(3, 3.2, 0), new THREE.Vector3(4, 4.4, 5.4));
    scene.add(new THREE.Mesh(new THREE.TubeGeometry(cord, 30, 0.01, 4), new THREE.MeshStandardMaterial({ color: '#1a1410' })));
    for (let t = 0.08; t < 0.95; t += 0.09) {
      const pnt = cord.getPoint(t);
      const l = new THREE.Mesh(new THREE.SphereGeometry(0.13, 14, 12), new THREE.MeshStandardMaterial({ color: '#2a0a04', emissive: R() < 0.5 ? '#ff6a2a' : '#ffc070', emissiveIntensity: 3 }));
      l.scale.set(1, 1.3, 1);
      l.position.copy(pnt).add(new THREE.Vector3(0, -0.2, 0));
      scene.add(l);
    }
    const pl = new THREE.PointLight('#ffa860', 6, 8, 2); pl.position.copy(cord.getPoint(0.5)).add(new THREE.Vector3(0, -0.6, 0)); scene.add(pl);
  }
  // potted plants by the doors, bicycles leaning on the lattice
  const potMat = new THREE.MeshPhysicalMaterial({ color: '#6a3a24', roughness: 0.6, clearcoat: 0.4 });
  for (let x = -40; x < 40; x += 6.2) {
    if (R() < 0.45) continue;
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.15, 0.32, 14), potMat);
    pot.position.set(x + (R() - 0.5) * 3, 0.31, -6.15);
    pot.castShadow = true;
    scene.add(pot);
    scene.add(leaves({ clusters: [{ c: pot.position.clone().add(new THREE.Vector3(0, 0.38, 0)), r: new THREE.Vector3(0.28, 0.25, 0.28), n: 140 }], palette: ['#2e5a22', '#3a6a28', '#4a7a2e'], tex: maple, size: [0.05, 0.09], seed: Math.floor(x + 99), transl: 0.4 }));
  }
  for (const bx of [-1.5, 9.8]) {
    const b = bicycle(bx < 0 ? '#1a3a5a' : '#e8e4dc');
    b.position.set(bx, 0.15, -6.05);
    b.rotation.set(0, Math.PI / 2, 0.08);
    scene.add(b);
  }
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
  const her = person({ coat: '#b8862f', pants: '#2f3542', scarf: '#7d1f2c', hairStyle: 'bun', stride: 0.2, bag: '#3a2418' });
  her.position.set(5.5, 0.15, -4.6);
  her.rotation.y = Math.PI / 2 + 0.25;
  const him = person({ height: 1.76, coat: '#2b3346', coatLen: 'short', pants: '#c3b08a', hairStyle: 'short', stride: -0.2 });
  him.position.set(6.1, 0.15, -3.95);
  him.rotation.y = Math.PI / 2 + 0.25;
  scene.add(her, him);

  camera.fov = 42;
  camera.position.set(-11, 1.45, 0.7);
  camera.lookAt(14, 0.9, -0.9);
  camera.updateProjectionMatrix();

  return {
    sunDir,
    exposure: 0.9,
    toneMapping: 'agx',
    ao: { radius: 0.5, intensity: 1.0, thickness: 1.2 },
    bloom: { strength: 0.6, radius: 0.6, threshold: 0.8 },
    grade: { uSat: 1.25, uContrast: 1.1, uGrain: 0.025, uCA: 0.0012, uSplit: 0.08, uVignette: 0.45, uShadow: new THREE.Vector3(-0.15, 0.05, 0.4), uHigh: new THREE.Vector3(0.45, 0.15, -0.25) },
    readyFrames: 15,
  };
}
