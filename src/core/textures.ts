import Phaser from 'phaser';
import { currentHero, heroPaint, HEROES } from '@/config/heroes';
import * as art from '@/core/robotArt';
import { seededRandom } from '@/utils/math';

/**
 * All art is **generated at runtime** with the canvas API. Characters, machines
 * and foundry tiles live in `robotArt.ts`; pickups and terminals live here.
 *
 * That is a deliberate choice:
 *  - no external asset downloads, no licensing questions
 *  - every pixel is replaceable — see docs/ASSETS.md
 *  - participants can read exactly how a sprite is made
 *
 * To use your own art, drop a PNG in `public/assets/` and either load it in
 * PreloadScene or replace a generator here.
 */

export const TEX = {
  hero: 'hero',
  walker: 'walker',
  npc: 'npc',
  coin: 'coin',
  goal: 'goal',
  spring: 'spring',
  spike: 'spike',
  platform: 'platform',
  particle: 'particle',
  spark: 'spark',
  tileGrass: 'tile-grass',
  tileDirt: 'tile-dirt',
  tileOneway: 'tile-oneway',
  tileCircuitTop: 'tile-circuit-top',
  tileCircuitFill: 'tile-circuit-fill',
  tileCorruptTop: 'tile-corrupt-top',
  tileCorruptFill: 'tile-corrupt-fill',
  breakable: 'breakable',
  fragment: 'fragment',
  checkpoint: 'checkpoint',
  bug: 'bug',
  sentry: 'sentry',
  packet: 'packet',
  oracle: 'oracle',
  tileFoundryTop: 'tile-foundry-top',
  tileFoundryFill: 'tile-foundry-fill',
  tileSlagTop: 'tile-slag-top',
  tileSlagFill: 'tile-slag-fill',
  lowbar: 'lowbar',
  slag: 'slag',
  stowaway: 'stowaway',
  pincer: 'pincer',
  kiln: 'kiln',
  shockwave: 'shockwave',
  press: 'press',
  piston: 'piston',
  emitter: 'emitter',
  belt: 'belt',
  cog: 'cog',
  shutter: 'shutter',
} as const;

/** A hero sheet: 8 standing frames, 3 folding, 4 rolling. */
export const HERO_FRAME_SIZE = 32;
export const HERO_FRAME_COUNT = art.HERO_FRAMES;

type Ctx = CanvasRenderingContext2D;

/** Texture key of a hero's own sheet, used by menus, story and loading. */
export function heroTexture(id: string): string {
  return `hero-${id}`;
}

function makeCanvas(
  scene: Phaser.Scene,
  key: string,
  width: number,
  height: number,
  draw: (ctx: Ctx) => void,
): void {
  if (scene.textures.exists(key)) return;
  const texture = scene.textures.createCanvas(key, width, height);
  if (!texture) return;
  const ctx = texture.getContext();
  ctx.imageSmoothingEnabled = false;
  draw(ctx);
  texture.refresh();
}

function rounded(ctx: Ctx, x: number, y: number, w: number, h: number, r: number): void {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function circle(ctx: Ctx, x: number, y: number, r: number): void {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.closePath();
}

/* ------------------------------------------------------------------ tiles */

function drawSpike(ctx: Ctx): void {
  ctx.clearRect(0, 0, 32, 32);
  ctx.fillStyle = '#3d4450';
  ctx.fillRect(2, 26, 28, 5);
  ctx.fillStyle = '#c9d1d9';
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.35)';
  ctx.lineWidth = 1;
  for (let i = 0; i < 4; i++) {
    const x = 2 + i * 7;
    ctx.beginPath();
    ctx.moveTo(x, 26);
    ctx.lineTo(x + 3.5, 12);
    ctx.lineTo(x + 7, 26);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
  ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
  for (let i = 0; i < 4; i++) {
    const x = 2 + i * 7;
    ctx.fillRect(x + 3, 16, 1, 8);
  }
}

function drawSpring(ctx: Ctx): void {
  ctx.clearRect(0, 0, 32, 32);
  // base
  ctx.fillStyle = '#4b5563';
  ctx.fillRect(3, 27, 26, 5);
  // coil
  ctx.strokeStyle = '#f59e0b';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(9, 26);
  ctx.lineTo(23, 23);
  ctx.lineTo(9, 20);
  ctx.lineTo(23, 17);
  ctx.stroke();
  // top plate
  ctx.fillStyle = '#ef476f';
  rounded(ctx, 4, 11, 24, 7, 3);
  ctx.fill();
  ctx.fillStyle = '#ff7a99';
  ctx.fillRect(6, 11, 20, 3);
}

/* ------------------------------------------------------------------- items */

function drawCoin(ctx: Ctx): void {
  // A "data bit": a golden hex chip with a lit core.
  ctx.clearRect(0, 0, 24, 24);
  const hex = (r: number) => {
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = (Math.PI / 3) * i + Math.PI / 6;
      const px = 12 + Math.cos(a) * r;
      const py = 12 + Math.sin(a) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
  };
  hex(10.5);
  ctx.fillStyle = '#b8790a';
  ctx.fill();
  hex(8.5);
  ctx.fillStyle = '#ffd166';
  ctx.fill();
  hex(5);
  ctx.fillStyle = '#f2b632';
  ctx.fill();
  ctx.fillStyle = '#fff6d0';
  ctx.fillRect(10, 9, 4, 6);
  ctx.fillStyle = '#b8790a';
  ctx.fillRect(11, 10, 2, 4);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
  ctx.fillRect(7, 6, 2, 2);
}

function drawGoal(ctx: Ctx): void {
  // The exit portal: a glowing gate, bottom-anchored, 32x96.
  ctx.clearRect(0, 0, 32, 96);
  const glow = ctx.createLinearGradient(0, 18, 0, 96);
  glow.addColorStop(0, 'rgba(126, 242, 208, 0.15)');
  glow.addColorStop(1, 'rgba(56, 225, 255, 0.65)');
  ctx.fillStyle = glow;
  rounded(ctx, 5, 18, 22, 78, 10);
  ctx.fill();
  ctx.strokeStyle = '#7ef2d0';
  ctx.lineWidth = 3;
  rounded(ctx, 4.5, 17.5, 23, 79, 10);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.6)';
  ctx.lineWidth = 1;
  for (let y = 30; y < 92; y += 9) {
    ctx.beginPath();
    ctx.moveTo(9, y);
    ctx.lineTo(23, y - 3);
    ctx.stroke();
  }
  // beacon
  ctx.fillStyle = '#ffd166';
  ctx.beginPath();
  ctx.moveTo(16, 2);
  ctx.lineTo(22, 9);
  ctx.lineTo(16, 16);
  ctx.lineTo(10, 9);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#fff6d0';
  ctx.fillRect(15, 6, 2, 5);
  // base plate
  ctx.fillStyle = '#1b2a3a';
  ctx.fillRect(2, 92, 28, 4);
  ctx.fillStyle = '#38e1ff';
  ctx.fillRect(2, 92, 28, 1);
}

function drawNpc(ctx: Ctx): void {
  ctx.clearRect(0, 0, 32, 32);
  // antenna
  ctx.strokeStyle = '#9fb4cc';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(16, 7);
  ctx.lineTo(16, 3);
  ctx.stroke();
  circle(ctx, 16, 3, 2);
  ctx.fillStyle = '#ffd166';
  ctx.fill();
  // body
  ctx.fillStyle = '#5aa9f2';
  rounded(ctx, 7, 7, 18, 20, 7);
  ctx.fill();
  ctx.fillStyle = '#8ac6ff';
  rounded(ctx, 9, 8, 14, 8, 5);
  ctx.fill();
  // visor
  ctx.fillStyle = '#122030';
  rounded(ctx, 9, 14, 14, 7, 3);
  ctx.fill();
  ctx.fillStyle = '#7ef2d0';
  circle(ctx, 13, 17, 1.6);
  ctx.fill();
  circle(ctx, 19, 17, 1.6);
  ctx.fill();
  // feet
  ctx.fillStyle = '#2f5f8f';
  rounded(ctx, 8, 26, 6, 4, 2);
  ctx.fill();
  rounded(ctx, 18, 26, 6, 4, 2);
  ctx.fill();
}

/* ------------------------------------------------------------ digital art */

function drawCircuit(ctx: Ctx, top: boolean, seed: number): void {
  ctx.fillStyle = '#0f1838';
  ctx.fillRect(0, 0, 32, 32);
  const rand = seededRandom(seed);
  ctx.strokeStyle = '#1e3570';
  ctx.lineWidth = 1;
  for (let i = 0; i < 3; i++) {
    const y = 8 + Math.floor(rand() * 20) + 0.5;
    const x = Math.floor(rand() * 16);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + 10, y);
    ctx.lineTo(x + 14, y - 4);
    ctx.lineTo(32, y - 4);
    ctx.stroke();
    ctx.fillStyle = '#2f58b0';
    ctx.fillRect(x - 1, y - 1.5, 3, 3);
  }
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.45)';
  ctx.strokeRect(0.5, 0.5, 31, 31);
  if (top) {
    ctx.fillStyle = '#38e1ff';
    ctx.fillRect(0, 0, 32, 3);
    ctx.fillStyle = 'rgba(56, 225, 255, 0.35)';
    ctx.fillRect(0, 3, 32, 3);
    ctx.fillStyle = '#c8fdff';
    ctx.fillRect(4, 0, 6, 1);
  }
}

function drawCorrupt(ctx: Ctx, top: boolean, seed: number): void {
  ctx.fillStyle = '#240b2a';
  ctx.fillRect(0, 0, 32, 32);
  const rand = seededRandom(seed);
  for (let i = 0; i < 7; i++) {
    ctx.fillStyle = rand() > 0.8 ? 'rgba(56, 225, 255, 0.5)' : 'rgba(255, 61, 129, 0.28)';
    ctx.fillRect(
      Math.floor(rand() * 26),
      6 + Math.floor(rand() * 24),
      2 + Math.floor(rand() * 8),
      2,
    );
  }
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.5)';
  ctx.strokeRect(0.5, 0.5, 31, 31);
  if (top) {
    ctx.fillStyle = '#ff3d81';
    ctx.fillRect(0, 0, 32, 3);
    ctx.fillStyle = 'rgba(255, 61, 129, 0.35)';
    ctx.fillRect(0, 3, 32, 3);
    ctx.fillStyle = '#38e1ff';
    ctx.fillRect(20, 1, 5, 1);
  }
}

function drawBreakable(ctx: Ctx): void {
  // A corrupted block: solid, but a dash shatters it.
  ctx.fillStyle = '#3d1247';
  ctx.fillRect(0, 0, 32, 32);
  ctx.fillStyle = '#5a1d66';
  ctx.fillRect(2, 2, 28, 28);
  ctx.strokeStyle = '#ff3d81';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(6, 4);
  ctx.lineTo(13, 13);
  ctx.lineTo(9, 19);
  ctx.lineTo(17, 28);
  ctx.moveTo(13, 13);
  ctx.lineTo(24, 9);
  ctx.lineTo(27, 3);
  ctx.moveTo(24, 9);
  ctx.lineTo(22, 20);
  ctx.lineTo(28, 27);
  ctx.stroke();
  // dash chevrons hint at how to break it
  ctx.fillStyle = 'rgba(200, 253, 255, 0.85)';
  [10, 17].forEach((x) => {
    ctx.beginPath();
    ctx.moveTo(x, 12);
    ctx.lineTo(x + 5, 16);
    ctx.lineTo(x, 20);
    ctx.lineTo(x + 2, 16);
    ctx.closePath();
    ctx.fill();
  });
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.55)';
  ctx.lineWidth = 1;
  ctx.strokeRect(0.5, 0.5, 31, 31);
}

function drawFragment(ctx: Ctx): void {
  ctx.clearRect(0, 0, 20, 20);
  ctx.fillStyle = '#ff3d81';
  ctx.beginPath();
  ctx.moveTo(10, 0);
  ctx.lineTo(19, 10);
  ctx.lineTo(10, 20);
  ctx.lineTo(1, 10);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#38e1ff';
  ctx.beginPath();
  ctx.moveTo(10, 4);
  ctx.lineTo(15, 10);
  ctx.lineTo(10, 16);
  ctx.lineTo(5, 10);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(9, 7, 2, 6);
}

function drawCheckpoint(ctx: Ctx): void {
  // Two 32x64 frames: 0 = idle, 1 = activated.
  ctx.clearRect(0, 0, 64, 64);
  [0, 1].forEach((frame) => {
    const ox = frame * 32;
    const on = frame === 1;
    ctx.fillStyle = '#2b3442';
    ctx.fillRect(ox + 14, 26, 4, 36);
    ctx.fillStyle = '#1b2233';
    ctx.fillRect(ox + 8, 60, 16, 4);
    ctx.fillStyle = '#3a465a';
    rounded(ctx, ox + 4, 6, 24, 22, 4);
    ctx.fill();
    ctx.fillStyle = on ? '#7ef2d0' : '#4a2633';
    ctx.fillRect(ox + 7, 9, 18, 15);
    ctx.fillStyle = on ? '#0d3b30' : '#ff5470';
    if (on) {
      ctx.fillRect(ox + 10, 16, 3, 3);
      ctx.fillRect(ox + 13, 19, 3, 3);
      ctx.fillRect(ox + 16, 16, 3, 3);
      ctx.fillRect(ox + 19, 13, 3, 3);
    } else {
      ctx.fillRect(ox + 11, 12, 2, 2);
      ctx.fillRect(ox + 19, 12, 2, 2);
      ctx.fillRect(ox + 11, 19, 10, 2);
    }
    ctx.fillStyle = on ? '#ffd166' : '#5b6578';
    ctx.fillRect(ox + 14, 2, 4, 4);
  });
}

function drawOracle(ctx: Ctx): void {
  // ORACLE: an old terminal that still remembers the source code.
  ctx.clearRect(0, 0, 32, 32);
  ctx.fillStyle = '#c9d1d9';
  rounded(ctx, 3, 3, 26, 20, 3);
  ctx.fill();
  ctx.fillStyle = '#0b1a14';
  ctx.fillRect(6, 6, 20, 14);
  ctx.fillStyle = '#7ef2d0';
  ctx.fillRect(8, 8, 10, 2);
  ctx.fillRect(8, 12, 14, 2);
  ctx.fillRect(8, 16, 6, 2);
  ctx.fillStyle = '#ffd166';
  ctx.fillRect(16, 16, 3, 2);
  ctx.fillStyle = '#8b96a5';
  ctx.fillRect(13, 23, 6, 4);
  ctx.fillStyle = '#5b6578';
  rounded(ctx, 6, 27, 20, 5, 2);
  ctx.fill();
}

/* ------------------------------------------------------------------- entry */

export function createGameTextures(scene: Phaser.Scene): void {
  makeCanvas(scene, TEX.tileDirt, 32, 32, (ctx) => art.drawPlate(ctx, art.PLATES.moss, false, 7));
  makeCanvas(scene, TEX.tileGrass, 32, 32, (ctx) => {
    art.drawPlate(ctx, art.PLATES.moss, true, 7);
    art.drawMoss(ctx);
  });
  makeCanvas(scene, TEX.tileOneway, 32, 32, art.drawGirder);
  makeCanvas(scene, TEX.spike, 32, 32, drawSpike);
  makeCanvas(scene, TEX.spring, 32, 32, drawSpring);
  makeCanvas(scene, TEX.platform, 96, 24, art.drawLift);
  makeCanvas(scene, TEX.coin, 24, 24, drawCoin);
  makeCanvas(scene, TEX.goal, 32, 96, drawGoal);
  makeCanvas(scene, TEX.npc, 32, 32, drawNpc);
  makeCanvas(scene, TEX.walker, 64, 32, art.drawSlagling);
  makeCanvas(scene, TEX.particle, 8, 8, (ctx) => {
    circle(ctx, 4, 4, 4);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
  });
  makeCanvas(scene, TEX.spark, 4, 4, (ctx) => {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, 4, 4);
  });

  makeCanvas(scene, TEX.tileCircuitTop, 32, 32, (ctx) => drawCircuit(ctx, true, 11));
  makeCanvas(scene, TEX.tileCircuitFill, 32, 32, (ctx) => drawCircuit(ctx, false, 23));
  makeCanvas(scene, TEX.tileCorruptTop, 32, 32, (ctx) => drawCorrupt(ctx, true, 5));
  makeCanvas(scene, TEX.tileCorruptFill, 32, 32, (ctx) => drawCorrupt(ctx, false, 17));
  makeCanvas(scene, TEX.breakable, 32, 32, drawBreakable);
  makeCanvas(scene, TEX.fragment, 20, 20, drawFragment);
  makeCanvas(scene, TEX.checkpoint, 64, 64, drawCheckpoint);
  makeCanvas(scene, TEX.bug, 64, 32, art.drawKite);
  makeCanvas(scene, TEX.sentry, 32, 32, art.drawTurret);
  makeCanvas(scene, TEX.packet, 12, 12, art.drawRivet);
  makeCanvas(scene, TEX.oracle, 32, 32, drawOracle);

  const { foundry, slag } = art.PLATES;
  makeCanvas(scene, TEX.tileFoundryTop, 32, 32, (ctx) => art.drawPlate(ctx, foundry, true, 31));
  makeCanvas(scene, TEX.tileFoundryFill, 32, 32, (ctx) => art.drawPlate(ctx, foundry, false, 37));
  makeCanvas(scene, TEX.tileSlagTop, 32, 32, (ctx) => art.drawPlate(ctx, slag, true, 41));
  makeCanvas(scene, TEX.tileSlagFill, 32, 32, (ctx) => art.drawPlate(ctx, slag, false, 43));
  makeCanvas(scene, TEX.lowbar, 32, 32, art.drawLowbar);
  makeCanvas(scene, TEX.slag, 64, 32, art.drawSlag);
  makeCanvas(scene, TEX.stowaway, 128, 32, art.drawStowaway);
  makeCanvas(scene, TEX.pincer, 132, 28, art.drawPincer);
  makeCanvas(scene, TEX.kiln, art.KILN_W * 3, art.KILN_H, art.drawKiln);
  makeCanvas(scene, TEX.shockwave, 24, 20, art.drawShockwave);
  makeCanvas(scene, TEX.press, 64, 48, art.drawPress);
  makeCanvas(scene, TEX.piston, 20, 16, art.drawPiston);
  makeCanvas(scene, TEX.emitter, 32, 14, art.drawEmitter);
  makeCanvas(scene, TEX.belt, 32, 12, art.drawBelt);
  makeCanvas(scene, TEX.cog, 160, 160, (ctx) => art.drawCog(ctx, 160, 14));
  makeCanvas(scene, TEX.shutter, 120, 270, art.drawShutter);

  // Hero and walker are strips, so we slice them into frames manually.
  makeCanvas(scene, TEX.hero, HERO_FRAME_SIZE * HERO_FRAME_COUNT, HERO_FRAME_SIZE, (ctx) => {
    art.drawHeroSheet(ctx, currentHero().build, heroPaint());
  });
  addStripFrames(scene, TEX.hero, HERO_FRAME_COUNT, HERO_FRAME_SIZE);

  for (const hero of HEROES) {
    const key = heroTexture(hero.id);
    makeCanvas(scene, key, HERO_FRAME_SIZE * HERO_FRAME_COUNT, HERO_FRAME_SIZE, (ctx) => {
      art.drawHeroSheet(ctx, hero.build, heroPaint(hero));
    });
    addStripFrames(scene, key, HERO_FRAME_COUNT, HERO_FRAME_SIZE);
  }

  addStripFrames(scene, TEX.walker, 2, 32);
  addStripFrames(scene, TEX.bug, 2, 32);
  addStripFrames(scene, TEX.checkpoint, 2, 32, 64);
  addStripFrames(scene, TEX.slag, 2, 32);
  addStripFrames(scene, TEX.stowaway, 4, 32);
  addStripFrames(scene, TEX.pincer, 3, 44, 28);
  addStripFrames(scene, TEX.kiln, 3, art.KILN_W, art.KILN_H);
}

/** Redraw every hero sheet in place after a hero or paint change. */
export function repaintHeroes(scene: Phaser.Scene): void {
  const redraw = (key: string, hero = currentHero()) => {
    const texture = scene.textures.get(key) as Phaser.Textures.CanvasTexture;
    art.drawHeroSheet(texture.getContext(), hero.build, heroPaint(hero));
    texture.refresh();
  };
  redraw(TEX.hero);
  for (const hero of HEROES) redraw(heroTexture(hero.id), hero);
}

function addStripFrames(
  scene: Phaser.Scene,
  key: string,
  count: number,
  size: number,
  height = size,
): void {
  const texture = scene.textures.get(key);
  if (texture.frameTotal > 1) return;
  for (let i = 0; i < count; i++) {
    texture.add(i, 0, i * size, 0, size, height);
  }
}
