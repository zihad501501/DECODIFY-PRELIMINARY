import Phaser from 'phaser';
import { difficulty } from '@/config/difficulty';
import { DEPTH, GAME } from '@/config/game';
import { sfx } from '@/core/audio';
import { TEX } from '@/core/textures';
import type { GameScene } from '@/scenes/GameScene';

type PressState = 'up' | 'warn' | 'slam' | 'hold' | 'rise';

const HEAD_H = 48;
const WARN_MS = 420;
const HOLD_MS = 420;
const RISE_MS = 620;
const SLAM_SPEED = 1150;

export interface PressOptions {
  /** How far the head travels, in tiles. */
  drop: number;
  /** Rest time at the top, ms. */
  rest?: number;
  /** Start offset into the cycle, ms, so rows of presses can ripple. */
  phase?: number;
}

/**
 * Stamping press. Lethal only while it is coming down; at rest it is a wall.
 * It shakes before every drop, so it can always be read.
 */
export class Press extends Phaser.Physics.Arcade.Image {
  declare body: Phaser.Physics.Arcade.Body;

  mode: PressState = 'up';
  private readonly topY: number;
  private readonly bottomY: number;
  private readonly rest: number;
  private left: number;
  private rod: Phaser.GameObjects.TileSprite;

  constructor(scene: GameScene, x: number, y: number, options: PressOptions) {
    super(scene, x, y, TEX.press);
    scene.add.existing(this);
    scene.physics.add.existing(this);
    this.setDepth(DEPTH.platforms);
    scene.groups.presses.add(this);

    const top = y - GAME.TILE_SIZE / 2;
    this.topY = top + HEAD_H / 2;
    this.bottomY = this.topY + options.drop * GAME.TILE_SIZE;
    this.y = this.topY;
    this.rest = (options.rest ?? 1300) * difficulty().hazardWindow;
    this.left = this.rest + (options.phase ?? 0);

    this.body.setAllowGravity(false);
    this.body.setImmovable(true);
    this.body.setSize(60, HEAD_H);
    this.body.setOffset(2, 0);

    this.rod = scene.add
      .tileSprite(x, top, 20, 16, TEX.piston)
      .setOrigin(0.5, 0)
      .setDepth(DEPTH.platforms - 1);
    this.once('destroy', () => this.rod.destroy());
  }

  get isLethal(): boolean {
    return this.mode === 'slam';
  }

  /** Called by the scene so the press freezes together with hit-stop. */
  step(delta: number): void {
    this.left -= delta;
    switch (this.mode) {
      case 'up':
        if (this.left <= 0) this.enter('warn', WARN_MS);
        break;
      case 'warn':
        this.setX(this.x); // the shake is drawn with displayOrigin, not position
        this.setDisplayOrigin(32 + (Math.floor(this.left / 40) % 2 === 0 ? 1 : -1), HEAD_H / 2);
        if (this.left <= 0) {
          this.setDisplayOrigin(32, HEAD_H / 2);
          this.enter('slam', 0);
        }
        break;
      case 'slam':
        this.y = Math.min(this.bottomY, this.y + (SLAM_SPEED * delta) / 1000);
        if (this.y >= this.bottomY) {
          this.impact();
          this.enter('hold', HOLD_MS);
        }
        break;
      case 'hold':
        if (this.left <= 0) this.enter('rise', RISE_MS);
        break;
      case 'rise': {
        const travel = this.bottomY - this.topY;
        this.y = Math.max(this.topY, this.y - (travel * delta) / RISE_MS);
        if (this.y <= this.topY) this.enter('up', this.rest);
        break;
      }
    }
    this.rod.height = Math.max(1, this.y - HEAD_H / 2 - this.rod.y);
    // Bodies are normally synced before the physics step; keep ours exact.
    this.body.reset(this.x, this.y);
  }

  private enter(mode: PressState, ms: number): void {
    this.mode = mode;
    this.left = ms;
  }

  private impact(): void {
    const scene = this.scene as GameScene;
    const distance = Math.abs(scene.player.x - this.x);
    if (distance > 460) return;
    sfx.play('press', 1 - distance / 520);
    if (distance < 260) scene.cameras.main.shake(90, 0.0035);
    scene.dust(this.x - 26, this.y + HEAD_H / 2, 5);
    scene.dust(this.x + 26, this.y + HEAD_H / 2, 5);
  }
}
