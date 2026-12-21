// Gutter Ball: steer a marble down an endless neon storm drain that twists and
// speeds up. Dodge grates, jump gaps and thread rings for a multiplier. One
// crash ends the run; beat your best distance.
//
// This file is the rules of the run and the camera. The drain's curve is in
// path.ts, its wall in tube.ts, what lies in it in hazards.ts, the marble in
// marble.ts, sound in audio.ts and the HUD drawing in overlay.ts.
//
// Like every game at launch it has no items: src/game/items.json is an empty
// list, nothing here asks kit.owns, and there is no resume() and no preview.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import type { Game, GameDefinition, InputState, Kit } from '../platform/kit/types';
import { createSound } from './audio';
import { buildHazards } from './hazards';
import { buildMarble } from './marble';
import { clearOverlay, drawOverlay } from './overlay';
import { Particles } from './particles';
import { angleDiff, BALL, basisAt, bendAtFrame, frameAt, makeFrame, outward, placeAt, ROLL } from './path';
import { buildTube } from './tube';

/** Starting speed, in metres a second. */
const V0 = 16;
const GRAVITY = 30;
const JUMP = 10;
const STEER = 3.4;
const WALL_PULL = 14;
const BEND_PULL = 0.6;
const MAX_MULTIPLIER = 9;
const BEST_KEY = 'bestDistance';

type Death = 'grate' | 'fell' | 'edge';

/** Speed for a run this many seconds old. It never stops rising. */
export function speedAt(t: number): number {
  return V0 + 34 * (1 - Math.exp(-t / 70)) + 0.12 * t;
}

/** 0 to 1 as the speed rises. Never goes down. */
export function paceOf(speed: number): number {
  const over = Math.max(0, speed - V0);
  return over / (over + 30);
}

function setup(kit: Kit): Game {
  const scene = new THREE.Scene();
  const fogColor = new THREE.Color(0x07040f);
  scene.background = fogColor;
  scene.fog = new THREE.FogExp2(fogColor, kit.quality === 'low' ? 0.026 : 0.02);
  const camera = new THREE.PerspectiveCamera(72, 16 / 9, 0.05, 260);
  kit.renderer.toneMappingExposure = 1.1;

  scene.add(new THREE.HemisphereLight(0x5a6890, 0x120a1c, 0.9));

  const tube = buildTube(kit);
  scene.add(tube.mesh);
  const hazards = buildHazards(kit);
  scene.add(hazards.group);
  const marble = buildMarble(kit, scene);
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
  let coyote = 0;
  let jumpBuffer = 0;
  let speed = V0;
  let topSpeed = V0;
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
  let death: Death = 'grate';
  let best = 0;
  let camTheta = 0;
  let shake = 0;
  let pop = 0;
  let crashFlash = 0;
  let word = '';
  let wordFor = 0;
  let newBestSaid = false;

  const readBest = (): number => {
    const v = kit.store.get(BEST_KEY);
    return typeof v === 'number' && Number.isFinite(v) ? v : 0;
  };

  const distance = (): number => Math.max(0, Math.floor(s));

  const say = (text: string, seconds: number) => { word = text; wordFor = seconds; };

  const die = (kind: Death) => {
    if (!alive) return;
    alive = false;
    death = kind;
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
    const metres = distance();
    if (metres > best) { best = metres; kit.store.set(BEST_KEY, metres); }
  };

  const finish = () => {
    if (ended) return;
    ended = true;
    const kmh = (v: number): string => `${Math.round(v * 3.6)} km/h`;
    const reasons: Record<Death, string> = {
      grate: `You hit a grate at ${kmh(speed)}.`,
      fell: 'You dropped through a gap in the floor.',
      edge: 'You came down short and clipped the far lip of a gap.',
    };
    const seconds = Math.floor(time);
    kit.end({
      won: false,
      title: death === 'grate' ? 'Smashed on the grate' : 'Down the drain',
      reason: reasons[death],
      results: [
        { label: 'Distance', value: `${distance()} m` },
        { label: 'Best distance', value: `${best} m` },
        { label: 'Top speed', value: kmh(topSpeed) },
        { label: 'Rings threaded', value: String(ringsGot) },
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
    outward(f, theta, dir);
    marble.light.position.copy(at).addScaledVector(dir, -1.1);
    // The shadow light shines from the centre of the drain toward the wall under the marble.
    outward(f, theta, dir);
    marble.shadowLight.position.copy(at).addScaledVector(dir, -5);
    marble.shadowLight.target.position.copy(at).addScaledVector(dir, 1);
    marble.shadowLight.target.updateMatrixWorld();

    // The camera rides behind and turns with the marble, so the wall under it is always down.
    camTheta += angleDiff(theta, camTheta) * Math.min(1, dt * 9);
    frameAt(s - 5.5, cf);
    placeAt(cf, camTheta, 0.7 + Math.max(0, h) * 0.25, camera.position);
    frameAt(s + 9, lf);
    placeAt(lf, camTheta, 1.4, look);
    outward(f, camTheta, dir);
    camera.up.copy(dir).multiplyScalar(-1);
    if (shake > 0.001) {
      camera.position.x += (Math.random() - 0.5) * shake;
      camera.position.y += (Math.random() - 0.5) * shake;
      shake *= Math.max(0, 1 - dt * 6);
    }
    camera.lookAt(look);
    const fov = 70 + paceOf(speed) * 16;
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
    if (alive && grounded && started && Math.random() < dt * paceOf(speed) * 40) {
      frameAt(s, lf);
      placeAt(lf, theta + (Math.random() - 0.5) * 0.2, ROLL + BALL * 0.8, at);
      outward(lf, theta, dir);
      particles.emit({ x: at.x, y: at.y, z: at.z, vx: lf.t.x * speed * 0.3 - dir.x * 2, vy: lf.t.y * speed * 0.3 - dir.y * 2, vz: lf.t.z * speed * 0.3 - dir.z * 2, life: 0.35, size: 0.07, r: 0.6, g: 1.6, b: 2.2, drag: 2 });
    }
  };

  const animate = (dt: number) => {
    clock += dt;
    hazards.animate(dt, clock);
    // The neon changes colour every few hundred metres.
    hue.setHSL((0.52 + s / 1600) % 1, 1, 0.55);
    tube.material.emissive.lerp(hue, Math.min(1, dt * 2));
    tube.update(s, hazards.gaps);
    ambient(dt);
    kit.renderer.getDrawingBufferSize(viewSize);
    particles.update(dt, viewSize.y, camera.fov);
  };

  const newRun = () => {
    s = 0; theta = 0; steer = 0; drift = 0; h = 0; vh = 0; grounded = true; coyote = 0; jumpBuffer = 0;
    speed = V0; topSpeed = V0; time = 0; score = 0; progress = 0; multiplier = 1; bestMultiplier = 1;
    ringsGot = 0; cleared = 0; alive = true; ended = false; deadFor = 0; camTheta = 0; shake = 0; pop = 0;
    crashFlash = 0; word = ''; wordFor = 0; newBestSaid = false;
    marble.mesh.visible = true;
    marble.glow.visible = true;
    hazards.group.visible = true;
    hazards.reset();
    hazards.fill(tube.reach, speed, 0);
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
    hud.objective(best > 0 ? `Beat your best: ${best} m` : 'Roll as far as you can');
    hud.meter('speed', 'Speed', paceOf(speed));
    hud.counter('distance', 'Distance', `${distance()} m`);
    hud.counter('multiplier', 'Multiplier', `x${multiplier}`);
    hud.counter('score', 'Score', String(Math.floor(score)));
    drawOverlay(hud.canvas, hud.layout(), { pace: paceOf(speed), multiplier, pop, crash: crashFlash, word: wordFor > 0 ? word : '', reducedMotion: kit.reducedMotion });
  };

  const game: Game = {
    scene,
    camera,
    render,
    start() {
      started = true;
      best = readBest();
      newRun();
      tube.update(s, hazards.gaps);
      place(1);
      sound.play('start');
      kit.hud.say(best > 0 ? `Steer around the grates and jump the gaps. Best: ${best} m.` : 'Steer around the grates, jump the gaps and thread the rings.', 4);
    },
    update(dt: number, input: InputState) {
      time += dt;
      pop = Math.max(0, pop - dt * 1.4);
      crashFlash = Math.max(0, crashFlash - dt * 2.5);
      wordFor = Math.max(0, wordFor - dt);

      if (!alive) {
        // The run is over: let the crash play out, then hand over to the end screen.
        deadFor -= dt;
        speed *= Math.max(0, 1 - dt * (death === 'grate' ? 6 : 1.5));
        if (death !== 'grate') { vh -= GRAVITY * dt; h += vh * dt; }
        s += speed * dt;
        place(dt);
        animate(dt);
        sound.update(dt, { pace: progress, speed, grounded: false, playing: false, multiplier: 1 });
        hudUpdate();
        if (deadFor <= 0) finish();
        return;
      }

      speed = speedAt(time);
      topSpeed = Math.max(topSpeed, speed);
      progress = Math.max(progress, paceOf(speed));

      // Steering: around the wall. The wall pulls the marble back down, and the bends throw it outward.
      steer += (input.move.x * STEER - steer) * Math.min(1, dt * 14);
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
        if (h <= 0) {
          if (!overHole && h > -0.2) {
            sound.play('land', Math.min(1, -vh / JUMP));
            h = 0; vh = 0; grounded = true;
          } else if (!overHole) {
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
            ringsGot += 1;
            pop = 1;
            word = '';
            sound.play('ring', multiplier);
            frameAt(s, lf);
            placeAt(lf, theta, ROLL - 0.3, at);
            particles.burst(at.x, at.y, at.z, 36, 6, 0.7, 0.2, 0.6, 2.4, 1.4);
          }
          if (hit.missed.length > 0) {
            if (multiplier > 1) { say('Ring missed: back to x1', 1.6); sound.play('miss'); }
            multiplier = 1;
          }
          if (hit.cleared > 0) { cleared += hit.cleared; sound.play('pass', paceOf(speed)); }
        }
      }

      score += speed * dt * multiplier;
      if (!newBestSaid && best > 0 && distance() > best) { newBestSaid = true; kit.hud.say('New best distance. Keep going.', 3); }

      hazards.fill(s + tube.reach, speed, time);
      hazards.prune(s - 12);
      place(dt);
      animate(dt);
      sound.update(dt, { pace: progress, speed, grounded, playing: true, multiplier });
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
      pop = Math.max(0, pop - dt * 1.4);
      crashFlash = Math.max(0, crashFlash - dt * 2.5);
      animate(dt);
      sound.update(dt, { pace: 0, speed: 0, grounded: false, playing: false, multiplier: 1 });
      clearOverlay(kit.hud.canvas);
    },
    snapshot() {
      return {
        score: Math.max(0, Math.floor(score)),
        progress,
        health: alive ? 1 : 0,
        stats: {
          speed: Math.round(speed * 10) / 10,
          lives: alive ? 1 : 0,
          multiplier,
          distance: distance(),
          rings: ringsGot,
          cleared,
          jumpSpeed: JUMP,
          steerRate: STEER,
          seconds: Math.floor(time * 10) / 10,
          angle: Math.round((theta * 180) / Math.PI),
          height: Math.round(Math.max(0, h) * 100) / 100,
        },
      };
    },
  };

  tube.update(0, []);
  place(1);
  return game;
}

export const gameDefinition: GameDefinition = {
  title: 'Gutter Ball',
  tagline: 'A marble in a neon storm drain, and no brakes',
  briefing: 'Roll down an endless storm drain that twists and keeps speeding up. Steer around grates, jump the gaps and thread rings to raise your multiplier. One crash ends the run, so beat your best distance.',
  theme: { accent: '#3ef2ff', ink: '#eef4ff', surface: '#0b0818' },
  actions: { jump: 'Jump' },
  setup,
};
