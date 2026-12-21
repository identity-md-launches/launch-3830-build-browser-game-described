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
| Sweeper grate (hazard: turns around the wall, time it) | metal `#6a5878`, glowing bars `#ff2fd0` pulsing faster, haze `#ff2fd0` at 0.16 | `hazards.ts` `sweepMaterial` |
| Marble light at rest / ring / graze / gear / jump | `#7fc8ff` / `#40ffb0` / `#ff2fd0` / `#ffffff` / `#ffe14d`, intensity 7 rising to 23 on a flash | `index.ts` `LIGHT_*`, `light()` |
| Edge light (overlay) | `rgba(r,g,b,0.32 x level)` in the colour of the event: ring `64,255,176`, graze `255,47,208`, gear `200,245,255`, jump `255,225,77`, missed ring `255,80,60` | `overlay.ts`, `index.ts` |
| Notice colours under the pop | ring `#9dffd6`, graze `#ffa8f2`, other `#ffd6e4` | `index.ts` `say()` |
| Gap edge (hazard: jump) | `#ffc21a` | `hazards.ts` `edgeMaterial` |
| Ring, waiting | `#40ffb0`, pulsing | `hazards.ts` |
| Ring, threaded | warm gold (1, 0.9, 0.4) flaring out | `hazards.ts` `animate` |
| Ring, missed | dull red (0.5, 0.1, 0.15) | `hazards.ts` `animate` |
| Marble | glass `#1b2a6b` to `#2f57d8`, bands `#ffe14d`, `#ff3fa4`, `#5ff6ff`; light `#7fc8ff` | `textures.ts`, `marble.ts` |
| Multiplier pop | fill `#7dffc8`, outline `rgba(6,4,20,0.85)` 5 px | `overlay.ts` |
| Notice under the pop | fill `#ffd6e4`, same outline 4 px | `overlay.ts` |
| Crash flash | `rgba(255,80,60,0.35)` fading, off with reduced motion | `overlay.ts` |
| Stream on the floor | ripples on `#0c2236`, tint `#6aa8d8` at 0.72 opacity, emissive `#2a8cff` at 0.4, roughness 0.08 | `scenery.ts`, `textures.ts` `waterTexture` |
| Steel ribs | `#3b4150` steel with rust flecks and `#c9d2e6` rivets, tint `#b8c0d8`, metalness 0.75 | `scenery.ts`, `textures.ts` `ribTexture` |
| Rib running lights | the drain neon's hue at the rib, brightness `0.35 + 1.6 x wave^2` chasing forward | `scenery.ts` `update` |
| Conduits | purple `#5a3a6e` paint, `#e8b020` / `#16121c` warning bands | `textures.ts` `conduitTexture` |
| Street inlets and light shafts | slots lit `#9fb8ff`, beam `#6f94ff` at 0.2 opacity, additive; both go white in lightning | `scenery.ts` |
| Sky light (hemisphere) | `#5a6890` over `#120a1c`, 0.9, up to 3.1 in a lightning strike | `index.ts` `sky` |
| Spray and rain | spray (0.45, 0.9, 1.8), rain (0.55, 0.75, 1.3), additive points | `index.ts` `ambient`, `scenery.ts` |
| Past-best-distance notice | `#ffe14d` | `index.ts` |

Each kind of thing has its own colour: orange grates, magenta sweepers, amber gap edges, green rings. Every state
change also comes with text or sound, so no state is shown by colour alone: the multiplier
counter, the "Ring missed: back to x1" notice and the sound effects.

## Typography

- Kit screens and HUD: the kit's own sans stack and scale in `shell.css`. The probe counted one
  family (`ui-sans-serif`), weights 500, 700 and 800, and four sizes per width.
- Game overlay (`overlay.ts`): `system-ui` at two sizes only. `700 32px` for the multiplier pop
  and `600 16px` for the coloured line under it. Both are centred, with a dark outline so they read over the
  moving scene.
- Copy: the title is "Gutter Ball". The tagline is one plain line ("A marble in a neon storm
  drain, and no brakes"), and the briefing is three sentences (46 words) that say where you are,
  what to do and how a run ends ("go further than your best"). The probe counted 54 words of prose
  on the first screen at 390 (its bar is 60).

## Components

- **Title, pause, settings, controls and end screens**: the kit's. The game supplies the title,
  tagline, briefing, theme, one action name (`Jump`) and one option, `Level` (`Mid`, `Easy`,
  `Hard`; Mid is the default). Choice labels are four letters or fewer, because the kit keeps the
  three choices on one row beside the label and longer words ran off a 320 or 390 wide phone. The
  end screen gets a title in the game's words ("Smashed on the grate" or "Down the drain"), one
  sentence of reason with the crash speed and gear, and six result lines: distance (with best
  distance), gear reached and top speed, rings threaded, close grazes, best multiplier and time.
- **HUD** (`index.ts` `hudUpdate`):
  - Objective: "Roll far: rings and close grazes raise the multiplier" on a first run, then "Beat
    your best: N points, M m" (score and distance), then "New best score: keep rolling". It changes only at those moments,
    so the kit does not measure it again every frame.
  - Two meters: `Next gear` (share of the current gear gone) and `Multiplier hold` (time left
    before the multiplier drops by one).
  - Five counters, in order: `Score`, `Best` (the saved best, or the score once it is passed),
    `Multiplier` (`xN`), `Gear`, `Distance`.
  - Notices through `kit.hud.say`: the level and goal at the start, each new gear with its speed,
    and a new best score. The overlay line says "Past your best: M m" once the best distance is
    passed.
- **Overlay** (`overlay.ts`): a radial edge darkening that tightens with speed, an edge light in
  the colour of the last event, the `xN` pop on a ring or a graze (it grows 25% as it fades, but not
  with reduced motion), a coloured line under it ("Ring +100", "Close shave +60", "Chain cooling:
  x2", "Ring missed: back to x1"), and the crash flash.
- **Feedback for each action and hit**: jump: the marble light turns yellow and swells, sparks
  under the marble, a rising tone. Landing: a dust ring, a small shake, a thud. Steering: the view
  leans into the turn. Ring: green light, a burst, a chime. Graze: magenta light, sparks on the
  side of the grate, a scrape, a small shake. Gear up: white light, the drain neon flares, the
  field of view kicks 6 degrees, a rising chord. Crash: shards, red flash, shake.
- **World**: the curved drain mesh (`tube.ts`) with a bump map of grain, seams and rivets and a
  roughness map that is glossy where it is wet and matt on the roof. Steel ribs every 6 m, each
  with a running light that chases on ahead of the marble. Two banded conduits along the upper
  wall. A stream of water down the floor that flows and is cut away over gaps. Street inlets in
  the roof every 46 m, with a beam of storm light and rain falling through them (`scenery.ts`).
  Grates, sweepers, blinking gap edges, and rings that breathe and turn their dashed neon
  (`hazards.ts`). The marble with its light and shadow (`marble.ts`). Marble, grates and rings
  reflect a generated room environment (`RoomEnvironment` through PMREM); the drain does not, so
  it stays dark. Drips, sparks, spray and rain (`particles.ts`).
- **Weather**: every 7 to 19 s lightning shows through the inlets (the beams, the slots, the rib
  lights and the sky light flare, sometimes twice) and thunder follows 0.25 to 1.15 s later.
- **Sound** (`audio.ts`, everything into `kit.audio.out`): always on, a low hum of three detuned
  saws under a slow filter sweep, rain hiss that grows under each inlet, and drips into an echo.
  In play, a drum and bass loop whose tempo follows the speed, with an arpeggio while the
  multiplier is above x1, plus the roll (a wetter tone in the stream) and the rush of air. Effects
  for jump, landing, splash, ring, missed ring, graze, gear, chain cooling, new best, crash, fall,
  thunder and each hazard passed.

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
  and fewer segments (32 instead of 48), fewer rib and conduit segments, less rain, and fewer
  particles. The marble's shadow map is 2048 on high and 1024 on medium. The shadow follows the
  setting when it is changed during play. Behind the title the glow pass is skipped. A frame in play
  draws about 80,000 triangles (counted in headless Chromium).
- Phone counters: upright, the five counters run along the bottom under the meters; on its side
  they sit in the top row beside the objective (both checked in screenshots at 390x844 and
  844x390).
- Reduced motion: no camera shake, no steering lean, no field-of-view kick, no edge light or crash
  flash, and no growing pop. Lightning becomes a slow swell at 30% brightness instead of a flash.
