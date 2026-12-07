export type Lang = 'en' | 'uk' | 'ru';

export type Side = 'white' | 'black';

export type FirstMoveBucket = 'e4' | 'd4' | 'c4' | 'nf3' | 'other';

export type MoveRating =
  | 'brilliant'
  | 'great'
  | 'best'
  | 'excellent'
  | 'good'
  | 'book'
  | 'inaccuracy'
  | 'mistake'
  | 'miss'
  | 'blunder';

export type CoachMode = 'builtin' | 'byok' | 'chat';

export type CoachId = 'mikhail' | 'borg' | 'lera' | 'flencher';

export type TreeViewMode = 'list' | 'graph';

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
  /** Optional 2nd-best MultiPV candidate line for Chess.com-accurate Great (!) detection */
  secondBest?: {
    cp: number;
    mate: number | null;
    bestMoveUci: string;
    pvUci: string[];
  } | null;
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

export type PuzzleTheme = 'opening' | 'positional' | 'fork' | 'pin' | 'mate' | 'tactics';

export interface PuzzlePackItem {
  id: string;
  familyId: string;
  familyName: string;
  side: Side;
  /** FEN right BEFORE opponent's blunder move */
  setupFen: string;
  /** Opponent's blunder UCI animated at puzzle start */
  blunderUci: string;
  /** FEN right AFTER opponent's blunder (player to move) */
  fen: string;
  /** Full forced sequence: even indices = player moves, odd indices = opponent replies */
  solutionMoves: string[];
  solutionUci: string;
  solutionSan: string;
  rating: number;
  themes: PuzzleTheme[];
}

export interface PuzzlePackPayload {
  version: number;
  source: string;
  generatedAt: string;
  totalPuzzles: number;
  puzzles: PuzzlePackItem[];
}

export interface CustomPuzzle {
  id: string;
  title: string;
  familyId: string;
  familyName: string;
  side: Side;
  setupFen?: string;
  blunderUci?: string;
  fen: string;
  solutionMoves?: string[];
  solutionUci: string;
  solutionSan: string;
  rating?: number;
  themes?: PuzzleTheme[];
  source: 'curated' | 'explorer' | 'lichess-pack' | 'game-review';
  solvedCount: number;
  attempts: number;
  createdAt: number;
}

export interface BriefingProgressRecord {
  familyId: string;
  completedAt: number;
  quizScore: number;
  quizTotal: number;
}

export interface SparringResultRecord {
  id: string;
  familyId: string;
  variationId?: string;
  side: Side;
  style: 'club' | 'traps' | 'master';
  accuracy: number;
  movesPlayed: number;
  punishedBlunders: number;
  completedAt: number;
}

export interface TrackProgressRecord {
  /** `${familyId}::${side}::${variationId}` */
  key: string;
  familyId: string;
  side: Side;
  variationId: string;
  ideaDone: boolean;
  completedDeviationIds: string[];
  solvedTacticIds: string[];
  updatedAt: number;
}

export type CourseStageId = 'idea' | 'lines' | 'tactics' | 'deviations' | 'sparring' | 'real_games';

export interface CourseStageItem {
  id: CourseStageId;
  order: 1 | 2 | 3 | 4 | 5 | 6;
  points: number;
  maxPoints: number;
  percent: number;
  done: boolean;
  locked?: boolean;
  comingSoon?: boolean;
  currentCount: number;
  targetCount: number;
}

export interface TrackMasteryResult {
  trackKey: string;
  familyId: string;
  side: Side;
  variationId: string;
  totalPercent: number;
  localPercent: number;
  realGamesPercent: number;
  activeStageIndex: number;
  stages: [
    CourseStageItem,
    CourseStageItem,
    CourseStageItem,
    CourseStageItem,
    CourseStageItem,
    CourseStageItem,
  ];
  deviationVariationIds: string[];
}

export interface ActiveCourseTrack {
  familyId: string;
  side: Side;
  variationId: string;
}

export interface GameOpeningLeak {
  ply: number;
  fenBefore: string;
  playedUci: string;
  playedSan: string;
  bestUci: string;
  bestSan: string;
  rating: 'inaccuracy' | 'mistake' | 'miss' | 'blunder';
  evalBeforeCp: number;
  evalAfterCp: number;
}

export type ReviewRatingCounts = Record<MoveRating, number>;

export interface ReviewedMove {
  ply: number;
  moveNumber: number;
  side: Side;
  san: string;
  uci: string;
  from: string;
  to: string;
  fenBefore: string;
  fenAfter: string;
  /** Eval right before this move was played (White perspective) */
  evalBefore: EngineEval | null;
  /** Eval right after this move was played (White perspective) */
  evalAfter: EngineEval | null;
  /** 2nd best move eval before this move (from MultiPV) */
  secondBestBefore?: {
    cp: number;
    mate: number | null;
    bestMoveUci: string;
    pvUci: string[];
  } | null;
  rating: MoveRating | null;
  winBeforeWhite: number;
  winAfterWhite: number;
  winLoss: number;
  moveAccuracy: number;
  isBook: boolean;
  bestUci: string | null;
  bestSan: string | null;
  pvSan: string[];
  phase: 'opening' | 'middlegame' | 'endgame';
}

export interface ReviewSideSummary {
  accuracy: number;
  estimatedElo: number;
  counts: ReviewRatingCounts;
  openingAccuracy: number | null;
  middlegameAccuracy: number | null;
  endgameAccuracy: number | null;
}

export interface FullGameReviewRecord {
  id: string;
  source: 'chesscom' | 'lichess' | 'pgn' | 'sample';
  externalId?: string;
  whiteName: string;
  blackName: string;
  whiteElo?: number;
  blackElo?: number;
  playerSide: Side;
  resultText: '1-0' | '0-1' | '1/2-1/2' | '*';
  timeClass?: string;
  playedAt: number;
  eco?: string;
  familyId: string | null;
  familyName: string;
  variationName?: string;
  pgn: string;
  depth: number;
  completedPlies: number;
  totalPlies: number;
  isComplete: boolean;
  whiteSummary: ReviewSideSummary;
  blackSummary: ReviewSideSummary;
  moves: ReviewedMove[];
  analyzedAt: number;
}

export interface AnalyzedGameRecord {
  id: string;
  source: 'chesscom' | 'lichess' | 'pgn';
  externalId?: string;
  username?: string;
  playedAt: number;
  timeClass?: string;
  playerSide: Side;
  opponentName: string;
  result: 'win' | 'draw' | 'loss';
  familyId: string | null;
  familyName: string;
  eco?: string;
  pgn: string;
  openingAccuracy: number;
  openingEvalCp: number;
  mistakesCount: number;
  blundersCount: number;
  leaks?: GameOpeningLeak[];
  analyzedAt: number;
}

export interface PillarScore {
  points: number;
  maxPoints: number;
  percent: number;
}

export interface VariationMasteryItem {
  variationId: string;
  name: string;
  trigger: string;
  lineCount: number;
  masteredCards: number;
  totalCards: number;
  percent: number;
}

export type NextStepKind = 'briefing' | 'learn' | 'puzzles' | 'sparring' | 'review' | 'practice';

export interface OpeningMasteryBreakdown {
  familyId: string;
  totalPercent: number;
  localPercent: number;
  pillars: {
    principlesAndLines: PillarScore & {
      briefingDone: boolean;
      masteredCards: number;
      totalCards: number;
      coveredVariations: number;
      trackedVariations: number;
    };
    sparring: PillarScore & {
      sessionsCount: number;
      avgAccuracy: number;
      punishedBlunders: number;
    };
    tactics: PillarScore & {
      packSolved: number;
      packTotal: number;
      myCleared: number;
      myPending: number;
    };
    realGames: PillarScore & {
      locked: boolean;
      gamesCount: number;
      targetGames: number;
      wins: number;
      draws: number;
      losses: number;
      avgOpeningAccuracy: number;
      avgOpeningEvalCp: number;
    };
  };
  variations: VariationMasteryItem[];
  nextStep: {
    kind: NextStepKind;
    variationId?: string;
  };
}
