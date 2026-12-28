import Phaser from 'phaser';
import { DEPTH, GAME } from '@/config/game';
import { TEX } from '@/core/textures';
import type { GameScene } from '@/scenes/GameScene';

export interface BeltOptions {
  /** Length in tiles, to the right of the spawn tile. */
  length: number;
  /** Signed surface speed, px/s. */
  speed: number;
}

/**
 * Conveyor laid over solid ground. The spawn tile is the solid row itself; the
 * scene adds `speed` to whoever is standing on it.
 */
export class Belt extends Phaser.GameObjects.TileSprite {
  readonly speed: number;
  readonly leftX: number;
  readonly rightX: number;
  readonly surfaceY: number;

  constructor(scene: GameScene, x: number, y: number, options: BeltOptions) {
    const half = GAME.TILE_SIZE / 2;
    const width = options.length * GAME.TILE_SIZE;
    super(scene, x - half, y - half, width, 12, TEX.belt);
    scene.add.existing(this);
    this.setOrigin(0, 0).setDepth(DEPTH.oneway);
    this.setFlipX(options.speed < 0);
    this.speed = options.speed;
    this.leftX = x - half;
    this.rightX = this.leftX + width;
    this.surfaceY = y - half;
    scene.belts.push(this);
  }

  step(delta: number): void {
    this.tilePositionX -= (Math.abs(this.speed) * delta) / 1000;
  }

  carries(body: Phaser.Physics.Arcade.Body): boolean {
    return (
      body.blocked.down &&
      Math.abs(body.bottom - this.surfaceY) < 5 &&
      body.center.x > this.leftX &&
      body.center.x < this.rightX
    );
  }
}
