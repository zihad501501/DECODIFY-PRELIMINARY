import { expect, test, type Page } from '@playwright/test';

/**
 * End-to-end smoke tests.
 *
 * They prove the built game boots, reaches a level, survives input, completes
 * a level, unlocks the next one, and starts it — all without a runtime error.
 *
 *   npx playwright install chromium
 *   npm run test:e2e
 */

function collectErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(`pageerror: ${error.message}`));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(`console: ${message.text()}`);
  });
  return errors;
}

async function activeScenes(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const game = (window as { __DECODIFY__?: any }).__DECODIFY__;
    return (game?.scene.getScenes(true) ?? []).map((scene: any) => scene.scene.key as string);
  });
}

async function waitForScene(page: Page, key: string): Promise<void> {
  await expect.poll(() => activeScenes(page), { timeout: 15_000 }).toContain(key);
  // Let the shutter transition finish so the next key press is not swallowed.
  await page.waitForTimeout(500);
}

async function bootToTitle(page: Page): Promise<void> {
  await page.goto('/');
  await waitForScene(page, 'Title');
}

/** Title → intro (skipped with ESC) → crew → level select, as a new player would. */
async function bootToSelect(page: Page): Promise<void> {
  await bootToTitle(page);
  await page.keyboard.press('Enter');
  await waitForScene(page, 'Story');
  await page.keyboard.press('Escape');
  await waitForScene(page, 'Crew');
  await page.keyboard.press('Enter');
  await waitForScene(page, 'LevelSelect');
}

async function bootToLevel(page: Page): Promise<void> {
  await bootToSelect(page);
  await page.keyboard.press('Enter');
  await waitForScene(page, 'Loading');
  await page.keyboard.press('Enter');
  await waitForScene(page, 'Game');
  expect(await activeScenes(page)).toContain('Hud');
}

test('boots, starts 1-1, and survives movement input', async ({ page }) => {
  const errors = collectErrors(page);
  await bootToLevel(page);

  await page.keyboard.down('ArrowRight');
  await page.waitForTimeout(350);
  await page.keyboard.press('Space');
  await page.waitForTimeout(350);
  await page.keyboard.up('ArrowRight');

  expect(errors, errors.join('\n')).toEqual([]);
});

test('completing 1-1 unlocks 1-2 and Enter starts the next level', async ({ page }) => {
  const errors = collectErrors(page);
  await bootToLevel(page);

  // Move the player onto the goal instead of playing the whole level. This
  // tests the completion -> save -> next-level path without a long input
  // sequence that would be brittle.
  await page.evaluate(() => {
    const game = (window as { __DECODIFY__?: any }).__DECODIFY__;
    const scene = game.scene.getScene('Game');
    scene.player.body.reset(scene.level.goal.x, scene.level.goal.y - 30);
  });

  await page.waitForFunction(
    () => (window as { __DECODIFY__?: any }).__DECODIFY__.scene.isActive('Result'),
    null,
    { timeout: 8000 },
  );
  await page.waitForTimeout(500);

  const result = await page.evaluate(() => {
    const game = (window as { __DECODIFY__?: any }).__DECODIFY__;
    const scene = game.scene.getScene('Result');
    const save = JSON.parse(localStorage.getItem('decodify.save.v1') ?? 'null');
    return {
      outcome: scene?.result?.outcome ?? null,
      unlocked: save?.unlocked ?? [],
      best: save?.best ?? {},
    };
  });

  expect(result.outcome).toBe('complete');
  expect(result.unlocked).toContain('1-2');
  expect(result.best['1-1']).toBeTruthy();

  await page.keyboard.press('Enter');
  await waitForScene(page, 'Loading');
  await page.keyboard.press('Enter');
  await page.waitForFunction(
    () => {
      const game = (window as { __DECODIFY__?: any }).__DECODIFY__;
      const scene = game.scene.getScene('Game');
      return game.scene.isActive('Game') && scene?.levelDef?.id === '1-2';
    },
    null,
    { timeout: 8000 },
  );

  expect(await activeScenes(page)).toContain('Hud');
  expect(errors, errors.join('\n')).toEqual([]);
});

test('judge shortcut U unlocks all levels and G generates playable offline AI sector', async ({
  page,
}) => {
  const errors = collectErrors(page);
  await bootToSelect(page);

  await page.keyboard.press('KeyU');
  await page.waitForTimeout(900);

  const unlocked = await page.evaluate(() => {
    const save = JSON.parse(localStorage.getItem('decodify.save.v1') ?? 'null');
    return save?.unlocked ?? [];
  });
  expect(unlocked).toEqual(expect.arrayContaining([
      '1-1',
      '1-2',
      '1-3',
      '2-1',
      '2-2',
      '3-1',
      '3-2',
      '3-3',
    ]));

  await page.keyboard.press('KeyG');
  await waitForScene(page, 'Loading');
  await page.keyboard.press('Enter');
  await page.waitForFunction(
    () => {
      const game = (window as { __DECODIFY__?: any }).__DECODIFY__;
      const scene = game.scene.getScene('Game');
      return game.scene.isActive('Game') && scene?.levelDef?.id === 'ai-sector';
    },
    null,
    { timeout: 8000 },
  );

  expect(await activeScenes(page)).toContain('Hud');
  expect(errors, errors.join('\n')).toEqual([]);
});

test('fold, pause, restart, hero and difficulty choices all work', async ({ page }) => {
  const errors = collectErrors(page);
  await bootToTitle(page);
  await page.keyboard.press('Enter');
  await waitForScene(page, 'Story');
  await page.keyboard.press('Escape');
  await waitForScene(page, 'Crew');

  // Second hero, hard difficulty.
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await waitForScene(page, 'LevelSelect');
  await page.keyboard.press('Enter');
  await waitForScene(page, 'Loading');
  await page.keyboard.press('Enter');
  await waitForScene(page, 'Game');

  const state = () =>
    page.evaluate(() => {
      const scene = (window as { __DECODIFY__?: any }).__DECODIFY__.scene.getScene('Game');
      const { player } = scene;
      return { hero: player.hero.id, folded: player.folded, height: player.body.height };
    });
  expect(await state()).toEqual({ hero: 'juno', folded: false, height: 24 });

  await page.keyboard.press('KeyC');
  await expect.poll(state).toEqual({ hero: 'juno', folded: true, height: 18 });
  await page.keyboard.press('KeyC');
  await expect.poll(state).toEqual({ hero: 'juno', folded: false, height: 24 });

  await page.keyboard.press('Escape');
  await expect.poll(() => activeScenes(page)).toContain('Pause');
  await page.keyboard.press('Escape');
  await expect.poll(() => activeScenes(page)).not.toContain('Pause');
  await page.keyboard.press('KeyR');
  await page.waitForTimeout(500);
  expect((await state()).hero).toBe('juno');

  expect(errors, errors.join('\n')).toEqual([]);
});

test('running out of lives reaches the result screen and retry works', async ({ page }) => {
  const errors = collectErrors(page);
  await bootToLevel(page);
  for (let life = 0; life < 3; life++) {
    await page.waitForFunction(() => {
      const scene = (window as { __DECODIFY__?: any }).__DECODIFY__.scene.getScene('Game');
      return scene.player?.body && !scene.player.dead;
    });
    await page.evaluate(() => {
      const scene = (window as { __DECODIFY__?: any }).__DECODIFY__.scene.getScene('Game');
      scene.player.body.reset(scene.player.x, scene.level.heightPx + 200);
    });
    await page.waitForTimeout(1300);
  }
  await waitForScene(page, 'Result');
  await page.keyboard.press('Enter');
  await waitForScene(page, 'Game');
  expect(errors, errors.join('\n')).toEqual([]);
});

test('sound stops and the game pauses while the window is minimised', async ({ page }) => {
  // Keep a handle on the game's audio context so its state can be read.
  await page.addInitScript(() => {
    const Original = window.AudioContext;
    window.AudioContext = class extends Original {
      constructor() {
        super();
        (window as any).__AUDIO__ = this;
      }
    };
  });
  const errors = collectErrors(page);
  await bootToLevel(page);
  const audio = () => page.evaluate(() => (window as any).__AUDIO__?.state as string);
  const setHidden = (hidden: boolean) =>
    page.evaluate((value) => {
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => value });
      Object.defineProperty(document, 'visibilityState', {
        configurable: true,
        get: () => (value ? 'hidden' : 'visible'),
      });
      document.dispatchEvent(new Event('visibilitychange'));
    }, hidden);
  await expect.poll(audio).toBe('running');

  await setHidden(true);
  await expect.poll(audio).toBe('suspended');
  // Still silent a moment later: the music timer must not wake it again.
  await page.waitForTimeout(1500);
  expect(await audio()).toBe('suspended');

  await setHidden(false);
  await expect.poll(audio).toBe('running');
  expect(await activeScenes(page)).toContain('Pause');
  await page.keyboard.press('Escape');
  await expect.poll(() => activeScenes(page)).toContain('Game');

  // Some apps only report a lost focus.
  await page.evaluate(() => window.dispatchEvent(new Event('blur')));
  await expect.poll(audio).toBe('suspended');
  await expect.poll(() => activeScenes(page)).toContain('Pause');
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  await expect.poll(audio).toBe('running');

  expect(errors, errors.join('\n')).toEqual([]);
});
