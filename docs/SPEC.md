# Rookery — Product Specification (v1.0)

## 1. Vision & Constraints
- **Product:** Free, bright, modern personal chess workbench for studying openings, drilling repertoires via spaced repetition, and reviewing games without paywalls.
- **Cost Ceiling:** Strictly **$0/month** at launch (100% static SPA + browser Web Worker Stockfish WASM + IndexedDB local persistence).
- **Design Principles:**
  - Vibrant, tactile consumer UI (Chess.com × Duolingo clarity): big expressive icons, chunky 3D-lip action buttons, classic green/cream board (`#739552` / `#ebecd0`), crisp Staunton SVG pieces, Chess.com-style circular move-classification badges (`!!`, `!`, `★`, `✓`, `Book`, `?!`, `?`, `??`).
  - **Anti-bloat rule:** No paragraphs of academic prose, no developer jargon/metrics (`Stockfish d18`, `localStorage`, raw FEN dumps) on primary surfaces. One short punchy sentence per Coach bubble.
  - **i18n:** Full EN / UK / RU language switcher from Day 1.
  - **Responsive:** Desktop-first architecture with mobile-ready responsive grid and bottom navigation bar.

## 2. Evidence Base (Chess Player Survey, n = 72)
- Active audience: 87.5% play daily or multiple times/week; 93.1% pay 0/mo.
- Top requested features: Move explanations (72.2%), Opening training/SRS (62.5%), Own-game analysis (45.8%), Synced board+tree (40.3%), Interactive tree (36.1%).
- Top churn triggers to eliminate: Errors in chess variations (59.7%), Clumsy UI (54.2%), Paywalls (50.0%), Missing training (43.1%), Small opening database (38.9%).

## 3. Core Modules by Phase

### Phase 1 — Openings, Hybrid Tree, Engine Coach & SRS Trainer
1. **Opening Library (`/`)**
   - Full verified ECO A00–E99 catalog built from Lichess CC0 `chess-openings` (~3,500+ named variations grouped into clean Opening Families).
   - Instant search (by opening name, variation name, ECO, or moves), side filter (White/Black), first-move filter (`1.e4`, `1.d4`, `1.c4`, `1.Nf3`, Other), Favourites filter persisted in IndexedDB.
   - Visual cards with real SVG mini-chessboard, family name, key opening moves, variation count, favourite star, and 1-click jump into Explorer or Trainer.

2. **Hybrid 2-Level Opening Explorer (`/explore/:familyId`)**
   - **Left Column:** Interactive SVG chessboard (drag-and-drop + click-to-click, legal-move dots, promotion picker, best-move green arrow, Chess.com corner move-rating badge), slim vertical Eval Bar, Back / Forward / Reset / Flip controls, and Coach Speech Bubble.
   - **Right Column — Hybrid Tree Switcher:**
     - **Cards → Moves (Drill-down mode):** Level 1 shows visual Variation Cards (mini-board + variation name + key trigger move + branch count). Clicking drills into Level 2 Move Tree with Chess.com move badges and sub-branches.
     - **Inline Tree (Expand-in-place mode):** Shows all variations on one scrollable canvas where clicking any variation header expands/collapses its move tree inline.
   - **Interactive Off-Book Exploration:** Playing any legal move not in the book creates a dashed temporary branch, triggers live Stockfish WASM evaluation, attaches the move rating badge (`?!`, `?`, `??`, `★`, `!!`) to the square, shows a 1-line rule-based Coach explanation + `[Show Best Move]` + `[Save to Puzzles]`.

3. **ChessReps-Style SRS Trainer & Custom Opening Puzzles (`/train` & `/puzzles`)**
   - **Learn Mode:** Guided step-by-step introduction of lines with visual target hints.
   - **SRS Practice Mode:** Spaced repetition queue stored in IndexedDB (`dexie`). Opponent auto-plays book replies; user plays repertoire moves from memory. Tracks streak, accuracy, due cards, and mastery percentage per opening.
   - **Custom Puzzles:** Curated opening-specific challenge positions + any mistake/interesting position saved by the user with 1 click from Explorer (`Save to Puzzles`).

4. **AI Coach Selector Modal (Header Sparkle Button)**
   - Clean 3-option chooser tucked away from the main screen:
     - **Built-in Free Coach** (active in Phase 1 — Stockfish WASM + tactical/opening heuristics).
     - **BYOK (Gemini / OpenAI / Claude / Ollama)** (settings UI ready; live LLM calls completed in Phase 3).
     - **Copy for ChatGPT / Claude & Local MCP** (1-click structured prompt copy works in Phase 1; MCP daemon in Phase 3).

### Phase 2 — Free Game Review, Batch Leak Finder & Mastery Stats
- Chess.com & Lichess username import + PGN upload.
- Browser Web Worker batch Stockfish analysis queue with IndexedDB checkpoints & Lichess Cloud Eval shortcut.
- Opening accuracy breakdown, recurring opening leak detector, play-style profile (Attacking / Solid / Tactical / Endgame), and automatic puzzle generation from user blunders.

### Phase 3 — BYO-AI Coach & Local MCP Companion
- Direct browser BYOK calls (Gemini, OpenAI, Anthropic, OpenRouter, Ollama).
- Optional local Node MCP server exposing IndexedDB/exported games & opening leaks to Claude Desktop / Antigravity / Codex.
