import { Chess } from 'chess.js';
import { TRANSLATIONS } from '../i18n/translations';
import { useAppStore } from '../store/useAppStore';
import { uciToSan } from '../utils/chessHelpers';
import type { CoachFeedback, CoachId, EngineEval, Lang, MoveRating } from '../types/chess';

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
  coachId?: CoachId;
  rating: MoveRating;
  fenBefore: string;
  fenAfter: string;
  playedSan: string;
  playedUci: string;
  beforeEval: EngineEval | null;
  afterEval: EngineEval | null;
  variationLabel?: string;
}): CoachFeedback {
  const {
    lang,
    coachId = useAppStore.getState().coachId,
    rating,
    fenBefore,
    fenAfter,
    playedSan,
    playedUci,
    beforeEval,
    afterEval,
    variationLabel,
  } = params;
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
  const netMatShift = Math.abs(matAfter.white - matAfter.black - (matBefore.white - matBefore.black));

  let afterChess: Chess | null = null;
  try {
    afterChess = new Chess(fenAfter);
  } catch {
    afterChess = null;
  }

  let message = '';

  if (coachId === 'borg') {
    if (rating === 'book') {
      message = variationLabel
        ? lang === 'ru'
          ? `Древний камень! Знакомая тропа «${variationLabel}» — Борг знать её!`
          : lang === 'uk'
            ? `Давній камінь! Знайома стежка «${variationLabel}» — Борг знає її!`
            : `Ancient rock! Known path "${variationLabel}" — Borg know this!`
        : lang === 'ru'
          ? 'Умный ход из большая книга племени! Хорошо идти!'
          : lang === 'uk'
            ? 'Розумний хід із великої книги племені! Добре йдеш!'
            : 'Smart move from big tribe book! Good walk!';
    } else if (rating === 'brilliant' || rating === 'great') {
      message =
        lang === 'ru'
          ? 'ОООО! БОЛЬШОЙ УДАР ДУБИНА! Враг не понимать, что случиться!'
          : lang === 'uk'
            ? 'ОООО! ВЕЛИКИЙ УДАР ДУБИНОЮ! Ворог не розуміє, що сталося!'
            : 'OOOO! BIG CLUB BONK! Enemy brain explode!';
    } else if (rating === 'best' || rating === 'excellent' || rating === 'good') {
      if (isCastle) {
        message =
          lang === 'ru'
            ? 'Король спрятаться в тёплая пещера! Башня выходить на охота!'
            : lang === 'uk'
              ? 'Король сховався в теплу печеру! Башта виходить на полювання!'
              : 'King hide in warm cave! Tower come out to hunt!';
      } else if (isCheck) {
        message =
          lang === 'ru'
            ? 'Ты тыкать вражеский король палка! Враг бегать и пугаться!'
            : lang === 'uk'
              ? 'Ти тицяєш ворожого короля палицею! Ворог бігає й лякається!'
              : 'You poke enemy king with stick! Enemy run scared!';
      } else if (isCentralSquare(toSq)) {
        message =
          lang === 'ru'
            ? 'Середина земля — твоя! Все твои звери теперь сильные!'
            : lang === 'uk'
              ? 'Середина землі — твоя! Усі твої звірі тепер сильні!'
              : 'Middle dirt yours now! All your beasts strong!';
      } else if (isCapture && netMatShift >= 1) {
        message =
          lang === 'ru'
            ? 'Хрум! Ты съесть кусок врага! Борг хлопать ладоши!'
            : lang === 'uk'
              ? 'Хрум! Ти з’їв фігуру ворога! Борг плескає в долоні!'
              : 'Chomp! You eat enemy piece! Borg clap hands!';
      } else {
        message =
          lang === 'ru'
            ? 'Хороший камень! Всё крепко стоять, враг грустить.'
            : lang === 'uk'
              ? 'Гарний хід! Усе міцно стоїть, ворог сумує.'
              : 'Good rock! Everything stand strong, enemy sad.';
      }
    } else if (afterChess?.isCheckmate()) {
      message =
        lang === 'ru'
          ? 'МАТ! Охота закончена, ты победить!'
          : lang === 'uk'
            ? 'МАТ! Полювання завершено, ти переміг!'
            : 'MATE! Hunt over, you win!';
    } else if (afterEval?.mate !== null && afterEval?.mate !== undefined) {
      message =
        lang === 'ru'
          ? `АЙ-АЙ! Враг сейчас поймать твой король!${bestSan ? ` Надо было двигать ${bestSan}!` : ''}`
          : lang === 'uk'
            ? `АЙ-АЙ! Ворог зараз зловить твого короля!${bestSan ? ` Треба було ходити ${bestSan}!` : ''}`
            : `UH-OH! Enemy catch your king fast!${bestSan ? ` Move ${bestSan} instead!` : ''}`;
    } else if (replySan && replySan.includes('x')) {
      message =
        lang === 'ru'
          ? `Ой! Ты подарить фигура под ${replySan}!${bestSan ? ` Лучше было ${bestSan}!` : ''}`
          : lang === 'uk'
            ? `Ой! Ти подарував фігуру під ${replySan}!${bestSan ? ` Краще було ${bestSan}!` : ''}`
            : `Oops! You gift piece to ${replySan}!${bestSan ? ` Better rock was ${bestSan}!` : ''}`;
    } else {
      message =
        lang === 'ru'
          ? bestSan
            ? `Борг чесать голова — враг радоваться. Сильнее камень: ${bestSan}!`
            : 'Ой, чуть кривой шаг — отдаёшь сила врагу.'
          : lang === 'uk'
            ? bestSan
              ? `Борг чухає голову — ворог радіє. Сильніший хід: ${bestSan}!`
              : 'Ой, кривий крок — віддаєш силу ворогу.'
            : bestSan
              ? `Borg scratch head — enemy happy. Stronger rock: ${bestSan}!`
              : 'Oops, crooked step — enemy get stronger.';
    }
  } else if (coachId === 'lera') {
    if (rating === 'book') {
      message = variationLabel
        ? lang === 'ru'
          ? `О, прям по учебнику — ветка «${variationLabel}»! Мама бы гордилась.`
          : lang === 'uk'
            ? `О, прям за підручником — гілка «${variationLabel}»! Мама б пишалась.`
            : `Right out of the book — ${variationLabel}! Mom would be so proud.`
        : lang === 'ru'
          ? 'Чёткий книжный ход! Видишь, не зря я с тобой час сижу.'
          : lang === 'uk'
            ? 'Чіткий книжковий хід! Бачиш, не дарма я з тобою сиджу.'
            : 'Clean book move! See, worth every minute of our paid hangout.';
    } else if (rating === 'brilliant' || rating === 'great') {
      message =
        lang === 'ru'
          ? 'ВАУ, ты где этому научился?! Реально мощный удар, я даже бутерброд уронила!'
          : lang === 'uk'
            ? 'ВАУ, де ти цього навчився?! Реально потужний удар!'
            : 'WHOA, where did you learn that?! Actual genius tactic!';
    } else if (rating === 'best' || rating === 'excellent' || rating === 'good') {
      if (isCastle) {
        message =
          lang === 'ru'
            ? 'Король в домике, ладья на свободе — уютно, мне нравится!'
            : lang === 'uk'
              ? 'Король у будиночку, тура на волі — затишно, мені подобається!'
              : 'King tucked in cozy, rook awake — love that!';
      } else if (isCheck) {
        message =
          lang === 'ru'
            ? 'Оп, шах! Пусть соперник теперь дёргается, а не ты.'
            : lang === 'uk'
              ? 'Оп, шах! Хай суперник тепер нервує, а не ти.'
              : 'Boom, check! Make them sweat for once.';
      } else if (isCentralSquare(toSq)) {
        message =
          lang === 'ru'
            ? 'Забрал центр как босс — теперь твоим фигурам вообще просторно.'
            : lang === 'uk'
              ? 'Забрав центр як бос — тепер твоїм фігурам просторо.'
              : 'Owned the center like a boss — tons of room now.';
      } else {
        message =
          lang === 'ru'
            ? 'Красавчик, ровный ход! Ещё пара таких — и можно идти залипать в мемы.'
            : lang === 'uk'
              ? 'Красунчик, рівний хід! Ще пара таких — і можна йти дивитись меми.'
              : 'Nice solid move! A few more like that and we’re officially done.';
      }
    } else if (afterChess?.isCheckmate()) {
      message =
        lang === 'ru'
          ? 'Всё, мат! Красиво закрыли партию!'
          : lang === 'uk'
            ? 'Усе, мат! Красиво закрили партію!'
            : 'Checkmate! Clean finish!';
    } else if (afterEval?.mate !== null && afterEval?.mate !== undefined) {
      message =
        lang === 'ru'
          ? `Эээ… тебя сейчас заматуют вообще-то!${bestSan ? ` Давай лучше ${bestSan}, спасай короля.` : ''}`
          : lang === 'uk'
            ? `Еее… тобі зараз поставлять мат!${bestSan ? ` Краще ${bestSan}, рятуй короля.` : ''}`
            : `Uhh… you’re walking straight into checkmate!${bestSan ? ` Play ${bestSan} instead!` : ''}`;
    } else if (replySan && replySan.includes('x')) {
      message =
        lang === 'ru'
          ? `Мне велели тебя хвалить, поэтому… смелый подарок под ${replySan}!${bestSan ? ` Но лучше было ${bestSan}.` : ''}`
          : lang === 'uk'
            ? `Мені казали тебе хвалити, тому… сміливий подарунок під ${replySan}!${bestSan ? ` Але краще ${bestSan}.` : ''}`
            : `I was told to be encouraging, so… bold gift to ${replySan}!${bestSan ? ` Still, ${bestSan} was way better.` : ''}`;
    } else {
      message =
        lang === 'ru'
          ? bestSan
            ? `Хм, чуть мимо — соперник перехватывает${replySan ? ` ходом ${replySan}` : ''}. Проще и сильнее: ${bestSan}.`
            : 'Чуть смазал ход — инициатива уползает к сопернику.'
          : lang === 'uk'
            ? bestSan
              ? `Хм, трохи повз — сильніше було ${bestSan}.`
              : 'Трохи змазав хід — ініціатива тікає.'
            : bestSan
              ? `Slightly off — ${bestSan} kept everything clean.`
              : 'A bit loose — lets them grab the initiative.';
    }
  } else if (coachId === 'flencher') {
    if (rating === 'book') {
      message = variationLabel
        ? lang === 'ru'
          ? `«${variationLabel}». Теория. Не жди похвалы за то, что выучил базовую строчку.`
          : lang === 'uk'
            ? `«${variationLabel}». Теорія. Не чекай оплесків за базову лінію.`
            : `${variationLabel}. Theory. Don’t expect applause for remembering basic notes.`
        : lang === 'ru'
          ? 'Книжный ход. Приемлемо. Держи темп.'
          : lang === 'uk'
            ? 'Книжковий хід. Прийнятно. Тримай темп.'
            : 'Book move. Acceptable. Keep the tempo.';
    } else if (rating === 'brilliant' || rating === 'great') {
      message =
        lang === 'ru'
          ? 'Вот ЭТО мой темп! Наконец-то ты включил голову!'
          : lang === 'uk'
            ? 'Ось ЦЕ мій темп! Нарешті ти ввімкнув голову!'
            : 'NOW that is my tempo! About time you woke up!';
    } else if (rating === 'best' || rating === 'excellent' || rating === 'good') {
      if (isCastle) {
        message =
          lang === 'ru'
            ? 'Рокировка вовремя. Хорошо — король не сдохнет в центре.'
            : lang === 'uk'
              ? 'Рокіровка вчасно. Добре — король не помре в центрі.'
              : 'Castled on time. Good — at least your king won’t die in the center.';
      } else if (isCheck) {
        message =
          lang === 'ru'
            ? 'Шах с темпом. Дави дальше, не сбавляй.'
            : lang === 'uk'
              ? 'Шах із темпом. Тисни далі, не збавляй.'
              : 'Check with tempo. Keep the pressure on.';
      } else {
        message =
          lang === 'ru'
            ? 'Приемлемо. Ты просто не облажался. Дальше.'
            : lang === 'uk'
              ? 'Прийнятно. Ти просто не схибив. Далі.'
              : 'Acceptable. You didn’t ruin it. Next move.';
      }
    } else if (afterChess?.isCheckmate()) {
      message =
        lang === 'ru'
          ? 'Мат. Вот так закрывают партию.'
          : lang === 'uk'
            ? 'Мат. Ось так закривають партію.'
            : 'Checkmate. That’s how you finish.';
    } else if (afterEval?.mate !== null && afterEval?.mate !== undefined) {
      message =
        lang === 'ru'
          ? `Ты серьёзно зевнул мат, блять?! У тебя глаза где?!${bestSan ? ` Надо было играть ${bestSan}!` : ''}`
          : lang === 'uk'
            ? `Ти серйозно зівнув мат?! Де твої очі?!${bestSan ? ` Треба було грати ${bestSan}!` : ''}`
            : `You seriously walked into checkmate?! Are you blind?!${bestSan ? ` ${bestSan} was right there!` : ''}`;
    } else if (replySan && replySan.includes('x')) {
      message =
        lang === 'ru'
          ? `Стоп! Ты нахуя подарил ему фигуру под ${replySan}?! Спешил или тормозил?!${bestSan ? ` Играй ${bestSan}, пока стул не полетел!` : ''}`
          : lang === 'uk'
            ? `Стоп! Навіщо ти подарував фігуру під ${replySan}?! Поспішав чи гальмував?!${bestSan ? ` Грай ${bestSan}!` : ''}`
            : `Stop! Why the hell did you hang material to ${replySan}?! Rushing or dragging?!${bestSan ? ` Play ${bestSan} before I throw a chair!` : ''}`;
    } else if (replySan) {
      message =
        lang === 'ru'
          ? `Не мой темп! Ты отдал инициативу под ${replySan}.${bestSan ? ` Надо было бить по темпу: ${bestSan}.` : ''}`
          : lang === 'uk'
            ? `Не мій темп! Віддав ініціативу під ${replySan}.${bestSan ? ` Треба було ${bestSan}.` : ''}`
            : `Not my tempo! You handed them ${replySan}.${bestSan ? ` ${bestSan} was the only real move.` : ''}`;
    } else {
      message =
        lang === 'ru'
          ? bestSan
            ? `Вялый, трусливый ход — потерял темп. Здесь надо играть ${bestSan}!`
            : 'Потерял темп. Думай головой, а не на автопилоте!'
          : lang === 'uk'
            ? bestSan
              ? `Млявий хід — втратив темп. Тут треба ${bestSan}!`
              : 'Втратив темп. Думай головою!'
            : bestSan
              ? `Sloppy and dragging — bled tempo. Play ${bestSan}!`
              : 'Dragging the tempo. Wake up!';
    }
  } else {
    // Mikhail (Default — Old-School Wise Coach)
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
    } else if (rating === 'best' || rating === 'excellent' || rating === 'good') {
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
      if (afterChess?.isCheckmate()) {
        message =
          lang === 'ru'
            ? 'Мат на доске!'
            : lang === 'uk'
              ? 'Мат на дошці!'
              : 'Checkmate on the board!';
      } else if (rating === 'miss') {
        message =
          lang === 'ru'
            ? bestSan
              ? `Упущен отличный тактический шанс! Ход ${bestSan} сразу давал решающий перевес.`
              : 'Упущена сильная тактическая возможность переломить позицию.'
            : lang === 'uk'
              ? bestSan
                ? `Упущено чудовий тактичний шанс! Хід ${bestSan} одразу давав вирішальну перевагу.`
                : 'Упущено сильну тактичну можливість переломити позицію.'
              : bestSan
                ? `Missed a golden opportunity! ${bestSan} immediately seized a winning advantage.`
                : 'Missed a decisive tactical opportunity to seize control.';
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
