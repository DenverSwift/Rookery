import type { MaterialPiece, CapturedGroup } from '../../utils/materialBalance';
import type { Side } from '../../types/chess';

interface MaterialBarProps {
  /** Which side owns this strip (displays the OPPONENT's pieces that this side captured!) */
  side: Side;
  captured: CapturedGroup[];
  advantage: number;
  position: 'top' | 'bottom';
}

function CapturedPieceIcon({ piece, pieceColor }: { piece: MaterialPiece; pieceColor: Side }) {
  const isWhitePiece = pieceColor === 'white';
  const fill = isWhitePiece ? '#eff2f6' : '#353b47';
  const stroke = isWhitePiece ? '#191d24' : '#8590a3';
  const strokeWidth = isWhitePiece ? 1.5 : 1.15;

  const common = {
    width: 18,
    height: 18,
    viewBox: '0 0 24 24',
    fill,
    stroke,
    strokeWidth,
    strokeLinejoin: 'round' as const,
    style: { paintOrder: 'stroke fill' as const },
    'aria-hidden': true as const,
  };

  switch (piece) {
    case 'p':
      return (
        <svg {...common}>
          <path d="M12 4.6a3.3 3.3 0 1 1 0 6.6 3.3 3.3 0 0 1 0-6.6zm-2.3 7.1h4.6l1.6 5.5H8.1l1.6-5.5zM6.5 18.2h11a1.3 1.3 0 0 1 0 2.6h-11a1.3 1.3 0 0 1 0-2.6z" />
        </svg>
      );
    case 'n':
      return (
        <svg {...common}>
          <path d="M8.5 17.2c.2-2.6 1.8-4.1 3.3-5.2-1.1.3-2.6.5-3.8.2-.9-.2-1.5-1-1.3-2 .3-1.6 1.8-3.5 3.6-4.9l.5-2.1 2.2 1.2c3.2.5 5.1 3.1 5.1 6.7 0 2.4-.7 4.4-1.5 6.1H8.5zm-2 1h11a1.3 1.3 0 0 1 0 2.6h-11a1.3 1.3 0 0 1 0-2.6z" />
        </svg>
      );
    case 'b':
      return (
        <svg {...common}>
          <path d="M12 2.8a1.6 1.6 0 1 1 0 3.2 1.6 1.6 0 0 1 0-3.2zm0 3.9c-2.7 1.6-4.3 4.3-4.3 6.9 0 1.6.7 2.8 1.6 3.6h5.4c.9-.8 1.6-2 1.6-3.6 0-2.6-1.6-5.3-4.3-6.9zM6.5 18.2h11a1.3 1.3 0 0 1 0 2.6h-11a1.3 1.3 0 0 1 0-2.6z" />
        </svg>
      );
    case 'r':
      return (
        <svg {...common}>
          <path d="M6.8 4.6h2.4v2.1h1.6V4.6h2.4v2.1h1.6V4.6h2.4v4.4l-1.4 1.3v6.9H8.2v-6.9L6.8 9V4.6zm-.3 13.6h11a1.3 1.3 0 0 1 0 2.6h-11a1.3 1.3 0 0 1 0-2.6z" />
        </svg>
      );
    case 'q':
      return (
        <svg {...common}>
          <path d="M5.4 9.2l3.1 4.1 1.3-5.8L12 12.8l2.2-5.3 1.3 5.8 3.1-4.1-1.8 8H7.2l-1.8-8zm1.1 9h11a1.3 1.3 0 0 1 0 2.6h-11a1.3 1.3 0 0 1 0-2.6z" />
          <circle cx="5.1" cy="7.4" r="1.35" />
          <circle cx="9.6" cy="5.5" r="1.4" />
          <circle cx="14.4" cy="5.5" r="1.4" />
          <circle cx="18.9" cy="7.4" r="1.35" />
        </svg>
      );
  }
}

/**
 * Pure Chess.com-style captured pieces & material advantage strip:
 * Shows ONLY overlapping silhouettes of captured enemy pieces (in their actual piece color)
 * plus `+N` for the side ahead in material — zero redundant text labels.
 */
export function MaterialBar({ side, captured, advantage, position }: MaterialBarProps) {
  const capturedPieceColor: Side = side === 'white' ? 'black' : 'white';

  return (
    <div
      className={`flex h-[22px] w-full items-center gap-1.5 px-0.5 select-none ${
        position === 'top' ? 'mb-1.5' : 'mt-1.5'
      }`}
      aria-label={advantage > 0 ? `+${advantage}` : undefined}
    >
      {captured.length > 0 && (
        <div className="flex min-w-0 items-center gap-1.5 overflow-hidden">
          {captured.map((grp) => (
            <span key={grp.piece} className="inline-flex items-center">
              {Array.from({ length: grp.count }, (_, idx) => (
                <span key={idx} className={idx > 0 ? '-ml-[7px] inline-flex' : 'inline-flex'}>
                  <CapturedPieceIcon piece={grp.piece} pieceColor={capturedPieceColor} />
                </span>
              ))}
            </span>
          ))}
        </div>
      )}

      {advantage > 0 && (
        <span className="shrink-0 text-[13px] font-semibold leading-none text-[#9aa5b6]">
          +{advantage}
        </span>
      )}
    </div>
  );
}
