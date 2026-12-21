// The drain itself: one mesh of rings that follows the centre line from a little
// behind the marble to the edge of the fog. When the marble has rolled one ring
// on, the rings are laid again from the new start; the triangles over a gap in
// the floor are left out, so a gap is a real hole into the dark.
import * as THREE from 'three';
import type { Kit } from '../platform/kit/types';
import { angleDiff, frameAt, makeFrame, outward, RADIUS } from './path';
import { pipeTextures, surfaceTextures } from './textures';

export interface Hole {
  /** Where the hole starts and ends along the drain. Whole numbers: the rings are one apart. */
  s0: number;
  s1: number;
  /** The middle of the hole around the wall, and how much of the wall it takes (a full turn is a ring-shaped hole). */
  mid: number;
  width: number;
}

export const STEP = 1;
const BACK = 10;
const TWO_PI = Math.PI * 2;

export interface Tube {
  mesh: THREE.Mesh;
  material: THREE.MeshStandardMaterial;
  /** Lay the rings for a marble at distance s, leaving out the holes. Cheap when nothing has changed. */
  update(s: number, holes: readonly Hole[]): void;
  /** True if (s, theta) is over a hole. */
  overHole(s: number, theta: number, holes: readonly Hole[]): boolean;
  /** How far ahead the drain is drawn. */
  reach: number;
}

export function twistAt(s: number): number {
  return s * 0.0035 + 0.9 * Math.sin(s / 70);
}

export function inHole(s: number, theta: number, h: Hole): boolean {
  if (s < h.s0 || s > h.s1) return false;
  if (h.width >= TWO_PI - 0.001) return true;
  return Math.abs(angleDiff(theta, h.mid)) <= h.width / 2;
}

export function buildTube(kit: Kit): Tube {
  const rings = kit.quality === 'low' ? 120 : kit.quality === 'medium' ? 160 : 190;
  const around = kit.quality === 'low' ? 32 : 48;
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
  const maxIndex = (rings - 1) * around * 6;
  const index = new Uint32Array(maxIndex);
  const indexAttr = new THREE.BufferAttribute(index, 1).setUsage(THREE.DynamicDrawUsage);
  geometry.setIndex(indexAttr);
  geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6);

  const tex = pipeTextures(kit);
  tex.map.repeat.set(1, 1);
  const surface = surfaceTextures(kit);
  const material = new THREE.MeshStandardMaterial({
    map: tex.map,
    bumpMap: surface.bump,
    bumpScale: 1.6,
    roughnessMap: surface.rough,
    emissiveMap: tex.glow,
    emissive: new THREE.Color(0x29f0ff),
    emissiveIntensity: 0.75,
    roughness: 0.9,
    metalness: 0.2,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.frustumCulled = false;
  mesh.receiveShadow = true;

  const f = makeFrame();
  const dir = new THREE.Vector3();
  let laidBase = Number.NaN;
  let laidHoles = '';

  const tube: Tube = {
    mesh,
    material,
    reach: (rings - BACK) * STEP,
    overHole(s, theta, holes) {
      for (const h of holes) if (inHole(s, theta, h)) return true;
      return false;
    },
    update(s, holes) {
      const base = Math.floor(s / STEP) * STEP - BACK * STEP;
      let key = '';
      for (const h of holes) if (h.s1 >= base && h.s0 <= base + rings * STEP) key += `${h.s0}:${h.s1}:${h.mid.toFixed(3)}:${h.width.toFixed(3)};`;
      if (base !== laidBase) {
        laidBase = base;
        for (let k = 0; k < rings; k += 1) {
          const rs = base + k * STEP;
          frameAt(rs, f);
          const twist = twistAt(rs) / TWO_PI;
          for (let j = 0; j <= around; j += 1) {
            const theta = (j / around) * TWO_PI;
            outward(f, theta, dir);
            const o = (k * perRing + j) * 3;
            positions[o] = f.p.x + dir.x * RADIUS;
            positions[o + 1] = f.p.y + dir.y * RADIUS;
            positions[o + 2] = f.p.z + dir.z * RADIUS;
            normals[o] = -dir.x;
            normals[o + 1] = -dir.y;
            normals[o + 2] = -dir.z;
            const u = (k * perRing + j) * 2;
            uvs[u] = j / around + twist;
            uvs[u + 1] = rs / 12;
          }
        }
        posAttr.needsUpdate = true;
        normAttr.needsUpdate = true;
        uvAttr.needsUpdate = true;
        laidHoles = '#';
      }
      if (key === laidHoles) return;
      laidHoles = key;
      let n = 0;
      for (let k = 0; k < rings - 1; k += 1) {
        const mid = base + (k + 0.5) * STEP;
        for (let j = 0; j < around; j += 1) {
          if (holes.length > 0) {
            const theta = ((j + 0.5) / around) * TWO_PI;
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
  return tube;
}
