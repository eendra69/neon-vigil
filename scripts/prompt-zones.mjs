// node scripts/prompt-zones.mjs outDir [mobile] — opens a "KO a card" prompt that mixes hand and discard cards.
import { chromium, devices } from '@playwright/test';
const [out, kind] = process.argv.slice(2);
const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--ignore-gpu-blocklist'] });
const p = await (await b.newContext(kind === 'mobile' ? { ...devices['iPhone 13'] } : { viewport: { width: 1440, height: 900 } })).newPage();
const errs = []; p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
const H = (fn, a) => p.evaluate(fn, a);
await p.goto('http://127.0.0.1:5188/');
await p.waitForFunction(() => window.__THREE_GAME_DIAGNOSTICS__?.screen === 'title', null, { timeout: 20000 });
await p.click('#title-play'); await p.waitForTimeout(2500);
// play bot turns until the discard pile has cards and no prompt is open
for (let i = 0; i < 120; i += 1) {
  const d = await H(() => window.__THREE_GAME_DIAGNOSTICS__.game);
  if (!(await p.isVisible('#modal-prompt')) && d && d.discard > 0 && i > 5) break;
  await H(() => window.__THREE_GAME_TEST_HOOKS__.bot(1));
}
await H(() => window.__THREE_GAME_TEST_HOOKS__.addToHand(['tl_wheel']));
await p.waitForTimeout(1500);
const hand = await H(() => window.__THREE_GAME_TEST_HOOKS__.handInfo());
await H((i) => window.__THREE_GAME_TEST_HOOKS__.act('play', i), hand.findIndex((c) => c.name === 'Wheel of Rebirth'));
await p.waitForSelector('#modal-prompt:not([hidden])', { timeout: 15000 });
await p.waitForTimeout(800);
console.log('title', await p.textContent('#prompt-title'));
console.log('zones', await p.$$eval('#prompt-cards .zone', (z) => z.map((x) => x.textContent)));
await p.screenshot({ path: `${out}/prompt.png` });
console.log('errors', errs);
await b.close();
