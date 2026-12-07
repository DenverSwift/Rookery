# AGENTS.md — Rookery Repository Guide

Read this file at the start of any coding session in `D:\Projects\rookery`.

## 1. Product & Architecture Constraints
- **Product:** **Rookery** — Chess openings library (108 families / 1,026 variations / 3,865 ECO lines), top-down visual opening graph tree, ChessReps × Chess.com opening trainer (Learn / SRS Review / Live Sparring), 500 verified Lichess CC0 puzzles with adaptive Elo + Puzzle Rush, and upcoming client-side game analysis.
- **Budget:** Strictly **$0/mo static client-side architecture** (React 19 + Vite 8 + TypeScript + Tailwind CSS v4 + IndexedDB via Dexie + Stockfish 19 WASM Web Worker). No paid backend servers.
- **Localization:** 100% **EN / UK / RU** parity across all UI labels, opening names, variations, grandmaster surnames (`src/i18n/openingNames.ts`), and puzzle themes (`src/i18n/translations.ts`).

## 2. Mandatory Documentation
- **Product Strategy & Roadmap:** Read [docs/ROADMAP.md](docs/ROADMAP.md) and [docs/TASKS.md](docs/TASKS.md) for active phases, business model constraints, and Go/No-Go gates.
- **Design System & Banned Anti-Patterns:** ALWAYS read [docs/DESIGN_SYSTEM.md](docs/DESIGN_SYSTEM.md) before touching any component or page.
  - Hard rule: **NEVER** use thin 1px translucent borders (`border border-[#color]/40`, `border-white/10`) on callouts, buttons, popovers, or modals, and **NEVER** add decorative vertical colored left accent stripes (`w-1 left-0` / `border-l-4`) on cards or rows (classic AI slop). Use solid opaque tonal surfaces (`#1b1f27`, `#242934`, `#2e3442`, `#362226`, `#332d1e`) and `btn-tactile` 3D buttons.
  - Hard rule: **ALWAYS Rookery Green (`#81b64c`)** inside openings, trees, graphs, trainers, and reviews — zero glow, zero interior difficulty-color theming (difficulty colors live ONLY on lightning bolts + difficulty text label in catalog/list cards).
  - Hard rule: **Coach utterances are ALWAYS crisp WHITE speech bubbles with tail** (`bg-white text-[#1b1f27]`), never dark text boxes.
  - Hard rule: **Moves ALWAYS show the exact in-game Maestro chess piece SVGs (`PieceGlyph`)** across List tree, Graph tree, PGN strip, MaterialBar, and Coach headlines/prose — NEVER foreign monochrome silhouettes, NEVER artificial boxes around pieces, NEVER dots (`●/○`), NEVER truncated moves (`2...e...`), NEVER unexplained standalone `+N` badges.
  - Hard rule: **NEVER** ship redundant Explorer chrome (no `+0.3` top eval pill, no `Переход →` pill, no next-move chip row, no `Принятый · C33–C39` badge under PGN strip, no empty move-0 PGN strip) and **NEVER** ship mock sample games in `/review` (`Анализ`).
  - Hard rule: **NEVER** ship flat equal-weight dashboard soup (2×2 identical stat cards with redundant buttons, 5-button 3D toolbars, duplicate CTAs on one viewport, or card-wrapped page headers). Enforce the **60 / 30 / 10 Attention Budget** (`docs/DESIGN_SYSTEM.md` §6): ONE focal primary action, compact scannable rows for progress/lists, quiet canvas-level header & secondary links.
  - Hard rule: **NEVER** use native `<select>` (use `CustomSelect.tsx`) or tiny downscaled board SVGs inside buttons (use `SideIcon.tsx`).
  - Hard rule (**Load More / Show All / Pagination Visibility Contract**): NEVER render `"Загрузить ещё"`, `"Показать все"`, or pagination controls under an empty state (`filtered.length === 0`), under active filters or search (`hasActiveFilters`), inside local-only tabs/scopes (`favorites`, `analyzed`, `saved`), or when the source/remote has no remaining items (`!hasMoreRemote` / `filtered.length >= total`). Always sync `fetchLimit` and `hasMoreRemote` with persisted/cached state so reload never creates a no-op button.
- **Blind UX Verification:** See [docs/UX_CRITIC.md](docs/UX_CRITIC.md) for running cold-start usability critiques via isolated `delegate_task`.

## 3. Technical Invariants
- **Stockfish UCI barrier (`src/engine/stockfishClient.ts`):** Always enforce `stop -> isready -> readyok` before sending a new `position` / `go` command so stale `bestmove` responses never corrupt live move classification.
- **ChessBoard animations (`src/components/chess/ChessBoard.tsx`):** Whenever a player makes a valid move in any mode (Explorer / Learn / Practice / Sparring / Puzzles), update the displayed FEN immediately so the piece moves right away, *before* scheduling any delayed opponent reply.
- **Trainer side preservation (`src/pages/TrainerPage.tsx`):** Switching variations inside an opening must NEVER reset the user's chosen color (`playSide`).
- **Windows commands:** Use `npm.cmd` (not `npm`) in PowerShell.

## 4. Verification Gate (Before Every Commit)
```powershell
npm.cmd run test   # Vitest unit + dataset + 500-puzzle legality suite
npm.cmd run build  # tsc -b && vite build (zero TypeScript errors)
```
