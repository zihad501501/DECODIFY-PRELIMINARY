import Phaser from 'phaser';
import { DEPTH, GAME } from '@/config/game';
import { TEX } from '@/core/textures';
import { seededRandom } from '@/utils/math';
import type { Theme } from '@/types';

/**
 * Multi-layer parallax backdrop.
 *
 * Themes with `backdrop: 'digital'` draw a cybernetic circuit horizon, glowing
 * data towers and drifting pixel stars; `scrapyard` buries old machines in the
 * hills; `industrial` fills the horizon with chimneys, cranes and turning cogs.
 */
export function createBackground(scene: Phaser.Scene, theme: Theme, widthPx: number): void {
  scene.cameras.main.setBackgroundColor(theme.sky);

  if (theme.backdrop === 'digital') {
    createDigitalBackdrop(scene, theme, widthPx);
    return;
  }
  if (theme.backdrop === 'industrial') {
    createIndustrialBackdrop(scene, theme, widthPx);
    return;
  }

  // Stars on dark organic skies (cave / dusk).
  if (theme.sky < 0x444466) {
    const stars = scene.add.graphics().setScrollFactor(0.05).setDepth(DEPTH.hills - 2);
    const rand = seededRandom(42);
    for (let i = 0; i < 65; i++) {
      const sx = rand() * (widthPx * 0.08 + GAME.WIDTH);
      const sy = 20 + rand() * (GAME.HEIGHT * 0.55);
      stars.fillStyle(0xffffff, 0.25 + rand() * 0.55);
      stars.fillRect(sx, sy, rand() > 0.7 ? 2 : 1, rand() > 0.7 ? 2 : 1);
    }
  }

  // Sun / moon, pinned to the camera.
  const sun = scene.add
    .graphics()
    .setScrollFactor(0)
    .setDepth(DEPTH.hills - 1);
  sun.fillStyle(0xffffff, 0.18);
  sun.fillCircle(GAME.WIDTH - 150, 110, 80);
  sun.fillStyle(0xffffff, 0.3);
  sun.fillCircle(GAME.WIDTH - 150, 110, 52);

  const farWidth = widthPx * 0.25 + GAME.WIDTH;
  const far = scene.add.graphics().setScrollFactor(0.25).setDepth(DEPTH.hills);
  far.fillStyle(theme.hillFar, 1);
  // Dead cranes and half-buried cogs from the machines that used to work here.
  for (let x = 120; x < farWidth; x += 430) drawCrane(far, x, GAME.HEIGHT - 80, 190);
  for (let x = 330; x < farWidth; x += 520) {
    scene.add
      .image(x, GAME.HEIGHT - 118, TEX.cog)
      .setTint(theme.hillFar)
      .setScrollFactor(0.25)
      .setDepth(DEPTH.hills - 0.5)
      .setScale(1.1)
      .setAngle(x % 40);
  }
  for (let x = -80; x < farWidth + 200; x += 180) {
    far.fillEllipse(x, GAME.HEIGHT - 6, 340, 220);
  }

  const nearWidth = widthPx * 0.45 + GAME.WIDTH;
  const near = scene.add
    .graphics()
    .setScrollFactor(0.45)
    .setDepth(DEPTH.hills + 1);
  near.fillStyle(theme.hillNear, 1);
  for (let x = 40; x < nearWidth + 200; x += 240) {
    near.fillEllipse(x, GAME.HEIGHT + 18, 420, 210);
  }

  const cloudWidth = widthPx * 0.1 + GAME.WIDTH;
  const clouds = scene.add.graphics().setScrollFactor(0.1).setDepth(DEPTH.clouds);
  clouds.fillStyle(theme.cloud, 0.75);
  let seed = 3;
  for (let x = 0; x < cloudWidth + 300; x += 260) {
    const y = 70 + ((seed = (seed * 7 + 5) % 11) / 11) * 110;
    clouds.fillEllipse(x, y, 150, 34);
    clouds.fillEllipse(x + 50, y - 12, 100, 30);
  }
}

function createDigitalBackdrop(scene: Phaser.Scene, theme: Theme, widthPx: number): void {
  const rand = seededRandom(1337);

  // Subtle perspective grid pinned behind the towers.
  const grid = scene.add.graphics().setScrollFactor(0.06).setDepth(DEPTH.hills - 2);
  grid.lineStyle(1, theme.accent, 0.12);
  const gridW = widthPx * 0.1 + GAME.WIDTH + 160;
  for (let x = 0; x < gridW; x += 48) {
    grid.lineBetween(x, 0, x, GAME.HEIGHT);
  }
  for (let y = 0; y < GAME.HEIGHT; y += 48) {
    grid.lineBetween(0, y, gridW, y);
  }

  // Glowing digital core orb.
  const orb = scene.add.graphics().setScrollFactor(0).setDepth(DEPTH.hills - 1);
  orb.fillStyle(theme.accent, 0.08);
  orb.fillCircle(GAME.WIDTH - 150, 118, 96);
  orb.fillStyle(theme.accent, 0.18);
  orb.fillCircle(GAME.WIDTH - 150, 118, 56);
  orb.lineStyle(2, theme.accent, 0.45);
  orb.strokeCircle(GAME.WIDTH - 150, 118, 66);

  // Far server-monolith skyline.
  const farW = widthPx * 0.25 + GAME.WIDTH;
  const far = scene.add.graphics().setScrollFactor(0.25).setDepth(DEPTH.hills);
  for (let x = -20; x < farW + 160; x += 72) {
    const h = 110 + Math.floor(rand() * 170);
    const w = 44 + Math.floor(rand() * 24);
    const top = GAME.HEIGHT - h;
    far.fillStyle(theme.hillFar, 0.95);
    far.fillRect(x, top, w, h);
    far.fillStyle(theme.accent, 0.25);
    far.fillRect(x, top, w, 2);
    for (let wy = top + 14; wy < GAME.HEIGHT - 24; wy += 16) {
      if (rand() > 0.45) {
        far.fillStyle(theme.accent, 0.28);
        far.fillRect(x + 8, wy, w - 16, 4);
      }
    }
  }

  // Near circuit silhouettes.
  const nearW = widthPx * 0.45 + GAME.WIDTH;
  const near = scene.add.graphics().setScrollFactor(0.45).setDepth(DEPTH.hills + 1);
  for (let x = 20; x < nearW + 200; x += 120) {
    const h = 68 + Math.floor(rand() * 110);
    const w = 64 + Math.floor(rand() * 44);
    const top = GAME.HEIGHT - h;
    near.fillStyle(theme.hillNear, 0.92);
    near.fillRect(x, top, w, h);
    near.lineStyle(1, theme.accent, 0.35);
    near.strokeRect(x + 0.5, top + 0.5, w - 1, h);
  }

  // Floating data packets / pixel clouds.
  const packetsW = widthPx * 0.14 + GAME.WIDTH;
  const packets = scene.add.graphics().setScrollFactor(0.14).setDepth(DEPTH.clouds);
  for (let i = 0; i < 48; i++) {
    const px = rand() * packetsW;
    const py = 36 + rand() * 220;
    const pw = 6 + Math.floor(rand() * 28);
    packets.fillStyle(theme.cloud, 0.16 + rand() * 0.22);
    packets.fillRect(px, py, pw, 3);
  }
}

/** A lattice tower with a long jib. Uses the graphics object's current fill. */
function drawCrane(g: Phaser.GameObjects.Graphics, x: number, baseY: number, height: number): void {
  const top = baseY - height;
  g.fillRect(x, top, 6, height);
  g.fillRect(x + 20, top, 6, height);
  for (let y = top; y < baseY - 10; y += 22) {
    g.fillRect(x, y, 26, 3);
  }
  g.fillRect(x - 46, top - 8, 190, 8);
  g.fillRect(x + 8, top - 34, 8, 30);
  g.fillTriangle(x + 12, top - 34, x + 140, top - 6, x + 12, top - 30);
  g.fillRect(x + 118, top, 3, 46);
  g.fillRect(x + 110, top + 44, 18, 14);
  g.fillRect(x - 46, top - 4, 26, 22);
}

function createIndustrialBackdrop(scene: Phaser.Scene, theme: Theme, widthPx: number): void {
  const rand = seededRandom(909);

  // Heat rising from the floor.
  const haze = scene.add.graphics().setScrollFactor(0).setDepth(DEPTH.hills - 3);
  for (let i = 0; i < 9; i++) {
    haze.fillStyle(theme.accent, 0.022);
    haze.fillRect(0, GAME.HEIGHT - 40 - i * 38, GAME.WIDTH, 40 + i * 38);
  }

  // Cogs turning slowly behind everything.
  const cogW = widthPx * 0.12 + GAME.WIDTH;
  for (let x = 90, i = 0; x < cogW + 200; x += 250, i++) {
    const cog = scene.add
      .image(x, 130 + (i % 3) * 78, TEX.cog)
      .setTint(theme.hillFar)
      .setAlpha(0.75)
      .setScale(1.25 + (i % 2) * 0.55)
      .setScrollFactor(0.12)
      .setDepth(DEPTH.hills - 2);
    scene.tweens.add({
      targets: cog,
      angle: i % 2 === 0 ? 360 : -360,
      duration: 26000 + (i % 3) * 9000,
      repeat: -1,
    });
  }

  // Chimney line with lit windows.
  const farW = widthPx * 0.25 + GAME.WIDTH;
  const far = scene.add.graphics().setScrollFactor(0.25).setDepth(DEPTH.hills);
  for (let x = -20; x < farW + 160; x += 104) {
    const h = 150 + Math.floor(rand() * 150);
    const w = 30 + Math.floor(rand() * 22);
    far.fillStyle(theme.hillFar, 1);
    far.fillRect(x, GAME.HEIGHT - h, w, h);
    far.fillRect(x - 5, GAME.HEIGHT - h, w + 10, 9);
    far.fillRect(x - 18, GAME.HEIGHT - 92, w + 62, 92);
    far.fillStyle(theme.accent, 0.5);
    for (let wx = x - 8; wx < x + w + 34; wx += 16) {
      if (rand() > 0.5) far.fillRect(wx, GAME.HEIGHT - 72, 7, 5);
    }
    far.fillStyle(theme.accent, 0.35);
    far.fillRect(x, GAME.HEIGHT - h + 9, w, 2);
  }

  // Near pipes and cranes.
  const nearW = widthPx * 0.45 + GAME.WIDTH;
  const near = scene.add.graphics().setScrollFactor(0.45).setDepth(DEPTH.hills + 1);
  near.fillStyle(theme.hillNear, 1);
  near.fillRect(0, GAME.HEIGHT - 62, nearW + 200, 14);
  near.fillRect(0, GAME.HEIGHT - 38, nearW + 200, 20);
  for (let x = 60; x < nearW + 200; x += 150) {
    near.fillRect(x, GAME.HEIGHT - 110 - Math.floor(rand() * 60), 18, 170);
    near.fillRect(x - 5, GAME.HEIGHT - 70, 28, 30);
  }
  for (let x = 260; x < nearW; x += 640) drawCrane(near, x, GAME.HEIGHT - 40, 230);

  // Sparks drifting up through the scene.
  scene.add
    .particles(0, 0, TEX.spark, {
      x: { min: 0, max: GAME.WIDTH },
      y: GAME.HEIGHT + 6,
      speedY: { min: -70, max: -26 },
      speedX: { min: -14, max: 14 },
      lifespan: 7000,
      frequency: 190,
      scale: { min: 0.35, max: 0.9 },
      alpha: { start: 0.75, end: 0 },
      tint: [theme.accent, theme.cloud],
    })
    .setScrollFactor(0)
    .setDepth(DEPTH.clouds);
}
