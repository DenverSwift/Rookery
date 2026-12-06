import { Chess, type PieceSymbol, type Square } from 'chess.js';
import type { Lang, Side } from '../../types/chess';

export interface MoveChipInfo {
  side: Side;
  piece: PieceSymbol;
  from: string;
  to: string;
  san: string;
  isCapture: boolean;
  isCastleShort: boolean;
  isCastleLong: boolean;
  actionLabel: string;
}

const QUIET_ACTION: Record<Lang, Record<PieceSymbol, string>> = {
  ru: {
    p: 'Ход пешкой',
    n: 'Ход конём',
    b: 'Ход слоном',
    r: 'Ход ладьёй',
    q: 'Ход ферзём',
    k: 'Ход королём',
  },
  uk: {
    p: 'Хід пішаком',
    n: 'Хід конем',
    b: 'Хід слоном',
    r: 'Хід турою',
    q: 'Хід ферзем',
    k: 'Хід королем',
  },
  en: {
    p: 'Pawn move',
    n: 'Knight move',
    b: 'Bishop move',
    r: 'Rook move',
    q: 'Queen move',
    k: 'King move',
  },
};

const CAPTURE_ACTION: Record<Lang, Record<PieceSymbol, string>> = {
  ru: {
    p: 'Пешка берёт',
    n: 'Конь берёт',
    b: 'Слон берёт',
    r: 'Ладья берёт',
    q: 'Ферзь берёт',
    k: 'Король берёт',
  },
  uk: {
    p: 'Пішак бʼє',
    n: 'Кінь бʼє',
    b: 'Слон бʼє',
    r: 'Тура бʼє',
    q: 'Ферзь бʼє',
    k: 'Король бʼє',
  },
  en: {
    p: 'Pawn captures',
    n: 'Knight captures',
    b: 'Bishop captures',
    r: 'Rook captures',
    q: 'Queen captures',
    k: 'King captures',
  },
};

/**
 * Parses a UCI move on a given FEN into human-readable move metadata
 * (piece type, side, squares, capture/castling flags, localized action label).
 */
export function describeMoveChip(fen: string, uci: string, lang: Lang): MoveChipInfo | null {
  if (!fen || !uci || uci.length < 4) return null;
  try {
    const chess = new Chess(fen);
    const from = uci.slice(0, 2) as Square;
    const to = uci.slice(2, 4) as Square;
    const promotion = uci.length >= 5 ? uci[4] : undefined;
    const move = chess.move({ from, to, promotion });
    if (!move) return null;

    const side: Side = move.color === 'w' ? 'white' : 'black';
    const isCastleShort = move.flags.includes('k');
    const isCastleLong = move.flags.includes('q');
    const isCapture = Boolean(move.captured);

    let actionLabel: string;
    if (isCastleShort) {
      actionLabel =
        lang === 'ru'
          ? 'Короткая рокировка'
          : lang === 'uk'
            ? 'Коротка рокіровка'
            : 'Kingside castle';
    } else if (isCastleLong) {
      actionLabel =
        lang === 'ru'
          ? 'Длинная рокировка'
          : lang === 'uk'
            ? 'Довга рокіровка'
            : 'Queenside castle';
    } else if (isCapture) {
      actionLabel = CAPTURE_ACTION[lang][move.piece];
    } else {
      actionLabel = QUIET_ACTION[lang][move.piece];
    }

    return {
      side,
      piece: move.piece,
      from: move.from,
      to: move.to,
      san: move.san,
      isCapture,
      isCastleShort,
      isCastleLong,
      actionLabel,
    };
  } catch {
    return null;
  }
}

/**
 * Crisp pixel-aligned geometric chess piece silhouettes (24x24) for compact inline pills.
 */
export function PieceGlyph({ piece, size = 14 }: { piece: PieceSymbol; size?: number }) {
  switch (piece) {
    case 'p':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
          <circle cx="12" cy="7" r="3.6" />
          <path d="M9.5 11.4h5l1.5 5.4H8l1.5-5.4z" />
          <rect x="6" y="18.2" width="12" height="2.8" rx="1.4" />
        </svg>
      );
    case 'n':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
          <path d="M8.5 17.2c.2-2.6 1.8-4.1 3.3-5.2-1.1.3-2.6.5-3.8.2-.9-.2-1.5-1-1.3-2 .3-1.6 1.8-3.5 3.6-4.9l.5-2.1 2.2 1.2c3.2.5 5.1 3.1 5.1 6.7 0 2.4-.7 4.4-1.5 6.1H8.5z" />
          <rect x="6" y="18.2" width="12" height="2.8" rx="1.4" />
        </svg>
      );
    case 'b':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
          <circle cx="12" cy="4.2" r="1.7" />
          <path d="M12 6.5c-2.7 1.7-4.4 4.4-4.4 7.1 0 1.6.7 2.8 1.6 3.6h5.6c.9-.8 1.6-2 1.6-3.6 0-2.7-1.7-5.4-4.4-7.1zm-.8 3.6h1.6v2.2h1.6v1.4h-1.6v1.8h-1.6v-1.8H9.6v-1.4h1.6v-2.2z" />
          <rect x="6" y="18.2" width="12" height="2.8" rx="1.4" />
        </svg>
      );
    case 'r':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
          <path d="M6.5 4.5h2.6v2.2h1.6V4.5h2.6v2.2h1.6V4.5h2.6v4.6l-1.5 1.3v6.8H8v-6.8L6.5 9.1V4.5z" />
          <rect x="6" y="18.2" width="12" height="2.8" rx="1.4" />
        </svg>
      );
    case 'q':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
          <circle cx="5" cy="7.5" r="1.4" />
          <circle cx="9.5" cy="5.5" r="1.5" />
          <circle cx="14.5" cy="5.5" r="1.5" />
          <circle cx="19" cy="7.5" r="1.4" />
          <path d="M5.5 9.5l3.1 4.2L9.8 7.6 12 13l2.2-5.4 1.2 6.1 3.1-4.2-1.8 7.7H7.3L5.5 9.5z" />
          <rect x="6" y="18.2" width="12" height="2.8" rx="1.4" />
        </svg>
      );
    case 'k':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
          <path d="M11 2h2v2.4h2.2v2H13v1.8c2.8.45 5.2 2.35 5.2 5.05 0 2.1-1.3 3.75-2.85 4.75H8.65C7.1 17 5.8 15.35 5.8 13.25c0-2.7 2.4-4.6 5.2-5.05V6.4H8.8v-2H11V2z" />
          <rect x="6" y="18.2" width="12" height="2.8" rx="1.4" />
        </svg>
      );
  }
}

interface InlineMovePillProps {
  fen: string;
  uci: string;
  lang: Lang;
  tone?: 'default' | 'danger';
  /** True when the arrow has been pinned ON by clicking */
  pinned?: boolean;
  /** Called on mouse enter/leave to show temporary hover arrow on the board */
  onHoverMove?: (move: { from: string; to: string } | null) => void;
  /** Called on click to pin/unpin the arrow on the board */
  onTogglePin?: (from: string, to: string) => void;
  className?: string;
}

/**
 * Compact inline move pill embedded directly in coach copy: `[piece icon] e2→e4` (or `c5×d4` / `O-O`).
 * Hover previews the arrow on the chessboard; click pins/unpins it.
 * Strictly adheres to docs/DESIGN_SYSTEM.md (solid opaque surfaces, zero 1px hairline borders).
 */
export function InlineMovePill({
  fen,
  uci,
  lang,
  tone = 'default',
  pinned = false,
  onHoverMove,
  onTogglePin,
  className = '',
}: InlineMovePillProps) {
  const info = describeMoveChip(fen, uci, lang);
  if (!info) return null;

  const isInteractive = Boolean(onHoverMove || onTogglePin);
  const isDanger = tone === 'danger';

  const pillCls = isDanger
    ? pinned
      ? 'bg-[#fa412d] text-white border-2 border-[#ff8b7e]'
      : 'bg-[#46272c] text-[#ffd0ca] border-2 border-transparent hover:bg-[#572f36]'
    : pinned
      ? 'bg-[#223225] text-[#c3f593] border-2 border-[#81b64c]'
      : 'bg-[#2e3442] text-white border-2 border-transparent hover:bg-[#3a4254]';

  const pieceTileCls =
    info.side === 'white'
      ? 'bg-[#f7f9fc] text-[#1e2430]'
      : 'bg-[#161922] text-[#e8eef7]';

  const body = (
    <>
      <span
        className={`inline-flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-[5px] ${pieceTileCls}`}
        aria-hidden="true"
      >
        <PieceGlyph piece={info.piece} size={13} />
      </span>
      {info.isCastleShort || info.isCastleLong ? (
        <span className="font-mono text-[13px] font-black leading-none">{info.san}</span>
      ) : (
        <span className="inline-flex items-center gap-0.5 font-mono text-[13px] font-black leading-none">
          <span>{info.from}</span>
          <span className={info.isCapture ? 'text-[#ffa459]' : isDanger ? 'text-[#ff9f94]' : 'text-[#81b64c]'}>
            {info.isCapture ? '×' : '→'}
          </span>
          <span>{info.to}</span>
        </span>
      )}
    </>
  );

  if (!isInteractive) {
    return (
      <span
        className={`inline-flex items-center gap-1.5 rounded-lg px-2 py-0.5 align-middle ${pillCls} ${className}`}
        title={`${info.actionLabel} (${info.san})`}
      >
        {body}
      </span>
    );
  }

  return (
    <button
      type="button"
      onMouseEnter={() => onHoverMove?.({ from: info.from, to: info.to })}
      onMouseLeave={() => onHoverMove?.(null)}
      onClick={() => onTogglePin?.(info.from, info.to)}
      title={`${info.actionLabel} (${info.san})`}
      className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-2 py-0.5 align-middle transition ${pillCls} ${className}`}
    >
      {body}
    </button>
  );
}
