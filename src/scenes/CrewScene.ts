import Phaser from 'phaser';
import { DIFFICULTIES, DIFFICULTY_ORDER, cycleDifficulty, difficulty, setDifficulty } from '@/config/difficulty';
import { GAME, SCENES } from '@/config/game';
import { currentHero, HEROES, heroIndex, setHero, type Hero } from '@/config/heroes';
import { cyclePaint, PAINTS, paintIndex } from '@/config/paint';
import { resolveTheme } from '@/config/theme';
import { sfx } from '@/core/audio';
import { createBackground } from '@/core/background';
import { bus } from '@/core/EventBus';
import { heroTexture, repaintHeroes } from '@/core/textures';
import { voice } from '@/core/voice';
import { gameState } from '@/systems/GameState';
import { closeShutter, openShutter } from '@/ui/shutter';

const CARD_W = 272;
const CARD_H = 306;
const CARD_Y = 78;

interface HeroCard {
  frame: Phaser.GameObjects.Rectangle;
  sprite: Phaser.GameObjects.Sprite;
  hero: Hero;
}

/** Choose a hero, a paint job and a difficulty. */
export class CrewScene extends Phaser.Scene {
  private cards: HeroCard[] = [];
  private chips: Phaser.GameObjects.Text[] = [];
  private blurb!: Phaser.GameObjects.Text;
  private paintLabel!: Phaser.GameObjects.Text;

  constructor() {
    super(SCENES.CREW);
  }

  create(): void {
    this.cards = [];
    this.chips = [];
    createBackground(this, resolveTheme('foundry'), GAME.WIDTH);
    this.add.rectangle(0, 0, GAME.WIDTH, GAME.HEIGHT, 0x0b131c, 0.62).setOrigin(0);
    sfx.playMusic('title');

    this.add
      .text(GAME.WIDTH / 2, 40, 'Choose your machine', {
        fontFamily: GAME.FONT,
        fontSize: '34px',
        fontStyle: 'bold',
        color: '#f4f8ff',
      })
      .setOrigin(0.5);

    HEROES.forEach((hero, i) => this.addCard(hero, i));
    this.addDifficulty();

    this.paintLabel = this.add
      .text(GAME.WIDTH - 56, 414, '', { fontFamily: GAME.MONO, fontSize: '14px', color: '#c9d6e4' })
      .setOrigin(1, 0.5)
      .setInteractive({ useHandCursor: true })
      .on('pointerdown', () => this.nextPaint());

    this.add
      .text(GAME.WIDTH / 2, 516, '← →  machine     ↑ ↓  difficulty     P  paint     ENTER  continue     ESC  back', {
        fontFamily: GAME.MONO,
        fontSize: '13px',
        color: '#a9bacb',
      })
      .setOrigin(0.5);

    const kb = this.input.keyboard;
    kb?.on('keydown-LEFT', () => this.pick(heroIndex() - 1));
    kb?.on('keydown-A', () => this.pick(heroIndex() - 1));
    kb?.on('keydown-RIGHT', () => this.pick(heroIndex() + 1));
    kb?.on('keydown-D', () => this.pick(heroIndex() + 1));
    kb?.on('keydown-UP', () => this.stepDifficulty(-1));
    kb?.on('keydown-W', () => this.stepDifficulty(-1));
    kb?.on('keydown-DOWN', () => this.stepDifficulty(1));
    kb?.on('keydown-S', () => this.stepDifficulty(1));
    kb?.on('keydown-P', () => this.nextPaint());
    kb?.on('keydown-M', () => sfx.toggleMute());
    kb?.on('keydown-ENTER', () => this.confirm());
    kb?.on('keydown-SPACE', () => this.confirm());
    kb?.on('keydown-ESC', () => closeShutter(this, () => this.scene.start(SCENES.TITLE)));

    // Subtitle for whoever is talking.
    const subtitle = this.add
      .text(GAME.WIDTH - 56, 446, '', { fontFamily: GAME.FONT, fontSize: '15px', color: '#ffd166' })
      .setOrigin(1, 0);
    const off = bus.on('voice:line', ({ speaker, text }) => subtitle.setText(`${speaker}: ${text}`));

    this.refresh();
    openShutter(this);
    this.time.delayedCall(500, () => voice.say('oracle.welcome'));
    this.events.once('shutdown', () => {
      off();
      voice.stop();
    });
  }

  private addCard(hero: Hero, i: number): void {
    const gap = 24;
    const left = GAME.WIDTH / 2 - (CARD_W * 3 + gap * 2) / 2 + i * (CARD_W + gap);
    const cx = left + CARD_W / 2;

    const frame = this.add
      .rectangle(left, CARD_Y, CARD_W, CARD_H, 0x15212d, 0.96)
      .setOrigin(0)
      .setInteractive({ useHandCursor: true })
      .on('pointerdown', () => {
        if (heroIndex() === i) this.confirm();
        else this.pick(i);
      });

    const sprite = this.add.sprite(left + 58, CARD_Y + 66, heroTexture(hero.id), 0).setScale(3);
    this.add.text(left + 116, CARD_Y + 26, hero.name, {
      fontFamily: GAME.FONT,
      fontSize: '28px',
      fontStyle: 'bold',
      color: '#f4f8ff',
    });
    this.add.text(left + 116, CARD_Y + 60, hero.role, {
      fontFamily: GAME.FONT,
      fontSize: '15px',
      color: '#ffb35c',
    });
    this.add.text(left + 116, CARD_Y + 82, `Folds: ${hero.foldName.toLowerCase()}`, {
      fontFamily: GAME.FONT,
      fontSize: '14px',
      color: '#a9bacb',
    });
    this.add.text(left + 18, CARD_Y + 120, hero.bio, {
      fontFamily: GAME.FONT,
      fontSize: '14px',
      color: '#c9d6e4',
      lineSpacing: 3,
      wordWrap: { width: CARD_W - 36 },
    });

    const rows: Array<[string, number]> = [
      ['Speed', hero.stats.speed],
      ['Jump', hero.stats.jump],
      ['Roll', hero.stats.roll],
      ['Armour', hero.stats.armour],
    ];
    rows.forEach(([label, value], row) => {
      const y = CARD_Y + 200 + row * 16;
      this.add
        .text(left + 18, y, label, { fontFamily: GAME.FONT, fontSize: '13px', color: '#a9bacb' })
        .setOrigin(0, 0.5);
      for (let pip = 0; pip < 5; pip++) {
        this.add.rectangle(left + 92 + pip * 32, y, 27, 7, pip < value ? 0xffb35c : 0x2b3e52);
      }
    });
    this.add
      .text(cx, CARD_Y + CARD_H - 23, hero.perk, {
        fontFamily: GAME.FONT,
        fontSize: '13px',
        color: '#7de3ff',
        align: 'center',
        wordWrap: { width: CARD_W - 28 },
      })
      .setOrigin(0.5);

    this.cards.push({ frame, sprite, hero });
  }

  private addDifficulty(): void {
    this.add
      .text(56, 414, 'Difficulty', { fontFamily: GAME.FONT, fontSize: '17px', color: '#c9d6e4' })
      .setOrigin(0, 0.5);
    DIFFICULTY_ORDER.forEach((id, i) => {
      const chip = this.add
        .text(210 + i * 118, 414, DIFFICULTIES[id].label, {
          fontFamily: GAME.MONO,
          fontSize: '15px',
          fontStyle: 'bold',
          padding: { x: 14, y: 8 },
        })
        .setOrigin(0.5)
        .setInteractive({ useHandCursor: true })
        .on('pointerdown', () => {
          setDifficulty(id);
          sfx.play('select');
          this.refresh();
        });
      this.chips.push(chip);
    });
    this.blurb = this.add.text(56, 446, '', {
      fontFamily: GAME.FONT,
      fontSize: '15px',
      color: '#a9bacb',
    });
  }

  private pick(index: number): void {
    setHero(index);
    repaintHeroes(this);
    sfx.play('fold');
    voice.react('pick', true);
    this.refresh();
  }

  private stepDifficulty(step: number): void {
    cycleDifficulty(step);
    sfx.play('select');
    this.refresh();
  }

  private nextPaint(): void {
    cyclePaint();
    repaintHeroes(this);
    sfx.play('select');
    this.refresh();
  }

  private refresh(): void {
    const chosen = currentHero();
    for (const { frame, sprite, hero } of this.cards) {
      const active = hero === chosen;
      frame.setFillStyle(active ? 0x1f3040 : 0x15212d, 0.96);
      frame.setStrokeStyle(active ? 3 : 1, active ? 0xffb35c : 0x2b3e52);
      if (active) sprite.play(`${hero.id}-run`, true);
      else sprite.stop().setFrame(0);
    }
    this.chips.forEach((chip, i) => {
      const option = DIFFICULTIES[DIFFICULTY_ORDER[i]];
      const active = option.id === difficulty().id;
      chip.setBackgroundColor(active ? option.color : '#15212d');
      chip.setColor(active ? '#0b131c' : '#8fa6ba');
    });
    this.blurb.setText(difficulty().blurb);
    this.paintLabel.setText(`Paint: ${PAINTS[paintIndex()].name}  [P]`);
  }

  private confirm(): void {
    gameState.reset();
    sfx.play('select');
    closeShutter(this, () => this.scene.start(SCENES.LEVEL_SELECT));
  }
}
