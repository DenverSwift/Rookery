# Rookery Design System & Anti-AI-Slop Rules

> **Source of truth for every UI screen, component, and PR in Rookery.**
> Chat context is finite; this file lives in the repository and MUST be read before creating or modifying any UI component.

---

## 1. Visual Identity & Core Principle

Rookery follows a **Chess.com × Duolingo tactile dark-surface aesthetic**:
- **Solid opaque tonal elevation** (`#1b1f27` → `#242934` → `#2e3442` → `#384052`), NOT frosted glass or thin neon outlines.
- **Full-scale board-first proportions:** on desktop (`lg:`), the chessboard owns `min(calc(100vh - 56px), calc(100vw - 650px), 780px)`, paired with a tall single-viewport side panel (`min(calc(100vh - 36px), 800px)`), zero page-level scrollbars.
- **Tactile physicality:** primary and secondary interactive buttons use a solid 3D bottom lip (`btn-tactile` + `btn-green` / `btn-teal` / `btn-slate`) that physically depresses `translateY(2px)` on `:active`.
- **Color restraint for move accuracy:** reserve saturated green/teal/amber/orange/red accents strictly for **Move Rating Badges** (`!!`, `!`, `★`, `✓`, `📖`, `?!`, `?`, `??`) and the ONE primary CTA (`Тренировать`). Keep view tabs (`Граф/Карточки/Список`), active graph nodes (`border-white/85 bg-[#32394a]`), active path edges (`#cbd5e1`), active move-tape chips, PGN pills, and the coach avatar **neutral slate/white** so move accuracy stands out instantaneously.

---

## 2. STRICTLY BANNED Anti-Patterns (Zero Tolerance for AI-Slop)

Never introduce any of the following — they immediately break visual consistency and read as generic AI-generated UI:

1. **NO thin 1px borders (`border`, `border-white/10`, `border-[#color]/40`) around buttons, callouts, alerts, modals, popovers, or badges.**
   - *Wrong:* `rounded-xl border border-[#fa412d]/50 bg-[#fa412d]/15` (thin red outline around tinted glass box).
   - *Right:* solid opaque dark surface with zero border (`rounded-xl bg-[#362226] text-[#ffb3aa]`) + bold solid semantic pill (`bg-[#fa412d] text-white`).
2. **NO frosted-glass chrome (`backdrop-blur-*`) combined with translucent hairline strokes** on floating toolbars, legends, or overlays. Use solid dark surfaces (`#202530` / `#181c24`) with clean elevation shadows.
3. **NO native OS `<select>` elements anywhere in the app.** Always use [CustomSelect.tsx](../src/components/ui/CustomSelect.tsx).
4. **Use the exact in-game Maestro piece SVGs (`PieceGlyph` → `pieces/{w,b}{P,N,B,R,Q,K}.svg?v=maestro`) for ALL chess move & captured-piece icons** across the board, PGN strip, List tree, Graph tree, Coach speech bubbles, and MaterialBar — NEVER mismatched monochrome silhouettes or artificial rounded boxes around pieces. Reserve [SideIcon.tsx](../src/components/chess/SideIcon.tsx) strictly for compact White/Black player-side indicator badges.
5. **NO emoji as UI icons** (always use `lucide-react` or dedicated geometric SVG components like `MoveRatingBadge` / `SideIcon`).
6. **NO nested card soup** (card inside bordered card inside card) and no redundant explanatory paragraphs where a single scannable badge or 1-line clue works better.

---

## 3. Canonical Color Palette (from `src/index.css`)

### Elevation Surfaces (Opaque Only)
| Layer | Hex | Usage |
| --- | --- | --- |
| App canvas / recessed wells | `#1b1f27` | Page background, inner status card wells, input wells |
| Deepest recessed pills / graph canvas | `#161921` / `#181c24` | Mode switcher track, search input inside popover, graph legend |
| Sidebar & top/bottom nav | `#222630` | Left 192px navigation rail, mobile header/bottom bar |
| Primary panel / modal | `#242934` | Right-hand workbench panel, dialogs, search box |
| Popover / floating toolbar | `#202530` | `CustomSelect` listbox, graph zoom controls |
| Interactive cards & slate buttons | `#2e3442` | `btn-slate`, `card-tactile`, dropdown triggers, move chips |
| Interactive hover | `#353d4e` / `#384052` | Card / button hover state |

### Semantic Surfaces (Borderless Opaque Tints for Callouts)
| Meaning | Surface Hex | Text Hex | Solid Badge Hex |
| --- | --- | --- | --- |
| Danger / Refutation / Blunder | `#362226` | `#ffb3aa` | `#fa412d` |
| Hint / Warning / Tip | `#332d1e` | `#f7d875` | `#f7c631` |
| Positive / Best / Mastery | `#223225` | `#b0ec74` | `#81b64c` |
| Theory / Coach / Teal Accent | `#1d3330` | `#58ebd0` | `#26c2a3` |

### Core Brand & Chess Tokens
| Token | Hex | Deep Lip (3D Shadow) | Usage |
| --- | --- | --- | --- |
| Primary Green (`rk-green`) | `#81b64c` | `#5c8a31` | Primary CTA, active nav/tab, "My Move" graph accent |
| Teal (`rk-teal`) | `#26c2a3` | `#188c75` | Brilliant, Demo/Branch switch, Coach accent |
| Blue (`rk-blue`) | `#4aa3ff` | `#2573c4` | Puzzles accent, "Opponent Move" graph accent |
| Orange (`rk-orange`) | `#ffa459` | `#c46c22` | Streak flame, Mistake badge, Temp off-book branch |
| Red (`rk-red`) | `#fa412d` | `#b82516` | Blunder badge, Refutation move pill |
| Book Brown (`rk-book`) | `#c9965b` | — | Book theory badge |
| Board Light / Dark | `#ebecd0` / `#739552` | — | Classic Chess.com green board (`maestro` piece set) |

---

## 4. Borders — Exact Allowed Usage

Only **three** border usages are permitted across the entire app:
1. **Structural 1px section dividers (`border-b` / `border-t` / `border-r` `border-white/8`):** strictly single-edge dividers separating header/body/footer inside a panel or separating the sidebar. Never 4-sided box outlines.
2. **2px solid active/focus selection rings (`border-2`):** ONLY on interactive selectable cards, side toggles, inputs, and graph nodes transitioning from `border-transparent` → `border-[#81b64c]` / `border-[#4aa3ff]` / `border-[#26c2a3]`.
3. **2px dashed semantic markers (`border-2 border-dashed`):** ONLY for off-book temporary graph nodes (`border-[#ffa459]`) and `+N` folded branch chips (`border-[#5c6880]`).

Everything else (callouts, modals, popovers, floating toolbars, legends, icon badges, buttons) MUST have **zero border**, relying on tonal surface contrast and drop shadows.

---

## 5. Typography, Board & Motion Rules

- **Fonts:** `Nunito` (`font-black` / `font-extrabold` for UI labels & headings) + `JetBrains Mono` (`font-mono` for SAN moves, eval numbers like `+1.4`, ratings, and clocks).
- **Piece set:** volumetric `maestro` SVG set in `public/pieces/*.svg?v=maestro`.
- **Move animations:** smooth ~210ms GPU FLIP glide (`cubic-bezier(0.22, 1, 0.36, 1)`) for click moves & automated opponent replies; instant settle on pointer drag-and-drop; capture ghost fade (`180ms`).
- **Move rating badges:** Chess.com corner badges (`MoveRatingBadge.tsx`) pinned cleanly to the top-right corner of the destination square — never obscuring the piece silhouette.
- **Piece hint highlight (`hintSquare`):** clean solid blue square highlight (`#7cb9f8` on light / `#3c84d6` on dark) — no pulsing rings or circles around the piece.
- **Inline move references (`InlineMovePill` in `MoveChipCard.tsx`):** whenever coach text mentions a concrete move (entry setup, branch plan, refutation), render it as a compact inline pill (`[piece glyph] e2→e4` / `c5×d4` / `O-O`) embedded directly in the sentence — NOT a bulky full-width card. Hovering previews the arrow on the board; clicking pins/unpins it.
- **Localization:** 100% EN / UK / RU parity for every UI string, opening family, variation, surname, and puzzle theme (`src/i18n/translations.ts`, `src/i18n/openingNames.ts`).

---

## 6. Visual Hierarchy, Attention Budget & Spatial Composition Rules (MANDATORY)

Every page MUST have an unmistakable **reading order (1 → 2 → 3)** in under 1 second. Never produce "flat dashboard soup" where every block has equal size, equal card weight, and competing buttons.

1. **The 60 / 30 / 10 Attention Budget:**
   - **Level 1 — Focal Point (~60% of visual weight):** Exactly **ONE** dominant primary object per screen (either the interactive Chessboard + Coach prompt, or ONE elevated Next-Step Hero Card with **the ONLY primary green CTA button** on the viewport).
   - **Level 2 — Structured Content (~30%):** Clean, scannable lists/rows (variation tracks, 4-pillar mastery rows, game rows) using subtle row separators (`divide-y divide-white/6`) and typographic contrast — NOT grids of heavy identical cards.
   - **Level 3 — Quiet Chrome (~10%):** Breadcrumbs, metadata (`1. e4 c5 · B20–B99 · 24 вариации`), favourite star, and secondary shortcuts sit directly on the `#1b1f27` canvas as quiet text/ghost controls — NEVER wrapped in pill boxes or heavy 3D buttons.

2. **STRICTLY BANNED Layout Mistakes:**
   - **NO duplicate CTAs on one viewport.** If the primary hero CTA is "Start 60s Briefing", do NOT also render a second "60s Briefing" toolbar button AND a third "Take Briefing →" button inside a stat card. One intent = one clear action.
   - **NO equal-weight 2×2 stat card grids with redundant icons, subtitles, progress bars, and buttons inside every card.** Render multi-factor breakdowns as **compact single-line clickable rows** (icon + title + thin progress bar + score + chevron) so the primary content stays above the fold.
   - **NO card-wrapping the page title/header.** Page titles, breadcrumbs, and metadata breathe directly on the `#1b1f27` canvas with strong typographic scale (`text-3xl`/`text-4xl font-black` title vs `text-sm text-[#98a4b8]` meta) instead of sitting inside yet another gray box with 4 rounded badge pills.
   - **NO full-width rows of 4–5 identical 3D-lip (`btn-tactile`) buttons.** Reserve `btn-tactile` strictly for the primary CTA and core board/drill controls; secondary navigation shortcuts use quiet ghost buttons (`text-[#aeb9cc] hover:bg-[#242934] hover:text-white`).

3. **Asymmetric 2-Column Composition for Course/Hub Pages:**
   - On desktop (`lg:`), split hub/detail pages asymmetrically: **Main Flow (`~65%`, `minmax(0, 1fr)`)** for Next Step Hero → Compact Progress Rows → Core List, paired with a **Sticky Visual Rail (`~340px`)** holding the large Chessboard anchor + big typographic Mastery score.
   - Primary actionable content (variations / lessons / games) MUST be visible above the fold on `1440×900`, never buried beneath walls of stat cards.

---

## 7. User-Confirmed Non-Negotiable UI Rules (NEVER REGRESS)

Every item below was explicitly corrected and confirmed by the product owner. Violating ANY of these is a ship-blocker:

1. **Interior UI is ALWAYS Rookery Green (`#81b64c`) — ZERO glow, ZERO difficulty recoloring inside openings/trees:**
   - Difficulty colors (`easy` green, `medium` amber, `hard` red, `master` purple) appear **ONLY** on the lightning bolts + difficulty text label inside catalog/list cards (`LibraryPage.tsx`, `ExplorerOpeningsList.tsx`).
   - Inside an opening (`OpeningHubPage`, `BriefingSession`, `TrainerPage`, `ExplorerPage`, `ExplorerVariationAccordion`, `MoveTreeRenderer`, `OpeningGraphTree`, `ReviewPage`), ALL primary actions, active nodes, active paths, progress bars, and accents stay **Rookery Green (`#81b64c`)** with **zero glow** and **zero 1px colored outlines**.
2. **Coach utterances are ALWAYS crisp WHITE speech bubbles with a left pointer tail:**
   - Every Coach message across the entire app (Explorer off-book feedback, Briefing, Trainer, Puzzles, Game Review) MUST use `CoachAvatar` + `rounded-2xl bg-white px-4 py-3 text-[#1b1f27] shadow-[0_4px_0_rgba(0,0,0,0.28)]` with the rotated white tail square and `<RichChessText theme="light" />`.
   - **NEVER** render a Coach message as a dark bordered text box.
3. **Chess moves ALWAYS render the exact in-game Maestro chess piece assets (`PieceGlyph` → `pieces/{w,b}{P,N,B,R,Q,K}.svg?v=maestro`) — NEVER third-party monochrome silhouettes, NEVER artificial rounded boxes around pieces, NEVER dots (`●/○`), NEVER bare SAN letters without figures, NEVER truncated moves, NEVER cryptic standalone `+N` badges:**
   - Applies to **List tree** (`MoveTreeRenderer.tsx`), **Graph tree** (`OpeningGraphTree.tsx`), **PGN strip** (`ExplorerPage.tsx`), **Coach move headlines & inline prose badges** (`RichChessText.tsx`, `InlineMovePill`), and **captured material strips** (`MaterialBar.tsx`).
   - Graph nodes MUST be wide enough (`LTR_NODE_W >= 132`, `TD_NODE_W >= 148`) so moves like `2...exf4` or `3...a6 ?` NEVER truncate to `2...e...` or `3...... ?`.
   - Collapsed branches use clear localized text (`Ещё N` / `Ще N` / `N more` in Graph, `Показать все ветки` / chevron toggle in List) — NEVER unexplained `+4 >`, `+14`, or `+1`.
4. **Zero redundant Explorer chrome:**
   - No empty move-0 PGN placeholder bar.
   - No top eval pill (`+0.3`) beside the opening switcher (the vertical `EvalBar` already owns evaluation).
   - No `Переход → ...` pill or next-move chip row (`2. Nf3`, `2. f4`, …) above the openings list.
   - No redundant variation/ECO pill (`Принятый · C33–C39`) under the PGN strip.
   - No premature `Курс ↗` button on ambiguous Move-1 positions (show only when an opening is selected or uniquely matched).
5. **`Анализ` (`/review`) Hub & Game Review Standards:**
   - Zero mock sample games; default state before connecting an account is an honest full-height empty state over calm Variant-3 mini-board silhouettes.
   - Action CTA on unreviewed games reads **`Анализировать`** (`Аналізувати` / `Analyze`), never noun `Анализ`.
   - Hub follows Chess.com's game history (mini-board, time control icon + duration, stacked White/Black players + ratings, opening + move count + termination, `1/0` + W/L/D badge, accuracy or `Анализировать`, date, favorite star, Grid/List switcher, filters & sort) without Chess.com's clutter.
   - Hub top block uses strictly uniform heights (**Row 1: `h-10` / 40px** for account pill with **real player avatar / monogram — NEVER a green status dot**, search, `+ PGN`; **Row 2: single line `h-9` / 36px** — clean `Все / ★ / Разобранные` tabs without noisy counters, real chess speed icons including a custom **45° Bullet** SVG + **Daily Sun**, uniform `Итог ▾`, `Цвет ▾`, `Новые ▾` popover dropdowns, and `≡ / ⊞` switcher defaulting to **List** view). **NO `+ − =` filter toggles, NO blurry mini king toggles, NO `Flame` for Bullet, NO `d12/d16` toggle, NO "Чаще всего проседает" banners, and NEVER add decorative vertical colored left stripes (`w-1 left-0` / `border-l-*`) on cards or rows.** Outcome is communicated cleanly via vivid solid `+`/`−`/`=` badges and outcome-colored accuracy percentages (green on wins, coral red `#ff7a70` on losses, neutral slate on draws).
   - Active Game Review (`ReviewPage.tsx`) follows Chess.com's clean 2-step flow (**Summary** → `Начать разбор` → **Walkthrough** with `→ Следующий`, 2-column Maestro notation, bottom `EvalGraph`, 5-button playback) — **NO course links (`Курс ↗`), NO phase breakdown cards, NO puzzle-export bloat, NO rating-estimate clutter**.
6. **Strict Load-More / Show-All / Pagination Visibility Contract (Applies to ALL Lists & Catalogs):**
   - **NEVER** render `"Загрузить ещё партии"`, `"Показать все"`, or pagination below an empty state (`filteredItems.length === 0`) — an empty filtered state shows ONLY the empty message + `"Сбросить фильтры"`.
   - **NEVER** render remote `"Load more"` / `"Показать все"` while client-side filters or search are active (`hasActiveFilters`), or inside local-only scopes (`favorites`, `analyzed`, `saved`).
   - **ONLY** render `"Load more"` when ALL of these hold simultaneously: `visibleItems.length > 0`, unfiltered default feed (`scope === 'all'` / `!hasActiveFilters`), AND the source genuinely has more unloaded items (`hasMoreRemote && fetchLimit < maxLimit`).
   - Always initialize `fetchLimit` and `hasMoreRemote` from cached items on mount (and reset on account disconnect) so reloading the page never leaves a stale no-op `"Load more"` button.
