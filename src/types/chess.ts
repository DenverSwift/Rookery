export type Lang = 'en' | 'uk' | 'ru';

export type Side = 'white' | 'black';

export type FirstMoveBucket = 'e4' | 'd4' | 'c4' | 'nf3' | 'other';

export type MoveRating =
  | 'brilliant'
  | 'great'
  | 'best'
  | 'good'
  | 'book'
  | 'inaccuracy'
  | 'mistake'
  | 'blunder';

export type CoachMode = 'builtin' | 'byok' | 'chat';

export type TreeViewMode = 'cards' | 'inline';

export interface OpeningStep {
  san: string;
  uci: string;
  fen: string;
  ply: number;
}

export interface MoveTreeNode {
  id: string;
  san: string;
  uci: string;
  fen: string;
  ply: number;
  eco?: string;
  label?: string;
  variationId?: string;
  lineCount?: number;
  isTemp?: boolean;
  rating?: MoveRating;
  evalCp?: number | null;
  children: MoveTreeNode[];
}

export interface OpeningVariation {
  id: string;
  name: string;
  eco: string;
  trigger: string;
  fen: string;
  baseMoves: OpeningStep[];
  lineCount: number;
  maxPly: number;
  tree: MoveTreeNode[];
}

export interface OpeningFamilySummary {
  id: string;
  name: string;
  ecoRange: string;
  side: Side;
  firstMove: FirstMoveBucket;
  popularity: number;
  featured: boolean;
  rootFen: string;
  rootPgn: string;
  variationCount: number;
  lineCount: number;
  variationNames: string[];
}

export interface OpeningFamilyTree extends Omit<OpeningFamilySummary, 'variationCount' | 'variationNames'> {
  rootMoves: OpeningStep[];
  variations: OpeningVariation[];
}

export interface OpeningsIndexPayload {
  generatedAt: string;
  source: string;
  totalLines: number;
  totalFamilies: number;
  totalVariations: number;
  families: OpeningFamilySummary[];
}

export interface EngineEval {
  fen: string;
  depth: number;
  /** Centipawns from White's perspective */
  cp: number;
  /** Forced mate in N moves (positive = White mates, negative = Black mates) */
  mate: number | null;
  bestMoveUci: string;
  pvUci: string[];
}

export interface CoachFeedback {
  rating: MoveRating;
  playedSan: string;
  bestSan: string | null;
  bestUci: string | null;
  evalAfter: EngineEval | null;
  headline: string;
  message: string;
}

export interface SrsCard {
  id: string; // `${familyId}::${variationId}::${fenKey}`
  familyId: string;
  familyName: string;
  variationId: string;
  variationName: string;
  side: Side;
  fen: string;
  expectedUci: string;
  expectedSan: string;
  lineMoves: OpeningStep[];
  ease: number;
  intervalDays: number;
  reps: number;
  lapses: number;
  dueAt: number;
  lastReviewedAt: number | null;
}

export interface CustomPuzzle {
  id: string;
  title: string;
  familyId: string;
  familyName: string;
  side: Side;
  fen: string;
  solutionUci: string;
  solutionSan: string;
  source: 'curated' | 'explorer';
  solvedCount: number;
  attempts: number;
  createdAt: number;
}
