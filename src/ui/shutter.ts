import type Phaser from 'phaser';
import { DEPTH, GAME } from '@/config/game';
import { sfx } from '@/core/audio';
import { TEX } from '@/core/textures';

const COLUMNS = 8;
const PLATE_W = 120;
const PLATE_H = 270;
const MOVE_MS = 230;
const STAGGER_MS = 26;

function plates(scene: Phaser.Scene, closed: boolean): Phaser.GameObjects.Image[] {
  const out: Phaser.GameObjects.Image[] = [];
  for (let i = 0; i < COLUMNS; i++) {
    for (const top of [true, false]) {
      const shut = top ? 0 : GAME.HEIGHT;
      const open = top ? -PLATE_H : GAME.HEIGHT + PLATE_H;
      const plate = scene.add
        .image(i * PLATE_W, closed ? shut : open, TEX.shutter)
        .setOrigin(0, top ? 0 : 1)
        .setFlipY(!top)
        .setScrollFactor(0)
        .setDepth(DEPTH.shutter)
        .setData('shut', shut)
        .setData('open', open)
        .setData('column', i);
      out.push(plate);
    }
  }
  return out;
}

const closing = new WeakSet<Phaser.Scene>();

/** Fold steel plates over the screen, then call `then` (usually a scene change). */
export function closeShutter(scene: Phaser.Scene, then: () => void): void {
  if (closing.has(scene)) return;
  closing.add(scene);
  sfx.play('shutter');
  for (const plate of plates(scene, false)) {
    scene.tweens.add({
      targets: plate,
      y: plate.getData('shut') as number,
      duration: MOVE_MS,
      delay: (plate.getData('column') as number) * STAGGER_MS,
      ease: 'Cubic.easeIn',
    });
  }
  scene.time.delayedCall(MOVE_MS + COLUMNS * STAGGER_MS + 20, () => {
    closing.delete(scene);
    then();
  });
  scene.events.once('shutdown', () => closing.delete(scene));
}

/** Start behind closed plates and fold them away. */
export function openShutter(scene: Phaser.Scene): void {
  for (const plate of plates(scene, true)) {
    scene.tweens.add({
      targets: plate,
      y: plate.getData('open') as number,
      duration: MOVE_MS + 60,
      delay: 40 + (COLUMNS - 1 - (plate.getData('column') as number)) * STAGGER_MS,
      ease: 'Cubic.easeOut',
      onComplete: () => plate.destroy(),
    });
  }
}
