import * as THREE from 'three';
import { leaves, leafTex, tree, noiseTex, rng, fbm, person, PBR, pbrMaterial, barkPBR, envFrom, grass, rockGeo, branchTree, treeMesh, canvasTex, ferns } from '../lib.js';

const px = (z) => 1.8 * Math.sin(z / 14);
const py = (z) => -z * 0.1;
const pdx = (z) => (1.8 / 14) * Math.cos(z / 14);

export async function build({ scene, camera, renderer }) {
  const sunDir = new THREE.Vector3(0.75, 0.42, -0.52).normalize();
  scene.background = new THREE.Color('#e9b97f');
  scene.fog = new THREE.FogExp2('#c98e58', 0.03);

  // image-based light: warm gradient sky + sun disc
  {
    const env = new THREE.Scene();
    const sky = new THREE.Mesh(new THREE.SphereGeometry(100, 32, 16), new THREE.ShaderMaterial({
      side: THREE.BackSide,
      uniforms: { sunDir: { value: sunDir } },
      vertexShader: 'varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
      fragmentShader: `varying vec3 vD; uniform vec3 sunDir;
        void main(){ float h = vD.y; vec3 top = vec3(0.35,0.5,0.85); vec3 hor = vec3(1.4,0.95,0.6); vec3 gnd = vec3(0.18,0.12,0.07);
          vec3 c = h > 0.0 ? mix(hor, top, pow(h, 0.6)) : mix(hor*0.5, gnd, min(1.0, -h*4.0));
          c += vec3(30.0, 22.0, 12.0) * pow(max(dot(vD, sunDir), 0.0), 600.0) + vec3(1.2,0.7,0.35) * pow(max(dot(vD, sunDir), 0.0), 8.0);
          gl_FragColor = vec4(c, 1.0); }`,
    }));
    env.add(sky);
    scene.environment = envFrom(renderer, env);
    scene.environmentIntensity = 0.22;
  }
  // light
  const hemi = new THREE.HemisphereLight('#f6cf9e', '#4a3020', 0.2);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight('#ffc78a', 6.0);
  sun.target.position.set(0, py(-14), -14);
  sun.position.copy(sun.target.position).addScaledVector(sunDir, 60);
  sun.castShadow = true;
  sun.shadow.mapSize.set(4096, 4096);
  Object.assign(sun.shadow.camera, { left: -26, right: 26, top: 26, bottom: -26, near: 1, far: 140 });
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.03;
  scene.add(sun, sun.target);
  const fill = new THREE.DirectionalLight('#ffd9b6', 0.7);
  fill.position.set(-4, 6, 20);
  scene.add(fill);

  // ground: hillside rising away from the path
  const gGeo = new THREE.PlaneGeometry(90, 110, 180, 220);
  gGeo.rotateX(-Math.PI / 2);
  const gp = gGeo.attributes.position;
  const cols = [];
  const cA = new THREE.Color('#3b2f1c'), cB = new THREE.Color('#4d5a24'), cC = new THREE.Color('#7a3a1a'), tmp = new THREE.Color();
  for (let i = 0; i < gp.count; i++) {
    const x = gp.getX(i), z = gp.getZ(i) - 30;
    const dx = x - px(z);
    const side = Math.max(0, Math.abs(dx) - 1.6);
    const y = py(z) + side * side * 0.022 + side * 0.12 + fbm(x * 0.2, z * 0.2, 4) * 1.2 * Math.min(1, side / 3);
    gp.setXYZ(i, x, y - (Math.abs(dx) < 1.6 ? 0.04 : 0), z);
    const n = fbm(x * 0.5, z * 0.5, 3, 4);
    tmp.copy(cA).lerp(cB, n).lerp(cC, Math.max(0, fbm(x * 0.3 + 9, z * 0.3, 3) - 0.45) * 1.6);
    if (Math.abs(dx) < 1.5) tmp.set('#8a7a66').lerp(new THREE.Color('#6b5c4a'), n);
    cols.push(tmp.r, tmp.g, tmp.b);
  }
  gGeo.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
  gGeo.computeVertexNormals();
  const floor = PBR.forestFloor();
  for (const t of [floor.map, floor.normalMap, floor.roughnessMap]) t.repeat.set(18, 22);
  const ground = new THREE.Mesh(gGeo, new THREE.MeshStandardMaterial({ vertexColors: true, map: floor.map, normalMap: floor.normalMap, roughnessMap: floor.roughnessMap, roughness: 1 }));
  // gravel path strip following the curve
  const gravel = PBR.gravel();
  for (const t of [gravel.map, gravel.normalMap, gravel.roughnessMap]) t.repeat.set(1.2, 22);
  const pGeo = new THREE.PlaneGeometry(3.0, 56, 6, 280);
  pGeo.rotateX(-Math.PI / 2);
  { const q = pGeo.attributes.position; for (let i = 0; i < q.count; i++) { const z = q.getZ(i) - 20; q.setXYZ(i, q.getX(i) + px(z), py(z) + 0.012, z); } pGeo.computeVertexNormals(); }
  const pathMesh = new THREE.Mesh(pGeo, new THREE.MeshStandardMaterial({ color: '#9a8c7a', map: gravel.map, normalMap: gravel.normalMap, roughnessMap: gravel.roughnessMap, roughness: 1, normalScale: new THREE.Vector2(1.5, 1.5) }));
  pathMesh.receiveShadow = true;
  scene.add(pathMesh);
  ground.receiveShadow = true;
  scene.add(ground);

  // stone steps
  const stoneMaps = PBR.stoneBlock([150, 142, 128], 256, 21);
  for (const t of [stoneMaps.map, stoneMaps.normalMap, stoneMaps.roughnessMap]) t.repeat.set(3, 0.6);
  const stepMat = pbrMaterial(stoneMaps);
  for (let z = 1; z > -44; z -= 1.9) {
    const s = new THREE.Mesh(new THREE.BoxGeometry(2.7, 0.16, 0.42), stepMat);
    s.position.set(px(z), py(z) + 0.02, z);
    s.rotation.y = Math.atan(pdx(z));
    s.receiveShadow = s.castShadow = true;
    scene.add(s);
  }

  // torii gates: instanced parts
  const lac = PBR.lacquer(512);
  const verm = pbrMaterial(lac, { clearcoat: 0.7, clearcoatRoughness: 0.2 }, THREE.MeshPhysicalMaterial);
  const black = new THREE.MeshPhysicalMaterial({ color: '#1a1410', roughness: 0.5, clearcoat: 0.35 });
  const kasagiGeo = new THREE.BoxGeometry(3.5, 0.16, 0.34, 24, 1, 1);
  {
    const p = kasagiGeo.attributes.position;
    for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) + 0.045 * Math.pow(Math.abs(p.getX(i)) / 1.75, 2.4)); // upturned ends
  }
  const parts = [
    { geo: new THREE.CylinderGeometry(0.15, 0.17, 3.0, 20), mat: verm, at: [[-1.12, 1.5, 0], [1.12, 1.5, 0]] },
    { geo: new THREE.CylinderGeometry(0.2, 0.2, 0.32, 20), mat: black, at: [[-1.12, 0.16, 0], [1.12, 0.16, 0]] },
    { geo: new THREE.BoxGeometry(3.15, 0.2, 0.28), mat: verm, at: [[0, 2.98, 0]] },
    { geo: kasagiGeo, mat: black, at: [[0, 3.16, 0]] },
    { geo: new THREE.BoxGeometry(2.6, 0.15, 0.13), mat: verm, at: [[0, 2.5, 0]] },
    { geo: new THREE.BoxGeometry(0.14, 0.45, 0.12), mat: verm, at: [[0, 2.74, 0]] },
  ];
  const gates = [];
  for (let i = 0; i < 46; i++) {
    const z = -0.6 - i * 0.92;
    const m = new THREE.Matrix4().compose(new THREE.Vector3(px(z), py(z), z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, Math.atan(pdx(z)), 0)), new THREE.Vector3(1, 1, 1));
    gates.push(m);
  }
  for (const part of parts) {
    const im = new THREE.InstancedMesh(part.geo, part.mat, gates.length * part.at.length);
    let k = 0;
    for (const gm of gates)
      for (const a of part.at) im.setMatrixAt(k++, gm.clone().multiply(new THREE.Matrix4().makeTranslation(...a)));
    im.castShadow = im.receiveShadow = true;
    scene.add(im);
  }

  // forest: grown maples near the tunnel, tall cedars behind
  const R = rng(4);
  const maple = leafTex('maple', 128);
  const needle = canvasTex(128, 128, (g, w, h) => {
    for (let i = 0; i < 160; i++) { const a = -Math.PI / 2 + (Math.random() - 0.5) * 2.2, l = 20 + Math.random() * 40; g.strokeStyle = `rgba(255,255,255,${0.6 + Math.random() * 0.4})`; g.lineWidth = 1.6; g.beginPath(); g.moveTo(w / 2, h * 0.85); g.lineTo(w / 2 + Math.cos(a) * l, h * 0.85 + Math.sin(a) * l); g.stroke(); }
  });
  const geoLists = [], mapleClusters = [], cedarClusters = [];
  const gy = (x, z) => { const off = Math.abs(x - px(z)); return py(z) + Math.max(0, off - 1.6) ** 2 * 0.022 + Math.max(0, off - 1.6) * 0.12; };
  for (let i = 0; i < 64; i++) {
    const z = 7 - R() * 52;
    const side = R() < 0.5 ? -1 : 1;
    const off = 3.2 + R() * 13;
    const x = px(z) + side * off;
    const near = off < 8;
    const t = near
      ? branchTree(new THREE.Vector3(x, gy(x, z) - 0.1, z), { seed: 100 + i, height: 6.5 + R() * 3, trunkR: 0.17 + R() * 0.06, depth: 5, spread: 0.8, upBias: 0.18, kids: [2, 3], lean: -side * (0.1 + R() * 0.15), clusterR: 0.55, perCluster: 110 })
      : branchTree(new THREE.Vector3(x, gy(x, z) - 0.2, z), { seed: 200 + i, height: 16 + R() * 8, trunkR: 0.32, style: 'conifer', clusterR: 0.55, perCluster: 26 });
    geoLists.push(t.geos);
    (near ? mapleClusters : cedarClusters).push(...t.clusters);
  }
  scene.add(treeMesh(geoLists));
  scene.add(leaves({ clusters: mapleClusters, palette: ['#e2361a', '#f2641e', '#c81f12', '#ff8a24', '#f5b52a', '#9e1a10'], tex: maple, size: [0.1, 0.18], seed: 2, transl: 1.1, sunColor: new THREE.Color('#ffb36a') }));
  scene.add(leaves({ clusters: cedarClusters, palette: ['#1e3418', '#26401c', '#2e4a20', '#3a5222'], tex: needle, size: [0.35, 0.6], seed: 3, transl: 0.4 }));

  // undergrowth along both sides of the tunnel
  const bushes = [];
  for (let z = 6; z > -42; z -= 1.1) {
    for (const s of [-1, 1]) {
      const off = 2.2 + R() * 1.6;
      const by = py(z) + (off - 1.6) ** 2 * 0.022 + (off - 1.6) * 0.12;
      bushes.push({ c: new THREE.Vector3(px(z) + s * off, by + 0.35, z), r: new THREE.Vector3(0.8, 0.5, 0.7), n: 420 });
    }
  }
  scene.add(leaves({ clusters: bushes, palette: ['#3c5a20', '#55702a', '#8a7a22', '#c8501a', '#2c4418'], tex: maple, size: [0.07, 0.13], seed: 9, transl: 0.8 }));

  // fallen leaves on the path
  const fallen = [];
  for (let z = 2; z > -40; z -= 1.2) fallen.push({ c: new THREE.Vector3(px(z), py(z) + 0.03, z), r: new THREE.Vector3(1.5, 0, 0.6), n: 55 });
  // leaf litter on the forest floor
  const litter = [];
  for (let z = 8; z > -40; z -= 2.5)
    for (const s of [-1, 1])
      for (let o = 3; o < 15; o += 2.4) {
        const off = o + R() * 2;
        litter.push({ c: new THREE.Vector3(px(z) + s * off, py(z) + (off - 1.6) ** 2 * 0.022 + (off - 1.6) * 0.12 - 0.02, z), r: new THREE.Vector3(1.4, 0, 1.4), n: 140 });
      }
  scene.add(leaves({ clusters: litter, palette: ['#a8300f', '#c8501a', '#7a2a10', '#d8902a', '#5a3a1a'], tex: maple, size: [0.12, 0.2], seed: 12, mode: 'ground', transl: 0.2, castShadow: false }));
  scene.add(leaves({ clusters: fallen, palette: ['#d8401a', '#b8260f', '#f0861e', '#e8b22a', '#7a1a0c'], tex: maple, size: [0.1, 0.16], seed: 6, mode: 'ground', transl: 0.3, castShadow: false }));

  // light shafts through the gaps (additive, faded at both ends)
  const shaftAlpha = new THREE.CanvasTexture(
    (() => {
      const c = document.createElement('canvas');
      c.width = 4; c.height = 128;
      const g = c.getContext('2d');
      const gr = g.createLinearGradient(0, 0, 0, 128);
      gr.addColorStop(0, '#000'); gr.addColorStop(0.35, '#fff'); gr.addColorStop(0.8, '#999'); gr.addColorStop(1, '#000');
      g.fillStyle = gr; g.fillRect(0, 0, 4, 128);
      return c;
    })()
  );
  const shaftMat = new THREE.MeshBasicMaterial({ color: '#ffd29a', alphaMap: shaftAlpha, transparent: true, opacity: 0.04, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
  for (let i = 1; i < 26; i += 1) {
    const z = -0.6 - i * 0.92 + 0.46;
    const hit = new THREE.Vector3(px(z) + (R() - 0.5) * 1.2, py(z) + 0.2, z);
    const len = 9;
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.32, len, 8, 1, true), shaftMat);
    shaft.position.copy(hit).addScaledVector(sunDir, len / 2);
    shaft.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), sunDir);
    scene.add(shaft);
  }

  // dust motes
  const dust = new THREE.BufferGeometry();
  const dp = [];
  for (let i = 0; i < 700; i++) {
    const z = 1 - R() * 26;
    dp.push(px(z) + (R() - 0.5) * 2.2, py(z) + 0.3 + R() * 2.6, z);
  }
  dust.setAttribute('position', new THREE.Float32BufferAttribute(dp, 3));
  scene.add(new THREE.Points(dust, new THREE.PointsMaterial({ color: '#ffe2b0', size: 0.009, transparent: true, opacity: 0.45, blending: THREE.AdditiveBlending, depthWrite: false })));

  // two figures walking up the tunnel
  const her = person({ coat: '#b8862f', pants: '#2f3542', scarf: '#7d1f2c', hairStyle: 'bun', stride: 0.22, bag: '#3a2418' });
  her.position.set(px(-8.5) - 0.35, py(-8.5), -8.5);
  her.rotation.y = Math.PI + Math.atan(pdx(-8.5));
  const him = person({ height: 1.76, coat: '#2b3346', coatLen: 'short', pants: '#c3b08a', hair: '#0e0a08', hairStyle: 'short', stride: -0.2 });
  him.position.set(px(-9.1) + 0.4, py(-9.1), -9.1);
  him.rotation.y = Math.PI + Math.atan(pdx(-9.1));
  scene.add(her, him);

  // stone fox guardians at the entrance (red bibs, no text)
  const foxStone = pbrMaterial(PBR.stoneBlock([168, 160, 148], 256, 31));
  const bib = new THREE.MeshPhysicalMaterial({ color: '#c8281a', roughness: 0.8, sheen: 0.5 });
  for (const side of [-1, 1]) {
    const f = new THREE.Group();
    const z = 0.2;
    f.position.set(px(z) + side * 2.05, py(z), z);
    f.scale.setScalar(0.72);
    f.rotation.y = side * -0.35;
    const P = (geo, mat, x, y, zz, sx = 1, sy = 1, sz = 1, rx = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, zz); m.scale.set(sx, sy, sz); m.rotation.x = rx; m.castShadow = m.receiveShadow = true; f.add(m); return m; };
    P(new THREE.BoxGeometry(0.9, 1.1, 0.9), foxStone, 0, 0.55, 0);
    P(new THREE.BoxGeometry(1.0, 0.12, 1.0), foxStone, 0, 1.16, 0);
    P(new THREE.SphereGeometry(0.28, 20, 16), foxStone, 0, 1.52, 0, 0.75, 1.2, 1);
    P(new THREE.SphereGeometry(0.16, 18, 14), foxStone, 0, 1.92, 0.1, 0.8, 0.9, 1.25);
    P(new THREE.ConeGeometry(0.06, 0.2, 10), foxStone, -0.08, 2.08, 0.05, 1, 1, 0.6);
    P(new THREE.ConeGeometry(0.06, 0.2, 10), foxStone, 0.08, 2.08, 0.05, 1, 1, 0.6);
    P(new THREE.ConeGeometry(0.06, 0.16, 10), foxStone, 0, 1.9, 0.27, 1, 1, 1, Math.PI / 2);
    P(new THREE.CapsuleGeometry(0.1, 0.45, 6, 12), foxStone, 0.18 * -side, 1.5, -0.25, 1, 1, 1, -0.5);
    P(new THREE.ConeGeometry(0.22, 0.26, 18, 1, true), bib, 0, 1.68, 0.06, 1, 1, 0.8, Math.PI);
    scene.add(f);
  }
  // stone lanterns along the outside of the tunnel
  const toroMat = pbrMaterial(PBR.stoneBlock([140, 134, 122], 256, 41));
  for (let z = -3; z > -30; z -= 7.5)
    for (const side of [-1, 1]) {
      const g = new THREE.Group();
      g.position.set(px(z) + side * 1.75, py(z), z);
      const parts = [[new THREE.CylinderGeometry(0.22, 0.28, 0.16, 6), 0.08], [new THREE.CylinderGeometry(0.08, 0.1, 0.62, 10), 0.47], [new THREE.BoxGeometry(0.4, 0.08, 0.4), 0.82], [new THREE.BoxGeometry(0.3, 0.26, 0.3), 0.99], [new THREE.ConeGeometry(0.36, 0.24, 6), 1.24], [new THREE.SphereGeometry(0.05, 8, 8), 1.4]];
      for (const [geo, y] of parts) { const m = new THREE.Mesh(geo, toroMat); m.position.y = y; m.castShadow = m.receiveShadow = true; g.add(m); }
      scene.add(g);
    }
  // grass and fern-like growth along the tunnel edges
  const hAt = (x, z) => { const dx = Math.abs(x - px(z)); const side = Math.max(0, dx - 1.6); return py(z) + side * side * 0.022 + side * 0.12 - (dx < 1.6 ? 0.04 : 0); };
  for (const side of [-1, 1]) {
    const g = grass({ area: { x0: side > 0 ? 1.7 : -3.6, x1: side > 0 ? 3.6 : -1.7, z0: -30, z1: 6 }, n: 26000, h: [0.18, 0.5], palette: ['#4a6a26', '#5a7a2e', '#7a8a34', '#3a5220', '#8a7a2e'], heightAt: (x, z) => hAt(x + px(z) * 0, z), seed: side > 0 ? 3 : 4 });
    // shift each blade to follow the path's curve
    const m = new THREE.Matrix4(), v = new THREE.Vector3();
    for (let i = 0; i < g.count; i++) { g.getMatrixAt(i, m); v.setFromMatrixPosition(m); v.x += px(v.z); v.y = hAt(v.x, v.z); m.setPosition(v); g.setMatrixAt(i, m); }
    scene.add(g);
  }
  // fern clumps along the tunnel edges
  const fernSpots = [];
  for (let z = 5; z > -32; z -= 1.15) for (const side of [-1, 1]) {
    const off = 1.8 + R() * 1.3;
    fernSpots.push(new THREE.Vector3(px(z) + side * off, hAt(px(z) + side * off, z), z + (R() - 0.5) * 0.6));
  }
  scene.add(ferns(fernSpots, { size: 0.75 }));
  // straw rope (shimenawa) with zigzag paper streamers (shide) on the first gate
  {
    const z0 = -0.6, cx = px(z0), cy = py(z0);
    const curve = new THREE.QuadraticBezierCurve3(new THREE.Vector3(cx - 1.12, cy + 2.32, z0 + 0.18), new THREE.Vector3(cx, cy + 2.0, z0 + 0.22), new THREE.Vector3(cx + 1.12, cy + 2.32, z0 + 0.18));
    const ropeMaps = PBR.wood([200, 176, 120], 128);
    for (const t of [ropeMaps.map, ropeMaps.normalMap, ropeMaps.roughnessMap]) t.repeat.set(30, 1);
    const rope = new THREE.Mesh(new THREE.TubeGeometry(curve, 40, 0.06, 10), pbrMaterial(ropeMaps));
    rope.castShadow = true;
    scene.add(rope);
    const shideTex = canvasTex(64, 128, (g, w, h) => {
      g.fillStyle = '#ffffff';
      g.beginPath(); g.moveTo(10, 0); g.lineTo(34, 0); g.lineTo(34, 30); g.lineTo(54, 30); g.lineTo(54, 62); g.lineTo(34, 62); g.lineTo(34, 94); g.lineTo(54, 94); g.lineTo(54, 128); g.lineTo(30, 128); g.lineTo(30, 98); g.lineTo(10, 98); g.lineTo(10, 66); g.lineTo(30, 66); g.lineTo(30, 34); g.lineTo(10, 34); g.closePath(); g.fill();
    });
    const shideMat = new THREE.MeshStandardMaterial({ map: shideTex, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.9, color: '#fbf8f0' });
    for (const t of [0.2, 0.4, 0.6, 0.8]) {
      const pnt = curve.getPoint(t);
      const sh = new THREE.Mesh(new THREE.PlaneGeometry(0.16, 0.34), shideMat);
      sh.position.copy(pnt).add(new THREE.Vector3(0, -0.2, 0.02));
      sh.castShadow = true;
      scene.add(sh);
    }
  }
  // mossy rocks
  const rockMat = pbrMaterial(PBR.stoneBlock([120, 120, 108], 256, 51));
  for (let i = 0; i < 26; i++) {
    const z = 4 - R() * 30, side = R() < 0.5 ? -1 : 1, off = 2 + R() * 3;
    const r = new THREE.Mesh(rockGeo(i + 3, 3), rockMat);
    const s2 = 0.2 + R() * 0.45;
    r.scale.set(s2 * 1.3, s2, s2);
    r.position.set(px(z) + side * off, hAt(px(z) + side * off, z) + s2 * 0.1, z);
    r.rotation.y = R() * 6;
    r.castShadow = r.receiveShadow = true;
    scene.add(r);
  }

  camera.fov = 48;
  camera.position.set(px(6) - 0.2, py(6) + 1.35, 6);
  camera.lookAt(px(-16), py(-16) + 1.9, -16);
  camera.updateProjectionMatrix();

  return {
    sunDir,
    exposure: 0.95,
    toneMapping: 'agx',
    ao: { radius: 0.7, intensity: 1.0, thickness: 1.5 },
    rays: { color: '#ffcf96', intensity: 1.3, glow: 1.6, density: 0.7, decay: 0.965, weight: 0.8 },
    bloom: { strength: 0.35, radius: 0.6, threshold: 0.9 },
    grade: { uSat: 1.18, uContrast: 1.1, uSplit: 0.04, uVignette: 0.38, uGrain: 0.025, uCA: 0.0012 },
    readyFrames: 20,
  };
}
