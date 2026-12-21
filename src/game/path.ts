// The drain's centre line: an endless, smooth curve that winds left and right
// and rises and dips as it runs forward (toward -z). Everything in the game is
// placed in drain coordinates: `s` is the distance along the drain and `theta`
// the angle around its wall, 0 at the bottom and rising toward the right.
import * as THREE from 'three';

/** The radius of the drain's wall. */
export const RADIUS = 3;
/** The marble's radius, and the radius of the circle its centre rolls along. */
export const BALL = 0.45;
export const ROLL = RADIUS - BALL;

export interface Frame {
  /** The centre of the drain at this distance. */
  p: THREE.Vector3;
  /** Forward along the drain. */
  t: THREE.Vector3;
  /** To the right of forward, level with the ground. */
  side: THREE.Vector3;
  /** Up, square to forward and side. */
  up: THREE.Vector3;
}

export function makeFrame(): Frame {
  return { p: new THREE.Vector3(), t: new THREE.Vector3(), side: new THREE.Vector3(), up: new THREE.Vector3() };
}

// The bends tighten slowly the further the run goes.
const bendAt = (s: number): number => 1 + Math.min(0.8, s / 6000);

const X = (s: number): number => bendAt(s) * (22 * Math.sin(s * 0.011) + 9 * Math.sin(s * 0.027 + 1.3));
const Y = (s: number): number => 12 * Math.sin(s * 0.008 + 0.5) + 5 * Math.sin(s * 0.021 + 2);

const WORLD_UP = new THREE.Vector3(0, 1, 0);

export function pointAt(s: number, out: THREE.Vector3): THREE.Vector3 {
  return out.set(X(s), Y(s), -s);
}

/** Fill `f` with the drain's centre and directions at distance `s`. */
export function frameAt(s: number, f: Frame): Frame {
  pointAt(s, f.p);
  const e = 0.25;
  f.t.set(X(s + e) - X(s - e), Y(s + e) - Y(s - e), -2 * e).normalize();
  f.side.crossVectors(f.t, WORLD_UP).normalize();
  f.up.crossVectors(f.side, f.t).normalize();
  return f;
}

/** The direction from the centre to the wall at angle theta: 0 is the bottom, positive is to the right. */
export function outward(f: Frame, theta: number, out: THREE.Vector3): THREE.Vector3 {
  return out.copy(f.side).multiplyScalar(Math.sin(theta)).addScaledVector(f.up, -Math.cos(theta));
}

/** A point at angle theta, `r` from the centre. */
export function placeAt(f: Frame, theta: number, r: number, out: THREE.Vector3): THREE.Vector3 {
  outward(f, theta, out).multiplyScalar(r);
  return out.add(f.p);
}

/** The basis that puts a shape drawn in the xy plane square across the drain at frame f, x to the right and y up. */
export function basisAt(f: Frame, out: THREE.Matrix4): THREE.Matrix4 {
  const bx = f.side.x, by = f.side.y, bz = f.side.z;
  const ux = f.up.x, uy = f.up.y, uz = f.up.z;
  const kx = -f.t.x, ky = -f.t.y, kz = -f.t.z;
  out.set(bx, ux, kx, f.p.x, by, uy, ky, f.p.y, bz, uz, kz, f.p.z, 0, 0, 0, 1);
  return out;
}

/** How hard the bend at s throws a marble toward the outside of the turn, split along side and up (per unit speed squared). */
const fa = makeFrame();
const fb = makeFrame();
export function bendAtFrame(s: number, f: Frame, out: THREE.Vector2): THREE.Vector2 {
  frameAt(s - 1, fa);
  frameAt(s + 1, fb);
  const kx = (fb.t.x - fa.t.x) / 2, ky = (fb.t.y - fa.t.y) / 2, kz = (fb.t.z - fa.t.z) / 2;
  // The pull is away from the centre of the turn: minus the curvature.
  out.set(-(kx * f.side.x + ky * f.side.y + kz * f.side.z), -(kx * f.up.x + ky * f.up.y + kz * f.up.z));
  return out;
}

/** The smallest signed difference between two angles. */
export function angleDiff(a: number, b: number): number {
  let d = (a - b) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}
