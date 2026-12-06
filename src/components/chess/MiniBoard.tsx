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

/**
 * High-performance miniature chessboard using a single CSS conic-gradient checkerboard
 * + only occupied piece overlays (cuts ~64 square DOM nodes per card to 0 for 60fps scrolling).
 */
export const MiniBoard = memo(function MiniBoard({
  fen,
  orientation = 'white',
  size = 76,
  fluid = false,
  className = '',
}: MiniBoardProps) {
  const pieces = useMemo(() => {
    const matrix = parseFenBoard(fen);
    const flipped = orientation === 'black';
    const items: Array<{ key: string; code: string; topPct: number; leftPct: number }> = [];
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const code = matrix[r]?.[c];
        if (!code) continue;
        const displayRow = flipped ? 7 - r : r;
        const displayCol = flipped ? 7 - c : c;
        items.push({
          key: `${r}-${c}-${code}`,
          code,
          topPct: displayRow * 12.5,
          leftPct: displayCol * 12.5,
        });
      }
    }
    return items;
  }, [fen, orientation]);

  return (
    <div
      className={`relative shrink-0 overflow-hidden rounded-lg shadow-md ${
        fluid ? 'aspect-square w-full' : ''
      } ${className}`}
      style={{
        ...(fluid ? undefined : { width: size, height: size }),
        backgroundColor: '#ebecd0',
        backgroundImage:
          'conic-gradient(#739552 90deg, #ebecd0 90deg 180deg, #739552 180deg 270deg, #ebecd0 270deg)',
        backgroundSize: '25% 25%',
        contain: 'strict',
      }}
      aria-hidden="true"
    >
      {pieces.map((p) => (
        <img
          key={p.key}
          src={pieceCodeToAsset(p.code)}
          alt=""
          draggable={false}
          loading="lazy"
          decoding="async"
          className="pointer-events-none absolute select-none object-contain p-[0.5px]"
          style={{
            width: '12.5%',
            height: '12.5%',
            top: `${p.topPct}%`,
            left: `${p.leftPct}%`,
          }}
        />
      ))}
    </div>
  );
});
