// The numbers of a run: the three difficulties, the gears the speed climbs
// through, and the multiplier chain. Kept apart from index.ts so the tuning is
// in one place.

export type DifficultyId = 'normal' | 'easy' | 'hard';

export interface Difficulty {
  id: DifficultyId;
  /** On the title screen's choice. Kept to four letters or fewer so the three choices fit a 320-wide phone. */
  label: string;
  /** In messages during play. */
  name: string;
  /** Speed in gear 1, metres a second. */
  v0: number;
  /** How much each gear adds (shrinking slowly, never to nothing). */
  step: number;
  /** Seconds in each gear. */
  gearEvery: number;
  /** Room between patterns, as a share of the normal room. */
  space: number;
  /** The first gear (0-based) with turning sweeper grates in it. */
  sweeperGear: number;
  /** Seconds a multiplier holds without a ring or a graze before it drops by one. */
  chain: number;
}

export const DIFFICULTIES: readonly Difficulty[] = [
  { id: 'normal', label: 'Mid', name: 'Mid level', v0: 16, step: 4.2, gearEvery: 15, space: 1, sweeperGear: 2, chain: 7 },
  { id: 'easy', label: 'Easy', name: 'Easy level', v0: 13, step: 3.4, gearEvery: 18, space: 1.25, sweeperGear: 4, chain: 9 },
  { id: 'hard', label: 'Hard', name: 'Hard level', v0: 19, step: 5, gearEvery: 12, space: 0.85, sweeperGear: 1, chain: 5 },
];

export function difficultyOf(id: string | undefined): Difficulty {
  for (const d of DIFFICULTIES) if (d.id === id) return d;
  return DIFFICULTIES[0];
}

/** The gear for a run this many seconds old, from 0. It never stops rising. */
export function gearAt(time: number, d: Difficulty): number {
  return Math.floor(Math.max(0, time) / d.gearEvery);
}

/** Share of the way through the current gear, 0 to 1. */
export function gearFraction(time: number, d: Difficulty): number {
  return (Math.max(0, time) % d.gearEvery) / d.gearEvery;
}

/** The speed a gear runs at. Each gear is faster than the one before, without end. */
export function gearSpeed(gear: number, d: Difficulty): number {
  return d.v0 + d.step * Math.pow(Math.max(0, gear), 0.85);
}

/** 0 to 1 as the speed rises. Never goes down while the speed rises. */
export function paceOf(speed: number): number {
  const over = Math.max(0, speed - 13);
  return over / (over + 30);
}

/** How the patterns harden with the gears, 0 to 1. */
export function hardOf(gear: number): number {
  return Math.min(1, gear / 8);
}

/** The highest multiplier. */
export const MAX_MULTIPLIER = 12;
/** A grate passed with less than this much wall (metres) between it and the marble is a graze. */
export const GRAZE = 0.55;
/** Points for a ring and a graze, times the multiplier after it. */
export const RING_POINTS = 50;
export const GRAZE_POINTS = 30;
