// Every texture in the game, drawn on canvases from the kit.
import * as THREE from 'three';
import type { Kit } from '../platform/kit/types';

function rand(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function canvasTexture(canvas: HTMLCanvasElement, color: boolean): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  if (color) tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export interface PipeTextures { map: THREE.CanvasTexture; glow: THREE.CanvasTexture }

/**
 * The drain's wall. u runs around the wall, v along it. Concrete panels with
 * seams and rivets, a wet streak along the bottom, and three neon strips that
 * spiral as the drain twists.
 */
export function pipeTextures(kit: Kit): PipeTextures {
  const W = 512;
  const H = 512;
  const r = rand(7);
  const base = kit.canvas2d(W, H);
  const b = base.getContext('2d');
  const glowCanvas = kit.canvas2d(W, H);
  const g = glowCanvas.getContext('2d');
  if (b && g) {
    b.fillStyle = '#2a2f3d';
    b.fillRect(0, 0, W, H);
    // Grain.
    for (let i = 0; i < 9000; i += 1) {
      const v = 30 + Math.floor(r() * 40);
      b.fillStyle = `rgba(${v}, ${v + 4}, ${v + 14}, ${0.25 + r() * 0.35})`;
      b.fillRect(r() * W, r() * H, 1 + r() * 2, 1 + r() * 2);
    }
    // Stains.
    for (let i = 0; i < 40; i += 1) {
      const x = r() * W;
      const y = r() * H;
      const rad = 10 + r() * 40;
      const grd = b.createRadialGradient(x, y, 0, x, y, rad);
      grd.addColorStop(0, 'rgba(10, 12, 20, 0.35)');
      grd.addColorStop(1, 'rgba(10, 12, 20, 0)');
      b.fillStyle = grd;
      b.fillRect(x - rad, y - rad, rad * 2, rad * 2);
    }
    // Panel seams: rings across the drain and lines along it.
    b.fillStyle = 'rgba(8, 9, 14, 0.9)';
    for (let y = 0; y < H; y += 128) b.fillRect(0, y, W, 4);
    for (let x = 0; x < W; x += 64) b.fillRect(x, 0, 3, H);
    b.fillStyle = 'rgba(150, 160, 190, 0.35)';
    for (let y = 0; y < H; y += 128) for (let x = 16; x < W; x += 32) b.fillRect(x, y + 8, 3, 3);
    // Wet streaks along the bottom (u near 0 and 1).
    const wet = b.createLinearGradient(0, 0, W, 0);
    wet.addColorStop(0, 'rgba(40, 90, 130, 0.45)');
    wet.addColorStop(0.08, 'rgba(40, 90, 130, 0)');
    wet.addColorStop(0.92, 'rgba(40, 90, 130, 0)');
    wet.addColorStop(1, 'rgba(40, 90, 130, 0.45)');
    b.fillStyle = wet;
    b.fillRect(0, 0, W, H);

    // The neon: black everywhere except the strips and the seam lights.
    g.fillStyle = '#000000';
    g.fillRect(0, 0, W, H);
    const strip = (u: number, color: string, width: number) => {
      const x = u * W;
      const grd = g.createLinearGradient(x - width * 3, 0, x + width * 3, 0);
      grd.addColorStop(0, 'rgba(0, 0, 0, 0)');
      grd.addColorStop(0.42, color);
      grd.addColorStop(0.5, '#ffffff');
      grd.addColorStop(0.58, color);
      grd.addColorStop(1, 'rgba(0, 0, 0, 0)');
      g.fillStyle = grd;
      g.fillRect(x - width * 3, 0, width * 6, H);
    };
    strip(0.25, '#8a8a8a', 2);
    strip(0.75, '#8a8a8a', 2);
    strip(0.5, '#5a5a5a', 1.5);
    // Seam lights: short dashes on every ring seam.
    g.fillStyle = '#9a9a9a';
    for (let y = 0; y < H; y += 128) for (let x = 0; x < W; x += 64) g.fillRect(x + 20, y + 1, 24, 2);
  }
  return { map: canvasTexture(base, true), glow: canvasTexture(glowCanvas, true) };
}

/** A square lattice of bars with a solid border, white on clear, for the grates. */
export function grateTexture(kit: Kit): THREE.CanvasTexture {
  const S = 128;
  const c = kit.canvas2d(S, S);
  const g = c.getContext('2d');
  if (g) {
    g.clearRect(0, 0, S, S);
    g.fillStyle = '#ffffff';
    g.fillRect(0, 0, S, 18);
    g.fillRect(0, 0, 18, S);
  }
  return canvasTexture(c, true);
}

/** The marble: deep glass with bright swirled bands, so its roll shows. */
export function marbleTexture(kit: Kit): THREE.CanvasTexture {
  const W = 256;
  const H = 128;
  const c = kit.canvas2d(W, H);
  const g = c.getContext('2d');
  if (g) {
    const bg = g.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, '#1b2a6b');
    bg.addColorStop(0.5, '#2f57d8');
    bg.addColorStop(1, '#1b2a6b');
    g.fillStyle = bg;
    g.fillRect(0, 0, W, H);
    const bands: Array<[string, number]> = [['#ffe14d', 0.18], ['#ff3fa4', 0.5], ['#5ff6ff', 0.82]];
    for (const [color, at] of bands) {
      g.strokeStyle = color;
      g.lineWidth = 10;
      g.beginPath();
      for (let x = 0; x <= W; x += 4) {
        const y = at * H + Math.sin((x / W) * Math.PI * 4) * 14;
        if (x === 0) g.moveTo(x, y); else g.lineTo(x, y);
      }
      g.stroke();
    }
  }
  const tex = canvasTexture(c, true);
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

/** A soft round spot, for glows. */
export function glowTexture(kit: Kit): THREE.CanvasTexture {
  const S = 64;
  const c = kit.canvas2d(S, S);
  const g = c.getContext('2d');
  if (g) {
    const grd = g.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
    grd.addColorStop(0, 'rgba(255, 255, 255, 1)');
    grd.addColorStop(0.4, 'rgba(255, 255, 255, 0.35)');
    grd.addColorStop(1, 'rgba(255, 255, 255, 0)');
    g.fillStyle = grd;
    g.fillRect(0, 0, S, S);
  }
  return canvasTexture(c, true);
}

/**
 * The wall's surface for the light: a bump map of the grain, seams and rivets,
 * and a roughness map where the wet bottom is glossy and the dry roof is matt.
 */
export interface SurfaceTextures { bump: THREE.CanvasTexture; rough: THREE.CanvasTexture }
export function surfaceTextures(kit: Kit): SurfaceTextures {
  const S = 256;
  const r = rand(19);
  const bc = kit.canvas2d(S, S);
  const b = bc.getContext('2d');
  const rc = kit.canvas2d(S, S);
  const g = rc.getContext('2d');
  if (b && g) {
    b.fillStyle = '#808080';
    b.fillRect(0, 0, S, S);
    for (let i = 0; i < 5000; i += 1) {
      const v = 90 + Math.floor(r() * 80);
      b.fillStyle = `rgb(${v}, ${v}, ${v})`;
      b.fillRect(r() * S, r() * S, 1 + r() * 2, 1 + r() * 2);
    }
    b.fillStyle = '#202020';
    for (let y = 0; y < S; y += 64) b.fillRect(0, y, S, 2);
    for (let x = 0; x < S; x += 32) b.fillRect(x, 0, 2, S);
    b.fillStyle = '#f0f0f0';
    for (let y = 0; y < S; y += 64) for (let x = 8; x < S; x += 16) b.fillRect(x, y + 4, 2, 2);
    // Roughness: u runs around the wall, the bottom is at u = 0 and 1.
    const wet = g.createLinearGradient(0, 0, S, 0);
    wet.addColorStop(0, '#262626');
    wet.addColorStop(0.12, '#9a9a9a');
    wet.addColorStop(0.5, '#d8d8d8');
    wet.addColorStop(0.88, '#9a9a9a');
    wet.addColorStop(1, '#262626');
    g.fillStyle = wet;
    g.fillRect(0, 0, S, S);
    for (let i = 0; i < 60; i += 1) {
      const x = r() * S;
      const y = r() * S;
      const rad = 6 + r() * 22;
      const grd = g.createRadialGradient(x, y, 0, x, y, rad);
      grd.addColorStop(0, 'rgba(30, 30, 30, 0.6)');
      grd.addColorStop(1, 'rgba(30, 30, 30, 0)');
      g.fillStyle = grd;
      g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
    }
  }
  return { bump: canvasTexture(bc, false), rough: canvasTexture(rc, false) };
}

/** Riveted steel bands for the ribs that hold the drain up. */
export function ribTexture(kit: Kit): THREE.CanvasTexture {
  const W = 256;
  const H = 32;
  const r = rand(31);
  const c = kit.canvas2d(W, H);
  const g = c.getContext('2d');
  if (g) {
    g.fillStyle = '#3b4150';
    g.fillRect(0, 0, W, H);
    for (let i = 0; i < 900; i += 1) {
      const rust = r() < 0.3;
      g.fillStyle = rust ? `rgba(${120 + r() * 60}, ${50 + r() * 30}, 20, 0.5)` : `rgba(${70 + r() * 50}, ${76 + r() * 50}, ${90 + r() * 50}, 0.5)`;
      g.fillRect(r() * W, r() * H, 1 + r() * 3, 1 + r() * 2);
    }
    g.fillStyle = '#c9d2e6';
    for (let x = 4; x < W; x += 16) { g.fillRect(x, 6, 3, 3); g.fillRect(x, H - 9, 3, 3); }
    g.fillStyle = 'rgba(0, 0, 0, 0.5)';
    g.fillRect(0, H / 2 - 1, W, 2);
  }
  return canvasTexture(c, true);
}

/** Banded, scuffed paint for the conduits on the wall, with warning stripes. */
export function conduitTexture(kit: Kit): THREE.CanvasTexture {
  const W = 64;
  const H = 256;
  const r = rand(43);
  const c = kit.canvas2d(W, H);
  const g = c.getContext('2d');
  if (g) {
    g.fillStyle = '#5a3a6e';
    g.fillRect(0, 0, W, H);
    for (let y = 0; y < H; y += 64) {
      for (let i = 0; i < 8; i += 1) {
        g.fillStyle = i % 2 === 0 ? '#e8b020' : '#16121c';
        g.fillRect(0, y + i * 3, W, 3);
      }
      g.fillStyle = '#2a2232';
      g.fillRect(0, y + 30, W, 4);
    }
    for (let i = 0; i < 500; i += 1) {
      g.fillStyle = `rgba(${20 + r() * 40}, ${15 + r() * 30}, ${25 + r() * 40}, 0.5)`;
      g.fillRect(r() * W, r() * H, 1 + r() * 2, 1 + r() * 4);
    }
    const shade = g.createLinearGradient(0, 0, W, 0);
    shade.addColorStop(0, 'rgba(255, 255, 255, 0.18)');
    shade.addColorStop(0.5, 'rgba(255, 255, 255, 0)');
    shade.addColorStop(1, 'rgba(0, 0, 0, 0.3)');
    g.fillStyle = shade;
    g.fillRect(0, 0, W, H);
  }
  return canvasTexture(c, true);
}

/** Running water: bright ripple lines on dark, to be scrolled along the floor. */
export function waterTexture(kit: Kit): THREE.CanvasTexture {
  const W = 128;
  const H = 256;
  const r = rand(53);
  const c = kit.canvas2d(W, H);
  const g = c.getContext('2d');
  if (g) {
    g.fillStyle = '#0c2236';
    g.fillRect(0, 0, W, H);
    for (let i = 0; i < 70; i += 1) {
      const x = r() * W;
      const y = r() * H;
      const len = 6 + r() * 26;
      g.strokeStyle = `rgba(${120 + r() * 80}, ${200 + r() * 55}, 255, ${0.25 + r() * 0.5})`;
      g.lineWidth = 1 + r() * 1.5;
      g.beginPath();
      g.moveTo(x, y);
      g.quadraticCurveTo(x + (r() - 0.5) * 8, y + len / 2, x + (r() - 0.5) * 4, y + len);
      g.stroke();
    }
  }
  return canvasTexture(c, true);
}

/** Street-grate slots in a kerb inlet: light where the sky shows through, white on black. */
export function inletTexture(kit: Kit): THREE.CanvasTexture {
  const W = 128;
  const H = 64;
  const c = kit.canvas2d(W, H);
  const g = c.getContext('2d');
  if (g) {
    g.fillStyle = '#000000';
    g.fillRect(0, 0, W, H);
    for (let x = 10; x < W - 8; x += 14) {
      const grd = g.createLinearGradient(0, 8, 0, H - 8);
      grd.addColorStop(0, '#9aa4b8');
      grd.addColorStop(0.5, '#ffffff');
      grd.addColorStop(1, '#9aa4b8');
      g.fillStyle = grd;
      g.fillRect(x, 8, 7, H - 16);
    }
  }
  return canvasTexture(c, true);
}

/** A beam of light: bright at the top (v = 1), fading to nothing at the floor, soft at the sides. */
export function shaftTexture(kit: Kit): THREE.CanvasTexture {
  const W = 64;
  const H = 128;
  const r = rand(61);
  const c = kit.canvas2d(W, H);
  const g = c.getContext('2d');
  if (g) {
    const grd = g.createLinearGradient(0, 0, 0, H);
    grd.addColorStop(0, '#ffffff');
    grd.addColorStop(0.55, '#5a5a5a');
    grd.addColorStop(1, '#000000');
    g.fillStyle = grd;
    g.fillRect(0, 0, W, H);
    // Dust in the beam: darker streaks so it is not a flat cone.
    for (let i = 0; i < 14; i += 1) {
      g.fillStyle = `rgba(0, 0, 0, ${0.2 + r() * 0.35})`;
      g.fillRect(r() * W, 0, 1 + r() * 4, H);
    }
  }
  return canvasTexture(c, false);
}

/** Bright dashes with dim gaps, wrapped around a ring so its turning shows. */
export function dashTexture(kit: Kit): THREE.CanvasTexture {
  const W = 256;
  const H = 16;
  const c = kit.canvas2d(W, H);
  const g = c.getContext('2d');
  if (g) {
    g.fillStyle = '#3a6a58';
    g.fillRect(0, 0, W, H);
    g.fillStyle = '#ffffff';
    for (let x = 0; x < W; x += 32) g.fillRect(x, 0, 22, H);
  }
  return canvasTexture(c, true);
}
