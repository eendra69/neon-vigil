# Rulebook interaction audit

Run: `npx tsx scripts/rules-audit.ts` (29 rule checks), `npx tsx scripts/coverage.ts 4000`, `npx tsx scripts/sim.ts N random [epic|rulebook]`.

## Simulation

| Run | Games | Win rate | Median turns | Errors / stuck |
| --- | --- | --- | --- | --- |
| Normal, random setups | 1500 | 40% | 19 | 0 / 0 |
| Epic | 1000 | 8% | 21 | 0 / 0 |
| Rulebook difficulty | 1000 | 16% | 21 | 0 / 0 |
| Effect coverage | 4000 | — | — | 0 / 0, 164/164 effects ran, 29/29 choice prompts took every option |

## Mismatches found and fixed

| Rule (rulebook page) | Before | Now |
| --- | --- | --- |
| "Your Heroes" = hand + cards played this turn (p.17) | "KO one of your Heroes", Starsteel Blade, The Beast Within, Glass of Ysolde, KO-a-class-or-Wound also offered the discard pile | Hand + played only |
| Wound Deck has 30 cards; when empty nobody gains Wounds (p.16) | Wounds were unlimited | 30-card Wound Deck; Riposte also uses one up |
| A Villain that enters the city through an effect still does its Ambush (p.18) | Bog Revenant re-entering the Sewers skipped "Ambush: Reduce Hope" | Ambush triggers |
| Captured Heroes carried off by an escaping Villain stay in the Escape Pile (p.18) | Went to the KO pile | Escape Pile |
| "Reveal a card" includes cards already played this turn (p.17) | Steel Bulwark and Gauntlets of Triumph only worked from hand | Hand or played |
| A copy takes on the copied card's team (p.17) | Morph copied Hero Class but kept its own team | Copies team too, so team superpowers trigger |

## Checked and already correct

Escape order (HQ KO → one discard for Bystanders → Escape effect → new Villain's Ambush); Bystander capture by the Villain nearest the Villain Deck, else the Mastermind; Master Strike to KO pile then effect; Fight rescues Bystanders and runs Fight/Rescue effects; Mastermind fight rescues its hostages and takes one Tactic; end of turn draw 6; HQ refill; one Sidekick recruit per turn, unlimited Supports; Hope/Fear overflow (draw / discard, back to 2); Fight Crime once per turn, 3 Attack, no overflow, counts as fighting; Reduce Hope stops at 0; Healing blocked by any recruit or fight and blocks them afterwards; Wounds are not Heroes; superpowers need another matching card played earlier; extra turn skips the Villain card (card text); solo extra Twist tuck once per turn; solo setup (1 Bystander, 5 Strikes, 2 + 2 Henchmen); "each other player" on Villains/Tactics applies to you in solo.

## Deliberate deviation (not changed)

- Solo rule p.19 says to ignore the Mastermind's "Always Leads". The game still always includes the led group so that Mastermind-specific Tactics (e.g. Feral Revel → Feral Hexlings) always have their target.
- Morph copies Hero Class and team but not cost or Hero Name; no card in this set reads those from played cards.
