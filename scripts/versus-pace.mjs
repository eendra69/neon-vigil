// node scripts/versus-pace.mjs — VS 1 AI at normal speed: logs each change in the rival's state (with seqLeft/aiLeft in game seconds; headless runs at a low frame rate, so use those, not wall time).
import { chromium } from '@playwright/test';
const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--ignore-gpu-blocklist'] });
const p = await (await b.newContext({ viewport: { width: 1280, height: 800 } })).newPage();
await p.goto('http://127.0.0.1:5188/');
await p.waitForFunction(() => window.__THREE_GAME_DIAGNOSTICS__?.screen === 'title', null, { timeout: 20000 });
await p.selectOption('#opt-mode', '1'); await p.click('#title-play');
let turns = 0, start = 0, last = '';
const t0 = Date.now();
while (turns < 3 && Date.now() - t0 < 150000) {
  const d = await p.evaluate(() => { const g = window.__THREE_GAME_DIAGNOSTICS__.game; return { cur: g.cur, pf: g.pendingFor, pl: { ...window.__THREE_GAME_TEST_HOOKS__.players()[1], played: g.played, pend: g.pending, pf: g.pendingFor, seq: g.seqLeft, ai: g.aiLeft, mo: g.banner, modal: [...document.querySelectorAll('.modal')].filter((m) => !m.hidden).map((m) => m.id).join() } }; });
  if (d.cur === 0 || d.pf === 0) { if (start) { console.log(`rival turn ${turns} took ${((Date.now() - start) / 1000).toFixed(1)}s`); start = 0; } await p.evaluate(() => window.__THREE_GAME_TEST_HOOKS__.botLive()); await p.waitForTimeout(150); continue; }
  if (!start) { start = Date.now(); turns += 1; }
  const s = JSON.stringify(d.pl); if (s !== last) { console.log(((Date.now() - start) / 1000).toFixed(1) + 's', s); last = s; }
  await p.waitForTimeout(250);
}
await b.close();
