import { forwardRef, useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { RoundedBox } from '@react-three/drei';
import * as THREE from 'three';
import { toonGradient, addOutlines } from '../utils/toon';
import Face from './Face';

// Palette: warm tan skin, short black hair, plain teal tee, khaki shorts,
// white low-top sneakers.
const SKIN = '#e2b48c';
const HAIR = '#1f1a17';
const SHIRT = '#2a9d8f';
const SHORTS = '#c8b48a';
const SHORTS_DK = '#ae9a72';
const SHOE = '#f4f1ea';
const SHOE_SOLE = '#d9d4c8';
const SOCK = '#ffffff';

const grad = toonGradient;

/**
 * The companion: a cel-shaded, anime-proportioned young man built the same way
 * as Character.jsx (smooth overlapping capsules + a lathed torso, toon
 * materials, inverted-hull outlines) so the two read as a pair.
 *
 * Unlike Character (which reads the global `player`), the pose is driven by a
 * mutable `motion` object owned by Companion.jsx — the same pattern Raptor.jsx
 * uses: { speed (0..~1.4, 1 = her walk speed), swim (0..1) }.
 * Local +Y up, faces +Z.
 */
const BoyCharacter = forwardRef(function BoyCharacter({ motion }, ref) {
  const root = useRef();
  const legL = useRef();
  const legR = useRef();
  const armL = useRef();
  const armR = useRef();
  const body = useRef();
  const pivot = useRef();
  const stroke = useRef(0);
  const t = useRef(0);

  // Lathed shirt torso: straighter, broader silhouette than hers.
  const torsoPts = useMemo(
    () =>
      [
        [0.02, 0.0],
        [0.165, 0.0],
        [0.17, 0.06],
        [0.172, 0.16],
        [0.18, 0.26], // chest
        [0.175, 0.33],
        [0.13, 0.4],
        [0.075, 0.44], // neck base
        [0.02, 0.45],
      ].map(([r, y]) => new THREE.Vector2(r, y)),
    []
  );

  useEffect(() => addOutlines(root.current, 0.026), []);

  useFrame((_, dt) => {
    const speed = motion?.speed ?? 0;
    const sw = motion?.swim ?? 0;
    const sp = Math.min(speed, 1);
    // Stride frequency scales a little with speed so feet don't skate when
    // he jogs to catch up.
    t.current += dt * (8.5 + 3 * Math.max(0, speed - 0.5));
    stroke.current += dt * (2.5 + 3.5 * sp);
    const amp = 0.5 * sp * (1 - sw);
    const s = Math.sin(t.current) * amp;
    const k = Math.sin(stroke.current);
    const reach = 0.4 + 0.6 * sp;
    if (legL.current) legL.current.rotation.x = s + Math.sin(t.current * 1.4) * 0.3 * sw * reach;
    if (legR.current) legR.current.rotation.x = -s - Math.sin(t.current * 1.4) * 0.3 * sw * reach;
    if (armL.current) armL.current.rotation.x = -s * 0.8 * (1 - sw) + (-2.6 + k * 0.9 * reach) * sw;
    if (armR.current) armR.current.rotation.x = s * 0.8 * (1 - sw) + (-2.6 - k * 0.9 * reach) * sw;
    if (pivot.current) {
      pivot.current.rotation.x = sw * 1.15;
      pivot.current.position.y = 0.92 - sw * 0.55 + Math.sin(stroke.current * 0.8) * 0.03 * sw;
    }
    if (body.current)
      body.current.position.y = -0.92 + Math.abs(Math.cos(t.current)) * 0.045 * sp * (1 - sw);
  });

  return (
    <group ref={ref} dispose={null}>
      <group ref={root}>
        <group ref={pivot} position={[0, 0.92, 0]}>
          <group ref={body} position={[0, -0.92, 0]}>
            {/* ==== Legs: pivot at hip y=0.82 ==== */}
            {[
              { r: legL, x: -0.11 },
              { r: legR, x: 0.11 },
            ].map(({ r, x }) => (
              <group key={x} ref={r} position={[x, 0.82, 0]}>
                {/* khaki shorts leg (to just above the knee) */}
                <mesh castShadow position={[0, -0.14, 0]}>
                  <capsuleGeometry args={[0.1, 0.18, 8, 16]} />
                  <meshToonMaterial color={SHORTS} gradientMap={grad()} />
                </mesh>
                {/* hem cuff */}
                <mesh position={[0, -0.27, 0]}>
                  <capsuleGeometry args={[0.102, 0.02, 6, 16]} />
                  <meshToonMaterial color={SHORTS_DK} gradientMap={grad()} />
                </mesh>
                {/* bare calf */}
                <mesh castShadow position={[0, -0.46, 0]}>
                  <capsuleGeometry args={[0.07, 0.3, 8, 16]} />
                  <meshToonMaterial color={SKIN} gradientMap={grad()} />
                </mesh>
                {/* sock */}
                <mesh position={[0, -0.63, 0]}>
                  <capsuleGeometry args={[0.068, 0.03, 6, 16]} />
                  <meshToonMaterial color={SOCK} gradientMap={grad()} />
                </mesh>
                {/* white low-top sneaker */}
                <RoundedBox
                  args={[0.16, 0.11, 0.32]}
                  radius={0.045}
                  smoothness={4}
                  castShadow
                  position={[0, -0.69, 0.05]}
                >
                  <meshToonMaterial color={SHOE} gradientMap={grad()} />
                </RoundedBox>
                <RoundedBox
                  args={[0.17, 0.05, 0.35]}
                  radius={0.025}
                  smoothness={4}
                  position={[0, -0.75, 0.05]}
                >
                  <meshToonMaterial color={SHOE_SOLE} gradientMap={grad()} />
                </RoundedBox>
              </group>
            ))}

            {/* ==== Hips: shorts waistband ==== */}
            <mesh castShadow position={[0, 0.92, 0]}>
              <capsuleGeometry args={[0.17, 0.1, 8, 16]} />
              <meshToonMaterial color={SHORTS} gradientMap={grad()} />
            </mesh>

            {/* ==== Torso: lathed plain teal shirt, worn untucked ==== */}
            <mesh castShadow position={[0, 0.98, 0]}>
              <latheGeometry args={[torsoPts, 24]} />
              <meshToonMaterial color={SHIRT} gradientMap={grad()} side={THREE.DoubleSide} />
            </mesh>

            {/* ==== Arms: short sleeves over bare forearms ==== */}
            {[
              { r: armL, x: -0.22 },
              { r: armR, x: 0.22 },
            ].map(({ r, x }) => (
              <group key={x} ref={r} position={[x, 1.33, 0]}>
                {/* sleeve */}
                <mesh castShadow position={[0, -0.08, 0]}>
                  <capsuleGeometry args={[0.075, 0.12, 8, 16]} />
                  <meshToonMaterial color={SHIRT} gradientMap={grad()} />
                </mesh>
                <mesh castShadow position={[0, -0.3, 0]} rotation={[0, 0, x < 0 ? 0.06 : -0.06]}>
                  <capsuleGeometry args={[0.05, 0.3, 8, 16]} />
                  <meshToonMaterial color={SKIN} gradientMap={grad()} />
                </mesh>
                {/* hand */}
                <mesh position={[x < 0 ? -0.025 : 0.025, -0.5, 0]}>
                  <sphereGeometry args={[0.058, 12, 12]} />
                  <meshToonMaterial color={SKIN} gradientMap={grad()} />
                </mesh>
              </group>
            ))}

            {/* ==== Neck + big anime head ==== */}
            <mesh position={[0, 1.45, 0]}>
              <capsuleGeometry args={[0.058, 0.06, 6, 16]} />
              <meshToonMaterial color={SKIN} gradientMap={grad()} />
            </mesh>
            <mesh castShadow position={[0, 1.68, 0]} scale={[0.95, 1, 0.97]}>
              <sphereGeometry args={[0.3, 28, 28]} />
              <meshToonMaterial color={SKIN} gradientMap={grad()} />
            </mesh>
            <Face who="him" center={[0, 1.68, 0]} motion={motion} />

            {/* ==== Hair: short, tousled ==== */}
            {/* main cap: its smooth front edge is the fringe across the forehead */}
            <mesh castShadow position={[0, 1.73, -0.02]} scale={[1.04, 1.02, 1.05]}>
              <sphereGeometry args={[0.3, 28, 28, 0, Math.PI * 2, 0, Math.PI * 0.56]} />
              <meshToonMaterial color={HAIR} gradientMap={grad()} />
            </mesh>
            {/* back of the head, cropped high */}
            <mesh position={[0, 1.64, -0.11]} scale={[0.95, 0.85, 0.75]}>
              <sphereGeometry args={[0.29, 20, 20]} />
              <meshToonMaterial color={HAIR} gradientMap={grad()} />
            </mesh>
            {/* short sideburns */}
            {[-1, 1].map((s) => (
              <mesh key={s} position={[s * 0.275, 1.66, 0.05]} scale={[0.45, 1, 0.7]}>
                <capsuleGeometry args={[0.05, 0.06, 6, 12]} />
                <meshToonMaterial color={HAIR} gradientMap={grad()} />
              </mesh>
            ))}
          </group>
        </group>
      </group>
    </group>
  );
});

export default BoyCharacter;
