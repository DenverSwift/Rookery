# Rookery

Free, local-first chess opening explorer, spaced-repetition trainer, and game coach — built with zero server costs ($0/mo) and zero paywalls.

## Why Rookery

Driven by a 72-player chess survey:
- **72.2%** want clear move explanations & typical mistake feedback
- **62.5%** want active opening training & spaced repetition (ChessReps-style)
- **45.8%** want free analysis of their own games (57% among advanced players)
- **59.7%** abandon tools with chess variation errors; **54.2%** abandon clumsy UIs

## Architecture ($0/mo Local-First)

- **Frontend:** React + TypeScript + Vite + Tailwind CSS v4
- **Chess Rules:** `chess.js` (100% verified legal moves, SAN/FEN/PGN)
- **Opening Database:** Official Lichess `chess-openings` (CC0, 3,500+ verified ECO A00–E99 variations) pre-processed into hierarchical Family → Variation → Move trees
- **Engine:** Stockfish WASM running in a dedicated browser Web Worker
- **Storage:** Local IndexedDB (`dexie`) for SRS progress, favourites, custom puzzles, and engine cache
- **i18n:** Built-in EN / UK / RU switcher

## Scripts

```bash
npm run dev            # Start local dev server
npm run build:openings # Rebuild verified ECO opening dataset from Lichess CC0 TSVs
npm run test           # Run unit tests (Vitest)
npm run build          # Type-check & production build
```

## Roadmap

- **Phase 1 (Current):** Verified ECO Library, Hybrid 2-Level Opening Tree (Variations → Moves + inline expand + off-book temp branches), Interactive Board + Stockfish WASM + Chess.com-style ratings & rule-based Coach, ChessReps-style SRS Trainer & Custom Opening Puzzles.
- **Phase 2:** Chess.com / Lichess / PGN game import, Web Worker batch review queue, recurring opening leak detector, Mastery & Play-Style stats, mistake-derived puzzles.
- **Phase 3:** BYO-AI Coach (Gemini / OpenAI / Claude / Ollama BYOK + 1-click prompt export) + local MCP companion server.
