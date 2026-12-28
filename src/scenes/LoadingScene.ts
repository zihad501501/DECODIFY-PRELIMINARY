import Phaser from 'phaser';
import { difficulty } from '@/config/difficulty';
import { GAME, SCENES } from '@/config/game';
import { currentHero } from '@/config/heroes';
import { resolveTheme } from '@/config/theme';
import { heroTexture, TEX } from '@/core/textures';
import { BRIEFINGS, DEFAULT_BRIEFING } from '@/data/story';
import { getLevel } from '@/levels/worlds';
import { closeShutter, openShutter } from '@/ui/shutter';

const DURATION_MS = 4600;
const RAIL_LEFT = 70;
const RAIL_RIGHT = GAME.WIDTH - 70;
const RAIL_Y = 478;

/**
 * Mission loading screen: the chosen hero folds and unfolds while the briefing
 * and a threat file are on show. Levels build in a frame, so the timer exists
 * to give people time to read; ENTER or a tap skips it.
 */
export class LoadingScene extends Phaser.Scene {
  private elapsed = 0;
  private leaving = false;
  private levelId = '1-1';
  private runner!: Phaser.GameObjects.Sprite;
  private fill!: Phaser.GameObjects.Rectangle;
  private percent!: Phaser.GameObjects.Text;

  constructor() {
    super(SCENES.LOADING);
  }

  create(data: { levelId?: string }): void {
    this.elapsed = 0;
    this.leaving = false;
    this.levelId = data.levelId ?? '1-1';
    const level = getLevel(this.levelId);
    const theme = resolveTheme(level?.theme);
    const briefing = BRIEFINGS[this.levelId] ?? DEFAULT_BRIEFING;
    const hero = currentHero();

    this.cameras.main.setBackgroundColor(0x0b131c);
    this.addCog(120, 90, 1.7, 26000);
    this.addCog(352, 214, 1.05, -17000);
    this.addCog(60, 372, 0.95, -19000);

    this.addFoldingHero(238, 268, hero.id);
    this.add
      .text(238, 392, `${hero.name}  /  ${hero.foldName}`, {
        fontFamily: GAME.MONO,
        fontSize: '14px',
        color: '#8fa6ba',
      })
      .setOrigin(0.5);

    // Mission text.
    const x = 460;
    const accent = Phaser.Display.Color.IntegerToColor(theme.accent).rgba;
    this.add.rectangle(x - 20, 62, 4, 206, theme.accent).setOrigin(0, 0);
    this.add.text(x, 58, `Sector ${this.levelId === 'ai-sector' ? '??' : this.levelId}`, {
      fontFamily: GAME.MONO,
      fontSize: '14px',
      color: accent,
    });
    this.add.text(x, 80, level?.name ?? 'Unknown sector', {
      fontFamily: GAME.FONT,
      fontSize: '38px',
      fontStyle: 'bold',
      color: '#f4f8ff',
    });
    this.add.text(x, 138, briefing.text, {
      fontFamily: GAME.FONT,
      fontSize: '18px',
      color: '#c9d6e4',
      lineSpacing: 7,
      wordWrap: { width: 420 },
    });

    // Threat file.
    const { threat } = briefing;
    this.add.rectangle(x - 20, 296, 460, 126, 0x15212d).setOrigin(0, 0).setStrokeStyle(1, 0x2b3e52);
    this.add.rectangle(x - 6, 310, 98, 98, 0x0b131c).setOrigin(0, 0);
    const portrait = this.add.image(x + 43, 359, threat.texture, threat.frame);
    portrait.setScale(Math.min(3, 88 / Math.max(portrait.width, portrait.height)));
    this.add.text(x + 110, 310, `Threat: ${threat.name}`, {
      fontFamily: GAME.FONT,
      fontSize: '18px',
      fontStyle: 'bold',
      color: '#ffb35c',
    });
    this.add.text(x + 110, 338, threat.tip, {
      fontFamily: GAME.FONT,
      fontSize: '15px',
      color: '#c9d6e4',
      lineSpacing: 4,
      wordWrap: { width: 310 },
    });

    // Progress rail with a tiny hero rolling along it.
    this.add.rectangle(RAIL_LEFT, RAIL_Y, RAIL_RIGHT - RAIL_LEFT, 6, 0x22303e).setOrigin(0, 0.5);
    this.fill = this.add.rectangle(RAIL_LEFT, RAIL_Y, 1, 6, theme.accent).setOrigin(0, 0.5);
    this.runner = this.add
      .sprite(RAIL_LEFT, RAIL_Y - 2, heroTexture(hero.id), 11)
      .setOrigin(0.5, 30 / 32)
      .setScale(1.5)
      .play(`${hero.id}-roll`);
    this.percent = this.add
      .text(RAIL_RIGHT, RAIL_Y + 14, '0%', { fontFamily: GAME.MONO, fontSize: '13px', color: '#8fa6ba' })
      .setOrigin(1, 0);
    this.add.text(RAIL_LEFT, RAIL_Y + 14, 'ENTER or tap to skip', {
      fontFamily: GAME.MONO,
      fontSize: '13px',
      color: '#8fa6ba',
    });
    this.add
      .text(GAME.WIDTH / 2, RAIL_Y + 14, difficulty().label, {
        fontFamily: GAME.MONO,
        fontSize: '13px',
        color: difficulty().color,
      })
      .setOrigin(0.5, 0);

    this.input.keyboard?.on('keydown-ENTER', () => this.leave());
    this.input.keyboard?.on('keydown-SPACE', () => this.leave());
    this.input.on('pointerdown', () => this.leave());
    openShutter(this);
  }

  override update(_time: number, delta: number): void {
    this.elapsed += delta;
    const t = Math.min(1, this.elapsed / DURATION_MS);
    const x = Phaser.Math.Linear(RAIL_LEFT, RAIL_RIGHT, t);
    this.fill.width = Math.max(1, x - RAIL_LEFT);
    this.runner.x = x;
    this.percent.setText(`${Math.round(t * 100)}%`);
    if (t >= 1) this.leave();
  }

  private leave(): void {
    if (this.leaving) return;
    this.leaving = true;
    closeShutter(this, () =>
      this.scene.start(SCENES.GAME, { levelId: this.levelId, shutter: true }),
    );
  }

  private addCog(x: number, y: number, scale: number, turnMs: number): void {
    const cog = this.add.image(x, y, TEX.cog).setTint(0x16222e).setScale(scale);
    this.tweens.add({
      targets: cog,
      angle: Math.sign(turnMs) * 360,
      duration: Math.abs(turnMs),
      repeat: -1,
    });
  }

  /** Run, fold, roll, unfold, repeat. */
  private addFoldingHero(x: number, y: number, id: string): void {
    const sprite = this.add.sprite(x, y, heroTexture(id), 0).setScale(6);
    const beats: Array<[anim: string, ms: number]> = [
      [`${id}-run`, 900],
      [`${id}-fold`, 230],
      [`${id}-roll`, 900],
      [`${id}-unfold`, 230],
    ];
    const playBeat = (index: number) => {
      const [anim, ms] = beats[index];
      sprite.play(anim);
      this.time.delayedCall(ms, () => playBeat((index + 1) % beats.length));
    };
    playBeat(0);
  }
}
