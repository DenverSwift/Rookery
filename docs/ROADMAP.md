# Rookery — Product Strategy, Business Model & Roadmap

> **Source of truth for product direction, monetization, feature prioritization, and phase gates.**
> Last updated: 2026-12-07

---

## 1. Current Baseline (Live Public Beta)

Deployed on GitHub Pages (`$0/mo` static installable PWA, client-side Stockfish 19 WASM Web Worker, IndexedDB via Dexie, full **EN / UK / RU** parity):
- **Openings Catalog (`/`)**: 96 clean merged ECO A00–E99 families (941 top-level variations, 3,865+ `chess.js`-verified lines), 1–5 lightning complexity tiers (`Easy` / `Medium` / `Hard` / `Master`), search, filters, favourites, and mastery bars.
- **Opening Courses (`/opening/:familyId` + `/train`)**: 4 active interactive course stages per variation & side (`Idea & Plan` coach storyboards, `Main Lines` ChessReps-style drill + SRS, `Traps & Tactics` coach-guided lessons, `Opponent Deviations`), plus locked `Bot Sparring` and `Real Games` previews.
- **Opening Tree (`/explore/:familyId` & `/explore/start`)**: unified `List` (live Move-1 openings filter + inline variation accordions) and `Graph` (clean LTR interactive canvas + fullscreen PiP), off-book Stockfish analysis & coach verdicts.
- **Tactical Puzzles (`/puzzles`)**: 2-level Hub catalog + focused Solver, 500 verified Lichess CC0 puzzles, adaptive Elo, Puzzle Rush, and saved `My Puzzles`.
- **Game Review (`/review`) + MV3 Browser Extension (`extension/`)**: Unlimited Stockfish 19 MultiPV=2 browser Game Review, CAPS2 Accuracy % & Est. Elo, interactive Eval Graph, Retry Mistake, What-If exploration, NAG-annotated PGN copy, 1-click Mistake-to-Puzzle export, local Top-3 Opening Leaks insights, and 1-click Chess.com/Lichess extension.

---

## 2. Core Positioning (Why Rookery Is Not "Just Another Clone")

Trying to compete head-to-head with Chess.com and Lichess on live multiplayer matchmaking is a dead end. Rookery's defensible moat comes from combining **three factors** rarely aligned in indie chess products:

1. **Near-$0/user unit economics:** Stockfish WASM runs locally on the user's device. Chess.com burns server CPU and therefore paywalls Game Review to **1 free review/day** ($60–120/yr). Rookery can offer **unlimited Chess.com-grade Game Review for $0**.
2. **Warm B2B distribution into chess schools (`CAC ≈ $0`):** direct contacts with real chess teachers/schools provide immediate cohorts of 50–300 active students where coaches assign Rookery links as homework.
3. **Unserved UA / CIS modern UX gap:** no modern, free, Duolingo-grade chess workbench exists in RU/UK/EN with warm coach personas and a lightweight teacher homework loop.

### The Closed Learning Loop (Overlay Strategy)
Instead of building multiplayer, Rookery plugs **on top of Chess.com & Lichess** and closes the loop that every competitor leaves broken:

```text
Game on Chess.com / Lichess
  -> 1-click browser extension ("Review in Rookery")
  -> Accurate free Game Review (1:1 Chess.com classification & Accuracy %)
  -> Player's real blunders auto-convert into personal Puzzles & highlight Opening Course leaks
  -> Targeted practice with Coach / homework tracked by School Teacher
```

---

## 3. Competitive Landscape (2025–2026)

| Competitor | Price & Model | Core Strength | Gap Rookery Targets |
| --- | --- | --- | --- |
| **Chess.com** | Diamond $60–120/yr, Platinum $40–80/yr | Gold-standard Game Review + Coach, ~90% casual traffic | Expensive for UA/CIS; Free tier severely limits Game Review & lessons |
| **Lichess** | 100% Free (donations) | Fast, open, Studies, Lichess Classes | Dry engineering UI intimidates 100–1200 Elo players & kids; no gamified loop |
| **WintrChess** | Free (open-source) | Free client-side Game Review | Standalone calculator with classification inaccuracies; zero retention or learning loop |
| **ChessReps / Lotus** | $35–50/yr | Opening SRS + mistake review | Paid, EN-first, no full Game Review |
| **Noctie.ai** | ~€96/yr, no permanent free tier | AI sparring + mistake flashcards | High paywall barrier (€14/mo) |
| **ChessKid / ChessLab** | ~$10/mo or $59–599/mo per school | School accounts & LMS | ChessKid feels too juvenile for 10+; western LMS pricing is prohibitive for local schools |

---

## 4. Business Model & 3-Stage Monetization Plan

### Rejected Models
- **Display Ads (AdSense/banners):** rejected. UA/CIS chess RPM is ~$0.5–1.5 ($5–15/mo at 10k visits) — negligible revenue that destroys school trust and product polish.
- **Day-1 Paywall:** rejected. Kills word-of-mouth before retention is proven.
- **Donations-Only as Growth Engine:** typical conversion is `<0.3%`; useful to cover domains/coffee early, not a scalable primary model.

### Chosen Strategy: 3-Stage $0-Risk B2B2C Hybrid
1. **Stage 1 (`0 -> 1,000` active users): 100% Free + Soft Support Link + BYOK AI**
   - Hosting/infra cost: **$0/mo** (GitHub Pages / Cloudflare Pages + Supabase Free Tier + local Stockfish WASM + user's own free Gemini/Groq/OpenRouter/Ollama key).
   - Optional unobtrusive "Support Rookery" link (Monobank Jar / Ko-fi / Boosty).
   - Single KPI: **organic retention & repeat visits**, not revenue.
2. **Stage 2 (Post-retention + Free School Pilot): B2B2C Hybrid**
   - **Core stays free forever:** Game Review, browser extension, openings, puzzles, BYOK AI — this drives organic acquisition.
   - **B2C Pro ($2.5–4/mo or $20–30/yr — 3–4× cheaper than Chess.com):** zero-setup built-in AI coach (no API key friction), deeper personalized study plans, cloud features — charges only for things with real API cost.
   - **B2B Chess Schools & Private Coaches ($15–49/mo per school/coach):** Teacher Dashboard — student groups, homework assignments from Rookery, completion tracking, aggregated student blunder reports from Chess.com/Lichess, custom lesson builder.
   - **Pilot Offer:** First 1–3 partner schools receive **3–6 months completely free** in exchange for co-designing the 100→2000 Elo curriculum and running real weekly homework sessions with students.
3. **Stage 3 (International Scale):** Expand identical B2B2C tooling to EN-speaking markets (2–3× ARPU; EN i18n is already built-in).

---

## 5. Feature Prioritization Filter (All 17 Ideas)

| Bucket | Features | Decision Rationale |
| --- | --- | --- |
| **Build Now (Phase 1–2)**<br>*Drives acquisition, retention & $0 infra* | 1. **Chess.com-grade Game Review (1:1 accuracy)** — MultiPV, win-chance curve, true sacrifices `!!`, only-moves `!`, accurate `Accuracy %`, book detection from our 108 families.<br>2. **Background Web Worker Analysis** — zero UI lag, queue + IndexedDB cache.<br>3. **Browser Extension for Chess.com & Lichess** — 1-click "Analyze in Rookery" button after every game.<br>4. **Auto Puzzle Generator from User Mistakes + Personalized Study Picks** — directly feeds `/puzzles` and `/opening/:id`.<br>5. **Profile & Auth** — Google + Lichess OAuth2, Chess.com username binding *(note: Chess.com has no public OAuth; sync via Public API + extension)*, cloud progress sync.<br>6. **Play vs Coach + Full AI Integration** — live sparring with Mikhail/Lera/Borg/Flencher + BYOK (Gemini Free, Groq, OpenRouter, Ollama) + built-in rule-coach.<br>7. **Light Duolingo Retention Layer + PWA** — daily streak, daily goal, celebratory micro-animations, notifications, installable PWA (`$0`). | Minimum complete closed-loop product that real players will share organically. |
| **Build After First 200+ Active Users (Phase 3)**<br>*Schools, curriculum & revenue* | 8. **Real Chess Coach Interviews + 100 → 2000 Elo Curriculum** — rules, basic mates, tactical motifs, endgames, positional plans alongside the 108 openings.<br>9. **Teacher / School Dashboard v1** — invite links, group homework assignment, student progress & recurring mistake matrix.<br>10. **Monetization Rollout** — Donate link → School B2B tier + B2C Pro tier. | Prove individual player retention first; co-build school workflow directly with real teachers rather than guessing. |
| **Parking Lot (Phase 4 — Do Not Start Early)**<br>*High cost or low acquisition leverage* | 11. **Native App Store Wrappers:** Capacitor (Android/iOS) & Tauri (Windows/macOS/Linux + native multi-threaded Stockfish). Wait until PWA proves demand (Apple Dev $99/yr, Google Play $25).<br>12. **OTB Chess Clock:** easy 1-day PWA utility, zero acquisition leverage.<br>13. **Voice Blindfold Mode:** great viral TikTok/Reels & Pro feature for 1600+, niche (<5% of beginners).<br>14. **Video → PGN Computer Vision Converter:** high-risk R&D trap (angles, hands, lighting = 6+ months dedicated CV work). Defer until funded.<br>15. **Live Multiplayer Matchmaking:** **explicit non-goal** (empty matchmaking pools kill user trust; overlay Chess.com/Lichess instead). | Strict scope protection against building for a year with zero live users. |

---

## 6. Four-Phase Execution Roadmap (with Go/No-Go Gates)

### Phase 1 (2–3 weeks) — "Viral Acquisition Magnet" (`$0`)
- [x] **P1.1 — Chess.com-Grade Game Review (`/review`):**
  - Upgraded `moveClassifier.ts`, `stockfishClient.ts`, and `gameReviewEngine.ts` with MultiPV=2, CAPS2 win-chance expectation model, true sacrifice detection (`!!`, including mating sacrifices), unique best-move detection (`!`), `excellent` & `miss` (`×`), calibrated `Accuracy %` & Est. Elo, deep ECO book matching across all 96 merged families, interactive Eval Graph, Retry Mistake, What-If exploration, and non-blocking Web Worker background analysis with IndexedDB + Lichess Cloud Eval caching.
  - One-click **"Send Mistakes to My Puzzles"** (side-scoped or both sides), NAG-annotated PGN export, and local **"Your Top 3 Opening Leaks"** report linking `/review` directly into `/puzzles?status=saved` and `/opening/:familyId` courses.
- [x] **P1.2 — Chess.com & Lichess Browser Extension (`extension/`):**
  - Lightweight MV3 extension injecting a tactile **"Review in Rookery"** button on Chess.com & Lichess games, passing the PGN directly into Rookery `/review?...#pgn=...` via URL hash (`$0/mo`), plus dark-theme popup and `npm run build:extension` store `.zip` packager.
  - Next distribution step: submit `dist-extension/rookery-extension.zip` to Firefox AMO (`$0`) + Microsoft Edge Add-ons (`$0`), then Chrome Web Store (`$5` one-time fee) after initial tester feedback.
- [ ] **GATE 1 (Mandatory User Validation Before Phase 2):**
  - Spot-check classification accuracy against **30–50 real Chess.com reviewed games** & launch to chess Telegram chats, friends, and Reddit/chess forums.
  - **Pass criterion:** at least **30–50 organic strangers** repeatedly use Rookery Game Review instead of WintrChess or paid Chess.com.

### Phase 2 (3–4 weeks) — "Retention, Accounts & AI Coach" (`$0` Free Tier)
- [ ] **P2.1 — Auth, Profile & Cloud Sync (Supabase Free Tier — 50k MAU / 500 MB DB):**
  - Sign in with Google / Lichess OAuth2, link Chess.com username, user Profile page, seamless IndexedDB ↔ cloud sync for progress, mastery, and saved puzzles.
- [ ] **P2.2 — Personalized Study Engine:**
  - Auto-generated **"Your Top 3 Leaks (Last 20 Games)"** dashboard card → 1-click personal puzzle pack + direct link into the leaking opening course.
- [ ] **P2.3 — Unlock "Trainer" → Play vs Coach + Full AI Integration:**
  - Live coaching games against Mikhail / Lera / Borg / Flencher with in-game commentary.
  - Connect AI across all free/flexible options: built-in rule-coach + BYOK (**Gemini Free API**, **Groq**, **OpenRouter**, **local Ollama**) + structured prompt copy.
- [ ] **P2.4 — Duolingo Retention Loop & PWA:**
  - Daily streak, daily goal, crisp completion micro-animations, optional reminders, full installable **PWA** (`manifest.webmanifest` + offline service worker) covering Android, iOS, Windows, macOS, and Linux at `$0`.
- [ ] **GATE 2 (Retention Validation):**
  - Measure 7-day return rate and gather real qualitative user feedback before building B2B/school layers.

### Phase 3 (4–6 weeks) — "Chess School Pilot & 100→2000 Curriculum" (`$0`)
- [ ] **P3.1 — Teacher Discovery Interviews (BEFORE coding dashboard):**
  - Demo live Rookery to 2–3 real chess teachers/coaches; identify the exact 2–3 workflows required for them to assign homework on Rookery every week.
- [ ] **P3.2 — Structured 100 → 2000 Elo Lesson Track:**
  - Co-authored with real coaches: rules, basic checkmates, core tactical motifs, endgame fundamentals, and middlegame plans complementing the 108 opening courses.
- [ ] **P3.3 — Teacher Dashboard v1 & Free School Pilot:**
  - Group invite link, homework assignment (lesson / opening / puzzle pack), student progress + common game-mistake matrix.
  - Run a **free pilot in 1–3 chess schools** (100–300 students).
- [ ] **GATE 3 (Monetization Decision):**
  - Once schools & students show weekly recurring usage, activate **B2B School subscriptions** for new schools + **B2C Pro ($2.5–4/mo)** for zero-setup built-in AI.

### Phase 4 (Post-Revenue & Proven Retention)
- [ ] Native wrappers: **Capacitor** (Android / iOS) & **Tauri** (Windows / macOS / Linux with native multi-threaded Stockfish) + built-in OTB Chess Clock.
- [ ] **Voice Blindfold Mode** (viral short-form content hook + Pro feature).
- [ ] Evaluate **Video → PGN** R&D only if clear paid demand emerges.
