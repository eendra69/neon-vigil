// node scripts/victory-pile.mjs outDir [mobile] — plays a few bot turns, then opens the Victory Pile from the VP button.
import { chromium, devices } from '@playwright/test';
const [out, kind] = process.argv.slice(2);
const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--ignore-gpu-blocklist'] });
const p = await (await b.newContext(kind === 'mobile' ? { ...devices['iPhone 13'] } : { viewport: { width: 1440, height: 900 } })).newPage();
const errs = []; p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
await p.goto('http://127.0.0.1:5188/');
await p.waitForFunction(() => window.__THREE_GAME_DIAGNOSTICS__?.screen === 'title', null, { timeout: 20000 });
await p.click('#title-play'); await p.waitForTimeout(2500);
await p.evaluate((n) => window.__THREE_GAME_TEST_HOOKS__.bot(n), kind === 'mobile' ? 30 : 70);
await p.waitForTimeout(2000);
await p.screenshot({ path: `${out}/hud.png` });
console.log('button text', await p.textContent('#btn-victory'));
await p.click('#btn-victory'); await p.waitForTimeout(1200);
await p.screenshot({ path: `${out}/pile.png` });
console.log('modal title', await p.evaluate(() => [...document.querySelectorAll('.modal:not([hidden]) h2, .modal:not([hidden]) .title')].map((e) => e.textContent).join(' | ')));
console.log('errors', errs);
await b.close();
