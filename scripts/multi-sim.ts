// Headless multiplayer sim: every seat played by the bot.
// usage: npx tsx scripts/multi-sim.ts [N] [players] [rulebook] [finalblow]
import { newGame, botStep, standings, randomSetup, type GameState, type Seat } from '../src/game/rules';
const N = Number(process.argv[2] ?? 500);
const P = Number(process.argv[3] ?? 3);
const rulebook = process.argv.includes('rulebook');
const finalBlow = process.argv.includes('finalblow');
const seats: Seat[] = [{ name: 'You', ai: false }, { name: 'Rival A', ai: true, style: 'hero' }, { name: 'Rival B', ai: true, style: 'hunter' }].slice(0, P);
const out: Record<string, number> = {}; const errors: string[] = []; const turns: number[] = [];
const winsBySeat = Array(P).fill(0); const vpBySeat = Array(P).fill(0); const firstSeat = Array(P).fill(0);
let spread = 0;
for (let s = 1; s <= N; s++) {
  let g: GameState | null = null;
  try {
    g = newGame({ seed: s, hard: false, setup: s % 2 ? randomSetup(s) : undefined, difficulty: rulebook ? 'rulebook' : 'normal', players: seats, finalBlow });
    firstSeat[g.cur]++;
    let guard = 0;
    while (botStep(g) && guard++ < 20000) {}
    const key = g.phase === 'main' ? `stuck: ${g.pending?.title ?? 'queue ' + g.queue.length}` : g.phase === 'lost' ? `lost: ${g.lossReason}` : g.phase;
    out[key] = (out[key] ?? 0) + 1;
    turns.push(g.turn);
    if (g.phase === 'won' || g.phase === 'tie') {
      const st = standings(g);
      for (const r of st) { vpBySeat[r.seat] += r.vp; if (r.place === 1) winsBySeat[r.seat]++; }
      spread += st[0].vp - st[st.length - 1].vp;
    }
  } catch (e) { errors.push(`seed ${s}: ${(e as Error).stack?.split('\n').slice(0, 4).join(' | ')}`); }
}
turns.sort((a, b) => a - b);
const done = (out.won ?? 0) + (out.tie ?? 0);
console.log({ N, P, rulebook, finalBlow, outcomes: out, medianTurns: turns[turns.length >> 1], firstSeat,
  firstPlaceBySeat: winsBySeat, avgVPBySeat: vpBySeat.map((v) => +(v / Math.max(1, done)).toFixed(1)), avgSpread: +(spread / Math.max(1, done)).toFixed(1) });
if (errors.length) console.log('ERRORS', errors.length, errors.slice(0, 5));
