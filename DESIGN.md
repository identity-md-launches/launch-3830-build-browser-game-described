# Gutter Ball: design

Gutter Ball is a 3D arcade game on the template's platform kit. The kit draws the menus (title,
pause, settings, controls, end screen) and the HUD pieces in `src/platform/shell.css`, which is
protected. The game supplies the world, a theme of three colours, the HUD values and its own
drawing on the HUD canvas. Every value below comes from the source in `src/game`.

## Colour tokens

| Role | Value | Where |
| --- | --- | --- |
| Accent (kit buttons, meter fill, objective bar) | `#3ef2ff` | `src/game/index.ts`, `theme.accent` |
| Ink (kit text) | `#eef4ff` | `theme.ink` |
| Surface (kit panels) | `#0b0818` | `theme.surface` |
| Fog and background | `#07040f`, FogExp2 density 0.02 (0.026 on low quality) | `index.ts` setup |
| Drain neon | emissive hue starts at HSL 0.52 (cyan) and turns a full cycle every 1600 m; intensity 0.75 | `tube.ts`, `index.ts` `animate` |
| Drain concrete | `#2a2f3d` with grain, seams `rgba(8,9,14,0.9)`, wet streak `rgba(40,90,130,0.45)` | `textures.ts` `pipeTextures` |
| Grate (hazard: steer round) | metal `#58606e`, glowing bars `#ff5a1f`, haze `#ff3d1a` at 0.12 | `hazards.ts` |
| Gap edge (hazard: jump) | `#ffc21a` | `hazards.ts` `edgeMaterial` |
| Ring, waiting | `#40ffb0`, pulsing | `hazards.ts` |
| Ring, threaded | warm gold (1, 0.9, 0.4) flaring out | `hazards.ts` `animate` |
| Ring, missed | dull red (0.5, 0.1, 0.15) | `hazards.ts` `animate` |
| Marble | glass `#1b2a6b` to `#2f57d8`, bands `#ffe14d`, `#ff3fa4`, `#5ff6ff`; light `#7fc8ff` | `textures.ts`, `marble.ts` |
| Multiplier pop | fill `#7dffc8`, outline `rgba(6,4,20,0.85)` 5 px | `overlay.ts` |
| Notice under the pop | fill `#ffd6e4`, same outline 4 px | `overlay.ts` |
| Crash flash | `rgba(255,80,60,0.35)` fading, off with reduced motion | `overlay.ts` |

Each kind of thing has its own colour: orange grates, amber gap edges, green rings. Every state
change also comes with text or sound, so no state is shown by colour alone: the multiplier
counter, the "Ring missed: back to x1" notice and the sound effects.

## Typography

- Kit screens and HUD: the kit's own sans stack and scale in `shell.css`. The probe counted one
  family (`ui-sans-serif`), weights 500, 700 and 800, and four sizes per width.
- Game overlay (`overlay.ts`): `system-ui` at two sizes only. `700 32px` for the multiplier pop
  and `600 16px` for the notice line. Both are centred, with a dark outline so they read over the
  moving scene.
- Copy: the title is "Gutter Ball". The tagline is one plain line ("A marble in a neon storm
  drain, and no brakes"), and the briefing is three sentences (45 words) that say what to do.

## Components

- **Title, pause, settings, controls and end screens**: the kit's. The game supplies the title,
  tagline, briefing, theme and one action name (`Jump`). The end screen gets a title in the
  game's words ("Smashed on the grate" or "Down the drain"), one sentence of reason, and six result
  lines: distance, best distance, top speed, rings threaded, best multiplier and time.
- **HUD**: the objective ("Roll as far as you can", then "Beat your best: N m"), the `Speed`
  meter (0 to 1 as the speed rises), and three counters: `Distance`, `Multiplier`, `Score`.
  Short notices go through `kit.hud.say`.
- **Overlay** (`overlay.ts`): a radial edge darkening that tightens with speed, the `xN` pop when
  a ring is threaded (grows 25% as it fades, and does not grow with reduced motion), and the crash
  flash.
- **World**: the curved drain mesh (`tube.ts`), grates, gap edges and rings (`hazards.ts`), the
  marble with its light and shadow (`marble.ts`), and drips and sparks (`particles.ts`).

## Spacing and layout

- The overlay draws only inside `kit.hud.layout().free`, read every frame, with a 12 px margin
  and a clip to that rectangle. The pop sits `min(90px, 22% of the free height)` below the top of
  the free area, and the notice sits 34 px under it. If the free area is narrower than 80 px or
  shorter than 60 px, the pop is not drawn.
- The edge darkening and crash flash cover the whole view and have no text in them.

## Responsive behaviour

- The kit's three layouts are `wide` (desktop or tablet), `upright` (phone held upright) and
  `short` (phone on its side). It moves its own pieces between them. The overlay follows `free`,
  so it never sits under the objective, meters, counters, pause button or Jump button.
- Touch: the kit shows a move stick (steer with x), drag to look (also steers), a `Jump`
  button and pause. Keyboard: A/D or the left and right arrows steer, Space jumps, and the
  mouse steers by look. Controller: the left stick steers and A jumps.
- The camera turns with the marble, so the wall under it is always at the bottom of the screen.
  The field of view widens from 70 to 86 degrees as the speed rises.
- Quality: low drops the bloom and shadows, draws fewer drain rings (120 instead of 160 or 190)
  and fewer segments (32 instead of 48), and makes fewer particles. Behind the title the glow pass
  is skipped.
- Reduced motion: no camera shake, no crash flash, and no growing pop.
