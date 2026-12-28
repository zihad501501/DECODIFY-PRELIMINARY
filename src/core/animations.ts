import Phaser from 'phaser';
import { HEROES } from '@/config/heroes';
import { heroTexture, TEX } from '@/core/textures';
import type { PlayerSpec } from '@/content/player';

/**
 * Animation definitions, built from the player spec so that swapping the hero
 * sheet is a data change rather than a code change.
 */
export function registerAnimations(scene: Phaser.Scene, spec: PlayerSpec): void {
  const frames = (indices: number[]) => indices.map((frame) => ({ key: spec.texture, frame }));

  create(scene, 'player-idle', frames(spec.anims.idle), 3, -1);
  create(scene, 'player-run', frames(spec.anims.run), spec.runFrameRate, -1);
  create(scene, 'player-jump', frames(spec.anims.jump), 1, 0);
  create(scene, 'player-fall', frames(spec.anims.fall), 1, 0);
  create(scene, 'player-hurt', frames(spec.anims.hurt), 1, 0);

  create(scene, 'player-fold', frames(spec.anims.fold), 24, 0);
  create(scene, 'player-roll', frames(spec.anims.roll), 18, -1);

  // The same moves for each hero's own sheet (menus, story and loading).
  for (const hero of HEROES) {
    const own = (indices: number[]) =>
      indices.map((frame) => ({ key: heroTexture(hero.id), frame }));
    create(scene, `${hero.id}-run`, own(spec.anims.run), 10, -1);
    create(scene, `${hero.id}-roll`, own(spec.anims.roll), 14, -1);
    create(scene, `${hero.id}-fold`, own(spec.anims.fold), 14, 0);
    create(scene, `${hero.id}-unfold`, own([...spec.anims.fold].reverse()), 14, 0);
  }

  const strip = (key: string, list: number[]) => list.map((frame) => ({ key, frame }));
  create(scene, 'slag-flow', strip(TEX.slag, [0, 1]), 3, -1);
  create(scene, 'stowaway-open', strip(TEX.stowaway, [0, 1, 2]), 9, 0);
  create(scene, 'pincer-walk', strip(TEX.pincer, [0, 1]), 5, -1);
  create(scene, 'pincer-charge', strip(TEX.pincer, [0, 1]), 14, -1);

  create(
    scene,
    'walker-walk',
    [
      { key: TEX.walker, frame: 0 },
      { key: TEX.walker, frame: 1 },
    ],
    6,
    -1,
  );

  create(
    scene,
    'bug-fly',
    [
      { key: TEX.bug, frame: 0 },
      { key: TEX.bug, frame: 1 },
    ],
    10,
    -1,
  );
}

function create(
  scene: Phaser.Scene,
  key: string,
  frames: Phaser.Types.Animations.AnimationFrame[],
  frameRate: number,
  repeat: number,
): void {
  if (scene.anims.exists(key)) return;
  scene.anims.create({ key, frames, frameRate, repeat });
}
