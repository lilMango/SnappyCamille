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
  return mesh;
}

// ---------- tree trunks ----------
const barkTex = () => noiseTex(64, 256, { scale: 3, lo: 70, hi: 150, tint: [150, 125, 105], seed: 3, repeat: [1, 1] });
let _bark;
export function bark() {
  if (!_bark) _bark = new THREE.MeshStandardMaterial({ map: barkTex(), color: '#a08c7c', roughness: 0.95 });
  return _bark;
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
