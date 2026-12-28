import Phaser from 'phaser';
import { enhanceNpcDialogue, requestAdaptiveHint } from '@/ai/oracle';
import { difficulty } from '@/config/difficulty';
import { DEPTH, GAME, SCENES } from '@/config/game';
import { TUNING } from '@/config/physics';
import { resolveTheme } from '@/config/theme';
import { createPlayer, type HeroPlayer } from '@/content/player';
import { sfx } from '@/core/audio';
import { createBackground } from '@/core/background';
import { bus } from '@/core/EventBus';
import { TEX } from '@/core/textures';
import { voice } from '@/core/voice';
import type { BreakableBlock } from '@/entities/BreakableBlock';
import type { Checkpoint } from '@/entities/Checkpoint';
import type { Coin } from '@/entities/Coin';
import type { Attack, Enemy } from '@/entities/Enemy';
import type { Kiln } from '@/entities/enemies/Kiln';
import { Walker } from '@/entities/enemies/Walker';
import type { Fragment } from '@/entities/Fragment';
import type { MovingPlatform } from '@/entities/MovingPlatform';
import { Npc } from '@/entities/Npc';
import type { Packet } from '@/entities/Packet';
import type { ArcGate } from '@/entities/hazards/ArcGate';
import type { Belt } from '@/entities/hazards/Belt';
import type { Press } from '@/entities/hazards/Press';
import type { Spring } from '@/entities/Spring';
import { getLevel, nextLevel } from '@/levels/worlds';
import { gameState } from '@/systems/GameState';
import { input } from '@/systems/InputManager';
import { LevelManager } from '@/systems/LevelManager';
import { save } from '@/systems/SaveManager';
import { isTouchDevice, TOUCH_DECK } from '@/ui/TouchControls';
import { TuningPanel } from '@/ui/TuningPanel';
import { computeRank, defaultParSeconds } from '@/utils/rank';
import type { LevelDef, RunResult } from '@/types';

export interface WorldGroups {
  coins: Phaser.Physics.Arcade.Group;
  fragments: Phaser.Physics.Arcade.Group;
  enemies: Phaser.Physics.Arcade.Group;
  projectiles: Phaser.Physics.Arcade.Group;
  npcs: Phaser.Physics.Arcade.StaticGroup;
  springs: Phaser.Physics.Arcade.StaticGroup;
  hazards: Phaser.Physics.Arcade.StaticGroup;
  breakables: Phaser.Physics.Arcade.StaticGroup;
  checkpoints: Phaser.Physics.Arcade.StaticGroup;
  platforms: Phaser.Physics.Arcade.Group;
  presses: Phaser.Physics.Arcade.Group;
}

interface GameSceneData {
  levelId?: string;
  /** Arrived through the closing plates, so the HUD should open them. */
  shutter?: boolean;
}

/**
 * The level scene: builds the world, owns the hero, and resolves every
 * interaction (collect, dash-shatter, checkpoint, stomp/slice, projectile
 * deflect, bounce, finish).
 */
export class GameScene extends Phaser.Scene {
  groups!: WorldGroups;
  level!: LevelManager;
  player!: HeroPlayer;
  levelDef!: LevelDef;
  arcGates: ArcGate[] = [];
  belts: Belt[] = [];
  boss?: Kiln;

  private finished = false;
  private dying = false;
  private hitstopUntil = 0;
  private tuning?: TuningPanel;
  private arenaGate?: Phaser.GameObjects.Rectangle;
  /** When the hero may next make small talk, in scene time. */
  private nextChatAt = 0;
  /** Last-seen platform positions, so we can compute their per-frame motion. */
  private platformPrev = new Map<MovingPlatform, { x: number; y: number }>();

  constructor() {
    super(SCENES.GAME);
  }

  create(data: GameSceneData): void {
    const levelId = data.levelId ?? gameState.currentLevelId;
    const def = getLevel(levelId);
    if (!def) {
      this.scene.start(SCENES.LEVEL_SELECT);
      return;
    }

    const isSameLevel = gameState.currentLevelId === def.id;
    if (!isSameLevel) {
      gameState.startLevel(def.id);
    }

    this.levelDef = def;
    this.finished = false;
    this.dying = false;
    this.hitstopUntil = 0;
    this.platformPrev.clear();
    this.arcGates = [];
    this.belts = [];
    this.boss = undefined;
    this.arenaGate = undefined;
    this.nextChatAt = this.time.now + 16000;
    input.clearTransient();

    this.physics.world.gravity.y = TUNING.gravity;

    const theme = resolveTheme(def.theme);
    createBackground(this, theme, (def.map[0]?.length ?? 0) * GAME.TILE_SIZE);
    sfx.playMusic(theme.music ?? 'boot');

    this.groups = {
      coins: this.physics.add.group({ allowGravity: false }),
      fragments: this.physics.add.group({ allowGravity: false }),
      enemies: this.physics.add.group(),
      projectiles: this.physics.add.group({ allowGravity: false }),
      npcs: this.physics.add.staticGroup(),
      springs: this.physics.add.staticGroup(),
      hazards: this.physics.add.staticGroup(),
      breakables: this.physics.add.staticGroup(),
      checkpoints: this.physics.add.staticGroup(),
      platforms: this.physics.add.group({ allowGravity: false }),
      presses: this.physics.add.group({ allowGravity: false }),
    };

    this.level = new LevelManager(this, def);
    this.level.build();

    const cp = gameState.checkpoint;
    const useCp = cp !== null && cp.levelId === def.id;
    const spawn = useCp
      ? { x: cp.x, y: cp.y }
      : this.level.tileToWorld(def.playerStart.x, def.playerStart.y);

    if (useCp) {
      this.activateNearestCheckpoint(cp.x, cp.y);
    }

    this.player = createPlayer(this, spawn.x, spawn.y);

    this.setupCamera();
    if (!data.shutter) this.cameras.main.fadeIn(220, 0, 0, 0);
    this.setupCollisions();

    // HUD is a parallel scene so it never scrolls or fades with the camera.
    this.scene.launch(SCENES.HUD, { levelId: def.id, shutter: data.shutter ?? false });
    this.scene.bringToTop(SCENES.HUD);

    bus.emit('level:started', {
      levelId: def.id,
      name: def.name,
      hint: useCp ? undefined : def.hint,
      lives: gameState.lives,
      coins: gameState.coins,
      score: gameState.score,
    });

    if (this.boss) this.setGoalOpen(false);
    this.setupOracleAi();
    this.bindKeys();
    if (gameState.deaths === 0 && !useCp) {
      this.time.delayedCall(700, () => voice.react('start', true));
    }

    // Minimising or switching window pauses the run, so nobody dies unseen.
    const leave = () => {
      if (this.scene.isActive()) this.pauseGame();
    };
    this.game.events.on(Phaser.Core.Events.BLUR, leave);
    this.game.events.on(Phaser.Core.Events.HIDDEN, leave);

    this.events.once('shutdown', () => {
      this.game.events.off(Phaser.Core.Events.BLUR, leave);
      this.game.events.off(Phaser.Core.Events.HIDDEN, leave);
      this.scene.stop(SCENES.HUD);
      this.tuning?.destroy();
      this.tuning = undefined;
    });
  }

  override update(time: number, delta: number): void {
    if (!this.level || !this.player) return;

    this.physics.world.gravity.y = TUNING.gravity;

    if (this.finished || this.dying) return;

    // Brief hitstop freeze on heavy impacts (shatter / stomp / dash-kill).
    if (time < this.hitstopUntil) return;
    if (this.physics.world.isPaused) {
      this.physics.world.resume();
    }

    gameState.levelTimeMs += Math.min(delta, 50);

    this.stepHazards(time, delta);
    if (this.dying) return;
    this.player.update(time, delta);
    this.carryRiders();
    this.rideBelts(delta);

    if (time > this.nextChatAt && !this.boss) {
      this.nextChatAt = time + 24000 + Math.random() * 12000;
      voice.react('chat');
    }

    if (this.player.y > this.level.heightPx + 120) this.killPlayer();
  }

  /* ------------------------------------------------------------- setup */

  private setupCamera(): void {
    const cam = this.cameras.main;
    const height = Math.max(this.level.heightPx, GAME.HEIGHT);
    const deck = isTouchDevice() ? TOUCH_DECK : 0;
    cam.setBounds(0, 0, this.level.widthPx, height + deck);
    if (deck > 0) {
      this.add
        .rectangle(0, height, this.level.widthPx, deck, 0x0b131c)
        .setOrigin(0)
        .setDepth(DEPTH.effects + 5);
    }
    cam.startFollow(this.player, true, 0.14, 0.14);
    cam.setDeadzone(150, 90);
  }

  private setupCollisions(): void {
    this.physics.add.collider(this.player, this.level.solids, undefined, (_p, wall) => {
      const { body } = wall as Phaser.GameObjects.Rectangle;
      return !this.level.resolveSideContact(
        this.player.body,
        body as Phaser.Physics.Arcade.StaticBody,
      );
    });
    this.physics.add.collider(
      this.player,
      this.level.oneways,
      undefined,
      () => {
        if (this.player.isDroppingThrough(this.time.now)) return false;
        if (this.player.body.velocity.y >= -10 && this.player.wantsDropThrough()) {
          this.player.beginDropThrough(this.time.now);
          return false;
        }
        return true;
      },
    );
    this.physics.add.collider(
      this.player,
      this.groups.breakables,
      undefined,
      (_p, object) => {
        const rams = this.player.hero.ramBreaks && this.player.isRamming;
        if (!this.player.isDashing && !rams) return true;
        this.handleBreakable(object as BreakableBlock);
        return false;
      },
    );
    this.physics.add.collider(this.player, this.groups.platforms);
    // At rest a press is a wall; on the way down it is handled in stepHazards().
    this.physics.add.collider(this.player, this.groups.presses, undefined, (_p, press) => {
      return !(press as Press).isLethal;
    });
    this.physics.add.collider(this.groups.enemies, this.groups.presses);

    this.physics.add.collider(this.groups.enemies, this.level.solids);
    this.physics.add.collider(this.groups.enemies, this.level.oneways);
    this.physics.add.collider(this.groups.enemies, this.groups.breakables);
    this.physics.add.collider(this.groups.enemies, this.groups.platforms);
    this.physics.add.collider(this.groups.enemies, this.groups.enemies);

    this.physics.add.collider(this.groups.projectiles, this.level.solids, (proj) => {
      (proj as Packet).pop(0xff8a3d);
    });
    this.physics.add.collider(this.groups.projectiles, this.groups.breakables, (proj) => {
      (proj as Packet).pop(0xff3d81);
    });

    this.physics.add.overlap(this.player, this.groups.coins, (_p, object) => {
      this.handleCoin(object as Coin);
    });

    this.physics.add.overlap(this.player, this.groups.fragments, (_p, object) => {
      this.handleFragment(object as Fragment);
    });

    this.physics.add.overlap(this.player, this.groups.checkpoints, (_p, object) => {
      this.handleCheckpoint(object as Checkpoint);
    });

    this.physics.add.overlap(this.player, this.groups.enemies, (_p, object) => {
      this.handleEnemy(object as Enemy);
    });

    this.physics.add.overlap(this.player, this.groups.projectiles, (_p, object) => {
      this.handleProjectile(object as Packet);
    });

    this.physics.add.overlap(this.player, this.groups.hazards, () => {
      this.killPlayer();
    });

    this.physics.add.overlap(this.player, this.groups.springs, (_p, object) => {
      this.handleSpring(object as Spring);
    });

    this.physics.add.overlap(this.player, this.groups.npcs, (_p, object) => {
      (object as Npc).talk(this.time.now);
    });

    if (this.level.goal) {
      this.physics.add.overlap(this.player, this.level.goal, () => {
        if (!this.boss || this.boss.mode === 'dead') this.completeLevel();
      });
    }
  }

  private bindKeys(): void {
    this.input.keyboard?.on('keydown-ESC', () => this.pauseGame());
    this.input.keyboard?.on('keydown-P', () => this.pauseGame());
    this.input.keyboard?.on('keydown-R', () => {
      if (this.finished || this.dying) return;
      gameState.restartLevel();
      this.scene.restart({ levelId: this.levelDef.id });
    });
    this.input.keyboard?.on('keydown-M', () => {
      const muted = sfx.toggleMute();
      bus.emit('toast', { text: muted ? 'AUDIO MUTED' : 'AUDIO ENABLED' });
    });
    this.input.keyboard?.on('keydown-V', () => {
      bus.emit('toast', { text: voice.toggle() ? 'VOICES ON' : 'VOICES OFF' });
    });
    this.input.keyboard?.on('keydown-BACKTICK', () => {
      if (!this.tuning) this.tuning = new TuningPanel(this);
      this.tuning.toggle();
    });
  }

  private setupOracleAi(): void {
    const oracle = this.groups.npcs
      .getChildren()
      .find((child) => (child as Npc).npcName.toUpperCase() === 'ORACLE') as Npc | undefined;

    const ctx = {
      levelId: this.levelDef.id,
      levelName: this.levelDef.name,
      theme: this.levelDef.theme,
      deaths: gameState.deaths,
      fragments: gameState.fragments,
      fragmentsTotal: gameState.fragmentsTotal,
    };

    if (oracle) {
      enhanceNpcDialogue(oracle, ctx);
    }

    if (gameState.deaths >= 2) {
      this.time.delayedCall(600, () => {
        if (!this.finished && !this.dying) requestAdaptiveHint(ctx);
      });
    }
  }

  private activateNearestCheckpoint(x: number, y: number): void {
    for (const child of this.groups.checkpoints.getChildren()) {
      const cp = child as Checkpoint;
      if (Math.hypot(cp.x - x, cp.y - y) < 48) {
        cp.activate(true);
      }
    }
  }

  /* ------------------------------------------------------- interaction */

  private handleCoin(coin: Coin): void {
    if (!coin.collect()) return;
    gameState.markConsumed(coin.spawnIndex);
    gameState.addCoin();
    sfx.play('coin');
    this.burst(coin.x, coin.y, 0xffd166, 6);
  }

  private handleFragment(fragment: Fragment): void {
    if (!fragment.collect()) return;
    gameState.markConsumed(fragment.spawnIndex);
    gameState.addFragment();
    this.burst(fragment.x, fragment.y, 0x38e1ff, 12);
    this.floatingText(fragment.x, fragment.y - 12, 'FRAGMENT', '#38e1ff');
  }

  private handleCheckpoint(checkpoint: Checkpoint): void {
    if (!checkpoint.activate()) return;
    this.player.repairPlating();
    const repaired = difficulty().checkpointRepair && gameState.repair();
    gameState.reachCheckpoint(this.levelDef.id, checkpoint.x, checkpoint.y - 18);
    this.burst(checkpoint.x, checkpoint.y - 24, 0x7ef2d0, 12);
    this.floatingText(checkpoint.x, checkpoint.y - 62, 'CHECKPOINT', '#7ef2d0');
    bus.emit('checkpoint:reached', { levelId: this.levelDef.id });
    bus.emit('toast', { text: repaired ? 'Checkpoint saved. One life repaired.' : 'Checkpoint saved.' });
    voice.react('checkpoint');
  }

  private handleBreakable(block: BreakableBlock): void {
    if (!block.shatter()) return;
    this.player.extendDash(55);
    this.floatingText(block.x, block.y - 10, `+${gameState.addScore(25)}`, '#ff8ba5');
    this.cameras.main.shake(65, 0.004);
    this.triggerHitstop(30);
  }

  private handleProjectile(packet: Packet): void {
    if (!packet.active) return;

    if (this.player.isDashing) {
      // A dash slips past anything it cannot knock away.
      if (!packet.deflectable) return;
      packet.pop(0x38e1ff);
      sfx.play('stomp');
      this.floatingText(packet.x, packet.y - 10, `DEFLECT +${gameState.addScore(25)}`, '#7ef2d0');
      return;
    }

    const { x } = packet;
    packet.pop(0xff5470);
    this.damagePlayer(x);
  }

  private handleEnemy(enemy: Enemy): void {
    if (!enemy.alive) return;

    const { player } = this;
    const stomping = player.body.velocity.y > 40 && player.body.bottom <= enemy.body.top + 18;
    const attack: Attack | null = player.isDashing
      ? 'dash'
      : stomping
        ? 'stomp'
        : player.isRamming
          ? 'ram'
          : null;

    if (attack) {
      const { x, y } = enemy;
      const result = enemy.takeHit(attack, player.x);
      if (result === 'killed') {
        gameState.markConsumed(enemy.spawnIndex);
        if (attack === 'stomp') player.bounce();
        const points = gameState.addScore(attack === 'dash' ? enemy.points + 50 : enemy.points);
        sfx.play('stomp');
        this.burst(x, y, 0xff9a4a, 10);
        this.floatingText(x, y - 12, `+${points}`, '#ffd166');
        this.cameras.main.shake(75, 0.004);
        this.triggerHitstop(32);
        return;
      }
      if (result === 'blocked') {
        sfx.play('clank');
        this.floatingText(x, y - 18, 'BLOCKED', '#e4ebf0');
        player.deflect(x);
        return;
      }
      if (result === 'ignored') return;
    }

    if (enemy.isHarmful) this.damagePlayer(enemy.x);
  }

  private handleBoss(boss: Kiln): void {
    const { player } = this;
    const stomping = player.body.velocity.y > 40 && player.body.bottom <= boss.body.top + 26;
    const attacking = player.isDashing || stomping || player.isRamming;

    if (attacking && boss.isWeak) {
      const won = boss.strike();
      this.burst(player.x, player.y, 0xffb03a, 18);
      this.floatingText(boss.x, boss.body.top - 6, `+${gameState.addScore(300)}`, '#ffd166');
      this.cameras.main.shake(150, 0.007);
      this.triggerHitstop(60);
      player.recoil(boss.x);
      if (won) this.winBossFight();
      return;
    }
    if (!boss.isHarmful) return;
    // An open or rising furnace only shoves you back: going in is the point.
    if (boss.mode === 'open' || boss.mode === 'rise') {
      if (!player.isInvulnerable(this.time.now)) player.deflect(boss.x);
      return;
    }
    if (player.isDashing) {
      sfx.play('clank');
      player.deflect(boss.x);
      return;
    }
    this.damagePlayer(boss.x);
  }

  /** One place where the hero loses a life (or TUG loses his plating). */
  private damagePlayer(fromX: number): void {
    const { player } = this;
    const now = this.time.now;
    if (player.absorbHit(fromX, now)) {
      this.floatingText(player.x, player.y - 24, 'PLATING HELD', '#d3dd9a');
      this.burst(player.x, player.y, 0xd3dd9a, 8);
      this.cameras.main.shake(80, 0.004);
      return;
    }
    if (!player.hurt(fromX, now)) return;
    this.burst(player.x, player.y, 0xff6b6b, 6);
    this.cameras.main.shake(110, 0.006);
    if (!gameState.loseLife()) this.dieOnFinalLife();
    else voice.react('hurt');
  }

  private handleSpring(spring: Spring): void {
    const player = this.player;
    if (player.body.velocity.y < -50 || !spring.canTrigger()) return;
    spring.trigger();
    player.springBounce();
    this.burst(spring.x, spring.y - 8, 0xff8ba5, 7);
  }

  /* --------------------------------------------------- hazards and boss */

  private stepHazards(time: number, delta: number): void {
    const dt = Math.min(delta, 40);
    const body = this.player.body;

    for (const child of this.groups.presses.getChildren()) {
      const press = child as Press;
      press.step(dt);
      if (!press.isLethal) continue;
      const hit =
        body.right > press.body.left + 3 &&
        body.left < press.body.right - 3 &&
        body.top < press.body.bottom &&
        body.bottom > press.body.top + 12;
      if (hit) {
        this.killPlayer();
        return;
      }
    }

    for (const gate of this.arcGates) {
      gate.step(dt);
      if (!gate.burning || this.player.isDashing) continue;
      const { zone } = gate;
      if (
        body.right > zone.left &&
        body.left < zone.right &&
        body.bottom > zone.top &&
        body.top < zone.bottom
      ) {
        this.damagePlayer(gate.zone.centerX);
      }
    }

    for (const belt of this.belts) belt.step(dt);

    const { boss } = this;
    if (!boss) return;
    if (boss.mode === 'asleep' && this.player.x > boss.left + 72) this.startBossFight(boss);
    boss.step(time, dt);
    if (boss.mode !== 'dead' && Phaser.Geom.Intersects.RectangleToRectangle(
      new Phaser.Geom.Rectangle(body.x, body.y, body.width, body.height),
      new Phaser.Geom.Rectangle(boss.body.x, boss.body.y, boss.body.width, boss.body.height),
    )) {
      this.handleBoss(boss);
    }
  }

  private startBossFight(boss: Kiln): void {
    boss.wake();
    sfx.playMusic('boss');
    this.time.delayedCall(4200, () => {
      if (!this.finished && !this.dying) voice.react('boss', true);
    });

    // Close the arena behind the player and hold the camera on it.
    const h = this.level.heightPx;
    this.arenaGate = this.add
      .rectangle(boss.left + 10, h / 2, 16, h, 0xff8a3a, 0.55)
      .setStrokeStyle(2, 0xfff0b0, 0.9)
      .setDepth(DEPTH.hazards);
    this.physics.add.existing(this.arenaGate, true);
    this.physics.add.collider(this.player, this.arenaGate);

    const cam = this.cameras.main;
    cam.stopFollow();
    const floorView = cam.getBounds().bottom - GAME.HEIGHT / 2;
    cam.pan((boss.left + boss.right) / 2, floorView, 700, 'Sine.easeInOut');
  }

  private winBossFight(): void {
    this.arenaGate?.destroy();
    this.arenaGate = undefined;
    for (const shot of [...this.groups.projectiles.getChildren()]) (shot as Packet).pop();
    for (const helper of [...this.groups.enemies.getChildren()]) (helper as Enemy).kill();
    sfx.stopMusic();
    this.time.delayedCall(2200, () => {
      if (this.dying) return;
      this.setGoalOpen(true);
      sfx.play('checkpoint');
      bus.emit('toast', { text: 'KILN has stopped. Step through the gate.' });
    });
  }

  private setGoalOpen(open: boolean): void {
    const { goal } = this.level;
    if (!goal) return;
    goal.setVisible(open);
    goal.body.enable = open;
  }

  /** KILN drops a Slagling into the arena. */
  spawnHelper(x: number, y: number): void {
    new Walker(this, x, y);
    this.dust(x, y, 6);
  }

  /** Conveyors carry whoever stands on them. */
  private rideBelts(delta: number): void {
    const { body } = this.player;
    for (const belt of this.belts) {
      if (!belt.carries(body)) continue;
      const blocked = belt.speed > 0 ? body.blocked.right : body.blocked.left;
      if (!blocked) this.player.x += (belt.speed * Math.min(delta, 40)) / 1000;
      return;
    }
  }

  /* ------------------------------------------------------------- state */

  private dieOnFinalLife(): void {
    if (this.dying || this.finished) return;
    this.dying = true;
    this.player.kill();
    voice.react('lose', true);
    this.cameras.main.shake(140, 0.009);
    bus.emit('game:over', {
      levelId: this.levelDef.id,
      coins: gameState.coins,
      score: gameState.score,
    });
    this.time.delayedCall(900, () => this.finishRun('gameover'));
  }

  private killPlayer(): void {
    if (this.dying || this.finished) return;
    this.dying = true;

    this.player.kill();
    const alive = gameState.loseLife();
    this.cameras.main.shake(140, 0.009);

    if (!alive) {
      voice.react('lose', true);
      bus.emit('game:over', {
        levelId: this.levelDef.id,
        coins: gameState.coins,
        score: gameState.score,
      });
    }

    this.time.delayedCall(780, () => {
      if (alive) {
        gameState.rollbackForRespawn();
        this.scene.restart({ levelId: this.levelDef.id });
      } else {
        this.finishRun('gameover');
      }
    });
  }

  private completeLevel(): void {
    if (this.finished || this.dying) return;
    this.finished = true;

    this.player.body.setVelocity(0, 0);
    this.player.body.enable = false;

    const parSeconds =
      (this.levelDef.parTime ?? defaultParSeconds(this.level.widthTiles)) * difficulty().par;
    const rank = computeRank({
      timeMs: gameState.levelTimeMs,
      parSeconds,
      deaths: gameState.deaths,
      fragments: gameState.fragments,
      fragmentsTotal: gameState.fragmentsTotal,
    });

    save.recordBest(this.levelDef.id, {
      coins: gameState.levelCoins,
      score: gameState.score,
      fragments: gameState.fragments,
      timeMs: gameState.levelTimeMs,
      rank,
      clearedOn: difficulty().id,
    });

    const next = nextLevel(this.levelDef.id);
    if (next) save.unlock(next.id);

    sfx.play('complete');
    voice.react('win', true);
    bus.emit('level:complete', {
      levelId: this.levelDef.id,
      coins: gameState.levelCoins,
      score: gameState.score,
      lives: gameState.lives,
    });

    this.burst(this.player.x, this.player.y - 24, 0x7ef2d0, 20);
    this.cameras.main.flash(180, 126, 242, 208);

    this.time.delayedCall(550, () => this.finishRun('complete', rank));
  }

  private finishRun(outcome: RunResult['outcome'], rank?: RunResult['rank']): void {
    if (this.finished && outcome === 'gameover') return;
    this.finished = true;

    const result: RunResult = {
      outcome,
      levelId: this.levelDef.id,
      coins: gameState.coins,
      score: gameState.score,
      lives: outcome === 'gameover' ? 0 : gameState.lives,
      timeMs: gameState.levelTimeMs,
      fragments: gameState.fragments,
      fragmentsTotal: gameState.fragmentsTotal,
      deaths: gameState.deaths,
      rank,
    };

    this.scene.stop(SCENES.HUD);
    // Beating the last campaign level plays the ending before the results.
    const last = outcome === 'complete' && this.boss !== undefined;
    if (last) this.scene.start(SCENES.STORY, { script: 'ending', result });
    else this.scene.start(SCENES.RESULT, result);
  }

  private pauseGame(): void {
    if (this.finished || this.dying) return;
    voice.stop();
    this.scene.pause();
    this.scene.launch(SCENES.PAUSE, { levelId: this.levelDef.id });
  }

  /* -------------------------------------------------------- platform ride */

  private carryRiders(): void {
    const body = this.player.body;
    const seen = new Set<MovingPlatform>();

    for (const child of this.groups.platforms.getChildren()) {
      const platform = child as MovingPlatform;
      const platformBody = platform.body;
      if (!platformBody || !platformBody.enable) continue;

      seen.add(platform);
      const prev = this.platformPrev.get(platform);
      const dx = prev ? platform.x - prev.x : 0;
      const dy = prev ? platform.y - prev.y : 0;
      this.platformPrev.set(platform, { x: platform.x, y: platform.y });
      if (dx === 0 && dy === 0) continue;

      if (!body.blocked.down) continue;
      if (Math.abs(body.bottom - platformBody.top) > 8) continue;
      if (body.right <= platformBody.left || body.left >= platformBody.right) continue;

      this.player.x += dx;
      this.player.y += dy;
    }

    for (const platform of this.platformPrev.keys()) {
      if (!seen.has(platform)) this.platformPrev.delete(platform);
    }
  }

  /* ------------------------------------------------------------ effects */

  private triggerHitstop(ms: number): void {
    this.hitstopUntil = this.time.now + ms;
    this.physics.world.pause();
    this.time.delayedCall(ms, () => {
      if (this.scene.isActive() && !this.finished && !this.dying) {
        this.physics.world.resume();
      }
    });
  }

  private floatingText(x: number, y: number, label: string, color: string): void {
    const txt = this.add
      .text(x, y, label, {
        fontFamily: GAME.MONO,
        fontSize: '12px',
        fontStyle: 'bold',
        color,
        stroke: '#06121f',
        strokeThickness: 3,
      })
      .setOrigin(0.5)
      .setDepth(DEPTH.effects + 2);

    this.tweens.add({
      targets: txt,
      y: y - 24,
      alpha: 0,
      duration: 620,
      ease: 'Quad.easeOut',
      onComplete: () => txt.destroy(),
    });
  }

  /** A low puff of grit where something heavy lands. */
  dust(x: number, y: number, quantity: number): void {
    this.burst(x, y - 4, 0xb8a58c, quantity);
  }

  private burst(x: number, y: number, tint: number, quantity: number): void {
    const emitter = this.add.particles(x, y, TEX.particle, {
      speed: { min: 60, max: 190 },
      angle: { min: 200, max: 340 },
      lifespan: 420,
      gravityY: 520,
      scale: { start: 0.9, end: 0 },
      alpha: { start: 1, end: 0 },
      tint,
      emitting: false,
    });
    emitter.setDepth(DEPTH.effects);
    emitter.explode(quantity);
    this.time.delayedCall(700, () => emitter.destroy());
  }
}
