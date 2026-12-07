import { Fragment, useMemo } from 'react';
import { Chess, type PieceSymbol } from 'chess.js';
import { PieceGlyph } from './MoveChipCard';
import { INITIAL_FEN } from '../../utils/chessHelpers';
import type { Side } from '../../types/chess';

export interface InteractiveMoveRef {
  /** Canonical English SAN from chess.js, e.g. 'cxd4', 'Rxc3', 'Bg7', 'O-O-O' */
  san: string;
  from: string;
  to: string;
  fen?: string;
  ply?: number;
  side?: Side;
  /** Visual arrow tone inferred from annotation ('??'/'?' -> 'danger', '!!'/'!' -> 'good') */
  tone?: 'normal' | 'danger' | 'good';
}

export function getMovePreviewArrowColor(ref: InteractiveMoveRef): string {
  if (ref.tone === 'danger') return 'rgba(250, 65, 45, 0.94)';
  if (ref.tone === 'good') return 'rgba(129, 182, 76, 0.94)';
  return 'rgba(38, 194, 163, 0.94)';
}

interface ParsedMoveToken {
  raw: string;
  moveNum?: string;
  piece: PieceSymbol;
  /** Clean figurine body without redundant letter prefix, e.g. '×c3', 'c×d4', 'g7', '0-0-0' */
  displayBody: string;
  /** Canonical English SAN (stripped of check/annotation) for matching interactiveMoves */
  canonicalEnSan: string;
  annotation?: string;
  inferredSide?: Side;
}

const PIECE_PREFIX_MAP: Record<string, { piece: PieceSymbol; en: string }> = {
  N: { piece: 'n', en: 'N' },
  B: { piece: 'b', en: 'B' },
  R: { piece: 'r', en: 'R' },
  Q: { piece: 'q', en: 'Q' },
  K: { piece: 'k', en: 'K' },
  Кр: { piece: 'k', en: 'K' },
  К: { piece: 'n', en: 'N' },
  С: { piece: 'b', en: 'B' },
  Л: { piece: 'r', en: 'R' },
  Т: { piece: 'r', en: 'R' },
  Ф: { piece: 'q', en: 'Q' },
};

const PROMO_EN_MAP: Record<string, string> = {
  N: 'N',
  B: 'B',
  R: 'R',
  Q: 'Q',
  К: 'N',
  С: 'B',
  Л: 'R',
  Т: 'R',
  Ф: 'Q',
};

/**
 * Matches genuine chess move notation inside RU/UK/EN prose without false-matching bare square names
 * ("на g7!", "мат на c2!", "поле e5?") or regular words:
 * 1. Castling (O-O, O-O-O, 0-0, 0-0-0) with optional move number & annotation
 * 2. Piece moves (EN NBRQK or RU/UK Кр/К/С/Л/Ф/Т + square, e.g. 6...Сg7, 14...Лxc3!!, Bc4, Ng4!)
 * 3. Pawn captures (e.g. 3...cxd4, bxc3, exd5)
 * 4. Numbered or ellipsis pawn pushes (e.g. 5...g6, 7. f3, 12. h4!, ...d5!)
 * 5. Unambiguous pawn promotions or checks (e.g. e8=Q, f7+, d5#)
 *
 * Bare square names with sentence punctuation (like "на g7!" or "на c2!") are intentionally NOT matched.
 */
const MOVE_TOKEN_RE =
  /(?<![A-Za-zА-Яа-яЁёІіЇїЄєҐґ0-9])(?:(?<num>(?:\d+\.{1,3}\s*|\.{3}))?(?<castle>O-O-O|O-O|0-0-0|0-0)|(?<numP>(?:\d+\.{1,3}\s*|\.{3}))?(?<pPrefix>Кр|[NBRQKКСЛФТ])(?<pDis>[a-h1-8])?(?<pCap>x)?(?<pDest>[a-h][1-8])(?<pPromo>=[NBRQКСЛФТ])?|(?<numC>(?:\d+\.{1,3}\s*|\.{3}))?(?<cFile>[a-h])x(?<cDest>[a-h][1-8])(?<cPromo>=[NBRQКСЛФТ])?|(?<numM>(?:\d+\.{1,3}\s*|\.{3}))(?<mDest>[a-h][1-8])(?<mPromo>=[NBRQКСЛФТ])?|(?<aDest>[a-h][1-8])(?:(?<aPromo>=[NBRQКСЛФТ])(?<aChk>[+#])?|(?<aChkOnly>[+#])|(?<aDoubleAnn>!!|\?\?|!\?|\?!)))(?<chk>[+#])?(?<ann>!!|\?\?|!\?|\?!|!|\?)?(?![A-Za-zА-Яа-яЁёІіЇїЄєҐґ0-9])/gu;

export function normalizeSanForLookup(san: string): string {
  return san
    .replace(/^\d+\.{1,3}\s*/, '')
    .replace(/^\.{3}\s*/, '')
    .replace(/^0-0-0/, 'O-O-O')
    .replace(/^0-0/, 'O-O')
    .replace(/^Кр/, 'K')
    .replace(/^К/, 'N')
    .replace(/^С/, 'B')
    .replace(/^[ЛТ]/, 'R')
    .replace(/^Ф/, 'Q')
    .replace(/=К/g, '=N')
    .replace(/=С/g, '=B')
    .replace(/=[ЛТ]/g, '=R')
    .replace(/=Ф/g, '=Q')
    .replace(/[+#!?]+$/g, '')
    .trim();
}

export function parseSingleMoveSan(san: string, side?: Side): ParsedMoveToken | null {
  const cleaned = san.trim();
  if (!cleaned) return null;

  // Allow bare pawn moves like "e4", "g6", "d5" when explicitly rendered via MoveTokenBadge
  const barePawn = /^(?<num>\d+\.{1,3}\s*|\.{3})?(?<dest>[a-h][1-8])(?<promo>=[NBRQКСЛФТ])?(?<chk>[+#])?(?<ann>!!|\?\?|!\?|\?!|!|\?)?$/.exec(
    cleaned,
  );
  if (barePawn?.groups) {
    const numRaw = barePawn.groups.num?.trim();
    const dest = barePawn.groups.dest;
    const promo = barePawn.groups.promo ?? '';
    const chk = barePawn.groups.chk ?? '';
    const ann = barePawn.groups.ann;
    const enPromo = promo ? `=${PROMO_EN_MAP[promo[1]] ?? promo[1]}` : '';
    return {
      raw: cleaned,
      moveNum: numRaw,
      piece: 'p',
      displayBody: `${dest}${promo}${chk}`,
      canonicalEnSan: `${dest}${enPromo}`,
      annotation: ann,
      inferredSide: side ?? (numRaw?.includes('...') ? 'black' : numRaw ? 'white' : undefined),
    };
  }

  MOVE_TOKEN_RE.lastIndex = 0;
  const match = MOVE_TOKEN_RE.exec(cleaned);
  if (!match || match[0] !== cleaned) return null;
  return matchToParsedToken(match, side);
}

function matchToParsedToken(match: RegExpExecArray, fallbackSide?: Side): ParsedMoveToken | null {
  const g = match.groups;
  if (!g) return null;

  const raw = match[0];
  const chk = (g.chk ?? g.aChk ?? g.aChkOnly ?? '') as string;
  const ann = (g.ann ?? g.aDoubleAnn ?? '') as string;

  if (g.castle) {
    const moveNum = g.num?.trim();
    const canonical = g.castle.replace(/0/g, 'O');
    return {
      raw,
      moveNum,
      piece: 'k',
      displayBody: `${canonical}${chk}`,
      canonicalEnSan: canonical,
      annotation: ann || undefined,
      inferredSide: fallbackSide ?? (moveNum?.includes('...') ? 'black' : moveNum ? 'white' : undefined),
    };
  }

  if (g.pPrefix && g.pDest) {
    const meta = PIECE_PREFIX_MAP[g.pPrefix];
    if (!meta) return null;
    const moveNum = g.numP?.trim();
    const dis = g.pDis ?? '';
    const cap = g.pCap ? '×' : '';
    const capEn = g.pCap ? 'x' : '';
    const promo = g.pPromo ?? '';
    const enPromo = promo ? `=${PROMO_EN_MAP[promo[1]] ?? promo[1]}` : '';
    return {
      raw,
      moveNum,
      piece: meta.piece,
      displayBody: `${dis}${cap}${g.pDest}${promo}${chk}`,
      canonicalEnSan: `${meta.en}${dis}${capEn}${g.pDest}${enPromo}`,
      annotation: ann || undefined,
      inferredSide: fallbackSide ?? (moveNum?.includes('...') ? 'black' : moveNum ? 'white' : undefined),
    };
  }

  if (g.cFile && g.cDest) {
    const moveNum = g.numC?.trim();
    const promo = g.cPromo ?? '';
    const enPromo = promo ? `=${PROMO_EN_MAP[promo[1]] ?? promo[1]}` : '';
    return {
      raw,
      moveNum,
      piece: 'p',
      displayBody: `${g.cFile}×${g.cDest}${promo}${chk}`,
      canonicalEnSan: `${g.cFile}x${g.cDest}${enPromo}`,
      annotation: ann || undefined,
      inferredSide: fallbackSide ?? (moveNum?.includes('...') ? 'black' : moveNum ? 'white' : undefined),
    };
  }

  if (g.mDest) {
    const moveNum = g.numM?.trim();
    const promo = g.mPromo ?? '';
    const enPromo = promo ? `=${PROMO_EN_MAP[promo[1]] ?? promo[1]}` : '';
    return {
      raw,
      moveNum,
      piece: 'p',
      displayBody: `${g.mDest}${promo}${chk}`,
      canonicalEnSan: `${g.mDest}${enPromo}`,
      annotation: ann || undefined,
      inferredSide: fallbackSide ?? (moveNum?.includes('...') ? 'black' : moveNum ? 'white' : undefined),
    };
  }

  if (g.aDest) {
    const promo = g.aPromo ?? '';
    const enPromo = promo ? `=${PROMO_EN_MAP[promo[1]] ?? promo[1]}` : '';
    return {
      raw,
      piece: 'p',
      displayBody: `${g.aDest}${promo}${chk}`,
      canonicalEnSan: `${g.aDest}${enPromo}`,
      annotation: ann || undefined,
      inferredSide: fallbackSide,
    };
  }

  return null;
}

function parseExpectedPly(moveNum?: string): number | undefined {
  if (!moveNum) return undefined;
  const m = /^(\d+)(\.{1,3})/.exec(moveNum.trim());
  if (!m) return undefined;
  const fullMove = Number(m[1]);
  if (!Number.isFinite(fullMove) || fullMove <= 0) return undefined;
  const isBlack = m[2].length >= 2;
  return isBlack ? fullMove * 2 : fullMove * 2 - 1;
}

function inferTone(annotation?: string): 'normal' | 'danger' | 'good' {
  if (annotation === '??' || annotation === '?' || annotation === '?!') return 'danger';
  if (annotation === '!!' || annotation === '!') return 'good';
  return 'normal';
}

function flipFenTurn(fen: string): string | null {
  const parts = fen.split(' ');
  if (parts.length < 4) return null;
  parts[1] = parts[1] === 'w' ? 'b' : 'w';
  parts[3] = '-'; // clear en-passant square after synthetic turn flip
  return parts.join(' ');
}

function tryPlaySanOnFen(
  fen: string,
  canonicalEnSan: string,
  preferredSide?: Side,
  allowFlip = false,
): InteractiveMoveRef | null {
  const attempt = (targetFen: string): InteractiveMoveRef | null => {
    try {
      const c = new Chess(targetFen);
      const turnSide: Side = c.turn() === 'w' ? 'white' : 'black';
      if (preferredSide && turnSide !== preferredSide) return null;
      const mv = c.move(canonicalEnSan);
      if (!mv) return null;
      return {
        san: mv.san,
        from: mv.from,
        to: mv.to,
        fen: c.fen(),
        side: mv.color === 'w' ? 'white' : 'black',
      };
    } catch {
      return null;
    }
  };

  const direct = attempt(fen);
  if (direct) return direct;

  if (allowFlip) {
    const flipped = flipFenTurn(fen);
    if (flipped) {
      return attempt(flipped);
    }
  }
  return null;
}

export function tokenizeRichText(
  text: string,
): Array<{ key: string; kind: 'text'; value: string } | { key: string; kind: 'move'; token: ParsedMoveToken }> {
  const nodes: Array<
    { key: string; kind: 'text'; value: string } | { key: string; kind: 'move'; token: ParsedMoveToken }
  > = [];
  MOVE_TOKEN_RE.lastIndex = 0;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let idx = 0;

  while ((match = MOVE_TOKEN_RE.exec(text)) !== null) {
    const start = match.index;
    const parsed = matchToParsedToken(match);
    if (!parsed) continue;

    if (start > lastIndex) {
      nodes.push({ key: `t-${idx++}`, kind: 'text', value: text.slice(lastIndex, start) });
    }
    nodes.push({ key: `m-${idx++}`, kind: 'move', token: parsed });
    lastIndex = start + match[0].length;

    // Pair numbered White moves (e.g. "1. e4") with immediately following bare Black pawn replies (" c5")
    if (parsed.moveNum && !parsed.moveNum.includes('...')) {
      const rest = text.slice(lastIndex);
      const replyMatch =
        /^(\s+)([a-h][1-8](?:=[NBRQКСЛФТ])?[+#]?(?:!!|\?\?|!\?|\?!|!|\?)?)(?![A-Za-zА-Яа-яЁёІіЇїЄєҐґ0-9])/u.exec(
          rest,
        );
      if (replyMatch) {
        const replyParsed = parseSingleMoveSan(replyMatch[2], 'black');
        if (replyParsed) {
          nodes.push({ key: `t-${idx++}`, kind: 'text', value: replyMatch[1] });
          nodes.push({ key: `m-${idx++}`, kind: 'move', token: replyParsed });
          lastIndex += replyMatch[0].length;
          MOVE_TOKEN_RE.lastIndex = lastIndex;
        }
      }
    }
  }

  if (lastIndex < text.length) {
    nodes.push({ key: `t-${idx++}`, kind: 'text', value: text.slice(lastIndex) });
  }
  return nodes;
}

/**
 * Resolves every parsed chess move token inside prose to an InteractiveMoveRef (from, to, fen, side, tone)
 * using 4 cascading tiers so EVERY move chip previews cleanly on the chessboard on hover:
 *  1. Exact ply+SAN match in `interactiveMoves` (for historical/proof moves like `3...cxd4`, `7. Bb5+`)
 *  2. Rolling multi-move simulation chain via `chess.js` (e.g. `6...Ng4??` followed by `7. Bb5+`)
 *  3. Exact SAN (+side) match in `interactiveMoves`
 *  4. Live `chess.js` legal play on `boardFen` (direct or turn-flipped for opponent threats) or prior FENs
 */
export function resolveMovesInText(
  text: string,
  options: {
    boardFen?: string;
    interactiveMoves?: InteractiveMoveRef[];
  } = {},
): Map<string, InteractiveMoveRef> {
  const { boardFen, interactiveMoves = [] } = options;
  const resolved = new Map<string, InteractiveMoveRef>();
  if (!text || (!boardFen && interactiveMoves.length === 0)) return resolved;

  const nodes = tokenizeRichText(text);

  // Build indexed lookup helpers from `interactiveMoves`
  const byPlyAndSan = new Map<string, InteractiveMoveRef>();
  const bySideAndSan = new Map<string, InteractiveMoveRef>();
  const bySan = new Map<string, InteractiveMoveRef>();
  const fenByPly = new Map<number, string>();
  const candidateFens: string[] = [];
  const seenFens = new Set<string>();

  const pushCandidateFen = (f?: string) => {
    if (!f || seenFens.has(f)) return;
    seenFens.add(f);
    candidateFens.push(f);
  };

  for (const ref of interactiveMoves) {
    const key = normalizeSanForLookup(ref.san);
    if (key) {
      if (ref.ply !== undefined && !byPlyAndSan.has(`${ref.ply}::${key}`)) {
        byPlyAndSan.set(`${ref.ply}::${key}`, ref);
      }
      if (ref.side && !bySideAndSan.has(`${ref.side}::${key}`)) {
        bySideAndSan.set(`${ref.side}::${key}`, ref);
      }
      if (!bySan.has(key)) {
        bySan.set(key, ref);
      }
    }
    if (ref.fen) {
      if (ref.ply !== undefined && !fenByPly.has(ref.ply)) {
        fenByPly.set(ref.ply, ref.fen);
      }
      pushCandidateFen(ref.fen);
    }
  }

  let simFen: string | null = boardFen ?? null;
  let simActive = false;

  for (const node of nodes) {
    if (node.kind !== 'move') continue;
    const tok = node.token;
    const tone = inferTone(tok.annotation);
    const expectedPly = parseExpectedPly(tok.moveNum);
    let found: InteractiveMoveRef | null = null;

    // Tier 1: Exact ply + SAN match in interactiveMoves (beats stale/ambiguous matches)
    if (expectedPly !== undefined) {
      found = byPlyAndSan.get(`${expectedPly}::${tok.canonicalEnSan}`) ?? null;
    }

    // Tier 2: Rolling sequence chain on simFen (chains "6...Ng4?? -> 7. Bb5+" seamlessly!)
    if (!found && simActive && simFen) {
      found = tryPlaySanOnFen(simFen, tok.canonicalEnSan, tok.inferredSide, false);
    }

    // Tier 3: Try exact previous-ply FEN when moveNum points to an alternative move at a specific ply
    // (e.g. "вместо 9. O-O-O белые сыграли 9. Bc4" -> plays O-O-O on ply 16 FEN!)
    if (!found && expectedPly !== undefined) {
      const prevFen = expectedPly === 1 ? INITIAL_FEN : fenByPly.get(expectedPly - 1);
      if (prevFen) {
        const alt = tryPlaySanOnFen(prevFen, tok.canonicalEnSan, tok.inferredSide, false);
        if (alt) {
          found = { ...alt, ply: expectedPly };
        }
      }
    }

    // Tier 4: Side+SAN or SAN match in interactiveMoves
    if (!found && tok.inferredSide) {
      found = bySideAndSan.get(`${tok.inferredSide}::${tok.canonicalEnSan}`) ?? null;
    }
    if (!found) {
      found = bySan.get(tok.canonicalEnSan) ?? null;
    }

    // Tier 5: Live chess.js move directly on boardFen (including flipped-turn threats like "грозит 10. h5")
    if (!found && boardFen) {
      found = tryPlaySanOnFen(boardFen, tok.canonicalEnSan, tok.inferredSide, true);
    }

    // Tier 6: Search recent context FENs in interactiveMoves (direct first, then turn-flipped for future/opponent threats)
    if (!found && candidateFens.length > 0) {
      for (let i = candidateFens.length - 1; i >= 0; i--) {
        const hit = tryPlaySanOnFen(candidateFens[i], tok.canonicalEnSan, tok.inferredSide, false);
        if (hit) {
          found = hit;
          break;
        }
      }
    }
    if (!found && candidateFens.length > 0) {
      for (let i = candidateFens.length - 1; i >= 0; i--) {
        const hit = tryPlaySanOnFen(candidateFens[i], tok.canonicalEnSan, tok.inferredSide, true);
        if (hit) {
          found = hit;
          break;
        }
      }
    }
    if (!found && !boardFen) {
      found = tryPlaySanOnFen(INITIAL_FEN, tok.canonicalEnSan, tok.inferredSide, false);
    }

    if (found) {
      const enriched: InteractiveMoveRef = {
        ...found,
        side: found.side ?? tok.inferredSide,
        tone: found.tone ?? tone,
      };
      resolved.set(node.key, enriched);
      if (enriched.fen) {
        simFen = enriched.fen;
        simActive = true;
      }
    } else {
      simActive = false;
    }
  }

  return resolved;
}

function getBadgeToneClasses(
  annotation: string | undefined,
  theme: 'light' | 'dark',
  isInteractive: boolean,
): string {
  const hover = isInteractive ? 'cursor-pointer active:translate-y-[0.5px]' : '';
  const isGood = annotation === '!!' || annotation === '!';
  const isBad = annotation === '??' || annotation === '?' || annotation === '?!' || annotation === '!?';

  if (theme === 'light') {
    if (isGood) {
      return `bg-[#ebf5f2] text-[#14534d] ${isInteractive ? `${hover} hover:bg-[#dceee9]` : ''}`;
    }
    if (isBad) {
      return `bg-[#fbeeed] text-[#84241a] ${isInteractive ? `${hover} hover:bg-[#f5dfdd]` : ''}`;
    }
    return `bg-[#eef2f6] text-[#1f2937] ${isInteractive ? `${hover} hover:bg-[#e1e8f0] hover:text-[#111827]` : ''}`;
  }

  if (isGood) {
    return `bg-[#223236] text-[#cdeee7] ${isInteractive ? `${hover} hover:bg-[#2a3f44]` : ''}`;
  }
  if (isBad) {
    return `bg-[#352428] text-[#f7cbc5] ${isInteractive ? `${hover} hover:bg-[#442d33]` : ''}`;
  }
  return `bg-[#2a3140] text-[#e5ecf6] ${isInteractive ? `${hover} hover:bg-[#364054] hover:text-white` : ''}`;
}

function getAnnotationAccentClass(annotation: string | undefined, theme: 'light' | 'dark'): string {
  if (!annotation) return '';
  if (annotation === '!!' || annotation === '!') {
    return theme === 'light' ? 'text-[#0e8578]' : 'text-[#5ad1bc]';
  }
  if (annotation === '??' || annotation === '?' || annotation === '?!' || annotation === '!?') {
    return theme === 'light' ? 'text-[#c43527]' : 'text-[#ff8375]';
  }
  return '';
}

interface MoveTokenBadgeProps {
  san: string;
  side?: Side;
  theme?: 'light' | 'dark';
  interactiveRef?: InteractiveMoveRef;
  onHoverMove?: (move: InteractiveMoveRef | null) => void;
  onClickMove?: (move: InteractiveMoveRef) => void;
  className?: string;
}

/**
 * Compact figurine chess move badge rendered inline inside prose or headlines.
 * Shows piece silhouette + clean square/capture + rating color tint.
 * When linked to an InteractiveMoveRef, hovering previews the move on the board and clicking focuses it.
 */
export function MoveTokenBadge({
  san,
  side,
  theme = 'light',
  interactiveRef,
  onHoverMove,
  onClickMove,
  className = '',
}: MoveTokenBadgeProps) {
  const parsed = parseSingleMoveSan(san, side ?? interactiveRef?.side);
  if (!parsed) {
    return <span className={`font-mono font-black ${className}`}>{san}</span>;
  }

  return (
    <ParsedMoveBadge
      token={parsed}
      theme={theme}
      interactiveRef={interactiveRef}
      onHoverMove={onHoverMove}
      onClickMove={onClickMove}
      className={className}
    />
  );
}

function ParsedMoveBadge({
  token,
  theme,
  interactiveRef,
  onHoverMove,
  onClickMove,
  className = '',
}: {
  token: ParsedMoveToken;
  theme: 'light' | 'dark';
  interactiveRef?: InteractiveMoveRef;
  onHoverMove?: (move: InteractiveMoveRef | null) => void;
  onClickMove?: (move: InteractiveMoveRef) => void;
  className?: string;
}) {
  const isInteractive = Boolean(interactiveRef && (onHoverMove || onClickMove));
  const toneCls = getBadgeToneClasses(token.annotation, theme, isInteractive);
  const annCls = getAnnotationAccentClass(token.annotation, theme);

  const inner = (
    <>
      {token.moveNum && (
        <span className="font-mono text-[11px] font-semibold opacity-65">{token.moveNum}</span>
      )}
      <PieceGlyph
        piece={token.piece}
        side={interactiveRef?.side ?? token.inferredSide ?? (theme === 'light' ? 'black' : 'white')}
        size={15}
      />
      <span className="font-mono text-[12.5px] font-bold leading-none tracking-tight">
        {token.displayBody}
        {token.annotation && <span className={`font-extrabold ${annCls}`}>{token.annotation}</span>}
      </span>
    </>
  );

  const baseCls = `mx-[1px] inline-flex items-center gap-[3px] rounded-[6px] px-1.5 py-[2.5px] align-middle leading-none transition-colors ${toneCls} ${className}`;

  // Use <button> only when clickable; use hoverable <span> when hover-only so it stays valid HTML inside <button> accordions!
  if (interactiveRef && onClickMove) {
    return (
      <button
        type="button"
        onMouseEnter={() => onHoverMove?.(interactiveRef)}
        onMouseLeave={() => onHoverMove?.(null)}
        onClick={() => onClickMove(interactiveRef)}
        className={baseCls}
      >
        {inner}
      </button>
    );
  }

  if (interactiveRef && onHoverMove) {
    return (
      <span
        onMouseEnter={() => onHoverMove(interactiveRef)}
        onMouseLeave={() => onHoverMove(null)}
        className={baseCls}
      >
        {inner}
      </span>
    );
  }

  return <span className={baseCls}>{inner}</span>;
}

interface RichChessTextProps {
  text: string;
  theme?: 'light' | 'dark';
  /** Stable FEN currently displayed on the adjacent board (enables automatic hover preview for ANY legal/hypothetical move!) */
  boardFen?: string;
  /** Optional move timeline / proof moves from the active lesson/line for exact historical & side-line matching */
  interactiveMoves?: InteractiveMoveRef[];
  onHoverMove?: (move: InteractiveMoveRef | null) => void;
  onClickMove?: (move: InteractiveMoveRef) => void;
}

/**
 * Automatically replaces any chess move notation inside coach copy (RU/UK/EN) with crisp
 * visual figurine Move Badges linked interactively to the live chessboard on hover/click.
 */
export function RichChessText({
  text,
  theme = 'light',
  boardFen,
  interactiveMoves,
  onHoverMove,
  onClickMove,
}: RichChessTextProps) {
  const hasBoardContext = Boolean(boardFen || (interactiveMoves && interactiveMoves.length > 0));
  const nodes = useMemo(() => (text ? tokenizeRichText(text) : []), [text]);
  const resolvedMap = useMemo(
    () =>
      hasBoardContext
        ? resolveMovesInText(text, { boardFen, interactiveMoves })
        : new Map<string, InteractiveMoveRef>(),
    [boardFen, hasBoardContext, interactiveMoves, text],
  );

  if (!text) return null;

  return (
    <>
      {nodes.map((n) => {
        if (n.kind === 'text') {
          return <Fragment key={n.key}>{n.value}</Fragment>;
        }
        const ref = resolvedMap.get(n.key);
        // Ironclad rule: when rendered beside a live board, NEVER render an unverified / non-hoverable fake move badge!
        if (hasBoardContext && !ref) {
          return <Fragment key={n.key}>{n.token.raw}</Fragment>;
        }
        return (
          <ParsedMoveBadge
            key={n.key}
            token={n.token}
            theme={theme}
            interactiveRef={ref}
            onHoverMove={onHoverMove}
            onClickMove={onClickMove}
          />
        );
      })}
    </>
  );
}
