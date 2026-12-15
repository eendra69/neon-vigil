// Fires each Priority-1 effect via the fxDemo hook and captures frames on the game clock
// (3D effects) and on wall time (DOM comic effects). Usage: node scripts/fx-demo.mjs <outDir>
import { chromium } from '@playwright/test';
import fs from 'node:fs';
const [out = 'artifacts/fx-demo'] = process.argv.slice(2);
fs.mkdirSync(out, { recursive: true });
const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--ignore-gpu-blocklist'] });
const p = await (await b.newContext({ viewport: { width: 1280, height: 800 } })).newPage();
const errs = []; p.on('pageerror', (e) => errs.push(e.message));
await p.goto('http://127.0.0.1:5188/');
await p.waitForFunction(() => window.__THREE_GAME_DIAGNOSTICS__?.screen === 'title');
await p.click('#title-play'); await p.waitForTimeout(4000);
// Clear any opening prompt, then warm the particle shader once so first-use compile stalls don't eat the effect.
for (let i = 0; i < 10 && await p.evaluate(() => window.__THREE_GAME_DIAGNOSTICS__.game.pending); i += 1) { await p.evaluate(() => window.__THREE_GAME_TEST_HOOKS__.bot(1)); await p.waitForTimeout(400); }
await p.evaluate(() => window.__THREE_GAME_TEST_HOOKS__.fxDemo('dust')); await p.waitForTimeout(3000);
const gameTime = () => p.evaluate(() => window.__THREE_GAME_DIAGNOSTICS__.elapsed);
async function waitGame(sec) { const t0 = await gameTime(); while ((await gameTime()) - t0 < sec) await p.waitForTimeout(30); }
const calls = [];
for (const [name, dom] of [['freeze', 0], ['thaw', 0], ['burn', 0], ['dust', 0], ['shield', 0], ['power', 1], ['ko', 1]]) {
  await p.evaluate((n) => window.__THREE_GAME_TEST_HOOKS__.fxDemo(n), name);
  const times = dom ? [80, 250, 500] : [0.1, 0.3, 0.6];
  let prev = 0;
  for (const t of times) {
    if (dom) { await p.waitForTimeout(t - prev); } else { await waitGame(t - prev); }
    prev = t;
    if (!dom) await p.evaluate(() => window.__THREE_GAME_TEST_HOOKS__.setPausedForScreenshot(true));
    await p.screenshot({ path: `${out}/${name}-${dom ? t : Math.round(t * 1000)}.png` });
    if (!dom) await p.evaluate(() => window.__THREE_GAME_TEST_HOOKS__.setPausedForScreenshot(false));
  }
  calls.push((await p.evaluate(() => window.__THREE_GAME_DIAGNOSTICS__.renderer.calls)));
  await waitGame(1.6);
}
console.log(JSON.stringify({ calls, errs }));
await b.close();
