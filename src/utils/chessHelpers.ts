import { Chess } from 'chess.js';
import { assetUrl } from './assetUrl';
import type { Side } from '../types/chess';

export const INITIAL_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
export const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'] as const;

export interface BoardCell {
  square: string;
  row: number;
  col: number;
  piece: string | null; // e.g. 'wP', 'bK'
}

export function pieceCodeToAsset(code: string): string {
  return assetUrl(`pieces/${code}.svg?v=maestro`);
}

export function fenPieceToAssetCode(ch: string): string {
  const isWhite = ch === ch.toUpperCase();
  return `${isWhite ? 'w' : 'b'}${ch.toUpperCase()}`;
}

export function parseFenBoard(fen: string): (string | null)[][] {
  const boardPart = (fen || INITIAL_FEN).split(' ')[0] || '';
  const rows = boardPart.split('/');
  const matrix: (string | null)[][] = [];

  for (let r = 0; r < 8; r++) {
    const row: (string | null)[] = [];
    const src = rows[r] || '';
    for (const ch of src) {
      if (/\d/.test(ch)) {
        const count = Number(ch);
        for (let k = 0; k < count; k++) row.push(null);
      } else {
        row.push(fenPieceToAssetCode(ch));
      }
    }
    while (row.length < 8) row.push(null);
    matrix.push(row.slice(0, 8));
  }
  return matrix;
}

export function squareToCoords(square: string, orientation: Side): { x: number; y: number } {
  const fileIdx = FILES.indexOf(square[0] as (typeof FILES)[number]);
  const rankIdx = 8 - Number(square[1]);
  const displayCol = orientation === 'black' ? 7 - fileIdx : fileIdx;
  const displayRow = orientation === 'black' ? 7 - rankIdx : rankIdx;
  return {
    x: displayCol * 100 + 50,
    y: displayRow * 100 + 50,
  };
}

export function coordsToSquare(row: number, col: number): string {
  return `${FILES[col]}${8 - row}`;
}

export function uciToSan(fen: string, uci: string): string | null {
  if (!uci || uci.length < 4) return null;
  try {
    const chess = new Chess(fen);
    const from = uci.slice(0, 2);
    const to = uci.slice(2, 4);
    const promotion = uci.length >= 5 ? uci[4] : undefined;
    const move = chess.move({ from, to, promotion });
    return move ? move.san : null;
  } catch {
    return null;
  }
}

export function getTurnFromFen(fen: string): Side {
  const parts = (fen || INITIAL_FEN).split(' ');
  return parts[1] === 'b' ? 'black' : 'white';
}

export function formatEvalLabel(cp: number, mate: number | null): string {
  if (mate !== null) {
    return `${mate > 0 ? '+' : '-'}M${Math.abs(mate)}`;
  }
  const pawns = cp / 100;
  if (Math.abs(pawns) < 0.05) return '0.0';
  return `${pawns > 0 ? '+' : ''}${pawns.toFixed(1)}`;
}

export function cpToWhiteBarPercent(cp: number, mate: number | null): number {
  if (mate !== null) {
    return mate > 0 ? 96 : 4;
  }
  // Smooth sigmoid centered at 0cp (50%), saturating gently around +-600cp
  const pct = 50 + 46 * Math.tanh(cp / 380);
  return Math.max(4, Math.min(96, pct));
}
