import { chromium } from '@playwright/test';
const [out] = process.argv.slice(2);
const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
const errs = []; p.on('pageerror', (e) => errs.push(e.message));
await p.goto('http://127.0.0.1:5188/');
await p.waitForFunction(() => window.__THREE_GAME_DIAGNOSTICS__?.screen === 'title', null, { timeout: 20000 });
console.log('gl', await p.evaluate(() => { const c = document.createElement('canvas').getContext('webgl2'); const e = c.getExtension('WEBGL_debug_renderer_info'); return e ? c.getParameter(e.UNMASKED_RENDERER_WEBGL) : 'n/a'; }));
await p.screenshot({ path: `${out}/title.png` });
await p.click('#title-play'); await p.waitForTimeout(2500);
await p.evaluate(() => window.__THREE_GAME_TEST_HOOKS__.act('playAll')); await p.waitForTimeout(600);
await p.screenshot({ path: `${out}/played.png` });
await p.click('#btn-end');
for (let i = 0; i < 10; i++) { await p.waitForTimeout(150); await p.screenshot({ path: `${out}/reveal-${i}.png` }); }
// fight sequence
await p.waitForTimeout(1500);
await p.evaluate(() => window.__THREE_GAME_TEST_HOOKS__.setState('fightable')); await p.waitForTimeout(800);
const d = await p.evaluate(() => window.__THREE_GAME_DIAGNOSTICS__.game); console.log(JSON.stringify(d));
const idx = d.city.findIndex((c) => c && +c.split(':')[1] <= d.atk);
if (idx >= 0) {
  const pos = await p.evaluate((i) => window.__THREE_GAME_TEST_HOOKS__.screenPos('city', i), idx);
  await p.mouse.click(pos.x, pos.y);
  for (let i = 0; i < 6; i++) { await p.waitForTimeout(90); await p.screenshot({ path: `${out}/fight-${i}.png` }); }
}
console.log('fps', await p.evaluate(() => window.__THREE_GAME_DIAGNOSTICS__.fps), 'errors', errs);
await b.close();
