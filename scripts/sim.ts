import { newGame, botStep, totalVP, randomSetup, type GameState } from '../src/game/rules';
// usage: npx tsx scripts/sim.ts [N] [epic] [random] [rulebook]   (MODS='{...}' overrides the difficulty preset)
const N = Number(process.argv[2] ?? 200); const hard = process.argv.includes('epic') || process.argv.includes('hard'); const rand = process.argv.includes('random');
let won = 0; const turns: number[] = []; const reasons: Record<string, number> = {}; let vp = 0; const errors: string[] = [];
const byKey: Record<string, [number, number]> = {};
const S0 = Number(process.env.S0 ?? 0);
for (let s = 1 + S0; s <= N + S0; s++) {
  const setup = rand ? randomSetup(s, hard) : undefined;
  let g: GameState | null = null;
  try {
    g = newGame({ seed: s, hard, setup, difficulty: process.argv.includes('rulebook') ? 'rulebook' : 'normal', mods: process.env.MODS ? JSON.parse(process.env.MODS) : undefined });
    let guard = 0;
    while (botStep(g) && guard++ < 6000) {}
    if (g.phase === 'main') reasons['stuck: ' + (g.pending?.title ?? 'queue ' + g.queue.length)] = (reasons['stuck: ' + (g.pending?.title ?? 'queue ' + g.queue.length)] ?? 0) + 1;
  } catch (e) { errors.push(`seed ${s} ${JSON.stringify(setup)}: ${(e as Error).stack?.split('\n').slice(0, 3).join(' | ')}`); continue; }
  if (g.phase === 'won') won++; else if (g.phase === 'lost') reasons[g.lossReason] = (reasons[g.lossReason] ?? 0) + 1;
  const k = `${g.setup.mastermind}/${g.setup.scheme}`;
  byKey[k] = [(byKey[k]?.[0] ?? 0) + (g.phase === 'won' ? 1 : 0), (byKey[k]?.[1] ?? 0) + 1];
  turns.push(g.turn); vp += totalVP(g);
}
turns.sort((a, b) => a - b);
console.log({ N, hard, rand, winRate: won / N, medianTurns: turns[turns.length >> 1], avgVP: vp / N, reasons });
const agg = (i: number) => { const m: Record<string, [number, number]> = {}; for (const [k, [w, n]] of Object.entries(byKey)) { const kk = k.split('/')[i]; m[kk] = [(m[kk]?.[0] ?? 0) + w, (m[kk]?.[1] ?? 0) + n]; } return Object.fromEntries(Object.entries(m).map(([k, [w, n]]) => [k, `${Math.round((100 * w) / n)}% (${n})`])); };
console.log('by mastermind', agg(0)); console.log('by scheme', agg(1));
if (errors.length) console.log('ERRORS', errors.length, errors.slice(0, 6));
