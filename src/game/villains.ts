// 7 Villain Groups (8 cards each) and 4 Henchman Groups. Mechanics mirror the supplied
// core-set database; names and wording are original.
import { BRIDGE, ROOFTOPS, SEWERS, STREETS, type ArtSpec, type VillainDef } from './cards';

const V = (d: Omit<VillainDef, 'kind'>): VillainDef => ({ kind: 'villain', ...d });
const a = (build: ArtSpec['build'], head: ArtSpec['head'], pose: ArtSpec['pose'], accent: string, seed: number, cape = false): ArtSpec => ({ build, head, pose, accent, seed, cape });

export interface VillainGroup { id: string; name: string; blurb: string; cards: { def: VillainDef; count: number }[] }

function group(id: string, name: string, blurb: string, cards: [Omit<VillainDef, 'kind' | 'group' | 'groupId'>, number][]): VillainGroup {
  return { id, name, blurb, cards: cards.map(([d, count]) => ({ def: V({ ...d, group: name, groupId: id }), count })) };
}

const fear = (g: { hope: number }) => Math.max(0, -g.hope);
const hope = (g: { hope: number }) => Math.max(0, g.hope);

export const VILLAIN_GROUPS: VillainGroup[] = [
  group('malice', 'Malice Corp', 'A corporate rogues\' gallery that spoils decks and captures heroes.', [
    [{ id: 'mc_hexie', name: 'Hexie', strength: 4, vp: 2, art: a('slim', 'horns', 'cast', '#ff6dc0', 401),
      text: 'Ambush: Reveal the top card of your deck. If it costs 1 or more, discard it. Fight: Reveal the top card of your deck. If it costs 0, KO it.',
      ambush: (fx) => fx.each(() => fx.topDeckTest((c) => c >= 1, 'discard')), fight: (fx) => fx.each(() => fx.topDeckTest((c) => c === 0, 'ko')) }, 2],
    [{ id: 'mc_toxin', name: 'Dr. Toxin', strength: 5, vp: 3, art: a('slim', 'mask', 'cast', '#7aff3d', 402),
      text: 'Ambush: Discard a [strength] or [instinct] Hero or gain a Wound. Fight: You may KO a Wound from your hand or discard pile.',
      ambush: (fx) => fx.each(() => fx.discardOrWound((c) => fx.isClass(c, 'strength') || fx.isClass(c, 'instinct'), 'a Strength or Instinct Hero')), fight: (fx) => fx.koWoundAny(true) }, 2],
    [{ id: 'mc_leech', name: 'Mind Leech', strength: 2, strengthPlus: true, vp: 3, art: a('wisp', 'halo', 'cast', '#d07aff', 403),
      text: 'Ambush: Mind Leech captures a non-grey Hero from your discard pile and gets +Attack equal to its cost. Fight: Either KO that Hero or gain it.',
      bonus: (g, self) => self.captured.filter((c) => c.def.kind === 'hero').reduce((s, c) => s + (c.def.kind === 'hero' ? c.def.cost : 0), 0),
      ambush: (fx, self) => fx.captureHeroFromDiscard(self), fight: (fx, self) => fx.releaseCapturedHero(self) }, 1],
    [{ id: 'mc_argent', name: 'Argent Wing', strength: 5, strengthPlus: true, vp: 4, art: a('slim', 'beak', 'lunge', '#e0e8ff', 404, true),
      text: 'While on the Rooftops, she gets +2 Attack and "Fight: KO one of your Heroes." Ambush: If the Rooftops are empty, move her there.',
      bonus: (g, s, i) => (i === ROOFTOPS ? 2 : 0), ambush: (fx, self) => fx.moveToIfEmpty(self, ROOFTOPS),
      fight: (fx, s, i) => { if (i === ROOFTOPS) fx.koYourHero(); } }, 1],
    [{ id: 'mc_colossa', name: 'Colossa', strength: 7, vp: 5, art: a('hulk', 'crest', 'fist', '#ff8a5a', 405), text: 'A walking skyscraper. No special abilities.' }, 1],
    [{ id: 'mc_relic', name: 'Relic', strength: 8, vp: 6, art: a('broad', 'horns', 'stand', '#ffd23d', 406, true),
      text: 'Fight: Reveal the top card of the Hero Deck and gain it. Escape: Gain a Wound.',
      fight: (fx) => { if (fx.players() > 1) fx.relic(); else fx.gainTopHero(); }, escape: (fx) => fx.each(() => fx.wound()) }, 1],
  ]),

  group('blades', 'Blades for Hire', 'Mercenaries who feed on Master Strikes.', [
    [{ id: 'bh_felina', name: 'Felina', strength: 5, vp: 3, art: a('slim', 'horns', 'crouch', '#3dff9a', 411),
      text: 'Escape: Felina becomes a Master Strike that takes effect immediately.', escape: (fx, self) => fx.becomeStrike(self) }, 2],
    [{ id: 'bh_ashfall', name: 'Ashfall', strength: 5, vp: 3, art: a('broad', 'helm', 'cast', '#ff7a2d', 412),
      text: 'Ambush: Count the Master Strikes face up anywhere. Discard a card that costs more than that or gain a Wound. Escape: Same effect.',
      ambush: (fx) => fx.each(() => fx.discardOrWound((c) => (c.def.kind === 'hero' ? c.def.cost : 0) > fx.strikesFaceUp(), 'a card that costs more than the face-up Master Strikes', true)),
      escape: (fx) => fx.each(() => fx.discardOrWound((c) => (c.def.kind === 'hero' ? c.def.cost : 0) > fx.strikesFaceUp(), 'a card that costs more than the face-up Master Strikes', true)) }, 2],
    [{ id: 'bh_kopesh', name: 'Kopesh', strength: 6, vp: 4, art: a('broad', 'crest', 'lunge', '#ffd23d', 413, true),
      text: 'Fight: KO one of your Heroes, then reveal the top card of the Villain Deck. If it\'s a Master Strike, put Kopesh on top of the Villain Deck and play that Master Strike.',
      fight: (fx, self) => { fx.koYourHero(); fx.then(() => fx.kopesh(self)); } }, 2],
    [{ id: 'bh_inkskin', name: 'Inkskin', strength: 2, strengthPlus: true, vp: 2, art: a('hulk', 'mask', 'stand', '#9a8aff', 414),
      text: 'Inkskin gets +1 Attack for each Master Strike face up anywhere. Ambush: Reveal the top card of the Villain Deck. If it\'s a Master Strike, play it.',
      bonus: (g) => g.ko.filter((c) => c.def.kind === 'strike').length, ambush: (fx) => fx.playTopIfStrike() }, 2],
  ]),

  group('dread', 'Dread Quintet', 'Five fear-mongers who punish missing Hero Classes.', [
    [{ id: 'dq_gadget', name: 'Gadgeteer', strength: 2, strengthPlus: true, vp: 2, art: a('slim', 'visor', 'crouch', '#3dffe0', 421),
      text: 'Gets +1 Attack for each Fear. Ambush: Reveal a [tech] Hero or Inspire Fear. Fight: You get +1 Recruit for each [tech] Hero you have.',
      bonus: (g) => fear(g), ambush: (fx) => fx.revealOrFear('tech'), fight: (fx) => fx.rec(fx.countClassHave('tech')) }, 2],
    [{ id: 'dq_mastodon', name: 'Mastodon', strength: 4, strengthPlus: true, vp: 3, art: a('hulk', 'horns', 'fist', '#ff8a3d', 422),
      text: 'Gets +1 Attack for each Fear. Ambush: Reveal a [strength] Hero or Inspire Fear. Escape: Reveal a [strength] Hero or gain a Wound.',
      bonus: (g) => fear(g), ambush: (fx) => fx.revealOrFear('strength'), escape: (fx) => fx.each(() => fx.revealOrWound('strength')) }, 2],
    [{ id: 'dq_glimmer', name: 'Glimmer', strength: 3, strengthPlus: true, vp: 2, art: a('slim', 'halo', 'cast', '#ff6dd0', 423),
      text: 'Gets +1 Attack for each Fear. Ambush: Reveal a [covert] Hero or Inspire Fear. Fight: Count your [covert] Heroes. Reveal that many cards from your deck, draw one, put the rest back.',
      bonus: (g) => fear(g), ambush: (fx) => fx.revealOrFear('covert'), fight: (fx) => fx.revealPickDraw(fx.countClassHave('covert')) }, 2],
    [{ id: 'dq_cortex', name: 'Cortex', strength: 5, strengthPlus: true, vp: 4, art: a('wisp', 'halo', 'stand', '#b46bff', 424),
      text: 'Gets +1 Attack for each Fear. Ambush: Reveal an [instinct] Hero or Inspire Fear. Escape: Reveal an [instinct] Hero or discard down to 4 cards.',
      bonus: (g) => fear(g), ambush: (fx) => fx.revealOrFear('instinct'), escape: (fx) => fx.each(() => { if (!fx.reveal('instinct')) fx.discardDownTo(4); }) }, 1],
    [{ id: 'dq_glare', name: 'Dr. Glare', strength: 6, strengthPlus: true, vp: 5, art: a('broad', 'visor', 'cast', '#fff06d', 425, true),
      text: 'Gets +1 Attack for each Fear. Ambush: Reveal a [ranged] Hero or Inspire Fear. Fight: Count your [ranged] Heroes. KO that many of your Heroes.',
      bonus: (g) => fear(g), ambush: (fx) => fx.revealOrFear('ranged'), fight: (fx) => { const n = fx.countClassHave('ranged'); for (let i = 0; i < n; i += 1) fx.koYourHero(); } }, 1],
  ]),

  group('frost', 'Frostline Gang', 'Cold-blooded thieves with tricks and hostages.', [
    [{ id: 'fg_glass', name: 'Looking-Glass', strength: 2, vp: 2, art: a('slim', 'visor', 'cast', '#a0e0ff', 431, true),
      text: 'Ambush: Captures two Bystanders as Mirror Images. You can\'t fight him while he has any. Spend 2 Attack to remove one, rescuing it.',
      shield: { atk: 2, rec: 0, label: 'Mirror Image' }, ambush: (fx, self) => fx.capture(self, 2) }, 2],
    [{ id: 'fg_skater', name: 'Gilded Skater', strength: 3, strengthPlus: true, vp: 3, art: a('slim', 'crest', 'lunge', '#ffd23d', 432),
      text: 'Gets +1 Attack for each city space between her and the Villain Deck. Ambush: Captures a Bystander, then skates forward through empty spaces until she reaches another Villain or the Bridge.',
      bonus: (g, s, i) => Math.max(0, i), ambush: (fx, self) => { fx.capture(self, 1); fx.skate(self); } }, 2],
    [{ id: 'fg_storm', name: 'Stormcaller', strength: 4, strengthPlus: true, vp: 3, art: a('broad', 'hood', 'cast', '#6db0ff', 433, true),
      text: 'While on the Rooftops, Streets or Bridge, he gets +2 Attack and "Fight: KO one of your Heroes."',
      bonus: (g, s, i) => (i >= ROOFTOPS ? 2 : 0), fight: (fx, s, i) => { if (i >= ROOFTOPS) fx.koYourHero(); } }, 2],
    [{ id: 'fg_scorch', name: 'Scorcher', strength: 6, vp: 4, art: a('broad', 'helm', 'fist', '#ff5a2d', 434),
      text: 'Ambush: Reveal a [covert] Hero or gain a Wound. Fight: KO one of your Heroes.',
      ambush: (fx) => fx.each(() => fx.revealOrWound('covert')), fight: (fx) => fx.koYourHero() }, 2],
  ]),

  group('low', 'Low City Underworld', 'Gangsters who spread Fear and take hostages.', [
    [{ id: 'lc_coin', name: 'Coinflip', strength: 2, strengthPlus: true, vp: 2, art: a('broad', 'mask', 'stand', '#ffd27a', 441),
      text: 'Gets +2 Attack for each Fear. Fight: Flip a coin. Heads: Inspire Hope and KO one of your Heroes. Tails: Inspire Fear, KO a card from the Bystander Deck, and Coinflip re-enters the city.',
      bonus: (g) => 2 * fear(g), fight: (fx, self) => fx.coinflip(self) }, 2],
    [{ id: 'lc_ebon', name: 'Ebon Visage', strength: 4, strengthPlus: true, vp: 3, art: a('broad', 'mask', 'fist', '#5a5a7a', 442),
      text: 'Gets +1 Attack for each Fear. Ambush: Each Low City Underworld Villain captures a Bystander. Inspire Fear.',
      bonus: (g) => fear(g), ambush: (fx) => { fx.groupCaptures('low'); fx.fear(1); } }, 2],
    [{ id: 'lc_tally', name: 'Tally', strength: 4, strengthPlus: true, vp: 3, art: a('slim', 'mask', 'lunge', '#ff6d6d', 443),
      text: 'Gets +1 Attack for each Bystander in the KO pile and Escape Pile. Ambush: Captures two Bystanders, then KO one of them. Inspire Fear.',
      bonus: (g) => g.koBystanders + g.escapedBystanders, ambush: (fx, self) => { fx.capture(self, 2); fx.koCapturedBystander(self); fx.fear(1); } }, 2],
    [{ id: 'lc_gent', name: 'The Gentleman', strength: 4, vp: 4, art: a('broad', 'crest', 'stand', '#c8c8e0', 444, true),
      text: 'Ambush: Captures two Bystanders as Bouncers. You can\'t fight him while he has any. Spend 2 Recruit and 2 Attack to remove one, rescuing it.',
      shield: { atk: 2, rec: 2, label: 'Bouncer' }, ambush: (fx, self) => fx.capture(self, 2) }, 1],
    [{ id: 'lc_breaker', name: 'Breaker', strength: 7, vp: 5, art: a('hulk', 'mask', 'fist', '#7a3dff', 445),
      text: 'Ambush: KO a [covert] or [tech] Hero from your hand or discard pile. Inspire Fear. Escape: Same effect.',
      ambush: (fx) => { fx.each(() => fx.koClassFromHandDiscard(['covert', 'tech'])); fx.fear(1); },
      escape: (fx) => { fx.each(() => fx.koClassFromHandDiscard(['covert', 'tech'])); fx.fear(1); } }, 1],
  ]),

  group('cabal', 'Cabal of Ruin', 'Hope-crushers led by a twisted mirror image.', [
    [{ id: 'cr_abyss', name: 'Abyss Raider', strength: 4, strengthPlus: true, vp: 2, art: a('broad', 'helm', 'lunge', '#3d6dff', 451),
      text: 'While in the Sewers or Bridge, he gets +2 Attack and "Fight: You may KO a card from your discard pile."',
      bonus: (g, s, i) => (i === SEWERS || i === BRIDGE ? 2 : 0), fight: (fx, s, i) => { if (i === SEWERS || i === BRIDGE) fx.koFromDiscard(true); } }, 2],
    [{ id: 'cr_pounce', name: 'Pounce', strength: 5, strengthPlus: true, vp: 3, art: a('slim', 'horns', 'crouch', '#ffb03d', 452),
      text: 'Gets +1 Attack for each card you\'ve drawn this turn. Ambush: Discard 3 cards, then draw 2 cards.',
      bonus: (g) => g.drawnThisTurn, ambush: (fx) => fx.each(() => { fx.discardN(3); fx.then(() => fx.draw(2)); }) }, 2],
    [{ id: 'cr_bog', name: 'Bog Revenant', strength: 5, strengthPlus: true, vp: 4, art: a('hulk', 'hood', 'stand', '#6d8a3d', 453),
      text: 'Gets +2 Attack if there is no Hope. Ambush: Reduce Hope. Fight: KO one of your Heroes. If you fought him in the Sewers, he re-enters the Sewers, then moves forward one space.',
      bonus: (g) => (hope(g) === 0 ? 2 : 0), ambush: (fx) => fx.reduceHope(1), fight: (fx, self, i) => { fx.koYourHero(); if (i === SEWERS) fx.reenter(self, true); } }, 2],
    [{ id: 'cr_simian', name: 'Simian Overmind', strength: 6, strengthPlus: true, vp: 5, art: a('hulk', 'crest', 'cast', '#ffd06d', 454, true),
      text: 'Gets +2 Attack if there is no Hope. Ambush: Discard an [aegis] Hero. Reduce Hope twice. Escape: Same effect.',
      bonus: (g) => (hope(g) === 0 ? 2 : 0),
      ambush: (fx) => { fx.each(() => fx.discardMatching((c) => c.def.kind === 'hero' && c.def.team === 'aegis', 'an Aegis League Hero')); fx.reduceHope(2); },
      escape: (fx) => { fx.each(() => fx.discardMatching((c) => c.def.kind === 'hero' && c.def.team === 'aegis', 'an Aegis League Hero')); fx.reduceHope(2); } }, 1],
    [{ id: 'cr_inverso', name: 'Inverso', strength: 8, vp: 6, entersAtBridge: true, art: a('broad', 'crest', 'fist', '#9aff6d', 455, true),
      text: 'Enters the city at the Bridge, pushing Villains toward the Sewers (and out of it). Ambush: Reduce Hope. This turn, you fight using Recruit and recruit using Attack. Escape: Gain a 0-cost card from the KO pile.',
      ambush: (fx) => { fx.reduceHope(1); fx.invert(); }, escape: (fx) => fx.each(() => fx.gainZeroFromKO()) }, 1],
  ]),

  group('sunbane', 'Sunbane Squad', 'Hunters built to break Strength and Ranged heroes.', [
    [{ id: 'sb_blank', name: 'Blankslate', strength: 4, vp: 2, art: a('wisp', 'mask', 'stand', '#ffffff', 461),
      text: 'Ambush: The first non-grey Hero you play this turn has a blank text box (it still makes its printed Recruit and Attack). Escape: Same effect.',
      ambush: (fx) => fx.blankNext(), escape: (fx) => fx.blankNext() }, 2],
    [{ id: 'sb_vexa', name: 'Empress Vexa', strength: 5, vp: 3, art: a('slim', 'crest', 'cast', '#ff6dd0', 462, true),
      text: 'Fight: If you have a [strength] or [ranged] Hero, KO one of your Heroes.',
      fight: (fx) => { if (fx.reveal('strength') || fx.reveal('ranged')) fx.koYourHero(); } }, 2],
    [{ id: 'sb_shard', name: 'Shardheart', strength: 6, vp: 4, art: a('broad', 'visor', 'fist', '#3dff7a', 463),
      text: 'Ambush: If you have a [strength] or [ranged] Hero, gain a Wound. Escape: Same effect.',
      ambush: (fx) => fx.each(() => { if (fx.reveal('strength') || fx.reveal('ranged')) fx.wound(); }),
      escape: (fx) => fx.each(() => { if (fx.reveal('strength') || fx.reveal('ranged')) fx.wound(); }) }, 1],
    [{ id: 'sb_gorm', name: 'Warlord Gorm', strength: 5, strengthPlus: true, vp: 4, art: a('hulk', 'horns', 'stand', '#ffd23d', 464, true),
      text: 'Gets +1 Attack for each Bystander he has. Ambush: Captures a Bystander from the Bystander Deck and a random Bystander from your Victory Pile. If you had none, gain a Wound instead.',
      bonus: (g, self) => self.captured.filter((c) => c.def.kind === 'bystander').length, ambush: (fx, self) => fx.gormAmbush(self) }, 1],
    [{ id: 'sb_purger', name: 'Purger', strength: 7, vp: 5, art: a('broad', 'drone', 'cast', '#ff3d3d', 465),
      text: 'Ambush: Put all Heroes from the HQ on the bottom of the Hero Deck in random order, then refill. Fight: Put any number of Heroes from the HQ on the bottom of the Hero Deck, then refill.',
      ambush: (fx) => fx.hqAllToBottom(), fight: (fx) => fx.hqChooseToBottom() }, 1],
    [{ id: 'sb_chrome', name: 'Chrome Paragon', strength: 8, vp: 6, art: a('broad', 'crest', 'fist', '#c0c8ff', 466, true),
      text: 'Ambush: Discard a [strength] or [ranged] Hero. Fight: You may gain a [strength] or [ranged] Hero that costs 6 or less from the HQ. Escape: Repeat the Ambush.',
      ambush: (fx) => fx.each(() => fx.discardMatching((c) => fx.isClass(c, 'strength') || fx.isClass(c, 'ranged'), 'a Strength or Ranged Hero')),
      fight: (fx) => fx.gainFromHQ((c) => (fx.isClass(c, 'strength') || fx.isClass(c, 'ranged')) && c.def.kind === 'hero' && c.def.cost <= 6, true, 'discard', 'Gain a Strength or Ranged Hero (≤6)'),
      escape: (fx) => fx.each(() => fx.discardMatching((c) => fx.isClass(c, 'strength') || fx.isClass(c, 'ranged'), 'a Strength or Ranged Hero')) }, 1],
  ]),
];

export const HENCHMEN_GROUPS: VillainGroup[] = [
  group('feral', 'Feral Hexlings', 'Cursed brutes that strip starter cards.', [
    [{ id: 'hx_feral', name: 'Feral Hexling', henchman: true, strength: 3, vp: 1, art: a('hulk', 'horns', 'crouch', '#ff8a8a', 471),
      text: 'Fight: KO a 0-cost card from your discard pile. If you can\'t, you get +1 Recruit.', fight: (fx) => fx.koZeroFromDiscardOrRec() }, 10],
  ]),
  group('goons', 'Loyal Goons', 'Faithful thugs; beating them filters your deck.', [
    [{ id: 'hx_goons', name: 'Loyal Goon', henchman: true, strength: 3, vp: 1, art: a('broad', 'mask', 'fist', '#ffb08a', 472),
      text: 'Fight: Reveal the top card of your deck. If it costs 0, KO it. Otherwise, draw it.', fight: (fx) => fx.goonFight() }, 10],
  ]),
  group('swarm', 'Swarm Troopers', 'Grow stronger as you collect them.', [
    [{ id: 'hx_swarm', name: 'Swarm Trooper', henchman: true, strength: 2, strengthPlus: true, vp: 1, art: a('slim', 'helm', 'stand', '#ffd23d', 473),
      text: 'Gets +1 Attack for each other Swarm Trooper in your Victory Pile. Fight: KO one of your Heroes.',
      bonus: (g, self) => g.victory.filter((c) => c.def.id === 'hx_swarm' && c !== self).length, fight: (fx) => fx.koYourHero() }, 10],
  ]),
  group('hunters', 'Hunter Units', 'Relentless androids.', [
    [{ id: 'hx_hunter', name: 'Hunter Unit', henchman: true, strength: 3, vp: 1, art: a('broad', 'drone', 'stand', '#ff3d6d', 474),
      text: 'Ambush: Discard a card. Fight: KO one of your Heroes, then draw a card.',
      ambush: (fx) => fx.discardN(1), fight: (fx) => { fx.koYourHero(); fx.then(() => fx.draw(1)); } }, 10],
  ]),
];

export function villainGroup(id: string): VillainGroup {
  const v = VILLAIN_GROUPS.find((x) => x.id === id) ?? HENCHMEN_GROUPS.find((x) => x.id === id);
  if (!v) throw new Error(`Unknown villain group ${id}`);
  return v;
}

/** A twist turned villain for "Crack the Biovault". */
export const VIROLOGIST: VillainDef = V({ id: 'sv_virologist', name: 'Cult Virologist', group: 'Scheme', groupId: 'scheme', strength: 6, vp: 4,
  text: 'A Scheme Twist turned Villain. Guards the Biovault.', art: a('slim', 'hood', 'cast', '#7aff3d', 481) });

export { STREETS };
