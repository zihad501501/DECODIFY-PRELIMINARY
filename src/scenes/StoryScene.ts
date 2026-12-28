import Phaser from 'phaser';
import { GAME, INTRO_KEY, SCENES } from '@/config/game';
import { HEROES } from '@/config/heroes';
import { resolveTheme } from '@/config/theme';
import { sfx } from '@/core/audio';
import { createBackground } from '@/core/background';
import { heroTexture, TEX } from '@/core/textures';
import { ENDING, INTRO, type StoryPanel } from '@/data/story';
import { closeShutter, openShutter } from '@/ui/shutter';
import type { RunResult, ThemeName } from '@/types';

interface StoryData {
  script?: 'intro' | 'ending';
  /** Passed on to the result screen after the ending. */
  result?: RunResult;
  /** Set when the intro is replayed from the title screen. */
  replay?: boolean;
}

const FLOOR_Y = 352;
const CAPTION_Y = 372;

export function introSeen(): boolean {
  try {
    return typeof localStorage !== 'undefined' && localStorage.getItem(INTRO_KEY) === '1';
  } catch {
    return false;
  }
}

function markIntroSeen(): void {
  try {
    localStorage.setItem(INTRO_KEY, '1');
  } catch {
    // Private mode: the intro simply plays again next time.
  }
}

/** Illustrated story panels with typed captions. ENTER advances, ESC skips. */
export class StoryScene extends Phaser.Scene {
  private panels: StoryPanel[] = [];
  private index = 0;
  private typed = 0;
  private caption!: Phaser.GameObjects.Text;
  private info: StoryData = {};

  constructor() {
    super(SCENES.STORY);
  }

  create(data: StoryData & { index?: number }): void {
    this.info = data;
    this.panels = data.script === 'ending' ? ENDING : INTRO;
    this.index = data.index ?? 0;
    this.typed = 0;
    sfx.playMusic('story');

    const panel = this.panels[this.index];
    this.drawPanel(panel);

    this.add.rectangle(0, FLOOR_Y, GAME.WIDTH, GAME.HEIGHT - FLOOR_Y, 0x0b131c).setOrigin(0, 0);
    this.add.rectangle(0, FLOOR_Y, GAME.WIDTH, 3, 0xff3d81).setOrigin(0, 0);
    this.add.text(110, CAPTION_Y, panel.title, {
      fontFamily: GAME.FONT,
      fontSize: '26px',
      fontStyle: 'bold',
      color: '#ffb35c',
    });
    this.caption = this.add.text(110, CAPTION_Y + 38, '', {
      fontFamily: GAME.FONT,
      fontSize: '19px',
      color: '#e4ecf5',
      lineSpacing: 6,
      wordWrap: { width: 740 },
    });
    this.panels.forEach((_, i) => {
      this.add.rectangle(110 + i * 22, 519, 14, 4, i === this.index ? 0xffb35c : 0x33475a);
    });
    this.add
      .text(850, 519, 'ENTER next     ESC skip', {
        fontFamily: GAME.MONO,
        fontSize: '13px',
        color: '#8fa6ba',
      })
      .setOrigin(1, 0.5);

    this.input.keyboard?.on('keydown-ENTER', () => this.advance());
    this.input.keyboard?.on('keydown-SPACE', () => this.advance());
    this.input.keyboard?.on('keydown-ESC', () => this.finish());
    this.input.keyboard?.on('keydown-M', () => sfx.toggleMute());
    this.input.on('pointerdown', () => this.advance());

    if (this.index === 0) openShutter(this);
    else this.cameras.main.fadeIn(180, 11, 19, 28);
  }

  override update(_time: number, delta: number): void {
    const { text } = this.panels[this.index];
    if (this.typed >= text.length) return;
    const before = Math.floor(this.typed);
    this.typed = Math.min(text.length, this.typed + delta * 0.045);
    const now = Math.floor(this.typed);
    if (now === before) return;
    this.caption.setText(text.slice(0, now));
    if (now % 4 === 0) sfx.play('talk', 0.35);
  }

  private advance(): void {
    const { text } = this.panels[this.index];
    if (this.typed < text.length) {
      this.typed = text.length;
      this.caption.setText(text);
      return;
    }
    if (this.index + 1 < this.panels.length) {
      this.scene.restart({ ...this.info, index: this.index + 1 });
      return;
    }
    this.finish();
  }

  private finish(): void {
    closeShutter(this, () => {
      if (this.info.script === 'ending') {
        this.scene.start(SCENES.RESULT, this.info.result);
        return;
      }
      markIntroSeen();
      this.scene.start(this.info.replay ? SCENES.TITLE : SCENES.CREW);
    });
  }

  /* ---------------------------------------------------------- illustrations */

  private drawPanel(panel: StoryPanel): void {
    const backdrop: Record<StoryPanel['art'], ThemeName> = {
      grid: 'meadow',
      collector: 'foundry',
      burning: 'furnace',
      crew: 'dusk',
      road: 'neon',
      cooling: 'foundry',
      cipher: 'neon',
      recheck: 'dusk',
      wave: 'meadow',
    };
    createBackground(this, resolveTheme(backdrop[panel.art]), GAME.WIDTH);
    const tile = {
      meadow: TEX.tileGrass,
      dusk: TEX.tileGrass,
      cave: TEX.tileGrass,
      neon: TEX.tileCircuitTop,
      glitch: TEX.tileCorruptTop,
      foundry: TEX.tileFoundryTop,
      slag: TEX.tileSlagTop,
      furnace: TEX.tileSlagTop,
    }[backdrop[panel.art]];
    this.add.tileSprite(0, FLOOR_Y, GAME.WIDTH / 2, 32, tile).setOrigin(0, 1).setScale(2);

    const ground = FLOOR_Y - 64;
    switch (panel.art) {
      case 'grid':
        this.hero('bit', 190, ground, 4, 'run');
        this.prop(TEX.npc, 380, ground, 3.4);
        this.prop(TEX.stowaway, 560, ground, 3.4, 3);
        this.hero('tug', 760, ground, 4, 'roll');
        break;
      case 'collector':
        this.kiln(480, ground, 1.8, 0);
        [150, 250, 700, 800].forEach((x, i) => this.prop(TEX.stowaway, x, ground, 2.4 + (i % 2) * 0.4, 0));
        break;
      case 'burning': {
        this.kiln(650, ground, 2.1, 1);
        this.prop(TEX.walker, 330, ground, 3);
        this.prop(TEX.walker, 190, ground, 3, 1);
        [
          [240, 110],
          [380, 70],
          [480, 160],
        ].forEach(([x, y]) => this.floating(TEX.fragment, x, y, 2.4));
        break;
      }
      case 'crew':
        this.hero('juno', 250, ground, 5, 'run');
        this.hero('bit', 480, ground, 5, 'run');
        this.hero('tug', 710, ground, 5, 'run');
        [250, 480, 710].forEach((x) => this.floating(TEX.fragment, x, 84, 2));
        break;
      case 'road':
        this.hero('tug', 190, ground, 3.4, 'roll');
        this.hero('juno', 340, ground, 3.4, 'roll');
        this.hero('bit', 490, ground, 3.4, 'roll');
        this.prop(TEX.goal, 800, ground, 2);
        break;
      case 'cooling':
        this.kiln(620, ground + 8, 1.9, 0, 5).setTint(0x9aa6b2);
        this.hero('bit', 260, ground, 4, 'idle');
        break;
      case 'cipher':
        [330, 480, 630].forEach((x) => this.floating(TEX.fragment, x, 150, 5));
        this.hero('juno', 330, ground, 3, 'idle');
        this.hero('bit', 480, ground, 3, 'idle');
        this.hero('tug', 630, ground, 3, 'idle');
        break;
      case 'recheck':
        this.kiln(210, ground, 1.7, 0);
        this.prop(TEX.walker, 430, ground, 3);
        this.prop(TEX.npc, 570, ground, 3);
        this.prop(TEX.oracle, 700, ground, 3);
        this.floating(TEX.bug, 820, 130, 3);
        break;
      case 'wave': {
        const crate = this.prop(TEX.stowaway, 640, ground, 4.4, 3);
        this.tweens.add({ targets: crate, y: ground - 14, duration: 340, yoyo: true, repeat: -1 });
        this.hero('bit', 330, ground, 4.4, 'idle');
        break;
      }
    }
  }

  private hero(id: string, x: number, ground: number, scale: number, pose: 'run' | 'roll' | 'idle'): void {
    if (!HEROES.some((h) => h.id === id)) return;
    const sprite = this.add
      .sprite(x, ground, heroTexture(id), 0)
      .setOrigin(0.5, 30 / 32)
      .setScale(scale);
    if (pose !== 'idle') sprite.play(`${id}-${pose}`);
  }

  private prop(texture: string, x: number, ground: number, scale: number, frame = 0): Phaser.GameObjects.Image {
    return this.add.image(x, ground, texture, frame).setOrigin(0.5, 1).setScale(scale);
  }

  private kiln(x: number, ground: number, scale: number, frame: number, angle = 0): Phaser.GameObjects.Image {
    return this.prop(TEX.kiln, x, ground, scale, frame).setAngle(angle);
  }

  private floating(texture: string, x: number, y: number, scale: number): void {
    const image = this.add.image(x, y, texture, texture === TEX.bug ? 0 : undefined).setScale(scale);
    this.tweens.add({
      targets: image,
      y: y - 12,
      duration: 900 + (x % 5) * 90,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });
  }
}
