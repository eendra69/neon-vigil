// node scripts/versus.mjs outDir [mobile] [rivals=2] — plays a Versus AI game through the real UI:
// picks the mode on the title screen, plays the human's turns (Play All, fight/recruit via the bot hook),
// lets the AI rivals take their turns, and screenshots the rival turn, scoreboard, rival Victory Pile and podium.
import { chromium, devices } from '@playwright/test';
const [out, kind, rivalsArg] = process.argv.slice(2);
const rivals = rivalsArg ?? '2';
const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--ignore-gpu-blocklist'] });
const p = await (await b.newContext(kind === 'mobile' ? { ...devices['iPhone 13'] } : { viewport: { width: 1440, height: 900 } })).newPage();
const errs = []; p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
await p.goto('http://127.0.0.1:5188/');
await p.waitForFunction(() => window.__THREE_GAME_DIAGNOSTICS__?.screen === 'title', null, { timeout: 20000 });
await p.selectOption('#opt-mode', rivals);
await p.waitForTimeout(300);
await p.screenshot({ path: `${out}/0-title.png` });
await p.click('#title-play'); await p.waitForTimeout(4500);
const diag = () => p.evaluate(() => { const d = window.__THREE_GAME_DIAGNOSTICS__; return { screen: d.screen, ...d.game }; });
let d = await diag();
console.log('start', { cur: d.cur, players: d.players, turn: d.turn });
await p.screenshot({ path: `${out}/1-start.png` });
let shotPile = false, shotRival = false, shotHumanPromptInRival = false, humanTurns = 0, maxCur = 0;
for (let i = 0; i < 2500; i += 1) {
  d = await diag();
  if (d.screen === 'end' || d.phase !== 'main') break;
  maxCur = Math.max(maxCur, d.cur);
  if (d.pending && d.pendingFor === 0) {
    if (d.cur !== 0 && !shotHumanPromptInRival && await p.isVisible('#modal-prompt')) { await p.screenshot({ path: `${out}/3-your-prompt-in-rival-turn.png` }); shotHumanPromptInRival = true; console.log('human prompt during rival turn:', d.pending); }
    // answer the human's prompt like the bot would
    await p.evaluate(() => window.__THREE_GAME_TEST_HOOKS__.botLive());
    await p.waitForTimeout(150);
    continue;
  }
  if (d.cur !== 0) {
    if (!shotRival && d.turn >= 3) {
      await p.waitForTimeout(900);
      await p.screenshot({ path: `${out}/2-rival-turn.png` }); shotRival = true;
      console.log('rival pill:', await p.textContent('#rival-turn-name'), '| scoreboard:', (await p.textContent('#scoreboard')).replace(/\s+/g, ' ').trim());
      // the human can't act now
      await p.click('#btn-end', { force: true }).catch(() => {});
      await p.evaluate(() => window.__THREE_GAME_TEST_HOOKS__.fast(true));
    }
    if (!shotPile && d.turn >= 12) {
      shotPile = true;
      await p.click('#scoreboard [data-seat="1"]', { force: true }); await p.waitForTimeout(800);
      await p.screenshot({ path: `${out}/5-rival-pile.png` }); console.log('pile modal tabs:', (await p.textContent('.pile-tabs').catch(() => '?'))?.replace(/\s+/g, ' '));
      await p.keyboard.press('Escape'); await p.waitForTimeout(400);
    }
    await p.waitForTimeout(250);
    continue;
  }
  // human turn: Play All through the real button once, then let the bot hook finish the turn
  if (d.hand > 0 && !(await p.isDisabled('#btn-playall'))) { humanTurns += 1; await p.click('#btn-playall'); await p.waitForTimeout(500); continue; }
  await p.evaluate(() => window.__THREE_GAME_TEST_HOOKS__.botLive());
  await p.waitForTimeout(120);
}
await p.waitForTimeout(4000);
d = await diag();
console.log('end', { screen: d.screen, phase: d.phase, turn: d.turn, humanTurns, maxCur }, await p.evaluate(() => window.__THREE_GAME_TEST_HOOKS__.players()));
await p.screenshot({ path: `${out}/4-end.png` });
console.log('end screen:', (await p.textContent('#end-title')), '|', (await p.textContent('#end-reason')), '|', (await p.textContent('#end-stats')).replace(/\s+/g, ' ').trim());
console.log('errors', errs);
await b.close();
