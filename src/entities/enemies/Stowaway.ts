import { sfx } from '@/core/audio';
import { TEX } from '@/core/textures';
import { Enemy, type Attack, type HitResult } from '@/entities/Enemy';
import type { GameScene } from '@/scenes/GameScene';

/** Distance at which it gives up pretending, px. */
const WAKE_RANGE = 118;

/**
 * Stowaway: sits still as a scrap crate, then unfolds and hops after the
 * player. Its eye-slit is the only warning. Dashing into a closed crate breaks
 * it before it can wake.
 */
export class Stowaway extends Enemy {
  private mode: 'crate' | 'opening' | 'awake' = 'crate';
  private nextHopAt = 0;

  constructor(scene: GameScene, x: number, y: number, spawnIndex?: number) {
    super(scene, x, y, TEX.stowaway, 0);
    this.spawnIndex = spawnIndex;
    this.points = 175;
    this.speed = 135;
    scene.groups.enemies.add(this);
    this.body.setSize(24, 24);
    this.body.setOffset(4, 8);
  }

  override get isHarmful(): boolean {
    return this.mode !== 'crate';
  }

  override takeHit(attack: Attack, fromX: number): HitResult {
    // Landing on a crate you have not noticed is not an attack.
    if (this.mode === 'crate' && attack === 'stomp') {
      this.wake();
      return 'ignored';
    }
    return super.takeHit(attack, fromX);
  }

  private wake(): void {
    if (this.mode !== 'crate') return;
    this.mode = 'opening';
    this.play('stowaway-open');
    sfx.play('unfold');
    this.once('animationcomplete', () => {
      if (!this.alive) return;
      this.mode = 'awake';
      this.nextHopAt = this.scene.time.now + 180;
    });
  }

  protected tick(time: number): void {
    const { player, level } = this.scene as GameScene;
    if (!player || !level) return;
    const dx = player.x - this.x;

    if (this.mode === 'crate') {
      if (Math.abs(dx) < WAKE_RANGE && Math.abs(player.y - this.y) < 110) this.wake();
      return;
    }
    if (this.mode === 'opening' || !this.body.blocked.down) return;

    this.setVelocityX(0);
    this.setFrame(3);
    if (time < this.nextHopAt || Math.abs(dx) > 420) return;

    // Hop toward the player, but never off a ledge.
    const dir = Math.sign(dx) || 1;
    const landing = this.x + dir * 74;
    if (!level.isSafeFooting(landing, this.body.bottom)) {
      this.nextHopAt = time + 300;
      return;
    }
    this.setFrame(2);
    this.setVelocity(dir * this.pace, -430);
    this.nextHopAt = time + 1050;
  }
}
