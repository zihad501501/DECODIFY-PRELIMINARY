import Phaser from 'phaser';
import { difficulty } from '@/config/difficulty';
import { DEPTH } from '@/config/game';

/** How the player is attacking when they touch an enemy. */
export type Attack = 'stomp' | 'dash' | 'ram';

/** `ignored` means the touch should do nothing at all, to either side. */
export type HitResult = 'killed' | 'blocked' | 'ignored';

/**
 * Base class for anything the player can stomp, dash through or ram.
 */
export abstract class Enemy extends Phaser.Physics.Arcade.Sprite {
  declare body: Phaser.Physics.Arcade.Body;

  alive = true;
  points = 100;
  /** How fast the enemy patrols, px/s. */
  speed = 60;
  spawnIndex?: number;

  constructor(scene: Phaser.Scene, x: number, y: number, texture: string, frame = 0) {
    super(scene, x, y, texture, frame);
    scene.add.existing(this);
    scene.physics.add.existing(this);
    this.setDepth(DEPTH.enemies);
    this.body.setCollideWorldBounds(false);
  }

  override preUpdate(time: number, delta: number): void {
    super.preUpdate(time, delta);
    if (this.alive) this.tick(time, delta);
  }

  /** Patrol speed after difficulty scaling. */
  protected get pace(): number {
    return this.speed * difficulty().enemySpeed;
  }

  /** Respond to an attack from `fromX`. Armoured enemies override this. */
  takeHit(_attack: Attack, _fromX: number): HitResult {
    this.kill();
    return 'killed';
  }

  /** False while touching it is harmless (a crate that has not woken up). */
  get isHarmful(): boolean {
    return true;
  }

  protected abstract tick(time: number, delta: number): void;

  /** Stomped or dash-sliced: flatten, fade, then remove. */
  kill(): void {
    if (!this.alive) return;
    this.alive = false;
    this.body.checkCollision.none = true;
    this.body.setVelocity(0, 0);
    this.body.setAllowGravity(false);
    this.scene.tweens.add({
      targets: this,
      scaleY: 0.15,
      alpha: 0,
      y: this.y + 10,
      duration: 160,
      onComplete: () => this.destroy(),
    });
  }
}
