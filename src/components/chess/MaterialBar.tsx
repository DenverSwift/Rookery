import { PieceGlyph } from './MoveChipCard';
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
  return <PieceGlyph piece={piece} side={pieceColor} size={19} />;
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
