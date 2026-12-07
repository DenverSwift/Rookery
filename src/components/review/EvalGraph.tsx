import { memo, useMemo, useRef } from 'react';
import { RATING_META } from '../chess/MoveRatingBadge';
import type { ReviewedMove } from '../../types/chess';

interface EvalGraphProps {
  moves: ReviewedMove[];
  completedPlies: number;
  currentPly: number;
  onSelectPly: (ply: number) => void;
}

const NOTABLE_RATINGS = new Set(['brilliant', 'great', 'mistake', 'miss', 'blunder']);

/**
 * Interactive Chess.com-style SVG win-probability chart across all plies.
 * Click or drag horizontally to scrub cleanly to any move in the game.
 */
export const EvalGraph = memo(function EvalGraph({
  moves,
  completedPlies,
  currentPly,
  onSelectPly,
}: EvalGraphProps) {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const draggingRef = useRef(false);

  const width = 440;
  const height = 84;
  const totalPlies = Math.max(1, moves.length);

  const { areaPath, linePath, markers, analyzedWidth } = useMemo(() => {
    const pts: Array<{ x: number; y: number; ply: number }> = [{ x: 0, y: height / 2, ply: 0 }];
    const dots: Array<{ x: number; y: number; color: string; ply: number }> = [];

    const maxIdx = Math.min(completedPlies, moves.length);
    for (let i = 0; i < maxIdx; i++) {
      const m = moves[i];
      const x = ((i + 1) / totalPlies) * width;
      const winWhite = Math.max(2, Math.min(98, m.winAfterWhite));
      const y = height - (winWhite / 100) * height;
      pts.push({ x, y, ply: m.ply });

      if (m.rating && NOTABLE_RATINGS.has(m.rating)) {
        dots.push({
          x,
          y,
          color: RATING_META[m.rating].bg,
          ply: m.ply,
        });
      }
    }

    const lastX = pts[pts.length - 1]?.x ?? 0;
    const lp = pts.map((p, idx) => `${idx === 0 ? 'M' : 'L'}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
    const ap =
      pts.length > 1
        ? `${lp} L${lastX.toFixed(1)},${height} L0,${height} Z`
        : `M0,${height / 2} L0,${height} Z`;

    return {
      areaPath: ap,
      linePath: lp,
      markers: dots,
      analyzedWidth: lastX,
    };
  }, [completedPlies, moves, totalPlies]);

  const scrubFromClientX = (clientX: number) => {
    const el = svgRef.current;
    if (!el || moves.length === 0) return;
    const rect = el.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / Math.max(1, rect.width)));
    const ply = Math.round(ratio * moves.length);
    onSelectPly(ply);
  };

  const activeX = (Math.max(0, Math.min(currentPly, moves.length)) / totalPlies) * width;
  const activeMove = currentPly > 0 ? moves[currentPly - 1] : null;
  const activeWin = activeMove && currentPly <= completedPlies ? activeMove.winAfterWhite : 50;
  const activeY = height - (Math.max(2, Math.min(98, activeWin)) / 100) * height;

  return (
    <div className="relative overflow-hidden rounded-xl bg-[#161921] select-none">
      <svg
        ref={svgRef}
        viewBox={`0 0 ${width} ${height}`}
        preserveAspectRatio="none"
        className="block h-[84px] w-full cursor-pointer touch-none"
        onPointerDown={(e) => {
          draggingRef.current = true;
          e.currentTarget.setPointerCapture(e.pointerId);
          scrubFromClientX(e.clientX);
        }}
        onPointerMove={(e) => {
          if (draggingRef.current) scrubFromClientX(e.clientX);
        }}
        onPointerUp={() => {
          draggingRef.current = false;
        }}
        onPointerCancel={() => {
          draggingRef.current = false;
        }}
        role="slider"
        aria-label="Advantage graph"
        aria-valuemin={0}
        aria-valuemax={moves.length}
        aria-valuenow={currentPly}
      >
        {/* Black advantage backdrop */}
        <rect x="0" y="0" width={width} height={height} fill="#1b1f27" />

        {/* Unanalyzed tail indicator */}
        {completedPlies < moves.length && (
          <rect
            x={analyzedWidth}
            y="0"
            width={Math.max(0, width - analyzedWidth)}
            height={height}
            fill="#14171f"
          />
        )}

        {/* White advantage fill */}
        <path d={areaPath} fill="#e5e9f0" opacity="0.88" />

        {/* 50/50 equilibrium midline */}
        <line
          x1="0"
          y1={height / 2}
          x2={width}
          y2={height / 2}
          stroke="#64748b"
          strokeOpacity="0.45"
          strokeWidth="1"
          strokeDasharray="3 3"
        />

        {/* Crisp evaluation stroke */}
        <path d={linePath} fill="none" stroke="#94a3b8" strokeWidth="1.5" />

        {/* Key moment dots (brilliant / great / mistake / miss / blunder) */}
        {markers.map((dot) => (
          <circle
            key={dot.ply}
            cx={dot.x}
            cy={dot.y}
            r={dot.ply === currentPly ? 4.4 : 3.1}
            fill={dot.color}
            stroke="#161921"
            strokeWidth="1.2"
          />
        ))}

        {/* Current ply cursor line & dot */}
        <line x1={activeX} y1="0" x2={activeX} y2={height} stroke="#81b64c" strokeWidth="2" />
        <circle cx={activeX} cy={activeY} r="4.2" fill="#81b64c" stroke="#161921" strokeWidth="1.6" />
      </svg>
    </div>
  );
});
