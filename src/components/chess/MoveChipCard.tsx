import { Chess, type PieceSymbol, type Square } from 'chess.js';
import { pieceCodeToAsset } from '../../utils/chessHelpers';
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
 * Renders the exact same volumetric Maestro chess piece asset used on the board
 * so every move badge, PGN strip, list tree, graph node, and coach chip stays 100% visually consistent.
 */
export function PieceGlyph({
  piece,
  side = 'white',
  size = 18,
  className = '',
}: {
  piece: PieceSymbol;
  side?: Side;
  size?: number;
  className?: string;
}) {
  const code = `${side === 'black' ? 'b' : 'w'}${piece.toUpperCase()}`;
  return (
    <img
      src={pieceCodeToAsset(code)}
      width={size}
      height={size}
      alt=""
      aria-hidden="true"
      draggable={false}
      className={`inline-block shrink-0 select-none object-contain ${
        side === 'black' ? 'brightness-[1.18] drop-shadow-[0_0_1px_rgba(255,255,255,0.65)]' : ''
      } ${className}`}
      style={{ width: size, height: size }}
    />
  );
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
      ? 'bg-[#fbeeed] text-[#84241a] ring-inset ring-1 ring-[#d9534f]'
      : 'bg-[#352428] text-[#f7cbc5] hover:bg-[#442d33]'
    : pinned
      ? 'bg-[#253629] text-[#c7f0a2] ring-inset ring-1 ring-[#81b64c]'
      : 'bg-[#2a3140] text-[#e5ecf6] hover:bg-[#364054]';

  const body = (
    <>
      <PieceGlyph piece={info.piece} side={info.side} size={16} />
      {info.isCastleShort || info.isCastleLong ? (
        <span className="font-mono text-[12.5px] font-bold leading-none">{info.san}</span>
      ) : (
        <span className="inline-flex items-center gap-0.5 font-mono text-[12.5px] font-bold leading-none">
          <span>{info.from}</span>
          <span className={info.isCapture ? 'text-[#ffa459]' : isDanger ? 'text-[#ff8375]' : 'text-[#9bd16b]'}>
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
        className={`inline-flex items-center gap-1 rounded-[6px] px-1.5 py-[3px] align-middle ${pillCls} ${className}`}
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
      className={`inline-flex cursor-pointer items-center gap-1 rounded-[6px] px-1.5 py-[3px] align-middle transition-colors ${pillCls} ${className}`}
    >
      {body}
    </button>
  );
}
