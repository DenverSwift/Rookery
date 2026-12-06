import { Chess } from 'chess.js';
import type { Lang } from '../types/chess';

const CENTER_SQUARES = new Set(['d4', 'e4', 'd5', 'e5']);
const EXTENDED_CENTER = new Set(['c4', 'c5', 'd4', 'e4', 'd5', 'e5', 'f4', 'f5']);
const FIANCHETTO_SQUARES = new Set(['g2', 'b2', 'g7', 'b7']);
const FLANK_PROPHYLAXIS = new Set(['a3', 'h3', 'a6', 'h6']);

const PIECE_NAMES: Record<Lang, Record<string, string>> = {
  ru: { p: 'пешкой', n: 'конём', b: 'слоном', r: 'ладьёй', q: 'ферзём', k: 'королём' },
  uk: { p: 'пішаком', n: 'конем', b: 'слоном', r: 'турою', q: 'ферзем', k: 'королем' },
  en: { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' },
};

export interface MoveIdeaHint {
  /** Level 0 conceptual clue — explains the strategic goal WITHOUT spoiling the square or move */
  idea: string;
  /** Level 1 piece nudge — names which piece to move (paired with highlighting its square) */
  pieceNudge: string;
}

/**
 * Generates ChessReps-style non-spoiler strategic hints directly from position geometry.
 * Level 0 gives the chess idea; Level 1 nudges which piece; Level 2 (handled by UI) draws the arrow.
 */
export function buildMoveIdeaHint(fen: string, expectedUci: string, lang: Lang): MoveIdeaHint {
  const fallback: MoveIdeaHint = {
    idea:
      lang === 'ru'
        ? 'Найди самый активный развивающий ход по плану этого дебюта.'
        : lang === 'uk'
          ? 'Знайди найактивніший розвивальний хід за планом цього дебюту.'
          : 'Find the most active developing move fitting this opening plan.',
    pieceNudge:
      lang === 'ru'
        ? 'Посмотри, куда лучше пойти подсвеченной фигурой.'
        : lang === 'uk'
          ? 'Подивись, куди краще піти підсвіченою фігурою.'
          : 'Look for the best square for the highlighted piece.',
  };

  if (!expectedUci || expectedUci.length < 4) return fallback;

  try {
    const chess = new Chess(fen);
    const from = expectedUci.slice(0, 2);
    const to = expectedUci.slice(2, 4);
    const promotion = expectedUci.length >= 5 ? expectedUci[4] : undefined;
    const move = chess.move({ from, to, promotion });
    if (!move) return fallback;

    const pieceWord = PIECE_NAMES[lang][move.piece] ?? '';
    const pieceNudge =
      lang === 'ru'
        ? `Попробуй найти лучший ход подсвеченной фигурой (${pieceWord}).`
        : lang === 'uk'
          ? `Спробуй знайти найкращий хід підсвіченою фігурою (${pieceWord}).`
          : `Find the strongest move with the highlighted ${pieceWord}.`;

    const isCastling = move.flags.includes('k') || move.flags.includes('q');
    const isCapture = Boolean(move.captured);
    const givesCheck = chess.inCheck();
    const fromRank = Number(from[1]);
    const isBackRank = (move.color === 'w' && fromRank === 1) || (move.color === 'b' && fromRank === 8);

    // 1. Castling
    if (isCastling) {
      return {
        idea:
          lang === 'ru'
            ? 'Убери короля в безопасность и подключи ладью к игре.'
            : lang === 'uk'
              ? 'Сховай короля в безпеку та підключи туру до гри.'
              : 'Tuck your king to safety and bring the rook into play.',
        pieceNudge,
      };
    }

    // 2. Check / forcing attack
    if (givesCheck) {
      return {
        idea:
          lang === 'ru'
            ? 'Сделай форсирующий ход с шахом — перехвати инициативу.'
            : lang === 'uk'
              ? 'Зроби форсуючий хід із шахом — перехопи ініціативу.'
              : 'Deliver a forcing check to seize the initiative with tempo.',
        pieceNudge,
      };
    }

    // 3. Captures
    if (isCapture) {
      if (move.piece === 'p' && EXTENDED_CENTER.has(to)) {
        return {
          idea:
            lang === 'ru'
              ? 'Вскрой центр разменом пешки и открой линии фигурам.'
              : lang === 'uk'
                ? 'Розкрий центр розміном пішака й відкрий лінії фігурам.'
                : 'Capture in the center to open lines for your pieces.',
          pieceNudge,
        };
      }
      return {
        idea:
          lang === 'ru'
            ? 'Отыграй материал или разменяй активную фигуру соперника.'
            : lang === 'uk'
              ? 'Відіграй матеріал або розміняй активну фігуру суперника.'
              : 'Recapture material or trade off an active opponent piece.',
        pieceNudge,
      };
    }

    // 4. Pawn moves
    if (move.piece === 'p') {
      // Check if the moved pawn is immediately attackable (gambit / central strike!)
      const oppReplies = chess.moves({ verbose: true });
      const pawnOffered = oppReplies.some((m) => m.to === to && m.captured === 'p');

      if (pawnOffered && (to === 'f4' || to === 'b4' || to === 'c4' || to === 'd4' || to === 'd5' || to === 'c5')) {
        return {
          idea:
            lang === 'ru'
              ? 'Подорви центр соперника или предложи острую гамбитную борьбу ради темпа.'
              : lang === 'uk'
                ? 'Підірви центр суперника або запропонуй гостру гамбітну гру заради темпу.'
                : 'Challenge the center immediately or offer a sharp gambit for tempo.',
          pieceNudge,
        };
      }

      if (CENTER_SQUARES.has(to)) {
        return {
          idea:
            lang === 'ru'
              ? 'Захвати центр пешкой и открой дороги для своих фигур.'
              : lang === 'uk'
                ? 'Захопи центр пішаком і відкрий дороги для своїх фігур.'
                : 'Claim central space with a pawn and open diagonals for your pieces.',
          pieceNudge,
        };
      }

      if (to === 'g3' || to === 'b3' || to === 'g6' || to === 'b6') {
        return {
          idea:
            lang === 'ru'
              ? 'Подготовь фланговое фианкетто для слона на большую диагональ.'
              : lang === 'uk'
                ? 'Підготуй флангове фіанкетто для слона на велику діагональ.'
                : 'Prepare to fianchetto your bishop onto the long diagonal.',
          pieceNudge,
        };
      }

      if (FLANK_PROPHYLAXIS.has(to)) {
        return {
          idea:
            lang === 'ru'
              ? 'Сделай полезный профилактический ход пешкой на фланге (отгони или не пусти фигуру соперника).'
              : lang === 'uk'
                ? 'Зроби корисний профілактичний хід пішаком на фланзі (віджени або не пусти фігуру суперника).'
                : 'Play a prophylactic flank pawn move to keep enemy pieces out or push one back.',
          pieceNudge,
        };
      }

      return {
        idea:
          lang === 'ru'
            ? 'Укрепи пешечную структуру и подготовь плавное развитие фигур.'
            : lang === 'uk'
              ? 'Зміцни пішакову структуру та підготуй плавний розвиток фігур.'
              : 'Support your pawn structure and prepare smooth piece development.',
        pieceNudge,
      };
    }

    // 5. Knight development / jumps
    if (move.piece === 'n') {
      if (isBackRank) {
        return {
          idea:
            lang === 'ru'
              ? 'Выведи лёгкую фигуру ближе к центру — борись за ключевые центральные поля.'
              : lang === 'uk'
                ? 'Виведи легку фігуру ближче до центру — борись за ключові центральні поля.'
                : 'Develop a minor piece toward the center to fight for key central squares.',
          pieceNudge,
        };
      }
      return {
        idea:
          lang === 'ru'
            ? 'Переведи фигуру на более активную стоянку с давлением на позицию соперника.'
            : lang === 'uk'
              ? 'Переведи фігуру на активнішу стоянку з тиском на позицію суперника.'
              : 'Reposition an active piece to increase pressure on the opponent.',
        pieceNudge,
      };
    }

    // 6. Bishop development
    if (move.piece === 'b') {
      if (FIANCHETTO_SQUARES.has(to)) {
        return {
          idea:
            lang === 'ru'
              ? 'Заверши фианкетто — поставь дальнобойную фигуру на большую диагональ.'
              : lang === 'uk'
                ? 'Заверши фіанкетто — постав далекобійну фігуру на велику діагональ.'
                : 'Complete the fianchetto to control the long diagonal.',
          pieceNudge,
        };
      }
      return {
        idea:
          lang === 'ru'
            ? 'Выведи фигуру на активную диагональ и приблизь рокировку.'
            : lang === 'uk'
              ? 'Виведи фігуру на активну діагональ і наблизь рокірування.'
              : 'Activate a piece along an open diagonal and clear the way to castle.',
        pieceNudge,
      };
    }

    // 7. Queen / Rook / King
    if (move.piece === 'q' || move.piece === 'r') {
      return {
        idea:
          lang === 'ru'
            ? 'Подключи тяжёлую фигуру к борьбе за открытую линию или защиту центра.'
            : lang === 'uk'
              ? 'Підключи важку фігуру до боротьби за відкриту лінію або захист центру.'
              : 'Bring a heavy piece into the fight for an open file or central control.',
        pieceNudge,
      };
    }

    return fallback;
  } catch {
    return fallback;
  }
}
