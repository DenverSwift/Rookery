# Rookery Browser Extension (Chrome, Edge, Brave, Firefox)

One-click **free unlimited Stockfish 19 Game Review** directly from **Chess.com** and **Lichess** game pages into [Rookery](https://denverswift.github.io/Rookery/review).

## Features
- Injects a clean **Review in Rookery** / **Разобрать в Rookery** button on Chess.com (`/game/live/...`, `/game/daily/...`, `/analysis/...`) and Lichess game pages.
- Fetches official full PGNs (Chess.com Public API + Lichess `/game/export` endpoint) with instant DOM move-list fallback (including Chess.com figurine conversion).
- Encodes the PGN safely in the URL hash (`#pgn=<base64url>`) so zero backend servers are needed (`$0/mo`, privacy-first).
- Toolbar popup with 1-click active-tab review, manual PGN paste, and Production / Localhost switcher.
- Minimal MV3 permissions (`storage`, `activeTab`).

## Install Locally in 30 Seconds

### Chrome / Edge / Brave / Opera
1. Open `chrome://extensions` (or `edge://extensions`).
2. Enable **Developer mode** (top-right toggle).
3. Click **Load unpacked** and select this `extension/` folder.
4. Open any finished Chess.com or Lichess game and click **Review in Rookery**!

### Firefox (Desktop)
1. Open `about:debugging#/runtime/this-firefox`.
2. Click **Load Temporary Add-on...** and choose `extension/manifest.json`.

## Build Distributable Store `.zip`
From the repository root:

```bash
npm run build:extension
```

Outputs:
- `extension/icons/icon-{16,48,128}.png` (regenerated crisp PNG icons matching `public/favicon.svg`)
- `dist-extension/unpacked/` (clean verified extension bundle)
- `dist-extension/rookery-extension.zip` (ready for Firefox AMO, Edge Add-ons, and Chrome Web Store)
