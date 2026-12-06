import { Chess, type Square } from 'chess.js';
import type { Lang } from '../types/chess';

const CENTER_SQUARES = new Set(['d4', 'e4', 'd5', 'e5']);
const EXTENDED_CENTER = new Set(['c4', 'c5', 'd4', 'e4', 'd5', 'e5', 'f4', 'f5']);
const FIANCHETTO_SQUARES = new Set(['g2', 'b2', 'g7', 'b7']);
const FLANK_PROPHYLAXIS = new Set(['a3', 'h3', 'a6', 'h6']);

const PIECE_INST: Record<Lang, Record<string, string>> = {
  ru: { p: 'пешкой', n: 'конём', b: 'слоном', r: 'ладьёй', q: 'ферзём', k: 'королём' },
  uk: { p: 'пішаком', n: 'конем', b: 'слоном', r: 'турою', q: 'ферзем', k: 'королем' },
  en: { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' },
};

const PIECE_ACC: Record<Lang, Record<string, string>> = {
  ru: { p: 'пешку', n: 'коня', b: 'слона', r: 'ладью', q: 'ферзя', k: 'короля' },
  uk: { p: 'пішака', n: 'коня', b: 'слона', r: 'туру', q: 'ферзя', k: 'короля' },
  en: { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' },
};

export interface MoveIdeaHint {
  /** Level 0 concrete strategic clue — explains WHY this move fits the position/variation */
  idea: string;
  /** Level 1 piece nudge — names which piece to move (paired with highlighting its square) */
  pieceNudge: string;
  /** True when this move is part of the opening/variation entry setup */
  isEntryMove?: boolean;
  /** UCI move for visual MoveChipCard rendering on entry steps */
  entryUci?: string;
  /** SAN label for entry step */
  entrySan?: string;
}

export interface MoveHintOptions {
  /** Whether this move is part of entering the selected opening/variation */
  isEntryStep?: boolean;
  /** Localized name of the chosen variation (shown on entry steps so user learns how to reach it!) */
  variationLabel?: string;
  /** Opponent's immediately preceding move SAN (e.g. "c5") */
  prevOpponentSan?: string;
}

/**
 * Generates concrete, position-aware strategic hints directly from board geometry via chess.js:
 *  - On variation entry moves: explicitly explains how to steer into the chosen opening/variation.
 *  - On tactical/positional moves: detects if opponent is attacking one of our pieces/pawns
 *    and whether expectedUci defends it with a pawn vs piece (e.g. 4. c3 defending d4 against 3...c5!),
 *    so the player gets a genuinely solvable chess clue instead of blind guessing!
 */
export function buildMoveIdeaHint(
  fen: string,
  expectedUci: string,
  lang: Lang,
  options: MoveHintOptions = {},
): MoveIdeaHint {
  const { isEntryStep = false, variationLabel, prevOpponentSan } = options;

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
    isEntryMove: isEntryStep,
  };

  if (!expectedUci || expectedUci.length < 4) return fallback;

  try {
    const before = new Chess(fen);
    const from = expectedUci.slice(0, 2) as Square;
    const to = expectedUci.slice(2, 4) as Square;
    const promotion = expectedUci.length >= 5 ? expectedUci[4] : undefined;

    const moverColor = before.turn();
    const oppColor = moverColor === 'w' ? 'b' : 'w';

    // Detect our pieces/pawns currently attacked by opponent BEFORE our move
    const attackedFriendlies: Array<{ sq: Square; type: string }> = [];
    for (const row of before.board()) {
      for (const cell of row) {
        if (cell && cell.color === moverColor && cell.type !== 'k') {
          if (before.isAttacked(cell.square, oppColor)) {
            attackedFriendlies.push({ sq: cell.square, type: cell.type });
          }
        }
      }
    }

    const after = new Chess(fen);
    const move = after.move({ from, to, promotion });
    if (!move) return fallback;

    const pieceWord = PIECE_INST[lang][move.piece] ?? '';
    const pieceNudge =
      lang === 'ru'
        ? `Попробуй найти лучший ход подсвеченной фигурой (${pieceWord}).`
        : lang === 'uk'
          ? `Спробуй знайти найкращий хід підсвіченою фігурою (${pieceWord}).`
          : `Find the strongest move with the highlighted ${pieceWord}.`;

    const isCastling = move.flags.includes('k') || move.flags.includes('q');
    const isCapture = Boolean(move.captured);
    const givesCheck = after.inCheck();
    const fromRank = Number(from[1]);
    const isBackRank = (move.color === 'w' && fromRank === 1) || (move.color === 'b' && fromRank === 8);

    // 0. Variation entry setup move: clean human wording (paired with clickable visual MoveChipCard!)
    if (isEntryStep && variationLabel) {
      let entryAction: string;
      if (isCastling) {
        entryAction =
          lang === 'ru'
            ? `Вход в «${variationLabel}»: сделай рокировку по стартовой схеме.`
            : lang === 'uk'
              ? `Вхід у «${variationLabel}»: зроби рокірування за стартовою схемою.`
              : `Entering ${variationLabel}: castle to complete the opening setup.`;
      } else if (isCapture) {
        entryAction =
          lang === 'ru'
            ? `Вход в «${variationLabel}»: забери фигуру, переходя в схему этого варианта.`
            : lang === 'uk'
              ? `Вхід у «${variationLabel}»: забери фігуру, переходячи до схеми цього варіанта.`
              : `Entering ${variationLabel}: make the capture to enter this variation.`;
      } else if (move.piece === 'p') {
        entryAction =
          lang === 'ru'
            ? `Вход в «${variationLabel}»: продвинь пешку по стартовой схеме варианта.`
            : lang === 'uk'
              ? `Вхід у «${variationLabel}»: просунь пішака за стартовою схемою варіанта.`
              : `Entering ${variationLabel}: advance the pawn along the starting setup.`;
      } else {
        entryAction =
          lang === 'ru'
            ? `Вход в «${variationLabel}»: выведи фигуру по стартовой схеме варианта.`
            : lang === 'uk'
              ? `Вхід у «${variationLabel}»: виведи фігуру за стартовою схемою варіанта.`
              : `Entering ${variationLabel}: develop the piece along the starting setup.`;
      }

      return {
        idea: entryAction,
        pieceNudge,
        isEntryMove: true,
        entryUci: expectedUci,
        entrySan: move.san,
      };
    }

    // 1. Castling
    if (isCastling) {
      return {
        idea:
          lang === 'ru'
            ? 'Убери короля в безопасность (рокировка) и подключи ладью к игре.'
            : lang === 'uk'
              ? 'Сховай короля в безпеку (рокірування) та підключи туру до гри.'
              : 'Castle to tuck your king to safety and activate the rook.',
        pieceNudge,
      };
    }

    // 2. Check / forcing attack
    if (givesCheck) {
      return {
        idea:
          lang === 'ru'
            ? 'Сделай форсирующий ход с шахом — перехвати инициативу с темпом.'
            : lang === 'uk'
              ? 'Зроби форсуючий хід із шахом — перехопи ініціативу з темпом.'
              : 'Deliver a forcing check to seize the initiative with tempo.',
        pieceNudge,
      };
    }

    // 3. Defending an attacked central pawn/piece specifically (e.g., 4. c3 defending d4 against 3...c5!)
    if (!isCapture && attackedFriendlies.length > 0) {
      // Was the attacked piece itself moved to safety?
      if (attackedFriendlies.some((f) => f.sq === from)) {
        const movedName = PIECE_ACC[lang][move.piece] ?? '';
        return {
          idea:
            lang === 'ru'
              ? `Уведи атакованную фигуру (${movedName}) из-под боя на активное поле.`
              : lang === 'uk'
                ? `Відведи атаковану фігуру (${movedName}) з-під бою на активне поле.`
                : `Move your attacked ${movedName} to safety on an active square.`,
          pieceNudge,
        };
      }

      // Check if the destination square `to` now defends any attacked friendly (preferring central squares)
      const sortedAttacked = [...attackedFriendlies].sort(
        (a, b) => (CENTER_SQUARES.has(b.sq) ? 1 : 0) - (CENTER_SQUARES.has(a.sq) ? 1 : 0),
      );
      const defendedTarget = sortedAttacked.find((f) => after.attackers(f.sq, moverColor).includes(to));

      if (defendedTarget) {
        const targetLabel = `${PIECE_ACC[lang][defendedTarget.type]} ${defendedTarget.sq}`;
        const oppRef = prevOpponentSan
          ? lang === 'ru'
            ? ` после ${prevOpponentSan}`
            : lang === 'uk'
              ? ` після ${prevOpponentSan}`
              : ` after ${prevOpponentSan}`
          : '';
        const pronounRu = defendedTarget.type === 'p' || defendedTarget.type === 'r' ? 'её' : 'его';
        const pronounUk = defendedTarget.type === 'r' ? 'її' : 'його';
        const isCentralPawn = CENTER_SQUARES.has(defendedTarget.sq) && defendedTarget.type === 'p';

        return {
          idea: isCentralPawn
            ? lang === 'ru'
              ? `Соперник атакует ${targetLabel}${oppRef} — укрепи ${pronounRu} ${pieceWord}, сохранив крепкий центр.`
              : lang === 'uk'
                ? `Суперник атакує ${targetLabel}${oppRef} — зміцни ${pronounUk} ${pieceWord}, зберігши міцний центр.`
                : `Opponent attacks your ${targetLabel}${oppRef} — reinforce it with a ${pieceWord} to hold the center.`
            : lang === 'ru'
              ? `Соперник атакует ${targetLabel}${oppRef} — защити ${pronounRu} ${pieceWord}.`
              : lang === 'uk'
                ? `Суперник атакує ${targetLabel}${oppRef} — захисти ${pronounUk} ${pieceWord}.`
                : `Opponent attacks your ${targetLabel}${oppRef} — defend it with a ${pieceWord}.`,
          pieceNudge,
        };
      }
    }

    // 4. Captures
    if (isCapture) {
      if (move.piece === 'p' && EXTENDED_CENTER.has(to)) {
        return {
          idea:
            lang === 'ru'
              ? 'Вскрой центр разменом пешки и открой линии своим фигурам.'
              : lang === 'uk'
                ? 'Розкрий центр розміном пішака й відкрий лінії своїм фігурам.'
                : 'Capture in the center to open lines for your pieces.',
          pieceNudge,
        };
      }
      return {
        idea:
          lang === 'ru'
            ? `Отыграй материал или разменяй активную фигуру соперника ${pieceWord}.`
            : lang === 'uk'
              ? `Відіграй матеріал або розміняй активну фігуру суперника ${pieceWord}.`
              : `Recapture material or trade off an active opponent piece with your ${pieceWord}.`,
        pieceNudge,
      };
    }

    // 5. Pawn moves
    if (move.piece === 'p') {
      const oppReplies = after.moves({ verbose: true });
      const pawnOffered = oppReplies.some((m) => m.to === to && m.captured === 'p');

      if (pawnOffered && (to === 'f4' || to === 'b4' || to === 'c4' || to === 'd4' || to === 'd5' || to === 'c5')) {
        return {
          idea:
            lang === 'ru'
              ? 'Подорви центр соперника пешкой или предложи острую гамбитную борьбу ради темпа.'
              : lang === 'uk'
                ? 'Підірви центр суперника пішаком або запропонуй гостру гамбітну гру заради темпу.'
                : 'Challenge the enemy center with a pawn strike or sharp gambit for tempo.',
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
              ? 'Сделай профилактический ход крайней пешкой (отгони или не пусти фигуру соперника).'
              : lang === 'uk'
                ? 'Зроби профілактичний хід крайнім пішаком (віджени або не пусти фігуру суперника).'
                : 'Play a prophylactic flank pawn move to keep enemy pieces out or push one back.',
          pieceNudge,
        };
      }

      return {
        idea:
          lang === 'ru'
            ? 'Укрепи пешечную цепь пешкой и подготовь плавное развитие фигур.'
            : lang === 'uk'
              ? 'Зміцни пішаковий ланцюг пішаком і підготуй плавний розвиток фігур.'
              : 'Support your pawn chain with a pawn move and prepare smooth development.',
        pieceNudge,
      };
    }

    // 6. Knight development / jumps
    if (move.piece === 'n') {
      if (isBackRank) {
        return {
          idea:
            lang === 'ru'
              ? 'Выведи коня ближе к центру — борись за ключевые центральные поля.'
              : lang === 'uk'
                ? 'Виведи коня ближче до центру — борись за ключові центральні поля.'
                : 'Develop a knight toward the center to fight for key central squares.',
          pieceNudge,
        };
      }
      return {
        idea:
          lang === 'ru'
            ? 'Переведи коня на более активную стоянку с давлением на позицию соперника.'
            : lang === 'uk'
              ? 'Переведи коня на активнішу стоянку з тиском на позицію суперника.'
              : 'Reposition your knight to increase pressure on the opponent.',
        pieceNudge,
      };
    }

    // 7. Bishop development
    if (move.piece === 'b') {
      if (FIANCHETTO_SQUARES.has(to)) {
        return {
          idea:
            lang === 'ru'
              ? 'Заверши фианкетто — поставь слона на большую диагональ.'
              : lang === 'uk'
                ? 'Заверши фіанкетто — постав слона на велику діагональ.'
                : 'Complete the fianchetto to control the long diagonal.',
          pieceNudge,
        };
      }
      return {
        idea:
          lang === 'ru'
            ? 'Выведи слона на активную диагональ и приблизь рокировку.'
            : lang === 'uk'
              ? 'Виведи слона на активну діагональ і наблизь рокірування.'
              : 'Activate your bishop along an open diagonal and clear the way to castle.',
        pieceNudge,
      };
    }

    // 8. Queen / Rook
    if (move.piece === 'q' || move.piece === 'r') {
      return {
        idea:
          lang === 'ru'
            ? `Подключи ${PIECE_ACC[lang][move.piece]} к борьбе за открытую линию или давление на центр.`
            : lang === 'uk'
              ? `Підключи ${PIECE_ACC[lang][move.piece]} до боротьби за відкриту лінію або тиск на центр.`
              : `Bring your ${PIECE_ACC[lang][move.piece]} into the fight for an open file or central pressure.`,
        pieceNudge,
      };
    }

    return fallback;
  } catch {
    return fallback;
  }
}
