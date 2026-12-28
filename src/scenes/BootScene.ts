import Phaser from 'phaser';
import { CONTACT, openLink } from '@/config/contact';
import { GAME, SCENES } from '@/config/game';
import { HEROES } from '@/config/heroes';
import { loadTuningOverrides } from '@/config/physics';
import { resolveTheme } from '@/config/theme';
import { PLAYER_SPEC } from '@/content/player';
import { registerAnimations } from '@/core/animations';
import { sfx } from '@/core/audio';
import { createBackground } from '@/core/background';
import { createGameTextures, heroTexture } from '@/core/textures';
import { voice } from '@/core/voice';
import { introSeen } from '@/scenes/StoryScene';
import { save } from '@/systems/SaveManager';
import { closeShutter, openShutter } from '@/ui/shutter';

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
 * Preload: registers animations, then shows the folding crew for a moment.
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
    this.cameras.main.setBackgroundColor(0x0b131c);

    HEROES.forEach((hero, i) => {
      const sprite = this.add
        .sprite(GAME.WIDTH / 2 + (i - 1) * 130, 250, heroTexture(hero.id), 0)
        .setScale(3);
      this.time.delayedCall(120 + i * 130, () => {
        sprite.play(`${hero.id}-fold`).chain(`${hero.id}-roll`);
      });
    });
    this.add
      .text(GAME.WIDTH / 2, 340, 'Unfolding...', {
        fontFamily: GAME.MONO,
        fontSize: '15px',
        color: '#8fa6ba',
      })
      .setOrigin(0.5);

    this.time.delayedCall(950, () => closeShutter(this, () => this.scene.start(SCENES.TITLE)));
  }
}

export class TitleScene extends Phaser.Scene {
  private resetArmed = false;
  private footer!: Phaser.GameObjects.Text;
  private muteLabel!: Phaser.GameObjects.Text;
  /** Anything clickable that should not also start the game. */
  private controls: Phaser.GameObjects.GameObject[] = [];

  constructor() {
    super(SCENES.TITLE);
  }

  create(): void {
    this.resetArmed = false;
    this.controls = [];
    createBackground(this, resolveTheme('foundry'), GAME.WIDTH);
    sfx.playMusic('title');

    const centerX = GAME.WIDTH / 2;

    this.add
      .text(centerX, 112, 'DECODIFY', {
        fontFamily: GAME.FONT,
        fontSize: '92px',
        fontStyle: 'bold',
        color: '#f4f8ff',
        stroke: '#0b131c',
        strokeThickness: 14,
      })
      .setOrigin(0.5);
    this.add.rectangle(centerX, 178, 420, 30, 0xff3d81);
    this.add
      .text(centerX, 178, 'PRELIMINARY', {
        fontFamily: GAME.FONT,
        fontSize: '20px',
        fontStyle: 'bold',
        color: '#0b131c',
      })
      .setOrigin(0.5)
      .setLetterSpacing(14);

    HEROES.forEach((hero, i) => this.addFoldingHero(hero.id, centerX + (i - 1) * 170, i * 900));

    const cta = this.add
      .text(centerX, 372, 'Press ENTER or tap to start', {
        fontFamily: GAME.FONT,
        fontSize: '26px',
        fontStyle: 'bold',
        color: '#ffd166',
        stroke: '#0b131c',
        strokeThickness: 6,
      })
      .setOrigin(0.5);
    this.tweens.add({ targets: cta, alpha: 0.6, duration: 800, yoyo: true, repeat: -1 });

    this.addLink(centerX - 210, 424, 'Story [I]', () => this.replayIntro());
    this.addLink(centerX, 424, 'Credits and contact [C]', () => this.showCredits());
    this.addLink(centerX + 222, 424, 'Fork on GitHub [F]', () => openLink(CONTACT.fork));

    this.add
      .text(
        centerX,
        470,
        'A D  move    SPACE  jump    SHIFT  dash    C  fold    S  drop    ESC  pause',
        {
          fontFamily: GAME.MONO,
          fontSize: '14px',
          color: '#dbe7ff',
          backgroundColor: '#0b131ccc',
          padding: { x: 14, y: 7 },
        },
      )
      .setOrigin(0.5);

    this.muteLabel = this.addLink(GAME.WIDTH - 76, 26, '', () => {
      sfx.toggleMute();
      this.refreshMuteLabel();
    });
    this.refreshMuteLabel();

    this.footer = this.add
      .text(centerX, GAME.HEIGHT - 24, this.defaultFooter(), {
        fontFamily: GAME.MONO,
        fontSize: '12px',
        color: '#c9d6e4',
        stroke: '#0b131c',
        strokeThickness: 4,
      })
      .setOrigin(0.5);

    const kb = this.input.keyboard;
    for (const key of ['ENTER', 'SPACE', 'Z', 'W', 'UP']) {
      kb?.on(`keydown-${key}`, () => this.play());
    }
    kb?.on('keydown-I', () => this.replayIntro());
    kb?.on('keydown-C', () => this.showCredits());
    kb?.on('keydown-F', () => openLink(CONTACT.fork));
    kb?.on('keydown-R', () => this.resetProgress());
    kb?.on('keydown-M', () => {
      sfx.toggleMute();
      this.refreshMuteLabel();
    });
    kb?.on('keydown-V', () => {
      this.footer.setText(voice.toggle() ? 'Voices on' : 'Voices off');
    });
    this.input.on(
      'pointerdown',
      (_pointer: Phaser.Input.Pointer, over: Phaser.GameObjects.GameObject[]) => {
        if (over.some((object) => this.controls.includes(object))) return;
        this.play();
      },
    );
    openShutter(this);
  }

  private addLink(x: number, y: number, label: string, run: () => void): Phaser.GameObjects.Text {
    const link = this.add
      .text(x, y, label, {
        fontFamily: GAME.FONT,
        fontSize: '16px',
        color: '#f4f8ff',
        backgroundColor: '#223243',
        padding: { x: 12, y: 7 },
      })
      .setOrigin(0.5)
      .setInteractive({ useHandCursor: true })
      .on('pointerover', () => link.setBackgroundColor('#33495e'))
      .on('pointerout', () => link.setBackgroundColor('#223243'))
      .on('pointerdown', run);
    this.controls.push(link);
    return link;
  }

  /** Each hero in turn folds, rolls for a moment and stands back up. */
  private addFoldingHero(id: string, x: number, delay: number): void {
    const sprite = this.add
      .sprite(x, 330, heroTexture(id), 0)
      .setOrigin(0.5, 30 / 32)
      .setScale(4);
    sprite.play(`${id}-run`);
    this.time.addEvent({
      delay: 2700,
      startAt: 2700 - 900 - delay,
      loop: true,
      callback: () => {
        sprite.play(`${id}-fold`).chain(`${id}-roll`);
        this.time.delayedCall(1100, () => {
          sprite.chain();
          sprite.play(`${id}-unfold`).chain(`${id}-run`);
        });
      },
    });
  }

  private defaultFooter(): string {
    return 'Team JnU_Noobs (DD-2026-FB41B345)   ·   R twice erases saved progress';
  }

  private refreshMuteLabel(): void {
    this.muteLabel.setText(sfx.isMuted ? 'Sound off [M]' : 'Sound on [M]');
  }

  private play(): void {
    sfx.play('select');
    closeShutter(this, () => {
      if (introSeen()) this.scene.start(SCENES.CREW);
      else this.scene.start(SCENES.STORY, { script: 'intro' });
    });
  }

  private replayIntro(): void {
    closeShutter(this, () => this.scene.start(SCENES.STORY, { script: 'intro', replay: true }));
  }

  private showCredits(): void {
    closeShutter(this, () => this.scene.start(SCENES.CREDITS));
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
