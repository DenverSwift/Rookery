# Rookery — Release Plan & Task Tracker

## Phase 1 — Core Opening Workbench (DONE)
- [x] **P1.1:** Verified ECO A00–E99 catalog (108 families, 993 variations, 3,865+ `chess.js`-verified lines, 0 transposition ply bugs).
- [x] **P1.2:** Interactive SVG `ChessBoard`, Maestro piece set, `MiniBoard`, `EvalBar`, Chess.com move badges (`!!`..`??`), EN/UK/RU i18n.
- [x] **P1.3:** Stockfish 19 WASM Web Worker, true piece-sacrifice `moveClassifier`, localized `ruleCoach`, Dexie IndexedDB, and `AiCoachModal` prompt export.
- [x] **P1.4:** Top-Down Merged Opening Graph Tree (Miro touchpad pan/zoom, Fullscreen canvas + PiP board, Cards & List views, off-book branches).
- [x] **P1.5:** ChessReps-style Trainer (`Learn` + `Practice SRS` + live `Sparring`), `InlineMovePill` hover/pin arrows, and 500 verified Lichess CC0 opening puzzles + Adaptive Elo + Puzzle Rush + `My Puzzles`.

## Phase 2 — Opening Mastery & Real Game Review (IN PROGRESS)
- [x] **P2.1 (Opening Hub, 4-Pillar Mastery & 60s Briefings):**
  - Dedicated `/opening/:familyId` Course Hub with variation tracks and guided next-step CTA.
  - 4-Pillar Mastery Engine (`25%` Principles & Lines + `20%` Sparring Resilience + `20%` Opening Tactics + `35%` Real Human Games) + catalog mastery bars.
  - 60-second interactive on-board Briefings (24 handcrafted Top openings EN/UK/RU + deterministic structural briefings for all 108 families).
- [ ] **P2.2 (Real Game Import & Opening Leak Finder — `/review`):**
  - Chess.com & Lichess public username import + PGN upload (100% browser-side, $0/mo).
  - Background Stockfish 19 WASM opening-phase analyzer (moves 1–12) with IndexedDB eval cache & checkpoints.
  - Recurring opening leak detector + Play-Style breakdown + automatic personal puzzle generation into `Мои` + live unlock of the final `35%` Mastery pillar.

## Phase 3 — BYO-AI Coach & Local MCP Companion (NEXT)
- [ ] **P3.1:** Live browser BYOK LLM calls (Gemini / OpenAI / Anthropic / OpenRouter / Ollama) inside `AiCoachModal` with position + tree + opening leak context.
- [ ] **P3.2:** Optional local Node MCP companion server exposing exported games, mastery scores, and recurring leaks to Antigravity / Claude Desktop / Codex.
