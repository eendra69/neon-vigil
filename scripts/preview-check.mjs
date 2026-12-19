// node scripts/preview-check.mjs url out — production build: title (key art loaded) and a started game, no errors.
import { chromium } from 'playwright';
const [url, out] = process.argv.slice(2);
const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
const errs = []; p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
await p.goto(url);
await p.waitForSelector('#title-play', { state: 'visible', timeout: 30000 });
await p.waitForTimeout(1500);
const imgs = await p.evaluate(() => [...document.querySelectorAll('.ka img')].map((i) => i.naturalWidth));
await p.screenshot({ path: `${out}/prev-title.png` });
await p.click('#title-play'); await p.waitForTimeout(5000);
await p.screenshot({ path: `${out}/prev-play.png` });
console.log('key art widths', imgs, 'errors', errs);
await b.close();
