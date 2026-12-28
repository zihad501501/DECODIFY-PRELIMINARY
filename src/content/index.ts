import { registerEntity } from '@/core/Registry';
import { TEX } from '@/core/textures';
import { Checkpoint } from '@/entities/Checkpoint';
import { Coin } from '@/entities/Coin';
import { Fragment } from '@/entities/Fragment';
import { Goal } from '@/entities/Goal';
import { MovingPlatform } from '@/entities/MovingPlatform';
import { Npc } from '@/entities/Npc';
import { FirewallSentry } from '@/entities/enemies/FirewallSentry';
import { GlitchBug } from '@/entities/enemies/GlitchBug';
import { Kiln } from '@/entities/enemies/Kiln';
import { Pincer } from '@/entities/enemies/Pincer';
import { Stowaway } from '@/entities/enemies/Stowaway';
import { Walker } from '@/entities/enemies/Walker';
import { ArcGate } from '@/entities/hazards/ArcGate';
import { Belt } from '@/entities/hazards/Belt';
import { Press } from '@/entities/hazards/Press';

/**
 * Every object in a level JSON is created by a factory registered below.
 * Built-in starter types come first, followed by Decodify's custom cast,
 * checkpoints, cipher fragments, and original enemies.
 */

function spawnIndexOf(spec: { [key: string]: unknown }): number | undefined {
  return typeof spec.spawnIndex === 'number' ? spec.spawnIndex : undefined;
}

/* ------------------------------------------------------------ built-ins */

registerEntity('coin', (scene, spec) => new Coin(scene, spec.x, spec.y, spawnIndexOf(spec)));

registerEntity(
  'enemy.walker',
  (scene, spec) => new Walker(scene, spec.x, spec.y, spawnIndexOf(spec)),
);

registerEntity('goal', (scene, spec) => new Goal(scene, spec.x, spec.y));

registerEntity('platform.moving', (scene, spec) => {
  return new MovingPlatform(scene, spec.x, spec.y, {
    dx: Number(spec.dx ?? 0),
    dy: Number(spec.dy ?? 0),
    speed: Number(spec.speed ?? 80),
  });
});

registerEntity('npc.keeper', (scene, spec) => {
  return new Npc(scene, spec.x, spec.y, {
    name: String(spec.name ?? 'Keeper'),
    lines: Array.isArray(spec.lines) ? spec.lines.map(String) : [],
    texture: typeof spec.texture === 'string' ? spec.texture : undefined,
  });
});

/* -------------------------------------------------------- custom entities */

registerEntity(
  'fragment',
  (scene, spec) => new Fragment(scene, spec.x, spec.y, spawnIndexOf(spec)),
);

registerEntity('checkpoint', (scene, spec) => new Checkpoint(scene, spec.x, spec.y));

registerEntity(
  'enemy.bug',
  (scene, spec) =>
    new GlitchBug(scene, spec.x, spec.y, Number(spec.range ?? 3.5), spawnIndexOf(spec)),
);

registerEntity(
  'enemy.sentry',
  (scene, spec) => new FirewallSentry(scene, spec.x, spec.y, spawnIndexOf(spec)),
);

registerEntity(
  'enemy.crate',
  (scene, spec) => new Stowaway(scene, spec.x, spec.y, spawnIndexOf(spec)),
);

registerEntity(
  'enemy.pincer',
  (scene, spec) => new Pincer(scene, spec.x, spec.y, spawnIndexOf(spec)),
);

registerEntity('boss.kiln', (scene, spec) => {
  return new Kiln(scene, spec.x, spec.y, {
    arenaLeft: Number(spec.arenaLeft ?? 0),
    arenaRight: Number(spec.arenaRight ?? 29),
  });
});

/* ---------------------------------------------------------------- hazards */

/** Spawn tile = where the head rests. `drop` = tiles it travels. */
registerEntity('hazard.press', (scene, spec) => {
  return new Press(scene, spec.x + 16, spec.y, {
    drop: Number(spec.drop ?? 4),
    rest: Number(spec.rest ?? 1300),
    phase: Number(spec.phase ?? 0),
  });
});

registerEntity('hazard.arc', (scene, spec) => {
  return new ArcGate(scene, spec.x, spec.y, {
    height: Number(spec.height ?? 4),
    on: Number(spec.on ?? 1100),
    off: Number(spec.off ?? 1300),
    phase: Number(spec.phase ?? 0),
  });
});

/** Placed on the solid row it covers. `speed` is signed, px/s. */
registerEntity('hazard.belt', (scene, spec) => {
  return new Belt(scene, spec.x, spec.y, {
    length: Number(spec.length ?? 6),
    speed: Number(spec.speed ?? 90),
  });
});

registerEntity('npc.oracle', (scene, spec) => {
  return new Npc(scene, spec.x, spec.y, {
    name: String(spec.name ?? 'ORACLE'),
    lines: Array.isArray(spec.lines)
      ? spec.lines.map(String)
      : ['SYSTEM SIGNAL DETECTED.', 'DASH THROUGH CRACKED BLOCKS WITH SHIFT OR X.'],
    texture: typeof spec.texture === 'string' ? spec.texture : TEX.oracle,
  });
});
