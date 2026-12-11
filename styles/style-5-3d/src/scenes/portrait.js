import * as THREE from 'three';
import { rng } from '../lib.js';
import { buildAlley } from './alley.js';
import { person5 } from '../people.js';

// Close-up: her under a clear umbrella in the alley, him just behind; shallow depth of field.
export async function build(ctx) {
  const { scene, camera } = ctx;
  const R = rng(61);
  buildAlley({ ...ctx, R });
  const her = person5({ height: 1.62, coat: '#b8862f', pants: '#2f3542', hair: '#1c1410', hairStyle: 'bun', skin: '#e2b8a0', eye: '#4a2e1c', scarf: '#7d1f2c', umbrella: 'clear', stride: 0, armSwing: 0, bag: '#3a2418', seed: 3, headTurn: -0.35 });
  her.position.set(0.15, 0, -1.0); her.rotation.y = 0.5;
  scene.add(her);
  const him = person5({ height: 1.76, male: true, coat: '#2b3346', pants: '#4a6a8a', pantsKind: 'denim', hair: '#0e0a08', skin: '#c99878', eye: '#2e1e14', umbrella: '#14141c', stride: 0, armSwing: 0, seed: 7, headTurn: 0.3 });
  him.position.set(-0.75, 0, -2.4); him.rotation.y = 0.35;
  scene.add(him);
  // a soft warm key from a nearby lantern and a cool neon rim
  const key = new THREE.PointLight('#ffc090', 1.6, 3, 2); key.position.set(0.85, 2.05, -0.35); scene.add(key);
  const rim = new THREE.PointLight('#40d8ff', 3, 3, 2); rim.position.set(-0.6, 1.8, -1.9); scene.add(rim);
  camera.fov = 26; camera.near = 0.05;
  camera.position.set(0.55, 1.55, 0.45);
  camera.lookAt(0.12, 1.52, -1.0);
  camera.updateProjectionMatrix();
  return { exposure: 0.95, toneMapping: 'agx', bokeh: { focus: 1.55, aperture: 0.012, maxblur: 0.012 }, bloom: { strength: 0.6, radius: 0.7, threshold: 0.8 }, grade: { uSat: 1.18, uContrast: 1.08, uSplit: 0.07, uVignette: 0.5, uGrain: 0.025, uCA: 0.0012, uShadow: new THREE.Vector3(-0.1, 0.1, 0.45), uHigh: new THREE.Vector3(0.45, 0.15, -0.1) }, readyFrames: 10 };
}
