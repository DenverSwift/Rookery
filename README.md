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
npm run dev             # Start local dev server
npm run build:openings  # Rebuild verified ECO opening dataset from Lichess CC0 TSVs
npm run build:extension # Build & package MV3 browser extension -> dist-extension/rookery-extension.zip
npm run build:pwa-icons # Regenerate installable PWA icons (192, 512, apple-touch-icon)
npm run test            # Run unit & corpus tests (Vitest)
npm run build           # Type-check & production build
```

## Roadmap

See [docs/ROADMAP.md](docs/ROADMAP.md) for the full product strategy, B2B2C monetization model, and validation gates:

- **Foundation (Live):** 96 clean merged ECO opening families (941 variations, 3,865+ verified lines), 4-stage interactive opening courses, unified List/Graph Opening Tree, Stockfish 19 WASM coach, 500 verified Lichess CC0 puzzles + Puzzle Rush, and installable PWA.
- **Phase 1 (Shipped — Gate 1 Validation):** Chess.com-grade free Game Review (`/review`, MultiPV=2, CAPS2 Accuracy %, EvalGraph, Retry Mistake, What-If, Top-3 Opening Leaks, Mistake-to-Puzzle export) & MV3 Chess.com/Lichess Browser Extension (`extension/`).
- **Phase 2:** Free-tier accounts (Google / Lichess OAuth + Chess.com link), cloud sync, live Play vs Coach with BYOK AI, and Duolingo retention loop (streaks & daily goals).
- **Phase 3:** 100 → 2000 Elo curriculum co-built with real coaches, Teacher Dashboard v1, and free chess school pilots.
- **Phase 4 (Post-Revenue):** Native mobile/desktop wrappers (Capacitor / Tauri), OTB clock, and Voice Blindfold mode.
