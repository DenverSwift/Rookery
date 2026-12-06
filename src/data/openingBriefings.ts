import { Chess } from 'chess.js';
import type { BoardArrow } from '../components/chess/ChessBoard';
import type { CoachId, Lang, OpeningFamilyTree, Side } from '../types/chess';
import { localizeOpeningName, localizeVariationName } from '../i18n/openingNames';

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
  solvedRating?: 'best' | 'brilliant';
  /** Arrows displayed on the board after the user plays the right move */
  solvedArrows?: Array<{ from: string; to: string; tone: 'green' | 'blue' | 'orange' }>;
  /** Optional concrete side-line proof unlocked after solving */
  proof?: LessonProofSpec;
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
  solvedRating?: 'best' | 'brilliant';
  proofDemo?: ResolvedProofDemo;
  takeaway?: string;
  recapRules?: string[];
  arrows: BoardArrow[];
  solvedArrows?: BoardArrow[];
  bullets?: string[];
  prompt?: string;
  acceptedUcis?: string[];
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
          en: 'The half-open c-file plus queenside expansion (...a6, ...b5, ...Rc8) is Black’s engine.',
          uk: 'Напіввідкрита лінія c і наступ на ферзевому фланзі (...a6, ...b5, ...Rc8) — головна сила чорних.',
          ru: 'Полуоткрытая линия c и наступление на ферзевом фланге (...a6, ...b5, ...Rc8) — главный мотор чёрных.',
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
            en: 'After O-O, your rook rockets down the open f-file toward f7.',
            uk: 'Після O-O твоя тура одразу стріляє по відкритій лінії f у f7.',
            ru: 'После O-O твоя ладья сразу стреляет по открытой линии f в пункт f7.',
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
            en: 'Every tempo counts: develop Bc4, d4, O-O, and Bxf4.',
            uk: 'Кожен темп на вагу золота: Bc4, d4, O-O і Bxf4.',
            ru: 'Каждый темп на вес золота: Bc4, d4, O-O и Bxf4.',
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
            en: 'After ...Bxc3+ bxc3, lock down c4 with ...c5, ...Nc6, and ...Ba6.',
            uk: 'Після ...Bxc3+ bxc3 затискай слабкий c4 ходами ...c5, ...Nc6 і ...Ba6.',
            ru: 'После ...Bxc3+ bxc3 атакуй слабую c4 ходами ...c5, ...Nc6 и ...Ba6.',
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
            en: 'Castle queenside (...O-O-O) or kingside cleanly once pieces are out.',
            uk: 'Рокіруйся у довгу (...O-O-O) або коротку сторону після розвитку фігур.',
            ru: 'Рокируйся в длинную (...O-O-O) или короткую сторону после развития.',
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
            en: 'In the Leningrad, prepare the liberating ...e5 break with ...d6 and ...Qe8.',
            uk: 'У Ленінградському готуй звільняючий прорив ...e5 ходами ...d6 і ...Qe8.',
            ru: 'В Ленинградском готовь освобождающий прорыв ...e5 ходами ...d6 и ...Qe8.',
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
            en: 'Keep e5 intact with ...Nbd7 + ...Be7 + ...c6, then expand with ...b5 or ...Qc7.',
            uk: 'Тримай центр ходами ...Nbd7 + ...Be7 + ...c6, далі розгортай ...b5.',
            ru: 'Держи центр ходами ...Nbd7 + ...Be7 + ...c6, затем разворачивай ...b5.',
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
      en: 'Step-by-step Sicilian Dragon masterclass — play every single move from move 5 to move 15',
      uk: 'Покроковий розбір Варіанта дракона — зіграй кожен хід від 5-го до 15-го власноруч',
      ru: 'Пошаговый разбор Варианта дракона — сыграй каждый ход от 5-го до 15-го своими руками',
    },
    steps: [
      {
        kind: 'move_challenge',
        chapter: {
          en: 'Chapter 1 · Building the Dragon',
          uk: 'Глава 1 · Побудова Дракона',
          ru: 'Глава 1 · Построение Дракона',
        },
        title: {
          en: 'Asymmetric Center Trade & Dragon Setup',
          uk: 'Асиметричний розмін і старт Дракона',
          ru: 'Асимметричный размен и старт Дракона',
        },
        prompt: {
          en: 'After 3...cxd4 you traded a flank pawn for White’s center pawn and opened the c-file (blue arrow). White develops faster, so passive play fails — open the long dark diagonal for your Dragon bishop!',
          uk: 'Після 3...cxd4 ти поміняв флангового пішака на центрального й відкрив лінію c (синя стрілка). Білі швидше розвиваються, тому потрібна активна схема — відкрий велику діагональ для слона!',
          ru: 'После 3...cxd4 ты обменял фланговую пешку на центральную и открыл полуоткрытую линию c (синяя стрелка). Белые обгоняют в развитии, поэтому сидеть в защите нельзя — открой большую диагональ для слона!',
        },
        voiceByCoach: {
          borg: {
            en: 'Look! After 3...cxd4 you got open c-road! Now push g-pawn one step — dig warm cave on g7 for sneaky bishop!',
            uk: 'Дивись! Після 3...cxd4 у тебе відкрита дорога по лінії c! Штовхай пішака g на крок — відкрий печеру на g7 для слона!',
            ru: 'Смотри! После 3...cxd4 у тебя открыта дорога по линии c! Теперь толкай пешку g на шаг вперёд — вырой пещеру на g7 для хитрого слона!',
          },
          lera: {
            en: 'After 3...cxd4 you swapped a flank pawn for White’s center and opened the c-file highway! White develops fast though — open the long diagonal on g7 right now!',
            uk: 'Після 3...cxd4 ти виміняв флангового пішака на центр і відкрив шосе c! Не спи — відкривай домік для слона на g7!',
            ru: 'После 3...cxd4 ты обменял боковую пешку на центральную и открыл шоссе по линии c! Белые быстрые — открывай домик для слона на g7 прямо сейчас!',
          },
          flencher: {
            en: 'After 3...cxd4 you hold an extra central pawn and the c-file, while White holds a lead in development. Don’t stall — open the long dark diagonal now.',
            uk: 'Після 3...cxd4 у тебе зайвий центральний пішак і лінія c, але в білих темп. Не гальмуй — відкривай велику діагональ просто зараз.',
            ru: 'После 3...cxd4 у тебя лишняя центральная пешка и линия c, но у белых темп. Не тормози — открывай большую диагональ прямо сейчас.',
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
        autoAdvance: true,
        explanation: {
          en: 'White immediately answers 6. Be3 — aiming straight at your kingside.',
          uk: 'Білі одразу відповідають 6. Сe3 — починають Югославську атаку.',
          ru: 'Белые сразу отвечают 6. Сe3 — начинается Югославская атака.',
        },
      },
      {
        kind: 'move_challenge',
        chapter: {
          en: 'Chapter 1 · Building the Dragon',
          uk: 'Глава 1 · Побудова Дракона',
          ru: 'Глава 1 · Построение Дракона',
        },
        title: {
          en: 'Unleash the Dragon Bishop',
          uk: 'Слон виходить на велику діагональ',
          ru: 'Слон выходит на большую диагональ',
        },
        prompt: {
          en: 'White answered 6. Be3 (orange arrow) preparing to trade off your future kingside defender. Put your bishop on the long diagonal now — and watch why White is forced to defend g4 next.',
          uk: 'Білі відповіли 6. Сe3 (помаранчева стрілка), готуючи обмін твого майбутнього захисника. Став слона на велику діагональ — і дивись, чому білі одразу змушені захищати g4.',
          ru: 'Белые вывели 6. Сe3 (оранжевая стрелка), готовя будущий размен твоего главного защитника. Ставь слона на большую диагональ — и посмотри, почему белые обязаны сразу прикрыть g4.',
        },
        voiceByCoach: {
          borg: {
            en: 'White put bishop out with 6. Be3 to hunt your king! Put your dark sniper in g7 cave right now!',
            uk: 'Білі вивели 6. Сe3! Заводь нашого слона-снайпера в печеру g7 просто зараз!',
            ru: 'Белые вывели 6. Сe3! Заводи нашего слона-снайпера в пещеру g7 прямо сейчас!',
          },
          lera: {
            en: 'White answered 6. Be3 right away — Yugoslav Attack incoming! Park your bishop on g7 so it controls the whole diagonal.',
            uk: 'Білі одразу відповіли 6. Сe3 — Югославська атака! Паркуй слона на g7, щоб тримати всю діагональ.',
            ru: 'Белые сразу ответили 6. Сe3 — идёт Югославская атака! Сажай слона на g7, пусть простреливает всю диагональ.',
          },
          flencher: {
            en: 'White played 6. Be3 aiming for your dark squares. Complete the fianchetto on g7. Now.',
            uk: 'Білі зіграли 6. Сe3. Завершуй фіанкетто на g7. Швидко.',
            ru: 'Белые ответили 6. Сe3 — начинается Югославская атака. Ставь слона на g7. Без задержек.',
          },
        },
        moves: ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'g6', 'Be3'],
        threatArrows: [{ from: 'e3', to: 'h6', tone: 'orange' }],
        acceptedSans: ['Bg7'],
        afterSolveSans: ['f3'],
        solvedArrows: [
          { from: 'g7', to: 'b2', tone: 'green' },
          { from: 'f3', to: 'g4', tone: 'orange' },
        ],
        proof: {
          label: {
            en: 'Show why White must guard g4',
            uk: 'Показати, навіщо білим захищати g4',
            ru: 'Показать, зачем белым защищать g4',
          },
          baseMoves: ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'g6', 'Be3', 'Bg7'],
          demoMoves: ['Qd2', 'Ng4', 'O-O-O', 'Nxe3', 'Qxe3'],
          arrows: [
            { from: 'g7', to: 'd4', tone: 'green' },
            { from: 'e3', to: 'h6', tone: 'orange' },
          ],
          caption: {
            en: 'Without 7. f3, Black immediately jumps 7...Ng4! and eliminates White’s vital e3-bishop — killing their kingside attack before it even begins.',
            uk: 'Без 7. f3 чорні одразу стрибають 7...Кg4! і вибивають головного слона e3 — атака білих гине на старті.',
            ru: 'Без 7. f3 чёрные сразу прыгают 7...Кg4! и выбивают главного слона e3 — белые теряют пару слонов и идею атаки на короля.',
          },
        },
        takeaway: {
          en: 'White spends a full tempo on 7. f3 solely to block 7...Ng4! — if an opponent ever skips it, punish them immediately.',
          uk: 'Білі витрачають цілий темп на 7. f3 лише щоб не пустити 7...Кg4! — якщо суперник пропустить цей хід, карай одразу.',
          ru: 'Белые тратят целый ход на 7. f3 только ради защиты от 7...Кg4! — если в партии соперник пропустит f3, сразу прыгай конём.',
        },
        explanation: {
          en: 'See why White stopped developing to play 7. f3? Without it your knight leaps onto g4 and removes their bishop! Check the sideline below — or castle kingside right on the board to keep going.',
          uk: 'Бачиш, чому білі зупинили розвиток і зіграли 7. f3? Без нього твій кінь стрибає на g4 і знімає слона! Глянь доказ нижче — або одразу рокіруйся на дошці.',
          ru: 'Видишь, зачем белые остановили развитие ради 7. f3? Без него твой конь прыгает на g4 и забирает их слона! Можешь посмотреть доказательство ниже — или сразу рокироваться на доске.',
        },
        solvedVoiceByCoach: {
          borg: {
            en: 'Bishop on g7! White scared of horse jump to g4 so White push 7. f3. Tap below to see why, or hide your king in castle right now!',
            uk: 'Слон на g7! Білі бояться стрибка коня на g4 і грають 7. f3. Глянь нижче або ховай короля в рокіровку!',
            ru: 'Слон на g7! Белые испугались прыжка коня на g4 и сыграли 7. f3. Жми ниже посмотреть почему — или сразу прячь короля в рокировку на доске!',
          },
          lera: {
            en: 'Nice! Notice 7. f3 isn’t random — without it you leap to g4 and eat that bishop. Watch it below if you want, or castle right on the board!',
            uk: 'Клас! 7. f3 не випадковий — без нього ти стрибаєш на g4 і знімаєш слона. Глянь нижче або одразу рокіруйся!',
            ru: 'Чётко! 7. f3 не просто так — без него твой конь прыгает на g4 и съедает слона. Можешь проверить ниже или сразу делать рокировку на доске!',
          },
          flencher: {
            en: 'Now you see why White plays 7. f3 — to prevent 7...Ng4!. Verify the refutation below if you doubt it, or castle immediately.',
            uk: 'Ось навіщо білим 7. f3 — щоб не пустити 7...Кg4!. Перевір нижче або одразу рокіруйся.',
            ru: 'Видишь, зачем белым 7. f3? Чтобы не пустить 7...Кg4!. Проверь доказательство ниже или сразу рокируйся на доске.',
          },
        },
      },
      {
        kind: 'move_challenge',
        chapter: {
          en: 'Chapter 1 · Building the Dragon',
          uk: 'Глава 1 · Побудова Дракона',
          ru: 'Глава 1 · Построение Дракона',
        },
        title: {
          en: 'Tuck the King Away',
          uk: 'Ховаємо короля в рокіровку',
          ru: 'Уводим короля в рокировку',
        },
        prompt: {
          en: 'Your bishop guards the kingside fortress and White spent a move on 7. f3. Before launching any counterplay in the center or on the c-file, get your king safe.',
          uk: 'Слон уже прикриває королівський фланг, а білі витратили хід на 7. f3. Перш ніж починати контргру, надійно сховай короля.',
          ru: 'Слон уже прикрывает королевский фланг, а белые потратили темп на 7. f3. Прежде чем начинать контригру, убери короля из центра.',
        },
        voiceByCoach: {
          borg: {
            en: 'Hide king in warm cave now! Safe king first, big bonk later!',
            uk: 'Ховай короля в печеру! Спочатку безпека, потім битва!',
            ru: 'Прячь короля в тёплую пещеру! Сначала безопасность, потом драка!',
          },
          lera: {
            en: 'King safety time! Castle kingside so your f8-rook is ready to join the fight.',
            uk: 'Час сховати короля! Рокіруйся, щоб підключити туру.',
            ru: 'Время спрятать короля! Делай короткую рокировку, чтобы подключить ладью.',
          },
          flencher: {
            en: 'Don’t leave your king sitting in the center. Castle now.',
            uk: 'Не залишай короля в центрі. Рокіруйся.',
            ru: 'Не оставляй короля в центре. Рокируйся прямо сейчас.',
          },
        },
        moves: ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'g6', 'Be3', 'Bg7', 'f3'],
        acceptedSans: ['O-O'],
        afterSolveSans: ['Qd2'],
        autoAdvance: true,
        explanation: {
          en: 'White completes the queen+bishop battery with 8. Qd2.',
          uk: 'Білі вибудовують батарею ферзь+слон ходом 8. Фd2.',
          ru: 'Белые выстраивают батарею ферзь+слон ходом 8. Фd2.',
        },
      },
      {
        kind: 'move_challenge',
        chapter: {
          en: 'Chapter 1 · Building the Dragon',
          uk: 'Глава 1 · Побудова Дракона',
          ru: 'Глава 1 · Построение Дракона',
        },
        title: {
          en: 'Bring Your Queenside Knight Out',
          uk: 'Підключаємо ферзевого коня',
          ru: 'Подключаем ферзевого коня',
        },
        prompt: {
          en: 'White just played 8. Qd2 — their battery is aimed at h6 (orange arrow) and queenside castling is next. Develop your queenside knight to its active central square, keeping an eye on d4 and e5.',
          uk: 'Білі зіграли 8. Фd2 — батарея націлена на h6 (помаранчева стрілка), далі буде довга рокіровка. Виведи ферзевого коня на активне поле в центрі.',
          ru: 'Белые сыграли 8. Фd2 — батарея нацелена на h6 (оранжевая стрелка), дальше пойдёт длинная рокировка. Выводи ферзевого коня на активное поле с прицелом на d4 и e5.',
        },
        voiceByCoach: {
          borg: {
            en: 'White line up queen + bishop! Bring your sleepy left horse out to fight middle!',
            uk: 'Білі вишикували ферзя зі слоном! Виводь сонного лівого коня в центр!',
            ru: 'Белые выстроили ферзя со слоном! Выводи левого коня в бой за центр!',
          },
          lera: {
            en: 'White built their scary queen+bishop laser with 8. Qd2! Don’t panic — develop your b8-knight to c6 to build our counterplay.',
            uk: 'Білі зібрали батарею 8. Фd2! Без паніки — виводь коня на c6!',
            ru: 'Белые собрали батарею 8. Фd2! Без паники — выводи коня на c6, начинаем готовить контригру.',
          },
          flencher: {
            en: 'White played 8. Qd2. Develop your queenside knight to c6 — every piece must work.',
            uk: 'Білі зіграли 8. Фd2. Виводь коня на c6 — кожна фігура має працювати.',
            ru: 'Белые сыграли 8. Фd2. Выводи коня на c6 — ни одна фигура не должна спать.',
          },
        },
        moves: ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'g6', 'Be3', 'Bg7', 'f3', 'O-O', 'Qd2'],
        threatArrows: [{ from: 'd2', to: 'h6', tone: 'orange' }],
        acceptedSans: ['Nc6'],
        afterSolveSans: ['Bc4'],
        autoAdvance: true,
        explanation: {
          en: 'White claims the a2–g8 diagonal with 9. Bc4.',
          uk: 'Білі займають діагональ ходом 9. Сc4.',
          ru: 'Белые захватывают диагональ ходом 9. Сc4.',
        },
      },
      {
        kind: 'move_challenge',
        chapter: {
          en: 'Chapter 2 · Opposite-Side Race',
          uk: 'Глава 2 · Зустрічна гонка',
          ru: 'Глава 2 · Встречная гонка',
        },
        title: {
          en: 'Connect Your Rooks First',
          uk: 'З’єднуємо тури перед боєм',
          ru: 'Соединяем ладьи перед боем',
        },
        prompt: {
          en: 'White developed 9. Bc4 taking the diagonal toward f7 (orange arrow). Don’t rush to trade on d4 — simply develop your light-squared bishop so your rook can immediately jump to the c-file.',
          uk: 'Білі вивели 9. Сc4 на діагональ проти f7 (помаранчева стрілка). Не поспішай бити на d4 — виведи білопольного слона, щоб звільнити дорогу турі на лінію c.',
          ru: 'Белые вывели 9. Сc4 с прицелом на f7 (оранжевая стрелка). Не спеши меняться на d4 — спокойно выведи белопольного слона, чтобы сразу открыть дорогу ладье на линию c.',
        },
        voiceByCoach: {
          borg: {
            en: 'White put second bishop on c4! Move your last sleepy bishop out so big tower can run to c8!',
            uk: 'Білі вивели слона на c4! Виводь останнього слона, щоб башта змогла вийти на лінію c!',
            ru: 'Белые вывели слона на c4! Выводи последнего слона на d7, чтобы освободить дорогу для башни!',
          },
          lera: {
            en: 'White played 9. Bc4. Only one minor piece left on the back rank — tuck your c8-bishop onto d7 so your rooks connect!',
            uk: 'Білі зіграли 9. Сc4. Залишилась одна легка фігура — виводь слона на d7, з’єднуй тури!',
            ru: 'Белые сыграли 9. Сc4. Осталась последняя лёгкая фигура — ставь слона на d7 и соединяй ладьи!',
          },
          flencher: {
            en: '9. Bc4. Clear your back rank with your light-squared bishop so the a8-rook can enter the c-file.',
            uk: '9. Сc4. Звільняй останню лінію слоном на d7, щоб тура вийшла на c8.',
            ru: '9. Сc4. Выводи слона на d7 и соединяй ладьи — хватит держать ладью a8 взаперти.',
          },
        },
        moves: ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'g6', 'Be3', 'Bg7', 'f3', 'O-O', 'Qd2', 'Nc6', 'Bc4'],
        threatArrows: [{ from: 'c4', to: 'f7', tone: 'orange' }],
        acceptedSans: ['Bd7'],
        afterSolveSans: ['O-O-O'],
        autoAdvance: true,
        explanation: {
          en: 'White castles long (10. O-O-O) — opposite-side castling means a full-speed race!',
          uk: 'Білі рокіруються в довгу (10. 0-0-0) — починається гонка атак!',
          ru: 'Белые ушли в длинную рокировку (10. 0-0-0) — начинается встречная гонка!',
        },
      },
      {
        kind: 'move_challenge',
        chapter: {
          en: 'Chapter 2 · Opposite-Side Race',
          uk: 'Глава 2 · Зустрічна гонка',
          ru: 'Глава 2 · Встречная гонка',
        },
        title: {
          en: 'Seize the c-File With Tempo',
          uk: 'Захопи лінію c із темпом',
          ru: 'Захвати линию c с темпом',
        },
        prompt: {
          en: 'White just castled queenside! Their king landed right on c1 and their c4-bishop sits undefended by pawns (blue arrow). Put your rook on the half-open c-file to threaten a winning X-ray tactic!',
          uk: 'Білі щойно пішли в довгу рокіровку! Їхній король на c1, а слон на c4 не захищений пішаком (синя стрілка). Став туру на напіввідкриту лінію c під рентген!',
          ru: 'Белые только что ушли в длинную рокировку! Их король встал прямо на c1, а слон на c4 не защищён пешкой (синяя стрелка). Ставь ладью на полуоткрытую линию c под рентген!',
        },
        voiceByCoach: {
          borg: {
            en: 'White king hide on c1! Put big tower on c-road right now — aim straight at king and bishop!',
            uk: 'Білий король сховався на c1! Став велику башту на лінію c прямо проти короля!',
            ru: 'Белый король спрятался на c1! Ставь большую башню на дорогу c прямо против короля и слона!',
          },
          lera: {
            en: 'Ooh, White castled queenside! That means it’s a race — park your rook on the c-file right opposite their king!',
            uk: 'Ого, білі пішли в довгу! Паркуй туру на лінію c прямо навпроти короля!',
            ru: 'Оп, белые ушли в длинную! Паркуй ладью на линию c прямо напротив их короля и слона!',
          },
          flencher: {
            en: 'White castled queenside. Every tempo decides the game now. Put your rook on the c-file.',
            uk: 'Білі в довгій рокіровці. Тепер кожен темп вирішує партію. Став туру на лінію c.',
            ru: 'Белые ушли в длинную. Теперь каждый темп решает исход партии. Ладью на линию c. Быстро.',
          },
        },
        moves: ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'g6', 'Be3', 'Bg7', 'f3', 'O-O', 'Qd2', 'Nc6', 'Bc4', 'Bd7', 'O-O-O'],
        threatArrows: [{ from: 'c8', to: 'c1', tone: 'blue' }],
        acceptedSans: ['Rc8'],
        afterSolveSans: ['Bb3'],
        autoAdvance: true,
        explanation: {
          en: 'Your rook X-ray forced White to waste a tempo retreating 11. Bb3!',
          uk: 'Рентген тури змусив білих витратити темп на 11. Сb3!',
          ru: 'Рентген ладьи заставил белых потратить темп на отступление 11. Сb3!',
        },
      },
      {
        kind: 'move_challenge',
        chapter: {
          en: 'Chapter 2 · Opposite-Side Race',
          uk: 'Глава 2 · Зустрічна гонка',
          ru: 'Глава 2 · Встречная гонка',
        },
        title: {
          en: 'Unblock the Rook & Aim for c4',
          uk: 'Відкрий туру і націль коня на c4',
          ru: 'Открой ладью и нацель коня на c4',
        },
        prompt: {
          en: 'Nice — your rook forced White to retreat 11. Bb3! Notice one bottleneck: your own c6-knight blocks your c8-rook. Reroute that knight toward c4 (blue arrow) while clearing the c-file!',
          uk: 'Чудово — твоя тура змусила білих відійти 11. Сb3! Але твій же кінь на c6 перекриває лінію c. Переведи його в центр із прицілом на c4 (синя стрілка)!',
          ru: 'Отлично — твоя ладья заставила белых потратить темп на 11. Сb3! Но твой же конь на c6 сейчас перекрывает линию c. Переведи его в центр с прицелом на c4 (синяя стрелка)!',
        },
        voiceByCoach: {
          borg: {
            en: 'BOOM! White bishop ran away with 11. Bb3! Now your c6-horse block your own tower — jump horse to e5!',
            uk: 'БУМ! Слон утік 11. Сb3! Тепер кінь c6 заважає башті — стрибай конем на e5!',
            ru: 'БУМ! Белый слон убежал 11. Сb3! Теперь конь на c6 мешает твоей же башне — прыгай конём на e5!',
          },
          lera: {
            en: 'Yes, you forced 11. Bb3! Now your c6-knight is literally standing in your rook’s way — hop it to e5 heading for c4!',
            uk: 'Є, ти змусив 11. Сb3! Тепер кінь на c6 стоїть на дорозі тури — стрибай на e5!',
            ru: 'Чётко, ты заставил их отойти 11. Сb3! Теперь конь на c6 перегородил дорогу твоей ладье — прыгай им на e5!',
          },
          flencher: {
            en: 'Good — they bled a tempo on 11. Bb3. Now your c6-knight is choking your own rook. Clear the c-file via e5.',
            uk: 'Добре — витратили темп на 11. Сb3. Тепер кінь c6 душить туру. Звільни лінію c через e5.',
            ru: 'Хорошо — потратили темп на 11. Сb3. Теперь твой конь на c6 душит твою же ладью. Освободи линию c через e5.',
          },
        },
        moves: ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'g6', 'Be3', 'Bg7', 'f3', 'O-O', 'Qd2', 'Nc6', 'Bc4', 'Bd7', 'O-O-O', 'Rc8', 'Bb3'],
        threatArrows: [{ from: 'e5', to: 'c4', tone: 'blue' }],
        acceptedSans: ['Ne5'],
        afterSolveSans: ['h4'],
        autoAdvance: true,
        explanation: {
          en: 'White launches their kingside pawn storm with 12. h4!',
          uk: 'Білі запускають штурм королівського флангу ходом 12. h4!',
          ru: 'Белые запускают штурм твоего короля ходом 12. h4!',
        },
      },
      {
        kind: 'move_challenge',
        chapter: {
          en: 'Chapter 3 · Soltis & The Sacrifice',
          uk: 'Глава 3 · Солтіс і вирішальний удар',
          ru: 'Глава 3 · Солтис и решающий удар',
        },
        title: {
          en: 'The Soltis Brake: Halt the h-Pawn!',
          uk: 'Прийом Солтіса: зупини штурм!',
          ru: 'Приём Солтиса: останови таран!',
        },
        prompt: {
          en: 'CRITICAL MOMENT! White just pushed 12. h4 intending to smash g6 and rip open the h-file (orange arrows). Don’t ignore this threat — physically slam the brakes on White’s h-pawn right now!',
          uk: 'КРИТИЧНИЙ МОМЕНТ! Білі пішли 12. h4 і хочуть пробити g6 та відкрити лінію h (помаранчеві стрілки). Не ігноруй загрозу — фізично зупини білого пішака h прямо зараз!',
          ru: 'КРИТИЧЕСКИЙ МОМЕНТ! Белые пошли 12. h4 и хотят пробить зацепку g6, вскрыв линию h под мат (оранжевые стрелки). Не игнорируй угрозу — поставь физический стоп-кран на линии h!',
        },
        voiceByCoach: {
          borg: {
            en: 'DANGER! White push 12. h4 want smash your cave open! Push your own h-pawn TWO steps — build brick wall!',
            uk: 'НЕБЕЗПЕКА! Білі пішли 12. h4! Штовхай свого пішака h на два кроки — став стіну!',
            ru: 'ОПАСНОСТЬ! Белые толкнули 12. h4 и хотят разбить твою пещеру! Двигай свою пешку h на два шага — ставь стену!',
          },
          lera: {
            en: 'Hold everything! White just launched 12. h4 to pry open your king! Slam the brakes on that pawn right now with your own h-pawn!',
            uk: 'Стій! Білі пішли 12. h4 відкривати твого короля! Жорстко загальмуй їх своїм пішаком h!',
            ru: 'Стоп! Белые запустили 12. h4, чтобы вскрыть твоего короля! Жёстко поставь тормоз своей пешкой h прямо сейчас!',
          },
          flencher: {
            en: 'Wake up! 12. h4 threatens to tear your kingside apart. Ignore it and you get mated in ten moves. Block the h-file NOW.',
            uk: 'Прокинься! 12. h4 розірве твого короля. Блокуй лінію h прямо зараз.',
            ru: 'Проснись! 12. h4 сейчас вскроет твоего короля под мат. Блокируй линию h ПРЯМО СЕЙЧАС.',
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
        proof: {
          label: {
            en: 'What if Black ignores h4 and jumps to c4?',
            uk: 'Що буде, якщо проігнорувати й стрибнути на c4?',
            ru: 'Что будет, если проигнорировать и прыгнуть на c4?',
          },
          baseMoves: ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'g6', 'Be3', 'Bg7', 'f3', 'O-O', 'Qd2', 'Nc6', 'Bc4', 'Bd7', 'O-O-O', 'Rc8', 'Bb3', 'Ne5', 'h4'],
          demoMoves: ['Nc4', 'Bxc4', 'Rxc4', 'h5', 'Nxh5', 'g4', 'Nf6', 'Bh6'],
          arrows: [
            { from: 'h6', to: 'g7', tone: 'orange' },
            { from: 'h1', to: 'h8', tone: 'orange' },
          ],
          caption: {
            en: 'If you ignore White’s pawn with 12...Nc4?, White smashes through with 14. h5! and rips open the h-file for an unstoppable mating attack.',
            uk: 'Якщо проігнорувати білого пішака ходом 12...Кc4?, білі прориваються 14. h5! і відкривають лінію h під невідворотний мат.',
            ru: 'Если проигнорировать белую пешку ходом 12...Кc4?, белые пробивают 14. h5! и вскрывают линию h под матовую атаку.',
          },
        },
        takeaway: {
          en: 'The Soltis move 12...h5! locks White’s h-file shut — even if they trade dark-squared bishops on h6, they have no open file to mate you.',
          uk: 'Хід Солтіса 12...h5! наглухо замикає лінію h — навіть розмінявши слонів на h6, білі не мають відкритої лінії для мату.',
          ru: 'Приём Солтиса 12...h5! намертво запирает линию h — даже разменяв слонов на h6, белые не получают открытой линии для мата.',
        },
        explanation: {
          en: 'Brilliant defensive reflex! With the h-file jammed, White tries 13. Bh6 to trade your Dragon bishop. Watch the sideline below if you want — or capture on h6 right on the board!',
          uk: 'Чудовий захисний рефлекс! Лінія h заблокована, і білі грають 13. Сh6 на розмін слонів. Глянь доказ нижче — або одразу бий на h6 на дошці!',
          ru: 'Мощный защитный приём! Линия h заперта, и белые предлагают размен слонов ходом 13. Сh6. Можешь посмотреть доказательство ниже — или сразу бить на h6 на доске!',
        },
        solvedVoiceByCoach: {
          borg: {
            en: 'WALL BUILT! 12...h5! stop white pawn cold! White offer bishop trade on h6 — check sideline below or take h6 now!',
            uk: 'СТІНА СТОЇТЬ! 12...h5! зупинив штурм! Глянь доказ нижче або одразу забирай на h6!',
            ru: 'СТЕНА СТОИТ! 12...h5! намертво остановил штурм! Проверь боковую ниже или сразу бей слона на h6 на доске!',
          },
          lera: {
            en: '12...h5! slammed the brakes on White’s attack! Tap below to see the disaster if you skip it — or trade bishops on h6 right on the board!',
            uk: '12...h5! жорстко загальмував атаку! Глянь нижче, що буде без нього — або одразу міняйся на h6!',
            ru: '12...h5! жёстко поставил тормоз атаке! Ниже можешь глянуть, что бывает без него — или сразу бей слона на h6 на доске!',
          },
          flencher: {
            en: '12...h5! kills their kingside breakthrough. Doubt it? Click below and watch yourself get mated. Otherwise take on h6 now.',
            uk: '12...h5! вбиває прорив білих. Перевір нижче або одразу забирай на h6.',
            ru: '12...h5! закрывает их прорыв намертво. Сомневаешься — жми ниже. Иначе бей на h6 прямо сейчас.',
          },
        },
      },
      {
        kind: 'move_challenge',
        chapter: {
          en: 'Chapter 3 · Soltis & The Sacrifice',
          uk: 'Глава 3 · Солтіс і вирішальний удар',
          ru: 'Глава 3 · Солтис и решающий удар',
        },
        title: {
          en: 'Accept the Bishop Trade',
          uk: 'Приймаємо розмін слонів',
          ru: 'Принимаем размен слонов',
        },
        prompt: {
          en: 'Because your h5-pawn froze the kingside, you don’t fear trading dark-squared bishops! Capture on h6 — and notice where White’s queen gets pulled.',
          uk: 'Оскільки пішак h5 заморозив королівський фланг, розмін слонів тобі не страшний! Бий на h6 — і дивись, куди затягує білого ферзя.',
          ru: 'Поскольку пешка h5 заморозила королевский фланг, размен слонов тебе не страшен! Забирай на h6 — и смотри, куда сейчас затянет белого ферзя.',
        },
        voiceByCoach: {
          borg: {
            en: 'Trade bishop on h6! Pull white queen far away from her king!',
            uk: 'Міняй слона на h6! Затягни білого ферзя подалі від короля!',
            ru: 'Бей слона на h6! Затяни белого ферзя подальше от его короля!',
          },
          lera: {
            en: 'Take on h6! That drags White’s queen all the way to the corner of the board.',
            uk: 'Бий на h6! Це затягне білого ферзя на самий край дошки.',
            ru: 'Забирай на h6! Это утащит белого ферзя на самый край доски.',
          },
          flencher: {
            en: 'Take on h6. Drag their queen offside.',
            uk: 'Бий на h6. Затягни ферзя на край дошки.',
            ru: 'Бей на h6. Затяни их ферзя на край доски.',
          },
        },
        moves: ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'g6', 'Be3', 'Bg7', 'f3', 'O-O', 'Qd2', 'Nc6', 'Bc4', 'Bd7', 'O-O-O', 'Rc8', 'Bb3', 'Ne5', 'h4', 'h5', 'Bh6'],
        threatArrows: [{ from: 'h6', to: 'g7', tone: 'orange' }],
        acceptedSans: ['Bxh6'],
        afterSolveSans: ['Qxh6'],
        autoAdvance: true,
        explanation: {
          en: 'White recaptures 14. Qxh6 — their queen is stranded far away from c1!',
          uk: 'Білі б’ють 14. Фxh6 — їхній ферзь застряг далеко від короля!',
          ru: 'Белые бьют 14. Фxh6 — их ферзь увяз на самом краю доски!',
        },
      },
      {
        kind: 'move_challenge',
        chapter: {
          en: 'Chapter 3 · Soltis & The Sacrifice',
          uk: 'Глава 3 · Солтіс і вирішальний удар',
          ru: 'Глава 3 · Солтис и решающий удар',
        },
        title: {
          en: 'The Iconic Dragon Exchange Sacrifice!',
          uk: 'Фірмова жертва якості Дракона!',
          ru: 'Фирменная жертва качества Дракона!',
        },
        prompt: {
          en: 'Look at the board: White’s queen is stranded on h6 (orange), and the c3-knight is the ONLY defender holding c1 and e4 together (blue arrow). Ignore material — shatter White’s queenside right now!',
          uk: 'Подивись на дошку: білий ферзь застряг на h6, а кінь c3 — єдина опора короля c1 і пішака e4 (синя стрілка). Не рахуй матеріал — рознеси прикриття білого короля прямо зараз!',
          ru: 'Посмотри на доску: белый ферзь увяз на h6, а конь c3 — единственная опора короля c1 и пешки e4 (синяя стрелка). Не считай материал — разнеси прикрытие белого короля фирменным ударом!',
        },
        voiceByCoach: {
          borg: {
            en: 'BIGGEST MOMENT! Smash white horse on c3 with your tower!! Break white king house into pieces!!',
            uk: 'ГОЛОВНИЙ МОМЕНТ! Бий білого коня на c3 своєю баштою!! Рознеси будинок білого короля!!',
            ru: 'ГЛАВНЫЙ МОМЕНТ! Бей белого коня на c3 своей башней!! Разломай пещеру белого короля в щепки!!',
          },
          lera: {
            en: 'Here it is — the coolest move in the whole Sicilian Dragon! Smash that knight on c3 with your rook!',
            uk: 'Ось він, найкрутіший хід у всьому Драконі! Снось коня на c3 турою!',
            ru: 'Вот он, самый крутой ход во всём Варианте дракона! Сноси коня на c3 ладьёй — доверься атаке!',
          },
          flencher: {
            en: 'Their queen is offside on h6 and c3 holds their whole camp together. Don’t be a coward — shatter c3 RIGHT NOW!',
            uk: 'Ферзь на h6, а c3 тримає весь табір. Не трусь — розбивай c3 ПРЯМО ЗАРАЗ!',
            ru: 'Их ферзь застрял на h6, а c3 держит всю позицию. Не трусь — сноси c3 ПРЯМО СЕЙЧАС!',
          },
        },
        moves: ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'g6', 'Be3', 'Bg7', 'f3', 'O-O', 'Qd2', 'Nc6', 'Bc4', 'Bd7', 'O-O-O', 'Rc8', 'Bb3', 'Ne5', 'h4', 'h5', 'Bh6', 'Bxh6', 'Qxh6'],
        threatArrows: [{ from: 'c8', to: 'c3', tone: 'blue' }],
        acceptedSans: ['Rxc3'],
        afterSolveSans: ['bxc3'],
        solvedRating: 'brilliant',
        autoAdvance: true,
        explanation: {
          en: '14...Rxc3!! forces 15. bxc3 — tearing White’s king shelter wide open!',
          uk: '14...Тxc3!! змушує 15. bxc3 — прикриття білого короля розірване!',
          ru: '14...Лxc3!! вынуждает 15. bxc3 — прикрытие белого короля разорвано в клочья!',
        },
      },
      {
        kind: 'move_challenge',
        chapter: {
          en: 'Chapter 3 · Soltis & The Sacrifice',
          uk: 'Глава 3 · Солтіс і вирішальний удар',
          ru: 'Глава 3 · Солтис и решающий удар',
        },
        title: {
          en: 'Bring the Queen Into the Ruins',
          uk: 'Ферзь вривається в руїни',
          ru: 'Ферзь врывается в руины',
        },
        prompt: {
          en: 'White had to recapture 15. bxc3 — leaving both c3 and a2 shattered around their king (blue arrows). Swing your queen out immediately to attack both weak pawns and open c8 for your second rook!',
          uk: 'Білі змушені побити 15. bxc3 — біля короля лишились розбиті пішаки c3 і a2 (сині стрілки). Виводь ферзя на подвійний удар і звільняй c8 для другої тури!',
          ru: 'Белым пришлось побить 15. bxc3 — вокруг их короля остались дырявые пешки c3 и a2 (синие стрелки). Выбрасывай ферзя с двойным ударом по этим слабостям!',
        },
        voiceByCoach: {
          borg: {
            en: '14...Rxc3!! BOOM! White shelter GONE! Swing queen to a5 right now — eat c3 and a2!',
            uk: '14...Тxc3!! БУМ! Будинок короля розвалився! Кидай ферзя на a5 — бий c3 і a2!',
            ru: '14...Лxc3!! БУМ! Пещера короля развалилась! Выбрасывай ферзя на a5 — атакуй c3 и a2!',
          },
          lera: {
            en: '14...Rxc3!! Look at those broken c3 and a2 pawns! Swing your queen out to a5 to pile onto both of them!',
            uk: '14...Тxc3!! Дивись на розбиті c3 і a2! Виводь ферзя на a5!',
            ru: '14...Лxc3!! Посмотри на разбитые пешки c3 и a2! Выводи ферзя на a5 с двойным ударом!',
          },
          flencher: {
            en: '14...Rxc3!! Now finish the idea — swing your queen to a5 attacking both c3 and a2!',
            uk: '14...Тxc3!! Тепер добивай ідею — ферзь на a5 проти c3 і a2!',
            ru: '14...Лxc3!! Теперь доведи идею до конца — ферзя на a5 под удар по c3 и a2!',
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
            en: 'Build the fortress first: 5...g6, 6...Bg7, 7...O-O — and punish White with 7...Ng4! if they ever skip 7. f3.',
            uk: 'Побудуй фортецю: 5...g6, 6...Сg7, 7...0-0 — і карай ходом 7...Кg4!, якщо білі забудуть 7. f3.',
            ru: 'Сначала строй крепость: 5...g6, 6...Сg7, 7...0-0 — и наказывай ходом 7...Кg4!, если белые забудут 7. f3.',
          },
          {
            en: 'Counterattack down the c-file: 10...Rc8 forces 11. Bb3, 11...Ne5 clears the rook, and 12...h5! freezes White’s h-pawn storm.',
            uk: 'Контратака по лінії c: 10...Тc8 змушує 11. Сb3, 11...Кe5 відкриває туру, а 12...h5! заморожує штурм білих.',
            ru: 'Контригра по линии c: 10...Лc8 заставляет отойти 11. Сb3, 11...Кe5 открывает ладью, а 12...h5! замораживает штурм белых.',
          },
          {
            en: 'When White’s queen drifts to h6, shatter their king with 14...Rxc3!! followed by 15...Qa5! attacking c3 and a2.',
            uk: 'Коли білий ферзь іде на h6 — розбивай прикриття ударом 14...Тxc3!! і добивай виходом 15...Фa5!.',
            ru: 'Когда белый ферзь уходит на h6 — сноси прикрытие ударом 14...Лxc3!! и добивай выходом 15...Фa5!.',
          },
        ],
        explanation: {
          en: 'You just played the entire Sicilian Dragon from move 5 to move 15 by yourself! White’s queenside is shattered, your second rook enters c8 next, and White has zero attack on the h-file. Ready to drill the main branches!',
          uk: 'Ти щойно власноруч розіграв увесь Варіант дракона від 5-го до 15-го ходу! Ферзевий фланг білих розбитий, а їхня атака на h-лінії зупинена. Час закріпити лінії!',
          ru: 'Ты только что своими руками разыграл весь Вариант дракона с 5-го по 15-й ход! Ферзевый фланг белых в руинах, а их атака по линии h заглохла. Теперь эти идеи никуда не выветрятся — погнали в основные линии!',
        },
        solvedVoiceByCoach: {
          borg: {
            en: '15...Qa5! BOOM!! You played EVERY move from 5 to 15 yourself! White king house GONE! You real Dragon chief now!',
            uk: '15...Фa5! БУМ!! Ти сам зіграв КОЖЕН хід від 5-го до 15-го! Ти справжній вождь Дракона!',
            ru: '15...Фa5! БУМ!! Ты сам сыграл КАЖДЫЙ ход от 5-го до 15-го! Пещера короля в щепки — ты настоящий вождь Дракона!',
          },
          lera: {
            en: '15...Qa5! You literally played the entire Dragon masterclass yourself from start to finish! Lock in the 3 takeaways below and let’s hit Main Lines!',
            uk: '15...Фa5! Ти пройшов увесь Дракон від початку до кінця сам! Закріпи 3 правила нижче — і погнали в основні лінії!',
            ru: '15...Фa5! Ты реально сам разыграл всю классику Дракона от и до! Пробегись глазами по 3 якорям ниже — и погнали в основные линии!',
          },
          flencher: {
            en: '15...Qa5! NOW THAT IS MY TEMPO! You played every move yourself without hand-holding. Memorize those three rules below and move to Main Lines.',
            uk: '15...Фa5! ОСЬ ЦЕ МІЙ ТЕМП! Ти зіграв кожен хід сам. Запам’ятай 3 правила нижче і переходь до основних ліній.',
            ru: '15...Фa5! ВОТ ЭТО МОЙ ТЕМП! Ты сам провёл всю партию без костылей. Зафиксируй 3 правила ниже — и переходи к основным линиям.',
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

/**
 * Resolve a variation-specific narrator lesson, handcrafted Top-20 briefing, OR a deterministic,
 * 100%-legal structural briefing generated directly from any ECO OpeningFamilyTree (108 families, $0/mo).
 */
export function buildOpeningBriefing(
  family: OpeningFamilyTree,
  lang: Lang,
  options?: { variationId?: string; side?: Side },
): ResolvedOpeningBriefing {
  if (options?.variationId) {
    const sideKey = options.side ? `${family.id}::${options.variationId}::${options.side}` : '';
    const varKey = `${family.id}::${options.variationId}`;
    const varSpec =
      (sideKey ? HANDCRAFTED_VARIATION_LESSONS[sideKey] : undefined) ??
      HANDCRAFTED_VARIATION_LESSONS[varKey];
    if (varSpec) {
      return resolveBriefingSpec(varSpec, lang);
    }
  }

  const spec = HANDCRAFTED_BRIEFINGS[family.id];
  if (spec) {
    return resolveBriefingSpec(spec, lang);
  }

  // Deterministic structural auto-briefing for the remaining rare ECO families (100% chess.js legal!)
  const famName = localizeOpeningName(family.id, family.name, lang);
  const topVars = [...family.variations].sort((a, b) => b.lineCount - a.lineCount);
  const mainVar = topVars[0];
  const mainVarName = mainVar ? localizeVariationName(mainVar.name, lang) : '';
  const secondVar = topVars[1];
  const secondVarName = secondVar ? localizeVariationName(secondVar.name, lang) : '';

  const rootLastMove =
    family.rootMoves.length > 0
      ? {
          from: family.rootMoves[family.rootMoves.length - 1].uci.slice(0, 2),
          to: family.rootMoves[family.rootMoves.length - 1].uci.slice(2, 4),
        }
      : null;

  // Find first move in main variation that belongs to family.side (or fallback to first root child)
  let challengeFen = family.rootFen;
  let challengeLastMove = rootLastMove;
  let challengeUci = '';
  let challengeSan = '';

  if (mainVar && mainVar.tree.length > 0) {
    const firstNode = mainVar.tree[0];
    const firstTurn: Side = firstNode.ply % 2 === 1 ? 'white' : 'black';
    if (firstTurn === family.side || firstNode.children.length === 0) {
      challengeFen = family.rootFen;
      challengeLastMove = rootLastMove;
      challengeUci = firstNode.uci;
      challengeSan = firstNode.san;
    } else {
      const replyNode = firstNode.children[0];
      challengeFen = firstNode.fen;
      challengeLastMove = { from: firstNode.uci.slice(0, 2), to: firstNode.uci.slice(2, 4) };
      challengeUci = replyNode.uci;
      challengeSan = replyNode.san;
    }
  } else if (family.rootMoves.length > 0) {
    const lastRoot = family.rootMoves[family.rootMoves.length - 1];
    const prevFen =
      family.rootMoves.length >= 2
        ? family.rootMoves[family.rootMoves.length - 2].fen
        : new Chess().fen();
    challengeFen = prevFen;
    challengeLastMove =
      family.rootMoves.length >= 2
        ? {
            from: family.rootMoves[family.rootMoves.length - 2].uci.slice(0, 2),
            to: family.rootMoves[family.rootMoves.length - 2].uci.slice(2, 4),
          }
        : null;
    challengeUci = lastRoot.uci;
    challengeSan = lastRoot.san;
  }

  const rootArrows: BoardArrow[] = (mainVar?.tree.slice(0, 2) ?? []).map((n, i) => ({
    from: n.uci.slice(0, 2),
    to: n.uci.slice(2, 4),
    color: toneToColor(i === 0 ? 'green' : 'blue'),
  }));

  const sideWord =
    family.side === 'white'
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

  const steps: ResolvedBriefingStep[] = [
    {
      kind: 'idea',
      title: lang === 'ru' ? 'Стартовая схема' : lang === 'uk' ? 'Стартова схема' : 'Starting Structure',
      fen: family.rootFen,
      lastMove: rootLastMove,
      arrows: rootArrows,
      bullets: [
        lang === 'ru'
          ? `${famName} (${family.rootPgn}) — дебютная схема за ${sideWord}.`
          : lang === 'uk'
            ? `${famName} (${family.rootPgn}) — дебютна схема за ${sideWord}.`
            : `${famName} (${family.rootPgn}) is a repertoire weapon for ${sideWord}.`,
        lang === 'ru'
          ? `В базе ${family.variations.length} ключевых веток — начни с главной линии.`
          : lang === 'uk'
            ? `У базі ${family.variations.length} ключових гілок — почни з головної лінії.`
            : `Includes ${family.variations.length} key branches — master the mainline first.`,
      ],
    },
    {
      kind: 'plan',
      title: lang === 'ru' ? 'Главные развилки' : lang === 'uk' ? 'Головні розвилки' : 'Main Branches',
      fen: mainVar?.fen || family.rootFen,
      lastMove: rootLastMove,
      arrows: rootArrows,
      bullets: [
        mainVarName
          ? lang === 'ru'
            ? `Главная ветка: «${mainVarName}» (${mainVar.trigger || mainVar.eco}).`
            : lang === 'uk'
              ? `Головна гілка: «${mainVarName}» (${mainVar.trigger || mainVar.eco}).`
              : `Mainline: "${mainVarName}" (${mainVar.trigger || mainVar.eco}).`
          : lang === 'ru'
            ? 'Развивай лёгкие фигуры к центру и быстро рокируйся.'
            : lang === 'uk'
              ? 'Розвивай легкі фігури до центру й швидко рокіруйся.'
              : 'Develop minor pieces toward the center and castle quickly.',
        secondVarName
          ? lang === 'ru'
            ? `Вторая по частоте ветка: «${secondVarName}».`
            : lang === 'uk'
              ? `Друга за частотою гілка: «${secondVarName}».`
              : `Second most common branch: "${secondVarName}".`
          : lang === 'ru'
            ? 'Защищай центральные поля и не выводи ферзя раньше времени.'
            : lang === 'uk'
              ? 'Контролюй центр і не виводь ферзя завчасно.'
              : 'Control central squares and finish development before attacking.',
      ],
    },
  ];

  if (challengeUci && challengeSan) {
    steps.push({
      kind: 'move_challenge',
      title: lang === 'ru' ? 'Главный ход ветки' : lang === 'uk' ? 'Головний хід гілки' : 'Key Mainline Move',
      fen: challengeFen,
      lastMove: challengeLastMove,
      arrows: [],
      prompt:
        lang === 'ru'
          ? `Сделай главный теоретический ход в «${famName}»!`
          : lang === 'uk'
            ? `Зроби головний теоретичний хід у «${famName}»!`
            : `Play the main theoretical move in ${famName}!`,
      acceptedUcis: [challengeUci],
      canonicalSan: challengeSan,
      explanation:
        lang === 'ru'
          ? `Верно! ${challengeSan} — главный теоретический ход этой ветки.`
          : lang === 'uk'
            ? `Вірно! ${challengeSan} — головний теоретичний хід цієї гілки.`
            : `Correct! ${challengeSan} is the main theoretical continuation here.`,
    });
  }

  steps.push({
    kind: 'quiz',
    title: lang === 'ru' ? 'Быстрая проверка' : lang === 'uk' ? 'Швидка перевірка' : 'Quick Check',
    fen: family.rootFen,
    lastMove: rootLastMove,
    arrows: rootArrows.slice(0, 1),
    question:
      lang === 'ru'
        ? `С какого порядка ходов начинается «${famName}»?`
        : lang === 'uk'
          ? `З якого порядку ходів починається «${famName}»?`
          : `Which starting sequence defines ${famName}?`,
    options: [
      family.rootPgn,
      family.rootPgn.startsWith('1. e4') ? '1. d4 d5 2. c4' : '1. e4 e5 2. Nf3 Nc6',
      '1. g4 d5 2. Bg2',
    ],
    correctIndex: 0,
    explanation:
      lang === 'ru'
        ? `${famName} начинается с ${family.rootPgn}. Теперь переходи к тренировке главных вариаций!`
        : lang === 'uk'
          ? `${famName} починається з ${family.rootPgn}. Тепер переходь до тренування головних варіацій!`
          : `${famName} starts with ${family.rootPgn}. Ready to drill the main variations!`,
  });

  return {
    familyId: family.id,
    side: family.side,
    handcrafted: false,
    tagline:
      lang === 'ru'
        ? `Базовый маршрут освоения «${famName}» (${family.ecoRange})`
        : lang === 'uk'
          ? `Базовий маршрут освоєння «${famName}» (${family.ecoRange})`
          : `Core study track for ${famName} (${family.ecoRange})`,
    steps,
  };
}
