import type { Lang, Side } from './chess';

export type CourseTriText = Record<Lang, string>;
export type CourseArrowTone = 'green' | 'blue' | 'orange';
export type CourseChapterKind = 'trap' | 'motif';
export type CourseTier = 'gold' | 'silver';

export interface CourseArrowJson {
  from: string;
  to: string;
  tone: CourseArrowTone;
}

export interface CourseProofJson {
  label: CourseTriText;
  baseMoves: string[];
  demoMoves: string[];
  arrows?: CourseArrowJson[];
  caption: CourseTriText;
}

export interface CourseTrapStepJson {
  title: CourseTriText;
  prompt: CourseTriText;
  /** Full SAN sequence from standard starting position up to the player's turn */
  moves: string[];
  /** 0-indexed ply from which moves animate automatically before the player moves */
  animateFromPly?: number;
  /** 100% Stockfish-verified winning / best SAN replies */
  acceptedSans: string[];
  /** AT MOST 1 automatic opponent reply after the player solves this step */
  afterSolveSans?: string[];
  /** Honest move rating ('brilliant' ONLY on true piece sacrifices) */
  solvedRating?: 'best' | 'great' | 'brilliant';
  solvedArrows?: CourseArrowJson[];
  proof?: CourseProofJson;
  explanation: CourseTriText;
  takeaway?: CourseTriText;
}

export interface CourseTrapChapterJson {
  id: string;
  /** 'trap' = concrete opening trap / refutation; 'motif' = signature tactical/positional strike */
  kind: CourseChapterKind;
  side: Side;
  /** Optional variation slug if this chapter applies specifically to one variation */
  variationId?: string;
  /** Short chapter name without numbering ("Спёртый мат на d6") */
  name: CourseTriText;
  steps: CourseTrapStepJson[];
}

export interface CoursePackageJson {
  schemaVersion: 1;
  familyId: string;
  tier: CourseTier;
  engineDepth: number;
  verifiedAt: string;
  traps: {
    white: CourseTrapChapterJson[];
    black: CourseTrapChapterJson[];
  };
}

export interface CourseManifestEntry {
  tier: CourseTier;
  whiteTraps: number;
  blackTraps: number;
  verifiedAt: string;
}

export interface CourseManifestJson {
  schemaVersion: 1;
  updatedAt: string;
  families: Record<string, CourseManifestEntry>;
}
