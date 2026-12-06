import { memo, useMemo } from 'react';
import { parseFenBoard, pieceCodeToAsset } from '../../utils/chessHelpers';
import type { Side } from '../../types/chess';

interface MiniBoardProps {
  fen: string;
  orientation?: Side;
  size?: number;
  fluid?: boolean;
  className?: string;
}

export const MiniBoard = memo(function MiniBoard({
  fen,
  orientation = 'white',
  size = 76,
  fluid = false,
  className = '',
}: MiniBoardProps) {
  const matrix = useMemo(() => parseFenBoard(fen), [fen]);
  const flipped = orientation === 'black';

  return (
    <div
      className={`grid shrink-0 grid-cols-8 grid-rows-8 overflow-hidden rounded-lg shadow-md ${
        fluid ? 'aspect-square w-full' : ''
      } ${className}`}
      style={fluid ? undefined : { width: size, height: size }}
      aria-hidden="true"
    >
      {Array.from({ length: 64 }, (_, idx) => {
        const displayRow = Math.floor(idx / 8);
        const displayCol = idx % 8;
        const r = flipped ? 7 - displayRow : displayRow;
        const c = flipped ? 7 - displayCol : displayCol;
        const isLight = (r + c) % 2 === 0;
        const piece = matrix[r]?.[c] ?? null;

        return (
          <div
            key={idx}
            className="flex items-center justify-center"
            style={{ backgroundColor: isLight ? '#ebecd0' : '#739552' }}
          >
            {piece && (
              <img
                src={pieceCodeToAsset(piece)}
                alt=""
                draggable={false}
                loading="lazy"
                className="h-[92%] w-[92%] select-none object-contain"
              />
            )}
          </div>
        );
      })}
    </div>
  );
});
