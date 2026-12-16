// node scripts/versus-probe.mjs — starts VS 2 AI and logs the game state every 2 s while the human's turns are auto-played.
import { chromium } from '@playwright/test';
const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--ignore-gpu-blocklist'] });
const p = await (await b.newContext({ viewport: { width: 1280, height: 800 } })).newPage();
const errs = []; p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
await p.goto('http://127.0.0.1:5188/');
await p.waitForFunction(() => window.__THREE_GAME_DIAGNOSTICS__?.screen === 'title', null, { timeout: 20000 });
await p.selectOption('#opt-mode', '2');
await p.click('#title-play'); await p.waitForTimeout(3000);
await p.evaluate(() => window.__THREE_GAME_TEST_HOOKS__.fast(true));
const t0 = Date.now();
for (let i = 0; i < 40; i += 1) {
  const d = await p.evaluate(() => { const d = window.__THREE_GAME_DIAGNOSTICS__; return { screen: d.screen, ...d.game }; });
  console.log(((Date.now() - t0) / 1000).toFixed(0) + 's', JSON.stringify({ s: d.screen, ph: d.phase, t: d.turn, cur: d.cur, pend: d.pending, pf: d.pendingFor, hand: d.hand, prompt: await p.isVisible('#modal-prompt'), modal: await p.evaluate(() => [...document.querySelectorAll('.modal')].filter((m) => !m.hidden).map((m) => m.id)) }));
  if (d.screen === 'end') break;
  for (let k = 0; k < 10; k += 1) {
    const dd = await p.evaluate(() => window.__THREE_GAME_DIAGNOSTICS__.game);
    if (dd.cur === 0 || dd.pendingFor === 0) await p.evaluate(() => window.__THREE_GAME_TEST_HOOKS__.botLive());
    await p.waitForTimeout(200);
  }
}
console.log('errors', errs);
await b.close();
