// node scripts/piles.mjs outDir [mobile] — bot plays some turns, then opens every pile tab from the KO button.
import { chromium, devices } from '@playwright/test';
const [out, kind] = process.argv.slice(2);
const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--ignore-gpu-blocklist'] });
const p = await (await b.newContext(kind === 'mobile' ? { ...devices['iPhone 13'] } : { viewport: { width: 1440, height: 900 } })).newPage();
const errs = []; p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
await p.goto('http://127.0.0.1:5188/');
await p.waitForFunction(() => window.__THREE_GAME_DIAGNOSTICS__?.screen === 'title', null, { timeout: 20000 });
await p.click('#title-play'); await p.waitForTimeout(2500);
// Step the bot until some villain holds a card (and no prompt is open), without ending the game.
for (let i = 0; i < 200; i += 1) {
  const st = await p.evaluate(() => window.__THREE_GAME_TEST_HOOKS__.heldInfo?.());
  const prompt = await p.isVisible('#modal-prompt');
  if (!prompt && st && st.held > 0 && i > 10) break;
  const phase = await p.evaluate(() => window.__THREE_GAME_TEST_HOOKS__.bot(1));
  if (phase && phase !== 'main') break;
}
await p.waitForTimeout(2000);
await p.screenshot({ path: `${out}/hud.png` });
await p.click('#btn-ko'); await p.waitForTimeout(800);
const tabs = await p.$$eval('.pile-tabs button', (bs) => bs.map((x) => x.textContent));
console.log('tabs', tabs);
console.log('summary', await p.textContent('.pile-summary'));
for (const [i, name] of ['ko', 'held', 'escaped'].entries()) {
  const label = tabs.find((t) => t.toLowerCase().startsWith(name === 'held' ? 'held' : name === 'escaped' ? 'escape' : 'ko'));
  await p.click(`.pile-tabs button:has-text("${label}")`); await p.waitForTimeout(600);
  console.log(name, await p.textContent('#list-title'), '|', await p.$$eval('.pile-heading', (h) => h.map((x) => x.textContent).join(' / ')));
  await p.screenshot({ path: `${out}/${i}-${name}.png` });
}
console.log('errors', errs);
await b.close();
