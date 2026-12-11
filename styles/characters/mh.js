// Load a MakeHuman (MPFB) character exported from Blender, tint garments, pose bones.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

const loader = new GLTFLoader();
export async function loadCharacter(url, { tints = {}, roughness = {} } = {}) {
  const gltf = await loader.loadAsync(url);
  const root = gltf.scene;
  root.traverse((o) => {
    if (!o.isMesh) return;
    o.castShadow = o.receiveShadow = true;
    o.frustumCulled = false; // skinned bounds can be stale
    const m = o.material;
    const key = Object.keys(tints).find((k) => m.name.includes(k) || o.name.includes(k));
    if (key) m.color.multiply(new THREE.Color(tints[key]));
    const rk = Object.keys(roughness).find((k) => m.name.includes(k) || o.name.includes(k));
    if (rk) m.roughness = roughness[rk];
    // Blender exports many MakeHuman materials as alpha-blended; draw them opaque so depth sorts
    // correctly, keeping a cut-out only where the texture really needs it.
    m.transparent = false;
    m.depthWrite = true;
    m.alphaTest = /eyelash|eyebrow|hair/.test(m.name) ? 0.4 : /high-poly|low-poly/.test(m.name) ? 0.5 : 0;
    if (/eyelash|eyebrow|hair/.test(m.name)) m.side = THREE.DoubleSide;
    m.needsUpdate = true;
  });
  const bones = {};
  root.traverse((o) => { if (o.isBone) bones[o.name] = o; });
  return { root, bones };
}
/** Apply local Euler offsets (radians) on top of the rest pose: { boneName: [x, y, z] } */
export function pose(bones, offsets) {
  for (const [name, [x, y, z]] of Object.entries(offsets)) {
    const b = bones[name];
    if (!b) continue;
    if (!b.userData.rest) b.userData.rest = b.quaternion.clone();
    b.quaternion.copy(b.userData.rest).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, z)));
  }
}
export const HER_TINTS = { cardigan: '#d89a2a', hair: '#4a2c1a', boots: '#8a5a36', sweater: '#a04a3a', body: '#f6dcc4' };
export const HIM_TINTS = { hair: '#241810', wool_pants: '#4a5a7a', shoes02: '#e8e4dc', body: '#f0d4b8' };
export const SIT = { thigh_l: [-1.45, 0, 0.06], thigh_r: [-1.45, 0, -0.06], calf_l: [1.5, 0, 0], calf_r: [1.5, 0, 0], foot_l: [0.1, 0, 0], foot_r: [0.1, 0, 0], upperarm_l: [0, 0, -0.5], upperarm_r: [0, 0, 0.5] };
/** Lower a seated character so its seat rests at height y (world). */
export function seatAt(root, bones, y) {
  root.updateMatrixWorld(true);
  const p = new THREE.Vector3();
  bones.pelvis.getWorldPosition(p);
  root.position.y += y - (p.y - 0.09);
}
// Relaxed standing: arms down from the A-pose
export const STAND = { upperarm_l: [0, 0, 0], upperarm_r: [0, 0, 0] };
