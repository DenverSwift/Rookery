import { Chess } from 'chess.js';
import { TRANSLATIONS } from '../i18n/translations';
import { uciToSan } from '../utils/chessHelpers';
import type { CoachFeedback, EngineEval, Lang, MoveRating } from '../types/chess';

const PIECE_VALUES: Record<string, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };

function countMaterial(fen: string): { white: number; black: number } {
  const boardPart = fen.split(' ')[0] || '';
  let white = 0;
  let black = 0;
  for (const ch of boardPart) {
    const low = ch.toLowerCase();
    if (low in PIECE_VALUES) {
      if (ch === ch.toUpperCase()) white += PIECE_VALUES[low];
      else black += PIECE_VALUES[low];
    }
  }
  return { white, black };
}

function isCentralSquare(sq: string): boolean {
  return sq === 'd4' || sq === 'e4' || sq === 'd5' || sq === 'e5';
}

export function buildRuleCoachFeedback(params: {
  lang: Lang;
  rating: MoveRating;
  fenBefore: string;
  fenAfter: string;
  playedSan: string;
  playedUci: string;
  beforeEval: EngineEval | null;
  afterEval: EngineEval | null;
  variationLabel?: string;
}): CoachFeedback {
  const { lang, rating, fenBefore, fenAfter, playedSan, playedUci, beforeEval, afterEval, variationLabel } = params;
  const ratingTitle = TRANSLATIONS[lang].ratings[rating];
  const headline = `${playedSan} — ${ratingTitle}`;

  const bestUci = beforeEval?.bestMoveUci || null;
  const bestSan = bestUci ? uciToSan(fenBefore, bestUci) : null;
  const toSq = playedUci.slice(2, 4);

  const isCastle = playedSan === 'O-O' || playedSan === 'O-O-O';
  const isCheck = playedSan.includes('+') || playedSan.includes('#');
  const isCapture = playedSan.includes('x');
  const replyUci = afterEval?.bestMoveUci || '';
  const replySan = replyUci ? uciToSan(fenAfter, replyUci) : null;

  const matBefore = countMaterial(fenBefore);
  const matAfter = countMaterial(fenAfter);
  const netMatShift = Math.abs((matAfter.white - matAfter.black) - (matBefore.white - matBefore.black));

  let afterChess: Chess | null = null;
  try {
    afterChess = new Chess(fenAfter);
  } catch {
    afterChess = null;
  }

  let message = '';

  if (rating === 'book') {
    if (variationLabel) {
      message =
        lang === 'ru'
          ? `Классическая теория: ветка «${variationLabel}».`
          : lang === 'uk'
            ? `Класична теорія: гілка «${variationLabel}».`
            : `Mainline theory: ${variationLabel}.`;
    } else {
      message =
        lang === 'ru'
          ? 'Проверенный теоретический ход — держишь правильный порядок.'
          : lang === 'uk'
            ? 'Перевірений теоретичний хід — правильний порядок ходів.'
            : 'Solid book move — staying right on theory.';
    }
  } else if (rating === 'brilliant' || rating === 'great') {
    message =
      lang === 'ru'
        ? 'Сильнейший тактический ресурс — перехватываешь инициативу!'
        : lang === 'uk'
          ? 'Найсильніший тактичний ресурс — перехоплюєш ініціативу!'
          : 'Sharp tactical resource — seizing the initiative!';
  } else if (rating === 'best' || rating === 'good') {
    if (isCastle) {
      message =
        lang === 'ru'
          ? 'Отлично — король в безопасности, ладья входит в игру.'
          : lang === 'uk'
            ? 'Чудово — король у безпеці, тура виходить у гру.'
            : 'Great — king tucked safely away and rook activated.';
    } else if (isCheck) {
      message =
        lang === 'ru'
          ? 'Активный шах с темпом — заставляешь соперника защищаться.'
          : lang === 'uk'
            ? 'Активний шах із темпом — змушуєш суперника захищатися.'
            : 'Active check with tempo, putting pressure on the opponent.';
    } else if (isCentralSquare(toSq)) {
      message =
        lang === 'ru'
          ? 'Сильный захват центра — фигуры получают максимум пространства.'
          : lang === 'uk'
            ? 'Сильне захоплення центру — фігури отримують максимум простору.'
            : 'Strong central control, giving your pieces room to operate.';
    } else if (isCapture && netMatShift >= 1) {
      message =
        lang === 'ru'
          ? 'Чёткое взятие, сохраняющее перевес в позиции.'
          : lang === 'uk'
            ? 'Чітке взяття, що зберігає перевагу в позиції.'
            : 'Clean capture that keeps your position on top.';
    } else {
      message =
        lang === 'ru'
          ? 'Гармоничный ход — позиция остаётся крепкой и активной.'
          : lang === 'uk'
            ? 'Гармонійний хід — позиція лишається міцною та активною.'
            : 'Harmonious move keeping your position active and solid.';
    }
  } else {
    // inaccuracy / mistake / blunder
    if (afterChess?.isCheckmate()) {
      message =
        lang === 'ru'
          ? 'Мат на доске!'
          : lang === 'uk'
            ? 'Мат на дошці!'
            : 'Checkmate on the board!';
    } else if (afterEval?.mate !== null && afterEval?.mate !== undefined) {
      message =
        lang === 'ru'
          ? `Опасно — соперник получает форсированный мат${bestSan ? `. Сильнее было ${bestSan}.` : '.'}`
          : lang === 'uk'
            ? `Небезпечно — суперник отримує форсований мат${bestSan ? `. Сильніше було ${bestSan}.` : '.'}`
            : `Watch out — this allows a forced mate${bestSan ? `. ${bestSan} was much better.` : '.'}`;
    } else if (replySan && replySan.includes('x')) {
      message =
        lang === 'ru'
          ? `Подставляешь материал под ${replySan}${bestSan ? ` — лучше было ${bestSan}.` : '.'}`
          : lang === 'uk'
            ? `Підставляєш матеріал під ${replySan}${bestSan ? ` — краще було ${bestSan}.` : '.'}`
            : `Drops material to ${replySan}${bestSan ? ` — ${bestSan} kept things safe.` : '.'}`;
    } else if (replySan) {
      message =
        lang === 'ru'
          ? `Соперник сразу перехватывает инициативу ходом ${replySan}${bestSan ? `. Сильнее: ${bestSan}.` : '.'}`
          : lang === 'uk'
            ? `Суперник одразу перехоплює ініціативу ходом ${replySan}${bestSan ? `. Сильніше: ${bestSan}.` : '.'}`
            : `Lets the opponent strike back with ${replySan}${bestSan ? `. Better was ${bestSan}.` : '.'}`;
    } else {
      message =
        lang === 'ru'
          ? bestSan
            ? `Отдаёт инициативу — здесь точнее ${bestSan}.`
            : 'Не самый точный ход — отдаёшь часть перевеса.'
          : lang === 'uk'
            ? bestSan
              ? `Віддає ініціативу — тут точніше ${bestSan}.`
              : 'Не найточніший хід — віддаєш частину переваги.'
            : bestSan
              ? `Gives up initiative — ${bestSan} was more accurate.`
              : 'Slightly inaccurate — gives away some advantage.';
    }
  }

  return {
    rating,
    playedSan,
    bestSan,
    bestUci,
    evalAfter: afterEval,
    headline,
    message,
  };
}
