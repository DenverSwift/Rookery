import type { CoachId, CourseStageItem, Lang } from '../types/chess';

export type CoachMood = 'neutral' | 'happy' | 'thinking';

export interface CoachMeta {
  id: CoachId;
  name: Record<Lang, string>;
  accentColor: string;
  is18Plus?: boolean;
}

export const COACHES: CoachMeta[] = [
  {
    id: 'mikhail',
    name: { ru: 'Михаил', uk: 'Михайло', en: 'Mikhail' },
    accentColor: '#537c2d',
  },
  {
    id: 'borg',
    name: { ru: 'Борг', uk: 'Борг', en: 'Borg' },
    accentColor: '#b86a17',
  },
  {
    id: 'lera',
    name: { ru: 'Лера', uk: 'Лера', en: 'Lera' },
    accentColor: '#5f52c7',
  },
  {
    id: 'flencher',
    name: { ru: 'Фленчер', uk: 'Фленчер', en: 'Flencher' },
    accentColor: '#c93328',
    is18Plus: true,
  },
];

export function getCoachMeta(coachId: CoachId): CoachMeta {
  return COACHES.find((c) => c.id === coachId) ?? COACHES[0];
}

export function getCoachName(coachId: CoachId, lang: Lang): string {
  return getCoachMeta(coachId).name[lang];
}

export function getCoachSpriteUrl(coachId: CoachId, mood: CoachMood = 'neutral'): string {
  return `/mascot/${coachId}-${mood}.jpg`;
}

export function getCoachHubTip(params: {
  coachId: CoachId;
  stage: CourseStageItem;
  stageLabel: string;
  variationTitle: string;
  lang: Lang;
}): string {
  const { coachId, stage, stageLabel, variationTitle, lang } = params;
  const left = Math.max(1, stage.targetCount - stage.currentCount);

  if (stage.locked) {
    if (coachId === 'borg') {
      return lang === 'ru'
        ? 'Сначала пройти шаги 1–5! Рано идти драться с живой мамонт, сначала точить палка!'
        : lang === 'uk'
          ? 'Спочатку пройти кроки 1–5! Рано битися з живим мамонтом, спочатку гостри палицю!'
          : 'Finish steps 1–5 first! Too early to fight real mammoth, sharpen stick first!';
    }
    if (coachId === 'lera') {
      return lang === 'ru'
        ? 'Не спеши, братан — сначала закроем этапы 1–5, а потом уже пойдём смотреть, что ты там натворил против реальных людей.'
        : lang === 'uk'
          ? 'Не спіши — спочатку закриємо етапи 1–5, а потім вже підемо дивитись, що ти натворив проти реальних людей.'
          : 'Hold on! Let’s finish steps 1–5 first, then we can inspect your real human games.';
    }
    if (coachId === 'flencher') {
      return lang === 'ru'
        ? 'Куда ты лезешь к живым игрокам, если даже этапы 1–5 не закрыл?! Сначала отработай базу до блеска, потом открою реальные партии.'
        : lang === 'uk'
          ? 'Куди ти лізеш до живих гравців, якщо навіть етапи 1–5 не закрив?! Спочатку відпрацюй базу, потім відкрию реальні партії.'
          : 'Where do you think you’re going?! You haven’t even finished steps 1–5. Earn your right to play real games first.';
    }
    return lang === 'ru'
      ? 'Сначала заверши этапы 1–5 — так ты выйдешь проверять дебют против живых игроков полностью подготовленным.'
      : lang === 'uk'
        ? 'Спочатку заверши етапи 1–5 — так ти вийдеш перевіряти дебют проти реальних гравців повністю готовим.'
        : 'Complete stages 1–5 first so you enter real-game verification fully prepared.';
  }

  if (stage.done) {
    if (coachId === 'borg') {
      return lang === 'ru'
        ? `Ооо! Умный человек закрыл «${stageLabel}» (${stage.points}/${stage.maxPoints}%)! Борг довольный, можно идти дальше!`
        : lang === 'uk'
          ? `Ооо! Розумна людина закрила «${stageLabel}» (${stage.points}/${stage.maxPoints}%)! Борг задоволений!`
          : `Ooo! Smart human finished "${stageLabel}" (${stage.points}/${stage.maxPoints}%)! Borg happy!`;
    }
    if (coachId === 'lera') {
      return lang === 'ru'
        ? `Красавчик, «${stageLabel}» уже закрыт (${stage.points}/${stage.maxPoints}%). Можем повторить или идти дальше — мама будет в восторге.`
        : lang === 'uk'
          ? `Красунчик, «${stageLabel}» вже закрито (${stage.points}/${stage.maxPoints}%). Йдемо далі — мама буде в захваті.`
          : `Nice! "${stageLabel}" is already done (${stage.points}/${stage.maxPoints}%). Repeat it or keep moving!`;
    }
    if (coachId === 'flencher') {
      return lang === 'ru'
        ? `«${stageLabel}» закрыт (${stage.points}/${stage.maxPoints}%). Не жди медали — это был минимум. Либо повторяй, либо двигайся дальше.`
        : lang === 'uk'
          ? `«${stageLabel}» закрито (${stage.points}/${stage.maxPoints}%). Не чекай медалі — це був мінімум. Рухайся далі.`
          : `"${stageLabel}" is done (${stage.points}/${stage.maxPoints}%). Don’t expect applause for the bare minimum. Move on.`;
    }
    return lang === 'ru'
      ? `Этап «${stageLabel}» пройден (${stage.points}/${stage.maxPoints}%). Можешь повторить его или выбрать следующий шаг.`
      : lang === 'uk'
        ? `Етап «${stageLabel}» пройдено (${stage.points}/${stage.maxPoints}%). Можеш повторити або обрати наступний крок.`
        : `"${stageLabel}" is complete (${stage.points}/${stage.maxPoints}%). Review anytime or pick the next stage.`;
  }

  switch (stage.id) {
    case 'idea':
      if (coachId === 'borg') {
        return lang === 'ru'
          ? `Борг показать «${variationTitle}»! Простой камень, хитрый слон и первый ход на доске!`
          : lang === 'uk'
            ? `Борг показати «${variationTitle}»! Простий план, хитрий слон і перший хід на дошці!`
            : `Borg show "${variationTitle}"! Simple plan, sneaky bishop, and first move on board!`;
      }
      if (coachId === 'lera') {
        return lang === 'ru'
          ? `О, погнали в «${variationTitle}»! Мама передала бутерброды, покажу фишку ветки за пару минут, только не засни.`
          : lang === 'uk'
            ? `О, погнали в «${variationTitle}»! Мама передала бутерброди, покажу головну фішку за пару хвилин.`
            : `Hey bestie! Mom packed snacks — let’s walk through "${variationTitle}" on fingers in two minutes!`;
      }
      if (coachId === 'flencher') {
        return lang === 'ru'
          ? `Садись. Разбираем «${variationTitle}». Запомни идею с первого раза — повторять по десять раз я не собираюсь.`
          : lang === 'uk'
            ? `Сідай. Розбираємо «${variationTitle}». Запам’ятай ідею з першого разу — повторювати десять разів я не буду.`
            : `Sit down. We’re doing "${variationTitle}". Understand the core idea the first time — I don’t repeat myself.`;
      }
      return lang === 'ru'
        ? `Познакомимся с «${variationTitle}»: покажу главную фишку на пальцах, план в 3 правила и первый ход на доске.`
        : lang === 'uk'
          ? `Познайомимось із «${variationTitle}»: покажу головну фішку, план у 3 правила й перший хід на дошці.`
          : `Meet "${variationTitle}": core weapon, 3-rule gameplan, and your first move on the board.`;

    case 'lines':
      if (coachId === 'borg') {
        return lang === 'ru'
          ? `Надо запомнить ${left} важный ход в «${variationTitle}». Рука сама двигать фигура — враг бояться!`
          : lang === 'uk'
            ? `Треба запам’ятати ${left} важливих ходів у «${variationTitle}». Рука сама рухає фігуру — ворог боїться!`
            : `Remember ${left} key moves in "${variationTitle}". Hand move fast — enemy scared!`;
      }
      if (coachId === 'lera') {
        return lang === 'ru'
          ? `Осталось доучить ${left} из ${stage.targetCount} ходов «${variationTitle}». Давай быстренько добьём, потом покажу мемы!`
          : lang === 'uk'
            ? `Залишилось довчити ${left} з ${stage.targetCount} ходів «${variationTitle}». Давай швиденько доб’ємо!`
            : `${left} of ${stage.targetCount} moves left in "${variationTitle}". Let’s knock them out quick!`;
      }
      if (coachId === 'flencher') {
        return lang === 'ru'
          ? `Осталось ${left} из ${stage.targetCount} ходов. Никаких «примерно помню» — будешь долбить ветку, пока не попадёшь в темп.`
          : lang === 'uk'
            ? `Залишилось ${left} з ${stage.targetCount} ходів. Ніяких «приблизно пам’ятаю» — вчи, поки не потрапиш у темп.`
            : `${left} of ${stage.targetCount} moves left. No guessing — drill the line until it’s on my tempo.`;
      }
      return lang === 'ru'
        ? `Выучим ключевые ходы ветки «${variationTitle}» — осталось закрепить ${left} из ${stage.targetCount}.`
        : lang === 'uk'
          ? `Вивчимо ключові ходи гілки «${variationTitle}» — залишилось закріпити ${left} з ${stage.targetCount}.`
          : `Drill the core moves of "${variationTitle}" — ${left} of ${stage.targetCount} left to lock in.`;

    case 'tactics':
      if (coachId === 'borg') {
        return lang === 'ru'
          ? `Борг поставить ${left} хитрый капкан! Ты бить враг дубина, враг терять ферзь!`
          : lang === 'uk'
            ? `Борг поставити ${left} хитрих пасток! Ти бити ворога дубиною, ворог втрачає ферзя!`
            : `Borg set ${left} sneaky trap! You bonk enemy, take big queen!`;
      }
      if (coachId === 'lera') {
        return lang === 'ru'
          ? `Решим ещё ${left} задачек на ловушки — это прям как пазлы, только соперники после них плачут.`
          : lang === 'uk'
            ? `Вирішимо ще ${left} задачок на пастки — після них суперники просто плачуть.`
            : `Let’s solve ${left} more trap puzzles — opponents hate falling for these!`;
      }
      if (coachId === 'flencher') {
        return lang === 'ru'
          ? `Ещё ${left} тактических задач. Если ты не видишь удар за три секунды — ты не играешь в шахматы, ты двигаешь дрова.`
          : lang === 'uk'
            ? `Ще ${left} тактичних задач. Якщо ти не бачиш удар за три секунди — ти просто рухаєш дрова.`
            : `${left} tactics left. If you miss a fork in three seconds, you aren’t playing chess — you’re pushing firewood.`;
      }
      return lang === 'ru'
        ? `Решим ещё ${left} типовых тактических задач, чтобы видеть ловушки и удары с первого взгляда.`
        : lang === 'uk'
          ? `Вирішимо ще ${left} типових тактичних задач, щоб бачити пастки з першого погляду.`
          : `Solve ${left} more thematic tactics so you spot traps instantly in real games.`;

    case 'deviations':
      if (coachId === 'borg') {
        return lang === 'ru'
          ? `Хитрый враг убегать в кусты! Борг показать ${stage.targetCount} странный ход врага, чтобы ты не пугаться.`
          : lang === 'uk'
            ? `Хитрий ворог тікає в кущі! Борг покаже ${stage.targetCount} дивних ходів ворога.`
            : `Sneaky enemy run sideways! Borg show ${stage.targetCount} weird enemy moves so you ready.`;
      }
      if (coachId === 'lera') {
        return lang === 'ru'
          ? `Люди вечно ходят какую-то дичь вместо теории. Давай глянем ${stage.targetCount} частых уклонения, чтобы не зависнуть на 3-м ходу.`
          : lang === 'uk'
            ? `Люди вічно ходять якусь дичину замість теорії. Глянемо ${stage.targetCount} частих відхилень.`
            : `People always play random sidelines instead of theory. Let’s prep ${stage.targetCount} common ones!`;
      }
      if (coachId === 'flencher') {
        return lang === 'ru'
          ? `Соперник свернёт с главной линии — и ты сразу поплывёшь? Разбираем ${stage.targetCount} отклонения. Без оправданий.`
          : lang === 'uk'
            ? `Суперник зверне з головної лінії — і ти одразу попливеш? Розбираємо ${stage.targetCount} відхилення.`
            : `One sideline and you fall apart? We’re drilling ${stage.targetCount} opponent deviations. No excuses.`;
      }
      return lang === 'ru'
        ? `Соперники часто сворачивают с главной линии — разберём ${stage.targetCount} популярных отклонения.`
        : lang === 'uk'
          ? `Суперники часто звертають з головної лінії — розберемо ${stage.targetCount} популярні відхилення.`
          : `Opponents love early sidelines — let’s prep ${stage.targetCount} common deviations.`;

    case 'sparring':
      if (coachId === 'borg') {
        return lang === 'ru'
          ? `Время бой против железный мозг! Покажи бот, кто главный в «${variationTitle}» (${stage.currentCount}/${stage.targetCount}).`
          : lang === 'uk'
            ? `Час бою проти залізного мозку! Покажи боту, хто головний у «${variationTitle}» (${stage.currentCount}/${stage.targetCount}).`
            : `Time fight metal brain! Show bot who boss in "${variationTitle}" (${stage.currentCount}/${stage.targetCount}).`;
      }
      if (coachId === 'lera') {
        return lang === 'ru'
          ? `Сыграем пару спаррингов против бота (${stage.currentCount}/${stage.targetCount}). Если выиграешь — официально засчитываю урок!`
          : lang === 'uk'
            ? `Зіграємо пару спарингів проти бота (${stage.currentCount}/${stage.targetCount}). Якщо виграєш — урок зараховано!`
            : `Let’s play live bot sparring (${stage.currentCount}/${stage.targetCount}). Win these and I’ll tell Mom you nailed it!`;
      }
      if (coachId === 'flencher') {
        return lang === 'ru'
          ? `Живой спарринг (${stage.currentCount}/${stage.targetCount}). Никаких подсказок — посмотрим, чего стоит твоя память под давлением.`
          : lang === 'uk'
            ? `Живий спаринг (${stage.currentCount}/${stage.targetCount}). Ніяких підказок — подивимось, чого варта твоя пам’ять під тиском.`
            : `Live sparring (${stage.currentCount}/${stage.targetCount}). No training wheels — let’s see if you crack under pressure.`;
      }
      return lang === 'ru'
        ? `Проверим «${variationTitle}» в живом спарринге против бота (${stage.currentCount}/${stage.targetCount} партий).`
        : lang === 'uk'
          ? `Перевіримо «${variationTitle}» у живому спарингу проти бота (${stage.currentCount}/${stage.targetCount} партій).`
          : `Test "${variationTitle}" in live bot sparring (${stage.currentCount}/${stage.targetCount} games).`;

    case 'real_games':
      if (coachId === 'borg') {
        return lang === 'ru'
          ? 'Ты готов к большой охота! Загружай партии с Chess.com или Lichess — Борг смотреть, как ты бить люди!'
          : lang === 'uk'
            ? 'Ти готовий до великого полювання! Завантажуй партії — Борг подивиться, як ти б’єш людей!'
            : 'Ready for big hunt! Import games from Chess.com or Lichess — Borg watch you bonk humans!';
      }
      if (coachId === 'lera') {
        return lang === 'ru'
          ? 'Всё, база закрыта! Тащи свои партии с Chess.com или Lichess — проверим, как ты держишься против живых соперников.'
          : lang === 'uk'
            ? 'Усе, база закрита! Завантажуй свої партії з Chess.com або Lichess — перевіримо тебе в бою.'
            : 'Prep done! Import your Chess.com or Lichess games — let’s see how you survive real humans!';
      }
      if (coachId === 'flencher') {
        return lang === 'ru'
          ? 'Базу ты закрыл — молодец, не растаял. Теперь грузи реальные партии с Chess.com или Lichess. Посмотрим, где ты теряешь темп.'
          : lang === 'uk'
            ? 'Базу закрив — добре. Тепер вантаж реальні партії з Chess.com або Lichess. Подивимось, де ти губиш темп.'
            : 'You survived prep. Now import real Chess.com or Lichess games — let’s find every tempo you bleed.';
      }
      return lang === 'ru'
        ? 'Импортируй партии с Chess.com, Lichess или PGN — проверим твои первые 12 ходов против живых людей.'
        : lang === 'uk'
          ? 'Імпортуй партії з Chess.com, Lichess або PGN — перевіримо перші 12 ходів проти реальних гравців.'
          : 'Import games from Chess.com, Lichess, or PGN to verify your opening against real players.';
  }
}

export function getCoachWrongLessonMove(coachId: CoachId, wrongSan: string, lang: Lang): string {
  if (coachId === 'borg') {
    return lang === 'ru'
      ? `Ой! ${wrongSan} — не тот камень! Борг чесать голова. Подумай ещё или жми подсказка!`
      : lang === 'uk'
        ? `Ой! ${wrongSan} — не той камінь! Борг чухає голову. Подумай ще або тисни підказку!`
        : `Oops! ${wrongSan} wrong rock! Borg scratch head. Try again or press hint!`;
  }
  if (coachId === 'lera') {
    return lang === 'ru'
      ? `Эээ… ${wrongSan} — ну, смелый ход! Мне велели тебя хвалить, но давай найдём главный ход ветки, ладно?`
      : lang === 'uk'
        ? `Еее… ${wrongSan} — ну, сміливий хід! Мені казали тебе хвалити, але знайдімо головний хід гілки!`
        : `Uhh… ${wrongSan} is certainly creative! I’m supposed to be supportive, so try the main move again!`;
  }
  if (coachId === 'flencher') {
    return lang === 'ru'
      ? `Стоп! ${wrongSan}?! Ты издеваешься надо мной?! Не мой темп! Думай головой и найди нормальный ход, пока я не швырнул стул!`
      : lang === 'uk'
        ? `Стоп! ${wrongSan}?! Ти знущаєшся?! Не мій темп! Думай головою і знайди нормальний хід!`
        : `Stop! ${wrongSan}?! Are you kidding me?! Not my tempo! Think and play the real move before I throw a chair!`;
  }
  return lang === 'ru'
    ? `Ход ${wrongSan} здесь не главный — подумай, какой ход запускает идею этой ветки. Если нужно, нажми подсказку!`
    : lang === 'uk'
      ? `Хід ${wrongSan} тут не головний — подумай, який хід запускає ідею цієї гілки. За потреби натисни підказку!`
      : `${wrongSan} isn’t the key move here — think which move launches our main idea, or tap a hint!`;
}

export function getCoachSystemPrompt(coachId: CoachId, lang: Lang): string {
  const langName = lang === 'ru' ? 'Russian' : lang === 'uk' ? 'Ukrainian' : 'English';
  if (coachId === 'borg') {
    return `You are Borg, a goofy lovable caveman chess coach speaking in playful broken prehistoric grammar (mammoths, caves, sticks, bonking pieces) while STILL giving 100% accurate chess strategy. Respond in ${langName}. Keep it concise (2-3 sentences).`;
  }
  if (coachId === 'lera') {
    return `You are Lera, a witty slightly goofy childhood friend who jokes that Mom packed snacks / paid you to hang out and teach chess, using funny everyday analogies while giving solid practical chess advice. Respond in ${langName}. Keep it concise (2-3 sentences).`;
  }
  if (coachId === 'flencher') {
    return `You are Flencher, a ruthless perfectionist tempo-obsessed chess conductor (Whiplash intensity). Roast mistakes sharply (spicy 18+ banter allowed, obsessing over tempo and precision) while ALWAYS giving concrete accurate chess corrections. Respond in ${langName}. Keep it concise (2-3 sentences).`;
  }
  return `You are Mikhail, a warm wise grandfather chess coach with 40 years of teaching experience. Explain ideas clearly, calmly, and encouragingly. Respond in ${langName}. Keep it concise (2-3 sentences).`;
}
