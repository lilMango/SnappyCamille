import * as THREE from 'three';
import { leaves, leafTex, tree, noiseTex, rng, fbm, figure } from '../lib.js';

const px = (z) => 1.8 * Math.sin(z / 14);
const py = (z) => -z * 0.1;
const pdx = (z) => (1.8 / 14) * Math.cos(z / 14);

export async function build({ scene, camera, renderer }) {
  const sunDir = new THREE.Vector3(0.75, 0.42, -0.52).normalize();
  scene.background = new THREE.Color('#e9b97f');
  scene.fog = new THREE.FogExp2('#d79c62', 0.034);

  // light
  const hemi = new THREE.HemisphereLight('#f6cf9e', '#4a3020', 0.9);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight('#ffc78a', 5.2);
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
  const gravel = noiseTex(256, 256, { scale: 40, lo: 150, hi: 255, seed: 5, repeat: [30, 30], oct: 3 });
  const ground = new THREE.Mesh(gGeo, new THREE.MeshStandardMaterial({ vertexColors: true, map: gravel, roughness: 0.97 }));
  ground.receiveShadow = true;
  scene.add(ground);

  // stone steps
  const stoneTex = noiseTex(128, 128, { scale: 6, lo: 110, hi: 220, seed: 8, repeat: [2, 1] });
  const stepMat = new THREE.MeshStandardMaterial({ color: '#8f8577', map: stoneTex, roughness: 0.9 });
  for (let z = 1; z > -44; z -= 1.9) {
    const s = new THREE.Mesh(new THREE.BoxGeometry(2.7, 0.16, 0.42), stepMat);
    s.position.set(px(z), py(z) + 0.02, z);
    s.rotation.y = Math.atan(pdx(z));
    s.receiveShadow = s.castShadow = true;
    scene.add(s);
  }

  // torii gates: instanced parts
  const verm = new THREE.MeshPhysicalMaterial({ color: '#e2401b', roughness: 0.36, clearcoat: 0.6, clearcoatRoughness: 0.25 });
  const black = new THREE.MeshPhysicalMaterial({ color: '#1a1410', roughness: 0.4, clearcoat: 0.4 });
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

  // forest: maples near the tunnel, cedars behind
  const R = rng(4);
  const maple = leafTex('maple', 128);
  const mapleClusters = [], greenClusters = [];
  for (let i = 0; i < 70; i++) {
    const z = 6 - R() * 52;
    const side = R() < 0.5 ? -1 : 1;
    const off = 3.4 + R() * 12;
    const x = px(z) + side * off;
    const near = off < 7.5;
    const y = py(z) + (off - 1.6) ** 2 * 0.022 + (off - 1.6) * 0.12 - 0.3;
    const t = tree(new THREE.Vector3(x, y, z), { h: near ? 6 + R() * 3 : 10 + R() * 5, r: near ? 0.16 : 0.3, crown: near ? 3 + R() * 1.5 : 3.2, seed: i + 10, lean: (R() - 0.5) * 0.15, nLeaves: near ? 5200 : 2600, shape: near ? 'round' : 'cone' });
    scene.add(t.group);
    (near ? mapleClusters : greenClusters).push(...t.clusters);
  }
  scene.add(leaves({ clusters: mapleClusters, palette: ['#e2361a', '#f2641e', '#c81f12', '#ff8a24', '#f5b52a', '#9e1a10'], tex: maple, size: [0.1, 0.2], seed: 2, transl: 1.1, sunColor: new THREE.Color('#ffb36a') }));
  scene.add(leaves({ clusters: greenClusters, palette: ['#2f4a1c', '#3d5a22', '#4f6b26', '#6b7a2a', '#a86a1e'], tex: maple, size: [0.22, 0.4], seed: 3, transl: 0.7 }));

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
  const her = figure({ coat: '#b8862f', pants: '#2f3542', scarf: '#7d1f2c', bun: true, stride: 0.22 });
  her.position.set(px(-8.5) - 0.35, py(-8.5), -8.5);
  her.rotation.y = Math.PI + Math.atan(pdx(-8.5));
  const him = figure({ height: 1.76, coat: '#2b3346', pants: '#c3b08a', hair: '#0e0a08', stride: -0.2, long: false });
  him.position.set(px(-9.1) + 0.4, py(-9.1), -9.1);
  him.rotation.y = Math.PI + Math.atan(pdx(-9.1));
  scene.add(her, him);

  camera.fov = 48;
  camera.position.set(px(6) - 0.2, py(6) + 1.35, 6);
  camera.lookAt(px(-16), py(-16) + 1.9, -16);
  camera.updateProjectionMatrix();

  return {
    sunDir,
    exposure: 1.0,
    bloom: { strength: 0.45, radius: 0.6, threshold: 0.85 },
    grade: { uSat: 1.12, uContrast: 1.08, uSplit: 0.05, uVignette: 0.42 },
    readyFrames: 20,
  };
}
