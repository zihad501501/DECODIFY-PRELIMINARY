import Phaser from 'phaser';
import { DEPTH, GAME, SCENES } from '@/config/game';
import { sfx } from '@/core/audio';
import { bus } from '@/core/EventBus';
import { TEX } from '@/core/textures';
import { getLevel } from '@/levels/worlds';
import { gameState } from '@/systems/GameState';
import { TouchControls } from '@/ui/TouchControls';
import { formatTime } from '@/utils/rank';

/**
 * Heads-up display running as a parallel scene above GameScene.
 * Displays coins, Cipher Fragments, score, live timer, dash readiness,
 * lives, mute toggle, pause button, and AI status / hint toasts.
 */
export class HudScene extends Phaser.Scene {
  private coinsText!: Phaser.GameObjects.Text;
  private fragmentsText!: Phaser.GameObjects.Text;
  private scoreText!: Phaser.GameObjects.Text;
  private timerText!: Phaser.GameObjects.Text;
  private dashBadge!: Phaser.GameObjects.Text;
  private livesText!: Phaser.GameObjects.Text;
  private muteBtn!: Phaser.GameObjects.Text;
  private aiBadge!: Phaser.GameObjects.Text;
  private toast!: Phaser.GameObjects.Text;
  private touch?: TouchControls;
  private unsubscribers: Array<() => void> = [];
  private levelId = '';

  constructor() {
    super(SCENES.HUD);
  }

  create(data: { levelId?: string }): void {
    this.levelId = data.levelId ?? gameState.currentLevelId;
    const level = getLevel(this.levelId);

    this.add
      .rectangle(0, 0, GAME.WIDTH, 52, 0x070c1a, 0.72)
      .setOrigin(0)
      .setScrollFactor(0)
      .setDepth(DEPTH.hud - 1);

    this.add.image(26, 26, TEX.coin).setScrollFactor(0).setDepth(DEPTH.hud);
    this.coinsText = this.add
      .text(44, 26, '', { fontFamily: GAME.MONO, fontSize: '15px', color: '#ffe9a8' })
      .setOrigin(0, 0.5)
      .setDepth(DEPTH.hud);

    this.add.image(108, 26, TEX.fragment).setScrollFactor(0).setDepth(DEPTH.hud);
    this.fragmentsText = this.add
      .text(124, 26, '', { fontFamily: GAME.MONO, fontSize: '14px', color: '#7ef2d0' })
      .setOrigin(0, 0.5)
      .setDepth(DEPTH.hud);

    this.scoreText = this.add
      .text(184, 26, '', { fontFamily: GAME.MONO, fontSize: '13px', color: '#dbe7ff' })
      .setOrigin(0, 0.5)
      .setDepth(DEPTH.hud);

    const sourceTag =
      level?.source === 'ai' ? ' [AI]' : level?.source === 'procedural' ? ' [PROC]' : '';
    this.add
      .text(GAME.WIDTH / 2, 16, `${level?.name ?? ''}${sourceTag}`, {
        fontFamily: GAME.FONT,
        fontSize: '16px',
        fontStyle: 'bold',
        color: '#ffffff',
      })
      .setOrigin(0.5, 0.5)
      .setDepth(DEPTH.hud)
      .setShadow(0, 2, '#00000088', 3);

    this.timerText = this.add
      .text(GAME.WIDTH / 2, 36, '0:00.00', {
        fontFamily: GAME.MONO,
        fontSize: '12px',
        color: '#9fb4cc',
      })
      .setOrigin(0.5, 0.5)
      .setDepth(DEPTH.hud);

    this.dashBadge = this.add
      .text(GAME.WIDTH - 208, 26, 'DASH READY', {
        fontFamily: GAME.MONO,
        fontSize: '11px',
        color: '#38e1ff',
        backgroundColor: '#10243d',
        padding: { x: 6, y: 3 },
      })
      .setOrigin(0.5)
      .setDepth(DEPTH.hud);

    this.livesText = this.add
      .text(GAME.WIDTH - 92, 26, '', { fontFamily: GAME.FONT, fontSize: '19px', color: '#ff8ba5' })
      .setOrigin(1, 0.5)
      .setDepth(DEPTH.hud);

    this.muteBtn = this.add
      .text(GAME.WIDTH - 58, 26, '', {
        fontFamily: GAME.MONO,
        fontSize: '13px',
        color: '#7ef2d0',
      })
      .setOrigin(0.5)
      .setDepth(DEPTH.hud)
      .setInteractive({ useHandCursor: true })
      .on('pointerdown', () => {
        sfx.toggleMute();
        this.refreshMute();
      });

    this.add
      .text(GAME.WIDTH - 24, 26, '❚❚', {
        fontFamily: GAME.MONO,
        fontSize: '15px',
        color: '#ffffff',
      })
      .setOrigin(0.5)
      .setDepth(DEPTH.hud)
      .setInteractive({ useHandCursor: true })
      .on('pointerdown', () => this.pauseGame());

    this.aiBadge = this.add
      .text(14, 62, '', {
        fontFamily: GAME.MONO,
        fontSize: '10px',
        color: '#7ef2d0',
        backgroundColor: '#070c1acc',
        padding: { x: 6, y: 3 },
      })
      .setOrigin(0, 0)
      .setDepth(DEPTH.hud)
      .setAlpha(0);

    this.toast = this.add
      .text(GAME.WIDTH / 2, GAME.HEIGHT - 74, '', {
        fontFamily: GAME.FONT,
        fontSize: '15px',
        color: '#ffffff',
        backgroundColor: '#070c1add',
        padding: { x: 14, y: 8 },
        align: 'center',
        wordWrap: { width: 640 },
      })
      .setOrigin(0.5)
      .setDepth(DEPTH.hud)
      .setAlpha(0);

    this.refreshStats();
    this.refreshMute();

    this.unsubscribers.push(
      bus.on('coins:changed', () => this.refreshStats()),
      bus.on('fragments:changed', () => this.refreshStats()),
      bus.on('score:changed', () => this.refreshStats()),
      bus.on('lives:changed', () => this.refreshStats()),
      bus.on('player:dashed', ({ ready }) => {
        this.dashBadge.setText(ready ? 'DASH READY' : 'RECHARGING');
        this.dashBadge.setColor(ready ? '#38e1ff' : '#6e7f99');
      }),
      bus.on('ai:status', ({ online, label }) => {
        this.aiBadge.setText(label).setColor(online ? '#7ef2d0' : '#9fb4cc').setAlpha(0.92);
        this.time.delayedCall(4000, () => {
          if (this.scene.isActive()) {
            this.tweens.add({ targets: this.aiBadge, alpha: 0, duration: 400 });
          }
        });
      }),
      bus.on('toast', ({ text }) => {
        if (text) this.showToast(text);
      }),
    );

    if (level?.hint) {
      this.time.delayedCall(400, () => this.showToast(level.hint ?? ''));
    }

    if (typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches) {
      this.touch = new TouchControls(this);
    }

    this.events.once('shutdown', () => {
      this.unsubscribers.forEach((off) => off());
      this.unsubscribers = [];
      this.touch?.destroy();
      this.touch = undefined;
    });
  }

  override update(): void {
    this.timerText.setText(formatTime(gameState.levelTimeMs));
    this.refreshMute();
  }

  private refreshStats(): void {
    this.coinsText.setText(`${gameState.coins}`);
    this.fragmentsText.setText(`${gameState.fragments}/${gameState.fragmentsTotal}`);
    this.scoreText.setText(`SCORE ${gameState.score}`);
    const filled = '♥'.repeat(gameState.lives);
    const empty = '♡'.repeat(Math.max(0, 3 - gameState.lives));
    this.livesText.setText(filled + empty);
  }

  private refreshMute(): void {
    this.muteBtn.setText(sfx.isMuted ? 'M✕' : 'M♪');
    this.muteBtn.setColor(sfx.isMuted ? '#ff8a8a' : '#7ef2d0');
  }

  private showToast(text: string): void {
    this.tweens.killTweensOf(this.toast);
    this.toast.setText(text).setAlpha(0);

    this.tweens.add({
      targets: this.toast,
      alpha: 1,
      duration: 180,
      onComplete: () => {
        this.time.delayedCall(4200, () => {
          if (this.scene.isActive()) {
            this.tweens.add({ targets: this.toast, alpha: 0, duration: 400 });
          }
        });
      },
    });
  }

  private pauseGame(): void {
    if (this.scene.isPaused(SCENES.GAME)) return;
    this.scene.pause(SCENES.GAME);
    this.scene.launch(SCENES.PAUSE, { levelId: this.levelId });
  }
}
