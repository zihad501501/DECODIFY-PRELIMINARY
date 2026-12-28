import { TEX } from '@/core/textures';
import { Enemy } from '@/entities/Enemy';
import type { GameScene } from '@/scenes/GameScene';

/**
 * Ground patrol enemy: walks, turns at walls, turns at ledges.
 * Uses `isGroundAt()` so it patrols cleanly across solid, one-way, and
 * breakable tiles without spinning in place.
 */
export class Walker extends Enemy {
  private dir = -1;

  constructor(scene: GameScene, x: number, y: number, spawnIndex?: number) {
    super(scene, x, y, TEX.walker, 0);
    this.spawnIndex = spawnIndex;
    this.body.setSize(24, 26);
    this.body.setOffset(4, 6);
    this.speed = 64;
    this.play('walker-walk');
    scene.groups.enemies.add(this);
  }

  protected tick(_time: number, _delta: number): void {
    if (this.body.blocked.left) this.dir = 1;
    if (this.body.blocked.right) this.dir = -1;

    const level = (this.scene as GameScene).level;
    if (level && this.body.blocked.down) {
      const aheadX = this.x + this.dir * (this.body.halfWidth + 4);
      const footY = this.body.bottom + 4;
      if (!level.isGroundAt(aheadX, footY)) this.dir *= -1;
    }

    this.setVelocityX(this.dir * this.speed);
    this.setFlipX(this.dir > 0);
  }
}
