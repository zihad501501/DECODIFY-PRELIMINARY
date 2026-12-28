import Phaser from 'phaser';
import { DEPTH } from '@/config/game';
import { TEX } from '@/core/textures';
import type { GameScene } from '@/scenes/GameScene';

/** Molten slag. Lethal on touch, with a little mercy at the surface. */
export class Slag extends Phaser.Physics.Arcade.Sprite {
  declare body: Phaser.Physics.Arcade.StaticBody;

  constructor(scene: GameScene, x: number, y: number) {
    super(scene, x, y, TEX.slag, 0);
    scene.add.existing(this);
    scene.physics.add.existing(this, true);
    this.setDepth(DEPTH.hazards);
    this.body.setSize(32, 18);
    this.body.setOffset(0, 14);
    this.play('slag-flow');
    scene.groups.hazards.add(this);
  }
}
