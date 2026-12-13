import { expect, test, type Page } from '@playwright/test';
import { PNG } from 'pngjs';

type Diag = { screen?: string; game?: { turn: number; atk: number; rec: number; hand: number; phase: string } | null };
const diag = (page: Page) => page.evaluate(() => window.__THREE_GAME_DIAGNOSTICS__ as unknown as Diag);

async function canvasVariance(page: Page): Promise<{ variance: number; buckets: number }> {
  const png = PNG.sync.read(await page.locator('#game-canvas').screenshot());
  let min = 255, max = 0;
  const buckets = new Set<string>();
  const stride = Math.max(1, Math.floor((png.width * png.height) / 4096));
  for (let px = 0; px < png.width * png.height; px += stride) {
    const o = px * 4;
    const [r, g, b] = [png.data[o], png.data[o + 1], png.data[o + 2]];
    min = Math.min(min, r, g, b); max = Math.max(max, r, g, b);
    buckets.add(`${r >> 4},${g >> 4},${b >> 4}`);
  }
  return { variance: max - min, buckets: buckets.size };
}

test('title → play → real input turn loop → end turn', async ({ page }, testInfo) => {
  const errors: string[] = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(e.message));
  const mobile = testInfo.project.name.includes('mobile');

  await page.goto('/');
  await page.waitForFunction(() => window.__THREE_GAME_DIAGNOSTICS__?.screen === 'title', null, { timeout: 20_000 });
  const title = await canvasVariance(page);
  expect(title.variance).toBeGreaterThan(40);

  await page.locator('#title-play').click();
  await expect(page.locator('#hud-bottom')).toBeVisible();
  await page.waitForTimeout(2500);
  // The opening villain card may ask for a choice (e.g. a Scheme Twist discard). Answer it with real clicks.
  for (let i = 0; i < 4 && await page.locator('#modal-prompt').isVisible(); i += 1) {
    const btn = page.locator('#prompt-cards button, #prompt-choices button').first();
    await btn.click();
    await page.waitForTimeout(600);
  }
  const before = (await diag(page)).game!;
  expect(before.turn).toBe(1);
  expect(before.hand).toBeGreaterThanOrEqual(5);

  // Tap the first hand card with real pointer/touch input.
  const pos = await page.evaluate(() => window.__THREE_GAME_TEST_HOOKS__!.screenPos!('hand', 0));
  expect(pos).not.toBeNull();
  if (mobile) await page.touchscreen.tap(pos!.x, pos!.y);
  else await page.mouse.click(pos!.x, pos!.y);
  await expect.poll(async () => (await diag(page)).game!.hand).toBe(before.hand - 1);
  const after = (await diag(page)).game!;
  expect(after.atk + after.rec).toBeGreaterThan(0);

  const board = await canvasVariance(page);
  expect(board.buckets).toBeGreaterThan(20);

  await page.locator('#btn-end').click();
  await expect.poll(async () => (await diag(page)).game!.turn).toBe(2);
  await page.waitForTimeout(1800);
  expect((await diag(page)).game!.hand).toBeGreaterThanOrEqual(5);

  // Pause menu opens and resumes.
  await page.locator('#btn-menu').click();
  await expect(page.locator('#modal-pause')).toBeVisible();
  await page.locator('#pause-resume').click();
  await expect(page.locator('#modal-pause')).toBeHidden();

  await testInfo.attach(`${testInfo.project.name}-turn2`, { body: await page.screenshot(), contentType: 'image/png' });
  expect(errors).toEqual([]);
});

test('bot plays a full run to an end screen and retry restarts', async ({ page }) => {
  test.setTimeout(90_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/');
  await page.waitForFunction(() => window.__THREE_GAME_DIAGNOSTICS__?.screen === 'title', null, { timeout: 20_000 });
  await page.locator('#title-play').click();
  await page.waitForTimeout(500);
  const phase = await page.evaluate(() => {
    const h = window.__THREE_GAME_TEST_HOOKS__!;
    let p: unknown = 'main';
    for (let i = 0; i < 3000 && p === 'main'; i += 1) p = h.bot!(1);
    return p;
  });
  expect(['won', 'lost']).toContain(phase);
  await expect(page.locator('#screen-end')).toBeVisible({ timeout: 10_000 });
  await page.locator('#end-again').click();
  await expect(page.locator('#screen-end')).toBeHidden();
  await expect.poll(async () => (await diag(page)).game?.turn).toBe(1);
  expect(errors).toEqual([]);
});
