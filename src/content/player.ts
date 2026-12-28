import Phaser from 'phaser';
import { DEPTH } from '@/config/game';
import { currentHero, heroPaint, type Hero } from '@/config/heroes';
import { TUNING } from '@/config/physics';
import { sfx } from '@/core/audio';
import { bus } from '@/core/EventBus';
import { TEX } from '@/core/textures';
import { Player, PLAYER_ANIM } from '@/entities/Player';
import { input } from '@/systems/InputManager';
import type { GameScene } from '@/scenes/GameScene';

export interface PlayerSpec {
  texture: string;
  body: { width: number; height: number; offsetX: number; offsetY: number };
  anims: {
    idle: number[];
    run: number[];
    jump: number[];
    fall: number[];
    hurt: number[];
    fold: number[];
    roll: number[];
  };
  /** Collision box while folded. Fits under a `lowbar` tile. */
  foldedBody: { width: number; height: number; offsetX: number; offsetY: number };
  runFrameRate: number;
}

export const PLAYER_SPEC: PlayerSpec = {
  texture: 'hero',
  body: { width: 16, height: 24, offsetX: 8, offsetY: 5 },
  anims: {
    idle: [0],
    run: [1, 2, 3, 4],
    jump: [5],
    fall: [6],
    hurt: [7],
    fold: [8, 9, 10],
    roll: [11, 12, 13, 14],
  },
  foldedBody: { width: 18, height: 18, offsetX: 7, offsetY: 11 },
  runFrameRate: 12,
};

/** Rolling faster than this knocks enemies out. */
const RAM_SPEED = 290;

/**
 * The playable hero. Numbers come from `src/config/heroes.ts`.
 *
 * Abilities over the base controller:
 *  - Air jump: one or two mid-air jumps, refilled on landing or stomping.
 *  - Data Dash (`Shift` / `X` / `K`): delta-timed horizontal burst that leaves
 *    afterimages, shatters BreakableBlocks and slices enemies and shots.
 *  - Fold (`C` / `F` / `L`): curl up. Faster, shorter, and heavy enough to ram.
 *    Jumping in mid-air unfolds and spends an air jump in one move.
 */
export class HeroPlayer extends Player {
  readonly hero: Hero = currentHero();
  /** TUG only: does the plating still have a hit left in it? */
  plated = this.hero.plating;
  private readonly accent = Phaser.Display.Color.HexStringToColor(heroPaint(this.hero).accent).color;
  private foldAnimUntil = 0;
  private airJumps = this.hero.airJumps;
  private dashCharges = 1;
  private dashRemainingMs = 0;
  private dashCooldownMsLeft = 0;
  private ghostTimerMs = 0;
  private dashReadyNotified = true;

  override update(time: number, delta: number): void {
    if (this.dead) return;

    const frameDelta = Math.min(delta, 40);

    if (input.consumeFold() && !this.isDashing) this.toggleFold(time);

    if (!this.isDashing && this.dashCooldownMsLeft > 0) {
      this.dashCooldownMsLeft = Math.max(0, this.dashCooldownMsLeft - frameDelta);
    }

    if (this.body.blocked.down && !this.isDashing) {
      this.airJumps = this.hero.airJumps;
      this.dashCharges = 1;
    }

    // Trigger Data Dash on Shift / X / K.
    if (
      !this.isDashing &&
      this.dashCharges > 0 &&
      this.dashCooldownMsLeft <= 0 &&
      input.consumeDash()
    ) {
      this.startDash();
    } else if (this.isDashing) {
      input.consumeDash();
    }

    if (this.isDashing) {
      this.dashRemainingMs -= frameDelta;
      if (this.dashRemainingMs <= 0) {
        this.endDash();
      } else {
        this.body.setMaxVelocity(TUNING.dashSpeed * 1.1, TUNING.maxFall);
        this.body.setVelocity(this.facing * TUNING.dashSpeed, 0);
        this.ghostTimerMs -= frameDelta;
        if (this.ghostTimerMs <= 0) {
          this.ghostTimerMs = 28;
          this.spawnAfterimage();
        }
      }
    }

    super.update(time, delta);

    const ready = this.dashCharges > 0 && this.dashCooldownMsLeft <= 0 && !this.isDashing;
    if (ready !== this.dashReadyNotified) {
      this.dashReadyNotified = ready;
      bus.emit('player:dashed', { ready });
    }
  }

  override extendDash(extraMs: number): void {
    if (!this.isDashing) return;
    this.dashRemainingMs = Math.min(TUNING.dashMs + 95, this.dashRemainingMs + extraMs);
  }

  protected override onGroundLanded(): void {
    super.onGroundLanded();
    this.airJumps = this.hero.airJumps;
    this.dashCharges = 1;
  }

  protected override tryAirJump(): boolean {
    if (this.airJumps <= 0) return false;
    if (this.folded && !this.unfold()) return false;
    this.airJumps -= 1;
    this.body.setVelocityY(-this.jumpSpeed() * 0.88);
    this.squash(0.82, 1.18);
    sfx.play('airJump');
    this.spawnRing(this.accent);
    return true;
  }

  override bounce(strength?: number): void {
    super.bounce(strength);
    this.airJumps = this.hero.airJumps;
    this.dashCharges = 1;
  }

  override springBounce(): void {
    super.springBounce();
    this.airJumps = this.hero.airJumps;
    this.dashCharges = 1;
  }

  /* ---------------------------------------------------------------- fold */

  /** Rolling fast enough to knock out whatever is in front. */
  get isRamming(): boolean {
    return this.folded && Math.abs(this.body.velocity.x) >= RAM_SPEED;
  }

  private toggleFold(time: number): void {
    if (this.folded) this.unfold();
    else this.fold(time);
  }

  private fold(time: number): void {
    this.scene.tweens.killTweensOf(this);
    this.setScale(1);
    this.folded = true;
    this.foldAnimUntil = time + 125;
    this.applyBody(PLAYER_SPEC.foldedBody);
    this.play(PLAYER_ANIM.fold, true);
    sfx.play('fold');
    bus.emit('player:folded', { folded: true });
  }

  /** Stand up, unless there is a duct or ceiling right overhead. */
  private unfold(): boolean {
    if (!this.hasHeadroom()) {
      sfx.play('clank');
      return false;
    }
    this.folded = false;
    this.anims.timeScale = 1;
    this.applyBody(PLAYER_SPEC.body);
    this.squash(0.86, 1.16);
    sfx.play('unfold');
    this.spawnRing(this.accent);
    bus.emit('player:folded', { folded: false });
    return true;
  }

  private hasHeadroom(): boolean {
    const level = (this.scene as GameScene).level;
    if (!level) return true;
    const { width, height } = PLAYER_SPEC.body;
    const bottom = this.body.bottom;
    return level.isClear(this.x - width / 2, bottom - height - 1, this.x + width / 2, bottom - 2);
  }

  /**
   * Swap hitboxes. Both share a bottom edge, so the feet never move.
   *
   * Arcade moves the sprite by however far the body travelled since the last
   * frame, so the stored positions have to shift with the new offset. Without
   * that, folding would push the hero down into the floor.
   */
  private applyBody(box: PlayerSpec['body']): void {
    const { body } = this;
    const dx = box.offsetX - body.offset.x;
    const dy = box.offsetY - body.offset.y;
    body.setSize(box.width, box.height, false);
    body.setOffset(box.offsetX, box.offsetY);
    for (const point of [body.position, body.prev, body.prevFrame]) {
      point.x += dx;
      point.y += dy;
    }
    body.updateCenter();
  }

  protected override topSpeed(): number {
    return this.folded ? TUNING.rollSpeed * this.hero.roll : TUNING.maxRun * this.hero.run;
  }

  protected override groundAccel(): number {
    return this.folded ? TUNING.rollAccel : TUNING.runAccel;
  }

  protected override groundDecel(): number {
    return this.folded ? TUNING.rollDecel : TUNING.runDecel;
  }

  protected override jumpSpeed(): number {
    return TUNING.jumpVelocity * this.hero.jump * (this.folded ? 0.92 : 1);
  }

  /** Squashing a folded body would push it into low ducts. */
  protected override squash(sx: number, sy: number): void {
    if (!this.folded) super.squash(sx, sy);
  }

  protected override animate(onGround: boolean): void {
    if (!this.folded) {
      super.animate(onGround);
      return;
    }
    if (this.scene.time.now < this.foldAnimUntil) return;
    this.play(PLAYER_ANIM.roll, true);
    // Spin in step with the ground.
    this.anims.timeScale = Math.max(0.05, Math.abs(this.body.velocity.x) / 300);
  }

  /** TUG's plating soaks up a hit instead of a life. */
  absorbHit(fromX: number, time: number): boolean {
    if (!this.plated || !this.hurt(fromX, time)) return false;
    this.plated = false;
    return true;
  }

  /** Bounced off armour: stop the dash and step back, unharmed. */
  deflect(fromX: number): void {
    if (this.isDashing) this.endDash();
    this.invulnUntil = Math.max(this.invulnUntil, this.scene.time.now + 260);
    this.body.setVelocity((this.x < fromX ? -1 : 1) * 260, -190);
  }

  /** Thrown clear after landing a hit on a boss, with moves refilled. */
  recoil(fromX: number): void {
    this.deflect(fromX);
    this.invulnUntil = Math.max(this.invulnUntil, this.scene.time.now + 700);
    this.body.setVelocity((this.x < fromX ? -1 : 1) * 330, -400);
    this.airJumps = this.hero.airJumps;
    this.dashCharges = 1;
  }

  repairPlating(): void {
    this.plated = this.hero.plating;
  }

  override kill(): void {
    this.body.setAllowGravity(true);
    super.kill();
  }

  private startDash(): void {
    const dir = (input.right ? 1 : 0) - (input.left ? 1 : 0);
    if (dir !== 0) {
      this.facing = dir;
      this.setFlipX(dir < 0);
    }

    this.isDashing = true;
    this.dashCharges -= 1;
    this.dashRemainingMs = TUNING.dashMs;
    this.dashCooldownMsLeft = TUNING.dashCooldownMs;
    this.ghostTimerMs = 0;

    this.body.setAllowGravity(false);
    this.body.setMaxVelocity(TUNING.dashSpeed * 1.1, TUNING.maxFall);
    this.body.setVelocity(this.facing * TUNING.dashSpeed, 0);
    this.squash(1.28, 0.78);
    this.setTint(0xdffcff);

    sfx.play('dash');
    this.spawnRing(this.accent);
  }

  private endDash(): void {
    this.isDashing = false;
    this.dashRemainingMs = 0;
    this.body.setAllowGravity(true);
    this.body.setVelocityX(this.facing * this.topSpeed() * 0.85);
    this.clearTint();
  }

  private spawnAfterimage(): void {
    const ghost = this.scene.add
      .image(this.x, this.y, this.texture.key, this.frame.name)
      .setFlipX(this.flipX)
      .setDepth(DEPTH.player - 1)
      .setTint(this.accent)
      .setAlpha(0.58);

    this.scene.tweens.add({
      targets: ghost,
      alpha: 0,
      scaleX: 0.85,
      scaleY: 0.85,
      duration: 180,
      onComplete: () => ghost.destroy(),
    });
  }

  private spawnRing(color: number): void {
    const emitter = this.scene.add.particles(this.x, this.y + 10, TEX.spark, {
      speed: { min: 45, max: 130 },
      angle: { min: 170, max: 370 },
      lifespan: 240,
      scale: { start: 1.3, end: 0 },
      alpha: { start: 0.9, end: 0 },
      tint: color,
      emitting: false,
    });
    emitter.setDepth(DEPTH.effects);
    emitter.explode(8);
    this.scene.time.delayedCall(300, () => emitter.destroy());
  }
}

/** Swap this for your own subclass to change how the hero moves. */
export function createPlayer(scene: GameScene, x: number, y: number): HeroPlayer {
  return new HeroPlayer(scene, x, y, PLAYER_SPEC);
}
