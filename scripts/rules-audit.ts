// Rulebook audit: each check sets up a small board state and verifies that the engine follows
// a specific rule from the rulebook (core rules p.4–15, clarifications p.15–18, solo p.19).
// usage: npx tsx scripts/rules-audit.ts
import {
  newGame, debugAddToHand, endTurn, fightVillain, recruitHQ, recruitSidekick, recruitSupport, playCard, recover, canRecover,
  doSpecial, specialActions, mastermindStrength, unfreeze, randomSetup, resolvePrompt, resolveChoice, fightMastermind, teamOf, botStep, villainStrength,
  standings, totalVP, type GameState, type CardInst, type Seat,
} from '../src/game/rules';
import { MASTERMINDS } from '../src/game/masterminds';
import { HERO_SETS } from '../src/game/heroes';
import { VILLAIN_GROUPS, HENCHMEN_GROUPS } from '../src/game/villains';
import { STARTERS, STRIKE, TWIST, BYSTANDER, SPECIAL_BYSTANDERS, WOUND, type CardDef } from '../src/game/cards';

const ALL: CardDef[] = [
  ...HERO_SETS.flatMap((s) => s.cards), ...STARTERS,
  ...[...VILLAIN_GROUPS, ...HENCHMEN_GROUPS].flatMap((g) => g.cards.map((c) => c.def)),
  STRIKE, TWIST, BYSTANDER, WOUND, ...SPECIAL_BYSTANDERS,
];
ALL.push(...MASTERMINDS.flatMap((m) => m.tactics));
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


// ── Multiplayer (2–3 players, competitive VP) ─────────────────────────────────
const SEATS: Seat[] = [{ name: 'You', ai: false }, { name: 'Rival A', ai: true }, { name: 'Rival B', ai: true }];
/** Like fresh(), for n players: seat 0's turn, every seat with a known 3-card hand and 10-card deck. */
function freshMulti(n: number, seed = 7, setup: Record<string, unknown> = {}): GameState {
  const g = newGame({ seed, hard: false, difficulty: 'rulebook', players: SEATS.slice(0, n), setup: { mastermind: 'rime', scheme: 's_water', heroes: ['paragon', 'nocturne', 'valkyr'], villains: ['frost'], henchmen: 'goons', ...setup } as never });
  g.pending = null; g.queue.length = 0;
  g.city = [null, null, null, null, null];
  for (let i = 0; i < n; i += 1) {
    g.who = i;
    g.hand = [mk(g, pawn), mk(g, pawn), mk(g, knight)];
    g.deck = Array.from({ length: 10 }, () => mk(g, pawn));
    g.discard = []; g.played = []; g.victory = [];
  }
  g.cur = g.who = 0; g.dir = 1;
  g.ko = []; g.escaped = []; g.frozen = [false, false, false, false, false];
  g.atk = 0; g.rec = 0; g.hope = 0; g.actedThisTurn = false; g.healed = false;
  g.villainDeck = Array.from({ length: 6 }, () => mk(g, 'hx_goons'));
  g.events.length = 0;
  return g;
}
const wounds = (g: GameState, i: number) => [...g.players[i].hand, ...g.players[i].discard, ...g.players[i].deck].filter((c) => c.def.kind === 'wound').length;

check('3 players setup: 3 Villain Groups, 10 Henchmen, 8 Bystanders, 5 Heroes, own 12-card decks, no solo Henchmen in the city (p.5–7)', () => {
  const g = newGame({ seed: 3, hard: false, difficulty: 'rulebook', players: SEATS });
  if (g.setup.villains.length !== 3) return `villain groups ${g.setup.villains.length}`;
  if (g.setup.heroes.length !== 5) return `heroes ${g.setup.heroes.length}`;
  const vcards = [...g.villainDeck, ...g.city.filter((c): c is CardInst => !!c)];
  const captured = [...g.city.flatMap((c) => c?.captured ?? []), ...g.mastermindHostages];
  const hench = vcards.filter((c) => c.def.kind === 'villain' && c.def.henchman).length;
  const bys = [...vcards, ...captured].filter((c) => c.def.kind === 'bystander').length;
  if (hench !== 10) return `henchmen ${hench}`;
  if (bys !== 8) return `bystanders ${bys}`;
  if (g.city.filter(Boolean).length > 1) return 'solo Henchmen entered the city';
  for (const p of g.players) if (p.hand.length + p.deck.length !== 12 || p.hand.length !== 6) return `${p.name}: hand ${p.hand.length}, deck ${p.deck.length}`;
  const g2 = newGame({ seed: 3, hard: false, difficulty: 'rulebook', players: SEATS.slice(0, 2) });
  const b2 = [...g2.villainDeck, ...g2.city.filter((c): c is CardInst => !!c), ...g2.city.flatMap((c) => c?.captured ?? []), ...g2.mastermindHostages].filter((c) => c.def.kind === 'bystander').length;
  return (g2.setup.villains.length === 2 && b2 === 2) || `2 players: ${g2.setup.villains.length} groups, ${b2} bystanders`;
});
check('A random player goes first; turns pass clockwise and each player draws their own new hand (p.7)', () => {
  const firsts = new Set<number>();
  for (let s = 1; s <= 30; s += 1) firsts.add(newGame({ seed: s, hard: false, players: SEATS }).cur);
  if (firsts.size !== 3) return `first seats seen: ${[...firsts]}`;
  const g = freshMulti(3);
  const v0 = g.villainDeck.length;
  endAndStart(g);
  if (g.cur !== 1 || g.who !== 1) return `after seat 0: cur ${g.cur}, who ${g.who}`;
  if (g.players[0].hand.length !== 6) return `seat 0 drew ${g.players[0].hand.length}`;
  if (g.players[1].hand.length !== 3) return 'seat 1 hand changed before its own turn ended';
  if (g.villainDeck.length !== v0 - 1) return 'no Villain card at the start of seat 1\'s turn';
  endAndStart(g); endAndStart(g);
  return g.cur === 0 || `after a round: cur ${g.cur}`;
});
check('Escape with Bystanders: each player discards one card (p.8)', () => {
  const g = freshMulti(3);
  const v = mk(g, 'hx_goons'); v.captured.push(mk(g, 'bystander'));
  g.city = [mk(g, 'hx_goons'), mk(g, 'hx_goons'), mk(g, 'hx_goons'), mk(g, 'hx_goons'), v];
  const seats: number[] = [];
  endAndStart(g, (title, gg) => { if (title.startsWith('Hostages')) seats.push(gg.pending!.player!); return undefined; });
  return seats.join() === '1,2,0' || `discard prompts went to seats ${seats.join()}`;
});
check('"Each other player" (Trapdoor Surprise): the rivals gain Wounds, the fighter does not (p.8)', () => {
  const g = freshMulti(3, 7, { mastermind: 'rictus' });
  g.tactics = [mk(g, 't_rx_trapdoor')];
  g.hope = -2; g.atk = 30;
  fightMastermind(g); settle(g);
  return (wounds(g, 0) === 0 && wounds(g, 1) === 1 && wounds(g, 2) === 1) || `wounds ${[0, 1, 2].map((i) => wounds(g, i))}`;
});
check('"Each player" Ambush (Scorch): every player without a Covert Hero gains a Wound', () => {
  const g = freshMulti(3);
  g.villainDeck.push(mk(g, 'fg_scorch'));
  endAndStart(g);
  return [0, 1, 2].every((i) => wounds(g, i) === 1) || `wounds ${[0, 1, 2].map((i) => wounds(g, i))}`;
});
check('Riposte: the new Master Strike hits every player except the one who fought the Tactic', () => {
  const g = freshMulti(3, 7, { mastermind: 'vane' });
  g.tactics = [mk(g, 't_vn_riposte')];
  g.atk = 30;
  for (let i = 0; i < 3; i += 1) g.players[i].hand = [mk(g, pawn)];
  g.who = 0;
  fightMastermind(g); settle(g, () => null);
  return (wounds(g, 0) === 0 && wounds(g, 1) === 1 && wounds(g, 2) === 1) || `wounds ${[0, 1, 2].map((i) => wounds(g, i))}`;
});
check('Turn the World Around reverses turn order with 3 players, not with 2', () => {
  const g = freshMulti(3);
  g.hand.push(mk(g, 'mr_flip'));
  playCard(g, g.hand[g.hand.length - 1].uid); settle(g);
  endAndStart(g);
  if (g.cur !== 2) return `3 players: next seat ${g.cur}`;
  const g2 = freshMulti(2);
  g2.hand.push(mk(g2, 'mr_flip'));
  playCard(g2, g2.hand[g2.hand.length - 1].uid); settle(g2);
  return g2.dir === 1 || '2 players: direction changed';
});
check('Surgery Ward can KO a Wound from a rival\'s discard pile', () => {
  const g = freshMulti(2);
  const w = mk(g, 'wound'); g.players[1].discard.push(w);
  g.hand.push(mk(g, 'wf_hardlight'));
  playCard(g, g.hand[g.hand.length - 1].uid);
  settle(g, (title, gg) => (gg.pending?.choices ? 'medic' : w.uid));
  return g.ko.includes(w) && !g.players[1].discard.includes(w) || 'the rival\'s Wound was not KO\'d';
});
check('Relic: one Hero per player, the fighter decides who gains each', () => {
  const g = freshMulti(3);
  const r = mk(g, 'mc_relic'); g.city[2] = r; g.atk = 20;
  fightVillain(g, 2); settle(g, (title, gg) => gg.pending?.choices?.[gg.pending.choices.length - 1]?.id);
  const got = g.players.map((p) => p.discard.filter((c) => c.def.kind === 'hero' && c.def.faction !== 'basic').length);
  return got.join() === '1,1,1' || `heroes gained ${got}`;
});
check('Last Tactic: victory is assured, the fighter finishes the turn, then the most VP wins (p.13)', () => {
  const g = freshMulti(3, 7, { mastermind: 'rime' });
  g.tactics = [mk(g, 't_rm_ledger')]; g.atk = 30;
  g.players[2].victory.push(mk(g, 'hx_goons'), mk(g, 'hx_goons'), mk(g, 'hx_goons'), mk(g, 'hx_goons'));
  fightMastermind(g); settle(g);
  if (g.phase !== 'main' || !g.victoryAssured) return `phase ${g.phase} right after the last Tactic`;
  g.city[0] = mk(g, 'hx_goons');
  if (!fightVillain(g, 0)) return 'could not keep fighting after the last Tactic';
  endAndStart(g);
  if (g.phase !== 'won') return `phase ${g.phase} at end of turn`;
  const st = standings(g);
  return (st[0].seat === 0 && st[0].vp === totalVP(g, 0)) || `standings ${JSON.stringify(st.map((r) => [r.seat, r.vp, r.place]))}`;
});
check('Equal VP: fewer Wounds places higher (house tiebreak), still equal = shared place', () => {
  const g = freshMulti(3);
  for (let i = 0; i < 3; i += 1) g.players[i].victory.push(mk(g, 'hx_goons'));
  g.players[1].discard.push(mk(g, 'wound'));
  const st = standings(g);
  return (st[2].seat === 1 && st[0].place === 1 && st[1].place === 1 && st[2].place === 3) || JSON.stringify(st.map((r) => [r.seat, r.place]));
});
check('Multiplayer: a deck running out is a tie between good and evil, not a loss (p.13)', () => {
  const g = freshMulti(2);
  g.villainDeck = [mk(g, 'hx_goons')];
  endAndStart(g);
  endAndStart(g);
  return g.phase === 'tie' || `phase ${g.phase}`;
});
check('Final Blow option: after the last Tactic the Mastermind card itself must be fought (p.19)', () => {
  const g = newGame({ seed: 7, hard: false, difficulty: 'rulebook', players: SEATS.slice(0, 2), finalBlow: true });
  settle(g, () => null);
  g.who = g.cur;
  g.tactics = [mk(g, 't_rm_ledger')]; g.atk = 99; g.healed = false; g.minions = [];
  fightMastermind(g); settle(g);
  if (g.victoryAssured) return 'victory assured before the Final Blow';
  fightMastermind(g); settle(g);
  return (g.victoryAssured && g.victory.some((c) => c.def.kind === 'mastermind')) || 'the Mastermind card did not reach the Victory Pile';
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

check('Invariant over 400 multiplayer games: no stuck turns, Wounds within the 30-card deck, every card in exactly one place', () => {
  for (let s = 1; s <= 400; s += 1) {
    const n = 2 + (s % 2);
    const g = newGame({ seed: s, hard: s % 5 === 0, difficulty: s % 3 ? 'normal' : 'rulebook', setup: s % 4 ? randomSetup(s) : undefined, players: SEATS.slice(0, n), finalBlow: s % 7 === 0 });
    let guard = 0; while (botStep(g) && guard++ < 20000) {}
    if (g.phase === 'main') return `seed ${s}: stuck at ${g.pending?.title ?? 'queue'}`;
    const total = g.players.reduce((a, p) => a + p.stats.wounds, 0);
    if (total > 30 || g.woundsLeft < 0) return `seed ${s}: ${total} wounds`;
    const seen = new Set<number>();
    const piles = [...g.players.flatMap((p) => [p.deck, p.hand, p.discard, p.played, p.victory]), g.ko, g.escaped, g.villainDeck, g.heroDeck, g.bystanderDeck, g.tactics, g.minions, g.mastermindHostages, g.removed,
      g.hq.filter((c): c is CardInst => !!c), g.city.filter((c): c is CardInst => !!c), g.city.flatMap((c) => c?.captured ?? [])];
    for (const pile of piles) for (const c of pile) { if (seen.has(c.uid)) return `seed ${s}: ${c.def.name} is in two places`; seen.add(c.uid); }
  }
  return true;
});

check('Name the Mark (house rule): a hit goes to the bottom, a miss stays on top', () => {
  const g = fresh();
  const cheap = mk(g, pawn); const pricey = mk(g, 'pg_gaze');
  g.deck = [mk(g, pawn), mk(g, pawn), pricey, cheap]; // top = cheap (cost 0), next = pricey (cost 5)
  const a = mk(g, 'fl_mark'); const b = mk(g, 'fl_mark'); const c = mk(g, 'fl_mark'); g.hand.push(a, b, c);
  // hit: +2 Attack and the revealed card goes to the bottom
  let atk0 = g.atk;
  playCard(g, a.uid); settle(g, () => '0');
  if (g.atk - atk0 !== a.def.atk + 2) return `hit gave +${g.atk - atk0}`;
  if (g.deck[0] !== cheap) return 'hit card not moved to the bottom';
  if (g.deck[g.deck.length - 1] !== pricey) return 'new top card is not the next one';
  // miss: no bonus and the revealed card stays on top
  atk0 = g.atk;
  playCard(g, b.uid); settle(g, () => '0');
  if (g.atk - atk0 !== b.def.atk) return `miss gave +${g.atk - atk0}`;
  if (g.deck[g.deck.length - 1] !== pricey) return 'missed card left the top of the deck';
  // the next copy can name the known top card: hit, then it goes to the bottom
  atk0 = g.atk;
  playCard(g, c.uid); settle(g, () => '5');
  if (g.atk - atk0 !== c.def.atk + 2) return `known-top hit gave +${g.atk - atk0}`;
  if (g.deck[0] !== pricey) return 'second hit not moved to the bottom';
  return true;
});

check('Raid the Lair: fight a Henchman from any Victory Pile — a rival\'s moves into yours with its VP (card text)', () => {
  const g = freshMulti(3);
  g.who = 2; const goon = mk(g, 'hx_goons'); g.victory.push(goon); g.who = 0;
  const vp2 = totalVP(g, 2), vp0 = totalVP(g, 0);
  const lair = mk(g, 'sr_lair'); g.hand.push(lair);
  playCard(g, lair.uid); settle(g);
  const sp = specialActions(g).find((x) => x.id === 'lair');
  if (!sp?.enabled) return 'Raid the Lair not offered with a rival\'s Henchman in reach';
  const offered: number[] = [];
  doSpecial(g, 'lair');
  settle(g, (title, gg) => { if (title === 'Raid the Lair') { offered.push(...gg.pending!.options.map((o) => o.uid)); return goon.uid; } return undefined; });
  if (!offered.includes(goon.uid)) return 'rival\'s Henchman not among the options';
  if (!g.players[0].victory.includes(goon) || g.players[2].victory.includes(goon)) return 'Henchman did not move to your Victory Pile';
  if (totalVP(g, 0) - vp0 !== vp2 - totalVP(g, 2) || totalVP(g, 0) <= vp0) return `VP did not move (you ${vp0}→${totalVP(g, 0)}, rival ${vp2}→${totalVP(g, 2)})`;
  if (totalVP(g, 2) >= vp2) return 'rival kept the VP';
  if (specialActions(g).find((x) => x.id === 'lair')) return 'usable more than once this turn';
  return true;
});

const bad = results.filter((r) => !r.ok);
for (const r of results) console.log(`${r.ok ? 'PASS' : 'FAIL'}  ${r.rule}${r.ok ? '' : `\n      ${r.detail}`}`);
console.log(`\n${results.length - bad.length}/${results.length} rules pass`);
process.exit(bad.length ? 1 : 0);
