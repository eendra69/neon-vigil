// Effect coverage: wraps every card effect with a counter, plays many bot games over random
// setups, and reports effects that never ran or that threw.
// usage: npx tsx scripts/coverage.ts [N]   (CHAOS=1 answers every prompt at random)
import { newGame, botStep, randomSetup, resolveChoice, resolvePrompt, type GameState } from '../src/game/rules';
import { HERO_SETS } from '../src/game/heroes';
import { VILLAIN_GROUPS, HENCHMEN_GROUPS, VIROLOGIST } from '../src/game/villains';
import { MASTERMINDS, SCHEMES } from '../src/game/masterminds';
import { STARTERS, SUPPORT, SIDEKICK, BYSTANDER, SPECIAL_BYSTANDERS } from '../src/game/cards';

const hits = new Map<string, number>();
const throws = new Map<string, string>();
const expected: string[] = [];
type AnyFn = (...a: unknown[]) => unknown;
function wrap(obj: Record<string, unknown>, key: string, label: string): void {
  const fn = obj[key];
  if (typeof fn !== 'function') return;
  expected.push(label);
  hits.set(label, 0);
  obj[key] = function (this: unknown, ...args: unknown[]) {
    hits.set(label, (hits.get(label) ?? 0) + 1);
    try { return (fn as AnyFn).apply(this, args); }
    catch (e) { if (!throws.has(label)) throws.set(label, String((e as Error).stack).split('\n').slice(0, 3).join(' | ')); throw e; }
  };
}

for (const s of HERO_SETS) for (const c of s.cards) wrap(c as never, 'play', `hero ${c.id}.play`);
for (const c of [...STARTERS, SUPPORT, SIDEKICK]) wrap(c as never, 'play', `basic ${c.id}.play`);
for (const grp of [...VILLAIN_GROUPS, ...HENCHMEN_GROUPS]) for (const { def } of grp.cards)
  for (const k of ['ambush', 'fight', 'escape']) wrap(def as never, k, `villain ${def.id}.${k}`);
for (const k of ['ambush', 'fight', 'escape']) wrap(VIROLOGIST as never, k, `villain ${VIROLOGIST.id}.${k}`);
for (const m of MASTERMINDS) {
  wrap(m as never, 'strike', `mastermind ${m.id}.strike`);
  if (!m.epic) for (const t of m.tactics) wrap(t as never, 'fight', `tactic ${t.id}.fight`);
}
for (const sc of SCHEMES) wrap(sc as never, 'twist', `scheme ${sc.id}.twist`);
for (const b of [BYSTANDER, ...SPECIAL_BYSTANDERS]) wrap(b as never, 'rescue', `bystander ${b.id}.rescue`);

const N = Number(process.argv[2] ?? 3000);
// Odd seeds use the greedy bot; even seeds answer every prompt at random so that each
// branch of a "Choose one" card and each optional skip gets exercised.
const seen = new Map<string, Set<string>>();
const offered = new Map<string, Set<string>>();
let r = 12345;
const rnd = () => ((r = (r * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
function step(g: GameState, chaos: boolean): boolean {
  const p = g.pending;
  if (p?.choices) {
    // Generic prompts reuse a card name as their title, so group them by what they ask.
    const key = /captured Hero|gain it as a Hero/.test(p.detail) ? p.detail : p.title;
    const ids = p.choices.map((c) => c.id);
    const o = offered.get(key) ?? new Set(); ids.forEach((i) => o.add(i)); offered.set(key, o);
    if (chaos) {
      const pick = p.optional && rnd() < 0.15 ? null : ids[Math.floor(rnd() * ids.length)];
      const sn = seen.get(key) ?? new Set(); sn.add(pick ?? '(skip)'); seen.set(key, sn);
      return resolveChoice(g, pick) || botStep(g);
    }
  } else if (p && chaos) {
    const pick = p.optional && (rnd() < 0.2 || !p.options.length) ? null : p.options[Math.floor(rnd() * p.options.length)];
    return resolvePrompt(g, pick?.uid ?? null) || botStep(g);
  }
  return botStep(g);
}
let stuck = 0, errors = 0, finished = 0;
const stuckWhy: Record<string, number> = {};
for (let s = 1; s <= N; s++) {
  const epic = s % 3 === 0;
  const setup = randomSetup(s * 7919, epic);
  let g: GameState;
  try {
    g = newGame({ seed: s, hard: epic, setup, difficulty: s % 4 === 0 ? 'rulebook' : 'normal' });
    let guard = 0;
    while (step(g, process.env.CHAOS ? true : s % 2 === 0) && guard++ < 8000) {}
    if (g.phase === 'main') { stuck++; const k = g.pending?.title ?? `queue ${g.queue.length}`; stuckWhy[k] = (stuckWhy[k] ?? 0) + 1; }
    else finished++;
  } catch (e) { errors++; if (errors <= 5) console.log('ERROR seed', s, JSON.stringify(setup), String((e as Error).stack).split('\n').slice(0, 4).join(' | ')); }
}
const never = expected.filter((l) => !hits.get(l));
console.log({ games: N, finished, stuck, errors, effects: expected.length, covered: expected.length - never.length });
if (Object.keys(stuckWhy).length) console.log('stuck at', stuckWhy);
if (never.length) console.log('NEVER RAN:', never);
if (throws.size) console.log('THREW:', Object.fromEntries(throws));
const low = expected.filter((l) => (hits.get(l) ?? 0) > 0 && (hits.get(l) ?? 0) < 20);
if (low.length) console.log('rarely ran (<20):', low.map((l) => `${l}=${hits.get(l)}`));
const missed: string[] = [];
for (const [t, ids] of offered) for (const id of ids) if (!seen.get(t)?.has(id)) missed.push(`${t} -> ${id}`);
console.log('choice prompts:', offered.size, missed.length ? { neverPicked: missed } : 'every option picked at least once');
