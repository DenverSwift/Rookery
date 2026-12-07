# Rookery — Release Plan & Task Tracker

> Full business analysis, monetization strategy, 17-feature filter, and Go/No-Go gates live in [docs/ROADMAP.md](ROADMAP.md).

## Foundation — Public Beta Workbench (DONE)
- [x] **F1:** Verified ECO A00–E99 catalog (96 clean merged families after unifying 12 split Accepted/Declined/`with-*` families, 941 top-level variations, 3,865+ `chess.js`-verified lines), 1–5 lightning complexity tiers (`Easy` / `Medium` / `Hard` / `Master`), search, filters, favourites.
- [x] **F2:** Interactive SVG `ChessBoard`, Maestro piece set, `MiniBoard`, `EvalBar`, Chess.com move badges (`!!`..`??`, including `excellent` & `miss`), 100% EN / UK / RU i18n.
- [x] **F3:** Stockfish 19 WASM Web Worker, `moveClassifier`, localized `ruleCoach`, Dexie IndexedDB, and `AiCoachModal` prompt export.
- [x] **F4:** Unified Opening Explorer (`/explore/:familyId` & `/explore/start`) — `List` (live Move-1 openings filter + inline variation accordions) and `Graph` (clean LTR canvas + fullscreen PiP), off-book Stockfish analysis.
- [x] **F5:** Opening Course Hub (`/opening/:familyId`) with 4 active interactive stages (`Idea & Plan`, `Main Lines`, `Traps & Tactics`, `Opponent Deviations`), variation tracks, 4-pillar mastery, and 500 verified Lichess CC0 puzzles with 2-level Hub + Solver + Puzzle Rush.

## Phase 1 — Viral Acquisition Magnet (`$0`, IMPLEMENTED — AWAITING GATE 1)
- [x] **P1.1:** Upgraded `/review` (`ReviewPage.tsx`, `ReviewImportHub.tsx`, `EvalGraph.tsx`, `gameReviewEngine.ts`) and `moveClassifier.ts` to Chess.com-grade Game Review: MultiPV=2 background Stockfish 19 WASM + Lichess Cloud Eval fast-path + IndexedDB caching, CAPS2 Accuracy % & Est. Elo, true sacrifice `!!` (including mating sacrifices like Morphy's `16. Qb8+!!`), unique-move `!`, `excellent`, `miss` (`×`), mate-aware rules, dead-won dampening, deep ECO book detection, interactive Eval Graph, Retry Mistake, What-If exploration, NAG-annotated PGN copy, and URL `#pgn=` / `?pgn=` auto-import. *(Note: live benchmark against 30–50 user Chess.com games remains part of Gate 1 QA.)*
- [x] **P1.2:** 1-click **"Send Mistakes to My Puzzles"** (side-scoped or both sides) connecting `/review` → `/puzzles?status=saved`, direct `/opening/:familyId` course links, plus automatic **"Top 3 Opening Leaks"** dashboard card (`reviewInsights.ts`) computed from local review history.
- [x] **P1.3:** MV3 Browser Extension (`extension/` + `npm run build:extension`) for Chess.com & Lichess ("Review in Rookery" button + dark popup + official PGN API & figurine-aware DOM fallback + cross-platform store `.zip` build; ready for Firefox AMO / Edge Add-ons / Chrome Web Store submission).
- [ ] **Gate 1:** Release to real players (TG chess chats / Reddit / friends); validate 30–50 organic recurring Game Review users + spot-check accuracy vs Chess.com before Phase 2.

## Phase 2 — Retention, Accounts & AI Coach (`$0` Free Tier)
- [ ] **P2.1:** Supabase Free Tier auth (Google / Lichess OAuth2), Chess.com username link, Profile page, cloud sync.
- [x] **P2.2 (Local Foundation):** Personalized "Top 3 Opening Leaks" dashboard & 1-click mistake puzzle export from local review history (`reviewInsights.ts` + `ReviewImportHub.tsx`); cloud cross-device sync deferred to P2.1.
- [ ] **P2.3:** Unlock standalone Trainer → Live Play vs Coach + BYOK AI (Gemini Free / Groq / OpenRouter / Ollama).
- [ ] **P2.4:** Light Duolingo retention loop (daily streak, daily goal, micro-animations, notifications) + installable PWA (`manifest.webmanifest`, `sw.js`, PNG icons — **PWA foundation shipped**; streak/goal UI next).
- [ ] **Gate 2:** Validate 7-day retention and collect user feedback.

## Phase 3 — Chess School Pilot & 100→2000 Curriculum (`$0`)
- [ ] **P3.1:** Interview 2–3 real chess teachers before building school tools.
- [ ] **P3.2:** Co-author structured 100 → 2000 Elo lesson track (rules, mates, tactics, endgames, strategy).
- [ ] **P3.3:** Teacher Dashboard v1 (invite links, homework assignments, student error matrix) + free 3–6 mo pilot in 1–3 chess schools.
- [ ] **Gate 3:** Enable B2B School subscriptions + B2C Pro ($2.5–4/mo for built-in zero-setup AI).

## Phase 4 — Post-Revenue Expansion (Parked)
- [ ] Capacitor (iOS / Android) & Tauri (Windows / macOS / Linux + native Stockfish) + OTB Chess Clock.
- [ ] Voice Blindfold Mode.
- [ ] Video → PGN research (only if funded demand is validated).
