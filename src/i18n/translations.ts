import type { Lang, MoveRating } from '../types/chess';

/**
 * Grammar-accurate count formatting for RU, UK, and EN.
 */
export function formatCountWord(lang: Lang, count: number, kind: 'variations' | 'lines'): string {
  const abs = Math.abs(count);
  const mod10 = abs % 10;
  const mod100 = abs % 100;

  if (lang === 'en') {
    if (kind === 'variations') return `${count} ${abs === 1 ? 'variation' : 'variations'}`;
    return `${count} ${abs === 1 ? 'line' : 'lines'}`;
  }

  const form =
    mod10 === 1 && mod100 !== 11
      ? 'one'
      : mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)
        ? 'few'
        : 'many';

  if (lang === 'uk') {
    if (kind === 'variations') {
      return `${count} ${form === 'one' ? 'варіація' : form === 'few' ? 'варіації' : 'варіацій'}`;
    }
    return `${count} ${form === 'one' ? 'лінія' : form === 'few' ? 'лінії' : 'ліній'}`;
  }

  // ru
  if (kind === 'variations') {
    return `${count} ${form === 'one' ? 'вариация' : form === 'few' ? 'вариации' : 'вариаций'}`;
  }
  return `${count} ${form === 'one' ? 'линия' : form === 'few' ? 'линии' : 'линий'}`;
}

export interface Translations {
  nav: {
    openings: string;
    explorer: string;
    trainer: string;
    puzzles: string;
    review: string;
  };
  header: {
    coachBtn: string;
  };
  library: {
    title: string;
    searchPlaceholder: string;
    all: string;
    featured: string;
    favourites: string;
    white: string;
    black: string;
    variations: string;
    explore: string;
    train: string;
    empty: string;
    clearFilters: string;
    showAll: string;
  };
  explorer: {
    variationsMode: string;
    inlineMode: string;
    backToVariations: string;
    trainBtn: string;
    showBest: string;
    savePuzzle: string;
    savedPuzzle: string;
    reset: string;
    flip: string;
    prev: string;
    next: string;
    yourMove: string;
    tempBranch: string;
    thinking: string;
    playOnBoard: string;
    allLines: string;
    pickVariation: string;
  };
  trainer: {
    title: string;
    learn: string;
    practice: string;
    sparring: string;
    dueNow: string;
    mastered: string;
    streak: string;
    pickOpening: string;
    yourTurn: string;
    opponentTurn: string;
    checkingMove: string;
    correct: string;
    tryAgain: string;
    retryMove: string;
    hint: string;
    hintPiece: string;
    hintMove: string;
    ideaTag: string;
    nextLine: string;
    lineComplete: string;
    recallNow: string;
    recallClean: string;
    restart: string;
    allCaughtUp: string;
    startFromLibrary: string;
    playForWhite: string;
    playForBlack: string;
    switchToBranch: string;
    showAnswer: string;
    opponentReplies: string;
    lineLabel: string;
    sparringClub: string;
    sparringTraps: string;
    sparringMaster: string;
    sparringBlunderAlert: string;
    sparringPunished: string;
    sparringContinue: string;
    sparringDone: string;
    sparringAccuracy: string;
    sparringNewGame: string;
    sparringIntro: string;
  };
  puzzles: {
    title: string;
    curated: string;
    saved: string;
    solvePrompt: string;
    solved: string;
    wrongMove: string;
    showHint: string;
    nextPuzzle: string;
    emptySaved: string;
    deletePuzzle: string;
    filterAll: string;
  };
  review: {
    title: string;
    phase2Tag: string;
    headline: string;
    chessCom: string;
    lichess: string;
    pgn: string;
    comingSoonNote: string;
    goToExplorer: string;
  };
  coachModal: {
    title: string;
    builtinTitle: string;
    builtinSub: string;
    byokTitle: string;
    byokSub: string;
    chatTitle: string;
    chatSub: string;
    apiKeyPlaceholder: string;
    providerLabel: string;
    copyPrompt: string;
    copied: string;
    done: string;
    noPositionYet: string;
  };
  ratings: Record<MoveRating, string>;
}

export const TRANSLATIONS: Record<Lang, Translations> = {
  ru: {
    nav: {
      openings: 'Дебюты',
      explorer: 'Дерево',
      trainer: 'Тренировка',
      puzzles: 'Задачки',
      review: 'Партии',
    },
    header: {
      coachBtn: 'ИИ-тренер',
    },
    library: {
      title: 'Дебюты',
      searchPlaceholder: 'Найти дебют или ход...',
      all: 'Все',
      featured: 'Популярные',
      favourites: 'Избранное',
      white: 'Белые',
      black: 'Чёрные',
      variations: 'вариаций',
      explore: 'Дерево',
      train: 'Учить',
      empty: 'Ничего не найдено',
      clearFilters: 'Сбросить',
      showAll: 'Показать все дебюты',
    },
    explorer: {
      variationsMode: 'Карточки',
      inlineMode: 'Единое дерево',
      backToVariations: 'Вариации',
      trainBtn: 'Тренировать',
      showBest: 'Показать лучший',
      savePuzzle: 'В задачки',
      savedPuzzle: 'Сохранено!',
      reset: 'В начало',
      flip: 'Перевернуть',
      prev: 'Назад',
      next: 'Вперёд',
      yourMove: 'Твой ход',
      tempBranch: 'Свой вариант',
      thinking: 'Оценка...',
      playOnBoard: 'Двигай фигуры на доске или кликай по веткам',
      allLines: 'линий',
      pickVariation: 'Выбери ветку',
    },
    trainer: {
      title: 'Тренировка',
      learn: 'Изучение',
      practice: 'Повторение',
      sparring: 'Спарринг',
      dueNow: 'К повтору',
      mastered: 'Выучено',
      streak: 'Серия',
      pickOpening: 'Дебют',
      yourTurn: 'Твой ход!',
      opponentTurn: 'Ход соперника...',
      checkingMove: 'Оцениваю ход...',
      correct: 'Точно!',
      tryAgain: 'Не тот ход — попробуй ещё',
      retryMove: 'Попробовать снова',
      hint: 'Подсказка',
      hintPiece: 'Какой фигурой?',
      hintMove: 'Показать ход',
      ideaTag: 'Идея хода',
      nextLine: 'Следующая ветка',
      lineComplete: 'Ветка пройдена!',
      recallNow: 'Закрепить по памяти',
      recallClean: 'Чисто по памяти!',
      restart: 'Заново',
      allCaughtUp: 'Всё повторено на сегодня!',
      startFromLibrary: 'Выбрать дебют',
      playForWhite: 'За белых',
      playForBlack: 'За чёрных',
      switchToBranch: 'Перейти в эту ветку',
      showAnswer: 'Показать ответ',
      opponentReplies: 'Ответ соперника',
      lineLabel: 'Ветка',
      sparringClub: 'Клубный',
      sparringTraps: 'Ловушки',
      sparringMaster: 'По веткам',
      sparringBlunderAlert: 'Соперник ошибся — найди наказание!',
      sparringPunished: 'Отлично! Ошибка соперника наказана',
      sparringContinue: 'Продолжить партию',
      sparringDone: 'Дебют разыгран!',
      sparringAccuracy: 'Точность',
      sparringNewGame: 'Новая партия',
      sparringIntro: 'Соперник ветвится по всему дебюту и допускает реальные ошибки — играй любые сильные ходы!',
    },
    puzzles: {
      title: 'Задачки',
      curated: 'По дебютам',
      saved: 'Мои',
      solvePrompt: 'Найди лучший ход',
      solved: 'Решено!',
      wrongMove: 'Попробуй другой ход',
      showHint: 'Подсказка',
      nextPuzzle: 'Следующая',
      emptySaved: 'Сохраняй позиции из Дерева кнопкой «В задачки»',
      deletePuzzle: 'Удалить',
      filterAll: 'Все дебюты',
    },
    review: {
      title: 'Разбор партий',
      phase2Tag: 'Фаза 2',
      headline: 'Бесплатный разбор партий с Chess.com и Lichess',
      chessCom: 'Ник на Chess.com',
      lichess: 'Ник на Lichess',
      pgn: 'Импорт PGN',
      comingSoonNote: 'Пакетный разбор через Stockfish в браузере, поиск дебютных дыр и статистика стиля игры появятся следующим этапом.',
      goToExplorer: 'Открыть Дерево',
    },
    coachModal: {
      title: 'Тренер',
      builtinTitle: 'Встроенный',
      builtinSub: 'Всегда бесплатно',
      byokTitle: 'Свой ключ',
      byokSub: 'Gemini / GPT / Claude',
      chatTitle: 'В свой чат',
      chatSub: '1 клик или MCP',
      apiKeyPlaceholder: 'Вставь API-ключ (хранится только в браузере)',
      providerLabel: 'Провайдер',
      copyPrompt: 'Скопировать позицию для чата',
      copied: 'Скопировано!',
      done: 'Готово',
      noPositionYet: 'Открой позицию в Дереве, чтобы скопировать её для чата',
    },
    ratings: {
      brilliant: 'Блестяще',
      great: 'Отлично',
      best: 'Лучший ход',
      good: 'Хорошо',
      book: 'Теория',
      inaccuracy: 'Неточность',
      mistake: 'Ошибка',
      blunder: 'Зевок',
    },
  },
  uk: {
    nav: {
      openings: 'Дебюти',
      explorer: 'Дерево',
      trainer: 'Тренування',
      puzzles: 'Задачі',
      review: 'Партії',
    },
    header: {
      coachBtn: 'ШІ-тренер',
    },
    library: {
      title: 'Дебюти',
      searchPlaceholder: 'Знайти дебют або хід...',
      all: 'Усі',
      featured: 'Популярні',
      favourites: 'Обране',
      white: 'Білі',
      black: 'Чорні',
      variations: 'варіацій',
      explore: 'Дерево',
      train: 'Вчити',
      empty: 'Нічого не знайдено',
      clearFilters: 'Скинути',
      showAll: 'Показати всі дебюти',
    },
    explorer: {
      variationsMode: 'Картки',
      inlineMode: 'Єдине дерево',
      backToVariations: 'Варіації',
      trainBtn: 'Тренувати',
      showBest: 'Показати кращий',
      savePuzzle: 'У задачі',
      savedPuzzle: 'Збережено!',
      reset: 'На початок',
      flip: 'Перевернути',
      prev: 'Назад',
      next: 'Вперед',
      yourMove: 'Твій хід',
      tempBranch: 'Свій варіант',
      thinking: 'Оцінка...',
      playOnBoard: 'Рухай фігури на дошці або клікай по гілках',
      allLines: 'ліній',
      pickVariation: 'Обери гілку',
    },
    trainer: {
      title: 'Тренування',
      learn: 'Вивчення',
      practice: 'Повторення',
      sparring: 'Спаринг',
      dueNow: 'До повтору',
      mastered: 'Вивчено',
      streak: 'Серія',
      pickOpening: 'Дебют',
      yourTurn: 'Твій хід!',
      opponentTurn: 'Хід суперника...',
      checkingMove: 'Оцінюю хід...',
      correct: 'Точно!',
      tryAgain: 'Інший хід — спробуй ще',
      retryMove: 'Спробувати ще раз',
      hint: 'Підказка',
      hintPiece: 'Якою фігурою?',
      hintMove: 'Показати хід',
      ideaTag: 'Ідея ходу',
      nextLine: 'Наступна гілка',
      lineComplete: 'Гілку пройдено!',
      recallNow: 'Закріпити по памʼяті',
      recallClean: 'Чисто по памʼяті!',
      restart: 'Спочатку',
      allCaughtUp: 'Усе повторено на сьогодні!',
      startFromLibrary: 'Обрати дебют',
      playForWhite: 'За білих',
      playForBlack: 'За чорних',
      switchToBranch: 'Перейти в цю гілку',
      showAnswer: 'Показати відповідь',
      opponentReplies: 'Відповідь суперника',
      lineLabel: 'Гілка',
      sparringClub: 'Клубний',
      sparringTraps: 'Пастки',
      sparringMaster: 'По гілках',
      sparringBlunderAlert: 'Суперник помилився — знайди покарання!',
      sparringPunished: 'Чудово! Помилку суперника покарано',
      sparringContinue: 'Продовжити партію',
      sparringDone: 'Дебют розіграно!',
      sparringAccuracy: 'Точність',
      sparringNewGame: 'Нова партія',
      sparringIntro: 'Суперник розгалужується по всьому дебюту й припускається реальних помилок — грай будь-які сильні ходи!',
    },
    puzzles: {
      title: 'Задачі',
      curated: 'За дебютами',
      saved: 'Мої',
      solvePrompt: 'Знайди найкращий хід',
      solved: 'Розвʼязано!',
      wrongMove: 'Спробуй інший хід',
      showHint: 'Підказка',
      nextPuzzle: 'Наступна',
      emptySaved: 'Зберігай позиції з Дерева кнопкою «У задачі»',
      deletePuzzle: 'Видалити',
      filterAll: 'Усі дебюти',
    },
    review: {
      title: 'Розбір партій',
      phase2Tag: 'Фаза 2',
      headline: 'Безкоштовний розбір партій із Chess.com та Lichess',
      chessCom: 'Нік на Chess.com',
      lichess: 'Нік на Lichess',
      pgn: 'Імпорт PGN',
      comingSoonNote: 'Пакетний розбір через Stockfish у браузері, пошук дебютних дір і статистика стилю гри зʼявляться на наступному етапі.',
      goToExplorer: 'Відкрити Дерево',
    },
    coachModal: {
      title: 'Тренер',
      builtinTitle: 'Вбудований',
      builtinSub: 'Завжди безкоштовно',
      byokTitle: 'Свій ключ',
      byokSub: 'Gemini / GPT / Claude',
      chatTitle: 'У свій чат',
      chatSub: '1 клік або MCP',
      apiKeyPlaceholder: 'Встав API-ключ (зберігається лише у браузері)',
      providerLabel: 'Провайдер',
      copyPrompt: 'Скопіювати позицію для чату',
      copied: 'Скопійовано!',
      done: 'Готово',
      noPositionYet: 'Відкрий позицію в Дереві, щоб скопіювати її для чату',
    },
    ratings: {
      brilliant: 'Блискуче',
      great: 'Чудово',
      best: 'Найкращий',
      good: 'Добре',
      book: 'Теорія',
      inaccuracy: 'Неточність',
      mistake: 'Помилка',
      blunder: 'Зівок',
    },
  },
  en: {
    nav: {
      openings: 'Openings',
      explorer: 'Tree',
      trainer: 'Train',
      puzzles: 'Puzzles',
      review: 'Games',
    },
    header: {
      coachBtn: 'AI Coach',
    },
    library: {
      title: 'Openings',
      searchPlaceholder: 'Search opening or move...',
      all: 'All',
      featured: 'Popular',
      favourites: 'Favourites',
      white: 'White',
      black: 'Black',
      variations: 'variations',
      explore: 'Tree',
      train: 'Train',
      empty: 'No openings found',
      clearFilters: 'Reset',
      showAll: 'Show all openings',
    },
    explorer: {
      variationsMode: 'Cards',
      inlineMode: 'Unified Tree',
      backToVariations: 'Variations',
      trainBtn: 'Train',
      showBest: 'Show Best',
      savePuzzle: 'To Puzzles',
      savedPuzzle: 'Saved!',
      reset: 'Reset',
      flip: 'Flip',
      prev: 'Back',
      next: 'Forward',
      yourMove: 'Your move',
      tempBranch: 'Custom line',
      thinking: 'Evaluating...',
      playOnBoard: 'Move pieces on the board or click branches',
      allLines: 'lines',
      pickVariation: 'Pick a branch',
    },
    trainer: {
      title: 'Trainer',
      learn: 'Learn',
      practice: 'Review',
      sparring: 'Sparring',
      dueNow: 'Due now',
      mastered: 'Mastered',
      streak: 'Streak',
      pickOpening: 'Opening',
      yourTurn: 'Your move!',
      opponentTurn: 'Opponent moving...',
      checkingMove: 'Evaluating move...',
      correct: 'Spot on!',
      tryAgain: 'Not quite — try again',
      retryMove: 'Try again',
      hint: 'Hint',
      hintPiece: 'Which piece?',
      hintMove: 'Show move',
      ideaTag: 'Move idea',
      nextLine: 'Next branch',
      lineComplete: 'Line complete!',
      recallNow: 'Lock in from memory',
      recallClean: 'Clean recall!',
      restart: 'Restart',
      allCaughtUp: 'All caught up for today!',
      startFromLibrary: 'Browse openings',
      playForWhite: 'As White',
      playForBlack: 'As Black',
      switchToBranch: 'Switch to this line',
      showAnswer: 'Show answer',
      opponentReplies: 'Opponent replies',
      lineLabel: 'Line',
      sparringClub: 'Club',
      sparringTraps: 'Traps',
      sparringMaster: 'Branches',
      sparringBlunderAlert: 'Opponent slipped — punish it!',
      sparringPunished: 'Nice! Opponent mistake punished',
      sparringContinue: 'Keep playing',
      sparringDone: 'Opening complete!',
      sparringAccuracy: 'Accuracy',
      sparringNewGame: 'New game',
      sparringIntro: 'Opponent branches across the opening & makes real human mistakes — any strong move counts!',
    },
    puzzles: {
      title: 'Puzzles',
      curated: 'By Opening',
      saved: 'Saved',
      solvePrompt: 'Find the best move',
      solved: 'Solved!',
      wrongMove: 'Try another move',
      showHint: 'Hint',
      nextPuzzle: 'Next',
      emptySaved: 'Save any position from the Tree using "To Puzzles"',
      deletePuzzle: 'Delete',
      filterAll: 'All openings',
    },
    review: {
      title: 'Game Review',
      phase2Tag: 'Phase 2',
      headline: 'Free Chess.com & Lichess game review',
      chessCom: 'Chess.com username',
      lichess: 'Lichess username',
      pgn: 'Paste PGN',
      comingSoonNote: 'Browser Web Worker Stockfish batch review, recurring opening leaks, and play-style mastery land in Phase 2.',
      goToExplorer: 'Open Tree',
    },
    coachModal: {
      title: 'Coach',
      builtinTitle: 'Built-in',
      builtinSub: 'Always free',
      byokTitle: 'Your API Key',
      byokSub: 'Gemini / GPT / Claude',
      chatTitle: 'To Your Chat',
      chatSub: '1-click or MCP',
      apiKeyPlaceholder: 'Paste API key (stored locally in browser only)',
      providerLabel: 'Provider',
      copyPrompt: 'Copy position prompt for ChatGPT / Claude',
      copied: 'Copied!',
      done: 'Done',
      noPositionYet: 'Open a position in Tree to copy it for your chat',
    },
    ratings: {
      brilliant: 'Brilliant',
      great: 'Great',
      best: 'Best',
      good: 'Good',
      book: 'Book',
      inaccuracy: 'Inaccuracy',
      mistake: 'Mistake',
      blunder: 'Blunder',
    },
  },
};
