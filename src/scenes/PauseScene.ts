import Phaser from 'phaser';
import { DEPTH, GAME, SCENES } from '@/config/game';
import { sfx } from '@/core/audio';
import { gameState } from '@/systems/GameState';
import { input } from '@/systems/InputManager';
import { Button } from '@/ui/Button';

/** Pause overlay. Runs above the frozen game scene with full keyboard + pointer nav. */
export class PauseScene extends Phaser.Scene {
  private levelId = '1-1';
  private buttons: Button[] = [];
  private actions: Array<() => void> = [];
  private selected = 0;

  constructor() {
    super(SCENES.PAUSE);
  }

  create(data: { levelId?: string }): void {
    this.levelId = data.levelId ?? '1-1';
    this.buttons = [];
    this.actions = [];
    this.selected = 0;
    input.clearTransient();
    sfx.duck(true);
    // The HUD would otherwise show through, touch buttons included.
    this.scene.sleep(SCENES.HUD);
    this.events.once('shutdown', () => sfx.duck(false));

    this.add
      .rectangle(0, 0, GAME.WIDTH, GAME.HEIGHT, 0x05080d, 0.78)
      .setOrigin(0)
      .setScrollFactor(0)
      .setDepth(DEPTH.overlay - 1);

    this.add
      .text(GAME.WIDTH / 2, 124, 'PAUSED', {
        fontFamily: GAME.FONT,
        fontSize: '52px',
        fontStyle: 'bold',
        color: '#ffffff',
        stroke: '#0b1220',
        strokeThickness: 8,
      })
      .setOrigin(0.5)
      .setDepth(DEPTH.overlay);

    const entries: Array<{ label: string; primary?: boolean; run: () => void }> = [
      { label: 'Resume', primary: true, run: () => this.resume() },
      { label: 'Restart level', run: () => this.restart() },
      { label: 'Quit to sector select', run: () => this.quit() },
    ];

    entries.forEach((entry, i) => {
      const btn = new Button(this, GAME.WIDTH / 2, 224 + i * 60, entry.label, {
        primary: entry.primary,
        onClick: entry.run,
      });
      btn.setDepth(DEPTH.overlay);
      this.buttons.push(btn);
      this.actions.push(entry.run);
    });
    this.select(0);

    this.add
      .text(GAME.WIDTH / 2, 426, '↑ ↓  select     ENTER  confirm     ESC  resume     R  restart     M  mute     Q  quit', {
        fontFamily: GAME.MONO,
        fontSize: '12px',
        color: '#c9d6e8',
      })
      .setOrigin(0.5)
      .setDepth(DEPTH.overlay);

    this.input.keyboard?.on('keydown-UP', () => this.move(-1));
    this.input.keyboard?.on('keydown-W', () => this.move(-1));
    this.input.keyboard?.on('keydown-DOWN', () => this.move(1));
    this.input.keyboard?.on('keydown-S', () => this.move(1));
    this.input.keyboard?.on('keydown-ENTER', () => this.actions[this.selected]?.());
    this.input.keyboard?.on('keydown-SPACE', () => this.actions[this.selected]?.());
    this.input.keyboard?.on('keydown-ESC', () => this.resume());
    this.input.keyboard?.on('keydown-P', () => this.resume());
    this.input.keyboard?.on('keydown-R', () => this.restart());
    this.input.keyboard?.on('keydown-M', () => sfx.toggleMute());
    this.input.keyboard?.on('keydown-Q', () => this.quit());
  }

  private select(index: number): void {
    this.selected = (index + this.buttons.length) % this.buttons.length;
    this.buttons.forEach((btn, i) => btn.setSelected(i === this.selected));
  }

  private move(delta: number): void {
    sfx.play('select');
    this.select(this.selected + delta);
  }

  private resume(): void {
    input.clearTransient();
    this.scene.wake(SCENES.HUD);
    this.scene.resume(SCENES.GAME);
    this.scene.stop();
  }

  private restart(): void {
    gameState.restartLevel();
    const manager = this.scene.manager;
    manager.stop(SCENES.PAUSE);
    manager.stop(SCENES.HUD);
    manager.stop(SCENES.GAME);
    manager.start(SCENES.GAME, { levelId: this.levelId });
  }

  private quit(): void {
    const manager = this.scene.manager;
    manager.stop(SCENES.PAUSE);
    manager.stop(SCENES.HUD);
    manager.stop(SCENES.GAME);
    manager.start(SCENES.LEVEL_SELECT);
  }
}
