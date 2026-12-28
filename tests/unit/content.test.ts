import { readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { DIFFICULTIES, DIFFICULTY_ORDER, hardest } from '@/config/difficulty';
import { HEROES } from '@/config/heroes';
import { linesFor, type Moment } from '@/core/voice';
import { SONGS } from '@/core/music';
import { BRIEFINGS } from '@/data/story';
import voiceLines from '@/data/voiceLines.json';
import { WORLDS } from '@/levels/worlds';

describe('voices', () => {
  it('has a clip on disk for every line, and no leftovers', () => {
    const lines = Object.keys(voiceLines).sort();
    const clips = readdirSync('public/voice')
      .map((file) => file.replace(/\.mp3$/, ''))
      .sort();
    expect(clips).toEqual(lines);
  });

  it('gives every hero something to say at every moment', () => {
    const moments: Moment[] = ['start', 'chat', 'hurt', 'checkpoint', 'boss', 'lose', 'win', 'pick'];
    for (const hero of HEROES) {
      for (const moment of moments) {
        expect(linesFor(hero.id, moment).length, `${hero.id} ${moment}`).toBeGreaterThan(0);
      }
    }
  });
});

describe('story', () => {
  it('briefs the player before every campaign level', () => {
    for (const level of WORLDS.flatMap((world) => world.levels)) {
      expect(BRIEFINGS[level.id], level.id).toBeDefined();
    }
  });
});

describe('difficulty', () => {
  it('gets harder in every way from easy to hard', () => {
    const [easy, medium, hard] = DIFFICULTY_ORDER.map((id) => DIFFICULTIES[id]);
    for (const [a, b] of [
      [easy, medium],
      [medium, hard],
    ]) {
      expect(a.lives).toBeGreaterThan(b.lives);
      expect(a.enemySpeed).toBeLessThan(b.enemySpeed);
      expect(a.hazardWindow).toBeGreaterThan(b.hazardWindow);
      expect(a.bossHp).toBeLessThan(b.bossHp);
      expect(a.score).toBeLessThan(b.score);
    }
  });

  it('remembers the hardest clear', () => {
    expect(hardest('easy', 'hard')).toBe('hard');
    expect(hardest(undefined, 'easy')).toBe('easy');
    expect(hardest('medium', undefined)).toBe('medium');
  });
});

describe('music', () => {
  it('keeps every pattern 16 steps long and every lead note inside its loop', () => {
    for (const [name, song] of Object.entries(SONGS)) {
      const rows = [song.bass, song.kick, song.snare, song.hat, song.anvil ?? song.hat];
      for (const row of rows) expect(row, name).toHaveLength(16);
      const steps = song.chords.length * 16;
      for (const [start, , length] of song.lead) {
        expect(start + length, `${name} note at ${start}`).toBeLessThanOrEqual(steps);
      }
    }
  });
});
