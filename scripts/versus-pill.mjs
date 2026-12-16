// node scripts/versus-pill.mjs out.png — mobile VS 2 AI: waits for a rival turn and screenshots the rival-turn pill.
import { chromium, devices } from '@playwright/test';
const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--ignore-gpu-blocklist'] });
const p = await (await b.newContext({ ...devices['iPhone 13'] })).newPage();
await p.goto('http://127.0.0.1:5188/');
await p.waitForFunction(() => window.__THREE_GAME_DIAGNOSTICS__?.screen === 'title', null, { timeout: 20000 });
await p.selectOption('#opt-mode', '2'); await p.click('#title-play');
for (let i = 0; i < 200; i += 1) {
  const d = await p.evaluate(() => window.__THREE_GAME_DIAGNOSTICS__.game);
  if (d.cur !== 0 && d.turn >= 2) break;
  if (d.cur === 0) await p.evaluate(() => window.__THREE_GAME_TEST_HOOKS__.botLive());
  await p.waitForTimeout(150);
}
await p.waitForTimeout(2500);
console.log(await p.evaluate(() => JSON.stringify(document.querySelector('#rival-turn').getBoundingClientRect())));
await p.screenshot({ path: process.argv[2] });
await b.close();
