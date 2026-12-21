// All of the sound, made from oscillators and noise and sent to the kit's output.
// A driving loop whose tempo follows the marble's speed, the rumble of the roll,
// the rush of air, and an effect for each thing that happens.
import type { Kit } from '../platform/kit/types';

export type SoundName = 'jump' | 'land' | 'ring' | 'miss' | 'crash' | 'fall' | 'pass' | 'start' | 'graze' | 'gear' | 'chain' | 'best' | 'thunder' | 'splash';

export interface SoundState {
  /** 0 to 1, how far the speed has risen. */
  pace: number;
  /** Units a second. */
  speed: number;
  /** On the wall (true) or in the air. */
  grounded: boolean;
  /** A run is being played (false behind the menus). */
  playing: boolean;
  /** The multiplier, which lifts the melody. */
  multiplier: number;
  /** 0 to 1: how near the rain falling through a street inlet is. */
  rain: number;
  /** Rolling through the stream on the floor. */
  wet: boolean;
}

export interface Sound {
  update(dt: number, state: SoundState): void;
  /** `delay` in seconds, for thunder that follows its lightning. */
  play(name: SoundName, level?: number, delay?: number): void;
}

const A = 55;
const note = (n: number): number => A * Math.pow(2, n / 12);
// Bass line over 16 steps, in semitones above A1. -1 is a rest.
const BASS = [0, -1, 0, 12, -1, 0, 10, -1, 0, -1, 0, 12, 7, -1, 5, 3];
const ARP = [12, 19, 24, 15, 19, 24, 27, 24];

export function createSound(kit: Kit): Sound {
  const { ctx, out } = kit.audio;
  const master = ctx.createGain();
  master.gain.value = 0.9;
  master.connect(out);

  // A short generated echo for the drain.
  const delay = ctx.createDelay(1);
  delay.delayTime.value = 0.23;
  const feedback = ctx.createGain();
  feedback.gain.value = 0.32;
  const echoTone = ctx.createBiquadFilter();
  echoTone.type = 'lowpass';
  echoTone.frequency.value = 2200;
  delay.connect(echoTone).connect(feedback).connect(delay);
  const echo = ctx.createGain();
  echo.gain.value = 0.35;
  echoTone.connect(echo).connect(master);
  const send = ctx.createGain();
  send.gain.value = 1;
  send.connect(delay);

  const noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const data = noise.getChannelData(0);
  for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
  const loopNoise = (): AudioBufferSourceNode => {
    const src = ctx.createBufferSource();
    src.buffer = noise;
    src.loop = true;
    src.start();
    return src;
  };

  // The roll: low noise that rises with speed, and silent in the air.
  const rollFilter = ctx.createBiquadFilter();
  rollFilter.type = 'lowpass';
  rollFilter.frequency.value = 160;
  rollFilter.Q.value = 3;
  const rollGain = ctx.createGain();
  rollGain.gain.value = 0;
  loopNoise().connect(rollFilter).connect(rollGain).connect(master);

  // Air rushing past, brighter with speed.
  const airFilter = ctx.createBiquadFilter();
  airFilter.type = 'bandpass';
  airFilter.frequency.value = 900;
  airFilter.Q.value = 0.6;
  const airGain = ctx.createGain();
  airGain.gain.value = 0.02;
  loopNoise().connect(airFilter).connect(airGain).connect(master);

  // The drain's own hum: two detuned low saws under a slow-moving filter. Always on.
  const humFilter = ctx.createBiquadFilter();
  humFilter.type = 'lowpass';
  humFilter.frequency.value = 160;
  humFilter.Q.value = 6;
  const hum = ctx.createGain();
  hum.gain.value = 0.05;
  for (const hz of [41.2, 41.6, 61.8]) {
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.value = hz;
    osc.connect(humFilter);
    osc.start();
  }
  humFilter.connect(hum).connect(master);
  const lfo = ctx.createOscillator();
  lfo.frequency.value = 0.09;
  const lfoDepth = ctx.createGain();
  lfoDepth.gain.value = 70;
  lfo.connect(lfoDepth).connect(humFilter.frequency);
  lfo.start();

  // The storm above: a steady hiss of rain, louder under the street inlets.
  const rainFilter = ctx.createBiquadFilter();
  rainFilter.type = 'bandpass';
  rainFilter.frequency.value = 3200;
  rainFilter.Q.value = 0.5;
  const rainGain = ctx.createGain();
  rainGain.gain.value = 0.02;
  loopNoise().connect(rainFilter).connect(rainGain).connect(master);

  // The music bus, darker behind the menus.
  const music = ctx.createGain();
  music.gain.value = 0.5;
  const musicTone = ctx.createBiquadFilter();
  musicTone.type = 'lowpass';
  musicTone.frequency.value = 600;
  music.connect(musicTone).connect(master);

  const envelope = (gain: GainNode, at: number, peak: number, attack: number, decay: number) => {
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(peak, at + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + attack + decay);
  };

  const tone = (type: OscillatorType, freq: number, at: number, peak: number, decay: number, dest: AudioNode, glideTo = 0) => {
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, at);
    if (glideTo > 0) osc.frequency.exponentialRampToValueAtTime(glideTo, at + decay);
    const gain = ctx.createGain();
    envelope(gain, at, peak, 0.005, decay);
    osc.connect(gain).connect(dest);
    osc.start(at);
    osc.stop(at + decay + 0.05);
  };

  const burst = (at: number, peak: number, decay: number, freq: number, type: BiquadFilterType, dest: AudioNode) => {
    const src = ctx.createBufferSource();
    src.buffer = noise;
    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = freq;
    const gain = ctx.createGain();
    envelope(gain, at, peak, 0.003, decay);
    src.connect(filter).connect(gain).connect(dest);
    src.start(at, Math.random());
    src.stop(at + decay + 0.05);
  };

  let step = 0;
  let nextStep = 0;
  let multiplier = 1;
  let pace = 0;
  let dripIn = 0.5;

  const scheduleStep = (at: number) => {
    const i = step % 16;
    // Kick on the beat.
    if (i % 4 === 0) tone('sine', 120, at, 0.7, 0.18, music, 42);
    // Hats between, more of them as the pace rises.
    if (i % 2 === 1 || (pace > 0.5 && i % 4 === 2)) burst(at, i % 4 === 3 ? 0.12 : 0.07, 0.04, 8000, 'highpass', music);
    // Snare on two and four.
    if (i === 4 || i === 12) burst(at, 0.25, 0.12, 1800, 'bandpass', music);
    const b = BASS[i];
    if (b >= 0) tone('sawtooth', note(b), at, 0.16, 0.16, music);
    // The arpeggio comes in with the multiplier.
    if (multiplier > 1 && i % 2 === 0) {
      const n = ARP[(step / 2) % ARP.length | 0];
      tone('square', note(n + 12 + Math.min(5, multiplier - 2)), at, 0.04, 0.09, music);
      tone('square', note(n + 12), at, 0.02, 0.09, send);
    }
    step += 1;
  };

  return {
    update(dt, s) {
      const now = ctx.currentTime;
      pace = s.pace;
      multiplier = s.multiplier;
      const bpm = s.playing ? 118 + s.pace * 46 : 96;
      const stepLength = 60 / bpm / 4;
      if (nextStep < now) nextStep = now + 0.05;
      while (nextStep < now + 0.12) {
        scheduleStep(nextStep);
        nextStep += stepLength;
      }
      musicTone.frequency.setTargetAtTime(s.playing ? 2400 + s.pace * 4000 : 500, now, 0.3);
      music.gain.setTargetAtTime(s.playing ? 0.55 : 0.35, now, 0.3);
      rollGain.gain.setTargetAtTime(s.playing && s.grounded ? 0.22 + s.pace * 0.15 : 0, now, 0.05);
      rollFilter.frequency.setTargetAtTime(110 + s.speed * 6, now, 0.1);
      airGain.gain.setTargetAtTime(s.playing ? 0.025 + s.pace * 0.07 : 0.015, now, 0.2);
      airFilter.frequency.setTargetAtTime(600 + s.speed * 30, now, 0.2);
      rainGain.gain.setTargetAtTime(0.018 + s.rain * 0.09, now, 0.25);
      rollFilter.Q.value = s.wet ? 7 : 3;
      // Drips: single plinks into the echo, now and then.
      dripIn -= dt;
      if (dripIn <= 0) {
        dripIn = 0.25 + Math.random() * 1.2;
        const hz = 1300 + Math.random() * 1500;
        tone('sine', hz, now + 0.02, 0.05 + Math.random() * 0.04, 0.09, send, hz * 1.6);
      }
    },
    play(name, level = 1, delay = 0) {
      const at = ctx.currentTime + 0.005 + delay;
      switch (name) {
        case 'jump':
          tone('triangle', 260, at, 0.3, 0.22, master, 620);
          burst(at, 0.12, 0.12, 2500, 'bandpass', master);
          break;
        case 'land':
          tone('sine', 90, at, 0.35, 0.14, master, 50);
          burst(at, 0.18, 0.08, 400, 'lowpass', master);
          break;
        case 'ring': {
          const base = 12 + Math.min(12, level * 2);
          tone('sine', note(base + 24), at, 0.3, 0.5, master);
          tone('sine', note(base + 31), at + 0.06, 0.2, 0.5, master);
          tone('triangle', note(base + 36), at + 0.12, 0.12, 0.6, send);
          break;
        }
        case 'miss':
          tone('square', 220, at, 0.12, 0.18, master, 110);
          break;
        case 'pass':
          burst(at, 0.12, 0.18, 1400 + level * 600, 'bandpass', master);
          break;
        case 'crash':
          burst(at, 0.9, 0.7, 900, 'lowpass', master);
          burst(at, 0.4, 0.35, 4000, 'highpass', send);
          tone('sawtooth', 160, at, 0.4, 0.6, master, 30);
          tone('square', 1200, at, 0.1, 0.25, send, 200);
          break;
        case 'fall':
          tone('sine', 520, at, 0.35, 1.1, master, 60);
          tone('triangle', 780, at, 0.12, 1.1, send, 90);
          break;
        case 'graze':
          // A metal scrape that rises with the multiplier.
          burst(at, 0.1, 0.3, 5200, 'highpass', master);
          tone('sawtooth', note(36 + Math.min(12, level)), at, 0.12, 0.16, send, note(43 + Math.min(12, level)));
          break;
        case 'gear':
          tone('sawtooth', note(19), at, 0.16, 0.45, master, note(31));
          tone('triangle', note(31), at + 0.08, 0.2, 0.35, send);
          tone('triangle', note(38), at + 0.16, 0.18, 0.4, send);
          break;
        case 'chain':
          tone('triangle', 330, at, 0.14, 0.3, master, 160);
          break;
        case 'best':
          tone('sine', note(36), at, 0.22, 0.25, master);
          tone('sine', note(40), at + 0.09, 0.22, 0.25, master);
          tone('sine', note(43), at + 0.18, 0.22, 0.25, master);
          tone('triangle', note(48), at + 0.27, 0.2, 0.6, send);
          break;
        case 'thunder':
          // A crack, then a long roll that rumbles off down the drain.
          burst(at, 0.25 * level, 0.25, 2600, 'bandpass', send);
          burst(at + 0.05, 0.8 * level, 2.6, 140, 'lowpass', master);
          burst(at + 0.4, 0.5 * level, 1.8, 90, 'lowpass', send);
          break;
        case 'splash':
          burst(at, 0.12 * level, 0.16, 1100, 'bandpass', master);
          tone('sine', 700, at, 0.05 * level, 0.1, send, 1400);
          break;
        case 'start':
          tone('triangle', note(24), at, 0.2, 0.2, master);
          tone('triangle', note(31), at + 0.1, 0.2, 0.2, master);
          tone('triangle', note(36), at + 0.2, 0.25, 0.4, send);
          break;
      }
    },
  };
}
