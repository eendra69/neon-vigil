// node scripts/evil-alert.mjs outDir — plays on (bot ends turns) until the Scheme is close to "Evil Wins",
// then screenshots the warning strip at level 1 and level 2, desktop and mobile.
import { chromium, devices } from '@playwright/test';
const out = process.argv[2];
const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--ignore-gpu-blocklist'] });
for (const kind of ['desktop', 'mobile']) {
  const p = await (await b.newContext(kind === 'mobile' ? { ...devices['iPhone 13'] } : { viewport: { width: 1440, height: 900 } })).newPage();
  const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto('http://127.0.0.1:5188/');
  await p.waitForFunction(() => window.__THREE_GAME_DIAGNOSTICS__?.screen === 'title', null, { timeout: 20000 });
  await p.evaluate(() => window.__THREE_GAME_TEST_HOOKS__.setState('active-play'));
  await p.waitForTimeout(2500);
  for (const level of [1, 2]) {
    const r = await p.evaluate((l) => window.__THREE_GAME_TEST_HOOKS__.toDanger(l), level);
    await p.waitForTimeout(900);
    console.log(kind, level, JSON.stringify(r), '| visible', await p.isVisible('#evil-alert'), '|', (await p.textContent('#evil-alert')).replace(/\s+/g, ' ').trim(), '| banner:', (await p.textContent('#banner').catch(() => '')).replace(/\s+/g, ' ').trim());
    await p.screenshot({ path: `${out}/evil-${kind}-${level}.png` });
    await p.waitForTimeout(2200);
  }
  await p.screenshot({ path: `${out}/evil-${kind}-after.png` });
  console.log(kind, 'errors', errs);
  await p.context().close();
}
await b.close();
