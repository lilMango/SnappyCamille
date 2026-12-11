import * as THREE from 'three';
import { Sky } from 'three/examples/jsm/objects/Sky.js';
import { rng, canvasTex, tree, leaves, leafTex, person, PBR, pbrMaps, pbrMaterial, envFrom, pfbm, branchTree, treeMesh, carModel } from '../lib.js';

export async function build({ scene, camera, renderer }) {
  const R = rng(71);
  const elev = THREE.MathUtils.degToRad(8.5), azim = THREE.MathUtils.degToRad(82);
  const sunDir = new THREE.Vector3(Math.sin(azim) * Math.cos(elev), Math.sin(elev), -Math.cos(azim) * Math.cos(elev)).normalize();
  const sky = new Sky();
  sky.scale.setScalar(450000);
  const u = sky.material.uniforms;
  u.turbidity.value = 4; u.rayleigh.value = 1.4; u.mieCoefficient.value = 0.004; u.mieDirectionalG.value = 0.8;
  u.sunPosition.value.copy(sunDir);
  scene.add(sky);
  {
    const env = new THREE.Scene();
    const s2 = new Sky(); s2.scale.setScalar(450000);
    for (const k of ['turbidity', 'rayleigh', 'mieCoefficient', 'mieDirectionalG', 'sunPosition']) s2.material.uniforms[k].value = u[k].value;
    env.add(s2);
    const g = new THREE.Mesh(new THREE.CircleGeometry(500, 32), new THREE.MeshBasicMaterial({ color: '#8a7050' }));
    g.rotation.x = -Math.PI / 2; g.position.y = -1;
    env.add(g);
    scene.environment = envFrom(renderer, env, 0.05);
    scene.environmentIntensity = 0.45;
  }
  scene.fog = new THREE.FogExp2('#c8b496', 0.0026);

  scene.add(new THREE.HemisphereLight('#c8d4f0', '#8a6a2a', 0.6));
  const sun = new THREE.DirectionalLight('#ffd49a', 5.5);
  sun.target.position.set(0, 0, -22);
  sun.position.copy(sun.target.position).addScaledVector(sunDir, 90);
  sun.castShadow = true;
  sun.shadow.mapSize.set(4096, 4096);
  Object.assign(sun.shadow.camera, { left: -45, right: 45, top: 45, bottom: -45, near: 1, far: 220 });
  sun.shadow.bias = -0.0003;
  sun.shadow.normalBias = 0.04;
  scene.add(sun, sun.target);

  // paving: worn granite setts in a grid
  const setts = PBR.setts([158, 150, 138], 512);
  for (const t of [setts.map, setts.normalMap, setts.roughnessMap]) t.repeat.set(30, 110);
  const paving = canvasTex(512, 512, (g, w, h) => {
    g.fillStyle = '#9a8f80'; g.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 32)
      for (let x = (y / 32) % 2 ? 0 : -24; x < w; x += 48) {
        const v = 130 + Math.random() * 50;
        g.fillStyle = `rgb(${v + 10},${v + 4},${v - 8})`;
        g.fillRect(x + 2, y + 2, 44, 28);
      }
  }, { repeat: [24, 90] });
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(60, 220), pbrMaterial(setts));
  ground.rotation.x = -Math.PI / 2;
  ground.position.z = -80;
  ground.receiveShadow = true;
  scene.add(ground);

  // two rows of ginkgo (columnar crowns)
  const ginkgo = leafTex('ginkgo', 128);
  const canopy = [], litter = [], treeGeos = [];
  for (const s of [-1, 1])
    for (let i = 0; i < 15; i++) {
      const z = 6 - i * 7.2 + (R() - 0.5);
      const x = s * (6.6 + (R() - 0.5) * 0.4);
      const t = branchTree(new THREE.Vector3(x, 0, z), { seed: 100 + i * 2 + (s > 0 ? 1 : 0), height: 12.5 + R() * 2.5, trunkR: 0.3, depth: 5, spread: 0.95, upBias: 0.3, kids: [2, 3], style: 'ginkgo', clusterR: 0.85, perCluster: 150, leafFrom: 2, trunkFrac: 0.26 });
      treeGeos.push(t.geos);
      canopy.push(...t.clusters);
      litter.push({ c: new THREE.Vector3(x, 0.02, z), r: new THREE.Vector3(3.8, 0, 3.8), n: 4200 });
      litter.push({ c: new THREE.Vector3(x * 0.45, 0.02, z), r: new THREE.Vector3(2.6, 0, 3.6), n: 700 });
    }
  scene.add(treeMesh(treeGeos));
  const GOLD = ['#ffcc14', '#ffdc3a', '#f5b80c', '#ffe866', '#e8a40c', '#f0c830'];
  scene.add(leaves({ clusters: canopy, palette: GOLD, tex: ginkgo, size: [0.12, 0.2], seed: 3, transl: 1.2, sunColor: new THREE.Color('#ffe0a0') }));
  scene.add(leaves({ clusters: litter, palette: ['#f2b814', '#ffd03a', '#d89a0c', '#e8c040', '#b8820a'], tex: ginkgo, size: [0.11, 0.17], seed: 4, mode: 'ground', transl: 0.5, castShadow: false }));
  // leaves in the air
  scene.add(leaves({ clusters: [{ c: new THREE.Vector3(0, 4, -12), r: new THREE.Vector3(9, 4, 18), n: 900 }], palette: GOLD, tex: ginkgo, size: [0.08, 0.12], seed: 5, mode: 'air', transl: 1.4, sunColor: new THREE.Color('#ffe0a0') }));

  // facade tile: one window bay, one floor (3.4 m)
  const facade = pbrMaps(256, (u2, v2) => {
    const win = u2 > 0.2 && u2 < 0.8 && v2 > 0.25 && v2 < 0.78;
    const sill = !win && u2 > 0.17 && u2 < 0.83 && v2 > 0.2 && v2 < 0.25;
    const n = pfbm(u2, v2, 8, 4, 33);
    const glassRef = 0.3 + 0.4 * (1 - v2);
    return win ? { h: 0.1, c: [60 * glassRef + 30, 70 * glassRef + 34, 80 * glassRef + 40], r: 0.06 } : { h: sill ? 0.95 : 0.7 + n * 0.08, c: [205 + n * 20, 196 + n * 18, 182 + n * 16], r: 0.85 };
  }, { strength: 5 });
  // hedges and low buildings beyond the trees
  const hedgeMaps = pbrMaps(256, (u2, v2) => { const n = pfbm(u2, v2, 24, 4, 44), c = pfbm(u2, v2, 64, 2, 45); return { h: n * 0.7 + c * 0.3, c: [50 + n * 50 + c * 20, 72 + n * 60 + c * 20, 30 + n * 25], r: 0.9 }; }, { strength: 7 });
  for (const t of [hedgeMaps.map, hedgeMaps.normalMap, hedgeMaps.roughnessMap]) t.repeat.set(1, 120);
  const hedge = pbrMaterial(hedgeMaps);
  for (const s of [-1, 1]) {
    const h = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.1, 200), hedge);
    h.position.set(s * 10.2, 0.55, -80);
    h.castShadow = h.receiveShadow = true;
    scene.add(h);
    if (s > 0) continue; // sun side stays open
    for (let z = 10; z > -170; z -= 16 + R() * 10) {
      const hgt = 9 + R() * 18;
      const fm = facade.map.clone(), fn = facade.normalMap.clone(), fr = facade.roughnessMap.clone();
      for (const t of [fm, fn, fr]) { t.repeat.set(3, Math.round(hgt / 3.4)); t.needsUpdate = true; }
      const b = new THREE.Mesh(new THREE.BoxGeometry(12, hgt, 14), new THREE.MeshStandardMaterial({ map: fm, normalMap: fn, roughnessMap: fr, roughness: 1, color: ['#ffffff', '#f0e8dc', '#e8e0d4', '#d8d0c8'][Math.floor(R() * 4)] }));
      b.position.set(s * (22 + R() * 4), hgt / 2, z);
      b.castShadow = b.receiveShadow = true;
      scene.add(b);
    }
  }

  // side road beyond the right-hand trees, with parked cars
  {
    const road = new THREE.Mesh(new THREE.PlaneGeometry(7, 220), pbrMaterial(PBR.asphalt(0.2, 512), { color: '#8a8a90' }));
    road.material.map.repeat.set(4, 120); road.material.normalMap.repeat.set(4, 120); road.material.roughnessMap.repeat.set(4, 120);
    road.rotation.x = -Math.PI / 2; road.position.set(13.5, 0.01, -80); road.receiveShadow = true;
    scene.add(road);
    const paints = ['#e8e6e0', '#1a2a4a', '#6a0f14', '#2a2a2c', '#c8c4b8', '#3a4a3a'];
    for (let z = 4, k = 0; z > -90; z -= 5.4 + R() * 2.5, k++) {
      if (R() < 0.25) continue;
      const c = carModel({ paint: paints[k % paints.length] });
      c.position.set(11.4, 0, z); c.rotation.y = R() < 0.5 ? 0 : Math.PI;
      scene.add(c);
    }
  }
  // benches and a few parked bicycles along the hedge line
  const benchWood = pbrMaterial(PBR.wood([140, 100, 64]));
  const iron = new THREE.MeshStandardMaterial({ color: '#2a2e2c', roughness: 0.5, metalness: 0.7 });
  for (let z = -3; z > -80; z -= 14.4) {
    const b = new THREE.Group();
    b.position.set(-5.6, 0, z + 7);
    b.rotation.y = Math.PI / 2;
    for (let i = 0; i < 4; i++) { const sl = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.04, 0.1), benchWood); sl.position.set(0, 0.45, -0.15 + i * 0.11); b.add(sl); }
    for (let i = 0; i < 3; i++) { const sl = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.1, 0.035), benchWood); sl.position.set(0, 0.62 + i * 0.12, -0.24); sl.rotation.x = -0.15; b.add(sl); }
    for (const x of [-0.8, 0.8]) { const leg = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.45, 0.5), iron); leg.position.set(x, 0.22, -0.05); b.add(leg); }
    b.traverse((o) => { if (o.isMesh) o.castShadow = o.receiveShadow = true; });
    scene.add(b);
  }
  const bike = (x, z, ry, col) => {
    const g = new THREE.Group();
    const tube = new THREE.MeshPhysicalMaterial({ color: col, roughness: 0.3, metalness: 0.4, clearcoat: 1 });
    const tyreM = new THREE.MeshStandardMaterial({ color: '#151515', roughness: 0.8 });
    for (const wz of [-0.52, 0.52]) {
      const w = new THREE.Mesh(new THREE.TorusGeometry(0.33, 0.022, 8, 32), tyreM);
      w.position.set(0, 0.35, wz); w.rotation.y = Math.PI / 2; g.add(w);
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.08, 8), iron);
      hub.position.set(0, 0.35, wz); hub.rotation.z = Math.PI / 2; g.add(hub);
    }
    const T = (a, b2) => { const c = new THREE.LineCurve3(a, b2); const m = new THREE.Mesh(new THREE.TubeGeometry(c, 1, 0.018, 6), tube); g.add(m); };
    const V = (yy, zz) => new THREE.Vector3(0, yy, zz);
    T(V(0.35, -0.52), V(0.62, -0.12)); T(V(0.62, -0.12), V(0.35, 0.12)); T(V(0.35, 0.12), V(0.35, -0.52));
    T(V(0.62, -0.12), V(0.68, 0.38)); T(V(0.35, 0.12), V(0.66, 0.4)); T(V(0.68, 0.38), V(0.35, 0.52));
    T(V(0.62, -0.12), V(0.8, -0.18)); T(V(0.68, 0.38), V(0.95, 0.42));
    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.05, 0.22), tyreM); seat.position.set(0, 0.82, -0.2); g.add(seat);
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.5, 6), iron); bar.rotation.z = Math.PI / 2; bar.position.set(0, 0.96, 0.42); g.add(bar);
    const basket = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.2, 0.25), new THREE.MeshStandardMaterial({ color: '#555', roughness: 0.5, metalness: 0.6, wireframe: true }));
    basket.position.set(0, 0.88, 0.62); g.add(basket);
    g.position.set(x, 0, z); g.rotation.y = ry; g.rotation.z = 0.12;
    g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
    scene.add(g);
  };
  bike(5.1, -11, 0.2, '#e8e4dc'); bike(5.15, -12.1, 0.25, '#1a3a5a'); bike(5.1, -13.2, 0.15, '#6a1a1a');

  // lamp posts
  const metal = new THREE.MeshStandardMaterial({ color: '#1f2a24', roughness: 0.45, metalness: 0.7 });
  for (const s of [-1, 1])
    for (let z = 2.5; z > -90; z -= 14.4) {
      const p = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.09, 4.2, 10), metal);
      p.position.set(s * 5.2, 2.1, z);
      p.castShadow = true;
      scene.add(p);
      const h = new THREE.Mesh(new THREE.SphereGeometry(0.22, 16, 12), new THREE.MeshStandardMaterial({ color: '#fff6e0', emissive: '#ffe2b0', emissiveIntensity: 0.4, roughness: 0.2 }));
      h.position.set(s * 5.2, 4.35, z);
      scene.add(h);
    }

  // her and him walking away down the avenue; a few others further on
  const her = person({ coat: '#b8862f', pants: '#2f3542', scarf: '#7d1f2c', hairStyle: 'bun', stride: 0.22, bag: '#3a2418' });
  her.position.set(-0.55, 0, -7.5);
  her.rotation.y = Math.PI;
  const him = person({ height: 1.76, coat: '#2b3346', coatLen: 'short', pants: '#c3b08a', hairStyle: 'short', stride: -0.22 });
  him.position.set(0.5, 0, -7.9);
  him.rotation.y = Math.PI;
  scene.add(her, him);
  const coats = ['#6a5a4a', '#2a2a30', '#8a3a2a', '#4a5a6a', '#d8d0c0'];
  for (let i = 0; i < 7; i++) {
    const f = person({ height: 1.55 + R() * 0.25, coat: coats[i % coats.length], coatLen: R() < 0.5 ? 'long' : 'short', pants: '#2a2a30', stride: (R() - 0.5) * 0.5, hairStyle: R() < 0.3 ? 'bun' : R() < 0.5 ? 'long' : 'short' });
    f.position.set((R() - 0.5) * 7, 0, -22 - R() * 45);
    f.rotation.y = R() < 0.6 ? Math.PI : 0;
    scene.add(f);
  }

  camera.fov = 42;
  camera.position.set(0.6, 1.62, 6);
  camera.lookAt(0, 4.2, -60);
  camera.updateProjectionMatrix();

  return {
    sunDir,
    exposure: 0.62,
    toneMapping: 'agx',
    ao: { radius: 0.6, intensity: 1.0, thickness: 1.5 },
    rays: { color: '#ffe2a8', intensity: 0.35, glow: 0.9, density: 0.6, decay: 0.96, weight: 0.7 },
    bloom: { strength: 0.4, radius: 0.65, threshold: 0.9 },
    grade: { uSat: 1.32, uContrast: 1.12, uGrain: 0.025, uCA: 0.0012, uSplit: 0.06, uVignette: 0.42 },
    readyFrames: 15,
  };
}
