import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Chess, type Square } from 'chess.js';
import {
  coordsToSquare,
  FILES,
  INITIAL_FEN,
  parseFenBoard,
  pieceCodeToAsset,
  squareToCoords,
} from '../../utils/chessHelpers';
import { MoveRatingBadge, RATING_META } from './MoveRatingBadge';
import { MaterialBar } from './MaterialBar';
import { computeMaterialBalance } from '../../utils/materialBalance';
import type { MoveRating, Side } from '../../types/chess';

export interface BoardArrow {
  from: string;
  to: string;
  color?: string;
}

interface ChessBoardProps {
  fen: string;
  orientation?: Side;
  interactive?: boolean;
  lastMove?: { from: string; to: string } | null;
  moveRating?: { square: string; rating: MoveRating } | null;
  arrows?: BoardArrow[];
  hintSquare?: string | null;
  /** Show Chess.com-style captured pieces & material advantage bars above/below the board (default: true) */
  showMaterial?: boolean;
  onMove?: (from: string, to: string, promotion?: string) => boolean | void;
  className?: string;
}

interface DragState {
  from: string;
  piece: string;
  clientX: number;
  clientY: number;
  moved: boolean;
}

interface CapturedGhost {
  id: number;
  piece: string;
  displayRow: number;
  displayCol: number;
}

export function ChessBoard({
  fen,
  orientation = 'white',
  interactive = true,
  lastMove = null,
  moveRating = null,
  arrows = [],
  hintSquare = null,
  showMaterial = true,
  onMove,
  className = '',
}: ChessBoardProps) {
  const boardRef = useRef<HTMLDivElement | null>(null);
  const pieceImgRefs = useRef<Map<string, HTMLImageElement>>(new Map());
  const prevBoardRef = useRef<{ fen: string; matrix: (string | null)[][] } | null>(null);
  const justDraggedRef = useRef<{ from: string; to: string; ts: number } | null>(null);
  const ghostIdRef = useRef(1);

  const [selectedSquare, setSelectedSquare] = useState<string | null>(null);
  const [dragState, setDragState] = useState<DragState | null>(null);
  const [pendingPromo, setPendingPromo] = useState<{ from: string; to: string; color: 'w' | 'b' } | null>(null);
  const [capturedGhosts, setCapturedGhosts] = useState<CapturedGhost[]>([]);

  const safeFen = fen || INITIAL_FEN;
  const flipped = orientation === 'black';

  const { chess, matrix, inCheckKingSquare } = useMemo(() => {
    let instance: Chess;
    try {
      instance = new Chess(safeFen);
    } catch {
      instance = new Chess();
    }
    const mat = parseFenBoard(instance.fen());
    let checkSq: string | null = null;
    if (instance.inCheck()) {
      const targetKing = instance.turn() === 'w' ? 'wK' : 'bK';
      for (let r = 0; r < 8; r++) {
        for (let c = 0; c < 8; c++) {
          if (mat[r][c] === targetKing) {
            checkSq = coordsToSquare(r, c);
          }
        }
      }
    }
    return { chess: instance, matrix: mat, inCheckKingSquare: checkSq };
  }, [safeFen]);

  // Smooth Chess.com-style GPU FLIP animation whenever the position advances/reverts by a single move
  useLayoutEffect(() => {
    const prev = prevBoardRef.current;
    prevBoardRef.current = { fen: safeFen, matrix };
    if (!prev || prev.fen === safeFen) return;

    const removed: Array<{ piece: string; r: number; c: number }> = [];
    const added: Array<{ piece: string; r: number; c: number }> = [];

    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const before = prev.matrix[r]?.[c] ?? null;
        const after = matrix[r]?.[c] ?? null;
        if (before !== after) {
          if (before) removed.push({ piece: before, r, c });
          if (after) added.push({ piece: after, r, c });
        }
      }
    }

    // Only animate real single moves (1 normal/capture/promotion move or 2 pieces for castling)
    if (added.length === 0 || added.length > 2 || removed.length > 3) return;

    const usedRemoved = new Set<number>();
    const transitions: Array<{ fromR: number; fromC: number; toR: number; toC: number; piece: string }> = [];

    for (const add of added) {
      // Exact piece match first
      let matchIdx = removed.findIndex((rem, idx) => !usedRemoved.has(idx) && rem.piece === add.piece);
      // Promotion fallback: pawn of same color disappearing from rank 2/7
      if (matchIdx === -1) {
        const pawnCode = `${add.piece[0]}P`;
        matchIdx = removed.findIndex(
          (rem, idx) => !usedRemoved.has(idx) && rem.piece === pawnCode && (rem.r === 1 || rem.r === 6),
        );
      }
      if (matchIdx !== -1) {
        usedRemoved.add(matchIdx);
        const rem = removed[matchIdx];
        transitions.push({
          fromR: rem.r,
          fromC: rem.c,
          toR: add.r,
          toC: add.c,
          piece: add.piece,
        });
      }
    }

    if (!transitions.length) return;

    // Fade out captured opponent piece smoothly while attacker glides in
    const newGhosts: CapturedGhost[] = [];
    removed.forEach((rem, idx) => {
      if (!usedRemoved.has(idx)) {
        newGhosts.push({
          id: ghostIdRef.current++,
          piece: rem.piece,
          displayRow: flipped ? 7 - rem.r : rem.r,
          displayCol: flipped ? 7 - rem.c : rem.c,
        });
      }
    });
    if (newGhosts.length) {
      setCapturedGhosts(newGhosts);
    }

    const recentDrag = justDraggedRef.current;
    const isFreshDrag = recentDrag && Date.now() - recentDrag.ts < 350;
    const timers: number[] = [];

    for (const tr of transitions) {
      const fromSq = coordsToSquare(tr.fromR, tr.fromC);
      const toSq = coordsToSquare(tr.toR, tr.toC);
      // Skip sliding animation for the piece the user just physically dropped via pointer drag
      if (isFreshDrag && recentDrag.from === fromSq && recentDrag.to === toSq) {
        continue;
      }

      const img = pieceImgRefs.current.get(toSq);
      if (!img) continue;

      const fromDisplayRow = flipped ? 7 - tr.fromR : tr.fromR;
      const fromDisplayCol = flipped ? 7 - tr.fromC : tr.fromC;
      const toDisplayRow = flipped ? 7 - tr.toR : tr.toR;
      const toDisplayCol = flipped ? 7 - tr.toC : tr.toC;

      // Piece image is 88% of square size, so 1 square = (100 / 0.88)% of image width
      const dxPct = ((fromDisplayCol - toDisplayCol) * 100) / 0.88;
      const dyPct = ((fromDisplayRow - toDisplayRow) * 100) / 0.88;

      img.style.transition = 'none';
      img.style.transform = `translate3d(${dxPct}%, ${dyPct}%, 0)`;
      img.style.zIndex = '25';
      // Commit start transform before paint
      void img.getBoundingClientRect();

      img.style.transition = 'transform 210ms cubic-bezier(0.22, 1, 0.36, 1)';
      img.style.transform = 'translate3d(0, 0, 0)';

      const timer = window.setTimeout(() => {
        img.style.transition = '';
        img.style.transform = '';
        img.style.zIndex = '';
      }, 235);
      timers.push(timer);
    }

    return () => {
      timers.forEach((id) => window.clearTimeout(id));
    };
  }, [flipped, matrix, safeFen]);

  // Clear captured piece fade-out ghosts after animation finishes
  useEffect(() => {
    if (!capturedGhosts.length) return;
    const id = window.setTimeout(() => setCapturedGhosts([]), 190);
    return () => window.clearTimeout(id);
  }, [capturedGhosts]);

  const legalTargets = useMemo(() => {
    const activeFrom = dragState?.from ?? selectedSquare;
    if (!interactive || !activeFrom) return new Map<string, { isCapture: boolean; isPromo: boolean }>();
    const map = new Map<string, { isCapture: boolean; isPromo: boolean }>();
    try {
      const moves = chess.moves({ square: activeFrom as Square, verbose: true });
      for (const m of moves) {
        map.set(m.to, {
          isCapture: Boolean(m.captured),
          isPromo: Boolean(m.promotion),
        });
      }
    } catch {
      /* invalid square */
    }
    return map;
  }, [chess, dragState?.from, interactive, selectedSquare]);

  const getSquareFromPointer = useCallback(
    (clientX: number, clientY: number): string | null => {
      const rect = boardRef.current?.getBoundingClientRect();
      if (!rect || rect.width <= 0 || rect.height <= 0) return null;
      const relX = clientX - rect.left;
      const relY = clientY - rect.top;
      if (relX < 0 || relY < 0 || relX > rect.width || relY > rect.height) return null;
      const displayCol = Math.min(7, Math.max(0, Math.floor((relX / rect.width) * 8)));
      const displayRow = Math.min(7, Math.max(0, Math.floor((relY / rect.height) * 8)));
      const r = flipped ? 7 - displayRow : displayRow;
      const c = flipped ? 7 - displayCol : displayCol;
      return coordsToSquare(r, c);
    },
    [flipped],
  );

  const attemptMove = useCallback(
    (from: string, to: string) => {
      if (!interactive || !onMove || from === to) return false;
      const moves = chess.moves({ square: from as Square, verbose: true });
      const matching = moves.filter((m) => m.to === to);
      if (!matching.length) return false;

      if (matching.some((m) => m.promotion)) {
        setPendingPromo({ from, to, color: chess.turn() });
        setSelectedSquare(null);
        return true;
      }

      setSelectedSquare(null);
      onMove(from, to);
      return true;
    },
    [chess, interactive, onMove],
  );

  const handleSquarePointerDown = (e: React.PointerEvent, square: string, piece: string | null) => {
    if (!interactive || e.button !== 0 || pendingPromo) return;

    // If clicking a legal target of an already selected piece -> execute move immediately
    if (selectedSquare && legalTargets.has(square)) {
      e.preventDefault();
      attemptMove(selectedSquare, square);
      return;
    }

    const turnPrefix = chess.turn(); // 'w' or 'b'
    if (piece && piece.startsWith(turnPrefix)) {
      e.preventDefault();
      setSelectedSquare(square);
      setDragState({
        from: square,
        piece,
        clientX: e.clientX,
        clientY: e.clientY,
        moved: false,
      });
      (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
    } else {
      setSelectedSquare(null);
    }
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!dragState) return;
    const dist = Math.hypot(e.clientX - dragState.clientX, e.clientY - dragState.clientY);
    setDragState((prev) =>
      prev
        ? {
            ...prev,
            clientX: e.clientX,
            clientY: e.clientY,
            moved: prev.moved || dist > 5,
          }
        : null,
    );
  };

  const handlePointerUp = (e: React.PointerEvent) => {
    if (!dragState) return;
    const { from, moved } = dragState;
    setDragState(null);

    if (moved) {
      const dropSq = getSquareFromPointer(e.clientX, e.clientY);
      if (dropSq && dropSq !== from) {
        justDraggedRef.current = { from, to: dropSq, ts: Date.now() };
        const ok = attemptMove(from, dropSq);
        if (!ok) {
          justDraggedRef.current = null;
          setSelectedSquare(null);
        }
      }
    }
  };

  const finishPromotion = (promoPiece: 'q' | 'r' | 'b' | 'n') => {
    if (!pendingPromo || !onMove) return;
    const { from, to } = pendingPromo;
    setPendingPromo(null);
    onMove(from, to, promoPiece);
  };

  const ratingTint = moveRating ? RATING_META[moveRating.rating].squareTint : null;
  const material = useMemo(() => (showMaterial ? computeMaterialBalance(safeFen) : null), [safeFen, showMaterial]);
  const topSide: Side = flipped ? 'white' : 'black';
  const bottomSide: Side = flipped ? 'black' : 'white';

  const boardElement = (
    <div
      ref={boardRef}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={() => setDragState(null)}
      className={`relative aspect-square w-full touch-none select-none rounded-xl shadow-[0_14px_38px_rgba(0,0,0,0.48)] ${className}`}
    >
      <div className="grid h-full w-full grid-cols-8 grid-rows-8 overflow-hidden rounded-xl">
        {Array.from({ length: 64 }, (_, idx) => {
          const displayRow = Math.floor(idx / 8);
          const displayCol = idx % 8;
          const r = flipped ? 7 - displayRow : displayRow;
          const c = flipped ? 7 - displayCol : displayCol;
          const square = coordsToSquare(r, c);
          const isLight = (r + c) % 2 === 0;
          const piece = matrix[r]?.[c] ?? null;

          const isSelected = selectedSquare === square;
          const isLastMove = lastMove?.from === square || lastMove?.to === square;
          const isRatedSquare = moveRating?.square === square;
          const isHintSquare = hintSquare === square;
          const targetInfo = legalTargets.get(square);
          const isCheck = inCheckKingSquare === square;
          const isBeingDragged = dragState?.moved && dragState.from === square;

          let squareBg = isLight ? '#ebecd0' : '#739552';
          if (isLastMove) {
            squareBg = isLight ? '#f5f682' : '#b9ca43';
          }
          if (isSelected) {
            squareBg = isLight ? '#f6f669' : '#baca2b';
          }
          if (isHintSquare) {
            squareBg = isLight ? '#7cb9f8' : '#3c84d6';
          }

          return (
            <div
              key={square}
              data-square={square}
              onPointerDown={(e) => handleSquarePointerDown(e, square, piece)}
              className={`relative flex items-center justify-center ${interactive ? 'cursor-pointer' : 'cursor-default'}`}
              style={{ backgroundColor: squareBg }}
            >
              {/* Rating tint overlay */}
              {isRatedSquare && ratingTint && (
                <span
                  className="pointer-events-none absolute inset-0"
                  style={{ backgroundColor: ratingTint }}
                />
              )}

              {/* Check red radial highlight */}
              {isCheck && (
                <span
                  className="pointer-events-none absolute inset-0"
                  style={{
                    background: 'radial-gradient(circle, rgba(250,65,45,0.88) 0%, rgba(250,65,45,0.45) 55%, transparent 78%)',
                  }}
                />
              )}

              {/* Rank coordinate on left edge */}
              {displayCol === 0 && (
                <span
                  className="pointer-events-none absolute top-1 left-1.5 text-[11px] font-black leading-none sm:text-[13px]"
                  style={{ color: isLight ? '#739552' : '#ebecd0' }}
                >
                  {8 - r}
                </span>
              )}

              {/* File coordinate on bottom edge */}
              {displayRow === 7 && (
                <span
                  className="pointer-events-none absolute right-1.5 bottom-1 text-[11px] font-black leading-none sm:text-[13px]"
                  style={{ color: isLight ? '#739552' : '#ebecd0' }}
                >
                  {FILES[c]}
                </span>
              )}

              {/* Legal move indicator */}
              {targetInfo && !targetInfo.isCapture && (
                <span className="pointer-events-none z-10 h-[30%] w-[30%] rounded-full bg-black/22" />
              )}
              {targetInfo && targetInfo.isCapture && (
                <span className="pointer-events-none absolute inset-[5%] z-10 rounded-full border-[6px] border-black/22" />
              )}

              {/* Chess piece SVG */}
              {piece && !isBeingDragged && (
                <img
                  ref={(el) => {
                    if (el) pieceImgRefs.current.set(square, el);
                    else pieceImgRefs.current.delete(square);
                  }}
                  src={pieceCodeToAsset(piece)}
                  alt={piece}
                  draggable={false}
                  className="pointer-events-none relative z-10 h-[88%] w-[88%] object-contain will-change-transform drop-shadow-[0_3px_3px_rgba(0,0,0,0.28)]"
                />
              )}
            </div>
          );
        })}
      </div>

      {/* Smoothly fading captured piece ghost */}
      {capturedGhosts.map((g) => (
        <span
          key={g.id}
          className="pointer-events-none absolute z-10 flex h-[12.5%] w-[12.5%] items-center justify-center animate-capture-fade"
          style={{ left: `${g.displayCol * 12.5}%`, top: `${g.displayRow * 12.5}%` }}
        >
          <img
            src={pieceCodeToAsset(g.piece)}
            alt=""
            draggable={false}
            className="h-[88%] w-[88%] object-contain"
          />
        </span>
      ))}

      {/* Chess.com corner move classification badge overlay (sits cleanly on corner, never crowds piece) */}
      {moveRating && (() => {
        const fileIdx = FILES.indexOf(moveRating.square[0] as (typeof FILES)[number]);
        const rankIdx = 8 - Number(moveRating.square[1]);
        if (fileIdx < 0 || Number.isNaN(rankIdx)) return null;
        const displayCol = flipped ? 7 - fileIdx : fileIdx;
        const displayRow = flipped ? 7 - rankIdx : rankIdx;
        // Sit right on the top-right corner of the target square, nudged slightly inward at board edges
        const edgeRight = displayCol === 7;
        const edgeTop = displayRow === 0;
        const leftPct = (displayCol + 1) * 12.5 - (edgeRight ? 4.2 : 0.6);
        const topPct = displayRow * 12.5 + (edgeTop ? 4.2 : 0.6);
        return (
          <span
            className="pointer-events-none absolute z-30 h-[4.2%] w-[4.2%] min-h-[18px] min-w-[18px] max-h-[30px] max-w-[30px] -translate-x-1/2 -translate-y-1/2"
            style={{ left: `${leftPct}%`, top: `${topPct}%` }}
          >
            <MoveRatingBadge rating={moveRating.rating} size="board" />
          </span>
        );
      })()}

      {/* Tactical SVG Arrows (single unified vector path — zero alpha-overlap seam in arrowhead!) */}
      {arrows.length > 0 && (
        <svg
          className="pointer-events-none absolute inset-0 z-20 h-full w-full"
          viewBox="0 0 800 800"
          aria-hidden="true"
        >
          {arrows.map((arrow, i) => {
            const p1 = squareToCoords(arrow.from, orientation);
            const p2 = squareToCoords(arrow.to, orientation);
            const dx = p2.x - p1.x;
            const dy = p2.y - p1.y;
            const len = Math.hypot(dx, dy);
            if (len < 12) return null;
            const ux = dx / len;
            const uy = dy / len;
            const perpX = -uy;
            const perpY = ux;

            // Start tail cleanly offset from square center so it doesn't obscure the piece icon
            const startOffset = Math.min(20, len * 0.2);
            const tailX = p1.x + ux * startOffset;
            const tailY = p1.y + uy * startOffset;
            const tipX = p2.x - ux * 6;
            const tipY = p2.y - uy * 6;
            const headLen = Math.min(34, len * 0.42);
            const headBaseX = tipX - ux * headLen;
            const headBaseY = tipY - uy * headLen;

            const halfShaft = 8;
            const halfHead = 21;

            const tLeftX = tailX + perpX * halfShaft;
            const tLeftY = tailY + perpY * halfShaft;
            const tRightX = tailX - perpX * halfShaft;
            const tRightY = tailY - perpY * halfShaft;
            const sLeftX = headBaseX + perpX * halfShaft;
            const sLeftY = headBaseY + perpY * halfShaft;
            const sRightX = headBaseX - perpX * halfShaft;
            const sRightY = headBaseY - perpY * halfShaft;
            const hLeftX = headBaseX + perpX * halfHead;
            const hLeftY = headBaseY + perpY * halfHead;
            const hRightX = headBaseX - perpX * halfHead;
            const hRightY = headBaseY - perpY * halfHead;

            const d = [
              `M ${tLeftX.toFixed(1)} ${tLeftY.toFixed(1)}`,
              `L ${sLeftX.toFixed(1)} ${sLeftY.toFixed(1)}`,
              `L ${hLeftX.toFixed(1)} ${hLeftY.toFixed(1)}`,
              `L ${tipX.toFixed(1)} ${tipY.toFixed(1)}`,
              `L ${hRightX.toFixed(1)} ${hRightY.toFixed(1)}`,
              `L ${sRightX.toFixed(1)} ${sRightY.toFixed(1)}`,
              `L ${tRightX.toFixed(1)} ${tRightY.toFixed(1)}`,
              `A ${halfShaft} ${halfShaft} 0 0 1 ${tLeftX.toFixed(1)} ${tLeftY.toFixed(1)}`,
              'Z',
            ].join(' ');

            const color = arrow.color || 'rgba(129, 182, 76, 0.88)';
            return <path key={`${arrow.from}-${arrow.to}-${i}`} d={d} fill={color} />;
          })}
        </svg>
      )}

      {/* Floating Dragged Piece */}
      {dragState?.moved && (
        <img
          src={pieceCodeToAsset(dragState.piece)}
          alt=""
          draggable={false}
          className="pointer-events-none fixed z-50 h-16 w-16 -translate-x-1/2 -translate-y-1/2 object-contain drop-shadow-xl"
          style={{ left: dragState.clientX, top: dragState.clientY }}
        />
      )}

      {/* Pawn Promotion Picker */}
      {pendingPromo && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-black/55 backdrop-blur-[2px]">
          <div className="flex gap-2 rounded-2xl bg-[#242934] p-3 shadow-2xl ring-1 ring-white/15">
            {(['q', 'r', 'b', 'n'] as const).map((p) => {
              const code = `${pendingPromo.color}${p.toUpperCase()}`;
              return (
                <button
                  key={p}
                  type="button"
                  onClick={() => finishPromotion(p)}
                  className="flex h-16 w-16 items-center justify-center rounded-xl bg-[#2e3442] transition hover:scale-105 hover:bg-[#81b64c]"
                >
                  <img src={pieceCodeToAsset(code)} alt={code} className="h-12 w-12" />
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );

  if (!showMaterial || !material) {
    return boardElement;
  }

  return (
    <div className="flex w-full flex-col">
      <MaterialBar
        side={topSide}
        captured={topSide === 'white' ? material.capturedByWhite : material.capturedByBlack}
        advantage={topSide === 'white' ? material.whiteAdvantage : material.blackAdvantage}
        position="top"
      />
      {boardElement}
      <MaterialBar
        side={bottomSide}
        captured={bottomSide === 'white' ? material.capturedByWhite : material.capturedByBlack}
        advantage={bottomSide === 'white' ? material.whiteAdvantage : material.blackAdvantage}
        position="bottom"
      />
    </div>
  );
}
