// The marble: glass with swirled bands, a light inside it that washes the drain
// around it, and a light above that drops its shadow on the wall below.
import * as THREE from 'three';
import type { Kit } from '../platform/kit/types';
import { BALL } from './path';
import { glowTexture, marbleTexture } from './textures';

export interface Marble {
  mesh: THREE.Mesh;
  glow: THREE.Sprite;
  light: THREE.PointLight;
  shadowLight: THREE.DirectionalLight;
  material: THREE.MeshPhysicalMaterial;
}

export function buildMarble(kit: Kit, scene: THREE.Scene, env: THREE.Texture | null): Marble {
  const material = new THREE.MeshPhysicalMaterial({
    map: marbleTexture(kit),
    roughness: 0.12,
    metalness: 0.05,
    clearcoat: 1,
    clearcoatRoughness: 0.05,
    emissive: new THREE.Color(0x2244ff),
    emissiveIntensity: 0.35,
    envMap: env,
    envMapIntensity: 1.1,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(BALL, 32, 20), material);
  mesh.castShadow = true;
  mesh.matrixAutoUpdate = false;
  scene.add(mesh);

  const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(kit), color: 0x6fb6ff, transparent: true, opacity: 0.28, blending: THREE.AdditiveBlending, depthWrite: false }));
  glow.scale.setScalar(BALL * 5);
  scene.add(glow);

  const light = new THREE.PointLight(0x7fc8ff, 7, 14, 2);
  scene.add(light);

  const shadowLight = new THREE.DirectionalLight(0xffffff, kit.quality === 'low' ? 0 : 0.9);
  shadowLight.castShadow = kit.quality !== 'low';
  const size = kit.quality === 'high' ? 2048 : 1024;
  shadowLight.shadow.mapSize.set(size, size);
  const cam = shadowLight.shadow.camera;
  cam.left = -3; cam.right = 3; cam.top = 3; cam.bottom = -3; cam.near = 0.1; cam.far = 12;
  shadowLight.shadow.bias = -0.002;
  scene.add(shadowLight);
  scene.add(shadowLight.target);

  return { mesh, glow, light, shadowLight, material };
}
