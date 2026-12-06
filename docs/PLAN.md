# Rookery — Technical Architecture Plan

## Stack
- **Build & UI:** React 19, TypeScript (strict), Vite 6, Tailwind CSS v4, `react-router-dom`, `lucide-react`, `zustand`
- **Chess Core:** `chess.js` v1.4 (100% legal move validation, SAN/UCI/FEN)
- **Engine:** `stockfish` v19 WASM in dedicated Web Worker (`public/stockfish/`) with single-threaded lite fallback when `crossOriginIsolated === false`
- **Persistence:** `dexie` v4 (IndexedDB):
  - `favourites`: favourite family IDs
  - `srsCards`: spaced-repetition schedule per repertoire line/node (`ease`, `intervalDays`, `dueAt`, `reps`, `lapses`, `streak`)
  - `puzzles`: user-saved & opening-derived custom puzzles (`fen`, `solutionUci[]`, `familyId`, `title`, `solvedCount`, `lastResult`)
  - `evalCache`: cached Stockfish position evaluations keyed by normalized FEN (`cp`, `mate`, `bestMove`, `pv`, `depth`)
  - `settings`: language (`en` | `uk` | `ru`), coach mode, sound toggle, board orientation preferences

## Data Pipeline (`scripts/build-openings.mjs`)
1. Fetches Lichess CC0 `a.tsv`..`e.tsv` from `lichess-org/chess-openings`.
2. Replays every PGN using `chess.js` — drops/flags any invalid sequence (guaranteeing 0 chess errors).
3. Groups entries by canonical Opening Family (portion before `:` in Lichess ECO naming, with clean merging of Accepted/Declined pairs where appropriate, e.g., *King's Gambit* → *Accepted*, *Falkbeer Countergambit*, *Declined*).
4. Outputs:
   - `public/data/openings-index.json` — lightweight family cards for instant Library render.
   - `public/data/openings-trees.json` — full hierarchical Family → Variation → Move Tree structures with FENs and SANs.

## Visual Asset Pipeline
- **Chess Pieces:** Open-source Staunton SVG set (`cburnett` from `lichess-org/lila`) bundled locally under `public/pieces/{w,b}{K,Q,R,B,N,P}.svg`.
- **Move Classification Badges:** Custom crisp SVG badges matching Chess.com visual language (`MoveRatingBadge.tsx`):
  - `brilliant` (`!!`, `#26c2a3`)
  - `great` (`!`, `#4aa3ff`)
  - `best` (`★`, `#81b64c`)
  - `good` (`✓`, `#96bc4b`)
  - `book` (open-book SVG, `#c9965b`)
  - `inaccuracy` (`?!`, `#f7c631`)
  - `mistake` (`?`, `#ffa459`)
  - `blunder` (`??`, `#fa412d`)

## Directory Layout
```text
rookery/
├── docs/                  # SPEC.md, PLAN.md, TASKS.md
├── public/
│   ├── _headers           # COOP/COEP for Cloudflare Pages
│   ├── pieces/            # Local Staunton SVG pieces
│   ├── stockfish/         # Copied Stockfish WASM worker files
│   └── data/              # Generated verified ECO opening datasets
├── scripts/
│   ├── build-openings.mjs # Lichess CC0 -> verified JSON trees
│   └── sync-assets.mjs    # Copies Stockfish WASM + verifies piece SVGs
└── src/
    ├── components/
    │   ├── chess/         # ChessBoard, MiniBoard, EvalBar, MoveRatingBadge
    │   ├── coach/         # CoachBubble, AiCoachModal
    │   ├── explorer/      # HybridTree, VariationCards, MoveTreeCanvas
    │   └── layout/        # AppShell, Topbar, MobileNav
    ├── db/                # Dexie IndexedDB schema & helpers
    ├── engine/            # Stockfish client, moveClassifier, ruleCoach, srsEngine
    ├── i18n/              # EN, UK, RU dictionaries & hook
    ├── pages/             # LibraryPage, ExplorerPage, TrainerPage, PuzzlesPage, ReviewPlaceholderPage
    ├── store/             # Zustand app state
    └── types/             # Strict TS types
```
