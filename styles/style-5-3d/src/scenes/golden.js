import * as THREE from 'three';
import { Sky } from 'three/examples/jsm/objects/Sky.js';
import { rng, fbm, envFrom, branchTree, treeMesh, leaves, leafTex, grass, PBR, pbrMaterial, bicycle } from '../lib.js';
import { buildCity } from '../city.js';
import { person5 } from '../people.js';

// Golden hour over Tokyo: the couple on a stone wall at the edge of a hill,
// under a big maple, looking out over a hazy skyline as the sun goes down.
export async function build({ scene, camera, renderer }) {
  const R = rng(88);
  const sunDir = new THREE.Vector3(0.2, 0.03, -1).normalize();
  const sky = new Sky();
  sky.scale.setScalar(450000);
  const u = sky.material.uniforms;
  u.turbidity.value = 8; u.rayleigh.value = 3.0; u.mieCoefficient.value = 0.005; u.mieDirectionalG.value = 0.92;
  u.sunPosition.value.copy(sunDir);
  scene.add(sky);
  {
    const env = new THREE.Scene();
    const s2 = new Sky(); s2.scale.setScalar(450000);
    for (const k of ['turbidity', 'rayleigh', 'mieCoefficient', 'mieDirectionalG', 'sunPosition']) s2.material.uniforms[k].value = u[k].value;
    env.add(s2);
    scene.environment = envFrom(renderer, env, 0.05);
    scene.environmentIntensity = 0.35;
  }
  scene.fog = new THREE.FogExp2('#d8845a', 0.00055);
  scene.add(new THREE.HemisphereLight('#8a7cb8', '#2a1a16', 0.3));
  const sun = new THREE.DirectionalLight('#ffb070', 4.5);
  sun.position.copy(sunDir).multiplyScalar(60);
  sun.castShadow = true;
  sun.shadow.mapSize.set(4096, 4096);
  Object.assign(sun.shadow.camera, { left: -14, right: 14, top: 14, bottom: -14, near: 1, far: 200 });
  sun.shadow.bias = -0.0003; sun.shadow.normalBias = 0.03;
  scene.add(sun);

  // the hill: flat top where we stand, dropping away to the city plain
  const hillY = (x, z) => (z > -2 ? fbm(x / 6, z / 6, 3, 4) * 0.4 - 0.1 : -95 * Math.pow(Math.min(1, (-2 - z) / 160), 0.7) + fbm(x / 40, z / 40, 4, 5) * 8);
  {
    const g = new THREE.PlaneGeometry(600, 420, 300, 260);
    g.rotateX(-Math.PI / 2);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i) - 190; p.setXYZ(i, x, hillY(x, z), z); }
    g.computeVertexNormals();
    const floor = PBR.forestFloor();
    for (const t of [floor.map, floor.normalMap, floor.roughnessMap]) t.repeat.set(120, 90);
    const m = new THREE.Mesh(g, pbrMaterial(floor, { color: '#5a4a2a' }));
    m.receiveShadow = true;
    scene.add(m);
  }
  // the plain the city stands on
  {
    const plain = new THREE.Mesh(new THREE.PlaneGeometry(12000, 9000), new THREE.MeshStandardMaterial({ color: '#3a3030', roughness: 1 }));
    plain.rotation.x = -Math.PI / 2; plain.position.set(0, -96.5, -4200);
    scene.add(plain);
  }
  // the city on the plain below, fading into haze
  const specs = [];
  for (let i = 0; i < 260; i++) {
    const z = -650 - Math.pow(R(), 0.7) * 2600, x = (R() - 0.5) * (1200 + (-z) * 1.0);
    const far = -z / 2400;
    const h = 12 + Math.pow(R(), 2.6) * (40 + 160 * Math.max(0, 1 - Math.abs(x - 300) / 1400));
    specs.push({ x, z, w: 16 + R() * 34, d: 16 + R() * 34, h, rotY: (R() - 0.5) * 0.3, type: h > 70 ? 'glass' : ['tile', 'concrete', 'apartment'][Math.floor(R() * 3)], variant: Math.floor(R() * 3), shop: false, signs: false, seed: i + 1 });
    void far;
  }
  const city = buildCity(specs, { emissive: 1.3 });
  city.position.y = -96;
  scene.add(city);
  // a lattice broadcast tower on the skyline
  {
    const t = new THREE.Group();
    const steel = new THREE.MeshStandardMaterial({ color: '#c8482a', roughness: 0.6, metalness: 0.5 });
    const H = 300, base = 42;
    const legs = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
    const at = (y, [sx, sz]) => { const w = base * Math.pow(1 - y / H, 1.6) + 2; return new THREE.Vector3(sx * w, y, sz * w); };
    const bar = (a, b, r) => { const len = a.distanceTo(b); const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 5), steel); m.position.copy(a).lerp(b, 0.5); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize()); t.add(m); };
    for (let y = 0; y < H - 10; y += 15) for (let k = 0; k < 4; k++) {
      const l0 = legs[k], l1 = legs[(k + 1) % 4];
      bar(at(y, l0), at(y + 15, l0), 1.2);
      bar(at(y, l0), at(y, l1), 0.5);
      bar(at(y, l0), at(y + 15, l1), 0.35);
    }
    for (const y of [120, 225]) { const deck = new THREE.Mesh(new THREE.BoxGeometry(base * 0.9 * Math.pow(1 - y / H, 1.6) * 2 + 8, 6, base * 0.9 * Math.pow(1 - y / H, 1.6) * 2 + 8), steel); deck.position.y = y; t.add(deck); }
    bar(new THREE.Vector3(0, H - 10, 0), new THREE.Vector3(0, H + 40, 0), 1);
    t.position.set(520, -96, -1900);
    scene.add(t);
  }
  // stone wall at the hill's edge, the couple sitting on it, a bicycle leaning nearby
  const wallTop = 0.55;
  {
    const stone = pbrMaterial(PBR.stoneBlock([150, 140, 126], 256, 23));
    for (const t of [stone.map, stone.normalMap, stone.roughnessMap]) t.repeat.set(4, 0.5);
    const wall = new THREE.Mesh(new THREE.BoxGeometry(7, wallTop + 0.3, 0.5), stone);
    wall.position.set(-0.6, wallTop / 2 - 0.15, -1.6);
    wall.castShadow = wall.receiveShadow = true;
    scene.add(wall);
  }
  const place = (p, x, h) => { const k = h / 1.65; p.position.set(x, wallTop + 0.06 - 0.48 * k, -1.62); p.rotation.y = Math.PI; scene.add(p); };
  place(person5({ height: 1.62, coat: '#b8862f', coatStyle: 'trench', pants: '#2f3542', hair: '#1c1410', hairStyle: 'bun', skin: '#e2b8a0', scarf: '#7d1f2c', sit: true, armSwing: 0.15, seed: 3, headTurn: -0.25, lean: 0.05 }), -0.28, 1.62);
  place(person5({ height: 1.76, male: true, coat: '#2b3346', pants: '#4a6a8a', pantsKind: 'denim', hair: '#0e0a08', skin: '#c99878', sit: true, armSwing: 0.1, seed: 7, headTurn: 0.2, lean: 0.08 }), 0.32, 1.76);
  { const b = bicycle('#e8e4dc'); b.position.set(2.1, 0, -1.25); b.rotation.set(0, 0.1, -0.14); scene.add(b); }
  // a big spreading maple on the left, backlit
  const maple = leafTex('maple', 128);
  {
    const t = branchTree(new THREE.Vector3(-3.0, hillY(-3.0, -1.6) - 0.1, -1.6), { seed: 31, height: 9, trunkR: 0.36, depth: 6, spread: 1.0, upBias: 0.0, kids: [2, 3], lean: 0.32, radRatio: 0.56, clusterR: 0.8, perCluster: 95, trunkFrac: 0.42, leafFrom: 4 });
    scene.add(treeMesh([t.geos]));
    scene.add(leaves({ clusters: t.clusters, palette: ['#b8260f', '#d8401a', '#8e1a0c', '#e8601e', '#6a120a'], tex: maple, size: [0.12, 0.22], seed: 6, transl: 1.6, sunColor: new THREE.Color('#ff9a50') }));
  }
  // dry grass and pampas plumes on the hilltop
  scene.add(grass({ area: { x0: -12, x1: 12, z0: -1.3, z1: 1.6 }, n: 30000, h: [0.12, 0.45], palette: ['#5a4a2a', '#4a3a22', '#6a5430', '#3a2e1a', '#7a6034'], heightAt: hillY, seed: 9 }));
  // birds
  {
    const bm = new THREE.MeshBasicMaterial({ color: '#3a2420', side: THREE.DoubleSide });
    for (let i = 0; i < 14; i++) {
      const b = new THREE.Group();
      for (const s2 of [-1, 1]) { const w = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.16), bm); w.position.x = s2 * 0.42; w.rotation.z = s2 * (0.15 + R() * 0.45); b.add(w); }
      b.position.set(20 + i * 7 + R() * 10, 28 + R() * 14 + i * 1.2, -150 - R() * 60);
      b.rotation.set(0, 0, (R() - 0.5) * 0.3);
      scene.add(b);
    }
  }
  camera.fov = 42;
  camera.near = 0.1;
  camera.far = 20000;
  camera.position.set(0.9, 1.25, 4.2);
  camera.lookAt(0.6, 14, -200);
  camera.updateProjectionMatrix();
  return {
    sunDir,
    exposure: 0.48,
    toneMapping: 'agx',
    ao: { radius: 0.4, intensity: 0.9, thickness: 1 },
    rays: { color: '#ffb070', intensity: 0.22, glow: 1.0, base: 0.03, wide: 0.0, power: 200, density: 0.85, decay: 0.965, weight: 0.7, sunSize: 0.012 },
    bloom: { strength: 0.25, radius: 0.3, threshold: 0.95 },
    grade: { uSat: 1.2, uContrast: 1.14, uSplit: 0.08, uVignette: 0.5, uGrain: 0.03, uCA: 0.0012, uShadow: new THREE.Vector3(-0.05, -0.02, 0.25), uHigh: new THREE.Vector3(0.45, 0.2, -0.15) },
    readyFrames: 12,
  };
}
