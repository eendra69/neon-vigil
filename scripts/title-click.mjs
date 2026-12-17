import { chromium } from 'playwright';
const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-gl=angle'] });
for (const [w,h] of [[891,340],[412,780]]) {
  const p = await b.newPage({ viewport: { width: w, height: h }, isMobile: true, hasTouch: true });
  await p.goto('http://127.0.0.1:5188/'); await p.waitForSelector('#title-play', { state: 'visible' });
  await p.selectOption('#opt-mode', '2'); await p.waitForTimeout(500);
  const s = await p.evaluate(() => { const e=document.querySelector('#screen-title'); return [e.scrollHeight,e.clientHeight]; });
  await p.tap('#title-play'); await p.waitForTimeout(2500);
  console.log(w,h,'scroll',s,'titleHidden', await p.evaluate(() => document.querySelector('#screen-title').hidden));
  await p.close();
}
await b.close();
