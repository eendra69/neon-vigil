// node scripts/states.mjs <outDir> desktop|mobile
import { chromium, devices } from '@playwright/test';
const [out, kind] = process.argv.slice(2);
const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--ignore-gpu-blocklist'] });
const ctx = kind === 'mobile' ? await b.newContext({ ...devices['iPhone 13'], deviceScaleFactor: 2 }) : await b.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
const p = await ctx.newPage();
const errs = []; p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
const H = (fn, arg) => p.evaluate(fn, arg);
await p.goto('http://127.0.0.1:5188/');
await p.waitForFunction(() => window.__THREE_GAME_DIAGNOSTICS__?.screen === 'title', null, { timeout: 20000 });
await p.waitForTimeout(1200); await p.screenshot({ path: `${out}/title.png` });
await p.click('#title-howto'); await p.waitForTimeout(300); await p.screenshot({ path: `${out}/howto.png` }); await p.click('#howto-close');
await p.click('#title-custom'); await p.waitForTimeout(300); await p.screenshot({ path: `${out}/setup.png` }); await p.click('#setup-close');
await p.click('#title-play'); await p.waitForTimeout(3200); await p.screenshot({ path: `${out}/active-play.png` });
await H(() => window.__THREE_GAME_TEST_HOOKS__.setState('midgame')); await p.waitForTimeout(1800);
await H(() => window.__THREE_GAME_TEST_HOOKS__.act('playAll')); await p.waitForTimeout(1200);
await p.screenshot({ path: `${out}/midgame.png` });
for (let k = 0; k < 4 && await p.isVisible('#modal-prompt'); k++) { await p.screenshot({ path: `${out}/prompt-live.png` }); await p.click('#prompt-cards button, #prompt-choices button >> nth=0').catch(() => p.click('#prompt-choices button')); await p.waitForTimeout(500); }
// long-press inspect on a city villain
const pos = await H(() => window.__THREE_GAME_TEST_HOOKS__.screenPos('mastermind', 0));
await p.mouse.move(pos.x, pos.y); await p.mouse.down(); await p.waitForTimeout(600); await p.mouse.up(); await p.waitForTimeout(300);
await p.screenshot({ path: `${out}/inspect.png` }); await p.click('#inspect-close');
await H(() => window.__THREE_GAME_TEST_HOOKS__.setState('prompt')); await p.waitForTimeout(1500);
await p.screenshot({ path: `${out}/prompt.png` });
await p.click('#btn-menu').catch(() => {}); await p.waitForTimeout(300); await p.screenshot({ path: `${out}/pause.png` }); await p.click('#pause-resume').catch(() => {});
await H(() => window.__THREE_GAME_TEST_HOOKS__.setState('random')); await H(() => window.__THREE_GAME_TEST_HOOKS__.bot(60)); await p.waitForTimeout(1500); await p.screenshot({ path: `${out}/random.png` });
await H(() => window.__THREE_GAME_TEST_HOOKS__.setState('complete')); await p.waitForTimeout(1500);
await p.screenshot({ path: `${out}/end.png` });
console.log('end-state', await H(() => document.querySelector('#end-title').textContent), 'errors', errs);
await b.close();
