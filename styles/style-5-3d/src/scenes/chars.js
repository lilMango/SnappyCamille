import * as THREE from 'three';
import { envFrom } from '../lib.js';
import { person5 } from '../people.js';

// Studio turnaround: her and him, front / three-quarter / side / back.
export async function build({ scene, camera, renderer }) {
  scene.background = new THREE.Color('#2a2630');
  // seamless backdrop
  const bd = new THREE.Mesh(new THREE.CylinderGeometry(12, 12, 8, 64, 1, true, Math.PI * 0.75, Math.PI * 0.5), new THREE.MeshStandardMaterial({ color: '#4a4550', roughness: 0.95, side: THREE.BackSide }));
  bd.position.set(0, 4, 4);
  scene.add(bd);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(30, 30), new THREE.MeshStandardMaterial({ color: '#3a3640', roughness: 0.9 }));
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);
  {
    const env = new THREE.Scene();
    env.background = new THREE.Color('#1a181e');
    for (const [x, y, z, w, h, i] of [[-6, 6, 6, 6, 4, 4], [6, 4, 4, 3, 5, 2], [0, 8, -6, 8, 3, 3]]) {
      const p = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.96, 0.9).multiplyScalar(i), side: THREE.DoubleSide }));
      p.position.set(x, y, z); p.lookAt(0, 1.5, 0); env.add(p);
    }
    scene.environment = envFrom(renderer, env, 0.04);
    scene.environmentIntensity = 0.7;
  }
  const key = new THREE.DirectionalLight('#fff1e0', 3.2);
  key.position.set(-4, 6, 6);
  key.castShadow = true;
  key.shadow.mapSize.set(4096, 4096);
  Object.assign(key.shadow.camera, { left: -5, right: 5, top: 5, bottom: -5, near: 1, far: 30 });
  key.shadow.bias = -0.0002; key.shadow.normalBias = 0.01;
  scene.add(key);
  const rim = new THREE.DirectionalLight('#b8d0ff', 2.2);
  rim.position.set(5, 4, -5);
  scene.add(rim);
  scene.add(new THREE.HemisphereLight('#c8c0d8', '#3a3036', 0.4));

  const herOpts = { height: 1.62, coat: '#b8862f', pants: '#2f3542', hair: '#1c1410', hairStyle: 'bun', skin: '#d8a888', eye: '#4a2e1c', scarf: '#7d1f2c', shoes: '#ece6da', bag: '#3a2418', seed: 3 };
  const himOpts = { height: 1.76, male: true, coat: '#2b3346', pants: '#4a6a8a', pantsKind: 'denim', hair: '#0e0a08', skin: '#c99878', eye: '#2e1e14', shoes: '#f2f2f2', seed: 7 };
  const turns = [0, -Math.PI / 4, -Math.PI / 2, Math.PI];
  turns.forEach((r, i) => { const p = person5(herOpts); p.position.set(-3.0 + i * 0.78, 0, 0); p.rotation.y = r; scene.add(p); });
  [0, -Math.PI / 4, Math.PI].forEach((r, i) => { const p = person5(himOpts); p.position.set(0.35 + i * 0.85, 0, 0); p.rotation.y = r; scene.add(p); });

  camera.fov = 28;
  camera.position.set(-0.6, 1.2, 7.2);
  camera.lookAt(-0.55, 0.92, 0);
  camera.updateProjectionMatrix();
  return { exposure: 1.0, toneMapping: 'agx', ao: { radius: 0.15, intensity: 1.0, thickness: 0.6 }, bloom: { strength: 0.15, radius: 0.4, threshold: 0.95 }, grade: { uSat: 1.12, uContrast: 1.06, uSplit: 0.03, uVignette: 0.3, uGrain: 0.015, uCA: 0.0008 }, readyFrames: 10 };
}
