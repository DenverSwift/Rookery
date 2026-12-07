import { Chess } from 'chess.js';
import type { BoardArrow } from '../components/chess/ChessBoard';
import type { CoachId, Lang, MoveTreeNode, OpeningFamilyTree, OpeningVariation, Side } from '../types/chess';
import { localizeOpeningName, localizeVariationName } from '../i18n/openingNames';
import { buildMoveIdeaHint } from '../engine/moveHints';

export type TriText = { en: string; uk: string; ru: string };
export type BriefingCoachMood = 'neutral' | 'happy' | 'thinking';

export interface LessonAnimStep {
  ply: number;
  san: string;
  from: string;
  to: string;
  fen: string;
}

export interface LessonProofSpec {
  label: TriText;
  /** Full SAN sequence from start up to the branch point */
  baseMoves: string[];
  /** Side-line SAN moves animated from baseMoves to prove the point */
  demoMoves: string[];
  arrows: Array<{ from: string; to: string; tone: 'green' | 'blue' | 'orange' }>;
  caption: TriText;
}

export interface ResolvedProofDemo {
  label: string;
  startFen: string;
  startLastMove: { from: string; to: string } | null;
  moves: LessonAnimStep[];
  arrows: BoardArrow[];
  caption: string;
}

export interface LessonDeepDiveSpec {
  /** Curious question pill ("Зачем отдавать пешку c за d4?") */
  question: TriText;
  /** Substantive chess explanation (moves auto-rendered as interactive visual chips) */
  answer: TriText;
  /** Optional animated side-line proof played live on the board when opened */
  proof?: LessonProofSpec;
}

export interface ResolvedDeepDive {
  question: string;
  answer: string;
  proofDemo?: ResolvedProofDemo;
}

export interface BriefingSlideStep {
  kind: 'intro' | 'idea' | 'plan' | 'warning';
  title: TriText;
  /** Conversational narrator text spoken directly by the default coach */
  narratorText?: TriText;
  /** Optional persona-specific overrides for Borg / Lera / Flencher */
  voiceByCoach?: Partial<Record<CoachId, TriText>>;
  bullets?: TriText[];
  /** Optional custom CTA button label for this step */
  ctaLabel?: TriText;
  mood?: BriefingCoachMood;
  /** SAN moves played from start to reach the visual diagram position */
  moves: string[];
  /** If set, animate moves[animateFromPly .. moves.length-1] smoothly on entry */
  animateFromPly?: number;
  /** Optional concrete tactical side-line proof playable right on the board */
  proof?: LessonProofSpec;
  arrows: Array<{ from: string; to: string; tone: 'green' | 'blue' | 'orange' }>;
}

export interface BriefingMoveChallengeStep {
  kind: 'move_challenge';
  /** Optional chapter badge for cognitive chunking (e.g. "Глава 1 · Построение Дракона") */
  chapter?: TriText;
  title: TriText;
  prompt: TriText;
  voiceByCoach?: Partial<Record<CoachId, TriText>>;
  /** SAN moves played from start to reach the challenge position */
  moves: string[];
  /** Optional move-by-move entrance animation before asking the user to move */
  animateFromPly?: number;
  /** Non-spoiler visual arrows showing opponent threats or structural targets BEFORE the user moves */
  threatArrows?: Array<{ from: string; to: string; tone: 'green' | 'blue' | 'orange' }>;
  /** Accepted SAN moves (first is canonical best/thematic move) */
  acceptedSans: string[];
  /** Optional follow-up moves animated right after the user plays the right move */
  afterSolveSans?: string[];
  /** Automatically glide to the next beat once afterSolveSans completes (eliminates unnecessary "Next" clicks!) */
  autoAdvance?: boolean;
  /** Move rating badge shown on solve (e.g. 'brilliant' for Rxc3!!) */
  solvedRating?: 'best' | 'great' | 'brilliant';
  /** Arrows displayed on the board after the user plays the right move */
  solvedArrows?: Array<{ from: string; to: string; tone: 'green' | 'blue' | 'orange' }>;
  /** Optional concrete side-line proof unlocked after solving */
  proof?: LessonProofSpec;
  /** Interactive deep-dive Q&A / side-line cards ("Почему так?", "А если соперник пойдёт иначе?") */
  deepDives?: LessonDeepDiveSpec[];
  /** Concise 1-sentence memory anchor ("Запомни: ...") shown on key checkpoints */
  takeaway?: TriText;
  /** Optional post-lesson 3-rule summary shown after completing the final step */
  recapRules?: TriText[];
  explanation: TriText;
  solvedVoiceByCoach?: Partial<Record<CoachId, TriText>>;
  ctaLabel?: TriText;
}

export interface BriefingQuizStep {
  kind: 'quiz';
  chapter?: TriText;
  title: TriText;
  question: TriText;
  moves: string[];
  arrows?: Array<{ from: string; to: string; tone: 'green' | 'blue' | 'orange' }>;
  options: [TriText, TriText, TriText];
  correctIndex: 0 | 1 | 2;
  explanation: TriText;
}

export type BriefingStepSpec = BriefingSlideStep | BriefingMoveChallengeStep | BriefingQuizStep;

export interface OpeningBriefingSpec {
  familyId: string;
  variationId?: string;
  side: Side;
  handcrafted: boolean;
  tagline: TriText;
  steps: BriefingStepSpec[];
}

export interface ResolvedBriefingStep {
  kind: 'intro' | 'idea' | 'plan' | 'warning' | 'move_challenge' | 'quiz';
  chapter?: string;
  title: string;
  narratorText?: string;
  voiceByCoach?: Partial<Record<CoachId, string>>;
  ctaLabel?: string;
  mood?: BriefingCoachMood;
  fen: string;
  lastMove: { from: string; to: string } | null;
  /** Full step-by-step timeline from move 1 to `fen` for interactive move-chip hover/click preview */
  timelineMoves?: LessonAnimStep[];
  /** Optional animation start FEN and step-by-step moves leading to `fen` */
  animStartFen?: string;
  animStartLastMove?: { from: string; to: string } | null;
  animMoves?: LessonAnimStep[];
  /** Optional follow-up moves animated after solving a move challenge */
  afterSolveMoves?: LessonAnimStep[];
  /** Smoothly advance directly into the next beat right after afterSolveMoves finishes */
  autoAdvance?: boolean;
  solvedRating?: 'best' | 'great' | 'brilliant';
  proofDemo?: ResolvedProofDemo;
  deepDives?: ResolvedDeepDive[];
  takeaway?: string;
  recapRules?: string[];
  arrows: BoardArrow[];
  solvedArrows?: BoardArrow[];
  bullets?: string[];
  prompt?: string;
  acceptedUcis?: string[];
  /** Valid book sibling moves in the opening tree that diverge from this lesson's planned mainline */
  altBookUcis?: string[];
  canonicalSan?: string;
  question?: string;
  options?: [string, string, string];
  correctIndex?: 0 | 1 | 2;
  explanation?: string;
  solvedVoiceByCoach?: Partial<Record<CoachId, string>>;
}

export interface ResolvedOpeningBriefing {
  familyId: string;
  side: Side;
  handcrafted: boolean;
  tagline: string;
  steps: ResolvedBriefingStep[];
}

function toneToColor(tone: 'green' | 'blue' | 'orange'): string {
  if (tone === 'blue') return 'rgba(74, 163, 255, 0.88)';
  if (tone === 'orange') return 'rgba(255, 164, 89, 0.9)';
  return 'rgba(129, 182, 76, 0.9)';
}

export function replayMovesToPosition(moves: string[]): {
  fen: string;
  lastMove: { from: string; to: string } | null;
} {
  const chess = new Chess();
  let lastMove: { from: string; to: string } | null = null;
  for (const san of moves) {
    const m = chess.move(san);
    if (!m) {
      throw new Error(`Invalid briefing move "${san}" in sequence [${moves.join(' ')}]`);
    }
    lastMove = { from: m.from, to: m.to };
  }
  return { fen: chess.fen(), lastMove };
}

function sanListToUcis(fen: string, sans: string[]): { ucis: string[]; canonicalSan: string } {
  const ucis: string[] = [];
  let canonicalSan = sans[0] ?? '';
  for (let i = 0; i < sans.length; i++) {
    const c = new Chess(fen);
    const m = c.move(sans[i]);
    if (!m) {
      throw new Error(`Invalid accepted challenge move "${sans[i]}" at FEN "${fen}"`);
    }
    if (i === 0) canonicalSan = m.san;
    ucis.push(`${m.from}${m.to}${m.promotion ?? ''}`);
  }
  return { ucis, canonicalSan };
}

/**
 * Handcrafted 60-second Duolingo-style interactive briefings for the Top 20 most played openings.
 * Every move sequence is strictly verified by chess.js in Vitest.
 */
export const HANDCRAFTED_BRIEFINGS: Record<string, OpeningBriefingSpec> = {
  'sicilian-defense': {
    familyId: 'sicilian-defense',
    side: 'black',
    handcrafted: true,
    tagline: {
      en: 'Asymmetric counterattack for the win with Black',
      uk: 'Асиметрична контратака на перемогу чорними',
      ru: 'Асимметричная контратака на победу за чёрных',
    },
    steps: [
      {
        kind: 'idea',
        title: { en: 'Pawn Skeleton', uk: 'Пішаковий скелет', ru: 'Пешечный скелет' },
        bullets: [
          {
            en: 'Trade your flank c-pawn for White’s central d4-pawn.',
            uk: 'Розміняй флангового пішака c на центрального d4 білих.',
            ru: 'Разменяй фланговую пешку c на центральную d4 белых.',
          },
          {
            en: 'Keep an extra central pawn and open the c-file for your rook.',
            uk: 'Залиш зайвого пішака в центрі й відкрий лінію c для тури.',
            ru: 'Оставь лишнюю центральную пешку и открой линию c для ладьи.',
          },
        ],
        moves: ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4'],
        arrows: [
          { from: 'c8', to: 'c1', tone: 'green' },
          { from: 'd6', to: 'd5', tone: 'blue' },
        ],
      },
      {
        kind: 'plan',
        title: { en: 'Middlegame Plan', uk: 'План у мітельшпілі', ru: 'План в миттельшпиле' },
        bullets: [
          {
            en: 'White attacks on the kingside; you strike back on the queenside.',
            uk: 'Білі атакують на королівському фланзі — ти б’єш по ферзевому.',
            ru: 'Белые атакуют на королевском фланге — ты бьёшь на ферзевом.',
          },
          {
            en: 'Look for the liberating ...d5 break once your pieces are developed.',
            uk: 'Готуй звільняючий прорив ...d5 після розвитку фігур.',
            ru: 'Готовь освобождающий прорыв ...d5 после развития фигур.',
          },
        ],
        moves: ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'a6'],
        arrows: [
          { from: 'b7', to: 'b5', tone: 'green' },
          { from: 'a8', to: 'c8', tone: 'blue' },
        ],
      },
      {
        kind: 'move_challenge',
        title: { en: 'Key Thematic Move', uk: 'Ключовий хід дебюту', ru: 'Ключевой ход дебюта' },
        prompt: {
          en: 'White just played 3. d4. Carry out the core Sicilian pawn trade!',
          uk: 'Білі зіграли 3. d4. Зроби головний сицилійський розмін у центрі!',
          ru: 'Белые сыграли 3. d4. Сделай главный сицилианский размен в центре!',
        },
        moves: ['e4', 'c5', 'Nf3', 'd6', 'd4'],
        acceptedSans: ['cxd4'],
        explanation: {
          en: '3...cxd4 trades a flank pawn for a center pawn and opens the c-file.',
          uk: '3...cxd4 міняє флангового пішака на центрального й відкриває лінію c.',
          ru: '3...cxd4 меняет фланговую пешку на центральную и открывает линию c.',
        },
      },
      {
        kind: 'quiz',
        title: { en: 'Principle Check', uk: 'Перевірка принципу', ru: 'Проверка принципа' },
        question: {
          en: 'Where does Black generate counterplay in the Open Sicilian?',
          uk: 'Де чорні створюють контргру у відкритій Сициліанці?',
          ru: 'Где чёрные создают контригру в открытой Сицилианке?',
        },
        moves: ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3'],
        arrows: [{ from: 'a8', to: 'c8', tone: 'green' }],
        options: [
          {
            en: 'Along the half-open c-file and the queenside',
            uk: 'По напіввідкритій лінії c і на ферзевому фланзі',
            ru: 'По полуоткрытой линии c и на ферзевом фланге',
          },
          {
            en: 'By pushing g5-h5 immediately on move 6',
            uk: 'Негайним штурмом g5-h5 на 6-му ході',
            ru: 'Немедленным штурмом g5-h5 на 6-м ходу',
          },
          {
            en: 'By trading queens on move 4 for a draw',
            uk: 'Розміном ферзів на 4-му ході на нічию',
            ru: 'Разменом ферзей на 4-м ходу на ничью',
          },
        ],
        correctIndex: 0,
        explanation: {
          en: 'The half-open c-file plus queenside expansion with your rook on the c-file is Black’s engine.',
          uk: 'Напіввідкрита лінія c і наступ на ферзевому фланзі з турою на лінії c — головна сила чорних.',
          ru: 'Полуоткрытая линия c и наступление на ферзевом фланге с ладьёй на линии c — главный мотор чёрных.',
        },
      },
    ],
  },

  'queens-gambit': {
    familyId: 'queens-gambit',
    side: 'white',
    handcrafted: true,
    tagline: {
      en: 'Classical central domination — not a real pawn sacrifice',
      uk: 'Класичне домінування в центрі — уявна жертва пішака',
      ru: 'Классическое доминирование в центре — мнимая жертва пешки',
    },
    steps: [
      {
        kind: 'idea',
        title: { en: 'Deflect the Center', uk: 'Відволікання центру', ru: 'Отвлечение центра' },
        bullets: [
          {
            en: '2. c4 attacks d5 to swap a wing pawn for Black’s central anchor.',
            uk: '2. c4 атакує d5, щоб відволікти центрального пішака чорних.',
            ru: '2. c4 атакует d5, чтобы отвлечь центральную пешку чёрных.',
          },
          {
            en: 'If Black takes 2...dxc4, they cannot keep the pawn safely.',
            uk: 'Якщо чорні заберуть 2...dxc4, утримати пішака без втрат неможливо.',
            ru: 'Если чёрные возьмут 2...dxc4, удержать пешку без проблем нельзя.',
          },
        ],
        moves: ['d4', 'd5', 'c4'],
        arrows: [
          { from: 'c4', to: 'd5', tone: 'green' },
          { from: 'e2', to: 'e4', tone: 'blue' },
        ],
      },
      {
        kind: 'plan',
        title: { en: 'Pressure & Minority Attack', uk: 'Тиск і атака меншості', ru: 'Давление и атака меньшинства' },
        bullets: [
          {
            en: 'Pile pressure on d5 with Nc3, Bg5, and e3.',
            uk: 'Тисни на d5 ходами Nc3, Bg5 та e3.',
            ru: 'Дави на d5 ходами Nc3, Bg5 и e3.',
          },
          {
            en: 'Against 2...e6, Black’s light-squared bishop on c8 gets locked in.',
            uk: 'Після 2...e6 білопольний слон чорних на c8 залишається закритим.',
            ru: 'После 2...e6 белопольный слон чёрных на c8 остаётся запертым.',
          },
        ],
        moves: ['d4', 'd5', 'c4', 'e6', 'Nc3', 'Nf6', 'Bg5'],
        arrows: [
          { from: 'c3', to: 'd5', tone: 'green' },
          { from: 'g5', to: 'f6', tone: 'orange' },
        ],
      },
      {
        kind: 'move_challenge',
        title: { en: 'Punish Pawn Grabbing', uk: 'Покарай жадібність', ru: 'Накажи жадность' },
        prompt: {
          en: 'Black tried to cling to c4 with 3...b5?. Undermine the pawn chain immediately!',
          uk: 'Чорні спробували втримати c4 ходом 3...b5?. Підірви пішаковий ланцюг одразу!',
          ru: 'Чёрные попытались удержать c4 ходом 3...b5?. Подрывай пешечную цепь сразу!',
        },
        moves: ['d4', 'd5', 'c4', 'dxc4', 'e3', 'b5'],
        acceptedSans: ['a4'],
        explanation: {
          en: '4. a4! destroys b5; if 4...c6 5. axb5 cxb5?? 6. Qf3 wins the rook on a8!',
          uk: '4. a4! руйнує b5; після 4...c6 5. axb5 cxb5?? 6. Qf3 виграє туру на a8!',
          ru: '4. a4! разрушает b5; после 4...c6 5. axb5 cxb5?? 6. Qf3 выигрывает ладью на a8!',
        },
      },
      {
        kind: 'quiz',
        title: { en: 'Principle Check', uk: 'Перевірка принципу', ru: 'Проверка принципа' },
        question: {
          en: 'Why is 2. c4 NOT a true gambit?',
          uk: 'Чому 2. c4 насправді НЕ є справжнім гамбітом?',
          ru: 'Почему 2. c4 на самом деле НЕ настоящий гамбит?',
        },
        moves: ['d4', 'd5', 'c4', 'dxc4'],
        options: [
          {
            en: 'White wins the c4 pawn back easily or crushes the center',
            uk: 'Білі легко відіграють пішака c4 або захоплюють центр',
            ru: 'Белые легко отыгрывают пешку c4 или захватывают центр',
          },
          {
            en: 'Because Black is forced to play 2...e5',
            uk: 'Бо чорні зобов’язані грати 2...e5',
            ru: 'Потому что чёрные обязаны играть 2...e5',
          },
          {
            en: 'Because c4 gives up a knight instead of a pawn',
            uk: 'Бо c4 жертвує коня, а не пішака',
            ru: 'Потому что c4 жертвует коня, а не пешку',
          },
        ],
        correctIndex: 0,
        explanation: {
          en: 'Clinging to c4 with ...b5 gets smashed by a4 and Qf3.',
          uk: 'Спроба втримати c4 ходом ...b5 розвалюється після a4 і Qf3.',
          ru: 'Попытка удержать c4 ходом ...b5 разваливается после a4 и Qf3.',
        },
      },
    ],
  },

  'ruy-lopez': {
    familyId: 'ruy-lopez',
    side: 'white',
    handcrafted: true,
    tagline: {
      en: 'Long-term squeeze on Black’s center and e5 pawn',
      uk: 'Довготривалий тиск на центр і пішака e5 чорних',
      ru: 'Долгий стратегический прессинг на центр и пешку e5',
    },
    steps: [
      {
        kind: 'idea',
        title: { en: 'Pressure the Defender', uk: 'Тиск на захисника', ru: 'Давление на защитника' },
        bullets: [
          {
            en: '3. Bb5 attacks the knight defending e5 (not to win e5 right away).',
            uk: '3. Bb5 тисне на коня, що захищає e5 (але не виграє e5 одразу).',
            ru: '3. Bb5 давит на коня, защищающего e5 (не ради взятия сразу).',
          },
          {
            en: 'After 3...a6 4. Ba4, the bishop eyes e5/f7 from a safe diagonal.',
            uk: 'Після 3...a6 4. Ba4 слон тримає під прицілом центр і короля.',
            ru: 'После 3...a6 4. Ba4 слон держит под прицелом центр и короля.',
          },
        ],
        moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5'],
        arrows: [
          { from: 'b5', to: 'c6', tone: 'green' },
          { from: 'f3', to: 'e5', tone: 'blue' },
        ],
      },
      {
        kind: 'plan',
        title: { en: 'Classic Spanish Maneuver', uk: 'Іспанський маневр', ru: 'Испанский манёвр' },
        bullets: [
          {
            en: 'Castle fast, defend e4 with Re1, then build the c3 + d4 center.',
            uk: 'Швидко рокіруйся, захисти e4 турою Re1 і готуй центр c3 + d4.',
            ru: 'Быстро рокируйся, защити e4 ладьёй Re1 и построй центр c3 + d4.',
          },
          {
            en: 'Route the b1-knight via d2 → f1 → g3/e3 toward the kingside.',
            uk: 'Переведи коня b1 маршрутом d2 → f1 → g3/e3 на королівський фланг.',
            ru: 'Переведи коня b1 по маршруту d2 → f1 → g3/e3 на королевский фланг.',
          },
        ],
        moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6', 'Ba4', 'Nf6', 'O-O', 'Be7', 'Re1', 'b5', 'Bb3', 'd6', 'c3'],
        arrows: [
          { from: 'd2', to: 'd4', tone: 'green' },
          { from: 'b1', to: 'd2', tone: 'blue' },
        ],
      },
      {
        kind: 'move_challenge',
        title: { en: 'Keep the Tension', uk: 'Збережи напругу', ru: 'Сохрани напряжение' },
        prompt: {
          en: 'Black chased your bishop with 3...a6. Retreat while keeping pressure on the a4–e8 diagonal!',
          uk: 'Чорні проганяють слона ходом 3...a6. Відступи, зберігши тиск по діагоналі a4–e8!',
          ru: 'Чёрные прогоняют слона ходом 3...a6. Отступи, сохранив давление по диагонали a4–e8!',
        },
        moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6'],
        acceptedSans: ['Ba4'],
        explanation: {
          en: '4. Ba4 keeps the pin threat alive; trading 4. Bxc6 dxc6 5. Nxe5?? loses back to 5...Qd4!',
          uk: '4. Ba4 зберігає тиск; а після 4. Bxc6 dxc6 5. Nxe5?? чорні відіграють пішака ходом 5...Qd4!',
          ru: '4. Ba4 сохраняет давление; а после 4. Bxc6 dxc6 5. Nxe5?? чёрные отыгрывают пешку ходом 5...Qd4!',
        },
      },
      {
        kind: 'quiz',
        title: { en: 'Principle Check', uk: 'Перевірка принципу', ru: 'Проверка принципа' },
        question: {
          en: 'In 1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 4. Bxc6 dxc6, can White win e5 with 5. Nxe5?',
          uk: 'У варіанті 4. Bxc6 dxc6 чи виграють білі пішака ходом 5. Nxe5?',
          ru: 'В варианте 4. Bxc6 dxc6 выигрывают ли белые пешку ходом 5. Nxe5?',
        },
        moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6', 'Bxc6', 'dxc6'],
        options: [
          {
            en: 'No — 5...Qd4 forks the e5 knight and the e4 pawn',
            uk: 'Ні — 5...Qd4 робить вилку на коня e5 і пішака e4',
            ru: 'Нет — 5...Qd4 делает вилку на коня e5 и пешку e4',
          },
          {
            en: 'Yes — Black has no way to recover the pawn',
            uk: 'Так — чорні не можуть повернути пішака',
            ru: 'Да — чёрные не могут вернуть пешку',
          },
          {
            en: 'No — Black wins immediately with 5...Bxf2+',
            uk: 'Ні — чорні одразу виграють ходом 5...Bxf2+',
            ru: 'Нет — чёрные сразу выигрывают ходом 5...Bxf2+',
          },
        ],
        correctIndex: 0,
        explanation: {
          en: 'Always remember 5...Qd4! That is why White usually castles before threatening e5.',
          uk: 'Завжди пам’ятай про 5...Qd4! Тому білі зазвичай рокіруються перед загрозою e5.',
          ru: 'Всегда помни про 5...Qd4! Поэтому белые сначала рокируются, и только потом грозят e5.',
        },
      },
    ],
  },

  'french-defense': {
    familyId: 'french-defense',
    side: 'black',
    handcrafted: true,
    tagline: {
      en: 'Rock-solid d5 outpost with a razor-sharp ...c5 counterstrike',
      uk: 'Міцний форпост d5 і гострий контрудар ...c5',
      ru: 'Крепкий центр d5 и резкий контрудар ...c5 по базе цепи',
    },
    steps: [
      {
        kind: 'idea',
        title: { en: 'Attack the Pawn Chain Base', uk: 'Удар по базі ланцюга', ru: 'Удар по базе цепи' },
        bullets: [
          {
            en: '1...e6 prepares a backed-up 2...d5 to challenge White’s center.',
            uk: '1...e6 готує надійний удар 2...d5 по центру білих.',
            ru: '1...e6 готовит надёжный удар 2...d5 по центру белых.',
          },
          {
            en: 'If White pushes e5, immediately strike the base d4 with ...c5!',
            uk: 'Якщо білі грають e5, одразу бий по базі ланцюга ходом ...c5!',
            ru: 'Если белые двигают e5, сразу бей по базе цепи ходом ...c5!',
          },
        ],
        moves: ['e4', 'e6', 'd4', 'd5', 'e5', 'c5'],
        arrows: [
          { from: 'c5', to: 'd4', tone: 'green' },
          { from: 'd8', to: 'b6', tone: 'blue' },
        ],
      },
      {
        kind: 'plan',
        title: { en: 'Solve the Bad Bishop', uk: 'Проблема слона c8', ru: 'Проблема слона c8' },
        bullets: [
          {
            en: 'Pile onto d4 with ...c5, ...Nc6, and ...Qb6.',
            uk: 'Натискай на d4 ходами ...c5, ...Nc6 і ...Qb6.',
            ru: 'Дави на d4 ходами ...c5, ...Nc6 и ...Qb6.',
          },
          {
            en: 'Your c8 bishop is blocked by e6 — free it via ...Bd7–b5 or ...f6.',
            uk: 'Слон c8 закритий пішаком e6 — звільняй його через ...Bd7–b5 або ...f6.',
            ru: 'Слон c8 заперт пешкой e6 — выводи его через ...Bd7–b5 или подрыв ...f6.',
          },
        ],
        moves: ['e4', 'e6', 'd4', 'd5', 'e5', 'c5', 'c3', 'Nc6', 'Nf3', 'Qb6'],
        arrows: [
          { from: 'b6', to: 'd4', tone: 'green' },
          { from: 'c6', to: 'd4', tone: 'green' },
          { from: 'c8', to: 'd7', tone: 'orange' },
        ],
      },
      {
        kind: 'move_challenge',
        title: { en: 'Undermine the Center', uk: 'Підірви центр', ru: 'Подрывай центр' },
        prompt: {
          en: 'White closed the center with 3. e5. Play the essential French counterstrike!',
          uk: 'Білі закрили центр ходом 3. e5. Зроби головний французький контрудар!',
          ru: 'Белые закрыли центр ходом 3. e5. Сделай главный французский контрудар!',
        },
        moves: ['e4', 'e6', 'd4', 'd5', 'e5'],
        acceptedSans: ['c5'],
        explanation: {
          en: '3...c5! attacks d4 (the base of White’s pawn chain) before White consolidates.',
          uk: '3...c5! одразу атакує d4 — базу пішакового ланцюга білих.',
          ru: '3...c5! сразу атакует d4 — базу пешечной цепи белых.',
        },
      },
      {
        kind: 'quiz',
        title: { en: 'Principle Check', uk: 'Перевірка принципу', ru: 'Проверка принципа' },
        question: {
          en: 'Which piece is Black’s main strategic problem in the French Defense?',
          uk: 'Яка фігура є головною стратегічною проблемою чорних у Французькому захисті?',
          ru: 'Какая фигура — главная стратегическая проблема чёрных во Французской защите?',
        },
        moves: ['e4', 'e6', 'd4', 'd5'],
        arrows: [{ from: 'c8', to: 'd7', tone: 'orange' }],
        options: [
          {
            en: 'The light-squared bishop on c8 (blocked by the e6 pawn)',
            uk: 'Білопольний слон на c8 (закритий пішаком e6)',
            ru: 'Белопольный слон на c8 (заперт пешкой e6)',
          },
          {
            en: 'The dark-squared bishop on f8',
            uk: 'Чорнопольний слон на f8',
            ru: 'Чернопольный слон на f8',
          },
          {
            en: 'The rook on h8',
            uk: 'Тура на h8',
            ru: 'Ладья на h8',
          },
        ],
        correctIndex: 0,
        explanation: {
          en: 'Activating or trading off the c8 bishop (...Bd7–b5 or ...f6) solves Black’s game.',
          uk: 'Активація або розмін слона c8 повністю вирішує проблеми чорних.',
          ru: 'Активация или размен слона c8 полностью решает проблемы чёрных.',
        },
      },
    ],
  },

  'italian-game': {
    familyId: 'italian-game',
    side: 'white',
    handcrafted: true,
    tagline: {
      en: 'Rapid development targeting the weakest square f7',
      uk: 'Швидкий розвиток із прицілом на слабкий пункт f7',
      ru: 'Быстрое развитие с прицелом на самое слабое поле f7',
    },
    steps: [
      {
        kind: 'idea',
        title: { en: 'Aim Directly at f7', uk: 'Приціл на f7', ru: 'Прицел на f7' },
        bullets: [
          {
            en: '3. Bc4 targets f7 — defended only by Black’s king.',
            uk: '3. Bc4 націлений на f7 — єдине поле, захищене лише королем.',
            ru: '3. Bc4 бьёт по f7 — полю, защищённому только королём.',
          },
          {
            en: 'White castles in 4 moves and fights for the center with c3 + d4.',
            uk: 'Білі рокіруються за 4 ходи й готують прорив c3 + d4.',
            ru: 'Белые рокируются за 4 хода и готовят прорыв c3 + d4.',
          },
        ],
        moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4'],
        arrows: [
          { from: 'c4', to: 'f7', tone: 'green' },
          { from: 'c2', to: 'c3', tone: 'blue' },
        ],
      },
      {
        kind: 'plan',
        title: { en: 'Two Ways to Play', uk: 'Два головні плани', ru: 'Два главных плана' },
        bullets: [
          {
            en: 'Against 3...Bc5: play c3 + d4 (Giuoco Piano) or calm d3 (Pianissimo).',
            uk: 'Проти 3...Bc5: удар c3 + d4 або спокійний розвиток d3.',
            ru: 'Против 3...Bc5: прорыв c3 + d4 или спокойное развитие d3.',
          },
          {
            en: 'Against 3...Nf6: sharp 4. Ng5! attacks f7 immediately.',
            uk: 'Проти 3...Nf6: гостре 4. Ng5! одразу атакує пункт f7.',
            ru: 'Против 3...Nf6: острое 4. Ng5! сразу атакует пункт f7.',
          },
        ],
        moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5', 'c3', 'Nf6', 'd4'],
        arrows: [
          { from: 'd4', to: 'e5', tone: 'green' },
          { from: 'd4', to: 'c5', tone: 'green' },
        ],
      },
      {
        kind: 'move_challenge',
        title: { en: 'Strike the Center', uk: 'Удар по центру', ru: 'Удар по центру' },
        prompt: {
          en: 'After 3...Bc5 4. c3 Nf6, strike the center with tempo against the c5 bishop!',
          uk: 'Після 3...Bc5 4. c3 Nf6 вдар по центру з темпом на слона c5!',
          ru: 'После 3...Bc5 4. c3 Nf6 ударь по центру с темпом на слона c5!',
        },
        moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5', 'c3', 'Nf6'],
        acceptedSans: ['d4'],
        explanation: {
          en: '5. d4! seizes the center with tempo and opens lines while Black is still uncastled.',
          uk: '5. d4! захоплює центр із темпом, поки чорний король ще в центрі.',
          ru: '5. d4! захватывает центр с темпом, пока чёрный король ещё не рокировался.',
        },
      },
      {
        kind: 'quiz',
        title: { en: 'Principle Check', uk: 'Перевірка принципу', ru: 'Проверка принципа' },
        question: {
          en: 'Why does White play 4. c3 in the Italian Game?',
          uk: 'Навіщо білі грають 4. c3 в Італійській партії?',
          ru: 'Зачем белые играют 4. c3 в Итальянской партии?',
        },
        moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5', 'c3'],
        arrows: [
          { from: 'd2', to: 'd4', tone: 'green' },
          { from: 'c4', to: 'b3', tone: 'blue' },
        ],
        options: [
          {
            en: 'To support the d4 pawn break and create a retreat square on b3/c2 for the bishop',
            uk: 'Щоб підготувати прорив d4 і дати слону відступ на b3/c2',
            ru: 'Чтобы поддержать прорыв d4 и дать слону отступление на b3/c2',
          },
          {
            en: 'To develop the b1 knight to c3 on the next move',
            uk: 'Щоб вивести коня b1 на c3 наступним ходом',
            ru: 'Чтобы вывести коня b1 на c3 следующим ходом',
          },
          {
            en: 'To stop Black from castling kingside',
            uk: 'Щоб завадити рокіровці чорних',
            ru: 'Чтобы помешать рокировке чёрных',
          },
        ],
        correctIndex: 0,
        explanation: {
          en: 'c3 supports d4 AND gives your prized Italian bishop a safe hideout on b3/c2.',
          uk: 'c3 підтримує d4 і дає цінному італійському слону відхід на b3/c2.',
          ru: 'c3 поддерживает d4 и даёт ценному итальянскому слону отход на b3/c2.',
        },
      },
    ],
  },

  'kings-indian-defense': {
    familyId: 'kings-indian-defense',
    side: 'black',
    handcrafted: true,
    tagline: {
      en: 'Let White build a center, then blow it up and mate the king',
      uk: 'Віддай центр білим, а потім підірви його й атакуй короля',
      ru: 'Отдай центр белым, а затем взорви его и атакуй короля',
    },
    steps: [
      {
        kind: 'idea',
        title: { en: 'Hypermodern Setup', uk: 'Гіпермодерністська схема', ru: 'Гипермодернистская схема' },
        bullets: [
          {
            en: 'Fianchetto the bishop to g7 and castle safely before hitting the center.',
            uk: 'Фіанкетуй слона на g7 і рокіруйся перед ударом по центру.',
            ru: 'Фианкеттируй слона на g7 и рокируйся перед ударом по центру.',
          },
          {
            en: 'Strike back with ...e5 (or ...c5) once White commits their pawns.',
            uk: 'Бий у відповідь ходом ...e5 (або ...c5), коли білі висунуть центр.',
            ru: 'Бей в ответ ходом ...e5 (или ...c5), когда белые выдвинут пешки.',
          },
        ],
        moves: ['d4', 'Nf6', 'c4', 'g6', 'Nc3', 'Bg7', 'e4', 'd6', 'Nf3', 'O-O'],
        arrows: [
          { from: 'g7', to: 'b2', tone: 'green' },
          { from: 'e7', to: 'e5', tone: 'blue' },
        ],
      },
      {
        kind: 'plan',
        title: { en: 'Kingside Storm (...f5)', uk: 'Штурм короля (...f5)', ru: 'Штурм короля (...f5)' },
        bullets: [
          {
            en: 'When White locks the center with d5, drop the knight (...Ne8/Nh5) and push ...f5!',
            uk: 'Коли білі закривають центр ходом d5 — прибери коня й грай ...f5!',
            ru: 'Когда белые закрывают центр ходом d5 — убери коня и прорывайся ...f5!',
          },
          {
            en: 'White races on the queenside; Black storms the white king.',
            uk: 'Білі наступають на ферзевому, а чорні штурмують короля білих.',
            ru: 'Белые давят на ферзевом, а чёрные штурмуют короля белых.',
          },
        ],
        moves: ['d4', 'Nf6', 'c4', 'g6', 'Nc3', 'Bg7', 'e4', 'd6', 'Nf3', 'O-O', 'Be2', 'e5', 'O-O', 'Nc6', 'd5', 'Ne7'],
        arrows: [
          { from: 'f6', to: 'd7', tone: 'blue' },
          { from: 'f7', to: 'f5', tone: 'orange' },
        ],
      },
      {
        kind: 'move_challenge',
        title: { en: 'Strike the Center', uk: 'Удар по центру', ru: 'Удар по центру' },
        prompt: {
          en: 'Your king is safe on g8 and bishop rules g7. Challenge White’s center with the main KID break!',
          uk: 'Король у безпеці, слон на g7 готовий. Завдай головного удару по центру!',
          ru: 'Король в безопасности, слон на g7 готов. Нанеси главный удар по центру!',
        },
        moves: ['d4', 'Nf6', 'c4', 'g6', 'Nc3', 'Bg7', 'e4', 'd6', 'Nf3', 'O-O', 'Be2'],
        acceptedSans: ['e5'],
        explanation: {
          en: '6...e5! fights for space and forces White to decide whether to close with d5 or trade.',
          uk: '6...e5! бореться за центр і змушує білих визначитися з пішаковою структурою.',
          ru: '6...e5! борется за центр и заставляет белых определиться со структурой.',
        },
      },
      {
        kind: 'quiz',
        title: { en: 'Principle Check', uk: 'Перевірка принципу', ru: 'Проверка принципа' },
        question: {
          en: 'Once White closes the center with d5, what is Black’s signature pawn break?',
          uk: 'Коли білі закривають центр ходом d5, який головний пішаковий прорив чорних?',
          ru: 'Когда белые закрывают центр ходом d5, какой главный пешечный прорыв чёрных?',
        },
        moves: ['d4', 'Nf6', 'c4', 'g6', 'Nc3', 'Bg7', 'e4', 'd6', 'Nf3', 'O-O', 'Be2', 'e5', 'd5'],
        arrows: [{ from: 'f7', to: 'f5', tone: 'orange' }],
        options: [
          { en: '...f5 (kingside attack)', uk: '...f5 (атака на королівському фланзі)', ru: '...f5 (атака на королевском фланге)' },
          { en: '...a5–a4', uk: '...a5–a4', ru: '...a5–a4' },
          { en: '...b6–Ba6', uk: '...b6–Ba6', ru: '...b6–Ba6' },
        ],
        correctIndex: 0,
        explanation: {
          en: 'Closed center points Black’s pawn chain toward the kingside — ...f5 starts the mating storm!',
          uk: 'Пішаковий ланцюг чорних вказує на королівський фланг — ...f5 запускає матову атаку!',
          ru: 'Пешечная цепь чёрных указывает на королевский фланг — ...f5 запускает матовую атаку!',
        },
      },
    ],
  },

  'caro-kann-defense': {
    familyId: 'caro-kann-defense',
    side: 'black',
    handcrafted: true,
    tagline: {
      en: 'Ultra-solid structure without blocking your light-squared bishop',
      uk: 'Надміцна структура без заблокованого білопольного слона',
      ru: 'Сверхнадёжная структура без запертого белопольного слона',
    },
    steps: [
      {
        kind: 'idea',
        title: { en: 'Better Than the French Bishop', uk: 'Вільний білопольний слон', ru: 'Свободный слон c8' },
        bullets: [
          {
            en: '1...c6 prepares 2...d5 while leaving the c8–h3 diagonal wide open.',
            uk: '1...c6 готує 2...d5, залишаючи діагональ c8–h3 відкритою.',
            ru: '1...c6 готовит 2...d5, оставляя диагональ c8–h3 открытой.',
          },
          {
            en: 'Develop ...Bf5 (or ...Bg4) BEFORE closing the chain with ...e6.',
            uk: 'Виведи ...Bf5 (або ...Bg4) ДО ходу ...e6.',
            ru: 'Выведи ...Bf5 (или ...Bg4) ДО того, как закроешь цепь ходом ...e6.',
          },
        ],
        moves: ['e4', 'c6', 'd4', 'd5', 'e5', 'Bf5'],
        arrows: [
          { from: 'c8', to: 'f5', tone: 'green' },
          { from: 'e7', to: 'e6', tone: 'blue' },
        ],
      },
      {
        kind: 'plan',
        title: { en: 'Endgame Edge & ...c5 Break', uk: 'Сила в ендшпілі та прорив ...c5', ru: 'Сила в эндшпиле и прорыв ...c5' },
        bullets: [
          {
            en: 'Once ...Bf5 and ...e6 are in, strike d4 with ...c5.',
            uk: 'Після ...Bf5 і ...e6 підривай d4 ходом ...c5.',
            ru: 'После ...Bf5 и ...e6 подрывай d4 ходом ...c5.',
          },
          {
            en: 'Black has almost zero pawn weaknesses — trades favor Black.',
            uk: 'У чорних майже немає слабких пішаків — розміни на користь чорних.',
            ru: 'У чёрных почти нет пешечных слабостей — размены на руку чёрным.',
          },
        ],
        moves: ['e4', 'c6', 'd4', 'd5', 'e5', 'Bf5', 'Nf3', 'e6', 'Be2', 'c5'],
        arrows: [{ from: 'c5', to: 'd4', tone: 'green' }],
      },
      {
        kind: 'move_challenge',
        title: { en: 'Free Your Bishop First!', uk: 'Звільни слона першим!', ru: 'Выведи слона первым!' },
        prompt: {
          en: 'White pushed 3. e5. Develop your light-squared bishop OUTSIDE the pawn chain before playing ...e6!',
          uk: 'Білі зіграли 3. e5. Виведи білопольного слона ЗА межі пішакового ланцюга до ходу ...e6!',
          ru: 'Белые сыграли 3. e5. Выведи белопольного слона ЗА пределы пешечной цепи до хода ...e6!',
        },
        moves: ['e4', 'c6', 'd4', 'd5', 'e5'],
        acceptedSans: ['Bf5', 'c5'],
        explanation: {
          en: '3...Bf5! solves the light-squared bishop permanently before ...e6 locks the diagonal.',
          uk: '3...Bf5! назавжди вирішує долю слона до того, як ...e6 закриє діагональ.',
          ru: '3...Bf5! навсегда решает судьбу слона до того, как ...e6 перекроет диагональ.',
        },
      },
      {
        kind: 'quiz',
        title: { en: 'Principle Check', uk: 'Перевірка принципу', ru: 'Проверка принципа' },
        question: {
          en: 'What is the #1 advantage of 1...c6 (Caro-Kann) compared to 1...e6 (French)?',
          uk: 'Яка головна перевага 1...c6 (Каро–Канн) порівняно з 1...e6 (Французькою)?',
          ru: 'В чём главное преимущество 1...c6 (Каро–Канн) перед 1...e6 (Французской)?',
        },
        moves: ['e4', 'c6', 'd4', 'd5'],
        options: [
          {
            en: 'Black’s c8 bishop stays free to develop to f5 or g4',
            uk: 'Слон c8 залишається вільним для виходу на f5 або g4',
            ru: 'Слон c8 остаётся свободным для выхода на f5 или g4',
          },
          {
            en: 'Black wins the e4 pawn by force on move 2',
            uk: 'Чорні форсовано виграють пішака e4 на 2-му ході',
            ru: 'Чёрные форсированно выигрывают пешку e4 на 2-м ходу',
          },
          {
            en: 'Black can develop the b8 knight to c6 immediately',
            uk: 'Чорні можуть одразу вивести коня b8 на c6',
            ru: 'Чёрные могут сразу вывести коня b8 на c6',
          },
        ],
        correctIndex: 0,
        explanation: {
          en: 'Keeping the c8 bishop active is the heart and soul of the Caro-Kann.',
          uk: 'Активний білопольний слон c8 — головна фішка Захисту Каро–Канн.',
          ru: 'Активный белопольный слон c8 — главная фишка Защиты Каро–Канн.',
        },
      },
    ],
  },

  'london-system': {
    familyId: 'london-system',
    side: 'white',
    handcrafted: true,
    tagline: {
      en: 'Universal rock-solid triangle setup that works against almost anything',
      uk: 'Універсальна міцна піраміда, що працює майже проти будь-якого захисту',
      ru: 'Универсальная крепкая пирамида, работающая почти против любой защиты',
    },
    steps: [
      {
        kind: 'idea',
        title: { en: 'The London Pyramid', uk: 'Лондонська піраміда', ru: 'Лондонская пирамида' },
        bullets: [
          {
            en: 'Bring the dark-squared bishop to f4 BEFORE playing e3.',
            uk: 'Виведи чорнопольного слона на f4 ДО ходу e3.',
            ru: 'Выведи чернопольного слона на f4 ДО хода e3.',
          },
          {
            en: 'Build the c3–d4–e3 pawn triangle controlling e5.',
            uk: 'Побудуй міцний трикутник пішаків c3–d4–e3 з контролем e5.',
            ru: 'Построй крепкий треугольник c3–d4–e3 с контролем поля e5.',
          },
        ],
        moves: ['d4', 'd5', 'Bf4', 'Nf6', 'e3', 'e6', 'Nf3', 'Bd6', 'Bg3', 'O-O', 'Bd3', 'c5', 'c3'],
        arrows: [
          { from: 'c3', to: 'd4', tone: 'green' },
          { from: 'e3', to: 'd4', tone: 'green' },
          { from: 'f3', to: 'e5', tone: 'blue' },
        ],
      },
      {
        kind: 'plan',
        title: { en: 'Outpost on e5 & Kingside Attack', uk: 'Форпост e5 та атака', ru: 'Форпост e5 и атака' },
        bullets: [
          {
            en: 'Plant your knight on the ironclad e5 outpost.',
            uk: 'Посади коня на залізобетонний форпост e5.',
            ru: 'Поставь коня на железобетонный форпост e5.',
          },
          {
            en: 'If Black trades ...Bxg3, recapture hxg3 to open the h-file for your rook!',
            uk: 'Якщо чорні поб’ють ...Bxg3, бий hxg3 — відкриєш лінію h для тури!',
            ru: 'Если чёрные побьют ...Bxg3, бей hxg3 — откроешь линию h для ладьи!',
          },
        ],
        moves: ['d4', 'd5', 'Bf4', 'Nf6', 'e3', 'e6', 'Nf3', 'Bd6', 'Bg3'],
        arrows: [
          { from: 'h2', to: 'g3', tone: 'orange' },
          { from: 'f3', to: 'e5', tone: 'green' },
        ],
      },
      {
        kind: 'move_challenge',
        title: { en: 'Signature London Move', uk: 'Фірмовий хід Лондона', ru: 'Фирменный ход Лондона' },
        prompt: {
          en: 'After 1. d4 d5 2. Nf3 Nf6, deploy the signature London bishop outside the pawn chain!',
          uk: 'Після 1. d4 d5 2. Nf3 Nf6 виведи фірмового лондонського слона за ланцюг!',
          ru: 'После 1. d4 d5 2. Nf3 Nf6 выведи фирменного лондонского слона за цепь!',
        },
        moves: ['d4', 'd5', 'Nf3', 'Nf6'],
        acceptedSans: ['Bf4'],
        explanation: {
          en: '3. Bf4! controls e5 and stays active before White closes the diagonal with e3.',
          uk: '3. Bf4! бере під контроль e5 і залишається активним до ходу e3.',
          ru: '3. Bf4! берёт под контроль e5 и остаётся активным до хода e3.',
        },
      },
      {
        kind: 'quiz',
        title: { en: 'Principle Check', uk: 'Перевірка принципу', ru: 'Проверка принципа' },
        question: {
          en: 'When Black challenges your bishop with ...Bd6 and you retreat Bg3, how should you recapture after ...Bxg3?',
          uk: 'Коли чорні б’ють слона ...Bxg3, чим краще побити у відповідь?',
          ru: 'Когда чёрные бьют слона ...Bxg3, чем лучше взять в ответ?',
        },
        moves: ['d4', 'd5', 'Bf4', 'Nf6', 'e3', 'e6', 'Nf3', 'Bd6', 'Bg3', 'Bxg3'],
        arrows: [{ from: 'h2', to: 'g3', tone: 'green' }],
        options: [
          {
            en: 'hxg3 — opens the h-file for the rook and strengthens center control',
            uk: 'hxg3 — відкриває лінію h для тури й посилює контроль центру',
            ru: 'hxg3 — открывает линию h для ладьи и усиливает контроль центра',
          },
          {
            en: 'fxg3 — opens the f-file immediately',
            uk: 'fxg3 — одразу відкриває лінію f',
            ru: 'fxg3 — сразу открывает линию f',
          },
          {
            en: 'Never retreat to g3, always trade on d6',
            uk: 'Ніколи не відходити на g3, завжди бити на d6',
            ru: 'Никогда не отходить на g3, всегда бить на d6',
          },
        ],
        correctIndex: 0,
        explanation: {
          en: 'hxg3 gives White a free open h-file aimed straight at Black’s castled king.',
          uk: 'hxg3 дарує білим відкриту лінію h прямо на рокірованого короля чорних.',
          ru: 'hxg3 дарит белым открытую линию h прямо на рокированного короля чёрных.',
        },
      },
    ],
  },

  'kings-gambit': {
    familyId: 'kings-gambit',
    side: 'white',
    handcrafted: true,
    tagline: {
      en: 'Romantic fire — sacrifice the f-pawn to rip open the f-file and center',
      uk: 'Романтичний вогонь — жертва пішака f заради лінії f і центру',
      ru: 'Романтический огонь — жертва пешки f ради открытой линии f и центра',
    },
    steps: [
      {
        kind: 'idea',
        title: { en: 'Open the f-File', uk: 'Відкрий лінію f', ru: 'Открой линию f' },
        bullets: [
          {
            en: '2. f4 deflects Black’s e5 pawn so White can build a full d4 + e4 center.',
            uk: '2. f4 відволікає пішака e5, щоб захопити весь центр ходами d4 + e4.',
            ru: '2. f4 отвлекает пешку e5, чтобы захватить весь центр ходами d4 + e4.',
          },
          {
            en: 'After castling kingside, your rook rockets down the open f-file toward f7.',
            uk: 'Після короткої рокіровки твоя тура одразу стріляє по відкритій лінії f у f7.',
            ru: 'После короткой рокировки твоя ладья сразу стреляет по открытой линии f в пункт f7.',
          },
        ],
        moves: ['e4', 'e5', 'f4', 'exf4', 'Nf3'],
        arrows: [
          { from: 'f1', to: 'f7', tone: 'orange' },
          { from: 'd2', to: 'd4', tone: 'green' },
        ],
      },
      {
        kind: 'plan',
        title: { en: 'Guard h4 & Attack Fast', uk: 'Захисти h4 і атакуй', ru: 'Прикрой h4 и атакуй' },
        bullets: [
          {
            en: '3. Nf3 stops the annoying 3...Qh4+ check immediately.',
            uk: '3. Nf3 одразу перекриває небезпечний шах 3...Qh4+.',
            ru: '3. Nf3 сразу перекрывает опасный шах 3...Qh4+.',
          },
          {
            en: 'Every tempo counts: develop Bc4, push d4, castle kingside, and reclaim f4 with the bishop.',
            uk: 'Кожен темп на вагу золота: виведи Bc4, штовхни d4, рокіруй і відіграй пішака на f4 слоном.',
            ru: 'Каждый темп на вес золота: выведи Bc4, захвати центр на d4, рокируй и отыграй пешку на f4 слоном.',
          },
        ],
        moves: ['e4', 'e5', 'f4', 'exf4', 'Nf3', 'd6', 'Bc4'],
        arrows: [
          { from: 'c4', to: 'f7', tone: 'green' },
          { from: 'c1', to: 'f4', tone: 'blue' },
        ],
      },
      {
        kind: 'move_challenge',
        title: { en: 'Stop the Queen Check!', uk: 'Зупини шах ферзем!', ru: 'Останови шах ферзём!' },
        prompt: {
          en: 'Black accepted with 2...exf4. Develop a piece that prevents 3...Qh4+!',
          uk: 'Чорні прийняли гамбіт 2...exf4. Виведи фігуру, що перекриває шах 3...Qh4+!',
          ru: 'Чёрные приняли гамбит 2...exf4. Выведи фигуру, которая не пускает ферзя на h4!',
        },
        moves: ['e4', 'e5', 'f4', 'exf4'],
        acceptedSans: ['Nf3'],
        explanation: {
          en: '3. Nf3! develops with control of h4 and prepares Bc4 + d4 + O-O.',
          uk: '3. Nf3! бере під контроль h4 і готує швидкий розвиток Bc4 + d4 + O-O.',
          ru: '3. Nf3! берёт под контроль h4 и готовит быстрый удар Bc4 + d4 + O-O.',
        },
      },
      {
        kind: 'quiz',
        title: { en: 'Principle Check', uk: 'Перевірка принципу', ru: 'Проверка принципа' },
        question: {
          en: 'What is White’s main compensation for the f4 pawn?',
          uk: 'Яка головна компенсація білих за пожертвуваного пішака f4?',
          ru: 'В чём главная компенсация белых за пожертвованную пешку f4?',
        },
        moves: ['e4', 'e5', 'f4', 'exf4', 'Nf3'],
        options: [
          {
            en: 'Full central control (d4 + e4), rapid development, and an open f-file',
            uk: 'Повний контроль центру (d4 + e4), темп розвитку й відкрита лінія f',
            ru: 'Полный контроль центра (d4 + e4), темп развития и открытая линия f',
          },
          {
            en: 'A safer king on the kingside',
            uk: 'Більш захищений король на королівському фланзі',
            ru: 'Более защищённый король на королевском фланге',
          },
          {
            en: 'A better pawn structure in the endgame',
            uk: 'Краща пішакова структура в ендшпілі',
            ru: 'Лучшая пешечная структура в эндшпиле',
          },
        ],
        correctIndex: 0,
        explanation: {
          en: 'In King’s Gambit you trade king safety for explosive central space and open attacking lines.',
          uk: 'У Королівському гамбіті ти міняєш безпеку короля на центр і вибухову атаку.',
          ru: 'В Королевском гамбите ты меняешь покой короля на центр и взрывную атаку.',
        },
      },
    ],
  },

  'english-opening': {
    familyId: 'english-opening',
    side: 'white',
    handcrafted: true,
    tagline: {
      en: 'Flexible flank fight for d5 with a monster g2 bishop',
      uk: 'Гнучка флангова боротьба за d5 із потужним слоном на g2',
      ru: 'Гибкая фланговая борьба за поле d5 с мощным слоном на g2',
    },
    steps: [
      {
        kind: 'idea',
        title: { en: 'Own the d5 Square', uk: 'Контроль поля d5', ru: 'Контроль поля d5' },
        bullets: [
          {
            en: '1. c4 immediately fights for the dark square d5 from the flank.',
            uk: '1. c4 одразу бореться за поле d5 з флангу.',
            ru: '1. c4 сразу берёт под контроль поле d5 с фланга.',
          },
          {
            en: 'Combine Nc3 + g3 + Bg2 to aim three pieces directly at d5.',
            uk: 'З’єднай Nc3 + g3 + Bg2 — три фігури тиснуть на d5.',
            ru: 'Соедини Nc3 + g3 + Bg2 — три фигуры давят прямо на d5.',
          },
        ],
        moves: ['c4', 'e5', 'Nc3', 'Nf6', 'g3', 'd5', 'cxd5', 'Nxd5', 'Bg2'],
        arrows: [
          { from: 'g2', to: 'd5', tone: 'green' },
          { from: 'c3', to: 'd5', tone: 'green' },
        ],
      },
      {
        kind: 'plan',
        title: { en: 'Reversed Sicilian', uk: 'Зворотна Сициліанка', ru: 'Обратная Сицилианка' },
        bullets: [
          {
            en: 'Against 1...e5, you play a Sicilian Defense with an EXTRA tempo!',
            uk: 'Проти 1...e5 ти граєш Сицилійський захист із ЗАЙВИМ темпом!',
            ru: 'Против 1...e5 ты играешь Сицилианскую защиту с ЛИШНИМ темпом!',
          },
          {
            en: 'Expand smoothly on the queenside with Rb1 and b4.',
            uk: 'Розгортай наступ на ферзевому фланзі ходами Rb1 і b4.',
            ru: 'Разворачивай наступление на ферзевом фланге ходами Rb1 и b4.',
          },
        ],
        moves: ['c4', 'e5', 'Nc3', 'Nc6', 'g3', 'g6', 'Bg2', 'Bg7', 'd3', 'd6', 'Rb1'],
        arrows: [
          { from: 'b2', to: 'b4', tone: 'green' },
          { from: 'g2', to: 'b7', tone: 'blue' },
        ],
      },
      {
        kind: 'move_challenge',
        title: { en: 'Fianchetto the Dragon Bishop', uk: 'Фіанкетуй слона', ru: 'Фианкеттируй слона' },
        prompt: {
          en: 'After 1. c4 e5 2. Nc3 Nf6 3. g3 Nc6, place your bishop on the long diagonal!',
          uk: 'Після 1. c4 e5 2. Nc3 Nf6 3. g3 Nc6 постав слона на велику діагональ!',
          ru: 'После 1. c4 e5 2. Nc3 Nf6 3. g3 Nc6 поставь слона на большую диагональ!',
        },
        moves: ['c4', 'e5', 'Nc3', 'Nf6', 'g3', 'Nc6'],
        acceptedSans: ['Bg2'],
        explanation: {
          en: '4. Bg2! rules the h1–a8 diagonal and locks down d5.',
          uk: '4. Bg2! захоплює велику діагональ h1–a8 і контролює d5.',
          ru: '4. Bg2! захватывает большую диагональ h1–a8 и контролирует d5.',
        },
      },
      {
        kind: 'quiz',
        title: { en: 'Principle Check', uk: 'Перевірка принципу', ru: 'Проверка принципа' },
        question: {
          en: 'Which central square is the prime target of White’s c4 + Nc3 + Bg2 setup?',
          uk: 'Яке центральне поле є головною ціллю схеми c4 + Nc3 + Bg2?',
          ru: 'Какое центральное поле — главная цель схемы c4 + Nc3 + Bg2?',
        },
        moves: ['c4', 'e5', 'Nc3', 'Nc6', 'g3', 'Nf6', 'Bg2'],
        options: [
          { en: 'd5', uk: 'd5', ru: 'd5' },
          { en: 'f7', uk: 'f7', ru: 'f7' },
          { en: 'h6', uk: 'h6', ru: 'h6' },
        ],
        correctIndex: 0,
        explanation: {
          en: 'Controlling d5 stops Black’s central break and anchors White’s queenside play.',
          uk: 'Контроль поля d5 сковує центр чорних і живить гру на ферзевому фланзі.',
          ru: 'Контроль поля d5 сковывает центр чёрных и питает игру на ферзевом фланге.',
        },
      },
    ],
  },

  'nimzo-indian-defense': {
    familyId: 'nimzo-indian-defense',
    side: 'black',
    handcrafted: true,
    tagline: {
      en: 'Control e4 by pinning Nc3 and crippling White’s queenside pawns',
      uk: 'Контролюй e4 зв’язкою Nc3 і руйнуй пішаків білих на ферзевому фланзі',
      ru: 'Контролируй e4 связкой Nc3 и порти пешки белых на ферзевом фланге',
    },
    steps: [
      {
        kind: 'idea',
        title: { en: 'Fight for e4 Indirectly', uk: 'Непряма боротьба за e4', ru: 'Непрямая борьба за e4' },
        bullets: [
          {
            en: '3...Bb4 pins the c3 knight so White cannot easily push e4.',
            uk: '3...Bb4 зв’язує коня c3, заважаючи білим провести e4.',
            ru: '3...Bb4 связывает коня c3, мешая белым провести e4.',
          },
          {
            en: 'Be ready to trade ...Bxc3+ to saddle White with doubled c-pawns.',
            uk: 'Будь готовий розміняти ...Bxc3+, щоб здвоїти білим пішаки c.',
            ru: 'Будь готов разменять ...Bxc3+, чтобы сдвоить белым пешки c.',
          },
        ],
        moves: ['d4', 'Nf6', 'c4', 'e6', 'Nc3', 'Bb4'],
        arrows: [
          { from: 'b4', to: 'c3', tone: 'green' },
          { from: 'f6', to: 'e4', tone: 'blue' },
        ],
      },
      {
        kind: 'plan',
        title: { en: 'Blockade & Target c4', uk: 'Блокада й атака c4', ru: 'Блокада и атака на c4' },
        bullets: [
          {
            en: 'After trading on c3 to double White’s pawns, lock down the weak c4-pawn with c5, knight to c6, and bishop to a6.',
            uk: 'Після розміну на c3 затискай слабкий пішак c4 ходами пешки на c5, коня на c6 і слона на a6.',
            ru: 'После размена на c3 атакуй слабую пешку c4, выводя пешку на c5, коня на c6 и слона на a6.',
          },
          {
            en: 'Fast castling (...O-O) lets Black strike before White’s bishop pair wakes up.',
            uk: 'Швидка рокіровка (...O-O) дозволяє бити, поки пара слонів білих спить.',
            ru: 'Быстрая рокировка (...O-O) позволяет бить, пока пара слонов белых не ожила.',
          },
        ],
        moves: ['d4', 'Nf6', 'c4', 'e6', 'Nc3', 'Bb4', 'e3', 'O-O', 'Bd3', 'd5', 'Nf3', 'c5'],
        arrows: [
          { from: 'c5', to: 'd4', tone: 'green' },
          { from: 'b4', to: 'c3', tone: 'orange' },
        ],
      },
      {
        kind: 'move_challenge',
        title: { en: 'Pin the Knight!', uk: 'Зв’яжи коня!', ru: 'Свяжи коня!' },
        prompt: {
          en: 'White played 3. Nc3 preparing e4. Play the signature Nimzo-Indian pin!',
          uk: 'Білі зіграли 3. Nc3, готуючи e4. Зроби фірмову зв’язку Німцовича!',
          ru: 'Белые сыграли 3. Nc3, готовя e4. Сделай фирменную связку Нимцовича!',
        },
        moves: ['d4', 'Nf6', 'c4', 'e6', 'Nc3'],
        acceptedSans: ['Bb4'],
        explanation: {
          en: '3...Bb4! neutralizes the knight’s control of e4 and develops toward rapid castling.',
          uk: '3...Bb4! знімає контроль коня над e4 і готує швидку рокіровку.',
          ru: '3...Bb4! снимает контроль коня над e4 и готовит быструю рокировку.',
        },
      },
      {
        kind: 'quiz',
        title: { en: 'Principle Check', uk: 'Перевірка принципу', ru: 'Проверка принципа' },
        question: {
          en: 'What is Black willingly trading for doubled White c-pawns when playing ...Bxc3+?',
          uk: 'Що чорні віддають в обмін на здвоєні пішаки c білих після ...Bxc3+?',
          ru: 'Что чёрные отдают взамен на сдвоенные пешки c белых после ...Bxc3+?',
        },
        moves: ['d4', 'Nf6', 'c4', 'e6', 'Nc3', 'Bb4', 'a3', 'Bxc3+', 'bxc3'],
        options: [
          {
            en: 'The bishop pair — so Black must keep the position closed and attack c4',
            uk: 'Пару слонів — тому чорні тримають позицію закритою і тиснуть на c4',
            ru: 'Пару слонов — поэтому чёрные держат позицию закрытой и давят на c4',
          },
          { en: 'A full rook', uk: 'Цілу туру', ru: 'Целую ладью' },
          { en: 'The right to castle', uk: 'Право на рокіровку', ru: 'Право на рокировку' },
        ],
        correctIndex: 0,
        explanation: {
          en: 'Closed positions neutralize White’s bishop pair while exposing the weak doubled c4 pawn.',
          uk: 'У закритій позиції пара слонів не працює, а слабкий пішак c4 стає мішенню.',
          ru: 'В закрытой позиции пара слонов не работает, а слабая пешка c4 становится мишенью.',
        },
      },
    ],
  },

  'grunfeld-defense': {
    familyId: 'grunfeld-defense',
    side: 'black',
    handcrafted: true,
    tagline: {
      en: 'Hand White a huge center — then shatter it from long range',
      uk: 'Віддай білим великий центр — і рознеси його здалеку',
      ru: 'Отдай белым огромный центр — и разнеси его дальнобойными фигурами',
    },
    steps: [
      {
        kind: 'idea',
        title: { en: 'Target the d4 Anchor', uk: 'Приціл на пункт d4', ru: 'Прицел на пункт d4' },
        bullets: [
          {
            en: '3...d5 provokes White into building a big e4+d4 center.',
            uk: '3...d5 провокує білих побудувати великий центр e4+d4.',
            ru: '3...d5 провоцирует белых построить огромный центр e4+d4.',
          },
          {
            en: 'Then ...Bg7, ...c5, and ...Nc6 hammer d4 until the center collapses.',
            uk: 'Далі ...Bg7, ...c5 і ...Nc6 розбивають d4 вщент.',
            ru: 'Затем ...Bg7, ...c5 и ...Nc6 бьют по d4, пока центр не рухнет.',
          },
        ],
        moves: ['d4', 'Nf6', 'c4', 'g6', 'Nc3', 'd5', 'cxd5', 'Nxd5', 'e4', 'Nxc3', 'bxc3', 'Bg7'],
        arrows: [
          { from: 'g7', to: 'd4', tone: 'green' },
          { from: 'c7', to: 'c5', tone: 'orange' },
        ],
      },
      {
        kind: 'plan',
        title: { en: 'Queenside Passed Pawn', uk: 'Прохідний пішак на фланзі', ru: 'Проходная на ферзевом фланге' },
        bullets: [
          {
            en: 'Never let White’s center sit peacefully — hit it immediately with ...c5!',
            uk: 'Не давай центру білих укріпитися — бий ...c5 без зволікань!',
            ru: 'Не давай центру белых укрепиться — подрывай его ходом ...c5!',
          },
          {
            en: 'In endgames, Black’s 2-vs-1 queenside majority often decides the game.',
            uk: 'В ендшпілі перевага чорних 2 проти 1 на ферзевому часто вирішує партію.',
            ru: 'В эндшпиле большинство чёрных 2 против 1 на ферзевом часто решает партию.',
          },
        ],
        moves: ['d4', 'Nf6', 'c4', 'g6', 'Nc3', 'd5', 'cxd5', 'Nxd5', 'e4', 'Nxc3', 'bxc3', 'Bg7', 'Nf3', 'c5'],
        arrows: [
          { from: 'c5', to: 'd4', tone: 'green' },
          { from: 'g7', to: 'd4', tone: 'green' },
        ],
      },
      {
        kind: 'move_challenge',
        title: { en: 'Blow Up the Center!', uk: 'Підірви центр!', ru: 'Взорви центр!' },
        prompt: {
          en: 'White built the dream center with e4+d4. Strike d4 right now!',
          uk: 'Білі збудували великий центр e4+d4. Вдар по d4 прямо зараз!',
          ru: 'Белые построили большой центр e4+d4. Ударь по d4 прямо сейчас!',
        },
        moves: ['d4', 'Nf6', 'c4', 'g6', 'Nc3', 'd5', 'cxd5', 'Nxd5', 'e4', 'Nxc3', 'bxc3', 'Bg7', 'Nf3'],
        acceptedSans: ['c5'],
        explanation: {
          en: '7...c5! immediately puts White’s d4 pawn under crossfire from c5 and the g7 bishop.',
          uk: '7...c5! бере d4 під перехресний вогонь із пішака c5 та слона g7.',
          ru: '7...c5! берёт d4 под перекрёстный огонь пешки c5 и слона g7.',
        },
      },
      {
        kind: 'quiz',
        title: { en: 'Principle Check', uk: 'Перевірка принципу', ru: 'Проверка принципа' },
        question: {
          en: 'What happens if Black plays passively in the Grünfeld and forgets ...c5?',
          uk: 'Що станеться, якщо чорні гратимуть пасивно в Грюнфельді без підриву ...c5?',
          ru: 'Что случится, если чёрные сыграют пассивно в Грюнфельде и забудут про ...c5?',
        },
        moves: ['d4', 'Nf6', 'c4', 'g6', 'Nc3', 'd5', 'cxd5', 'Nxd5', 'e4', 'Nxc3', 'bxc3', 'Bg7'],
        options: [
          {
            en: 'White consolidates the huge center and rolls Black off the board',
            uk: 'Білі зміцнять величезний центр і просто задавлять чорних',
            ru: 'Белые укрепят огромный центр и просто раздавят чёрных',
          },
          { en: 'Nothing — Black is already up a pawn', uk: 'Нічого — у чорних зайвий пішак', ru: 'Ничего — у чёрных лишняя пешка' },
          { en: 'White automatically loses the a2 pawn', uk: 'Білі втратять пішака a2', ru: 'Белые потеряют пешку a2' },
        ],
        correctIndex: 0,
        explanation: {
          en: 'The Grünfeld demands concrete energy: strike the center with ...c5 and piece pressure.',
          uk: 'Грюнфельд вимагає енергії: центр білих треба атакувати одразу.',
          ru: 'Грюнфельд требует энергии: центр белых нужно расшатывать немедленно.',
        },
      },
    ],
  },

  'scotch-game': {
    familyId: 'scotch-game',
    side: 'white',
    handcrafted: true,
    tagline: {
      en: 'Open the center on move 3 for fast, direct tactical play',
      uk: 'Відкрий центр уже на 3-му ході для прямої тактичної гри',
      ru: 'Открой центр уже на 3-м ходу для быстрой тактической игры',
    },
    steps: [
      {
        kind: 'idea',
        title: { en: 'Immediate Central Clash', uk: 'Негайний удар по центру', ru: 'Немедленный удар по центру' },
        bullets: [
          {
            en: '3. d4 immediately challenges e5 and forces Black to capture 3...exd4.',
            uk: '3. d4 одразу атакує e5 і змушує чорних бити 3...exd4.',
            ru: '3. d4 сразу атакует e5 и заставляет чёрных бить 3...exd4.',
          },
          {
            en: 'White gets open diagonals for both bishops and extra space with e4.',
            uk: 'Білі отримують відкриті діагоналі для обох слонів і простір із e4.',
            ru: 'Белые получают открытые диагонали для обоих слонов и пространство с e4.',
          },
        ],
        moves: ['e4', 'e5', 'Nf3', 'Nc6', 'd4', 'exd4', 'Nxd4'],
        arrows: [
          { from: 'c1', to: 'f4', tone: 'green' },
          { from: 'f1', to: 'c4', tone: 'blue' },
        ],
      },
      {
        kind: 'plan',
        title: { en: 'Space Advantage & Queen Pressure', uk: 'Простір і тиск на ферзевому', ru: 'Пространство и темп развития' },
        bullets: [
          {
            en: 'Against 4...Nf6, 5. Nxc6 bxc6 6. e5! kicks the knight and grabs space.',
            uk: 'Проти 4...Nf6 хід 5. Nxc6 bxc6 6. e5! відганяє коня і бере простір.',
            ru: 'Против 4...Nf6 ход 5. Nxc6 bxc6 6. e5! прогоняет коня и берёт пространство.',
          },
          {
            en: 'Against 4...Bc5, reinforce d4 with Be3 and c3.',
            uk: 'Проти 4...Bc5 зміцни d4 ходами Be3 та c3.',
            ru: 'Против 4...Bc5 укрепи d4 ходами Be3 и c3.',
          },
        ],
        moves: ['e4', 'e5', 'Nf3', 'Nc6', 'd4', 'exd4', 'Nxd4', 'Nf6', 'Nxc6', 'bxc6', 'e5'],
        arrows: [{ from: 'e5', to: 'f6', tone: 'orange' }],
      },
      {
        kind: 'move_challenge',
        title: { en: 'Kick the Knight with Tempo', uk: 'Прожени коня з темпом', ru: 'Прогони коня с темпом' },
        prompt: {
          en: 'After 4...Nf6 5. Nxc6 bxc6, seize space and attack the f6 knight immediately!',
          uk: 'Після 4...Nf6 5. Nxc6 bxc6 захопи простір і атакуй коня f6!',
          ru: 'После 4...Nf6 5. Nxc6 bxc6 захвати пространство и атакуй коня f6!',
        },
        moves: ['e4', 'e5', 'Nf3', 'Nc6', 'd4', 'exd4', 'Nxd4', 'Nf6', 'Nxc6', 'bxc6'],
        acceptedSans: ['e5'],
        explanation: {
          en: '6. e5! forces 6...Qe7 7. Qe2 Nd5 and gives White a clear space edge.',
          uk: '6. e5! змушує 6...Qe7 7. Qe2 Nd5 і дає білим відчутний простір.',
          ru: '6. e5! вынуждает 6...Qe7 7. Qe2 Nd5 и даёт белым заметный перевес в пространстве.',
        },
      },
      {
        kind: 'quiz',
        title: { en: 'Principle Check', uk: 'Перевірка принципу', ru: 'Проверка принципа' },
        question: {
          en: 'Why do club players love the Scotch Game over long Ruy Lopez theory?',
          uk: 'Чому клубні гравці люблять Шотландську партію замість довгої Іспанської?',
          ru: 'Почему клубные игроки любят Шотландскую партию вместо длинной Испанской?',
        },
        moves: ['e4', 'e5', 'Nf3', 'Nc6', 'd4'],
        options: [
          {
            en: 'It opens the center immediately on move 3 and avoids endless closed maneuvering',
            uk: 'Вона відкриває центр уже на 3-му ході й уникає затяжних закритих маневрів',
            ru: 'Она открывает центр уже на 3-м ходу и избегает затяжных закрытых манёвров',
          },
          { en: 'It sacrifices the queen on move 4', uk: 'Вона жертвує ферзя на 4-му ході', ru: 'Она жертвует ферзя на 4-м ходу' },
          { en: 'It traps Black’s king in the center by force', uk: 'Вона форсовано ставить мат за 5 ходів', ru: 'Она форсированно ставит мат за 5 ходов' },
        ],
        correctIndex: 0,
        explanation: {
          en: '3. d4 leads straight into open, concrete piece play with much less rote theory.',
          uk: '3. d4 одразу переводить гру у відкриту фігурну боротьбу без зайвої зубріжки.',
          ru: '3. d4 сразу переводит игру в открытую фигурную борьбу с минимумом зубрёжки.',
        },
      },
    ],
  },

  'slav-defense': {
    familyId: 'slav-defense',
    side: 'black',
    handcrafted: true,
    tagline: {
      en: 'Defend d5 with c6 so your light-squared bishop stays free',
      uk: 'Захисти d5 ходом c6, зберігши свободу білопольного слона',
      ru: 'Защити d5 ходом c6, сохранив свободу белопольного слона',
    },
    steps: [
      {
        kind: 'idea',
        title: { en: 'Solid d5 + Free Bishop', uk: 'Міцний d5 + вільний слон', ru: 'Крепкий d5 + свободный слон' },
        bullets: [
          {
            en: '2...c6 supports d5 without locking in your c8 bishop.',
            uk: '2...c6 підтримує d5, не закриваючи білопольного слона c8.',
            ru: '2...c6 поддерживает d5, не запирая белопольного слона c8.',
          },
          {
            en: 'Look to take ...dxc4 and bring the bishop out to f5 before ...e6.',
            uk: 'Забери ...dxc4 і виведи слона на f5 до ходу ...e6.',
            ru: 'Забери ...dxc4 и выведи слона на f5 до хода ...e6.',
          },
        ],
        moves: ['d4', 'd5', 'c4', 'c6', 'Nf3', 'Nf6', 'Nc3', 'dxc4', 'a4', 'Bf5'],
        arrows: [
          { from: 'c8', to: 'f5', tone: 'green' },
          { from: 'e7', to: 'e6', tone: 'blue' },
        ],
      },
      {
        kind: 'plan',
        title: { en: 'Watch the b7 Weakness', uk: 'Пильнуй пункт b7', ru: 'Следи за пешкой b7' },
        bullets: [
          {
            en: 'Once ...Bf5 leaves the queenside, watch out for Qb3 attacking b7!',
            uk: 'Коли слон виходить на f5, пильнуй випад Qb3 з атакою на b7!',
            ru: 'Когда слон уходит на f5, следи за выпадом Qb3 с атакой на b7!',
          },
          {
            en: 'In the Semi-Slav (...e6), prepare ...c5 or ...e5 counterbreaks.',
            uk: 'У Напівслов’янській (...e6) готуй контрудари ...c5 або ...e5.',
            ru: 'В Полуславянской (...e6) готовь контрудары ...c5 или ...e5.',
          },
        ],
        moves: ['d4', 'd5', 'c4', 'c6', 'Nf3', 'Nf6', 'Nc3', 'dxc4', 'a4', 'Bf5', 'e3', 'e6', 'Bxc4', 'Bb4'],
        arrows: [{ from: 'f5', to: 'e4', tone: 'green' }],
      },
      {
        kind: 'move_challenge',
        title: { en: 'Release the Bishop!', uk: 'Виведи слона!', ru: 'Выведи слона!' },
        prompt: {
          en: 'White stopped ...b5 with 5. a4. Develop your light-squared bishop to its ideal diagonal!',
          uk: 'Білі завадили ...b5 ходом 5. a4. Виведи білопольного слона на активну діагональ!',
          ru: 'Белые остановили ...b5 ходом 5. a4. Выведи белопольного слона на активную диагональ!',
        },
        moves: ['d4', 'd5', 'c4', 'c6', 'Nf3', 'Nf6', 'Nc3', 'dxc4', 'a4'],
        acceptedSans: ['Bf5'],
        explanation: {
          en: '5...Bf5! controls e4 and stays outside the pawn chain before ...e6.',
          uk: '5...Bf5! контролює e4 і залишається поза пішаковим ланцюгом.',
          ru: '5...Bf5! контролирует e4 и остаётся снаружи пешечной цепи перед ...e6.',
        },
      },
      {
        kind: 'quiz',
        title: { en: 'Principle Check', uk: 'Перевірка принципу', ru: 'Проверка принципа' },
        question: {
          en: 'Why does Black wait until White plays Nc3 before capturing ...dxc4?',
          uk: 'Чому чорні часто чекають на Nc3 перед взяттям ...dxc4?',
          ru: 'Почему чёрные часто ждут хода Nc3 перед взятием ...dxc4?',
        },
        moves: ['d4', 'd5', 'c4', 'c6', 'Nf3', 'Nf6', 'Nc3'],
        options: [
          {
            en: 'Because c6-c5/b5 is ready and White can no longer calmly play e4 without losing time',
            uk: 'Бо чорні загрожують ...b5 і змушують білих витратити темп на a4',
            ru: 'Потому что чёрные грозят ...b5 и заставляют белых потратить темп на a4',
          },
          { en: 'Because ...dxc4 is illegal on move 2', uk: 'Бо ...dxc4 заборонений на 2-му ході', ru: 'Потому что ...dxc4 нелегален на 2-м ходу' },
          { en: 'To allow White to win the a8 rook', uk: 'Щоб віддати білим туру a8', ru: 'Чтобы отдать белым ладью a8' },
        ],
        correctIndex: 0,
        explanation: {
          en: '4...dxc4 threatens ...b5, forcing 5. a4 so Black gets a free tempo for 5...Bf5!',
          uk: '4...dxc4 загрожує ...b5, змушуючи 5. a4, і чорні встигають вивести 5...Bf5!',
          ru: '4...dxc4 грозит ...b5, вынуждая 5. a4, и чёрные успевают вывести 5...Bf5!',
        },
      },
    ],
  },

  'petrovs-defense': {
    familyId: 'petrovs-defense',
    side: 'black',
    handcrafted: true,
    tagline: {
      en: 'Counterattack e4 immediately instead of passively defending e5',
      uk: 'Контратакуй e4 одразу замість пасивного захисту e5',
      ru: 'Контратакуй e4 сразу вместо пассивной защиты пешки e5',
    },
    steps: [
      {
        kind: 'idea',
        title: { en: 'Never Copycat 3...Nxe4!', uk: 'Не повторюй 3...Nxe4!', ru: 'Никогда не копируй 3...Nxe4!' },
        bullets: [
          {
            en: '2...Nf6 counterattacks e4 right away.',
            uk: '2...Nf6 одразу контратакує пішака e4.',
            ru: '2...Nf6 сразу контратакует пешку e4.',
          },
          {
            en: 'After 3. Nxe5, ALWAYS kick the knight with 3...d6 first — never 3...Nxe4?!',
            uk: 'Після 3. Nxe5 ЗАВЖДИ проганяй коня ходом 3...d6 — ніколи 3...Nxe4?!',
            ru: 'После 3. Nxe5 ВСЕГДА прогоняй коня ходом 3...d6 — никогда 3...Nxe4?!',
          },
        ],
        moves: ['e4', 'e5', 'Nf3', 'Nf6', 'Nxe5', 'd6', 'Nf3', 'Nxe4'],
        arrows: [
          { from: 'd6', to: 'e5', tone: 'green' },
          { from: 'f6', to: 'e4', tone: 'blue' },
        ],
      },
      {
        kind: 'plan',
        title: { en: 'Symmetry Broken Safely', uk: 'Надійна рівність і активні фігури', ru: 'Надёжное равенство и свободные фигуры' },
        bullets: [
          {
            en: 'After 4...Nxe4 5. d4 d5, anchor your e4 knight with ...Be7, ...O-O, and ...Nc6.',
            uk: 'Після 4...Nxe4 5. d4 d5 зміцни коня ходами ...d5, ...Be7 і ...O-O.',
            ru: 'После 4...Nxe4 5. d4 d5 укрепи коня ходами ...d5, ...Be7 и ...O-O.',
          },
          {
            en: 'Petrov kills White’s Italian and Ruy Lopez attacks on move 2.',
            uk: 'Російська партія знімає Італійську й Іспанську атаки вже на 2-му ході.',
            ru: 'Русская партия обнуляет Итальянскую и Испанскую атаки уже на 2-м ходу.',
          },
        ],
        moves: ['e4', 'e5', 'Nf3', 'Nf6', 'Nxe5', 'd6', 'Nf3', 'Nxe4', 'd4', 'd5', 'Bd3', 'Be7', 'O-O', 'O-O'],
        arrows: [{ from: 'e4', to: 'f6', tone: 'blue' }],
      },
      {
        kind: 'move_challenge',
        title: { en: 'Avoid the #1 Petrov Trap!', uk: 'Уникни пастки №1!', ru: 'Не попадись в главную ловушку!' },
        prompt: {
          en: 'White just played 3. Nxe5. Do NOT copy with 3...Nxe4?! — play the essential intermediate move!',
          uk: 'Білі зіграли 3. Nxe5. НЕ бий 3...Nxe4?! — зроби обов’язковий проміжний хід!',
          ru: 'Белые сыграли 3. Nxe5. НЕ бей 3...Nxe4?! — сделай обязательный промежуточный ход!',
        },
        moves: ['e4', 'e5', 'Nf3', 'Nf6', 'Nxe5'],
        acceptedSans: ['d6'],
        explanation: {
          en: '3...d6! kicks the knight first; if 3...Nxe4?? 4. Qe2! pins or wins the queen after 4...Nf6?? 5. Nc6+!',
          uk: '3...d6! спершу проганяє коня; а 3...Nxe4?? 4. Qe2! 4...Nf6?? 5. Nc6+! одразу виграє ферзя!',
          ru: '3...d6! сначала прогоняет коня; а после 3...Nxe4?? 4. Qe2 Nf6?? 5. Nc6+! чёрные теряют ферзя!',
        },
      },
      {
        kind: 'quiz',
        title: { en: 'Principle Check', uk: 'Перевірка принципу', ru: 'Проверка принципа' },
        question: {
          en: 'What punishes the copycat mistake 1. e4 e5 2. Nf3 Nf6 3. Nxe5 Nxe4??',
          uk: 'Який хід карає помилку 3...Nxe4?? у Російській партії?',
          ru: 'Какой ход наказывает ошибку 3...Nxe4?? в Русской партии?',
        },
        moves: ['e4', 'e5', 'Nf3', 'Nf6', 'Nxe5', 'Nxe4'],
        arrows: [{ from: 'd1', to: 'e2', tone: 'orange' }],
        options: [
          {
            en: '4. Qe2! — if the knight retreats, 5. Nc6+ wins the Black queen',
            uk: '4. Qe2! — якщо кінь відступить, 5. Nc6+ виграє ферзя чорних',
            ru: '4. Qe2! — если конь отойдёт, 5. Nc6+ выиграет ферзя чёрных',
          },
          { en: '4. Bc4 — threatens mate on f7 immediately', uk: '4. Bc4 — загрожує матом на f7', ru: '4. Bc4 — грозит матом на f7' },
          { en: '4. d3 — traps the knight on e4', uk: '4. d3 — ловить коня на e4', ru: '4. d3 — ловит коня на e4' },
        ],
        correctIndex: 0,
        explanation: {
          en: '4. Qe2! is the famous discovered-check trap — always play 3...d6 first!',
          uk: '4. Qe2! — знаменита пастка з відкритим шахом, тому завжди грай 3...d6!',
          ru: '4. Qe2! — знаменитая ловушка со вскрытым шахом, поэтому всегда играй 3...d6!',
        },
      },
    ],
  },

  'four-knights-game': {
    familyId: 'four-knights-game',
    side: 'white',
    handcrafted: true,
    tagline: {
      en: 'Classical, error-free piece development before deciding the fight',
      uk: 'Класичний безпомилковий розвиток усіх коней перед проривом',
      ru: 'Классическое безошибочное развитие коней перед выбором плана',
    },
    steps: [
      {
        kind: 'idea',
        title: { en: 'Develop Knights First', uk: 'Спершу коні в бій', ru: 'Сначала кони в бой' },
        bullets: [
          {
            en: 'Both sides bring knights toward the center before committing bishops.',
            uk: 'Обидві сторони виводять коней до центру перед слонами.',
            ru: 'Обе стороны выводят коней к центру до определения слонов.',
          },
          {
            en: 'From move 4, White chooses: Spanish (4. Bb5) or Scotch (4. d4).',
            uk: 'З 4-го ходу білі обирають: іспанське 4. Bb5 або шотландське 4. d4.',
            ru: 'С 4-го хода белые выбирают: испанское 4. Bb5 или шотландское 4. d4.',
          },
        ],
        moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Nc3', 'Nf6'],
        arrows: [
          { from: 'f1', to: 'b5', tone: 'green' },
          { from: 'd2', to: 'd4', tone: 'blue' },
        ],
      },
      {
        kind: 'plan',
        title: { en: 'Break Symmetry at the Right Moment', uk: 'Зламай симетрію вчасно', ru: 'Сломай симметрию вовремя' },
        bullets: [
          {
            en: '4. d4 opens the position immediately with a lead in development.',
            uk: '4. d4 одразу відкриває гру з перевагою в розвитку.',
            ru: '4. d4 сразу вскрывает позицию с перевесом в развитии.',
          },
          {
            en: 'In 4. Bb5 Bb4 5. O-O O-O 6. d3, pin the knight with Bg5.',
            uk: 'Після 4. Bb5 Bb4 5. O-O O-O 6. d3 підключай зв’язку Bg5.',
            ru: 'После 4. Bb5 Bb4 5. O-O O-O 6. d3 подключай связку Bg5.',
          },
        ],
        moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Nc3', 'Nf6', 'Bb5', 'Bb4', 'O-O', 'O-O', 'd3'],
        arrows: [{ from: 'c1', to: 'g5', tone: 'green' }],
      },
      {
        kind: 'move_challenge',
        title: { en: 'Choose an Active 4th Move', uk: 'Обери активний 4-й хід', ru: 'Выбери активный 4-й ход' },
        prompt: {
          en: 'All four knights are out. Apply pressure with either the Spanish pin (Bb5) or central break (d4)!',
          uk: 'Усі чотири коні вийшли. Переходь у наступ ходом Bb5 або ударом по центру d4!',
          ru: 'Все четыре коня вышли. Переходи в наступление ходом Bb5 или прорывом d4!',
        },
        moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Nc3', 'Nf6'],
        acceptedSans: ['Bb5', 'd4'],
        explanation: {
          en: 'Both 4. Bb5 (Spanish Four Knights) and 4. d4 (Scotch Four Knights) fight for the initiative.',
          uk: 'І 4. Bb5, і 4. d4 одразу борються за ініціативу білих.',
          ru: 'И 4. Bb5, и 4. d4 сразу борются за инициативу белых.',
        },
      },
      {
        kind: 'quiz',
        title: { en: 'Principle Check', uk: 'Перевірка принципу', ru: 'Проверка принципа' },
        question: {
          en: 'In the symmetrical 4. Bb5 Bb4 5. O-O O-O 6. d3 d6 7. Bg5, why is copying 7...Bg4 risky for Black?',
          uk: 'Чому в симетричній позиції після 7. Bg5 копіювати 7...Bg4 небезпечно для чорних?',
          ru: 'Почему в симметричной позиции после 7. Bg5 копировать 7...Bg4 опасно для чёрных?',
        },
        moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Nc3', 'Nf6', 'Bb5', 'Bb4', 'O-O', 'O-O', 'd3', 'd6', 'Bg5'],
        options: [
          {
            en: 'White lands Nd5 first, attacking the pinned f6 knight with winning force',
            uk: 'Білі першими стрибають Nd5, подвоюючи атаку на зв’язаного коня f6',
            ru: 'Белые первыми прыгают Nd5, удваивая удар по связанному коню f6',
          },
          { en: 'Black loses a rook on a8', uk: 'Чорні втрачають туру a8', ru: 'Чёрные теряют ладью a8' },
          { en: 'White immediately promotes a pawn', uk: 'Білі проводять пішака у ферзі', ru: 'Белые проводят пешку в ферзи' },
        ],
        correctIndex: 0,
        explanation: {
          en: 'White’s extra move makes Nd5 devastating — Black must break symmetry with 7...Bxc3!',
          uk: 'Зайвий темп білих робить Nd5 нищівним — чорним треба зламати симетрію ходом 7...Bxc3!',
          ru: 'Лишний темп белых делает Nd5 сокрушительным — чёрным нужно бить 7...Bxc3!',
        },
      },
    ],
  },

  'scandinavian-defense': {
    familyId: 'scandinavian-defense',
    side: 'black',
    handcrafted: true,
    tagline: {
      en: 'Instant central clash on move 1 to drag White out of prep',
      uk: 'Миттєвий бій у центрі на 1-му ході поза підготовкою білих',
      ru: 'Мгновенный бой в центре на 1-м ходу, сбивающий подготовку белых',
    },
    steps: [
      {
        kind: 'idea',
        title: { en: 'Clear the Center & Build a Fortress', uk: 'Очисти центр і збудуй фортецю', ru: 'Очисти центр и построй крепость' },
        bullets: [
          {
            en: '1...d5 immediately eliminates White’s e4 pawn.',
            uk: '1...d5 одразу знищує центрального пішака e4.',
            ru: '1...d5 сразу уничтожает центральную пешку e4.',
          },
          {
            en: 'After 2. exd5 Qxd5 3. Nc3, tuck the queen safely on a5 (or d6) and build c6–e6.',
            uk: 'Після 2. exd5 Qxd5 3. Nc3 сховай ферзя на a5 (або d6) і постав c6–e6.',
            ru: 'После 2. exd5 Qxd5 3. Nc3 уведи ферзя на a5 (или d6) и построй c6–e6.',
          },
        ],
        moves: ['e4', 'd5', 'exd5', 'Qxd5', 'Nc3', 'Qa5'],
        arrows: [
          { from: 'c7', to: 'c6', tone: 'green' },
          { from: 'c8', to: 'f5', tone: 'blue' },
        ],
      },
      {
        kind: 'plan',
        title: { en: 'Active c8 Bishop Again!', uk: 'Знову активний слон c8!', ru: 'Снова активный слон c8!' },
        bullets: [
          {
            en: 'Just like the Caro-Kann, get ...Bf5 or ...Bg4 out BEFORE playing ...e6.',
            uk: 'Як і в Каро–Канні, виведи ...Bf5 або ...Bg4 ДО ходу ...e6.',
            ru: 'Как и в Каро–Канне, выведи ...Bf5 или ...Bg4 ДО хода ...e6.',
          },
          {
            en: 'Castle queenside or kingside cleanly once your minor pieces are developed.',
            uk: 'Рокіруйся в довгу або коротку сторону одразу після розвитку легких фігур.',
            ru: 'Рокируйся в длинную или короткую сторону сразу после развития лёгких фигур.',
          },
        ],
        moves: ['e4', 'd5', 'exd5', 'Qxd5', 'Nc3', 'Qa5', 'd4', 'Nf6', 'Nf3', 'Bf5'],
        arrows: [
          { from: 'c7', to: 'c6', tone: 'green' },
          { from: 'e7', to: 'e6', tone: 'blue' },
        ],
      },
      {
        kind: 'move_challenge',
        title: { en: 'Safe Queen Retreat', uk: 'Безпечний відхід ферзя', ru: 'Безопасный отход ферзя' },
        prompt: {
          en: 'White attacked your queen with 3. Nc3. Retreat to the main Scandinavian square!',
          uk: 'Білі напали на ферзя ходом 3. Nc3. Відступи на головне скандинавське поле!',
          ru: 'Белые напали на ферзя ходом 3. Nc3. Отступи на главное скандинавское поле!',
        },
        moves: ['e4', 'd5', 'exd5', 'Qxd5', 'Nc3'],
        acceptedSans: ['Qa5', 'Qd6', 'Qd8'],
        explanation: {
          en: '3...Qa5 (or 3...Qd6) keeps the queen safe and prepares ...c6, ...Nf6, and ...Bf5.',
          uk: '3...Qa5 (або 3...Qd6) тримає ферзя в безпеці й готує ...c6, ...Nf6 і ...Bf5.',
          ru: '3...Qa5 (или 3...Qd6) держит ферзя в безопасности и готовит ...c6, ...Nf6 и ...Bf5.',
        },
      },
      {
        kind: 'quiz',
        title: { en: 'Principle Check', uk: 'Перевірка принципу', ru: 'Проверка принципа' },
        question: {
          en: 'Why does Black play ...c6 in the 3...Qa5 Scandinavian?',
          uk: 'Навіщо чорні грають ...c6 у Скандинавському захисті після 3...Qa5?',
          ru: 'Зачем чёрные играют ...c6 в Скандинавской защите после 3...Qa5?',
        },
        moves: ['e4', 'd5', 'exd5', 'Qxd5', 'Nc3', 'Qa5', 'd4', 'c6'],
        arrows: [{ from: 'a5', to: 'c7', tone: 'green' }],
        options: [
          {
            en: 'To give the queen an escape square on c7 and blunt White’s d5 push',
            uk: 'Щоб дати ферзю шлях відходу на c7 і прикрити поле d5',
            ru: 'Чтобы дать ферзю коридор отхода на c7 и прикрыть поле d5',
          },
          { en: 'To prepare ...c5 on the next move', uk: 'Щоб одразу піти ...c5', ru: 'Чтобы сразу пойти ...c5' },
          { en: 'To trap the white knight on c3', uk: 'Щоб зловити коня c3', ru: 'Чтобы поймать коня c3' },
        ],
        correctIndex: 0,
        explanation: {
          en: '...c6 opens the a5–c7 safety corridor so White can never trap your queen with Bd2 + Nd5.',
          uk: '...c6 відкриває коридор a5–c7, щоб білі ніколи не зловили ферзя ходами Bd2 + Nd5.',
          ru: '...c6 открывает коридор a5–c7, чтобы белые не поймали ферзя ходами Bd2 + Nd5.',
        },
      },
    ],
  },

  'vienna-game': {
    familyId: 'vienna-game',
    side: 'white',
    handcrafted: true,
    tagline: {
      en: 'Safer, sharper King’s Gambit setup with deadly f4 attacks',
      uk: 'Надійніший і гострий Королівський гамбіт із нищівним f4',
      ru: 'Более надёжный и острый Королевский гамбит с ударом f4',
    },
    steps: [
      {
        kind: 'idea',
        title: { en: 'Prepare f4 Without Weakness', uk: 'Підготуй f4 без слабкостей', ru: 'Подготовь f4 без слабостей' },
        bullets: [
          {
            en: '2. Nc3 guards e4 and stops Black’s early ...Qh4+ ideas.',
            uk: '2. Nc3 захищає e4 і робить майбутнє f4 набагато сильнішим.',
            ru: '2. Nc3 защищает e4 и делает будущий удар f4 намного опаснее.',
          },
          {
            en: 'Against 2...Nf6, 3. f4! launches the lethal Vienna Gambit.',
            uk: 'Проти 2...Nf6 хід 3. f4! запускає небезпечний Віденський гамбіт.',
            ru: 'Против 2...Nf6 ход 3. f4! запускает опасный Венский гамбит.',
          },
        ],
        moves: ['e4', 'e5', 'Nc3', 'Nf6', 'f4'],
        arrows: [
          { from: 'f4', to: 'e5', tone: 'orange' },
          { from: 'e4', to: 'e5', tone: 'green' },
        ],
      },
      {
        kind: 'plan',
        title: { en: 'Punish 3...exf4 with e5!', uk: 'Карай 3...exf4 ходом e5!', ru: 'Накажи 3...exf4 ходом e5!' },
        bullets: [
          {
            en: 'If Black greedily takes 3...exf4?, 4. e5! sends the f6 knight all the way back to g8!',
            uk: 'Якщо чорні жадібно поб’ють 3...exf4?, хід 4. e5! жене коня назад на g8!',
            ru: 'Если чёрные жадно возьмут 3...exf4?, ход 4. e5! гонит коня обратно на g8!',
          },
          {
            en: 'Against 2...Nc6, play calm 3. Bc4 + d3 + f4 for a crushing kingside attack.',
            uk: 'Проти 2...Nc6 грай 3. Bc4 + d3 + f4 для потужної атаки на короля.',
            ru: 'Против 2...Nc6 играй 3. Bc4 + d3 + f4 для мощной атаки на короля.',
          },
        ],
        moves: ['e4', 'e5', 'Nc3', 'Nf6', 'f4', 'exf4', 'e5'],
        arrows: [{ from: 'e5', to: 'f6', tone: 'orange' }],
      },
      {
        kind: 'move_challenge',
        title: { en: 'Punish the Greedy Capture!', uk: 'Покарай жадібне взяття!', ru: 'Накажи жадное взятие!' },
        prompt: {
          en: 'Black accepted the Vienna Gambit with 3...exf4?. Send their f6 knight straight back home!',
          uk: 'Чорні прийняли Віденський гамбіт 3...exf4?. Прожени коня f6 назад додому!',
          ru: 'Чёрные приняли Венский гамбит 3...exf4?. Отправь коня f6 обратно домой!',
        },
        moves: ['e4', 'e5', 'Nc3', 'Nf6', 'f4', 'exf4'],
        acceptedSans: ['e5'],
        explanation: {
          en: '4. e5! leaves the knight zero safe forward squares (4...Qe7 5. Qe2 Ng8) — huge lead for White!',
          uk: '4. e5! не залишає коню жодного безпечного поля попереду — величезна перевага білих!',
          ru: '4. e5! не оставляет коню ни одного безопасного поля впереди — огромный перевес белых!',
        },
      },
      {
        kind: 'quiz',
        title: { en: 'Principle Check', uk: 'Перевірка принципу', ru: 'Проверка принципа' },
        question: {
          en: 'What is Black’s ONLY good reply against 1. e4 e5 2. Nc3 Nf6 3. f4?',
          uk: 'Яка ЄДИНА сильна відповідь чорних проти 3. f4 у Віденському гамбіті?',
          ru: 'Какой ЕДИНСТВЕННЫЙ сильный ответ чёрных против 3. f4 в Венском гамбите?',
        },
        moves: ['e4', 'e5', 'Nc3', 'Nf6', 'f4'],
        options: [
          { en: '3...d5! — counterstriking in the center', uk: '3...d5! — контрудар у центрі', ru: '3...d5! — контрудар в центре' },
          { en: '3...exf4 — grabbing the free pawn', uk: '3...exf4 — забрати пішака', ru: '3...exf4 — забрать пешку' },
          { en: '3...Nc6 — defending passively', uk: '3...Nc6 — пасивний захист', ru: '3...Nc6 — пассивная защита' },
        ],
        correctIndex: 0,
        explanation: {
          en: '3...d5! is the textbook counterstrike against a flank attack; anything else lets White dominate.',
          uk: '3...d5! — класичний контрудар у центрі проти флангової атаки.',
          ru: '3...d5! — классический контрудар в центре против фланговой атаки.',
        },
      },
    ],
  },

  'catalan-opening': {
    familyId: 'catalan-opening',
    side: 'white',
    handcrafted: true,
    tagline: {
      en: 'Grandmaster squeeze combining Queen’s Gambit with a laser g2 bishop',
      uk: 'Гросмейстерський тиск: Ферзевий гамбіт + лазерний слон g2',
      ru: 'Гроссмейстерский прессинг: Ферзевый гамбит + лазерный слон g2',
    },
    steps: [
      {
        kind: 'idea',
        title: { en: 'The Catalan Monster on g2', uk: 'Каталонський слон на g2', ru: 'Каталонский слон на g2' },
        bullets: [
          {
            en: 'Fianchetto Bg2 to x-ray Black’s entire queenside along h1–a8.',
            uk: 'Слон на g2 просвічує весь ферзевий фланг чорних по діагоналі h1–a8.',
            ru: 'Слон на g2 просвечивает весь ферзевый фланг чёрных по линии h1–a8.',
          },
          {
            en: 'Even if Black takes ...dxc4, your g2 bishop wrecks their queenside coordination.',
            uk: 'Навіть якщо чорні заберуть ...dxc4, слон g2 паралізує їхній ферзевий фланг.',
            ru: 'Даже если чёрные заберут ...dxc4, слон g2 парализует их ферзевый фланг.',
          },
        ],
        moves: ['d4', 'Nf6', 'c4', 'e6', 'g3', 'd5', 'Bg2'],
        arrows: [{ from: 'g2', to: 'a8', tone: 'green' }],
      },
      {
        kind: 'plan',
        title: { en: 'Long-Term Positional Vice', uk: 'Довготривалі позиційні лещата', ru: 'Долгие позиционные тиски' },
        bullets: [
          {
            en: 'Castle early, play Qc2 or Qa4+ to win c4 back with tempo.',
            uk: 'Швидко рокіруйся і поверни пішака c4 ходами Qc2 або Qa4+.',
            ru: 'Быстро рокируйся и верни пешку c4 ходами Qc2 или Qa4+.',
          },
          {
            en: 'Keep the g2 bishop alive — it dominates the middlegame and endgame.',
            uk: 'Бережи слона g2 — він домінує і в мітельшпілі, і в ендшпілі.',
            ru: 'Береги слона g2 — он доминирует и в миттельшпиле, и в эндшпиле.',
          },
        ],
        moves: ['d4', 'Nf6', 'c4', 'e6', 'g3', 'd5', 'Bg2', 'dxc4', 'Nf3', 'Be7', 'O-O', 'O-O', 'Qc2'],
        arrows: [
          { from: 'c2', to: 'c4', tone: 'green' },
          { from: 'g2', to: 'b7', tone: 'blue' },
        ],
      },
      {
        kind: 'move_challenge',
        title: { en: 'Unleash the Catalan Bishop', uk: 'Запусти каталонського слона', ru: 'Выпусти каталонского слона' },
        prompt: {
          en: 'After 1. d4 Nf6 2. c4 e6 3. g3 d5, deploy your star piece onto the long diagonal!',
          uk: 'Після 3. g3 d5 постав головну фігуру Каталону на велику діагональ!',
          ru: 'После 3. g3 d5 поставь главную фигуру Каталона на большую диагональ!',
        },
        moves: ['d4', 'Nf6', 'c4', 'e6', 'g3', 'd5'],
        acceptedSans: ['Bg2'],
        explanation: {
          en: '4. Bg2! immediately targets d5 and b7 across the whole board.',
          uk: '4. Bg2! одразу бере під приціл d5 і b7 через усю дошку.',
          ru: '4. Bg2! сразу берёт под прицел d5 и b7 через всю доску.',
        },
      },
      {
        kind: 'quiz',
        title: { en: 'Principle Check', uk: 'Перевірка принципу', ru: 'Проверка принципа' },
        question: {
          en: 'Which White piece is the star of the Catalan Opening?',
          uk: 'Яка фігура білих є головною зіркою Каталонського початку?',
          ru: 'Какая фигура белых — главная звезда Каталонского начала?',
        },
        moves: ['d4', 'Nf6', 'c4', 'e6', 'g3', 'd5', 'Bg2'],
        options: [
          { en: 'The light-squared bishop on g2', uk: 'Білопольний слон на g2', ru: 'Белопольный слон на g2' },
          { en: 'The dark-squared bishop on c1', uk: 'Чорнопольний слон на c1', ru: 'Чернопольный слон на c1' },
          { en: 'The rook on h1', uk: 'Тура на h1', ru: 'Ладья на h1' },
        ],
        correctIndex: 0,
        explanation: {
          en: 'The g2 bishop puts relentless x-ray pressure on Black’s queenside.',
          uk: 'Слон на g2 чинить невпинний тиск на весь ферзевий фланг чорних.',
          ru: 'Слон на g2 оказывает непрерывное давление на весь ферзевый фланг чёрных.',
        },
      },
    ],
  },

  'dutch-defense': {
    familyId: 'dutch-defense',
    side: 'black',
    handcrafted: true,
    tagline: {
      en: 'Aggressive fight for e4 and a kingside attack against 1. d4',
      uk: 'Агресивна боротьба за e4 та атака на королівському фланзі проти 1. d4',
      ru: 'Агрессивная борьба за e4 и атака на королевском фланге против 1. d4',
    },
    steps: [
      {
        kind: 'idea',
        title: { en: 'Seize the e4 Square', uk: 'Захопи поле e4', ru: 'Захвати поле e4' },
        bullets: [
          {
            en: '1...f5 immediately clamps down on e4 just like a reversed Sicilian.',
            uk: '1...f5 одразу бере під контроль e4 і запускає гру на перемогу.',
            ru: '1...f5 сразу берёт под контроль e4 и уводит в боевую игру.',
          },
          {
            en: 'Choose your flavor: Leningrad (...g6 + ...Bg7) or Stonewall (...d5 + ...e6 + ...c6).',
            uk: 'Обери стиль: Ленінградський (...g6 + ...Bg7) або Кам’яну стіну (...d5 + ...e6).',
            ru: 'Выбери стиль: Ленинградский (...g6 + ...Bg7) или Каменную стену (...d5 + ...e6).',
          },
        ],
        moves: ['d4', 'f5', 'g3', 'Nf6', 'Bg2', 'g6', 'Nf3', 'Bg7'],
        arrows: [
          { from: 'f5', to: 'e4', tone: 'green' },
          { from: 'e7', to: 'e5', tone: 'orange' },
        ],
      },
      {
        kind: 'plan',
        title: { en: 'Push ...e5 or Attack the King', uk: 'Прорив ...e5 або атака короля', ru: 'Прорыв ...e5 или атака на короля' },
        bullets: [
          {
            en: 'In the Leningrad setup, prepare the liberating central e5 break with d6 and queen to e8.',
            uk: 'У Ленінградському готуй звільняючий прорив по центру e5 через d6 і ферзя на e8.',
            ru: 'В Ленинградском готовь освобождающий прорыв по центру e5 через d6 и ферзя на e8.',
          },
          {
            en: 'In the Stonewall, plant a knight on e4 and swing the rook/queen to the kingside.',
            uk: 'У Кам’яній стіні постав коня на e4 і перекидай фігури на короля.',
            ru: 'В Каменной стене поставь коня на e4 и перебрасывай фигуры на короля.',
          },
        ],
        moves: ['d4', 'f5', 'c4', 'Nf6', 'g3', 'e6', 'Bg2', 'd5', 'Nf3', 'c6'],
        arrows: [{ from: 'f6', to: 'e4', tone: 'green' }],
      },
      {
        kind: 'move_challenge',
        title: { en: 'Clamp Down on e4', uk: 'Захопи e4', ru: 'Захвати контроль над e4' },
        prompt: {
          en: 'White played 1. d4 2. c4. Develop your knight toward the key e4 square!',
          uk: 'Білі зіграли 1. d4 2. c4. Виведи коня з прицілом на ключове поле e4!',
          ru: 'Белые сыграли 1. d4 2. c4. Выведи коня с прицелом на ключевое поле e4!',
        },
        moves: ['d4', 'f5', 'c4'],
        acceptedSans: ['Nf6'],
        explanation: {
          en: '2...Nf6! reinforces e4 and keeps both Leningrad (...g6) and Stonewall (...e6/...d5) open.',
          uk: '2...Nf6! посилює контроль над e4 і залишає вибір між усіма системами.',
          ru: '2...Nf6! усиливает контроль над e4 и оставляет выбор между всеми системами.',
        },
      },
      {
        kind: 'quiz',
        title: { en: 'Principle Check', uk: 'Перевірка принципу', ru: 'Проверка принципа' },
        question: {
          en: 'What is the main structural trade-off when Black plays 1...f5?',
          uk: 'Який головний ризик ходу 1...f5 у Голландському захисті?',
          ru: 'В чём главный риск хода 1...f5 в Голландской защите?',
        },
        moves: ['d4', 'f5'],
        arrows: [{ from: 'e8', to: 'h5', tone: 'orange' }],
        options: [
          {
            en: 'It slightly weakens the e8–h5 diagonal and e5 square, so king safety needs care',
            uk: 'Трохи послаблюється діагональ e8–h5 і поле e5, тому треба дбати про короля',
            ru: 'Слегка ослабляются диагональ e8–h5 и поле e5, поэтому важна точность у короля',
          },
          { en: 'It traps the f8 bishop forever', uk: 'Запирає слона f8 назавжди', ru: 'Запирает слона f8 навсегда' },
          { en: 'It prevents Black from castling', uk: 'Забороняє чорним рокіровку', ru: 'Запрещает чёрным рокировку' },
        ],
        correctIndex: 0,
        explanation: {
          en: 'Moving the f-pawn always opens the king’s diagonal — develop fast and castle safely!',
          uk: 'Хід пішаком f відкриває діагональ короля — розвивайся швидко й уважно!',
          ru: 'Ход пешкой f всегда открывает диагональ короля — развивайся быстро и внимательно!',
        },
      },
    ],
  },

  'benoni-defense': {
    familyId: 'benoni-defense',
    side: 'black',
    handcrafted: true,
    tagline: {
      en: 'Sharp queenside counterattack with a roaring g7 bishop',
      uk: 'Гостра контратака на ферзевому фланзі зі слоном на g7',
      ru: 'Острая контратака на ферзевом фланге со слоном на g7',
    },
    steps: [
      {
        kind: 'idea',
        title: { en: 'Asymmetric Pawn Majority', uk: 'Асиметрична більшість пішаків', ru: 'Асимметричное большинство пешек' },
        bullets: [
          {
            en: 'Strike d4 with ...c5 and accept a 3-vs-2 queenside majority.',
            uk: 'Бий по d4 ходом ...c5, отримуючи більшість 3 проти 2 на ферзевому.',
            ru: 'Бей по d4 ходом ...c5, получая большинство 3 против 2 на ферзевом.',
          },
          {
            en: 'Your g7 bishop rules the long diagonal while rooks own the open e-file.',
            uk: 'Слон g7 царює на великій діагоналі, а тури беруть лінію e.',
            ru: 'Слон g7 царит на большой диагонали, а ладьи занимают линию e.',
          },
        ],
        moves: ['d4', 'Nf6', 'c4', 'c5', 'd5', 'e6', 'Nc3', 'exd5', 'cxd5', 'd6'],
        arrows: [
          { from: 'b7', to: 'b5', tone: 'green' },
          { from: 'g7', to: 'b2', tone: 'blue' },
        ],
      },
      {
        kind: 'plan',
        title: { en: 'Push ...b5! Before White Plays e5', uk: 'Прорив ...b5! швидше за e5', ru: 'Прорыв ...b5! быстрее, чем e5' },
        bullets: [
          {
            en: 'Prepare ...a6 and ...b5 to roll your queenside pawns.',
            uk: 'Готуй ...a6 і ...b5, щоб покотити пішаків ферзевого флангу.',
            ru: 'Готовь ...a6 и ...b5, чтобы покатить пешки ферзевого фланга.',
          },
          {
            en: 'Always defend d6 — it is Black’s backward pawn target.',
            uk: 'Завжди прикривай відсталого пішака d6.',
            ru: 'Всегда прикрывай отсталую пешку d6.',
          },
        ],
        moves: ['d4', 'Nf6', 'c4', 'c5', 'd5', 'e6', 'Nc3', 'exd5', 'cxd5', 'd6', 'e4', 'g6', 'Nf3', 'Bg7'],
        arrows: [{ from: 'b7', to: 'b5', tone: 'green' }],
      },
      {
        kind: 'move_challenge',
        title: { en: 'Enter the Modern Benoni', uk: 'Увійди в Модерн-Беноні', ru: 'Войди в Модерн-Бенони' },
        prompt: {
          en: 'White pushed 3. d5. Immediately chip away at the center to open the e-file!',
          uk: 'Білі зіграли 3. d5. Одразу підривай центр, щоб відкрити лінію e!',
          ru: 'Белые сыграли 3. d5. Сразу подрывай центр, чтобы открыть линию e!',
        },
        moves: ['d4', 'Nf6', 'c4', 'c5', 'd5'],
        acceptedSans: ['e6', 'b5'],
        explanation: {
          en: '3...e6! creates the signature asymmetric Benoni structure with rapid piece play.',
          uk: '3...e6! створює фірмову асиметричну структуру Беноні.',
          ru: '3...e6! создаёт фирменную асимметричную структуру Бенони.',
        },
      },
      {
        kind: 'quiz',
        title: { en: 'Principle Check', uk: 'Перевірка принципу', ru: 'Проверка принципа' },
        question: {
          en: 'Where is Black’s main pawn break in the Modern Benoni?',
          uk: 'Де головний пішаковий прорив чорних у Модерн-Беноні?',
          ru: 'Где главный пешечный прорыв чёрных в Модерн-Бенони?',
        },
        moves: ['d4', 'Nf6', 'c4', 'c5', 'd5', 'e6', 'Nc3', 'exd5', 'cxd5', 'd6'],
        options: [
          { en: '...b5 on the queenside', uk: '...b5 на ферзевому фланзі', ru: '...b5 на ферзевом фланге' },
          { en: '...h5 on the kingside', uk: '...h5 на королівському фланзі', ru: '...h5 на королевском фланге' },
          { en: '...d5 in the center', uk: '...d5 у центрі', ru: '...d5 в центре' },
        ],
        correctIndex: 0,
        explanation: {
          en: 'Black’s queenside 3-vs-2 majority makes ...b5 the decisive counterattack.',
          uk: 'Більшість 3 проти 2 на ферзевому фланзі робить ...b5 головною зброєю.',
          ru: 'Большинство 3 против 2 на ферзевом фланге делает ...b5 главным оружием.',
        },
      },
    ],
  },

  'queens-indian-defense': {
    familyId: 'queens-indian-defense',
    side: 'black',
    handcrafted: true,
    tagline: {
      en: 'Hypermodern control of e4 with a sniper bishop on b7',
      uk: 'Гіпермодерністський контроль e4 снайперським слоном на b7',
      ru: 'Гипермодернистский контроль e4 снайперским слоном на b7',
    },
    steps: [
      {
        kind: 'idea',
        title: { en: 'Sniper on b7', uk: 'Снайпер на b7', ru: 'Снайпер на b7' },
        bullets: [
          {
            en: 'When White avoids Nc3 with 3. Nf3, fianchetto your light-squared bishop to b7!',
            uk: 'Коли білі уникають Nc3 ходом 3. Nf3 — став слона на b7!',
            ru: 'Когда белые избегают Nc3 ходом 3. Nf3 — ставь слона на b7!',
          },
          {
            en: 'Combined with ...Nf6, your b7 bishop locks down the central e4 square.',
            uk: 'Разом із ...Nf6 слон b7 бере під жорсткий контроль поле e4.',
            ru: 'Вместе с ...Nf6 слон b7 берёт под жёсткий контроль поле e4.',
          },
        ],
        moves: ['d4', 'Nf6', 'c4', 'e6', 'Nf3', 'b6', 'g3', 'Bb7'],
        arrows: [
          { from: 'b7', to: 'e4', tone: 'green' },
          { from: 'f6', to: 'e4', tone: 'green' },
        ],
      },
      {
        kind: 'plan',
        title: { en: 'Flexible Counterplay', uk: 'Гнучка контргра', ru: 'Гибкая контригра' },
        bullets: [
          {
            en: 'Play ...Bb4+ or ...Be7, castle fast, and strike with ...c5 or ...d5.',
            uk: 'Грай ...Bb4+ або ...Be7, рокіруйся і підривай центр ходами ...c5 чи ...d5.',
            ru: 'Играй ...Bb4+ или ...Be7, рокируйся и подрывай центр ходами ...c5 или ...d5.',
          },
          {
            en: 'Keep the a8–h1 diagonal alive for your b7 bishop.',
            uk: 'Зберігай відкритою діагональ a8–h1 для слона b7.',
            ru: 'Держи открытой диагональ a8–h1 для слона b7.',
          },
        ],
        moves: ['d4', 'Nf6', 'c4', 'e6', 'Nf3', 'b6', 'g3', 'Bb7', 'Bg2', 'Be7', 'O-O', 'O-O'],
        arrows: [{ from: 'c7', to: 'c5', tone: 'blue' }],
      },
      {
        kind: 'move_challenge',
        title: { en: 'Place the Sniper!', uk: 'Постав снайпера!', ru: 'Поставь снайпера!' },
        prompt: {
          en: 'White played 4. g3 preparing Bg2. Place your light-squared bishop on its key diagonal!',
          uk: 'Білі зіграли 4. g3, готуючи Bg2. Виведи білопольного слона на ключову діагональ!',
          ru: 'Белые сыграли 4. g3, готовя Bg2. Выведи белопольного слона на ключевую диагональ!',
        },
        moves: ['d4', 'Nf6', 'c4', 'e6', 'Nf3', 'b6', 'g3'],
        acceptedSans: ['Bb7', 'Ba6'],
        explanation: {
          en: '4...Bb7! (or 4...Ba6 targeting c4) fights directly for the light squares and e4.',
          uk: '4...Bb7! (або 4...Ba6 з тиском на c4) одразу бореться за білі поля та e4.',
          ru: '4...Bb7! (или 4...Ba6 с давлением на c4) сразу борется за белые поля и e4.',
        },
      },
      {
        kind: 'quiz',
        title: { en: 'Principle Check', uk: 'Перевірка принципу', ru: 'Проверка принципа' },
        question: {
          en: 'Which central square do ...Nf6 and ...Bb7 team up to control?',
          uk: 'Яке центральне поле разом контролюють ...Nf6 та ...Bb7?',
          ru: 'Какое центральное поле вместе контролируют ...Nf6 и ...Bb7?',
        },
        moves: ['d4', 'Nf6', 'c4', 'e6', 'Nf3', 'b6', 'g3', 'Bb7'],
        options: [
          { en: 'e4', uk: 'e4', ru: 'e4' },
          { en: 'a2', uk: 'a2', ru: 'a2' },
          { en: 'h3', uk: 'h3', ru: 'h3' },
        ],
        correctIndex: 0,
        explanation: {
          en: 'Stopping White from effortlessly pushing e4 is the entire strategy of the Queen’s Indian.',
          uk: 'Завадити білим вільно провести e4 — головна ідея Новоіндійського захисту.',
          ru: 'Не дать белым свободно провести e4 — главная идея Новоиндийской защиты.',
        },
      },
    ],
  },

  'alekhine-defense': {
    familyId: 'alekhine-defense',
    side: 'black',
    handcrafted: true,
    tagline: {
      en: 'Provoke White’s pawns forward — then make them overextended targets',
      uk: 'Спровокуй пішаків білих уперед — і перетвори їх на мішені',
      ru: 'Спровоцируй пешки белых вперёд — и преврати их в слабые мишени',
    },
    steps: [
      {
        kind: 'idea',
        title: { en: 'Lure the Pawns Forward', uk: 'Замани пішаків уперед', ru: 'Замани пешки вперёд' },
        bullets: [
          {
            en: '1...Nf6 invites 2. e5 Nd5, provoking White to overextend.',
            uk: '1...Nf6 запрошує 2. e5 Nd5, провокуючи білих занадто висунути центр.',
            ru: '1...Nf6 приглашает 2. e5 Nd5, провоцируя белых перетянуть центр.',
          },
          {
            en: 'Then immediately undermine White’s big pawn center with ...d6!',
            uk: 'Далі одразу підривай висунутий центр ходом ...d6!',
            ru: 'Затем сразу подрывай выдвинутый центр ходом ...d6!',
          },
        ],
        moves: ['e4', 'Nf6', 'e5', 'Nd5', 'd4', 'd6'],
        arrows: [
          { from: 'd6', to: 'e5', tone: 'green' },
          { from: 'c7', to: 'c5', tone: 'blue' },
        ],
      },
      {
        kind: 'plan',
        title: { en: 'Shatter Overextension', uk: 'Розбий перенапружений центр', ru: 'Разбей растянутый центр' },
        bullets: [
          {
            en: 'Attack e5 with ...d6, ...Nc6, ...Bg4, and ...dxe5.',
            uk: 'Атакуй e5 ходами ...d6, ...Nc6, ...Bg4 та ...dxe5.',
            ru: 'Атакуй e5 ходами ...d6, ...Nc6, ...Bg4 и ...dxe5.',
          },
          {
            en: 'If White plays Four Pawns Attack (c4+d4+e5+f4), counterstrike hard with ...d6 and ...c5!',
            uk: 'Проти Атаки чотирьох пішаків бий жорстко ...d6 і ...c5!',
            ru: 'Против Атаки четырёх пешек бей жёстко ...d6 и ...c5!',
          },
        ],
        moves: ['e4', 'Nf6', 'e5', 'Nd5', 'd4', 'd6', 'Nf3', 'Bg4', 'Be2', 'e6'],
        arrows: [{ from: 'g4', to: 'f3', tone: 'orange' }],
      },
      {
        kind: 'move_challenge',
        title: { en: 'Start the Counter-Attack', uk: 'Почни контратаку', ru: 'Начни контратаку' },
        prompt: {
          en: 'White chased your knight to d5 and played 3. d4. Attack the advanced e5 pawn right away!',
          uk: 'Білі прогнали коня на d5 і зіграли 3. d4. Одразу атакуй висунутого пішака e5!',
          ru: 'Белые прогнали коня на d5 и сыграли 3. d4. Сразу атакуй выдвинутую пешку e5!',
        },
        moves: ['e4', 'Nf6', 'e5', 'Nd5', 'd4'],
        acceptedSans: ['d6'],
        explanation: {
          en: '3...d6! challenges White’s overextended e5 pawn and opens lines for both bishops.',
          uk: '3...d6! підриває висунутого пішака e5 і відкриває гру для слонів.',
          ru: '3...d6! подрывает выдвинутую пешку e5 и открывает игру для слонов.',
        },
      },
      {
        kind: 'quiz',
        title: { en: 'Principle Check', uk: 'Перевірка принципу', ru: 'Проверка принципа' },
        question: {
          en: 'What is the core idea behind letting White chase your knight in Alekhine’s Defense?',
          uk: 'У чому головна ідея Захисту Алехіна, коли чорні дозволяють ганяти свого коня?',
          ru: 'В чём главная идея Защиты Алехина, когда чёрные дают гонять своего коня?',
        },
        moves: ['e4', 'Nf6', 'e5', 'Nd5'],
        options: [
          {
            en: 'White’s advanced pawns become targets for ...d6 and ...c5 counterstrikes',
            uk: 'Висунуті пішаки білих стають мішенями для підривів ...d6 і ...c5',
            ru: 'Выдвинутые пешки белых становятся мишенями для подрывов ...d6 и ...c5',
          },
          { en: 'To hide the knight on b6 forever', uk: 'Щоб сховати коня на b6 назавжди', ru: 'Чтобы спрятать коня на b6 навсегда' },
          { en: 'To avoid developing any other pieces', uk: 'Щоб не розвивати інші фігури', ru: 'Чтобы не развивать остальные фигуры' },
        ],
        correctIndex: 0,
        explanation: {
          en: 'Pawns cannot move backward — overextended pawns collapse under piece pressure.',
          uk: 'Пішаки не ходять назад — перенапружений центр розсипається під ударами фігур.',
          ru: 'Пешки не ходят назад — растянутый центр осыпается под ударами фигур.',
        },
      },
    ],
  },

  'philidor-defense': {
    familyId: 'philidor-defense',
    side: 'black',
    handcrafted: true,
    tagline: {
      en: 'Compact, resilient stronghold preparing an ...f5 or ...exd4 strike',
      uk: 'Компактна міцна фортеця з підготовкою контрударів',
      ru: 'Компактная крепкая крепость с подготовкой контрудара',
    },
    steps: [
      {
        kind: 'idea',
        title: { en: 'Hold e5 Firmly', uk: 'Міцно тримай e5', ru: 'Крепко держи e5' },
        bullets: [
          {
            en: '2...d6 defends e5 solidly with a pawn instead of a knight.',
            uk: '2...d6 надійно захищає e5 пішаком замість коня.',
            ru: '2...d6 надёжно защищает e5 пешкой вместо коня.',
          },
          {
            en: 'Avoid getting cramped: develop ...Nf6, ...Nbd7, ...Be7, and castle fast.',
            uk: 'Не затискайся: виводь ...Nf6, ...Nbd7, ...Be7 і швидко рокіруйся.',
            ru: 'Не зажимайся: выводи ...Nf6, ...Nbd7, ...Be7 и быстро рокируйся.',
          },
        ],
        moves: ['e4', 'e5', 'Nf3', 'd6', 'd4', 'Nf6', 'Nc3', 'Nbd7'],
        arrows: [
          { from: 'd7', to: 'e5', tone: 'green' },
          { from: 'f8', to: 'e7', tone: 'blue' },
        ],
      },
      {
        kind: 'plan',
        title: { en: 'The Lion Setup (...Nbd7)', uk: 'Схема «Лев» (...Nbd7)', ru: 'Схема «Лев» (...Nbd7)' },
        bullets: [
          {
            en: 'Keep e5 intact with ...Nbd7 + ...Be7 + ...c6, then expand on the queenside with b5.',
            uk: 'Тримай центр ходами ...Nbd7 + ...Be7 + ...c6, далі розгортай наступ на ферзевому фланзі.',
            ru: 'Держи центр ходами ...Nbd7 + ...Be7 + ...c6, затем разворачивай наступление на ферзевом фланге.',
          },
          {
            en: 'Watch out for Bc4 + Ng5 targeting f7 before you castle!',
            uk: 'Пильнуй комбінацію Bc4 + Ng5 на f7 до рокіровки!',
            ru: 'Следи за связкой Bc4 + Ng5 на пункт f7 до рокировки!',
          },
        ],
        moves: ['e4', 'e5', 'Nf3', 'd6', 'd4', 'Nf6', 'Nc3', 'Nbd7', 'Bc4', 'Be7', 'O-O', 'O-O'],
        arrows: [{ from: 'c7', to: 'c6', tone: 'green' }],
      },
      {
        kind: 'move_challenge',
        title: { en: 'Hold the Center!', uk: 'Втримай центр!', ru: 'Удержи центр!' },
        prompt: {
          en: 'White attacked e5 with 3. d4 and 4. Nc3. Reinforce e5 solidly with your b8 knight!',
          uk: 'Білі тиснуть на e5 ходами 3. d4 і 4. Nc3. Зміцни e5 конем b8!',
          ru: 'Белые давят на e5 ходами 3. d4 и 4. Nc3. Укрепи e5 конём с b8!',
        },
        moves: ['e4', 'e5', 'Nf3', 'd6', 'd4', 'Nf6', 'Nc3'],
        acceptedSans: ['Nbd7', 'exd4'],
        explanation: {
          en: '4...Nbd7! (Hanham Variation) keeps the strong e5 outpost intact and avoids cramping trades.',
          uk: '4...Nbd7! зберігає міцний центр e5 і готує ...Be7 + ...O-O.',
          ru: '4...Nbd7! сохраняет крепкий центр e5 и готовит ...Be7 + ...O-O.',
        },
      },
      {
        kind: 'quiz',
        title: { en: 'Principle Check', uk: 'Перевірка принципу', ru: 'Проверка принципа' },
        question: {
          en: 'Why must Black play ...Be7 and castle quickly in the Philidor?',
          uk: 'Чому чорним важливо швидко зіграти ...Be7 і рокіруватися в Захисті Філідора?',
          ru: 'Почему чёрным важно быстро сыграть ...Be7 и рокироваться в Защите Филидора?',
        },
        moves: ['e4', 'e5', 'Nf3', 'd6', 'd4', 'Nf6', 'Nc3', 'Nbd7', 'Bc4'],
        options: [
          {
            en: 'Because White has more space and Bc4 threatens tactics on f7 if Black delays',
            uk: 'Бо білі мають більше простору, а Bc4 загрожує ударами по f7',
            ru: 'Потому что у белых больше пространства, а Bc4 грозит тактикой по f7',
          },
          { en: 'Because ...Be7 traps White’s queen', uk: 'Бо ...Be7 ловить ферзя білих', ru: 'Потому что ...Be7 ловит ферзя белых' },
          { en: 'Because Black wants to trade rooks on move 5', uk: 'Бо чорні хочуть розміняти тури на 5-му ході', ru: 'Потому что чёрные хотят разменять ладьи на 5-м ходу' },
        ],
        correctIndex: 0,
        explanation: {
          en: 'Castling gets the king safe and frees Black to counterattack on the queenside.',
          uk: 'Швидка рокіровка знімає загрози на f7 і розв’язує руки для контргри.',
          ru: 'Быстрая рокировка снимает угрозы на f7 и развязывает руки для контригры.',
        },
      },
    ],
  },
};

/**
 * Variation- and side-specific interactive guided storyboards (1800+ Elo clarity, ZERO bullet lists!).
 * Every beat advances continuously from the previous position with animated move-by-move playback,
 * real on-board decisions, concrete tactical side-line proofs, and per-coach personality voices.
 */
export const HANDCRAFTED_VARIATION_LESSONS: Record<string, OpeningBriefingSpec> = {
  'sicilian-defense::dragon-variation::black': {
    familyId: 'sicilian-defense',
    variationId: 'dragon-variation',
    side: 'black',
    handcrafted: true,
    tagline: {
      en: 'Deep Sicilian Dragon curriculum — endgame logic, move-order nuances, Soltis defense & the c3 exchange sacrifice',
      uk: 'Глибокий курс Варіанта дракона — стратегія ендшпілю, порядок ходів, захист Солтіса і жертва на c3',
      ru: 'Глубокий курс Варианта дракона — стратегия эндшпиля, порядок ходов, защита Солтиса и жертва на c3',
    },
    steps: [
      {
        kind: 'move_challenge',
        chapter: {
          en: 'Chapter 1 · Why the Dragon Works',
          uk: 'Глава 1 · Філософія і структура Дракона',
          ru: 'Глава 1 · Философия и структура Дракона',
        },
        title: {
          en: 'The Sicilian Deal: Extra Center vs Tempo',
          uk: 'Головна угода Сициліанки: центр проти темпу',
          ru: 'Главная сделка Сицилианки: центр против темпа',
        },
        prompt: {
          en: 'Understand the whole deal before moving: after 3...cxd4 you traded a wing pawn for White’s center pawn, so Black has TWO central pawns against one and a half-open c-file. That means ANY endgame automatically favors Black — forcing White to attack your king in the middlegame. Start the Dragon by opening the long dark diagonal!',
          uk: 'Зрозумій головну ідею дебюту: після 3...cxd4 ти обміняв флангового пішака на центрального, отримавши два центральних пішаки проти одного і лінію c. Будь-який ендшпіль автоматично на користь чорних — тому білі ЗМУШЕНІ атакувати твого короля. Починай Дракона: відкрий велику діагональ для слона!',
          ru: 'Вот главная идея всей Сицилианки: после 3...cxd4 ты обменял фланговую пешку на центральную — у тебя две центральные пешки против одной и полуоткрытая линия c. Это значит, что ЛЮБОЙ эндшпиль уже выгоден чёрным, поэтому белые ОБЯЗАНЫ ставить тебе мат в миттельшпиле. Запускай Дракона: открой большую диагональ для чернопольного слона!',
        },
        voiceByCoach: {
          borg: {
            en: 'Big secret of Sicilian: after 3...cxd4 you got TWO center sticks against White’s ONE! If big pieces leave board, Black win easy — so White MUST rush attack! Push g-pawn one step to wake up dark sniper bishop!',
            uk: 'Головний секрет Сициліанки: після 3...cxd4 у тебе ДВА центральних пішаки проти одного! В ендшпілі чорні сильніші, тому білі змушені атакувати! Штовхай пішака g на крок і буди слона!',
            ru: 'Главный секрет Сицилианки: после 3...cxd4 у тебя ДВЕ центральные пешки против одной у белых! Если разменять ферзей — ты выиграешь эндшпиль, поэтому белые обязаны атаковать! Толкай пешку g на шаг вперёд, чтобы вывести главного слона!',
          },
          lera: {
            en: 'Here’s the real reason Sicilian players love this structure: after 3...cxd4 you have two center pawns to White’s one plus the open c-file, so White LOSES quiet endgames by default! That’s why they have to attack you — open the g7 diagonal so your bishop fires right back!',
            uk: 'Ось чому сициліанці обожнюють цю структуру: після 3...cxd4 у тебе зайвий центральний пішак і лінія c, тому тихий ендшпіль на користь чорних! Білі змушені атакувати — відкривай діагональ на g7 для контратаки!',
            ru: 'Вот почему сицилианцы обожают эту структуру: после 3...cxd4 у тебя две центральные пешки против одной и линия c, так что тихий эндшпиль белые проигрывают сами! Им придётся лезть в атаку — открывай диагональ на g7, чтобы бить в ответ!',
          },
          flencher: {
            en: 'Listen closely so you stop pushing wood blindly: after 3...cxd4 you own an extra central pawn and the half-open c-file — meaning White loses the endgame by default and MUST checkmate you. That single fact explains the next 15 moves. Open the long diagonal now.',
            uk: 'Слухай уважно: після 3...cxd4 у тебе зайвий центральний пішак і лінія c — білі програють ендшпіль і ЗМУШЕНІ атакувати твого короля. Це пояснює всю партію. Відкривай велику діагональ.',
            ru: 'Слушай внимательно, чтобы понимать, а не зубрить: после 3...cxd4 у тебя лишняя центральная пешка и полуоткрытая линия c — значит, в эндшпиле белые стоят хуже и ОБЯЗАНЫ тебя матовать. Этот один факт объясняет следующие 15 ходов. Открывай большую диагональ.',
          },
        },
        moves: ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3'],
        animateFromPly: 0,
        threatArrows: [
          { from: 'c8', to: 'c1', tone: 'blue' },
          { from: 'd6', to: 'd5', tone: 'blue' },
        ],
        acceptedSans: ['g6'],
        afterSolveSans: ['Be3'],
        deepDives: [
          {
            question: {
              en: 'Why does Black win most Sicilian endgames automatically?',
              uk: 'Чому чорні майже завжди сильніші в ендшпілі Сициліанки?',
              ru: 'Почему эндшпиль в Сицилианке почти всегда выгоден чёрным?',
            },
            answer: {
              en: 'Because Black kept both central pawns (d6 + e7) while White only has e4. Once queens come off and White’s king attack disappears, Black controls the center, pushes along the c-file, and attacks White’s isolated queenside pawns.',
              uk: 'Тому що в чорних лишилися обидва центральні пішаки (d6 і e7) проти одного e4 у білих. Щойно ферзі йдуть із дошки й атака білих згасає, чорні домінують у центрі й тиснуть по лінії c.',
              ru: 'Потому что у чёрных остались обе центральные пешки (d6 и e7) против одной e4 у белых. Как только ферзи уходят с доски и матовая атака белых гаснет, чёрные захватывают центр и давят по полуоткрытой линии c.',
            },
          },
          {
            question: {
              en: 'How is the Dragon different from the Najdorf or Scheveningen?',
              uk: 'Чим Дракон відрізняється від Найдорфа чи Шевенингена?',
              ru: 'Чем Дракон отличается от Найдорфа и Шевенингена?',
            },
            answer: {
              en: 'In the Najdorf/Scheveningen Black keeps the bishop on e7 to stay solid, accepting a slightly cramped position. In the Dragon you put the bishop on g7 — super active across the entire board, but your g6 pawn gives White a hook for h4–h5, turning the game into a razor-sharp race.',
              uk: 'У Найдорфі й Шевенингені слон лишається на e7 заради міцності. У Драконі ти ставиш його на g7 — він стає монстром на всю дошку, але пішак g6 дає білим зачіпку для штурму, перетворюючи партію на гостру гонку.',
              ru: 'В Найдорфе и Шевенингене слон остаётся на e7 ради прочности, но позиция теснее. В Драконе ты выводишь его на g7 — слон становится монстром на всю доску, но пешка g6 даёт белым зацепку для тарана, превращая партию в острейшую гонку.',
            },
          },
        ],
        explanation: {
          en: 'White immediately answered 6. Be3 — not casual development! Their #1 plan against the Dragon is to build a queen+bishop battery and trade off your g7-bishop, leaving your dark squares defenseless. Read the deep-dives below or put your bishop on g7 right on the board.',
          uk: 'Білі одразу відповіли 6. Сe3 — це не просто розвиток! Їхній головний план проти Дракона — побудувати батарею і розміняти твого слона g7, оголивши чорні поля біля короля. Можеш відкрити пояснення нижче або одразу ставити слона на g7.',
          ru: 'Белые сразу ответили 6. Сe3 — это не просто развитие фигуры! Их главный план против Дракона — построить батарею и выменять твоего будущего слона g7, чтобы оголить чёрные поля у короля. Можешь открыть вопросы ниже или сразу выводить слона на g7 на доске.',
        },
        solvedVoiceByCoach: {
          borg: {
            en: 'White immediately bring out 6. Be3! Why? They want kill your future g7 bishop so your king naked! Tap questions below to learn deeper, or put bishop on g7 right now!',
            uk: 'Білі одразу вивели 6. Сe3! Навіщо? Хочуть виміняти твого майбутнього слона g7! Відкрий питання нижче або одразу став слона на g7!',
            ru: 'Белые сразу вывели 6. Сe3! Зачем? Они хотят разменять твоего будущего слона на g7, чтобы оголить короля! Открой разбор ниже или сразу ставь слона на g7!',
          },
          lera: {
            en: 'Look at 6. Be3 — White is already plotting to line up their queen behind that bishop and assassinate your Dragon bishop! Check the Q&As below if curious, or drop your bishop on g7 on the board.',
            uk: 'Дивись на 6. Сe3 — білі вже планують прибрати твого головного слона! Глянь питання нижче або став слона на g7 прямо на дошці.',
            ru: 'Смотри на 6. Сe3 — белые уже готовятся выстроить ферзя за слоном и выменять твоего главного защитника на g7! Можешь открыть вопросы ниже или сразу сажать слона на g7 на доске.',
          },
          flencher: {
            en: 'Notice WHY White snapped 6. Be3: their entire Yugoslav Attack revolves around trading off your g7-bishop so your dark squares collapse. Read the breakdowns below if you need the theory, or play your bishop to g7 now.',
            uk: 'Зрозумій, НАВІЩО білі зіграли 6. Сe3: вся їхня атака будується на розміні твого слона g7. Глянь деталі нижче або став слона на g7.',
            ru: 'Запомни, ЗАЧЕМ белые сразу сыграли 6. Сe3: вся Югославская атака строится вокруг одной цели — выменять твоего слона g7 и заматовать по чёрным полям. Открой разборы ниже, если хочешь глубже, или ставь слона на g7.',
          },
        },
      },
      {
        kind: 'move_challenge',
        chapter: {
          en: 'Chapter 1 · Why the Dragon Works',
          uk: 'Глава 1 · Філософія і структура Дракона',
          ru: 'Глава 1 · Философия и структура Дракона',
        },
        title: {
          en: 'The Three Jobs of the Dragon Bishop',
          uk: 'Три завдання слона Дракона',
          ru: 'Три задачи слона на g7',
        },
        prompt: {
          en: 'Your dark-squared bishop on g7 is the heart of the entire opening — it does THREE jobs at once: (1) shields your king’s dark squares, (2) X-rays White’s d4-knight, c3-knight, and b2-pawn, and (3) supports a future central break on d5. Put it on g7 now (and never jump prematurely to g4 before doing so!).',
          uk: 'Чорнопольний слон на g7 — серце всього дебюту, він виконує ТРИ роботи одразу: (1) прикриває чорні поля короля, (2) прострілює d4, c3 і b2, (3) підтримує майбутній прорив у центрі на d5. Виводь слона на g7!',
          ru: 'Слон на g7 — главная фигура всего Дракона, он делает сразу ТРИ работы: (1) бетонирует чёрные поля у короля, (2) рентгеном давит на d4, c3 и пешку b2, (3) поддерживает будущий удар по центру d5. Выводи слона на g7!',
        },
        voiceByCoach: {
          borg: {
            en: 'Dark bishop on g7 does THREE big jobs: guard your king cave, laser beam straight to b2, and help push d5 later! Put sniper on g7 right now!',
            uk: 'Слон на g7 робить ТРИ роботи: береже печеру короля, прострілює до b2 і допомагає прориву d5! Став його на g7!',
            ru: 'Слон на g7 делает сразу ТРИ работы: охраняет короля, простреливает всю доску до b2 и готовит удар по центру d5! Ставь его на g7!',
          },
          lera: {
            en: 'This bishop on g7 is doing triple duty: bodyguard for your king, sniper aimed at White’s queenside, AND backup for a future central break on d5. Drop it onto g7!',
            uk: 'Слон на g7 працює за трьох: охоронець короля, снайпер на ферзевий фланг і підтримка прориву d5. Став його на g7!',
            ru: 'Этот слон на g7 работает сразу за троих: телохранитель короля, снайпер по ферзевому флангу и поддержка будущего подрыва d5. Сажай его на g7!',
          },
          flencher: {
            en: 'Understand what this bishop does: it shields your king, X-rays White’s entire queenside down to b2, and backs up a future central break on d5. Don’t get tempted by premature knight jumps — put the bishop on g7.',
            uk: 'Цей слон тримає короля, прострілює весь ферзевий фланг білих до b2 і готує підрив d5. Не спокушайся передчасним стрибком коня — став слона на g7.',
            ru: 'Пойми ценность этого слона: он держит короля, давит рентгеном на весь ферзевый фланг белых до b2 и поддерживает удар по центру d5. Не ведись на ранний прыжок коня — ставь слона на g7.',
          },
        },
        moves: ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'g6', 'Be3'],
        acceptedSans: ['Bg7'],
        afterSolveSans: ['f3'],
        solvedArrows: [
          { from: 'g7', to: 'b2', tone: 'green' },
          { from: 'f3', to: 'g4', tone: 'orange' },
        ],
        deepDives: [
          {
            question: {
              en: 'Show what happens if White skips f3',
              uk: 'Показати, що буде, якщо білі забудуть f3',
              ru: 'Показать, что будет, если белые забудут f3',
            },
            answer: {
              en: 'If White rushes 7. Qd2? without guarding g4, Black leaps 7...Ng4! and forces the trade of White’s crucial e3-bishop. Without that bishop, White can never play Bh6 and loses the bishop pair.',
              uk: 'Якщо білі поспішать 7. Фd2? без захисту g4, чорні стрибають 7...Кg4! і вибивають головного слона e3 — атака через Сh6 помирає на старті.',
              ru: 'Если белые поспешат 7. Фd2? без защиты поля g4, чёрные сразу прыгают 7...Кg4! и выбивают главного слона e3 — атака через Сh6 умирает в зародыше.',
            },
            proof: {
              label: {
                en: 'Show what happens without f3',
                uk: 'Показати, що буде без f3',
                ru: 'Показать, что будет без f3',
              },
              baseMoves: ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'g6', 'Be3', 'Bg7'],
              demoMoves: ['Qd2', 'Ng4', 'O-O-O', 'Nxe3', 'Qxe3'],
              arrows: [
                { from: 'g7', to: 'd4', tone: 'green' },
                { from: 'e3', to: 'h6', tone: 'orange' },
              ],
              caption: {
                en: 'Without 7. f3, Black immediately leaps 7...Ng4! and eliminates White’s vital e3-bishop.',
                uk: 'Без 7. f3 чорні одразу стрибають 7...Кg4! і вибивають головного слона e3.',
                ru: 'Без 7. f3 чёрные сразу прыгают 7...Кg4! и выбивают главного слона e3 — белые теряют пару слонов и план атаки.',
              },
            },
          },
          {
            question: {
              en: 'Why couldn’t Black jump to g4 one move earlier?',
              uk: 'Чому не можна було стрибнути на g4 на хід раніше?',
              ru: 'Почему нельзя было прыгнуть на g4 на ход раньше?',
            },
            answer: {
              en: 'Before 6...Bg7 (when White’s queen still guards g4 from d1!), jumping 6...Ng4?? walks into 7. Bb5+! pinning your bishop on d7 so White simply captures your knight on g4 for free!',
              uk: 'До ходу 6...Сg7 (поки ферзь білих ще на d1!) стрибок 6...Кg4?? потрапляє під 7. Сb5+! — слон на d7 зв’язаний, і білі просто забирають коня на g4 даром!',
              ru: 'Пока белый ферзь стоит на d1, ранний прыжок 6...Кg4?? попадает под 7. Сb5+! — слон на d7 оказывается связан с королём, и белый ферзь бесплатно съедает твоего коня на g4!',
            },
            proof: {
              label: {
                en: 'Show the early knight jump trap',
                uk: 'Показати пастку з раннім стрибком коня',
                ru: 'Показать ловушку с ранним прыжком коня',
              },
              baseMoves: ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'g6', 'Be3'],
              demoMoves: ['Ng4', 'Bb5+', 'Bd7', 'Qxg4'],
              arrows: [
                { from: 'b5', to: 'd7', tone: 'orange' },
                { from: 'g4', to: 'd7', tone: 'orange' },
              ],
              caption: {
                en: 'On move 6, 7. Bb5+! pins d7 and wins your knight cleanly. After 7. Qd2?, White’s queen no longer sees g4!',
                uk: 'На 6-му ході 7. Сb5+! зв’язує d7 і виграє коня. А після 7. Фd2? ферзь білих уже не б’є g4!',
                ru: 'На 6-м ходу 7. Сb5+! связывает d7 и выигрывает коня. А вот после 7. Фd2? ферзь белых уже перекрыт и не защищает g4!',
              },
            },
          },
        ],
        takeaway: {
          en: 'White plays 7. f3 for TWO reasons: it blocks 7...Ng4! and overprotects e4 against future queenside pressure.',
          uk: 'Білі грають 7. f3 з ДВОХ причин: зупинити 7...Кg4! і зацементувати пішака e4.',
          ru: 'Белые тратят ход на 7. f3 по ДВУМ причинам: закрыть поле g4 от 7...Кg4! и заранее зацементировать пешку e4.',
        },
        explanation: {
          en: 'Notice White just spent a whole tempo on 7. f3 instead of developing! That move both locks out 7...Ng4! and anchors their e4-pawn. Explore the two tactical proofs below — or castle kingside right on the board whenever you’re ready.',
          uk: 'Зверни увагу: білі витратили цілий темп на 7. f3 замість розвитку — щоб перекрити 7...Кg4! і зміцнити e4. Можеш перевірити обидва тактичних докази нижче або одразу рокіруватися на дошці.',
          ru: 'Обрати внимание: белые потратили целый темп на 7. f3 вместо развития — чтобы закрыть 7...Кg4! и укрепить e4. Проверь оба тактических доказательства ниже — или сразу делай рокировку на доске, когда будешь готов.',
        },
        solvedVoiceByCoach: {
          borg: {
            en: 'White scared of 7...Ng4! so they spend whole turn on 7. f3! Tap proofs below to see BOTH traps, or hide your king in castle on the board!',
            uk: 'Білі злякались 7...Кg4! і витратили темп на 7. f3! Перевір обидва докази нижче або одразу ховай короля в рокіровку!',
            ru: 'Белые испугались 7...Кg4! и потратили целый ход на 7. f3! Проверь оба тактических разбора ниже — или сразу прячь короля в рокировку на доске!',
          },
          lera: {
            en: 'See why 7. f3 is mandatory? It stops 7...Ng4! AND reinforces e4! Both move-order proofs are right below if you want to see them live — or castle straight on the board.',
            uk: 'Ось навіщо 7. f3 — перекриває 7...Кg4! і тримає e4! Обидва докази нижче, або одразу рокіруйся на дошці.',
            ru: 'Вот зачем белым 7. f3 — отрезает 7...Кg4! и бетонирует e4! Оба разбора порядка ходов лежат прямо ниже — посмотри или сразу делай рокировку на доске.',
          },
          flencher: {
            en: '7. f3 isn’t passive — it’s exact prophylaxis against 7...Ng4! while anchoring e4. Inspect the two move-order proofs below so you never confuse move 6 and move 7, then castle.',
            uk: '7. f3 — точна профілактика проти 7...Кg4! і захист e4. Розбери обидва докази нижче, щоб не плутати 6-й і 7-й ходи, а потім рокіруйся.',
            ru: '7. f3 — точная профилактика против 7...Кg4! и укрепление e4. Посмотри оба доказательства ниже, чтобы чётко понимать разницу между 6-м и 7-м ходом, и делай рокировку.',
          },
        },
      },
      {
        kind: 'move_challenge',
        chapter: {
          en: 'Chapter 1 · Why the Dragon Works',
          uk: 'Глава 1 · Філософія і структура Дракона',
          ru: 'Глава 1 · Философия и структура Дракона',
        },
        title: {
          en: 'Why We Castle Straight Into the Attack',
          uk: 'Навіщо рокіруватися під атаку білих',
          ru: 'Зачем рокироваться прямо под атаку белых',
        },
        prompt: {
          en: 'Many club players hesitate to castle kingside because they know White is going to throw h4–h5 at them! Here’s why you STILL castle right now: your king is far safer behind the f7–g6–h7 + g7-bishop fortress than in the center, and castling activates your f8-rook while preparing a fast central counter-strike on d5 if White slows down.',
          uk: 'Багато гравців бояться рокіруватися на королівський фланг через майбутній штурм білих! Але король за фортецею f7–g6–h7 і слоном g7 значно захищеніший, ніж у центрі, а рокіровка одразу підключає туру й готує підрив d5. Рокіруйся зараз!',
          ru: 'Многие на 1600–1800 сомневаются: «зачем рокироваться под атаку h4–h5?». Ответ простой: за крепостью f7–g6–h7 со слоном на g7 твой король в разы надёжнее, чем в открытом центре, плюс рокировка сразу включает ладью f8 и готовит контрудар в центре d5, если белые замешкаются. Уводи короля!',
        },
        voiceByCoach: {
          borg: {
            en: 'Wait — why castle where White want attack? Because g7 bishop + three pawns make strong rock wall! King in middle dies fast! Hide king in castle now!',
            uk: 'Чому рокіруємося туди, де білі атакують? Бо слон g7 і три пішаки — міцна фортеця, а в центрі король гине швидко! Рокіруйся!',
            ru: 'Почему мы рокируемся туда, куда белые будут атаковать? Потому что слон на g7 и три пешки — это крепкий бункер, а в центре король попадёт под разгром! Делай рокировку!',
          },
          lera: {
            en: 'I know it feels wild castling right into White’s future h-pawn storm, right? But your g7-bishop makes that kingside a legit bunker — leaving your king in the center gets way uglier. Castle kingside!',
            uk: 'Здається дивним ховати короля під штурм білих, але слон на g7 робить цей фланг міцним бункером, а в центрі буде гірше. Рокіруйся!',
            ru: 'Кажется безумием рокироваться прямо под будущий штурм белых, правда? Но со слоном на g7 это реальный бункер, а вот короля в центре разнесут ещё быстрее. Рокируйся!',
          },
          flencher: {
            en: 'Don’t get cute leaving your king in the center to "dodge" the Yugoslav Attack — you’ll get ripped open down the d- and e-files first. Behind the g7-bishop your king has a fortress and your f8-rook enters the game. Castle.',
            uk: 'Не вигадуй залишати короля в центрі — його розірвуть по лініях d і e. За слоном g7 є фортеця й підключається тура. Рокіруйся.',
            ru: 'Не выдумывай оставлять короля в центре, пытаясь «убежать» от Югославской атаки — тебя разорвут по линиям d и e раньше. За слоном g7 у тебя крепость и включается ладья. Рокировка.',
          },
        },
        moves: ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'g6', 'Be3', 'Bg7', 'f3'],
        acceptedSans: ['O-O'],
        afterSolveSans: ['Qd2'],
        explanation: {
          en: 'White immediately follows up with 8. Qd2 — completing the queen+bishop battery aimed at h6 and clearing d1 for long castling. Your king is safe; next, bring out your queenside knight to put pressure on d4!',
          uk: 'Білі одразу ставлять 8. Фd2 — батарея на h6 зібрана, а поле d1 вільне для довгої рокіровки. Король у безпеці — тепер підключай ферзевого коня з тиском на центр!',
          ru: 'Белые сразу играют 8. Фd2 — батарея на h6 собрана, а d1 освободилось для длинной рокировки. Король в безопасности — теперь подключай ферзевого коня, чтобы создать давление на центр!',
        },
        solvedVoiceByCoach: {
          borg: {
            en: 'Safe king! White reply 8. Qd2 — queen and bishop now line up like two spears aimed at g7! Next move: wake up your left knight on c6!',
            uk: 'Король у безпеці! Білі відповіли 8. Фd2 — батарея готова! Далі підключай лівого коня на c6!',
            ru: 'Король в безопасности! Белые ответили 8. Фd2 — ферзь со слоном выстроились в батарею на g7! Теперь пора выводить левого коня на c6!',
          },
          lera: {
            en: 'Nice! White answers 8. Qd2, locking in their queen+bishop laser and clearing the way for 0-0-0. Ready? Bring out your b8-knight to c6 right on the board!',
            uk: 'Клас! Білі зіграли 8. Фd2, готуючи довгу рокіровку. Виводь коня на c6 прямо на дошці!',
            ru: 'Отлично! Белые ответили 8. Фd2, готовя длинную рокировку и нацеливаясь на h6. Выводи коня на c6 прямо на доске!',
          },
          flencher: {
            en: 'White plays 8. Qd2 — the battery is built and long castling is one move away. Now bring your queenside knight into the fight on c6.',
            uk: 'Білі зіграли 8. Фd2 — батарея зібрана. Тепер вводь у гру ферзевого коня на c6.',
            ru: 'Белые ответили 8. Фd2 — батарея построена, до длинной рокировки один шаг. Теперь выводи ферзевого коня на c6.',
          },
        },
      },
      {
        kind: 'move_challenge',
        chapter: {
          en: 'Chapter 1 · Why the Dragon Works',
          uk: 'Глава 1 · Філософія і структура Дракона',
          ru: 'Глава 1 · Философия и структура Дракона',
        },
        title: {
          en: 'Active Knight on c6 (Not Passive d7)',
          uk: 'Активний кінь на c6 замість пасивного d7',
          ru: 'Активный конь на c6 вместо пассивного d7',
        },
        prompt: {
          en: 'Why develop your knight to c6 instead of d7? Three concrete reasons: (1) it immediately attacks White’s central d4-knight, (2) it opens the signature Dragon route e5 → c4, and (3) it leaves the d7 square free for your light-squared bishop! Develop it to c6 now.',
          uk: 'Чому кінь іде на c6, а не на d7? Три конкретні причини: (1) одразу тисне на центрального коня d4, (2) готує фірмовий маршрут e5 → c4, (3) залишає поле d7 вільним для білопольного слона! Став коня на c6.',
          ru: 'Почему в Драконе конь всегда идёт на c6, а не на d7? Три конкретные причины: (1) сразу создаёт давление на центрального коня d4, (2) открывает фирменный маршрут на e5 и c4, (3) оставляет поле d7 свободным для белопольного слона! Ставь коня на c6.',
        },
        voiceByCoach: {
          borg: {
            en: 'Put horse on c6, NOT d7! Why? Horse on c6 stare at white d4 horse, plan jump e5→c4 later, and leave d7 open for your other bishop!',
            uk: 'Став коня на c6, а НЕ на d7! Звідти він тисне на d4, готує маршрут e5→c4 і не заважає білопольному слону!',
            ru: 'Ставь коня на c6, а НЕ на d7! С c6 он давит на коня d4, готовит прыжок на e5 и c4 и не мешает белопольному слону выйти на d7!',
          },
          lera: {
            en: 'Quick rule: in the Dragon this knight goes to c6, never d7! From c6 it pressures d4, eyes the e5→c4 highway, AND leaves d7 open for your c8-bishop. Put it on c6!',
            uk: 'Правило Дракона: кінь іде на c6, а не d7 — тисне на d4, готує e5→c4 і не загороджує слона c8. Став на c6!',
            ru: 'Запомни: в Драконе этот конь всегда идёт на c6, а не на d7 — отсюда он давит на d4, целится на маршрут e5 → c4 и оставляет d7 для слона c8. Выводи на c6!',
          },
          flencher: {
            en: 'Why c6 and not passive d7? From c6 you pressure d4, threaten the central break d5 if White gets sloppy, prepare the e5→c4 reroute, and leave d7 free for your bishop. Play it.',
            uk: 'Чому c6, а не d7? Із c6 ти тиснеш на d4, погрожуєш проривом d5, готуєш переведення e5→c4 і залишаєш d7 для слона. Грай.',
            ru: 'Почему c6, а не трусливое d7? С c6 ты давишь на d4, грозишь подрывом d5, готовишь перевод на e5 → c4 и не запираешь слона c8. Ставь на c6.',
          },
        },
        moves: ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'g6', 'Be3', 'Bg7', 'f3', 'O-O', 'Qd2'],
        threatArrows: [{ from: 'd2', to: 'h6', tone: 'orange' }],
        acceptedSans: ['Nc6'],
        afterSolveSans: ['Bc4'],
        deepDives: [
          {
            question: {
              en: 'What if White castles long right away instead of developing the bishop?',
              uk: 'А що як білі одразу підуть у довгу рокіровку без виходу слона?',
              ru: 'А если белые сразу пойдут в длинную рокировку без выхода слона?',
            },
            answer: {
              en: 'THIS is one of the biggest rules in the Dragon: 9. Bc4 is specifically what prevents Black’s central break on d5! If White skips 9. Bc4 and plays 9. O-O-O, you immediately blow open the center with 9...d5! — equalizing easily with a raging attack down the b-file.',
              uk: 'Ось одне з головних правил Дракона: саме 9. Сc4 заважає чорним провести прорив у центрі! Якщо білі пропустять 9. Сc4 і зіграють 9. 0-0-0, ти одразу підриваєш центр ходом 9...d5! і отримуєш чудову гру.',
              ru: 'Это одно из важнейших правил Дракона: именно ход 9. Сc4 контролирует d5! Если белые пропускают 9. Сc4 и сразу уходят в 9. 0-0-0, ты мгновенно взрываешь центр ходом 9...d5! — и после разменов получаешь отличную контригру по линии b.',
            },
            proof: {
              label: {
                en: 'Show the central strike against early long castling',
                uk: 'Показати прорив у центрі проти ранньої довгої рокіровки',
                ru: 'Показать подрыв центра против ранней длинной рокировки',
              },
              baseMoves: ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'g6', 'Be3', 'Bg7', 'f3', 'O-O', 'Qd2', 'Nc6'],
              demoMoves: ['O-O-O', 'd5', 'exd5', 'Nxd5', 'Nxc6', 'bxc6'],
              arrows: [
                { from: 'b8', to: 'b2', tone: 'green' },
                { from: 'g7', to: 'c3', tone: 'green' },
              ],
              caption: {
                en: 'Against 9. O-O-O, Black strikes 9...d5! — after trades, the b-file opens straight onto White’s king and Black’s pieces dominate the board.',
                uk: 'Проти 9. 0-0-0 чорні б’ють 9...d5! — після розмінів відкривається лінія b прямо на короля білих.',
                ru: 'Против 9. 0-0-0 чёрные бьют 9...d5! — после разменов вскрывается линия b прямо на белого короля, а слон g7 рвёт всю диагональ.',
              },
            },
          },
        ],
        takeaway: {
          en: 'White plays 9. Bc4 to STOP your central break 9...d5! — if they ever skip 9. Bc4 and play 9. O-O-O, hit 9...d5! immediately.',
          uk: 'Білі грають 9. Сc4 саме щоб ЗУПИНИТИ твій прорив 9...d5! — якщо вони підуть 9. 0-0-0 без Сc4, бий 9...d5! одразу.',
          ru: 'Белые играют 9. Сc4 именно чтобы НЕ ПУСТИТЬ твой подрыв 9...d5! — если они пропустят Сc4 и пойдут 9. 0-0-0, сразу бей 9...d5!.',
        },
        explanation: {
          en: 'White answered 9. Bc4 specifically to clamp down on d5 (stopping 9...d5!) and aim at f7. Click the proof below to see how you punish 9. O-O-O when White forgets 9. Bc4!',
          uk: 'Білі відповіли 9. Сc4 спеціально, щоб взяти під контроль поле d5 (закрити 9...d5!) і прицілитись у f7. Глянь доказ нижче — побачиш, як карати 9. 0-0-0 без цього ходу!',
          ru: 'Белые ответили 9. Сc4 не случайно — слон берёт под контроль d5 (останавливая 9...d5!) и стреляет в f7. Обязательно глянь разбор ниже, как ты наказываешь 9. 0-0-0 без этого хода!',
        },
      },
      {
        kind: 'quiz',
        chapter: {
          en: 'Chapter 1 · Concept Check',
          uk: 'Глава 1 · Перевірка розуміння',
          ru: 'Глава 1 · Проверка понимания',
        },
        title: {
          en: 'How Does White’s 9th Move Change Your Plan?',
          uk: 'Як 9-й хід білих змінює твій план?',
          ru: 'Как 9-й ход белых меняет твой план?',
        },
        question: {
          en: 'You just saw why White played 9. Bc4. Suppose in a real game your opponent skips 9. Bc4 and immediately castles long with 9. O-O-O. What is Black’s #1 strategic response?',
          uk: 'Ти щойно побачив, навіщо білим 9. Сc4. А якщо в реальній партії суперник пропустить 9. Сc4 й одразу зіграє 9. 0-0-0 — яка головна реакція чорних?',
          ru: 'Ты только что разобрал, зачем белым 9. Сc4. Представь: в живой партии соперник пропустил 9. Сc4 и сразу пошёл 9. 0-0-0. Какой главный контрудар открывается у чёрных?',
        },
        moves: ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'g6', 'Be3', 'Bg7', 'f3', 'O-O', 'Qd2', 'Nc6', 'Bc4'],
        arrows: [{ from: 'c4', to: 'd5', tone: 'orange' }],
        options: [
          {
            en: 'Strike the center immediately with 9...d5! while White’s bishop isn’t guarding d5',
            uk: 'Одразу підірвати центр ходом 9...d5!, поки білий слон не контролює d5',
            ru: 'Сразу взорвать центр ходом 9...d5!, пока белый слон не контролирует d5',
          },
          {
            en: 'Retreat the bishop to h8 to avoid any bishop trade on h6',
            uk: 'Відійти слоном на h8, щоб уникнути розміну на h6',
            ru: 'Отвести слона на h8, чтобы избежать размена на h6',
          },
          {
            en: 'Push 9...h6 to keep White’s knight off g5',
            uk: 'Зіграти 9...h6, щоб не пустити білого коня на g5',
            ru: 'Сыграть 9...h6, чтобы не пустить белого коня на g5',
          },
        ],
        correctIndex: 0,
        explanation: {
          en: 'Spot on! Whenever White omits 9. Bc4, the central strike 9...d5! tears the center open in your favor. Against 9. Bc4 (which guards d5), we pivot to our queenside c-file attack!',
          uk: 'Точно! Щойно білі пропускають 9. Сc4 — удар 9...d5! розриває центр на твою користь. А проти 9. Сc4 ми перемикаємося на контратаку по лінії c!',
          ru: 'В точку! Против 9. 0-0-0 без Сc4 сразу проходит подрыв 9...d5!, вскрывающий центр в твою пользу. А раз белые сыграли 9. Сc4 и закрыли d5 — переходим к Главе 2: контратаке по линии c!',
        },
      },
      {
        kind: 'move_challenge',
        chapter: {
          en: 'Chapter 2 · The Queenside Counterattack',
          uk: 'Глава 2 · Контратака по ферзевому флангу',
          ru: 'Глава 2 · Контратака по ферзевому флангу',
        },
        title: {
          en: 'Keep Tension & Connect Your Rooks',
          uk: 'Тримай напругу й з’єднуй тури',
          ru: 'Сохрани напряжение и соедини ладьи',
        },
        prompt: {
          en: 'Against 9. Bc4, don’t trade knights on d4 — that would only help White centralize their bishop for free! Instead, develop your last minor piece to d7: it shields c6, prevents Bb5 pins, and connects your rooks so the a8-rook can hit the c-file immediately.',
          uk: 'Проти 9. Сc4 не міняй конів на d4 — це лише безкоштовно централізує білого слона! Виведи останню легку фігуру на d7: слон прикриває c6, блокує зв’язку на b5 і звільняє дорогу турі на лінію c.',
          ru: 'Против 9. Сc4 НЕ спеши меняться на d4 — ты только бесплатно централизуешь белого слона! Выведи последнюю лёгкую фигуру на d7: слон защищает c6, не даёт связки на b5 и соединяет ладьи, чтобы ладья a8 сразу вышла на линию c.',
        },
        voiceByCoach: {
          borg: {
            en: 'Don’t swap horses on d4 — that just help White! Put last sleepy bishop on d7: guard c6 and open big road for your tower to jump to c8!',
            uk: 'Не міняй коней на d4 — лише допоможеш білим! Став слона на d7: прикриєш c6 і відкриєш дорогу для башти на c8!',
            ru: 'Не меняйся на d4 — только поможешь белому слону встать в центр! Ставь слона на d7: защитишь c6 и откроешь дорогу башне на c8!',
          },
          lera: {
            en: 'Resist the urge to trade on d4 (that just hands White a monster centralized bishop!). Tuck your c8-bishop onto d7 so your rooks connect and get ready to slam onto the c-file.',
            uk: 'Не піддавайся спокусі бити на d4 — лише покращиш слона білих! Став слона на d7, щоб з’єднати тури й кинути їх на лінію c.',
            ru: 'Не поддавайся соблазну разменяться на d4 — ты только подаришь белым слона в центре! Поставь слона на d7: защитишь c6 и соединишь ладьи для атаки по линии c.',
          },
          flencher: {
            en: 'Trading 9...Nxd4 helps White centralize for free. Developing to d7 defends c6, prevents pins, stays flexible for c6 or e6 later, and connects your rooks for c8. Play it.',
            uk: 'Розмін 9...Кxd4 безкоштовно покращує білих. Слон на d7 захищає c6, з’єднує тури й відкриває шлях на c8. Грай.',
            ru: 'Размен 9...Кxd4 бесплатно централизует белых. Вывод слона на d7 защищает c6, снимает связки, сохраняет гибкость и соединяет ладьи под удар на c8. Ходи.',
          },
        },
        moves: ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'g6', 'Be3', 'Bg7', 'f3', 'O-O', 'Qd2', 'Nc6', 'Bc4'],
        threatArrows: [{ from: 'c4', to: 'f7', tone: 'orange' }],
        acceptedSans: ['Bd7'],
        afterSolveSans: ['O-O-O'],
        deepDives: [
          {
            question: {
              en: 'Why is trading on d4 premature here?',
              uk: 'Чому розмін на d4 тут передчасний?',
              ru: 'Почему размен на d4 здесь преждевременный?',
            },
            answer: {
              en: 'After 9...Nxd4 10. Bxd4 White gets a dominant centralized bishop with zero effort, AND you gave up your main attacker of d4 before your rook even reached c8 to create the c4 X-ray threat!',
              uk: 'Після 9...Кxd4 10. Сxd4 білі безкоштовно отримують домінуючого слона в центрі, а ти віддаєш коня до виходу тури на c8 — і втрачаєш тактичну погрозу по лінії c!',
              ru: 'После 9...Кxd4 10. Сxd4 белые даром получают доминирующего слона в центре, а ты теряешь ключевой ресурс: позже, когда ладья встанет на c8, размен на d4 будет грозить выигрышем слона c4!',
            },
          },
        ],
        explanation: {
          en: 'White castles long (10. O-O-O) — opposite-side castling is now locked in! From this exact moment, TEMPO matters more than pawns: whoever opens lines against the enemy king first wins. Put your rook on the c-file right on the board!',
          uk: 'Білі пішли в довгу рокіровку (10. 0-0-0) — різносторонні рокіровки на дошці! Із цієї секунди ТЕМП важливіший за пішаки: перемагає той, хто першим розкриє короля суперника. Став туру на лінію c!',
          ru: 'Белые ушли в длинную рокировку (10. 0-0-0) — разносторонние рокировки зафиксированы! С этой секунды ТЕМП важнее материала: выигрывает тот, кто первым вскроет короля соперника. Бросай ладью на линию c прямо на доске!',
        },
      },
      {
        kind: 'move_challenge',
        chapter: {
          en: 'Chapter 2 · The Queenside Counterattack',
          uk: 'Глава 2 · Контратака по ферзевому флангу',
          ru: 'Глава 2 · Контратака по ферзевому флангу',
        },
        title: {
          en: 'The c-File X-Ray Wins a Tempo',
          uk: 'Рентген по лінії c виграє темп',
          ru: 'Рентген по линии c выигрывает темп',
        },
        prompt: {
          en: 'Putting your rook on c8 isn’t just "developing" — it creates an IMMEDIATE tactical threat: White’s d4-knight is the ONLY piece defending their c4-bishop! Line your rook up on the c-file right opposite White’s king and bishop.',
          uk: 'Вихід тури на c8 — це не просто розвиток, а МИТТЄВА тактична загроза: білий кінь на d4 — єдиний захисник слона c4! Став туру на лінію c прямо навпроти короля й слона білих.',
          ru: 'Выход ладьи на c8 — это не просто «развитие», а НЕМЕДЛЕННАЯ тактическая угроза: белый конь d4 — единственный защитник их слона c4! Ставь ладью на линию c прямо напротив их короля и слона.',
        },
        voiceByCoach: {
          borg: {
            en: 'Put big tower on c8! Look why: white bishop on c4 only guarded by d4 horse! If White ignore tower, you smash d4 horse and eat c4 bishop for FREE!',
            uk: 'Став башту на c8! Дивись чому: слон c4 тримається лише на коні d4 — якщо білі не відступлять, ти знесеш коня й забереш слона даром!',
            ru: 'Ставь башню на c8! Смотри почему: слон на c4 держится только на коне d4 — если белые проигнорируют ладью, ты снесёшь коня и съешь слона бесплатно!',
          },
          lera: {
            en: 'This is SO slick: dropping your rook on c8 X-rays both White’s king AND their c4-bishop (threatening to take on d4 and win c4!). Force White onto the back foot right now!',
            uk: 'Дивись, як хитро: тура на c8 прострілює й короля, й слона c4 (погрожуючи виграти фігуру після удару на d4!). Змусь білих захищатись!',
            ru: 'Смотри, как тонко: ладья на c8 рентгеном бьёт сразу в короля и в слона c4 (грозя снять d4 и выиграть фигуру!). Заставь белых перейти к защите!',
          },
          flencher: {
            en: 'Look at the geometry: White’s d4-knight is overloaded defending c4. Put your rook on c8 right now and force White to waste an attacking tempo on defense.',
            uk: 'Дивись на геометрію: білий кінь d4 перевантажений захистом c4. Став туру на c8 і змусь білих витратити темп на оборону.',
            ru: 'Смотри на геометрию: белый конь d4 — единственный защитник слона c4. Ставь ладью на c8 и заставь белых потратить драгоценный темп на отступление.',
          },
        },
        moves: ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'g6', 'Be3', 'Bg7', 'f3', 'O-O', 'Qd2', 'Nc6', 'Bc4', 'Bd7', 'O-O-O'],
        threatArrows: [{ from: 'c8', to: 'c1', tone: 'blue' }],
        acceptedSans: ['Rc8'],
        afterSolveSans: ['Bb3'],
        deepDives: [
          {
            question: {
              en: 'Show what happens if White ignores the X-ray and attacks on h4',
              uk: 'Показати, що буде, якщо білі проігнорують рентген і атакують на h4',
              ru: 'Показать, что будет, если белые проигнорируют рентген и пойдут h4',
            },
            answer: {
              en: 'Even 1800 players blunder this all the time! After 11. h4? Black plays 11...Nxd4! removing the sole defender of c4, and after 12. Bxd4 Black scoops up a whole bishop with 12...Rxc4!.',
              uk: 'Навіть гравці рівня 1800 регулярно це зівають! Після 11. h4? чорні знищують захисника ходом 11...Кxd4! і забирають цілого слона ходом 12...Тxc4!.',
              ru: 'Даже на 1800 Elo это зевают постоянно! После 11. h4? чёрные уничтожают защитника ходом 11...Кxd4! и после 12. Сxd4 бесплатно забирают слона ходом 12...Лxc4!.',
            },
            proof: {
              label: {
                en: 'Show the c4 bishop tactical refutation',
                uk: 'Показати виграш слона на c4',
                ru: 'Показать выигрыш слона на c4',
              },
              baseMoves: ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'g6', 'Be3', 'Bg7', 'f3', 'O-O', 'Qd2', 'Nc6', 'Bc4', 'Bd7', 'O-O-O', 'Rc8'],
              demoMoves: ['h4', 'Nxd4', 'Bxd4', 'Rxc4'],
              arrows: [{ from: 'c4', to: 'd4', tone: 'green' }],
              caption: {
                en: '11...Nxd4! removes the only defender of Bc4, winning a full bishop on move 12.',
                uk: '11...Кxd4! знищує єдиного захисника c4 і виграє цілого слона на 12-му ході.',
                ru: '11...Кxd4! уничтожает единственного защитника c4 — чистая лишняя фигура уже на 12-м ходу.',
              },
            },
          },
        ],
        explanation: {
          en: 'First tactical win of the game: White had to burn a crucial attacking move retreating 11. Bb3! You can see what happens if they forget below — or immediately reroute your c6-knight to open the c-file.',
          uk: 'Перша тактична перемога: білі витратили дорогоцінний темп на відступ 11. Сb3! Можеш перевірити нижче, що буде без нього — або одразу переводити коня з c6.',
          ru: 'Первая маленькая победа в гонке: белым пришлось потратить темп на отступление 11. Сb3! Ниже можешь посмотреть, как наказывается 11. h4? — или сразу переводить коня с c6 на доске.',
        },
      },
      {
        kind: 'move_challenge',
        chapter: {
          en: 'Chapter 2 · The Queenside Counterattack',
          uk: 'Глава 2 · Контратака по ферзевому флангу',
          ru: 'Глава 2 · Контратака по ферзевому флангу',
        },
        title: {
          en: 'Knight to e5: Three Gains in One Move',
          uk: 'Кінь на e5: три вигоди одним ходом',
          ru: 'Конь на e5: три выгоды в одном ходе',
        },
        prompt: {
          en: 'Rerouting your c6-knight to e5 achieves THREE goals at once: (1) unblocks your c8-rook straight toward c3 and c1, (2) prepares an eternal outpost on c4 (forcing White to eventually trade off their strong b3-bishop), and (3) keeps your knight close enough to help defend the kingside. Make the jump!',
          uk: 'Переведення коня з c6 на e5 вирішує ТРИ завдання одразу: (1) відкриває лінію c для тури, (2) готує вічний форпост на c4 (змушуючи білих віддати сильного слона b3), (3) тримає коня поруч із центром. Стрибай на e5!',
          ru: 'Перевод коня с c6 на e5 даёт сразу ТРИ плюса: (1) освобождает линию c для твоей ладьи на c3/c1, (2) берёт под прицел вечный форпост c4 (чтобы выменять сильного слона b3), (3) оставляет коня в центре, рядом с королём. Делай прыжок!',
        },
        voiceByCoach: {
          borg: {
            en: 'Jump horse from c6 to e5! Three wins in one jump: tower on c8 now see all the way to c3, horse eye tasty c4 square, and horse stay strong in middle!',
            uk: 'Стрибай конем із c6 на e5! Три вигоди: башта бачить c3, кінь цілиться в c4 і тримає центр!',
            ru: 'Прыгай конём с c6 на e5! Три выгоды одним прыжком: башня на c8 теперь простреливает до c3, конь целится на форпост c4 и остаётся сильным в центре!',
          },
          lera: {
            en: 'Hop that c6-knight to e5! It clears the runway for your c8-rook, aims at the killer c4 outpost (which bullies White’s b3-bishop), AND stays active in the center.',
            uk: 'Стрибай конем із c6 на e5! Відкриєш злітну смугу турі на c8, прицілишся на c4 і залишиш коня активним у центрі.',
            ru: 'Прыгай конём с c6 на e5! Сразу освобождаешь взлётную полосу для ладьи c8, нацеливаешься на крутой форпост c4 и оставляешь коня в центре!',
          },
          flencher: {
            en: 'One move, three purposes: clear the c-file for your rook, seize the c4 outpost to force off White’s b3-bishop, and stay centralized rather than rotting on the rim. Jump to e5.',
            uk: 'Один хід — три цілі: звільнити лінію c для тури, націлитись на c4 проти слона b3 і залишитись у центрі. Стрибай на e5.',
            ru: 'Один ход, три задачи: освободить линию c для ладьи, нацелиться на форпост c4 (чтобы снять их слона b3) и остаться в центре, а не гнить на краю доски. Прыгай на e5.',
          },
        },
        moves: ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'g6', 'Be3', 'Bg7', 'f3', 'O-O', 'Qd2', 'Nc6', 'Bc4', 'Bd7', 'O-O-O', 'Rc8', 'Bb3'],
        threatArrows: [{ from: 'e5', to: 'c4', tone: 'blue' }],
        acceptedSans: ['Ne5'],
        afterSolveSans: ['h4'],
        deepDives: [
          {
            question: {
              en: 'Why jump to e5 instead of a5?',
              uk: 'Чому на e5, а не на a5?',
              ru: 'Почему на e5, а не на a5?',
            },
            answer: {
              en: 'Both aim for c4, but from a5 your knight abandons the center and kingside completely (making White’s kingside storm faster and opening ideas like Bh6 without defense). From e5 your knight dominates the center and defends f7/g4 while still threatening c4!',
              uk: 'Обидва поля ведуть на c4, але на a5 кінь покидає центр і королівський фланг. Із e5 він контролює центр, допомагає обороні й усе одно загрожує стрибком на c4!',
              ru: 'Оба поля ведут на c4, но на a5 конь уходит на край доски и бросает центр с королевским флангом. С e5 он доминирует в центре, помогает обороне и всё так же угрожает c4!',
            },
          },
        ],
        explanation: {
          en: 'White immediately launches 12. h4! Their whole Yugoslav plan is now staring you in the face: push h5, make contact with your g6 hook, rip open the h-file, and checkmate on h7/h8. Time for Chapter 3 — the Soltis brake!',
          uk: 'Білі одразу запускають 12. h4! Увесь їхній план на долоні: штовхнути h5 у зачіпку g6, вскрити лінію h і поставити мат. Час для Глави 3 — прийому Солтіса!',
          ru: 'Белые немедленно запустили 12. h4! Весь их план как на ладони: дойти до h5, зацепить пешку g6, вскрыть линию h и поставить мат. Переходим к Главе 3 — главному защитному оружию Дракона!',
        },
      },
      {
        kind: 'move_challenge',
        chapter: {
          en: 'Chapter 3 · Soltis Defense & The Sacrifice',
          uk: 'Глава 3 · Захист Солтіса і жертва на c3',
          ru: 'Глава 3 · Защита Солтиса и жертва на c3',
        },
        title: {
          en: 'The Soltis Brake: Seal the h-File Shut',
          uk: 'Прийом Солтіса: замуруй лінію h',
          ru: 'Приём Солтиса: замуруй линию h',
        },
        prompt: {
          en: 'Understand WHY 12. h4 is deadly: your g6-pawn is a "hook" — once White’s h-pawn reaches h5, the h-file opens in ONE move even if you capture! By pushing your own h-pawn two squares, you physically seal the h-file shut, forcing White to waste 3+ slow moves trying to prepare g4. Slam the brakes right now!',
          uk: 'Зрозумій, ЧОМУ 12. h4 смертельний: твій пішак g6 — зачіпка, щойно білі дійдуть до h5, лінія h вскріється за ОДИН хід! А просунувши свого пішака h на два поля, ти фізично замуруєш лінію h і виграєш 3+ темпи. Став гальмо прямо зараз!',
          ru: 'Пойми, ПОЧЕМУ 12. h4 так опасен: твоя пешка g6 — это «зацепка». Как только белая пешка дойдёт до h5, линия h вскроется в ОДИН ход, даже если ты её заберёшь! А двинув свою пешку h на два поля, ты физически замуруешь линию h — белым придётся тратить 3+ медленных хода на подготовку g4. Ставь стоп-кран!',
        },
        voiceByCoach: {
          borg: {
            en: 'DANGER! Your g6 pawn is hook — if white pawn reach h5, whole h-road break open and king die! Push your h-pawn TWO steps right now to seal door shut!',
            uk: 'НЕБЕЗПЕКА! Якщо білий пішак дійде до h5, лінія h відкриється й король загине! Штовхай свого пішака h на два кроки — замуруй двері!',
            ru: 'ОПАСНОСТЬ! Твоя пешка g6 — зацепка: если белая пешка дойдёт до h5, вся линия h вскроется под мат! Двигай свою пешку h на два шага прямо сейчас — замуруй дверь!',
          },
          lera: {
            en: 'Here’s the exact physics: g6 is a hook, so if White reaches h5 your h-file rips wide open! Pushing your own h-pawn two squares physically jams their pawn — buying you tons of free time to attack on the queenside!',
            uk: 'Дивись на фізику: g6 — зачіпка, тож якщо білі дійдуть до h5, лінія h розкриється! А свій пішак на два кроки фізично блокує їхнього пішака і купує купу часу для твоєї атаки!',
            ru: 'Смотри на физику позиции: g6 — это зацепка, так что если белые дойдут до h5, линия h вскроется мгновенно! А ход своей пешкой h на два поля физически клинит их атаку и дарит тебе кучу темпов для контригры!',
          },
          flencher: {
            en: 'Because g6 is a hook, letting White reach h5 opens the h-file in one move and kills you. Physically jam the h-file with your own h-pawn so White has to burn three slow moves preparing g4 while you wreck their queenside. Play it.',
            uk: 'Через зачіпку g6 прорив білих до h5 миттєво вскріє лінію h під мат. Фізично заблокуй лінію h своїм пішаком — і виграєш 3 темпи в гонці. Грай.',
            ru: 'Из-за зацепки g6 выход белой пешки на h5 мгновенно вскроет линию h и поставит тебе мат. Замуруй линию h своей пешкой, заставив их тратить 3 медленных хода на g4, пока ты громишь ферзевый фланг. Ходи.',
          },
        },
        moves: ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'g6', 'Be3', 'Bg7', 'f3', 'O-O', 'Qd2', 'Nc6', 'Bc4', 'Bd7', 'O-O-O', 'Rc8', 'Bb3', 'Ne5', 'h4'],
        threatArrows: [
          { from: 'h4', to: 'h5', tone: 'orange' },
          { from: 'h5', to: 'g6', tone: 'orange' },
        ],
        acceptedSans: ['h5'],
        afterSolveSans: ['Bh6'],
        solvedArrows: [{ from: 'h6', to: 'g7', tone: 'orange' }],
        deepDives: [
          {
            question: {
              en: 'Show what happens if Black ignores h4 and jumps to c4',
              uk: 'Показати, що буде, якщо проігнорувати h4 і стрибнути на c4',
              ru: 'Показать, что будет, если проигнорировать h4 и прыгнуть на c4',
            },
            answer: {
              en: 'If you get greedy with 12...Nc4?, White trades on c4 and blasts 14. h5! — after 14...Nxh5 15. g4 Nf6 16. Bh6 the h-file is ripped wide open and Black gets mated before their queenside attack ever lands.',
              uk: 'Якщо проігнорувати загрозу ходом 12...Кc4?, білі міняються і пробивають 14. h5! — лінія h вскривається під невідворотний мат раніше, ніж чорні встигнуть атакувати.',
              ru: 'Если увлечься ходом 12...Кc4?, белые меняются и пробивают 14. h5! — после 14...Кxh5 15. g4 Кf6 16. Сh6 линия h вскрыта настежь, и чёрные получают мат быстрее, чем успевают создать угрозы.',
            },
            proof: {
              label: {
                en: 'Show White’s mating breakthrough without h5',
                uk: 'Показати матовий прорив білих без h5',
                ru: 'Показать матовый прорыв белых без h5',
              },
              baseMoves: ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'g6', 'Be3', 'Bg7', 'f3', 'O-O', 'Qd2', 'Nc6', 'Bc4', 'Bd7', 'O-O-O', 'Rc8', 'Bb3', 'Ne5', 'h4'],
              demoMoves: ['Nc4', 'Bxc4', 'Rxc4', 'h5', 'Nxh5', 'g4', 'Nf6', 'Bh6'],
              arrows: [
                { from: 'h6', to: 'g7', tone: 'orange' },
                { from: 'h1', to: 'h8', tone: 'orange' },
              ],
              caption: {
                en: 'Without 12...h5!, White rips open the h-file with 14. h5! and crushes the kingside.',
                uk: 'Без 12...h5! білі пробивають 14. h5! і розносять королівський фланг.',
                ru: 'Без 12...h5! белые пробивают 14. h5! и сносят королевский фланг раньше твоей контратаки.',
              },
            },
          },
          {
            question: {
              en: 'Doesn’t pushing to h5 weaken the g5 square and Black’s king?',
              uk: 'А чи не послаблює хід на h5 поле g5 і короля чорних?',
              ru: 'А не ослабляет ли ход на h5 поле g5 и короля чёрных?',
            },
            answer: {
              en: 'Great 1800-level question! Yes, g5 becomes slightly softer — BUT your f6-knight and d7-bishop keep an eye on g5, and White’s c4-bishop already retreated to b3! In exchange, closing the h-file kills White’s fastest mating threat completely — a massive positional win for Black.',
              uk: 'Чудове питання! Поле g5 справді трохи м’якше, але його прикривають кінь f6 і слон d7, а білий слон уже відійшов на b3. Натомість закрита лінія h повністю знешкоджує головний мат білих!',
              ru: 'Отличный вопрос уровня 1800+! Поле g5 действительно становится мягче — НО его контролируют конь f6 и слон d7, а белый слон уже ушёл на b3! Взамен ты наглухо гасишь главную матовую угрозу по линии h — размен целиком в пользу чёрных.',
            },
          },
        ],
        takeaway: {
          en: 'The Soltis move 12...h5! neutralizes White’s entire Yugoslav pawn storm — even if they trade bishops on h6, they have no open h-file to mate you.',
          uk: 'Прийом Солтіса 12...h5! знешкоджує весь штурм білих — навіть після розміну слонів на h6 у них немає відкритої лінії h для мату.',
          ru: 'Приём Солтиса 12...h5! гасит весь штурм белых: даже разменяв слонов на h6, они не получают открытой линии h для мата.',
        },
        explanation: {
          en: 'With the h-file sealed shut, White still tries 13. Bh6 to remove your dark-squared bishop. Check both deep-dives below — or trade on h6 right on the board to see why White’s queen gets trapped offside!',
          uk: 'Лінія h замурована, тому білі пробують 13. Сh6. Розбери обидва питання нижче — або одразу бий на h6 на дошці!',
          ru: 'Линия h замурована, но белые всё равно предлагают размен 13. Сh6. Разбери оба вопроса ниже — или сразу бей на h6 на доске и посмотри, в какую ловушку попадает белый ферзь!',
        },
      },
      {
        kind: 'move_challenge',
        chapter: {
          en: 'Chapter 3 · Soltis Defense & The Sacrifice',
          uk: 'Глава 3 · Захист Солтіса і жертва на c3',
          ru: 'Глава 3 · Защита Солтиса и жертва на c3',
        },
        title: {
          en: 'Lure White’s Queen Offside',
          uk: 'Заманюємо білого ферзя на край дошки',
          ru: 'Заманиваем белого ферзя в ссылку на h6',
        },
        prompt: {
          en: 'Normally trading your Dragon bishop feels scary — WHY is it completely safe now? Because 12...h5! already locked the h-file shut! Taking on h6 actually HELPS you by dragging White’s queen far away to the edge of the board where it cannot defend c1. Capture on h6!',
          uk: 'Зазвичай віддавати слона Дракона страшно — ЧОМУ зараз це безпечно? Бо 12...h5! уже закрив лінію h! Взяття на h6 лише ДОПОМАГАЄ тобі: затягує білого ферзя на край дошки, далеко від короля c1. Бий на h6!',
          ru: 'Обычно отдавать слона Дракона страшно — ПОЧЕМУ сейчас это полностью безопасно? Потому что 12...h5! уже наглухо закрыл линию h! Взятие на h6 на самом деле выгодно ТЕБЕ: оно уводит белого ферзя в ссылку на край доски, откуда он не может защищать c1. Бей на h6!',
        },
        voiceByCoach: {
          borg: {
            en: 'Why safe trade Dragon bishop now? Because h5 wall already lock h-door! Taking h6 pull white queen far into corner away from white king! Smash h6!',
            uk: 'Чому безпечно міняти слона? Бо стіна h5 уже закрила лінію h! Взяття на h6 затягує білого ферзя на край дошки! Бий!',
            ru: 'Почему сейчас не страшно менять главного слона? Потому что стена h5 уже заперла линию h! А взятие на h6 утащит белого ферзя на край доски, подальше от его короля! Бей на h6!',
          },
          lera: {
            en: 'Normally losing the g7-bishop is nightmare fuel, right? Not anymore — 12...h5! sealed the h-file, so trading on h6 just strands White’s queen miles away from their king! Take it!',
            uk: 'Зазвичай втрата слона g7 лякає, але 12...h5! уже закрив лінію h — тепер розмін на h6 просто відправляє білого ферзя у відпустку на край дошки! Бий!',
            ru: 'Обычно отдавать слона g7 страшно, но 12...h5! уже закрыл линию h — теперь взятие на h6 просто отправляет белого ферзя в отпуск на край доски, пока мы громим c1! Бей!',
          },
          flencher: {
            en: 'Don’t flinch at trading your g7-bishop: with h5 locking the h-file, White has no checkmate on the kingside, and recapturing on h6 strands their queen completely offside. Capture on h6.',
            uk: 'Не бійся розміну: при закритій лінії h у білих немає мату, а взяття на h6 відправляє їхнього ферзя на край дошки. Бий на h6.',
            ru: 'Не дёргайся из-за размена слона: при запертой линии h у белых нет мата, а после ответного взятия на h6 их ферзь окажется полностью отрезан от ферзевого фланга. Бей на h6.',
          },
        },
        moves: ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'g6', 'Be3', 'Bg7', 'f3', 'O-O', 'Qd2', 'Nc6', 'Bc4', 'Bd7', 'O-O-O', 'Rc8', 'Bb3', 'Ne5', 'h4', 'h5', 'Bh6'],
        threatArrows: [{ from: 'h6', to: 'g7', tone: 'orange' }],
        acceptedSans: ['Bxh6'],
        afterSolveSans: ['Qxh6'],
        explanation: {
          en: 'Look at White’s queen on h6 — completely cut off from the queenside! Meanwhile White’s c3-knight is the ONLY column holding their king and center together. You’re ready for the most famous exchange sacrifice in chess!',
          uk: 'Подивись на білого ферзя на h6 — він повністю відрізаний від ферзевого флангу! А кінь c3 — єдина опора їхнього короля й центру. Готовий до найвідомішої жертви якості в шахах?',
          ru: 'Посмотри на белого ферзя на h6 — он полностью отрезан от защиты своего короля! А конь c3 остался единственной опорой их лагеря. Момент для самой знаменитой жертвы качества в шахматах!',
        },
      },
      {
        kind: 'move_challenge',
        chapter: {
          en: 'Chapter 3 · Soltis Defense & The Sacrifice',
          uk: 'Глава 3 · Захист Солтіса і жертва на c3',
          ru: 'Глава 3 · Защита Солтиса и жертва на c3',
        },
        title: {
          en: 'The Exchange Sacrifice: Four Concrete Compensations',
          uk: 'Жертва якості: 4 конкретні компенсації',
          ru: 'Жертва качества: 4 конкретные компенсации',
        },
        prompt: {
          en: 'Why give up a 5-point Rook for a 3-point Knight here? FOUR concrete reasons: (1) it shatters White’s king shelter into helpless c3 and a2 targets, (2) it removes the key defender of e4, (3) it buries White’s b3-bishop behind their own c3-pawn, and (4) White’s queen is stranded offside on h6! Smash c3 right now!',
          uk: 'Навіщо віддавати туру за коня? ЧОТИРИ конкретні причини: (1) розбиває прикриття короля на слабкі пішаки c3 і a2, (2) прибирає захисника e4, (3) ховає білого слона b3 за власним пішаком c3, (4) білий ферзь застряг на h6! Бий на c3!',
          ru: 'Зачем отдавать ладью (5 очков) за коня (3 очка)? ЧЕТЫРЕ конкретные причины: (1) разбивает прикрытие короля на слабые пешки c3 и a2, (2) снимает защитника пешки e4, (3) наглухо закапывает белого слона b3 за собственной пешкой c3, (4) белый ферзь застрял в ссылке на h6! Сноси c3!',
        },
        voiceByCoach: {
          borg: {
            en: 'Trade 5-point tower for 3-point horse?! YES!! Break king shield into weak c3/a2, trap white b3 bishop behind pawn, and white queen stuck far on h6! SMASH c3!!',
            uk: 'Віддати туру за коня?! ТАК!! Рознеси щит короля на c3 і a2, замуруй слона b3 за пішаком, поки білий ферзь спить на h6! БИЙ c3!!',
            ru: 'Отдать ладью за коня?! ДА!! Разбиваешь щит короля на дыры c3 и a2, замуровываешь белого слона b3 за его же пешкой, а белый ферзь застрял на h6! СНОСИ c3!!',
          },
          lera: {
            en: 'Don’t count material — count reality: smashing c3 ruins White’s pawn shelter, leaves e4 hanging, turns their b3-bishop into a tall pawn, AND their queen is stranded on h6! Drop the rook bomb on c3!',
            uk: 'Не рахуй очки — дивись на позицію: удар по c3 розбиває прикриття короля, послаблює e4, замикає слона b3, а ферзь білих застряг на h6! Бий турою на c3!',
            ru: 'Не считай очки — смотри на позицию: удар на c3 разносит прикрытие короля, оставляет без защиты e4, превращает слона b3 в большую пешку, а ферзь белых в ссылке на h6! Бей ладьёй на c3!',
          },
          flencher: {
            en: 'Forget "Rook > Knight" textbook nonsense. Four facts make this winning: shattered c3/a2 shelter, exposed e4, White’s b3-bishop buried alive behind c3, and their queen offside on h6. Shatter c3 RIGHT NOW!',
            uk: 'Забудь шкільне «тура > кінь». Чотири факти вирішують усе: розбиті c3/a2, слабка e4, замурований слон b3 і ферзь на h6. Знось c3 ПРЯМО ЗАРАЗ!',
            ru: 'Забудь детское правило «ладья больше коня». Четыре факта делают удар убийственным: дыры c3 и a2 у короля, ослабленная e4, заживо похороненный слон b3 и ферзь в ссылке на h6. Сноси c3 ПРЯМО СЕЙЧАС!',
          },
        },
        moves: ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'g6', 'Be3', 'Bg7', 'f3', 'O-O', 'Qd2', 'Nc6', 'Bc4', 'Bd7', 'O-O-O', 'Rc8', 'Bb3', 'Ne5', 'h4', 'h5', 'Bh6', 'Bxh6', 'Qxh6'],
        threatArrows: [{ from: 'c8', to: 'c3', tone: 'blue' }],
        acceptedSans: ['Rxc3'],
        afterSolveSans: ['bxc3'],
        solvedRating: 'brilliant',
        deepDives: [
          {
            question: {
              en: 'When does the c3 sacrifice work — and when should you NOT play it?',
              uk: 'Коли жертва на c3 працює, а коли її грати НЕ можна?',
              ru: 'Когда жертва качества на c3 работает, а когда её играть НЕЛЬЗЯ?',
            },
            answer: {
              en: 'Play it when (1) White’s h-file is closed or slow (thanks to h5!), (2) White’s queen is offside on h6, and (3) your queen + second rook + e5-knight immediately swarm c3/a2/e4. Do NOT sack blindly if White’s h-file is ALREADY wide open and they’re threatening mate in 2!',
              uk: 'Грай її, коли: (1) лінія h закрита завдяки h5!, (2) білий ферзь на h6, (3) твій ферзь, друга тура й кінь e5 одразу тиснуть на c3/a2/e4. НЕ жертвуй наосліп, якщо лінія h уже відкрита й тобі загрожує мат за 2 ходи!',
              ru: 'Играй её, когда: (1) линия h закрыта благодаря h5!, (2) белый ферзь ушёл на h6, (3) твой ферзь, вторая ладья и конь e5 сразу наваливаются на c3/a2/e4. НЕ жертвуй вслепую, если линия h уже вскрыта и тебе грозит мат в 2 хода!',
            },
          },
        ],
        explanation: {
          en: '14...Rxc3!! forced 15. bxc3 — look at White’s ruined queenside and dead b3-bishop! Read the practical checklist below, then swing your queen out on the board to finish the idea!',
          uk: '14...Тxc3!! змусив 15. bxc3 — подивись на розбитий ферзевий фланг і мертвого слона b3! Глянь чек-лист нижче й виводь ферзя на подвійний удар!',
          ru: '14...Лxc3!! вынудил 15. bxc3 — посмотри на разрушенный ферзевый фланг и «мёртвого» слона b3! Открой чек-лист ниже, когда эта жертва работает, и выводи ферзя на добивание на доске!',
        },
      },
      {
        kind: 'move_challenge',
        chapter: {
          en: 'Chapter 3 · Soltis Defense & The Sacrifice',
          uk: 'Глава 3 · Захист Солтіса і жертва на c3',
          ru: 'Глава 3 · Защита Солтиса и жертва на c3',
        },
        title: {
          en: 'Queen Invasion & Middlegame Plan',
          uk: 'Вторгнення ферзя і план на мітельшпіль',
          ru: 'Вторжение ферзя и план на миттельшпиль',
        },
        prompt: {
          en: 'Never sacrifice and then play passively! Immediately swing your queen out to attack BOTH shattered pawns (c3 and a2) while clearing the back rank for your f8-rook to jump to c8.',
          uk: 'Ніколи не жертвуй і не грай пасивно! Одразу викидай ферзя з подвійним ударом на обидва розбиті пішаки (c3 і a2), звільняючи останню лінію для другої тури.',
          ru: 'Никогда не играй пассивно после жертвы! Сразу выбрасывай ферзя с двойным ударом по обеим слабым пешкам (c3 и a2), открывая дорогу второй ладье на линию c.',
        },
        voiceByCoach: {
          borg: {
            en: 'Never sleep after big sacrifice! Swing queen out to a5 right now — attack c3 AND a2 together!',
            uk: 'Не спи після жертви! Викидай ферзя на a5 — атакуй c3 і a2 одночасно!',
            ru: 'После жертвы нельзя тормозить! Выбрасывай ферзя на a5 — бей сразу по c3 и a2!',
          },
          lera: {
            en: 'After a sacrifice, keep the foot on the gas! Swing your queen to a5 to double-attack c3 and a2 while opening c8 for your other rook!',
            uk: 'Після жертви тисни на газ! Виводь ферзя на a5 із подвійним ударом по c3 і a2!',
            ru: 'После жертвы жми газ в пол! Выводи ферзя на a5 с двойным ударом по c3 и a2, открывая c8 для второй ладьи!',
          },
          flencher: {
            en: 'A sacrifice without follow-up is just a blunder. Swing your queen to a5 attacking both c3 and a2 and clearing c8 for your second rook.',
            uk: 'Жертва без продовження — просто зевок. Ферзя на a5 із подвійним ударом по c3 і a2.',
            ru: 'Жертва без добивания — обычный зевок. Выбрасывай ферзя на a5 под двойной удар по c3 и a2 и освобождай c8 для второй ладьи.',
          },
        },
        moves: ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'g6', 'Be3', 'Bg7', 'f3', 'O-O', 'Qd2', 'Nc6', 'Bc4', 'Bd7', 'O-O-O', 'Rc8', 'Bb3', 'Ne5', 'h4', 'h5', 'Bh6', 'Bxh6', 'Qxh6', 'Rxc3', 'bxc3'],
        threatArrows: [
          { from: 'c3', to: 'c1', tone: 'blue' },
          { from: 'a2', to: 'c1', tone: 'blue' },
        ],
        acceptedSans: ['Qa5'],
        solvedArrows: [
          { from: 'a5', to: 'c3', tone: 'green' },
          { from: 'a5', to: 'a2', tone: 'orange' },
          { from: 'f8', to: 'c8', tone: 'blue' },
        ],
        recapRules: [
          {
            en: 'Endgame leverage: 3...cxd4 gives Black an extra central pawn — if White skips 7. f3 hit 7...Ng4!, if White skips 9. Bc4 hit 9...d5!.',
            uk: 'Логіка структури: 3...cxd4 дає зайвий центр — без 7. f3 бий 7...Кg4!, без 9. Сc4 підривай 9...d5!.',
            ru: 'Логика дебюта: 3...cxd4 даёт лишний центр — без 7. f3 прыгай 7...Кg4!, без 9. Сc4 взрывай центр 9...d5!.',
          },
          {
            en: 'Race mechanics: 10...Rc8 wins a tempo against 11. Bb3, 11...Ne5 clears the rook, and 12...h5! (Soltis) seals White’s h-file shut.',
            uk: 'Механіка гонки: 10...Тc8 виграє темп на 11. Сb3, 11...Кe5 відкриває туру, а 12...h5! (Солтіс) замуровує лінію h.',
            ru: 'Механика гонки: 10...Лc8 выигрывает темп на 11. Сb3, 11...Кe5 открывает ладью, а 12...h5! (Солтис) замуровывает линию h.',
          },
          {
            en: 'The payoff: once White’s queen drifts to h6 with the h-file closed, smash 14...Rxc3!! and swarm c3/a2/e4 with 15...Qa5! + ...Rc8 + ...Nc4.',
            uk: 'Кульмінація: коли ферзь пішов на h6 при закритій лінії h — знось 14...Тxc3!! і добивай 15...Фa5! + ...Тc8 + ...Кc4.',
            ru: 'Кульминация: когда белый ферзь увяз на h6 при закрытой линии h — бей 14...Лxc3!! и добивай через 15...Фa5!, ладью на c8 и коня на c4.',
          },
        ],
        explanation: {
          en: 'From here your plan plays itself: bring the second rook to c8, plant your knight on c4, chew up c3/a2/e4, and if White ever trades queens you stroll into a winning endgame! Now that you truly understand WHY every move exists, let’s drill the main lines.',
          uk: 'Далі план очевидний: друга тура йде на c8, кінь на c4, падають c3 і a2, а будь-який розмін ферзів веде у виграшний ендшпіль! Тепер, коли ти розумієш НАВІЩО кожен хід, переходь до основних ліній.',
          ru: 'Дальше план очевиден: вторая ладья встаёт на c8, конь прыгает на c4, слабые c3 и a2 падают, а при любом размене ферзей ты просто выигрываешь эндшпиль! Теперь, когда ты понимаешь ЗАЧЕМ нужен каждый ход, можно смело закреплять основные линии.',
        },
        solvedVoiceByCoach: {
          borg: {
            en: '15...Qa5! Next put second tower c8, horse c4, eat weak pawns! Now you understand WHOLE Dragon brain, not just move order! Go crush Main Lines!',
            uk: '15...Фa5! Далі друга башта на c8, кінь на c4 — і ти з’їдаєш усе! Тепер ти розумієш суть Дракона — вперед у основні лінії!',
            ru: '15...Фa5! Дальше вторая башня идёт на c8, конь на c4 — слабые пешки падают сами! Теперь ты понимаешь логику всего Дракона, а не просто двигаешь фигуры. Погнали в основные линии!',
          },
          lera: {
            en: '15...Qa5! Next moves are automatic: second rook to c8, knight to c4, and White’s queenside crumbles. Check the 3 golden rules below and let’s hit Main Lines!',
            uk: '15...Фa5! Далі все само складається: друга тура на c8, кінь на c4, ферзевий фланг білих сиплеться. Глянь 3 правила нижче — і до основних ліній!',
            ru: '15...Фa5! Дальше всё складывается само: вторая ладья на c8, конь на c4, и ферзевый фланг белых рассыпается. Пробегись глазами по 3 правилам ниже — и погнали в основные линии!',
          },
          flencher: {
            en: '15...Qa5! Second rook to c8, knight to c4, queenside collapses — and any queen trade hands you a won endgame. NOW you understand the Dragon. Lock in the 3 rules below and start Main Lines.',
            uk: '15...Фa5! Друга тура на c8, кінь на c4, а будь-який розмін ферзів виграє ендшпіль. ТЕПЕР ти розумієш Дракон. Переходь до основних ліній.',
            ru: '15...Фa5! Вторая ладья на c8, конь на c4, а любой размен ферзей дарит тебе выигранный эндшпиль. ВОТ ТЕПЕРЬ ты реально понимаешь Вариант дракона. Фиксируй 3 правила ниже — и в основные линии.',
          },
        },
        ctaLabel: {
          en: 'Start Main Lines',
          uk: 'До основних ліній',
          ru: 'К основным линиям',
        },
      },
    ],
  },
  'sicilian-defense::dragon-variation::white': {
    familyId: 'sicilian-defense',
    variationId: 'dragon-variation',
    side: 'white',
    handcrafted: true,
    tagline: {
      en: 'Step-by-step Yugoslav Attack masterclass — play every White move against the Dragon',
      uk: 'Покроковий розбір Югославської атаки — зіграй кожен хід білих проти Дракона',
      ru: 'Пошаговый разбор Югославской атаки — сыграй каждый ход белых против Дракона',
    },
    steps: [
      {
        kind: 'move_challenge',
        chapter: {
          en: 'Chapter 1 · Building the Battery',
          uk: 'Глава 1 · Югославська батарея',
          ru: 'Глава 1 · Югославская батарея',
        },
        title: {
          en: 'Start the Yugoslav Battery',
          uk: 'Почни Югославську батарею',
          ru: 'Начни Югославскую батарею',
        },
        prompt: {
          en: 'Black just played 5...g6 — creating a clear hook on the kingside for your future pawn storm! Develop your dark-squared bishop to its central outpost aiming at Black’s future Dragon bishop.',
          uk: 'Чорні щойно зіграли 5...g6 — створили зачіпку на королівському фланзі! Виведи чорнопольного слона в центр із прицілом на майбутнього слона чорних.',
          ru: 'Чёрные только что сыграли 5...g6 — эта пешка сразу становится зацепкой для твоего будущего тарана! Выводи чернопольного слона на центральное поле.',
        },
        moves: ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'g6'],
        animateFromPly: 0,
        threatArrows: [{ from: 'g6', to: 'h5', tone: 'blue' }],
        acceptedSans: ['Be3'],
        afterSolveSans: ['Bg7'],
        autoAdvance: true,
        explanation: {
          en: 'Black completes the fianchetto with 6...Bg7 — now watch out for a sneaky tactical threat!',
          uk: 'Чорні виводять слона 6...Сg7 — тепер увага на тактичну загрозу!',
          ru: 'Чёрные выводят слона 6...Сg7 — теперь внимание на скрытую угрозу!',
        },
      },
      {
        kind: 'move_challenge',
        chapter: {
          en: 'Chapter 1 · Building the Battery',
          uk: 'Глава 1 · Югославська батарея',
          ru: 'Глава 1 · Югославская батарея',
        },
        title: {
          en: 'Stop the Knight Jump to g4!',
          uk: 'Перекрий стрибок коня на g4!',
          ru: 'Отрежь прыжок коня на g4!',
        },
        prompt: {
          en: 'Before playing your queen out, Black threatens to jump their f6-knight to g4 (orange arrow) and eliminate your precious e3-bishop! Reinforce e4 and lock out g4 right now.',
          uk: 'Перш ніж виводити ферзя, чорні загрожують стрибком коня на g4 (помаранчева стрілка) зі знищенням слона e3! Зміцни e4 і забери поле g4 прямо зараз.',
          ru: 'Прежде чем выводить ферзя, чёрные грозят прыгнуть конём на g4 (оранжевая стрелка) и выбить твоего главного слона e3! Укрепи e4 и отрежь поле g4 прямо сейчас.',
        },
        moves: ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'g6', 'Be3', 'Bg7'],
        threatArrows: [{ from: 'f6', to: 'g4', tone: 'orange' }],
        acceptedSans: ['f3'],
        afterSolveSans: ['O-O'],
        proof: {
          label: {
            en: 'Show what happens if White skips f3',
            uk: 'Показати, що буде без ходу f3',
            ru: 'Показать, что будет без хода f3',
          },
          baseMoves: ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'g6', 'Be3', 'Bg7'],
          demoMoves: ['Qd2', 'Ng4', 'O-O-O', 'Nxe3', 'Qxe3'],
          arrows: [
            { from: 'g4', to: 'e3', tone: 'orange' },
            { from: 'g7', to: 'd4', tone: 'orange' },
          ],
          caption: {
            en: 'Rushing 7. Qd2? allows 7...Ng4! wiping out your dark-squared bishop and killing your kingside attack.',
            uk: 'Поспішне 7. Фd2? пускає 7...Кg4! зі знищенням твого головного чорнопольного слона.',
            ru: 'Поспешное 7. Фd2? сразу пускает 7...Кg4! — чёрные выбивают твоего главного слона и гасят всю атаку.',
          },
        },
        takeaway: {
          en: 'Always play 7. f3 BEFORE developing the queen — it shuts down 7...Ng4! and anchors your center.',
          uk: 'Завжди грай 7. f3 ДО виходу ферзя — це наглухо перекриває 7...Кg4! і тримає центр.',
          ru: 'Всегда играй 7. f3 ДО выхода ферзя — это наглухо закрывает 7...Кg4! и бетонирует центр.',
        },
        explanation: {
          en: 'Exact! Black castles kingside — check the proof below if you want, or build the queen+bishop battery right on the board!',
          uk: 'Точно! Чорні рокіруються — глянь доказ нижче або одразу виводь ферзя на батарею на дошці!',
          ru: 'Точно! Чёрные ушли в рокировку — можешь проверить доказательство ниже или сразу выводить ферзя на батарею на доске!',
        },
      },
      {
        kind: 'move_challenge',
        chapter: {
          en: 'Chapter 1 · Building the Battery',
          uk: 'Глава 1 · Югославська батарея',
          ru: 'Глава 1 · Югославская батарея',
        },
        title: {
          en: 'Complete the Queen + Bishop Battery',
          uk: 'Збери батарею ферзь + слон',
          ru: 'Собери батарею ферзь + слон',
        },
        prompt: {
          en: 'Now that g4 is locked down, connect your queen behind the e3-bishop to prepare long castling and a future bishop trade on h6.',
          uk: 'Тепер, коли g4 під контролем, став ферзя за слоном e3 — готуй довгу рокіровку й майбутній удар по h6.',
          ru: 'Теперь, когда поле g4 закрыто, ставь ферзя за слоном e3 — готовь длинную рокировку и будущий размен на h6.',
        },
        moves: ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'g6', 'Be3', 'Bg7', 'f3', 'O-O'],
        acceptedSans: ['Qd2'],
        afterSolveSans: ['Nc6'],
        autoAdvance: true,
        explanation: {
          en: 'Black brings out 8...Nc6 to fight for the center.',
          uk: 'Чорні виводять 8...Кc6 у боротьбу за центр.',
          ru: 'Чёрные выводят 8...Кc6 в борьбу за центр.',
        },
      },
      {
        kind: 'move_challenge',
        chapter: {
          en: 'Chapter 2 · Opposite Castling & Precision',
          uk: 'Глава 2 · Довга рокіровка і точність',
          ru: 'Глава 2 · Длинная рокировка и точность',
        },
        title: {
          en: 'Seize the Key Diagonal',
          uk: 'Захопи головну діагональ',
          ru: 'Захвати главную диагональ',
        },
        prompt: {
          en: 'Develop your light-squared bishop to its most active diagonal aiming toward Black’s king and clamping down on d5.',
          uk: 'Виведи білопольного слона на найактивнішу діагональ проти короля чорних і поля d5.',
          ru: 'Выводи белопольного слона на самую активную диагональ — под прицел на f7 и контроль поля d5.',
        },
        moves: ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'g6', 'Be3', 'Bg7', 'f3', 'O-O', 'Qd2', 'Nc6'],
        acceptedSans: ['Bc4'],
        afterSolveSans: ['Bd7'],
        autoAdvance: true,
        explanation: {
          en: 'Black connects their rooks with 9...Bd7 — time to castle!',
          uk: 'Чорні з’єднують тури ходом 9...Сd7 — час рокіруватися!',
          ru: 'Чёрные соединяют ладьи ходом 9...Сd7 — пора рокироваться!',
        },
      },
      {
        kind: 'move_challenge',
        chapter: {
          en: 'Chapter 2 · Opposite Castling & Precision',
          uk: 'Глава 2 · Довга рокіровка і точність',
          ru: 'Глава 2 · Длинная рокировка и точность',
        },
        title: {
          en: 'Castle Queenside to Connect the Rook',
          uk: 'Довга рокіровка для атаки',
          ru: 'Длинная рокировка для атаки',
        },
        prompt: {
          en: 'Get your king out of the center and bring your d1-rook into the game — setting up opposite-side castling so you can throw your kingside pawns forward!',
          uk: 'Прибери короля з центру й підключи туру на лінію d — після довгої рокіровки зможеш сміливо гнати пішаків на короля чорних!',
          ru: 'Убери короля из центра и подключи ладью на линию d — после длинной рокировки можно смело гнать пешки на чёрного короля!',
        },
        moves: ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'g6', 'Be3', 'Bg7', 'f3', 'O-O', 'Qd2', 'Nc6', 'Bc4', 'Bd7'],
        acceptedSans: ['O-O-O'],
        afterSolveSans: ['Rc8'],
        autoAdvance: true,
        explanation: {
          en: 'Watch out! Black just put 10...Rc8 X-raying your c4-bishop!',
          uk: 'Увага! Чорні щойно поставили 10...Тc8 із рентгеном на слона c4!',
          ru: 'Внимание! Чёрные только что поставили 10...Лc8 с рентгеном на твоего слона c4!',
        },
      },
      {
        kind: 'move_challenge',
        chapter: {
          en: 'Chapter 2 · Opposite Castling & Precision',
          uk: 'Глава 2 · Довга рокіровка і точність',
          ru: 'Глава 2 · Длинная рокировка и точность',
        },
        title: {
          en: 'Dodge the c-File X-Ray!',
          uk: 'Уведи слона з-під рентгена!',
          ru: 'Уведи слона из-под рентгена!',
        },
        prompt: {
          en: 'CRITICAL CHECK! Black’s c8-rook X-rays your c4-bishop (orange arrow) — threatening to remove your d4-knight and win the bishop for free! Tuck your bishop safely back on the diagonal.',
          uk: 'КРИТИЧНИЙ МОМЕНТ! Тура чорних із c8 дає рентген на слона c4 (помаранчева стрілка) — загрожує зняття захисника d4 і втрата фігури! Сховай слона на безпечне поле по діагоналі.',
          ru: 'КРИТИЧЕСКИЙ МОМЕНТ! Ладья чёрных с c8 держит под рентгеном слона c4 (оранжевая стрелка) — грозит снятие коня d4 и потеря фигуры! Уведи слона на безопасное поле по диагонали.',
        },
        moves: ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'g6', 'Be3', 'Bg7', 'f3', 'O-O', 'Qd2', 'Nc6', 'Bc4', 'Bd7', 'O-O-O', 'Rc8'],
        threatArrows: [{ from: 'c8', to: 'c4', tone: 'orange' }],
        acceptedSans: ['Bb3'],
        afterSolveSans: ['Ne5'],
        proof: {
          label: {
            en: 'Show how White loses a piece without retreating',
            uk: 'Показати, як білі втрачають фігуру без відступу',
            ru: 'Показать, как белые теряют фигуру без отступления',
          },
          baseMoves: ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'g6', 'Be3', 'Bg7', 'f3', 'O-O', 'Qd2', 'Nc6', 'Bc4', 'Bd7', 'O-O-O', 'Rc8'],
          demoMoves: ['h4', 'Nxd4', 'Bxd4', 'Rxc4'],
          arrows: [{ from: 'c4', to: 'd4', tone: 'orange' }],
          caption: {
            en: 'If White rushes 11. h4?, Black plays 11...Nxd4! removing the only defender of c4 and scooping up the bishop with 12...Rxc4!.',
            uk: 'Якщо поспішити 11. h4?, чорні грають 11...Кxd4! і забирають слона ходом 12...Тxc4!.',
            ru: 'Если поторопиться с 11. h4?, чёрные снимают единственного защитника ходом 11...Кxd4! и забирают слона ходом 12...Лxc4!.',
          },
        },
        takeaway: {
          en: 'On 10...Rc8 always retreat 11. Bb3 first — it keeps the diagonal AND shields your king on b3.',
          uk: 'На 10...Тc8 завжди спочатку відходь 11. Сb3 — слон зберігає діагональ і прикриває короля.',
          ru: 'На 10...Лc8 всегда сначала уводи слона 11. Сb3 — сохраняешь диагональ и не зеваешь фигуру.',
        },
        explanation: {
          en: 'Clean prophylaxis! Black jumps 11...Ne5 aiming for c4. Check the proof below — or launch your h-pawn storm right on the board!',
          uk: 'Чиста профілактика! Чорні стрибнули 11...Кe5. Глянь доказ нижче — або одразу запускай штурм пішаком h на дошці!',
          ru: 'Чёткая профилактика! Чёрные прыгнули 11...Кe5. Можешь посмотреть доказательство ниже — или сразу запускать штурм пешкой h на доске!',
        },
      },
      {
        kind: 'move_challenge',
        chapter: {
          en: 'Chapter 3 · The Kingside Breakthrough',
          uk: 'Глава 3 · Прорив на королівському фланзі',
          ru: 'Глава 3 · Прорыв на королевском фланге',
        },
        title: {
          en: 'Launch the Kingside Pawn Storm',
          uk: 'Запусти штурм пішаком h',
          ru: 'Запусти таран пешкой h',
        },
        prompt: {
          en: 'Every single White piece is safe and ready. Now start tearing open the h-file directly at Black’s g6-hook!',
          uk: 'Усі фігури білих у безпеці й готові до штурму. Запускай головний таран по лінії h прямо в зачіпку g6!',
          ru: 'Все фигуры белых в безопасности и готовы к атаке. Запускай главный таран по линии h прямо в зацепку g6!',
        },
        moves: ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'g6', 'Be3', 'Bg7', 'f3', 'O-O', 'Qd2', 'Nc6', 'Bc4', 'Bd7', 'O-O-O', 'Rc8', 'Bb3', 'Ne5'],
        threatArrows: [{ from: 'h2', to: 'g6', tone: 'blue' }],
        acceptedSans: ['h4'],
        afterSolveSans: ['Nc4'],
        autoAdvance: true,
        explanation: {
          en: 'Black ignores your pawn storm and jumps 12...Nc4 — let’s trade and punish them!',
          uk: 'Чорні проігнорували штурм і стрибнули 12...Кc4 — міняємось і караємо!',
          ru: 'Чёрные проигнорировали штурм и прыгнули 12...Кc4 — меняемся и вскрываем их короля!',
        },
      },
      {
        kind: 'move_challenge',
        chapter: {
          en: 'Chapter 3 · The Kingside Breakthrough',
          uk: 'Глава 3 · Прорив на королівському фланзі',
          ru: 'Глава 3 · Прорыв на королевском фланге',
        },
        title: {
          en: 'Eliminate the Intrusive Knight',
          uk: 'Зніми коня на c4',
          ru: 'Сними коня на c4',
        },
        prompt: {
          en: 'Black’s c4-knight hits both your queen and e3-bishop — trade it off cleanly so your attack keeps full speed.',
          uk: 'Кінь чорних на c4 зачепив ферзя й слона e3 — спокійно забери його, зберігаючи темп атаки.',
          ru: 'Конь чёрных на c4 напал на ферзя и слона e3 — спокойно разменяй его, не теряя темпа атаки.',
        },
        moves: ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'g6', 'Be3', 'Bg7', 'f3', 'O-O', 'Qd2', 'Nc6', 'Bc4', 'Bd7', 'O-O-O', 'Rc8', 'Bb3', 'Ne5', 'h4', 'Nc4'],
        acceptedSans: ['Bxc4'],
        afterSolveSans: ['Rxc4'],
        autoAdvance: true,
        explanation: {
          en: 'Black recaptures 13...Rxc4 — leaving their kingside completely defenseless!',
          uk: 'Чорні побили 13...Тxc4 — і залишили короля без гальма!',
          ru: 'Чёрные побили 13...Лxc4 — оставив короля без защиты на линии h!',
        },
      },
      {
        kind: 'move_challenge',
        chapter: {
          en: 'Chapter 3 · The Kingside Breakthrough',
          uk: 'Глава 3 · Прорив на королівському фланзі',
          ru: 'Глава 3 · Прорыв на королевском фланге',
        },
        title: {
          en: 'Rip Open the h-File!',
          uk: 'Вскрий лінію h!',
          ru: 'Вскрой линию h!',
        },
        prompt: {
          en: 'Black forgot to stop your h-pawn! Smash straight into the g6-hook right now and watch Black’s fortress collapse!',
          uk: 'Чорні не зупинили твого пішака h! Бий прямо в зачіпку g6 і дивись, як сиплеться фортеця чорних!',
          ru: 'Чёрные забыли остановить твою пешку h! Бей прямо в зацепку g6 и смотри, как рушится крепость чёрных!',
        },
        moves: ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'g6', 'Be3', 'Bg7', 'f3', 'O-O', 'Qd2', 'Nc6', 'Bc4', 'Bd7', 'O-O-O', 'Rc8', 'Bb3', 'Ne5', 'h4', 'Nc4', 'Bxc4', 'Rxc4'],
        threatArrows: [{ from: 'h4', to: 'g6', tone: 'blue' }],
        acceptedSans: ['h5'],
        afterSolveSans: ['Nxh5', 'g4', 'Nf6', 'Bh6'],
        solvedRating: 'brilliant',
        solvedArrows: [
          { from: 'h6', to: 'g7', tone: 'green' },
          { from: 'h1', to: 'h8', tone: 'orange' },
        ],
        recapRules: [
          {
            en: 'Exact Yugoslav order: 6. Be3, 7. f3 (blocks 7...Ng4!), 8. Qd2, 9. Bc4, 10. O-O-O.',
            uk: 'Точний порядок Югославської атаки: 6. Сe3, 7. f3 (блокує 7...Кg4!), 8. Фd2, 9. Сc4, 10. 0-0-0.',
            ru: 'Точный порядок Югославской атаки: 6. Сe3, 7. f3 (отрезает 7...Кg4!), 8. Фd2, 9. Сc4, 10. 0-0-0.',
          },
          {
            en: 'On 10...Rc8 always tuck 11. Bb3 first so you never drop c4 to 11...Nxd4!.',
            uk: 'На 10...Тc8 завжди спочатку відходь 11. Сb3, щоб не зівнути c4 після 11...Кxd4!.',
            ru: 'На 10...Лc8 всегда сначала уводи слона 11. Сb3, чтобы не зевнуть фигуру на 11...Кxd4!.',
          },
          {
            en: 'If Black skips 12...h5!, tear open the h-file with 14. h5! and wipe out their Dragon bishop with 16. Bh6!.',
            uk: 'Якщо чорні не зіграли 12...h5! — вскривай лінію ударом 14. h5! і знось слона ходом 16. Сh6!.',
            ru: 'Если чёрные пропустили 12...h5! — вскрывай линию ударом 14. h5! и сноси слона ходом 16. Сh6!.',
          },
        ],
        explanation: {
          en: '14. h5! rips the black king wide open, and 16. Bh6! wipes out their only dark-squared defender — mate down the h-file is almost unstoppable. Ready to drill the main lines!',
          uk: '14. h5! розкриває чорного короля, а 16. Сh6! зносить єдиного захисника — атака білих нищівна. Час закріпити лінії!',
          ru: '14. h5! вскрывает чёрного короля, а 16. Сh6! сносит главного защитника g7 — атака белых сокрушительна. Поехали отрабатывать линии!',
        },
        ctaLabel: { en: 'Start Main Lines', uk: 'До основних ліній', ru: 'К основным линиям' },
      },
    ],
  },
};

function buildAnimSegment(
  moves: string[],
  fromPly: number,
): {
  startFen: string;
  startLastMove: { from: string; to: string } | null;
  steps: LessonAnimStep[];
} {
  const chess = new Chess();
  const safeFrom = Math.max(0, Math.min(fromPly, moves.length));
  let startLastMove: { from: string; to: string } | null = null;
  for (let i = 0; i < safeFrom; i++) {
    const m = chess.move(moves[i]);
    if (!m) throw new Error(`Invalid animation prefix move "${moves[i]}"`);
    startLastMove = { from: m.from, to: m.to };
  }
  const startFen = chess.fen();
  const steps: LessonAnimStep[] = [];
  for (let i = safeFrom; i < moves.length; i++) {
    const m = chess.move(moves[i]);
    if (!m) throw new Error(`Invalid animation move "${moves[i]}"`);
    steps.push({
      ply: i + 1,
      san: m.san,
      from: m.from,
      to: m.to,
      fen: chess.fen(),
    });
  }
  return { startFen, startLastMove, steps };
}

function resolveProofDemo(proof: LessonProofSpec | undefined, lang: Lang): ResolvedProofDemo | undefined {
  if (!proof) return undefined;
  const full = [...proof.baseMoves, ...proof.demoMoves];
  const seg = buildAnimSegment(full, proof.baseMoves.length);
  return {
    label: proof.label[lang],
    startFen: seg.startFen,
    startLastMove: seg.startLastMove,
    moves: seg.steps,
    arrows: proof.arrows.map((a) => ({ from: a.from, to: a.to, color: toneToColor(a.tone) })),
    caption: proof.caption[lang],
  };
}

function resolveVoiceMap(
  map: Partial<Record<CoachId, TriText>> | undefined,
  lang: Lang,
): Partial<Record<CoachId, string>> | undefined {
  if (!map) return undefined;
  const out: Partial<Record<CoachId, string>> = {};
  for (const [k, v] of Object.entries(map) as Array<[CoachId, TriText | undefined]>) {
    if (v) out[k] = v[lang];
  }
  return out;
}

function resolveBriefingSpec(spec: OpeningBriefingSpec, lang: Lang): ResolvedOpeningBriefing {
  const resolvedSteps: ResolvedBriefingStep[] = spec.steps.map((step) => {
    const pos = replayMovesToPosition(step.moves);
    const timelineMoves = step.moves.length > 0 ? buildAnimSegment(step.moves, 0).steps : [];
    switch (step.kind) {
      case 'intro':
      case 'idea':
      case 'plan':
      case 'warning': {
        const anim =
          step.animateFromPly !== undefined
            ? buildAnimSegment(step.moves, step.animateFromPly)
            : null;
        return {
          kind: step.kind,
          title: step.title[lang],
          narratorText: step.narratorText?.[lang],
          voiceByCoach: resolveVoiceMap(step.voiceByCoach, lang),
          ctaLabel: step.ctaLabel?.[lang],
          mood: step.mood,
          fen: pos.fen,
          lastMove: pos.lastMove,
          timelineMoves,
          animStartFen: anim?.startFen,
          animStartLastMove: anim?.startLastMove,
          animMoves: anim?.steps,
          proofDemo: resolveProofDemo(step.proof, lang),
          arrows: step.arrows.map((a) => ({ from: a.from, to: a.to, color: toneToColor(a.tone) })),
          bullets: step.bullets?.map((b) => b[lang]),
        };
      }
      case 'move_challenge': {
        const { ucis, canonicalSan } = sanListToUcis(pos.fen, step.acceptedSans);
        const anim =
          step.animateFromPly !== undefined
            ? buildAnimSegment(step.moves, step.animateFromPly)
            : null;
        let afterSolveMoves: LessonAnimStep[] | undefined;
        if (step.afterSolveSans && step.afterSolveSans.length > 0) {
          const fullAfter = [...step.moves, step.acceptedSans[0], ...step.afterSolveSans];
          const seg = buildAnimSegment(fullAfter, step.moves.length + 1);
          afterSolveMoves = seg.steps;
        }
        return {
          kind: 'move_challenge',
          chapter: step.chapter?.[lang],
          title: step.title[lang],
          voiceByCoach: resolveVoiceMap(step.voiceByCoach, lang),
          solvedVoiceByCoach: resolveVoiceMap(step.solvedVoiceByCoach, lang),
          ctaLabel: step.ctaLabel?.[lang],
          fen: pos.fen,
          lastMove: pos.lastMove,
          timelineMoves,
          animStartFen: anim?.startFen,
          animStartLastMove: anim?.startLastMove,
          animMoves: anim?.steps,
          afterSolveMoves,
          autoAdvance: step.autoAdvance,
          solvedRating: step.solvedRating ?? 'best',
          proofDemo: resolveProofDemo(step.proof, lang),
          deepDives: step.deepDives?.map((dd) => ({
            question: dd.question[lang],
            answer: dd.answer[lang],
            proofDemo: resolveProofDemo(dd.proof, lang),
          })),
          takeaway: step.takeaway?.[lang],
          recapRules: step.recapRules?.map((r) => r[lang]),
          arrows: (step.threatArrows ?? []).map((a) => ({
            from: a.from,
            to: a.to,
            color: toneToColor(a.tone),
          })),
          solvedArrows: (step.solvedArrows ?? []).map((a) => ({
            from: a.from,
            to: a.to,
            color: toneToColor(a.tone),
          })),
          prompt: step.prompt[lang],
          acceptedUcis: ucis,
          canonicalSan,
          explanation: step.explanation[lang],
        };
      }
      case 'quiz':
        return {
          kind: 'quiz',
          chapter: step.chapter?.[lang],
          title: step.title[lang],
          fen: pos.fen,
          lastMove: pos.lastMove,
          timelineMoves,
          arrows: (step.arrows ?? []).map((a) => ({ from: a.from, to: a.to, color: toneToColor(a.tone) })),
          question: step.question[lang],
          options: [step.options[0][lang], step.options[1][lang], step.options[2][lang]],
          correctIndex: step.correctIndex,
          explanation: step.explanation[lang],
        };
    }
  });

  return {
    familyId: spec.familyId,
    side: spec.side,
    handcrafted: true,
    tagline: spec.tagline[lang],
    steps: resolvedSteps,
  };
}

const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

interface DynamicLineStep {
  ply: number;
  san: string;
  uci: string;
  from: string;
  to: string;
  fenBefore: string;
  fen: string;
  side: Side;
  siblingUcis: string[];
}

function extractVariationMainlineSteps(
  family: OpeningFamilyTree,
  variation: OpeningVariation,
  maxPlies = 16,
): { steps: DynamicLineStep[]; baseLen: number } {
  const chess = new Chess();
  const steps: DynamicLineStep[] = [];
  // variation.tree is rooted directly at family.rootFen (after family.rootMoves)
  const rawRoot = family.rootMoves;

  for (const m of rawRoot) {
    if (steps.length >= maxPlies) break;
    const fenBefore = chess.fen();
    let mv: ReturnType<Chess['move']> | null = null;
    try {
      mv =
        m.uci && m.uci.length >= 4
          ? chess.move({ from: m.uci.slice(0, 2), to: m.uci.slice(2, 4), promotion: m.uci[4] })
          : chess.move(m.san);
    } catch {
      mv = null;
    }
    if (!mv) break;
    const uci = `${mv.from}${mv.to}${mv.promotion ?? ''}`;
    steps.push({
      ply: steps.length + 1,
      san: mv.san,
      uci,
      from: mv.from,
      to: mv.to,
      fenBefore,
      fen: chess.fen(),
      side: mv.color === 'w' ? 'white' : 'black',
      siblingUcis: [uci],
    });
  }

  // Walk down variation.tree preferring the most popular mainline branch while collecting book siblings
  let level: MoveTreeNode[] = variation.tree;
  while (level.length > 0 && steps.length < maxPlies) {
    const sorted = [...level].sort((a, b) => (b.lineCount ?? 0) - (a.lineCount ?? 0));
    let pickedNode: MoveTreeNode | null = null;
    let pickedMove: ReturnType<Chess['move']> | null = null;
    const fenBefore = chess.fen();
    const legalSiblings: string[] = [];

    for (const cand of sorted) {
      if (!cand.uci || cand.uci.length < 4) continue;
      let pm: ReturnType<Chess['move']> | null = null;
      try {
        const probe = new Chess(fenBefore);
        pm = probe.move({
          from: cand.uci.slice(0, 2),
          to: cand.uci.slice(2, 4),
          promotion: cand.uci[4],
        });
      } catch {
        pm = null;
      }
      if (pm) {
        const u = `${pm.from}${pm.to}${pm.promotion ?? ''}`;
        if (!legalSiblings.includes(u)) legalSiblings.push(u);
        if (!pickedNode) {
          pickedNode = cand;
          pickedMove = chess.move({
            from: cand.uci.slice(0, 2),
            to: cand.uci.slice(2, 4),
            promotion: cand.uci[4],
          });
        }
      }
    }

    if (!pickedNode || !pickedMove) break;
    const uci = `${pickedMove.from}${pickedMove.to}${pickedMove.promotion ?? ''}`;
    steps.push({
      ply: steps.length + 1,
      san: pickedMove.san,
      uci,
      from: pickedMove.from,
      to: pickedMove.to,
      fenBefore,
      fen: chess.fen(),
      side: pickedMove.color === 'w' ? 'white' : 'black',
      siblingUcis: legalSiblings.length ? legalSiblings : [uci],
    });
    level = pickedNode.children;
  }

  // Fallback: if a variation has empty tree (leaf-only baseMoves), replay variation.baseMoves directly
  if (steps.length <= rawRoot.length && variation.baseMoves.length > rawRoot.length) {
    const c2 = new Chess();
    steps.length = 0;
    for (const m of variation.baseMoves) {
      if (steps.length >= maxPlies) break;
      const fenBefore = c2.fen();
      let mv: ReturnType<Chess['move']> | null = null;
      try {
        mv =
          m.uci && m.uci.length >= 4
            ? c2.move({ from: m.uci.slice(0, 2), to: m.uci.slice(2, 4), promotion: m.uci[4] })
            : c2.move(m.san);
      } catch {
        mv = null;
      }
      if (!mv) break;
      const uci = `${mv.from}${mv.to}${mv.promotion ?? ''}`;
      steps.push({
        ply: steps.length + 1,
        san: mv.san,
        uci,
        from: mv.from,
        to: mv.to,
        fenBefore,
        fen: c2.fen(),
        side: mv.color === 'w' ? 'white' : 'black',
        siblingUcis: [uci],
      });
    }
  }

  const baseLen = Math.min(steps.length, Math.max(rawRoot.length, variation.baseMoves.length));
  return { steps, baseLen };
}

function toAnimSteps(slice: DynamicLineStep[]): LessonAnimStep[] {
  return slice.map((s) => ({
    ply: s.ply,
    san: s.san,
    from: s.from,
    to: s.to,
    fen: s.fen,
  }));
}

/**
 * Generates a full interactive, variation- & side-aware Coach Storyboard course for ANY of the
 * 108 opening families and ALL 993 variations (both White & Black sides) with 100% chess.js legality.
 */
function buildDynamicVariationCourse(
  family: OpeningFamilyTree,
  variation: OpeningVariation,
  side: Side,
  lang: Lang,
  familyHandcrafted?: OpeningBriefingSpec,
): ResolvedOpeningBriefing {
  const famName = localizeOpeningName(family.id, family.name, lang);
  const varName = localizeVariationName(variation.name, lang);
  const isSameAsBase = variation.name.toLowerCase() === family.name.toLowerCase();
  const displayName = isSameAsBase ? famName : `${famName} · ${varName}`;

  const { steps: mainSteps, baseLen } = extractVariationMainlineSteps(family, variation, 16);

  const playerIndices: number[] = [];
  for (let i = 0; i < mainSteps.length; i++) {
    if (mainSteps[i].side === side) {
      playerIndices.push(i);
    }
  }

  // Pick 3–5 concrete hands-on moves starting around the variation's defining entry and continuing into its plan
  const anchorIdx = Math.max(0, baseLen - 2);
  let chosenIndices = playerIndices.filter((i) => i >= anchorIdx).slice(0, 5);
  if (chosenIndices.length < 3 && playerIndices.length > 0) {
    chosenIndices = playerIndices.slice(Math.max(0, playerIndices.length - 4));
  }
  if (chosenIndices.length === 0 && mainSteps.length > 0) {
    chosenIndices = [mainSteps.length - 1];
  }

  const firstIdx = chosenIndices[0] ?? 0;
  const introEndIdx = firstIdx; // Position right before the first hands-on challenge
  const introFen = introEndIdx === 0 ? START_FEN : mainSteps[introEndIdx - 1].fen;
  const introLastMove =
    introEndIdx > 0
      ? { from: mainSteps[introEndIdx - 1].from, to: mainSteps[introEndIdx - 1].to }
      : null;
  const introAnimStartIdx = Math.max(0, introEndIdx - 6);
  const introAnimMoves = toAnimSteps(mainSteps.slice(introAnimStartIdx, introEndIdx));
  const introAnimStartFen = introAnimStartIdx === 0 ? START_FEN : mainSteps[introAnimStartIdx - 1].fen;
  const introAnimStartLastMove =
    introAnimStartIdx > 0
      ? { from: mainSteps[introAnimStartIdx - 1].from, to: mainSteps[introAnimStartIdx - 1].to }
      : null;

  const sideWord =
    side === 'white'
      ? lang === 'ru'
        ? 'белых'
        : lang === 'uk'
          ? 'білих'
          : 'White'
      : lang === 'ru'
        ? 'чёрных'
        : lang === 'uk'
          ? 'чорних'
          : 'Black';

  const isCounterSide = side !== family.side;
  const familyTagline =
    familyHandcrafted && !isCounterSide ? familyHandcrafted.tagline[lang] : null;

  const introNarrator = familyTagline
    ? lang === 'ru'
      ? `Разбираем «${displayName}» за ${sideWord}. ${familyTagline}. Сейчас пройдём ключевые ходы этой ветки прямо на доске — шаг за шагом, с пониманием каждого хода.`
      : lang === 'uk'
        ? `Розбираємо «${displayName}» за ${sideWord}. ${familyTagline}. Зараз пройдемо ключові ходи цієї гілки прямо на дошці — крок за кроком, із розумінням кожного ходу.`
        : `Let’s learn ${displayName} for ${sideWord}. ${familyTagline}. We’ll play the key moves right on the board step by step so every move makes concrete sense.`
    : isCounterSide
      ? lang === 'ru'
        ? `Готовим уверенную игру за ${sideWord} против «${displayName}». Посмотрим стартовую структуру и прямо на доске отработаем точный план противодействия.`
        : lang === 'uk'
          ? `Готуємо впевнену гру за ${sideWord} проти «${displayName}». Подивимось стартову структуру й прямо на дошці відпрацюємо точний план протидії.`
          : `Let’s build a confident repertoire for ${sideWord} against ${displayName}. We’ll inspect the starting structure and play the exact counterplan right on the board.`
      : lang === 'ru'
        ? `Разбираем «${displayName}» за ${sideWord}. Посмотрим исходную расстановку и сразу проведём ключевые ходы этой вариации своими руками, чтобы запомнить идею, а не зубрить.`
        : lang === 'uk'
          ? `Розбираємо «${displayName}» за ${sideWord}. Подивимось вихідну розстановку й одразу проведемо ключові ходи цієї варіації власними руками, щоб зрозуміти ідею.`
          : `Let’s learn ${displayName} for ${sideWord}. We’ll set up the key structure and play the defining moves yourself so you understand the plan behind every move.`;

  const introArrows: BoardArrow[] = [];
  if (introLastMove) {
    introArrows.push({ from: introLastMove.from, to: introLastMove.to, color: toneToColor('blue') });
  }

  const chapter1 =
    lang === 'ru'
      ? `Глава 1 · Идея «${varName}»`
      : lang === 'uk'
        ? `Розділ 1 · Ідея «${varName}»`
        : `Chapter 1 · Core Idea of ${varName}`;
  const chapter2 =
    lang === 'ru'
      ? `Глава 2 · План в «${varName}»`
      : lang === 'uk'
        ? `Розділ 2 · План у «${varName}»`
        : `Chapter 2 · Gameplan in ${varName}`;

  const steps: ResolvedBriefingStep[] = [
    {
      kind: 'intro',
      chapter: chapter1,
      title: isCounterSide
        ? lang === 'ru'
          ? `Как играть против «${varName}»`
          : lang === 'uk'
            ? `Як грати проти «${varName}»`
            : `Countering ${varName}`
        : lang === 'ru'
          ? `Главная идея «${varName}»`
          : lang === 'uk'
            ? `Головна ідея «${varName}»`
            : `Core Idea of ${varName}`,
      narratorText: introNarrator,
      mood: 'neutral',
      fen: introFen,
      lastMove: introLastMove,
      timelineMoves: toAnimSteps(mainSteps.slice(0, introEndIdx)),
      animStartFen: introAnimMoves.length > 0 ? introAnimStartFen : undefined,
      animStartLastMove: introAnimMoves.length > 0 ? introAnimStartLastMove : undefined,
      animMoves: introAnimMoves.length > 0 ? introAnimMoves : undefined,
      arrows: introArrows,
      ctaLabel: lang === 'ru' ? 'Начать разбор' : lang === 'uk' ? 'Почати розбір' : 'Start Lesson',
    },
  ];

  // Add interactive hands-on move challenges for each chosen player move
  for (let cPos = 0; cPos < chosenIndices.length; cPos++) {
    const idx = chosenIndices[cPos];
    const target = mainSteps[idx];
    const prevStep = idx > 0 ? mainSteps[idx - 1] : null;
    const isLastChallenge = cPos === chosenIndices.length - 1;
    const nextStep = idx + 1 < mainSteps.length ? mainSteps[idx + 1] : null;
    const hasOpponentReply = Boolean(nextStep && nextStep.side !== target.side);

    // If there was any gap from the previous step's end position, smoothly animate the transition
    const prevEndIdx =
      cPos === 0
        ? introEndIdx
        : chosenIndices[cPos - 1] +
          1 +
          (chosenIndices[cPos - 1] + 1 < mainSteps.length &&
          mainSteps[chosenIndices[cPos - 1] + 1].side !== mainSteps[chosenIndices[cPos - 1]].side
            ? 1
            : 0);
    const gapSlice = idx > prevEndIdx ? mainSteps.slice(prevEndIdx, idx) : [];
    const gapAnimMoves = toAnimSteps(gapSlice);
    const gapStartFen = prevEndIdx === 0 ? START_FEN : mainSteps[prevEndIdx - 1].fen;
    const gapStartLast =
      prevEndIdx > 0 ? { from: mainSteps[prevEndIdx - 1].from, to: mainSteps[prevEndIdx - 1].to } : null;

    const hint = buildMoveIdeaHint(target.fenBefore, target.uci, lang, {
      isEntryStep: idx < baseLen,
      variationLabel: varName,
      prevOpponentSan: prevStep?.san,
    });

    const stepNum = cPos + 1;
    const stepChapter = cPos < 2 ? chapter1 : chapter2;
    const stepTitle =
      idx < baseLen
        ? lang === 'ru'
          ? `Шаг ${stepNum}: Построение позиции`
          : lang === 'uk'
            ? `Крок ${stepNum}: Побудова позиції`
            : `Step ${stepNum}: Building the Structure`
        : lang === 'ru'
          ? `Шаг ${stepNum}: Активное продолжение`
          : lang === 'uk'
            ? `Крок ${stepNum}: Активне продовження`
            : `Step ${stepNum}: Active Continuation`;

    const explanation = hasOpponentReply && nextStep
      ? lang === 'ru'
        ? `Точно! ${target.san} держит инициативу и развивает план этой ветки. После ответа соперника переходим к следующему ключевому решению.`
        : lang === 'uk'
          ? `Точно! ${target.san} тримає ініціативу й розвиває план цієї гілки. Після відповіді суперника переходимо до наступного рішення.`
          : `Spot on! ${target.san} keeps the initiative and builds your plan. After the opponent’s reply, let’s tackle the next key decision.`
      : lang === 'ru'
        ? `Отлично! ${target.san} гармонично завершает ключевую схему «${varName}» — твои фигуры стоят активно и готовы к борьбе.`
        : lang === 'uk'
          ? `Чудово! ${target.san} гармонійно завершує ключову схему «${varName}» — твої фігури активні й готові до боротьби.`
          : `Well played! ${target.san} completes the core setup of ${varName} with active, coordinated pieces.`;

    const recapRules: string[] | undefined = isLastChallenge
      ? lang === 'ru'
        ? [
            `Сначала контролируй центр и выводи лёгкие фигуры по схеме «${varName}» без лишних ходов пешками.`,
            `Помни порядок ходов этой ветки — он защищает от ранних тактических ударов и сохраняет темп.`,
            `После базового развития переходи к этапу «Основные линии», чтобы закрепить ответы на главные продолжения соперника.`,
          ]
        : lang === 'uk'
          ? [
              `Спочатку контролюй центр і виводь легкі фігури за схемою «${varName}» без зайвих ходів пішаками.`,
              `Пам’ятай порядок ходів цієї гілки — він захищає від ранніх тактичних ударів і тримає темп.`,
              `Після базового розвитку переходь до етапу «Основні лінії», щоб закріпити відповіді на головні продовження.`,
            ]
          : [
              `Prioritize central control and harmonious piece development in ${varName} before launching flank attacks.`,
              `Respect the move order — it keeps your king safe and prevents early tactical counterstrikes.`,
              `Move on to Main Lines next to lock in the key branches against your opponent’s main replies.`,
            ]
      : undefined;

    const altBookUcis = target.siblingUcis.filter((u) => u !== target.uci);

    steps.push({
      kind: 'move_challenge',
      chapter: stepChapter,
      title: stepTitle,
      fen: target.fenBefore,
      lastMove: prevStep ? { from: prevStep.from, to: prevStep.to } : null,
      timelineMoves: toAnimSteps(mainSteps.slice(0, idx)),
      animStartFen: gapAnimMoves.length > 0 ? gapStartFen : undefined,
      animStartLastMove: gapAnimMoves.length > 0 ? gapStartLast : undefined,
      animMoves: gapAnimMoves.length > 0 ? gapAnimMoves : undefined,
      afterSolveMoves: hasOpponentReply && nextStep ? toAnimSteps([nextStep]) : undefined,
      solvedRating: cPos === chosenIndices.length - 1 ? 'great' : 'best',
      arrows: [],
      solvedArrows: [{ from: target.from, to: target.to, color: toneToColor('green') }],
      prompt: hint.idea,
      acceptedUcis: [target.uci],
      altBookUcis: altBookUcis.length > 0 ? altBookUcis : undefined,
      canonicalSan: target.san,
      explanation,
      recapRules,
      ctaLabel: isLastChallenge
        ? lang === 'ru'
          ? 'К основным линиям'
          : lang === 'uk'
            ? 'До основних ліній'
            : 'Start Main Lines'
        : undefined,
    });
  }

  // Ensure every course has at least 3 meaningful steps even for ultra-short 1-ply rare ECO variations
  if (steps.length < 3) {
    const endStep = mainSteps[mainSteps.length - 1];
    const endFen = endStep?.fen ?? family.rootFen;
    const endLast = endStep ? { from: endStep.from, to: endStep.to } : null;
    steps.push({
      kind: 'plan',
      chapter: chapter2,
      title: lang === 'ru' ? 'План на миттельшпиль' : lang === 'uk' ? 'План на мітельшпіль' : 'Middlegame Plan',
      narratorText:
        lang === 'ru'
          ? `После стартовых ходов «${varName}» заканчивай развитие, прячь короля в рокировку и ставь ладьи на открытые линии. В следующем этапе разберём основные ветки.`
          : lang === 'uk'
            ? `Після стартових ходів «${varName}» завершуй розвиток, ховай короля в рокіровку й став тури на відкриті лінії. На наступному етапі розберемо основні гілки.`
            : `After the opening moves of ${varName}, finish development, castle your king, and place your rooks on open files. Next, drill the main branches in Main Lines.`,
      mood: 'happy',
      fen: endFen,
      lastMove: endLast,
      timelineMoves: toAnimSteps(mainSteps),
      arrows: [],
      ctaLabel: lang === 'ru' ? 'К основным линиям' : lang === 'uk' ? 'До основних ліній' : 'Start Main Lines',
    });
  }

  return {
    familyId: family.id,
    side,
    handcrafted: Boolean(familyHandcrafted && !isCounterSide),
    tagline:
      familyTagline ??
      (lang === 'ru'
        ? `Интерактивный разбор «${displayName}» (${family.ecoRange})`
        : lang === 'uk'
          ? `Інтерактивний розбір «${displayName}» (${family.ecoRange})`
          : `Interactive lesson for ${displayName} (${family.ecoRange})`),
    steps,
  };
}

/**
 * Resolve a variation-specific narrator lesson, handcrafted Top-20 briefing, OR a dynamic,
 * 100%-legal interactive coach course generated directly from ANY of the 108 ECO OpeningFamilyTrees
 * and ALL 993 variations for BOTH White & Black sides ($0/mo).
 */
export function buildOpeningBriefing(
  family: OpeningFamilyTree,
  lang: Lang,
  options?: { variationId?: string; side?: Side },
): ResolvedOpeningBriefing {
  const targetSide: Side = options?.side ?? family.side;

  if (options?.variationId) {
    const sideKey = `${family.id}::${options.variationId}::${targetSide}`;
    const varKey = `${family.id}::${options.variationId}`;
    const varSpec =
      HANDCRAFTED_VARIATION_LESSONS[sideKey] ??
      (targetSide === family.side ? HANDCRAFTED_VARIATION_LESSONS[varKey] : undefined);
    if (varSpec) {
      return resolveBriefingSpec(varSpec, lang);
    }

    const selectedVar =
      family.variations.find((v) => v.id === options.variationId) ??
      [...family.variations].sort((a, b) => b.lineCount - a.lineCount)[0];
    if (selectedVar) {
      return buildDynamicVariationCourse(
        family,
        selectedVar,
        targetSide,
        lang,
        HANDCRAFTED_BRIEFINGS[family.id],
      );
    }
  }

  const spec = HANDCRAFTED_BRIEFINGS[family.id];
  if (spec && targetSide === spec.side) {
    return resolveBriefingSpec(spec, lang);
  }

  const mainVar = [...family.variations].sort((a, b) => b.lineCount - a.lineCount)[0];
  if (mainVar) {
    return buildDynamicVariationCourse(family, mainVar, targetSide, lang, spec);
  }

  // Fallback for empty-variation edge case (defensive)
  const famName = localizeOpeningName(family.id, family.name, lang);
  return {
    familyId: family.id,
    side: targetSide,
    handcrafted: false,
    tagline: famName,
    steps: [
      {
        kind: 'intro',
        title: famName,
        narratorText: famName,
        fen: family.rootFen,
        lastMove: null,
        arrows: [],
      },
    ],
  };
}
