# Rookery — Phase 1 Task Breakdown

- [x] **T1:** Scaffold Vite + React + TypeScript + Tailwind v4 project, docs (`SPEC.md`, `PLAN.md`, `TASKS.md`), and git repo.
- [ ] **T2:** Bundle real Staunton SVG chess pieces (`public/pieces/`), copy Stockfish WASM worker files (`public/stockfish/`), build design system tokens, crisp Chess.com SVG rating badges, EN/UK/RU i18n, and responsive desktop+mobile AppShell.
- [ ] **T3:** Build & run `scripts/build-openings.mjs` to ingest Lichess CC0 ECO openings (`a.tsv`–`e.tsv`), validate every line with `chess.js`, and emit `openings-index.json` + `openings-trees.json`.
- [ ] **T4:** Build interactive SVG `ChessBoard` (drag-and-drop, click-to-click, legal dots, promotion modal, tactical arrows, corner move-rating badge, flip) + `MiniBoard` + smooth `EvalBar`.
- [ ] **T5:** Build Stockfish WASM Web Worker engine service, Chess.com win-probability `moveClassifier`, localized 1-line `ruleCoach`, Dexie IndexedDB store, and clean `AiCoachModal` (including 1-click ChatGPT/Claude prompt export).
- [ ] **T6:** Build visual Opening Library page (featured & full ECO catalog, mini-boards, instant search, side/first-move/favourites filters).
- [ ] **T7:** Build Hybrid 2-Level Opening Explorer (Variation Cards → Move Tree drill-down + 1-click inline expand toggle + off-book temporary branches with live Stockfish ratings & Coach bubble).
- [ ] **T8:** Build ChessReps-style SRS Trainer (Learn + SRS Active Recall Practice) and Custom Opening Puzzles page (opening challenges + user-saved positions from Explorer).
- [ ] **T9:** Add Vitest unit tests, run `tsc -b`, `vitest run`, `vite build`, and live runtime verification.
