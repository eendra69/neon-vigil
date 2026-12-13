# Neon Vigil — progress

## Intent / constraints
- Premium Three.js cooperative (solo) deckbuilder, mechanics inspired by the uploaded rulebook (genre mechanics only).
- ORIGINAL setting, names, art: no DC / Legendary / Upper Deck IP. YouTube link could not be fetched (tool call stopped by user).
- No TRIPO/GEMINI/ELEVENLABS keys -> all art procedural (canvas card art, procedural 3D kit), audio = Web Audio synthesis.

## Design brief
- Promise: command a squad of Wardens from a rooftop holo-table as a syndicate invades Halcyon City block by block.
- Primary verb: play cards; secondary: fight, recruit, KO (thin deck), rescue.
- 5–30 s loop: villain reveal -> play hand -> spend Attack/Recruit -> end turn.
- 1–5 min: deck grows stronger, Blackout charges stack, villains push toward escape, tactics fall.
- Lose: 6th Scheme Twist, or 6 escapes (5/5 on Hard). Win: claim all 4 Mastermind tactics. Restart from end screen in one tap.
- Better player: thins starters, chains faction superpowers, kills villains before the last block, times Mastermind hits.
- Non-goals: multiplayer, deck editor, campaign.

## Core loop contract
Player plays cards to generate Attack/Recruit and defeat villains + the Architect while the villain deck (twists, strikes, escapes) creates risk; success = VP + stronger deck + tactics; failure = wounds, lost HQ heroes, escapes, loss screen with cause -> instant retry.

## Encounter plan
Board: Escape | 5 city blocks (Harbor entry ... Spire last) | Villain deck; HQ row of 5 below; Mastermind + Scheme; Support/Sidekick/stacks.
Turn 1: 2 drones already in city (first threat), HQ visible (first reward). Escalation: charges per twist, strikes, ambushes; recovery: Recover (heal), bystander rescues.

## Status
See bottom log.

## Log
- Playable loop, rules engine, bot sim, HUD and all UI states complete.
- Inspector passes 1–6. Pass-6: 6/6 PASS, evidence check passed.
- Premium pass:
  - 5-beat defeat VFX, recruit column, card trails.
  - Holographic foil on rare cards.
  - Reactive holo city diorama (landscape).
  - Banner cleared during test captures.
- Rebalanced: Architect strength 12 → bot wins 74.7 % Normal and 43 % Hard.
- Remaining: real-GPU fps check; texture budget (atlas card faces) if needed.
- Final report: artifacts/final-evidence.md

## Update: spreadsheet applied (pass 7)
- Applied the full card database. New modules: `src/game/heroes.ts`, `villains.ts`, `masterminds.ts`. `rules.ts` was rewritten.
- UI rewired: Game.ts, Hud.ts, index.html, CardArt.ts, styles.css. The tests were updated.
- Fixed a bug where a chained prompt kept showing the previous prompt's cards.
- Added the Always Leads rule to setup.
- All checks are green; see final-evidence.md, Pass 7.
