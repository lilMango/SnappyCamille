import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { player } from '../store';

/**
 * Cute, expressive cel faces for both characters.
 *
 * Mounted inside a character's body group, centered on the head sphere
 * (`center`, the sphere's radius 0.3 and its [0.95, 1, 0.97] scale). Every part
 * is a flat shape laid onto the head ellipsoid a few mm out, facing along the
 * surface normal, unlit (meshBasicMaterial) and tagged `userData.noOutline` so
 * `addOutlines` leaves it alone.
 *
 * Expressions blend by per-part weights (0..1 used as scale), so switching is a
 * quick ~0.12 s morph instead of a pop, and nothing re-renders in React.
 * The current expression is written to `window.__player.expression` (her) or
 * `window.__companion.expression` (him), and `.blinks` counts blinks, for tests.
 * Dev: `window.__faceForce = 'surprised'` pins both faces to one expression.
 */

// Head shape (matches the skin sphere in Character.jsx / BoyCharacter.jsx).
const R = 0.3;
const SCALE = [0.95, 1, 0.97];
const LIFT = 0.004; // how far parts float off the skin (no z-fighting)

/** Eye looks. The avatar menu (separate issue) can offer these as a picker. */
export const FACE_STYLES = {
  sweet: { eyeW: 0.052, eyeH: 0.07, highlights: 1, lashes: false, lid: 0 },
  sparkly: { eyeW: 0.058, eyeH: 0.078, highlights: 2, lashes: true, lid: 0 },
  sleepy: { eyeW: 0.056, eyeH: 0.05, highlights: 1, lashes: false, lid: 0.35 },
};

const DEFAULT_PALETTE = { eye: '#2b1d16', mouth: '#7a3a2e', inner: '#d9786b', blush: '#ff8fa3' };

// Where things sit, as offsets from the head center (m). Per character so they
// clear each fringe: her bangs come down lower than his.
const LAYOUT = {
  her: { eyeY: -0.085, eyeX: 0.098, mouthY: -0.19, blushY: -0.15, blushX: 0.16 },
  him: { eyeY: -0.065, eyeX: 0.1, mouthY: -0.175, blushY: -0.135, blushX: 0.16 },
};

/** Target part weights for each expression. */
const EXPRESSIONS = {
  idle: { eyes: 1, happyEyes: 0, wide: 0, smile: 0.8, neutral: 0, o: 0, blush: 0 },
  walk: { eyes: 1, happyEyes: 0, wide: 0, smile: 0.6, neutral: 0.4, o: 0, blush: 0 },
  close: { eyes: 1, happyEyes: 0, wide: 0, smile: 1, neutral: 0, o: 0, blush: 1 },
  surprised: { eyes: 1, happyEyes: 0, wide: 1, smile: 0, neutral: 0, o: 1, blush: 0.3 },
  swim: { eyes: 0, happyEyes: 1, wide: 0, smile: 1, neutral: 0, o: 0, blush: 0.6 },
};
const BLEND_TIME = 0.12;
const NEAR = 2.5; // m between the two heads that counts as "close"
const BLINK = 0.12;

// Both faces register their world head position here, for the "close" test.
const heads = { her: null, him: null };

// Shared geometry (both faces, all parts).
const GEO = {
  disc: new THREE.CircleGeometry(0.5, 24), // scaled per use
  arc: new THREE.TorusGeometry(0.5, 0.09, 6, 20, Math.PI), // upper half ring
  bar: new THREE.CapsuleGeometry(0.5, 1, 4, 8), // rounded line, scaled flat
};
const matCache = new Map();
function mat(color, opacity = 1) {
  const key = `${color}/${opacity}`;
  if (!matCache.has(key)) {
    matCache.set(
      key,
      new THREE.MeshBasicMaterial({
        color,
        transparent: opacity < 1,
        opacity,
        toneMapped: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      })
    );
  }
  return matCache.get(key);
}

const _n = new THREE.Vector3();
const _z = new THREE.Vector3(0, 0, 1);
/** Position + orientation of a point on the head ellipsoid at face offset (x, y). */
function onHead(x, y, lift = LIFT) {
  const [a, b, c] = SCALE.map((s) => s * R);
  const k = Math.max(0, 1 - (x / a) ** 2 - (y / b) ** 2);
  const z = c * Math.sqrt(k);
  _n.set(x / (a * a), y / (b * b), z / (c * c)).normalize();
  const pos = new THREE.Vector3(x, y, z).addScaledVector(_n, lift);
  const quat = new THREE.Quaternion().setFromUnitVectors(_z, _n);
  return { pos, quat };
}

function Part({ at, children, partRef }) {
  return (
    <group position={at.pos} quaternion={at.quat}>
      <group ref={partRef}>{children}</group>
    </group>
  );
}

/**
 * @param who      'her' | 'him' — picks the layout and the state source
 * @param center   head sphere center in the parent's local space, e.g. [0, 1.66, 0]
 * @param motion   (him) Companion's mutable { speed, swim }
 * @param style    key of FACE_STYLES
 * @param palette  { eye, mouth, inner, blush }
 */
export default function Face({ who, center, motion, style = 'sweet', palette }) {
  const st = FACE_STYLES[style] ?? FACE_STYLES.sweet;
  const pal = { ...DEFAULT_PALETTE, ...palette };
  const L = LAYOUT[who] ?? LAYOUT.her;
  const root = useRef();
  const eyes = [useRef(), useRef()];
  const happy = [useRef(), useRef()];
  const smile = useRef();
  const neutral = useRef();
  const oMouth = useRef();
  const blush = [useRef(), useRef()];
  const w = useRef({ ...EXPRESSIONS.idle });
  const blink = useRef({ next: 1 + Math.random() * 3, t: -1, double: false });
  const worldPos = useMemo(() => new THREE.Vector3(), []);

  const at = useMemo(
    () => ({
      eye: [-1, 1].map((s) => onHead(s * L.eyeX, L.eyeY)),
      mouth: onHead(0, L.mouthY),
      blush: [-1, 1].map((s) => onHead(s * L.blushX, L.blushY, LIFT * 0.6)),
    }),
    [L]
  );

  useEffect(() => {
    heads[who] = worldPos;
    return () => {
      if (heads[who] === worldPos) heads[who] = null;
    };
  }, [who, worldPos]);

  useFrame((_, dtRaw) => {
    const dt = Math.min(dtRaw, 0.1);
    if (!root.current) return;
    root.current.getWorldPosition(worldPos);

    // --- signals ---------------------------------------------------------
    const comp = typeof window !== 'undefined' ? window.__companion : undefined;
    const s =
      who === 'her'
        ? { grounded: player.grounded, speed: player.speed ?? 0, swim: player.swim ?? 0 }
        : {
            grounded: comp?.grounded ?? true,
            speed: Math.min(1, motion?.speed ?? 0),
            swim: motion?.swim ?? 0,
          };
    const other = heads[who === 'her' ? 'him' : 'her'];
    const near = !!other && other.distanceTo(worldPos) < NEAR;

    let name;
    if (s.swim > 0.5) name = 'swim';
    else if (!s.grounded) name = 'surprised';
    else if (near && s.speed < 0.15) name = 'close';
    else if (s.speed > 0.1) name = 'walk';
    else name = 'idle';
    if (typeof window !== 'undefined' && window.__faceForce) name = window.__faceForce;
    if (who === 'her') player.expression = name;
    else if (comp) comp.expression = name;

    // --- blend weights toward the target ------------------------------------
    const target = EXPRESSIONS[name] ?? EXPRESSIONS.idle;
    const k = 1 - Math.exp(-dt / (BLEND_TIME / 3));
    for (const key in target) w.current[key] += (target[key] - w.current[key]) * k;
    const W = w.current;

    // --- blinking (only while the eyes are open ovals) ----------------------
    const b = blink.current;
    let open = 1;
    if (name === 'surprised' || name === 'swim') {
      b.t = -1;
    } else {
      b.next -= dt;
      if (b.t < 0 && b.next <= 0) {
        b.t = 0;
        b.double = Math.random() < 0.2;
        const o = who === 'her' ? player : comp;
        if (o) o.blinks = (o.blinks ?? 0) + 1; // for tests
      }
      if (b.t >= 0) {
        b.t += dt;
        const dur = b.double ? BLINK * 2.6 : BLINK;
        const p = b.t / BLINK;
        // 1 -> 0.08 -> 1 over one blink; a double blink runs the curve twice
        open = 1 - 0.92 * Math.sin(Math.PI * (p % 1));
        if (b.t >= dur) {
          b.t = -1;
          b.next = 2 + Math.random() * 3;
          open = 1;
        }
      }
    }

    // --- apply ---------------------------------------------------------------
    const eyeScale = 1 + 0.22 * W.wide;
    for (const e of eyes) {
      if (!e.current) continue;
      const vis = W.eyes;
      e.current.scale.set(eyeScale * vis, eyeScale * vis * Math.max(open, 0.08), 1);
      e.current.visible = vis > 0.02;
    }
    for (const h of happy) {
      if (!h.current) continue;
      h.current.scale.setScalar(Math.max(W.happyEyes, 0.0001));
      h.current.visible = W.happyEyes > 0.02;
    }
    const set = (ref, v, sx = 1, sy = 1) => {
      if (!ref.current) return;
      ref.current.scale.set(sx * Math.max(v, 0.0001), sy * Math.max(v, 0.0001), 1);
      ref.current.visible = v > 0.02;
    };
    set(smile, W.smile);
    set(neutral, W.neutral);
    set(oMouth, W.o);
    for (const r of blush) set(r, W.blush);
  });

  const eyeMat = mat(pal.eye);
  const white = mat('#ffffff');
  return (
    <group ref={root} position={center} userData={{ noOutline: true }}>
      {at.eye.map((p, i) => {
        const side = i === 0 ? -1 : 1;
        return (
          <group key={i}>
            {/* open eye: oval + highlights (+ lashes, sleepy lid) */}
            <Part at={p} partRef={eyes[i]}>
              <mesh geometry={GEO.disc} material={eyeMat} scale={[st.eyeW, st.eyeH, 1]} userData={{ noOutline: true }} />
              <mesh
                geometry={GEO.disc}
                material={white}
                position={[-0.013, st.eyeH * 0.2, 0.0006]}
                scale={[0.02, 0.02, 1]}
                userData={{ noOutline: true }}
              />
              {st.highlights > 1 && (
                <mesh
                  geometry={GEO.disc}
                  material={white}
                  position={[0.012, -st.eyeH * 0.22, 0.0006]}
                  scale={[0.009, 0.009, 1]}
                  userData={{ noOutline: true }}
                />
              )}
              {st.lashes && (
                <mesh
                  geometry={GEO.bar}
                  material={eyeMat}
                  position={[side * st.eyeW * 0.5, st.eyeH * 0.42, 0.0003]}
                  rotation={[0, 0, side * -0.9]}
                  scale={[0.008, 0.016, 0.001]}
                  userData={{ noOutline: true }}
                />
              )}
              {st.lid > 0 && (
                <mesh
                  geometry={GEO.bar}
                  material={eyeMat}
                  position={[0, st.eyeH * (0.5 - st.lid), 0.0008]}
                  rotation={[0, 0, Math.PI / 2]}
                  scale={[0.008, st.eyeW * 0.95, 0.001]}
                  userData={{ noOutline: true }}
                />
              )}
            </Part>
            {/* happy closed eye "^" */}
            <Part at={p} partRef={happy[i]}>
              <mesh
                geometry={GEO.arc}
                material={eyeMat}
                scale={[0.052, 0.045, 0.001]}
                userData={{ noOutline: true }}
              />
            </Part>
          </group>
        );
      })}

      {/* mouths: soft smile (lower arc), neutral line, surprised "o" */}
      <Part at={at.mouth} partRef={smile}>
        <mesh
          geometry={GEO.arc}
          material={mat(pal.mouth)}
          rotation={[0, 0, Math.PI]}
          scale={[0.032, 0.026, 0.001]}
          userData={{ noOutline: true }}
        />
      </Part>
      <Part at={at.mouth} partRef={neutral}>
        <mesh
          geometry={GEO.bar}
          material={mat(pal.mouth)}
          rotation={[0, 0, Math.PI / 2]}
          scale={[0.0055, 0.022, 0.001]}
          userData={{ noOutline: true }}
        />
      </Part>
      <Part at={at.mouth} partRef={oMouth}>
        <mesh geometry={GEO.disc} material={mat(pal.mouth)} scale={[0.03, 0.036, 1]} userData={{ noOutline: true }} />
        <mesh
          geometry={GEO.disc}
          material={mat(pal.inner)}
          position={[0, -0.005, 0.0005]}
          scale={[0.02, 0.018, 1]}
          userData={{ noOutline: true }}
        />
      </Part>

      {/* blush */}
      {at.blush.map((p, i) => (
        <Part key={i} at={p} partRef={blush[i]}>
          <mesh geometry={GEO.disc} material={mat(pal.blush, 0.55)} scale={[0.06, 0.03, 1]} userData={{ noOutline: true }} />
        </Part>
      ))}
    </group>
  );
}
