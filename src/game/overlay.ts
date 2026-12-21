// What the game draws on the kit's HUD canvas: a dark edge that tightens with
// speed, the multiplier popping up when a ring is threaded or a grate grazed,
// an edge light in the colour of whatever just happened, and a flash on a crash. Placed every frame from kit.hud.layout(): only inside `free`, the part
// of the view the kit's own display leaves alone, with a margin of our own.
import type { HudLayout } from '../platform/kit/types';

export interface OverlayState {
  /** 0 to 1: how far the speed has risen. */
  pace: number;
  multiplier: number;
  /** 1 when a ring was just threaded, falling to 0. */
  pop: number;
  /** 1 when the marble just crashed, falling to 0. */
  crash: number;
  /** A short line under the pop ("Ring missed"), or empty. */
  word: string;
  /** The colour of the line, a CSS colour. */
  wordColor: string;
  /** The edge light: "r, g, b" and how strong it is now, 0 to 1. */
  tint: string;
  tintLevel: number;
  reducedMotion: boolean;
}

const FONT_BIG = '700 32px system-ui, -apple-system, Segoe UI, sans-serif';
const FONT_SMALL = '600 16px system-ui, -apple-system, Segoe UI, sans-serif';

export function clearOverlay(canvas: HTMLCanvasElement): void {
  const ctx = canvas.getContext('2d');
  if (ctx) ctx.clearRect(0, 0, canvas.width, canvas.height);
}

export function drawOverlay(canvas: HTMLCanvasElement, layout: HudLayout, s: OverlayState): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const w = canvas.width;
  const h = canvas.height;
  ctx.clearRect(0, 0, w, h);

  // The edge of the view darkens as the run speeds up, pulling the eye to the middle.
  const edge = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * (0.42 - s.pace * 0.1), w / 2, h / 2, Math.hypot(w, h) * 0.56);
  edge.addColorStop(0, 'rgba(4, 2, 12, 0)');
  edge.addColorStop(1, `rgba(4, 2, 12, ${(0.35 + s.pace * 0.25).toFixed(3)})`);
  ctx.fillStyle = edge;
  ctx.fillRect(0, 0, w, h);

  // A glow from the edges in the colour of what just happened (green ring, magenta graze, white gear).
  if (s.tintLevel > 0.01 && !s.reducedMotion) {
    const glow = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.3, w / 2, h / 2, Math.hypot(w, h) * 0.6);
    glow.addColorStop(0, `rgba(${s.tint}, 0)`);
    glow.addColorStop(1, `rgba(${s.tint}, ${(s.tintLevel * 0.32).toFixed(3)})`);
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, w, h);
  }

  if (s.crash > 0.01 && !s.reducedMotion) {
    ctx.fillStyle = `rgba(255, 80, 60, ${(s.crash * 0.35).toFixed(3)})`;
    ctx.fillRect(0, 0, w, h);
  }

  // The pop sits in the upper middle of the free area.
  if (s.pop <= 0.01 && s.word === '') return;
  const free = layout.free;
  const margin = 12;
  const left = free.left + margin;
  const right = free.right - margin;
  const top = free.top + margin;
  const bottom = free.bottom - margin;
  if (right - left < 80 || bottom - top < 60) return;
  const cx = (left + right) / 2;
  const cy = top + Math.min(90, (bottom - top) * 0.22);
  ctx.save();
  ctx.beginPath();
  ctx.rect(left, top, right - left, bottom - top);
  ctx.clip();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  if (s.pop > 0.01) {
    const grow = s.reducedMotion ? 1 : 1 + (1 - s.pop) * 0.25;
    ctx.globalAlpha = Math.min(1, s.pop * 1.6);
    ctx.font = FONT_BIG;
    ctx.translate(cx, cy);
    ctx.scale(grow, grow);
    ctx.lineWidth = 5;
    ctx.strokeStyle = 'rgba(6, 4, 20, 0.85)';
    ctx.strokeText(`x${s.multiplier}`, 0, 0);
    ctx.fillStyle = '#7dffc8';
    ctx.fillText(`x${s.multiplier}`, 0, 0);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
  }
  if (s.word !== '') {
    ctx.globalAlpha = 1;
    ctx.font = FONT_SMALL;
    ctx.lineWidth = 4;
    ctx.strokeStyle = 'rgba(6, 4, 20, 0.85)';
    ctx.strokeText(s.word, cx, cy + 34);
    ctx.fillStyle = s.wordColor;
    ctx.fillText(s.word, cx, cy + 34);
  }
  ctx.restore();
}
