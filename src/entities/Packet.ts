import Phaser from 'phaser';
import { difficulty } from '@/config/difficulty';
import { DEPTH } from '@/config/game';
import { TEX } from '@/core/textures';
import type { GameScene } from '@/scenes/GameScene';

export interface PacketOptions {
  texture?: string;
  /** Launch velocity, px/s. Defaults to a flat shot in `dir`. */
  vx?: number;
  vy?: number;
  /** Lobbed shots fall. */
  gravity?: boolean;
  /** Collision box, centred on the image. */
  size?: { width: number; height: number };
  /** Whether a dash can knock it away. */
  deflectable?: boolean;
  lifespan?: number;
}

/**
 * Anything thrown at the player: turret rivets, KILN's embers and shockwaves.
 * Costs a life on impact. Most can be knocked away with a dash.
 */
export class Packet extends Phaser.Physics.Arcade.Image {
  declare body: Phaser.Physics.Arcade.Body;

  readonly deflectable: boolean;

  constructor(scene: GameScene, x: number, y: number, dir: number, options: PacketOptions = {}) {
    super(scene, x, y, options.texture ?? TEX.packet);
    scene.add.existing(this);
    scene.physics.add.existing(this);
    this.setDepth(DEPTH.enemies + 1);
    this.deflectable = options.deflectable ?? true;

    scene.groups.projectiles.add(this);
    const pace = difficulty().shotSpeed;
    this.body.setAllowGravity(options.gravity ?? false);
    this.body.setImmovable(true);
    this.body.setSize(options.size?.width ?? 10, options.size?.height ?? 10, true);
    this.body.setVelocity((options.vx ?? dir * 215) * pace, options.vy ?? 0);
    this.setFlipX(dir < 0);

    scene.time.delayedCall(options.lifespan ?? 2800, () => {
      if (this.active) this.destroy();
    });
  }

  pop(tint = 0xff5470): void {
    if (!this.active) return;
    const { scene, x, y } = this;
    const emitter = scene.add.particles(x, y, TEX.spark, {
      speed: { min: 40, max: 130 },
      angle: { min: 0, max: 360 },
      lifespan: 220,
      scale: { start: 1.2, end: 0 },
      alpha: { start: 1, end: 0 },
      tint,
      emitting: false,
    });
    emitter.setDepth(DEPTH.effects);
    emitter.explode(6);
    scene.time.delayedCall(260, () => emitter.destroy());
    this.destroy();
  }
}
