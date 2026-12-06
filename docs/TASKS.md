# Rookery — Phase 1 Task Breakdown

- [x] **T1:** Scaffold Vite + React + TypeScript + Tailwind v4 project, docs (`SPEC.md`, `PLAN.md`, `TASKS.md`), and git repo.
- [x] **T2:** Bundle real Staunton SVG chess pieces (`public/pieces/`), copy Stockfish 19 WASM worker files (`public/stockfish/`), build design system tokens, crisp Chess.com SVG rating badges, EN/UK/RU i18n, and responsive desktop+mobile AppShell.
- [x] **T3:** Build & run `scripts/build-openings.mjs` to ingest Lichess CC0 ECO openings (`a.tsv`–`e.tsv`), validate 3,865 lines with `chess.js`, and emit `openings-index.json` + per-family `trees/*.json`.
- [x] **T4:** Build interactive SVG `ChessBoard` (pointer drag-and-drop, click-to-click, legal dots, promotion modal, tactical arrows, corner move-rating badge, flip) + `MiniBoard` + smooth `EvalBar`.
- [x] **T5:** Build Stockfish 19 WASM Web Worker engine client, Chess.com win-probability `moveClassifier`, localized 1-line `ruleCoach`, Dexie IndexedDB store, and clean `AiCoachModal` (including 1-click ChatGPT/Claude prompt export).
- [x] **T6:** Build visual Opening Library page (featured & full 108-family ECO catalog, Staunton mini-boards, instant search, side/first-move/favourites filters).
- [x] **T7:** Build Hybrid 2-Level Opening Explorer (Variation Cards → Move Tree drill-down + 1-click inline expand toggle + off-book temporary branches with live Stockfish ratings & Coach bubble).
- [x] **T8:** Build ChessReps-style SRS Trainer (Learn + SRS Active Recall Practice) and Custom Opening Puzzles page (10 verified curated opening challenges + user-saved positions from Explorer).
- [x] **T9:** Add Vitest unit tests and verify `tsc -b`, `vitest run`, and `vite build`.
