import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import BoyCharacter from './BoyCharacter';
import { player } from '../store';
import { tangentFrame, surfaceQuaternion, angularDistance, moveAlong } from '../utils/sphere';
import { terrainHeight, oceanPolar, SHORE } from '../utils/terrain';
import {
  PLANET_RADIUS,
  WALK_SPEED,
  SWIM_SPEED,
  ORIENT_DECAY,
  JUMP_SPEED,
  GRAVITY,
} from '../constants/worldConfig';

/**
 * A companion who follows her around the island.
 *
 * Breadcrumb following: every CRUMB meters she moves, her position is pushed
 * onto a trail, and he walks that trail (great-circle steps from crumb to
 * crumb, the same rotate-about-`pos × target` move as useSphereWalker and
 * RaptorPack). Because the trail is exactly where she walked, he goes around
 * the pali and stays out of the deep water without needing his own collision.
 *
 * Speed is her current speed plus a proportional term on the remaining trail
 * length: he stops GAP meters behind her and jogs (up to CATCH_UP × her walk
 * speed) when he falls behind. When she's within GAP in a straight line (she turned back
 * toward him), the trail is cleared so he doesn't walk past her along it.
 *
 * He's drawn SIDE meters off to her right so the trailing camera sees both of
 * them instead of him blocking her; that offset folds in when it would put
 * his feet up a cliff face. He hops a beat after she jumps, swims when he's in
 * the lagoon, and turns to face her when idle.
 */

const R = PLANET_RADIUS;
const GAP = 1.7; // meters (along her trail) he stays behind her
const SIDE = 1.0; // meters he is drawn off to her right
const CRUMB = 0.3; // meters between trail points
const MAX_CRUMBS = 600;
const GAIN = 5; // (m/s) of speed per meter of excess lag
const CATCH_UP = 1.35; // top speed as a multiple of her walk speed
const TELEPORT = 30; // meters: if he's ever this far off, respawn behind her
const HOP_DELAY = 0.18; // seconds after her jump that he hops

// scratch
const _axis = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _e = new THREE.Vector3();
const _n = new THREE.Vector3();
const _f = new THREE.Vector3();
const _back = new THREE.Vector3();
const _right = new THREE.Vector3();
const _sideTarget = new THREE.Vector3();
const _shownTry = new THREE.Vector3();
const _targetQuat = new THREE.Quaternion();

const dist = (a, b) => angularDistance(a, b) * R;

/** Heading (walker convention) of tangent vector `f` at point `p`. */
function headingOf(p, f) {
  tangentFrame(p, _e, _n);
  return Math.atan2(-f.dot(_e), f.dot(_n));
}

/** Tangent direction at `from` pointing along the great circle toward `to` -> out. */
function towards(from, to, out) {
  out.copy(to).addScaledVector(from, -to.dot(from));
  return out.lengthSq() > 1e-12 ? out.normalize() : null;
}

export default function Companion() {
  const groupRef = useRef();
  const motion = useMemo(() => ({ speed: 0, swim: 0 }), []);
  const s = useMemo(
    () => ({
      init: false,
      oriented: false,
      pos: new THREE.Vector3(), // where he is on her trail (unit vector)
      shown: new THREE.Vector3(), // pos + the sideways offset (what's drawn)
      crumbs: [],
      speed: 0, // m/s along the trail
      heading: 0,
      side: new THREE.Vector3(), // smoothed world-space sideways offset (m)
      sideScale: 1,
      height: 0,
      vertV: 0,
      grounded: true,
      hopTimer: -1,
      herGrounded: true,
    }),
    []
  );

  // Dev aid, like window.__player.
  if (typeof window !== 'undefined') window.__companion = s;

  const respawnBehindHer = () => {
    _back.copy(player.forward).negate();
    s.pos.copy(moveAlong(player.posDir, _back, GAP / R));
    s.shown.copy(s.pos);
    s.crumbs.length = 0;
    s.speed = 0;
    s.heading = player.heading;
    s.side.set(0, 0, 0);
  };

  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 1 / 30);
    if (!s.init) {
      respawnBehindHer();
      s.init = true;
    }

    // 1. Drop a breadcrumb whenever she has moved CRUMB meters.
    const last = s.crumbs.length ? s.crumbs[s.crumbs.length - 1] : s.pos;
    if (dist(player.posDir, last) > CRUMB) {
      s.crumbs.push(player.posDir.clone());
      if (s.crumbs.length > MAX_CRUMBS) s.crumbs.shift();
    }

    // 2. How far behind is he?
    const straight = dist(s.pos, player.posDir);
    if (straight > TELEPORT) respawnBehindHer();
    while (s.crumbs.length && dist(s.pos, s.crumbs[0]) < 0.15) s.crumbs.shift();

    let lag = 0;
    if (straight < GAP) {
      s.crumbs.length = 0; // she came back toward him: start a fresh trail
    } else if (s.crumbs.length) {
      lag = dist(s.pos, s.crumbs[0]);
      for (let i = 1; i < s.crumbs.length; i++) lag += dist(s.crumbs[i - 1], s.crumbs[i]);
      lag += dist(s.crumbs[s.crumbs.length - 1], player.posDir);
    } else {
      lag = straight;
    }

    // 3. Water: same wade -> swim ramp as the walker, measured where he's drawn.
    const inWater = THREE.MathUtils.clamp((SHORE - oceanPolar(s.shown).d) / 0.07, 0, 1);
    const swimTarget = inWater * inWater * (3 - 2 * inWater);
    motion.swim += (swimTarget - motion.swim) * Math.min(1, dt * 8);
    const swimMul = 1 + (SWIM_SPEED / WALK_SPEED - 1) * motion.swim;

    // Feed-forward her current speed (so he holds ~GAP behind instead of
    // GAP + speed/GAIN), faded in over the first half-meter of lag so he
    // doesn't march up when she's pressing into a wall and not moving.
    const herSpeed = player.speed * (WALK_SPEED + (SWIM_SPEED - WALK_SPEED) * player.swim);
    const excess = lag - GAP;
    const desired =
      excess > 0
        ? THREE.MathUtils.clamp(
            herSpeed * Math.min(1, excess / 0.5) + excess * GAIN * swimMul,
            0,
            WALK_SPEED * CATCH_UP * swimMul
          )
        : 0;
    s.speed += (desired - s.speed) * Math.min(1, dt * 8);
    if (desired === 0 && s.speed < 0.05) s.speed = 0;

    // 4. Walk toward the next crumb (or straight at her if there's no trail).
    const target = s.crumbs.length ? s.crumbs[0] : player.posDir;
    const moving = s.speed > 0.05 && lag > GAP;
    if (moving) {
      const ang = angularDistance(s.pos, target);
      const step = Math.min((s.speed * dt) / R, ang);
      _axis.crossVectors(s.pos, target);
      if (_axis.lengthSq() > 1e-12 && step > 0) {
        _axis.normalize();
        _q.setFromAxisAngle(_axis, step);
        s.pos.applyQuaternion(_q).normalize();
        if (towards(s.pos, target, _f)) s.heading = headingOf(s.pos, _f);
      }
    }
    motion.speed = s.speed / WALK_SPEED;

    // 5. Sideways offset to her right, folded in near cliffs. (up × forward is
    // the character's LEFT, since she faces local +Z.)
    _right.crossVectors(player.forward, player.up).normalize();
    _sideTarget.copy(_right).multiplyScalar(SIDE);
    s.side.lerp(_sideTarget, 1 - Math.exp(-3 * dt));
    _shownTry.copy(s.side).addScaledVector(s.pos, -s.side.dot(s.pos)); // keep tangent
    _shownTry.multiplyScalar(1 / R).add(s.pos).normalize();
    const climb = terrainHeight(_shownTry) - terrainHeight(s.pos);
    const sideGoal = climb > 0.5 ? 0 : 1;
    s.sideScale += (sideGoal - s.sideScale) * Math.min(1, dt * 4);
    s.shown.copy(s.pos).lerp(_shownTry, s.sideScale).normalize();

    // 6. Idle: turn to face her.
    if (!moving && dist(s.shown, player.posDir) > 0.4 && towards(s.shown, player.posDir, _f)) {
      s.heading = headingOf(s.shown, _f);
    }

    // 7. Hop a beat after she does.
    if (s.herGrounded && !player.grounded && player.vertV > 0) s.hopTimer = HOP_DELAY;
    s.herGrounded = player.grounded;
    if (s.hopTimer >= 0) {
      s.hopTimer -= dt;
      if (s.hopTimer < 0 && s.grounded && motion.swim < 0.5) {
        s.vertV = JUMP_SPEED * 0.9;
        s.grounded = false;
      }
    }
    if (!s.grounded) {
      s.height += s.vertV * dt;
      s.vertV -= GRAVITY * dt;
      if (s.height <= 0) {
        s.height = 0;
        s.vertV = 0;
        s.grounded = true;
      }
    }

    // 8. Place + orient the mesh on the surface.
    const group = groupRef.current;
    if (group) {
      const r = R + terrainHeight(s.shown) + s.height;
      group.position.copy(s.shown).multiplyScalar(r);
      surfaceQuaternion(s.shown, s.heading, _targetQuat);
      if (!s.oriented) {
        group.quaternion.copy(_targetQuat); // no spin-in on the first frame
        s.oriented = true;
      } else {
        group.quaternion.slerp(_targetQuat, 1 - Math.exp(-ORIENT_DECAY * dt));
      }
    }
  });

  return <BoyCharacter ref={groupRef} motion={motion} />;
}
