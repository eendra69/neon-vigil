import { chromium } from '@playwright/test';
const [url, out, w, h, full] = process.argv.slice(2);
const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' , args:['--use-gl=angle','--enable-gpu'] }); const p = await b.newPage({ viewport: { width: +w || 1280, height: +h || 720 } });
const errs=[]; p.on('pageerror', e=>errs.push(e.message)); p.on('console', m=>{ if(m.type()==='error') errs.push(m.text()); });
await p.goto(url); await p.waitForTimeout(2500); await p.screenshot({ path: out, fullPage: full==='1' }); console.log('errors', errs); await b.close();
