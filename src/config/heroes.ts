import { PAINTS, paintIndex, type Paint } from './paint';

/**
 * The playable crew. All three share one hitbox, so every level works with
 * every hero; only the numbers below and the art differ.
 */
export type HeroId = 'bit' | 'juno' | 'tug';

/** Silhouette parameters read by `drawHeroSheet` in robotArt.ts. */
export interface HeroBuild {
  head: { x: number; y: number; w: number; h: number };
  torso: { x: number; y: number; w: number; h: number };
  legW: number;
  armW: number;
  back: 'plates' | 'vanes' | 'boiler';
  crest: 'aerial' | 'petals' | 'funnel';
  eyes: 'two' | 'bar' | 'one';
  fold: 'wheel' | 'top' | 'drum';
}

export interface Hero {
  id: HeroId;
  name: string;
  role: string;
  bio: string;
  perk: string;
  foldName: string;
  paint: Paint;
  build: HeroBuild;
  /** Multipliers over TUNING. */
  run: number;
  jump: number;
  roll: number;
  airJumps: number;
  /** Absorbs one hit; recharged at checkpoints. */
  plating: boolean;
  /** Rolling at speed shatters cracked blocks. */
  ramBreaks: boolean;
  /** 1-5 bars on the select screen. */
  stats: { speed: number; jump: number; roll: number; armour: number };
}

export const HEROES: Hero[] = [
  {
    id: 'bit',
    name: 'BIT',
    role: 'Debugger',
    bio: 'Small, curious, and far too brave for his size. Asks questions first and folds later.',
    perk: 'All-rounder. The fastest wheel on the Grid.',
    foldName: 'WHEEL',
    paint: {
      id: 'bit',
      name: 'Factory',
      shell: '#38cfe8',
      shellDark: '#17809c',
      shellLight: '#b9f6ff',
      accent: '#ff3d81',
      glow: '#e6feff',
    },
    build: {
      head: { x: 10, y: 2, w: 15, h: 12 },
      torso: { x: 9, y: 13, w: 15, h: 11 },
      legW: 6,
      armW: 5,
      back: 'plates',
      crest: 'aerial',
      eyes: 'two',
      fold: 'wheel',
    },
    run: 1,
    jump: 1,
    roll: 1,
    airJumps: 1,
    plating: false,
    ramBreaks: false,
    stats: { speed: 3, jump: 3, roll: 5, armour: 2 },
  },
  {
    id: 'juno',
    name: 'JUNO',
    role: 'Signal runner',
    bio: 'Carried messages across the Grid until there was nobody left to send them. Never stands still.',
    perk: 'Triple jump. Folds into a spinning top.',
    foldName: 'TOP',
    paint: {
      id: 'juno',
      name: 'Factory',
      shell: '#c79bf2',
      shellDark: '#6f4aa5',
      shellLight: '#f0e0ff',
      accent: '#3fd6a8',
      glow: '#eafff6',
    },
    build: {
      head: { x: 12, y: 3, w: 11, h: 10 },
      torso: { x: 12, y: 13, w: 9, h: 11 },
      legW: 4,
      armW: 4,
      back: 'vanes',
      crest: 'petals',
      eyes: 'bar',
      fold: 'top',
    },
    run: 1.06,
    jump: 0.97,
    roll: 0.9,
    airJumps: 2,
    plating: false,
    ramBreaks: false,
    stats: { speed: 4, jump: 5, roll: 3, armour: 1 },
  },
  {
    id: 'tug',
    name: 'TUG',
    role: 'Dock hauler',
    bio: 'Spent forty years pulling barges and complaining about it. Will still carry you home.',
    perk: 'Plating soaks up one hit. Rolls through cracked blocks.',
    foldName: 'DRUM',
    paint: {
      id: 'tug',
      name: 'Factory',
      shell: '#8f9f4f',
      shellDark: '#55622b',
      shellLight: '#d3dd9a',
      accent: '#e8763a',
      glow: '#fff3c9',
    },
    build: {
      head: { x: 13, y: 5, w: 11, h: 8 },
      torso: { x: 6, y: 10, w: 20, h: 14 },
      legW: 7,
      armW: 7,
      back: 'boiler',
      crest: 'funnel',
      eyes: 'one',
      fold: 'drum',
    },
    run: 0.9,
    jump: 0.98,
    roll: 0.93,
    airJumps: 1,
    plating: true,
    ramBreaks: true,
    stats: { speed: 2, jump: 3, roll: 3, armour: 5 },
  },
];

const KEY = 'decodify.hero.v1';

function load(): number {
  try {
    if (typeof localStorage === 'undefined') return 0;
    return Math.max(
      0,
      HEROES.findIndex((hero) => hero.id === localStorage.getItem(KEY)),
    );
  } catch {
    return 0;
  }
}

let index = load();

export function currentHero(): Hero {
  return HEROES[index];
}

export function heroIndex(): number {
  return index;
}

export function setHero(next: number): Hero {
  index = (next + HEROES.length) % HEROES.length;
  try {
    if (typeof localStorage !== 'undefined') localStorage.setItem(KEY, HEROES[index].id);
  } catch {
    // ignore private-mode quota issues
  }
  return HEROES[index];
}

/** The hero's own colours, or the chosen paint job. */
export function heroPaint(hero: Hero = currentHero()): Paint {
  return paintIndex() === 0 ? hero.paint : PAINTS[paintIndex()];
}
