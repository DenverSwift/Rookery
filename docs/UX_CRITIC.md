# Blind Cold-Start UX Critic Protocol

> Reusable methodology for validating Rookery UX with a zero-knowledge, first-time chess player persona before shipping major features or releases.

---

## Why This Exists

After building a feature, the author agent has severe **curse of knowledge**: it knows where every button lives, what every badge means, and which click order works. A **Blind Cold-Start UX Critic** starts in an isolated child session with:
- **Zero parent conversation history**
- **Zero access to source files or DOM/React internals**
- **Multimodal vision** over the live rendered browser (`preview_snapshot` with `includeImage: true`)
- **Strict anti-sycophancy instructions** (flag every moment of confusion, hesitation, or visual flaw bluntly)

---

## Technical Architecture (Verified in T3 Code)

- **Mechanism:** Launch via T3 Code's native `mcp_t3-code_delegate_task` (`role: "review"`, `mode: "async"`, omit `runtimeMode` so it inherits `t3-code` preview MCP permissions).
  - *Note:* Built-in Antigravity `invoke_subagent` with `EnableMCPTools: true` does NOT inherit MCP permission approvals for `t3-code/preview_*` and times out after 60s. Always use `mcp_t3-code_delegate_task`.
- **Tab hygiene:** Critic opens its own background tab (`preview_open({ url, reuseExistingTab: false, open: false })`), operates strictly on its returned `tabId`, and closes it via `t3_preview_close({ tabId })` before returning its report.
- **True Blindness Guardrails:**
  1. Never call `read_file`, grep, or shell commands.
  2. Never call `preview_evaluate`.
  3. Perceive ONLY via `preview_snapshot({ tabId, includeImage: true })` and act ONLY via `preview_act` (`locator='aria-ref=...'` for controls, visual `(x, y)` clicks on chessboard squares) + `preview_resize`.

---

## Standard Personas

Pick 1–2 personas matching the feature under test:

1. **Club Improver (~1100–1300 Elo, Chess.com habit):** Wants to learn how to play *against* a tricky opening (e.g., French or Sicilian), test a branch in Trainer, make a wrong move to see if coaching makes sense, and solve 1–2 puzzles.
2. **Absolute Beginner (~700–900 Elo):** Doesn't know ECO codes or grandmaster variation names; needs obvious first steps, clear non-jargon hints, and zero dead ends.
3. **Mobile Commuter (`iphone-14-pro-max` preset):** Opens the app on a phone for 3 minutes to drill a line or run Puzzle Rush; tests viewport fit, board reachability, and overflow.

---

## Report Structure

Every critic run outputs:
1. **5-Second First Impression**
2. **Step-by-Step Diary** (`clicked -> expected -> actually saw`)
3. **Severity-Ranked Defects:**
   - `P0` Blocker / broken interaction / dead end (including stray "Load more" / "Show all" / pagination buttons rendered under empty states, active filters, or local-only tabs)
   - `P1` Confusion / blind guessing / UX friction
   - `P2` Visual polish / copywriting / design-system drift / mobile layout
4. **What Worked Well** (max 3 factual points)
5. **Honest Newcomer Score (1–10)** + retention verdict
