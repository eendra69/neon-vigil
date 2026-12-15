// Renders the cards that have dedicated art into one sheet, plus an in-game hand capture.
import { chromium, devices } from '@playwright/test';
import { writeFileSync } from 'node:fs';
const [out, kind = 'desktop', only] = process.argv.slice(2);
const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--ignore-gpu-blocklist'] });
const ctx = kind === 'mobile' ? await b.newContext({ ...devices['iPhone 13'] }) : await b.newContext({ viewport: { width: 1440, height: 900 } });
const p = await ctx.newPage();
const errs = []; p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
await p.goto('http://127.0.0.1:5188/');
await p.waitForFunction(() => window.__THREE_GAME_DIAGNOSTICS__?.screen === 'title', null, { timeout: 20000 });
if (kind === 'desktop') {
  const sheet = await p.evaluate(async (only) => {
    const A = await import('/src/render/CardArt.ts');
    const C = await import('/src/game/cards.ts');
    const V = await import('/src/game/villains.ts');
    await A.loadFonts(); await A.loadCardArt();
    const defs = [];
    const seen = new Set();
    const walk = (o, depth) => {
      if (!o || typeof o !== 'object' || depth > 6) return;
      if (typeof o.id === 'string' && typeof o.kind === 'string' && o.art && !seen.has(o.id)) { seen.add(o.id); defs.push(o); }
      for (const v of Array.isArray(o) ? o : Object.values(o)) walk(v, depth + 1);
    };
    walk(C, 0); walk(V, 0); walk(await import('/src/game/heroes.ts'), 0); walk(await import('/src/game/masterminds.ts'), 0);
    const want = only ? only.split(',') : ['patrol_officer','patrol_striker','grid_operator','spark_rookie','hx_feral','hx_goons','hx_swarm','hx_hunter','bystander','by_reporter','by_pilot','by_engineer','by_anchor','wound','strike','twist'];
    const picked = want.map((id) => defs.find((d) => d.id === id)).filter(Boolean);
    const cols = 8, w = 256, h = 358;
    const cv = document.createElement('canvas'); cv.width = cols * w; cv.height = Math.ceil(picked.length / cols) * h;
    const x = cv.getContext('2d'); x.fillStyle = '#8fd0ff'; x.fillRect(0, 0, cv.width, cv.height);
    picked.forEach((d, i) => x.drawImage(A.drawCard(d), (i % cols) * w + 4, Math.floor(i / cols) * h + 4, w - 8, h - 8));
    return { url: cv.toDataURL('image/png'), found: picked.map((d) => d.id) };
  }, only);
  writeFileSync(`${out}-sheet.png`, Buffer.from(sheet.url.split(',')[1], 'base64'));
  console.log('cards', sheet.found.length, sheet.found.join(','));
}
await p.waitForTimeout(1000);
await p.click('#title-play'); await p.waitForTimeout(3500);
await p.screenshot({ path: `${out}-hand.png` });
console.log('errors', errs);
await b.close();
