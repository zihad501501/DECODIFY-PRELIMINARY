/**
 * Easy / Medium / Hard. Medium is the baseline the levels were tuned on, so
 * every multiplier there is 1. Phaser-free, so it can be unit tested.
 */
export type DifficultyId = 'easy' | 'medium' | 'hard';

export interface Difficulty {
  id: DifficultyId;
  label: string;
  blurb: string;
  color: string;
  /** Lives at the start of a run. */
  lives: number;
  /** Multiplies patrol, charge and flight speed. */
  enemySpeed: number;
  /** Multiplies the time between shots and attacks (higher = calmer). */
  attackInterval: number;
  /** Multiplies projectile speed. */
  shotSpeed: number;
  /** Multiplies the safe window of presses and arc gates. */
  hazardWindow: number;
  /** Hits needed to beat KILN. */
  bossHp: number;
  /** Multiplies every point scored. */
  score: number;
  /** Multiplies invulnerability time after a hit. */
  invuln: number;
  /** Multiplies the par time used for ranks. */
  par: number;
  /** Whether a checkpoint restores one life. */
  checkpointRepair: boolean;
}

export const DIFFICULTIES: Record<DifficultyId, Difficulty> = {
  easy: {
    id: 'easy',
    label: 'EASY',
    blurb: '5 lives, slower machines, checkpoints repair you',
    color: '#8fe388',
    lives: 5,
    enemySpeed: 0.75,
    attackInterval: 1.4,
    shotSpeed: 0.8,
    hazardWindow: 1.35,
    bossHp: 4,
    score: 0.5,
    invuln: 1.5,
    par: 1.35,
    checkpointRepair: true,
  },
  medium: {
    id: 'medium',
    label: 'MEDIUM',
    blurb: '3 lives, the intended challenge',
    color: '#ffd166',
    lives: 3,
    enemySpeed: 1,
    attackInterval: 1,
    shotSpeed: 1,
    hazardWindow: 1,
    bossHp: 6,
    score: 1,
    invuln: 1,
    par: 1,
    checkpointRepair: false,
  },
  hard: {
    id: 'hard',
    label: 'HARD',
    blurb: '2 lives, faster machines, double score',
    color: '#ff7a5c',
    lives: 2,
    enemySpeed: 1.3,
    attackInterval: 0.7,
    shotSpeed: 1.25,
    hazardWindow: 0.78,
    bossHp: 8,
    score: 2,
    invuln: 0.8,
    par: 0.9,
    checkpointRepair: false,
  },
};

export const DIFFICULTY_ORDER: DifficultyId[] = ['easy', 'medium', 'hard'];

const KEY = 'decodify.difficulty.v1';

export function isDifficultyId(value: unknown): value is DifficultyId {
  return value === 'easy' || value === 'medium' || value === 'hard';
}

function load(): DifficultyId {
  try {
    if (typeof localStorage === 'undefined') return 'medium';
    const raw = localStorage.getItem(KEY);
    return isDifficultyId(raw) ? raw : 'medium';
  } catch {
    return 'medium';
  }
}

let current: DifficultyId = load();

export function difficulty(): Difficulty {
  return DIFFICULTIES[current];
}

export function setDifficulty(id: DifficultyId): void {
  current = id;
  try {
    if (typeof localStorage !== 'undefined') localStorage.setItem(KEY, id);
  } catch {
    // Private mode: the choice simply lasts for this visit.
  }
}

/** Step through easy → medium → hard and wrap around. */
export function cycleDifficulty(step = 1): Difficulty {
  const count = DIFFICULTY_ORDER.length;
  const index = DIFFICULTY_ORDER.indexOf(current);
  setDifficulty(DIFFICULTY_ORDER[(index + step + count) % count]);
  return difficulty();
}

/** The harder of two difficulties (undefined counts as none). */
export function hardest(a?: DifficultyId, b?: DifficultyId): DifficultyId | undefined {
  if (!a) return b;
  if (!b) return a;
  return DIFFICULTY_ORDER.indexOf(a) >= DIFFICULTY_ORDER.indexOf(b) ? a : b;
}
