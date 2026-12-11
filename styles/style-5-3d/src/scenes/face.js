import * as THREE from 'three';
import { envFrom } from '../lib.js';
import { person5 } from '../people.js';
// Close-up check of both faces.
export async function build({ scene, camera, renderer }) {
  scene.background = new THREE.Color('#2a2630');
  const env = new THREE.Scene(); env.background = new THREE.Color('#1a181e');
  const p = new THREE.Mesh(new THREE.PlaneGeometry(6, 4), new THREE.MeshBasicMaterial({ color: new THREE.Color(4, 3.8, 3.5), side: THREE.DoubleSide })); p.position.set(-5, 5, 6); p.lookAt(0, 1.5, 0); env.add(p);
  scene.environment = envFrom(renderer, env, 0.04); scene.environmentIntensity = 0.6;
  const key = new THREE.DirectionalLight('#fff1e0', 3); key.position.set(-3, 3, 5); key.castShadow = true; key.shadow.mapSize.set(2048, 2048); Object.assign(key.shadow.camera, { left: -1, right: 1, top: 1, bottom: -1 }); key.shadow.bias = -0.0002; scene.add(key);
  const rim = new THREE.DirectionalLight('#b8d0ff', 2); rim.position.set(4, 3, -4); scene.add(rim);
  scene.add(new THREE.HemisphereLight('#c8c0d8', '#3a3036', 0.5));
  const her = person5({ height: 1.62, coat: '#b8862f', hair: '#1c1410', hairStyle: 'bun', skin: '#d8a888', eye: '#4a2e1c', scarf: '#7d1f2c', seed: 3, headTurn: 0.25 });
  her.position.set(-0.17, 0, 0); scene.add(her);
  const him = person5({ height: 1.76, male: true, coat: '#2b3346', pants: '#4a6a8a', pantsKind: 'denim', hair: '#0e0a08', skin: '#c99878', eye: '#2e1e14', seed: 7, headTurn: -0.25 });
  him.position.set(0.19, 0, -0.1); scene.add(him);
  camera.fov = 22; camera.near = 0.05;
  camera.position.set(0.0, 1.62, 1.35); camera.lookAt(0.0, 1.6, 0); camera.updateProjectionMatrix();
  return { exposure: 1.0, toneMapping: 'agx', bloom: { strength: 0.1, radius: 0.4, threshold: 0.95 }, grade: { uSat: 1.1, uContrast: 1.05, uSplit: 0.02, uVignette: 0.3, uGrain: 0.012, uCA: 0.0006 }, readyFrames: 8 };
}
