// 14 Hero sets (5 commons ×2, 3 uncommons, 1 rare = 14 cards each, plus Transformed cards).
// Mechanics mirror the supplied core-set database; names and wording are original.
import type { ArtSpec, Faction, HeroDef, Team } from './cards';

const H = (d: Omit<HeroDef, 'kind'>): HeroDef => ({ kind: 'hero', ...d });

interface HeroSet { id: string; name: string; team: Team; blurb: string; cards: HeroDef[] }

function art(build: ArtSpec['build'], head: ArtSpec['head'], pose: ArtSpec['pose'], accent: string, seed: number, cape = false): ArtSpec {
  return { build, head, pose, accent, seed, cape };
}

function set(id: string, name: string, team: Team, blurb: string, cards: Omit<HeroDef, 'kind' | 'heroId' | 'hero' | 'team'>[]): HeroSet {
  return { id, name, team, blurb, cards: cards.map((c) => H({ ...c, heroId: id, hero: name, team })) };
}

const C = (f: Faction) => f;

export const HERO_SETS: HeroSet[] = [
  // ───────────── PARAGON (Aegis League) — Hope, transform, big costs
  set('paragon', 'Paragon', 'aegis', 'Hope incarnate. Transforms, rewards expensive plays.', [
    { id: 'pg_vance', name: 'Off-Duty Vance', faction: C('strength'), cost: 3, rec: 2, atk: 0, count: 5, rarity: 'common', transformsTo: 'pg_beacon',
      text: '[strength]: You may Transform this into Beacon of Resolve.', art: art('broad', 'mask', 'stand', '#9fe0ff', 201),
      play: (fx, self) => { if (fx.power('strength')) fx.confirm('Transform?', 'Transform Off-Duty Vance into Beacon of Resolve (it goes to your hand).', () => fx.transform(self)); } },
    { id: 'pg_beacon', name: 'Beacon of Resolve', faction: C('strength'), cost: 5, rec: 0, recPlus: true, atk: 3, count: 5, rarity: 'transformed',
      text: 'If Hope is 2 or more, you get +2 Recruit. [strength]: You may Inspire Hope.', art: art('broad', 'crest', 'fist', '#5affb0', 202, true),
      play: (fx) => { if (fx.hopeLevel() >= 2) fx.rec(2); if (fx.power('strength')) fx.confirm('Inspire Hope?', 'Move the track one step toward Hope.', () => fx.hope(1)); } },
    { id: 'pg_gaze', name: 'Solar Gaze', faction: C('ranged'), cost: 5, rec: 0, atk: 3, atkPlus: true, count: 5, rarity: 'common',
      text: 'You get +1 Attack for each other card you played this turn that costs 5 or more.', art: art('broad', 'crest', 'cast', '#ff7a3d', 203, true),
      play: (fx) => fx.atk(fx.playedCount((d, c) => (c.costAs ?? d.cost) >= 5)) },
    { id: 'pg_bulwark', name: 'Steel Bulwark', faction: C('strength'), cost: 6, rec: 0, atk: 4, count: 3, rarity: 'uncommon',
      text: 'Once per turn, if you would gain a Wound, you may reveal this card from your hand to prevent it and rescue a Bystander instead.', art: art('broad', 'crest', 'stand', '#3dff7a', 204, true) },
    { id: 'pg_last', name: 'Last of the Sunborn', faction: C('strength'), cost: 10, rec: 0, atk: 6, atkPlus: true, count: 1, rarity: 'rare',
      text: 'You get +1 Attack for each Hope. [aegis]: You get +1 Attack for each other Aegis League card you played this turn. [ranged]: Rescue a Bystander. [strength][strength]: You may gain a Hero from the HQ.',
      art: art('broad', 'crest', 'fist', '#fff0a0', 205, true),
      play: (fx) => {
        fx.atk(fx.hopeLevel());
        if (fx.power('aegis')) fx.atk(fx.playedCount((d, c) => (c.teamAs ?? d.team) === 'aegis'));
        if (fx.power('ranged')) fx.rescue(1);
        if (fx.power('strength', 2)) fx.gainFromHQ(() => true, true, 'discard', 'Gain a Hero from the HQ');
      } },
  ]),

  // ───────────── NOCTURNE (Aegis League) — Fear, deck control
  set('nocturne', 'Nocturne', 'aegis', 'Weaponises Fear. Thins the deck, controls draws.', [
    { id: 'nc_crane', name: 'Elias Crane, Heir', faction: C('tech'), cost: 3, rec: 2, atk: 0, count: 5, rarity: 'common', transformsTo: 'nc_sentinel',
      text: 'If you have at least 6 other cards in your hand, you may Transform this into The Night Sentinel.', art: art('slim', 'mask', 'stand', '#c8c8ff', 211),
      play: (fx, self) => { if (fx.g.hand.length >= 6) fx.confirm('Transform?', 'Transform Elias Crane into The Night Sentinel (it goes to your hand).', () => fx.transform(self)); } },
    { id: 'nc_sentinel', name: 'The Night Sentinel', faction: C('tech'), cost: 5, rec: 0, atk: 2, atkPlus: true, count: 5, rarity: 'transformed',
      text: 'If Fear is 2 or more, you get +1 Attack. [tech]: You may KO a card from your hand or discard pile. If you do, Inspire Fear.', art: art('slim', 'beak', 'crouch', '#b46bff', 212, true),
      play: (fx) => { if (fx.fearLevel() >= 2) fx.atk(1); if (fx.power('tech')) fx.koOwn(true, (c) => { if (c) fx.fear(1); }); } },
    { id: 'nc_dark', name: 'Out of the Dark', faction: C('covert'), cost: 5, rec: 0, atk: 0, count: 5, rarity: 'common',
      text: 'Choose one: Strike — Draw two cards. Lurk — When you draw a new hand this turn, draw two extra cards.', art: art('slim', 'beak', 'lunge', '#ff3d8b', 213, true),
      play: (fx) => fx.choose('Out of the Dark', 'Choose one.', [{ id: 'strike', label: 'Lunge — draw two cards' }, { id: 'lurk', label: 'Lurk — +2 cards next hand' }],
        (id) => { if (id === 'strike') fx.draw(2); else fx.extraNextHand(2); }) },
    { id: 'nc_wing', name: 'Wingblade', faction: C('tech'), cost: 4, rec: 0, atk: 2, count: 3, rarity: 'uncommon',
      text: '[tech]: Set this Wingblade aside. When you draw a new hand this turn, it returns to your hand.', art: art('slim', 'beak', 'fist', '#9a8aff', 214, true),
      play: (fx, self) => { if (fx.power('tech')) fx.setAsideReturn(self); } },
    { id: 'nc_terror', name: 'Terror Incarnate', faction: C('tech'), cost: 8, rec: 0, atk: 6, atkPlus: true, count: 1, rarity: 'rare',
      text: 'You may Inspire Fear. You may gain a Sidekick. [tech]: You get +1 Attack for each Fear.', art: art('slim', 'beak', 'cast', '#e0d0ff', 215, true),
      play: (fx) => {
        fx.confirm('Inspire Fear?', 'Move the track one step toward Fear.', () => fx.fear(1));
        fx.then(() => fx.gainSidekick(true));
        fx.then(() => { if (fx.power('tech')) fx.atk(fx.fearLevel()); });
      } },
  ]),

  // ───────────── VALKYR (Aegis League) — Master Strikes, villain-deck reading
  set('valkyr', 'Valkyr', 'aegis', 'Reads the Villain Deck and turns Master Strikes against evil.', [
    { id: 'vk_cord', name: 'Cord of Candor', faction: C('instinct'), cost: 3, rec: 0, atk: 2, atkPlus: true, count: 5, rarity: 'common',
      text: '[instinct]: Say whether the top card of the Villain Deck is a Villain, then reveal it. If you were right, you get +2 Attack.', art: art('slim', 'crest', 'cast', '#ffd23d', 221),
      play: (fx) => { if (fx.power('instinct')) fx.guessVillainTop(); } },
    { id: 'vk_shield', name: 'Shield the Innocent', faction: C('instinct'), cost: 4, rec: 0, atk: 2, atkPlus: true, count: 5, rarity: 'common',
      text: 'Reveal the top card of the Villain Deck. If it\'s a Master Strike, you get +2 Attack. [instinct]: You may KO that Master Strike and replace it with a card from the Bystander Deck.',
      art: art('slim', 'crest', 'stand', '#ffb03d', 222), play: (fx) => fx.shieldInnocent(fx.power('instinct')) },
    { id: 'vk_war', name: 'Olive and Spear', faction: C('strength'), cost: 5, rec: 0, recPlus: true, atk: 0, atkPlus: true, count: 3, rarity: 'uncommon',
      text: 'Choose one: Olive — You get +3 Recruit. Spear — You get +1 Attack for each Master Strike face up anywhere.', art: art('slim', 'crest', 'lunge', '#7aff9a', 223),
      play: (fx) => fx.choose('Olive and Spear', 'Choose one.', [{ id: 'olive', label: 'Peace — +3 Recruit' }, { id: 'spear', label: `War — +${fx.strikesFaceUp()} Attack` }],
        (id) => { if (id === 'olive') fx.rec(3); else fx.atk(fx.strikesFaceUp()); }) },
    { id: 'vk_gauntlets', name: 'Gauntlets of Triumph', faction: C('instinct'), cost: 9, rec: 0, atk: 6, atkPlus: true, count: 1, rarity: 'rare',
      text: 'If a Master Strike would occur, you may reveal this card to KO that Master Strike instead. When you do, you may KO a card from your hand or discard pile. [aegis]: You get +1 Attack for each Master Strike face up anywhere.',
      art: art('slim', 'crest', 'fist', '#fff0a0', 224, true), play: (fx) => { if (fx.power('aegis')) fx.atk(fx.strikesFaceUp()); } },
  ]),

  // ───────────── WILLFORGE (Aegis League) — Hope engine
  set('willforge', 'Willforge', 'aegis', 'Builds Hope and cashes it in for Attack.', [
    { id: 'wf_driven', name: 'Driven by Resolve', faction: C('ranged'), cost: 2, rec: 0, atk: 1, atkPlus: true, count: 5, rarity: 'common',
      text: 'If Hope is 2 or more, you get +2 Attack.', art: art('slim', 'visor', 'cast', '#3dff9a', 231),
      play: (fx) => { if (fx.hopeLevel() >= 2) fx.atk(2); } },
    { id: 'wf_core', name: 'Charge the Core', faction: C('tech'), cost: 3, rec: 2, atk: 0, count: 5, rarity: 'common',
      text: 'You may Inspire Hope.', art: art('slim', 'visor', 'stand', '#5affc0', 232),
      play: (fx) => fx.confirm('Inspire Hope?', 'Move the track one step toward Hope.', () => fx.hope(1)) },
    { id: 'wf_hardlight', name: 'Shape Hardlight', faction: C('strength'), cost: 5, rec: 0, atk: 2, atkPlus: true, count: 3, rarity: 'uncommon',
      text: 'Choose one: Phalanx — You get +1 Attack for each Hope. Field Medic — KO a Wound from your hand or discard pile.', art: art('slim', 'visor', 'fist', '#9affd0', 233),
      play: (fx) => fx.choose('Shape Hardlight', 'Choose one.', [{ id: 'phalanx', label: `Platoon — +${fx.hopeLevel()} Attack` }, { id: 'medic', label: 'Surgery Ward — KO a Wound' }],
        (id) => { if (id === 'phalanx') fx.atk(fx.hopeLevel()); else fx.koWoundAny(false); }) },
    { id: 'wf_oath', name: 'Forge Oath', faction: C('ranged'), cost: 8, rec: 0, atk: 4, atkPlus: true, count: 1, rarity: 'rare',
      text: 'Choose one: Brightest Hour — Inspire Hope twice. Darkest Hour — Reduce Hope to 0; you get +2 Attack for each Hope removed this way.', art: art('slim', 'visor', 'cast', '#e0fff0', 234, true),
      play: (fx) => fx.choose('Forge Oath', 'Choose one.', [{ id: 'bright', label: 'In Brightest Day — Inspire Hope ×2' }, { id: 'dark', label: `In Blackest Night — +${fx.hopeLevel() * 2} Attack` }],
        (id) => { if (id === 'bright') fx.hope(2); else fx.atk(2 * fx.reduceHope(99)); }) },
  ]),

  // ───────────── BLITZ (Aegis League) — card draw, extra turn
  set('blitz', 'Blitz', 'aegis', 'Draws fast. Transforms after big draw turns.', [
    { id: 'bz_phase', name: 'Phase Through', faction: C('covert'), cost: 2, rec: 0, atk: 1, count: 5, rarity: 'common',
      text: '[covert]: Draw a card.', art: art('slim', 'crest', 'lunge', '#ff5a8b', 241),
      play: (fx) => { if (fx.power('covert')) fx.draw(1); } },
    { id: 'bz_step', name: 'Quicksilver Step', faction: C('covert'), cost: 3, rec: 1, atk: 0, count: 5, rarity: 'common',
      text: 'Draw a card.', art: art('slim', 'crest', 'stand', '#ff8ab0', 242), play: (fx) => fx.draw(1) },
    { id: 'bz_marsh', name: 'Theo Marsh', faction: C('covert'), cost: 4, rec: 0, atk: 1, count: 3, rarity: 'uncommon', transformsTo: 'bz_velocity',
      text: 'Draw a card. Then if you drew at least 3 cards this turn, you may Transform this into Velocity Unbound.', art: art('slim', 'mask', 'stand', '#ffd0e0', 243),
      play: (fx, self) => { fx.draw(1); fx.then(() => { if (fx.drawnThisTurn() >= 3) fx.confirm('Transform?', 'Transform Theo Marsh into Velocity Unbound (it goes to your hand).', () => fx.transform(self)); }); } },
    { id: 'bz_velocity', name: 'Velocity Unbound', faction: C('covert'), cost: 6, rec: 0, atk: 2, atkPlus: true, count: 3, rarity: 'transformed',
      text: 'Draw a card. Then if you drew at least 4 cards this turn, you get +2 Attack.', art: art('slim', 'crest', 'lunge', '#ff3d6d', 244, true),
      play: (fx) => { fx.draw(1); fx.then(() => { if (fx.drawnThisTurn() >= 4) fx.atk(2); }); } },
    { id: 'bz_slip', name: 'Into the Slipstream', faction: C('covert'), cost: 7, rec: 0, atk: 3, count: 1, rarity: 'rare',
      text: 'Discard any number of cards, then draw that many cards. [aegis]: If you haven\'t taken an extra turn this game, take an extra turn after this one. Don\'t play a card from the Villain Deck that turn.',
      art: art('slim', 'crest', 'lunge', '#ffffff', 245, true),
      play: (fx) => { fx.cycleCards(); if (fx.power('aegis')) fx.extraTurn(); } },
  ]),

  // ───────────── TALON (Aegis League) — self-KO, deck thinning
  set('talon', 'Talon', 'aegis', 'Burns cards for power. Rewards KO-ing heroes.', [
    { id: 'tl_rise', name: 'Rise Reborn', faction: C('instinct'), cost: 3, rec: 2, recPlus: true, atk: 0, count: 5, rarity: 'common',
      text: '[instinct]: You may KO this card. If you do, you get +2 Recruit and you may KO a card from your hand or discard pile.', art: art('slim', 'beak', 'cast', '#ffb03d', 251, true),
      play: (fx, self) => { if (fx.power('instinct')) fx.confirm('KO Rise Reborn?', 'KO this card for +2 Recruit, then you may KO another card.', () => { fx.koSelf(self); fx.rec(2); fx.koOwn(true); }); } },
    { id: 'tl_mace', name: 'Cudgel Swing', faction: C('strength'), cost: 4, rec: 0, atk: 2, atkPlus: true, count: 5, rarity: 'common',
      text: 'You get +2 Attack if any Heroes entered the KO pile this turn.', art: art('broad', 'beak', 'fist', '#5aff8a', 252, true),
      play: (fx) => { if (fx.heroesKOdThisTurn() > 0) fx.atk(2); } },
    { id: 'tl_sky', name: 'Sky Sentinel', faction: C('instinct'), cost: 6, rec: 0, atk: 2, atkPlus: true, count: 3, rarity: 'uncommon',
      text: 'If the Rooftops are empty, you may KO a card from your hand or discard pile. If the Bridge is empty, you get +1 Attack.', art: art('slim', 'beak', 'stand', '#ffd03d', 253, true),
      play: (fx) => { if (fx.cityEmpty(2)) fx.koOwn(true); if (fx.cityEmpty(4)) fx.atk(1); } },
    { id: 'tl_wheel', name: 'Wheel of Rebirth', faction: C('instinct'), cost: 7, rec: 0, atk: 4, count: 1, rarity: 'rare',
      text: 'You may KO a card from your hand or discard pile. [aegis]: You may gain a Hero that was KO\'d this turn to the top of your deck.', art: art('slim', 'beak', 'cast', '#fff0b0', 254, true),
      play: (fx) => { fx.koOwn(true); fx.then(() => { if (fx.power('aegis')) fx.gainKOdThisTurn(); }); } },
  ]),

  // ───────────── MIMIC (Aegis League) — class shifting
  set('mimic', 'Mimic', 'aegis', 'Changes Hero Class at will. Rewards 3+ classes.', [
    { id: 'mm_sense', name: 'Thoughtsense', faction: C('covert'), cost: 3, rec: 2, atk: 0, count: 5, rarity: 'common',
      text: 'As you play this card, you may have it become the Hero Class of your choice this turn.', art: art('wisp', 'halo', 'cast', '#7aff9a', 261),
      play: (fx, self) => fx.chooseClass(self) },
    { id: 'mm_woven', name: 'Woven Gifts', faction: C('ranged'), cost: 4, rec: 0, atk: 2, atkPlus: true, count: 5, rarity: 'common',
      text: 'If you have at least 3 Hero Classes, you get +2 Attack.', art: art('wisp', 'halo', 'fist', '#3dffb0', 262),
      play: (fx) => { if (fx.classesHave() >= 3) fx.atk(2); } },
    { id: 'mm_morph', name: 'Morph', faction: C('instinct'), cost: 5, rec: 0, atk: 0, count: 3, rarity: 'uncommon',
      text: 'Play this card as a copy of one of your Heroes that you played this turn.', art: art('wisp', 'halo', 'lunge', '#a0ffd0', 263),
      play: (fx, self) => fx.copyPlayed(self) },
    { id: 'mm_orr', name: 'Detective Jon Orr', faction: C('tech'), cost: 7, rec: 3, atk: 3, count: 1, rarity: 'rare', transformsTo: 'mm_true',
      text: 'If you have at least 3 Hero Classes, you may Transform this into True Form.', art: art('broad', 'mask', 'stand', '#b0ffd0', 264),
      play: (fx, self) => { if (fx.classesHave() >= 3) fx.confirm('Transform?', 'Transform Detective Jon Orr into True Form (it goes to your hand).', () => fx.transform(self)); } },
    { id: 'mm_true', name: 'True Form', faction: C('strength'), cost: 8, rec: 0, atk: 3, atkPlus: true, count: 1, rarity: 'transformed',
      text: 'If you have at least 3 Hero Classes, you get +3 Attack. You may Inspire Fear, and if Fear is 2 or more, you get +2 Attack.', art: art('hulk', 'halo', 'fist', '#3dff7a', 265, true),
      play: (fx) => {
        if (fx.classesHave() >= 3) fx.atk(3);
        fx.confirm('Inspire Fear?', 'Move the track one step toward Fear.', () => fx.fear(1));
        fx.then(() => { if (fx.fearLevel() >= 2) fx.atk(2); });
      } },
  ]),

  // ───────────── FLETCH (Aegis League) — name-a-cost trick shots
  set('fletch', 'Fletch', 'aegis', 'Names a cost and reveals: hit the mark for bonuses.', [
    { id: 'fl_nock', name: 'Nocked and Ready', faction: C('covert'), cost: 3, rec: 2, atk: 0, count: 5, rarity: 'common',
      text: 'The next Hero you recruit this turn goes on top of your deck.', art: art('slim', 'hood', 'stand', '#ff6d9a', 271),
      play: (fx) => fx.recruitToTop() },
    { id: 'fl_mark', name: 'Name the Mark', faction: C('ranged'), cost: 4, rec: 0, atk: 2, atkPlus: true, count: 5, rarity: 'common',
      text: 'Choose a number, then reveal the top card of your deck. If that card has that cost, you get +2 Attack and put it on the bottom of your deck. Otherwise, it stays on top.', art: art('slim', 'hood', 'lunge', '#3db0ff', 272),
      // House rule: a hit goes to the bottom, so copies played in a row can't all hit the same known card; a miss stays on top.
      play: (fx) => fx.nameCost((hit) => { if (hit) fx.atk(2); }, true) },
    { id: 'fl_tricks', name: 'Bag of Tricks', faction: C('covert'), cost: 6, rec: 0, atk: 3, count: 3, rarity: 'uncommon',
      text: 'Choose a number, then reveal the top card of your deck. If that card has that cost, draw it or KO it.', art: art('slim', 'hood', 'cast', '#ff9ab8', 273),
      play: (fx) => fx.nameCost((hit, top) => { if (hit && top) fx.choose('Bag of Tricks', `${top.def.name} was on top.`, [{ id: 'draw', label: 'Draw it' }, { id: 'ko', label: 'KO it' }], (id) => { if (id === 'draw') fx.drawTop(); else fx.koTop(); }); }) },
    { id: 'fl_quill', name: 'Rafe Quill', faction: C('covert'), cost: 7, rec: 5, atk: 0, count: 1, rarity: 'rare', transformsTo: 'fl_jade',
      text: 'Choose a number, then reveal the top card of your deck. If that card has that cost, you may Transform this into The Jade Bowman.', art: art('slim', 'mask', 'stand', '#d0ffe0', 274),
      play: (fx, self) => fx.nameCost((hit) => { if (hit) fx.confirm('Transform?', 'Transform Rafe Quill into The Jade Bowman (it goes to your hand).', () => fx.transform(self)); }) },
    { id: 'fl_jade', name: 'The Jade Bowman', faction: C('ranged'), cost: 8, rec: 0, atk: 5, atkPlus: true, count: 1, rarity: 'transformed',
      text: 'Choose a number, then reveal the top card of your deck. If that card has that cost, you get +Attack equal to that cost and you may draw it.', art: art('slim', 'hood', 'lunge', '#3dff9a', 275, true),
      play: (fx) => fx.nameCost((hit, top) => { if (hit && top) { fx.atk(top.def.kind === 'hero' ? top.def.cost : 0); fx.confirm('Draw it?', `Draw ${top.def.name}?`, () => fx.drawTop()); } }) },
  ]),

  // ───────────── TIDELORD (Aegis League) — Sewers/Bridge control
  set('tidelord', 'Tidelord', 'aegis', 'Rules the Sewers and the Bridge.', [
    { id: 'td_deep', name: 'Warden of the Deep', faction: C('strength'), cost: 2, rec: 1, recPlus: true, atk: 0, count: 5, rarity: 'common',
      text: 'If the Sewers are empty, you get +1 Recruit. If the Bridge is empty, draw a card.', art: art('broad', 'crest', 'stand', '#3dffd0', 281),
      play: (fx) => { if (fx.cityEmpty(0)) fx.rec(1); if (fx.cityEmpty(4)) fx.draw(1); } },
    { id: 'td_trident', name: 'Abyssal Trident', faction: C('strength'), cost: 4, rec: 0, atk: 2, atkPlus: true, count: 5, rarity: 'common',
      text: '[strength]: You get +2 Attack, usable only against Villains in the Sewers or Bridge, or the Mastermind.', art: art('broad', 'crest', 'lunge', '#3dffa0', 282),
      play: (fx) => { if (fx.power('strength')) fx.seaAtk(2); } },
    { id: 'td_beasts', name: 'Beasts of the Tide', faction: C('strength'), cost: 5, rec: 0, recPlus: true, atk: 0, atkPlus: true, count: 3, rarity: 'uncommon',
      text: 'Choose one: Great Shark — You get +3 Attack. You may move a Villain to an empty city space. Seahorse Cavalry — You get +2 Recruit. If the Bridge and Sewers are empty, you may KO a card from your hand or discard pile.',
      art: art('hulk', 'crest', 'fist', '#5affe0', 283),
      play: (fx) => fx.choose('Beasts of the Tide', 'Choose one.', [{ id: 'shark', label: 'Great White Shark — +3 Attack, move a Villain' }, { id: 'horse', label: 'Giant Seahorse — +2 Recruit' }],
        (id) => { if (id === 'shark') { fx.atk(3); fx.moveVillain(); } else { fx.rec(2); if (fx.cityEmpty(0) && fx.cityEmpty(4)) fx.koOwn(true); } }) },
    { id: 'td_king', name: 'King Beneath the Waves', faction: C('strength'), cost: 8, rec: 0, atk: 0, atkPlus: true, count: 1, rarity: 'rare',
      text: 'Choose one: Undersea Lore — Draw three cards. Overland Wrath — You get +6 Attack, usable only against Villains in the Sewers or Bridge, or the Mastermind. [strength][strength]: Do both.',
      art: art('broad', 'crest', 'cast', '#c0fff0', 284, true),
      play: (fx) => {
        if (fx.power('strength', 2)) { fx.draw(3); fx.seaAtk(6); return; }
        fx.choose('King Beneath the Waves', 'Choose one.', [{ id: 'lore', label: 'Undersea Culture — draw three' }, { id: 'wrath', label: 'Overland Wrath — +6 Attack (Sewers/Bridge/Mastermind)' }],
          (id) => { if (id === 'lore') fx.draw(3); else fx.seaAtk(6); });
      } },
  ]),

  // ───────────── SOLARA (Ascendants) — Ranged chains
  set('solara', 'Solara', 'ascendant', 'Ranged chains and a doubling finisher.', [
    { id: 'sl_well', name: 'Wellspring', faction: C('ranged'), cost: 3, rec: 0, atk: 1, count: 5, rarity: 'common',
      text: 'Draw a card.', art: art('slim', 'halo', 'cast', '#ffb03d', 291), play: (fx) => fx.draw(1) },
    { id: 'sl_flares', name: 'Starflares', faction: C('ranged'), cost: 4, rec: 0, atk: 2, atkPlus: true, count: 5, rarity: 'common',
      text: '[ranged]: You get +1 Attack for each other Ranged Hero you played this turn.', art: art('slim', 'halo', 'lunge', '#ff8a3d', 292),
      play: (fx) => { if (fx.power('ranged')) fx.atk(fx.playedCount((d, c) => fx.isClass(c, 'ranged'))); } },
    { id: 'sl_torn', name: 'Torn Between Worlds', faction: C('ranged'), cost: 2, rec: 0, recPlus: true, atk: 0, atkPlus: true, count: 3, rarity: 'uncommon',
      text: 'Choose one: Adopted Home — Inspire Hope, then you get +1 Recruit for each Hope. Homeworld — Inspire Fear, then you get +1 Attack for each Fear.',
      art: art('slim', 'halo', 'stand', '#ffd08a', 293),
      play: (fx) => fx.choose('Torn Between Worlds', 'Choose one.', [{ id: 'home', label: 'Earth — Hope, +Recruit' }, { id: 'world', label: 'Homeworld — Fear, +Attack' }],
        (id) => { if (id === 'home') { fx.hope(1); fx.rec(fx.hopeLevel()); } else { fx.fear(1); fx.atk(fx.fearLevel()); } }) },
    { id: 'sl_nova', name: 'Supernova Rage', faction: C('covert'), cost: 7, rec: 0, atk: 0, count: 1, rarity: 'rare',
      text: 'Double the Attack you have.', art: art('slim', 'halo', 'fist', '#fff0c0', 294, true), play: (fx) => fx.doubleAttack() },
  ]),

  // ───────────── AERIALIST (Ascendants) — Victory Pile scaling
  set('aerialist', 'Aerialist', 'ascendant', 'Scales with your Victory Pile; bigger next hands.', [
    { id: 'ae_future', name: 'Shape Tomorrow', faction: C('tech'), cost: 3, rec: 2, atk: 0, count: 5, rarity: 'common',
      text: '[ascendant]: When you draw a new hand this turn, draw an extra card.', art: art('slim', 'mask', 'stand', '#3d9bff', 301),
      play: (fx) => { if (fx.power('ascendant')) fx.extraNextHand(1); } },
    { id: 'ae_acro', name: 'Big Top Acrobatics', faction: C('instinct'), cost: 4, rec: 0, atk: 2, atkPlus: true, count: 5, rarity: 'common',
      text: '[instinct]: You get +1 Attack and rescue a Bystander.', art: art('slim', 'mask', 'lunge', '#ffc23d', 302),
      play: (fx) => { if (fx.power('instinct')) { fx.atk(1); fx.rescue(1); } } },
    { id: 'ae_earn', name: 'Earn Your Wings', faction: C('instinct'), cost: 5, rec: 0, atk: 0, atkPlus: true, count: 3, rarity: 'uncommon',
      text: 'You get +1 Attack for every 3 cards in your Victory Pile. When you draw a new hand this turn, draw an extra card.', art: art('slim', 'mask', 'crouch', '#ffd06d', 303),
      play: (fx) => { fx.atk(Math.floor(fx.g.victory.length / 3)); fx.extraNextHand(1); } },
    { id: 'ae_high', name: 'The Highwire Avenger', faction: C('instinct'), cost: 7, rec: 0, atk: 3, atkPlus: true, count: 1, rarity: 'rare',
      text: 'You get +1 Attack for every 3 cards in your Victory Pile. [ascendant]: You get +1 Attack for each other Ascendant Hero you played this turn.', art: art('slim', 'mask', 'lunge', '#fff0a0', 304, true),
      play: (fx) => { fx.atk(Math.floor(fx.g.victory.length / 3)); if (fx.power('ascendant')) fx.atk(fx.playedCount((d, c) => (c.teamAs ?? d.team) === 'ascendant')); } },
  ]),

  // ───────────── CIRCUIT (Ascendants) — Tech + villain-group sets
  set('circuit', 'Circuit', 'ascendant', 'Tech bursts that grow with defeated Villain Groups.', [
    { id: 'ci_data', name: 'Datakinesis', faction: C('tech'), cost: 3, rec: 0, atk: 2, atkPlus: true, count: 5, rarity: 'common',
      text: '[tech]: You get +1 Attack.', art: art('hulk', 'visor', 'stand', '#b46bff', 311), play: (fx) => { if (fx.power('tech')) fx.atk(1); } },
    { id: 'ci_net', name: 'Crack the Crime Net', faction: C('strength'), cost: 4, rec: 2, atk: 0, count: 5, rarity: 'common',
      text: 'If you have 3 or more Villains in your Victory Pile from the same Villain Group, draw a card.', art: art('hulk', 'visor', 'fist', '#5aff8a', 312),
      play: (fx) => { if (fx.vpGroupMax() >= 3) fx.draw(1); } },
    { id: 'ci_scan', name: 'Scan Weak Points', faction: C('tech'), cost: 5, rec: 0, atk: 3, atkPlus: true, count: 3, rarity: 'uncommon',
      text: 'If you have 3 or more Villains in your Victory Pile from the same Villain Group, you get +1 Attack. [tech]: You get +1 Attack.', art: art('hulk', 'visor', 'cast', '#c08aff', 313),
      play: (fx) => { if (fx.vpGroupMax() >= 3) fx.atk(1); if (fx.power('tech')) fx.atk(1); } },
    { id: 'ci_cannon', name: 'Sonic Arm Cannon', faction: C('tech'), cost: 8, rec: 0, atk: 4, atkPlus: true, count: 1, rarity: 'rare',
      text: '[ascendant]: Choose a Villain Group. You get +1 Attack for each Villain of that Villain Group in your Victory Pile.', art: art('hulk', 'visor', 'lunge', '#e0c0ff', 314, true),
      play: (fx) => { if (fx.power('ascendant')) fx.atk(fx.vpGroupMax()); } },
  ]),

  // ───────────── SIREN (Night Owls) — fight triggers, henchmen
  set('siren', 'Siren', 'owls', 'Rewards fighting often; feasts on Henchmen.', [
    { id: 'sr_cry', name: 'Siren Cry', faction: C('ranged'), cost: 2, rec: 0, atk: 1, atkPlus: true, count: 5, rarity: 'common',
      text: '[ranged]: You get +2 Attack.', art: art('slim', 'mask', 'cast', '#3db0ff', 321), play: (fx) => { if (fx.power('ranged')) fx.atk(2); } },
    { id: 'sr_trash', name: 'Clean the Streets', faction: C('instinct'), cost: 3, rec: 2, atk: 0, count: 5, rarity: 'common',
      text: '[instinct]: Whenever you fight an Enemy this turn, draw a card.', art: art('slim', 'mask', 'fist', '#ffc23d', 322),
      play: (fx) => { if (fx.power('instinct')) fx.onFight(1, 0); } },
    { id: 'sr_lair', name: 'Raid the Lair', faction: C('instinct'), cost: 6, rec: 0, atk: 4, count: 3, rarity: 'uncommon',
      text: 'Once this turn, you may fight a Henchman from any Victory Pile, putting it into your Victory Pile.', art: art('slim', 'mask', 'lunge', '#ffd06d', 323),
      play: (fx) => fx.enableLair() },
    { id: 'sr_scream', name: 'Shattering Scream', faction: C('ranged'), cost: 7, rec: 0, recPlus: true, atk: 3, atkPlus: true, count: 1, rarity: 'rare',
      text: 'You get +1 Attack for each Henchman in your Victory Pile. [owls]: Whenever you fight an Enemy this turn, you get +1 Recruit.', art: art('slim', 'mask', 'cast', '#c0e8ff', 324, true),
      play: (fx) => { fx.atk(fx.henchmenInVP()); if (fx.power('owls')) fx.onFight(0, 1); } },
  ]),

  // ───────────── MIRAGE (Occult Circle) — reveal magic
  set('mirage', 'Mirage', 'occult', 'Backwards spells: reveal, stack and convert.', [
    { id: 'mr_summon', name: 'Backward Summons', faction: C('covert'), cost: 2, rec: 1, atk: 1, count: 5, rarity: 'common',
      text: '[covert]: Choose Recruit or Attack. Reveal the top card of your deck. If it has the icon you chose, draw it.', art: art('slim', 'halo', 'cast', '#ff6dc0', 331),
      play: (fx) => { if (fx.power('covert')) fx.summonIcon(); } },
    { id: 'mr_blast', name: 'Reversed Blast', faction: C('ranged'), cost: 4, rec: 2, atk: 2, count: 5, rarity: 'common',
      text: 'To play this, you must put another card from your hand on top of your deck.', art: art('slim', 'halo', 'lunge', '#8ab0ff', 332),
      canPlay: (g, self) => g.hand.some((c) => c !== self), play: (fx, self) => fx.putHandOnTop(self) },
    { id: 'mr_tomes', name: 'Forbidden Tomes', faction: C('covert'), cost: 6, rec: 0, recPlus: true, atk: 0, atkPlus: true, count: 3, rarity: 'uncommon',
      text: 'Reveal the top card of your deck. If it has a Recruit icon, you get +4 Recruit. If it has an Attack icon, you get +4 Attack. (Both icons: both.)', art: art('slim', 'halo', 'stand', '#ff9ad8', 333),
      play: (fx) => fx.tomes() },
    { id: 'mr_flip', name: 'Turn the World Around', faction: C('covert'), cost: 7, rec: 3, atk: 3, atkPlus: true, count: 1, rarity: 'rare',
      text: '(Reversing turn order has no effect in solo play.) [occult]: Once this turn, you may spend 7 Recruit to get 7 Attack.', art: art('slim', 'halo', 'cast', '#ffd0f0', 334, true),
      play: (fx) => { fx.flipTurnOrder(); if (fx.power('occult')) fx.enableConvert(); } },
  ]),
];

export const HEROES_BY_ID = new Map<string, HeroDef>();
for (const s of HERO_SETS) for (const c of s.cards) HEROES_BY_ID.set(c.id, c);

export function heroSet(id: string): HeroSet {
  const s = HERO_SETS.find((h) => h.id === id);
  if (!s) throw new Error(`Unknown hero ${id}`);
  return s;
}
