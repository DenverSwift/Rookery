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
    graphMode: string;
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
    opponentMove: string;
    mainLine: string;
    tempBranch: string;
    thinking: string;
    playOnBoard: string;
    playFirstMovePrompt: string;
    startFromMove1: string;
    startPosition: string;
    focusActive: string;
    expandGraph: string;
    collapseGraph: string;
    allLines: string;
    pickVariation: string;
    branchMap: string;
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
    demoWatch: string;
    demoStop: string;
    skipToVariation: string;
    entryMovesTag: string;
  };
  puzzles: {
    title: string;
    curated: string;
    rush: string;
    saved: string;
    solvePromptWhite: string;
    solvePromptBlack: string;
    solvePrompt: string;
    solved: string;
    wrongMove: string;
    checkingMove: string;
    showHint: string;
    hintPiece: string;
    hintMove: string;
    showSolution: string;
    retryMove: string;
    nextPuzzle: string;
    openInExplorer: string;
    emptySaved: string;
    emptyFilter: string;
    deletePuzzle: string;
    filterAll: string;
    filterAllThemes: string;
    ratingLabel: string;
    stepLabel: string;
    opponentBlunder: string;
    opponentReplies: string;
    rushTitle: string;
    rushDesc: string;
    rushStart: string;
    rushBest: string;
    rushOver: string;
    rushScore: string;
    rushMissed: string;
    rushPlayAgain: string;
    themes: Record<'opening' | 'positional' | 'fork' | 'pin' | 'mate' | 'tactics', string>;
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
      review: 'Анализ',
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
      graphMode: 'Граф',
      variationsMode: 'Карточки',
      inlineMode: 'Список',
      backToVariations: 'Вариации',
      trainBtn: 'Тренировать',
      showBest: 'Показать лучший',
      savePuzzle: 'В задачки',
      savedPuzzle: 'Сохранено!',
      reset: 'В начало',
      flip: 'Перевернуть',
      prev: 'Назад',
      next: 'Вперёд',
      yourMove: 'Мой ход',
      opponentMove: 'Соперник',
      mainLine: 'Основная',
      tempBranch: 'Свой вариант',
      thinking: 'Оценка...',
      playOnBoard: 'Двигай фигуры на доске или кликай по узлам дерева',
      playFirstMovePrompt: 'Сделай первый ход прямо на доске — дебют определится сам!',
      startFromMove1: 'С 1-го хода (на доске)',
      startPosition: 'Старт',
      focusActive: 'Фокус',
      expandGraph: 'Шире',
      collapseGraph: 'Обычно',
      allLines: 'линий',
      pickVariation: 'Выбери ветку',
      branchMap: 'Карта ветки',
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
      demoWatch: 'Демо ветки',
      demoStop: 'Стоп',
      skipToVariation: 'К развилке',
      entryMovesTag: 'Вход в вариацию',
    },
    puzzles: {
      title: 'Задачки',
      curated: 'Задачи',
      rush: 'Штурм',
      saved: 'Мои',
      solvePromptWhite: 'Ход белых — найди лучший ход',
      solvePromptBlack: 'Ход чёрных — найди лучший ход',
      solvePrompt: 'Найди лучший ход',
      solved: 'Решено!',
      wrongMove: 'Не сработало',
      checkingMove: 'Проверяю ход...',
      showHint: 'Подсказка',
      hintPiece: 'Какой фигурой?',
      hintMove: 'Показать ход',
      showSolution: 'Показать решение',
      retryMove: 'Попробовать снова',
      nextPuzzle: 'Следующая',
      openInExplorer: 'В Дерево',
      emptySaved: 'Сохраняй позиции из Дерева или Тренировки кнопкой «В задачки»',
      emptyFilter: 'По этому фильтру задач нет — сбрось тему или дебют',
      deletePuzzle: 'Удалить',
      filterAll: 'Все дебюты',
      filterAllThemes: 'Все темы',
      ratingLabel: 'Рейтинг',
      stepLabel: 'Ход',
      opponentBlunder: 'Соперник ошибся — накажи!',
      opponentReplies: 'Ответ соперника',
      rushTitle: 'Штурм задач',
      rushDesc: '3 минуты и 3 жизни. Сложность растёт с каждой решённой задачей!',
      rushStart: 'Начать Штурм (3:00)',
      rushBest: 'Рекорд',
      rushOver: 'Штурм завершён!',
      rushScore: 'Решено',
      rushMissed: 'Разобрать ошибки',
      rushPlayAgain: 'Ещё раз',
      themes: {
        opening: 'Дебютная ловушка',
        positional: 'Позиционное наказание',
        fork: 'Вилка',
        pin: 'Связка',
        mate: 'Мат',
        tactics: 'Тактика / Жертва',
      },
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
      great: 'Сильный ход',
      best: 'Лучший ход',
      excellent: 'Отлично',
      good: 'Хорошо',
      book: 'Теория',
      inaccuracy: 'Неточность',
      mistake: 'Ошибка',
      miss: 'Упущено',
      blunder: 'Зевок',
    },
  },
  uk: {
    nav: {
      openings: 'Дебюти',
      explorer: 'Дерево',
      trainer: 'Тренування',
      puzzles: 'Задачі',
      review: 'Аналіз',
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
      graphMode: 'Граф',
      variationsMode: 'Картки',
      inlineMode: 'Список',
      backToVariations: 'Варіації',
      trainBtn: 'Тренувати',
      showBest: 'Показати кращий',
      savePuzzle: 'У задачі',
      savedPuzzle: 'Збережено!',
      reset: 'На початок',
      flip: 'Перевернути',
      prev: 'Назад',
      next: 'Вперед',
      yourMove: 'Мій хід',
      opponentMove: 'Суперник',
      mainLine: 'Основна',
      tempBranch: 'Свій варіант',
      thinking: 'Оцінка...',
      playOnBoard: 'Рухай фігури на дошці або клікай по вузлах дерева',
      playFirstMovePrompt: 'Зроби перший хід прямо на дошці — дебют визначиться сам!',
      startFromMove1: 'З 1-го ходу (на дошці)',
      startPosition: 'Старт',
      focusActive: 'Фокус',
      expandGraph: 'Ширше',
      collapseGraph: 'Звичайно',
      allLines: 'ліній',
      pickVariation: 'Обери гілку',
      branchMap: 'Карта гілки',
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
      demoWatch: 'Демо гілки',
      demoStop: 'Стоп',
      skipToVariation: 'До розвилки',
      entryMovesTag: 'Вхід у варіацію',
    },
    puzzles: {
      title: 'Задачі',
      curated: 'Задачі',
      rush: 'Штурм',
      saved: 'Мої',
      solvePromptWhite: 'Хід білих — знайди найкращий хід',
      solvePromptBlack: 'Хід чорних — знайди найкращий хід',
      solvePrompt: 'Знайди найкращий хід',
      solved: 'Розвʼязано!',
      wrongMove: 'Не спрацювало',
      checkingMove: 'Перевіряю хід...',
      showHint: 'Підказка',
      hintPiece: 'Якою фігурою?',
      hintMove: 'Показати хід',
      showSolution: 'Показати розвʼязок',
      retryMove: 'Спробувати ще раз',
      nextPuzzle: 'Наступна',
      openInExplorer: 'У Дерево',
      emptySaved: 'Зберігай позиції з Дерева або Тренування кнопкою «У задачі»',
      emptyFilter: 'За цим фільтром задач немає — скинь тему або дебют',
      deletePuzzle: 'Видалити',
      filterAll: 'Усі дебюти',
      filterAllThemes: 'Усі теми',
      ratingLabel: 'Рейтинг',
      stepLabel: 'Хід',
      opponentBlunder: 'Суперник помилився — покарай!',
      opponentReplies: 'Відповідь суперника',
      rushTitle: 'Штурм задач',
      rushDesc: '3 хвилини та 3 життя. Складність зростає з кожною розвʼязаною задачею!',
      rushStart: 'Почати Штурм (3:00)',
      rushBest: 'Рекорд',
      rushOver: 'Штурм завершено!',
      rushScore: 'Розвʼязано',
      rushMissed: 'Розібрати помилки',
      rushPlayAgain: 'Ще раз',
      themes: {
        opening: 'Дебютна пастка',
        positional: 'Позиційне покарання',
        fork: 'Вилка',
        pin: 'Звʼязка',
        mate: 'Мат',
        tactics: 'Тактика / Жертва',
      },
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
      great: 'Сильний хід',
      best: 'Найкращий',
      excellent: 'Чудово',
      good: 'Добре',
      book: 'Теорія',
      inaccuracy: 'Неточність',
      mistake: 'Помилка',
      miss: 'Упущено',
      blunder: 'Зівок',
    },
  },
  en: {
    nav: {
      openings: 'Openings',
      explorer: 'Tree',
      trainer: 'Train',
      puzzles: 'Puzzles',
      review: 'Analysis',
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
      graphMode: 'Graph',
      variationsMode: 'Cards',
      inlineMode: 'List',
      backToVariations: 'Variations',
      trainBtn: 'Train',
      showBest: 'Show Best',
      savePuzzle: 'To Puzzles',
      savedPuzzle: 'Saved!',
      reset: 'Reset',
      flip: 'Flip',
      prev: 'Back',
      next: 'Forward',
      yourMove: 'My move',
      opponentMove: 'Opponent',
      mainLine: 'Main line',
      tempBranch: 'Custom line',
      thinking: 'Evaluating...',
      playOnBoard: 'Move pieces on the board or click tree nodes',
      playFirstMovePrompt: 'Play the first move right on the board — the opening detects automatically!',
      startFromMove1: 'From move 1 (on board)',
      startPosition: 'Start',
      focusActive: 'Focus',
      expandGraph: 'Expand',
      collapseGraph: 'Normal',
      allLines: 'lines',
      pickVariation: 'Pick a branch',
      branchMap: 'Branch map',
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
      demoWatch: 'Watch Demo',
      demoStop: 'Stop',
      skipToVariation: 'Jump to fork',
      entryMovesTag: 'Variation entry',
    },
    puzzles: {
      title: 'Puzzles',
      curated: 'Puzzles',
      rush: 'Rush',
      saved: 'Saved',
      solvePromptWhite: 'White to move — find the best move',
      solvePromptBlack: 'Black to move — find the best move',
      solvePrompt: 'Find the best move',
      solved: 'Solved!',
      wrongMove: 'Not quite',
      checkingMove: 'Checking move...',
      showHint: 'Hint',
      hintPiece: 'Which piece?',
      hintMove: 'Show move',
      showSolution: 'Show solution',
      retryMove: 'Try again',
      nextPuzzle: 'Next',
      openInExplorer: 'Open Tree',
      emptySaved: 'Save any position from Tree or Trainer using "To Puzzles"',
      emptyFilter: 'No puzzles match this filter — reset opening or theme',
      deletePuzzle: 'Delete',
      filterAll: 'All openings',
      filterAllThemes: 'All themes',
      ratingLabel: 'Rating',
      stepLabel: 'Move',
      opponentBlunder: 'Opponent slipped — punish it!',
      opponentReplies: 'Opponent replies',
      rushTitle: 'Puzzle Rush',
      rushDesc: '3 minutes and 3 lives. Difficulty climbs with every puzzle you solve!',
      rushStart: 'Start Rush (3:00)',
      rushBest: 'Best',
      rushOver: 'Rush Complete!',
      rushScore: 'Solved',
      rushMissed: 'Review missed puzzles',
      rushPlayAgain: 'Play Again',
      themes: {
        opening: 'Opening Trap',
        positional: 'Positional Punishment',
        fork: 'Fork',
        pin: 'Pin / Skewer',
        mate: 'Checkmate',
        tactics: 'Tactics / Sacrifice',
      },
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
      excellent: 'Excellent',
      good: 'Good',
      book: 'Book',
      inaccuracy: 'Inaccuracy',
      mistake: 'Mistake',
      miss: 'Miss',
      blunder: 'Blunder',
    },
  },
};
