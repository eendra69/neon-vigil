// node scripts/versus-watch.mjs outDir — VS 1 AI desktop: plays the human turns by bot, then screenshots the rival's turn every few seconds.
import { chromium } from '@playwright/test';
const out = process.argv[2];
const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--ignore-gpu-blocklist'] });
const p = await (await b.newContext({ viewport: { width: 1280, height: 800 } })).newPage();
await p.goto('http://127.0.0.1:5188/');
await p.waitForFunction(() => window.__THREE_GAME_DIAGNOSTICS__?.screen === 'title', null, { timeout: 20000 });
await p.selectOption('#opt-mode', '1'); await p.click('#title-play');
let shots = 0, rivalTurns = 0, inRival = false;
const t0 = Date.now();
while (shots < 14 && Date.now() - t0 < 200000) {
  const d = await p.evaluate(() => { const g = window.__THREE_GAME_DIAGNOSTICS__.game; return { cur: g.cur, pf: g.pendingFor, turn: g.turn }; });
  if (d.cur === 0 || d.pf === 0) { inRival = false; await p.evaluate(() => window.__THREE_GAME_TEST_HOOKS__.botLive()); await p.waitForTimeout(150); continue; }
  if (!inRival) { inRival = true; rivalTurns += 1; }
  if (rivalTurns >= 2) { const pl = await p.evaluate(() => window.__THREE_GAME_TEST_HOOKS__.players()[1]); await p.screenshot({ path: `${out}/w${String(shots).padStart(2, '0')}.png` }); console.log(shots, d.turn, JSON.stringify(pl)); shots += 1; await p.waitForTimeout(1800); }
  else await p.waitForTimeout(300);
}
await b.close();
