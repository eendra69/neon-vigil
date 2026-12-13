// Usage: node scripts/flow.mjs <outDir> <w> <h> [mobile]
import { chromium, devices } from '@playwright/test';
const [out, w, h, mobile] = process.argv.slice(2);
const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--ignore-gpu-blocklist'] });
const ctx = mobile ? await b.newContext({ ...devices['iPhone 13'], deviceScaleFactor: 1 }) : await b.newContext({ viewport: { width: +w, height: +h } });
const p = await ctx.newPage();
const errs = [];
p.on('pageerror', (e) => errs.push('pageerror: ' + e.message));
p.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errs.push(m.type() + ': ' + m.text()); });
await p.goto('http://127.0.0.1:5188/');
await p.waitForFunction(() => window.__THREE_GAME_DIAGNOSTICS__?.screen === 'title', null, { timeout: 20000 });
await p.waitForTimeout(800);
await p.screenshot({ path: `${out}/01-title.png` });
await p.click('#title-play');
await p.waitForTimeout(3500);
await p.screenshot({ path: `${out}/02-start.png` });
console.log('diag', JSON.stringify((await p.evaluate(() => window.__THREE_GAME_DIAGNOSTICS__)).game));
// tap first hand card via real input
const pos = await p.evaluate(() => window.__THREE_GAME_TEST_HOOKS__.screenPos('hand', 0));
if (pos) { if (mobile) await p.touchscreen.tap(pos.x, pos.y); else await p.mouse.click(pos.x, pos.y); }
await p.waitForTimeout(700);
await p.evaluate(() => window.__THREE_GAME_TEST_HOOKS__.act('playAll'));
await p.waitForTimeout(900);
await p.screenshot({ path: `${out}/03-played.png` });
console.log('diag', JSON.stringify((await p.evaluate(() => window.__THREE_GAME_DIAGNOSTICS__)).game));
await p.evaluate(() => window.__THREE_GAME_TEST_HOOKS__.setState('midgame'));
await p.waitForTimeout(1200);
await p.screenshot({ path: `${out}/04-midgame.png` });
await p.evaluate(() => window.__THREE_GAME_TEST_HOOKS__.act('playAll'));
await p.waitForTimeout(800);
await p.screenshot({ path: `${out}/05-mid-played.png` });
console.log('diag', JSON.stringify(await p.evaluate(() => window.__THREE_GAME_DIAGNOSTICS__)));
console.log('errors', errs.slice(0, 20));
await b.close();
