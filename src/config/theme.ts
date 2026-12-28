import type { Theme, ThemeName } from '@/types';

/**
 * Visual themes. A level picks one with `"theme": "neon"`.
 *
 * Colours are plain numbers so you can pass them straight to Phaser.
 * `tiles` picks the procedural tile set, `backdrop` the parallax style and
 * `music` the synth track.
 */
export const THEMES: Record<ThemeName, Theme> = {
  /** World 1: an overgrown machine yard, the last sector still running. */
  meadow: {
    sky: 0x8fc7d6,
    hillFar: 0x7fae9c,
    hillNear: 0x558a72,
    cloud: 0xeef7f4,
    accent: 0x3f8f4a,
    tiles: 'grass',
    backdrop: 'scrapyard',
    music: 'boot',
  },
  cave: {
    sky: 0x191a2b,
    hillFar: 0x2b2d46,
    hillNear: 0x3a3d5c,
    cloud: 0x4b4e73,
    accent: 0x8f7bd8,
    tiles: 'grass',
    backdrop: 'scrapyard',
    music: 'boot',
  },
  dusk: {
    sky: 0x3b2b57,
    hillFar: 0x5b3f74,
    hillNear: 0x7c4f7e,
    cloud: 0xf0b8a8,
    accent: 0xe38f5c,
    tiles: 'grass',
    backdrop: 'scrapyard',
    music: 'boot',
  },
  /** World 2: the neon data grid. */
  neon: {
    sky: 0x070b1f,
    hillFar: 0x13204a,
    hillNear: 0x1d2f6b,
    cloud: 0x38e1ff,
    accent: 0x38e1ff,
    tiles: 'circuit',
    backdrop: 'digital',
    music: 'grid',
  },
  /** World 2 finale: the corrupted core. */
  glitch: {
    sky: 0x14051a,
    hillFar: 0x2d0b33,
    hillNear: 0x4a1150,
    cloud: 0xff3d81,
    accent: 0xff3d81,
    tiles: 'corrupt',
    backdrop: 'digital',
    music: 'core',
  },
  /** World 3: the Foundry, from cold steel to open flame. */
  foundry: {
    sky: 0x1c2733,
    hillFar: 0x2a3846,
    hillNear: 0x3a4a59,
    cloud: 0x6d7f8f,
    accent: 0xe8c33c,
    tiles: 'foundry',
    backdrop: 'industrial',
    music: 'foundry',
  },
  slag: {
    sky: 0x2b1518,
    hillFar: 0x45221f,
    hillNear: 0x5e2f26,
    cloud: 0xff9a4a,
    accent: 0xff8a3a,
    tiles: 'slag',
    backdrop: 'industrial',
    music: 'foundry',
  },
  furnace: {
    sky: 0x190a0c,
    hillFar: 0x3a1412,
    hillNear: 0x581d15,
    cloud: 0xffb347,
    accent: 0xffb03a,
    tiles: 'slag',
    backdrop: 'industrial',
    music: 'foundry',
  },
};

export const THEME_NAMES = Object.keys(THEMES) as ThemeName[];

export function resolveTheme(name?: string): Theme {
  if (name && name in THEMES) return THEMES[name as ThemeName];
  return THEMES.meadow;
}
