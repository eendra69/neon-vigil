// node scripts/team-badges.mjs desktop|mobile — finds a hand with a team trigger and a same-team card, plays it, screenshots before/after.
import { chromium, devices } from '@playwright/test';
const kind = process.argv[2] ?? 'desktop';
const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--ignore-gpu-blocklist'] });
const ctx = kind === 'mobile' ? await b.newContext({ ...devices['iPhone 13'] }) : await b.newContext({ viewport: { width: 1440, height: 900 } });
const p = await ctx.newPage();
const errs = []; p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
const H = (fn, arg) => p.evaluate(fn, arg);
await p.goto('http://127.0.0.1:5188/');
await p.waitForFunction(() => window.__THREE_GAME_DIAGNOSTICS__?.screen === 'title', null, { timeout: 20000 });
await p.click('#title-play'); await p.waitForTimeout(2500);
let found = null;
await H(() => window.__THREE_GAME_TEST_HOOKS__.setState('active-play'));
await p.waitForTimeout(2500);
await H(() => window.__THREE_GAME_TEST_HOOKS__.teamDemo());
{
  const hand = await H(() => window.__THREE_GAME_TEST_HOOKS__.handInfo());
  const ti = hand.findIndex((c) => c.triggers.length);
  const mate = hand.findIndex((c, i) => i !== ti && ti >= 0 && c.team === hand[ti].triggers[0].team && !c.triggers.length);
  if (ti >= 0 && mate >= 0) found = { hand, ti, mate };
}
if (!found) { console.log('no suitable hand found'); await b.close(); process.exit(1); }
await p.waitForTimeout(1200);
await p.screenshot({ path: `artifacts/pass-10/${kind}-before.png` });
console.log('before', JSON.stringify(found.hand[found.ti]));
await H((i) => window.__THREE_GAME_TEST_HOOKS__.act('play', i), found.mate);
await p.waitForTimeout(1500);
while (await p.isVisible('#modal-prompt')) { await p.click('#prompt-cards button, #prompt-choices button >> nth=0').catch(() => {}); await p.waitForTimeout(400); }
await p.waitForTimeout(800);
const after = await H(() => window.__THREE_GAME_TEST_HOOKS__.handInfo());
console.log('after', JSON.stringify(after.filter((c) => c.triggers.length)));
await p.screenshot({ path: `artifacts/pass-10/${kind}-after.png` });
console.log('errors', errs);
await b.close();
