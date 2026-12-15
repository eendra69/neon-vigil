// Drives a seeded First Game through the animated bot path and captures short frame bursts
// whenever a Priority-1 effect fires (freeze, thaw, KO, shield, slide, superpower).
// Usage: node scripts/fx-shots.mjs <outDir> [seed]
import { chromium } from '@playwright/test';
import fs from 'node:fs';
const [out = 'artifacts/fx-p1', seed = '4', demoTurn = '8'] = process.argv.slice(2);
fs.mkdirSync(out, { recursive: true });
const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--ignore-gpu-blocklist'] });
const p = await (await b.newContext({ viewport: { width: 1280, height: 800 } })).newPage();
const errs = []; p.on('pageerror', (e) => errs.push(e.message + ' @ ' + (e.stack || '').split('\n').slice(1, 4).join(' | '))); p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
await p.goto('http://127.0.0.1:5188/');
await p.waitForFunction(() => window.__THREE_GAME_DIAGNOSTICS__?.screen === 'title', null, { timeout: 20000 });
await p.evaluate((s) => window.__THREE_GAME_TEST_HOOKS__.seed(s), Number(seed));
await p.click('#title-play');
await p.waitForTimeout(3500);
// Headless frames are slow, so wait on the game's own clock rather than wall time.
const gameTime = () => p.evaluate(() => window.__THREE_GAME_DIAGNOSTICS__.elapsed);
async function waitGame(sec) { const t0 = await gameTime(); while ((await gameTime()) - t0 < sec) await p.waitForTimeout(40); }
async function closeInspect() { await p.evaluate(() => { const m = document.getElementById('modal-inspect'); if (m && !m.hidden) document.getElementById('inspect-close')?.click(); }); }
const logs = () => p.evaluate(() => [...document.querySelectorAll('#log-list li')].map((l) => l.textContent).reverse());
const keys = [['freeze', /freez|frozen/i], ['thaw', /thaw/i], ['ko', /KO'd/], ['shield', /Gauntlets shatter/], ['slide', /invades/], ['burn', /escapes|escaped/i]];
const got = {}; let seen = (await logs()).length; let demo = false; let shots = 0; let fps = [];
for (let i = 0; i < 400; i += 1) {
  const d = await p.evaluate(() => window.__THREE_GAME_DIAGNOSTICS__.game);
  if (d.phase !== 'main') break;
  if (!demo && d.turn >= Number(demoTurn) && !d.pending) { demo = await p.evaluate(() => window.__THREE_GAME_TEST_HOOKS__.teamDemo()); got.power = 0; }
  await p.evaluate(() => window.__THREE_GAME_TEST_HOOKS__.botLive());
  const L = await logs(); const fresh = L.slice(seen); seen = L.length;
  const hit = keys.filter(([k, re]) => fresh.some((l) => re.test(l)) && (got[k] ?? 0) < 2).map(([k]) => k);
  if (demo === true && got.power === 0) hit.push('power');
  if (hit.length) {
    const tag = `${String(++shots).padStart(2, '0')}-t${d.turn}-${hit.join('+')}`;
    for (const k of hit) got[k] = (got[k] ?? 0) + 1;
    let prev = 0;
    for (const t of [0.15, 0.4, 0.75, 1.2, 1.8]) {
      await waitGame(t - prev); prev = t;
      await closeInspect();
      await p.screenshot({ path: `${out}/${tag}-${Math.round(t * 1000)}.png` });
    }
    fps.push(await p.evaluate(() => window.__THREE_GAME_DIAGNOSTICS__.fps));
  } else { await waitGame(0.6); await closeInspect(); }
  if (['shield', 'power', 'freeze', 'thaw', 'ko', 'slide'].every((k) => (got[k] ?? 0) >= 1) && (got.burn || d.turn > 12)) break;
}
console.log(JSON.stringify({ got, shots, fps, errs: errs.slice(0, 10) }));
await b.close();
