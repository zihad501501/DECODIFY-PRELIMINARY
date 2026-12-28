import Phaser from 'phaser';
import { CONTACT, openLink } from '@/config/contact';
import { GAME, SCENES } from '@/config/game';
import { resolveTheme } from '@/config/theme';
import { sfx } from '@/core/audio';
import { createBackground } from '@/core/background';
import { CREDITS } from '@/data/story';
import { Button } from '@/ui/Button';
import { closeShutter, openShutter } from '@/ui/shutter';

/** Credits, contact details and an invitation to fork the game. */
export class CreditsScene extends Phaser.Scene {
  constructor() {
    super(SCENES.CREDITS);
  }

  create(): void {
    createBackground(this, resolveTheme('dusk'), GAME.WIDTH);
    this.add.rectangle(0, 0, GAME.WIDTH, GAME.HEIGHT, 0x0b131c, 0.8).setOrigin(0);
    sfx.playMusic('story');

    // Left: credits.
    let y = 34;
    for (const { heading, lines } of CREDITS) {
      this.add.text(48, y, heading, {
        fontFamily: GAME.FONT,
        fontSize: '16px',
        fontStyle: 'bold',
        color: '#ffb35c',
      });
      const body = this.add.text(48, y + 23, lines.join('\n'), {
        fontFamily: GAME.FONT,
        fontSize: '14px',
        color: '#d5e0eb',
        lineSpacing: 4,
        wordWrap: { width: 470 },
      });
      y += 23 + body.height + 17;
    }

    // Right: make it yours.
    const x = 566;
    this.add.rectangle(x - 22, 34, 370, 440, 0x15212d, 0.95).setOrigin(0).setStrokeStyle(1, 0x2b3e52);
    this.add.text(x, 52, 'Take this game apart', {
      fontFamily: GAME.FONT,
      fontSize: '24px',
      fontStyle: 'bold',
      color: '#f4f8ff',
    });
    this.add.text(
      x,
      88,
      'Every level is a JSON file and every robot is a short function. Fork it, add a machine, break something, fix it, and send a pull request. Have fun with it.',
      { fontFamily: GAME.FONT, fontSize: '15px', color: '#c9d6e4', lineSpacing: 5, wordWrap: { width: 326 } },
    );

    const links: Array<[string, string, boolean]> = [
      ['Fork on GitHub  [F]', CONTACT.fork, true],
      ['Read the code  [G]', CONTACT.repo, false],
      ['Email me  [E]', `mailto:${CONTACT.email}`, false],
    ];
    links.forEach(([label, url, primary], i) => {
      new Button(this, x + 163, 226 + i * 52, label, {
        width: 326,
        height: 42,
        primary,
        onClick: () => openLink(url),
      });
    });

    this.add.text(x, 366, CONTACT.name, {
      fontFamily: GAME.FONT,
      fontSize: '17px',
      fontStyle: 'bold',
      color: '#f4f8ff',
    });
    this.add.text(
      x,
      390,
      [CONTACT.role, CONTACT.email, CONTACT.github.replace('https://', '')].join('\n'),
      { fontFamily: GAME.FONT, fontSize: '14px', color: '#c9d6e4', lineSpacing: 5 },
    );

    this.add
      .text(GAME.WIDTH / 2, 512, 'ESC or ENTER  back', {
        fontFamily: GAME.MONO,
        fontSize: '13px',
        color: '#a9bacb',
      })
      .setOrigin(0.5)
      .setInteractive({ useHandCursor: true })
      .on('pointerdown', () => this.back());

    const kb = this.input.keyboard;
    kb?.on('keydown-ESC', () => this.back());
    kb?.on('keydown-ENTER', () => this.back());
    kb?.on('keydown-F', () => openLink(CONTACT.fork));
    kb?.on('keydown-G', () => openLink(CONTACT.repo));
    kb?.on('keydown-E', () => openLink(`mailto:${CONTACT.email}`));
    kb?.on('keydown-M', () => sfx.toggleMute());
    openShutter(this);
  }

  private back(): void {
    closeShutter(this, () => this.scene.start(SCENES.TITLE));
  }
}
