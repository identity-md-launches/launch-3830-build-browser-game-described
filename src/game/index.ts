// Gutter Ball: steer a marble down an endless neon storm drain that twists and
// speeds up. Dodge grates, jump gaps and thread rings for a multiplier. One
// crash ends the run; beat your best distance.
//
// This file is the run and the camera. The tuning (difficulties, gears, the
// multiplier chain) is in rules.ts, the drain's curve in path.ts, its wall in tube.ts, what lies in it in hazards.ts, the marble in
// marble.ts, sound in audio.ts and the HUD drawing in overlay.ts.
//
// The game has no items: src/game/items.json is an empty list, and nothing in
// it is sold, priced or locked.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type { Game, GameDefinition, InputState, Kit } from '../platform/kit/types';
import { createSound } from './audio';
import { buildHazards } from './hazards';
import { buildMarble } from './marble';
import { clearOverlay, drawOverlay } from './overlay';
import { Particles } from './particles';
import { buildScenery } from './scenery';
import { angleDiff, BALL, basisAt, bendAtFrame, frameAt, makeFrame, outward, placeAt, ROLL } from './path';
import { buildTube } from './tube';
import {
  DIFFICULTIES, difficultyOf, gearAt, gearFraction, gearSpeed, GRAZE_POINTS, MAX_MULTIPLIER, paceOf, RING_POINTS,
  type Difficulty,
} from './rules';

const GRAVITY = 30;
const JUMP = 10;
const STEER = 3.4;
const WALL_PULL = 14;
const BEND_PULL = 0.6;
const BEST_KEY = 'bestScore';
const BEST_DISTANCE_KEY = 'bestDistance';

type Death = 'grate' | 'fell' | 'edge';

const LIGHT_BASE = new THREE.Color(0x7fc8ff);
const LIGHT_RING = new THREE.Color(0x40ffb0);
const LIGHT_GRAZE = new THREE.Color(0xff2fd0);
const LIGHT_GEAR = new THREE.Color(0xffffff);
const LIGHT_JUMP = new THREE.Color(0xffe14d);

function setup(kit: Kit): Game {
  const scene = new THREE.Scene();
  const fogColor = new THREE.Color(0x07040f);
  scene.background = fogColor;
  scene.fog = new THREE.FogExp2(fogColor, kit.quality === 'low' ? 0.026 : 0.02);
  const camera = new THREE.PerspectiveCamera(72, 16 / 9, 0.05, 260);
  kit.renderer.toneMappingExposure = 1.1;

  const sky = new THREE.HemisphereLight(0x5a6890, 0x120a1c, 0.9);
  scene.add(sky);

  // A generated room, blurred, for the glass and steel to reflect. Only the marble, grates and rings use it,
  // so the drain itself stays dark.
  const pmrem = new THREE.PMREMGenerator(kit.renderer);
  const env = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  pmrem.dispose();

  const tube = buildTube(kit);
  scene.add(tube.mesh);
  const scenery = buildScenery(kit, Math.round(tube.reach) + 10);
  scene.add(scenery.group);
  const hazards = buildHazards(kit, env);
  scene.add(hazards.group);
  const marble = buildMarble(kit, scene, env);
  const particles = new Particles(kit.quality === 'low' ? 500 : 1400);
  scene.add(particles.points);
  const sound = createSound(kit);

  // ---- the run -------------------------------------------------------------
  const f = makeFrame();
  const cf = makeFrame();
  const lf = makeFrame();
  const bend = new THREE.Vector2();
  const at = new THREE.Vector3();
  const dir = new THREE.Vector3();
  const look = new THREE.Vector3();
  const roll = new THREE.Matrix4();
  const spin = new THREE.Matrix4();
  const viewSize = new THREE.Vector2();
  const hue = new THREE.Color();

  let s = 0;
  let theta = 0;
  let steer = 0;
  let drift = 0;
  let h = 0;
  let vh = 0;
  let grounded = true;
  /** The marble has dropped below the floor while over a hole: meeting solid floor now means the far lip. */
  let sunk = false;
  let coyote = 0;
  let jumpBuffer = 0;
  let diff: Difficulty = DIFFICULTIES[0];
  let speed = diff.v0;
  let topSpeed = diff.v0;
  let gear = 0;
  let chainLeft = 0;
  let grazes = 0;
  let bestScore = 0;
  let bestDistance = 0;
  let flash = 0;
  const flashColor = new THREE.Color();
  let tint = '255, 255, 255';
  let tintLevel = 0;
  let wordColor = '#ffd6e4';
  let jumpPop = 0;
  let tubeFlash = 0;
  let fovKick = 0;
  let lean = 0;
  let time = 0;
  let clock = 0;
  let score = 0;
  let progress = 0;
  let multiplier = 1;
  let bestMultiplier = 1;
  let ringsGot = 0;
  let cleared = 0;
  let alive = true;
  let ended = false;
  let started = false;
  let deadFor = 0;
  let crashSpeed = 0;
  let death: Death = 'grate';
  let camTheta = 0;
  let shake = 0;
  let pop = 0;
  let crashFlash = 0;
  let word = '';
  let wordFor = 0;
  let newBestSaid = false;
  let farthestSaid = false;
  /** Seconds to the next lightning, and how bright it is now. */
  let stormIn = 4;
  let storm = 0;
  let stormFlicker = 0;

  const readNumber = (key: string): number => {
    const v = kit.store.get(key);
    return typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.floor(v)) : 0;
  };

  const distance = (): number => Math.max(0, Math.floor(s));
  const points = (): number => Math.max(0, Math.floor(score));

  const say = (text: string, seconds: number, color = '#ffd6e4') => { word = text; wordFor = seconds; wordColor = color; };

  /** Light up the marble, the edges of the view and maybe the drain, in the colour of what happened. */
  const light = (color: THREE.Color, css: string, amount: number) => {
    flash = Math.max(flash, amount);
    flashColor.copy(color);
    tint = css;
    tintLevel = Math.max(tintLevel, amount);
  };

  const saveBest = () => {
    if (points() > bestScore) { bestScore = points(); kit.store.set(BEST_KEY, bestScore); }
    if (distance() > bestDistance) { bestDistance = distance(); kit.store.set(BEST_DISTANCE_KEY, bestDistance); }
  };

  const die = (kind: Death) => {
    if (!alive) return;
    alive = false;
    death = kind;
    crashSpeed = speed;
    deadFor = kind === 'grate' ? 0.9 : 1.1;
    crashFlash = kit.reducedMotion ? 0 : 1;
    if (!kit.reducedMotion) shake = kind === 'grate' ? 0.35 : 0.12;
    sound.play(kind === 'grate' ? 'crash' : 'fall');
    if (kind === 'grate') {
      frameAt(s, f);
      placeAt(f, theta, ROLL - h, at);
      particles.burst(at.x, at.y, at.z, 70, 9, 0.9, 0.22, 2.4, 1.1, 0.4);
      particles.burst(at.x, at.y, at.z, 40, 5, 1.2, 0.3, 0.5, 1.4, 2.4);
      marble.mesh.visible = false;
      marble.glow.visible = false;
    }
    saveBest();
  };

  const finish = () => {
    if (ended) return;
    ended = true;
    saveBest();
    const kmh = (v: number): string => `${Math.round(v * 3.6)} km/h`;
    const reasons: Record<Death, string> = {
      grate: `You hit a grate at ${kmh(crashSpeed)} in gear ${gear + 1}.`,
      fell: 'You dropped through a gap in the floor.',
      edge: 'You came down short and clipped the far lip of a gap.',
    };
    const seconds = Math.floor(time);
    kit.end({
      won: false,
      title: death === 'grate' ? 'Smashed on the grate' : 'Down the drain',
      reason: reasons[death],
      results: [
        { label: 'Distance', value: `${distance()} m (best ${bestDistance} m)` },
        { label: 'Gear reached', value: `${gear + 1}, ${kmh(topSpeed)}` },
        { label: 'Rings threaded', value: String(ringsGot) },
        { label: 'Close grazes', value: String(grazes) },
        { label: 'Best multiplier', value: `x${bestMultiplier}` },
        { label: 'Time', value: `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}` },
      ],
    });
  };

  /** Put the marble, its lights and the camera where the run says. */
  const place = (dt: number) => {
    frameAt(s, f);
    // The marble, rolling.
    placeAt(f, theta, ROLL - h, at);
    basisAt(f, roll);
    roll.setPosition(at);
    spin.makeRotationZ(theta);
    roll.multiply(spin);
    spin.makeRotationX(-s / BALL);
    roll.multiply(spin);
    marble.mesh.matrix.copy(roll);
    marble.mesh.matrixWorldNeedsUpdate = true;
    marble.glow.position.copy(at);
    marble.glow.scale.setScalar(BALL * (5 + flash * 3 + jumpPop * 2));
    outward(f, theta, dir);
    marble.light.position.copy(at).addScaledVector(dir, -1.1);
    marble.light.intensity = 7 + flash * 16 + jumpPop * 6;
    marble.light.color.copy(LIGHT_BASE).lerp(flashColor, Math.min(1, flash));
    // The shadow light shines from the centre of the drain toward the wall under the marble.
    outward(f, theta, dir);
    marble.shadowLight.position.copy(at).addScaledVector(dir, -5);
    marble.shadowLight.target.position.copy(at).addScaledVector(dir, 1);
    marble.shadowLight.target.updateMatrixWorld();
    marble.shadowLight.castShadow = kit.quality !== 'low';
    marble.shadowLight.intensity = kit.quality === 'low' ? 0 : 0.9;

    // The camera rides behind and turns with the marble, so the wall under it is always down.
    camTheta += angleDiff(theta, camTheta) * Math.min(1, dt * 9);
    frameAt(s - 5.5, cf);
    placeAt(cf, camTheta, 0.7 + Math.max(0, h) * 0.25, camera.position);
    frameAt(s + 9, lf);
    placeAt(lf, camTheta, 1.4, look);
    // The view leans into the steer a little.
    outward(f, camTheta + (kit.reducedMotion ? 0 : lean), dir);
    camera.up.copy(dir).multiplyScalar(-1);
    if (shake > 0.001) {
      camera.position.x += (Math.random() - 0.5) * shake;
      camera.position.y += (Math.random() - 0.5) * shake;
      shake *= Math.max(0, 1 - dt * 6);
    }
    camera.lookAt(look);
    const fov = 70 + paceOf(speed) * 16 + (kit.reducedMotion ? 0 : fovKick * 6);
    if (Math.abs(camera.fov - fov) > 0.05) { camera.fov = fov; camera.updateProjectionMatrix(); }
  };

  /** Drips from the roof, and sparks off the marble when it is flying along. */
  const ambient = (dt: number) => {
    const drips = kit.quality === 'low' ? 10 : 24;
    if (Math.random() < dt * drips) {
      frameAt(s + 8 + Math.random() * 50, lf);
      placeAt(lf, Math.PI + (Math.random() - 0.5) * 1.6, 2.8, at);
      particles.emit({ x: at.x, y: at.y, z: at.z, vx: 0, vy: -1, vz: 0, life: 0.9, size: 0.06, r: 0.5, g: 0.8, b: 1.4, lift: -9 });
    }
    // In the stream the marble throws up spray; on the dry wall, sparks.
    const wet = scenery.inWater(theta);
    if (alive && grounded && started && Math.random() < dt * (wet ? 30 + paceOf(speed) * 60 : paceOf(speed) * 40)) {
      frameAt(s, lf);
      placeAt(lf, theta + (Math.random() - 0.5) * 0.3, ROLL + BALL * 0.8, at);
      outward(lf, theta, dir);
      const up = wet ? 2.5 + Math.random() * 2 : 2;
      particles.emit({
        x: at.x, y: at.y, z: at.z,
        vx: lf.t.x * speed * 0.3 - dir.x * up + lf.side.x * (Math.random() - 0.5) * 3,
        vy: lf.t.y * speed * 0.3 - dir.y * up,
        vz: lf.t.z * speed * 0.3 - dir.z * up + lf.side.z * (Math.random() - 0.5) * 3,
        life: wet ? 0.45 : 0.35, size: wet ? 0.08 : 0.07,
        r: wet ? 0.45 : 0.6, g: wet ? 0.9 : 1.6, b: wet ? 1.8 : 2.2, drag: 2, lift: wet ? -9 : 0,
      });
    }
  };

  const animate = (dt: number) => {
    clock += dt;
    hazards.animate(dt, clock);
    // The neon changes colour every few hundred metres.
    hue.setHSL((0.52 + s / 1600) % 1, 1, 0.55);
    tube.material.emissive.lerp(hue, Math.min(1, dt * 2));
    tube.material.emissiveIntensity = 0.75 + tubeFlash * 0.9;
    tube.update(s, hazards.gaps);
    // The storm overhead: now and then lightning shows through the street inlets, and thunder follows.
    stormIn -= dt;
    if (stormIn <= 0) {
      stormIn = 7 + Math.random() * 12;
      storm = 1;
      stormFlicker = Math.random() < 0.6 ? 0.18 : 0;
      sound.play('thunder', 0.55 + Math.random() * 0.45, 0.25 + Math.random() * 0.9);
    }
    if (stormFlicker > 0) { stormFlicker -= dt; if (stormFlicker <= 0) storm = 0.8; }
    storm = Math.max(0, storm - dt * (kit.reducedMotion ? 1.2 : 3.5));
    // With less motion asked for, the lightning is a slow, soft swell instead of a flash.
    const strike = kit.reducedMotion ? storm * 0.3 : storm;
    scenery.flash(strike);
    sky.intensity = 0.9 + strike * 2.2;
    scenery.update(s, dt, clock, hazards.gaps, particles, kit.quality === 'low' ? 5 : 12);
    ambient(dt);
    kit.renderer.getDrawingBufferSize(viewSize);
    particles.update(dt, viewSize.y, camera.fov);
  };

  const newRun = () => {
    s = 0; theta = 0; steer = 0; drift = 0; h = 0; vh = 0; grounded = true; sunk = false; coyote = 0; jumpBuffer = 0;
    speed = diff.v0; topSpeed = diff.v0; time = 0; score = 0; progress = 0; multiplier = 1; bestMultiplier = 1;
    ringsGot = 0; cleared = 0; alive = true; ended = false; deadFor = 0; camTheta = 0; shake = 0; pop = 0;
    crashFlash = 0; word = ''; wordFor = 0; newBestSaid = false; farthestSaid = false;
    gear = 0; chainLeft = 0; grazes = 0; flash = 0; tintLevel = 0; jumpPop = 0; tubeFlash = 0; fovKick = 0; lean = 0;
    marble.mesh.visible = true;
    marble.glow.visible = true;
    hazards.group.visible = true;
    hazards.reset();
    hazards.fill(tube.reach, speed, 0, diff);
    particles.clear();
  };

  // ---- drawing, with a glow on everything bright ---------------------------
  let composer: EffectComposer | null = null;
  const sized = new THREE.Vector2();
  let composedAt = '';
  const render = (renderer: THREE.WebGLRenderer) => {
    // Behind the title the menu covers most of the view: skip the glow there and save the device the work.
    if (kit.quality === 'low' || !started) { renderer.render(scene, camera); return; }
    renderer.getDrawingBufferSize(sized);
    if (!composer) {
      const target = new THREE.WebGLRenderTarget(sized.x, sized.y, { type: THREE.HalfFloatType, samples: kit.quality === 'high' ? 4 : 0 });
      composer = new EffectComposer(renderer, target);
      composer.addPass(new RenderPass(scene, camera));
      composer.addPass(new UnrealBloomPass(new THREE.Vector2(sized.x / 2, sized.y / 2), 0.55, 0.45, 0.82));
      composer.addPass(new OutputPass());
    }
    const key = `${sized.x}x${sized.y}`;
    if (key !== composedAt) { composedAt = key; composer.setSize(sized.x, sized.y); }
    composer.render();
  };

  const hudUpdate = () => {
    const hud = kit.hud;
    const now = points();
    // The objective changes only when the best is passed, so the kit does not measure it again every frame.
    if (bestScore > 0 && now > bestScore) hud.objective('New best score: keep rolling');
    else if (bestScore > 0) hud.objective(`Beat your best: ${bestScore} points, ${bestDistance} m`);
    else hud.objective('Roll far: rings and close grazes raise the multiplier');
    hud.meter('gear', 'Next gear', gearFraction(time, diff));
    hud.meter('chain', 'Multiplier hold', multiplier > 1 ? chainLeft / diff.chain : 0);
    hud.counter('score', 'Score', String(now));
    hud.counter('best', 'Best', String(Math.max(bestScore, now)));
    hud.counter('multiplier', 'Multiplier', `x${multiplier}`);
    hud.counter('gear', 'Gear', String(gear + 1));
    hud.counter('distance', 'Distance', `${distance()} m`);
    drawOverlay(hud.canvas, hud.layout(), {
      pace: paceOf(speed), multiplier, pop, crash: crashFlash, word: wordFor > 0 ? word : '', wordColor,
      tint, tintLevel, reducedMotion: kit.reducedMotion,
    });
  };

  /** Fade the flashes and kicks that answer each action. */
  const fade = (dt: number) => {
    pop = Math.max(0, pop - dt * 1.4);
    crashFlash = Math.max(0, crashFlash - dt * 2.5);
    flash = Math.max(0, flash - dt * 2.2);
    tintLevel = Math.max(0, tintLevel - dt * 2);
    jumpPop = Math.max(0, jumpPop - dt * 3);
    tubeFlash = Math.max(0, tubeFlash - dt * 1.5);
    fovKick = Math.max(0, fovKick - dt * 1.8);
  };

  /** Sparks where the marble is, flung out along the drain. */
  const sparks = (count: number, side: number, r: number, g: number, b: number) => {
    frameAt(s, lf);
    placeAt(lf, theta + side, ROLL - 0.1, at);
    particles.burst(at.x, at.y, at.z, count, 6, 0.55, 0.16, r, g, b);
  };

  const game: Game = {
    scene,
    camera,
    render,
    start(options) {
      started = true;
      diff = difficultyOf(options.difficulty);
      bestScore = readNumber(BEST_KEY);
      bestDistance = readNumber(BEST_DISTANCE_KEY);
      newRun();
      tube.update(s, hazards.gaps);
      place(1);
      sound.play('start');
      light(LIGHT_GEAR, '160, 240, 255', 0.6);
      kit.hud.say(`${diff.name}: dodge grates, jump gaps, graze close and thread rings for the multiplier.`, 4);
    },
    update(dt: number, input: InputState) {
      time += dt;
      fade(dt);
      wordFor = Math.max(0, wordFor - dt);

      if (!alive) {
        // The run is over: let the crash play out, then hand over to the end screen.
        deadFor -= dt;
        speed *= Math.max(0, 1 - dt * (death === 'grate' ? 6 : 1.5));
        if (death !== 'grate') { vh -= GRAVITY * dt; h += vh * dt; }
        s += speed * dt;
        place(dt);
        animate(dt);
        sound.update(dt, { pace: progress, speed, grounded: false, playing: false, multiplier: 1, rain: scenery.inletNear(s), wet: false });
        hudUpdate();
        if (deadFor <= 0) finish();
        return;
      }

      // The speed climbs in gears: a new one every few seconds, each faster than the last, without end.
      const nowGear = gearAt(time, diff);
      if (nowGear > gear) {
        gear = nowGear;
        sound.play('gear');
        light(LIGHT_GEAR, '200, 245, 255', 1);
        tubeFlash = 1;
        fovKick = 1;
        sparks(40, 0, 1.6, 2, 2.4);
        kit.hud.say(`Gear ${gear + 1}: ${Math.round(gearSpeed(gear, diff) * 3.6)} km/h`, 2);
      }
      speed += (gearSpeed(gear, diff) - speed) * Math.min(1, dt * 2.5);
      topSpeed = Math.max(topSpeed, speed);
      progress = Math.max(progress, paceOf(speed));

      // Steering: around the wall. The wall pulls the marble back down, and the bends throw it outward.
      // Steering quickens a little with each gear (up to a limit), so the later gears stay readable.
      const steerRate = Math.min(4.6, STEER + gear * 0.08);
      steer += (input.move.x * steerRate - steer) * Math.min(1, dt * 14);
      lean += ((input.move.x * 0.06 + input.look.x * 2) - lean) * Math.min(1, dt * 8);
      theta += input.look.x * 1.2;
      frameAt(s, f);
      if (grounded) {
        const tangentY = Math.cos(theta) * f.side.y + Math.sin(theta) * f.up.y;
        bendAtFrame(s, f, bend);
        const pull = -WALL_PULL * tangentY + BEND_PULL * speed * speed * (bend.x * Math.cos(theta) + bend.y * Math.sin(theta));
        drift += (pull / ROLL) * dt;
      }
      drift *= Math.max(0, 1 - dt * 2.2);
      theta += (steer + drift) * dt;
      theta = angleDiff(theta, 0);

      // Jumping, with a moment's grace on each side of the button.
      if (input.pressed('jump')) jumpBuffer = 0.14;
      jumpBuffer = Math.max(0, jumpBuffer - dt);
      coyote = Math.max(0, coyote - dt);
      if (jumpBuffer > 0 && (grounded || coyote > 0)) {
        vh = JUMP;
        grounded = false;
        coyote = 0;
        jumpBuffer = 0;
        sound.play('jump');
        jumpPop = 1;
        light(LIGHT_JUMP, '255, 225, 77', 0.45);
        sparks(16, 0, 2.4, 2, 0.6);
      }

      // Forward.
      const before = s;
      s += speed * dt;

      // Up and down off the wall, and the holes in it.
      const overHole = tube.overHole(s, theta, hazards.gaps);
      if (grounded) {
        if (overHole) { grounded = false; vh = 0; coyote = 0.1; }
      } else {
        vh -= GRAVITY * dt;
        h += vh * dt;
        if (h < -0.05 && overHole) sunk = true;
        if (h <= 0) {
          // A landing on solid floor is a landing however far one step carried it below the floor,
          // unless the marble had already sunk into a hole: then it has hit the far lip.
          if (!overHole && !sunk) {
            const hard = Math.min(1, -vh / JUMP);
            sound.play('land', hard);
            if (scenery.inWater(theta)) {
              sound.play('splash', 0.5 + hard * 0.5);
              frameAt(s, lf);
              placeAt(lf, theta, ROLL + BALL * 0.9, at);
              particles.burst(at.x, at.y, at.z, Math.round(14 + hard * 24), 4.5, 0.55, 0.1, 0.45, 0.9, 1.9, -8);
            }
            if (!kit.reducedMotion) shake = Math.max(shake, 0.08 * hard);
            frameAt(s, lf);
            placeAt(lf, theta, ROLL + BALL * 0.9, at);
            particles.burst(at.x, at.y, at.z, Math.round(10 + hard * 20), 3.5, 0.45, 0.12, 0.9, 1.3, 1.8);
            h = 0; vh = 0; grounded = true;
          } else if (!overHole) {
            sunk = false;
            die('edge');
          } else if (h < -0.4) {
            die('fell');
          }
        }
      }

      // What the marble rolled into.
      if (alive) {
        const hit = hazards.cross(before, s, theta, Math.max(0, h));
        if (hit.grate) {
          die('grate');
        } else {
          for (let i = 0; i < hit.rings.length; i += 1) {
            multiplier = Math.min(MAX_MULTIPLIER, multiplier + 1);
            bestMultiplier = Math.max(bestMultiplier, multiplier);
            chainLeft = diff.chain;
            ringsGot += 1;
            pop = 1;
            score += RING_POINTS * multiplier;
            say(`Ring +${RING_POINTS * multiplier}`, 1.2, '#9dffd6');
            sound.play('ring', multiplier);
            light(LIGHT_RING, '64, 255, 176', 0.9);
            frameAt(s, lf);
            placeAt(lf, theta, ROLL - 0.3, at);
            particles.burst(at.x, at.y, at.z, 36, 6, 0.7, 0.2, 0.6, 2.4, 1.4);
          }
          // The risk: pass a grate close enough to feel it and the multiplier climbs.
          for (const g of hit.grazes) {
            multiplier = Math.min(MAX_MULTIPLIER, multiplier + 1);
            bestMultiplier = Math.max(bestMultiplier, multiplier);
            chainLeft = diff.chain;
            grazes += 1;
            pop = 1;
            score += GRAZE_POINTS * multiplier;
            say(`Close shave +${GRAZE_POINTS * multiplier}`, 1.2, '#ffa8f2');
            sound.play('graze', multiplier);
            light(LIGHT_GRAZE, '255, 47, 208', 1);
            if (!kit.reducedMotion) shake = Math.max(shake, 0.1);
            sparks(30, angleDiff(g.mid, theta) > 0 ? 0.25 : -0.25, 2.6, 1.2, 2.4);
          }
          if (hit.missed.length > 0) {
            if (multiplier > 1) { say('Ring missed: back to x1', 1.6); sound.play('miss'); light(LIGHT_GRAZE, '255, 80, 60', 0.5); }
            multiplier = 1;
            chainLeft = 0;
          }
          if (hit.cleared > 0) { cleared += hit.cleared; sound.play('pass', paceOf(speed)); }
        }
      }

      // The chain: a multiplier holds only while you keep taking risks.
      if (alive && multiplier > 1) {
        chainLeft -= dt;
        if (chainLeft <= 0) {
          multiplier -= 1;
          chainLeft = multiplier > 1 ? diff.chain * 0.6 : 0;
          say(`Chain cooling: x${multiplier}`, 1.2, '#ffd6e4');
          sound.play('chain');
        }
      }

      if (alive) score += speed * dt * multiplier;
      if (!farthestSaid && bestDistance > 0 && distance() > bestDistance) {
        farthestSaid = true;
        say(`Past your best: ${bestDistance} m`, 2, '#ffe14d');
        sound.play('best');
        light(LIGHT_JUMP, '255, 225, 77', 0.8);
      }
      if (!newBestSaid && bestScore > 0 && points() > bestScore) {
        newBestSaid = true;
        kit.hud.say('New best score. Keep going.', 3);
        sound.play('best');
        light(LIGHT_RING, '255, 225, 77', 1);
      }

      hazards.fill(s + tube.reach, speed, gear, diff);
      hazards.prune(s - 12);
      place(dt);
      animate(dt);
      sound.update(dt, { pace: progress, speed, grounded, playing: true, multiplier, rain: scenery.inletNear(s), wet: grounded && scenery.inWater(theta) });
      hudUpdate();
    },
    idle(dt: number) {
      // Behind the title the drain rolls by on its own; behind the end screen the crash site holds still.
      if (!started) {
        s += 9 * dt;
        theta = Math.sin(clock * 0.4) * 0.6;
        hazards.group.visible = false;
        place(dt);
      } else {
        hazards.group.visible = true;
      }
      fade(dt);
      animate(dt);
      sound.update(dt, { pace: 0, speed: 0, grounded: false, playing: false, multiplier: 1, rain: scenery.inletNear(s), wet: false });
      clearOverlay(kit.hud.canvas);
    },
    snapshot() {
      return {
        score: points(),
        progress,
        health: alive ? 1 : 0,
        stats: {
          speed: Math.round(speed * 10) / 10,
          lives: alive ? 1 : 0,
          multiplier,
          gear: gear + 1,
          chain: Math.round(chainLeft * 10) / 10,
          grazes,
          best: Math.max(bestScore, points()),
          difficulty: DIFFICULTIES.indexOf(diff),
          distance: distance(),
          rings: ringsGot,
          cleared,
          jumpSpeed: JUMP,
          steerRate: Math.min(4.6, STEER + gear * 0.08),
          seconds: Math.floor(time * 10) / 10,
          angle: Math.round((theta * 180) / Math.PI),
          height: Math.round(Math.max(0, h) * 100) / 100,
        },
      };
    },
  };

  tube.update(0, []);
  scenery.update(0, 0, 0, [], particles, 0);
  place(1);
  return game;
}

export const gameDefinition: GameDefinition = {
  title: 'Gutter Ball',
  tagline: 'A marble in a neon storm drain, and no brakes',
  briefing: 'Roll down an endless storm drain under a thunderstorm, a gear faster every few seconds. Steer around grates and turning sweepers, jump the gaps, and thread rings or graze grates for a bigger multiplier. One crash ends the run: go further than your best.',
  theme: { accent: '#3ef2ff', ink: '#eef4ff', surface: '#0b0818' },
  actions: { jump: 'Jump' },
  options: [{ id: 'difficulty', label: 'Level', choices: DIFFICULTIES.map((d) => ({ id: d.id, label: d.label })) }],
  setup,
};
