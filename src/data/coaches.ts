import { assetUrl } from '../utils/assetUrl';
import type { CoachId, CourseStageItem, Lang } from '../types/chess';

export type CoachMood = 'neutral' | 'happy' | 'thinking';

export interface CoachMeta {
  id: CoachId;
  name: Record<Lang, string>;
  accentColor: string;
  is18Plus?: boolean;
  /** Disabled coaches remain parked ("Скоро") while their custom voice scripts are refined */
  enabled: boolean;
}

export const COACHES: CoachMeta[] = [
  {
    id: 'mikhail',
    name: { ru: 'Михаил', uk: 'Михайло', en: 'Mikhail' },
    accentColor: '#537c2d',
    enabled: true,
  },
  {
    id: 'borg',
    name: { ru: 'Борг', uk: 'Борг', en: 'Borg' },
    accentColor: '#b86a17',
    enabled: false,
  },
  {
    id: 'lera',
    name: { ru: 'Лера', uk: 'Лера', en: 'Lera' },
    accentColor: '#5f52c7',
    enabled: false,
  },
  {
    id: 'flencher',
    name: { ru: 'Фленчер', uk: 'Фленчер', en: 'Flencher' },
    accentColor: '#c93328',
    is18Plus: true,
    enabled: false,
  },
];

export const ENABLED_COACH_IDS: readonly CoachId[] = COACHES.filter((c) => c.enabled).map((c) => c.id);

export function getCoachMeta(coachId: CoachId): CoachMeta {
  return COACHES.find((c) => c.id === coachId) ?? COACHES[0];
}

export function getCoachName(coachId: CoachId, lang: Lang): string {
  return getCoachMeta(coachId).name[lang];
}

export function getCoachSpriteUrl(coachId: CoachId, mood: CoachMood = 'neutral'): string {
  return assetUrl(`mascot/${coachId}-${mood}.jpg`);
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

  if (stage.comingSoon) {
    if (coachId === 'borg') {
      return lang === 'ru'
        ? `«${stageLabel}» будет сделано позже! Пока точи зубы на этапах 1–4 — идея, линии, ловушки и ответы соперника уже ждут.`
        : lang === 'uk'
          ? `«${stageLabel}» буде зроблено пізніше! Поки гостри зуби на етапах 1–4 — ідея, лінії, пастки й відповіді суперника вже чекають.`
          : `"${stageLabel}" is coming soon! For now sharpen your club on stages 1–4 — idea, lines, traps and deviations are ready.`;
    }
    if (coachId === 'lera') {
      return lang === 'ru'
        ? `«${stageLabel}» ещё допиливаем — будет сделано позже. Пока можно полностью закрыть этапы 1–4 по «${variationTitle}»!`
        : lang === 'uk'
          ? `«${stageLabel}» ще доробляємо — буде зроблено пізніше. Поки можна повністю закрити етапи 1–4 по «${variationTitle}»!`
          : `"${stageLabel}" is coming soon! Meanwhile you can complete all of stages 1–4 for "${variationTitle}".`;
    }
    if (coachId === 'flencher') {
      return lang === 'ru'
        ? `«${stageLabel}» откроется позже. Не ищи отмазок — у тебя уже есть этапы 1–4, сначала доведи их до идеала.`
        : lang === 'uk'
          ? `«${stageLabel}» відкриється пізніше. Не шукай відмазок — у тебе вже є етапи 1–4, спочатку доведи їх до ідеалу.`
          : `"${stageLabel}" is coming soon. No excuses — stages 1–4 are live right now, master them first.`;
    }
    return lang === 'ru'
      ? `Этап «${stageLabel}» будет сделано позже. Сейчас полностью доступны этапы 1–4: идея и план, основные линии, ловушки и ответы соперника.`
      : lang === 'uk'
        ? `Етап «${stageLabel}» буде зроблено пізніше. Зараз повністю доступні етапи 1–4: ідея та план, основні лінії, пастки й відповіді суперника.`
        : `"${stageLabel}" is coming soon. Stages 1–4 (Idea & Plan, Main Lines, Traps & Tactics, Opponent Deviations) are fully ready.`;
  }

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
          ? `Осталось ${left} из ${stage.targetCount} ходов. Никаких «примерно помню» — отработай ветку так, чтобы рука сама шла без заминки.`
          : lang === 'uk'
            ? `Залишилось ${left} з ${stage.targetCount} ходів. Ніяких «приблизно пам’ятаю» — відпрацюй гілку до ідеалу.`
            : `${left} of ${stage.targetCount} moves left. No guessing — drill the branch until it’s automatic.`;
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
          ? 'Базу ты закрыл — молодец, не сломался. Теперь грузи реальные партии с Chess.com или Lichess, разберём твои реальные зевки.'
          : lang === 'uk'
            ? 'Базу закрив — добре. Тепер вантаж реальні партії з Chess.com або Lichess, розберемо твої помилки.'
            : 'You survived prep. Now import real Chess.com or Lichess games — let’s expose your real leaks.';
      }
      return lang === 'ru'
        ? 'Импортируй партии с Chess.com, Lichess или PGN — проверим твои первые 12 ходов против живых людей.'
        : lang === 'uk'
          ? 'Імпортуй партії з Chess.com, Lichess або PGN — перевіримо перші 12 ходів проти реальних гравців.'
          : 'Import games from Chess.com, Lichess, or PGN to verify your opening against real players.';
  }
}

export function getCoachWrongLessonMove(
  coachId: CoachId,
  wrongSan: string,
  lang: Lang,
  attemptIndex = 0,
): string {
  const pick = (pool: string[]) => pool[Math.abs(attemptIndex) % pool.length];

  if (coachId === 'borg') {
    if (lang === 'ru') {
      return pick([
        `Ой! ${wrongSan} — не тот камень! Борг чесать голова. Попробуй другой ход!`,
        `Неа, ${wrongSan} мимо мамонта! Смотри внимательнее на доску!`,
        `${wrongSan}? Борг не понимать! Думай ещё — или жми подсказку!`,
        `Хитрая позиция — ${wrongSan} не сработать. Найди ход сильнее!`,
      ]);
    }
    if (lang === 'uk') {
      return pick([
        `Ой! ${wrongSan} — не той камінь! Борг чухає голову. Спробуй інший хід!`,
        `Ні, ${wrongSan} повз мамонта! Подивись уважніше на дошку!`,
        `${wrongSan}? Борг не розуміє! Думай ще або тисни підказку!`,
      ]);
    }
    return pick([
      `Oops! ${wrongSan} wrong rock! Borg scratch head. Try another move!`,
      `Nope, ${wrongSan} miss mammoth! Look closer at the board!`,
      `${wrongSan}? Borg confused! Think again or tap hint!`,
    ]);
  }

  if (coachId === 'lera') {
    if (lang === 'ru') {
      return pick([
        `Эээ… ${wrongSan} — смело, но мимо идеи! Давай найдём точный ход.`,
        `Не-а, после ${wrongSan} соперник выкрутится. Поищи ещё!`,
        `${wrongSan} — почти, но тут есть вариант пожёстче. Глянь внимательнее!`,
        `Ой, ${wrongSan} не сюда — перечитай подсказку ниже и попробуй снова!`,
      ]);
    }
    if (lang === 'uk') {
      return pick([
        `Еее… ${wrongSan} — сміливо, але повз ідею! Знайдімо точний хід.`,
        `Ні, після ${wrongSan} суперник викрутиться. Пошукай ще!`,
        `${wrongSan} — не сюди, перечитай підказку нижче і спробуй ще раз!`,
      ]);
    }
    return pick([
      `Uhh… ${wrongSan} is creative, but misses the point! Try the sharper move.`,
      `Nope, ${wrongSan} lets the opponent off the hook. Look again!`,
      `${wrongSan} isn’t it — check the cue below and give it another shot!`,
    ]);
  }

  if (coachId === 'flencher') {
    if (lang === 'ru') {
      return pick([
        `Серьёзно, ${wrongSan}? Ты вообще на доску смотришь? Пересчитай.`,
        `Нет. ${wrongSan} — это ход для блица в три ночи. Соберись.`,
        `Мимо. После ${wrongSan} соперник просто скажет спасибо. Ищи сильнее.`,
        `Хватит угадывать. ${wrongSan} ничего не решает — посмотри на главную угрозу.`,
        `Слабо. ${wrongSan} отдаёт инициативу на ровном месте. Ещё раз.`,
        `Ты же не на 800 играешь — выбрось ${wrongSan} и найди жёсткий ход.`,
        `Полумера. С ${wrongSan} партию не выиграть — проверь форсированные ходы.`,
        `Не сюда. ${wrongSan} проходит мимо цели — включи расчёт.`,
      ]);
    }
    if (lang === 'uk') {
      return pick([
        `Серйозно, ${wrongSan}? Ти взагалі на дошку дивишся? Перерахуй.`,
        `Ні. ${wrongSan} — це хід для бліцу о третій ночі. Зберись.`,
        `Повз. Після ${wrongSan} суперник просто подякує. Шукай сильніше.`,
        `Досить вгадувати. ${wrongSan} нічого не вирішує — дивись на головну загрозу.`,
        `Слабко. ${wrongSan} віддає ініціативу на рівному місці. Ще раз.`,
        `Не сюди. Перевір форсовані ходи замість ${wrongSan}.`,
      ]);
    }
    return pick([
      `Seriously, ${wrongSan}? Look at the board and calculate again.`,
      `No. ${wrongSan} is a 3 AM bullet move. Focus.`,
      `Miss. After ${wrongSan} your opponent just says thank you. Dig deeper.`,
      `Stop guessing. ${wrongSan} solves nothing — look at the real threat.`,
      `Weak. ${wrongSan} hands away the initiative for free. Again.`,
      `You’re better than ${wrongSan}. Find the forcing move.`,
    ]);
  }

  if (lang === 'ru') {
    return pick([
      `${wrongSan} здесь не главный — посмотри ещё раз на ключевую идею ниже.`,
      `Нет, после ${wrongSan} мы упускаем суть позиции. Попробуй другой ход.`,
      `Ход ${wrongSan} не решает главную задачу — поищи более точный ответ.`,
      `Не совсем: ${wrongSan} проходит мимо цели. Посмотри на форсированные продолжения.`,
    ]);
  }
  if (lang === 'uk') {
    return pick([
      `${wrongSan} тут не головний — подивись ще раз на ключову ідею нижче.`,
      `Ні, після ${wrongSan} ми втрачаємо суть позиції. Спробуй інший хід.`,
      `Хід ${wrongSan} не вирішує головне завдання — пошукай точніше.`,
    ]);
  }
  return pick([
    `${wrongSan} misses the key idea here — re-read the hint below and try again.`,
    `Not quite — ${wrongSan} lets the main point slip. Look for a sharper move.`,
    `${wrongSan} doesn’t solve the core problem in this position. Try another candidate.`,
  ]);
}

export type TrainerCoachEvent =
  | 'checking'
  | 'correct'
  | 'complete_clean'
  | 'complete_line'
  | 'complete_sparring'
  | 'recall_turn'
  | 'sparring_think'
  | 'sparring_slip'
  | 'entry_skip_tip';

export function getCoachTrainerSpeech(
  coachId: CoachId,
  event: TrainerCoachEvent,
  lang: Lang,
  extra?: { variationTitle?: string; accuracy?: number; evalText?: string },
): string {
  const varName = extra?.variationTitle ?? '';
  const acc = extra?.accuracy ?? 100;

  switch (event) {
    case 'checking':
      if (coachId === 'borg') {
        return lang === 'ru'
          ? 'Хмм… Борг смотреть камень! Секунда, думать голова…'
          : lang === 'uk'
            ? 'Хмм… Борг дивиться на хід! Секунду, думаю…'
            : 'Hmm… Borg look at rock! Hold on, thinking…';
      }
      if (coachId === 'lera') {
        return lang === 'ru'
          ? 'Ого, интересненько — дай-ка прогоню это через движок…'
          : lang === 'uk'
            ? 'Ого, цікавенько — дай прожену через движок…'
            : 'Ooh spicy choice — checking this with the engine…';
      }
      if (coachId === 'flencher') {
        return lang === 'ru'
          ? 'Это ещё что за самодеятельность? Проверяю…'
          : lang === 'uk'
            ? 'Це ще що за самодіяльність? Перевіряю…'
            : 'What kind of improvisation is that? Checking…';
      }
      return lang === 'ru'
        ? 'Интересная идея — секунду, проверяю позицию…'
        : lang === 'uk'
          ? 'Цікава ідея — секунду, перевіряю позицію…'
          : 'Interesting idea — checking the position…';

    case 'correct':
      if (coachId === 'borg') {
        return lang === 'ru'
          ? 'БАМ! Точно в цель! Борг хлопать ладоши!'
          : lang === 'uk'
            ? 'БАМ! Точно в ціль! Борг плескає!'
            : 'BAM! Right on target! Borg clap hands!';
      }
      if (coachId === 'lera') {
        return lang === 'ru'
          ? 'Чётко! Прямо по теории, как по нотам!'
          : lang === 'uk'
            ? 'Чітко! Прямо за теорією, як по нотах!'
            : 'Clean! Straight out of theory!';
      }
      if (coachId === 'flencher') {
        return lang === 'ru'
          ? 'Точно. Не расслабляйся — дальше.'
          : lang === 'uk'
            ? 'Точно. Не розслабляйся — далі.'
            : 'Sharp. Don’t relax — keep going.';
      }
      return lang === 'ru'
        ? 'Отлично — точно по плану ветки!'
        : lang === 'uk'
          ? 'Чудово — точно за планом гілки!'
          : 'Great — right on the main plan!';

    case 'complete_clean':
      if (coachId === 'borg') {
        return lang === 'ru'
          ? 'ООО! Без единый ошибка! Рука сама знать дорога! Идём дальше!'
          : lang === 'uk'
            ? 'ООО! Без жодної помилки! Рука сама знає дорогу!'
            : 'OOO! Zero mistakes! Hand know path by itself!';
      }
      if (coachId === 'lera') {
        return lang === 'ru'
          ? 'Ни единой осечки! Слушай, да ты эту ветку реально выучил — погнали к следующей!'
          : lang === 'uk'
            ? 'Жодної осічки! Ти цю гілку реально вивчив — до наступної!'
            : 'Zero misses! You actually locked this branch down — next one!';
      }
      if (coachId === 'flencher') {
        return lang === 'ru'
          ? 'Безупречно. Наконец-то похоже на настоящие шахматы. Следующая ветка.'
          : lang === 'uk'
            ? 'Бездоганно. Нарешті схоже на справжні шахи. Наступна гілка.'
            : 'Spotless. Finally looks like real chess. Next branch.';
      }
      return lang === 'ru'
        ? 'Безупречное повторение по памяти! Ветка закреплена — переходим дальше.'
        : lang === 'uk'
          ? 'Бездоганне повторення з пам’яті! Гілку закріплено — рухаємось далі.'
          : 'Flawless recall from memory! Branch locked in — ready for the next one.';

    case 'complete_line':
      if (coachId === 'borg') {
        return lang === 'ru'
          ? 'Ветка пройден! Можно повторить без подсказка, чтобы голова запомнить навсегда!'
          : lang === 'uk'
            ? 'Гілку пройдено! Можна повторити без підказок, щоб запам’ятати назавжди!'
            : 'Branch done! Repeat with no hints so brain keep forever!';
      }
      if (coachId === 'lera') {
        return lang === 'ru'
          ? 'Ветку разобрали! Прогони разок по памяти без подсказок или переходи к следующей.'
          : lang === 'uk'
            ? 'Гілку розібрали! Прожени раз по пам’яті або переходь до наступної.'
            : 'Branch done! Run it once from memory or hop to the next line.';
      }
      if (coachId === 'flencher') {
        return lang === 'ru'
          ? 'Прошёл с подсказками — это ещё не мастерство. Повтори по памяти чисто или бери следующую ветку.'
          : lang === 'uk'
            ? 'Пройшов із підказками — це ще не майстерність. Повтори чисто або бери наступну.'
            : 'Passing with hints isn’t mastery. Run it clean from memory or take the next branch.';
      }
      return lang === 'ru'
        ? 'Ветка пройдена! Рекомендую прогнать её ещё раз по памяти — так ходы закрепятся намертво.'
        : lang === 'uk'
          ? 'Гілку пройдено! Раджу прогнати її ще раз з пам’яті — так ходи закріпляться назавжди.'
          : 'Branch complete! Run a clean recall pass to lock the moves into long-term memory.';

    case 'complete_sparring':
      if (coachId === 'borg') {
        return lang === 'ru'
          ? `Бой кончился! Точность ${acc}%! Железный мозг чесать железный лоб!`
          : lang === 'uk'
            ? `Бій закінчився! Точність ${acc}%! Залізний мозок здивований!`
            : `Fight over! ${acc}% accuracy! Metal brain confused!`;
      }
      if (coachId === 'lera') {
        return lang === 'ru'
          ? `Спарринг завершён — ${acc}% точности! Неплохо так размяли бота, можно возвращаться к курсу.`
          : lang === 'uk'
            ? `Спаринг завершено — ${acc}% точності! Гарно розім’яли бота.`
            : `Sparring done — ${acc}% accuracy! Solid battle, ready to head back to the course.`;
      }
      if (coachId === 'flencher') {
        return lang === 'ru'
          ? acc >= 85
            ? `${acc}% точности. Сносно. Можешь идти дальше или сыграть ещё партию, чтобы выжать максимум.`
            : `${acc}% точности — слабовато. Переиграй и не отдавай инициативу на ровном месте.`
          : lang === 'uk'
            ? acc >= 85
              ? `${acc}% точності. Непогано. Можеш іти далі або зіграти ще.`
              : `${acc}% точності — слабко. Переграй і тримай позицію.`
            : acc >= 85
              ? `${acc}% accuracy. Passable. Move on or play another clean round.`
              : `${acc}% accuracy — sloppy. Play again and hold the initiative.`;
      }
      return lang === 'ru'
        ? `Спарринг завершён с точностью ${acc}%! Отличная проверка дебюта в живой игре.`
        : lang === 'uk'
          ? `Спаринг завершено з точністю ${acc}%! Чудова перевірка дебюту в живій грі.`
          : `Sparring complete at ${acc}% accuracy! Solid live test of your opening.`;

    case 'recall_turn':
      if (coachId === 'borg') {
        return lang === 'ru'
          ? 'Теперь сам! Без подсказка — покажи, что голова запомнить!'
          : lang === 'uk'
            ? 'Тепер сам! Без підказок — покажи, що запам’ятав!'
            : 'Now by yourself! No hints — show what brain remember!';
      }
      if (coachId === 'lera') {
        return lang === 'ru'
          ? 'Контрольный прогон по памяти! Я молчу, твой ход.'
          : lang === 'uk'
            ? 'Контрольний прогін з пам’яті! Я мовчу, твій хід.'
            : 'Memory check! I’m staying quiet — your move.';
      }
      if (coachId === 'flencher') {
        return lang === 'ru'
          ? 'Без подсказок. Покажи, что ты реально знаешь порядок ходов.'
          : lang === 'uk'
            ? 'Без підказок. Покажи, що реально знаєш порядок ходів.'
            : 'No training wheels. Prove you actually know the move order.';
      }
      return lang === 'ru'
        ? 'Контрольное повторение по памяти — сделай следующий ход ветки самостоятельно.'
        : lang === 'uk'
          ? 'Контрольне повторення з пам’яті — зроби наступний хід самостійно.'
          : 'Active recall pass — play the next branch move from memory.';

    case 'sparring_think':
      if (coachId === 'borg') {
        return lang === 'ru'
          ? 'Бот думать… скрипеть шестерёнка…'
          : lang === 'uk'
            ? 'Бот думає… скрипить шестернями…'
            : 'Bot thinking… metal gears squeaking…';
      }
      if (coachId === 'lera') {
        return lang === 'ru'
          ? 'Бот призадумался — посмотрим, что выкинет.'
          : lang === 'uk'
            ? 'Бот замислився — подивимось, що викине.'
            : 'Bot is thinking — let’s see what it tries.';
      }
      if (coachId === 'flencher') {
        return lang === 'ru'
          ? 'Соперник считает ответ. Готовься реагировать мгновенно.'
          : lang === 'uk'
            ? 'Суперник рахує відповідь. Готуйся реагувати миттєво.'
            : 'Opponent calculating. Be ready to punish on sight.';
      }
      return lang === 'ru'
        ? 'Ход соперника — смотрим, какую линию он выберет…'
        : lang === 'uk'
          ? 'Хід суперника — дивимось, яку лінію він обере…'
          : 'Opponent’s turn — seeing which line they pick…';

    case 'sparring_slip':
      if (coachId === 'borg') {
        return lang === 'ru'
          ? 'ОЙ-ОЙ! Бот уронить дубина! Бей его прямо сейчас!'
          : lang === 'uk'
            ? 'ОЙ-ОЙ! Бот зробив неточність! Бий його просто зараз!'
            : 'OOH! Bot dropped club! Bonk him right now!';
      }
      if (coachId === 'lera') {
        return lang === 'ru'
          ? 'Опа, соперник только что зевнул! Лови момент и накажи его!'
          : lang === 'uk'
            ? 'Опа, суперник щойно схибив! Лови момент і карай!'
            : 'Ooh, the opponent just slipped! Catch the tactic and punish it!';
      }
      if (coachId === 'flencher') {
        return lang === 'ru'
          ? 'Он ошибся! Кровь в воде — найди точное наказание, не спусти шанс!'
          : lang === 'uk'
            ? 'Він помилився! Знайди точне покарання, не проґав шанс!'
            : 'He slipped! Blood in the water — find the exact punishment right now!';
      }
      return lang === 'ru'
        ? 'Соперник допустил неточность — отличный момент перехватить инициативу!'
        : lang === 'uk'
          ? 'Суперник припустився неточності — чудовий момент перехопити ініціативу!'
          : 'Opponent slipped — sharp moment to seize the initiative!';

    case 'entry_skip_tip':
      if (coachId === 'borg') {
        return lang === 'ru'
          ? `Входим в «${varName}». Если начало знать на зубок — жми «К развилке»!`
          : lang === 'uk'
            ? `Входимо в «${varName}». Знаєш початок — тисни «До розвилки»!`
            : `Entering "${varName}". Already know the start? Tap "Skip to fork"!`;
      }
      if (coachId === 'lera') {
        return lang === 'ru'
          ? `Выставляем старт «${varName}». Если первые ходы уже на автомате — смело жми «К развилке».`
          : lang === 'uk'
            ? `Виставляємо старт «${varName}». Якщо перші ходи на автоматі — тисни «До розвилки».`
            : `Setting up "${varName}". If the move order is muscle memory, tap "Skip to fork".`;
      }
      if (coachId === 'flencher') {
        return lang === 'ru'
          ? `Стартовый порядок «${varName}». Знаешь его без запинки — жми «К развилке», не трать время впустую.`
          : lang === 'uk'
            ? `Стартовий порядок «${varName}». Знаєш без запинки — тисни «До розвилки».`
            : `Setup order for "${varName}". Already know it cold? Tap "Skip to fork" and get straight to the fight.`;
      }
      return lang === 'ru'
        ? `Выходим на табию «${varName}». Если стартовый порядок уже знаешь — жми «К развилке».`
        : lang === 'uk'
          ? `Виходимо на табію «${varName}». Якщо стартовий порядок уже знаєш — тисни «До розвилки».`
          : `Stepping into "${varName}". Already know the setup order? Tap "Skip to fork".`;
  }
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
