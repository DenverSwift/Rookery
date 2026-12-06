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
4. **NO downscaled board SVGs (`wK.svg` / `bK.svg`) inside small UI tags/buttons (< 28px).** Always use the crisp pixel-aligned geometric [SideIcon.tsx](../src/components/chess/SideIcon.tsx).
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
