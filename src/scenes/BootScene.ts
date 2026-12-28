import Phaser from 'phaser';
import { GAME, SCENES } from '@/config/game';
import { loadTuningOverrides } from '@/config/physics';
import { resolveTheme } from '@/config/theme';
import { PLAYER_SPEC } from '@/content/player';
import { registerAnimations } from '@/core/animations';
import { sfx } from '@/core/audio';
import { createBackground } from '@/core/background';
import { createGameTextures, TEX } from '@/core/textures';
import { save } from '@/systems/SaveManager';

/**
 * Boot: build the generated art and restore tuning, then move on.
 */
export class BootScene extends Phaser.Scene {
  constructor() {
    super(SCENES.BOOT);
  }

  create(): void {
    loadTuningOverrides();
    createGameTextures(this);
    this.scene.start(SCENES.PRELOAD);
  }
}

/**
 * Preload: registers animations after optional external files load.
 */
export class PreloadScene extends Phaser.Scene {
  constructor() {
    super(SCENES.PRELOAD);
  }

  preload(): void {
    // External art or audio can be preloaded here if desired.
  }

  create(): void {
    registerAnimations(this, PLAYER_SPEC);
    this.scene.start(SCENES.TITLE);
  }
}

export class TitleScene extends Phaser.Scene {
  private resetArmed = false;
  private footer!: Phaser.GameObjects.Text;
  private muteLabel!: Phaser.GameObjects.Text;

  constructor() {
    super(SCENES.TITLE);
  }

  create(): void {
    const theme = resolveTheme('neon');
    createBackground(this, theme, GAME.WIDTH);
    sfx.playMusic('title');

    const centerX = GAME.WIDTH / 2;

    this.add
      .text(centerX, 134, 'DECODIFY', {
        fontFamily: GAME.FONT,
        fontSize: '76px',
        fontStyle: 'bold',
        color: '#38e1ff',
        stroke: '#06121f',
        strokeThickness: 12,
      })
      .setOrigin(0.5)
      .setShadow(0, 6, '#ff3d8166', 14);

    this.add
      .text(centerX, 198, 'HACK THE GRID  ·  PLAY AS BIT', {
        fontFamily: GAME.MONO,
        fontSize: '16px',
        color: '#7ef2d0',
      })
      .setOrigin(0.5);

    const hero = this.add.sprite(centerX, 286, PLAYER_SPEC.texture, 0).setScale(3);
    hero.play('player-run');
    this.tweens.add({
      targets: hero,
      y: 270,
      duration: 420,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });

    // Orbiting cipher fragments around BIT on the title screen.
    [-76, 76].forEach((dx, idx) => {
      const frag = this.add.image(centerX + dx, 280, TEX.fragment).setScale(1.4);
      this.tweens.add({
        targets: frag,
        y: 266,
        duration: 720,
        delay: idx * 320,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.easeInOut',
      });
    });

    const cta = this.add
      .text(centerX, 378, 'Press ENTER or tap to start', {
        fontFamily: GAME.FONT,
        fontSize: '24px',
        color: '#ffd166',
      })
      .setOrigin(0.5)
      .setShadow(0, 3, '#00000088', 6);

    this.tweens.add({
      targets: cta,
      alpha: 0.55,
      duration: 700,
      yoyo: true,
      repeat: -1,
    });

    this.add
      .text(
        centerX,
        432,
        'A / D  move     SPACE  2x jump     SHIFT / X  dash     S  drop     M  mute     ~  tune',
        {
          fontFamily: GAME.MONO,
          fontSize: '12px',
          color: '#dbe7ff',
        },
      )
      .setOrigin(0.5);

    this.muteLabel = this.add
      .text(GAME.WIDTH - 24, 24, '', {
        fontFamily: GAME.MONO,
        fontSize: '13px',
        color: '#7ef2d0',
      })
      .setOrigin(1, 0.5)
      .setInteractive({ useHandCursor: true })
      .on('pointerdown', (pointer: Phaser.Input.Pointer, _lx: number, _ly: number, event: Phaser.Types.Input.EventData) => {
        event.stopPropagation();
        sfx.toggleMute();
        this.refreshMuteLabel();
        void pointer;
      });
    this.refreshMuteLabel();

    this.footer = this.add
      .text(centerX, GAME.HEIGHT - 28, this.defaultFooter(), {
        fontFamily: GAME.MONO,
        fontSize: '12px',
        color: '#9fb4cc',
      })
      .setOrigin(0.5);

    this.input.keyboard?.on('keydown-ENTER', () => this.play());
    this.input.keyboard?.on('keydown-SPACE', () => this.play());
    this.input.keyboard?.on('keydown-Z', () => this.play());
    this.input.keyboard?.on('keydown-W', () => this.play());
    this.input.keyboard?.on('keydown-UP', () => this.play());
    this.input.on(
      'pointerdown',
      (_pointer: Phaser.Input.Pointer, currentlyOver: Phaser.GameObjects.GameObject[]) => {
        if (currentlyOver.includes(this.muteLabel)) return;
        this.play();
      },
    );
    this.input.keyboard?.on('keydown-R', () => this.resetProgress());
    this.input.keyboard?.on('keydown-M', () => {
      sfx.toggleMute();
      this.refreshMuteLabel();
    });
  }

  private defaultFooter(): string {
    return 'Team JnU_Noobs (DD-2026-FB41B345)   ·   R x2 resets saved progress';
  }

  private refreshMuteLabel(): void {
    this.muteLabel.setText(sfx.isMuted ? '[M] AUDIO: OFF' : '[M] AUDIO: ON');
    this.muteLabel.setColor(sfx.isMuted ? '#ff8a8a' : '#7ef2d0');
  }

  private play(): void {
    sfx.play('select');
    this.scene.start(SCENES.LEVEL_SELECT);
  }

  private resetProgress(): void {
    if (!this.resetArmed) {
      this.resetArmed = true;
      this.footer.setText('Press R again to erase saved progress').setColor('#ffb4b4');
      this.time.delayedCall(2500, () => {
        if (!this.scene.isActive()) return;
        this.resetArmed = false;
        this.footer.setText(this.defaultFooter()).setColor('#9fb4cc');
      });
      return;
    }

    save.reset();
    this.resetArmed = false;
    this.footer.setText('Progress erased.').setColor('#b7f0c8');
  }
}
