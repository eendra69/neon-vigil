// node scripts/versus-end.mjs outDir — bots a full Versus game (table + 'complete' test state) and screenshots the end podium, desktop and mobile.
import { chromium, devices } from '@playwright/test';
const out = process.argv[2];
const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--ignore-gpu-blocklist'] });
for (const [kind, rivals, seed] of [['desktop', 2, 7], ['mobile', 2, 7], ['desktop', 1, 3], ['mobile', 1, 11]]) {
  const p = await (await b.newContext(kind === 'mobile' ? { ...devices['iPhone 13'] } : { viewport: { width: 1440, height: 900 } })).newPage();
  const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto('http://127.0.0.1:5188/');
  await p.waitForFunction(() => window.__THREE_GAME_DIAGNOSTICS__?.screen === 'title', null, { timeout: 20000 });
  const r = await p.evaluate(([rv, sd]) => { const h = window.__THREE_GAME_TEST_HOOKS__; h.seed(sd); h.table(rv); return h.setState('complete'); }, [rivals, seed]);
  await p.waitForTimeout(3500);
  const end = await p.evaluate(() => ({ title: document.querySelector('#end-title')?.textContent, reason: document.querySelector('#end-reason')?.textContent, stats: document.querySelector('#end-stats')?.textContent?.replace(/\s+/g, ' ').trim() }));
  console.log(kind, rivals, JSON.stringify(r), JSON.stringify(end), await p.evaluate(() => window.__THREE_GAME_TEST_HOOKS__.players()), errs);
  await p.screenshot({ path: `${out}/end-${kind}-${rivals}.png` });
  await p.context().close();
}
await b.close();
