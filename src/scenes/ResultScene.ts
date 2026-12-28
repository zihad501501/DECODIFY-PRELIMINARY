import Phaser from 'phaser';
import { difficulty } from '@/config/difficulty';
import { DEPTH, GAME, SCENES } from '@/config/game';
import { currentHero } from '@/config/heroes';
import { sfx } from '@/core/audio';
import { heroTexture } from '@/core/textures';
import { getLevel, nextLevel } from '@/levels/worlds';
import { gameState } from '@/systems/GameState';
import { save } from '@/systems/SaveManager';
import { Button } from '@/ui/Button';
import { closeShutter, openShutter } from '@/ui/shutter';
import { defaultParSeconds, formatTime } from '@/utils/rank';
import type { Rank, RunResult } from '@/types';

const RANK_COLORS: Record<Rank, string> = {
  S: '#ffd166',
  A: '#7ef2d0',
  B: '#38e1ff',
  C: '#b9c9dd',
};

/** End-of-level / game-over screen with rank badge, par time, and keyboard nav. */
export class ResultScene extends Phaser.Scene {
  private result!: RunResult;
  private buttons: Button[] = [];
  private actions: Array<() => void> = [];
  private selected = 0;

  constructor() {
    super(SCENES.RESULT);
  }

  create(data: RunResult): void {
    this.result = data;
    this.buttons = [];
    this.actions = [];
    this.selected = 0;

    const complete = data.outcome === 'complete';
    sfx.playMusic(complete ? 'title' : 'story');
    const level = getLevel(data.levelId);
    const next = nextLevel(data.levelId);
    const best = save.bestFor(data.levelId);

    this.add
      .rectangle(0, 0, GAME.WIDTH, GAME.HEIGHT, complete ? 0x0b1d1c : 0x26121b, 0.94)
      .setOrigin(0)
      .setDepth(DEPTH.background);

    this.add
      .text(GAME.WIDTH / 2, 74, complete ? 'SECTOR DECODED' : 'SYSTEM CRASH', {
        fontFamily: GAME.FONT,
        fontSize: '48px',
        fontStyle: 'bold',
        color: complete ? '#7ef2d0' : '#ff8a8a',
        stroke: '#06121f',
        strokeThickness: 8,
      })
      .setOrigin(0.5)
      .setDepth(DEPTH.overlay);

    this.add
      .text(GAME.WIDTH / 2, 122, level?.name ?? data.levelId, {
        fontFamily: GAME.FONT,
        fontSize: '19px',
        color: '#eaf3ff',
      })
      .setOrigin(0.5)
      .setDepth(DEPTH.overlay);

    this.add
      .sprite(GAME.WIDTH / 2 + 330, 236, heroTexture(currentHero().id), complete ? 5 : 7)
      .setScale(4)
      .setFlipX(true)
      .setDepth(DEPTH.overlay);
    this.add
      .text(GAME.WIDTH / 2 + 330, 312, difficulty().label, {
        fontFamily: GAME.MONO,
        fontSize: '13px',
        color: difficulty().color,
      })
      .setOrigin(0.5)
      .setDepth(DEPTH.overlay);

    if (complete && data.rank) {
      this.add
        .text(GAME.WIDTH / 2 - 210, 212, data.rank, {
          fontFamily: GAME.FONT,
          fontSize: '78px',
          fontStyle: 'bold',
          color: RANK_COLORS[data.rank],
          stroke: '#06121f',
          strokeThickness: 8,
        })
        .setOrigin(0.5)
        .setDepth(DEPTH.overlay);

      this.add
        .text(GAME.WIDTH / 2 - 210, 264, 'RANK', {
          fontFamily: GAME.MONO,
          fontSize: '12px',
          color: '#9fb4cc',
        })
        .setOrigin(0.5)
        .setDepth(DEPTH.overlay);
    }

    const parSec = Math.round(
      (level?.parTime ?? defaultParSeconds(level?.map[0]?.length ?? 60)) * difficulty().par,
    );
    const timeStr = data.timeMs !== undefined ? formatTime(data.timeMs) : '--';
    const fragsTotal = data.fragmentsTotal ?? 0;
    const fragsStr = `${data.fragments ?? 0} / ${fragsTotal}`;

    const lines = complete
      ? [
          `Time         ${timeStr}  (par ${parSec}s)`,
          `Fragments    ${fragsStr}`,
          `Coins        ${data.coins}`,
          `Score        ${data.score}`,
          `Deaths       ${data.deaths ?? 0}   ·   Lives ${data.lives}`,
        ]
      : [
          `Time         ${timeStr}`,
          `Coins        ${data.coins}`,
          `Score        ${data.score}`,
        ];

    this.add
      .text(complete && data.rank ? GAME.WIDTH / 2 + 40 : GAME.WIDTH / 2, 166, lines.join('\n'), {
        fontFamily: GAME.MONO,
        fontSize: '15px',
        color: '#dbe7ff',
        align: 'left',
        lineSpacing: 7,
      })
      .setOrigin(0.5, 0)
      .setDepth(DEPTH.overlay);

    if (complete && best) {
      const bestTime = best.timeMs ? formatTime(best.timeMs) : '--';
      this.add
        .text(
          GAME.WIDTH / 2,
          324,
          `BEST   Rank ${best.rank ?? '-'}  ·  ${bestTime}  ·  ${best.fragments ?? 0}/3 fragments  ·  ${best.score} pts`,
          {
            fontFamily: GAME.MONO,
            fontSize: '12px',
            color: '#9fb4cc',
          },
        )
        .setOrigin(0.5)
        .setDepth(DEPTH.overlay);
    }

    const choices: Array<{ label: string; primary?: boolean; run: () => void }> =
      complete && next
        ? [
            { label: `Next: ${next.name}`, primary: true, run: () => this.startNext(next.id) },
            { label: 'Retry this sector', run: () => this.retry() },
            { label: 'Sector select', run: () => this.toSelect() },
          ]
        : [
            {
              label: complete ? 'Back to sector select' : 'Try again',
              primary: true,
              run: () => (complete ? this.toSelect() : this.retry()),
            },
            { label: complete ? 'Replay this sector' : 'Sector select', run: () => (complete ? this.retry() : this.toSelect()) },
          ];

    choices.forEach((choice, i) => {
      const btn = new Button(this, GAME.WIDTH / 2, 376 + i * 52, choice.label, {
        width: 260,
        height: 42,
        primary: choice.primary,
        onClick: choice.run,
      });
      btn.setDepth(DEPTH.overlay);
      this.buttons.push(btn);
      this.actions.push(choice.run);
    });
    this.select(0);

    this.add
      .text(
        GAME.WIDTH / 2,
        GAME.HEIGHT - 20,
        complete && next
          ? 'ENTER  next     ↑ ↓  choose     R  retry     ESC  sector select'
          : 'ENTER  confirm     ↑ ↓  choose     R  retry     ESC  sector select',
        { fontFamily: GAME.MONO, fontSize: '11px', color: '#c9d6e8' },
      )
      .setOrigin(0.5)
      .setDepth(DEPTH.overlay);

    this.input.keyboard?.on('keydown-UP', () => this.move(-1));
    this.input.keyboard?.on('keydown-W', () => this.move(-1));
    this.input.keyboard?.on('keydown-DOWN', () => this.move(1));
    this.input.keyboard?.on('keydown-S', () => this.move(1));
    this.input.keyboard?.on('keydown-ENTER', () => this.actions[this.selected]?.());
    this.input.keyboard?.on('keydown-SPACE', () => this.actions[this.selected]?.());
    this.input.keyboard?.on('keydown-ESC', () => this.toSelect());
    this.input.keyboard?.on('keydown-R', () => this.retry());
    this.input.keyboard?.on('keydown-M', () => sfx.toggleMute());
    openShutter(this);
  }

  private select(index: number): void {
    this.selected = (index + this.buttons.length) % this.buttons.length;
    this.buttons.forEach((btn, i) => btn.setSelected(i === this.selected));
  }

  private move(delta: number): void {
    sfx.play('select');
    this.select(this.selected + delta);
  }

  private startNext(levelId: string): void {
    this.leave(() => {
      gameState.startLevel(levelId);
      this.scene.start(SCENES.LOADING, { levelId });
    });
  }

  private retry(): void {
    this.leave(() => {
      gameState.startRun(this.result.levelId);
      this.scene.start(SCENES.GAME, { levelId: this.result.levelId, shutter: true });
    });
  }

  private toSelect(): void {
    this.leave(() => {
      gameState.reset();
      this.scene.start(SCENES.LEVEL_SELECT);
    });
  }

  private leave(then: () => void): void {
    closeShutter(this, then);
  }
}
