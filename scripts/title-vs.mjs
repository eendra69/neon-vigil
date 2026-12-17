import { chromium } from 'playwright';
const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-gl=angle'] });
for (const [w,h,n] of [[891,340,'a'],[1280,800,'desk'],[1366,768,'d2'],[1280,720,'d3'],[1920,1080,'d4'],[1440,900,'d5'],[1024,768,'d6']]) {
const p = await b.newPage({ viewport: { width: w, height: h }, isMobile: w<1000, hasTouch: w<1000 });
await p.goto('http://127.0.0.1:5188/'); await p.waitForSelector('#title-play', { state: 'visible' });
await p.selectOption('#opt-mode', '2'); await p.waitForTimeout(800);
console.log(n, await p.evaluate(() => { const s=document.querySelector('#screen-title'); return [s.scrollHeight, s.clientHeight]; }));
await p.screenshot({ path: `/tmp/claude-0/s/457941170575/scratchpad/vs-${n}.png` }); await p.close(); }
await b.close();
