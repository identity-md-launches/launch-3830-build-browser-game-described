# Gutter Ball

Steer a marble down an endless neon storm drain that twists and keeps speeding up. Steer around
grates, jump gaps and thread rings to raise your multiplier. One crash ends the run, so beat
your best distance.

This is stage 1 of 3: the world and the core loop. You can play it from Play to the end screen.
The game is in `src/game`, made of `index.ts` (the run rules and camera), `path.ts` (the
drain's curve), `tube.ts` (the drain's wall, with real holes for gaps), `hazards.ts` (grates,
gaps, rings and the patterns they are laid in), `marble.ts`, `textures.ts`, `audio.ts`,
`overlay.ts` and `particles.ts`. `src/game/items.json` is still `{ "items": [] }`. See
[DESIGN.md](DESIGN.md) for the tokens, type, components and responsive behaviour.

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
  drag, or the controller's stick. The camera turns with the marble. The wall pulls the marble
  back toward the bottom, and the bends throw it outward harder as the speed rises.
- **Jump** (Space, the touch Jump button, or controller A) over gaps in the floor. Jump input is
  buffered for 0.14 s, with a 0.1 s grace after you leave the edge.
- **Grates** (glowing orange lattices) end the run if you touch them, and you cannot jump them.
  **Gaps** (amber edges) drop you out of the drain. **Rings** (green) add +1 to the multiplier,
  up to x9. Missing a ring resets it to x1.
- **Speed** starts at 16 m/s and never stops rising (`speedAt` in `index.ts`). The patterns get
  closer together and harder over the first two minutes. Score is metres travelled times the
  multiplier. The kit keeps the best score, and the game stores the best distance with `kit.store`.
- If you do nothing, the run ends after about 5 s of play: the opening grate covers the bottom
  of the drain, and a gap across the whole floor follows it.

## Validation (stage 1, recorded on this machine)

| Check | Command | Result |
| --- | --- | --- |
| Typecheck | `npx tsc --noEmit -p .` | passed, no errors |
| Source check + production build | `npm run build` | `source check: src/game is clean (10 files)`, then vite built `dist/index.html`, one CSS and one JS bundle (about 750 kB, 203 kB gzipped) |
| Share metadata | `node tools/share-meta.mjs` | title, description, favicon, og:title and og:image are in `dist/index.html` |
| Idle run (Playwright, headless Chromium with SwiftShader, 960x540) | scratch script: click Play, press nothing | run ended through `kit.end` after 5.2 s of game time at 93 m (hit the opening grate); `progress` never went down; no console or page errors; the end screen and best distance showed |
| Phone run (390x844, touch) | same, with touch | the title screen shows the name, the one-line description and Play on the first screen; the run reached the end screen after 6.2 s of game time |
| Keyboard input | hold ArrowLeft, then D, then Space | angle went from 1 to -78 degrees, then to +71; the jump peaked at 1.43 m |
| Touch input | pointer down/up on the kit's Jump button | the jump peaked at 1.48 m; `device` read `touch` |
| Side-on phone (844x390, touch) | screenshot during play | the HUD and the Jump button do not overlap the overlay |
| Design probe | `node .imd/reads/skills/design-critic/scripts/taste.mjs --out test/scratch/taste` | 14 of 16 passed: render, layout, targets, contrast, eyebrows, type-sizes, type-faces, glyphs, slogans, repetition, copy-budget (45 words at 390), chrome, motion, share. **casing** and **tracking** failed on the kit's uppercase, letter-spaced title, tagline and buttons (`src/platform/shell.css:42` and nearby), which this job may not change |

### Better Interface review (six domains)

Scope: the title screen, play HUD, overlay and end screen at 960x540, 1440 (probe), 390x844 and
844x390. The kit owns the menus and HUD markup, so its fixes are out of scope.

- **Accessibility (checked)**: the kit's buttons are native, with a visible focus ring (seen on
  Play in the 390 screenshot). Reduced motion turns off the shake, the crash flash and the growing
  pop (`src/game/index.ts:127-128`, `src/game/overlay.ts:42`, `src/game/overlay.ts:65`). State is
  never shown by colour alone. Not performed: a screen-reader session, and a controller on real
  hardware.
- **Layout (checked)**: the overlay stays inside `layout.free` with a margin and a clip
  (`src/game/overlay.ts`). The probe found no overflow at 320, 390 or 1440.
- **Writing (checked)**: the tagline was three fragments ending in full stops ("One marble. One
  storm drain. No brakes."), a slogan stack. It is now one plain line (`src/game/index.ts:444`).
  The briefing used "Steer" twice; it now starts with "Roll down...". End-screen copy names the
  cause of each crash.
- **Typography (checked)**: the overlay uses two sizes. The kit's scale uses four sizes per
  width. Caps and tracking on the kit's headings and buttons are a remaining limitation of the
  protected kit.
- **Colours (checked)**: the probe measured all solid-background text at 4.5:1 or better. Text
  over the WebGL canvas (12 boxes) was not measured; overlay text has a dark outline for that.
- **UI (checked)**: rings have three visible states (waiting, threaded, missed). Each hazard kind
  has its own colour and shape.

Findings and fixes:

1. HIGH. Hazards stayed hidden after leaving the title screen, because the idle state hid them and
   a new run did not show them again. Fixed at `src/game/index.ts:242`, and confirmed in the run
   screenshot (a ring and a grate are visible).
2. MEDIUM. The neon strips and the marble light washed the view out to white under bloom. Fixed:
   drain emissive 1.6 to 0.75 (`src/game/tube.ts:70`), narrower strips
   (`src/game/textures.ts:89`), bloom strength 0.75 to 0.55 (`src/game/index.ts:260`), marble
   light 22 to 7 and moved off the wall (`src/game/marble.ts:35`, `src/game/index.ts:182`).
3. MEDIUM. The tagline was a slogan stack. Fixed, see Writing above.
4. LOW. The title screen was too slow to screenshot in headless Chromium. The glow pass is now
   skipped behind the title (`src/game/index.ts:254`), and the probe renders.
5. Not fixable here: the kit CSS uses caps and tracking (`src/platform/shell.css:22`, `:24`,
   `:28`, `:42`, `:43`).

Limitations: headless Chromium renders WebGL in software here at about 1.5 game updates a second.
So the 30 fps target at 1280x720 was not measured, and no full skilled run was automated past the
first gap. Sound was not listened to; the kit's analyser reported a signal (`audioPeak` 0.12)
during play. og:image is an inline SVG data URI, because no image files may be added, and some
link unfurlers will not show it. Status: complete for stage 1, with the limits above.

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
