// node scripts/premium-shots.mjs outDir tag — title + mid-game + prompt on desktop and phone, for visual review.
import { chromium } from 'playwright';
const [out = '/tmp/claude-0/s/457941170575/scratchpad', tag = 'before'] = process.argv.slice(2);
const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--ignore-gpu-blocklist'] });
for (const [w, h, dev] of [[1440, 900, 'd'], [412, 780, 'm']]) {
  const p = await b.newPage({ viewport: { width: w, height: h }, isMobile: dev === 'm', hasTouch: dev === 'm', deviceScaleFactor: 1 });
  const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto('http://127.0.0.1:5188/');
  await p.waitForFunction(() => window.__THREE_GAME_DIAGNOSTICS__?.screen === 'title', null, { timeout: 30000 });
  await p.waitForTimeout(1500);
  await p.screenshot({ path: `${out}/${tag}-${dev}-title.png` });
  await p.evaluate(() => window.__THREE_GAME_TEST_HOOKS__.seed(7));
  await p.evaluate(() => window.__THREE_GAME_TEST_HOOKS__.setState('fightable'));
  await p.waitForTimeout(2500);
  await p.screenshot({ path: `${out}/${tag}-${dev}-play.png` });
  console.log(dev, 'errors', errs.length, errs[0] ?? '');
  await p.close();
}
await b.close();
