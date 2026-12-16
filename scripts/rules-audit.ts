// Rulebook audit: each check sets up a small board state and verifies that the engine follows
// a specific rule from the rulebook (core rules p.4–15, clarifications p.15–18, solo p.19).
// usage: npx tsx scripts/rules-audit.ts
import {
  newGame, debugAddToHand, endTurn, fightVillain, recruitHQ, recruitSidekick, recruitSupport, playCard, recover, canRecover,
  doSpecial, specialActions, mastermindStrength, unfreeze, randomSetup, resolvePrompt, resolveChoice, fightMastermind, teamOf, botStep, villainStrength,
  type GameState, type CardInst,
} from '../src/game/rules';
import { HERO_SETS } from '../src/game/heroes';
import { VILLAIN_GROUPS, HENCHMEN_GROUPS } from '../src/game/villains';
import { STARTERS, STRIKE, TWIST, BYSTANDER, SPECIAL_BYSTANDERS, WOUND, type CardDef } from '../src/game/cards';

const ALL: CardDef[] = [
  ...HERO_SETS.flatMap((s) => s.cards), ...STARTERS,
  ...[...VILLAIN_GROUPS, ...HENCHMEN_GROUPS].flatMap((g) => g.cards.map((c) => c.def)),
  STRIKE, TWIST, BYSTANDER, WOUND, ...SPECIAL_BYSTANDERS,
];
const def = (id: string): CardDef => { const d = ALL.find((c) => c.id === id); if (!d) throw new Error(`no card ${id}`); return d; };
const mk = (g: GameState, id: string): CardInst => { debugAddToHand(g, def(id)); return g.hand.pop()!; };
const pawn = STARTERS.find((s) => s.atk > 0)!.id;
const knight = STARTERS.find((s) => s.rec > 0)!.id;

/** A quiet board: no prompts, empty city, known hand, Villain Deck the test controls. */
function fresh(seed = 7, setup: Record<string, unknown> = {}): GameState {
  const g = newGame({ seed, hard: false, difficulty: 'rulebook', setup: { mastermind: 'rime', scheme: 's_water', heroes: ['paragon', 'nocturne', 'valkyr'], villains: ['frost'], henchmen: 'goons', ...setup } as never });
  g.pending = null; g.queue.length = 0;
  g.city = [null, null, null, null, null];
  g.hand = [mk(g, pawn), mk(g, pawn), mk(g, knight)];
  g.deck = Array.from({ length: 10 }, () => mk(g, pawn));
  g.discard = []; g.played = []; g.victory = []; g.ko = []; g.escaped = [];
  g.frozen = [false, false, false, false, false];
  g.atk = 0; g.rec = 0; g.hope = 0; g.actedThisTurn = false; g.healed = false; g.soloTuckDone = false;
  g.villainDeck = Array.from({ length: 6 }, () => mk(g, 'hx_goons'));
  g.events.length = 0;
  return g;
}
/** Answer prompts, logging titles, until the queue is idle. `pick` may choose; default = first option / first choice. */
function settle(g: GameState, pick?: (title: string, g: GameState) => number | string | null | undefined): string[] {
  const titles: string[] = [];
  for (let i = 0; i < 60 && g.pending; i += 1) {
    const p = g.pending;
    titles.push(p.title);
    const want = pick?.(p.title, g);
    if (p.choices) resolveChoice(g, (want as string | undefined) ?? p.choices[0]?.id ?? null);
    else resolvePrompt(g, want === null ? null : (want as number | undefined) ?? p.options[0]?.uid ?? null);
  }
  return titles;
}
const endAndStart = (g: GameState, pick?: Parameters<typeof settle>[1]) => { endTurn(g); return settle(g, pick); };

type Result = { rule: string; ok: boolean; detail: string };
const results: Result[] = [];
function check(rule: string, fn: () => string | true): void {
  try { const r = fn(); results.push({ rule, ok: r === true, detail: r === true ? '' : r }); }
  catch (e) { results.push({ rule, ok: false, detail: `threw ${(e as Error).message}` }); }
}

// ── Core turn rules ───────────────────────────────────────────────────────────
check('Villain enters the Sewers and pushes the others toward the Bridge (p.8)', () => {
  const g = fresh();
  g.city[0] = mk(g, 'hx_goons');
  g.villainDeck.push(mk(g, 'hx_hunter'));
  endAndStart(g);
  return g.city[0]?.def.id === 'hx_hunter' && g.city[1]?.def.id === 'hx_goons' || `city ${g.city.map((c) => c?.def.id)}`;
});

check('Escape order: KO an HQ Hero (cost ≤6), then discard for Bystanders, then the Escape effect, then the new Ambush (p.9)', () => {
  const g = fresh();
  for (let i = 0; i < 5; i += 1) g.city[i] = mk(g, 'hx_goons');
  g.city[4] = mk(g, 'sb_chrome'); // Escape: each player discards a Strength or Ranged Hero
  g.city[4]!.captured.push(mk(g, 'bystander'));
  const str = mk(g, 'pg_bulwark'); g.deck.push(str); // drawn into the new hand: a Strength Hero for Chrome's Escape
  g.villainDeck.push(mk(g, 'hx_hunter')); // Ambush: discard a card
  const titles = endAndStart(g, (t, gg) => (t.startsWith('Hostages') ? gg.pending!.options.find((c) => c !== str)?.uid : undefined));
  const order = ['Escape! KO an HQ Hero', 'Hostages lost — discard a card', 'Discard a Strength or Ranged Hero', 'Discard a card'];
  const seen = titles.filter((t) => order.includes(t));
  const hqOk = g.ko.some((c) => c.def.kind === 'hero');
  return (JSON.stringify(seen) === JSON.stringify(order) && hqOk && g.escaped.some((c) => c.def.id === 'sb_chrome')) || `prompts ${JSON.stringify(titles)}`;
});

check('Escape with Bystanders: only one discard, however many Bystanders (p.15)', () => {
  const g = fresh();
  for (let i = 0; i < 5; i += 1) g.city[i] = mk(g, 'hx_goons');
  g.city[4]!.captured.push(mk(g, 'bystander'), mk(g, 'bystander'), mk(g, 'bystander'));
  const titles = endAndStart(g);
  return titles.filter((t) => t.startsWith('Hostages')).length === 1 || `prompts ${JSON.stringify(titles)}`;
});

check('A Bystander from the Villain Deck is captured by the Villain closest to the Villain Deck (p.9)', () => {
  const g = fresh();
  g.city[2] = mk(g, 'hx_goons'); g.city[4] = mk(g, 'hx_hunter');
  g.villainDeck.push(mk(g, 'bystander'));
  endAndStart(g);
  return g.city[2]!.captured.length === 1 && g.city[4]!.captured.length === 0 || 'wrong captor';
});

check('…and by the Mastermind when the city is empty (p.9)', () => {
  const g = fresh();
  g.villainDeck.push(mk(g, 'bystander'));
  endAndStart(g);
  return g.mastermindHostages.length === 1 || 'no mastermind hostage';
});

check('Master Strike goes to the KO pile, then its effect happens (p.9)', () => {
  const g = fresh();
  g.villainDeck.push(mk(g, 'strike'));
  endAndStart(g);
  return g.ko.some((c) => c.def.kind === 'strike') || 'strike not in KO pile';
});

check('Fighting a Villain rescues its Bystanders and does its Fight effect (p.11)', () => {
  const g = fresh();
  g.city[2] = mk(g, 'hx_hunter'); // Fight: KO one of your Heroes, then draw a card
  g.city[2].captured.push(mk(g, 'by_anchor')); // Rescue: draw a card
  g.atk = 10; const hand0 = g.hand.length;
  fightVillain(g, 2); settle(g);
  const vp = g.victory.map((c) => c.def.id);
  return (vp.includes('hx_hunter') && vp.includes('by_anchor') && g.hand.length === hand0 - 1 + 2) || `victory ${vp} hand ${hand0}→${g.hand.length}`;
});

check('Mastermind: rescue its Bystanders, take one Tactic, win with none left (p.12)', () => {
  const g = fresh();
  g.mastermindHostages.push(mk(g, 'bystander'));
  g.tactics.splice(1); g.atk = 99; g.rec = 99;
  fightMastermind(g); settle(g);
  return (g.phase === 'won' && g.victory.some((c) => c.def.kind === 'bystander')) || `phase ${g.phase}`;
});

check('End of turn: discard hand and played cards, draw 6 (p.13)', () => {
  const g = fresh();
  playCard(g, g.hand[0].uid);
  endAndStart(g);
  return (g.hand.length === 6 && g.played.length === 0) || `hand ${g.hand.length}`;
});

// ── Recruiting ───────────────────────────────────────────────────────────────
check('Recruiting from HQ refills that space (p.12)', () => {
  const g = fresh(); g.rec = 20;
  const before = g.hq[0]; recruitHQ(g, 0);
  return (!!g.hq[0] && g.hq[0] !== before && g.discard.includes(before!)) || 'HQ not refilled';
});
check('Sidekick: recruit at most one per turn; Supports: no limit (p.15)', () => {
  const g = fresh(); g.rec = 20;
  const s1 = recruitSidekick(g), s2 = recruitSidekick(g), u1 = recruitSupport(g), u2 = recruitSupport(g);
  return (s1 && !s2 && u1 && u2) || `sidekick ${s1}/${s2} support ${u1}/${u2}`;
});

// ── Hope and Fear ────────────────────────────────────────────────────────────
check('Inspire Hope at 3 Hope overflows: draw a card, Hope goes to 2 (p.14)', () => {
  const g = fresh(); g.hope = 3; const h = g.hand.length;
  g.hand.push(mk(g, 'wf_core')); // You may Inspire Hope
  playCard(g, g.hand[g.hand.length - 1].uid); settle(g, () => 'yes');
  return (g.hope === 2 && g.hand.length === h + 1 - 0) || `hope ${g.hope} hand ${h}→${g.hand.length}`;
});
check('Fight Crime: once per turn, 3 Attack, never overflows (p.15)', () => {
  const g = fresh(); g.hope = 3; g.atk = 9; const h = g.hand.length;
  doSpecial(g, 'crime'); settle(g, () => 'hope');
  const again = specialActions(g).find((s) => s.id === 'crime')!.enabled;
  return (g.hope === 3 && g.hand.length === h && g.atk === 6 && !again) || `hope ${g.hope} hand ${g.hand.length} again ${again}`;
});
check('Reduce Hope never moves past 0 (p.18)', () => {
  const g = fresh(); g.hope = 1;
  g.villainDeck.push(mk(g, 'cr_bog')); // Ambush: Reduce Hope
  endAndStart(g);
  return g.hope === 0 || `hope ${g.hope}`;
});

// ── Wounds and healing ───────────────────────────────────────────────────────
check('Healing: KO all Wounds from hand only if you did not recruit or fight (p.16)', () => {
  const g = fresh(); g.hand.push(mk(g, 'wound'), mk(g, 'wound')); g.rec = 3;
  recruitSupport(g);
  const blocked = !canRecover(g);
  const g2 = fresh(); g2.hand.push(mk(g2, 'wound')); g2.atk = 9;
  const healed = recover(g2); const after = !fightVillain(g2, 0) && specialActions(g2).find((s) => s.id === 'crime')!.enabled === false;
  return (blocked && healed && after && !g2.hand.some((c) => c.def.kind === 'wound')) || `blocked ${blocked} healed ${healed} after ${after}`;
});
check('Fight Crime counts as fighting: no Healing afterwards (p.15)', () => {
  const g = fresh(); g.hand.push(mk(g, 'wound')); g.atk = 3;
  doSpecial(g, 'crime'); settle(g);
  return !canRecover(g) || 'could still heal';
});
check('Wound Deck empty: nobody gains a Wound (p.16)', () => {
  const g = fresh(); g.woundsLeft = 0;
  g.villainDeck.push(mk(g, 'fg_scorch')); // Ambush: reveal Covert or gain a Wound
  endAndStart(g);
  return ![...g.hand, ...g.discard, ...g.deck].some((c) => c.def.kind === 'wound') || 'gained a Wound';
});
check('Wounds are not Heroes: "KO one of your Heroes" cannot pick a Wound (p.16)', () => {
  const g = fresh(); g.hand.push(mk(g, 'wound'));
  g.city[2] = mk(g, 'hx_hunter'); g.atk = 10;
  fightVillain(g, 2);
  const opts = g.pending?.options ?? [];
  return (opts.length > 0 && !opts.some((c) => c.def.kind === 'wound')) || `options ${opts.map((c) => c.def.id)}`;
});

// ── "Your Heroes", revealing, superpowers ────────────────────────────────────
check('"Your Heroes" = hand + played this turn, not discard or deck (p.17)', () => {
  const g = fresh(); g.discard.push(mk(g, 'pg_bulwark'));
  playCard(g, g.hand[0].uid);
  g.city[2] = mk(g, 'hx_hunter'); g.atk = 10;
  fightVillain(g, 2);
  const opts = g.pending?.options ?? [];
  const pool = new Set([...g.hand, ...g.played]);
  return (opts.length > 0 && opts.every((c) => pool.has(c))) || `options include ${opts.filter((c) => !pool.has(c)).map((c) => c.def.id)}`;
});
/** Make a Rime Tactic the only one left, then fight it. */
function fightTactic(g: GameState, id: string): void {
  const t = g.mastermind.tactics.find((x) => x.id === id)!;
  debugAddToHand(g, t as never); g.tactics = [g.hand.pop()!]; g.atk += 99; g.rec += 99;
  fightMastermind(g); settle(g);
}
const woundsOwned = (g: GameState) => [...g.hand, ...g.discard, ...g.deck].filter((c) => c.def.kind === 'wound').length;
check('Reveal counts a card already played this turn (p.17)', () => {
  const g = fresh();
  const ranged = HERO_SETS.flatMap((s) => s.cards).find((c) => c.faction === 'ranged' && !c.text.includes(':') && c.rarity === 'common')
    ?? HERO_SETS.flatMap((s) => s.cards).find((c) => c.faction === 'ranged')!;
  const r = mk(g, ranged.id); g.hand.push(r); playCard(g, r.uid); settle(g, () => null);
  g.hand = g.hand.filter((c) => !(c.def.kind === 'hero' && c.def.faction === 'ranged'));
  fightTactic(g, 't_rm_rifle'); // Reveal a Ranged Hero or gain a Wound
  return woundsOwned(g) === 0 || 'gained a Wound despite a played Ranged Hero';
});
check('Superpower needs ANOTHER card of that class played earlier this turn (p.10)', () => {
  const g = fresh();
  const last = mk(g, 'pg_last'); g.hand.push(last);
  playCard(g, last.uid); settle(g);
  const lone = g.events.filter((e) => e.type === 'play').pop() as { power: boolean } | undefined;
  const g2 = fresh(); const a = mk(g2, 'pg_bulwark'); const b = mk(g2, 'pg_last'); g2.hand.push(a, b);
  playCard(g2, a.uid); settle(g2); playCard(g2, b.uid); settle(g2);
  const paired = g2.events.filter((e) => e.type === 'play').pop() as { power: boolean } | undefined;
  return (lone?.power === false && paired?.power === true) || `lone ${lone?.power} paired ${paired?.power}`;
});
check('Morph copy takes on the copied card\'s Hero Class and Team (p.17)', () => {
  const g = fresh();
  const src = mk(g, 'pg_bulwark'); const m = mk(g, 'mm_morph'); g.hand.push(src, m);
  playCard(g, src.uid); settle(g); playCard(g, m.uid); settle(g);
  return (m.classAs === 'strength' && teamOf(m) === teamOf(src)) || `class ${m.classAs} team ${teamOf(m)} vs ${teamOf(src)}`;
});

// ── Clarifications ───────────────────────────────────────────────────────────
check('A Villain entering the city through an effect still does its Ambush (p.18)', () => {
  const g = fresh(); g.hope = 2;
  g.city[0] = mk(g, 'cr_bog'); g.atk = 20;
  fightVillain(g, 0); settle(g);
  return (g.hope === 1 && g.city.some((c) => c?.def.id === 'cr_bog')) || `hope ${g.hope} city ${g.city.map((c) => c?.def.id)}`;
});
check('Escaping with a captured Hero: Hero stays in the Escape Pile, no discard (p.18)', () => {
  const g = fresh();
  for (let i = 0; i < 5; i += 1) g.city[i] = mk(g, 'hx_goons');
  g.city[4] = mk(g, 'mc_leech'); const hero = mk(g, 'pg_bulwark'); g.city[4].captured.push(hero);
  const titles = endAndStart(g);
  return (g.escaped.includes(hero) && !g.ko.includes(hero) && !titles.some((t) => t.startsWith('Hostages'))) || `escaped ${g.escaped.includes(hero)} prompts ${titles}`;
});
check('Steel Bulwark can be revealed after it was played this turn (p.17 "Revealing a Card")', () => {
  const g = fresh(); const b = mk(g, 'pg_bulwark'); g.hand.push(b);
  playCard(g, b.uid); settle(g);
  const by = g.bystanderDeck.length;
  fightTactic(g, 't_rm_rifle'); // no Ranged Hero: would gain a Wound
  return (woundsOwned(g) === 0 && g.bystanderDeck.length === by - 1) || `wounds ${woundsOwned(g)} rescued ${by - g.bystanderDeck.length}`;
});
check('Extra turn from Into the Slipstream: no Villain card that turn (p.17 + card text)', () => {
  const g = fresh(); g.extraTurnPending = true;
  const vd = g.villainDeck.length;
  endAndStart(g);
  return g.villainDeck.length === vd || 'villain card was played';
});
check('Solo: extra Twist effect tucks one HQ Hero once per turn, even after several Twists (p.19)', () => {
  const g = fresh();
  g.villainDeck.push(mk(g, 'twist'));
  const titles = endAndStart(g);
  return titles.filter((t) => t.startsWith('Solo Twist')).length === 1 || `prompts ${titles}`;
});
check('Solo setup: 1 Bystander, 5 Strikes, 2 Henchmen in deck, 2 more in the city (p.19)', () => {
  const g = newGame({ seed: 3, hard: false, difficulty: 'rulebook', setup: { mastermind: 'rime', scheme: 's_water', heroes: ['paragon', 'nocturne', 'valkyr'], villains: ['frost'], henchmen: 'goons' } as never });
  const all = [...g.villainDeck, ...g.city.filter(Boolean) as CardInst[], ...g.ko, ...g.escaped, ...g.mastermindHostages, ...g.city.flatMap((c) => c?.captured ?? [])];
  const n = (k: string) => all.filter((c) => c.def.kind === k || c.def.id === k).length;
  return (n('strike') === 5 && n('hx_goons') === 4 && n('bystander') === 1) || `strikes ${n('strike')} goons ${n('hx_goons')} bystanders ${n('bystander')}`;
});

// ── Card-text conditions (full card audit) ──────────────────────────────────
check('Cudgel Swing: a Hero KO\'d from the HQ by an escape counts as "entered the KO pile this turn"', () => {
  const g = fresh();
  g.city = [mk(g, 'hx_goons'), mk(g, 'hx_goons'), mk(g, 'hx_goons'), mk(g, 'hx_goons'), mk(g, 'hx_goons')];
  endAndStart(g);
  const hqKOd = g.koThisTurn.filter((c) => c.def.kind === 'hero').length;
  if (!hqKOd) return 'no HQ Hero was recorded as KO\'d this turn';
  const mace = mk(g, 'tl_mace'); g.hand.push(mace);
  const before = g.atk; playCard(g, mace.uid); settle(g);
  return g.atk - before === 4 || `Cudgel Swing gave +${g.atk - before}, expected +4`;
});
check('Swarm Trooper counts only OTHER Swarm Troopers in your Victory Pile (Raid the Lair)', () => {
  const g = fresh();
  const a = mk(g, 'hx_swarm'); const b = mk(g, 'hx_swarm');
  g.victory = [a, b];
  const s = villainStrength(g, a, -1);
  return s === 3 || `strength ${s}, expected 3 (2 + 1 other)`;
});
check('Morph takes on the copied Hero\'s cost (Solar Gaze counts costs 5+, rulebook p.16)', () => {
  const g = fresh();
  const morph = mk(g, 'mm_morph'); const gaze = mk(g, 'pg_gaze');
  g.hand.push(morph, gaze);
  playCard(g, g.hand[0].uid); settle(g);
  playCard(g, morph.uid); settle(g);
  const before = g.atk; playCard(g, gaze.uid); settle(g);
  return g.atk - before === 3 || `Solar Gaze gave +${g.atk - before}, expected +3 (Morph copied a 0-cost card)`;
});

check('Commander Rime: +3 Attack only while a frozen Hero is in the HQ (thaw or leaving the HQ ends it)', () => {
  const g = fresh();
  const base = g.mastermind.strength + (g.settings.mods?.mmStrength ?? 0);
  if (mastermindStrength(g) !== base) return `no frozen Heroes: ${mastermindStrength(g)}, expected ${base}`;
  g.frozen[2] = true;
  if (mastermindStrength(g) !== base + 3) return `one frozen: ${mastermindStrength(g)}, expected ${base + 3}`;
  g.atk = 5; unfreeze(g, 2); settle(g);
  if (mastermindStrength(g) !== base) return `after thaw: ${mastermindStrength(g)}, expected ${base}`;
  // A frozen Hero KO'd from the HQ by an escaping Villain takes the bonus with it.
  g.frozen[0] = true;
  const frozenHero = g.hq[0]!;
  g.city = [mk(g, 'hx_goons'), mk(g, 'hx_goons'), mk(g, 'hx_goons'), mk(g, 'hx_goons'), mk(g, 'hx_goons')];
  endAndStart(g, (title) => (title.startsWith('Escape') ? frozenHero.uid : undefined));
  if (!g.ko.includes(frozenHero)) return 'the frozen Hero was not KO\'d by the escape';
  return mastermindStrength(g) === base || `after the frozen Hero left the HQ: ${mastermindStrength(g)}, expected ${base}`;
});

// ── a few hundred bot turns must never break these invariants ────────────────
check('Invariant over 300 games: Wounds gained never exceed the 30-card Wound Deck', () => {
  for (let s = 1; s <= 300; s += 1) {
    const g = newGame({ seed: s, hard: false, difficulty: 'rulebook', setup: randomSetup(s) });
    let guard = 0; while (botStep(g) && guard++ < 6000) {}
    if (g.stats.wounds > 30 || g.woundsLeft < 0) return `seed ${s}: ${g.stats.wounds} wounds`;
    if (g.city.some((c) => c && villainStrength(g, c) < 0)) return `seed ${s}: negative strength`;
  }
  return true;
});

const bad = results.filter((r) => !r.ok);
for (const r of results) console.log(`${r.ok ? 'PASS' : 'FAIL'}  ${r.rule}${r.ok ? '' : `\n      ${r.detail}`}`);
console.log(`\n${results.length - bad.length}/${results.length} rules pass`);
process.exit(bad.length ? 1 : 0);
