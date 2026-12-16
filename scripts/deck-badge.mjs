// node scripts/deck-badge.mjs outDir — screenshots the Villain/Hero deck count stickers (desktop full + crop, mobile).
import { chromium, devices } from '@playwright/test';
const out = process.argv[2];
const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--ignore-gpu-blocklist'] });
for (const kind of ['desktop', 'mobile']) {
  const p = await (await b.newContext(kind === 'mobile' ? { ...devices['iPhone 13'] } : { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 })).newPage();
  await p.goto('http://127.0.0.1:5188/');
  await p.waitForFunction(() => window.__THREE_GAME_DIAGNOSTICS__?.screen === 'title', null, { timeout: 20000 });
  await p.evaluate(() => window.__THREE_GAME_TEST_HOOKS__.setState('midgame'));
  await p.waitForTimeout(3000);
  await p.evaluate(() => window.__THREE_GAME_TEST_HOOKS__.setPausedForScreenshot(true));
  await p.screenshot({ path: `${out}/deck-${kind}.png` });
  if (kind === 'desktop') await p.screenshot({ path: `${out}/deck-crop.png`, clip: { x: 1000, y: 120, width: 440, height: 420 } });
  await p.context().close();
}
await b.close();
