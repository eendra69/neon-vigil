// Plays one First Game session with the bot in the real UI, capturing each turn.
import { chromium } from '@playwright/test';
import fs from 'node:fs';
const out = 'artifacts/walkthrough';
const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--ignore-gpu-blocklist'] });
const p = await (await b.newContext({ viewport: { width: 1280, height: 800 } })).newPage();
const errs = []; p.on('pageerror', (e) => errs.push(e.message));
await p.goto('http://127.0.0.1:5188/');
await p.waitForFunction(() => window.__THREE_GAME_DIAGNOSTICS__?.screen === 'title', null, { timeout: 20000 });
await p.evaluate((s) => window.__THREE_GAME_TEST_HOOKS__.seed(s), Number(process.env.SEED ?? 4));
await p.waitForTimeout(600);
await p.screenshot({ path: `${out}/00-title.png` });
await p.click('#title-play');
await p.waitForTimeout(3500);
const diag = async () => { await p.waitForTimeout(60); return p.evaluate(() => window.__THREE_GAME_DIAGNOSTICS__.game); };
const logs = () => p.evaluate(() => [...document.querySelectorAll('#log-list li')].map((l) => l.textContent).reverse());
const handNames = () => p.evaluate(() => window.__THREE_GAME_TEST_HOOKS__.handInfo().map((h) => h.name));
const turns = [];
let seen = 0;
for (let guard = 0; guard < 60; guard += 1) {
  let d = await diag();
  if (d.phase !== 'main') break;
  // resolve any opening prompt (villain card effects) first
  while (d.pending) { await p.evaluate(() => window.__THREE_GAME_TEST_HOOKS__.bot(1)); await p.waitForTimeout(300); d = await diag(); }
  if (d.phase !== 'main') break;
  const t = d.turn;
  const L = await logs();
  const start = { ...d, hand: await handNames() };
  const startLog = L.slice(seen); seen = L.length;
  const tag = String(t).padStart(2, '0');
  await p.screenshot({ path: `${out}/t${tag}-a.png` });
  await p.evaluate(() => window.__THREE_GAME_TEST_HOOKS__.act('playAll'));
  await p.waitForTimeout(1600);
  d = await diag();
  while (d.pending) { await p.evaluate(() => window.__THREE_GAME_TEST_HOOKS__.bot(1)); await p.waitForTimeout(300); d = await diag(); }
  const played = { atk: d.atk, rec: d.rec, hope: d.hope };
  await p.screenshot({ path: `${out}/t${tag}-b.png` });
  for (let i = 0; i < 80; i += 1) {
    const ph = await p.evaluate(() => window.__THREE_GAME_TEST_HOOKS__.bot(1));
    await p.waitForTimeout(120);
    d = await diag();
    if (ph !== 'main' || d.turn !== t) break;
  }
  await p.waitForTimeout(1200);
  const L2 = await logs();
  turns.push({ turn: t, start, played, startLog, actions: L2.slice(seen), end: d });
  seen = L2.length;
  if (d.phase !== 'main') break;
}
await p.waitForTimeout(2500);
await p.screenshot({ path: `${out}/99-end.png` });
const endText = await p.evaluate(() => document.querySelector('#screen-end')?.innerText ?? '');
fs.writeFileSync(`${out}/session.json`, JSON.stringify({ turns, endText, errs }, null, 1));
console.log('turns', turns.length, 'final', JSON.stringify(turns.at(-1)?.end), 'errs', errs.length);
console.log(endText);
await b.close();
