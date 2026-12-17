// node scripts/recover-confirm.mjs outDir — finds a turn with a Wound in hand, clicks Recover, screenshots the confirm,
// checks Cancel keeps the Wound, and that Recover (via the R key + OK) KOs it.
import { chromium, devices } from '@playwright/test';
const out = process.argv[2];
const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--ignore-gpu-blocklist'] });
for (const kind of ['desktop', 'mobile']) {
  const p = await (await b.newContext(kind === 'mobile' ? { ...devices['iPhone 13'] } : { viewport: { width: 1280, height: 800 } })).newPage();
  await p.goto('http://127.0.0.1:5188/');
  await p.waitForFunction(() => window.__THREE_GAME_DIAGNOSTICS__?.screen === 'title', null, { timeout: 20000 });
  let found = false;
  for (let seed = 1; seed < 60 && !found; seed += 1) {
    await p.evaluate((s) => { const h = window.__THREE_GAME_TEST_HOOKS__; h.seed(s); h.setState('midgame'); }, seed);
    await p.waitForTimeout(400);
    found = await p.isVisible('#btn-recover');
  }
  if (!found) { console.log(kind, 'no wound turn found'); continue; }
  await p.waitForTimeout(1500);
  const hand0 = await p.evaluate(() => window.__THREE_GAME_DIAGNOSTICS__.game.hand);
  await p.click('#btn-recover'); await p.waitForTimeout(400);
  console.log(kind, 'confirm visible:', await p.isVisible('#modal-confirm'), '|', (await p.textContent('#confirm-text')));
  await p.screenshot({ path: `${out}/confirm-${kind}.png` });
  await p.click('#confirm-cancel'); await p.waitForTimeout(300);
  console.log(kind, 'after cancel: modal', await p.isVisible('#modal-confirm'), 'hand', await p.evaluate(() => window.__THREE_GAME_DIAGNOSTICS__.game.hand), 'was', hand0, 'recover btn', await p.isVisible('#btn-recover'));
  if (kind === 'mobile') { await p.screenshot({ path: `${out}/recover-bar-mobile.png` }); console.log('rects', await p.evaluate(() => ['btn-recover', 'btn-playall', 'btn-end'].map((id) => { const r = document.getElementById(id).getBoundingClientRect(); return id + ' ' + Math.round(r.left) + '-' + Math.round(r.right) + ' y' + Math.round(r.top); }).join(' | '))); }
  await p.keyboard.press('KeyR'); await p.waitForTimeout(300);
  console.log(kind, 'R opens confirm:', await p.isVisible('#modal-confirm'));
  await p.click('#confirm-ok'); await p.waitForTimeout(800);
  console.log(kind, 'after OK: hand', await p.evaluate(() => window.__THREE_GAME_DIAGNOSTICS__.game.hand), 'recover btn', await p.isVisible('#btn-recover'));
  await p.context().close();
}
await b.close();
