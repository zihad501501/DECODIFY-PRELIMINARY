import Phaser from 'phaser';
import { difficulty } from '@/config/difficulty';
import { DEPTH } from '@/config/game';
import { TUNING } from '@/config/physics';
import { sfx } from '@/core/audio';
import { input } from '@/systems/InputManager';
import { approach } from '@/utils/math';
import type { PlayerSpec } from '@/content/player';

export const PLAYER_ANIM = {
  idle: 'player-idle',
  run: 'player-run',
  jump: 'player-jump',
  fall: 'player-fall',
  hurt: 'player-hurt',
  fold: 'player-fold',
  roll: 'player-roll',
} as const;

/**
 * Base character controller: acceleration, variable jump, coyote time,
 * jump buffer, one-way drop-through (`S` / ArrowDown), squash & stretch,
 * stomp bounce, hurt knockback and death animation.
 *
 * Subclassed by `HeroPlayer` in `src/content/player.ts` for air jumps, Data Dash and Fold.
 */
export class Player extends Phaser.Physics.Arcade.Sprite {
  declare body: Phaser.Physics.Arcade.Body;

  readonly spec: PlayerSpec;
  dead = false;
  isDashing = false;
  /** True while rolled up into the folded shape. */
  folded = false;

  protected coyote = 0;
  protected buffer = 0;
  protected jumpCutDone = true;
  protected invulnUntil = 0;
  protected facing = 1;
  private dropThroughUntil = 0;
  private wasOnGround = false;

  constructor(scene: Phaser.Scene, x: number, y: number, spec: PlayerSpec) {
    super(scene, x, y, spec.texture, spec.anims.idle[0] ?? 0);
    this.spec = spec;

    scene.add.existing(this);
    scene.physics.add.existing(this);

    this.setDepth(DEPTH.player);
    this.body.setSize(spec.body.width, spec.body.height);
    this.body.setOffset(spec.body.offsetX, spec.body.offsetY);
    this.body.setCollideWorldBounds(false);
    this.ignoreScaleInPhysics();
    this.play(PLAYER_ANIM.idle);
  }

  /**
   * Bug fix (starter): Arcade bodies grow and shrink with their sprite, so the
   * squash-and-stretch tween used to push the hitbox into whatever wall the
   * hero was leaning on. The overlap was then resolved vertically at a tile
   * seam, which killed the jump. Squash is now purely visual.
   */
  private ignoreScaleInPhysics(): void {
    const { body } = this;
    const update = body.updateBounds.bind(body);
    body.updateBounds = () => {
      const { scaleX, scaleY } = this;
      this.setScale(1);
      update();
      this.setScale(scaleX, scaleY);
    };
  }

  /** Facing direction: 1 = right, -1 = left. */
  get direction(): number {
    return this.facing;
  }

  isInvulnerable(time: number): boolean {
    return time < this.invulnUntil;
  }

  /** True when the player is holding Down to drop through a one-way platform. */
  wantsDropThrough(): boolean {
    return !this.dead && !this.isDashing && input.down;
  }

  /** Called by the one-way platform collider when a drop-through begins. */
  beginDropThrough(time: number): void {
    this.dropThroughUntil = time + 240;
    this.coyote = 0;
    if (this.body.velocity.y < 110) {
      this.body.setVelocityY(110);
    }
  }

  /** True briefly after dropping off a one-way platform so BIT passes cleanly. */
  isDroppingThrough(time: number): boolean {
    return time < this.dropThroughUntil;
  }

  /* Movement numbers, overridable so heroes and the folded shape can differ. */
  protected topSpeed(): number {
    return TUNING.maxRun;
  }
  protected groundAccel(): number {
    return TUNING.runAccel;
  }
  protected groundDecel(): number {
    return TUNING.runDecel;
  }
  protected jumpSpeed(): number {
    return TUNING.jumpVelocity;
  }

  /** Optional hook so shattering blocks can extend an active dash. */
  extendDash(_extraMs: number): void {
    // Implemented in HeroPlayer.
  }

  override update(time: number, delta: number): void {
    if (this.dead) return;

    const dt = Math.min(delta, 40) / 1000;
    const onGround = this.body.blocked.down;

    if (onGround && !this.wasOnGround) {
      this.onGroundLanded();
    }
    this.wasOnGround = onGround;

    // While a dash is active, the subclass drives velocity directly.
    if (!this.isDashing) {
      this.body.setMaxVelocity(TUNING.maxRun * 2.2, TUNING.maxFall);

      this.coyote = onGround ? TUNING.coyoteMs : Math.max(0, this.coyote - delta);
      if (input.consumeJump()) this.buffer = TUNING.jumpBufferMs;
      else this.buffer = Math.max(0, this.buffer - delta);

      const dir = (input.right ? 1 : 0) - (input.left ? 1 : 0);
      const target = dir * this.topSpeed();
      const accel = onGround ? (dir !== 0 ? this.groundAccel() : this.groundDecel()) : TUNING.airAccel;
      this.body.setVelocityX(approach(this.body.velocity.x, target, accel * dt));

      if (dir !== 0) {
        this.facing = dir;
        this.setFlipX(dir < 0);
      }

      if (this.buffer > 0) {
        if (this.coyote > 0) {
          this.body.setVelocityY(-this.jumpSpeed());
          this.buffer = 0;
          this.coyote = 0;
          this.jumpCutDone = false;
          this.squash(0.84, 1.18);
          sfx.play('jump');
        } else if (this.tryAirJump()) {
          this.buffer = 0;
          this.jumpCutDone = false;
        }
      }

      if (!input.jumpHeld && !this.jumpCutDone && this.body.velocity.y < 0) {
        this.body.setVelocityY(this.body.velocity.y * TUNING.jumpCut);
        this.jumpCutDone = true;
      }
    }

    this.animate(onGround);

    // --- invulnerability blink -------------------------------------------
    this.setAlpha(this.isInvulnerable(time) ? 0.45 + 0.25 * Math.sin(time / 55) : 1);
  }

  /** Pick the animation for this frame. */
  protected animate(onGround: boolean): void {
    if (!onGround) {
      this.play(this.body.velocity.y < 0 ? PLAYER_ANIM.jump : PLAYER_ANIM.fall, true);
    } else if (Math.abs(this.body.velocity.x) > 18) {
      this.play(PLAYER_ANIM.run, true);
    } else {
      this.play(PLAYER_ANIM.idle, true);
    }
  }

  /** Hook called the frame the player touches ground after being airborne. */
  protected onGroundLanded(): void {
    this.squash(1.16, 0.86);
  }

  /** Extension hook for extra air jumps. */
  protected tryAirJump(): boolean {
    return false;
  }

  /** Quick squash & stretch juice returning smoothly to (1, 1). */
  protected squash(sx: number, sy: number): void {
    this.scene.tweens.killTweensOf(this);
    this.setScale(sx, sy);
    this.scene.tweens.add({
      targets: this,
      scaleX: 1,
      scaleY: 1,
      duration: 110,
      ease: 'Quad.easeOut',
    });
  }

  /** A stomp bounce. Refills the jump so chaining feels good. */
  bounce(strength = TUNING.stompBounce): void {
    this.body.setVelocityY(-strength);
    this.jumpCutDone = true;
    this.squash(0.82, 1.2);
  }

  springBounce(): void {
    this.body.setVelocityY(-TUNING.springVelocity);
    this.jumpCutDone = false;
    this.squash(0.78, 1.28);
    sfx.play('spring');
  }

  /** Take a hit. Returns false when still invulnerable (nothing happened). */
  hurt(fromX: number, time: number): boolean {
    if (this.dead || this.isInvulnerable(time) || this.isDashing) return false;

    this.invulnUntil = time + TUNING.invulnMs * difficulty().invuln;
    const away = this.x < fromX ? -1 : 1;
    this.body.setVelocity(away * TUNING.knockbackX, -TUNING.knockbackY);
    if (!this.folded) this.play(PLAYER_ANIM.hurt, true);
    sfx.play('hurt');

    this.setTint(0xff8a8a);
    this.scene.time.delayedCall(150, () => {
      if (this.active) this.clearTint();
    });
    return true;
  }

  /** Death animation. The scene decides when to restart. */
  kill(): void {
    if (this.dead) return;
    this.dead = true;
    this.isDashing = false;
    this.body.checkCollision.none = true;
    this.body.setVelocity(0, -260);
    this.body.setAllowGravity(true);
    this.play(PLAYER_ANIM.hurt, true);
    this.setTint(0xff6b6b);
    sfx.play('death');
    this.scene.tweens.add({
      targets: this,
      alpha: 0,
      y: this.y - 48,
      duration: 550,
      delay: 120,
    });
  }
}
