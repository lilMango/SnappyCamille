import * as THREE from 'three';
import { Sky } from 'three/examples/jsm/objects/Sky.js';
import { Reflector } from 'three/examples/jsm/objects/Reflector.js';
import { rng, fbm, waterNormals, blobTrees, tree, leaves, leafTex } from '../lib.js';

export async function build({ scene, camera, renderer }) {
  const R = rng(31);
  // sun just above the horizon, to the left of the volcano
  const elev = THREE.MathUtils.degToRad(3.2), azim = THREE.MathUtils.degToRad(-112);
  const sunDir = new THREE.Vector3(Math.sin(azim) * Math.cos(elev), Math.sin(elev), -Math.cos(azim) * Math.cos(elev)).normalize();

  const sky = new Sky();
  sky.scale.setScalar(450000);
  const su = sky.material.uniforms;
  su.turbidity.value = 7;
  su.rayleigh.value = 2.6;
  su.mieCoefficient.value = 0.006;
  su.mieDirectionalG.value = 0.86;
  su.sunPosition.value.copy(sunDir);
  scene.add(sky);
  scene.fog = new THREE.FogExp2('#b9879a', 0.000052);

  scene.add(new THREE.HemisphereLight('#9aa0d8', '#6a3a2a', 1.3));
  const sun = new THREE.DirectionalLight('#ffad6b', 4.2);
  sun.position.copy(sunDir).multiplyScalar(5000);
  scene.add(sun);

  // the volcano: radial profile + gullies, snow cap by height
  const VC = new THREE.Vector3(900, 0, -17000);
  const vGeo = new THREE.PlaneGeometry(22000, 22000, 400, 400);
  vGeo.rotateX(-Math.PI / 2);
  const p = vGeo.attributes.position;
  const col = [];
  const cSnow = new THREE.Color('#f4f1f8'), cRock = new THREE.Color('#4a3a40'), cForest = new THREE.Color('#5a2a1a'), cMid = new THREE.Color('#6b4a3a'), c = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i);
    const r = Math.hypot(x, z);
    const ang = Math.atan2(z, x);
    let h = 3300 * Math.pow(Math.max(0, 1 - r / 9800), 1.9);
    if (r < 260) h -= (260 - r) * 0.9; // crater
    const gully = fbm(ang * 9, r / 900, 4, 2);
    h += (gully - 0.5) * 160 * Math.min(1, h / 1500);
    h += fbm(x / 1400, z / 1400, 4, 6) * 220;
    p.setY(i, h);
    const snowLine = 2050 + (gully - 0.5) * 900 + fbm(ang * 30, r / 300, 3, 9) * 260;
    if (h > snowLine) c.copy(cSnow).lerp(new THREE.Color('#c9cde6'), Math.max(0, 0.55 - gully));
    else if (h > 1300) c.copy(cRock).lerp(cMid, gully);
    else c.copy(cForest).lerp(new THREE.Color('#8a3a1a'), fbm(x / 500, z / 500, 3, 4));
    col.push(c.r, c.g, c.b);
  }
  vGeo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  vGeo.computeVertexNormals();
  const volcano = new THREE.Mesh(vGeo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92 }));
  volcano.position.copy(VC);
  scene.add(volcano);

  // layered ridges between lake and volcano (aerial perspective does the rest)
  const ridge = (z, amp, colr, seed) => {
    const g = new THREE.PlaneGeometry(24000, 1600, 400, 24);
    const cols = [], cc = new THREE.Color();
    g.rotateX(-Math.PI / 2);
    const q = g.attributes.position;
    for (let i = 0; i < q.count; i++) {
      const x = q.getX(i), zz = q.getZ(i);
      const prof = Math.max(0, 1 - Math.abs(zz) / 800);
      q.setY(i, (amp * (0.4 + fbm(x / 1500, seed, 4, seed))) * prof * prof - 40);
      const fm = fbm(x / 90, zz / 90, 4, seed);
      cc.set(colr).lerp(new THREE.Color(fm > 0.55 ? '#c8601e' : fm > 0.45 ? '#8a2a18' : '#3a4a26'), 0.35 + fbm(x / 25, zz / 25, 2, seed) * 0.3);
      cols.push(cc.r, cc.g, cc.b);
    }
    g.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
    g.computeVertexNormals();
    const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 }));
    m.position.z = z;
    scene.add(m);
  };
  ridge(-4200, 400, '#4e4870', 3);
  ridge(-2900, 230, '#5a3a3a', 5);

  // lake: a mirror under a thin rippled glassy layer
  const mirror = new Reflector(new THREE.PlaneGeometry(12000, 6000), { clipBias: 0.002, textureWidth: 2048, textureHeight: 1152, color: 0x9a9aae });
  mirror.rotation.x = -Math.PI / 2;
  mirror.position.set(0, 0, -1800);
  scene.add(mirror);
  const ripple = waterNormals(256);
  ripple.repeat.set(1400, 700);
  const film = new THREE.Mesh(
    new THREE.PlaneGeometry(12000, 6000),
    new THREE.MeshPhysicalMaterial({ color: '#16263a', roughness: 0.06, metalness: 0, normalMap: ripple, normalScale: new THREE.Vector2(0.35, 0.35), transparent: true, opacity: 0.38, depthWrite: false })
  );
  film.rotation.x = -Math.PI / 2;
  film.position.set(0, 0.05, -1800);
  scene.add(film);
  const water = { material: { uniforms: { time: { value: 0 } } } };

  const FOREST = ['#3a4a1c', '#5a2a14', '#8a2a12', '#b8401a', '#d8681e', '#e8a024', '#c8361a', '#7a1a10'];
  // shores with autumn forest (distant: blob trees)
  const shore = (x0, x1, zNear, zFar, side, seed) => {
    const g = new THREE.PlaneGeometry(x1 - x0, zNear - zFar, 260, 260);
    const cols = [], cc = new THREE.Color();
    g.rotateX(-Math.PI / 2);
    const q = g.attributes.position;
    for (let i = 0; i < q.count; i++) {
      const x = q.getX(i) + (x0 + x1) / 2, z = q.getZ(i);
      const d = side * (x - (side > 0 ? x0 : x1)); // distance from the water edge
      q.setY(i, Math.max(-6, Math.min(1, d / 260) * (14 + fbm(x / 260, z / 260, 4, seed) * 120) - 4));
      const n = fbm(x / 40, z / 40, 4, seed + 3), n2 = fbm(x / 13, z / 13, 2, seed + 8);
      const k = Math.min(FOREST.length - 1, Math.floor(n * FOREST.length * 1.4 - 1.5 + n2 * 1.5));
      cc.set(FOREST[Math.max(0, k)]).multiplyScalar(0.75 + n2 * 0.5);
      cols.push(cc.r, cc.g, cc.b);
    }
    g.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
    g.computeVertexNormals();
    const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 }));
    m.position.set((x0 + x1) / 2, 0, (zNear + zFar) / 2);
    scene.add(m);
    return (x, z) => {
      const d = side * (x - (side > 0 ? x0 : x1));
      return Math.max(-6, Math.min(1, d / 260) * (14 + fbm(x / 260, z / 260, 4, seed) * 120) - 4);
    };
  };
  const hL = shore(-3000, -260, 400, -2600, -1, 2);
  const hR = shore(380, 3000, 400, -2200, 1, 7);
  const items = [];
  const pal = ['#c8361a', '#e2641e', '#f0a020', '#9e1a12', '#d8b02a', '#5a6a22', '#3d5520', '#b8481a'];
  for (let i = 0; i < 42000; i++) {
    const left = R() < 0.55;
    const x = left ? -300 - R() * 2400 : 420 + R() * 2400;
    const z = 300 - R() * (left ? 1900 : 1700);
    const y = left ? hL(x, z) : hR(x, z);
    if (y < 1) continue;
    const s = 4 + R() * 3.5;
    items.push({ pos: new THREE.Vector3(x, y + s * 0.7, z), scale: new THREE.Vector3(s, s * (0.9 + R() * 0.5), s), color: pal[Math.floor(R() * pal.length)], rot: R() * 6 });
  }
  scene.add(blobTrees(items));

  // a maple branch framing the top-left corner
  const maple = leafTex('maple', 128);
  const t = tree(new THREE.Vector3(-26, -2, 168), { h: 16, r: 0.5, crown: 7, seed: 3, lean: -0.25, nLeaves: 9000 });
  scene.add(t.group);
  scene.add(leaves({ clusters: t.clusters, palette: ['#e2361a', '#f2641e', '#c81f12', '#ff8a24', '#f5b52a'], tex: maple, size: [0.18, 0.32], seed: 4, transl: 1.4, sunColor: new THREE.Color('#ffa060') }));

  camera.fov = 30;
  camera.near = 1;
  camera.far = 60000;
  camera.position.set(-6, 9, 205);
  camera.lookAt(500, 1150, -17000);
  camera.updateProjectionMatrix();

  return {
    sunDir,
    exposure: 0.78,
    bloom: { strength: 0.5, radius: 0.7, threshold: 0.8 },
    grade: { uSat: 1.12, uContrast: 1.08, uSplit: 0.06, uVignette: 0.4 },
    update: (t) => { water.material.uniforms.time.value = t * 0.4; },
    readyFrames: 15,
  };
}
