import { memo, useEffect, useLayoutEffect, useRef } from 'react';
import { parseFenBoard, pieceCodeToAsset } from '../../utils/chessHelpers';
import type { Side } from '../../types/chess';

interface MiniBoardProps {
  fen: string;
  orientation?: Side;
  size?: number;
  fluid?: boolean;
  className?: string;
}

const PIECE_CODES = [
  'wP', 'wN', 'wB', 'wR', 'wQ', 'wK',
  'bP', 'bN', 'bB', 'bR', 'bQ', 'bK',
] as const;

const SPRITE_PX = 64;
const LIGHT_SQ = '#ebecd0';
const DARK_SQ = '#739552';

const spriteCache = new Map<string, HTMLCanvasElement>();
const pendingRepaintListeners = new Set<() => void>();
let preloadStarted = false;
let repaintScheduled = false;

function scheduleSpriteRepaint() {
  if (repaintScheduled || pendingRepaintListeners.size === 0) return;
  repaintScheduled = true;
  const flush = () => {
    repaintScheduled = false;
    for (const fn of pendingRepaintListeners) {
      fn();
    }
  };
  if (typeof window !== 'undefined' && typeof window.requestAnimationFrame === 'function') {
    window.requestAnimationFrame(flush);
  } else {
    flush();
  }
}

/**
 * Pre-rasterizes each of the 12 Maestro piece SVGs (which contain feGaussianBlur filters)
 * ONCE into a tiny 64x64 RGBA offscreen canvas bitmap so MiniBoards never re-run SVG filters
 * or image decoding while scrolling through dozens of opening/variation cards.
 */
function ensurePieceSpritesLoaded() {
  if (preloadStarted || typeof document === 'undefined' || typeof Image === 'undefined') return;
  preloadStarted = true;

  for (const code of PIECE_CODES) {
    const img = new Image(SPRITE_PX, SPRITE_PX);
    img.decoding = 'async';
    img.onload = () => {
      try {
        const off = document.createElement('canvas');
        off.width = SPRITE_PX;
        off.height = SPRITE_PX;
        const octx = off.getContext('2d');
        if (!octx) return;
        octx.imageSmoothingEnabled = true;
        octx.imageSmoothingQuality = 'high';
        octx.drawImage(img, 0, 0, SPRITE_PX, SPRITE_PX);
        spriteCache.set(code, off);
        scheduleSpriteRepaint();
      } catch {
        // Ignore broken image draw in headless environments
      }
    };
    img.src = pieceCodeToAsset(code);
  }
}

const useIsomorphicLayoutEffect =
  typeof window !== 'undefined' ? useLayoutEffect : useEffect;

/**
 * Single-node Retina <canvas> miniature chessboard.
 * Replaces 32 SVG <img> layers (and their per-piece SVG blur filters) with ONE static GPU bitmap
 * for silky 120fps scrolling in Explorer Cards & Library grids.
 */
export const MiniBoard = memo(function MiniBoard({
  fen,
  orientation = 'white',
  size = 76,
  fluid = false,
  className = '',
}: MiniBoardProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const dpr = typeof window !== 'undefined' ? Math.min(window.devicePixelRatio || 1, 2) : 1;
  const backingPx = Math.round((fluid ? 128 : size) * dpr);

  useIsomorphicLayoutEffect(() => {
    ensurePieceSpritesLoaded();

    const draw = () => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const px = canvas.width;
      const sq = px / 8;

      // 1. Light base + 32 dark checkerboard squares
      ctx.fillStyle = LIGHT_SQ;
      ctx.fillRect(0, 0, px, px);

      ctx.fillStyle = DARK_SQ;
      for (let r = 0; r < 8; r++) {
        for (let c = (r + 1) & 1; c < 8; c += 2) {
          ctx.fillRect(c * sq, r * sq, sq, sq);
        }
      }

      // 2. Blit pre-rasterized piece bitmaps
      const matrix = parseFenBoard(fen);
      const flipped = orientation === 'black';
      const inset = sq * 0.025;
      const pieceSize = sq - inset * 2;
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';

      for (let r = 0; r < 8; r++) {
        const row = matrix[r];
        if (!row) continue;
        for (let c = 0; c < 8; c++) {
          const code = row[c];
          if (!code) continue;
          const sprite = spriteCache.get(code);
          if (!sprite) continue;
          const displayRow = flipped ? 7 - r : r;
          const displayCol = flipped ? 7 - c : c;
          ctx.drawImage(
            sprite,
            displayCol * sq + inset,
            displayRow * sq + inset,
            pieceSize,
            pieceSize,
          );
        }
      }
    };

    draw();

    if (spriteCache.size < PIECE_CODES.length) {
      pendingRepaintListeners.add(draw);
      return () => {
        pendingRepaintListeners.delete(draw);
      };
    }
    return undefined;
  }, [backingPx, fen, orientation]);

  return (
    <canvas
      ref={canvasRef}
      width={backingPx}
      height={backingPx}
      className={`block shrink-0 overflow-hidden rounded-lg shadow-md ${
        fluid ? 'aspect-square w-full' : ''
      } ${className}`}
      style={fluid ? undefined : { width: size, height: size }}
      aria-hidden="true"
    />
  );
});
