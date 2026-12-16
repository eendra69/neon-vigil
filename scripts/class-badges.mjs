// node scripts/class-badges.mjs outDir — class superpower badges: Cord of Candor ○INST, then ●INST after another Instinct card.
import { chromium, devices } from '@playwright/test';
const out = process.argv[2];
const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--ignore-gpu-blocklist'] });
const p = await (await b.newContext(process.argv[3] === 'mobile' ? { ...devices['iPhone 13'] } : { viewport: { width: 1440, height: 900 } })).newPage();
const errs = []; p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
const H = (fn, arg) => p.evaluate(fn, arg);
await p.goto('http://127.0.0.1:5188/');
await p.waitForFunction(() => window.__THREE_GAME_DIAGNOSTICS__?.screen === 'title', null, { timeout: 20000 });
await p.click('#title-play'); await p.waitForTimeout(2500);
await H(() => window.__THREE_GAME_TEST_HOOKS__.setState('active-play')); await p.waitForTimeout(2000);
await H(() => window.__THREE_GAME_TEST_HOOKS__.addToHand(['vk_cord', 'vk_shield', 'pg_gaze']));
await p.waitForTimeout(2500);
let hand = await H(() => window.__THREE_GAME_TEST_HOOKS__.handInfo());
console.log('before', JSON.stringify(hand.filter((c) => c.powers.length).map((c) => [c.name, c.powers])));
await p.screenshot({ path: `${out}/before.png` });
const si = hand.findIndex((c) => c.name === 'Shield the Innocent');
await H((i) => window.__THREE_GAME_TEST_HOOKS__.act('play', i), si);
await p.waitForTimeout(1500);
while (await p.isVisible('#modal-prompt')) { await p.click('#prompt-choices button >> nth=1').catch(() => {}); await p.waitForTimeout(500); }
await p.waitForTimeout(2500);
hand = await H(() => window.__THREE_GAME_TEST_HOOKS__.handInfo());
console.log('after', JSON.stringify(hand.filter((c) => c.powers.length).map((c) => [c.name, c.powers])));
await p.screenshot({ path: `${out}/after.png` });
console.log('errors', errs);
await b.close();
