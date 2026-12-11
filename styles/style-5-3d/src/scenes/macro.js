import * as THREE from 'three';
import { rng, canvasTex, mapleOutline, makeTranslucent, leaves, leafTex, bark, pbrMaps, pfbm, envFrom } from '../lib.js';

function leafColorTex(seed) {
  const R = rng(seed);
  return canvasTex(512, 512, (g, w, h) => {
    const cx = w / 2, cy = h * 0.58;
    const gr = g.createRadialGradient(cx, cy, 8, cx, cy, w * 0.5);
    gr.addColorStop(0, '#ffd75a'); gr.addColorStop(0.3, '#ff9a24'); gr.addColorStop(0.65, '#e8401a'); gr.addColorStop(1, '#8e120c');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(255,230,160,0.75)'; g.lineWidth = 3;
    for (const a of [-135, -95, -48, 0, 48, 95, 135]) {
      const t = (a * Math.PI) / 180;
      g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + Math.sin(t) * w * 0.42, cy - Math.cos(t) * w * 0.42); g.stroke();
      g.lineWidth = 1.2;
      for (let k = 0.2; k < 0.9; k += 0.14) {
        const bx = cx + Math.sin(t) * w * 0.42 * k, by = cy - Math.cos(t) * w * 0.42 * k;
        for (const s of [-1, 1]) {
          g.beginPath(); g.moveTo(bx, by);
          g.lineTo(bx + Math.sin(t + s * 0.9) * w * 0.06, by - Math.cos(t + s * 0.9) * w * 0.06); g.stroke();
        }
      }
      g.lineWidth = 3;
    }
    for (let i = 0; i < 26; i++) {
      g.fillStyle = `rgba(80,10,5,${0.15 + R() * 0.25})`;
      g.beginPath(); g.arc(R() * w, R() * h, 2 + R() * 6, 0, 6.28); g.fill();
    }
  });
}

// raised veins + fine surface cells, matching leafColorTex's layout
let _veins;
function veinMaps() {
  if (_veins) return _veins;
  const cx = 0.5, cy = 0.58, L = 0.42;
  const angs = [-135, -95, -48, 0, 48, 95, 135].map((a) => (a * Math.PI) / 180);
  _veins = pbrMaps(512, (u, v) => {
    let h = 0;
    for (const t of angs) {
      const dx = Math.sin(t), dy = -Math.cos(t);
      const px = u - cx, py = v - cy;
      const along = px * dx + py * dy;
      if (along < 0 || along > L) continue;
      const perp = Math.abs(px * dy - py * dx);
      h = Math.max(h, Math.exp(-(perp * perp) / 0.000012) * (1 - along / L * 0.6));
      // side veins
      for (let k = 0.2; k < 0.9; k += 0.14) {
        for (const sgn of [-1, 1]) {
          const bx = cx + dx * L * k, by = cy + dy * L * k;
          const sx = Math.sin(t + sgn * 0.9), sy = -Math.cos(t + sgn * 0.9);
          const qx = u - bx, qy = v - by, al = qx * sx + qy * sy;
          if (al < 0 || al > 0.06) continue;
          const pp = Math.abs(qx * sy - qy * sx);
          h = Math.max(h, 0.5 * Math.exp(-(pp * pp) / 0.000004));
        }
      }
    }
    const cell = pfbm(u, v, 64, 2, 90);
    return { h: h + cell * 0.08, c: [255, 255, 255], r: 0.5 - h * 0.2 };
  }, { strength: 14 });
  return _veins;
}

function leafMesh(seed, size, sunCol) {
  const pts = mapleOutline(0, 0, 1);
  const shape = new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, -y)));
  const geo = new THREE.ShapeGeometry(shape, 40);
  // subdivide-ish curvature: cup the leaf and bend it along its midrib
  const p = geo.attributes.position, uv = geo.attributes.uv;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i);
    uv.setXY(i, 0.5 + x * 0.44, 0.42 + y * 0.44);
    p.setZ(i, 0.12 * x * x - 0.06 * y * y + 0.05 * y);
  }
  geo.computeVertexNormals();
  geo.scale(size, size, size);
  const vm = veinMaps();
  const mat = makeTranslucent(new THREE.MeshPhysicalMaterial({ map: leafColorTex(seed), normalMap: vm.normalMap, roughnessMap: vm.roughnessMap, roughness: 1, normalScale: new THREE.Vector2(0.8, 0.8), side: THREE.DoubleSide, sheen: 0.3, sheenColor: new THREE.Color('#ffd0a0') }), 1.6, sunCol);
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = m.receiveShadow = true;
  return m;
}

export async function build({ scene, camera, renderer }) {
  const R = rng(81);
  const sunDir = new THREE.Vector3(0.28, 0.32, -1).normalize();
  const sunCol = new THREE.Color('#ffb768');
  scene.background = new THREE.Color('#1c1008');
  {
    const env = new THREE.Scene();
    env.background = new THREE.Color('#2a1608');
    const glow = new THREE.Mesh(new THREE.SphereGeometry(4, 24, 16), new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffc070').multiplyScalar(6) }));
    glow.position.copy(sunDir).multiplyScalar(30);
    env.add(glow);
    for (let i = 0; i < 40; i++) {
      const b = new THREE.Mesh(new THREE.SphereGeometry(3, 12, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(['#b8200f', '#e2501a', '#ff8a24', '#d8a020'][i % 4]).multiplyScalar(0.8) }));
      b.position.set((R() - 0.5) * 80, (R() - 0.3) * 40, -20 - R() * 30);
      env.add(b);
    }
    scene.environment = envFrom(renderer, env, 0.08);
    scene.environmentIntensity = 0.25;
  }

  scene.add(new THREE.HemisphereLight('#8a6a4a', '#1a0e08', 0.35));
  const sun = new THREE.DirectionalLight('#ffc98a', 3.2);
  sun.position.copy(sunDir).multiplyScalar(5);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -0.4, right: 0.4, top: 0.4, bottom: -0.4, near: 0.1, far: 20 });
  scene.add(sun);
  const rim = new THREE.DirectionalLight('#ffe2b8', 0.35);
  rim.position.set(-1, 0.5, 2);
  scene.add(rim);

  // sun disc far behind, for the flare
  const disc = new THREE.Mesh(new THREE.SphereGeometry(0.5, 24, 24), new THREE.MeshBasicMaterial({ color: new THREE.Color('#fff1d0').multiplyScalar(30) }));
  disc.position.copy(sunDir).multiplyScalar(22);
  disc.userData.noRays = true;
  scene.add(disc);

  // branch
  const curve = new THREE.CatmullRomCurve3([new THREE.Vector3(-0.42, -0.12, -0.03), new THREE.Vector3(-0.15, -0.05, 0), new THREE.Vector3(0.08, -0.02, -0.02), new THREE.Vector3(0.36, 0.06, -0.06)]);
  const branch = new THREE.Mesh(new THREE.TubeGeometry(curve, 60, 0.006, 10), bark());
  branch.castShadow = true;
  scene.add(branch);

  // leaves on short stems along the branch
  const spots = [
    [0.5, 0.062, 0.1, 0.25, 0.15], [0.7, 0.05, -0.5, -0.6, -0.1], [0.32, 0.046, 0.6, 0.7, 0.3], [0.86, 0.04, 0.4, -0.2, -0.3],
  ];
  const stemMat = new THREE.MeshStandardMaterial({ color: '#8a2a14', roughness: 0.6 });
  spots.forEach(([t, size, rz, ry, rx], i) => {
    const at = curve.getPoint(t);
    const tip = at.clone().add(new THREE.Vector3(Math.sin(rz) * 0.03, 0.035, 0.01));
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.0012, 0.0015, at.distanceTo(tip), 6), stemMat);
    stem.position.copy(at).lerp(tip, 0.5);
    stem.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), tip.clone().sub(at).normalize());
    scene.add(stem);
    const leaf = leafMesh(10 + i, size, sunCol);
    leaf.position.copy(tip).add(new THREE.Vector3(0, size * 0.55, 0));
    leaf.rotation.set(rx, ry, rz);
    scene.add(leaf);
    if (i <= 2) for (let d = 0; d < (i === 0 ? 4 : 2); d++) {
      const r2 = 0.0018 + R() * 0.003;
      const drop2 = new THREE.Mesh(new THREE.SphereGeometry(r2, 32, 24), new THREE.MeshPhysicalMaterial({ color: '#ffffff', transmission: 1, thickness: r2 * 1.5, roughness: 0, ior: 1.33, specularIntensity: 1 }));
      drop2.scale.set(1, 0.75, 1);
      drop2.position.copy(leaf.position).add(new THREE.Vector3((R() - 0.5) * size * 0.9, (R() - 0.3) * size * 0.9, size * 0.12));
      scene.add(drop2);
    }
    if (i === 0) {
      // a water droplet on the hero leaf
      const drop = new THREE.Mesh(new THREE.SphereGeometry(0.0042, 32, 24), new THREE.MeshPhysicalMaterial({ color: '#ffffff', transmission: 1, thickness: 0.006, roughness: 0, ior: 1.33, specularIntensity: 1 }));
      drop.scale.set(1, 0.8, 1);
      drop.position.copy(leaf.position).add(new THREE.Vector3(0.008, 0.006, 0.006));
      scene.add(drop);
    }
  });

  // out-of-focus foliage and bokeh lights behind
  const maple = leafTex('maple', 128);
  // out-of-focus foliage = soft red/orange discs; a few bright sparkles of sun through gaps
  for (let i = 0; i < 520; i++) {
    const bright = R() < 0.18;
    const col = bright ? ['#fff0c0', '#ffd27a'][i % 2] : ['#b8200f', '#e2501a', '#ff8a24', '#7a140a', '#d8a020'][i % 5];
    const b = new THREE.Mesh(new THREE.SphereGeometry(bright ? 0.02 + R() * 0.03 : 0.06 + R() * 0.12, 12, 12), new THREE.MeshBasicMaterial({ color: new THREE.Color(col).multiplyScalar(bright ? 2 + R() * 4 : 0.25 + R() * 0.5) }));
    b.position.set((R() - 0.5) * 7, (R() - 0.4) * 4, -2.5 - R() * 4);
    b.userData.noRays = true;
    scene.add(b);
  }

  camera.fov = 30;
  camera.near = 0.005;
  camera.far = 100;
  camera.position.set(-0.02, 0.07, 0.34);
  camera.lookAt(0.05, 0.045, 0);
  camera.updateProjectionMatrix();

  return {
    sunDir,
    exposure: 0.95,
    rays: { color: '#ffc880', intensity: 0.5, glow: 1.0, base: 0, wide: 0, power: 300, density: 0.9, decay: 0.97, weight: 0.6, sunSize: 0.02 },
    bokeh: { focus: 0.33, aperture: 0.06, maxblur: 0.045 },
    bloom: { strength: 0.9, radius: 0.75, threshold: 0.75 },
    grade: { uSat: 1.15, uContrast: 1.1, uGrain: 0.02, uCA: 0.0015, uSplit: 0.05, uVignette: 0.5 },
    readyFrames: 15,
  };
}
