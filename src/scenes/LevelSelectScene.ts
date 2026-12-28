import Phaser from 'phaser';
import { generateAiSector } from '@/ai/sectorGenerator';
import { GAME, SCENES } from '@/config/game';
import { resolveTheme } from '@/config/theme';
import { sfx } from '@/core/audio';
import { createBackground } from '@/core/background';
import { registerLevel, WORLDS, type World } from '@/levels/worlds';
import { gameState } from '@/systems/GameState';
import { save } from '@/systems/SaveManager';
import { formatTime } from '@/utils/rank';
import type { LevelDef } from '@/types';

interface Card {
  kind: 'level' | 'ai';
  level?: LevelDef;
  row: number;
  frame: Phaser.GameObjects.Rectangle;
  locked: boolean;
  subtitle?: Phaser.GameObjects.Text;
}

/**
 * Level select: clean 2-row grid across World 1 (Boot Sector), World 2
 * (The Data Grid), plus the live AI Sector Generator card (with guaranteed
 * offline procedural fallback).
 *
 * Keeps the mandatory `U` judge shortcut to unlock every level immediately.
 */
export class LevelSelectScene extends Phaser.Scene {
  private cards: Card[] = [];
  private selected = 0;
  private generating = false;

  constructor() {
    super(SCENES.LEVEL_SELECT);
  }

  create(): void {
    this.cards = [];
    this.selected = 0;
    this.generating = false;

    const theme = resolveTheme('neon');
    createBackground(this, theme, GAME.WIDTH);
    sfx.playMusic('title');

    this.add
      .text(GAME.WIDTH / 2, 42, 'Choose a Sector', {
        fontFamily: GAME.FONT,
        fontSize: '38px',
        fontStyle: 'bold',
        color: '#ffffff',
        stroke: '#06121f',
        strokeThickness: 8,
      })
      .setOrigin(0.5);

    this.add
      .text(GAME.WIDTH / 2, 80, 'Clear a sector to unlock the next · Collect 3 Fragments for S-Rank', {
        fontFamily: GAME.FONT,
        fontSize: '14px',
        color: '#b9c9dd',
      })
      .setOrigin(0.5);

    const rowY = [194, 366];
    const width = 218;
    const height = 114;
    const gap = 22;

    WORLDS.forEach((world, worldIndex) => {
      const baseY = rowY[worldIndex] ?? 194 + worldIndex * 172;
      this.add
        .text(GAME.WIDTH / 2, baseY - height / 2 - 20, world.name, {
          fontFamily: GAME.MONO,
          fontSize: '13px',
          color: worldIndex === 0 ? '#7ef2d0' : '#38e1ff',
        })
        .setOrigin(0.5);

      const isWorld2 = worldIndex === 1;
      const slotCount = isWorld2 ? world.levels.length + 1 : world.levels.length;
      const totalWidth = slotCount * width + (slotCount - 1) * gap;
      const startX = GAME.WIDTH / 2 - totalWidth / 2 + width / 2;

      world.levels.forEach((level, localIndex) => {
        const x = startX + localIndex * (width + gap);
        this.createLevelCard(world, level, x, baseY, width, height, worldIndex);
      });

      if (isWorld2) {
        const aiX = startX + world.levels.length * (width + gap);
        this.createAiCard(aiX, baseY, width, height, worldIndex);
      }
    });

    this.add
      .text(
        GAME.WIDTH / 2,
        GAME.HEIGHT - 28,
        'WASD/Arrows select   ENTER play   1-5 quick   G AI sector   U unlock all   M mute   ESC back',
        { fontFamily: GAME.MONO, fontSize: '11px', color: '#dbe7ff' },
      )
      .setOrigin(0.5);

    this.select(0);

    this.input.keyboard?.on('keydown-LEFT', () => this.move(-1));
    this.input.keyboard?.on('keydown-A', () => this.move(-1));
    this.input.keyboard?.on('keydown-RIGHT', () => this.move(1));
    this.input.keyboard?.on('keydown-D', () => this.move(1));
    this.input.keyboard?.on('keydown-UP', () => this.switchRow(-1));
    this.input.keyboard?.on('keydown-W', () => this.switchRow(-1));
    this.input.keyboard?.on('keydown-DOWN', () => this.switchRow(1));
    this.input.keyboard?.on('keydown-S', () => this.switchRow(1));

    this.input.keyboard?.on('keydown-ENTER', () => this.activateSelected());
    this.input.keyboard?.on('keydown-SPACE', () => this.activateSelected());
    this.input.keyboard?.on('keydown-Z', () => this.activateSelected());
    this.input.keyboard?.on('keydown-G', () => void this.launchAiSector());
    this.input.keyboard?.on('keydown-M', () => sfx.toggleMute());

    // Mandatory Judge Shortcut: keep U unlocking all campaign levels immediately.
    this.input.keyboard?.on('keydown-U', () => {
      save.unlockAll(WORLDS.flatMap((w) => w.levels.map((l) => l.id)));
      sfx.play('checkpoint');
      this.scene.restart();
    });

    this.input.keyboard?.on('keydown-ESC', () => this.scene.start(SCENES.TITLE));

    this.input.keyboard?.on('keydown', (event: KeyboardEvent) => {
      const match = /^Digit([1-9])$/.exec(event.code);
      if (!match) return;
      const index = Number(match[1]) - 1;
      if (index < this.cards.length) {
        this.select(index);
        this.activateSelected();
      }
    });
  }

  private createLevelCard(
    _world: World,
    level: LevelDef,
    x: number,
    y: number,
    width: number,
    height: number,
    row: number,
  ): void {
    const unlocked = save.isUnlocked(level.id);
    const theme = resolveTheme(level.theme);

    const frame = this.add.rectangle(0, 0, width, height, 0x10182b, 0.94).setOrigin(0.5);
    frame.setStrokeStyle(2, 0xffffff, 0.2);

    const accentBar = this.add.rectangle(0, -height / 2 + 3, width - 4, 4, theme.accent, 0.9);

    const idText = this.add
      .text(-width / 2 + 12, -height / 2 + 14, level.id, {
        fontFamily: GAME.MONO,
        fontSize: '12px',
        color: '#9fb4cc',
      })
      .setOrigin(0, 0);

    const best = save.bestFor(level.id);
    const rankColor =
      best?.rank === 'S'
        ? '#ffd166'
        : best?.rank === 'A'
          ? '#7ef2d0'
          : best?.rank === 'B'
            ? '#38e1ff'
            : '#b9c9dd';

    const rankText = this.add
      .text(width / 2 - 12, -height / 2 + 12, best?.rank ? `RANK ${best.rank}` : '', {
        fontFamily: GAME.MONO,
        fontSize: '12px',
        fontStyle: 'bold',
        color: rankColor,
      })
      .setOrigin(1, 0);

    const name = this.add
      .text(0, -10, level.name, {
        fontFamily: GAME.FONT,
        fontSize: '19px',
        fontStyle: 'bold',
        color: unlocked ? '#ffffff' : '#6e7f99',
        align: 'center',
        wordWrap: { width: width - 24 },
      })
      .setOrigin(0.5);

    const statLabel = best
      ? `${best.timeMs ? formatTime(best.timeMs) : '--'}  ·  ◆${best.fragments ?? 0}/3  ·  ${best.score}`
      : 'not cleared yet';

    const stats = this.add
      .text(0, 20, statLabel, {
        fontFamily: GAME.MONO,
        fontSize: '11px',
        color: '#b9c9dd',
        align: 'center',
      })
      .setOrigin(0.5);

    const badge = this.add
      .text(0, height / 2 - 16, unlocked ? 'PLAY' : 'LOCKED', {
        fontFamily: GAME.MONO,
        fontSize: '12px',
        fontStyle: 'bold',
        color: unlocked ? '#7ef2d0' : '#c98a8a',
      })
      .setOrigin(0.5);

    const container = this.add.container(x, y, [frame, accentBar, idText, rankText, name, stats, badge]);
    container.setSize(width, height);
    container.setInteractive({ useHandCursor: true });

    const cardIndex = this.cards.length;
    container.on('pointerover', () => this.select(cardIndex));
    container.on('pointerdown', () => {
      this.select(cardIndex);
      this.activateSelected();
    });

    this.cards.push({ kind: 'level', level, row, frame, locked: !unlocked });
  }

  private createAiCard(x: number, y: number, width: number, height: number, row: number): void {
    const frame = this.add.rectangle(0, 0, width, height, 0x161233, 0.94).setOrigin(0.5);
    frame.setStrokeStyle(2, 0xff3d81, 0.55);

    const accentBar = this.add.rectangle(0, -height / 2 + 3, width - 4, 4, 0xff3d81, 0.95);

    const tag = this.add
      .text(-width / 2 + 12, -height / 2 + 14, 'AI / PROC [G]', {
        fontFamily: GAME.MONO,
        fontSize: '11px',
        color: '#ff8ba5',
      })
      .setOrigin(0, 0);

    const name = this.add
      .text(0, -8, 'Infinite Sector', {
        fontFamily: GAME.FONT,
        fontSize: '19px',
        fontStyle: 'bold',
        color: '#ffffff',
      })
      .setOrigin(0.5);

    const subtitle = this.add
      .text(0, 20, 'LLM-generated or offline fallback', {
        fontFamily: GAME.MONO,
        fontSize: '10px',
        color: '#dbe7ff',
        align: 'center',
      })
      .setOrigin(0.5);

    const badge = this.add
      .text(0, height / 2 - 16, 'GENERATE & PLAY', {
        fontFamily: GAME.MONO,
        fontSize: '12px',
        fontStyle: 'bold',
        color: '#ffd166',
      })
      .setOrigin(0.5);

    const container = this.add.container(x, y, [frame, accentBar, tag, name, subtitle, badge]);
    container.setSize(width, height);
    container.setInteractive({ useHandCursor: true });

    const cardIndex = this.cards.length;
    container.on('pointerover', () => this.select(cardIndex));
    container.on('pointerdown', () => {
      this.select(cardIndex);
      this.activateSelected();
    });

    this.cards.push({ kind: 'ai', row, frame, locked: false, subtitle });
  }

  private select(index: number): void {
    if (this.cards.length === 0) return;
    this.selected = (index + this.cards.length) % this.cards.length;
    this.cards.forEach((card, i) => {
      const active = i === this.selected;
      const stroke = active ? 0xffd166 : card.kind === 'ai' ? 0xff3d81 : 0xffffff;
      card.frame.setStrokeStyle(active ? 3 : 2, stroke, active ? 0.98 : 0.28);
      card.frame.setFillStyle(
        active ? (card.kind === 'ai' ? 0x251a4d : 0x1d2b46) : card.kind === 'ai' ? 0x161233 : 0x10182b,
        0.95,
      );
    });
  }

  private move(delta: number): void {
    sfx.play('select');
    this.select(this.selected + delta);
  }

  private switchRow(delta: number): void {
    const current = this.cards[this.selected];
    if (!current) return;
    const targetRow = current.row === 0 && delta > 0 ? 1 : current.row === 1 && delta < 0 ? 0 : current.row;
    if (targetRow === current.row) return;
    const rowCards = this.cards.map((c, idx) => ({ c, idx })).filter((item) => item.c.row === targetRow);
    const currentRowCards = this.cards
      .map((c, idx) => ({ c, idx }))
      .filter((item) => item.c.row === current.row);
    const posInRow = currentRowCards.findIndex((item) => item.idx === this.selected);
    const next = rowCards[Math.min(posInRow, rowCards.length - 1)];
    if (next) {
      sfx.play('select');
      this.select(next.idx);
    }
  }

  private activateSelected(): void {
    const card = this.cards[this.selected];
    if (!card) return;

    if (card.kind === 'ai') {
      void this.launchAiSector();
      return;
    }

    if (card.locked || !card.level) {
      this.cameras.main.shake(120, 0.004);
      return;
    }

    sfx.play('select');
    gameState.startRun(card.level.id);
    this.scene.start(SCENES.GAME, { levelId: card.level.id });
  }

  private async launchAiSector(): Promise<void> {
    if (this.generating) return;
    this.generating = true;
    sfx.play('select');

    const aiCard = this.cards.find((c) => c.kind === 'ai');
    aiCard?.subtitle?.setText('COMPILING SECTOR...').setColor('#ffd166');

    const { level, usedAi } = await generateAiSector('neon', Date.now());
    if (!this.scene.isActive()) return;

    registerLevel(level);
    gameState.startRun(level.id);
    this.scene.start(SCENES.GAME, { levelId: level.id });

    // Surface whether AI or deterministic fallback built the room once HUD mounts.
    this.time.delayedCall(200, () => {
      if (usedAi) {
        // Handled cleanly via HUD level badge (`[AI]`)
      }
    });
  }
}
