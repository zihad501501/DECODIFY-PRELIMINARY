import Phaser from 'phaser';
import { DEPTH, GAME } from '@/config/game';
import { resolveTheme } from '@/config/theme';
import { createEntity } from '@/core/Registry';
import { TEX } from '@/core/textures';
import { levelHeight, levelWidth, kindForChar } from '@/data/legend';
import { BreakableBlock } from '@/entities/BreakableBlock';
import { Slag } from '@/entities/Slag';
import { Spikes } from '@/entities/Spikes';
import { Spring } from '@/entities/Spring';
import { gameState } from '@/systems/GameState';
import { tileCenter } from '@/utils/math';
import type { GameScene } from '@/scenes/GameScene';
import type { Goal } from '@/entities/Goal';
import type { LevelDef, TileKind, TileStyle } from '@/types';

/** How much of a `lowbar` tile is solid, from the top, in pixels. */
export const LOWBAR_HEIGHT = 12;

const CONSUMABLE_TYPES = new Set(['coin', 'fragment']);

function tileTexturesFor(style: TileStyle | undefined): { top: string; fill: string } {
  switch (style) {
    case 'circuit':
      return { top: TEX.tileCircuitTop, fill: TEX.tileCircuitFill };
    case 'corrupt':
      return { top: TEX.tileCorruptTop, fill: TEX.tileCorruptFill };
    case 'foundry':
      return { top: TEX.tileFoundryTop, fill: TEX.tileFoundryFill };
    case 'slag':
      return { top: TEX.tileSlagTop, fill: TEX.tileSlagFill };
    default:
      return { top: TEX.tileGrass, fill: TEX.tileDirt };
  }
}

/**
 * Turns a level definition into a playable world.
 *
 * Responsibilities:
 *  - draw theme-appropriate tiles (`grass`, `circuit`, or `corrupt`)
 *  - build *merged* static bodies for solid and one-way runs
 *  - spawn BreakableBlocks, Spikes, Springs, and registry objects
 *  - answer `isSolidAt()` / `isGroundAt()` for enemies and other systems
 */
export class LevelManager {
  readonly tileSize: number;
  readonly widthTiles: number;
  readonly heightTiles: number;
  readonly widthPx: number;
  readonly heightPx: number;

  readonly solids: Phaser.Physics.Arcade.StaticGroup;
  readonly oneways: Phaser.Physics.Arcade.StaticGroup;

  goal?: Goal;

  private solidGrid = new Set<string>();
  private groundGrid = new Set<string>();
  private spikeGrid = new Set<string>();
  /** Solid areas that stop BIT from standing up inside them. */
  private ceilings: Phaser.Geom.Rectangle[] = [];
  private spawned: Phaser.GameObjects.GameObject[] = [];

  constructor(
    private scene: GameScene,
    private def: LevelDef,
  ) {
    this.tileSize = def.tileSize ?? GAME.TILE_SIZE;
    this.widthTiles = levelWidth(def);
    this.heightTiles = levelHeight(def);
    this.widthPx = this.widthTiles * this.tileSize;
    this.heightPx = this.heightTiles * this.tileSize;

    this.solids = scene.physics.add.staticGroup();
    this.oneways = scene.physics.add.staticGroup();
  }

  build(): void {
    this.buildTiles();
    this.buildBodies();
    this.spawnObjects();

    this.scene.physics.world.setBounds(0, 0, this.widthPx, this.heightPx);
  }

  /** Tile coordinates -> centre of that tile, in pixels. */
  tileToWorld(tx: number, ty: number): { x: number; y: number } {
    return { x: tileCenter(tx, this.tileSize), y: tileCenter(ty, this.tileSize) };
  }

  /** Is the tile under this world position solid? */
  isSolidAt(px: number, py: number): boolean {
    const col = Math.floor(px / this.tileSize);
    const row = Math.floor(py / this.tileSize);
    return this.solidGrid.has(`${col},${row}`);
  }

  /** Is the tile under this world position walkable ground (solid, oneway, or breakable)? */
  isGroundAt(px: number, py: number): boolean {
    const col = Math.floor(px / this.tileSize);
    const row = Math.floor(py / this.tileSize);
    return this.groundGrid.has(`${col},${row}`);
  }

  /** Can a ground enemy put its foot here: floor below, and no spikes on it? */
  isSafeFooting(px: number, footY: number): boolean {
    const col = Math.floor(px / this.tileSize);
    const row = Math.floor((footY - 8) / this.tileSize);
    return this.isGroundAt(px, footY + 4) && !this.spikeGrid.has(`${col},${row}`);
  }

  /** Is this pixel rectangle free of solid tiles? Used before unfolding. */
  isClear(left: number, top: number, right: number, bottom: number): boolean {
    return !this.ceilings.some(
      (r) => r.left < right && r.right > left && r.top < bottom && r.bottom > top,
    );
  }

  /**
   * Handle a body brushing the side of a wall. Returns true when the contact
   * was sideways and has been resolved, so Arcade should ignore the pair.
   *
   * Bug fix (starter): walls are one body per row and Arcade separates
   * vertically first, so pressing against a tall wall made every seam between
   * rows act as a ceiling on the way up and a ledge on the way down.
   */
  resolveSideContact(
    body: Phaser.Physics.Arcade.Body,
    wall: Phaser.Physics.Arcade.StaticBody,
  ): boolean {
    const wasLeft = body.prev.x + body.width <= wall.left + 0.5;
    const wasRight = body.prev.x >= wall.right - 0.5;
    if (!wasLeft && !wasRight) return false;

    // A shallow overlap with an open top edge is a floor to step onto.
    const edgeX = wasLeft ? wall.left + 1 : wall.right - 1;
    const openTop = !this.isSolidAt(edgeX, wall.top - 1);
    if (openTop && body.bottom - wall.top <= 8) return false;

    body.position.x = wasLeft ? wall.left - body.width : wall.right;
    body.updateCenter();
    if (wasLeft ? body.velocity.x > 0 : body.velocity.x < 0) body.setVelocityX(0);
    if (wasLeft) body.blocked.right = true;
    else body.blocked.left = true;
    body.blocked.none = false;
    return true;
  }

  /** Remove a shattered breakable block from the collision lookups. */
  clearTileAt(tx: number, ty: number): void {
    const key = `${tx},${ty}`;
    this.solidGrid.delete(key);
    this.groundGrid.delete(key);
  }

  private kindAt(x: number, y: number): TileKind | null {
    const row = this.def.map[y];
    if (!row) return null;
    const char = row[x] ?? '.';
    return kindForChar(this.def, char);
  }

  private buildTiles(): void {
    const theme = resolveTheme(this.def.theme);
    const { top, fill } = tileTexturesFor(theme.tiles);

    for (let y = 0; y < this.heightTiles; y++) {
      for (let x = 0; x < this.widthTiles; x++) {
        const kind = this.kindAt(x, y);
        if (!kind) continue;

        const px = tileCenter(x, this.tileSize);
        const py = tileCenter(y, this.tileSize);

        switch (kind) {
          case 'solid': {
            this.solidGrid.add(`${x},${y}`);
            this.groundGrid.add(`${x},${y}`);
            const above = this.kindAt(x, y - 1);
            const exposedTop = above !== 'solid' && above !== 'slag';
            this.scene.add.image(px, py, exposedTop ? top : fill).setDepth(DEPTH.tiles);
            break;
          }
          case 'oneway':
            this.groundGrid.add(`${x},${y}`);
            this.scene.add.image(px, py, TEX.tileOneway).setDepth(DEPTH.oneway);
            break;
          case 'breakable':
            this.groundGrid.add(`${x},${y}`);
            this.spawned.push(new BreakableBlock(this.scene, px, py, x, y));
            break;
          case 'spike':
            this.spikeGrid.add(`${x},${y}`);
            this.spawned.push(new Spikes(this.scene, px, py));
            break;
          case 'slag':
            this.spawned.push(new Slag(this.scene, px, py));
            break;
          case 'lowbar':
            this.scene.add.image(px, py, TEX.lowbar).setDepth(DEPTH.tiles);
            break;
          case 'spring':
            this.spawned.push(new Spring(this.scene, px, py));
            break;
        }
      }
    }
  }

  /**
   * One body per contiguous run of tiles, not one per tile. Fewer bodies means
   * fewer collision checks and no "catching" on seams between tiles.
   */
  private buildBodies(): void {
    for (let y = 0; y < this.heightTiles; y++) {
      this.buildRunsInRow(y, 'solid');
      this.buildRunsInRow(y, 'oneway');
      this.buildRunsInRow(y, 'lowbar');
    }
  }

  private buildRunsInRow(y: number, kind: 'solid' | 'oneway' | 'lowbar'): void {
    let runStart = -1;

    const close = (endExclusive: number) => {
      if (runStart < 0) return;
      const count = endExclusive - runStart;
      const width = count * this.tileSize;
      const cx = runStart * this.tileSize + width / 2;
      const height = kind === 'lowbar' ? LOWBAR_HEIGHT : this.tileSize;
      const cy = y * this.tileSize + height / 2;

      const rect = this.scene.add.rectangle(cx, cy, width, height, 0x000000, 0);
      this.scene.physics.add.existing(rect, true);
      const body = rect.body as Phaser.Physics.Arcade.StaticBody;
      if (kind === 'oneway') {
        body.checkCollision.down = false;
        body.checkCollision.left = false;
        body.checkCollision.right = false;
        this.oneways.add(rect);
      } else {
        this.solids.add(rect);
        this.ceilings.push(new Phaser.Geom.Rectangle(cx - width / 2, cy - height / 2, width, height));
      }
      runStart = -1;
    };

    for (let x = 0; x <= this.widthTiles; x++) {
      const matches = x < this.widthTiles && this.kindAt(x, y) === kind;
      if (matches && runStart < 0) runStart = x;
      if (!matches) close(x);
    }
  }

  private spawnObjects(): void {
    const objects = this.def.objects ?? [];
    const totalFragments = objects.filter((o) => o.type === 'fragment').length;
    gameState.setFragmentsTotal(totalFragments);

    objects.forEach((spec, index) => {
      const isConsumable = CONSUMABLE_TYPES.has(spec.type) || spec.type.startsWith('enemy.');
      if (isConsumable && gameState.isConsumed(index)) return;

      const world = {
        ...spec,
        spawnIndex: index,
        x: tileCenter(spec.x, this.tileSize),
        y: tileCenter(spec.y, this.tileSize),
      };

      const object = createEntity(this.scene, world);
      if (!object) return;
      this.spawned.push(object);

      // Keep the FIRST goal, matching validateLevel()'s documented contract.
      if (spec.type === 'goal' && !this.goal) this.goal = object as Goal;
    });
  }
}
