// 5 double-sided Masterminds (Standard + Epic) with 4 Tactics each, and 9 Schemes.
// Mechanics mirror the supplied core-set database; names and wording are original.
import type { GameState } from './rules';
import { BANK, CLASSES, type ArtSpec, type MastermindDef, type SchemeDef, type SimpleDef } from './cards';

const a = (build: ArtSpec['build'], head: ArtSpec['head'], pose: ArtSpec['pose'], accent: string, seed: number): ArtSpec => ({ build, head, pose, accent, seed, cape: true });
const T = (id: string, name: string, text: string, seed: number, accent: string, fight: SimpleDef['fight']): SimpleDef =>
  ({ kind: 'tactic', id, name, vp: 6, text, fight, art: a('broad', 'crest', 'fist', accent, seed) });

const fear = (g: { hope: number }) => Math.max(0, -g.hope);
const hope = (g: { hope: number }) => Math.max(0, g.hope);
/** The Reckoning's limit: 3 escaped Villains per player (solo Normal uses its tuned limit). Mirrors rules.reckoningLimit. */
const reckoning = (g: GameState) => (g.players.length === 1 ? g.settings.mods?.reckoningEscapes ?? 3 : 3 * g.players.length);

// ───────────────────────── Mister Rictus — Fear
const RICTUS_TACTICS = [
  T('t_rx_toxin', 'Laughing Toxin', 'Fight: Inspire Fear twice. Then reveal a card from the top of your deck for each Fear; KO every non-grey Hero revealed and put the rest back.', 501, '#7aff3d',
    (fx) => { fx.fear(2); fx.then(() => fx.others(() => fx.revealTopKONonGrey(fx.fearLevel()))); }),
  T('t_rx_hostage', 'Hostages of Mirth', 'Fight: Inspire Fear three times. Then KO a Bystander from your Victory Pile for each Fear. If you then have no Bystanders in your Victory Pile, gain a Wound.', 502, '#ff6dd0',
    (fx) => { fx.fear(3); fx.then(() => fx.others(() => fx.koVPBystanders(fx.fearLevel(), false))); fx.then(() => fx.each(() => { if (!fx.g.victory.some((c) => c.def.kind === 'bystander')) fx.wound(); })); }),
  T('t_rx_flower', 'Trick Boutonniere', 'Fight: If Fear is 2 or more, KO a non-grey Hero from your discard pile. Otherwise, Inspire Fear. Then KO one of your Heroes.', 503, '#ff3d8b',
    (fx) => { if (fx.fearLevel() >= 2) fx.others(() => fx.koNonGreyFromDiscard()); else fx.fear(1); fx.then(() => fx.koYourHero()); }),
  T('t_rx_trapdoor', 'Trapdoor Surprise', 'Fight: If Fear is 2 or more, gain a Wound. Otherwise, set Fear to 3.', 504, '#ffd23d',
    (fx) => { if (fx.fearLevel() >= 2) fx.others(() => fx.wound()); else fx.setTrack(-3); }),
];

// ───────────────────────── Commander Rime — Frozen HQ
const RIME_TACTICS = [
  T('t_rm_cyclone', 'Polar Cyclone', 'Fight: Put all Heroes from the HQ on the bottom of the Hero Deck in random order, then refill the HQ with face-down frozen Heroes.', 511, '#a0e0ff',
    (fx) => fx.polarCyclone()),
  T('t_rm_thaw', 'Thaw the Captive', 'Fight: Gain a face-up or face-down Hero from the HQ. Refill that space.', 512, '#c0f0ff',
    (fx) => fx.gainFromHQ(() => true, false, 'discard', 'Gain any Hero from the HQ', true)),
  T('t_rm_ledger', 'Iced Ledger', 'Fight: You get +2 Recruit. Freeze two face-up Heroes in the HQ, then randomly mix up all frozen Heroes.', 513, '#6dc0ff',
    (fx) => { fx.rec(2); fx.freeze(2); }),
  T('t_rm_rifle', 'Cryo Rifle', 'Fight: Freeze three face-up Heroes in the HQ, then randomly mix up all frozen Heroes. Reveal a [ranged] Hero or gain a Wound.', 514, '#3db0ff',
    (fx) => { fx.freeze(3); fx.each(() => fx.revealOrWound('ranged')); }),
];

// ───────────────────────── Augustus Kane — Hope suppression
const KANE_TACTICS = [
  T('t_kn_shard', 'Radiant Ore Shard', 'Fight: Reduce Hope. Discard a [strength] or [ranged] Hero, then KO a [strength] or [ranged] Hero from your discard pile.', 521, '#3dff7a',
    (fx) => { fx.reduceHope(1); fx.others(() => { fx.discardMatching((c) => fx.isClass(c, 'strength') || fx.isClass(c, 'ranged'), 'a Strength or Ranged Hero'); fx.then(() => fx.koFromDiscardMatching((c) => fx.isClass(c, 'strength') || fx.isClass(c, 'ranged'))); }); }),
  T('t_kn_smear', 'Smear Campaign', 'Fight: Reduce Hope twice. Return two Bystanders from your Victory Pile to the bottom of the Bystander Deck, or gain a Wound.', 522, '#ff6d6d',
    (fx) => { fx.reduceHope(2); fx.others(() => fx.returnBystandersOrWound(2)); }),
  T('t_kn_takeover', 'Hostile Takeover', 'Fight: Reduce Hope. You get +2 Recruit. Discard a card with a Recruit icon; you get +1 Recruit for each card discarded this way.', 523, '#ffd23d',
    (fx) => { fx.reduceHope(1); fx.rec(2); fx.others(() => fx.takeover()); }),
  T('t_kn_grip', 'Corporate Stranglehold', 'Fight: Reduce Hope three times. Put all Heroes that cost 5 or more from the HQ on the bottom of the Hero Deck, then refill the HQ.', 524, '#b46bff',
    (fx) => { fx.reduceHope(3); fx.hqToBottomWhere((c) => c.def.kind === 'hero' && c.def.cost >= 5); }),
];

// ───────────────────────── Hexmother Ysolde — Hexed Swine
const YSOLDE_TACTICS = [
  T('t_ys_revel', 'Feral Revel', 'Fight: KO three Feral Hexlings from your Victory Pile or gain a Wound.', 531, '#ff8a8a',
    (fx) => fx.others(() => fx.koHexlingsOrWound())),
  T('t_ys_bargain', 'Hag\'s Bargain', 'Fight: Reveal the top 3 cards of the Hero Deck. Gain one of them. Put the rest next to the Mastermind as Hexed Swine.', 532, '#d07aff',
    (fx) => fx.hagsBargain()),
  T('t_ys_beast', 'The Beast Within', 'Fight: Reveal an [instinct] Hero, or put one of your non-grey Heroes next to the Mastermind as Hexed Swine.', 533, '#ffc23d',
    (fx) => fx.others(() => { if (!fx.reveal('instinct')) fx.ownHeroToSwine(); })),
  T('t_ys_glass', 'Glass of Ysolde', 'Fight: Gain a copy of one of your Heroes that has a Recruit icon.', 534, '#a0ffd0',
    (fx) => fx.gainCopyRecruitHero()),
];

// ───────────────────────── Kessler Vane — Master Strikes
const VANE_TACTICS = [
  T('t_vn_riposte', 'Riposte', 'Fight: A Wound from the Wound Deck becomes a Master Strike that takes effect immediately. You don\'t discard or gain a Wound from that Strike.', 541, '#ff3d3d',
    (fx) => fx.riposte()),
  T('t_vn_blade', 'Starsteel Blade', 'Fight: KO one of your Heroes. Then discard an [ascendant] Hero or KO one of your non-grey Heroes.', 542, '#c0c8ff',
    (fx) => { fx.koYourHero(); fx.then(() => fx.others(() => fx.discardAscendantOrKO())); }),
  T('t_vn_corrupt', 'Turn a Hero', 'Fight: Put a non-grey Hero from your discard pile next to the Mastermind as a Corrupted Bodyguard (Attack = cost +3). You can\'t fight the Mastermind while it is there. Fight: KO it or gain it.', 543, '#ff6d2d',
    (fx) => fx.corruptBodyguard()),
  T('t_vn_lance', 'Arc Lance', 'Fight: Reveal the top 3 cards of your deck. KO each that costs 0. Put the rest back.', 544, '#ffd23d',
    (fx) => fx.revealTopKOZero(3)),
];

function mm(d: Omit<MastermindDef, 'kind' | 'vp'>): MastermindDef { return { kind: 'mastermind', vp: 6, ...d }; }

export const MASTERMINDS: MastermindDef[] = [
  mm({ id: 'rictus', baseId: 'rictus', epic: false, name: 'Mister Rictus', strength: 10, strengthPlus: true, leads: 'low', tactics: RICTUS_TACTICS,
    text: 'Gets +1 Attack for each Fear. Master Strike: Reveal a [covert] Hero, or draw two cards then randomly discard down to 4. Inspire Fear.',
    art: a('slim', 'mask', 'cast', '#ff3dd0', 551), bonus: (g) => fear(g), strike: (fx) => { fx.each(() => { if (!fx.reveal('covert')) fx.drawThenRandomDiscardTo4(); }); fx.then(() => fx.fear(1)); } }),
  mm({ id: 'rictus_epic', baseId: 'rictus', epic: true, name: 'Epic Mister Rictus', strength: 12, strengthPlus: true, leads: 'low', tactics: RICTUS_TACTICS,
    text: 'Gets +2 Attack for each Fear. Master Strike: Inspire Fear. Then if Fear is 2 or more, gain a Wound. You may discard a [covert] Hero; if you don\'t, draw two cards then randomly discard down to 4.',
    art: a('slim', 'mask', 'cast', '#ff3dd0', 552), bonus: (g) => 2 * fear(g),
    strike: (fx) => { fx.fear(1); fx.then(() => { if (fx.fearLevel() >= 2) fx.each(() => fx.wound()); }); fx.then(() => fx.each(() => fx.discardClassOr('covert', () => fx.drawThenRandomDiscardTo4()))); } }),

  mm({ id: 'rime', baseId: 'rime', epic: false, name: 'Commander Rime', strength: 8, strengthPlus: true, leads: 'frost', tactics: RIME_TACTICS,
    text: 'Gets +3 Attack if any Heroes in the HQ are frozen. Master Strike: Turn each Hero in the HQ face down (frozen) and mix them up. Frozen Heroes can\'t be recruited until you pay 1 Attack to unfreeze one, or it leaves the HQ.',
    art: a('broad', 'visor', 'stand', '#6dd0ff', 561), bonus: (g) => (g.frozen.some(Boolean) ? 3 : 0), strike: (fx) => fx.freezeAll() }),
  mm({ id: 'rime_epic', baseId: 'rime', epic: true, name: 'Epic Commander Rime', strength: 10, strengthPlus: true, leads: 'frost', tactics: RIME_TACTICS,
    text: 'Gets +4 Attack if any Heroes in the HQ are frozen. Master Strike: If any HQ Heroes are frozen, gain a Wound. Then freeze every HQ Hero and mix them up. Unfreezing costs 2 Attack.',
    art: a('broad', 'visor', 'stand', '#6dd0ff', 562), bonus: (g) => (g.frozen.some(Boolean) ? 4 : 0),
    strike: (fx) => { if (fx.g.frozen.some(Boolean)) fx.each(() => fx.wound()); fx.freezeAll(); } }),

  mm({ id: 'kane', baseId: 'kane', epic: false, name: 'Augustus Kane', strength: 6, strengthPlus: true, leads: 'cabal', tactics: KANE_TACTICS,
    text: 'If there is no Hope (Boardroom): you must also spend 6 Recruit to fight him. Otherwise (War-Rig): he gets +6 Attack. Master Strike: Reduce Hope. If there is no Hope, gain a Wound; otherwise reduce Hope again.',
    art: a('broad', 'crest', 'stand', '#3dff7a', 571), bonus: (g) => (hope(g) > 0 ? 6 : 0), extraRecruit: (g) => (hope(g) > 0 ? 0 : 6),
    strike: (fx) => { fx.reduceHope(1); if (fx.hopeLevel() === 0) fx.each(() => fx.wound()); else fx.reduceHope(1); } }),
  mm({ id: 'kane_epic', baseId: 'kane', epic: true, name: 'Epic Augustus Kane', strength: 6, strengthPlus: true, leads: 'cabal', tactics: KANE_TACTICS,
    text: 'If there is no Hope (Boardroom): you must also spend 8 Recruit to fight him. Otherwise (War-Rig): he gets +8 Attack. Master Strike: Reduce Hope twice. If there is no Hope, gain a Wound to the top of your deck.',
    art: a('broad', 'crest', 'stand', '#3dff7a', 572), bonus: (g) => (hope(g) > 0 ? 8 : 0), extraRecruit: (g) => (hope(g) > 0 ? 0 : 8),
    strike: (fx) => { fx.reduceHope(2); if (fx.hopeLevel() === 0) fx.each(() => fx.wound(true)); } }),

  mm({ id: 'ysolde', baseId: 'ysolde', epic: false, name: 'Hexmother Ysolde', strength: 9, strengthPlus: true, leads: 'feral', tactics: YSOLDE_TACTICS,
    text: 'Gets +1 Attack for each Hexed Swine she has. Master Strike: The leftmost HQ Hero and the lowest-cost non-grey Hero in your discard pile become Hexed Swine (Attack = cost; Fight: KO it or gain it). Fight them from the top.',
    art: a('slim', 'horns', 'cast', '#d07aff', 581), bonus: (g) => g.minions.filter((m) => m.minion === 'swine').length, strike: (fx) => fx.swineStrike(1) }),
  mm({ id: 'ysolde_epic', baseId: 'ysolde', epic: true, name: 'Epic Hexmother Ysolde', strength: 11, strengthPlus: true, leads: 'feral', tactics: YSOLDE_TACTICS,
    text: 'Gets +2 Attack for each Hexed Swine she has. Master Strike: The two leftmost HQ Heroes and the lowest-cost non-grey Hero in your discard pile become Hexed Swine.',
    art: a('slim', 'horns', 'cast', '#d07aff', 582), bonus: (g) => 2 * g.minions.filter((m) => m.minion === 'swine').length, strike: (fx) => fx.swineStrike(2) }),

  mm({ id: 'vane', baseId: 'vane', epic: false, name: 'Kessler Vane', strength: 7, strengthPlus: true, leads: 'blades', tactics: VANE_TACTICS,
    text: 'Gets +1 Attack for each Master Strike face up anywhere. Master Strike: Discard an [instinct] Hero or gain a Wound.',
    art: a('broad', 'helm', 'lunge', '#ff8a2d', 591), bonus: (g) => g.ko.filter((c) => c.def.kind === 'strike').length,
    strike: (fx) => fx.each(() => fx.discardOrWound((c) => fx.isClass(c, 'instinct'), 'an Instinct Hero')) }),
  mm({ id: 'vane_epic', baseId: 'vane', epic: true, name: 'Epic Kessler Vane', strength: 9, strengthPlus: true, leads: 'blades', tactics: VANE_TACTICS,
    text: 'Gets +2 Attack for each Master Strike face up anywhere. Master Strike: KO one of your [instinct] Heroes or gain a Wound. Reveal the top card of the Villain Deck; if it\'s a Master Strike, play it.',
    art: a('broad', 'helm', 'lunge', '#ff8a2d', 592), bonus: (g) => 2 * g.ko.filter((c) => c.def.kind === 'strike').length,
    strike: (fx) => { fx.each(() => fx.koClassOrWound('instinct')); fx.then(() => fx.playTopIfStrike()); } }),
];

export function mastermind(baseId: string, epic: boolean): MastermindDef {
  const m = MASTERMINDS.find((x) => x.baseId === baseId && x.epic === epic);
  if (!m) throw new Error(`Unknown mastermind ${baseId}`);
  return m;
}

// ───────────────────────── Schemes
const S = (d: Omit<SchemeDef, 'kind'>): SchemeDef => ({ kind: 'scheme', ...d });
const sa = (accent: string, seed: number): ArtSpec => ({ build: 'hulk', head: 'drone', pose: 'stand', accent, seed });

export const SCHEMES: SchemeDef[] = [
  S({ id: 's_toxin', name: 'Flood the Streets with Laughing Toxin', twists: 8, art: sa('#7aff3d', 601),
    setupText: '8 Twists. Add an extra Villain Group.', evilText: 'Evil wins at 3 Terrorized Crowds.', requires: { extraGroups: 1 },
    text: 'Twist: If Fear is 3, stack this Twist as a Terrorized Crowd and set Fear to 2. Otherwise, Inspire Fear, shuffle this Twist back into the Villain Deck and play another Villain card. Evil wins at 3 Terrorized Crowds.',
    status: (g) => `Terrorized Crowds ${g.scheme.counter} / 3`, danger: (g) => g.scheme.counter >= 2,
    twist: (fx, n, card) => {
      if (fx.fearLevel() >= 3) { fx.schemeCount(1); fx.setTrack(-2); if (fx.g.scheme.counter >= 3) fx.evilWins('Three crowds are terrorized — the city laughs itself to ruin.'); }
      else { fx.fear(1); fx.shuffleTwistBack(card); fx.playVillainCard(); }
    } }),
  S({ id: 's_water', name: 'Poison the Water Supply', twists: 7, art: sa('#3dffd0', 602),
    setupText: '7 Twists.', evilText: 'Evil wins on Twist 7.',
    text: 'Twist 1: Discard a card. Twists 2–3: Discard a [strength] Hero. Twists 4–5: Discard an [instinct] Hero. Twist 6: Gain 2 Wounds. Twist 7: Evil wins.',
    status: (g) => `Twist ${g.twists} / 7`, danger: (g) => g.twists >= 5,
    twist: (fx, n) => {
      if (n === 1) fx.each(() => fx.discardN(1));
      else if (n <= 3) fx.each(() => fx.discardMatching((c) => fx.isClass(c, 'strength'), 'a Strength Hero'));
      else if (n <= 5) fx.each(() => fx.discardMatching((c) => fx.isClass(c, 'instinct'), 'an Instinct Hero'));
      else if (n === 6) fx.each(() => { fx.wound(); fx.wound(); });
      else fx.evilWins('The water supply is poisoned.');
    } }),
  S({ id: 's_cyclone', name: 'Unleash the Twin Cyclone', twists: 9, art: sa('#6db0ff', 603),
    setupText: '9 Twists. The Cyclone starts above the Sewers.', evilText: 'Evil wins on Twist 9.',
    text: 'A Villain under the Cyclone gets +3 Attack. Twists 1–4 (Ice Cyclone): If a Villain is under it, discard a random card; move the Cyclone one space toward the Bridge. Twists 5–8 (Fire Cyclone): If a Villain is under it, gain a Wound; move it one space toward the Sewers. Twist 9: Evil wins.',
    bonus: (g, s, i) => (i === g.scheme.tornado ? 3 : 0),
    status: (g) => `Cyclone over the ${['Sewers', 'Bank', 'Rooftops', 'Streets', 'Bridge'][g.scheme.tornado]} · Twist ${g.twists} / 9`, danger: (g) => g.twists >= 7,
    twist: (fx, n) => {
      const g = fx.g;
      if (n >= 9) { fx.evilWins('The twin cyclone levels the city.'); return; }
      const under = !!g.city[g.scheme.tornado];
      if (n <= 4) { if (under) fx.each(() => fx.randomDiscard(1)); g.scheme.tornado = Math.min(4, g.scheme.tornado + 1); }
      else { if (under) fx.each(() => fx.wound()); g.scheme.tornado = Math.max(0, g.scheme.tornado - 1); }
      fx.note(`The Cyclone moves over the ${['Sewers', 'Bank', 'Rooftops', 'Streets', 'Bridge'][g.scheme.tornado]}.`);
    } }),
  S({ id: 's_council', name: 'Corrupt the City Council', twists: 11, art: sa('#ffd27a', 604),
    setupText: '11 Twists. Include the Low City Underworld.', evilText: 'Evil wins at 5 Corrupted Leaders.', requires: { group: 'low' },
    text: 'Twist: If its statement is true, stack it as a Corrupted Leader. Twists 1, 5 (Officers): any Henchmen in the city. Twists 2, 6, 9 (Tycoons): a Villain in the Bank. Twists 3, 7, 10 (Politicians): an HQ Hero costs 6 or more. Twists 4, 8, 11 (Judges): the Mastermind has more Tactics left than you hold.',
    status: (g) => `Corrupted Leaders ${g.scheme.counter} / 5`, danger: (g) => g.scheme.counter >= 3,
    twist: (fx, n) => {
      const g = fx.g;
      let ok = false;
      if (n === 1 || n === 5) ok = g.city.some((c) => c && c.def.kind === 'villain' && c.def.henchman);
      else if (n === 2 || n === 6 || n === 9) ok = !!g.city[BANK];
      else if (n === 3 || n === 7 || n === 10) ok = g.hq.some((c) => c && c.def.kind === 'hero' && c.def.cost >= 6);
      else ok = g.tactics.length > g.victory.filter((c) => c.def.kind === 'tactic').length;
      if (ok) { fx.schemeCount(1); fx.note('A leader is corrupted.'); if (g.scheme.counter >= 5) fx.evilWins('Five leaders are corrupted — the council answers to evil.'); }
      else fx.note('The leaders hold firm this time.');
    } }),
  S({ id: 's_reckoning', name: 'The Reckoning', twists: 8, art: sa('#ff8a3d', 605),
    setupText: '8 Twists. Two extra Villain Groups and 3 Bystanders form the Insurgent deck.', evilText: 'Evil wins when 3 Villains are in the Escape Pile.', requires: { extraGroups: 2, insurgents: true },
    text: 'Twist: Choose Justice (Inspire Hope, then +1 Recruit per Hope) or Revenge (Inspire Fear, then +1 Attack per Fear). Then play 2 cards from the Insurgent deck. Evil wins when 3 Villains are in the Escape Pile.',
    status: (g) => `Escaped Villains ${g.escaped.filter((c) => c.def.kind === 'villain').length} / ${reckoning(g)} · Insurgents ${g.scheme.insurgents.length}`, danger: (g) => g.escaped.filter((c) => c.def.kind === 'villain').length >= reckoning(g) - 1,
    twist: (fx) => {
      fx.choose('The Reckoning', 'Choose one, then 2 Insurgent cards are played.', [{ id: 'justice', label: 'Justice — Inspire Hope, +Recruit' }, { id: 'revenge', label: 'Revenge — Inspire Fear, +Attack' }],
        (id) => { if (id === 'justice') { fx.hope(1); fx.rec(fx.hopeLevel()); } else { fx.fear(1); fx.atk(fx.fearLevel()); } fx.playInsurgents(2); });
    } }),
  S({ id: 's_isle', name: 'Storm the Isle of Shields', twists: 11, art: sa('#ffd23d', 606),
    setupText: '11 Twists (Invading Armies). The Bystander Deck is 30 Shieldmaidens. Include Valkyr; use 4 Heroes.', evilText: 'Evil wins when the Shieldmaiden (Bystander) Deck is empty.',
    requires: { hero: 'valkyr', heroes: 4, warriors: true },
    text: 'Twist: If there are more Invading Armies in the KO pile (including this one) than Valkyr cards in your hand and discard pile, the Scheme captures Shieldmaidens equal to the difference from the Bystander Deck and/or your Victory Pile. Evil wins when the Bystander Deck is empty.',
    status: (g) => `Shieldmaidens left ${g.bystanderDeck.length}`, danger: (g) => g.bystanderDeck.length <= 8,
    twist: (fx) => fx.isleTwist() }),
  S({ id: 's_trials', name: 'The Twelve Trials of Paragon', twists: 11, art: sa('#fff06d', 607),
    setupText: '11 Twists. Include Paragon. A Wound starts beside the Scheme as a Trial.', evilText: 'Evil wins when 4 Bystanders are in the Escape Pile.', requires: { hero: 'paragon' },
    text: 'Twists 1–10: Add this Twist to the Trials. This turn you may spend Recruit or Attack equal to the number of Trials (Special: Complete Trial). If you do, Inspire Hope. If not, Inspire Fear and a Bystander goes to the Escape Pile. Twist 11+: Same for 12, then shuffle this Twist back. Evil wins at 4 escaped Bystanders.',
    status: (g) => `Trials ${g.scheme.counter} · Escaped Bystanders ${g.escapedBystanders} / 4${g.laborDue ? ` · Trial due: ${g.laborDue}` : ''}`, danger: (g) => g.escapedBystanders >= 3,
    twist: (fx, n, card) => {
      if (n <= 10) { fx.schemeCount(1); fx.laborDue(fx.g.scheme.counter); }
      else { fx.laborDue(12); fx.shuffleTwistBack(card); }
    } }),
  S({ id: 's_biovault', name: 'Crack the Biovault', twists: 10, art: sa('#7aff3d', 608),
    setupText: '10 Twists.', evilText: 'Evil wins when the Hero Deck runs out.',
    text: 'Twist: If there\'s a Villain in the Bank, KO each Hero in the HQ. Otherwise, this Twist enters the Bank as a 6-Attack Cult Virologist Villain worth 4 VP. Evil wins when the Hero Deck runs out.',
    status: (g) => `Hero Deck ${g.heroDeck.length}`, danger: (g) => g.heroDeck.length <= 8,
    twist: (fx, n, card) => fx.biovaultTwist(card) }),
  S({ id: 's_invert', name: 'Invert the World', twists: 8, art: sa('#9aff6d', 609),
    setupText: '8 Twists. Include the Cabal of Ruin; set Inverso aside.', evilText: 'Evil wins on Twist 8.', requires: { group: 'cabal', asideVillain: 'cr_inverso' },
    text: 'Twists 1–6: This turn, you fight using Recruit and recruit using Attack. Twist 7: Inverso enters the city; while he\'s there you can\'t fight the Mastermind. Twist 8: Evil wins.',
    status: (g) => `Twist ${g.twists} / 8`, danger: (g) => g.twists >= 6,
    twist: (fx, n) => { if (n <= 6) fx.invert(); else if (n === 7) fx.releaseAside(); else fx.evilWins('The world is turned inside out.'); } }),
];

export function scheme(id: string): SchemeDef {
  const s = SCHEMES.find((x) => x.id === id);
  if (!s) throw new Error(`Unknown scheme ${id}`);
  return s;
}

export { CLASSES };

/** How close the Scheme is to "Evil Wins". level 1 = the Scheme's danger zone, level 2 = one step away. */
export interface EvilWarning { level: 1 | 2; left: number; text: string }

export function evilWarning(g: GameState): EvilWarning | null {
  const s = g.schemeDef;
  if (g.phase !== 'main') return null;
  const plural = (n: number, one: string, many: string) => (n === 1 ? one : many);
  const twistsLeft = (at: number) => Math.max(0, at - g.twists);
  let left: number;
  let text: string;
  const escapedVillains = g.escaped.filter((c) => c.def.kind === 'villain').length;
  switch (s.id) {
    case 's_toxin':
      left = 3 - g.scheme.counter;
      text = left <= 1 ? 'One more Terrorized Crowd and evil wins.' : `${left} more Terrorized Crowds and evil wins.`;
      break;
    case 's_council':
      left = 5 - g.scheme.counter;
      text = left <= 1 ? 'One more Corrupted Leader and evil wins.' : `${left} more Corrupted Leaders and evil wins.`;
      break;
    case 's_reckoning':
      left = reckoning(g) - escapedVillains;
      text = left <= 1 ? 'One more escaped Villain and evil wins. Stop Villains at the Bridge!' : `${left} more escaped Villains and evil wins.`;
      break;
    case 's_trials':
      left = 4 - g.escapedBystanders;
      text = left <= 1 ? 'One more escaped Bystander and evil wins.' : `${left} more escaped Bystanders and evil wins.`;
      break;
    case 's_isle':
      left = g.bystanderDeck.length;
      text = `Only ${left} ${plural(left, 'Shieldmaiden is', 'Shieldmaidens are')} left. When none remain, evil wins.`;
      break;
    case 's_biovault':
      left = g.heroDeck.length;
      text = `Only ${left} ${plural(left, 'card is', 'cards are')} left in the Hero Deck. When it runs out, evil wins.`;
      break;
    default: {
      // Twist-count schemes (Water 7, Cyclone 9, Invert 8): evil wins on the last Twist.
      left = twistsLeft(s.twists);
      text = left <= 1 ? 'The next Scheme Twist wins it for evil.' : `${left} more Scheme ${plural(left, 'Twist', 'Twists')} and evil wins.`;
    }
  }
  // Card-count schemes warn from their danger zone (8 cards) and go critical at 3; step schemes warn 2 steps out.
  const cards = s.id === 's_isle' || s.id === 's_biovault';
  if (cards ? !s.danger?.(g) : left > 2) return null;
  const critical = cards ? left <= 3 : left <= 1;
  return { level: critical ? 2 : 1, left, text };
}
