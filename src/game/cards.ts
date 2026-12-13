// Neon Vigil card types and shared basic cards.
// Mechanics and rules text follow the core-set card database supplied for this project (see cardText.ts);
// card names, characters, teams, places and art are original to Neon Vigil.
import type { CardInst, Fx, GameState } from './rules';

/** Hero Class (card colour). 'basic' is grey: no Hero Class. */
export type Faction = 'strength' | 'instinct' | 'covert' | 'tech' | 'ranged' | 'basic';
export type HeroClass = Exclude<Faction, 'basic'>;
export const CLASSES: HeroClass[] = ['strength', 'instinct', 'covert', 'tech', 'ranged'];

export type Team = 'aegis' | 'ascendant' | 'owls' | 'occult' | 'patrol';

export interface ArtSpec {
  build: 'broad' | 'slim' | 'hulk' | 'wisp';
  head: 'visor' | 'hood' | 'helm' | 'beak' | 'crest' | 'mask' | 'horns' | 'halo' | 'drone';
  cape?: boolean;
  pose: 'stand' | 'fist' | 'cast' | 'lunge' | 'crouch';
  accent: string;
  seed: number;
}

interface BaseDef {
  id: string;
  name: string;
  text: string;
  art: ArtSpec;
}

export type Rarity = 'starter' | 'common' | 'uncommon' | 'rare' | 'transformed';

export interface HeroDef extends BaseDef {
  kind: 'hero';
  heroId: string;
  /** Display subtitle (hero name). */
  hero: string;
  team: Team;
  faction: Faction;
  cost: number;
  atk: number;
  rec: number;
  atkPlus?: boolean;
  recPlus?: boolean;
  /** Printed icons even when the base value is 0 ("0+"). */
  atkIcon?: boolean;
  recIcon?: boolean;
  count: number;
  rarity: Rarity;
  transformsTo?: string;
  /** Extra requirement to play the card at all. */
  canPlay?: (g: GameState, self: CardInst) => boolean;
  play?: (fx: Fx, self: CardInst) => void;
}

export interface VillainDef extends BaseDef {
  kind: 'villain';
  group: string;
  groupId: string;
  henchman?: boolean;
  strength: number;
  strengthPlus?: boolean;
  vp: number;
  /** Conditional Attack bonus (location, Fear, Hope …). */
  bonus?: (g: GameState, self: CardInst, cityIndex: number) => number;
  /** Enters at the Bridge and pushes toward the Sewers. */
  entersAtBridge?: boolean;
  /** Captured Bystanders act as shields that must be paid off before fighting. */
  shield?: { atk: number; rec: number; label: string };
  ambush?: (fx: Fx, self: CardInst) => void;
  fight?: (fx: Fx, self: CardInst, cityIndex: number) => void;
  escape?: (fx: Fx, self: CardInst) => void;
}

export interface SimpleDef extends BaseDef {
  kind: 'bystander' | 'wound' | 'strike' | 'twist' | 'tactic';
  vp?: number;
  strength?: number;
  fight?: (fx: Fx) => void;
  rescue?: (fx: Fx) => void;
}

export interface MastermindDef extends BaseDef {
  kind: 'mastermind';
  baseId: string;
  epic: boolean;
  strength: number;
  strengthPlus?: boolean;
  vp: number;
  leads: string;
  bonus?: (g: GameState) => number;
  /** Extra Recruit that must be spent to fight (e.g. a boardroom form). */
  extraRecruit?: (g: GameState) => number;
  strike: (fx: Fx) => void;
  tactics: SimpleDef[];
}

export interface SchemeDef extends BaseDef {
  kind: 'scheme';
  twists: number;
  setupText: string;
  evilText: string;
  requires?: { hero?: string; group?: string; extraGroups?: number; heroes?: number; asideVillain?: string; insurgents?: boolean; warriors?: boolean };
  /** Attack bonus a scheme applies to a villain at a city index. */
  bonus?: (g: GameState, self: CardInst, cityIndex: number) => number;
  twist: (fx: Fx, n: number, card: CardInst) => void;
  status?: (g: GameState) => string;
  danger?: (g: GameState) => boolean;
}

export type CardDef = HeroDef | VillainDef | SimpleDef | MastermindDef | SchemeDef;

export const FACTION_INFO: Record<Faction, { label: string; color: string; dark: string; glyph: string }> = {
  strength: { label: 'Strength', color: '#3dff7a', dark: '#06331a', glyph: 'S' },
  instinct: { label: 'Instinct', color: '#ffc23d', dark: '#3d2a06', glyph: 'I' },
  covert: { label: 'Covert', color: '#ff3d8b', dark: '#40061f', glyph: 'C' },
  tech: { label: 'Tech', color: '#b46bff', dark: '#2a0d4a', glyph: 'T' },
  ranged: { label: 'Ranged', color: '#2fa8ff', dark: '#062a40', glyph: 'R' },
  basic: { label: 'Grey', color: '#9fb3c8', dark: '#1a2430', glyph: 'P' },
};

export const TEAM_INFO: Record<Team, { label: string; color: string; dark: string; glyph: string }> = {
  aegis: { label: 'Aegis League', color: '#ffd76a', dark: '#3a2c06', glyph: 'A' },
  ascendant: { label: 'Ascendants', color: '#ff8a3d', dark: '#3d1a06', glyph: 'Y' },
  owls: { label: 'Night Owls', color: '#7ad8ff', dark: '#06283a', glyph: 'O' },
  occult: { label: 'Occult Circle', color: '#d07aff', dark: '#2a063a', glyph: 'Ø' },
  patrol: { label: 'Vigil Patrol', color: '#9fb3c8', dark: '#1a2430', glyph: 'P' },
};

/** Lookup for [token] markers in card text: classes and teams. */
export const TOKEN_INFO: Record<string, { label: string; color: string; dark: string; glyph: string }> = { ...FACTION_INFO, ...TEAM_INFO };

const hero = (d: Omit<HeroDef, 'kind'>): HeroDef => ({ kind: 'hero', ...d });

export const STARTERS: HeroDef[] = [
  hero({ id: 'patrol_officer', name: 'Patrol Officer', heroId: 'patrol', hero: 'Vigil Patrol', team: 'patrol', faction: 'basic', cost: 0, atk: 0, rec: 1, count: 8, rarity: 'starter',
    text: '', art: { build: 'broad', head: 'mask', pose: 'stand', accent: '#9fd8ff', seed: 61 } }),
  hero({ id: 'patrol_striker', name: 'Patrol Striker', heroId: 'patrol', hero: 'Vigil Patrol', team: 'patrol', faction: 'basic', cost: 0, atk: 1, rec: 0, count: 4, rarity: 'starter',
    text: '', art: { build: 'slim', head: 'mask', pose: 'fist', accent: '#ff9f9f', seed: 62 } }),
];

export const SUPPORT = hero({ id: 'grid_operator', name: 'Grid Operator', heroId: 'support', hero: 'Support · Night Owls', team: 'owls', faction: 'basic', cost: 3, atk: 0, rec: 2, count: 15, rarity: 'starter',
  text: 'A steady voice in your ear.', art: { build: 'slim', head: 'visor', pose: 'stand', accent: '#ffd27a', seed: 71 } });

export const SIDEKICK = hero({ id: 'spark_rookie', name: 'Spark Rookie', heroId: 'sidekick', hero: 'Sidekick', team: 'patrol', faction: 'basic', cost: 2, atk: 0, rec: 0, count: 8, rarity: 'starter',
  text: 'Draw two cards. Return this to the bottom of the Sidekick stack.', art: { build: 'wisp', head: 'mask', pose: 'lunge', accent: '#7affd2', seed: 72 },
  play: (fx) => { fx.draw(2); fx.returnSidekick(); } });

export const BYSTANDER: SimpleDef = { kind: 'bystander', id: 'bystander', name: 'Bystander', vp: 1,
  text: 'Rescue for 1 VP.', art: { build: 'slim', head: 'mask', pose: 'crouch', accent: '#fff2c4', seed: 101 } };

export const SPECIAL_BYSTANDERS: SimpleDef[] = [
  { kind: 'bystander', id: 'by_reporter', name: 'Ace Reporter', vp: 1,
    text: 'Rescue: Choose one — +1 Recruit; or Transform one of your Heroes (hand or discard) that can Transform and put the Transformed card into your hand.',
    art: { build: 'slim', head: 'mask', pose: 'stand', accent: '#ffe08a', seed: 105 }, rescue: (fx) => fx.reporterRescue() },
  { kind: 'bystander', id: 'by_pilot', name: 'Flight Lieutenant', vp: 1,
    text: 'Rescue: Reveal the top 3 cards of the Villain Deck, then put them back in any order.',
    art: { build: 'broad', head: 'visor', pose: 'stand', accent: '#a8d0ff', seed: 106 }, rescue: (fx) => fx.reorderVillainTop(3) },
  { kind: 'bystander', id: 'by_engineer', name: 'Gadget Engineer', vp: 1,
    text: 'Rescue: When you draw a new hand this turn, draw an extra card.',
    art: { build: 'slim', head: 'visor', pose: 'cast', accent: '#a0ffd8', seed: 107 }, rescue: (fx) => fx.extraNextHand(1) },
  { kind: 'bystander', id: 'by_anchor', name: 'Evening Anchor', vp: 1,
    text: 'Rescue: Draw a card.',
    art: { build: 'slim', head: 'mask', pose: 'cast', accent: '#ffb0d0', seed: 108 }, rescue: (fx) => fx.draw(1) },
];

export const WOUND: SimpleDef = { kind: 'wound', id: 'wound', name: 'Wound',
  text: 'Healing: If you don\'t recruit or fight anything this turn (Fight Crime counts), you may KO all Wounds from your hand.',
  art: { build: 'slim', head: 'mask', pose: 'crouch', accent: '#ff2d2d', seed: 102 } };
export const STRIKE: SimpleDef = { kind: 'strike', id: 'strike', name: 'Master Strike',
  text: 'Triggers the Mastermind\'s Master Strike.', art: { build: 'broad', head: 'crest', cape: true, pose: 'fist', accent: '#ff2d2d', seed: 103 } };
export const TWIST: SimpleDef = { kind: 'twist', id: 'twist', name: 'Scheme Twist',
  text: 'Triggers the current Scheme\'s Twist.', art: { build: 'hulk', head: 'drone', pose: 'stand', accent: '#b46bff', seed: 104 } };

export const CITY_NAMES = ['Sewers', 'Bank', 'Rooftops', 'Streets', 'Bridge'];
export const SEWERS = 0;
export const BANK = 1;
export const ROOFTOPS = 2;
export const STREETS = 3;
export const BRIDGE = 4;

export function cardCost(def: CardDef): number {
  return def.kind === 'hero' ? def.cost : 0;
}

export function hasRecruitIcon(def: CardDef): boolean {
  return def.kind === 'hero' && (def.rec > 0 || !!def.recPlus || !!def.recIcon);
}

export function hasAttackIcon(def: CardDef): boolean {
  return def.kind === 'hero' && (def.atk > 0 || !!def.atkPlus || !!def.atkIcon);
}

/** Text with [class]/[team] tokens rendered as plain words (for DOM / logs). */
export function plainText(text: string): string {
  return text.replace(/\[(\w+)\]/g, (_, f: string) => (TOKEN_INFO[f]?.label ?? f));
}
