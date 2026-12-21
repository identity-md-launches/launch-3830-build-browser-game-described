# Gutter Ball

Steer a marble down an endless neon storm drain that twists and shifts up a gear every few
seconds. Dodge grates and turning sweepers, jump gaps, and thread rings or graze grates close to
raise the multiplier. One crash ends the run, so beat your best score.

This is stage 2 of 3: depth. Stage 1 made the world and the core loop. Stage 2 adds gears, the
graze-and-chain multiplier, sweeper grates, a saved best score shown in play, a difficulty option
and an answer in light and motion to every action. The game is in `src/game`:
- `index.ts`: the run, the camera, the HUD and the feedback.
- `rules.ts`: the difficulties, gears, chain and points.
- `path.ts`: the drain's curve.
- `tube.ts`: the drain's wall, with real holes for the gaps.
- `hazards.ts`: grates, sweepers, gaps, rings and the patterns they are laid in.
- `marble.ts`, `textures.ts`, `audio.ts`, `overlay.ts` and `particles.ts`.

`src/game/items.json` is still `{ "items": [] }`. See [DESIGN.md](DESIGN.md) for the tokens,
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

## Validation (stage 2, recorded on this machine)

| Check | Command | Result |
| --- | --- | --- |
| Typecheck | `npx tsc --noEmit -p .` | passed, no errors |
| Source check + production build | `npm run build` | `source check: src/game is clean (11 files)`, then vite built `dist/index.html`, one CSS and one JS bundle (756 kB, 205 kB gzipped) |
| Share metadata | `node tools/share-meta.mjs` | title, description, favicon, og:title and og:image are in `dist/index.html` |
| Idle run (Playwright, headless Chromium, SwiftShader, 960x540) | scratch script: Play, press nothing | ended through `kit.end` after 6.8 s of game time at 95 m, score 226 ("You hit a grate at 58 km/h in gear 1."); `progress` never went down; no console or page errors |
| Play again | click `Play again` on the end screen | back in play in 514 to 961 ms of wall time, even with software WebGL at 8 to 17 fps |
| Best score | HUD after Play again | counters `SCORE:3, BEST:226, MULTIPLIER:x1, GEAR:1, DISTANCE:3 m`, objective `Beat your best score of 226`, meters `Next gear` and `Multiplier hold` |
| Level option | pick Easy, then Hard, then Play | start speed 13 m/s on Easy and 19 m/s on Hard (16 on Mid) |
| Keyboard | hold ArrowLeft, then D, then Space | angle -56 then +144 degrees, jump peaked at 1.57 m |
| Touch (390x844 and 844x390) | pointer down/up on the kit's Jump button | jump peaked at 1.43 m, `device` read `touch`; screenshots show the five counters, two meters and the notice clear of each other and of the Jump button |
| Tuning simulation | scratch Node script: the real `hazards.ts`, `tube.ts` and `rules.ts` with a stub kit, a bot that sees the next two grates, steers and jumps; 24 runs per row | Mid: novice bot (0.45 s reactions, 60% steering) median 23 s; good bot (0.22 s, 90%) median 161 s, p75 249 s. Easy: novice 38 s. Hard: novice 18 s, good 102 s. Every death was a grate or sweeper, the speed was still rising, and grazes and sweepers registered (Mid good bot: 96 grazes and 59 sweepers a run) |
| Design probe | `node .imd/reads/skills/design-critic/scripts/taste.mjs --out test/scratch/taste` | 14 of 16 passed. **layout** first failed: the Level choices "Normal / Gentle / Fierce" ran 74 px off a 320 view and 26 px off a 390 view. Fixed with the labels Mid / Easy / Hard (`src/game/rules.ts:28-30`), measured to end at the panel's edge at 320 and 390, and the probe then passed. **casing** and **tracking** still fail on the kit's uppercase, letter-spaced title, tagline, label and buttons (`src/platform/shell.css:28`, `:58`), which this job may not change |

### Better Interface review (six domains)

Scope: the title screen, play HUD, overlay and end screen at 960x540, 1440 and 320 (probe),
390x844 and 844x390. The kit owns the menus and HUD markup, so changes to them are out of scope.

- **Accessibility (checked)**: the kit's native buttons and focus ring are unchanged. With reduced
  motion the game turns off the new lean, FOV kick and edge light, as well as the shake and the
  flashes (`src/game/index.ts:226`, `:234`, `:436`, `:480`; `src/game/overlay.ts:48`, `:56`, `:79`).
  No state is shown by colour alone: every ring, graze, gear and chain change also has text (the
  line under the pop or a notice) and a sound. Not performed: a screen-reader session, and a
  controller on real hardware.
- **Layout (checked)**: the overlay stays in `layout.free`. The probe found no overflow after the
  Level label fix. The 390 and 844 play screenshots show the HUD pieces apart.
- **Writing (checked)**: the objective says the goal in plain words and changes only at
  milestones. Notices name the cause and the number ("Close shave +60", "Chain cooling: x2",
  "Gear 4: 96 km/h"). The briefing (43 words) names each hazard and the risk move.
- **Typography (checked)**: the overlay still uses two sizes. The kit's caps and tracking remain
  a limitation of the protected kit.
- **Colours (checked)**: the probe measured solid-background text at 4.5:1 or better. Each hazard
  kind has its own hue, and each event lights the marble and the edges in its own hue. Text over
  the WebGL canvas was not measured; overlay text keeps a dark outline.
- **UI (checked)**: every action and hit has an answer in light, motion and sound (see DESIGN.md,
  Components). The meters show what is coming (next gear) and what is at stake (multiplier hold).

Findings and fixes:

1. HIGH. The saved best score was 2 points lower than the end screen's, because score still
   counted in the frame the marble crashed. Fixed: score counts only while alive, and the best is
   saved again at the end (`src/game/index.ts`, `finish` and `update`).
2. HIGH. The crash reason read "at 0 km/h", because the speed had already wound down. Fixed by
   keeping the speed at the moment of the crash (`crashSpeed`).
3. MEDIUM. The Level choices overflowed a 320 or 390 wide phone. Fixed with shorter labels (see
   the probe row).
4. MEDIUM. The kit sets a meter's label only once, so a label with the gear and speed in it would
   never have updated. The gear moved to its own counter, and the meters have fixed labels.
5. LOW. An objective rewritten every frame ("N points to go") makes the kit measure the HUD again
   every frame. It now changes only at milestones.
6. Not fixable here: the kit CSS uses caps and tracking (`src/platform/shell.css:28`, `:58` and
   nearby).

Limitations:
- Headless Chromium renders WebGL in software here at 8 to 17 fps, and the kit caps a step at
  1/20 s. So no browser run got past gear 1, and the gear-up, graze and sweeper effects were
  checked in the simulation and by reading the code, not seen on screen.
- The bot is not a person: it jumps perfectly and ignores the wall pull and the bends. The 30 s
  and 3 minute targets are estimates from it.
- `kit.store` saves through the host page. In a standalone tab, without a host, the best score
  lasts across Play again but not across a reload (the scratch test showed `BEST` reset after a
  reload).
- A quick key press and release inside one frame did not jump in one headless run at 8 fps; a held
  press always did.
- Sound was not listened to.
- og:image is an inline SVG data URI, because no image files may be added, and some link
  unfurlers will not show it.

Status: complete for stage 2, with the limits above.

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
