import * as THREE from 'three';
import { Reflector } from 'three/examples/jsm/objects/Reflector.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { rng, canvasTex, PBR, pbrMaterial, pfbm, envFrom, bicycle } from '../lib.js';
import { buildCity } from '../city.js';
import { person5 } from '../people.js';

// A narrow Tokyo back alley (yokocho) at night in the rain.
// Exported so the portrait shot can reuse the set.
export function buildAlley({ scene, renderer, W, H, DPR, R }) {
  scene.background = new THREE.Color('#07060c');
  scene.fog = new THREE.FogExp2('#140f1e', 0.024);
  {
    const env = new THREE.Scene();
    env.background = new THREE.Color('#05040a');
    const cols = ['#ff2e88', '#22e1ff', '#ffd23a', '#ff7a2a', '#ffc070', '#ffffff'];
    for (let i = 0; i < 60; i++) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(1 + R() * 3, 1 + R() * 3), new THREE.MeshBasicMaterial({ color: new THREE.Color(cols[i % cols.length]).multiplyScalar(1.5 + R() * 3), side: THREE.DoubleSide }));
      const a = R() * 6.28, d = 10 + R() * 10;
      m.position.set(Math.cos(a) * d, R() * 12, Math.sin(a) * d); m.lookAt(0, m.position.y, 0); env.add(m);
    }
    scene.environment = envFrom(renderer, env, 0.04);
    scene.environmentIntensity = 0.35;
  }
  scene.add(new THREE.HemisphereLight('#3a3460', '#0a080c', 0.25));
  // wet ground: mirror under puddled asphalt
  const mirror = new Reflector(new THREE.PlaneGeometry(10, 120), { clipBias: 0.003, textureWidth: W * DPR * 0.75, textureHeight: H * DPR * 0.75, color: 0x8a8a96 });
  mirror.rotation.x = -Math.PI / 2; mirror.position.z = -40;
  scene.add(mirror);
  const asp = PBR.asphalt(0.48, 512);
  for (const t of [asp.map, asp.normalMap, asp.roughnessMap]) t.repeat.set(2, 24);
  const pud = canvasTex(256, 256, (g, w, h) => { const img = g.createImageData(w, h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const big = pfbm(x / w, y / h, 3, 4, 2); const wet = Math.min(1, Math.max(0, ((1 - big) - 0.44) / 0.08)); const a = 255 * (0.92 - wet * 0.75); img.data.set([a, a, a, 255], (y * w + x) * 4); } g.putImageData(img, 0, 0); }, { srgb: false, repeat: [2, 24] });
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(10, 120), new THREE.MeshStandardMaterial({ map: asp.map, normalMap: asp.normalMap, roughnessMap: asp.roughnessMap, roughness: 1, color: '#7a7884', transparent: true, alphaMap: pud, depthWrite: false, envMap: scene.environment, envMapIntensity: 0.15 }));
  ground.rotation.x = -Math.PI / 2; ground.position.set(0, 0.004, -40);
  scene.add(ground);
  // buildings both sides: narrow, varied heights, fronts facing the lane
  const specs = [];
  for (const sx of [-1, 1]) {
    let z = 6;
    while (z > -70) {
      const w = 4.5 + R() * 4, h = 8 + R() * 22;
      const r0 = R();
      specs.push({ x: sx * (1.8 + 5), z: z - w / 2, w, d: 10, h, rotY: sx > 0 ? -Math.PI / 2 : Math.PI / 2, type: r0 < 0.4 ? 'tile' : r0 < 0.7 ? 'concrete' : 'apartment', variant: Math.floor(R() * 3), shop: true, signs: R() < 0.7, seed: Math.floor(R() * 1e6) });
      z -= w + 0.15;
    }
  }
  scene.add(buildCity(specs, { emissive: 1.5, shopStyle: 'izakaya', shopGlow: 0.9 }));
  // red paper lanterns and indigo noren over the izakaya doors, standing lit signboards
  const lanternTex = canvasTex(64, 128, (g, w, h) => { const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#ff7a3a'); gr.addColorStop(0.5, '#ffb070'); gr.addColorStop(1, '#ff6a2a'); g.fillStyle = gr; g.fillRect(0, 0, w, h); g.strokeStyle = 'rgba(120,20,10,0.6)'; for (let y = 6; y < h; y += 9) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); } });
  const norenTex = canvasTex(128, 64, (g, w, h) => { g.fillStyle = '#1c2c4c'; g.fillRect(0, 0, w, h); g.fillStyle = '#2a3c62'; for (let x = 0; x < w; x += 32) g.fillRect(x + 30, 0, 2, h); g.fillStyle = 'rgba(255,255,255,0.75)'; g.beginPath(); g.arc(w / 2, h * 0.45, 12, 0, 6.28); g.fill(); });
  for (const sx of [-1, 1]) for (let z = 3; z > -60; z -= 4 + R() * 5) {
    if (R() < 0.35) continue;
    const xF = sx * 2.25;
    for (const dz of [-0.7, 0.7]) {
      if (R() < 0.3) continue;
      const l = new THREE.Mesh(new THREE.SphereGeometry(0.22, 18, 14), new THREE.MeshStandardMaterial({ map: lanternTex, emissiveMap: lanternTex, emissive: '#ff8a50', emissiveIntensity: 1.5 }));
      l.scale.set(1, 1.35, 1); l.position.set(xF - sx * 0.35, 2.75, z + dz); l.userData.raySource = true; scene.add(l);
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.06, 12), new THREE.MeshStandardMaterial({ color: '#111' })); cap.position.set(xF - sx * 0.35, 3.08, z + dz); scene.add(cap);
    }
    const pl = new THREE.PointLight('#ff9a50', 8, 7, 2); pl.position.set(xF - sx * 0.6, 2.4, z); scene.add(pl);
    if (R() < 0.6) {
      const nr = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 0.75, 6, 1), new THREE.MeshPhysicalMaterial({ map: norenTex, roughness: 0.9, sheen: 0.6, side: THREE.DoubleSide }));
      nr.position.set(xF + sx * 0.06, 2.3, z); nr.rotation.y = sx > 0 ? -Math.PI / 2 : Math.PI / 2; scene.add(nr);
    }
    if (R() < 0.5 && z < -2) {
      const sb = new THREE.Mesh(new RoundedBoxGeometry(0.5, 0.9, 0.35, 2, 0.04), new THREE.MeshStandardMaterial({ color: '#111', emissive: ['#ffe8b0', '#fff', '#ffd0d0'][Math.floor(R() * 3)], emissiveIntensity: 0.9 }));
      sb.position.set(xF - sx * 0.6, 0.6, z + 1.6); scene.add(sb);
    }
    if (R() < 0.35) { const crate = new THREE.Mesh(new RoundedBoxGeometry(0.45, 0.32, 0.35, 2, 0.03), new THREE.MeshStandardMaterial({ color: ['#c8301a', '#f0c020', '#2a6a3a'][Math.floor(R() * 3)], roughness: 0.5 })); crate.position.set(xF - sx * 0.35, 0.16, z - 1.4); scene.add(crate); }
  }
  // overhead wires criss-crossing the lane
  const wireMat = new THREE.MeshStandardMaterial({ color: '#08080a', roughness: 0.6 });
  for (let z = 4; z > -60; z -= 3 + R() * 4) {
    const a = new THREE.Vector3(-2.25, 6 + R() * 5, z), b = new THREE.Vector3(2.25, 6 + R() * 5, z - 2 + R() * 4);
    const mid = a.clone().lerp(b, 0.5); mid.y -= 0.5;
    scene.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(a, mid, b), 12, 0.012, 4), wireMat));
  }
  // bicycles parked along the walls
  for (const [x, z, ry] of [[-1.8, -6, 0.15], [-1.8, -7.1, 0.2], [1.85, -14, -0.2], [-1.8, -22, 0.1]]) { const b = bicycle(['#e8e4dc', '#1a3a5a', '#6a1a1a', '#333'][Math.floor(R() * 4)]); b.position.set(x, 0, z); b.rotation.set(0, ry, x < 0 ? 0.12 : -0.12); scene.add(b); }
  // rain
  const N = 5000, pos = new Float32Array(N * 6);
  for (let i = 0; i < N; i++) { const x = (R() - 0.5) * 3.4, y = R() * 7, z = 3 - R() * 14, l = 0.25 + R() * 0.3; pos.set([x, y, z, x - 0.02, y - l, z + 0.01], i * 6); }
  const rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  scene.add(new THREE.LineSegments(rg, new THREE.LineBasicMaterial({ color: '#c8d0ff', transparent: true, opacity: 0.13, blending: THREE.AdditiveBlending, depthWrite: false })));
  // splash rings
  const rings = new THREE.InstancedMesh(new THREE.RingGeometry(0.6, 1, 20), new THREE.MeshBasicMaterial({ color: new THREE.Color('#c8d0ff').multiplyScalar(0.5), transparent: true, opacity: 0.18, blending: THREE.AdditiveBlending, depthWrite: false }), 700);
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, 0));
  for (let i = 0; i < 700; i++) { const sz = 0.02 + R() * 0.06; rings.setMatrixAt(i, new THREE.Matrix4().compose(new THREE.Vector3((R() - 0.5) * 4, 0.012, 4 - R() * 30), q, new THREE.Vector3(sz, sz, sz))); }
  scene.add(rings);
}

export async function build(ctx) {
  const { scene, camera } = ctx;
  const R = rng(61);
  buildAlley({ ...ctx, R });
  // people walking the lane
  const coats = ['#1e1e26', '#3a3428', '#4a2a2a', '#2a3040', '#6a5a4a'];
  const spots = [[-0.6, -5, Math.PI], [0.7, -9, 0], [-0.3, -14, Math.PI], [0.9, -19, Math.PI], [-0.8, -24, 0]];
  spots.forEach(([x, z, ry], i) => { const male = i % 2 === 0; const p = person5({ height: male ? 1.74 : 1.6, male, coat: coats[i], pants: '#16161c', hair: '#120c0a', hairStyle: male ? 'short' : 'bun', umbrella: ['clear', '#16161c', 'clear', '#5a1a24', 'clear'][i], stride: 0.25 * (i % 2 ? 1 : -1), shoes: '#222', seed: 20 + i }); p.position.set(x, 0, z); p.rotation.y = ry; scene.add(p); });
  const her = person5({ height: 1.62, coat: '#b8862f', pants: '#2f3542', hair: '#1c1410', hairStyle: 'bun', skin: '#d8a888', scarf: '#7d1f2c', umbrella: 'clear', stride: 0.2, bag: '#3a2418', seed: 3 });
  her.position.set(0.35, 0, -2.6); her.rotation.y = Math.PI + 0.1; scene.add(her);
  const him = person5({ height: 1.76, male: true, coat: '#2b3346', pants: '#4a6a8a', pantsKind: 'denim', hair: '#0e0a08', skin: '#c99878', umbrella: '#14141c', stride: -0.2, seed: 7 });
  him.position.set(-0.45, 0, -3.1); him.rotation.y = Math.PI - 0.05; scene.add(him);
  camera.fov = 52;
  camera.position.set(0.2, 1.55, 3.4);
  camera.lookAt(0, 5.2, -30);
  camera.updateProjectionMatrix();
  return { exposure: 0.85, toneMapping: 'agx', ao: { radius: 0.5, intensity: 1.0, thickness: 1.2 }, bloom: { strength: 0.5, radius: 0.6, threshold: 0.85 }, grade: { uSat: 1.2, uContrast: 1.1, uSplit: 0.07, uVignette: 0.45, uGrain: 0.03, uCA: 0.0015, uShadow: new THREE.Vector3(-0.1, 0.1, 0.45), uHigh: new THREE.Vector3(0.45, 0.15, -0.1) }, readyFrames: 12 };
}
