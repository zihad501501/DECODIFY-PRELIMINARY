import Phaser from 'phaser';
import { difficulty } from '@/config/difficulty';
import { DEPTH, GAME } from '@/config/game';
import { sfx } from '@/core/audio';
import { TEX } from '@/core/textures';
import type { GameScene } from '@/scenes/GameScene';

const WARN_MS = 380;

export interface ArcGateOptions {
  /** Height in tiles, measured down from the spawn tile. */
  height: number;
  /** How long the arc burns, ms. */
  on?: number;
  /** How long it rests, ms. */
  off?: number;
  phase?: number;
}

/**
 * Arc gate: a crackling column between two emitters. It costs a life on touch,
 * but a dash passes straight through.
 */
export class ArcGate extends Phaser.GameObjects.Graphics {
  burning = false;
  readonly zone: Phaser.Geom.Rectangle;
  private readonly cx: number;
  private readonly top: number;
  private readonly bottom: number;
  private readonly onMs: number;
  private readonly offMs: number;
  private clock: number;
  private jitter = 0;
  private bolt: number[] = [];

  constructor(scene: GameScene, x: number, y: number, options: ArcGateOptions) {
    super(scene);
    scene.add.existing(this);
    this.setDepth(DEPTH.hazards + 1);

    this.cx = x;
    this.top = y - GAME.TILE_SIZE / 2;
    this.bottom = this.top + options.height * GAME.TILE_SIZE;
    this.onMs = options.on ?? 1100;
    this.offMs = (options.off ?? 1300) * difficulty().hazardWindow;
    this.clock = options.phase ?? 0;
    this.zone = new Phaser.Geom.Rectangle(x - 6, this.top + 10, 12, this.bottom - this.top - 20);

    const cap = (cy: number, flip: boolean) =>
      scene.add
        .image(x, cy, TEX.emitter)
        .setFlipY(flip)
        .setOrigin(0.5, flip ? 1 : 0)
        .setDepth(DEPTH.hazards + 2);
    cap(this.top, false);
    cap(this.bottom, true);
    scene.arcGates.push(this);
  }

  step(delta: number): void {
    const wasOn = this.burning;
    this.clock = (this.clock + delta) % (this.onMs + this.offMs);
    this.burning = this.clock >= this.offMs;
    const warning = !this.burning && this.clock >= this.offMs - WARN_MS;

    if (this.burning && !wasOn) {
      const distance = Math.abs((this.scene as GameScene).player.x - this.cx);
      if (distance < 380) sfx.play('arc', 1 - distance / 420);
    }

    this.jitter -= delta;
    if (this.jitter <= 0) {
      this.jitter = 45;
      this.bolt = Array.from({ length: 9 }, () => (Math.random() - 0.5) * 11);
    }
    this.paint(warning);
  }

  private paint(warning: boolean): void {
    this.clear();
    if (this.burning) {
      this.fillStyle(0x7de3ff, 0.2).fillRect(this.cx - 9, this.top + 8, 18, this.bottom - this.top - 16);
      this.lineStyle(5, 0x7de3ff, 0.75);
      this.trace(1);
      this.lineStyle(2, 0xffffff, 1);
      this.trace(1);
    } else if (warning) {
      this.lineStyle(1, 0x7de3ff, 0.65);
      this.trace(0.35);
    }
  }

  private trace(amount: number): void {
    const steps = this.bolt.length;
    const height = this.bottom - this.top - 20;
    this.beginPath();
    this.moveTo(this.cx, this.top + 10);
    this.bolt.forEach((dx, i) => {
      const last = i === steps - 1;
      this.lineTo(this.cx + (last ? 0 : dx * amount), this.top + 10 + (height * (i + 1)) / steps);
    });
    this.strokePath();
  }
}
