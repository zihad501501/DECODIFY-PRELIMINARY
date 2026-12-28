import Phaser from 'phaser';
import { difficulty } from '@/config/difficulty';
import { DEPTH, GAME } from '@/config/game';
import { sfx } from '@/core/audio';
import { bus } from '@/core/EventBus';
import { TEX } from '@/core/textures';
import { voice } from '@/core/voice';
import voiceLines from '@/data/voiceLines.json';
import { Packet } from '@/entities/Packet';
import type { GameScene } from '@/scenes/GameScene';

type KilnMode = 'asleep' | 'waking' | 'hover' | 'aim' | 'slam' | 'open' | 'rise' | 'volley' | 'dead';

const HOVER_Y = 168;
const HALF_W = 44;

export interface KilnOptions {
  /** Arena edges in tiles. The fight starts when the player crosses the left one. */
  arenaLeft: number;
  arenaRight: number;
}

/**
 * KILN, the final boss.
 *
 * Loop: hover over the player, aim, slam. The slam sends two shockwaves along
 * the floor and throws the furnace door open: that is the only time it can be
 * hurt. Between slams it lobs embers. Below two thirds of its health it also
 * drops Slaglings; below one third it slams twice in a row.
 */
export class Kiln extends Phaser.Physics.Arcade.Sprite {
  declare body: Phaser.Physics.Arcade.Body;

  mode: KilnMode = 'asleep';
  readonly maxHp = difficulty().bossHp;
  hp = this.maxHp;
  readonly left: number;
  readonly right: number;
  private readonly floorY: number;
  private until = 0;
  private slamsLeft = 0;
  private safeUntil = 0;
  private phase = 1;
  private bob = 0;

  constructor(scene: GameScene, x: number, y: number, options: KilnOptions) {
    super(scene, x, y, TEX.kiln, 0);
    scene.add.existing(this);
    scene.physics.add.existing(this);
    this.setDepth(DEPTH.enemies);
    this.left = options.arenaLeft * GAME.TILE_SIZE;
    this.right = (options.arenaRight + 1) * GAME.TILE_SIZE;
    this.floorY = y + GAME.TILE_SIZE / 2 - this.height / 2;
    this.y = this.floorY;

    this.body.setAllowGravity(false);
    this.body.setImmovable(true);
    this.body.setSize(HALF_W * 2, 84);
    this.body.setOffset((this.width - HALF_W * 2) / 2, 28);
    scene.boss = this;
  }

  /** The furnace door is open and it has not just been struck. */
  get isWeak(): boolean {
    return this.mode === 'open' && this.scene.time.now >= this.safeUntil;
  }

  /** Touching it right after landing a hit is forgiven. */
  get isHarmful(): boolean {
    return (
      this.mode !== 'asleep' &&
      this.mode !== 'waking' &&
      this.mode !== 'dead' &&
      this.scene.time.now >= this.safeUntil
    );
  }

  wake(): void {
    if (this.mode !== 'asleep') return;
    this.mode = 'waking';
    this.until = this.scene.time.now + 2400;
    sfx.play('roar');
    voice.say('kiln.intro');
    this.scene.cameras.main.shake(500, 0.004);
    bus.emit('boss:started', { name: 'KILN', hp: this.maxHp, line: voiceLines['kiln.intro'] });
  }

  /** Called by the scene each frame, so it stops with pauses and hit-stop. */
  step(time: number, delta: number): void {
    const scene = this.scene as GameScene;
    const player = scene.player;
    this.bob += delta;

    switch (this.mode) {
      case 'asleep':
      case 'dead':
        break;
      case 'waking':
        if (time >= this.until) this.rise(time);
        break;
      case 'rise':
        this.y = Math.max(HOVER_Y, this.y - 0.42 * delta);
        if (this.y <= HOVER_Y) {
          this.mode = this.slamsLeft > 0 ? 'hover' : 'volley';
          this.until = time + (this.slamsLeft > 0 ? 420 : 700) * difficulty().attackInterval;
        }
        break;
      case 'volley':
        this.chase(player.x, 0.12, delta);
        if (time >= this.until) {
          this.volley(player.x);
          if (this.phase >= 2) this.dropHelper();
          this.slamsLeft = this.phase >= 3 ? 2 : 1;
          this.mode = 'hover';
          this.until = time + 1300 * difficulty().attackInterval;
        }
        break;
      case 'hover':
        this.chase(player.x, 0.2 * difficulty().enemySpeed, delta);
        this.y = HOVER_Y + Math.sin(this.bob / 260) * 5;
        if (time >= this.until) {
          this.mode = 'aim';
          this.until = time + 430;
          sfx.play('charge');
        }
        break;
      case 'aim':
        // Shake on the spot: the player's cue to move.
        this.setDisplayOrigin(this.width / 2 + (Math.floor(time / 35) % 2 ? 2 : -2), this.height / 2);
        this.y -= 0.03 * delta;
        if (time >= this.until) {
          this.setDisplayOrigin(this.width / 2, this.height / 2);
          this.mode = 'slam';
        }
        break;
      case 'slam':
        this.y = Math.min(this.floorY, this.y + 1.15 * delta);
        if (this.y >= this.floorY) this.land(time);
        break;
      case 'open':
        if (time >= this.until) {
          this.setFrame(0);
          this.rise(time);
        }
        break;
    }
    this.body.reset(this.x, this.y);
  }

  private chase(targetX: number, speed: number, delta: number): void {
    const goal = Phaser.Math.Clamp(targetX, this.left + 64, this.right - 64);
    const gap = goal - this.x;
    this.x += Phaser.Math.Clamp(gap, -speed * delta, speed * delta);
  }

  private rise(_time: number): void {
    this.mode = 'rise';
  }

  private land(time: number): void {
    const scene = this.scene as GameScene;
    this.slamsLeft -= 1;
    sfx.play('slam');
    scene.cameras.main.shake(180, 0.009);
    scene.dust(this.x - 40, this.y + 54, 8);
    scene.dust(this.x + 40, this.y + 54, 8);

    for (const dir of [-1, 1]) {
      new Packet(scene, this.x + dir * 58, this.y + this.height / 2 - 10, dir, {
        texture: TEX.shockwave,
        vx: dir * 235,
        size: { width: 14, height: 14 },
        deflectable: false,
        lifespan: 3600,
      });
    }

    // In the last phase the first slam is a feint: the door stays shut.
    if (this.slamsLeft > 0) {
      this.mode = 'rise';
      return;
    }
    this.mode = 'open';
    this.setFrame(1);
    this.until = time + 2300 * Math.max(0.85, difficulty().hazardWindow);
  }

  private volley(playerX: number): void {
    const scene = this.scene as GameScene;
    const count = this.phase >= 2 ? 5 : 3;
    sfx.play('ember');
    const aim = Phaser.Math.Clamp((playerX - this.x) * 0.7, -190, 190);
    for (let i = 0; i < count; i++) {
      const spread = (i - (count - 1) / 2) * 92;
      new Packet(scene, this.x, this.y - 40, Math.sign(spread) || 1, {
        vx: aim + spread,
        vy: -420,
        gravity: true,
        lifespan: 4000,
      });
    }
  }

  private dropHelper(): void {
    const scene = this.scene as GameScene;
    const alive = scene.groups.enemies.getChildren().length;
    if (alive >= 2) return;
    scene.spawnHelper(Phaser.Math.Clamp(this.x, this.left + 80, this.right - 80), this.y + 50);
  }

  /** Land a hit on the open furnace. Returns true when that was the last one. */
  strike(): boolean {
    this.hp -= 1;
    this.safeUntil = this.scene.time.now + 900;
    this.setFrame(2);
    sfx.play('bossHit');

    if (this.hp <= 0) {
      this.fall();
      return true;
    }

    const phase = this.hp <= this.maxHp / 3 ? 3 : this.hp <= (this.maxHp * 2) / 3 ? 2 : 1;
    const line = phase > this.phase ? (`kiln.phase${phase}` as 'kiln.phase2' | 'kiln.phase3') : null;
    this.phase = phase;
    if (line) voice.say(line);
    bus.emit('boss:hit', { hp: this.hp, max: this.maxHp, line: line ? voiceLines[line] : undefined });
    // One hit per opening keeps the rhythm honest.
    this.until = this.scene.time.now + 420;
    return false;
  }

  private fall(): void {
    this.mode = 'dead';
    sfx.play('roar');
    voice.say('kiln.defeated');
    bus.emit('boss:hit', { hp: 0, max: this.maxHp });
    bus.emit('boss:defeated', { line: voiceLines['kiln.defeated'] });
    this.scene.tweens.add({
      targets: this,
      angle: 7,
      y: this.floorY + 6,
      duration: 700,
      ease: 'Bounce.easeOut',
      onComplete: () => this.setTint(0x8a949e),
    });
  }
}
