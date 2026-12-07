import { Chess } from 'chess.js';
import type { Side } from '../types/chess';

export type GameTermination = 'checkmate' | 'resignation' | 'timeout' | 'abandoned' | 'draw';

export interface ImportedGameRaw {
  externalId: string;
  source: 'chesscom' | 'lichess' | 'pgn';
  username?: string;
  playedAt: number;
  timeClass?: string;
  timeControl?: string;
  termination?: GameTermination;
  whiteName: string;
  blackName: string;
  whiteElo?: number;
  blackElo?: number;
  pgnResult: '1-0' | '0-1' | '1/2-1/2' | '*';
  openingHeader?: string;
  playerSide: Side;
  opponentName: string;
  result: 'win' | 'draw' | 'loss';
  eco?: string;
  pgn: string;
  uciMoves: string[];
  sanMoves: string[];
}

function parsePgnHeaders(block: string): Record<string, string> {
  const headers: Record<string, string> = {};
  const re = /^\[(\w+)\s+"([^"]*)"\]/gm;
  let m: RegExpExecArray | null;
  while ((m = re.exec(block)) !== null) {
    headers[m[1]] = m[2];
  }
  return headers;
}

function extractMoveTokens(block: string): string[] {
  // Remove header tag lines
  let body = block.replace(/^\[[^\]]*\]\s*$/gm, ' ');
  // Remove brace comments { ... }
  body = body.replace(/\{[^}]*\}/g, ' ');
  // Remove semicolon comments
  body = body.replace(/;[^\n]*/g, ' ');
  // Remove nested parenthesized variations (iterative up to 4 levels)
  for (let i = 0; i < 4; i++) {
    const next = body.replace(/\([^()]*\)/g, ' ');
    if (next === body) break;
    body = next;
  }
  // Remove NAG annotations ($1, $2, etc.) and move numbers (1., 1..., 12.)
  body = body.replace(/\$\d+/g, ' ');
  body = body.replace(/\d+\.+/g, ' ');
  // Remove game termination markers
  body = body.replace(/\b(1-0|0-1|1\/2-1\/2|\*)\b/g, ' ');

  return body
    .trim()
    .split(/\s+/)
    .map((tok) => tok.replace(/[!?]+$/g, ''))
    .filter(Boolean);
}

function parseDateMs(headers: Record<string, string>): number {
  const raw = headers.UTCDate || headers.Date || '';
  const match = raw.match(/(\d{4})[.-](\d{2})[.-](\d{2})/);
  if (!match) return Date.now();
  const time = headers.UTCTime || '12:00:00';
  const ts = Date.parse(`${match[1]}-${match[2]}-${match[3]}T${time}Z`);
  return Number.isFinite(ts) ? ts : Date.now();
}

function inferTimeClassFromControl(tc?: string): string | undefined {
  if (!tc) return undefined;
  if (tc.includes('/')) return 'daily';
  const m = tc.match(/^(\d+)(?:\+(\d+))?$/);
  if (!m) return undefined;
  const baseSec = Number.parseInt(m[1], 10);
  const incSec = m[2] ? Number.parseInt(m[2], 10) : 0;
  if (!Number.isFinite(baseSec)) return undefined;
  const est = baseSec + incSec * 40;
  if (est < 180) return 'bullet';
  if (est < 600) return 'blitz';
  if (est < 1800) return 'rapid';
  return 'classical';
}

function parseTermination(raw?: string, lastSan?: string, pgnResult?: string): GameTermination | undefined {
  if (lastSan?.endsWith('#')) return 'checkmate';
  const text = (raw ?? '').toLowerCase();
  if (text.includes('checkmate') || text.includes('mate')) return 'checkmate';
  if (text.includes('resign')) return 'resignation';
  if (text.includes('time') || text.includes('forfeit') || text.includes('timeout')) return 'timeout';
  if (text.includes('abandon')) return 'abandoned';
  if (
    pgnResult === '1/2-1/2' ||
    text.includes('drawn') ||
    text.includes('draw') ||
    text.includes('stalemate') ||
    text.includes('repetition') ||
    text.includes('insufficient') ||
    text.includes('agreed')
  ) {
    return 'draw';
  }
  return undefined;
}

function resolveResultForSide(pgnResult: string | undefined, side: Side): 'win' | 'draw' | 'loss' {
  if (pgnResult === '1-0') return side === 'white' ? 'win' : 'loss';
  if (pgnResult === '0-1') return side === 'black' ? 'win' : 'loss';
  return 'draw';
}

function simpleHash(str: string): string {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(36);
}

/**
 * Splits and parses single or multi-game PGN text into clean verified chess.js move lists.
 */
export function parsePgnGames(params: {
  rawPgn: string;
  source: 'chesscom' | 'lichess' | 'pgn';
  usernameHint?: string;
  defaultSide?: Side;
  maxGames?: number;
  /** Maximum plies to replay per game (default 400 = full game) */
  maxPlies?: number;
}): ImportedGameRaw[] {
  const { rawPgn, source, usernameHint, defaultSide = 'white', maxGames = 40, maxPlies = 400 } = params;
  const trimmed = rawPgn.trim();
  if (!trimmed) return [];

  // Split multi-game PGN cleanly on blank lines before a [Event ...] or first tag header
  const rawBlocks = trimmed.includes('[Event ')
    ? trimmed.split(/(?=\[Event\s+")/g).filter((b) => b.trim().length > 0)
    : trimmed.split(/\n{2,}(?=\[)/g).filter((b) => b.trim().length > 0);

  const normalizedUser = usernameHint?.trim().toLowerCase() ?? '';
  const games: ImportedGameRaw[] = [];

  for (const block of rawBlocks) {
    if (games.length >= maxGames) break;
    const headers = parsePgnHeaders(block);

    // Skip non-standard chess variants (Chess960, Antichess, Crazyhouse, etc.)
    if (headers.Variant && headers.Variant.toLowerCase() !== 'standard') continue;
    if (headers.FEN) continue;

    const tokens = extractMoveTokens(block);
    if (tokens.length < 2) continue;

    const chess = new Chess();
    const uciMoves: string[] = [];
    const sanMoves: string[] = [];
    let valid = true;

    const limit = Math.min(tokens.length, maxPlies);
    for (let i = 0; i < limit; i++) {
      try {
        const m = chess.move(tokens[i]);
        if (!m) {
          valid = false;
          break;
        }
        uciMoves.push(`${m.from}${m.to}${m.promotion ?? ''}`);
        sanMoves.push(m.san);
      } catch {
        valid = false;
        break;
      }
    }
    if (!valid || uciMoves.length < 2) continue;

    const whiteName = headers.White || 'White';
    const blackName = headers.Black || 'Black';
    const parsedWhiteElo = headers.WhiteElo ? Number.parseInt(headers.WhiteElo, 10) : NaN;
    const parsedBlackElo = headers.BlackElo ? Number.parseInt(headers.BlackElo, 10) : NaN;
    const whiteElo = Number.isFinite(parsedWhiteElo) ? parsedWhiteElo : undefined;
    const blackElo = Number.isFinite(parsedBlackElo) ? parsedBlackElo : undefined;

    let playerSide: Side = defaultSide;
    if (normalizedUser) {
      if (whiteName.toLowerCase() === normalizedUser) {
        playerSide = 'white';
      } else if (blackName.toLowerCase() === normalizedUser) {
        playerSide = 'black';
      }
    }

    const rawRes = headers.Result;
    const pgnResult: '1-0' | '0-1' | '1/2-1/2' | '*' =
      rawRes === '1-0' || rawRes === '0-1' || rawRes === '1/2-1/2' ? rawRes : '*';

    const opponentName = playerSide === 'white' ? blackName : whiteName;
    const result = resolveResultForSide(headers.Result, playerSide);
    const externalId =
      headers.Link ||
      headers.Site?.startsWith('http')
        ? headers.Link || headers.Site
        : `${source}-${simpleHash(`${whiteName}|${blackName}|${headers.Date ?? ''}|${uciMoves.slice(0, 12).join('')}`)}`;

    const tcRaw = headers.TimeControl || undefined;
    const inferredClass = inferTimeClassFromControl(tcRaw);
    const lastSan = sanMoves[sanMoves.length - 1];
    const termination = parseTermination(headers.Termination, lastSan, pgnResult);

    games.push({
      externalId,
      source,
      username: usernameHint?.trim() || undefined,
      playedAt: parseDateMs(headers),
      timeClass: inferredClass || tcRaw,
      timeControl: tcRaw,
      termination,
      whiteName,
      blackName,
      whiteElo,
      blackElo,
      pgnResult,
      openingHeader: headers.Opening || undefined,
      playerSide,
      opponentName,
      result,
      eco: headers.ECO || undefined,
      pgn: block.trim(),
      uciMoves,
      sanMoves,
    });
  }

  return games;
}

/**
 * Fetches recent standard chess games from Chess.com Public API (zero API key, CORS enabled).
 */
export async function fetchChessComGames(username: string, maxGames = 25): Promise<ImportedGameRaw[]> {
  const cleanUser = username.trim().toLowerCase();
  if (!cleanUser) throw new Error('Username is required');

  const archivesRes = await fetch(
    `https://api.chess.com/pub/player/${encodeURIComponent(cleanUser)}/games/archives`,
  );
  if (archivesRes.status === 404) {
    throw new Error('USER_NOT_FOUND');
  }
  if (!archivesRes.ok) {
    throw new Error(`CHESSCOM_HTTP_${archivesRes.status}`);
  }

  const archivesJson = (await archivesRes.json()) as { archives?: string[] };
  const archives = (archivesJson.archives ?? []).slice(-6).reverse(); // up to 6 latest months, newest first
  const collected: ImportedGameRaw[] = [];

  for (const monthUrl of archives) {
    if (collected.length >= maxGames) break;
    const monthRes = await fetch(monthUrl);
    if (!monthRes.ok) continue;
    const monthJson = (await monthRes.json()) as {
      games?: Array<{
        url?: string;
        pgn?: string;
        rules?: string;
        time_class?: string;
        time_control?: string;
        end_time?: number;
        white?: { username?: string; result?: string };
        black?: { username?: string; result?: string };
      }>;
    };

    const monthGames = (monthJson.games ?? []).slice().reverse();
    for (const g of monthGames) {
      if (collected.length >= maxGames) break;
      if (g.rules && g.rules !== 'chess') continue;
      if (!g.pgn) continue;

      const parsed = parsePgnGames({
        rawPgn: g.pgn,
        source: 'chesscom',
        usernameHint: cleanUser,
        maxGames: 1,
      });
      if (!parsed.length) continue;

      const item = parsed[0];
      const chessComResultHint = `${g.white?.result ?? ''} ${g.black?.result ?? ''}`;
      const termination =
        item.termination ??
        parseTermination(chessComResultHint, item.sanMoves[item.sanMoves.length - 1], item.pgnResult);

      collected.push({
        ...item,
        externalId: g.url || item.externalId,
        timeClass: g.time_class || item.timeClass,
        timeControl: g.time_control || item.timeControl,
        termination,
        playedAt: g.end_time ? g.end_time * 1000 : item.playedAt,
      });
    }
  }

  return collected;
}

/**
 * Fetches recent public standard games from Lichess Public API (zero OAuth required for public games).
 */
export async function fetchLichessGames(username: string, maxGames = 25): Promise<ImportedGameRaw[]> {
  const cleanUser = username.trim();
  if (!cleanUser) throw new Error('Username is required');

  const url = `https://lichess.org/api/games/user/${encodeURIComponent(
    cleanUser,
  )}?max=${Math.min(100, Math.max(1, maxGames))}&pgnInJson=false&opening=true&perfType=bullet,blitz,rapid,classical,correspondence&clocks=false&evals=false`;

  const res = await fetch(url, {
    headers: { Accept: 'application/x-chess-pgn' },
  });
  if (res.status === 404) {
    throw new Error('USER_NOT_FOUND');
  }
  if (!res.ok) {
    throw new Error(`LICHESS_HTTP_${res.status}`);
  }

  const pgnText = await res.text();
  return parsePgnGames({
    rawPgn: pgnText,
    source: 'lichess',
    usernameHint: cleanUser,
    maxGames,
  });
}

/**
 * Fetches public Chess.com player avatar URL (returns undefined when absent or unreachable).
 */
export async function fetchChessComAvatar(username: string): Promise<string | undefined> {
  const cleanUser = username.trim().toLowerCase();
  if (!cleanUser) return undefined;
  try {
    const res = await fetch(`https://api.chess.com/pub/player/${encodeURIComponent(cleanUser)}`);
    if (!res.ok) return undefined;
    const data = (await res.json()) as { avatar?: unknown };
    return typeof data.avatar === 'string' && /^https?:\/\//i.test(data.avatar)
      ? data.avatar
      : undefined;
  } catch {
    return undefined;
  }
}
