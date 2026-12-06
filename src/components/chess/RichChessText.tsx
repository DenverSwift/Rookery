import { Fragment } from 'react';
import type { PieceSymbol } from 'chess.js';
import { PieceGlyph } from './MoveChipCard';
import type { Side } from '../../types/chess';

export interface InteractiveMoveRef {
  /** Canonical English SAN from chess.js, e.g. 'cxd4', 'Rxc3', 'Bg7', 'O-O-O' */
  san: string;
  from: string;
  to: string;
  fen?: string;
  ply?: number;
  side?: Side;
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
 * Matches chess move notation inside RU/UK/EN prose without false-matching bare square names ("на g7")
 * or regular words:
 * 1. Castling (O-O, O-O-O, 0-0, 0-0-0) with optional move number & annotation
 * 2. Piece moves (EN NBRQK or RU/UK Кр/К/С/Л/Ф/Т + square, e.g. 6...Сg7, 14...Лxc3!!, Bc4, Ng4!)
 * 3. Pawn captures (e.g. 3...cxd4, bxc3, exd5)
 * 4. Numbered/ellipsis pawn pushes (e.g. 5...g6, 7. f3, 12. h4!, ...d5)
 * 5. Annotated standalone pawn pushes (e.g. h5!, f3?, g6!)
 */
const MOVE_TOKEN_RE =
  /(?<![A-Za-zА-Яа-яЁёІіЇїЄєҐґ0-9])(?:(?<num>(?:\d+\.{1,3}\s*|\.{3}))?(?<castle>O-O-O|O-O|0-0-0|0-0)|(?<numP>(?:\d+\.{1,3}\s*|\.{3}))?(?<pPrefix>Кр|[NBRQKКСЛФТ])(?<pDis>[a-h1-8])?(?<pCap>x)?(?<pDest>[a-h][1-8])(?<pPromo>=[NBRQКСЛФТ])?|(?<numC>(?:\d+\.{1,3}\s*|\.{3}))?(?<cFile>[a-h])x(?<cDest>[a-h][1-8])(?<cPromo>=[NBRQКСЛФТ])?|(?<numM>(?:\d+\.{1,3}\s*|\.{3}))(?<mDest>[a-h][1-8])(?<mPromo>=[NBRQКСЛФТ])?|(?<aDest>[a-h][1-8])(?<aPromo>=[NBRQКСЛФТ])?(?<aChk>[+#])?(?<aAnn>!!|\?\?|!\?|\?!|!|\?))(?<chk>[+#])?(?<ann>!!|\?\?|!\?|\?!|!|\?)?(?![A-Za-zА-Яа-яЁёІіЇїЄєҐґ0-9])/gu;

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
  const chk = (g.chk ?? g.aChk ?? '') as string;
  const ann = (g.ann ?? g.aAnn ?? '') as string;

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

function getBadgeToneClasses(
  annotation: string | undefined,
  theme: 'light' | 'dark',
  isInteractive: boolean,
): string {
  const hoverRing = isInteractive
    ? 'cursor-pointer hover:brightness-110 active:translate-y-[0.5px]'
    : '';
  if (annotation === '!!') {
    return `bg-[#1baca6] text-white ${hoverRing}`;
  }
  if (annotation === '!') {
    return `bg-[#2f7fd9] text-white ${hoverRing}`;
  }
  if (annotation === '??') {
    return `bg-[#d93626] text-white ${hoverRing}`;
  }
  if (annotation === '?' || annotation === '?!' || annotation === '!?') {
    return `bg-[#d4751c] text-white ${hoverRing}`;
  }
  if (theme === 'light') {
    return `bg-[#242934] text-white ${isInteractive ? 'cursor-pointer hover:bg-[#313847]' : ''}`;
  }
  return `bg-[#2e3442] text-[#f1f5f9] ${isInteractive ? 'cursor-pointer hover:bg-[#3a4254]' : ''}`;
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
  const effectiveSide = interactiveRef?.side ?? token.inferredSide;
  const isInteractive = Boolean(interactiveRef && (onHoverMove || onClickMove));
  const toneCls = getBadgeToneClasses(token.annotation, theme, isInteractive);
  const pieceTileCls =
    effectiveSide === 'black'
      ? 'bg-[#14171f] text-[#e8eef7]'
      : 'bg-[#f7f9fc] text-[#1e2430]';

  const inner = (
    <>
      {token.moveNum && (
        <span className="font-mono text-[11px] font-extrabold opacity-75">{token.moveNum}</span>
      )}
      <span
        className={`inline-flex h-[16px] w-[16px] shrink-0 items-center justify-center rounded-[4px] ${pieceTileCls}`}
        aria-hidden="true"
      >
        <PieceGlyph piece={token.piece} size={11} />
      </span>
      <span className="font-mono text-[12.5px] font-black leading-none tracking-tight">
        {token.displayBody}
      </span>
      {token.annotation && (
        <span className="font-mono text-[11.5px] font-black leading-none opacity-95">
          {token.annotation}
        </span>
      )}
    </>
  );

  const baseCls = `mx-[1px] inline-flex items-center gap-1 rounded-[7px] px-1.5 py-[2px] align-baseline transition ${toneCls} ${className}`;

  if (isInteractive && interactiveRef) {
    return (
      <button
        type="button"
        onMouseEnter={() => onHoverMove?.(interactiveRef)}
        onMouseLeave={() => onHoverMove?.(null)}
        onClick={() => onClickMove?.(interactiveRef)}
        className={baseCls}
      >
        {inner}
      </button>
    );
  }

  return <span className={baseCls}>{inner}</span>;
}

interface RichChessTextProps {
  text: string;
  theme?: 'light' | 'dark';
  /** Optional move timeline from the active board/lesson so badges link directly to arrows/positions */
  interactiveMoves?: InteractiveMoveRef[];
  onHoverMove?: (move: InteractiveMoveRef | null) => void;
  onClickMove?: (move: InteractiveMoveRef) => void;
}

/**
 * Automatically replaces any chess move notation inside coach copy (RU/UK/EN) with crisp
 * visual figurine Move Badges (and links them interactively to the chessboard when interactiveMoves is provided).
 */
export function RichChessText({
  text,
  theme = 'light',
  interactiveMoves,
  onHoverMove,
  onClickMove,
}: RichChessTextProps) {
  if (!text) return null;

  // Build quick lookup from canonical English SAN -> InteractiveMoveRef
  const moveLookup = new Map<string, InteractiveMoveRef>();
  if (interactiveMoves) {
    for (const ref of interactiveMoves) {
      const key = normalizeSanForLookup(ref.san);
      if (key && !moveLookup.has(key)) {
        moveLookup.set(key, ref);
      }
    }
  }

  const nodes: Array<{ key: string; kind: 'text'; value: string } | { key: string; kind: 'move'; token: ParsedMoveToken }> = [];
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

    // If this was a numbered White move (e.g. "1. e4") followed immediately by a bare Black pawn reply (" c5"),
    // render the Black reply as a visual move badge too so move pairs like "1. e4 c5" never split half-styled!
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

  if (nodes.length === 1 && nodes[0].kind === 'text') {
    return <>{text}</>;
  }

  return (
    <>
      {nodes.map((n) => {
        if (n.kind === 'text') {
          return <Fragment key={n.key}>{n.value}</Fragment>;
        }
        const linked = moveLookup.get(n.token.canonicalEnSan);
        return (
          <ParsedMoveBadge
            key={n.key}
            token={n.token}
            theme={theme}
            interactiveRef={linked}
            onHoverMove={onHoverMove}
            onClickMove={onClickMove}
          />
        );
      })}
    </>
  );
}
