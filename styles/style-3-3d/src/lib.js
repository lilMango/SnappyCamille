import * as THREE from 'three';

// ---------- random + noise ----------
export function rng(seed = 1) {
  let s = seed >>> 0 || 1;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}
function hash(x, y, s = 0) {
  let h = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(s, 2147483647)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}
export function noise2(x, y, s = 0) {
  const xi = Math.floor(x), yi = Math.floor(y);
  const xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const a = hash(xi, yi, s), b = hash(xi + 1, yi, s), c = hash(xi, yi + 1, s), d = hash(xi + 1, yi + 1, s);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
export function fbm(x, y, oct = 5, s = 0) {
  let t = 0, a = 0.5, f = 1;
  for (let i = 0; i < oct; i++) {
    t += a * noise2(x * f, y * f, s + i * 17);
    f *= 2.03;
    a *= 0.5;
  }
  return t;
}

// ---------- canvas textures ----------
export function canvasTex(w, h, draw, { srgb = true, repeat = null, aniso = 8 } = {}) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d');
  draw(g, w, h);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(repeat[0], repeat[1]);
  }
  t.anisotropy = aniso;
  return t;
}

export function noiseTex(w, h, { scale = 8, lo = 0, hi = 255, tint = null, oct = 5, seed = 1, repeat = null, srgb = true } = {}) {
  return canvasTex(
    w,
    h,
    (g) => {
      const img = g.createImageData(w, h);
      for (let y = 0; y < h; y++)
        for (let x = 0; x < w; x++) {
          // tileable: blend 4 samples
          const u = x / w, v = y / h;
          const n =
            fbm(u * scale, v * scale, oct, seed) * (1 - u) * (1 - v) +
            fbm((u - 1) * scale, v * scale, oct, seed) * u * (1 - v) +
            fbm(u * scale, (v - 1) * scale, oct, seed) * (1 - u) * v +
            fbm((u - 1) * scale, (v - 1) * scale, oct, seed) * u * v;
          const k = lo + (hi - lo) * Math.min(1, Math.max(0, (n - 0.2) / 0.6));
          const i = (y * w + x) * 4;
          if (tint) {
            img.data[i] = (tint[0] * k) / 255;
            img.data[i + 1] = (tint[1] * k) / 255;
            img.data[i + 2] = (tint[2] * k) / 255;
          } else img.data[i] = img.data[i + 1] = img.data[i + 2] = k;
          img.data[i + 3] = 255;
        }
      g.putImageData(img, 0, 0);
    },
    { srgb, repeat }
  );
}

/** Tileable water normal map from a sum of integer-frequency waves. */
export function waterNormals(size = 256) {
  const waves = [];
  const r = rng(9);
  for (let i = 0; i < 24; i++) {
    const fx = Math.round((r() - 0.5) * 24), fy = Math.round((r() - 0.5) * 24);
    if (!fx && !fy) continue;
    waves.push([fx, fy, 0.6 / Math.hypot(fx, fy), r() * 6.28]);
  }
  const H = (x, y) => {
    let h = 0;
    for (const [fx, fy, a, p] of waves) h += a * Math.sin(((fx * x + fy * y) / size) * Math.PI * 2 + p);
    return h;
  };
  return canvasTex(
    size,
    size,
    (g) => {
      const img = g.createImageData(size, size);
      for (let y = 0; y < size; y++)
        for (let x = 0; x < size; x++) {
          const dx = (H(x + 1, y) - H(x - 1, y)) * 2.2, dy = (H(x, y + 1) - H(x, y - 1)) * 2.2;
          const n = new THREE.Vector3(-dx, -dy, 1).normalize();
          const i = (y * size + x) * 4;
          img.data[i] = (n.x * 0.5 + 0.5) * 255;
          img.data[i + 1] = (n.y * 0.5 + 0.5) * 255;
          img.data[i + 2] = (n.z * 0.5 + 0.5) * 255;
          img.data[i + 3] = 255;
        }
      g.putImageData(img, 0, 0);
    },
    { srgb: false, repeat: [1, 1] }
  );
}

// ---------- leaves ----------
export function mapleOutline(cx, cy, R) {
  // 5 main lobes (+2 small basal), serrated
  const pts = [];
  const lobes = [
    [-135, 0.42], [-95, 0.78], [-48, 0.9], [0, 1.0], [48, 0.9], [95, 0.78], [135, 0.42],
  ];
  const N = 260;
  for (let i = 0; i <= N; i++) {
    const a = -160 + (320 * i) / N;
    let r = 0.3;
    for (const [la, lr] of lobes) {
      const d = Math.abs(a - la);
      r = Math.max(r, lr * Math.max(0, 1 - Math.pow(d / 27, 1.25)) + 0.36 * Math.max(0, 1 - d / 42));
    }
    r *= 1 + 0.045 * Math.sin(i * 1.9) * (r > 0.45 ? 1 : 0); // serration
    const t = (a * Math.PI) / 180;
    pts.push([cx + Math.sin(t) * r * R, cy - Math.cos(t) * r * R]);
  }
  return pts;
}

/** Greyscale leaf with alpha (tinted per instance). kind: maple | ginkgo */
export function leafTex(kind = 'maple', size = 128) {
  return canvasTex(size, size, (g, w, h) => {
    const cx = w / 2, cy = h * 0.58, R = w * 0.44;
    g.beginPath();
    if (kind === 'maple') {
      const pts = mapleOutline(cx, cy, R);
      g.moveTo(...pts[0]);
      for (const p of pts) g.lineTo(...p);
    } else {
      // ginkgo fan with a notch
      const by = h * 0.86;
      g.moveTo(cx, by);
      for (let a = -58; a <= 58; a += 2) {
        const t = (a * Math.PI) / 180;
        const notch = Math.abs(a) < 6 ? 0.82 + Math.abs(a) * 0.03 : 1;
        const wav = 1 + 0.02 * Math.sin(a * 0.7);
        g.lineTo(cx + Math.sin(t) * R * 1.1 * notch * wav, by - Math.cos(t) * R * 1.45 * notch * wav);
      }
    }
    g.closePath();
    const grd = g.createRadialGradient(cx, cy, 2, cx, cy, R * 1.2);
    grd.addColorStop(0, '#ffffff');
    grd.addColorStop(0.7, '#e6e6e6');
    grd.addColorStop(1, '#9a9a9a');
    g.fillStyle = grd;
    g.fill();
    g.save();
    g.clip();
    g.strokeStyle = 'rgba(255,255,255,0.75)';
    g.lineWidth = w / 100;
    if (kind === 'maple') {
      for (const a of [-135, -95, -48, 0, 48, 95, 135]) {
        const t = (a * Math.PI) / 180;
        g.beginPath();
        g.moveTo(cx, cy);
        g.lineTo(cx + Math.sin(t) * R * 0.9, cy - Math.cos(t) * R * 0.9);
        g.stroke();
      }
    } else {
      const by = h * 0.86;
      for (let a = -50; a <= 50; a += 7) {
        const t = (a * Math.PI) / 180;
        g.beginPath();
        g.moveTo(cx, by);
        g.lineTo(cx + Math.sin(t) * R * 1.2, by - Math.cos(t) * R * 1.5);
        g.stroke();
      }
    }
    g.restore();
    // stem
    g.strokeStyle = '#8a8a8a';
    g.lineWidth = w / 60;
    g.beginPath();
    g.moveTo(cx, kind === 'maple' ? cy : h * 0.86);
    g.lineTo(cx, h - 2);
    g.stroke();
  });
}

// ---------- backlit translucency for thin things (leaves) ----------
export const translucent = [];
export function makeTranslucent(mat, strength = 0.7, sunColor = new THREE.Color('#ffcf8f')) {
  const u = { uSunView: { value: new THREE.Vector3(0, 0, -1) }, uTransl: { value: strength }, uSunCol: { value: sunColor } };
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.fragmentShader = sh.fragmentShader
      .replace('void main() {', 'uniform vec3 uSunView; uniform float uTransl; uniform vec3 uSunCol;\nvoid main() {')
      .replace(
        '#include <opaque_fragment>',
        `float bk = pow(max(dot(normalize(-vViewPosition), uSunView), 0.0), 4.0);
         outgoingLight += diffuseColor.rgb * uSunCol * (bk * uTransl + 0.08 * uTransl);
         #include <opaque_fragment>`
      );
  };
  translucent.push(u);
  return mat;
}
export function updateTranslucency(camera, sunDirWorld) {
  for (const u of translucent) u.uSunView.value.copy(sunDirWorld).transformDirection(camera.matrixWorldInverse);
}

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _s = new THREE.Vector3(), _p = new THREE.Vector3();
const _c = new THREE.Color();

/**
 * Instanced leaves. clusters: [{ c: Vector3, r: Vector3 (ellipsoid radii), n }]
 * mode 'canopy' (random orientation, biased to the shell) | 'ground' (flat) | 'air'
 */
export function leaves({ clusters, palette, tex, size = [0.1, 0.18], seed = 1, mode = 'canopy', transl = 0.7, sunColor, castShadow = true, receiveShadow = true, jitter = 0.06 }) {
  const n = clusters.reduce((a, c) => a + c.n, 0);
  const geo = new THREE.PlaneGeometry(1, 1);
  const mat = makeTranslucent(
    new THREE.MeshStandardMaterial({ map: tex, alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.65, metalness: 0 }),
    transl,
    sunColor
  );
  const mesh = new THREE.InstancedMesh(geo, mat, n);
  mesh.customDepthMaterial = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: tex, alphaTest: 0.45 });
  mesh.castShadow = castShadow;
  mesh.receiveShadow = receiveShadow;
  const r = rng(seed);
  let i = 0;
  for (const cl of clusters) {
    for (let k = 0; k < cl.n; k++, i++) {
      if (mode === 'ground') {
        _p.set(cl.c.x + (r() - 0.5) * 2 * cl.r.x, cl.c.y + r() * 0.02, cl.c.z + (r() - 0.5) * 2 * cl.r.z);
        _e.set(-Math.PI / 2 + (r() - 0.5) * 0.5, (r() - 0.5) * 0.5, r() * 6.28);
      } else {
        // random direction, radius biased to the outer shell (leaves live outside)
        let x, y, z, d;
        do {
          x = r() * 2 - 1; y = r() * 2 - 1; z = r() * 2 - 1; d = x * x + y * y + z * z;
        } while (d > 1 || d < 1e-4);
        const L = Math.sqrt(d);
        const t = (mode === 'air' ? r() : 0.55 + 0.45 * Math.sqrt(r())) / L;
        _p.set(cl.c.x + x * t * cl.r.x, cl.c.y + y * t * cl.r.y, cl.c.z + z * t * cl.r.z);
        _e.set(r() * 6.28, r() * 6.28, r() * 6.28);
      }
      const sz = size[0] + (size[1] - size[0]) * r();
      _q.setFromEuler(_e);
      _s.set(sz, sz, sz);
      _m.compose(_p, _q, _s);
      mesh.setMatrixAt(i, _m);
      _c.set(palette[Math.floor(r() * palette.length)]);
      _c.offsetHSL((r() - 0.5) * jitter * 0.5, (r() - 0.5) * jitter, (r() - 0.5) * jitter * 1.5);
      mesh.setColorAt(i, _c);
    }
  }
  mesh.instanceMatrix.needsUpdate = true;
  mesh.instanceColor.needsUpdate = true;
  mesh.frustumCulled = false;
  mesh.userData.noAO = true;
  return mesh;
}

// ---------- tree trunks ----------
const barkTex = () => noiseTex(64, 256, { scale: 3, lo: 70, hi: 150, tint: [150, 125, 105], seed: 3, repeat: [1, 1] });
let _bark;
export function bark() {
  return barkPBR();
}
/** A trunk with a few branches; returns { group, clusters } for leaves(). */
export function tree(pos, { h = 8, r = 0.22, crown = 4, seed = 1, lean = 0, nLeaves = 1500, shape = 'round' } = {}) {
  const R = rng(seed);
  const group = new THREE.Group();
  group.position.copy(pos);
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.55, r, h * 0.62, 10), bark());
  trunk.position.y = h * 0.31;
  trunk.rotation.z = lean;
  trunk.castShadow = trunk.receiveShadow = true;
  group.add(trunk);
  const clusters = [];
  const top = new THREE.Vector3(Math.sin(-lean) * h * 0.62 * 0.5, h * 0.6, 0).add(pos);
  const nb = shape === 'cone' ? 6 : 5;
  for (let b = 0; b < nb; b++) {
    const ang = (b / nb) * 6.28 + R();
    const len = crown * (0.6 + 0.4 * R());
    const up = shape === 'cone' ? 0.3 + R() * 0.3 : 0.6 + R() * 0.4;
    const by = h * (shape === 'cone' ? 0.35 + 0.45 * (b / nb) : 0.5 + 0.15 * R());
    const br = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.18, r * 0.35, len, 6), bark());
    const dir = new THREE.Vector3(Math.cos(ang), up, Math.sin(ang)).normalize();
    br.position.set(dir.x * len * 0.5, by + dir.y * len * 0.5, dir.z * len * 0.5);
    br.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
    br.castShadow = true;
    group.add(br);
    const tip = new THREE.Vector3(dir.x * len * 0.85, by + dir.y * len * 0.85, dir.z * len * 0.85).add(pos);
    const cr = crown * (shape === 'cone' ? 0.45 * (1 - 0.5 * (b / nb)) : 0.55);
    clusters.push({ c: tip, r: new THREE.Vector3(cr, cr * 0.75, cr), n: Math.floor(nLeaves / (nb + 1)) });
  }
  const topR = shape === 'cone' ? crown * 0.45 : crown * 0.7;
  clusters.push({ c: new THREE.Vector3(pos.x, pos.y + h * (shape === 'cone' ? 0.95 : 0.78), pos.z), r: new THREE.Vector3(topR, topR * (shape === 'cone' ? 1.6 : 0.7), topR), n: Math.floor(nLeaves / (nb + 1)) });
  return { group, clusters };
}

/** Cheap distant trees: displaced icosahedron blobs, instanced. */
export function blobTrees(items, { seed = 2, roughness = 0.9 } = {}) {
  const geo = new THREE.IcosahedronGeometry(1, 3);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    _p.fromBufferAttribute(p, i);
    const k = 0.78 + 0.35 * fbm(_p.x * 2.2 + 5, _p.y * 2.2 + _p.z * 1.7, 3, seed);
    _p.multiplyScalar(k);
    p.setXYZ(i, _p.x, _p.y, _p.z);
  }
  geo.computeVertexNormals();
  const mat = new THREE.MeshStandardMaterial({ roughness, metalness: 0 });
  const mesh = new THREE.InstancedMesh(geo, mat, items.length);
  items.forEach((it, i) => {
    _q.setFromEuler(_e.set(0, it.rot ?? 0, 0));
    _m.compose(it.pos, _q, it.scale);
    mesh.setMatrixAt(i, _m);
    mesh.setColorAt(i, _c.set(it.color));
  });
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  return mesh;
}

// ---------- people (realistic proportions, simple forms) ----------
export function figure({ height = 1.65, coat = '#c98a2a', pants = '#2f3542', hair = '#16100c', skin = '#e2b393', scarf = null, bun = false, umbrella = null, shoes = '#ece6da', stride = 0.25, long = true } = {}) {
  const g = new THREE.Group();
  const k = height / 1.65;
  const M = (c, r = 0.75, extra = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: r, ...extra });
  const add = (geo, mat, x, y, z, rx = 0, rz = 0) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x * k, y * k, z * k);
    m.rotation.set(rx, 0, rz);
    m.scale.setScalar(k);
    m.castShadow = m.receiveShadow = true;
    g.add(m);
    return m;
  };
  const coatM = M(coat, 0.85);
  // legs (walking pose)
  add(new THREE.CapsuleGeometry(0.062, 0.62, 4, 10), M(pants, 0.8), -0.08, 0.42, 0, stride, 0);
  add(new THREE.CapsuleGeometry(0.062, 0.62, 4, 10), M(pants, 0.8), 0.08, 0.42, 0, -stride, 0);
  add(new THREE.BoxGeometry(0.1, 0.07, 0.24), M(shoes, 0.6), -0.08, 0.04, Math.sin(stride) * 0.38 + 0.04);
  add(new THREE.BoxGeometry(0.1, 0.07, 0.24), M(shoes, 0.6), 0.08, 0.04, -Math.sin(stride) * 0.38 + 0.04);
  // coat: torso + skirt
  add(new THREE.CapsuleGeometry(0.165, 0.34, 6, 16), coatM, 0, 1.12, 0);
  if (long) add(new THREE.CylinderGeometry(0.19, 0.25, 0.42, 18, 1, true), coatM, 0, 0.8, 0);
  // arms
  add(new THREE.CapsuleGeometry(0.052, 0.48, 4, 10), coatM, -0.22, 1.06, 0, -stride * 0.8, 0.12);
  add(new THREE.CapsuleGeometry(0.052, 0.48, 4, 10), coatM, 0.22, 1.06, 0, stride * 0.8, -0.12);
  add(new THREE.SphereGeometry(0.045, 10, 10), M(skin, 0.55), -0.25, 0.78, -Math.sin(stride) * 0.2);
  add(new THREE.SphereGeometry(0.045, 10, 10), M(skin, 0.55), 0.25, 0.78, Math.sin(stride) * 0.2);
  // neck, head, hair
  add(new THREE.CylinderGeometry(0.045, 0.05, 0.1, 10), M(skin, 0.55), 0, 1.42, 0);
  add(new THREE.SphereGeometry(0.105, 20, 20), M(skin, 0.5), 0, 1.54, 0.005);
  const hairM = M(hair, 0.45, { metalness: 0.05 });
  const cap = add(new THREE.SphereGeometry(0.113, 20, 20, 0, Math.PI * 2, 0, Math.PI * 0.62), hairM, 0, 1.555, -0.012);
  cap.rotation.x = -0.25;
  add(new THREE.SphereGeometry(0.1, 16, 16), hairM, 0, 1.5, -0.045);
  if (bun) add(new THREE.SphereGeometry(0.058, 14, 14), hairM, 0, 1.66, -0.08);
  if (scarf) add(new THREE.TorusGeometry(0.075, 0.035, 10, 20), M(scarf, 0.9), 0, 1.4, 0, Math.PI / 2, 0);
  if (umbrella) {
    const um = new THREE.Mesh(
      new THREE.SphereGeometry(0.55, 32, 12, 0, Math.PI * 2, 0, Math.PI * 0.42),
      umbrella === 'clear'
        ? new THREE.MeshPhysicalMaterial({ color: '#ffffff', roughness: 0.12, transparent: true, opacity: 0.28, side: THREE.DoubleSide, clearcoat: 1, depthWrite: false })
        : M(umbrella, 0.55, { side: THREE.DoubleSide })
    );
    um.position.set(0.12 * k, 2.0 * k, 0);
    um.scale.setScalar(k);
    g.add(um);
    add(new THREE.CylinderGeometry(0.008, 0.008, 1.1, 6), M('#222', 0.4), 0.12, 1.5, 0);
  }
  return g;
}

// ---------- the grade pass (display-space, after OutputPass) ----------
export const GradeShader = {
  uniforms: {
    tDiffuse: { value: null },
    uTime: { value: 0 },
    uAspect: { value: 16 / 9 },
    uSat: { value: 1.1 },
    uContrast: { value: 1.06 },
    uVignette: { value: 0.38 },
    uGrain: { value: 0.035 },
    uSplit: { value: 0.06 },
    uShadow: { value: new THREE.Vector3(-0.2, 0.15, 0.4) },
    uHigh: { value: new THREE.Vector3(0.45, 0.15, -0.3) },
    uCA: { value: 0.0018 },
  },
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
  fragmentShader: `
    uniform sampler2D tDiffuse; uniform float uTime, uAspect, uSat, uContrast, uVignette, uGrain, uSplit, uCA;
    uniform vec3 uShadow, uHigh; varying vec2 vUv;
    void main(){
      vec2 d = vUv - 0.5;
      vec3 c;
      c.r = texture2D(tDiffuse, vUv + d * uCA).r;
      c.g = texture2D(tDiffuse, vUv).g;
      c.b = texture2D(tDiffuse, vUv - d * uCA).b;
      float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
      c = mix(vec3(l), c, uSat);
      c = (c - 0.5) * uContrast + 0.5;
      c += uShadow * uSplit * (1.0 - smoothstep(0.0, 0.55, l));
      c += uHigh * uSplit * smoothstep(0.45, 1.0, l);
      vec2 dv = d; dv.x *= uAspect;
      float v = smoothstep(1.05, 0.25, length(dv));
      c *= mix(1.0 - uVignette, 1.0, v);
      float n = fract(sin(dot(vUv * vec2(1213.0, 917.0) + uTime, vec2(12.9898, 78.233))) * 43758.5453);
      c += (n - 0.5) * uGrain;
      gl_FragColor = vec4(clamp(c, 0.0, 1.0), 1.0);
    }`,
};

// =====================================================================
// Style 3 additions: tileable PBR maps, materials, people, grass, cards
// =====================================================================

/** Periodic value noise: lattice wraps every `per` cells, so textures tile. */
export function pnoise(x, y, per, s = 0) {
  const xi = Math.floor(x), yi = Math.floor(y);
  const xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const w = (a) => ((a % per) + per) % per;
  const a = hash(w(xi), w(yi), s), b = hash(w(xi + 1), w(yi), s), c = hash(w(xi), w(yi + 1), s), d = hash(w(xi + 1), w(yi + 1), s);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
/** Periodic fbm over a unit tile; `f` = base frequency (integer, cells per tile), stretch sx/sy integers. */
export function pfbm(u, v, f = 4, oct = 5, s = 0, sx = 1, sy = 1) {
  let t = 0, a = 0.5, n = 0;
  for (let i = 0; i < oct; i++) {
    const fx = f * sx * 2 ** i, fy = f * sy * 2 ** i;
    // use the larger period so both axes wrap (fx, fy are integers)
    t += a * pnoise2(u * fx, v * fy, fx, fy, s + i * 13);
    n += a;
    a *= 0.5;
  }
  return t / n;
}
function pnoise2(x, y, px, py, s) {
  const xi = Math.floor(x), yi = Math.floor(y);
  const xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const wx = (a) => ((a % px) + px) % px, wy = (a) => ((a % py) + py) % py;
  const a = hash(wx(xi), wy(yi), s), b = hash(wx(xi + 1), wy(yi), s), c = hash(wx(xi), wy(yi + 1), s), d = hash(wx(xi + 1), wy(yi + 1), s);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
/** Periodic Voronoi on an n×n jittered grid: { d1, d2, id } */
export function pvoronoi(u, v, n, s = 0, jitter = 0.85) {
  const x = u * n, y = v * n;
  const xi = Math.floor(x), yi = Math.floor(y);
  let d1 = 9, d2 = 9, id = 0;
  for (let j = -1; j <= 1; j++)
    for (let i = -1; i <= 1; i++) {
      const cx = xi + i, cy = yi + j;
      const wx = ((cx % n) + n) % n, wy = ((cy % n) + n) % n;
      const px = cx + 0.5 + (hash(wx, wy, s) - 0.5) * jitter, py = cy + 0.5 + (hash(wx, wy, s + 7) - 0.5) * jitter;
      const d = Math.hypot(px - x, py - y);
      if (d < d1) { d2 = d1; d1 = d; id = hash(wx, wy, s + 3); } else if (d < d2) d2 = d;
    }
  return { d1, d2, id };
}

/**
 * Build color / normal / roughness maps from a field function.
 * field(u, v) -> { h: 0..1 height, c: [r,g,b] 0..255, r: roughness 0..1 }
 */
export function pbrMaps(size, field, { strength = 3, repeat = [1, 1] } = {}) {
  const H = new Float32Array(size * size), C = new Uint8ClampedArray(size * size * 4), Rg = new Uint8ClampedArray(size * size * 4);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const f = field(x / size, y / size);
      const i = y * size + x;
      H[i] = f.h;
      C.set([f.c[0], f.c[1], f.c[2], 255], i * 4);
      const r = Math.max(0, Math.min(1, f.r)) * 255;
      Rg.set([r, r, r, 255], i * 4);
    }
  const N = new Uint8ClampedArray(size * size * 4);
  const at = (x, y) => H[((y + size) % size) * size + ((x + size) % size)];
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const dx = (at(x + 1, y) - at(x - 1, y)) * strength, dy = (at(x, y + 1) - at(x, y - 1)) * strength;
      const l = Math.hypot(dx, dy, 1);
      N.set([(-dx / l) * 127.5 + 127.5, (dy / l) * 127.5 + 127.5, (1 / l) * 127.5 + 127.5, 255], (y * size + x) * 4);
    }
  const mk = (data, srgb) => {
    const c = document.createElement('canvas');
    c.width = c.height = size;
    c.getContext('2d').putImageData(new ImageData(data, size, size), 0, 0);
    const t = new THREE.CanvasTexture(c);
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(repeat[0], repeat[1]);
    t.anisotropy = 16;
    return t;
  };
  return { map: mk(C, true), normalMap: mk(N, false), roughnessMap: mk(Rg, false) };
}
export function pbrMaterial(maps, extra = {}, Mat = THREE.MeshStandardMaterial) {
  return new Mat({ map: maps.map, normalMap: maps.normalMap, roughnessMap: maps.roughnessMap, roughness: 1, metalness: 0, ...extra });
}
const mixc = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const sm = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// --- material recipes -------------------------------------------------
export const PBR = {
  asphalt: (puddles = 0.45, size = 512) =>
    pbrMaps(size, (u, v) => {
      const grain = pfbm(u, v, 64, 3, 1), big = pfbm(u, v, 3, 4, 2), stain = pfbm(u, v, 6, 3, 3);
      const wet = sm(puddles - 0.04, puddles + 0.04, 1 - big); // 1 = puddle
      const base = 38 + grain * 40 - stain * 10;
      const c = mixc([base, base, base + 4], [16, 16, 20], wet);
      return { h: grain * (1 - wet) * 0.6 + (1 - wet) * 0.2, c, r: 0.62 - grain * 0.15 - wet * 0.58 };
    }, { strength: 2.2 }),
  cobble: (n = 10, tone = [128, 118, 104], size = 512, seed = 4) =>
    pbrMaps(size, (u, v) => {
      const { d1, d2, id } = pvoronoi(u, v, n, seed);
      const edge = sm(0.0, 0.09, d2 - d1);
      const n2 = pfbm(u, v, 32, 3, seed + 1);
      const k = 0.75 + id * 0.45;
      const c = mixc([tone[0] * k, tone[1] * k, tone[2] * k], [60, 56, 48], 1 - edge);
      const moss = sm(0.62, 0.75, pfbm(u, v, 8, 3, seed + 9)) * (1 - edge);
      return { h: edge * (0.7 + 0.3 * (1 - d1)) + n2 * 0.15, c: mixc(mixc(c, [c[0] * 0.8, c[1] * 0.8, c[2] * 0.8], n2), [70, 92, 40], moss * 0.7), r: 0.55 + (1 - edge) * 0.35 + n2 * 0.1 };
    }, { strength: 4 }),
  setts: (tone = [150, 142, 130], size = 512) =>
    pbrMaps(size, (u, v) => {
      const rows = 16, cols = 8;
      const row = Math.floor(v * rows), off = row % 2 ? 0.5 : 0;
      const cu = u * cols + off, cv = v * rows;
      const fx = cu - Math.floor(cu), fy = cv - Math.floor(cv);
      const id = hash(Math.floor(cu) % cols, row, 5);
      const edge = sm(0, 0.08, Math.min(fx, 1 - fx)) * sm(0, 0.12, Math.min(fy, 1 - fy));
      const n2 = pfbm(u, v, 32, 3, 6);
      const k = 0.78 + id * 0.35;
      return { h: edge * 0.8 + n2 * 0.2, c: mixc([tone[0] * k, tone[1] * k, tone[2] * k], [70, 66, 60], 1 - edge), r: 0.6 + (1 - edge) * 0.3 };
    }, { strength: 3 }),
  wood: (tone = [120, 78, 48], size = 256) =>
    pbrMaps(size, (u, v) => {
      const g = pfbm(u, v, 2, 4, 7, 1, 16);
      const ring = 0.5 + 0.5 * Math.sin((u * 12 + g * 3) * Math.PI * 2);
      const k = 0.75 + ring * 0.3;
      return { h: ring * 0.6 + g * 0.4, c: [tone[0] * k, tone[1] * k, tone[2] * k], r: 0.7 - ring * 0.15 };
    }, { strength: 2 }),
  bark: (tone = [110, 96, 84], size = 256) =>
    pbrMaps(size, (u, v) => {
      const r1 = 1 - Math.abs(pfbm(u, v, 6, 4, 8, 1, 3) * 2 - 1);
      const k = 0.55 + r1 * 0.6;
      const lich = sm(0.66, 0.8, pfbm(u, v, 5, 3, 9));
      return { h: r1, c: mixc([tone[0] * k, tone[1] * k, tone[2] * k], [120, 130, 100], lich * 0.5), r: 0.85 + r1 * 0.1 };
    }, { strength: 6 }),
  plaster: (tone = [214, 204, 186], size = 256) =>
    pbrMaps(size, (u, v) => {
      const n = pfbm(u, v, 8, 5, 10), dirt = sm(0.55, 0.8, pfbm(u, v, 3, 3, 11)) * sm(0.6, 1, v);
      const k = 0.9 + n * 0.12 - dirt * 0.25;
      return { h: n * 0.5, c: [tone[0] * k, tone[1] * k, tone[2] * k], r: 0.92 };
    }, { strength: 1.2 }),
  lacquer: (size = 512) =>
    pbrMaps(size, (u, v) => {
      // u around the pillar, v up it: worn vermilion, darker grime at the foot, chips
      const g = pfbm(u, v, 2, 4, 12, 1, 12), chip = sm(0.8, 0.83, pfbm(u, v, 16, 4, 13)) * (0.4 + 0.6 * sm(0.4, 0.0, v));
      const grime = sm(0.25, 0.0, v) * 0.6 + sm(0.62, 0.85, pfbm(u, v, 4, 3, 14)) * 0.25;
      let c = mixc([226, 62, 26], [186, 44, 18], g);
      c = mixc(c, [60, 30, 18], grime);
      c = mixc(c, [40, 26, 20], chip);
      return { h: g * 0.3 - chip * 0.4, c, r: 0.32 + grime * 0.3 + chip * 0.4 };
    }, { strength: 1.5 }),
  knit: (size = 128) =>
    pbrMaps(size, (u, v) => {
      const w = Math.sin(u * 64 * Math.PI) * Math.sin(v * 64 * Math.PI + u * 6);
      return { h: 0.5 + 0.5 * w, c: [255, 255, 255], r: 0.92 };
    }, { strength: 0.8, repeat: [6, 6] }),
  forestFloor: (size = 512) =>
    pbrMaps(size, (u, v) => {
      const n = pfbm(u, v, 16, 5, 60), clump = pfbm(u, v, 48, 3, 61);
      return { h: n * 0.6 + clump * 0.4, c: [255 * (0.8 + clump * 0.2), 255 * (0.8 + clump * 0.2), 255 * (0.8 + clump * 0.2)], r: 0.95 };
    }, { strength: 2.5 }),
  gravel: (size = 512) =>
    pbrMaps(size, (u, v) => {
      const { d1, d2, id } = pvoronoi(u, v, 72, 70);
      const e = sm(0.0, 0.12, d2 - d1);
      const k = 0.7 + id * 0.5;
      return { h: e * (1 - d1 * 0.6), c: mixc([150 * k, 142 * k, 128 * k], [70, 64, 56], 1 - e), r: 0.75 + (1 - e) * 0.2 };
    }, { strength: 5 }),
  stoneBlock: (tone = [140, 132, 120], size = 256, seed = 20) =>
    pbrMaps(size, (u, v) => {
      const n = pfbm(u, v, 6, 5, seed), pit = sm(0.7, 0.8, pfbm(u, v, 20, 3, seed + 1));
      const moss = sm(0.6, 0.72, pfbm(u, v, 4, 4, seed + 2)) * sm(0.5, 0.0, v);
      const k = 0.75 + n * 0.4 - pit * 0.2;
      return { h: n - pit * 0.3, c: mixc([tone[0] * k, tone[1] * k, tone[2] * k], [74, 96, 44], moss * 0.8), r: 0.85 };
    }, { strength: 3 }),
};

let _barkPBR;
export function barkPBR() {
  if (!_barkPBR) _barkPBR = pbrMaterial(PBR.bark(), { color: '#ffffff' });
  return _barkPBR;
}

/** Environment map from any scene (sky, neon boxes...) for image-based lighting. */
export function envFrom(renderer, envScene, sigma = 0.04) {
  const pm = new THREE.PMREMGenerator(renderer);
  const tex = pm.fromScene(envScene, sigma, 0.1, 1000).texture;
  pm.dispose();
  return tex;
}

// --- people, v2: lathe-shaped garments, proper limbs, fabric sheen -------
let _knit;
export function person({ height = 1.65, coat = '#b8862f', coatLen = 'long', pants = '#2f3542', hair = '#16100c', hairStyle = 'bun', skin = '#d9a988', scarf = null, shoes = '#ece6da', stride = 0.25, umbrella = null, bag = null } = {}) {
  _knit = _knit || PBR.knit();
  const k = height / 1.65;
  const root = new THREE.Group();
  const g = new THREE.Group();
  g.scale.setScalar(k);
  root.add(g);
  const fabric = (c) => new THREE.MeshPhysicalMaterial({ color: c, roughness: 0.88, sheen: 0.6, sheenRoughness: 0.7, sheenColor: new THREE.Color(c).lerp(new THREE.Color('#ffffff'), 0.35), normalMap: _knit.normalMap, normalScale: new THREE.Vector2(0.35, 0.35) });
  const skinM = new THREE.MeshPhysicalMaterial({ color: skin, roughness: 0.5, sheen: 0.25, sheenColor: new THREE.Color('#ffd0b0') });
  const hairM = new THREE.MeshPhysicalMaterial({ color: hair, roughness: 0.42, sheen: 1, sheenColor: new THREE.Color('#6a4a3a'), sheenRoughness: 0.35 });
  const add = (geo, mat, x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1, parent = g) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z); m.rotation.set(rx, ry, rz); m.scale.set(sx, sy, sz);
    m.castShadow = m.receiveShadow = true;
    parent.add(m);
    return m;
  };
  const coatM = fabric(coat), pantsM = fabric(pants);
  // legs: hip pivots so the stride swings them
  for (const [side, sw] of [[-1, stride], [1, -stride]]) {
    const hip = new THREE.Group();
    hip.position.set(side * 0.085, 0.86, 0);
    hip.rotation.x = sw;
    g.add(hip);
    add(new THREE.CylinderGeometry(0.068, 0.052, 0.8, 14), pantsM, 0, -0.4, 0, 0, 0, 0, 1, 1, 1, hip);
    const shoe = add(new THREE.SphereGeometry(0.06, 16, 10), new THREE.MeshPhysicalMaterial({ color: shoes, roughness: 0.55, clearcoat: 0.2 }), 0, -0.82, 0.045, 0, 0, 0, 0.85, 0.6, 2.0, hip);
    shoe.rotation.x = -sw;
  }
  // coat body: lathe profile (r, y), elliptical section
  const prof = coatLen === 'long'
    ? [[0.23, 0.58], [0.205, 0.75], [0.175, 0.95], [0.16, 1.05], [0.178, 1.2], [0.19, 1.3], [0.185, 1.37], [0.12, 1.43], [0.065, 1.46]]
    : [[0.175, 0.86], [0.168, 0.95], [0.165, 1.05], [0.18, 1.2], [0.192, 1.3], [0.186, 1.37], [0.12, 1.43], [0.065, 1.46]];
  const body = add(new THREE.LatheGeometry(prof.map(([r, y]) => new THREE.Vector2(r, y)), 28), coatM, 0, 0, 0, 0, 0, 0, 1, 1, 0.72);
  body.material.side = THREE.DoubleSide;
  // arms: shoulder pivots
  for (const [side, sw] of [[-1, -stride * 0.8], [1, stride * 0.8]]) {
    const sh = new THREE.Group();
    sh.position.set(side * 0.2, 1.36, 0);
    sh.rotation.set(sw, 0, side * 0.1);
    g.add(sh);
    add(new THREE.SphereGeometry(0.062, 14, 12), coatM, 0, 0, 0, 0, 0, 0, 1, 1, 1, sh);
    add(new THREE.CylinderGeometry(0.056, 0.05, 0.3, 14), coatM, 0, -0.15, 0, 0, 0, 0, 1, 1, 1, sh);
    const el = new THREE.Group();
    el.position.set(0, -0.3, 0);
    el.rotation.x = -0.25 - Math.abs(sw) * 0.4;
    sh.add(el);
    add(new THREE.CylinderGeometry(0.05, 0.044, 0.27, 14), coatM, 0, -0.135, 0, 0, 0, 0, 1, 1, 1, el);
    add(new THREE.SphereGeometry(0.042, 12, 10), skinM, 0, -0.3, 0.005, 0, 0, 0, 0.75, 1.15, 0.5, el);
  }
  // neck + head
  add(new THREE.CylinderGeometry(0.046, 0.052, 0.1, 14), skinM, 0, 1.48, 0.005);
  add(new THREE.SphereGeometry(0.1, 28, 24), skinM, 0, 1.6, 0.01, 0, 0, 0, 0.88, 1.1, 0.98);
  add(new THREE.SphereGeometry(0.072, 20, 16), skinM, 0, 1.535, 0.03, 0, 0, 0, 0.9, 0.9, 0.95); // jaw
  for (const s of [-1, 1]) add(new THREE.SphereGeometry(0.018, 8, 8), skinM, s * 0.088, 1.585, 0.0, 0, 0, 0, 0.5, 1, 0.8);
  // hair
  add(new THREE.SphereGeometry(0.107, 28, 20, 0, Math.PI * 2, 0, Math.PI * 0.58), hairM, 0, 1.612, -0.004, -0.3, 0, 0, 0.92, 1.1, 1.0);
  add(new THREE.SphereGeometry(0.1, 20, 16), hairM, 0, 1.585, -0.035, 0, 0, 0, 0.9, 1.06, 0.88);
  if (hairStyle === 'bun') add(new THREE.SphereGeometry(0.056, 16, 14), hairM, 0, 1.69, -0.075);
  if (hairStyle === 'long') add(new THREE.CapsuleGeometry(0.075, 0.2, 6, 14), hairM, 0, 1.47, -0.06, 0, 0, 0, 1.25, 1, 0.6);
  if (scarf) {
    const sm2 = fabric(scarf);
    add(new THREE.TorusGeometry(0.07, 0.036, 12, 24), sm2, 0, 1.44, 0.0, Math.PI / 2, 0, 0, 1, 1, 0.9);
    add(new THREE.BoxGeometry(0.07, 0.24, 0.025), sm2, 0.05, 1.3, 0.13, 0.12, 0, 0.08);
  }
  if (bag) {
    add(new THREE.BoxGeometry(0.06, 0.24, 0.3), new THREE.MeshPhysicalMaterial({ color: bag, roughness: 0.45, clearcoat: 0.3 }), 0.25, 0.98, 0.0);
  }
  if (umbrella) {
    const um = umbrella === 'clear'
      ? new THREE.MeshPhysicalMaterial({ color: '#ffffff', roughness: 0.08, transmission: 0.0, transparent: true, opacity: 0.22, side: THREE.DoubleSide, clearcoat: 1, depthWrite: false })
      : new THREE.MeshPhysicalMaterial({ color: umbrella, roughness: 0.5, sheen: 0.4, side: THREE.DoubleSide, clearcoat: 0.5 });
    const dome = add(new THREE.SphereGeometry(0.56, 40, 12, 0, Math.PI * 2, 0, Math.PI * 0.4), um, 0.14, 2.02, 0.02);
    dome.castShadow = umbrella !== 'clear';
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      add(new THREE.CylinderGeometry(0.004, 0.004, 0.62, 4), new THREE.MeshStandardMaterial({ color: '#888', metalness: 0.8, roughness: 0.3 }), 0.14 + Math.cos(a) * 0.27, 2.08, 0.02 + Math.sin(a) * 0.27, 0, -a, Math.PI / 2 - 0.55);
    }
    add(new THREE.CylinderGeometry(0.008, 0.008, 1.0, 6), new THREE.MeshStandardMaterial({ color: '#222', metalness: 0.6, roughness: 0.3 }), 0.14, 1.55, 0.02);
  }
  return root;
}

// --- grass blades (instanced) -------------------------------------------
export function grass({ area, n = 20000, h = [0.25, 0.6], palette = ['#a89a4a', '#8a8a3a', '#c8b060', '#6a7a32'], heightAt = () => 0, seed = 1 }) {
  const geo = new THREE.PlaneGeometry(0.03, 1, 1, 4);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i) + 0.5;
    p.setXYZ(i, p.getX(i) * (1 - y * 0.9), y, y * y * 0.18);
  }
  geo.computeVertexNormals();
  const mat = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.8 });
  const mesh = new THREE.InstancedMesh(geo, mat, n);
  const r = rng(seed);
  for (let i = 0; i < n; i++) {
    const x = area.x0 + r() * (area.x1 - area.x0), z = area.z0 + r() * (area.z1 - area.z0);
    const s = h[0] + (h[1] - h[0]) * r();
    _q.setFromEuler(_e.set((r() - 0.5) * 0.4, r() * 6.28, (r() - 0.5) * 0.4));
    _m.compose(_p.set(x, heightAt(x, z), z), _q, _s.set(1 + r(), s, 1));
    mesh.setMatrixAt(i, _m);
    mesh.setColorAt(i, _c.set(palette[Math.floor(r() * palette.length)]).offsetHSL(0, 0, (r() - 0.5) * 0.12));
  }
  mesh.receiveShadow = true;
  mesh.castShadow = false;
  mesh.userData.noAO = true;
  mesh.frustumCulled = false;
  return mesh;
}

// --- tree silhouette cards for distant forests ------------------------------
export function treeCardTex(kind = 'broad', seed = 1) {
  const R = rng(seed);
  return canvasTex(256, 256, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    g.fillStyle = '#5a4636';
    g.fillRect(w * 0.48, h * 0.62, w * 0.04, h * 0.38);
    for (let i = 0; i < 900; i++) {
      let x, y, r;
      if (kind === 'conifer') {
        y = h * (0.05 + R() * 0.75);
        const half = (y / h) * w * 0.34;
        x = w / 2 + (R() - 0.5) * 2 * half;
        r = 2 + R() * 4;
      } else {
        const a = R() * 6.28, d = Math.sqrt(R());
        x = w / 2 + Math.cos(a) * d * w * 0.42;
        y = h * 0.4 + Math.sin(a) * d * h * 0.32;
        r = 3 + R() * 6;
      }
      const l = 150 + R() * 105;
      g.fillStyle = `rgb(${l},${l},${l})`;
      g.beginPath(); g.arc(x, y, r, 0, 6.28); g.fill();
    }
  }, { srgb: true });
}
export function forestCards(items, { tex, seed = 3 }) {
  const a = new THREE.PlaneGeometry(1, 1), b = new THREE.PlaneGeometry(1, 1);
  b.rotateY(Math.PI / 2);
  const geo = new THREE.BufferGeometry().copy(a);
  // merge two crossed planes
  const pos = [...a.attributes.position.array, ...b.attributes.position.array];
  const uv = [...a.attributes.uv.array, ...b.attributes.uv.array];
  const nrm = [...a.attributes.normal.array, ...b.attributes.normal.array];
  const idx = [...a.index.array, ...Array.from(b.index.array).map((i) => i + 4)];
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  geo.setIndex(idx);
  geo.translate(0, 0.5, 0);
  const mat = new THREE.MeshStandardMaterial({ map: tex, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.9 });
  const mesh = new THREE.InstancedMesh(geo, mat, items.length);
  items.forEach((it, i) => {
    _q.setFromEuler(_e.set(0, it.rot ?? 0, 0));
    _m.compose(it.pos, _q, it.scale);
    mesh.setMatrixAt(i, _m);
    mesh.setColorAt(i, _c.set(it.color));
  });
  mesh.customDepthMaterial = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: tex, alphaTest: 0.5 });
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.userData.noAO = true;
  mesh.frustumCulled = false;
  return mesh;
}

// --- rocks ------------------------------------------------------------------
export function rockGeo(seed = 1, detail = 4) {
  const geo = new THREE.IcosahedronGeometry(1, detail);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    _p.fromBufferAttribute(p, i);
    const n = fbm(_p.x * 1.6 + seed, _p.y * 1.6 + _p.z * 1.3, 5, seed);
    _p.multiplyScalar(0.7 + n * 0.6);
    if (_p.y < -0.2) _p.y = -0.2 + (_p.y + 0.2) * 0.2;
    p.setXYZ(i, _p.x, _p.y, _p.z);
  }
  geo.computeVertexNormals();
  return geo;
}
