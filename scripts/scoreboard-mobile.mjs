// node scripts/scoreboard-mobile.mjs outDir — VS 2 AI on a portrait phone: check the scoreboard covers no board pile.
import { chromium } from 'playwright';
const out = process.argv[2] || '/tmp/claude-0/s/457941170575/scratchpad';
const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--ignore-gpu-blocklist'] });
for (const [w, h, rivals] of (process.argv[3] === 'land' ? [[891, 412, '2']] : process.argv[3] === 'desk' ? [[1440, 900, '2']] : [[412, 780, '1'], [412, 780, '2'], [360, 640, '2'], [390, 844, '2']])) {
  const p = await b.newPage({ viewport: { width: w, height: h }, isMobile: true, hasTouch: true, deviceScaleFactor: 1 });
  await p.goto('http://127.0.0.1:5188/');
  await p.waitForSelector('#title-play', { state: 'visible' });
  await p.selectOption('#opt-mode', rivals);
  await p.tap('#title-play'); await p.waitForTimeout(4500);
  await p.evaluate(() => window.__THREE_GAME_TEST_HOOKS__.toDanger?.(1)); await p.waitForTimeout(1500);
  if (await p.isVisible('#modal-prompt')) await p.evaluate(() => window.__THREE_GAME_TEST_HOOKS__.botLive());
  await p.tap('#btn-end', { force: true }).catch(() => {}); await p.waitForTimeout(2500);
  const r = await p.evaluate(() => {
    const R = (s) => { const e = document.querySelector(s); if (!e || e.offsetParent === null) return null; const b = e.getBoundingClientRect(); return [b.left, b.top, b.right, b.bottom].map(Math.round); };
    return { evil: R('#evil-alert'), pill: R('#rival-turn'), sb: R('#scoreboard'), play: R('#btn-playall'), end: R('#btn-end'), bottom: R('#hud-bottom') };
  });
  console.log(w, h, 'rivals', rivals, JSON.stringify(r));
  await p.screenshot({ path: `${out}/sb-${w}x${h}-${rivals}.png` });
  await p.close();
}
await b.close();
