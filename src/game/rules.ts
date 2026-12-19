// Neon Vigil rules engine — solo mode per the supplied rulebook, with the full core-set card
// mechanics (Hope/Fear, Transform, Fight Crime, Schemes, Masterminds) reimplemented.
import {
  BYSTANDER, CLASSES, SIDEKICK, SPECIAL_BYSTANDERS, STARTERS, STRIKE, SUPPORT, TWIST, WOUND, BANK, BRIDGE, STREETS, CITY_NAMES, TEAM_INFO, FACTION_INFO,
  type CardDef, type Faction, type HeroClass, type HeroDef, type MastermindDef, type SchemeDef, type SimpleDef, type Team, type VillainDef,
  cardCost, hasAttackIcon, hasRecruitIcon, plainText,
} from './cards';
import { HERO_SETS, HEROES_BY_ID, heroSet } from './heroes';
import { HENCHMEN_GROUPS, VILLAIN_GROUPS, VIROLOGIST, villainGroup } from './villains';
import { MASTERMINDS, SCHEMES, mastermind as mastermindDef, scheme as schemeDef } from './masterminds';
import { createSeededRandom } from '../utils/random';
import './applyText';

export interface CardInst {
  uid: number;
  def: CardDef;
  captured: CardInst[];
  /** Hexed Swine / Corrupted Bodyguard standing beside the Mastermind. */
  minion?: 'swine' | 'bodyguard';
  /** Hero Class chosen for this turn (Thoughtsense / Morph). */
  classAs?: HeroClass;
  /** Team taken on for this turn (Morph copies). */
  teamAs?: Team;
  /** Cost taken on by a copy effect (Morph) until end of turn. */
  costAs?: number;
  /** Transformed away this turn: still counts as played, leaves the game at end of turn. */
  gone?: boolean;
  /** Set aside: returns to hand with the next hand. */
  aside?: boolean;
}

/** 'tie': a deck ran out in a multiplayer game — good and evil tie, and the most VP still wins (rulebook p.13). */
export type Phase = 'main' | 'won' | 'lost' | 'tie';

export interface Choice { id: string; label: string }

export interface Prompt {
  title: string;
  detail: string;
  options: CardInst[];
  choices?: Choice[];
  optional: boolean;
  onPick: (card: CardInst | null) => void;
  onChoice?: (id: string | null) => void;
  /** Seat that makes this decision (set by ask from g.who). */
  player?: number;
}

export type GameEvent = (
  | { type: 'turn'; turn: number }
  | { type: 'reveal'; uid: number; kind: CardDef['kind'] }
  | { type: 'enter'; uid: number }
  | { type: 'escape'; uid: number }
  | { type: 'capture'; uid: number; by: number | null }
  | { type: 'strike'; safe: boolean }
  | { type: 'twist'; n: number }
  | { type: 'wound'; uid: number }
  | { type: 'play'; uid: number; power: boolean }
  | { type: 'defeat'; uid: number; cityIndex: number }
  | { type: 'rescue'; uid: number }
  | { type: 'recruit'; uid: number; from: 'hq' | 'support' | 'sidekick'; hqIndex: number }
  | { type: 'hqKO'; uid: number; hqIndex: number }
  | { type: 'draw'; count: number }
  | { type: 'ko'; uid: number }
  | { type: 'mastermind'; tactic: number; remaining: number }
  | { type: 'heal'; count: number }
  | { type: 'shuffle' }
  | { type: 'endTurn' }
  | { type: 'hope'; value: number }
  | { type: 'transform'; uid: number; into: number }
  | { type: 'freeze'; slots: number[] }
  | { type: 'thaw'; index: number }
  | { type: 'note'; text: string }
  | { type: 'won' }
  | { type: 'tie' }
  | { type: 'lost'; reason: string }
  | { type: 'seat'; player: number }) & { /** Player the event happened to (stamped by emit). */ who?: number };

export interface Setup {
  mastermind: string;
  epic: boolean;
  scheme: string;
  heroes: string[];
  villains: string[];
  henchmen: string;
}

/** Balance knobs layered over the rulebook. */
export interface Mods { mmStrength?: number; strikes?: number; hand?: number; startTactics?: number; twists?: number; reckoningEscapes?: number }

/**
 * Normal difficulty, tuned by headless simulation (scripts/sim.ts): the rulebook solo game
 * won ~18% of bot games. Mastermind −3 Strength brings that to ~43%; The Reckoning's
 * escape limit was written for multiplayer (3 per player), so solo uses 5.
 */
export const NORMAL_MODS: Mods = { mmStrength: -3, reckoningEscapes: 5 };

export type AiStyle = 'hero' | 'balanced' | 'hunter';

/** One seat at the table. Seat 0 is the human on this device. */
export interface Seat { name: string; ai: boolean; style?: AiStyle }

export interface PlayerStats { defeated: number; recruited: number; rescued: number; koed: number; wounds: number }

/** Everything that belongs to one player rather than to the shared table. */
export interface PlayerState {
  id: number;
  name: string;
  ai: boolean;
  style: AiStyle;
  deck: CardInst[];
  hand: CardInst[];
  discard: CardInst[];
  played: CardInst[];
  victory: CardInst[];
  stats: PlayerStats;
  /** Steel Bulwark used this turn (once per turn, per player). */
  bulwarkUsed: boolean;
  /** Extra cards in this player's next hand. */
  extraDraw: number;
}

/** Fields of GameState that read and write the piles of g.players[g.who]. */
export const PLAYER_KEYS = ['deck', 'hand', 'discard', 'played', 'victory', 'stats', 'bulwarkUsed', 'extraDraw'] as const;

export interface Settings {
  /** Seats in turn order; omitted = one human (solo). Seat 0 is always the human. */
  players?: Seat[];
  /** Optional "Final Blow" rule (rulebook p.19): after the last Tactic, the Mastermind card itself must be fought. */
  finalBlow?: boolean;
  /** Epic Mastermind side. */
  hard: boolean;
  seed: number;
  setup?: Partial<Setup>;
  /** 'normal' (default) applies NORMAL_MODS; 'rulebook' plays the printed rules unchanged. */
  difficulty?: 'normal' | 'rulebook';
  /** Explicit balance modifiers; overrides the difficulty preset. */
  mods?: Mods;
}

export interface SchemeState {
  counter: number;
  tornado: number;
  insurgents: CardInst[];
  aside: CardInst | null;
  blockMM: boolean;
  captured: number;
}

export interface GameState {
  settings: Settings;
  setup: Setup;
  rng: () => number;
  mastermind: MastermindDef;
  scheme: SchemeState;
  schemeDef: SchemeDef;
  turn: number;
  phase: Phase;
  /** All players; seat 0 is the human on this device. */
  players: PlayerState[];
  /** Seat whose turn it is. */
  cur: number;
  /** Seat that card effects currently act on ("you"): equals cur except while resolving "each player" effects. */
  who: number;
  /** Turn order direction: +1 clockwise, −1 after a Mirror Flip. */
  dir: 1 | -1;
  /** Seat skipped by "each player" effects (Riposte's Strike spares the fighter); −1 = none. */
  exempt: number;
  /** Multiplayer: the last Tactic fell — evil can no longer win; the game ends after this turn (rulebook p.13). */
  victoryAssured: boolean;
  // The fields below up to `stats` (and bulwarkUsed / extraDraw) are accessors onto g.players[g.who].
  deck: CardInst[];
  hand: CardInst[];
  discard: CardInst[];
  played: CardInst[];
  victory: CardInst[];
  ko: CardInst[];
  removed: CardInst[];
  hq: (CardInst | null)[];
  frozen: boolean[];
  city: (CardInst | null)[];
  escaped: CardInst[];
  villainDeck: CardInst[];
  heroDeck: CardInst[];
  bystanderDeck: CardInst[];
  tactics: CardInst[];
  minions: CardInst[];
  mastermindHostages: CardInst[];
  supportLeft: number;
  /** Wound Deck: 30 cards; when it runs out, nobody gains Wounds (rulebook p.16). */
  woundsLeft: number;
  sidekickLeft: number;
  atk: number;
  rec: number;
  seaAtk: number;
  hope: number;
  twists: number;
  twistTotal: number;
  maxTwists: number;
  escapedBystanders: number;
  koBystanders: number;
  laborDue: number;
  // turn flags
  actedThisTurn: boolean;
  /** Healed this turn: no recruiting or fighting for the rest of it. */
  healed: boolean;
  sidekickUsed: boolean;
  fightCrimeUsed: boolean;
  inverted: boolean;
  blankNext: boolean;
  recruitTop: boolean;
  bulwarkUsed: boolean;
  soloTuckDone: boolean;
  lair: boolean;
  convert: boolean;
  hookDraw: number;
  hookRec: number;
  drawnThisTurn: number;
  extraDraw: number;
  koThisTurn: CardInst[];
  extraTurnTaken: boolean;
  extraTurnPending: boolean;
  endAfterTurn: '' | 'villain' | 'hero';
  pending: Prompt | null;
  queue: (() => void)[];
  scopes: (() => void)[][];
  events: GameEvent[];
  log: string[];
  lossReason: string;
  stats: PlayerStats;
}

let uidCounter = 1;
function inst(def: CardDef): CardInst {
  return { uid: uidCounter++, def, captured: [] };
}

/** Test-only: put a fresh copy of a card into the hand (used by the team-badge capture hook). */
export function debugAddToHand(g: GameState, def: CardDef): void {
  g.hand.push(inst(def));
}

function shuffle<T>(arr: T[], rng: () => number): T[] {
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

// ---------------------------------------------------------------- setup

/** The rulebook's recommended first game, solo. */
export const FIRST_GAME: Setup = { mastermind: 'rime', epic: false, scheme: 's_water', heroes: ['paragon', 'nocturne', 'valkyr'], villains: ['frost'], henchmen: 'goons' };

export function randomSetup(seed: number, epic = false): Setup {
  const rng = createSeededRandom(seed ^ 0x5eed);
  const pick = <T>(arr: T[]) => arr[Math.floor(rng() * arr.length)];
  const heroes = shuffle(HERO_SETS.map((h) => h.id), rng).slice(0, 3);
  return { mastermind: pick(MASTERMINDS.filter((m) => !m.epic)).baseId, epic, scheme: pick(SCHEMES).id, heroes,
    villains: [pick(VILLAIN_GROUPS).id], henchmen: pick(HENCHMEN_GROUPS).id };
}

/** Apply Scheme requirements (required hero/group, extra groups, hero count). */
export function resolveSetup(s: Setup, rng: () => number, players = 1): Setup {
  const sc = schemeDef(s.scheme);
  const r = sc.requires ?? {};
  const heroes = [...new Set(s.heroes)].slice(0, 5);
  while (heroes.length < 3) {
    const h = HERO_SETS.find((x) => !heroes.includes(x.id));
    if (h) heroes.push(h.id); else break;
  }
  if (r.hero && !heroes.includes(r.hero)) heroes[heroes.length - 1] = r.hero;
  // Setup table (rulebook p.6): 3 Heroes solo, 5 with 2–3 players; Biovault uses 4 with exactly 2 players.
  const want = players === 1 ? r.heroes ?? 3 : players === 2 && s.scheme === 's_biovault' ? 4 : 5;
  const pool = shuffle(HERO_SETS.map((h) => h.id).filter((id) => !heroes.includes(id)), rng);
  while (heroes.length < want && pool.length) heroes.push(pool.pop()!);
  while (heroes.length > want) heroes.splice(heroes.findIndex((h) => h !== r.hero), 1);
  // Masterminds always lead their own Villain Group or Henchmen (Scheme requirements take precedence).
  const leads = mastermindDef(s.mastermind, s.epic).leads;
  const henchmen = HENCHMEN_GROUPS.some((h) => h.id === leads) ? leads : s.henchmen;
  const villains = [s.villains[0] ?? VILLAIN_GROUPS[0].id];
  if (VILLAIN_GROUPS.some((v) => v.id === leads)) villains[0] = leads;
  if (r.group && villains[0] !== r.group) villains[0] = r.group;
  // One Villain Group per player (rulebook p.6), then any extra groups the Scheme asks for.
  for (const v of s.villains.slice(1)) if (villains.length < players && !villains.includes(v) && VILLAIN_GROUPS.some((x) => x.id === v)) villains.push(v);
  const vpool = shuffle(VILLAIN_GROUPS.map((v) => v.id).filter((id) => !villains.includes(id)), rng);
  while (villains.length < players) villains.push(vpool.pop()!);
  for (let i = 0; i < (r.extraGroups ?? 0); i += 1) villains.push(vpool.pop()!);
  return { ...s, heroes, villains, henchmen };
}

export function newGame(input: Settings): GameState {
  const settings: Settings = { ...input, mods: input.mods ?? (input.difficulty === 'rulebook' ? {} : NORMAL_MODS) };
  const rng = createSeededRandom(settings.seed);
  const seats: Seat[] = settings.players?.length ? settings.players.slice(0, 5) : [{ name: 'You', ai: false }];
  const n = seats.length;
  const setup = resolveSetup({ ...FIRST_GAME, ...settings.setup, epic: settings.setup?.epic ?? settings.hard } as Setup, rng, n);
  const mm = mastermindDef(setup.mastermind, setup.epic);
  const sc = schemeDef(setup.scheme);

  // Each player gets their own 12-card starting deck (rulebook p.5).
  const players: PlayerState[] = seats.map((seat, id) => {
    const deck: CardInst[] = [];
    for (const s of STARTERS) for (let i = 0; i < s.count; i += 1) deck.push(inst(s));
    shuffle(deck, rng);
    return { id, name: seat.name, ai: seat.ai, style: seat.style ?? 'balanced', deck, hand: [], discard: [], played: [], victory: [],
      stats: { defeated: 0, recruited: 0, rescued: 0, koed: 0, wounds: 0 }, bulwarkUsed: false, extraDraw: 0 };
  });

  const heroDeck: CardInst[] = [];
  for (const id of setup.heroes) for (const c of heroSet(id).cards) if (c.rarity !== 'transformed') for (let i = 0; i < c.count; i += 1) heroDeck.push(inst(c));
  shuffle(heroDeck, rng);

  const bystanderDeck: CardInst[] = [];
  for (let i = 0; i < 26; i += 1) bystanderDeck.push(inst(BYSTANDER));
  for (const b of SPECIAL_BYSTANDERS) bystanderDeck.push(inst(b));
  shuffle(bystanderDeck, rng);

  const schemeState: SchemeState = { counter: 0, tornado: 0, insurgents: [], aside: null, blockMM: false, captured: 0 };
  const villainDeck: CardInst[] = [];
  const insurgentCount = sc.requires?.insurgents ? sc.requires.extraGroups ?? 2 : 0;
  const mainGroups = setup.villains.slice(0, setup.villains.length - insurgentCount);
  const insurgentGroups = setup.villains.slice(setup.villains.length - insurgentCount);
  for (const gid of mainGroups) {
    for (const { def, count } of villainGroup(gid).cards) {
      for (let i = 0; i < count; i += 1) {
        const c = inst(def);
        if (sc.requires?.asideVillain === def.id && !schemeState.aside) schemeState.aside = c;
        else villainDeck.push(c);
      }
    }
  }
  for (const gid of insurgentGroups) for (const { def, count } of villainGroup(gid).cards) for (let i = 0; i < count; i += 1) schemeState.insurgents.push(inst(def));
  if (sc.requires?.insurgents) for (let i = 0; i < 3; i += 1) { const b = bystanderDeck.pop(); if (b) schemeState.insurgents.push(b); }
  shuffle(schemeState.insurgents, rng);
  // Setup table (rulebook p.6): solo uses 2 Henchmen in the deck (+2 entering on turn 1); 2+ players use all 10.
  const hench = villainGroup(setup.henchmen).cards[0].def;
  for (let i = 0; i < (n === 1 ? 2 : 10); i += 1) villainDeck.push(inst(hench));
  for (let i = 0; i < [1, 2, 8, 8, 16][n - 1]; i += 1) { const by = bystanderDeck.pop(); if (by) villainDeck.push(by); }
  const mods = settings.mods ?? {};
  for (let i = 0; i < 5 + (mods.strikes ?? 0); i += 1) villainDeck.push(inst(STRIKE));
  for (let i = 0; i < sc.twists + (mods.twists ?? 0); i += 1) villainDeck.push(inst(TWIST));
  shuffle(villainDeck, rng);

  const tactics = shuffle(mm.tactics.map((t) => inst(t)), rng).slice(0, 4 - (settings.mods?.startTactics ?? 0));

  const g = {
    settings, setup, rng, mastermind: mm, scheme: schemeState, schemeDef: sc, turn: 0, phase: 'main',
    players, cur: 0, who: 0, dir: 1, exempt: -1, victoryAssured: false, ko: [], removed: [],
    hq: [null, null, null, null, null], frozen: [false, false, false, false, false], city: [null, null, null, null, null],
    escaped: [], villainDeck, heroDeck, bystanderDeck, tactics, minions: [], mastermindHostages: [],
    supportLeft: SUPPORT.count, sidekickLeft: SIDEKICK.count, woundsLeft: 30,
    atk: 0, rec: 0, seaAtk: 0, hope: 0, twists: 0, twistTotal: sc.twists, maxTwists: sc.twists,
    escapedBystanders: 0, koBystanders: 0, laborDue: 0,
    actedThisTurn: false, healed: false, sidekickUsed: false, fightCrimeUsed: false, inverted: false, blankNext: false, recruitTop: false,
    soloTuckDone: false, lair: false, convert: false, hookDraw: 0, hookRec: 0, drawnThisTurn: 0,
    koThisTurn: [], extraTurnTaken: false, extraTurnPending: false, endAfterTurn: '',
    pending: null, queue: [], scopes: [], events: [], log: [], lossReason: '',
  } as unknown as GameState;
  bindPlayerFields(g);
  if (sc.id === 's_trials') g.scheme.counter = 1; // a Wound starts as the first Trial
  for (let i = 0; i < 5; i += 1) refillHQ(g, i, false);
  for (let i = 0; i < n; i += 1) { g.who = i; drawCards(g, 6 + (settings.mods?.hand ?? 0), false); }
  // A random player goes first (rulebook p.7).
  g.cur = g.who = n === 1 ? 0 : Math.floor(rng() * n);
  g.drawnThisTurn = 0;
  // Solo: 2 more Henchmen enter the city one at a time at the start of the first turn (with Ambush).
  startTurn(g, false, n === 1 ? [inst(hench), inst(hench)] : []);
  run(g);
  return g;
}

/** Route the per-player fields of GameState (hand, deck, …) to g.players[g.who]. */
function bindPlayerFields(g: GameState): void {
  for (const k of PLAYER_KEYS) {
    Object.defineProperty(g, k, {
      get: () => g.players[g.who][k],
      set: (v) => { (g.players[g.who] as unknown as Record<string, unknown>)[k] = v; },
      enumerable: true, configurable: true,
    });
  }
}

export const isSolo = (g: GameState): boolean => g.players.length === 1;

/** Seats in turn order starting with `from` (default: the current player). */
export function turnOrder(g: GameState, from = g.cur): number[] {
  const n = g.players.length;
  return Array.from({ length: n }, (_, k) => (((from + k * g.dir) % n) + n) % n);
}

/** The player a seat's VP and piles belong to. */
export function seat(g: GameState, i: number): PlayerState { return g.players[i]; }

// ---------------------------------------------------------------- queue / prompts

type Step = () => void;

function exec(g: GameState, s: Step): void {
  const buf: Step[] = [];
  g.scopes.push(buf);
  try { s(); } finally { g.scopes.pop(); }
  g.queue.unshift(...buf);
}

function add(g: GameState, s: Step): void {
  const sc = g.scopes[g.scopes.length - 1];
  if (sc) sc.push(s); else g.queue.push(s);
}

export function run(g: GameState): void {
  let guard = 0;
  while (!g.pending && g.queue.length && g.phase === 'main' && guard < 800) {
    exec(g, g.queue.shift()!);
    checkEvil(g);
    guard += 1;
  }
  if (g.phase !== 'main') g.queue.length = 0;
}

function ask(g: GameState, p: Prompt): void {
  if (p.options.length === 0 && !(p.choices && p.choices.length)) { if (p.choices) p.onChoice?.(null); else p.onPick(null); return; }
  p.player ??= g.who;
  g.pending = p;
}

function emit(g: GameState, e: GameEvent): void {
  g.events.push({ ...e, who: g.who });
}

/**
 * Run `fn` once for each listed seat, with g.who (and so g.hand, g.discard…) pointing at that seat.
 * Solo runs `fn` straight away, so the one-player game is unchanged.
 */
function forPlayers(g: GameState, seats: number[], fn: () => void): void {
  if (isSolo(g)) { fn(); return; }
  const back = g.who;
  for (const i of seats) { add(g, () => { g.who = i; }); add(g, fn); }
  add(g, () => { g.who = back; });
}

/** "Each player": every seat, starting with the current player (rulebook p.8). */
function eachPlayer(g: GameState, fn: () => void): void { forPlayers(g, turnOrder(g).filter((i) => i !== g.exempt), fn); }

/** "Each other player": in solo it happens to you (rulebook p.20). */
function eachOtherPlayer(g: GameState, fn: () => void): void { forPlayers(g, isSolo(g) ? [0] : turnOrder(g).slice(1).filter((i) => i !== g.exempt), fn); }

/** Run something synchronously as another seat (no prompts inside). */
function asSeat<T>(g: GameState, i: number, fn: () => T): T {
  const back = g.who;
  g.who = i;
  try { return fn(); } finally { g.who = back; }
}

function log(g: GameState, msg: string): void {
  g.log.push(msg);
  if (g.log.length > 60) g.log.shift();
}

function note(g: GameState, msg: string): void {
  log(g, msg);
  emit(g, { type: 'note', text: msg });
}

// ---------------------------------------------------------------- core helpers

function ensureDeck(g: GameState): boolean {
  if (g.deck.length) return true;
  if (!g.discard.length) return false;
  g.deck = shuffle(g.discard.splice(0), g.rng);
  emit(g, { type: 'shuffle' });
  return true;
}

function drawCards(g: GameState, n: number, show = true): void {
  let drawn = 0;
  for (let i = 0; i < n; i += 1) {
    if (!ensureDeck(g)) break;
    g.hand.push(g.deck.pop()!);
    drawn += 1;
  }
  if (g.who === g.cur) g.drawnThisTurn += drawn;
  if (show && drawn) emit(g, { type: 'draw', count: drawn });
}

function refillHQ(g: GameState, i: number, show = true): void {
  if (g.hq[i]) return;
  g.frozen[i] = false;
  const c = g.heroDeck.pop() ?? null;
  g.hq[i] = c;
  if (!g.heroDeck.length && g.schemeDef.id !== 's_biovault') g.endAfterTurn ||= 'hero';
  if (c && show) log(g, `${c.def.name} arrives at HQ.`);
}

function takeFromHQ(g: GameState, i: number): CardInst | null {
  const c = g.hq[i];
  g.hq[i] = null;
  g.frozen[i] = false;
  return c;
}

function gainWound(g: GameState, toTop = false): void {
  if (g.woundsLeft <= 0) { log(g, 'The Wound Deck is empty — no Wound is gained.'); return; }
  // "Reveal" covers cards in hand and cards already played this turn (rulebook p.17).
  if (!g.bulwarkUsed && [...g.hand, ...g.played].some((c) => c.def.id === 'pg_bulwark')) {
    g.bulwarkUsed = true;
    note(g, 'Steel Bulwark blocks the Wound — you rescue a Bystander instead.');
    rescue(g, 1);
    return;
  }
  g.woundsLeft -= 1;
  const w = inst(WOUND);
  if (toTop) g.deck.push(w); else g.discard.push(w);
  g.stats.wounds += 1;
  emit(g, { type: 'wound', uid: w.uid });
  log(g, 'You gain a Wound.');
}

function lose(g: GameState, reason: string): void {
  if (g.phase !== 'main') return;
  // Once the last Tactic has fallen, victory is assured (rulebook p.13).
  if (g.victoryAssured) return;
  g.phase = 'lost';
  g.lossReason = reason;
  g.pending = null;
  emit(g, { type: 'lost', reason });
  log(g, `DEFEAT — ${reason}`);
}

/** Multiplayer: a deck ran out — good and evil tie; the most VP still wins (rulebook p.13). */
function tie(g: GameState, reason: string): void {
  if (g.phase !== 'main') return;
  g.phase = 'tie';
  g.lossReason = reason;
  g.pending = null;
  emit(g, { type: 'tie' });
  log(g, `TIE — ${reason}`);
}

/** The Reckoning: 3 escaped Villains per player (solo Normal uses its own tuned limit). */
export function reckoningLimit(g: GameState): number {
  return isSolo(g) ? g.settings.mods?.reckoningEscapes ?? 3 : 3 * g.players.length;
}

function win(g: GameState): void {
  if (g.phase !== 'main') return;
  g.phase = 'won';
  g.pending = null;
  emit(g, { type: 'won' });
  log(g, `VICTORY — ${g.mastermind.name} falls!`);
}

function checkEvil(g: GameState): void {
  if (g.phase !== 'main') return;
  const id = g.schemeDef.id;
  if (id === 's_reckoning' && g.escaped.filter((c) => c.def.kind === 'villain').length >= reckoningLimit(g)) lose(g, 'Too many Villains escaped — the Reckoning is complete.');
  else if (id === 's_trials' && g.escapedBystanders >= 4) lose(g, 'Four citizens were lost — the Trials of Paragon have failed.');
  else if (id === 's_isle' && g.bystanderDeck.length === 0) lose(g, 'Every Shieldmaiden has fallen — the Isle of Shields is conquered.');
  else if (id === 's_biovault' && g.heroDeck.length === 0) lose(g, 'The Hero Deck ran out — the Biovault plague spreads.');
}

/** Team triggers ("[team]:" lines) on a hero card, and whether each is already met by heroes played this turn. */
export function teamTriggers(g: GameState, c: CardInst): { team: Team; active: boolean }[] {
  if (c.def.kind !== 'hero') return [];
  const out: { team: Team; active: boolean }[] = [];
  for (const m of c.def.text.matchAll(/\[(\w+)\](?:\[(\w+)\])?:/g)) {
    const t = m[1] as Team;
    if (!(t in TEAM_INFO) || out.some((o) => o.team === t)) continue;
    const need = m[2] ? 2 : 1;
    const have = g.played.filter((p) => p !== c && p.def.kind === 'hero' && teamOf(p) === t).length;
    out.push({ team: t, active: have >= need });
  }
  return out;
}

/** Every [class]: and [team]: superpower on a hero, and whether it would fire if played now. */
export function powerTriggers(g: GameState, c: CardInst): { key: Faction | Team; kind: 'class' | 'team'; active: boolean }[] {
  if (c.def.kind !== 'hero') return [];
  const out: { key: Faction | Team; kind: 'class' | 'team'; active: boolean }[] = [];
  for (const m of c.def.text.matchAll(/\[(\w+)\](?:\[(\w+)\])?:/g)) {
    const key = m[1];
    const kind = key in TEAM_INFO ? 'team' : key in FACTION_INFO && key !== 'basic' ? 'class' : null;
    if (!kind || out.some((o) => o.key === key)) continue;
    const need = m[2] ? 2 : 1;
    const have = g.played.filter((p) => p !== c && p.def.kind === 'hero' && (isClass(p, key as Faction) || teamOf(p) === key)).length;
    out.push({ key: key as Faction | Team, kind, active: !g.blankNext && have >= need });
  }
  return out;
}

export function teamOf(c: CardInst): Team | undefined {
  return c.def.kind === 'hero' ? c.teamAs ?? c.def.team : undefined;
}

export function isClass(c: CardInst, cls: Faction): boolean {
  return c.def.kind === 'hero' && (c.classAs ?? c.def.faction) === cls;
}

function heroesYouHave(g: GameState): CardInst[] {
  return [...g.hand, ...g.played.filter((c) => !c.gone)].filter((c) => c.def.kind === 'hero');
}

function countClass(g: GameState, cls: Faction): number {
  return heroesYouHave(g).filter((c) => isClass(c, cls)).length;
}

export function strikesFaceUp(g: GameState): number {
  return g.ko.filter((c) => c.def.kind === 'strike').length;
}

export function hopeLevel(g: GameState): number { return Math.max(0, g.hope); }
export function fearLevel(g: GameState): number { return Math.max(0, -g.hope); }

function setHope(g: GameState, v: number): void {
  g.hope = Math.max(-3, Math.min(3, v));
  emit(g, { type: 'hope', value: g.hope });
}

function inspireHope(g: GameState, n: number, overflow = true): void {
  for (let i = 0; i < n; i += 1) {
    if (g.hope >= 3) {
      if (!overflow) return;
      note(g, 'Hope overflows — draw a card.');
      asSeat(g, g.cur, () => drawCards(g, 1));
      setHope(g, 2);
    } else setHope(g, g.hope + 1);
  }
}

function inspireFear(g: GameState, n: number, overflow = true): void {
  for (let i = 0; i < n; i += 1) {
    if (g.hope <= -3) {
      if (!overflow) return;
      note(g, 'Fear overflows — discard a card.');
      if (g.who === g.cur) add(g, () => forcedDiscard(g, () => true, 'Fear overflows — discard a card'));
      else forPlayers(g, [g.cur], () => forcedDiscard(g, () => true, 'Fear overflows — discard a card'));
      setHope(g, -2);
    } else setHope(g, g.hope - 1);
  }
}

function reduceHope(g: GameState, n: number): number {
  const r = Math.min(n, hopeLevel(g));
  if (r) setHope(g, g.hope - r);
  return r;
}

function forcedDiscard(g: GameState, pred: (c: CardInst) => boolean, title: string, onDone?: (c: CardInst | null) => void): void {
  const options = g.hand.filter(pred);
  ask(g, { title, detail: 'Choose a card from your hand to discard.', options, optional: false,
    onPick: (c) => { if (c) { g.hand.splice(g.hand.indexOf(c), 1); g.discard.push(c); log(g, `Discarded ${c.def.name}.`); } onDone?.(c); } });
  if (!options.length) onDone?.(null);
}

/** Put a card into the KO pile from outside the player's own piles (HQ, captured, minion). */
function toKOPile(g: GameState, c: CardInst): void {
  g.ko.push(c);
  if (c.def.kind === 'hero') g.koThisTurn.push(c);
}

function koCard(g: GameState, c: CardInst): void {
  const owners = [g.players[g.who], ...g.players.filter((p) => p.id !== g.who)];
  search: for (const p of owners) {
    for (const pile of [p.hand, p.discard, p.played, p.deck, p.victory]) {
      const i = pile.indexOf(c);
      if (i >= 0) { pile.splice(i, 1); break search; }
    }
  }
  g.ko.push(c);
  g.stats.koed += 1;
  if (c.def.kind === 'hero') g.koThisTurn.push(c);
  emit(g, { type: 'ko', uid: c.uid });
  log(g, `KO'd ${c.def.name}.`);
}

function rescueCard(g: GameState, b: CardInst): void {
  g.victory.push(b);
  g.stats.rescued += 1;
  emit(g, { type: 'rescue', uid: b.uid });
  const d = b.def as SimpleDef;
  if (d.rescue) add(g, () => d.rescue!(makeFx(g, null)));
}

function rescue(g: GameState, n: number): void {
  let r = 0;
  for (let i = 0; i < n; i += 1) {
    const b = g.bystanderDeck.pop();
    if (!b) break;
    rescueCard(g, b);
    r += 1;
  }
  if (r) log(g, `Rescued ${r} Bystander${r > 1 ? 's' : ''}.`);
}

function captureBystander(g: GameState, by: CardInst | null, card?: CardInst): void {
  const b = card ?? g.bystanderDeck.pop() ?? null;
  if (!b) return;
  if (by) by.captured.push(b); else g.mastermindHostages.push(b);
  emit(g, { type: 'capture', uid: b.uid, by: by ? by.uid : null });
  log(g, by ? `${by.def.name} takes a Bystander hostage.` : `${g.mastermind.name} takes a Bystander hostage.`);
}

export function villainStrength(g: GameState, c: CardInst, idx = g.city.indexOf(c)): number {
  if (c.minion) return cardCost(c.def) + (c.minion === 'bodyguard' ? 3 : 0);
  if (c.def.kind !== 'villain') return 0;
  return c.def.strength + (c.def.bonus?.(g, c, idx) ?? 0) + (idx >= 0 ? g.schemeDef.bonus?.(g, c, idx) ?? 0 : 0);
}

export function mastermindStrength(g: GameState): number {
  return g.mastermind.strength + (g.mastermind.bonus?.(g) ?? 0) + (g.settings.mods?.mmStrength ?? 0);
}

export function shieldsLeft(c: CardInst): number {
  return c.def.kind === 'villain' && c.def.shield ? c.captured.filter((b) => b.def.kind === 'bystander').length : 0;
}

function enterCity(g: GameState, v: CardInst): void {
  const atBridge = v.def.kind === 'villain' && !!v.def.entersAtBridge;
  if (!atBridge) {
    let empty = g.city.indexOf(null);
    if (empty === -1) {
      const out = g.city[BRIDGE]!;
      g.city[BRIDGE] = null;
      escape(g, out);
      empty = BRIDGE;
    }
    for (let i = empty; i > 0; i -= 1) g.city[i] = g.city[i - 1];
    g.city[0] = v;
  } else {
    let empty = g.city.lastIndexOf(null);
    if (empty === -1) {
      const out = g.city[0]!;
      g.city[0] = null;
      escape(g, out);
      empty = 0;
    }
    for (let i = empty; i < BRIDGE; i += 1) g.city[i] = g.city[i + 1];
    g.city[BRIDGE] = v;
  }
  emit(g, { type: 'enter', uid: v.uid });
}

function escape(g: GameState, v: CardInst): void {
  g.escaped.push(v);
  emit(g, { type: 'escape', uid: v.uid });
  log(g, `${v.def.name} escapes the city!`);
  const bys = v.captured.filter((c) => c.def.kind === 'bystander');
  const heroes = v.captured.filter((c) => c.def.kind === 'hero');
  v.captured.length = 0;
  g.escapedBystanders += bys.length;
  // Captured Heroes are carried into the Escape Pile; that causes no discard (rulebook p.18).
  g.escaped.push(...heroes);
  if (g.scheme.aside === null && v.def.id === 'cr_inverso') g.scheme.blockMM = false;
  add(g, () => {
    const opts = g.hq.filter((h): h is CardInst => !!h && cardCost(h.def) <= 6);
    ask(g, { title: 'Escape! KO an HQ Hero', detail: `${v.def.name} wrecks HQ on the way out. KO a Hero that costs 6 or less.`, options: opts, optional: false,
      onPick: (c) => {
        if (!c) return;
        const idx = g.hq.indexOf(c);
        takeFromHQ(g, idx);
        toKOPile(g, c);
        emit(g, { type: 'hqKO', uid: c.uid, hqIndex: idx });
        refillHQ(g, idx);
      } });
  });
  add(g, () => { if (bys.length) eachPlayer(g, () => { if (g.hand.length) forcedDiscard(g, () => true, 'Hostages lost — discard a card'); }); });
  add(g, () => { if (v.def.kind === 'villain' && v.def.escape) v.def.escape(makeFx(g, null), v); });
}

function doStrike(g: GameState, c: CardInst): void {
  // Any player may reveal the Gauntlets when a Master Strike would occur — in turn order from the current player.
  const holder = turnOrder(g).find((i) => [...g.players[i].hand, ...g.players[i].played].some((h) => h.def.id === 'vk_gauntlets'));
  const gaunt = holder === undefined ? undefined : [...g.players[holder].hand, ...g.players[holder].played].find((h) => h.def.id === 'vk_gauntlets');
  const resolve = () => {
    g.ko.push(c);
    emit(g, { type: 'strike', safe: false });
    log(g, `Master Strike! ${g.mastermind.name} strikes.`);
    add(g, () => g.mastermind.strike(makeFx(g, null)));
  };
  if (!gaunt) { resolve(); return; }
  ask(g, { player: holder, title: 'Gauntlets of Triumph', detail: 'A Master Strike is coming. Reveal the Gauntlets to KO it instead?', options: [], choices: [{ id: 'yes', label: 'Reveal — KO the Strike' }], optional: true,
    onPick: () => {}, onChoice: (id) => {
      if (id !== 'yes') { resolve(); return; }
      g.ko.push(c);
      emit(g, { type: 'strike', safe: true });
      note(g, `${isSolo(g) ? 'The' : `${g.players[holder!].name}'s`} Gauntlets shatter the Master Strike.`);
      if (holder === g.who) add(g, () => koOwnPrompt(g, true)); else forPlayers(g, [holder!], () => koOwnPrompt(g, true));
    } });
}

function doTwist(g: GameState, c: CardInst): void {
  g.ko.push(c);
  g.twists += 1;
  emit(g, { type: 'twist', n: g.twists });
  log(g, `Scheme Twist ${g.twists}: ${g.schemeDef.name}.`);
  add(g, () => g.schemeDef.twist(makeFx(g, null), g.twists, c));
  // Solo extra Twist effect: once per turn, tuck an HQ Hero (cost ≤ 6) under the Hero Deck.
  add(g, () => {
    if (!isSolo(g) || g.soloTuckDone || g.phase !== 'main') return;
    g.soloTuckDone = true;
    const opts = g.hq.filter((h): h is CardInst => !!h && cardCost(h.def) <= 6);
    ask(g, { title: 'Solo Twist — reshape the HQ', detail: 'Put a Hero from the HQ that costs 6 or less on the bottom of the Hero Deck.', options: opts, optional: false,
      onPick: (h) => { if (!h) return; const i = g.hq.indexOf(h); takeFromHQ(g, i); g.heroDeck.unshift(h); refillHQ(g, i); } });
  });
}

function playVillainCard(g: GameState, source?: CardInst[]): void {
  const pile = source ?? g.villainDeck;
  const c = pile.pop();
  if (!source && g.villainDeck.length === 0) g.endAfterTurn ||= 'villain';
  if (!c) return;
  emit(g, { type: 'reveal', uid: c.uid, kind: c.def.kind });
  switch (c.def.kind) {
    case 'villain': {
      log(g, `${c.def.name} invades the ${c.def.entersAtBridge ? 'Bridge' : 'Sewers'}.`);
      enterCity(g, c);
      const def = c.def;
      if (def.ambush) add(g, () => def.ambush!(makeFx(g, null), c));
      break;
    }
    case 'bystander': {
      const first = g.city.find((v) => v) ?? null;
      captureBystander(g, first, c);
      break;
    }
    case 'strike': doStrike(g, c); break;
    case 'twist': doTwist(g, c); break;
    default: break;
  }
}

function startTurn(g: GameState, skipVillain = false, preEnter: CardInst[] = []): void {
  g.turn += 1;
  g.atk = 0; g.rec = 0; g.seaAtk = 0;
  g.actedThisTurn = false; g.healed = false; g.sidekickUsed = false; g.fightCrimeUsed = false; g.inverted = false; g.blankNext = false;
  g.recruitTop = false; for (const p of g.players) p.bulwarkUsed = false; g.soloTuckDone = false; g.lair = false; g.convert = false;
  g.hookDraw = 0; g.hookRec = 0; g.drawnThisTurn = 0; g.koThisTurn = [];
  emit(g, { type: 'turn', turn: g.turn });
  for (const h of preEnter) {
    add(g, () => {
      emit(g, { type: 'reveal', uid: h.uid, kind: 'villain' });
      enterCity(g, h);
      const d = h.def as VillainDef;
      if (d.ambush) add(g, () => d.ambush!(makeFx(g, null), h));
    });
  }
  if (!skipVillain) add(g, () => playVillainCard(g));
  else note(g, 'Extra turn — no Villain card is played.');
}

// ---------------------------------------------------------------- spending

function fightPool(g: GameState): number { return g.inverted ? g.rec : g.atk; }
function recruitPool(g: GameState): number { return g.inverted ? g.atk : g.rec; }

export function fightBudget(g: GameState, sea: boolean): number { return fightPool(g) + (sea ? g.seaAtk : 0); }
export function recruitBudget(g: GameState): number { return recruitPool(g); }

function payFight(g: GameState, n: number, sea: boolean): void {
  let rest = n;
  if (sea) { const s = Math.min(g.seaAtk, rest); g.seaAtk -= s; rest -= s; }
  if (g.inverted) g.rec -= rest; else g.atk -= rest;
}

function payRecruit(g: GameState, n: number): void {
  if (g.inverted) g.atk -= n; else g.rec -= n;
}

/** Raid the Lair: Henchmen you can afford to fight in any player's Victory Pile — yours first, then in turn order. */
function lairTargets(g: GameState): CardInst[] {
  return turnOrder(g, g.who).flatMap((i) => g.players[i].victory)
    .filter((c) => c.def.kind === 'villain' && c.def.henchman && fightBudget(g, false) >= villainStrength(g, c, -1));
}

function afterFight(g: GameState): void {
  g.actedThisTurn = true;
  if (g.hookDraw) add(g, () => drawCards(g, g.hookDraw));
  if (g.hookRec) g.rec += g.hookRec;
}

// ---------------------------------------------------------------- shared prompt helpers

function koOwnPrompt(g: GameState, optional: boolean, cb?: (c: CardInst | null) => void, pool?: CardInst[], title = 'KO a card'): void {
  const options = pool ?? [...g.hand, ...g.discard];
  ask(g, { title, detail: 'Remove a card from your hand or discard pile permanently.', options, optional,
    onPick: (c) => { if (c) koCard(g, c); cb?.(c); } });
  if (!options.length) cb?.(null);
}

/** "Your Heroes": Heroes in your hand plus those you played this turn — not your deck or discard pile (rulebook p.17). */
function yourHeroes(g: GameState): CardInst[] {
  return heroesYouHave(g);
}

function moveTopHero(g: GameState): void {
  const c = g.heroDeck.pop();
  if (c) { g.discard.push(c); log(g, `Gained ${c.def.name}.`); }
  if (!g.heroDeck.length && g.schemeDef.id !== 's_biovault') g.endAfterTurn ||= 'hero';
}

function makeMinion(g: GameState, c: CardInst, kind: 'swine' | 'bodyguard'): void {
  for (const p of g.players) for (const pile of [p.hand, p.discard, p.played, p.deck]) { const i = pile.indexOf(c); if (i >= 0) pile.splice(i, 1); }
  c.minion = kind;
  g.minions.push(c);
  log(g, `${c.def.name} becomes a ${kind === 'swine' ? 'Hexed Swine' : 'Corrupted Bodyguard'}.`);
}

function frozenSlots(g: GameState): number[] { return g.frozen.map((f, i) => (f && g.hq[i] ? i : -1)).filter((i) => i >= 0); }

function mixFrozen(g: GameState): void {
  const idx = g.hq.map((c, i) => (c && g.frozen[i] ? i : -1)).filter((i) => i >= 0);
  const cards = shuffle(idx.map((i) => g.hq[i]!), g.rng);
  idx.forEach((i, k) => { g.hq[i] = cards[k]; });
  emit(g, { type: 'freeze', slots: frozenSlots(g) });
}

// ---------------------------------------------------------------- effect context

export interface Fx {
  g: GameState;
  atk(n: number): void;
  rec(n: number): void;
  seaAtk(n: number): void;
  draw(n: number): void;
  then(fn: () => void): void;
  note(msg: string): void;
  // hope / fear
  hope(n: number): void;
  fear(n: number): void;
  reduceHope(n: number): number;
  setTrack(v: number): void;
  hopeLevel(): number;
  fearLevel(): number;
  // queries
  power(key: Faction | Team, n?: number): boolean;
  playedCount(pred: (d: HeroDef, c: CardInst) => boolean, excludeSelf?: boolean): number;
  classesHave(): number;
  countClassHave(cls: Faction): number;
  isClass(c: CardInst, cls: Faction): boolean;
  reveal(cls: Faction): boolean;
  strikesFaceUp(): number;
  drawnThisTurn(): number;
  heroesKOdThisTurn(): number;
  cityEmpty(i: number): boolean;
  vpGroupMax(): number;
  henchmenInVP(): number;
  // multiplayer targeting
  /** "Each player": runs once per player with "you" = that player (solo: just you). */
  each(fn: () => void): void;
  /** "Each other player": runs for every player but the current one (solo: you, rulebook p.20). */
  others(fn: () => void): void;
  /** Number of players at the table. */
  players(): number;
  // prompts
  choose(title: string, detail: string, choices: Choice[], cb: (id: string | null) => void, optional?: boolean): void;
  confirm(title: string, detail: string, yes: () => void): void;
  pick(title: string, detail: string, options: CardInst[], optional: boolean, cb: (c: CardInst | null) => void): void;
  // hero-card helpers
  transform(self: CardInst): void;
  koOwn(optional: boolean, cb?: (c: CardInst | null) => void): void;
  koSelf(self: CardInst): void;
  koWound(optional: boolean): void;
  /** KO a Wound from your hand or from any player's discard pile. */
  koWoundAny(optional: boolean): void;
  relic(): void;
  flipTurnOrder(): void;
  koFromDiscard(optional: boolean): void;
  koYourHero(): void;
  extraNextHand(n: number): void;
  setAsideReturn(self: CardInst): void;
  gainSidekick(optional: boolean): void;
  gainFromHQ(filter: (c: CardInst) => boolean, optional: boolean, dest: 'discard' | 'top', title: string, includeFrozen?: boolean): void;
  guessVillainTop(): void;
  shieldInnocent(power: boolean): void;
  cycleCards(): void;
  extraTurn(): void;
  gainKOdThisTurn(): void;
  chooseClass(self: CardInst): void;
  copyPlayed(self: CardInst): void;
  recruitToTop(): void;
  /** `toBottom`: the revealed card then goes to the bottom of the deck (Name the Mark). */
  nameCost(cb: (hit: boolean, top: CardInst | null) => void, toBottom?: boolean): void;
  drawTop(): void;
  koTop(): void;
  moveVillain(): void;
  doubleAttack(): void;
  onFight(draw: number, rec: number): void;
  enableLair(): void;
  enableConvert(): void;
  summonIcon(): void;
  putHandOnTop(self: CardInst): void;
  tomes(): void;
  returnSidekick(): void;
  rescue(n: number): void;
  // villain helpers
  wound(toTop?: boolean): void;
  topDeckTest(pred: (cost: number) => boolean, action: 'discard' | 'ko'): void;
  discardOrWound(pred: (c: CardInst) => boolean, label: string, anyCard?: boolean): void;
  discardMatching(pred: (c: CardInst) => boolean, label: string): void;
  discardClassOr(cls: Faction, orElse: () => void): void;
  discardN(n: number): void;
  discardDownTo(n: number): void;
  randomDiscard(n: number): void;
  drawThenRandomDiscardTo4(): void;
  captureHeroFromDiscard(self: CardInst): void;
  releaseCapturedHero(self: CardInst): void;
  moveToIfEmpty(self: CardInst, idx: number): void;
  gainTopHero(): void;
  becomeStrike(self: CardInst): void;
  kopesh(self: CardInst): void;
  playTopIfStrike(): void;
  revealOrFear(cls: Faction): void;
  revealOrWound(cls: Faction): void;
  revealPickDraw(n: number): void;
  capture(self: CardInst | null, n: number): void;
  skate(self: CardInst): void;
  coinflip(self: CardInst): void;
  groupCaptures(groupId: string): void;
  koCapturedBystander(self: CardInst): void;
  koClassFromHandDiscard(classes: Faction[]): void;
  reenter(self: CardInst, forward: boolean): void;
  invert(): void;
  gainZeroFromKO(): void;
  blankNext(): void;
  gormAmbush(self: CardInst): void;
  gormTake(self: CardInst): void;
  hqAllToBottom(): void;
  hqChooseToBottom(): void;
  hqToBottomWhere(pred: (c: CardInst) => boolean): void;
  koZeroFromDiscardOrRec(): void;
  goonFight(): void;
  // mastermind helpers
  revealTopKONonGrey(n: number): void;
  revealTopKOZero(n: number): void;
  koVPBystanders(n: number, woundIfNone: boolean): void;
  koNonGreyFromDiscard(): void;
  koFromDiscardMatching(pred: (c: CardInst) => boolean): void;
  polarCyclone(): void;
  freeze(n: number): void;
  freezeAll(): void;
  returnBystandersOrWound(n: number): void;
  takeover(): void;
  koHexlingsOrWound(): void;
  hagsBargain(): void;
  ownHeroToSwine(): void;
  gainCopyRecruitHero(): void;
  riposte(): void;
  discardAscendantOrKO(): void;
  corruptBodyguard(): void;
  swineStrike(n: number): void;
  koClassOrWound(cls: Faction): void;
  // scheme helpers
  schemeCount(n: number): void;
  evilWins(reason: string): void;
  shuffleTwistBack(card: CardInst): void;
  playVillainCard(): void;
  playInsurgents(n: number): void;
  isleTwist(): void;
  laborDue(n: number): void;
  biovaultTwist(card: CardInst): void;
  releaseAside(): void;
  // bystanders
  reporterRescue(): void;
  reorderVillainTop(n: number): void;
}

function makeFx(g: GameState, self: CardInst | null): Fx {
  const pick = (title: string, detail: string, options: CardInst[], optional: boolean, cb: (c: CardInst | null) => void) =>
    add(g, () => { ask(g, { title, detail, options, optional, onPick: cb }); if (!options.length) cb(null); });
  const choose = (title: string, detail: string, choices: Choice[], cb: (id: string | null) => void, optional = false) =>
    add(g, () => ask(g, { title, detail, options: [], choices, optional, onPick: () => {}, onChoice: cb }));
  const topCard = (): CardInst | null => (ensureDeck(g) ? g.deck[g.deck.length - 1] : null);
  const handCards = () => g.hand;

  const fx: Fx = {
    g,
    each: (fn) => eachPlayer(g, fn),
    others: (fn) => eachOtherPlayer(g, fn),
    players: () => g.players.length,
    atk: (n) => { g.atk += n; },
    rec: (n) => { g.rec += n; },
    seaAtk: (n) => { g.seaAtk += n; },
    draw: (n) => add(g, () => drawCards(g, n)),
    then: (fn) => add(g, fn),
    note: (m) => note(g, m),
    hope: (n) => inspireHope(g, n),
    fear: (n) => inspireFear(g, n),
    reduceHope: (n) => reduceHope(g, n),
    setTrack: (v) => setHope(g, v),
    hopeLevel: () => hopeLevel(g),
    fearLevel: () => fearLevel(g),
    power: (key, n = 1) => g.played.filter((c) => c !== self && c.def.kind === 'hero' && (isClass(c, key as Faction) || teamOf(c) === key)).length >= n,
    playedCount: (pred, excludeSelf = true) => g.played.filter((c) => (!excludeSelf || c !== self) && c.def.kind === 'hero' && pred(c.def, c)).length,
    classesHave: () => new Set(heroesYouHave(g).map((c) => c.classAs ?? (c.def as HeroDef).faction).filter((f) => f !== 'basic')).size,
    countClassHave: (cls) => countClass(g, cls),
    isClass: (c, cls) => isClass(c, cls),
    reveal: (cls) => countClass(g, cls) > 0,
    strikesFaceUp: () => strikesFaceUp(g),
    drawnThisTurn: () => g.drawnThisTurn,
    heroesKOdThisTurn: () => g.koThisTurn.length,
    cityEmpty: (i) => !g.city[i],
    vpGroupMax: () => {
      const m = new Map<string, number>();
      for (const c of g.victory) if (c.def.kind === 'villain') m.set(c.def.groupId, (m.get(c.def.groupId) ?? 0) + 1);
      return Math.max(0, ...m.values());
    },
    henchmenInVP: () => g.victory.filter((c) => c.def.kind === 'villain' && c.def.henchman).length,
    choose, pick,
    confirm: (title, detail, yes) => choose(title, detail, [{ id: 'yes', label: 'Yes' }], (id) => { if (id === 'yes') yes(); }, true),

    transform: (s) => {
      const d = s.def as HeroDef;
      const into = d.transformsTo ? HEROES_BY_ID.get(d.transformsTo) : undefined;
      if (!into) return;
      const n = inst(into);
      if (g.played.includes(s)) s.gone = true;
      else { for (const pile of [g.hand, g.discard]) { const i = pile.indexOf(s); if (i >= 0) pile.splice(i, 1); } g.removed.push(s); }
      g.hand.push(n);
      emit(g, { type: 'transform', uid: s.uid, into: n.uid });
      note(g, `${d.name} transforms into ${into.name}!`);
    },
    koOwn: (optional, cb) => add(g, () => koOwnPrompt(g, optional, cb)),
    koSelf: (s) => { const i = g.played.indexOf(s); if (i >= 0) koCard(g, s); },
    koWound: (optional) => add(g, () => koOwnPrompt(g, optional, undefined, [...g.hand, ...g.discard].filter((c) => c.def.kind === 'wound'), 'KO a Wound')),
    koWoundAny: (optional) => add(g, () => koOwnPrompt(g, optional, undefined,
      [...g.hand, ...turnOrder(g, g.who).flatMap((i) => g.players[i].discard)].filter((c) => c.def.kind === 'wound'), 'KO a Wound')),
    relic: () => {
      // Set aside one Hero per player; one at a time, the fighter chooses who gains each (rulebook card text).
      const cards = g.heroDeck.splice(-g.players.length).reverse();
      if (!g.heroDeck.length && g.schemeDef.id !== 's_biovault') g.endAfterTurn ||= 'hero';
      const left = new Set(turnOrder(g));
      const loop = () => add(g, () => {
        const c = cards.shift();
        if (!c) return;
        note(g, `Relic reveals ${c.def.name}.`);
        const seats = [...left];
        const give = (i: number) => { left.delete(i); g.players[i].discard.push(c); note(g, `${g.players[i].name} gains ${c.def.name}.`); loop(); };
        if (seats.length === 1) { give(seats[0]); return; }
        choose('Relic', `Who gains ${c.def.name} (cost ${cardCost(c.def)})?`, seats.map((i) => ({ id: String(i), label: i === g.who ? `${g.players[i].name} (you)` : g.players[i].name })),
          (id) => give(id === null ? seats[0] : Number(id)));
      });
      loop();
    },
    flipTurnOrder: () => {
      if (g.players.length < 3 || g.dir !== 1) return;
      g.dir = -1;
      note(g, 'The turn order reverses — play now goes counterclockwise.');
    },
    koFromDiscard: (optional) => add(g, () => koOwnPrompt(g, optional, undefined, [...g.discard], 'KO a card from your discard pile')),
    koYourHero: () => add(g, () => koOwnPrompt(g, false, undefined, yourHeroes(g), 'KO one of your Heroes')),
    extraNextHand: (n) => { g.extraDraw += n; },
    setAsideReturn: (s) => { s.aside = true; note(g, `${s.def.name} is set aside — it returns with your next hand.`); },
    gainSidekick: (optional) => {
      if (g.sidekickLeft <= 0) return;
      const doIt = () => { g.sidekickLeft -= 1; const c = inst(SIDEKICK); g.discard.push(c); emit(g, { type: 'recruit', uid: c.uid, from: 'sidekick', hqIndex: -1 }); };
      if (optional) fx.confirm('Gain a Sidekick?', 'Put a Spark Rookie into your discard pile.', doIt); else doIt();
    },
    gainFromHQ: (filter, optional, dest, title, includeFrozen = false) => pick(title, 'Choose a Hero from the HQ.',
      g.hq.filter((c, i): c is CardInst => !!c && (includeFrozen || !g.frozen[i]) && filter(c)), optional,
      (c) => {
        if (!c) return;
        const i = g.hq.indexOf(c);
        takeFromHQ(g, i);
        if (dest === 'top') g.deck.push(c); else g.discard.push(c);
        emit(g, { type: 'recruit', uid: c.uid, from: 'hq', hqIndex: i });
        refillHQ(g, i);
      }),
    guessVillainTop: () => {
      if (!g.villainDeck.length) return;
      choose('Cord of Candor', 'Is the top card of the Villain Deck a Villain?', [{ id: 'v', label: 'It\'s a Villain' }, { id: 'n', label: 'It\'s not a Villain' }], (id) => {
        const top = g.villainDeck[g.villainDeck.length - 1];
        const isV = top.def.kind === 'villain';
        const right = (id === 'v') === isV;
        note(g, `Top of the Villain Deck: ${top.def.name}. ${right ? 'Correct — +2 Attack!' : 'Wrong guess.'}`);
        if (right) g.atk += 2;
      });
    },
    shieldInnocent: (power) => {
      const top = g.villainDeck[g.villainDeck.length - 1];
      if (!top) return;
      note(g, `Top of the Villain Deck: ${top.def.name}.`);
      if (top.def.kind !== 'strike') return;
      g.atk += 2;
      if (power && g.bystanderDeck.length) fx.confirm('KO the Master Strike?', 'Replace it with a card from the Bystander Deck.', () => {
        g.villainDeck.pop();
        g.ko.push(top);
        g.villainDeck.push(g.bystanderDeck.pop()!);
        note(g, 'The Master Strike is replaced by a Bystander.');
      });
    },
    cycleCards: () => {
      let n = 0;
      const loop = () => add(g, () => ask(g, { title: 'Into the Slipstream', detail: `Discard any number of cards, then draw that many. Discarded so far: ${n}.`, options: [...g.hand], optional: true,
        onPick: (c) => {
          if (c) { g.hand.splice(g.hand.indexOf(c), 1); g.discard.push(c); n += 1; loop(); }
          else if (n) drawCards(g, n);
        } }));
      loop();
    },
    extraTurn: () => { if (!g.extraTurnTaken) { g.extraTurnPending = true; note(g, 'You will take an extra turn.'); } },
    gainKOdThisTurn: () => pick('Wheel of Rebirth', 'Gain a Hero that was KO\'d this turn to the top of your deck.', g.koThisTurn.filter((c) => g.ko.includes(c)), true,
      (c) => { if (!c) return; g.ko.splice(g.ko.indexOf(c), 1); g.deck.push(c); note(g, `${c.def.name} is reborn on top of your deck.`); }),
    chooseClass: (s) => choose('Thoughtsense', 'This card becomes the Hero Class of your choice this turn.',
      CLASSES.map((c) => ({ id: c, label: c[0].toUpperCase() + c.slice(1) })), (id) => { if (id) s.classAs = id as HeroClass; }, true),
    copyPlayed: (s) => pick('Morph', 'Play this card as a copy of a Hero you played this turn.',
      g.played.filter((c) => c !== s && c.def.kind === 'hero' && c.def.id !== 'mm_morph'), false, (c) => {
        if (!c || c.def.kind !== 'hero') return;
        s.classAs = (c.classAs ?? c.def.faction) as HeroClass;
        s.teamAs = teamOf(c);
        s.costAs = c.costAs ?? c.def.cost;
        g.atk += c.def.atk; g.rec += c.def.rec;
        note(g, `Morph copies ${c.def.name}.`);
        if (c.def.play) c.def.play(makeFx(g, s), s);
      }),
    recruitToTop: () => { g.recruitTop = true; },
    nameCost: (cb, toBottom = false) => choose('Name a cost', `Choose a number, then reveal the top card of your deck.${toBottom ? ' If it has that cost, put it on the bottom; otherwise it stays on top.' : ''}`,
      Array.from({ length: 11 }, (_, i) => ({ id: String(i), label: String(i) })), (id) => {
        const top = topCard();
        const n = Number(id ?? 0);
        const hit = !!top && cardCost(top.def) === n;
        note(g, top ? `You reveal ${top.def.name} (cost ${cardCost(top.def)}). ${hit ? 'Bullseye!' : 'Miss.'}${toBottom ? (hit ? ' It goes to the bottom of your deck.' : ' It stays on top of your deck.') : ''}` : 'Your deck is empty.');
        if (toBottom && hit && top && g.deck[g.deck.length - 1] === top) { g.deck.pop(); g.deck.unshift(top); }
        cb(hit, top);
      }),
    drawTop: () => drawCards(g, 1),
    koTop: () => { const t = topCard(); if (t) koCard(g, t); },
    moveVillain: () => pick('Great Shark', 'You may move a Villain to an empty city space.', g.city.filter((c): c is CardInst => !!c), true, (v) => {
      if (!v) return;
      const empties = g.city.map((c, i) => (c ? -1 : i)).filter((i) => i >= 0);
      choose('Move to…', `Move ${v.def.name} to which empty space?`, empties.map((i) => ({ id: String(i), label: CITY_NAMES[i] })), (id) => {
        if (id === null) return;
        const from = g.city.indexOf(v);
        g.city[from] = null;
        g.city[Number(id)] = v;
        emit(g, { type: 'enter', uid: v.uid });
      }, true);
    }),
    doubleAttack: () => { g.atk *= 2; g.seaAtk *= 2; note(g, 'Your Attack doubles!'); },
    onFight: (d, r) => { g.hookDraw += d; g.hookRec += r; },
    enableLair: () => { g.lair = true; },
    enableConvert: () => { g.convert = true; },
    summonIcon: () => choose('Backward Summons', 'Choose an icon, then reveal the top card of your deck. If it has that icon, draw it.',
      [{ id: 'rec', label: 'Recruit' }, { id: 'atk', label: 'Attack' }], (id) => {
        const t = topCard();
        if (!t) return;
        const hit = id === 'rec' ? hasRecruitIcon(t.def) : hasAttackIcon(t.def);
        note(g, `You reveal ${t.def.name}. ${hit ? 'Drawn!' : 'No match.'}`);
        if (hit) drawCards(g, 1);
      }),
    putHandOnTop: (s) => pick('Reversed Blast', 'Put another card from your hand on top of your deck.', g.hand.filter((c) => c !== s), false,
      (c) => { if (!c) return; g.hand.splice(g.hand.indexOf(c), 1); g.deck.push(c); }),
    tomes: () => add(g, () => {
      const t = topCard();
      if (!t) return;
      const r = hasRecruitIcon(t.def); const a = hasAttackIcon(t.def);
      if (r) g.rec += 4;
      if (a) g.atk += 4;
      note(g, `You reveal ${t.def.name}: ${r || a ? `${r ? '+4 Recruit ' : ''}${a ? '+4 Attack' : ''}` : 'no icons'}.`);
    }),
    returnSidekick: () => {
      if (!self) return;
      const i = g.played.indexOf(self);
      if (i >= 0) { g.played.splice(i, 1); g.removed.push(self); g.sidekickLeft += 1; }
    },
    rescue: (n) => rescue(g, n),

    wound: (toTop = false) => gainWound(g, toTop),
    topDeckTest: (pred, action) => add(g, () => {
      const t = topCard();
      if (!t) return;
      const cost = cardCost(t.def);
      if (!pred(cost)) { note(g, `You reveal ${t.def.name} — it stays.`); return; }
      if (action === 'ko') koCard(g, t);
      else { g.deck.pop(); g.discard.push(t); note(g, `You reveal and discard ${t.def.name}.`); }
    }),
    discardOrWound: (pred, label, anyCard = false) => add(g, () => {
      const options = handCards().filter(pred);
      if (!options.length) { gainWound(g); return; }
      ask(g, { title: `Discard ${label} or gain a Wound`, detail: 'Pick a card to discard, or skip to gain a Wound.', options, optional: true,
        onPick: (c) => { if (c) { g.hand.splice(g.hand.indexOf(c), 1); g.discard.push(c); } else gainWound(g); } });
      void anyCard;
    }),
    discardMatching: (pred, label) => add(g, () => {
      const options = handCards().filter(pred);
      if (!options.length) { log(g, `You reveal a hand without ${label}.`); return; }
      forcedDiscard(g, pred, `Discard ${label}`);
    }),
    discardClassOr: (cls, orElse) => add(g, () => {
      const options = handCards().filter((c) => isClass(c, cls));
      if (!options.length) { orElse(); return; }
      ask(g, { title: `Discard a ${cls} Hero?`, detail: 'Discard it, or skip to suffer the alternative.', options, optional: true,
        onPick: (c) => { if (c) { g.hand.splice(g.hand.indexOf(c), 1); g.discard.push(c); } else orElse(); } });
    }),
    discardN: (n) => { for (let i = 0; i < n; i += 1) add(g, () => forcedDiscard(g, () => true, 'Discard a card')); },
    discardDownTo: (n) => {
      const loop = () => add(g, () => { if (g.hand.length > n) forcedDiscard(g, () => true, `Discard down to ${n} cards`, () => loop()); });
      loop();
    },
    randomDiscard: (n) => {
      for (let i = 0; i < n && g.hand.length; i += 1) {
        const c = g.hand.splice(Math.floor(g.rng() * g.hand.length), 1)[0];
        g.discard.push(c);
        note(g, `Randomly discarded ${c.def.name}.`);
      }
    },
    drawThenRandomDiscardTo4: () => {
      add(g, () => drawCards(g, 2));
      add(g, () => { while (g.hand.length > 4) fx.randomDiscard(1); });
    },
    captureHeroFromDiscard: (s) => pick('Captured Hero', `${s.def.name} captures a non-grey Hero from your discard pile.`,
      g.discard.filter((c) => c.def.kind === 'hero' && c.def.faction !== 'basic'), false, (c) => {
        if (!c) return;
        g.discard.splice(g.discard.indexOf(c), 1);
        s.captured.push(c);
        note(g, `${s.def.name} captures ${c.def.name}.`);
      }),
    releaseCapturedHero: (s) => {
      for (const h of s.captured.filter((c) => c.def.kind === 'hero')) {
        s.captured.splice(s.captured.indexOf(h), 1);
        choose(h.def.name, 'KO the captured Hero, or gain it?', [{ id: 'gain', label: 'Gain it' }, { id: 'ko', label: 'KO it' }], (id) => {
          if (id === 'ko') { toKOPile(g, h); emit(g, { type: 'ko', uid: h.uid }); } else g.discard.push(h);
        });
      }
    },
    moveToIfEmpty: (s, idx) => {
      const from = g.city.indexOf(s);
      if (from < 0 || g.city[idx]) return;
      g.city[from] = null;
      g.city[idx] = s;
      emit(g, { type: 'enter', uid: s.uid });
      note(g, `${s.def.name} moves to the ${CITY_NAMES[idx]}.`);
    },
    gainTopHero: () => moveTopHero(g),
    becomeStrike: (s) => {
      const i = g.escaped.indexOf(s);
      if (i >= 0) g.escaped.splice(i, 1);
      g.removed.push(s);
      const st = inst(STRIKE);
      note(g, `${s.def.name} becomes a Master Strike!`);
      doStrike(g, st);
    },
    kopesh: (s) => {
      const top = g.villainDeck[g.villainDeck.length - 1];
      if (!top || top.def.kind !== 'strike') return;
      g.villainDeck.pop();
      const vi = g.victory.indexOf(s);
      if (vi >= 0) g.victory.splice(vi, 1);
      g.villainDeck.push(s);
      note(g, `${s.def.name} returns to the top of the Villain Deck — and a Master Strike erupts!`);
      doStrike(g, top);
    },
    playTopIfStrike: () => add(g, () => {
      const top = g.villainDeck[g.villainDeck.length - 1];
      if (!top) return;
      note(g, `Top of the Villain Deck: ${top.def.name}.`);
      if (top.def.kind === 'strike') { g.villainDeck.pop(); emit(g, { type: 'reveal', uid: top.uid, kind: 'strike' }); doStrike(g, top); }
    }),
    revealOrFear: (cls) => { if (countClass(g, cls) > 0) log(g, `You reveal a ${cls} Hero.`); else inspireFear(g, 1); },
    revealOrWound: (cls) => { if (countClass(g, cls) > 0) log(g, `You reveal a ${cls} Hero and avoid harm.`); else gainWound(g); },
    revealPickDraw: (n) => add(g, () => {
      if (n <= 0 || !ensureDeck(g)) return;
      const top = g.deck.slice(-n).reverse();
      ask(g, { title: 'Reveal and draw', detail: `Draw one of the top ${top.length} cards of your deck; the rest go back.`, options: top, optional: false,
        onPick: (c) => { if (!c) return; g.deck.splice(g.deck.indexOf(c), 1); g.hand.push(c); emit(g, { type: 'draw', count: 1 }); } });
    }),
    capture: (s, n) => { for (let i = 0; i < n; i += 1) captureBystander(g, s); },
    skate: (s) => {
      let i = g.city.indexOf(s);
      if (i < 0) return;
      while (i < BRIDGE && !g.city[i + 1]) { g.city[i + 1] = s; g.city[i] = null; i += 1; }
      emit(g, { type: 'enter', uid: s.uid });
    },
    coinflip: (s) => {
      if (g.rng() < 0.5) { note(g, `${s.def.name} flips: Heads.`); inspireHope(g, 1); fx.koYourHero(); return; }
      note(g, `${s.def.name} flips: Tails — and returns to the city!`);
      inspireFear(g, 1);
      const b = g.bystanderDeck.pop();
      if (b) { g.koBystanders += 1; g.ko.push(b); }
      fx.reenter(s, false);
    },
    groupCaptures: (gid) => { for (const v of g.city) if (v && v.def.kind === 'villain' && v.def.groupId === gid) captureBystander(g, v); },
    koCapturedBystander: (s) => {
      const i = s.captured.findIndex((c) => c.def.kind === 'bystander');
      if (i < 0) return;
      const [b] = s.captured.splice(i, 1);
      g.ko.push(b);
      g.koBystanders += 1;
    },
    koClassFromHandDiscard: (classes) => add(g, () => koOwnPrompt(g, false, undefined, [...g.hand, ...g.discard].filter((c) => classes.some((k) => isClass(c, k))), `KO a ${classes.join(' or ')} Hero`)),
    reenter: (s, forward) => add(g, () => {
      const vi = g.victory.indexOf(s);
      if (vi >= 0) g.victory.splice(vi, 1);
      g.stats.defeated = Math.max(0, g.stats.defeated - 1);
      enterCity(g, s);
      if (forward) { const i = g.city.indexOf(s); if (i >= 0 && i < BRIDGE && !g.city[i + 1]) { g.city[i + 1] = s; g.city[i] = null; } }
      // A Villain that enters the city through a card effect still does its Ambush (rulebook p.18).
      const d = s.def as VillainDef;
      if (d.ambush) add(g, () => d.ambush!(makeFx(g, null), s));
    }),
    invert: () => { g.inverted = true; note(g, 'Reality inverts: this turn you fight with Recruit and recruit with Attack.'); },
    gainZeroFromKO: () => {
      const c = g.ko.find((k) => k.def.kind === 'hero' && k.def.cost === 0);
      if (c) { g.ko.splice(g.ko.indexOf(c), 1); g.discard.push(c); note(g, `You gain ${c.def.name} from the KO pile.`); }
    },
    blankNext: () => { g.blankNext = true; },
    gormAmbush: (s) => {
      captureBystander(g, s);
      eachPlayer(g, () => fx.gormTake(s));
    },
    gormTake: (s) => {
      const bys = g.victory.filter((c) => c.def.kind === 'bystander');
      if (!bys.length) { gainWound(g); return; }
      const b = bys[Math.floor(g.rng() * bys.length)];
      g.victory.splice(g.victory.indexOf(b), 1);
      s.captured.push(b);
      emit(g, { type: 'capture', uid: b.uid, by: s.uid });
    },
    hqAllToBottom: () => {
      const cards = g.hq.map((c, i) => (c ? takeFromHQ(g, i) : null)).filter((c): c is CardInst => !!c);
      g.heroDeck.unshift(...shuffle(cards, g.rng));
      for (let i = 0; i < 5; i += 1) refillHQ(g, i);
      note(g, 'The HQ is purged and refilled.');
    },
    hqChooseToBottom: () => {
      const loop = () => pick('Purge the HQ', 'Put any number of HQ Heroes on the bottom of the Hero Deck (skip to stop).', g.hq.filter((c): c is CardInst => !!c), true, (c) => {
        if (!c) return;
        const i = g.hq.indexOf(c);
        takeFromHQ(g, i);
        g.heroDeck.unshift(c);
        refillHQ(g, i);
        loop();
      });
      loop();
    },
    hqToBottomWhere: (pred) => {
      for (let i = 0; i < 5; i += 1) { const c = g.hq[i]; if (c && pred(c)) { takeFromHQ(g, i); g.heroDeck.unshift(c); } }
      for (let i = 0; i < 5; i += 1) refillHQ(g, i);
    },
    koZeroFromDiscardOrRec: () => add(g, () => {
      const opts = g.discard.filter((c) => cardCost(c.def) === 0);
      if (!opts.length) { g.rec += 1; return; }
      koOwnPrompt(g, false, undefined, opts, 'KO a 0-cost card from your discard pile');
    }),
    goonFight: () => add(g, () => {
      const t = topCard();
      if (!t) return;
      if (cardCost(t.def) === 0) koCard(g, t); else { drawCards(g, 1); note(g, `You draw ${t.def.name}.`); }
    }),

    revealTopKONonGrey: (n) => add(g, () => {
      for (let i = 0; i < n; i += 1) {
        if (!ensureDeck(g)) break;
        const idx = g.deck.length - 1 - i;
        if (idx < 0) break;
        const c = g.deck[idx];
        if (c.def.kind === 'hero' && c.def.faction !== 'basic') { koCard(g, c); i -= 1; n -= 1; }
      }
    }),
    revealTopKOZero: (n) => add(g, () => {
      if (!ensureDeck(g)) return;
      const top = g.deck.slice(-n);
      for (const c of top) if (cardCost(c.def) === 0) koCard(g, c);
    }),
    koVPBystanders: (n, woundIfNone) => {
      for (let i = 0; i < n; i += 1) {
        const b = g.victory.find((c) => c.def.kind === 'bystander');
        if (!b) break;
        g.victory.splice(g.victory.indexOf(b), 1);
        g.ko.push(b);
        g.koBystanders += 1;
      }
      if (woundIfNone && !g.victory.some((c) => c.def.kind === 'bystander')) gainWound(g);
    },
    koNonGreyFromDiscard: () => add(g, () => koOwnPrompt(g, false, undefined, g.discard.filter((c) => c.def.kind === 'hero' && c.def.faction !== 'basic'), 'KO a non-grey Hero from your discard pile')),
    koFromDiscardMatching: (pred) => add(g, () => koOwnPrompt(g, false, undefined, g.discard.filter(pred), 'KO a card from your discard pile')),
    polarCyclone: () => {
      const cards = g.hq.map((c, i) => (c ? takeFromHQ(g, i) : null)).filter((c): c is CardInst => !!c);
      g.heroDeck.unshift(...shuffle(cards, g.rng));
      for (let i = 0; i < 5; i += 1) { refillHQ(g, i); if (g.hq[i]) g.frozen[i] = true; }
      emit(g, { type: 'freeze', slots: frozenSlots(g) });
      note(g, 'A polar cyclone refills the HQ with frozen Heroes.');
    },
    freeze: (n) => {
      const up = g.hq.map((c, i) => (c && !g.frozen[i] ? i : -1)).filter((i) => i >= 0);
      shuffle(up, g.rng).slice(0, n).forEach((i) => { g.frozen[i] = true; });
      mixFrozen(g);
      note(g, `${Math.min(n, up.length)} HQ Hero${n > 1 ? 'es' : ''} freeze solid.`);
    },
    freezeAll: () => {
      for (let i = 0; i < 5; i += 1) if (g.hq[i]) g.frozen[i] = true;
      mixFrozen(g);
      note(g, 'The whole HQ freezes. Pay Attack to thaw a Hero before recruiting it.');
    },
    returnBystandersOrWound: (n) => {
      const bys = g.victory.filter((c) => c.def.kind === 'bystander');
      if (bys.length < n) { gainWound(g); return; }
      choose('Smear Campaign', `Return ${n} Bystanders from your Victory Pile, or gain a Wound.`, [{ id: 'ret', label: `Return ${n} Bystanders` }, { id: 'wound', label: 'Gain a Wound' }], (id) => {
        if (id === 'wound') { gainWound(g); return; }
        for (const b of bys.slice(0, n)) { g.victory.splice(g.victory.indexOf(b), 1); g.bystanderDeck.unshift(b); }
      });
    },
    takeover: () => add(g, () => {
      const options = g.hand.filter((c) => hasRecruitIcon(c.def));
      if (!options.length) return;
      forcedDiscard(g, (c) => hasRecruitIcon(c.def), 'Discard a card with a Recruit icon', (c) => { if (c) g.rec += 1; });
    }),
    koHexlingsOrWound: () => {
      const hx = g.victory.filter((c) => c.def.id === 'hx_feral');
      if (hx.length < 3) { gainWound(g); return; }
      choose('Feral Revel', 'KO three Feral Hexlings from your Victory Pile, or gain a Wound.', [{ id: 'ko', label: 'KO 3 Hexlings' }, { id: 'wound', label: 'Gain a Wound' }], (id) => {
        if (id === 'wound') gainWound(g); else for (const c of hx.slice(0, 3)) koCard(g, c);
      });
    },
    hagsBargain: () => add(g, () => {
      const top = g.heroDeck.splice(-3).reverse();
      if (!top.length) return;
      ask(g, { title: 'Hag\'s Bargain', detail: 'Gain one. The rest become Hexed Swine.', options: top, optional: false, onPick: (c) => {
        for (const h of top) { if (h === c) g.discard.push(h); else makeMinion(g, h, 'swine'); }
      } });
    }),
    ownHeroToSwine: () => pick('The Beast Within', 'Put one of your non-grey Heroes beside the Mastermind as Hexed Swine.',
      yourHeroes(g).filter((c) => (c.def as HeroDef).faction !== 'basic'), false, (c) => { if (c) makeMinion(g, c, 'swine'); }),
    gainCopyRecruitHero: () => pick('Glass of Ysolde', 'Gain a copy of one of your Heroes that has a Recruit icon.',
      yourHeroes(g).filter((c) => hasRecruitIcon(c.def)), true, (c) => { if (c) { const n = inst(c.def); g.discard.push(n); note(g, `You gain a copy of ${c.def.name}.`); } }),
    riposte: () => {
      if (g.woundsLeft <= 0) { note(g, 'The Wound Deck is empty — no Wound can become a Master Strike.'); return; }
      g.woundsLeft -= 1;
      g.ko.push(inst(STRIKE));
      if (!isSolo(g)) {
        // The Strike takes effect for everyone except the player who fought this Tactic.
        emit(g, { type: 'strike', safe: false });
        note(g, `A Wound becomes a Master Strike — ${g.players[g.cur].name} is spared.`);
        const fighter = g.cur;
        add(g, () => { g.exempt = fighter; });
        add(g, () => g.mastermind.strike(makeFx(g, null)));
        add(g, () => { g.exempt = -1; });
        return;
      }
      emit(g, { type: 'strike', safe: true });
      note(g, 'A Wound becomes a Master Strike — you are spared, but the Strike now lies face up.');
      // Epic Vane's Strike also checks the Villain Deck; that part isn't aimed at a player.
      if (g.mastermind.baseId === 'vane' && g.mastermind.epic) fx.playTopIfStrike();
    },
    discardAscendantOrKO: () => add(g, () => {
      const opts = g.hand.filter((c) => c.def.kind === 'hero' && teamOf(c) === 'ascendant');
      const koIt = () => koOwnPrompt(g, false, undefined, yourHeroes(g).filter((c) => (c.def as HeroDef).faction !== 'basic'), 'KO one of your non-grey Heroes');
      if (!opts.length) { koIt(); return; }
      ask(g, { title: 'Starsteel Blade', detail: 'Discard an Ascendant Hero, or skip to KO one of your non-grey Heroes.', options: opts, optional: true,
        onPick: (c) => { if (c) { g.hand.splice(g.hand.indexOf(c), 1); g.discard.push(c); } else koIt(); } });
    }),
    corruptBodyguard: () => pick('Turn a Hero', isSolo(g) ? 'Put a non-grey Hero from your discard pile beside the Mastermind as a Corrupted Bodyguard.' : 'Put a non-grey Hero from any player\'s discard pile beside the Mastermind as a Corrupted Bodyguard.',
      turnOrder(g, g.who).flatMap((i) => g.players[i].discard).filter((c) => c.def.kind === 'hero' && c.def.faction !== 'basic'), false, (c) => { if (c) makeMinion(g, c, 'bodyguard'); }),
    swineStrike: (n) => {
      let taken = 0;
      for (let i = 0; i < 5 && taken < n; i += 1) {
        const c = g.hq[i];
        if (!c) continue;
        takeFromHQ(g, i);
        makeMinion(g, c, 'swine');
        refillHQ(g, i);
        taken += 1;
      }
      eachPlayer(g, () => {
        const ng = g.discard.filter((c) => c.def.kind === 'hero' && c.def.faction !== 'basic').sort((x, y) => cardCost(x.def) - cardCost(y.def));
        if (ng[0]) makeMinion(g, ng[0], 'swine');
      });
    },
    koClassOrWound: (cls) => add(g, () => {
      const opts = yourHeroes(g).filter((c) => isClass(c, cls));
      if (!opts.length) { gainWound(g); return; }
      ask(g, { title: `KO a ${cls} Hero or gain a Wound`, detail: 'Pick a Hero to KO, or skip to gain a Wound.', options: opts, optional: true,
        onPick: (c) => { if (c) koCard(g, c); else gainWound(g); } });
    }),

    schemeCount: (n) => { g.scheme.counter += n; },
    evilWins: (reason) => lose(g, reason),
    shuffleTwistBack: (card) => {
      const i = g.ko.indexOf(card);
      if (i >= 0) g.ko.splice(i, 1);
      g.villainDeck.splice(Math.floor(g.rng() * (g.villainDeck.length + 1)), 0, card);
      g.endAfterTurn = g.endAfterTurn === 'villain' ? '' : g.endAfterTurn;
    },
    playVillainCard: () => add(g, () => playVillainCard(g)),
    playInsurgents: (n) => { for (let i = 0; i < n; i += 1) add(g, () => playVillainCard(g, g.scheme.insurgents)); },
    isleTwist: () => {
      const armies = g.ko.filter((c) => c.def.kind === 'twist').length;
      const vk = g.players.flatMap((p) => [...p.hand, ...p.discard]).filter((c) => c.def.kind === 'hero' && c.def.heroId === 'valkyr').length;
      const diff = armies - vk;
      if (diff <= 0) { note(g, `The Shieldmaidens hold (${armies} armies vs ${vk} Valkyr cards).`); return; }
      for (let i = 0; i < diff; i += 1) {
        const b = g.bystanderDeck.pop() ?? (() => {
          for (const i of turnOrder(g)) { const pile = g.players[i].victory; const v = pile.find((c) => c.def.kind === 'bystander'); if (v) { pile.splice(pile.indexOf(v), 1); return v; } }
          return undefined;
        })();
        if (!b) break;
        g.removed.push(b);
        g.scheme.captured += 1;
      }
      note(g, `The invaders capture ${diff} Shieldmaiden${diff > 1 ? 's' : ''}.`);
    },
    laborDue: (n) => { g.laborDue = n; note(g, `A new Trial: spend ${n} Recruit or Attack this turn (Special → Complete Trial).`); },
    biovaultTwist: (card) => {
      if (g.city[BANK]) {
        for (let i = 0; i < 5; i += 1) { const c = g.hq[i]; if (c) { takeFromHQ(g, i); toKOPile(g, c); emit(g, { type: 'hqKO', uid: c.uid, hqIndex: i }); } }
        for (let i = 0; i < 5; i += 1) refillHQ(g, i);
        note(g, 'A Villain holds the Bank — every HQ Hero is infected and KO\'d.');
        return;
      }
      const i = g.ko.indexOf(card);
      if (i >= 0) g.ko.splice(i, 1);
      const v = inst(VIROLOGIST);
      g.city[BANK] = v;
      emit(g, { type: 'reveal', uid: v.uid, kind: 'villain' });
      emit(g, { type: 'enter', uid: v.uid });
      note(g, 'A Cult Virologist seizes the Bank.');
    },
    releaseAside: () => {
      const v = g.scheme.aside;
      if (!v) return;
      g.scheme.aside = null;
      g.scheme.blockMM = true;
      add(g, () => {
        emit(g, { type: 'reveal', uid: v.uid, kind: 'villain' });
        enterCity(g, v);
        const d = v.def as VillainDef;
        if (d.ambush) add(g, () => d.ambush!(makeFx(g, null), v));
      });
    },

    reporterRescue: () => {
      const trans = [...g.played.filter((c) => !c.gone), ...g.hand, ...g.discard].filter((c) => c.def.kind === 'hero' && !!c.def.transformsTo);
      const choices: Choice[] = [{ id: 'rec', label: '+1 Recruit' }];
      if (trans.length) choices.push({ id: 'tf', label: 'Transform a Hero' });
      choose('Ace Reporter', 'Choose one.', choices, (id) => {
        if (id !== 'tf') { g.rec += 1; return; }
        pick('Transform', 'Transform one of your Heroes; the Transformed card goes to your hand.', trans, false, (c) => { if (c) fx.transform(c); });
      });
    },
    reorderVillainTop: (n) => {
      const top = g.villainDeck.splice(-n);
      if (!top.length) return;
      const order: CardInst[] = [];
      const loop = () => add(g, () => {
        const rest = top.filter((c) => !order.includes(c));
        if (rest.length <= 1) { order.push(...rest); g.villainDeck.push(...[...order].reverse()); note(g, 'You rearrange the top of the Villain Deck.'); return; }
        ask(g, { title: 'Flight Lieutenant', detail: `Choose the card to put ${order.length === 0 ? 'on top' : 'next'} of the Villain Deck.`, options: rest, optional: false,
          onPick: (c) => { if (c) order.push(c); loop(); } });
      });
      loop();
    },
  };
  return fx;
}

// ---------------------------------------------------------------- player actions

function canAct(g: GameState): boolean {
  return g.phase === 'main' && !g.pending && g.queue.length === 0;
}

/** Recruiting and fighting are off once you've healed this turn. */
function canEngage(g: GameState): boolean {
  return canAct(g) && !g.healed;
}

export function canPlayCard(g: GameState, c: CardInst): boolean {
  return c.def.kind === 'hero' && (!c.def.canPlay || c.def.canPlay(g, c));
}

export function playCard(g: GameState, uid: number): boolean {
  if (!canAct(g)) return false;
  const i = g.hand.findIndex((c) => c.uid === uid);
  if (i < 0) return false;
  const c = g.hand[i];
  if (c.def.kind !== 'hero' || !canPlayCard(g, c)) return false;
  const def = c.def;
  exec(g, () => {
    g.hand.splice(i, 1);
    g.played.push(c);
    g.atk += def.atk;
    g.rec += def.rec;
    let blank = false;
    if (g.blankNext && def.faction !== 'basic') { blank = true; g.blankNext = false; note(g, `${def.name}'s text box is blank this turn.`); }
    const tokens = [...def.text.matchAll(/\[(\w+)\](?:\[(\w+)\])?:/g)];
    const power = !blank && tokens.some((m) => {
      const need = m[2] ? 2 : 1;
      return g.played.filter((p) => p !== c && p.def.kind === 'hero' && (isClass(p, m[1] as Faction) || teamOf(p) === m[1])).length >= need;
    });
    emit(g, { type: 'play', uid: c.uid, power });
    if (!blank && def.play) def.play(makeFx(g, c), c);
  });
  run(g);
  return true;
}

export function playAll(g: GameState, limit = Infinity): number {
  let n = 0;
  // Group by class so superpowers line up; greys first, transforms early.
  const order = (c: CardInst) => (c.def.kind === 'hero' ? (c.def.faction === 'basic' ? -1 : c.def.cost) : 99);
  for (let guard = 0; guard < 40 && n < limit; guard += 1) {
    if (!canAct(g)) break;
    const playable = g.hand.filter((c) => canPlayCard(g, c) && c.def.id !== 'sl_nova');
    if (!playable.length) {
      const nova = g.hand.find((c) => c.def.id === 'sl_nova');
      if (nova) { playCard(g, nova.uid); n += 1; continue; }
      break;
    }
    playable.sort((a, b) => order(a) - order(b));
    const playedK = new Set(g.played.flatMap((p) => (p.def.kind === 'hero' ? [p.classAs ?? p.def.faction, p.def.team] : [])));
    const pick = playable.find((c) => c.def.kind === 'hero' && c.def.faction !== 'basic' && [...c.def.text.matchAll(/\[(\w+)\]:/g)].some((m) => playedK.has(m[1] as Faction))) ?? playable[0];
    playCard(g, pick.uid);
    n += 1;
  }
  return n;
}

function defeatVillain(g: GameState, idx: number): void {
  const v = g.city[idx];
  if (!v) return;
  g.city[idx] = null;
  g.victory.push(v);
  g.stats.defeated += 1;
  emit(g, { type: 'defeat', uid: v.uid, cityIndex: idx });
  log(g, `Defeated ${v.def.name}! +${(v.def as VillainDef).vp} VP`);
  for (const b of v.captured.filter((c) => c.def.kind === 'bystander')) { v.captured.splice(v.captured.indexOf(b), 1); rescueCard(g, b); }
  const def = v.def;
  if (def.kind === 'villain' && def.fight) add(g, () => def.fight!(makeFx(g, null), v, idx));
  afterFight(g);
}

export function canFightVillain(g: GameState, idx: number): boolean {
  const v = g.city[idx];
  if (!canEngage(g) || !v) return false;
  const sh = shieldsLeft(v);
  if (sh) { const s = (v.def as VillainDef).shield!; return fightBudget(g, false) >= s.atk && recruitBudget(g) >= s.rec; }
  return fightBudget(g, idx === 0 || idx === BRIDGE) >= villainStrength(g, v, idx);
}

export function fightVillain(g: GameState, idx: number): boolean {
  if (!canFightVillain(g, idx)) return false;
  const v = g.city[idx]!;
  exec(g, () => {
    if (shieldsLeft(v)) {
      const s = (v.def as VillainDef).shield!;
      payFight(g, s.atk, false);
      payRecruit(g, s.rec);
      const bi = v.captured.findIndex((c) => c.def.kind === 'bystander');
      const [b] = v.captured.splice(bi, 1);
      note(g, `You clear a ${s.label} and rescue the Bystander.`);
      rescueCard(g, b);
      g.actedThisTurn = true;
      return;
    }
    payFight(g, villainStrength(g, v, idx), idx === 0 || idx === BRIDGE);
    defeatVillain(g, idx);
  });
  run(g);
  return true;
}

export function mastermindBlocked(g: GameState): string {
  if (g.minions.some((m) => m.minion === 'bodyguard')) return 'A Corrupted Bodyguard protects the Mastermind.';
  if (g.scheme.blockMM && g.city.some((c) => c?.def.id === 'cr_inverso')) return 'You can\'t fight the Mastermind while Inverso is in the city.';
  return '';
}

/** Final Blow: all Tactics are gone but the Mastermind card itself still stands. */
export function finalBlowDue(g: GameState): boolean {
  return !!g.settings.finalBlow && g.tactics.length === 0 && !g.victoryAssured && g.phase === 'main';
}

/** The Mastermind is beaten: solo wins at once; multiplayer finishes the turn first (rulebook p.13). */
function mastermindFalls(g: GameState): void {
  if (isSolo(g)) { add(g, () => win(g)); return; }
  g.victoryAssured = true;
  note(g, `${g.mastermind.name} is beaten! Victory is assured — finish your turn to grab more VP.`);
}

export function canFightMastermind(g: GameState): boolean {
  if (!canEngage(g) || (g.tactics.length === 0 && !finalBlowDue(g)) || mastermindBlocked(g)) return false;
  const extra = g.mastermind.extraRecruit?.(g) ?? 0;
  return fightBudget(g, true) >= mastermindStrength(g) && recruitBudget(g) >= extra;
}

export function fightMastermind(g: GameState): boolean {
  if (!canFightMastermind(g)) return false;
  if (finalBlowDue(g)) {
    exec(g, () => {
      payFight(g, mastermindStrength(g), true);
      payRecruit(g, g.mastermind.extraRecruit?.(g) ?? 0);
      for (const b of g.mastermindHostages.splice(0)) rescueCard(g, b);
      const m = inst(g.mastermind);
      g.victory.push(m);
      emit(g, { type: 'mastermind', tactic: m.uid, remaining: 0 });
      log(g, `Final Blow! ${g.mastermind.name} goes into your Victory Pile.`);
      afterFight(g);
      mastermindFalls(g);
    });
    run(g);
    return true;
  }
  exec(g, () => {
    payFight(g, mastermindStrength(g), true);
    payRecruit(g, g.mastermind.extraRecruit?.(g) ?? 0);
    for (const b of g.mastermindHostages.splice(0)) rescueCard(g, b);
    const t = g.tactics.splice(Math.floor(g.rng() * g.tactics.length), 1)[0];
    g.victory.push(t);
    emit(g, { type: 'mastermind', tactic: t.uid, remaining: g.tactics.length });
    log(g, `You strike ${g.mastermind.name}! Tactic claimed: ${t.def.name}.`);
    const def = t.def as SimpleDef;
    if (def.fight) add(g, () => def.fight!(makeFx(g, null)));
    afterFight(g);
    if (g.tactics.length === 0) {
      if (g.settings.finalBlow) note(g, `No Tactics remain — strike ${g.mastermind.name} one final time to win!`);
      else mastermindFalls(g);
    }
  });
  run(g);
  return true;
}

export function canFightMinion(g: GameState): boolean {
  const m = g.minions[g.minions.length - 1];
  return !!m && canEngage(g) && fightBudget(g, false) >= villainStrength(g, m);
}

export function fightMinion(g: GameState): boolean {
  if (!canFightMinion(g)) return false;
  const m = g.minions[g.minions.length - 1];
  exec(g, () => {
    payFight(g, villainStrength(g, m), false);
    g.minions.pop();
    m.minion = undefined;
    g.stats.defeated += 1;
    emit(g, { type: 'defeat', uid: m.uid, cityIndex: -1 });
    ask(g, { title: m.def.name, detail: 'KO this card, or gain it as a Hero?', options: [], choices: [{ id: 'gain', label: 'Gain it' }, { id: 'ko', label: 'KO it' }], optional: false,
      onPick: () => {}, onChoice: (id) => { if (id === 'ko') toKOPile(g, m); else g.discard.push(m); } });
    afterFight(g);
  });
  run(g);
  return true;
}

export function unfreezeCost(g: GameState): number { return g.mastermind.baseId === 'rime' && g.mastermind.epic ? 2 : 1; }

export function unfreeze(g: GameState, idx: number): boolean {
  if (!canEngage(g) || !g.frozen[idx] || !g.hq[idx] || fightBudget(g, false) < unfreezeCost(g)) return false;
  exec(g, () => { payFight(g, unfreezeCost(g), false); g.frozen[idx] = false; emit(g, { type: 'thaw', index: idx }); note(g, `You thaw ${g.hq[idx]!.def.name}.`); });
  run(g);
  return true;
}

export function canRecruitHQ(g: GameState, idx: number): boolean {
  const h = g.hq[idx];
  return canEngage(g) && !!h && !g.frozen[idx] && recruitBudget(g) >= cardCost(h.def);
}

export function recruitHQ(g: GameState, idx: number): boolean {
  if (!canRecruitHQ(g, idx)) return false;
  const h = g.hq[idx]!;
  exec(g, () => {
    payRecruit(g, cardCost(h.def));
    g.actedThisTurn = true;
    takeFromHQ(g, idx);
    if (g.recruitTop) { g.recruitTop = false; g.deck.push(h); note(g, `${h.def.name} goes on top of your deck.`); } else g.discard.push(h);
    g.stats.recruited += 1;
    emit(g, { type: 'recruit', uid: h.uid, from: 'hq', hqIndex: idx });
    log(g, `Recruited ${h.def.name}.`);
    refillHQ(g, idx);
  });
  run(g);
  return true;
}

export function recruitSupport(g: GameState): boolean {
  if (!canEngage(g) || g.supportLeft <= 0 || recruitBudget(g) < SUPPORT.cost) return false;
  exec(g, () => {
    payRecruit(g, SUPPORT.cost);
    g.actedThisTurn = true;
    g.supportLeft -= 1;
    const c = inst(SUPPORT);
    if (g.recruitTop) { g.recruitTop = false; g.deck.push(c); } else g.discard.push(c);
    g.stats.recruited += 1;
    emit(g, { type: 'recruit', uid: c.uid, from: 'support', hqIndex: -1 });
    log(g, `Recruited a ${SUPPORT.name}.`);
  });
  run(g);
  return true;
}

export function recruitSidekick(g: GameState): boolean {
  if (!canEngage(g) || g.sidekickUsed || g.sidekickLeft <= 0 || recruitBudget(g) < SIDEKICK.cost) return false;
  exec(g, () => {
    payRecruit(g, SIDEKICK.cost);
    g.actedThisTurn = true;
    g.sidekickUsed = true;
    g.sidekickLeft -= 1;
    const c = inst(SIDEKICK);
    if (g.recruitTop) { g.recruitTop = false; g.deck.push(c); } else g.discard.push(c);
    g.stats.recruited += 1;
    emit(g, { type: 'recruit', uid: c.uid, from: 'sidekick', hqIndex: -1 });
    log(g, `Recruited a ${SIDEKICK.name}.`);
  });
  run(g);
  return true;
}

export function canRecover(g: GameState): boolean {
  return canAct(g) && !g.actedThisTurn && g.hand.some((c) => c.def.kind === 'wound');
}

export function recover(g: GameState): boolean {
  if (!canRecover(g)) return false;
  let n = 0;
  for (let i = g.hand.length - 1; i >= 0; i -= 1) {
    if (g.hand[i].def.kind === 'wound') { const [w] = g.hand.splice(i, 1); g.ko.push(w); n += 1; }
  }
  g.healed = true;
  emit(g, { type: 'heal', count: n });
  log(g, `Healing — ${n} Wound${n > 1 ? 's' : ''} KO'd. No recruiting or fighting for the rest of this turn.`);
  return true;
}

// ---------------------------------------------------------------- special actions

export interface SpecialAction { id: string; label: string; detail: string; enabled: boolean }

export function specialActions(g: GameState): SpecialAction[] {
  const out: SpecialAction[] = [];
  if (g.phase !== 'main') return out;
  const ok = canAct(g);
  out.push({ id: 'crime', label: 'Fight Crime', detail: 'Once per turn: spend 3 Attack to Inspire Hope or Inspire Fear (no overflow).', enabled: ok && !g.healed && !g.fightCrimeUsed && fightBudget(g, false) >= 3 });
  if (g.laborDue > 0) out.push({ id: 'labor', label: `Complete Trial (${g.laborDue})`, detail: `Spend ${g.laborDue} Recruit or Attack to Inspire Hope. If you don't, Fear rises and a citizen is lost.`, enabled: ok && (recruitBudget(g) >= g.laborDue || fightBudget(g, false) >= g.laborDue) });
  if (g.convert) out.push({ id: 'convert', label: '7 Recruit → 7 Attack', detail: 'Once this turn: spend 7 Recruit to get 7 Attack.', enabled: ok && g.rec >= 7 });
  if (g.lair) {
    const multi = g.players.length > 1;
    out.push({ id: 'lair', label: 'Raid the Lair', detail: `Once this turn: fight a Henchman from ${multi ? 'any' : 'your'} Victory Pile and put it into yours.`, enabled: ok && !g.healed && lairTargets(g).length > 0 });
  }
  return out;
}

export function doSpecial(g: GameState, id: string): boolean {
  const a = specialActions(g).find((s) => s.id === id);
  if (!a || !a.enabled) return false;
  exec(g, () => {
    switch (id) {
      case 'crime':
        payFight(g, 3, false);
        g.fightCrimeUsed = true;
        g.actedThisTurn = true;
        ask(g, { title: 'Fight Crime', detail: 'Inspire Hope or Inspire Fear (this cannot overflow the track).', options: [],
          choices: [{ id: 'hope', label: 'Inspire Hope' }, { id: 'fear', label: 'Inspire Fear' }], optional: false, onPick: () => {},
          onChoice: (c) => { if (c === 'fear') inspireFear(g, 1, false); else inspireHope(g, 1, false); } });
        break;
      case 'labor': {
        const n = g.laborDue;
        const pay = (kind: string | null) => { if (kind === 'atk') payFight(g, n, false); else payRecruit(g, n); g.laborDue = 0; inspireHope(g, 1); note(g, 'Trial complete — Hope rises.'); };
        const canR = recruitBudget(g) >= n; const canA = fightBudget(g, false) >= n;
        if (canR && canA) ask(g, { title: 'Complete Trial', detail: `Spend ${n} of which?`, options: [], choices: [{ id: 'rec', label: `${n} Recruit` }, { id: 'atk', label: `${n} Attack` }], optional: false, onPick: () => {}, onChoice: pay });
        else pay(canR ? 'rec' : 'atk');
        break;
      }
      case 'convert':
        g.rec -= 7; g.atk += 7; g.convert = false;
        note(g, '7 Recruit becomes 7 Attack.');
        break;
      case 'lair': {
        const opts = lairTargets(g);
        const multi = g.players.length > 1;
        ask(g, { title: 'Raid the Lair', detail: multi ? 'Fight a Henchman from any Victory Pile. One from a rival\'s pile moves into yours (and its VP with it).' : 'Fight a Henchman from your Victory Pile again.', options: opts, optional: true, onPick: (c) => {
          if (!c) return;
          g.lair = false;
          payFight(g, villainStrength(g, c, -1), false);
          const from = g.players.find((p) => p.victory.includes(c));
          if (from && from.id !== g.who) {
            from.victory.splice(from.victory.indexOf(c), 1);
            g.victory.push(c);
            note(g, `You raid ${from.name}'s lair and take ${c.def.name} into your Victory Pile.`);
          } else note(g, `You raid the lair and beat ${c.def.name} again.`);
          const d = c.def as VillainDef;
          if (d.fight) add(g, () => d.fight!(makeFx(g, null), c, -1));
          afterFight(g);
        } });
        break;
      }
      default: break;
    }
  });
  run(g);
  return true;
}

export function endTurn(g: GameState): boolean {
  if (!canAct(g)) return false;
  g.who = g.cur;
  exec(g, () => {
    if (g.laborDue > 0) {
      note(g, 'Trial failed — Fear rises and a citizen is lost.');
      inspireFear(g, 1);
      const b = g.bystanderDeck.pop();
      if (b) { g.removed.push(b); g.escapedBystanders += 1; }
      g.laborDue = 0;
    }
    add(g, () => {
      const back: CardInst[] = [];
      for (const c of g.played.splice(0)) {
        c.classAs = undefined;
        c.teamAs = undefined;
        c.costAs = undefined;
        if (c.gone) { c.gone = false; g.removed.push(c); } else if (c.aside) { c.aside = false; back.push(c); } else g.discard.push(c);
      }
      g.discard.push(...g.hand.splice(0));
      emit(g, { type: 'endTurn' });
      drawCards(g, 6 + (g.settings.mods?.hand ?? 0) + g.extraDraw);
      g.extraDraw = 0;
      g.hand.push(...back);
      if (g.victoryAssured) { win(g); return; }
      if (g.endAfterTurn) {
        const reason = g.endAfterTurn === 'villain' ? 'Stalemate — the Villain Deck ran out before the Mastermind fell.' : 'Stalemate — the Hero Deck ran out before the Mastermind fell.';
        if (isSolo(g)) lose(g, reason); else tie(g, reason);
        return;
      }
      if (g.extraTurnPending) { g.extraTurnPending = false; g.extraTurnTaken = true; startTurn(g, true); return; }
      if (!isSolo(g)) {
        g.cur = g.who = turnOrder(g)[1];
        emit(g, { type: 'seat', player: g.cur });
        log(g, `— ${g.players[g.cur].name}'s turn —`);
      }
      startTurn(g);
    });
  });
  run(g);
  return true;
}

export function resolvePrompt(g: GameState, uid: number | null): boolean {
  const p = g.pending;
  if (!p || p.choices) return false;
  const pick = uid === null ? null : p.options.find((o) => o.uid === uid) ?? null;
  if (!pick && !p.optional) return false;
  g.pending = null;
  exec(g, () => p.onPick(pick));
  run(g);
  return true;
}

export function resolveChoice(g: GameState, id: string | null): boolean {
  const p = g.pending;
  if (!p || !p.choices) return false;
  if (id !== null && !p.choices.some((c) => c.id === id)) return false;
  if (id === null && !p.optional) return false;
  g.pending = null;
  exec(g, () => p.onChoice?.(id));
  run(g);
  return true;
}

export function cardVP(c: CardInst): number {
  return (c.def as VillainDef | SimpleDef | MastermindDef).vp ?? 0;
}

/** VP in a seat's Victory Pile (default: the player effects currently act on). */
export function totalVP(g: GameState, seatIndex = g.who): number {
  return g.players[seatIndex].victory.reduce((s, c) => s + cardVP(c), 0);
}

export interface Standing { seat: number; name: string; ai: boolean; vp: number; wounds: number; tactics: number; villains: number; bystanders: number; place: number }

/**
 * Final standings: most VP wins (rulebook p.2). House tiebreak for equal VP: fewer Wounds,
 * then more Mastermind Tactics; still equal = shared place.
 */
export function standings(g: GameState): Standing[] {
  const rows = g.players.map((p): Standing => {
    const all = [...p.deck, ...p.hand, ...p.discard, ...p.played];
    return { seat: p.id, name: p.name, ai: p.ai, vp: totalVP(g, p.id), wounds: all.filter((c) => c.def.kind === 'wound').length,
      tactics: p.victory.filter((c) => c.def.kind === 'tactic' || c.def.kind === 'mastermind').length,
      villains: p.victory.filter((c) => c.def.kind === 'villain').length, bystanders: p.victory.filter((c) => c.def.kind === 'bystander').length, place: 0 };
  });
  const cmp = (a: Standing, b: Standing) => b.vp - a.vp || a.wounds - b.wounds || b.tactics - a.tactics;
  rows.sort(cmp);
  rows.forEach((r, i) => { r.place = i > 0 && cmp(rows[i - 1], r) === 0 ? rows[i - 1].place : i + 1; });
  return rows;
}

/** Solo scoring: VP − 3 per Twist played − 1 per escaped Villain − 1 per escaped Bystander. */
export function soloScore(g: GameState): { vp: number; twists: number; villains: number; bystanders: number; total: number } {
  const vp = totalVP(g);
  const twists = g.twistTotal - g.villainDeck.filter((c) => c.def.kind === 'twist').length;
  const villains = g.escaped.filter((c) => c.def.kind === 'villain').length;
  const bystanders = g.escapedBystanders;
  return { vp, twists, villains, bystanders, total: vp - 3 * twists - villains - bystanders };
}

export function drainEvents(g: GameState): GameEvent[] {
  return g.events.splice(0);
}

export function describe(def: CardDef): string {
  return plainText(def.text);
}

/** Greedy bot used by automated playtests and the balance sim. */
export function botStep(g: GameState): boolean {
  if (g.phase !== 'main') return false;
  if (g.pending) {
    const p = g.pending;
    if (p.choices) {
      const ids = p.choices.map((c) => c.id);
      // Relic: keep the Hero for yourself while you can (competitive play).
      if (p.title === 'Relic') { resolveChoice(g, ids.includes(String(g.who)) ? String(g.who) : ids[0]); return true; }
      const pref = ['yes', 'reveal', 'strike', 'spear', 'phalanx', 'bright', 'home', 'shark', 'lore', 'gain', 'olive', 'justice', 'rec', 'hope', 'ret', 'ko', 'v', '0'];
      const choice = pref.find((x) => ids.includes(x)) ?? ids[0];
      resolveChoice(g, choice ?? null);
      return true;
    }
    if (p.title === 'Raid the Lair') {
      const owner = (c: CardInst) => g.players.find((pl) => pl.victory.includes(c))?.id ?? g.who;
      const theirs = p.options.filter((c) => owner(c) !== g.who);
      if (theirs.length) {
        // Taking a Henchman swings VP both ways: hit the rival who's furthest ahead.
        theirs.sort((a, b) => totalVP(g, owner(b)) - totalVP(g, owner(a)) || cardVP(b) - cardVP(a));
        resolvePrompt(g, theirs[0].uid);
        return true;
      }
    }
    const ranked = [...p.options].sort((a, b) => score(a) - score(b));
    const title = p.title.toLowerCase();
    const wantsBest = title.includes('gain') || title.includes('draw') || title.includes('reborn') || title.includes('bargain') || title.includes('glass');
    const choice = wantsBest ? ranked[ranked.length - 1] : ranked[0];
    if (p.optional && title.includes('slipstream')) { resolvePrompt(g, null); return true; }
    if (p.optional && title.includes('purge')) { resolvePrompt(g, null); return true; }
    resolvePrompt(g, choice?.uid ?? null);
    return true;
  }
  if (g.hand.some((c) => canPlayCard(g, c))) { if (playAll(g) > 0) return true; }
  const sp = specialActions(g);
  if (sp.find((s) => s.id === 'labor' && s.enabled)) { doSpecial(g, 'labor'); return true; }
  // Threats first: a villain about to escape, or one the Scheme punishes; then the Mastermind; then the rest.
  const full = g.city.filter(Boolean).length;
  const sid = g.schemeDef.id;
  const urgent = (i: number): boolean => {
    const v = g.city[i];
    if (!v) return false;
    if (i === BRIDGE && (full >= 4 || sid === 's_reckoning')) return true;
    if (i === BANK && (sid === 's_biovault' || sid === 's_council')) return true;
    if (sid === 's_cyclone' && g.scheme.tornado === i) return true;
    if (sid === 's_council' && v.def.kind === 'villain' && v.def.henchman) return true;
    if (sid === 's_invert' && v.def.id === 'cr_inverso') return true;
    return v.captured.length > 0 && i >= STREETS;
  };
  // Healing gives up the whole turn's recruiting and fighting, so only heal when that costs little.
  if (canRecover(g)) {
    const wounds = g.hand.filter((c) => c.def.kind === 'wound').length;
    const anyUrgent = [0, 1, 2, 3, 4].some((i) => urgent(i) && canFightVillain(g, i));
    const anyFight = canFightMastermind(g) || [0, 1, 2, 3, 4].some((i) => canFightVillain(g, i));
    if ((wounds >= 2 && !anyUrgent && !canFightMastermind(g)) || (!anyFight && recruitBudget(g) < 3)) { recover(g); return true; }
  }
  if (g.healed) { endTurn(g); return true; }
  if (!isSolo(g) && rivalFight(g, urgent)) return true;
  for (let i = 4; i >= 0; i -= 1) if (urgent(i) && canFightVillain(g, i)) { fightVillain(g, i); return true; }
  if (canFightMastermind(g)) { fightMastermind(g); return true; }
  for (let i = 4; i >= 0; i -= 1) if (canFightVillain(g, i)) { fightVillain(g, i); return true; }
  if (canFightMinion(g)) { fightMinion(g); return true; }
  if (sp.find((s) => s.id === 'convert' && s.enabled)) { doSpecial(g, 'convert'); return true; }
  if (sp.find((s) => s.id === 'lair' && s.enabled)) { doSpecial(g, 'lair'); return true; }
  let best = -1;
  for (let i = 0; i < 5; i += 1) {
    const h = g.hq[i];
    if (h && canRecruitHQ(g, i) && (best < 0 || heroValue(h) > heroValue(g.hq[best]!))) best = i;
  }
  if (best >= 0 && cardCost(g.hq[best]!.def) >= 3) { recruitHQ(g, best); return true; }
  for (let i = 0; i < 5; i += 1) if (g.frozen[i] && fightBudget(g, false) >= unfreezeCost(g) && g.hq[i] && recruitBudget(g) >= cardCost(g.hq[i]!.def)) { unfreeze(g, i); return true; }
  if (recruitBudget(g) >= 3 && g.supportLeft > 0) { recruitSupport(g); return true; }
  if (recruitBudget(g) >= 2 && !g.sidekickUsed && g.sidekickLeft > 0) { recruitSidekick(g); return true; }
  if (best >= 0) { recruitHQ(g, best); return true; }
  if (sp.find((s) => s.id === 'crime' && s.enabled)) { doSpecial(g, 'crime'); return true; }
  endTurn(g);
  return true;
  function heroValue(c: CardInst): number {
    const d = c.def;
    if (d.kind !== 'hero') return 0;
    const synergy = g.deck.concat(g.discard, g.hand, g.played).filter((x) => x.def.kind === 'hero' && x.def.faction === d.faction).length;
    return d.cost * 2 + (d.atk > 0 || d.atkPlus ? 2 : 0) + Math.min(3, synergy * 0.5);
  }
  function score(c: CardInst): number {
    if (c.def.kind === 'wound') return -10;
    if (c.def.kind === 'villain') return -villainStrength(g, c, -1);
    return cardCost(c.def);
  }
}

/**
 * Multiplayer AI: pick the most valuable fight this turn, weighted by the seat's style.
 * - hero: beating the Mastermind and stopping threats come first (everyone loses if evil wins).
 * - balanced: VP, with a strong pull toward the Mastermind when the Scheme is close to winning.
 * - hunter: VP above all; still turns on the Mastermind when evil is about to win.
 */
function rivalFight(g: GameState, urgent: (i: number) => boolean): boolean {
  const style = g.players[g.cur].style;
  const danger = !!g.schemeDef.danger?.(g);
  const w = { hero: { vp: 0.6, mm: 6, urgent: 5 }, balanced: { vp: 1, mm: 2, urgent: 2.5 }, hunter: { vp: 1.4, mm: 0, urgent: 0.5 } }[style];
  type Target = { value: number; go: () => void };
  const targets: Target[] = [];
  if (canFightMastermind(g)) {
    const vp = 6 + g.mastermindHostages.length;
    targets.push({ value: vp * w.vp + w.mm + (danger ? 8 : 0) + (g.tactics.length <= 1 ? 3 : 0), go: () => fightMastermind(g) });
  }
  for (let i = 0; i < 5; i += 1) {
    const v = g.city[i];
    if (!v || !canFightVillain(g, i)) continue;
    const vp = (shieldsLeft(v) ? 0 : (v.def as VillainDef).vp ?? 0) + v.captured.filter((c) => c.def.kind === 'bystander').length;
    targets.push({ value: vp * w.vp + (urgent(i) ? w.urgent : 0) + i * 0.1, go: () => fightVillain(g, i) });
  }
  if (!targets.length) return false;
  targets.sort((a, b) => b.value - a.value);
  targets[0].go();
  return true;
}

export { HERO_SETS, VILLAIN_GROUPS, HENCHMEN_GROUPS, MASTERMINDS, SCHEMES, CITY_NAMES };
