import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { describe, expect, it } from 'vitest';
import { decodePgnFromUrl, encodePgnForUrl } from '../engine/gameReviewEngine';
import { parsePgnGames } from '../engine/gameImporter';

const ROOT = path.resolve(__dirname, '../..');
const EXT_DIR = path.join(ROOT, 'extension');

interface RookeryExtApi {
  DEFAULT_ROOKERY_URL: string;
  LOCAL_ROOKERY_URL: string;
  normalizeBaseUrl: (raw?: string) => string;
  encodePgnBase64Url: (pgn: string) => string;
  buildRookeryReviewUrl: (opts: {
    baseUrl?: string;
    pgn: string;
    source?: string;
    username?: string;
    side?: string;
  }) => string;
  extractChessComGameInfo: (url: string) => { gameType: string; gameId: string } | null;
  extractLichessGameInfo: (url: string) => { gameId: string; side: string | null } | null;
  sanitizeSanToken: (raw: string) => string;
  buildPgnFromMoveTokens: (moves: string[], headers?: Record<string, string>) => string;
  getLocaleStrings: (navLang?: string) => { lang: string; btnLabel: string };
}

function loadSharedScript(): RookeryExtApi {
  const code = fs.readFileSync(path.join(EXT_DIR, 'shared.js'), 'utf8');
  const sandbox: Record<string, unknown> = {
    URL,
    URLSearchParams,
    TextEncoder,
    btoa,
    navigator: { language: 'ru-RU' },
    setTimeout,
    module: { exports: {} },
  };
  sandbox.globalThis = sandbox;
  sandbox.window = sandbox;
  vm.runInNewContext(code, sandbox, { filename: 'extension/shared.js' });
  return sandbox.RookeryExt as RookeryExtApi;
}

describe('Rookery MV3 Browser Extension (Chess.com & Lichess)', () => {
  it('has a valid MV3 manifest, classic-script JS syntax, and valid PNG icons on disk', () => {
    const manifestRaw = fs.readFileSync(path.join(EXT_DIR, 'manifest.json'), 'utf8');
    const manifest = JSON.parse(manifestRaw) as {
      manifest_version: number;
      icons: Record<string, string>;
      action: { default_popup: string };
      content_scripts: Array<{ js: string[]; css: string[] }>;
      browser_specific_settings?: { gecko?: { id?: string } };
    };

    expect(manifest.manifest_version).toBe(3);
    expect(manifest.browser_specific_settings?.gecko?.id).toBeTruthy();

    // Check every referenced PNG icon exists and starts with PNG signature
    const pngSig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
    for (const rel of Object.values(manifest.icons)) {
      const abs = path.join(EXT_DIR, rel);
      expect(fs.existsSync(abs)).toBe(true);
      const header = fs.readFileSync(abs).subarray(0, 8);
      expect(header.equals(pngSig)).toBe(true);
    }

    // Check popup & content scripts exist and parse cleanly as classic MV3 scripts (no ES export syntax)
    expect(fs.existsSync(path.join(EXT_DIR, manifest.action.default_popup))).toBe(true);
    const jsFiles = new Set<string>(['shared.js', 'popup.js']);
    for (const cs of manifest.content_scripts) {
      for (const f of cs.js) jsFiles.add(f);
      for (const f of cs.css) expect(fs.existsSync(path.join(EXT_DIR, f))).toBe(true);
    }

    for (const jsRel of jsFiles) {
      const source = fs.readFileSync(path.join(EXT_DIR, jsRel), 'utf8');
      expect(() => new vm.Script(source, { filename: jsRel })).not.toThrow();
    }
  });

  it('parses Chess.com and Lichess game URLs accurately while ignoring non-game routes', () => {
    const ext = loadSharedScript();

    // Chess.com valid URLs
    expect(ext.extractChessComGameInfo('https://www.chess.com/game/live/12345678901')).toEqual({
      gameType: 'live',
      gameId: '12345678901',
    });
    expect(ext.extractChessComGameInfo('https://www.chess.com/game/daily/99887766')).toEqual({
      gameType: 'daily',
      gameId: '99887766',
    });
    expect(
      ext.extractChessComGameInfo('https://www.chess.com/analysis/game/live/12345678901/review'),
    ).toEqual({
      gameType: 'live',
      gameId: '12345678901',
    });
    expect(ext.extractChessComGameInfo('https://www.chess.com/puzzles/rated')).toBeNull();
    expect(ext.extractChessComGameInfo('https://lichess.org/AbCdEf12')).toBeNull();

    // Lichess valid & reserved URLs
    expect(ext.extractLichessGameInfo('https://lichess.org/AbCdEf12')).toEqual({
      gameId: 'AbCdEf12',
      side: null,
    });
    expect(ext.extractLichessGameInfo('https://lichess.org/AbCdEf12xxxx/black#44')).toEqual({
      gameId: 'AbCdEf12',
      side: 'black',
    });
    expect(ext.extractLichessGameInfo('https://lichess.org/training')).toBeNull();
    expect(ext.extractLichessGameInfo('https://lichess.org/tv')).toBeNull();
    expect(ext.extractLichessGameInfo('https://lichess.org/study/12345678')).toBeNull();
    expect(ext.extractLichessGameInfo('https://lichess.org/analysis')).toBeNull();
  });

  it('converts figurine SAN tokens from Chess.com DOM into valid PGN', () => {
    const ext = loadSharedScript();
    const pgn = ext.buildPgnFromMoveTokens(
      ['1. e4', 'e5', '2. ♘f3', '♞c6', '3. ♗c4!', '♝c5', '4. O-O', '♘f6', '1-0'],
      {
        Event: 'Chess.com Blitz',
        Site: 'Chess.com',
        White: 'Alice',
        Black: 'Bob',
        WhiteElo: '1450',
        BlackElo: '1420',
        Result: '1-0',
      },
    );

    expect(pgn).toContain('[White "Alice"]');
    expect(pgn).toContain('[WhiteElo "1450"]');
    expect(pgn).toContain('1. e4 e5 2. Nf3 Nc6 3. Bc4 Bc5 4. O-O Nf6 1-0');

    const parsed = parsePgnGames({ rawPgn: pgn, source: 'chesscom', usernameHint: 'Alice' });
    expect(parsed).toHaveLength(1);
    expect(parsed[0].uciMoves).toEqual([
      'e2e4',
      'e7e5',
      'g1f3',
      'b8c6',
      'f1c4',
      'f8c5',
      'e1g1',
      'g8f6',
    ]);
    expect(parsed[0].whiteElo).toBe(1450);
    expect(parsed[0].playerSide).toBe('white');
  });

  it('maintains bit-for-bit UTF-8 URL payload compatibility between extension and Rookery /review', () => {
    const ext = loadSharedScript();
    const unicodePgn = `[Event "Дружеская партия"]
[Site "Chess.com"]
[White "Михаил"]
[Black "Олександр"]
[Result "1-0"]

1. e4 e5 2. Nf3 d6 3. d4 Bg4 4. dxe5 Bxf3 5. Qxf3 dxe5 6. Bc4 Nf6 7. Qb3 Qe7 8. Nc3 c6 1-0`;

    // Extension encoder must match app encoder identically
    expect(ext.encodePgnBase64Url(unicodePgn)).toBe(encodePgnForUrl(unicodePgn));

    const reviewUrl = ext.buildRookeryReviewUrl({
      baseUrl: 'https://denverswift.github.io/Rookery/',
      pgn: unicodePgn,
      source: 'chesscom',
      username: 'Михаил',
      side: 'white',
    });

    const parsedUrl = new URL(reviewUrl);
    expect(parsedUrl.pathname).toBe('/Rookery/review');
    expect(parsedUrl.searchParams.get('source')).toBe('chesscom');
    expect(parsedUrl.searchParams.get('user')).toBe('Михаил');
    expect(parsedUrl.searchParams.get('side')).toBe('white');
    expect(parsedUrl.hash.startsWith('#pgn=')).toBe(true);

    const decoded = decodePgnFromUrl(parsedUrl.hash.slice(5));
    expect(decoded).toBe(unicodePgn);

    const games = parsePgnGames({
      rawPgn: decoded!,
      source: 'chesscom',
      usernameHint: parsedUrl.searchParams.get('user') ?? undefined,
    });
    expect(games).toHaveLength(1);
    expect(games[0].whiteName).toBe('Михаил');
    expect(games[0].blackName).toBe('Олександр');
    expect(games[0].uciMoves).toHaveLength(16);

    // Locale helper covers RU / UK / EN
    expect(ext.getLocaleStrings('ru-RU').lang).toBe('ru');
    expect(ext.getLocaleStrings('uk-UA').lang).toBe('uk');
    expect(ext.getLocaleStrings('en-US').lang).toBe('en');
  });

  it('ships valid installable PWA manifest, PNG icons, and parseable Service Worker', () => {
    const pubDir = path.join(ROOT, 'public');
    const manifest = JSON.parse(
      fs.readFileSync(path.join(pubDir, 'manifest.webmanifest'), 'utf8'),
    ) as {
      name: string;
      display: string;
      icons: Array<{ src: string; sizes: string }>;
    };

    expect(manifest.name).toContain('Rookery');
    expect(manifest.display).toBe('standalone');
    expect(manifest.icons.length).toBeGreaterThanOrEqual(2);

    const pngSig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
    for (const ic of manifest.icons) {
      const rel = ic.src.replace(/^\.\//, '');
      const abs = path.join(pubDir, rel);
      expect(fs.existsSync(abs), `Missing PWA icon ${rel}`).toBe(true);
      expect(fs.readFileSync(abs).subarray(0, 8).equals(pngSig)).toBe(true);
    }
    expect(fs.existsSync(path.join(pubDir, 'icons/apple-touch-icon.png'))).toBe(true);

    const swCode = fs.readFileSync(path.join(pubDir, 'sw.js'), 'utf8');
    expect(() => new vm.Script(swCode, { filename: 'public/sw.js' })).not.toThrow();
  });
});
