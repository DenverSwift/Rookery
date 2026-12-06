import { Chess, type PieceSymbol, type Square } from 'chess.js';
import { ArrowRight, Crosshair, Swords } from 'lucide-react';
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
 * Crisp pixel-aligned geometric chess piece silhouettes (24x24) for compact UI cards.
 * Never uses downscaled board SVGs (per docs/DESIGN_SYSTEM.md).
 */
export function PieceGlyph({ piece, size = 18 }: { piece: PieceSymbol; size?: number }) {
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

interface MoveChipCardProps {
  fen: string;
  uci: string;
  lang: Lang;
  /** Optional prefix caption like "Ход в этой ветке" or "Ответ соперника" */
  caption?: string;
  /** Visual variant strictly using Rookery's borderless opaque tonal surfaces */
  tone?: 'default' | 'danger';
  /** Whether the board arrow for this move is currently active */
  arrowActive?: boolean;
  /** Click handler to draw/toggle this move's arrow directly on the chessboard */
  onToggleArrow?: (from: string, to: string) => void;
}

/**
 * Human-readable visual move card with crisp piece glyph, explicit from->to / capture trajectory,
 * and 1-click board arrow preview. Strictly adheres to docs/DESIGN_SYSTEM.md (no 1px hairline borders).
 */
export function MoveChipCard({
  fen,
  uci,
  lang,
  caption,
  tone = 'default',
  arrowActive = false,
  onToggleArrow,
}: MoveChipCardProps) {
  const info = describeMoveChip(fen, uci, lang);
  if (!info) return null;

  const isClickable = Boolean(onToggleArrow);
  const isDanger = tone === 'danger';
  const showHintTooltip =
    lang === 'ru'
      ? arrowActive
        ? 'Скрыть стрелку'
        : 'Показать стрелку на доске'
      : lang === 'uk'
        ? arrowActive
          ? 'Сховати стрілку'
          : 'Показати стрілку на дошці'
        : arrowActive
          ? 'Hide arrow'
          : 'Show arrow on board';

  const containerCls = isDanger
    ? arrowActive
      ? 'bg-[#46272c] border-2 border-[#fa412d]'
      : 'bg-[#362226] border-2 border-transparent hover:bg-[#41282d]'
    : arrowActive
      ? 'bg-[#223225] border-2 border-[#81b64c]'
      : 'bg-[#242934] border-2 border-transparent hover:bg-[#2e3442]';

  const badgeTileCls =
    info.side === 'white'
      ? 'bg-[#f7f9fc] text-[#1e2430] shadow-[0_2px_0_#b7c0cf]'
      : 'bg-[#161922] text-[#e8eef7] shadow-[0_2px_0_#0b0d12]';

  const content = (
    <>
      <div className="flex min-w-0 items-center gap-3">
        {/* Tactile Piece Tile */}
        <span
          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${badgeTileCls}`}
          aria-hidden="true"
        >
          <PieceGlyph piece={info.piece} size={20} />
        </span>

        {/* Visual Move Trajectory + Human Action Label */}
        <div className="min-w-0 flex-1 text-left">
          <div className="flex items-center gap-1.5">
            {info.isCastleShort || info.isCastleLong ? (
              <span className="rounded-md bg-[#1b1f27] px-2 py-0.5 font-mono text-[14px] font-black text-white">
                {info.san}
              </span>
            ) : (
              <>
                <span className="rounded-md bg-[#1b1f27] px-1.5 py-0.5 font-mono text-[13.5px] font-black text-[#dce4f0]">
                  {info.from}
                </span>
                {info.isCapture ? (
                  <Swords className="h-3.5 w-3.5 shrink-0 text-[#ffa459]" strokeWidth={2.6} />
                ) : (
                  <ArrowRight className="h-3.5 w-3.5 shrink-0 text-[#81b64c]" strokeWidth={2.8} />
                )}
                <span className="rounded-md bg-[#1b1f27] px-1.5 py-0.5 font-mono text-[13.5px] font-black text-white">
                  {info.to}
                </span>
              </>
            )}
          </div>
          <p
            className={`mt-0.5 truncate text-xs font-extrabold ${
              isDanger ? 'text-[#ffb3aa]' : 'text-[#98a4b8]'
            }`}
          >
            {caption ? `${caption} · ${info.actionLabel}` : info.actionLabel}
          </p>
        </div>
      </div>

      {/* Right SAN Pill + Board Arrow Indicator */}
      <div className="flex shrink-0 items-center gap-2">
        <span
          className={`rounded-lg px-2.5 py-1 font-mono text-xs font-black ${
            isDanger
              ? 'bg-[#fa412d] text-white'
              : arrowActive
                ? 'bg-[#81b64c] text-white'
                : 'bg-[#1b1f27] text-[#c8d2e3]'
          }`}
        >
          {info.san}
        </span>

        {isClickable && (
          <span
            className={`flex h-7 w-7 items-center justify-center rounded-lg transition ${
              arrowActive
                ? isDanger
                  ? 'bg-[#fa412d] text-white'
                  : 'bg-[#81b64c] text-white'
                : isDanger
                  ? 'bg-[#482a2f] text-[#ffb3aa]'
                  : 'bg-[#2e3442] text-[#b0ec74]'
            }`}
            title={showHintTooltip}
          >
            <Crosshair className="h-3.5 w-3.5" strokeWidth={2.6} />
          </span>
        )}
      </div>
    </>
  );

  if (!isClickable) {
    return (
      <div className={`flex w-full items-center justify-between gap-2.5 rounded-xl px-3 py-2.5 ${containerCls}`}>
        {content}
      </div>
    );
  }

  return (
    <button
      type="button"
      onClick={() => onToggleArrow?.(info.from, info.to)}
      title={showHintTooltip}
      className={`flex w-full cursor-pointer items-center justify-between gap-2.5 rounded-xl px-3 py-2.5 transition ${containerCls}`}
    >
      {content}
    </button>
  );
}
