// Regression guard: plays fixed seeds with the bot and hashes each game's outcome and log.
// usage: npx tsx scripts/solo-fingerprint.ts [N]   → prints one combined hash plus per-mode hashes.
import { createHash } from 'node:crypto';
import { newGame, botStep, totalVP, randomSetup } from '../src/game/rules';
const N = Number(process.argv[2] ?? 300);
const all = createHash('sha1');
for (const mode of ['normal', 'rulebook', 'epic'] as const) {
  const h = createHash('sha1');
  for (let s = 1; s <= N; s++) {
    const hard = mode === 'epic';
    const g = newGame({ seed: s, hard, setup: s % 2 ? randomSetup(s, hard) : undefined, difficulty: mode === 'rulebook' ? 'rulebook' : 'normal' });
    let guard = 0;
    while (botStep(g) && guard++ < 6000) {}
    h.update(JSON.stringify([s, g.phase, g.turn, totalVP(g), g.stats, g.hope, g.ko.length, g.escaped.length, g.lossReason, g.log]));
  }
  const d = h.digest('hex').slice(0, 12);
  all.update(d);
  console.log(mode, d);
}
console.log('ALL', all.digest('hex').slice(0, 12));
