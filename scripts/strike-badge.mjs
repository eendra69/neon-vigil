// node scripts/strike-badge.mjs outDir — Kessler Vane game: the STRIKES badge appears and counts face-up Strikes.
import { chromium } from 'playwright';
const out = process.argv[2] || '/tmp/claude-0/s/457941170575/scratchpad';
const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
const errs = []; p.on('pageerror', (e) => errs.push(e.message));
await p.goto('http://127.0.0.1:5188/');
await p.waitForFunction(() => window.__THREE_GAME_DIAGNOSTICS__?.screen === 'title', null, { timeout: 30000 });
await p.evaluate(() => window.__THREE_GAME_TEST_HOOKS__.startWith({ mastermind: 'vane', villains: ['blades'] }));
await p.waitForTimeout(3500);
await p.screenshot({ path: `${out}/strike-0.png` });
await p.evaluate((n) => window.__THREE_GAME_TEST_HOOKS__.bot(n), Number(process.argv[3] || 120));
await p.waitForTimeout(2500);
console.log(await p.evaluate(() => JSON.stringify(window.__THREE_GAME_DIAGNOSTICS__.game).slice(0, 300)));
await p.screenshot({ path: `${out}/strike-1.png` });
const at = await p.evaluate(() => window.__THREE_GAME_TEST_HOOKS__.screenPos('mastermind'));
console.log('mm at', at, 'errors', errs);
if (at) await p.screenshot({ path: `${out}/strike-zoom.png`, clip: { x: Math.max(0, at.x - 160), y: Math.max(0, at.y - 170), width: 320, height: 340 } });
await b.close();
