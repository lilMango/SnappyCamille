import * as THREE from 'three';
import { Sky } from 'three/examples/jsm/objects/Sky.js';
import { rng, canvasTex, tree, leaves, leafTex, figure } from '../lib.js';

export async function build({ scene, camera }) {
  const R = rng(71);
  const elev = THREE.MathUtils.degToRad(8.5), azim = THREE.MathUtils.degToRad(82);
  const sunDir = new THREE.Vector3(Math.sin(azim) * Math.cos(elev), Math.sin(elev), -Math.cos(azim) * Math.cos(elev)).normalize();
  const sky = new Sky();
  sky.scale.setScalar(450000);
  const u = sky.material.uniforms;
  u.turbidity.value = 4; u.rayleigh.value = 1.4; u.mieCoefficient.value = 0.004; u.mieDirectionalG.value = 0.8;
  u.sunPosition.value.copy(sunDir);
  scene.add(sky);
  scene.fog = new THREE.FogExp2('#c8b496', 0.0026);

  scene.add(new THREE.HemisphereLight('#c8d4f0', '#8a6a2a', 1.5));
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
  const paving = canvasTex(512, 512, (g, w, h) => {
    g.fillStyle = '#9a8f80'; g.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 32)
      for (let x = (y / 32) % 2 ? 0 : -24; x < w; x += 48) {
        const v = 130 + Math.random() * 50;
        g.fillStyle = `rgb(${v + 10},${v + 4},${v - 8})`;
        g.fillRect(x + 2, y + 2, 44, 28);
      }
  }, { repeat: [24, 90] });
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(60, 220), new THREE.MeshStandardMaterial({ map: paving, roughness: 0.85 }));
  ground.rotation.x = -Math.PI / 2;
  ground.position.z = -80;
  ground.receiveShadow = true;
  scene.add(ground);

  // two rows of ginkgo (columnar crowns)
  const ginkgo = leafTex('ginkgo', 128);
  const canopy = [], litter = [];
  for (const s of [-1, 1])
    for (let i = 0; i < 15; i++) {
      const z = 6 - i * 7.2 + (R() - 0.5);
      const x = s * (6.6 + (R() - 0.5) * 0.4);
      const t = tree(new THREE.Vector3(x, 0, z), { h: 13 + R() * 3, r: 0.32, crown: 3.4 + R() * 0.6, seed: 100 + i * 2 + (s > 0 ? 1 : 0), nLeaves: 12000, shape: 'cone' });
      scene.add(t.group);
      canopy.push(...t.clusters);
      litter.push({ c: new THREE.Vector3(x, 0.02, z), r: new THREE.Vector3(3.8, 0, 3.8), n: 4200 });
      litter.push({ c: new THREE.Vector3(x * 0.45, 0.02, z), r: new THREE.Vector3(2.6, 0, 3.6), n: 700 });
    }
  const GOLD = ['#ffcc14', '#ffdc3a', '#f5b80c', '#ffe866', '#e8a40c', '#f0c830'];
  scene.add(leaves({ clusters: canopy, palette: GOLD, tex: ginkgo, size: [0.17, 0.27], seed: 3, transl: 1.2, sunColor: new THREE.Color('#ffe0a0') }));
  scene.add(leaves({ clusters: litter, palette: ['#f2b814', '#ffd03a', '#d89a0c', '#e8c040', '#b8820a'], tex: ginkgo, size: [0.11, 0.17], seed: 4, mode: 'ground', transl: 0.5, castShadow: false }));
  // leaves in the air
  scene.add(leaves({ clusters: [{ c: new THREE.Vector3(0, 4, -12), r: new THREE.Vector3(9, 4, 18), n: 900 }], palette: GOLD, tex: ginkgo, size: [0.08, 0.12], seed: 5, mode: 'air', transl: 1.4, sunColor: new THREE.Color('#ffe0a0') }));

  // hedges and low buildings beyond the trees
  const hedge = new THREE.MeshStandardMaterial({ color: '#3d5226', roughness: 0.95 });
  for (const s of [-1, 1]) {
    const h = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.1, 200), hedge);
    h.position.set(s * 10.2, 0.55, -80);
    h.castShadow = h.receiveShadow = true;
    scene.add(h);
    if (s > 0) continue; // sun side stays open
    for (let z = 10; z > -170; z -= 16 + R() * 10) {
      const hgt = 9 + R() * 18;
      const b = new THREE.Mesh(new THREE.BoxGeometry(12, hgt, 14), new THREE.MeshStandardMaterial({ color: ['#b8a890', '#a89a88', '#c8b8a0', '#8a8078'][Math.floor(R() * 4)], roughness: 0.9 }));
      b.position.set(s * (22 + R() * 4), hgt / 2, z);
      b.castShadow = b.receiveShadow = true;
      scene.add(b);
    }
  }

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
  const her = figure({ coat: '#b8862f', pants: '#2f3542', scarf: '#7d1f2c', bun: true, stride: 0.22 });
  her.position.set(-0.55, 0, -7.5);
  her.rotation.y = Math.PI;
  const him = figure({ height: 1.76, coat: '#2b3346', pants: '#c3b08a', stride: -0.22, long: false });
  him.position.set(0.5, 0, -7.9);
  him.rotation.y = Math.PI;
  scene.add(her, him);
  const coats = ['#6a5a4a', '#2a2a30', '#8a3a2a', '#4a5a6a', '#d8d0c0'];
  for (let i = 0; i < 7; i++) {
    const f = figure({ height: 1.55 + R() * 0.25, coat: coats[i % coats.length], pants: '#2a2a30', stride: (R() - 0.5) * 0.5, bun: R() < 0.3 });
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
    exposure: 0.55,
    bloom: { strength: 0.5, radius: 0.65, threshold: 0.85 },
    grade: { uSat: 1.22, uContrast: 1.14, uSplit: 0.06, uVignette: 0.42 },
    readyFrames: 15,
  };
}
