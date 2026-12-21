// Everything in the drain that is not in the way: steel ribs with running lights,
// two painted conduits along the wall, a stream of water down the floor, and
// street inlets in the roof where the storm's light and rain fall through.
// All of it is laid ahead of the marble and moved on as it rolls, like the wall.
import * as THREE from 'three';
import type { Kit } from '../platform/kit/types';
import type { Particles } from './particles';
import { basisAt, frameAt, makeFrame, outward, RADIUS, type Frame } from './path';
import { inHole, type Hole } from './tube';
import { conduitTexture, inletTexture, ribTexture, shaftTexture, waterTexture } from './textures';

const TWO_PI = Math.PI * 2;
const BACK = 10;
export const RIB_EVERY = 6;
export const INLET_EVERY = 46;
/** Half the width of the stream, in radians around the floor. */
const WATER_HALF = 0.55;

export interface Scenery {
  group: THREE.Group;
  /** Move everything on for a marble at s, and rain through the inlets near it. */
  update(s: number, dt: number, clock: number, holes: readonly Hole[], particles: Particles, rainRate: number): void;
  /** Lightning through the inlets, 0 to 1. */
  flash(level: number): void;
  /** 0 to 1: how close the marble is to the nearest inlet, for the rain's sound. */
  inletNear(s: number): number;
  /** True if the angle theta is in the stream on the floor. */
  inWater(theta: number): boolean;
}

/** One cross-section of a swept mesh: fill `pos`, `normal` and the u of point j of `count` at frame f. */
type Section = (f: Frame, j: number, count: number, pos: THREE.Vector3, normal: THREE.Vector3) => number;

interface Sweep { mesh: THREE.Mesh; update(s: number, holes: readonly Hole[] | null): void }

/**
 * A mesh laid along the drain ring by ring, like the wall: `around` points across each ring.
 * With holes, the quads over a hole are left out.
 */
function sweep(rings: number, around: number, vScale: number, section: Section, material: THREE.Material, holeAngle: (j: number) => number): Sweep {
  const perRing = around + 1;
  const positions = new Float32Array(rings * perRing * 3);
  const normals = new Float32Array(rings * perRing * 3);
  const uvs = new Float32Array(rings * perRing * 2);
  const geometry = new THREE.BufferGeometry();
  const posAttr = new THREE.BufferAttribute(positions, 3).setUsage(THREE.DynamicDrawUsage);
  const normAttr = new THREE.BufferAttribute(normals, 3).setUsage(THREE.DynamicDrawUsage);
  const uvAttr = new THREE.BufferAttribute(uvs, 2).setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute('position', posAttr);
  geometry.setAttribute('normal', normAttr);
  geometry.setAttribute('uv', uvAttr);
  const index = new Uint32Array((rings - 1) * around * 6);
  const indexAttr = new THREE.BufferAttribute(index, 1).setUsage(THREE.DynamicDrawUsage);
  geometry.setIndex(indexAttr);
  geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6);
  const mesh = new THREE.Mesh(geometry, material);
  mesh.frustumCulled = false;
  const f = makeFrame();
  const pos = new THREE.Vector3();
  const normal = new THREE.Vector3();
  let laidBase = Number.NaN;
  let laidKey = '';
  return {
    mesh,
    update(s, holes) {
      const base = Math.floor(s) - BACK;
      let key = '';
      if (holes) for (const h of holes) if (h.s1 >= base && h.s0 <= base + rings) key += `${h.s0}:${h.s1}:${h.mid.toFixed(3)}:${h.width.toFixed(3)};`;
      if (base !== laidBase) {
        laidBase = base;
        laidKey = '#';
        for (let k = 0; k < rings; k += 1) {
          const rs = base + k;
          frameAt(rs, f);
          for (let j = 0; j <= around; j += 1) {
            const u = section(f, j, around, pos, normal);
            const o = (k * perRing + j) * 3;
            positions[o] = pos.x; positions[o + 1] = pos.y; positions[o + 2] = pos.z;
            normals[o] = normal.x; normals[o + 1] = normal.y; normals[o + 2] = normal.z;
            const t = (k * perRing + j) * 2;
            uvs[t] = u;
            uvs[t + 1] = rs * vScale;
          }
        }
        posAttr.needsUpdate = true;
        normAttr.needsUpdate = true;
        uvAttr.needsUpdate = true;
      }
      if (key === laidKey) return;
      laidKey = key;
      let n = 0;
      for (let k = 0; k < rings - 1; k += 1) {
        const mid = base + k + 0.5;
        for (let j = 0; j < around; j += 1) {
          if (holes && holes.length > 0) {
            const theta = holeAngle(j + 0.5);
            let open = false;
            for (const h of holes) if (inHole(mid, theta, h)) { open = true; break; }
            if (open) continue;
          }
          const a = k * perRing + j;
          const b = a + 1;
          const c = a + perRing;
          const d = c + 1;
          index[n] = a; index[n + 1] = b; index[n + 2] = d;
          index[n + 3] = a; index[n + 4] = d; index[n + 5] = c;
          n += 6;
        }
      }
      geometry.setDrawRange(0, n);
      indexAttr.needsUpdate = true;
    },
  };
}

export function buildScenery(kit: Kit, rings: number): Scenery {
  const group = new THREE.Group();
  const low = kit.quality === 'low';
  const dir = new THREE.Vector3();
  const across = new THREE.Vector3();

  // ---- the stream down the floor -------------------------------------------
  const waterMap = waterTexture(kit);
  waterMap.repeat.set(1, 1);
  const waterMaterial = new THREE.MeshStandardMaterial({
    map: waterMap,
    emissiveMap: waterMap,
    emissive: new THREE.Color(0x2a8cff),
    emissiveIntensity: 0.4,
    color: 0x6aa8d8,
    roughness: 0.08,
    metalness: 0.2,
    transparent: true,
    opacity: 0.72,
    depthWrite: false,
  });
  const waterAround = low ? 6 : 10;
  const waterAngle = (j: number): number => -WATER_HALF + (j / waterAround) * WATER_HALF * 2;
  const water = sweep(rings, waterAround, 1 / 9, (f, j, count, pos, normal) => {
    const theta = -WATER_HALF + (j / count) * WATER_HALF * 2;
    outward(f, theta, dir);
    pos.copy(f.p).addScaledVector(dir, RADIUS - 0.02);
    normal.copy(dir).multiplyScalar(-1);
    return j / count;
  }, waterMaterial, waterAngle);
  water.mesh.receiveShadow = true;
  water.mesh.renderOrder = 1;
  group.add(water.mesh);

  // ---- two conduits along the upper wall -----------------------------------
  const conduitMaterial = new THREE.MeshStandardMaterial({ map: conduitTexture(kit), roughness: 0.45, metalness: 0.5 });
  const conduits: Sweep[] = [];
  const conduitAround = low ? 6 : 10;
  for (const at of [2.15, -2.35]) {
    const radius = at > 0 ? 0.16 : 0.11;
    const c = sweep(rings, conduitAround, 1 / 4, (f, j, count, pos, normal) => {
      outward(f, at, dir);
      across.copy(f.side).multiplyScalar(Math.cos(at)).addScaledVector(f.up, Math.sin(at));
      const phi = (j / count) * TWO_PI;
      normal.copy(dir).multiplyScalar(Math.cos(phi)).addScaledVector(across, Math.sin(phi));
      pos.copy(f.p).addScaledVector(dir, RADIUS - radius - 0.05).addScaledVector(normal, radius);
      return j / count;
    }, conduitMaterial, () => 0);
    c.mesh.castShadow = false;
    c.mesh.receiveShadow = true;
    group.add(c.mesh);
    conduits.push(c);
  }

  // ---- steel ribs, each with a running light --------------------------------
  const ribCount = Math.ceil(rings / RIB_EVERY) + 2;
  const ribSegments = low ? 40 : 64;
  const ribMap = ribTexture(kit);
  ribMap.repeat.set(8, 1);
  const ribMaterial = new THREE.MeshStandardMaterial({ map: ribMap, roughness: 0.35, metalness: 0.75, color: 0xb8c0d8 });
  const ribs = new THREE.InstancedMesh(new THREE.TorusGeometry(RADIUS + 0.05, 0.11, 6, ribSegments), ribMaterial, ribCount);
  ribs.frustumCulled = false;
  ribs.receiveShadow = true;
  group.add(ribs);
  // The light is an arc over the sides and roof, clear of the floor the marble rolls on.
  const bandGeometry = new THREE.TorusGeometry(RADIUS - 0.06, 0.028, 4, ribSegments, Math.PI * 1.5);
  bandGeometry.rotateZ(-Math.PI / 4);
  bandGeometry.translate(0, 0, 0.12);
  const bandMaterial = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const bands = new THREE.InstancedMesh(bandGeometry, bandMaterial, ribCount);
  bands.frustumCulled = false;
  for (let i = 0; i < ribCount; i += 1) bands.setColorAt(i, new THREE.Color(0x29f0ff));
  group.add(bands);

  // ---- street inlets in the roof, with the storm's light falling through ----
  const inletCount = Math.ceil((rings + BACK) / INLET_EVERY) + 1;
  const inletMaterial = new THREE.MeshBasicMaterial({ map: inletTexture(kit), color: 0x9fb8ff });
  const inlets = new THREE.InstancedMesh(new THREE.PlaneGeometry(2.4, 1.3), inletMaterial, inletCount);
  inlets.frustumCulled = false;
  group.add(inlets);
  const shaftMaterial = new THREE.MeshBasicMaterial({
    color: 0x6f94ff, alphaMap: shaftTexture(kit), transparent: true, opacity: 0.2,
    blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
  });
  const shafts = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.95, 1.9, RADIUS * 2 - 0.1, low ? 12 : 20, 1, true), shaftMaterial, inletCount);
  shafts.frustumCulled = false;
  shafts.renderOrder = 4;
  group.add(shafts);

  const f = makeFrame();
  const m = new THREE.Matrix4();
  const local = new THREE.Matrix4();
  const hidden = new THREE.Matrix4().makeScale(0, 0, 0);
  const bandColor = new THREE.Color();
  const hue = new THREE.Color();
  const shaftBase = 0.2;
  const inletBase = new THREE.Color(0x9fb8ff);
  const inletFlash = new THREE.Color(0xffffff);
  const rainAt = new THREE.Vector3();
  let flashLevel = 0;

  const overHole = (s: number, holes: readonly Hole[]): boolean => {
    for (const h of holes) if (s >= h.s0 - 0.6 && s <= h.s1 + 0.6) return true;
    return false;
  };

  const scenery: Scenery = {
    group,
    update(s, dt, clock, holes, particles, rainRate) {
      water.update(s, holes);
      for (const c of conduits) c.update(s, null);
      // The water runs on down the drain, faster than nothing and slower than the marble.
      waterMap.offset.y -= dt * 1.4;
      waterMap.offset.x = Math.sin(clock * 0.7) * 0.02;

      const ribBase = Math.floor(s / RIB_EVERY) * RIB_EVERY - BACK;
      for (let i = 0; i < ribCount; i += 1) {
        const rs = ribBase + i * RIB_EVERY;
        if (overHole(rs, holes)) {
          ribs.setMatrixAt(i, hidden);
          bands.setMatrixAt(i, hidden);
        } else {
          frameAt(rs, f);
          basisAt(f, m);
          ribs.setMatrixAt(i, m);
          bands.setMatrixAt(i, m);
        }
        // Lights that chase on ahead of the marble, in the drain's colour of the moment.
        const wave = 0.5 + 0.5 * Math.sin(rs * 0.35 - clock * 9);
        hue.setHSL((0.52 + rs / 1600) % 1, 1, 0.55);
        bandColor.copy(hue).multiplyScalar(0.35 + wave * wave * 1.6 + flashLevel);
        bands.setColorAt(i, bandColor);
      }
      ribs.instanceMatrix.needsUpdate = true;
      bands.instanceMatrix.needsUpdate = true;
      if (bands.instanceColor) bands.instanceColor.needsUpdate = true;

      const inletBaseS = Math.floor(s / INLET_EVERY) * INLET_EVERY - INLET_EVERY + INLET_EVERY / 2;
      for (let i = 0; i < inletCount; i += 1) {
        const is = inletBaseS + i * INLET_EVERY;
        frameAt(is, f);
        basisAt(f, m);
        local.makeRotationX(Math.PI / 2).setPosition(0, RADIUS - 0.04, 0);
        inlets.setMatrixAt(i, local.premultiply(m));
        shafts.setMatrixAt(i, m);
        // Rain through the inlets close ahead.
        const ahead = is - s;
        if (ahead > -4 && ahead < 60 && Math.random() < dt * rainRate) {
          for (let k = 0; k < 3; k += 1) {
            const x = (Math.random() - 0.5) * 2.2;
            const z = (Math.random() - 0.5) * 1.2;
            rainAt.copy(f.p).addScaledVector(f.side, x).addScaledVector(f.t, z).addScaledVector(f.up, RADIUS - 0.2);
            particles.emit({
              x: rainAt.x, y: rainAt.y, z: rainAt.z,
              vx: -f.up.x * 7, vy: -f.up.y * 7, vz: -f.up.z * 7,
              life: 0.7, size: 0.05, r: 0.55, g: 0.75, b: 1.3, lift: -8,
            });
          }
        }
      }
      inlets.instanceMatrix.needsUpdate = true;
      shafts.instanceMatrix.needsUpdate = true;
      // The beams breathe a little, as if the street lights above were swaying.
      shaftMaterial.opacity = shaftBase * (0.85 + 0.15 * Math.sin(clock * 1.7)) + flashLevel * 0.55;
      inletMaterial.color.copy(inletBase).lerp(inletFlash, Math.min(1, flashLevel));
    },
    flash(level) {
      flashLevel = level;
    },
    inletNear(s) {
      const into = ((s - INLET_EVERY / 2) % INLET_EVERY + INLET_EVERY) % INLET_EVERY;
      const d = Math.min(into, INLET_EVERY - into);
      return Math.max(0, 1 - d / 18);
    },
    inWater(theta) {
      return Math.abs(theta) < WATER_HALF;
    },
  };
  return scenery;
}
