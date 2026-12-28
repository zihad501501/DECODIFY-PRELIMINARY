import type { MusicTrack } from '@/types';

/**
 * The original soundtrack, written as data. One step is a sixteenth note.
 *
 * `chords` holds one entry per bar (semitones from C4) and sets the loop
 * length. `bass` and the drum rows are 16-character patterns, `x` = hit,
 * `o` = octave up / accent. `lead` notes are [step, semitone, length].
 */
export interface Song {
  bpm: number;
  chords: number[][];
  bass: string;
  kick: string;
  snare: string;
  hat: string;
  /** Struck metal: the Foundry's own percussion. */
  anvil?: string;
  /** Plays the bar's chord as running sixteenths. */
  arp?: boolean;
  lead: Array<[step: number, semitone: number, length: number]>;
  leadWave: OscillatorType;
  /** Overall level, so quiet and busy songs sit at the same loudness. */
  gain: number;
}

const D = 2;
const REST = '................';

export const SONGS: Record<MusicTrack, Song> = {
  /** Slow, wide and hopeful: the crew setting out. */
  title: {
    bpm: 92,
    chords: [
      [D, D + 3, D + 7],
      [D - 4, D, D + 3],
      [D + 3, D + 7, D + 10],
      [D - 2, D + 2, D + 5],
      [D, D + 3, D + 7],
      [D - 4, D, D + 3],
      [D - 7, D - 4, D],
      [D - 5, D - 1, D + 2],
    ],
    bass: 'x.....x.x.....x.',
    kick: 'x.......x.x.....',
    snare: '....x.......x...',
    hat: '..x...x...x...x.',
    anvil: '............x...',
    arp: true,
    lead: [
      [0, 9, 6], [6, 14, 2], [8, 12, 8],
      [16, 10, 6], [22, 9, 2], [24, 5, 8],
      [32, 12, 6], [38, 17, 2], [40, 16, 8],
      [48, 12, 4], [52, 14, 4], [56, 9, 8],
      [64, 14, 6], [70, 17, 2], [72, 21, 8],
      [80, 19, 6], [86, 17, 2], [88, 14, 8],
      [96, 12, 4], [100, 14, 4], [104, 17, 4], [108, 14, 4],
      [112, 13, 12],
    ],
    leadWave: 'sawtooth',
    gain: 0.95,
  },
  /** Bare and close, under the story panels. */
  story: {
    bpm: 66,
    chords: [
      [D, D + 3, D + 7],
      [D - 2, D + 2, D + 5],
      [D - 4, D, D + 3],
      [D - 5, D - 2, D + 2],
    ],
    bass: 'x...............',
    kick: REST,
    snare: REST,
    hat: REST,
    arp: true,
    lead: [[4, 14, 8], [20, 12, 8], [36, 10, 6], [44, 9, 4], [52, 9, 10]],
    leadWave: 'triangle',
    gain: 1.15,
  },
  /** World 1: a bright workshop shuffle. */
  boot: {
    bpm: 118,
    chords: [
      [-5, -1, 2],
      [-3, 0, 4],
      [0, 4, 7],
      [-5, -1, 2],
    ],
    bass: 'x..x..x.x..x..o.',
    kick: 'x...x...x...x...',
    snare: '....x.......x..x',
    hat: 'x.x.x.x.x.x.x.x.',
    anvil: '......x.......x.',
    lead: [
      [0, 14, 2], [3, 11, 2], [6, 7, 2], [8, 9, 3], [12, 11, 3],
      [16, 12, 2], [19, 16, 2], [22, 12, 2], [24, 9, 6],
      [32, 7, 2], [35, 12, 2], [38, 16, 2], [40, 19, 4], [44, 16, 3],
      [48, 14, 3], [52, 11, 3], [56, 7, 6],
    ],
    leadWave: 'square',
    gain: 0.85,
  },
  /** World 2: glassy sequencer over a driving pulse. */
  grid: {
    bpm: 128,
    chords: [
      [-3, 0, 4],
      [-7, -3, 0],
      [0, 4, 7],
      [-5, -1, 2],
    ],
    bass: 'x.xx.xx.x.xx.xo.',
    kick: 'x...x...x...x...',
    snare: '....x.......x...',
    hat: '..x...x...x.x.x.',
    arp: true,
    lead: [
      [0, 16, 3], [4, 12, 3], [10, 9, 5],
      [16, 17, 3], [20, 16, 3], [26, 12, 5],
      [32, 19, 3], [36, 16, 3], [42, 12, 5],
      [48, 14, 3], [52, 11, 3], [56, 14, 3], [60, 11, 3],
    ],
    leadWave: 'triangle',
    gain: 0.85,
  },
  /** World 2 finale: the same road, coming apart. */
  core: {
    bpm: 136,
    chords: [
      [-8, -5, -1],
      [-7, -4, 0],
      [-8, -5, -1],
      [-10, -7, -3],
    ],
    bass: 'xx.xx.xxxx.xx.xo',
    kick: 'x..x..x.x..x..x.',
    snare: '....x.......x.x.',
    hat: 'x.xxx.xxx.xxx.xx',
    anvil: '...x......x.....',
    lead: [
      [0, 11, 2], [2, 12, 2], [4, 7, 4], [10, 4, 4],
      [16, 12, 2], [18, 11, 2], [20, 8, 4], [26, 5, 4],
      [32, 16, 2], [34, 12, 2], [36, 11, 4], [42, 7, 4],
      [48, 9, 2], [50, 11, 2], [52, 14, 4], [58, 9, 5],
    ],
    leadWave: 'sawtooth',
    gain: 0.75,
  },
  /** World 3: the presses set the tempo. */
  foundry: {
    bpm: 104,
    chords: [
      [0, 3, 7],
      [0, 3, 7],
      [-4, 0, 3],
      [-5, -1, 2],
    ],
    bass: 'x..xx...x..xx.o.',
    kick: 'x.....x.x.......',
    snare: '....x.......x...',
    hat: 'x.x.x.x.x.x.xxx.',
    anvil: 'x..x..x...x.x...',
    lead: [
      [0, 12, 5], [6, 15, 2], [8, 14, 4], [12, 10, 4],
      [16, 12, 10], [28, 7, 3],
      [32, 8, 5], [38, 12, 2], [40, 15, 4], [44, 12, 4],
      [48, 14, 6], [56, 11, 7],
    ],
    leadWave: 'sawtooth',
    gain: 0.85,
  },
  /** KILN: everything at once. */
  boss: {
    bpm: 150,
    chords: [
      [-8, -5, -1],
      [-8, -5, -1],
      [-4, 0, 3],
      [-6, -2, 1],
      [-8, -5, -1],
      [-8, -5, -1],
      [-3, 0, 4],
      [-1, 3, 6],
    ],
    bass: 'x.xxx.xxx.xxx.xo',
    kick: 'x..xx...x..xx.x.',
    snare: '....x.......x...',
    hat: 'x.x.x.x.x.x.x.x.',
    anvil: 'x.....x.....x...',
    arp: true,
    lead: [
      [0, 16, 6], [6, 11, 2], [8, 12, 4], [12, 11, 4],
      [16, 7, 10], [28, 11, 4],
      [32, 15, 6], [38, 12, 2], [40, 8, 8],
      [48, 10, 6], [56, 13, 8],
      [64, 16, 6], [70, 19, 2], [72, 23, 4], [76, 19, 4],
      [80, 16, 12],
      [96, 21, 6], [102, 19, 2], [104, 16, 8],
      [112, 15, 4], [116, 18, 4], [120, 23, 8],
    ],
    leadWave: 'sawtooth',
    gain: 0.72,
  },
};
