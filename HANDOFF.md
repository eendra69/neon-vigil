# Neon Vigil: continuing the work

Solo deckbuilding game (Three.js + Vite + TypeScript). The mechanics and rules text come from the core-set card database in `data/card-database.xlsx`. Names, characters and art are original.

## Run
```bash
npm install
npm run dev            # http://127.0.0.1:5188
npm run build
npx playwright test --trace off   # needs: npx playwright install chromium
```

## Simulation and balancing
```bash
npx tsx scripts/sim.ts 500 random            # Normal difficulty (default)
npx tsx scripts/sim.ts 400 random rulebook   # printed rules, no adjustments
npx tsx scripts/sim.ts 400 random epic
MODS='{"mmStrength":-2}' npx tsx scripts/sim.ts 400 random   # try a balance knob
```
- Normal = `NORMAL_MODS` in `src/game/rules.ts`: Mastermind −3 Strength, and The Reckoning allows 5 escapes.

## Regenerating card text from the spreadsheet
```bash
python3 tools/gen_card_text.py data/card-database.xlsx data/mine.json   # pip install openpyxl
# The spreadsheet and the rulebook PDF are not in git (publisher material); copy them into data/ locally.
```
`data/mine.json` lists the game's card ids and names in spreadsheet order (it was produced from the source code).

## Code map
| Path | Contents |
| --- | --- |
| `src/game/rules.ts` | Engine: state, actions, prompts, special actions, bot (`botStep`), difficulty |
| `src/game/heroes.ts`, `villains.ts`, `masterminds.ts`, `cards.ts` | Card data and effects |
| `src/game/cardText.ts` | Generated rules text, applied by `applyText.ts` |
| `src/game/Game.ts` | Three.js table, animation, input, test hooks |
| `src/ui/Hud.ts`, `index.html`, `src/styles.css` | HUD, menus, setup screen |
| `src/render/*` | Card art and the 3D environment |

## History and decisions
- `artifacts/game-progress.md` and `artifacts/final-evidence.md`. Pass 7: card database applied. Pass 8: verbatim rules text. Pass 9: balancing.

## Claude Code skills used
```bash
npx skills add majidmanzarpour/threejs-game-skills --skill '*' -a claude-code -g -y
```
