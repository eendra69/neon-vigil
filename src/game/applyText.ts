import { SPECIAL_BYSTANDERS } from './cards';
import { CARD_TEXT, SCHEME_TEXT } from './cardText';
import { HERO_SETS } from './heroes';
import { MASTERMINDS, SCHEMES } from './masterminds';
import { HENCHMEN_GROUPS, VILLAIN_GROUPS } from './villains';

/** Swap every card's rules text for the verbatim database text (proper names re-skinned). */
export function applyCardText(): void {
  const set = (d: { id: string; text: string }) => { const t = CARD_TEXT[d.id]; if (t !== undefined) d.text = t; };
  for (const h of HERO_SETS) h.cards.forEach(set);
  for (const g of [...VILLAIN_GROUPS, ...HENCHMEN_GROUPS]) g.cards.forEach((c) => set(c.def));
  for (const m of MASTERMINDS) { set(m); m.tactics.forEach(set); }
  SPECIAL_BYSTANDERS.forEach(set);
  for (const s of SCHEMES) {
    const t = SCHEME_TEXT[s.id];
    if (t) { s.setupText = t.setup; s.text = t.text; s.evilText = t.evil; }
  }
}
applyCardText();
