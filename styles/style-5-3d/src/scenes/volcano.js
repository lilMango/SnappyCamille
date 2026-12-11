import * as THREE from 'three';
import { Sky } from 'three/examples/jsm/objects/Sky.js';
import { Reflector } from 'three/examples/jsm/objects/Reflector.js';
import { rng, fbm, waterNormals, blobTrees, tree, leaves, leafTex, envFrom, forestCards, treeCardTex, grass, rockGeo, PBR, pbrMaterial, canvasTex, branchTree, treeMesh } from '../lib.js';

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
  {
    const env = new THREE.Scene();
    const s2 = new Sky(); s2.scale.setScalar(450000);
    for (const k of ['turbidity', 'rayleigh', 'mieCoefficient', 'mieDirectionalG', 'sunPosition']) s2.material.uniforms[k].value = su[k].value;
    env.add(s2);
    scene.environment = envFrom(renderer, env, 0.05);
    scene.environmentIntensity = 0.6;
  }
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
  const broad = treeCardTex('broad', 3), conifer = treeCardTex('conifer', 4);
  const half = Math.floor(items.length * 0.7);
  const asCard = (it, k) => ({ pos: it.pos.clone().setY(it.pos.y - it.scale.y * 0.75), scale: new THREE.Vector3(it.scale.x * 2.2, it.scale.y * (k ? 3.2 : 2.4), it.scale.x * 2.2), color: k ? ['#3a4a2a', '#2e3e24', '#4a5530'][Math.floor(R() * 3)] : it.color, rot: it.rot });
  scene.add(forestCards(items.slice(0, half).map((it) => asCard(it, 0)), { tex: broad }));
  scene.add(forestCards(items.slice(half).map((it) => asCard(it, 1)), { tex: conifer }));

  // a grown maple framing the top-left corner (placed after the shore exists, see below)
  const maple = leafTex('maple', 128);

  // foreground shore the camera stands on
  const shoreH = (x, z) => Math.max(-0.6, (z - 196) * 0.05 + fbm(x / 9, z / 9, 3, 12) * 0.6 - 0.25);
  {
    const g = new THREE.PlaneGeometry(400, 120, 200, 60);
    g.rotateX(-Math.PI / 2);
    const q = g.attributes.position;
    for (let i = 0; i < q.count; i++) { const x = q.getX(i), z = q.getZ(i) + 240; q.setXYZ(i, x, shoreH(x, z), z); }
    g.computeVertexNormals();
    const floor = PBR.forestFloor();
    for (const t of [floor.map, floor.normalMap, floor.roughnessMap]) t.repeat.set(40, 12);
    const m = new THREE.Mesh(g, pbrMaterial(floor, { color: '#7a6a48' }));
    m.receiveShadow = true;
    scene.add(m);
  }
  scene.add(grass({ area: { x0: -60, x1: 60, z0: 197, z1: 232 }, n: 60000, h: [0.4, 1.1], palette: ['#b8a46a', '#c8b480', '#a8925a', '#8a7a48', '#d4c49a'], heightAt: shoreH, seed: 6 }));
  // susuki plumes: silvery feathery heads on tall stems
  {
    const n = 2200, R2 = rng(77);
    const feather = canvasTex(64, 256, (g, w, h) => {
      g.strokeStyle = 'rgba(255,250,240,0.9)'; g.lineWidth = 1.5;
      g.beginPath(); g.moveTo(w / 2, h); g.lineTo(w / 2, 6); g.stroke();
      g.lineWidth = 1;
      for (let i = 0; i < 420; i++) {
        const y = 8 + Math.random() * (h - 20), s = Math.random() < 0.5 ? -1 : 1, len = 6 + Math.random() * 22 * (1 - Math.abs(y / h - 0.45));
        g.strokeStyle = `rgba(255,${240 + Math.random() * 15},${215 + Math.random() * 30},${0.35 + Math.random() * 0.5})`;
        g.beginPath(); g.moveTo(w / 2, y); g.lineTo(w / 2 + s * len * 0.7, y - len * 0.7); g.stroke();
      }
    });
    const fg = new THREE.PlaneGeometry(0.11, 0.42);
    const fg2 = fg.clone(); fg2.rotateY(Math.PI / 2);
    const plumeGeo = fg;
    const plume = new THREE.InstancedMesh(plumeGeo, new THREE.MeshStandardMaterial({ map: feather, transparent: true, alphaTest: 0.08, side: THREE.DoubleSide, roughness: 0.8, color: '#f2e6cc', emissive: '#4a3a2a', depthWrite: false }), n);
    const stem = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.004, 0.006, 1, 4), new THREE.MeshStandardMaterial({ color: '#9a8a5a', roughness: 0.8 }), n);
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
    for (let i = 0; i < n; i++) {
      let x = -45 + R2() * 90, z = 199 + R2() * 30;
      if (Math.hypot(x + 2, z - 214) < 4.5) z -= 7;
      const h = 1.3 + R2() * 0.8, lean = 0.15 + R2() * 0.25;
      const base = new THREE.Vector3(x, shoreH(x, z), z);
      q.setFromEuler(e.set(0, 0, -lean));
      m4.compose(base.clone().add(new THREE.Vector3(Math.sin(lean) * h * 0.5, h * 0.5, 0)), q, new THREE.Vector3(1, h, 1));
      stem.setMatrixAt(i, m4);
      q.setFromEuler(e.set(0.15, Math.atan2(-2 - x, 214 - z) + (R2() - 0.5) * 0.8, -lean - 0.5));
      m4.compose(base.clone().add(new THREE.Vector3(Math.sin(lean) * h + 0.08, h + 0.1, 0)), q, new THREE.Vector3(1, 1, 1));
      plume.setMatrixAt(i, m4);
    }
    for (const im of [stem, plume]) { im.castShadow = true; im.userData.noAO = true; scene.add(im); }
  }
  // rocks along the waterline
  const rockMat = pbrMaterial(PBR.stoneBlock([110, 104, 96], 256, 61));
  for (let i = 0; i < 40; i++) {
    const x = -50 + R() * 100, z = 192 + R() * 10;
    const r = new THREE.Mesh(rockGeo(i + 20, 3), rockMat);
    const s2 = 0.3 + R() * 1.1;
    r.scale.set(s2 * 1.4, s2 * 0.8, s2);
    r.position.set(x, shoreH(x, z) - s2 * 0.15, z);
    r.rotation.y = R() * 6;
    r.castShadow = r.receiveShadow = true;
    scene.add(r);
  }
  {
    const mt = branchTree(new THREE.Vector3(-8, shoreH(-8, 206), 206), { seed: 9, height: 5.5, trunkR: 0.2, depth: 5, spread: 0.9, upBias: 0.05, kids: [2, 3], lean: 0.75, clusterR: 0.7, perCluster: 120 });
    scene.add(treeMesh([mt.geos]));
    scene.add(leaves({ clusters: mt.clusters, palette: ['#e2361a', '#f2641e', '#c81f12', '#ff8a24', '#f5b52a'], tex: maple, size: [0.12, 0.22], seed: 4, transl: 1.4, sunColor: new THREE.Color('#ffa060') }));
  }
  // a red torii standing in the shallows
  {
    const lac = PBR.lacquer(256);
    const verm = pbrMaterial(lac, { clearcoat: 0.7, clearcoatRoughness: 0.2 }, THREE.MeshPhysicalMaterial);
    const black = new THREE.MeshPhysicalMaterial({ color: '#1a1410', roughness: 0.5, clearcoat: 0.3 });
    const g = new THREE.Group();
    const P = (geo, m, x, y, z) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; g.add(o); };
    for (const x of [-2.2, 2.2]) P(new THREE.CylinderGeometry(0.32, 0.36, 7.5, 20), verm, x, 3.0, 0);
    P(new THREE.BoxGeometry(6.4, 0.42, 0.55), verm, 0, 6.1, 0);
    P(new THREE.BoxGeometry(7.2, 0.3, 0.68), black, 0, 6.45, 0);
    P(new THREE.BoxGeometry(5.4, 0.3, 0.28), verm, 0, 5.1, 0);
    P(new THREE.BoxGeometry(0.28, 0.75, 0.24), verm, 0, 5.6, 0);
    g.position.set(-24, -0.8, 128);
    g.rotation.y = 0.35;
    scene.add(g);
  }
  // a wooden rowboat with someone at the oars
  {
    const wood = pbrMaterial(PBR.wood([110, 74, 46]));
    const hull = new THREE.Mesh(new THREE.SphereGeometry(1, 28, 12, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), wood);
    hull.scale.set(0.75, 0.45, 2.2);
    hull.material.side = THREE.DoubleSide;
    const boat = new THREE.Group();
    boat.add(hull);
    for (const s2 of [-1, 1]) {
      const oar = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 2.6, 6), wood);
      oar.position.set(s2 * 1.1, -0.05, 0.1); oar.rotation.z = s2 * 1.25; boat.add(oar);
    }
    const rower = new THREE.Mesh(new THREE.CapsuleGeometry(0.2, 0.45, 4, 10), new THREE.MeshStandardMaterial({ color: '#2a2a34', roughness: 0.8 }));
    rower.position.set(0, 0.35, 0.2); boat.add(rower);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.13, 12, 10), new THREE.MeshStandardMaterial({ color: '#c8a080' }));
    head.position.set(0, 0.8, 0.2); boat.add(head);
    boat.position.set(15, 0.05, 150);
    boat.rotation.y = -0.6;
    boat.traverse((o) => { if (o.isMesh) o.castShadow = true; });
    scene.add(boat);
  }
  // birds over the lake
  {
    const bm = new THREE.MeshBasicMaterial({ color: '#2a2228', side: THREE.DoubleSide, fog: true });
    for (let i = 0; i < 9; i++) {
      const b = new THREE.Group();
      for (const s2 of [-1, 1]) { const w = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.18), bm); w.position.x = s2 * 0.42; w.rotation.z = s2 * (0.25 + R() * 0.3); b.add(w); }
      b.position.set(-40 + i * 9 + R() * 6, 60 + R() * 25 + i * 2, -260 - R() * 120);
      b.lookAt(camera.position);
      scene.add(b);
    }
  }
  // soft cap cloud over the summit + a few clouds low on the horizon
  const puff = canvasTex(256, 128, (g, w, h) => {
    for (let i = 0; i < 260; i++) {
      const x = w * (0.15 + Math.random() * 0.7), y = h * (0.35 + Math.random() * 0.35), r = 8 + Math.random() * 26;
      const gr = g.createRadialGradient(x, y, 0, x, y, r);
      gr.addColorStop(0, 'rgba(255,255,255,0.12)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, 6.28); g.fill();
    }
  });
  const cloudMat = new THREE.MeshBasicMaterial({ map: puff, color: new THREE.Color('#ffd2c8').multiplyScalar(1.1), transparent: true, depthWrite: false, fog: false });
  for (const [x, y, z, w2, h2] of [[900, 3700, -16500, 5200, 900], [1100, 3950, -16600, 3800, 700], [-6000, 900, -14000, 9000, 1200], [8000, 1100, -15000, 8000, 1000]]) {
    const c = new THREE.Mesh(new THREE.PlaneGeometry(w2, h2), cloudMat);
    c.position.set(x, y, z);
    scene.add(c);
  }

  camera.fov = 30;
  camera.near = 1;
  camera.far = 60000;
  camera.position.set(-2, shoreH(-2, 214) + 1.6, 214);
  camera.lookAt(500, 1150, -17000);
  camera.updateProjectionMatrix();

  return {
    sunDir,
    exposure: 0.95,
    toneMapping: 'agx',
    ao: { radius: 0.6, intensity: 0.9, thickness: 1.5 },
    bloom: { strength: 0.4, radius: 0.7, threshold: 0.85 },
    grade: { uSat: 1.3, uContrast: 1.1, uGrain: 0.025, uCA: 0.0012, uSplit: 0.06, uVignette: 0.4 },
    update: (t) => { water.material.uniforms.time.value = t * 0.4; },
    readyFrames: 15,
  };
}
