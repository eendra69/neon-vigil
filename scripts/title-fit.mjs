import { chromium } from 'playwright';
const out = process.argv[2] || '/tmp/claude-0/s/457941170575/scratchpad';
const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--ignore-gpu-blocklist'] });
for (const [w, h, n] of [[412, 780, 'rog-port'], [891, 340, 'rog-land'], [891, 412, 'rog-land-full'], [360, 640, 'small']]) {
  const p = await b.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
  await p.goto('http://127.0.0.1:5188/');
  await p.waitForSelector('#title-play', { state: 'visible', timeout: 30000 });
  await p.waitForTimeout(1200);
  const r = await p.evaluate(() => {
    const box = (s) => { const e = document.querySelector(s); if (!e) return null; const r = e.getBoundingClientRect(); return [Math.round(r.top), Math.round(r.bottom)]; };
    const sc = document.querySelector('#screen-title');
    return { logo: box('.logo'), last: box('#screen-title .opts') , wrap: box('.title-wrap'), scroll: [sc.scrollHeight, sc.clientHeight] };
  });
  console.log(n, w, h, JSON.stringify(r));
  await p.screenshot({ path: `${out}/title-${n}.png` });
  await p.close();
}
await b.close();
