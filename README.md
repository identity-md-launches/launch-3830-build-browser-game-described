# Gutter Ball

Steer a marble down an endless neon storm drain, under a thunderstorm, that shifts up a gear
every few seconds. Dodge grates and turning sweepers, jump gaps, and thread rings or graze grates
close to raise the multiplier. One crash ends the run, so go further than your best.

This is stage 3 of 3: finish. Stage 1 made the world and the core loop. Stage 2 added gears, the
graze-and-chain multiplier, sweepers, the saved best and the difficulty option. Stage 3 adds the
storm and the drain's furnishing (ribs with running lights, conduits, a flowing stream, street
inlets with beams of light and rain, lightning and thunder), surface maps and reflections, an
ambience bed under the music, the best distance in the objective, and a fix for false crashes on
landing at low frame rates. The game is in `src/game`:
- `index.ts`: the run, the camera, the storm, the HUD and the feedback.
- `rules.ts`: the difficulties, gears, chain and points.
- `path.ts`: the drain's curve.
- `tube.ts`: the drain's wall, with real holes for the gaps.
- `scenery.ts`: ribs, conduits, the stream, the inlets, their beams and rain.
- `hazards.ts`: grates, sweepers, gaps, rings and the patterns they are laid in.
- `marble.ts`, `textures.ts`, `audio.ts`, `overlay.ts` and `particles.ts`.

`src/game/items.json` is `{ "items": [] }`. Nothing is sold, priced or locked, no file calls
`kit.owns`, and there is no `resume()` or `preview`. See [DESIGN.md](DESIGN.md) for the tokens,
type, components and responsive behaviour.

## Install, preview and rebuild

```bash
npm ci                      # install the locked dependencies
npm run dev                 # play it locally with hot reload
npm run build               # the publisher's source check, then vite build into dist/
node tools/share-meta.mjs   # add title, description, favicon, og:title and og:image to dist/index.html
npx vite preview            # serve the finished dist/ to check the export
```

`dist/` is committed with relative asset URLs (`base: './'`), so it works from any static host
or gateway subpath. The root `index.html` is protected platform code, so the share metadata is
added to the built `dist/index.html` by `tools/share-meta.mjs`. The publisher rebuilds the
game from `src/game` with its own platform files.

## How it plays

- **Steer** around the drain's wall with A/D, the arrow keys, mouse look, the touch stick or
  drag, or the controller's stick. The wall pulls the marble back toward the bottom, and the bends
  throw it outward harder as the speed rises. Steering quickens a little with each gear, up to
  4.6 rad/s.
- **Jump** (Space, the touch Jump button, or controller A) over gaps. Jump is the only declared
  action. Its input is buffered for 0.14 s, with a 0.1 s grace after you leave the edge.
- **Grates** (orange, still) end the run if you touch them. **Sweepers** (magenta) are grates that
  turn around the wall at 0.9 to 2.2 rad/s. You cannot just pick a lane past them: you time a
  window, and when one turns through the open half of a half-shut wall, the lane you need moves.
  They start in gear 3 on Mid, gear 5 on Easy and gear 2 on Hard. **Gaps** (amber edges) drop you
  out of the drain. **Rings** (green) add +1 to the multiplier. Missing one drops it to x1.
- **Risk for reward**: pass a grate or a sweeper with less than 0.55 m of wall to spare for a
  **graze**: +1 multiplier (up to x12) and 30 points times the multiplier. A ring is worth 50
  times the multiplier. The multiplier holds only for the `Multiplier hold` meter (7 s on Mid). Each
  ring or graze refills it. When it runs out the multiplier drops by one, so a high multiplier
  means riding close to the grates.
- **Speed** climbs in gears: a new gear every 15 s on Mid (18 s Easy, 12 s Hard), announced with
  its speed. Each gear is faster than the last, with no top (`gearSpeed` in `rules.ts`: 16, 20,
  24, 27... m/s on Mid, 51 m/s at 3 minutes, 70 m/s at 5). The room between patterns shrinks until
  gear 9.
- **Score** is metres travelled times the multiplier, plus ring and graze points. The best score
  is saved with `kit.store` (`bestScore`, and `bestDistance` for the end screen). It is shown in
  play as the `Best` counter beside `Score`, and kept across Play again.
- **Level** on the title screen: `Mid` (default), `Easy` (13 m/s start, smaller gears, longer
  gears, more room, sweepers later, 9 s hold), `Hard` (19 m/s start, bigger and shorter gears,
  less room, sweepers from gear 2, 5 s hold).

- **The storm**: rain falls through the street inlets in the roof and the rain hiss grows as you
  pass under one. Lightning flares through them every 7 to 19 s and thunder follows. The stream
  down the floor throws spray when you roll in it, and a landing in it splashes.
- **Best distance**: after a first run the objective reads "Beat your best: N points, M m", and a
  notice says "Past your best: M m" when you roll past it.

## Validation (stage 3, recorded on this machine)

Headless Chromium 161 from Playwright 1.x, run against the built `dist/` from a small static
server in the test script, with WebGL in software (SwiftShader). The scripts lived in
`test/scratch/`, which is not submitted.

| Check | Command | Result |
| --- | --- | --- |
| Typecheck | `npx tsc --noEmit -p .` | passed, no errors |
| Source check + production build | `npm run build` | `source check: src/game is clean (12 files)`, then vite built `dist/index.html`, one CSS and one JS bundle (776 kB, 210 kB gzipped) |
| Share metadata | `node tools/share-meta.mjs` | title, description, favicon, og:title and og:image in `dist/index.html` |
| Wide 1280x720, keyboard | Play, hold ArrowLeft 0.5 s, Space | steered to -32 degrees, jumped (height 0.78 at the sample), then crashed into the first grate with no further input: "Smashed on the grate", 95 m, score 226, end screen with Play again |
| Upright phone 390x844, touch | Play, pointer down/up on the kit's `Jump` button | jumped (0.98 at the sample), `device` read `touch`; the run ended through `kit.end` |
| Phone on its side 844x390, touch | same, after 1.2 s of play | jump peaked at 1.43 m, `device` read `touch` |
| Controller (simulated through `getGamepads`), 1280x720 | left stick right 0.7 s, then A | steered 0 to 16 degrees, `device` read `gamepad`; five jumps alternating A and Space all peaked at 1.43 to 1.47 m |
| Play again | click `Play again` on the end screen | new run from 0 m, `Best` kept at 226 |
| Reduced motion (`prefers-reduced-motion: reduce`) | wide run | played and ended normally, no errors |
| Errors and network | console, page errors and requests in every run above | no errors and no request outside the page's own files. One console warning each run: `PCFSoftShadowMap has been removed`, from the kit's renderer setup in `src/platform`, which this job may not change |
| Scene load | triangles counted per frame by wrapping the WebGL draw calls | about 79,000 to 81,000 triangles a frame in play (drain, ribs, conduits, stream, beams, hazards, the shadow pass and bloom) |
| Frame rate | frames counted per second while playing | 5.3 to 5.9 fps at 1280x720, 9.5 at 390x844, 11 at 844x390, all **in software rendering** on this machine; this says nothing about a GPU |
| Design probe | `node .imd/reads/skills/design-critic/scripts/taste.mjs --out test/scratch/taste` | 14 of 16 passed: render, layout, targets, contrast, eyebrows, type-sizes, type-faces, glyphs, slogans, repetition, copy-budget (54 words of prose at 390, bar 60), chrome, motion, share. **casing** and **tracking** fail on the kit's uppercase, letter-spaced title, tagline, label and buttons (`src/platform/shell.css`), which this job may not change. The 390 screenshot shows the title, briefing, Level choice and Play button on the first screen |

Screenshots checked: title, play and end screen at 1280x720, 390x844 and 844x390. The game's
own overlay (the `xN` pop and its line) sits in `layout.free` and clear of the objective,
counters, meters, pause and Jump button in each one; nothing is cut off.

### Bug found and fixed in play

At a low frame rate (the kit's longest step is 1/20 s) a normal landing on solid floor could
carry the marble more than 0.2 m below the floor in one step, and the game called it "You came
down short and clipped the far lip of a gap" 2 s into a run with no gap near. A landing is now a
landing however deep the step went, unless the marble had already sunk below the floor while over
a hole (`sunk`, `src/game/index.ts`). After the fix the same controller run went on to the first
grate as expected.

### Better Interface review (six domains)

Scope: the title screen, play HUD, overlay and end screen at 1280x720, 1440 and 320 (probe),
390x844 and 844x390. The kit owns the menus and the HUD markup, so changes there are out of
scope.

- **Accessibility (checked)**: native kit buttons and focus ring unchanged. Reduced motion now also
  turns lightning into a slow, dim swell (`src/game/index.ts`, `animate`), on top of the stage 2
  list (no shake, lean, FOV kick, edge light, crash flash or growing pop). No state is shown by
  colour alone. Not performed: a screen-reader session and a controller on real hardware.
- **Layout (checked)**: the overlay is placed from `kit.hud.layout().free` every frame and clipped
  to it; the probe found no overflow at 320, 390 or 1440.
- **Writing (checked)**: the briefing now says where you are and how a run ends in the creator's
  terms ("go further than your best"). The objective gives both bests to beat. Notices name the
  number ("Past your best: 95 m").
- **Typography (checked)**: the overlay keeps two sizes (32 and 16 px). The kit's caps and
  tracking remain a protected-kit limitation.
- **Colours (checked)**: probe contrast passed. Each hazard keeps its own hue; the new scenery
  stays in blues, purples and steel so the orange, magenta, amber and green hazards still stand
  out (stream emissive lowered from 0.55 to 0.4 after the first screenshots, because it read as a
  bright panel).
- **UI (checked)**: every action and event answers in light, motion and sound; the storm and the
  stream add answers of their own (splash, spray, rain under inlets).

Findings and fixes (stage 3):
1. HIGH. False "clipped the far lip" crash on landing at low frame rates. Fixed (see above).
2. MEDIUM. The creator's goal is "beat your best distance", but play only showed the best score.
   The objective now shows both, and passing the best distance is announced.
3. LOW. The stream's glow was too strong and read as a flat blue panel. Lowered.
4. Not fixable here: casing and tracking in the kit CSS.

Limitations:
- Frame rate on a real mid-range laptop was not measured: this machine has no GPU, and software
  WebGL ran at 5 to 12 fps. The work per frame is small (about 80,000 triangles, one shadow map,
  half-resolution bloom), and the kit lowers the drawing resolution if the frame rate stays low.
- Because of that software frame rate (and the kit's 1/20 s step cap) no browser run got past
  gear 1, so gear-ups, sweepers, grazes and lightning were checked by reading the code, not seen
  on screen in a later gear.
- Sound was not listened to; it was built and runs without errors.
- `kit.store` saves through the host page. In a standalone tab the best lasts across Play again,
  but not across a reload.
- og:image is an inline SVG data URI (no image files may be added), and some link unfurlers will
  not show it.

Status: complete for stage 3, with the limits above.

---

# Tokies game template

A Vite + Three.js starting point for the browser games that launch on Tokies.
A game built on it runs in a sandboxed frame with no network, generates everything
it shows and plays in the browser, and works on keyboard and mouse, touch and controller.

One kit serves every kind of game. The brief of each job says which kind it is building
(an adventure, an arcade game, a joke game, a puzzle, a calm place, or whatever its
creator described) and with that how long a run is, how it ends and what it is scored on.

The sample game is Lamplight: a lamplighter crossing a fogbound ruin at night.

## Run it

```bash
npm install
```

```bash
npm run dev
```

```bash
npm run build
```

`npm run build` first reads `src/game` the way the publisher will (`scan/check.mjs`) and
stops, naming the file, the line and the reason, if the publisher would refuse the source.
`npm run check` runs that reading alone. It takes a few seconds and uses no network.

## How it is split

- `src/platform/kit` is the platform kit. It owns the renderer, the frame loop, all
  input, the title, pause, settings, controls and end screens, the audio output and
  saved settings. It is read-only.
- `src/game` is the game: the world, the play, the look and the sound, plus
  `items.json`, the list of its items (empty for a new game). It is the only folder
  a build may change.
- `src/platform/kit/types.ts` is the contract between the two.
- `scan` is the publisher's reading of the source, for the build to run first. It is
  read-only, and the publisher runs its own copy whatever is here.
- `examples/items/src/game` is not part of any build. It holds the three files of the
  sample game that differ once it has items (`index.ts`, `robot.ts`, `items.json`),
  with every place items touch marked `ITEMS`, for a later items job to read. To run
  it, copy the three over `src/game`.

## Rules for anyone building on this

Read [TEMPLATE_RULES.md](TEMPLATE_RULES.md) first. In short:

- Change only `src/game/**`. Everything else is replaced with the original before
  the game is built and published, so edits elsewhere are thrown away.
- No asset files. Geometry, textures and sound are generated in code.
- No wallet access, no network requests, no links out, no storage, no new
  dependencies, no engine plumbing of its own. Games that try are rejected.
- The job's brief sets the shape of a run: how long it lasts, how it ends, and what
  happens to a player who does nothing. Where a brief says nothing, the shape is the
  sample's: 3D, a goal that can be won and lost, 3 to 8 minutes, and a player who does
  nothing loses within two minutes.
- A new game has no items: `src/game/items.json` is an empty list and nothing in
  the game is sold, locked or held back. Items (skins, perks, one paid continue)
  come only from a later items job, which is given the list. The host page sells
  them; the game only asks `kit.owns(id)` and handles `resume()`. The game is always
  fully playable with no item owned, and items never pay anything back.
- The source is read by machine before a game is shown: no page globals, no member
  looked up by a computed name, no `any`, no shader uniform set through
  `pass.uniforms` or `material.uniforms`, plain ASCII outside comments.
  TEMPLATE_RULES.md has the list, and `npm run build` runs the same reading.
- The game is scored for quality on the lines its brief names (for an adventure:
  world, play, feel, sound, presentation, fit) and must reach the bar on every one.
