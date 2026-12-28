import type { HeroBuild } from '@/config/heroes';
import type { Paint } from '@/config/paint';
import { seededRandom } from '@/utils/math';

/**
 * Original machine art, drawn with plain Canvas 2D at 1x.
 *
 * Everything here belongs to Decodify. The heroes curl up like pill bugs into a
 * wheel, a spinning top or a drum; KILN is a walking cast-iron furnace.
 */

export type Ctx = CanvasRenderingContext2D;

const INK = '#0a1420';
const IRON = '#39424f';
const IRON_LIGHT = '#66727f';
const IRON_DARK = '#1e252e';
const RUST = '#a8552f';
const RUST_LIGHT = '#d9824a';
const RUST_DARK = '#64301d';
const EMBER = '#ffb03a';
const HOT = '#fff0b0';

function box(ctx: Ctx, color: string, x: number, y: number, w: number, h: number): void {
  ctx.fillStyle = color;
  ctx.fillRect(x, y, w, h);
}

function disc(ctx: Ctx, color: string, x: number, y: number, r: number): void {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
}

function poly(ctx: Ctx, color: string, points: Array<[number, number]>): void {
  ctx.fillStyle = color;
  ctx.beginPath();
  points.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
  ctx.closePath();
  ctx.fill();
}

/* ------------------------------------------------------------------- heroes */

/**
 * A hero sheet is 15 frames of 32×32.
 *   0 idle · 1-4 run · 5 jump · 6 fall · 7 hurt · 8-10 folding · 11-14 rolling
 */
export const HERO_FRAMES = 15;

export function drawHeroSheet(ctx: Ctx, build: HeroBuild, paint: Paint): void {
  ctx.clearRect(0, 0, 32 * HERO_FRAMES, 32);
  const cell = (index: number, draw: () => void) => {
    ctx.save();
    ctx.beginPath();
    ctx.rect(index * 32, 0, 32, 32);
    ctx.clip();
    ctx.translate(index * 32, 0);
    draw();
    ctx.restore();
  };
  for (let i = 0; i <= 7; i++) cell(i, () => drawStanding(ctx, build, paint, i));
  cell(8, () => drawCurl(ctx, build, paint, 0));
  cell(9, () => drawCurl(ctx, build, paint, 1));
  cell(10, () => drawFolded(ctx, build, paint, 0, false));
  for (let i = 0; i < 4; i++) cell(11 + i, () => drawFolded(ctx, build, paint, i, true));
}

function drawStanding(ctx: Ctx, b: HeroBuild, p: Paint, index: number): void {
  const run = index >= 1 && index <= 4;
  const phase = run ? index - 1 : 0;
  const y = run && phase % 2 === 1 ? 1 : 0;
  const hurt = index === 7;
  const jump = index === 5;
  const fall = index === 6;
  const { head, torso } = b;
  const mid = torso.x + Math.floor(torso.w / 2);

  // Legs: dark strut, plated boot.
  let backX = mid - b.legW;
  let frontX = mid + 1;
  let backY = 24;
  let frontY = 24;
  if (run) {
    const swing = [3, 0, -3, 0][phase];
    backX -= swing;
    frontX += swing;
    backY -= phase === 3 ? 2 : 0;
    frontY -= phase === 1 ? 2 : 0;
  } else if (jump) {
    backX -= 1;
    backY = 23;
    frontY = 21;
  } else if (fall || hurt) {
    backX -= 2;
    frontX += 2;
    backY = 23;
    frontY = 23;
  }
  for (const [lx, ly] of [
    [backX, backY],
    [frontX, frontY],
  ]) {
    box(ctx, INK, lx, ly - 3, b.legW, 8);
    box(ctx, IRON_LIGHT, lx + 1, ly - 3, b.legW - 2, 3);
    box(ctx, p.shellDark, lx, ly + 1, b.legW, 4);
    box(ctx, p.shell, lx, ly + 1, b.legW, 2);
  }

  drawBack(ctx, b, p, y);

  // Torso with the fold hub showing in the chest.
  box(ctx, INK, torso.x, torso.y + y, torso.w, torso.h);
  box(ctx, p.shell, torso.x + 1, torso.y + 1 + y, torso.w - 2, torso.h - 2);
  box(ctx, p.shellDark, torso.x + 1, torso.y + torso.h - 4 + y, torso.w - 2, 3);
  const hubX = mid + 1;
  const hubY = torso.y + torso.h / 2 + y;
  disc(ctx, INK, hubX, hubY, 3.2);
  disc(ctx, hurt ? p.accent : p.glow, hubX, hubY, 1.8);

  // Head.
  box(ctx, INK, head.x, head.y + y, head.w, head.h);
  box(ctx, p.shell, head.x + 1, head.y + 1 + y, head.w - 2, head.h - 2);
  box(ctx, p.shellLight, head.x + 2, head.y + 1 + y, head.w - 5, 2);
  const visorX = head.x + 4;
  const visorY = head.y + Math.floor(head.h / 2) - 2 + y;
  const visorW = head.w - 4;
  box(ctx, INK, visorX, visorY, visorW, 5);
  const eye = hurt ? p.accent : p.glow;
  const eyeH = hurt ? 1 : 3;
  const eyeY = hurt ? visorY + 2 : visorY + 1;
  if (b.eyes === 'two') {
    box(ctx, eye, visorX + 2, eyeY, 2, eyeH);
    box(ctx, eye, visorX + visorW - 4, eyeY, 2, eyeH);
  } else if (b.eyes === 'bar') {
    box(ctx, eye, visorX + 1, visorY + 2, visorW - 2, hurt ? 1 : 2);
  } else {
    box(ctx, eye, visorX + 2, eyeY, 3, eyeH);
  }

  drawCrest(ctx, b, p, y, hurt);

  // Scarf, streaming behind.
  const flutter = run ? (phase % 2 === 0 ? 0 : -1) : jump ? 2 : fall ? -3 : 0;
  const neck = torso.y - 1 + y;
  box(ctx, p.accent, head.x, neck, head.w - 1, 2);
  box(ctx, p.accent, head.x - 5, neck + 1 + flutter, 6, 2);
  box(ctx, p.accent, head.x - 8, neck + 2 + Math.round(flutter * 1.5), 4, 2);

  // Near arm.
  const armY = jump ? torso.y - 3 : fall || hurt ? torso.y : torso.y + 3;
  const swingArm = run ? [-2, 0, 2, 0][phase] - 3 : jump ? 1 : 0;
  const armX = torso.x + torso.w - b.armW + 1 + swingArm;
  box(ctx, INK, armX, armY + y, b.armW, 8);
  box(ctx, p.shellLight, armX + 1, armY + y + 1, b.armW - 2, 3);
  box(ctx, IRON_LIGHT, armX + 1, armY + y + 4, b.armW - 2, 3);
}

/** The folded shape each hero carries on their back. */
function drawBack(ctx: Ctx, b: HeroBuild, p: Paint, y: number): void {
  if (b.back === 'plates') {
    for (const [px, py, h] of [
      [6, 7, 6],
      [4, 12, 6],
      [6, 18, 5],
    ]) {
      box(ctx, INK, px, py + y, 6, h);
      box(ctx, IRON, px + 1, py + y + 1, 4, h - 2);
      box(ctx, p.accent, px, py + y + 2, 2, 2);
    }
  } else if (b.back === 'vanes') {
    poly(ctx, INK, [
      [13, 14 + y],
      [3, 18 + y],
      [5, 23 + y],
      [13, 21 + y],
    ]);
    poly(ctx, p.shellDark, [
      [12, 16 + y],
      [5, 19 + y],
      [6, 21 + y],
      [12, 20 + y],
    ]);
  } else {
    box(ctx, INK, 1, 9 + y, 8, 14);
    box(ctx, IRON, 2, 10 + y, 6, 12);
    box(ctx, IRON_LIGHT, 2, 10 + y, 2, 12);
    box(ctx, p.accent, 2, 13 + y, 6, 1);
    box(ctx, p.accent, 2, 18 + y, 6, 1);
  }
}

function drawCrest(ctx: Ctx, b: HeroBuild, p: Paint, y: number, hurt: boolean): void {
  const { head } = b;
  if (b.crest === 'aerial') {
    box(ctx, INK, head.x + 1, head.y - 2 + y, 3, 3);
    box(ctx, p.accent, head.x + 2, head.y - 2 + y, 1, 2);
  } else if (b.crest === 'petals') {
    const droop = hurt ? 3 : 0;
    poly(ctx, INK, [
      [head.x + 3, head.y + 3 + y],
      [head.x - 6, head.y - 2 + y + droop],
      [head.x - 4, head.y + 4 + y + droop],
      [head.x + 1, head.y + 7 + y],
    ]);
    poly(ctx, p.accent, [
      [head.x + 2, head.y + 3 + y],
      [head.x - 4, head.y + y + droop],
      [head.x - 3, head.y + 3 + y + droop],
      [head.x + 1, head.y + 5 + y],
    ]);
  } else {
    box(ctx, INK, head.x + 1, head.y - 5 + y, 5, 6);
    box(ctx, IRON_LIGHT, head.x + 2, head.y - 4 + y, 3, 5);
    box(ctx, p.accent, head.x + 1, head.y - 5 + y, 5, 1);
  }
}

function drawCurl(ctx: Ctx, b: HeroBuild, p: Paint, step: 0 | 1): void {
  const top = step === 0 ? 8 : 11;
  if (step === 0) {
    box(ctx, INK, 11, 25, 11, 5);
    box(ctx, p.shell, 12, 26, 9, 2);
  }
  const wide = b.fold === 'drum' ? 11 : b.fold === 'top' ? 8 : 9.5;
  disc(ctx, INK, 15, 19.5, wide);
  disc(ctx, IRON, 15, 19.5, wide - 1.5);
  disc(ctx, p.shell, 17, 19.5, step === 0 ? wide - 2 : wide - 3.5);
  const w = b.head.w - 1 - step * 2;
  box(ctx, INK, 13, top, w, 9);
  box(ctx, p.shell, 14, top + 1, w - 2, 7);
  box(ctx, p.shellLight, 15, top + 1, w - 5, 2);
  box(ctx, INK, 17, top + 3, w - 4, 4);
  box(ctx, p.glow, 19, top + 4, 2, 2);
  box(ctx, p.accent, 3, 15, 8, 2);
  box(ctx, p.accent, 7, 25, 3, 2);
}

/** `spin` is 0-3. The body fills y 11-29, matching the folded hitbox. */
function drawFolded(ctx: Ctx, b: HeroBuild, p: Paint, spin: number, trail: boolean): void {
  if (trail) {
    box(ctx, p.accent, 1, 14, 7, 2);
    box(ctx, p.accent, 3, 18, 5, 2);
  }
  if (b.fold === 'top') {
    // A spinning top: broad shoulder, sharp point, bands that slide round.
    poly(ctx, INK, [
      [5, 16],
      [9, 11],
      [23, 11],
      [27, 16],
      [18, 30],
      [14, 30],
    ]);
    poly(ctx, p.shell, [
      [7, 16],
      [10, 13],
      [22, 13],
      [25, 16],
      [17, 28],
      [15, 28],
    ]);
    box(ctx, p.shellLight, 10, 13, 12, 1);
    box(ctx, p.shellDark, 9, 20, 14, 2);
    const slide = [9, 13, 17, 21][spin];
    box(ctx, p.accent, slide - 1, 15, 4, 3);
    box(ctx, p.glow, 9 + ((slide - 2) % 12), 17, 2, 2);
    box(ctx, INK, 13, 8, 6, 4);
    box(ctx, p.accent, 14, 9, 4, 2);
    return;
  }
  if (b.fold === 'drum') {
    // A ridged roller seen side-on.
    box(ctx, INK, 6, 11, 20, 19);
    box(ctx, INK, 4, 14, 24, 13);
    box(ctx, IRON, 6, 14, 20, 13);
    box(ctx, IRON, 8, 13, 16, 15);
    for (let i = 0; i < 4; i++) {
      const ry = 13 + ((i * 4 + spin) % 16);
      if (ry < 28) box(ctx, p.shell, 6, ry, 20, 2);
    }
    box(ctx, p.shellDark, 6, 26, 20, 2);
    box(ctx, INK, 12, 16, 9, 8);
    box(ctx, p.shellLight, 13, 17, 7, 6);
    box(ctx, INK, 15, 18, 4, 4);
    box(ctx, p.glow, 16, 19, 2, 2);
    return;
  }
  const angle = (spin * Math.PI) / 6;
  const cy = 20.5;
  disc(ctx, INK, 16, cy, 9.6);
  disc(ctx, IRON, 16, cy, 8.4);
  for (let i = 0; i < 6; i++) {
    const a = angle + (i * Math.PI) / 3;
    ctx.save();
    ctx.translate(16 + Math.cos(a) * 7.6, cy + Math.sin(a) * 7.6);
    ctx.rotate(a);
    box(ctx, i % 2 === 0 ? p.accent : INK, -1.6, -1.6, 3.4, 3.2);
    ctx.restore();
  }
  disc(ctx, INK, 16, cy, 6);
  disc(ctx, p.shell, 16, cy, 5.2);
  ctx.strokeStyle = p.shellDark;
  ctx.lineWidth = 2;
  for (let i = 0; i < 3; i++) {
    const a = angle + (i * Math.PI * 2) / 3;
    ctx.beginPath();
    ctx.moveTo(16, cy);
    ctx.lineTo(16 + Math.cos(a) * 5, cy + Math.sin(a) * 5);
    ctx.stroke();
  }
  disc(ctx, INK, 16, cy, 2.6);
  disc(ctx, p.glow, 16, cy, 1.5);
}

/* ----------------------------------------------------------------- enemies */

/** Slagling: a scuttling skip full of cooling slag. Two 32×32 frames, faces left. */
export function drawSlagling(ctx: Ctx): void {
  ctx.clearRect(0, 0, 64, 32);
  [0, 1].forEach((f) => {
    const ox = f * 32;
    const lift = f;
    // Four stubby legs.
    [6, 11, 18, 23].forEach((x, i) => {
      const up = (i + f) % 2 === 0 ? 2 : 0;
      box(ctx, INK, ox + x, 24, 4, 7 - up);
      box(ctx, IRON_LIGHT, ox + x + 1, 24, 2, 4 - up);
    });
    // Bucket body, wider at the top.
    poly(ctx, INK, [
      [ox + 2, 9 + lift],
      [ox + 30, 9 + lift],
      [ox + 26, 27],
      [ox + 6, 27],
    ]);
    poly(ctx, RUST, [
      [ox + 4, 11 + lift],
      [ox + 28, 11 + lift],
      [ox + 25, 25],
      [ox + 7, 25],
    ]);
    box(ctx, RUST_DARK, ox + 7, 22, 18, 3);
    box(ctx, RUST_LIGHT, ox + 4, 11 + lift, 24, 2);
    // Heaped slag glowing on top.
    poly(ctx, '#e25a22', [
      [ox + 5, 10 + lift],
      [ox + 10, 5 + lift],
      [ox + 17, 7 + lift],
      [ox + 22, 4 + lift],
      [ox + 27, 10 + lift],
    ]);
    box(ctx, EMBER, ox + 10, 7 + lift, 4, 2);
    box(ctx, EMBER, ox + 20, 6 + lift, 3, 2);
    // One slot eye, looking where it walks.
    box(ctx, INK, ox + 6, 15 + lift, 12, 5);
    box(ctx, '#b6ff8a', ox + 7, 16 + lift, 4, 3);
  });
}

/** Cinder Kite: a folded-sheet glider with a coal in its belly. Two frames. */
export function drawKite(ctx: Ctx): void {
  ctx.clearRect(0, 0, 64, 32);
  [0, 1].forEach((f) => {
    const ox = f * 32;
    const tip = f === 0 ? 5 : 21;
    poly(ctx, INK, [
      [ox + 16, 11],
      [ox + 0, tip - 1],
      [ox + 7, 19],
      [ox + 16, 25],
      [ox + 25, 19],
      [ox + 32, tip - 1],
    ]);
    poly(ctx, IRON_LIGHT, [
      [ox + 16, 13],
      [ox + 2, tip],
      [ox + 8, 18],
      [ox + 14, 20],
    ]);
    poly(ctx, '#8d9aa8', [
      [ox + 16, 13],
      [ox + 30, tip],
      [ox + 24, 18],
      [ox + 18, 20],
    ]);
    disc(ctx, INK, ox + 16, 18, 6);
    disc(ctx, '#e25a22', ox + 16, 18, 4.6);
    disc(ctx, EMBER, ox + 16, 18, 2.8);
    box(ctx, HOT, ox + 15, 17, 2, 2);
    box(ctx, '#e25a22', ox + 14, 26 + f, 2, 3);
    box(ctx, EMBER, ox + 18, 25 + (1 - f), 2, 3);
  });
}

/** Rivet Turret: a squat pressure pot that spits hot rivets. Faces left. */
export function drawTurret(ctx: Ctx): void {
  ctx.clearRect(0, 0, 32, 32);
  box(ctx, INK, 3, 27, 26, 5);
  box(ctx, IRON, 4, 28, 24, 3);
  box(ctx, INK, 7, 9, 20, 19);
  box(ctx, IRON, 8, 10, 18, 17);
  box(ctx, IRON_LIGHT, 8, 10, 18, 3);
  // Pressure dial.
  disc(ctx, INK, 20, 18, 5);
  disc(ctx, '#e8e2cf', 20, 18, 3.6);
  box(ctx, '#e2412b', 19, 15, 1, 4);
  // Barrel.
  box(ctx, INK, 0, 14, 11, 8);
  box(ctx, RUST_LIGHT, 1, 15, 10, 3);
  box(ctx, RUST, 1, 18, 10, 3);
  box(ctx, HOT, 0, 16, 2, 4);
  // Relief valve.
  box(ctx, INK, 13, 4, 6, 6);
  box(ctx, RUST_LIGHT, 14, 5, 4, 4);
}

export function drawRivet(ctx: Ctx): void {
  ctx.clearRect(0, 0, 12, 12);
  disc(ctx, '#e25a22', 6, 6, 6);
  disc(ctx, EMBER, 6, 6, 4);
  box(ctx, HOT, 4, 4, 3, 3);
}

/**
 * Stowaway: a scrap crate that turns out to have legs.
 * Four frames: 0 crate · 1 lid lifting · 2-3 hopping.
 */
export function drawStowaway(ctx: Ctx): void {
  ctx.clearRect(0, 0, 128, 32);
  const crate = (ox: number, y: number, h: number) => {
    box(ctx, INK, ox + 4, y, 24, h);
    box(ctx, '#8a7a4e', ox + 5, y + 1, 22, h - 2);
    box(ctx, '#b3a06a', ox + 5, y + 1, 22, 3);
    box(ctx, '#5c5033', ox + 5, y + h - 4, 22, 3);
    box(ctx, '#5c5033', ox + 8, y + 1, 2, h - 2);
    box(ctx, '#5c5033', ox + 22, y + 1, 2, h - 2);
  };
  crate(0, 8, 24);
  box(ctx, INK, 11, 15, 10, 2); // the eye-slit that gives it away
  box(ctx, '#d6493f', 14, 15, 2, 1);

  crate(32, 11, 17);
  box(ctx, INK, 36, 5, 24, 5);
  box(ctx, '#b3a06a', 37, 6, 22, 3);
  box(ctx, INK, 40, 10, 16, 2);
  box(ctx, '#ff6a5a', 44, 10, 3, 2);
  box(ctx, '#ff6a5a', 50, 10, 3, 2);
  box(ctx, INK, 38, 28, 5, 4);
  box(ctx, INK, 53, 28, 5, 4);

  [2, 3].forEach((f) => {
    const ox = f * 32;
    const y = f === 2 ? 0 : 3;
    // Spring legs, long then squashed.
    box(ctx, IRON_LIGHT, ox + 8, 22 + y, 3, 8 - y);
    box(ctx, IRON_LIGHT, ox + 21, 22 + y, 3, 8 - y);
    box(ctx, INK, ox + 5, 29, 8, 3);
    box(ctx, INK, ox + 19, 29, 8, 3);
    crate(ox, 9 + y, 14);
    // Lid becomes a brow over two eyes.
    box(ctx, INK, ox + 6, 5 + y, 20, 6);
    box(ctx, '#ff6a5a', ox + 9, 7 + y, 4, 3);
    box(ctx, '#ff6a5a', ox + 19, 7 + y, 4, 3);
    box(ctx, INK, ox + 3, 1 + y, 26, 5);
    box(ctx, '#b3a06a', ox + 4, 2 + y, 24, 3);
  });
}

/** Pincer: a low, front-armoured hauler. Three 44×28 frames, faces left. */
export function drawPincer(ctx: Ctx): void {
  ctx.clearRect(0, 0, 132, 28);
  [0, 1, 2].forEach((f) => {
    const ox = f * 44;
    const stunned = f === 2;
    [16, 25, 34].forEach((x, i) => {
      disc(ctx, INK, ox + x, 23, 5);
      disc(ctx, IRON_LIGHT, ox + x, 23, 3);
      const a = f * 0.8 + i;
      box(ctx, INK, ox + x - 1 + Math.cos(a) * 1.5, 22 + Math.sin(a) * 1.5, 2, 2);
    });
    // Soft, rust-red back. That is where it can be hurt.
    poly(ctx, INK, [
      [ox + 12, 20],
      [ox + 15, 8],
      [ox + 30, 5],
      [ox + 41, 12],
      [ox + 41, 20],
    ]);
    poly(ctx, stunned ? RUST_LIGHT : RUST, [
      [ox + 14, 19],
      [ox + 17, 10],
      [ox + 30, 7],
      [ox + 39, 13],
      [ox + 39, 19],
    ]);
    box(ctx, RUST_DARK, ox + 22, 8, 2, 11);
    box(ctx, RUST_DARK, ox + 31, 8, 2, 11);
    // Steel face plate and jaws.
    box(ctx, INK, ox + 9, 5, 9, 17);
    box(ctx, '#aeb9c4', ox + 10, 6, 7, 15);
    box(ctx, '#e4ebf0', ox + 10, 6, 3, 15);
    box(ctx, INK, ox + 11, 10, 5, 3);
    box(ctx, stunned ? '#7c8894' : '#ffcf4a', ox + 12, 11, 3, 1);
    const open = f === 1 ? 2 : 0;
    poly(ctx, INK, [
      [ox + 10, 13 - open],
      [ox + 0, 11 - open],
      [ox + 2, 16 - open],
      [ox + 10, 17 - open],
    ]);
    poly(ctx, INK, [
      [ox + 10, 18 + open],
      [ox + 2, 18 + open],
      [ox + 0, 23 + open],
      [ox + 10, 22 + open],
    ]);
  });
}

/* -------------------------------------------------------------------- KILN */

export const KILN_W = 112;
export const KILN_H = 112;

/**
 * KILN: a pot-bellied furnace on two stub legs, with chimneys for a crown.
 * Three frames: 0 door shut · 1 door open (weak) · 2 struck.
 */
export function drawKiln(ctx: Ctx): void {
  ctx.clearRect(0, 0, KILN_W * 3, KILN_H);
  [0, 1, 2].forEach((f) => {
    const ox = f * KILN_W;
    const open = f === 1;
    const struck = f === 2;
    const iron = struck ? '#7a5a52' : '#2f3742';
    const ironLight = struck ? '#c08a76' : '#56626f';

    // Chimney crown, uneven on purpose.
    const stacks: Array<[number, number, number]> = [
      [24, 14, 12],
      [41, 4, 13],
      [60, 9, 11],
      [77, 17, 12],
    ];
    for (const [x, y, w] of stacks) {
      box(ctx, INK, ox + x, y, w, 34 - y);
      box(ctx, iron, ox + x + 2, y + 2, w - 4, 32 - y);
      box(ctx, ironLight, ox + x + 2, y + 2, 2, 32 - y);
      box(ctx, INK, ox + x - 2, y, w + 4, 5);
      box(ctx, RUST, ox + x - 1, y + 1, w + 2, 3);
      box(ctx, EMBER, ox + x + 2, y, w - 4, 1);
    }

    // Stub legs.
    for (const x of [26, 68]) {
      box(ctx, INK, ox + x, 92, 20, 20);
      box(ctx, iron, ox + x + 2, 92, 16, 14);
      box(ctx, INK, ox + x - 4, 104, 28, 8);
      box(ctx, RUST_DARK, ox + x - 2, 106, 24, 4);
    }

    // Pot belly.
    ctx.fillStyle = INK;
    ctx.beginPath();
    ctx.ellipse(ox + 56, 64, 50, 37, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = iron;
    ctx.beginPath();
    ctx.ellipse(ox + 56, 64, 47, 34, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = ironLight;
    ctx.beginPath();
    ctx.ellipse(ox + 50, 46, 30, 9, -0.15, 0, Math.PI * 2);
    ctx.fill();
    // Riveted belt.
    box(ctx, INK, ox + 9, 60, 94, 2);
    for (let i = 0; i < 9; i++) box(ctx, RUST_LIGHT, ox + 13 + i * 10, 56, 3, 3);

    // A single inspection-window eye above the door.
    box(ctx, INK, ox + 38, 38, 36, 13);
    box(ctx, struck ? '#ffffff' : '#7a1f12', ox + 40, 40, 32, 9);
    box(ctx, struck ? '#ffdf7a' : EMBER, ox + 49, 41, 14, 7);
    box(ctx, HOT, ox + 53, 42, 5, 5);

    // Furnace door.
    box(ctx, INK, ox + 30, 63, 52, 29);
    if (open || struck) {
      const glow = ctx.createLinearGradient(0, 64, 0, 92);
      glow.addColorStop(0, '#ff7a26');
      glow.addColorStop(1, '#fff0b0');
      ctx.fillStyle = glow;
      ctx.fillRect(ox + 32, 65, 48, 25);
      for (let i = 0; i < 5; i++) {
        poly(ctx, '#ffd05a', [
          [ox + 33 + i * 9, 90],
          [ox + 38 + i * 9, 72 + (i % 2) * 5],
          [ox + 43 + i * 9, 90],
        ]);
      }
      box(ctx, INK, ox + 24, 63, 6, 29);
      box(ctx, INK, ox + 82, 63, 6, 29);
    } else {
      box(ctx, '#46515d', ox + 32, 65, 48, 25);
      for (let i = 0; i < 5; i++) {
        box(ctx, INK, ox + 35 + i * 9, 68, 5, 19);
        box(ctx, '#e25a22', ox + 36 + i * 9, 78, 3, 8);
        box(ctx, EMBER, ox + 36 + i * 9, 83, 3, 3);
      }
    }
  });
}

/** Ground shockwave: 24×20. */
export function drawShockwave(ctx: Ctx): void {
  ctx.clearRect(0, 0, 24, 20);
  poly(ctx, '#e25a22', [
    [0, 20],
    [5, 6],
    [9, 14],
    [13, 0],
    [17, 12],
    [20, 7],
    [24, 20],
  ]);
  poly(ctx, HOT, [
    [6, 20],
    [10, 14],
    [13, 7],
    [16, 15],
    [19, 20],
  ]);
}

/* ----------------------------------------------------------------- hazards */

/** Press head: 64×48. */
export function drawPress(ctx: Ctx): void {
  ctx.clearRect(0, 0, 64, 48);
  box(ctx, INK, 0, 0, 64, 48);
  box(ctx, IRON, 2, 2, 60, 34);
  box(ctx, IRON_LIGHT, 2, 2, 60, 4);
  box(ctx, IRON_DARK, 2, 28, 60, 8);
  // Warning chevrons.
  box(ctx, '#e8c33c', 2, 36, 60, 10);
  for (let i = -1; i < 6; i++) {
    poly(ctx, INK, [
      [4 + i * 12, 46],
      [10 + i * 12, 46],
      [16 + i * 12, 36],
      [10 + i * 12, 36],
    ]);
  }
  box(ctx, INK, 0, 36, 2, 12);
  box(ctx, INK, 62, 36, 2, 12);
  [10, 32, 54].forEach((x) => {
    disc(ctx, INK, x, 17, 5);
    disc(ctx, IRON_LIGHT, x, 17, 3.4);
  });
}

/** Piston rod segment: 20×16, tiled vertically. */
export function drawPiston(ctx: Ctx): void {
  box(ctx, INK, 0, 0, 20, 16);
  box(ctx, '#8d9aa8', 2, 0, 16, 16);
  box(ctx, '#c9d3db', 4, 0, 4, 16);
  box(ctx, IRON, 2, 12, 16, 2);
}

/** Arc gate emitter: 32×14. Flipped vertically for the floor end. */
export function drawEmitter(ctx: Ctx): void {
  ctx.clearRect(0, 0, 32, 14);
  box(ctx, INK, 2, 0, 28, 9);
  box(ctx, IRON, 4, 0, 24, 7);
  box(ctx, IRON_LIGHT, 4, 0, 24, 2);
  box(ctx, INK, 10, 8, 12, 6);
  box(ctx, '#7de3ff', 12, 8, 8, 4);
}

/** Conveyor surface: 32×12, scrolled as a tile sprite. */
export function drawBelt(ctx: Ctx): void {
  box(ctx, INK, 0, 0, 32, 12);
  box(ctx, '#2b2f36', 0, 2, 32, 8);
  [0, 16].forEach((x) => {
    poly(ctx, '#e8c33c', [
      [x + 3, 3],
      [x + 7, 3],
      [x + 11, 6],
      [x + 7, 9],
      [x + 3, 9],
      [x + 7, 6],
    ]);
  });
}

/** Molten slag surface: two 32×32 frames. */
export function drawSlag(ctx: Ctx): void {
  [0, 1].forEach((f) => {
    const ox = f * 32;
    const fill = ctx.createLinearGradient(0, 6, 0, 32);
    fill.addColorStop(0, '#ff9a2e');
    fill.addColorStop(1, '#8f2410');
    ctx.fillStyle = fill;
    ctx.fillRect(ox, 8, 32, 24);
    for (let x = 0; x < 32; x += 4) {
      const wave = Math.round(Math.sin(((x + f * 8) / 32) * Math.PI * 2) * 2);
      box(ctx, '#ffb547', ox + x, 7 + wave, 4, 5);
      box(ctx, HOT, ox + x, 7 + wave, 4, 2);
    }
    box(ctx, '#5a1a10', ox + (f === 0 ? 6 : 10), 17, 9, 3);
    box(ctx, '#5a1a10', ox + (f === 0 ? 20 : 17), 24, 7, 3);
  });
}

/* ------------------------------------------------------------------- tiles */

/** Low duct: only the top 12px are solid, so BIT must roll under it. */
export function drawLowbar(ctx: Ctx): void {
  ctx.clearRect(0, 0, 32, 32);
  box(ctx, INK, 0, 0, 32, 12);
  box(ctx, IRON, 0, 1, 32, 9);
  box(ctx, IRON_LIGHT, 0, 1, 32, 2);
  [2, 10, 18, 26].forEach((x) => box(ctx, INK, x, 5, 4, 3));
  box(ctx, '#7de3ff', 0, 10, 32, 1);
}

export interface PlateColors {
  base: string;
  light: string;
  dark: string;
  /** Top trim. */
  trim: string;
  trimLight: string;
}

export const PLATES: Record<'moss' | 'foundry' | 'slag', PlateColors> = {
  moss: { base: '#5a6b62', light: '#76897e', dark: '#3c4a43', trim: '#5fae4e', trimLight: '#9bdc74' },
  foundry: { base: '#46505c', light: '#5f6b78', dark: '#2d343d', trim: '#a9b4bf', trimLight: '#e2e9ee' },
  slag: { base: '#4a3533', light: '#6a4b45', dark: '#2c1f20', trim: '#d9682e', trimLight: '#ffb35c' },
};

/** Riveted floor plate. `top` adds the walkable trim. */
export function drawPlate(ctx: Ctx, c: PlateColors, top: boolean, seed: number): void {
  const rand = seededRandom(seed);
  box(ctx, c.base, 0, 0, 32, 32);
  box(ctx, c.light, 0, 0, 32, 1);
  box(ctx, c.light, 0, 0, 1, 32);
  box(ctx, c.dark, 0, 31, 32, 1);
  box(ctx, c.dark, 31, 0, 1, 32);
  for (let i = 0; i < 4; i++) {
    const w = 3 + Math.floor(rand() * 8);
    box(ctx, rand() > 0.5 ? c.dark : c.light, 4 + Math.floor(rand() * 20), 12 + Math.floor(rand() * 15), w, 1);
  }
  [
    [4, 13],
    [26, 13],
    [4, 26],
    [26, 26],
  ].forEach(([x, y]) => {
    box(ctx, c.dark, x, y, 3, 3);
    box(ctx, c.light, x, y, 2, 1);
  });
  if (!top) return;
  box(ctx, INK, 0, 7, 32, 2);
  box(ctx, c.trim, 0, 0, 32, 7);
  box(ctx, c.trimLight, 0, 0, 32, 2);
}

/** Moss hanging over the edge of an overgrown plate. */
export function drawMoss(ctx: Ctx): void {
  [2, 9, 15, 23, 28].forEach((x, i) => {
    box(ctx, '#5fae4e', x, 6, 3, 4 + (i % 3) * 2);
    box(ctx, '#3f7d3b', x + 2, 7, 1, 3 + (i % 3) * 2);
  });
}

/** One-way girder: thin enough to read as "jump up through me". */
export function drawGirder(ctx: Ctx): void {
  ctx.clearRect(0, 0, 32, 32);
  box(ctx, INK, 0, 0, 32, 13);
  box(ctx, '#c48a3f', 0, 1, 32, 3);
  box(ctx, '#f0bd6b', 0, 1, 32, 1);
  box(ctx, '#8a5b28', 0, 10, 32, 2);
  ctx.strokeStyle = '#c48a3f';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, 10);
  ctx.lineTo(8, 4);
  ctx.lineTo(16, 10);
  ctx.lineTo(24, 4);
  ctx.lineTo(32, 10);
  ctx.stroke();
}

/** Hover lift: 96×24. */
export function drawLift(ctx: Ctx): void {
  ctx.clearRect(0, 0, 96, 24);
  box(ctx, INK, 0, 2, 96, 14);
  box(ctx, '#3f6f78', 2, 4, 92, 10);
  box(ctx, '#8fd4d8', 2, 4, 92, 3);
  for (let x = 8; x < 90; x += 16) box(ctx, INK, x, 9, 8, 2);
  [16, 72].forEach((x) => {
    box(ctx, INK, x, 15, 10, 4);
    box(ctx, '#7de3ff', x + 1, 18, 8, 3);
    box(ctx, '#e6feff', x + 3, 19, 4, 3);
  });
}

/** Background cog, drawn flat so it can be tinted: size×size. */
export function drawCog(ctx: Ctx, size: number, teeth: number): void {
  ctx.clearRect(0, 0, size, size);
  const c = size / 2;
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  const steps = teeth * 4;
  for (let i = 0; i < steps; i++) {
    const a = (i / steps) * Math.PI * 2;
    const r = i % 4 < 2 ? c - 1 : c * 0.82;
    ctx.lineTo(c + Math.cos(a) * r, c + Math.sin(a) * r);
  }
  ctx.closePath();
  ctx.fill();
  ctx.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    ctx.beginPath();
    ctx.arc(c + Math.cos(a) * c * 0.5, c + Math.sin(a) * c * 0.5, c * 0.17, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.beginPath();
  ctx.arc(c, c, c * 0.12, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalCompositeOperation = 'source-over';
}

/** Shutter plate used by the folding screen transition: 120×270. */
export function drawShutter(ctx: Ctx): void {
  box(ctx, INK, 0, 0, 120, 270);
  box(ctx, '#17222e', 2, 0, 116, 268);
  box(ctx, '#223243', 2, 0, 4, 268);
  for (let y = 22; y < 250; y += 38) {
    box(ctx, '#0f1822', 14, y, 92, 3);
    box(ctx, '#2b3e52', 14, y + 3, 92, 1);
  }
  box(ctx, '#ff3d81', 2, 260, 116, 4);
  [12, 104].forEach((x) => disc(ctx, '#3a5068', x + 2, 10, 3));
}
