// What lies down the drain: grates to steer around, gaps to jump, and rings to
// thread for the multiplier, and from a few gears in, magenta sweeper grates that
// turn around the wall so the open lane moves. Laid out ahead of the marble in
// patterns that get tighter with each gear, and taken away once behind it.
import * as THREE from 'three';
import type { Kit } from '../platform/kit/types';
import { angleDiff, basisAt, BALL, frameAt, makeFrame, placeAt, RADIUS, ROLL } from './path';
import type { Hole } from './tube';
import { dashTexture, grateTexture } from './textures';
import { GRAZE, hardOf, type Difficulty } from './rules';

const TWO_PI = Math.PI * 2;
const EIGHTH = TWO_PI / 8;

export interface Grate {
  s: number;
  /** Where its middle is now. For a sweeper this turns with time. */
  mid: number;
  width: number;
  mesh: THREE.Mesh;
  passed: boolean;
  /** Radians a second; 0 for a grate that stays put. */
  spin: number;
  phase: number;
  /** The least wall (metres) between the marble and the grate while passing it. */
  closest: number;
}
export interface Ring { s: number; theta: number; mesh: THREE.Mesh; done: boolean; got: boolean; flash: number }
export interface Gap extends Hole { edges: THREE.Mesh[]; passed: boolean }

/** What the marble ran into while rolling from one distance to the next. */
export interface Crossing {
  grate: Grate | null;
  rings: Ring[];
  /** Grates passed close enough to count as a graze. */
  grazes: Grate[];
  missed: Ring[];
  /** Hazards cleared (grates passed beside, gaps jumped). */
  cleared: number;
}

export interface Hazards {
  group: THREE.Group;
  grates: Grate[];
  gaps: Gap[];
  rings: Ring[];
  reset(): void;
  /** Lay out patterns until `ahead`, for a marble going `speed` in this gear at this difficulty. */
  fill(ahead: number, speed: number, gear: number, d: Difficulty): void;
  /** Take away what is behind `behind`. */
  prune(behind: number): void;
  /** The marble rolled from s0 to s1 at angle theta and height h above the wall. */
  cross(s0: number, s1: number, theta: number, h: number): Crossing;
  animate(dt: number, clock: number): void;
}

const GRATE_THICK = 0.18;
const RING_RADIUS = 0.78;
const RING_LIFT = 0.25;

export function buildHazards(kit: Kit, env: THREE.Texture | null): Hazards {
  const group = new THREE.Group();
  const lattice = grateTexture(kit);
  lattice.repeat.set(5, 5);
  const grateMaterial = new THREE.MeshStandardMaterial({
    map: lattice,
    alphaMap: lattice,
    alphaTest: 0.5,
    color: 0x58606e,
    emissive: new THREE.Color(0xff5a1f),
    emissiveMap: lattice,
    emissiveIntensity: 1.4,
    metalness: 0.7,
    roughness: 0.35,
    envMap: env,
    envMapIntensity: 0.7,
    side: THREE.DoubleSide,
  });
  const grateGlow = new THREE.MeshBasicMaterial({ color: 0xff3d1a, transparent: true, opacity: 0.12, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending });
  const sweepMaterial = grateMaterial.clone();
  sweepMaterial.emissive = new THREE.Color(0xff2fd0);
  sweepMaterial.color = new THREE.Color(0x6a5878);
  const sweepGlow = new THREE.MeshBasicMaterial({ color: 0xff2fd0, transparent: true, opacity: 0.16, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending });
  const edgeMaterial = new THREE.MeshBasicMaterial({ color: 0xffc21a });
  const edgeBase = new THREE.Color(0xffc21a);
  const edgeHot = new THREE.Color(0xfff3c0);
  const dashes = dashTexture(kit);
  const ringMaterial = new THREE.MeshStandardMaterial({ map: dashes, emissiveMap: dashes, color: 0x40ffb0, emissive: new THREE.Color(0x40ffb0), emissiveIntensity: 2.2, metalness: 0.6, roughness: 0.2, envMap: env, envMapIntensity: 0.8 });
  const ringGeometry = new THREE.TorusGeometry(RING_RADIUS, 0.075, 10, 40);
  const grateGeometries = new Map<number, THREE.BufferGeometry>();
  const glowGeometries = new Map<number, THREE.BufferGeometry>();
  const edgeGeometries = new Map<number, THREE.BufferGeometry>();

  // Shapes are drawn across the drain in its own xy plane; angle theta sits at (sin, -cos), which is theta - 90 degrees from +x.
  const sectorOf = (eighths: number): THREE.BufferGeometry => {
    let g = grateGeometries.get(eighths);
    if (!g) {
      const width = eighths * EIGHTH;
      g = new THREE.RingGeometry(0.35, RADIUS + 0.05, Math.max(8, eighths * 6), 4, -Math.PI / 2 - width / 2, width);
      grateGeometries.set(eighths, g);
    }
    return g;
  };
  const glowOf = (eighths: number): THREE.BufferGeometry => {
    let g = glowGeometries.get(eighths);
    if (!g) {
      const width = eighths * EIGHTH;
      const shape = new THREE.RingGeometry(0.35, RADIUS, Math.max(8, eighths * 6), 1, -Math.PI / 2 - width / 2, width);
      shape.translate(0, 0, 0.6);
      g = shape;
      glowGeometries.set(eighths, g);
    }
    return g;
  };
  const edgeOf = (eighths: number): THREE.BufferGeometry => {
    let g = edgeGeometries.get(eighths);
    if (!g) {
      const width = eighths * EIGHTH;
      const torus = new THREE.TorusGeometry(RADIUS - 0.04, 0.07, 6, Math.max(8, eighths * 8), width);
      torus.rotateZ(-Math.PI / 2 - width / 2);
      g = torus;
      edgeGeometries.set(eighths, g);
    }
    return g;
  };

  const grates: Grate[] = [];
  const gaps: Gap[] = [];
  const rings: Ring[] = [];
  const f = makeFrame();
  const m = new THREE.Matrix4();
  const spin = new THREE.Matrix4();
  const at = new THREE.Vector3();
  const scaleBy = new THREE.Vector3();

  let next = 0;
  let laid = 0;
  /** The hazards' own clock, which turns the sweepers. */
  let now = 0;
  /** Where around the wall the last pattern left the way open. */
  let open = 0;

  const placeAcross = (mesh: THREE.Object3D, s: number, theta: number) => {
    frameAt(s, f);
    basisAt(f, m);
    spin.makeRotationZ(theta);
    mesh.matrixAutoUpdate = false;
    mesh.matrix.multiplyMatrices(m, spin);
    mesh.matrixWorldNeedsUpdate = true;
  };

  const addGrate = (s: number, mid: number, eighths: number, spin = 0) => {
    const sweeper = spin !== 0;
    const mesh = new THREE.Mesh(sectorOf(eighths), sweeper ? sweepMaterial : grateMaterial);
    const glow = new THREE.Mesh(glowOf(eighths), sweeper ? sweepGlow : grateGlow);
    mesh.add(glow);
    mesh.castShadow = true;
    // A sweeper's phase is set so that it sits at `mid` now and turns from there.
    const phase = mid - spin * now;
    placeAcross(mesh, s, mid);
    group.add(mesh);
    grates.push({ s, mid, width: eighths * EIGHTH, mesh, passed: false, spin, phase, closest: Infinity });
  };

  const addGap = (s0: number, length: number, mid: number, eighths: number) => {
    const s1 = s0 + Math.max(2, Math.round(length));
    const edges: THREE.Mesh[] = [];
    for (const s of [s0, s1]) {
      const edge = new THREE.Mesh(edgeOf(eighths), edgeMaterial);
      placeAcross(edge, s, mid);
      group.add(edge);
      edges.push(edge);
    }
    gaps.push({ s0, s1, mid, width: eighths * EIGHTH, edges, passed: false });
    return s1;
  };

  const addRing = (s: number, theta: number) => {
    const mesh = new THREE.Mesh(ringGeometry, ringMaterial.clone());
    frameAt(s, f);
    basisAt(f, m);
    placeAt(f, theta, ROLL - RING_LIFT, at);
    m.setPosition(at);
    spin.makeRotationZ(theta);
    mesh.matrixAutoUpdate = false;
    mesh.matrix.multiplyMatrices(m, spin);
    group.add(mesh);
    rings.push({ s, theta, mesh, done: false, got: false, flash: 0 });
  };

  /** An angle that is a whole number of sixteenths of a turn, so edges line up with the drain's mesh. */
  const snap = (theta: number): number => Math.round(theta / (EIGHTH / 2)) * (EIGHTH / 2);
  const pick = <T>(list: readonly T[]): T => list[Math.floor(Math.random() * list.length)];

  /** Lay one pattern at distance s. Returns where the next may start. */
  const pattern = (s: number, speed: number, gear: number, d: Difficulty): number => {
    laid += 1;
    const hard = hardOf(gear);
    // Room between patterns: generous in the first gears, tightening to its least by gear 9.
    const space = speed * (1.35 - hard * 0.65) * d.space;
    const jump = speed * 0.4;
    // The opening run is the same every time: a free ring, then a grate on the right, then a gap right across.
    if (laid === 1) { addRing(s, 0); open = 0; return s + 34; }
    if (laid === 2) { addGrate(s, snap(EIGHTH), 3); open = -EIGHTH * 1.5; addRing(s + 14, -EIGHTH); return s + 40; }
    if (laid === 3) { return addGap(s, Math.min(jump, 6), 0, 8) + space; }
    if (gear >= d.sweeperGear && Math.random() < 0.18 + hard * 0.14) {
      // A sweeper: a grate that turns around the wall, so the open lane moves.
      const dirn = Math.random() < 0.5 ? 1 : -1;
      const spin = dirn * (0.9 + hard * 0.9 + Math.random() * 0.4);
      const kind = Math.random();
      if (kind < 0.4 || hard < 0.3) {
        addGrate(s, snap(Math.random() * TWO_PI), 3, spin);
        if (Math.random() < 0.7) addRing(s + 12, snap(open));
        return s + space * 1.1;
      }
      if (kind < 0.75) {
        // Half the wall shut, and a sweeper turning through the open half: wait for the window.
        const mid = snap(open + Math.PI + (Math.random() - 0.5) * 1.2);
        addGrate(s, mid, 4);
        addGrate(s + 2, mid + Math.PI, 2, spin);
        open = mid + Math.PI;
        return s + space * 1.2;
      }
      // Two sweepers, opposite each other, turning together: a spinning cross.
      const mid = snap(Math.random() * TWO_PI);
      addGrate(s, mid, 2, spin);
      addGrate(s, mid + Math.PI, 2, spin);
      addRing(s + 14, snap(open));
      return s + space * 1.2;
    }
    const roll = Math.random();
    if (roll < 0.3) {
      // One wide grate somewhere near where the way was open.
      const eighths = pick([3, 4, 4, 5]);
      const mid = snap(open + (Math.random() - 0.5) * 2.4);
      addGrate(s, mid, eighths);
      open = mid + Math.PI;
      if (Math.random() < 0.6) addRing(s, snap(mid + (Math.random() < 0.5 ? 1 : -1) * (eighths * EIGHTH / 2 + 0.55)));
      return s + space;
    }
    if (roll < 0.52) {
      // A wall with one window in it. A ring sits in the window.
      const windowAt = snap(open + (Math.random() - 0.5) * 3.2);
      const eighths = hard > 0.6 ? 7 : 6;
      addGrate(s, windowAt + Math.PI, eighths);
      addRing(s, windowAt);
      open = windowAt;
      return s + space * 1.05;
    }
    if (roll < 0.74) {
      // A gap: right across, or half the wall.
      const full = Math.random() < 0.45 + hard * 0.3;
      const length = Math.min(jump, 4 + Math.random() * jump * 0.6);
      if (full) {
        const end = addGap(s, length, 0, 8);
        if (Math.random() < 0.5) addRing(Math.round((s + end) / 2), open);
        return end + space;
      }
      const mid = snap(open + (Math.random() - 0.5) * 1.6);
      const end = addGap(s, length * 1.3, mid, 4);
      open = mid + Math.PI;
      return end + space;
    }
    if (roll < 0.9 || hard < 0.25) {
      // A twist: grates turning around the wall one after another.
      const count = 3 + Math.floor(hard * 2);
      const turn = (Math.random() < 0.5 ? 1 : -1) * EIGHTH;
      let mid = snap(open + Math.PI);
      const gapBetween = Math.max(10, speed * 0.55);
      for (let i = 0; i < count; i += 1) {
        addGrate(s + i * gapBetween, mid, 4);
        mid += turn;
      }
      open = mid - turn + Math.PI;
      addRing(s + (count - 0.5) * gapBetween, snap(open));
      return s + count * gapBetween + space * 0.8;
    }
    // A grate just after a gap: jump, then steer as you land.
    const end = addGap(s, Math.min(jump, 5), 0, 8);
    const mid = snap((Math.random() - 0.5) * 2);
    addGrate(end + Math.max(9, speed * 0.5), mid, 4);
    open = mid + Math.PI;
    return end + Math.max(9, speed * 0.5) + space;
  };

  const remove = (mesh: THREE.Mesh) => {
    group.remove(mesh);
  };

  const hazards: Hazards = {
    group, grates, gaps, rings,
    reset() {
      for (const g of grates) remove(g.mesh);
      for (const g of gaps) for (const e of g.edges) remove(e);
      for (const r of rings) { remove(r.mesh); const mat = r.mesh.material; if (mat instanceof THREE.Material) mat.dispose(); }
      grates.length = 0;
      gaps.length = 0;
      rings.length = 0;
      next = 60;
      laid = 0;
      now = 0;
      open = 0;
    },
    fill(ahead, speed, gear, d) {
      while (next < ahead) next = Math.round(pattern(Math.round(next), speed, gear, d));
    },
    prune(behind) {
      for (let i = grates.length - 1; i >= 0; i -= 1) if (grates[i].s < behind) { remove(grates[i].mesh); grates.splice(i, 1); }
      for (let i = gaps.length - 1; i >= 0; i -= 1) if (gaps[i].s1 < behind) { for (const e of gaps[i].edges) remove(e); gaps.splice(i, 1); }
      for (let i = rings.length - 1; i >= 0; i -= 1) {
        if (rings[i].s < behind - 4) {
          remove(rings[i].mesh);
          const mat = rings[i].mesh.material;
          if (mat instanceof THREE.Material) mat.dispose();
          rings.splice(i, 1);
        }
      }
    },
    cross(s0, s1, theta, h) {
      const result: Crossing = { grate: null, rings: [], grazes: [], missed: [], cleared: 0 };
      const reach = BALL / ROLL;
      for (const g of grates) {
        if (g.passed) continue;
        if (s1 + BALL >= g.s - GRATE_THICK && s0 - BALL <= g.s + GRATE_THICK) {
          const clear = Math.abs(angleDiff(theta, g.mid)) - (g.width / 2 + reach * 0.8);
          if (clear < 0) { result.grate = g; return result; }
          g.closest = Math.min(g.closest, clear * ROLL);
        }
        if (s0 - BALL > g.s + GRATE_THICK) {
          g.passed = true;
          result.cleared += 1;
          if (g.closest < GRAZE) result.grazes.push(g);
        }
      }
      for (const g of gaps) if (!g.passed && s0 > g.s1) { g.passed = true; result.cleared += 1; }
      for (const r of rings) {
        if (r.done || s0 > r.s || s1 < r.s) continue;
        r.done = true;
        const across = Math.abs(angleDiff(theta, r.theta)) * ROLL;
        if (across < RING_RADIUS - 0.12 && h < RING_RADIUS + RING_LIFT) { r.got = true; r.flash = 1; result.rings.push(r); } else result.missed.push(r);
      }
      return result;
    },
    animate(dt, clock) {
      now += dt;
      const pulse = 1.4 + Math.sin(clock * 6) * 0.4;
      grateMaterial.emissiveIntensity = pulse;
      // Gap edges blink like warning lamps.
      edgeMaterial.color.copy(edgeBase).lerp(edgeHot, Math.max(0, Math.sin(clock * 11)) * 0.8);
      sweepMaterial.emissiveIntensity = 1.6 + Math.sin(clock * 9) * 0.5;
      for (const g of grates) {
        if (g.spin === 0) continue;
        g.mid = angleDiff(g.phase + g.spin * now, 0);
        placeAcross(g.mesh, g.s, g.mid);
      }
      for (const r of rings) {
        const mat = r.mesh.material;
        if (!(mat instanceof THREE.MeshStandardMaterial)) continue;
        if (r.got) {
          r.flash = Math.max(0, r.flash - dt * 2.5);
          mat.emissive.setRGB(1, 0.9, 0.4);
          mat.emissiveIntensity = 2 + r.flash * 4;
          mat.transparent = true;
          mat.opacity = r.flash;
          r.mesh.visible = r.flash > 0.01;
        } else if (r.done) {
          mat.emissive.setRGB(0.5, 0.1, 0.15);
          mat.emissiveIntensity = 0.6;
        } else {
          mat.emissiveIntensity = 2 + Math.sin(clock * 8 + r.s) * 0.6;
        }
        // Every ring breathes: a little wider, a little narrower.
        const swell = r.got ? 1 + (1 - r.flash) * 0.8 : 1 + Math.sin(clock * 5 + r.s * 0.7) * 0.06;
        frameAt(r.s, f);
        basisAt(f, m);
        placeAt(f, r.theta, ROLL - RING_LIFT, at);
        m.setPosition(at);
        spin.makeRotationZ(r.theta + clock * 0.8);
        r.mesh.matrix.multiplyMatrices(m, spin).scale(scaleBy.setScalar(swell));
        r.mesh.matrixWorldNeedsUpdate = true;
      }
    },
  };
  hazards.reset();
  return hazards;
}
