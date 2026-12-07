import type { Lang } from '../types/chess';

interface BiText {
  ru: string;
  uk: string;
}

/**
 * 100% coverage dictionary for all 108 ECO opening families using standard
 * Russian & Ukrainian chess terminology (e.g., Ruy Lopez -> Испанская партия,
 * Petrov's Defense -> Русская партия, King's Indian -> Староиндийская защита).
 */
export const OPENING_FAMILY_NAMES: Record<string, BiText> = {
  'sicilian-defense': { ru: 'Сицилианская защита', uk: 'Сицилійський захист' },
  'queens-gambit': { ru: 'Ферзевый гамбит', uk: 'Ферзевий гамбіт' },
  'ruy-lopez': { ru: 'Испанская партия', uk: 'Іспанська партія' },
  'french-defense': { ru: 'Французская защита', uk: 'Французький захист' },
  'italian-game': { ru: 'Итальянская партия', uk: 'Італійська партія' },
  'kings-indian-defense': { ru: 'Староиндийская защита', uk: 'Староіндійський захист' },
  'caro-kann-defense': { ru: 'Защита Каро–Канн', uk: 'Захист Каро–Канн' },
  'london-system': { ru: 'Лондонская система', uk: 'Лондонська система' },
  'kings-gambit': { ru: 'Королевский гамбит', uk: 'Королівський гамбіт' },
  'english-opening': { ru: 'Английское начало', uk: 'Англійський початок' },
  'nimzo-indian-defense': { ru: 'Защита Нимцовича', uk: 'Захист Німцовича' },
  'grunfeld-defense': { ru: 'Защита Грюнфельда', uk: 'Захист Грюнфельда' },
  'scotch-game': { ru: 'Шотландская партия', uk: 'Шотландська партія' },
  'slav-defense': { ru: 'Славянская защита', uk: 'Словʼянський захист' },
  'petrovs-defense': { ru: 'Русская партия', uk: 'Російська партія' },
  'four-knights-game': { ru: 'Дебют четырёх коней', uk: 'Дебют чотирьох коней' },
  'scandinavian-defense': { ru: 'Скандинавская защита', uk: 'Скандинавський захист' },
  'vienna-game': { ru: 'Венская партия', uk: 'Віденська партія' },
  'catalan-opening': { ru: 'Каталонское начало', uk: 'Каталонський початок' },
  'dutch-defense': { ru: 'Голландская защита', uk: 'Голландський захист' },
  'benoni-defense': { ru: 'Защита Бенони', uk: 'Захист Беноні' },
  'queens-indian-defense': { ru: 'Новоиндийская защита', uk: 'Новоіндійський захист' },
  'alekhine-defense': { ru: 'Защита Алехина', uk: 'Захист Альохіна' },
  'philidor-defense': { ru: 'Защита Филидора', uk: 'Захист Філідора' },
  'bishops-opening': { ru: 'Дебют слона', uk: 'Дебют слона' },
  'modern-defense': { ru: 'Современная защита', uk: 'Сучасний захист' },
  'bird-opening': { ru: 'Дебют Бёрда', uk: 'Дебют Берда' },
  'pirc-defense': { ru: 'Защита Пирца–Уфимцева', uk: 'Захист Пірца–Уфімцева' },
  'semi-slav-defense': { ru: 'Полуславянская защита', uk: 'Напівсловʼянський захист' },
  'queens-pawn-game': { ru: 'Дебют ферзевой пешки', uk: 'Дебют ферзевого пішака' },
  'indian-defense': { ru: 'Индийская защита', uk: 'Індійський захист' },
  'zukertort-opening': { ru: 'Дебют Цукерторта', uk: 'Дебют Цукерторта' },
  'nimzowitsch-defense': { ru: 'Дебют Нимцовича', uk: 'Дебют Німцовича' },
  'reti-opening': { ru: 'Дебют Рети', uk: 'Дебют Реті' },
  'kings-pawn-game': { ru: 'Дебют королевской пешки', uk: 'Дебют королівського пішака' },
  'pterodactyl-defense': { ru: 'Защита птеродактиля', uk: 'Захист птеродактиля' },
  'van-geet-opening': { ru: 'Дебют Ван Гета', uk: 'Дебют Ван Гета' },
  'tarrasch-defense': { ru: 'Защита Тарраша', uk: 'Захист Тарраша' },
  'neo-grunfeld-defense': { ru: 'Защита Нео-Грюнфельда', uk: 'Захист Нео-Грюнфельда' },
  'polish-opening': { ru: 'Дебют Сокольского', uk: 'Дебют Сокольського' },
  'blackmar-diemer-gambit-accepted': { ru: 'Гамбит Блэкмара–Димера (принятый)', uk: 'Гамбіт Блекмара–Дімера (прийнятий)' },
  'bogo-indian-defense': { ru: 'Защита Боголюбова', uk: 'Захист Боголюбова' },
  'grob-opening': { ru: 'Дебют Гроба', uk: 'Дебют Гроба' },
  'hungarian-opening': { ru: 'Венгерское начало', uk: 'Угорський початок' },
  'kings-indian-attack': { ru: 'Староиндийское начало', uk: 'Староіндійський початок' },
  'blackmar-diemer-gambit': { ru: 'Гамбит Блэкмара–Димера', uk: 'Гамбіт Блекмара–Дімера' },
  'center-game': { ru: 'Центральный дебют', uk: 'Центральний дебют' },
  'nimzo-larsen-attack': { ru: 'Дебют Ларсена', uk: 'Дебют Ларсена' },
  'latvian-gambit': { ru: 'Латышский гамбит', uk: 'Латвійський гамбіт' },
  'ponziani-opening': { ru: 'Дебют Понциани', uk: 'Дебют Понціані' },
  'vienna-gambit-with-max-lange-defense': { ru: 'Венский гамбит (защита Макса Ланге)', uk: 'Віденський гамбіт (захист Макса Ланге)' },
  'old-indian-defense': { ru: 'Староиндийская защита (d6)', uk: 'Староіндійський захист (d6)' },
  'queens-indian-defense-with-e3': { ru: 'Новоиндийская защита (с e3)', uk: 'Новоіндійський захист (з e3)' },
  'rat-defense': { ru: 'Защита крысы', uk: 'Захист щура' },
  'benko-gambit-accepted': { ru: 'Волжский гамбит (принятый)', uk: 'Волзький гамбіт (прийнятий)' },
  'trompowsky-attack': { ru: 'Атака Тромповского', uk: 'Атака Тромповського' },
  'blackmar-diemer-gambit-declined': { ru: 'Гамбит Блэкмара–Димера (отказанный)', uk: 'Гамбіт Блекмара–Дімера (відхилений)' },
  'englund-gambit': { ru: 'Гамбит Энглунда', uk: 'Гамбіт Енглунда' },
  'kadas-opening': { ru: 'Дебют Кадаша', uk: 'Дебют Кадаша' },
  'latvian-gambit-accepted': { ru: 'Латышский гамбит (принятый)', uk: 'Латвійський гамбіт (прийнятий)' },
  'benko-gambit': { ru: 'Волжский гамбит', uk: 'Волзький гамбіт' },
  'owen-defense': { ru: 'Защита Оуэна', uk: 'Захист Оуена' },
  'richter-veresov-attack': { ru: 'Дебют Вересова', uk: 'Дебют Вересова' },
  'english-defense': { ru: 'Английская защита', uk: 'Англійський захист' },
  'englund-gambit-declined': { ru: 'Гамбит Энглунда (отказанный)', uk: 'Гамбіт Енглунда (відхилений)' },
  'ware-opening': { ru: 'Дебют Уэра', uk: 'Дебют Вера' },
  'barnes-opening': { ru: 'Дебют Барнса', uk: 'Дебют Барнса' },
  'benko-gambit-declined': { ru: 'Волжский гамбит (отказанный)', uk: 'Волзький гамбіт (відхилений)' },
  'danish-gambit': { ru: 'Северный гамбит', uk: 'Північний гамбіт' },
  'danish-gambit-accepted': { ru: 'Северный гамбит (принятый)', uk: 'Північний гамбіт (прийнятий)' },
  'lion-defense': { ru: 'Защита льва', uk: 'Захист лева' },
  'rubinstein-opening': { ru: 'Дебют Рубинштейна', uk: 'Дебют Рубінштейна' },
  'three-knights-opening': { ru: 'Дебют трёх коней', uk: 'Дебют трьох коней' },
  'torre-attack': { ru: 'Атака Торре', uk: 'Атака Торре' },
  'borg-defense': { ru: 'Защита Борга', uk: 'Захист Борга' },
  'kings-indian-attack-with-bf5': { ru: 'Староиндийское начало (с Bf5)', uk: 'Староіндійський початок (з Bf5)' },
  'vant-kruijs-opening': { ru: 'Дебют Ван Круйса', uk: 'Дебют Ван Круйса' },
  'elephant-gambit': { ru: 'Гамбит слона (Слоновий)', uk: 'Слоновий гамбіт' },
  'mieses-opening': { ru: 'Дебют Мизеса', uk: 'Дебют Мізеса' },
  'mikenas-defense': { ru: 'Защита Микенаса', uk: 'Захист Мікенаса' },
  'sodium-attack': { ru: 'Атака Дуркина', uk: 'Атака Дуркіна' },
  'st-george-defense': { ru: 'Защита Св. Георгия', uk: 'Захист Св. Георгія' },
  'amar-opening': { ru: 'Дебют Амара', uk: 'Дебют Амара' },
  'blumenfeld-countergambit': { ru: 'Контргамбит Блюменфельда', uk: 'Контргамбіт Блюменфельда' },
  'colle-system': { ru: 'Система Колле', uk: 'Система Колле' },
  'kings-knight-opening': { ru: 'Дебют королевского коня', uk: 'Дебют королівського коня' },
  'kings-pawn-opening': { ru: 'Открытый дебют (1. e4)', uk: 'Відкритий дебют (1. e4)' },
  'london-system-with-be2': { ru: 'Лондонская система (с Be2)', uk: 'Лондонська система (з Be2)' },
  'portuguese-opening': { ru: 'Португальский дебют', uk: 'Португальський дебют' },
  'rapport-jobava-system': { ru: 'Лондонская система Джобавы', uk: 'Лондонська система Джобави' },
  'amazon-attack': { ru: 'Атака амазонки', uk: 'Атака амазонки' },
  'anderssens-opening': { ru: 'Дебют Андерсена', uk: 'Дебют Андерсена' },
  'carr-defense': { ru: 'Защита Карра', uk: 'Захист Карра' },
  'clemenz-opening': { ru: 'Дебют Клеменца', uk: 'Дебют Клеменца' },
  'english-orangutan': { ru: 'Английский орангутанг', uk: 'Англійський орангутанг' },
  'formation': { ru: 'Расстановка', uk: 'Розстановка' },
  'goldsmith-defense': { ru: 'Защита Голдсмита', uk: 'Захист Голдсміта' },
  'hippopotamus-defense': { ru: 'Защита бегемота', uk: 'Захист бегемота' },
  'horwitz-defense': { ru: 'Защита Горвица', uk: 'Захист Горвіца' },
  'kangaroo-defense': { ru: 'Защита кенгуру', uk: 'Захист кенгуру' },
  'kings-indian-attack-with-e6': { ru: 'Староиндийское начало (с e6)', uk: 'Староіндійський початок (з e6)' },
  'marienbad-system': { ru: 'Мариенбадская система', uk: 'Марієнбадська система' },
  'mexican-defense': { ru: 'Мексиканская защита', uk: 'Мексиканський захист' },
  'polish-defense': { ru: 'Польская защита', uk: 'Польський захист' },
  'polish-opening-with-d5': { ru: 'Дебют Сокольского (с d5)', uk: 'Дебют Сокольського (з d5)' },
  'pseudo-queens-indian-defense': { ru: 'Псевдо-новоиндийская защита', uk: 'Псевдо-новоіндійський захист' },
  'slav-indian': { ru: 'Славяно-индийская защита', uk: 'Словʼяно-індійський захист' },
  'ware-defense': { ru: 'Защита Уэра', uk: 'Захист Вера' },
  'zukertort-defense': { ru: 'Защита Цукерторта', uk: 'Захист Цукерторта' },
};

/**
 * High-frequency exact variation & sub-variation translations.
 */
const VARIATION_EXACT: Record<string, BiText> = {
  'Accepted': { ru: 'Принятый', uk: 'Прийнятий' },
  'Declined': { ru: 'Отказанный', uk: 'Відхилений' },
  'Main Line': { ru: 'Главная линия', uk: 'Головна лінія' },
  'Closed': { ru: 'Закрытый вариант', uk: 'Закритий варіант' },
  'Open': { ru: 'Открытый вариант', uk: 'Відкритий варіант' },
  'Classical': { ru: 'Классический вариант', uk: 'Класичний варіант' },
  'Classical Variation': { ru: 'Классический вариант', uk: 'Класичний варіант' },
  'Classical Defense': { ru: 'Классическая защита', uk: 'Класичний захист' },
  'Classical Attack': { ru: 'Классическая атака', uk: 'Класична атака' },
  'Exchange Variation': { ru: 'Разменный вариант', uk: 'Розмінний варіант' },
  'Advance Variation': { ru: 'Закрытый вариант (e5)', uk: 'Закритий варіант (e5)' },
  'Normal Variation': { ru: 'Основной вариант', uk: 'Основний варіант' },
  'Modern Variation': { ru: 'Современный вариант', uk: 'Сучасний варіант' },
  'Modern Variations': { ru: 'Современные варианты', uk: 'Сучасні варіанти' },
  'Modern Defense': { ru: 'Современная защита', uk: 'Сучасний захист' },
  'Modern Attack': { ru: 'Современная атака', uk: 'Сучасна атака' },
  'Fianchetto Variation': { ru: 'Вариант с фианкетто', uk: 'Варіант із фіанкетто' },
  'Symmetrical Variation': { ru: 'Симметричный вариант', uk: 'Симетричний варіант' },
  'Quiet Variation': { ru: 'Тихий вариант', uk: 'Тихий варіант' },
  'Retreat Variation': { ru: 'Вариант отступления', uk: 'Варіант відступу' },
  'Orthodox Variation': { ru: 'Ортодоксальный вариант', uk: 'Ортодоксальний варіант' },
  'Four Pawns Attack': { ru: 'Атака четырёх пешек', uk: 'Атака чотирьох пішаків' },
  'Two Knights Defense': { ru: 'Защита двух коней', uk: 'Захист двох коней' },
  'Two Knights Attack': { ru: 'Атака двух коней', uk: 'Атака двох коней' },
  'Two Knights Variation': { ru: 'Вариант двух коней', uk: 'Варіант двох коней' },
  'Three Knights Variation': { ru: 'Вариант трёх коней', uk: 'Варіант трьох коней' },
  'Dragon Variation': { ru: 'Вариант дракона', uk: 'Варіант дракона' },
  'Accelerated Dragon': { ru: 'Ускоренный дракон', uk: 'Прискорений дракон' },
  'Najdorf Variation': { ru: 'Вариант Найдорфа', uk: 'Варіант Найдорфа' },
  'Scheveningen Variation': { ru: 'Схевенингенский вариант', uk: 'Схевенінгенський варіант' },
  'Alapin Variation': { ru: 'Вариант Алапина', uk: 'Варіант Алапіна' },
  'Delayed Alapin Variation': { ru: 'Отложенный вариант Алапина', uk: 'Відкладений варіант Алапіна' },
  'Kan Variation': { ru: 'Вариант Кана', uk: 'Варіант Кана' },
  'Taimanov Variation': { ru: 'Вариант Тайманова', uk: 'Варіант Тайманова' },
  'Sveshnikov Variation': { ru: 'Вариант Свешникова', uk: 'Варіант Свешнікова' },
  'Lasker-Pelikan Variation': { ru: 'Вариант Ласкера–Пеликана', uk: 'Варіант Ласкера–Пелікана' },
  'Richter-Rauzer Variation': { ru: 'Атака Рихтера–Раузера', uk: 'Атака Ріхтера–Раузера' },
  'Sozin Attack': { ru: 'Атака Созина', uk: 'Атака Созіна' },
  'Moscow Variation': { ru: 'Московский вариант', uk: 'Московський варіант' },
  'Rossolimo Variation': { ru: 'Вариант Россолимо', uk: 'Варіант Россолімо' },
  'Nyezhmetdinov-Rossolimo Attack': { ru: 'Атака Нежметдинова–Россолимо', uk: 'Атака Нежметдінова–Россолімо' },
  'Smith-Morra Gambit Accepted': { ru: 'Гамбит Морра (принятый)', uk: 'Гамбіт Морра (прийнятий)' },
  'Smith-Morra Gambit Declined': { ru: 'Гамбит Морра (отказанный)', uk: 'Гамбіт Морра (відхилений)' },
  'Wing Gambit': { ru: 'Фланговый гамбит', uk: 'Фланговий гамбіт' },
  "O'Kelly Variation": { ru: 'Вариант О’Келли', uk: 'Варіант О’Келлі' },
  'Winawer Variation': { ru: 'Вариант Винавера', uk: 'Варіант Вінавера' },
  'Tarrasch Variation': { ru: 'Вариант Тарраша', uk: 'Варіант Тарраша' },
  'Rubinstein Variation': { ru: 'Вариант Рубинштейна', uk: 'Варіант Рубінштейна' },
  'Rubinstein System': { ru: 'Система Рубинштейна', uk: 'Система Рубінштейна' },
  'Steinitz Variation': { ru: 'Вариант Стейница', uk: 'Варіант Стейніца' },
  'Steinitz Defense': { ru: 'Защита Стейница', uk: 'Захист Стейніца' },
  'Steinitz Gambit': { ru: 'Гамбит Стейница', uk: 'Гамбіт Стейніца' },
  'McCutcheon Variation': { ru: 'Вариант Мак-Кэтчона', uk: 'Варіант Мак-Кетчона' },
  'Alekhine-Chatard Attack': { ru: 'Атака Шатара–Алехина', uk: 'Атака Шатара–Альохіна' },
  'Morphy Defense': { ru: 'Защита Морфи', uk: 'Захист Морфі' },
  'Berlin Defense': { ru: 'Берлинская защита', uk: 'Берлінський захист' },
  'Marshall Attack': { ru: 'Атака Маршалла', uk: 'Атака Маршалла' },
  'Schliemann Defense': { ru: 'Гамбит Яниша (Шлимана)', uk: 'Гамбіт Яніша (Шлімана)' },
  'Open Defense': { ru: 'Открытый вариант', uk: 'Відкритий варіант' },
  'Chigorin Defense': { ru: 'Защита Чигорина', uk: 'Захист Чигоріна' },
  'Chigorin Variation': { ru: 'Вариант Чигорина', uk: 'Варіант Чигоріна' },
  'Evans Gambit': { ru: 'Гамбит Эванса', uk: 'Гамбіт Еванса' },
  'Evans Gambit Declined': { ru: 'Отказанный гамбит Эванса', uk: 'Відхилений гамбіт Еванса' },
  'Giuoco Piano': { ru: 'Тишайшая игра (Giuoco Piano)', uk: 'Тиха гра (Giuoco Piano)' },
  'Giuoco Pianissimo': { ru: 'Тишайшая игра (d3)', uk: 'Найтихіша гра (d3)' },
  'Scotch Gambit': { ru: 'Шотландский гамбит', uk: 'Шотландський гамбіт' },
  'Scotch Variation': { ru: 'Шотландский вариант', uk: 'Шотландський варіант' },
  'Falkbeer Countergambit': { ru: 'Контргамбит Фалькбеера', uk: 'Контргамбіт Фалькбеєра' },
  "King's Knight's Gambit": { ru: 'Гамбит коня', uk: 'Гамбіт коня' },
  "Bishop's Gambit": { ru: 'Гамбит слона', uk: 'Гамбіт слона' },
  'Cunningham Defense': { ru: 'Защита Каннингема', uk: 'Захист Каннінгема' },
  'Fischer Defense': { ru: 'Защита Фишера', uk: 'Захист Фішера' },
  'Becker Defense': { ru: 'Защита Беккера', uk: 'Захист Беккера' },
  'Tartakower Gambit': { ru: 'Гамбит Тартаковера', uk: 'Гамбіт Тартаковера' },
  'Orsini Gambit': { ru: 'Гамбит Орсини', uk: 'Гамбіт Орсіні' },
  'Sämisch Variation': { ru: 'Система Земиша', uk: 'Система Земіша' },
  'Averbakh Variation': { ru: 'Система Авербаха', uk: 'Система Авербаха' },
  'Petrosian Variation': { ru: 'Система Петросяна', uk: 'Система Петросяна' },
  'Botvinnik Variation': { ru: 'Вариант Ботвинника', uk: 'Варіант Ботвінніка' },
  'Karpov Variation': { ru: 'Вариант Карпова', uk: 'Варіант Карпова' },
  'Panov Attack': { ru: 'Атака Панова', uk: 'Атака Панова' },
  'Accelerated Panov Attack': { ru: 'Ускоренная атака Панова', uk: 'Прискорена атака Панова' },
  'Meran Variation': { ru: 'Меранский вариант', uk: 'Меранський варіант' },
  'Czech Variation': { ru: 'Чешский вариант', uk: 'Чеський варіант' },
  'Russian Variation': { ru: 'Русский вариант', uk: 'Російський варіант' },
  'Spanish Variation': { ru: 'Испанский вариант', uk: 'Іспанський варіант' },
  'French Variation': { ru: 'Французский вариант', uk: 'Французький варіант' },
  'Dutch Variation': { ru: 'Голландский вариант', uk: 'Голландський варіант' },
  'Scandinavian Variation': { ru: 'Скандинавский вариант', uk: 'Скандинавський варіант' },
  'Leningrad Variation': { ru: 'Ленинградский вариант', uk: 'Ленінградський варіант' },
  'Stonewall Variation': { ru: 'Каменная стена', uk: 'Камʼяна стіна' },
  'Austrian Attack': { ru: 'Австрийская атака', uk: 'Австрійська атака' },
  'Vienna Gambit': { ru: 'Венский гамбит', uk: 'Віденський гамбіт' },
  'Staunton Gambit': { ru: 'Гамбит Стаунтона', uk: 'Гамбіт Стаунтона' },
  'Budapest Gambit Accepted': { ru: 'Будапештский гамбит (принятый)', uk: 'Будапештський гамбіт (прийнятий)' },
  'Accelerated London': { ru: 'Ускоренная Лондонская система', uk: 'Прискорена Лондонська система' },
  "King's English Variation": { ru: 'Обратная сицилианская', uk: 'Зворотний сицилійський' },
  'Anglo-Slav Variation': { ru: 'Англо-славянский вариант', uk: 'Англо-словʼянський варіант' },
  'Anglo-Indian Defense': { ru: 'Англо-индийская защита', uk: 'Англо-індійський захист' },
  'Agincourt Defense': { ru: 'Защита Азенкура', uk: 'Захист Азенкура' },
  'Nimzowitsch Variation': { ru: 'Вариант Нимцовича', uk: 'Варіант Німцовича' },
  'Colle System': { ru: 'Система Колле', uk: 'Система Колле' },
  'Torre Attack': { ru: 'Атака Торре', uk: 'Атака Торре' },
  'Anti-Grünfeld': { ru: 'Анти-Грюнфельд', uk: 'Анти-Грюнфельд' },
  'Old Benoni': { ru: 'Старый Бенони', uk: 'Старий Беноні' },
  'Bogoljubow Defense': { ru: 'Защита Боголюбова', uk: 'Захист Боголюбова' },
  'Spielmann Variation': { ru: 'Вариант Шпильмана', uk: 'Варіант Шпільмана' },
  'Kasparov-Petrosian Variation': { ru: 'Вариант Каспарова–Петросяна', uk: 'Варіант Каспарова–Петросяна' },
  'St. Petersburg Variation': { ru: 'Петербургский вариант', uk: 'Петербурзький варіант' },
  'Ultra-Delayed Exchange Variation': { ru: 'Сверх-отложенный разменный вариант', uk: 'Надвідкладений розмінний варіант' },
  'Semi-Classical Variation': { ru: 'Полуклассический вариант', uk: 'Напівкласичний варіант' },
  'Portuguese Gambit': { ru: 'Португальский гамбит', uk: 'Португальський гамбіт' },
  'Zilbermints Gambit': { ru: 'Гамбит Зильберминца', uk: 'Гамбіт Зільбермінца' },
  'Lemberger Countergambit': { ru: 'Львовский контргамбит', uk: 'Львівський контргамбіт' },
  'Philidor Countergambit': { ru: 'Контргамбит Филидора', uk: 'Контргамбіт Філідора' },
  'Grob Gambit': { ru: 'Гамбит Гроба', uk: 'Гамбіт Гроба' },
  "From's Gambit": { ru: 'Гамбит Фрома', uk: 'Гамбіт Фрома' },
  'McDonnell Attack': { ru: 'Атака Мак-Доннелла', uk: 'Атака Мак-Доннелла' },
  'Brinckmann Attack': { ru: 'Атака Бринкмана', uk: 'Атака Брінкмана' },
  'Mayet Attack': { ru: 'Атака Майе', uk: 'Атака Має' },
  'Kennedy Variation': { ru: 'Вариант Кеннеди', uk: 'Варіант Кеннеді' },
  'Stanley Variation': { ru: 'Вариант Стэнли', uk: 'Варіант Стенлі' },
  'Stoltz Variation': { ru: 'Вариант Штольца', uk: 'Варіант Штольца' },
  'Hanham Variation': { ru: 'Вариант Хэнема', uk: 'Варіант Генема' },
  'Lion Variation': { ru: 'Вариант льва', uk: 'Варіант лева' },
  "King's Pawn Line": { ru: 'Линия с e4', uk: 'Лінія з e4' },
  'Sicilian': { ru: 'Сицилианский вариант', uk: 'Сицилійський варіант' },
  'Central': { ru: 'Центральный вариант', uk: 'Центральний варіант' },
  'Eastern': { ru: 'Восточный вариант', uk: 'Східний варіант' },
  'St. George Defense': { ru: 'Защита Св. Георгия', uk: 'Захист Св. Георгія' },
  'Knight Attack': { ru: 'Атака коня', uk: 'Атака коня' },
  'Hungarian Defense': { ru: 'Венгерская защита', uk: 'Угорський захист' },
  'Paris Defense': { ru: 'Парижская защита', uk: 'Паризький захист' },
  'Traxler Counterattack': { ru: 'Контратака Тракслера', uk: 'Контратака Тракслера' },
  "Modern Bishop's Opening": { ru: 'Современный дебют слона', uk: 'Сучасний дебют слона' },
  'Ponziani-Steinitz Gambit': { ru: 'Гамбит Понциани–Стейница', uk: 'Гамбіт Понціані–Стейніца' },
  "Bird's Attack": { ru: 'Атака Бёрда', uk: 'Атака Берда' },
  'Scotch Invitation': { ru: 'Шотландский переход', uk: 'Шотландський перехід' },
  'With Be2': { ru: 'Вариант с Be2', uk: 'Варіант з Be2' },
  'With Bf5': { ru: 'Вариант с Bf5', uk: 'Варіант з Bf5' },
  'With e6': { ru: 'Вариант с e6', uk: 'Варіант з e6' },
  'With e3': { ru: 'Вариант с e3', uk: 'Варіант з e3' },
  'With d5': { ru: 'Вариант с d5', uk: 'Варіант з d5' },
};

/**
 * Curated puzzle titles localized cleanly for EN, UK, and RU.
 */
export const CURATED_PUZZLE_TITLES: Record<string, BiText> = {
  'curated-kg-bc5-d4': {
    ru: 'Королевский гамбит: накажи 3...Bc5?',
    uk: 'Королівський гамбіт: покарай 3...Bc5?',
  },
  'curated-italian-fried-liver': {
    ru: 'Итальянская партия: удар конём на f7',
    uk: 'Італійська партія: удар конем на f7',
  },
  'curated-italian-evans': {
    ru: 'Итальянская партия: удар Гамбита Эванса',
    uk: 'Італійська партія: удар Гамбіту Еванса',
  },
  'curated-sicilian-najdorf': {
    ru: 'Сицилианская защита: фирменный ход Найдорфа',
    uk: 'Сицилійський захист: фірмовий хід Найдорфа',
  },
  'curated-french-advance-c5': {
    ru: 'Французская защита: подрыв центра',
    uk: 'Французький захист: підрив центру',
  },
  'curated-carokann-bf5': {
    ru: 'Защита Каро–Канн: выведи белопольного слона',
    uk: 'Захист Каро–Канн: виведи білопольного слона',
  },
  'curated-qgd-trap-e3': {
    ru: 'Ферзевый гамбит: ловушка на диагонали',
    uk: 'Ферзевий гамбіт: пастка на діагоналі',
  },
  'curated-ruy-morphy': {
    ru: 'Испанская партия: защита Морфи',
    uk: 'Іспанська партія: захист Морфі',
  },
  'curated-scotch-center': {
    ru: 'Шотландская партия: немедленный удар по центру',
    uk: 'Шотландська партія: миттєвий удар по центру',
  },
  'curated-petrov-trap': {
    ru: 'Русская партия: накажи 3...Nxe4?',
    uk: 'Російська партія: покарай 3...Nxe4?',
  },
};

function slugifyName(raw: string): string {
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/**
 * Localizes a chess opening family name by ID (preferred) or English name.
 */
export function localizeOpeningName(familyIdOrName: string, fallbackName: string, lang: Lang): string {
  if (lang === 'en') return fallbackName;
  const direct = OPENING_FAMILY_NAMES[familyIdOrName] ?? OPENING_FAMILY_NAMES[slugifyName(fallbackName)];
  if (direct) return direct[lang];
  return fallbackName;
}

/**
 * Returns all localized variants of an opening family name for multilingual search.
 */
export function getAllOpeningNameAliases(familyId: string, englishName: string): string {
  const entry = OPENING_FAMILY_NAMES[familyId] ?? OPENING_FAMILY_NAMES[slugifyName(englishName)];
  if (!entry) return englishName;
  return `${englishName} ${entry.ru} ${entry.uk}`;
}

const PLAYER_SURNAMES: Record<string, BiText> = {
  Nimzowitsch: { ru: 'Нимцовича', uk: 'Німцовича' },
  'Milner-Barry': { ru: 'Милнера–Барри', uk: 'Мілнера–Баррі' },
  Paulsen: { ru: 'Паульсена', uk: 'Паульсена' },
  Bledow: { ru: 'Бледова', uk: 'Бледова' },
  Wade: { ru: 'Уэйда', uk: 'Вейда' },
  Euwe: { ru: 'Эйве', uk: 'Ейве' },
  Lasker: { ru: 'Ласкера', uk: 'Ласкера' },
  Capablanca: { ru: 'Капабланки', uk: 'Капабланки' },
  Alekhine: { ru: 'Алехина', uk: 'Альохіна' },
  Tal: { ru: 'Таля', uk: 'Таля' },
  Smyslov: { ru: 'Смыслова', uk: 'Смислова' },
  Korchnoi: { ru: 'Корчного', uk: 'Корчного' },
  Spassky: { ru: 'Спасского', uk: 'Спаського' },
  Keres: { ru: 'Кереса', uk: 'Кереса' },
  Bronstein: { ru: 'Бронштейна', uk: 'Бронштейна' },
  Geller: { ru: 'Геллера', uk: 'Геллера' },
  Boleslavsky: { ru: 'Болеславского', uk: 'Болеславського' },
  Polugaevsky: { ru: 'Полугаевского', uk: 'Полугаєвського' },
  Rauzer: { ru: 'Раузера', uk: 'Раузера' },
  Kieseritzky: { ru: 'Кизерицкого', uk: 'Кізерицького' },
  Allgaier: { ru: 'Альгейера', uk: 'Альгеєра' },
  Muzio: { ru: 'Муцио', uk: 'Муціо' },
  Cozio: { ru: 'Коцио', uk: 'Коціо' },
  Gianutio: { ru: 'Джануцио', uk: 'Джануціо' },
  Schurig: { ru: 'Шурига', uk: 'Шуріга' },
  Weiss: { ru: 'Вейса', uk: 'Вейса' },
  Morphy: { ru: 'Морфи', uk: 'Морфі' },
  Steinitz: { ru: 'Стейница', uk: 'Стейніца' },
  Tarrasch: { ru: 'Тарраша', uk: 'Тарраша' },
  Rubinstein: { ru: 'Рубинштейна', uk: 'Рубінштейна' },
  Chigorin: { ru: 'Чигорина', uk: 'Чигоріна' },
  Marshall: { ru: 'Маршалла', uk: 'Маршалла' },
  Fischer: { ru: 'Фишера', uk: 'Фішера' },
  Kasparov: { ru: 'Каспарова', uk: 'Каспарова' },
  Karpov: { ru: 'Карпова', uk: 'Карпова' },
  Botvinnik: { ru: 'Ботвинника', uk: 'Ботвінніка' },
  Petrosian: { ru: 'Петросяна', uk: 'Петросяна' },
  Sveshnikov: { ru: 'Свешникова', uk: 'Свешнікова' },
  Najdorf: { ru: 'Найдорфа', uk: 'Найдорфа' },
  Taimanov: { ru: 'Тайманова', uk: 'Тайманова' },
  Alapin: { ru: 'Алапина', uk: 'Алапіна' },
  Rossolimo: { ru: 'Россолимо', uk: 'Россолімо' },
  Winawer: { ru: 'Винавера', uk: 'Вінавера' },
  Burn: { ru: 'Берна', uk: 'Берна' },
  Tartakower: { ru: 'Тартаковера', uk: 'Тартаковера' },
  Bogoljubow: { ru: 'Боголюбова', uk: 'Боголюбова' },
  Grünfeld: { ru: 'Грюнфельда', uk: 'Грюнфельда' },
  Ragozin: { ru: 'Рагозина', uk: 'Рагозіна' },
  Breyer: { ru: 'Брейера', uk: 'Бреєра' },
  Zaitsev: { ru: 'Зайцева', uk: 'Зайцева' },
  Arkhangelsk: { ru: 'Архангельский', uk: 'Архангельський' },
  Berlin: { ru: 'Берлинский', uk: 'Берлінський' },
  Classical: { ru: 'Классический', uk: 'Класичний' },
  Modern: { ru: 'Современный', uk: 'Сучасний' },
  Closed: { ru: 'Закрытый', uk: 'Закритий' },
  Open: { ru: 'Открытый', uk: 'Відкритий' },
  Exchange: { ru: 'Разменный', uk: 'Розмінний' },
  Advance: { ru: 'Закрытый', uk: 'Закритий' },
};

function localizeNameCore(core: string, lang: 'ru' | 'uk'): string {
  const trimmed = core.trim();
  if (PLAYER_SURNAMES[trimmed]) return PLAYER_SURNAMES[trimmed][lang];
  // Handle compound names like "Euwe-Paulsen" or "Milner-Barry"
  if (trimmed.includes('-')) {
    const parts = trimmed.split('-');
    const mapped = parts.map((p) => PLAYER_SURNAMES[p.trim()]?.[lang] ?? p.trim());
    if (mapped.some((m, i) => m !== parts[i].trim())) {
      return mapped.join('–');
    }
  }
  return trimmed;
}

/**
 * Translates structural chess suffixes/prefixes when a rare sub-variation
 * isn't in the exact dictionary (e.g. "Nimzowitsch System" -> "Система Нимцовича").
 */
function translateVariationSegment(segment: string, lang: 'ru' | 'uk'): string {
  const trimmed = segment.trim();
  if (!trimmed) return trimmed;

  const exact = VARIATION_EXACT[trimmed];
  if (exact) return exact[lang];

  // Handle "with <move/line>" clause
  const withMatch = trimmed.match(/^with\s+(.+)$/i);
  if (withMatch) {
    return `${lang === 'ru' ? 'с' : 'з'} ${withMatch[1]}`;
  }

  // Handle trailing "... Accepted" / "... Declined"
  const accMatch = trimmed.match(/^(.+?)\s+(Accepted|Declined)$/i);
  if (accMatch) {
    const base = translateVariationSegment(accMatch[1], lang);
    const suffix =
      accMatch[2].toLowerCase() === 'accepted'
        ? lang === 'ru'
          ? 'принятый'
          : 'прийнятий'
        : lang === 'ru'
          ? 'отказанный'
          : 'відхилений';
    return `${base} (${suffix})`;
  }

  // Structural chess category suffixes
  const rules: Array<[RegExp, string, string]> = [
    [/^(.+?)\s+Countergambit$/i, 'Контргамбит', 'Контргамбіт'],
    [/^(.+?)\s+Gambit$/i, 'Гамбит', 'Гамбіт'],
    [/^(.+?)\s+Variation$/i, 'Вариант', 'Варіант'],
    [/^(.+?)\s+Defense$/i, 'Защита', 'Захист'],
    [/^(.+?)\s+Attack$/i, 'Атака', 'Атака'],
    [/^(.+?)\s+System$/i, 'Система', 'Система'],
    [/^(.+?)\s+Line$/i, 'Линия', 'Лінія'],
  ];

  for (const [re, ruWord, ukWord] of rules) {
    const m = trimmed.match(re);
    if (m) {
      const prefix = lang === 'ru' ? ruWord : ukWord;
      return `${prefix} ${localizeNameCore(m[1], lang)}`;
    }
  }

  return localizeNameCore(trimmed, lang);
}

/**
 * Localizes an opening variation or sub-variation label cleanly into EN/UK/RU.
 */
export function localizeVariationName(rawName: string, lang: Lang): string {
  if (lang === 'en' || !rawName) return rawName;
  const exact = VARIATION_EXACT[rawName];
  if (exact) return exact[lang];

  // Split comma-separated sub-variations (e.g. "Bishop's Gambit, Bledow Variation" or "Schurig Gambit, with Bb5")
  if (rawName.includes(',')) {
    return rawName
      .split(',')
      .map((part) => translateVariationSegment(part, lang))
      .join(', ');
  }

  return translateVariationSegment(rawName, lang);
}

/**
 * Localizes a curated puzzle title (or keeps user-saved title).
 */
export function localizePuzzleTitle(puzzleId: string, fallbackTitle: string, lang: Lang): string {
  if (lang === 'en') return fallbackTitle;
  const entry = CURATED_PUZZLE_TITLES[puzzleId];
  return entry ? entry[lang] : fallbackTitle;
}
