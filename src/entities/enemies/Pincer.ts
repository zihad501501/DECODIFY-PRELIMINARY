import { sfx } from '@/core/audio';
import { TEX } from '@/core/textures';
import { Enemy, type Attack, type HitResult } from '@/entities/Enemy';
import type { GameScene } from '@/scenes/GameScene';

const SIGHT = 300;
const CHARGE_SPEED = 330;

/**
 * Pincer: patrols slowly, then lowers its jaws and charges. Its face plate
 * turns dashes and rams aside, so hit it from above, from behind, or while it
 * is dazed after running into a wall.
 */
export class Pincer extends Enemy {
  private dir = -1;
  private mode: 'patrol' | 'windup' | 'charge' | 'dazed' = 'patrol';
  private until = 0;

  constructor(scene: GameScene, x: number, y: number, spawnIndex?: number) {
    super(scene, x, y, TEX.pincer, 0);
    this.spawnIndex = spawnIndex;
    this.points = 250;
    this.speed = 46;
    scene.groups.enemies.add(this);
    this.body.setSize(34, 22);
    this.body.setOffset(5, 6);
    this.play('pincer-walk');
  }

  override takeHit(attack: Attack, fromX: number): HitResult {
    const fromFront = Math.sign(fromX - this.x) === this.dir;
    if (attack !== 'stomp' && fromFront && this.mode !== 'dazed') return 'blocked';
    return super.takeHit(attack, fromX);
  }

  protected tick(time: number): void {
    const { player, level } = this.scene as GameScene;
    if (!player || !level || !this.body.blocked.down) return;

    const dx = player.x - this.x;
    const sameFloor = Math.abs(player.body.bottom - this.body.bottom) < 40;
    const seen = sameFloor && Math.abs(dx) < SIGHT && Math.sign(dx) === this.dir;
    const wall = this.dir < 0 ? this.body.blocked.left : this.body.blocked.right;
    const ledge = !level.isSafeFooting(
      this.x + this.dir * (this.body.halfWidth + 6),
      this.body.bottom,
    );

    switch (this.mode) {
      case 'patrol':
        if (wall || ledge) this.turn();
        this.setVelocityX(this.dir * this.pace);
        // Look behind now and then so it cannot simply be followed.
        if (sameFloor && Math.abs(dx) < SIGHT * 0.6 && !seen && time > this.until) {
          this.turn();
          this.until = time + 1400;
        } else if (seen) {
          this.enter('windup', time + 460, 0);
          this.setTint(0xffd166);
          sfx.play('charge');
        }
        break;
      case 'windup':
        this.setVelocityX(0);
        if (time >= this.until) {
          this.clearTint();
          this.play('pincer-charge');
          this.enter('charge', time + 1500, this.dir * CHARGE_SPEED);
        }
        break;
      case 'charge':
        if (wall) {
          sfx.play('clank');
          this.anims.stop();
          this.setFrame(2);
          this.enter('dazed', time + 1500, 0);
          (this.scene as GameScene).cameras.main.shake(80, 0.003);
        } else if (ledge || time >= this.until) {
          this.calm(time);
        } else {
          this.setVelocityX(this.dir * CHARGE_SPEED * (this.pace / this.speed));
        }
        break;
      case 'dazed':
        this.setVelocityX(0);
        if (time >= this.until) {
          this.turn();
          this.calm(time);
        }
        break;
    }
  }

  private enter(mode: Pincer['mode'], until: number, velocity: number): void {
    this.mode = mode;
    this.until = until;
    this.setVelocityX(velocity);
  }

  private calm(time: number): void {
    this.enter('patrol', time + 700, 0);
    this.play('pincer-walk');
  }

  private turn(): void {
    this.dir *= -1;
    this.setFlipX(this.dir > 0);
  }
}
