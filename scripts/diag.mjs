import { chromium, devices } from '@playwright/test';
const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' });
for (const [name, ctxOpts] of [['desktop', { viewport: { width: 1440, height: 900 } }], ['mobile', devices['Pixel 7']]]) {
  const p = await (await b.newContext(ctxOpts)).newPage();
  await p.goto('http://127.0.0.1:4188/?seed=42');
  await p.waitForFunction(() => window.__THREE_GAME_TEST_HOOKS__);
  for (const st of ['active-play', 'midgame']) {
    await p.evaluate((s) => window.__THREE_GAME_TEST_HOOKS__.setState(s), st);
    await p.waitForTimeout(2500);
    const d = await p.evaluate(() => window.__THREE_GAME_DIAGNOSTICS__);
    console.log(name, st, JSON.stringify({ calls: d.renderer?.calls ?? d.calls, tris: d.renderer?.triangles ?? d.triangles, tex: d.renderer?.textures ?? d.textures, geos: d.renderer?.geometries ?? d.geometries, q: d.quality ?? d.qLevel }));
  }
}
await b.close();
