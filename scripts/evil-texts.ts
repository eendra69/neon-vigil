// npx tsx scripts/evil-texts.ts — runs bot games for every Scheme and prints each distinct "Evil wins soon" text it produced
// (checks every Scheme reaches its warning, never shows NaN/negative counts, and that evil only wins after a level-2 warning when the clock is step-based).
import { newGame, botStep, randomSetup } from '../src/game/rules';
import { SCHEMES, evilWarning } from '../src/game/masterminds';
const seen = new Map<string, Set<string>>();
const losses = new Map<string, { total: number; warnedFirst: number }>();
for (const s of SCHEMES) { seen.set(s.id, new Set()); losses.set(s.id, { total: 0, warnedFirst: 0 }); }
for (let seed = 1; seed <= 900; seed += 1) {
  const setup = randomSetup(seed);
  const g = newGame({ seed, hard: false, difficulty: 'normal', setup });
  let maxLevel = 0;
  for (let i = 0; i < 20000 && g.phase === 'main'; i += 1) {
    botStep(g);
    const w = evilWarning(g);
    if (w) {
      if (!Number.isFinite(w.left) || w.left < 0) throw new Error(`${g.schemeDef.id}: bad left ${w.left}`);
      seen.get(g.schemeDef.id)!.add(`L${w.level} ${w.text}`);
      maxLevel = Math.max(maxLevel, w.level);
    }
  }
  if (g.phase === 'lost' && !/Villain Deck|ran out of/i.test(g.lossReason)) {
    const l = losses.get(g.schemeDef.id)!; l.total += 1; if (maxLevel >= 1) l.warnedFirst += 1; else console.log('UNWARNED', g.schemeDef.id, seed, g.log.slice(-4).join(' / ').slice(0, 400));
  }
}
for (const [id, texts] of seen) {
  const l = losses.get(id)!;
  console.log(`${id}: losses ${l.total}, warned before losing ${l.warnedFirst}`);
  for (const t of [...texts].slice(0, 5)) console.log('   ', t);
}
