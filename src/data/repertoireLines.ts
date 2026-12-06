import { Chess } from 'chess.js';
import type { Lang, OpeningStep, Side } from '../types/chess';

export interface TrainingMoveNote {
  /** Short category badge (e.g. "Развилка", "Тактический удар", "План") */
  tag?: Record<Lang, string>;
  /** Concrete strategic/tactical coaching clue shown on this player turn (supports <RichChessText />) */
  explanation: Record<Lang, string>;
  /** Brief context on the opponent's immediately preceding move (shown when opponent deviates or threatens) */
  opponentContext?: Record<Lang, string>;
}

export interface TrainingLine {
  id: string;
  /** Clean human branch title (no ugly raw ASCII move dumps) */
  title: Record<Lang, string>;
  /** Short 1-sentence description of the strategic clash in this branch */
  summary: Record<Lang, string>;
  /** 0-indexed ply in `steps` where this line diverges from its closest earlier sibling (0 for main line) */
  forkPly: number;
  /** SAN of the opponent's deviating move at `forkPly` (for visual MoveTokenBadge in branch picker & fork callout) */
  forkMoveSan?: string;
  /** Side of the move at `forkPly` */
  forkMoveSide?: Side;
  /** SAN of the main-line move that the opponent replaced at `forkPly` */
  forkReplacedSan?: string;
  /** Clear explanation of HOW this branch differs from the main line and WHY our plan changes */
  forkReason?: Record<Lang, string>;
  /** Concrete tactical/positional takeaway shown once the user finishes the line */
  completionSummary: Record<Lang, string>;
  /** Full verified sequence of moves from move 1 */
  steps: OpeningStep[];
  /** Per-step coaching notes keyed by 0-based index in `steps` */
  moveNotes: Record<number, TrainingMoveNote>;
  /** True for hand-crafted ChessReps-grade lines, false for universal ECO auto-extracted lines */
  isCurated: boolean;
}

interface CuratedLineSpec {
  id: string;
  title: Record<Lang, string>;
  summary: Record<Lang, string>;
  forkPly: number;
  forkReplacedSan?: string;
  forkReason?: Record<Lang, string>;
  completionSummary: Record<Lang, string>;
  sans: string[];
  moveNotes: Record<number, TrainingMoveNote>;
}

function compileCuratedLine(spec: CuratedLineSpec): TrainingLine {
  const chess = new Chess();
  const steps: OpeningStep[] = [];
  for (let i = 0; i < spec.sans.length; i++) {
    const mv = chess.move(spec.sans[i]);
    if (!mv) {
      throw new Error(`Illegal curated move "${spec.sans[i]}" in line "${spec.id}" at ply ${i + 1}`);
    }
    steps.push({
      san: mv.san,
      uci: `${mv.from}${mv.to}${mv.promotion ?? ''}`,
      fen: chess.fen(),
      ply: i + 1,
    });
  }

  const forkStep = spec.forkPly > 0 ? steps[spec.forkPly] : undefined;
  return {
    id: spec.id,
    title: spec.title,
    summary: spec.summary,
    forkPly: spec.forkPly,
    forkMoveSan: forkStep?.san,
    forkMoveSide: forkStep ? (forkStep.ply % 2 === 1 ? 'white' : 'black') : undefined,
    forkReplacedSan: spec.forkReplacedSan,
    forkReason: spec.forkReason,
    completionSummary: spec.completionSummary,
    steps,
    moveNotes: spec.moveNotes,
    isCurated: true,
  };
}

/**
 * Hand-crafted, ChessReps-grade canonical repertoires:
 * - Zero contradictory player moves for the same FEN across all branches of a track.
 * - Zero trivial 1-move duplicates: every branch diverges on a meaningful opponent system
 *   and plays 6–18 moves deep to a concrete tactical/strategic culmination.
 */
const CURATED_SPECS: Record<string, CuratedLineSpec[]> = {
  'sicilian-defense::dragon-variation::black': [
    // =========================================================================
    // LINE 1: MAIN LINE — YUGOSLAV ATTACK 9. O-O-O (C-FILE CRUSH + Rxc3!)
    // =========================================================================
    {
      id: 'dragon-b-yugoslav-9-ooo-cfile',
      title: {
        ru: 'Югославская без слона — штурм по линии c',
        uk: 'Югославська без слона — штурм по лінії c',
        en: 'Yugoslav 9.O-O-O — C-File Crush',
      },
      summary: {
        ru: 'Главная гонка на встречных флангах: белые сразу рокируют в длинную и двигают g4-h4-h5, а мы бьём по королю жертвой качества.',
        uk: 'Головна гонка на зустрічних флангах: білі одразу рокірують у довгу й штовхають g4-h4-h5, а ми б’ємо по королю жертвою якості.',
        en: 'The flagship opposite-side castling race: White launches g4-h4-h5 immediately, and Black demolishes the king shelter with the signature exchange sacrifice.',
      },
      forkPly: 0,
      completionSummary: {
        ru: 'Король белых вскрыт: жертва качества 15...Rxc3! сломала пешечное прикрытие, ферзь ворвался на c3, а вторая ладья на c8 создаёт решающие угрозы по вертикали c и против пешки f3.',
        uk: 'Короля білих розкрито: жертва якості 15...Rxc3! зруйнувала пішаковий щит, ферзь увірвався на c3, а друга тура на c8 створює вирішальні загрози по вертикалі c.',
        en: 'White’s king is shattered: 15...Rxc3! tore open the pawn shield, your queen invaded c3, and the second rook on c8 piles decisive pressure onto c2 and f3.',
      },
      sans: [
        'e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'g6',
        'Be3', 'Bg7', 'f3', 'O-O', 'Qd2', 'Nc6', 'O-O-O', 'Bd7', 'g4', 'Rc8',
        'h4', 'Ne5', 'h5', 'Qa5', 'hxg6', 'fxg6', 'Bh6', 'Bxh6', 'Qxh6', 'Rxc3',
        'bxc3', 'Qxc3', 'Nb3', 'Rc8',
      ],
      moveNotes: {
        9: {
          tag: { ru: 'Вход в Дракон', uk: 'Вхід у Дракон', en: 'Enter the Dragon' },
          explanation: {
            ru: 'Открываем диагональ для нашего главного орудия — чернопольного слона. Он будет резать весь ферзевый фланг белых.',
            uk: 'Відкриваємо діагональ для нашої головної зброї — чорнопольного слона, який прострілюватиме ферзевий фланг білих.',
            en: 'Prepare to fianchetto your dark-squared bishop — the engine of every Dragon counterattack.',
          },
        },
        11: {
          tag: { ru: 'Слон Дракона', uk: 'Слон Дракона', en: 'Dragon Bishop' },
          explanation: {
            ru: 'Выводим слона на большую диагональ. Важно: не трогай пока коня d4 и не прыгай 6...Ng4?? — на это последует 7. Bb5+ с потерей фигуры.',
            uk: 'Виводимо слона на велику діагональ. Не стрибай 6...Ng4?? — отримаєш 7. Bb5+ із втратою фігури.',
            en: 'Place the bishop on the long diagonal. Avoid premature 6...Ng4?? which walks into 7. Bb5+.',
          },
        },
        13: {
          tag: { ru: 'Безопасность короля', uk: 'Безпека короля', en: 'King Safety' },
          explanation: {
            ru: 'Белые укрепили центр ходом 7. f3 (Югославская атака). Сразу уводим короля в рокировку — в центре он попадёт под разгром быстрее, чем на g8.',
            uk: 'Білі зміцнили центр ходом 7. f3 (Югославська атака). Одразу рокіруємо — у центрі король постраждає набагато швидше.',
            en: 'White plays 7. f3 for the Yugoslav Attack. Castle immediately — your king is far safer on g8 than stuck in the center.',
          },
        },
        15: {
          tag: { ru: 'Борьба за центр', uk: 'Боротьба за центр', en: 'Central Tension' },
          explanation: {
            ru: 'Белые построили батарею ферзь + слон на h6. Выводим второго коня на самое активное поле, беря под контроль d4 и открывая путь к c4 или e5.',
            uk: 'Білі збудували батарею на h6. Виводимо другого коня на найактивніше поле під контроль d4 і маршрут до c4 або e5.',
            en: 'White sets up the queen-bishop battery. Develop your queenside knight actively, eyeing d4 and future outposts on c4 or e5.',
          },
        },
        17: {
          tag: { ru: 'Подготовка линии c', uk: 'Підготовка лінії c', en: 'Prepare C-File' },
          opponentContext: {
            ru: 'Белые ушли в длинную рокировку без 9. Bc4 — значит, их атака на короля пойдёт на темп быстрее.',
            uk: 'Білі одразу пішли в довгу рокіровку без 9. Bc4 — їхня атака на короля стартує на темп швидше.',
            en: 'White castled queenside immediately without 9. Bc4, speeding up their kingside pawn storm.',
          },
          explanation: {
            ru: 'Соединяем ладьи и освобождаем дорогу ладье на полуоткрытую вертикаль c — прямо напротив белого короля.',
            uk: 'З’єднуємо тури та звільняємо шлях турі на напіввідкриту вертикаль c — прямо навпроти білого короля.',
            en: 'Connect your rooks so the a8-rook can swing straight to the half-open c-file facing White’s king.',
          },
        },
        19: {
          tag: { ru: 'Захват линии c', uk: 'Захоплення лінії c', en: 'Seize C-File' },
          explanation: {
            ru: 'Белые двинули 10. g4, начиная штурм. Не паникуем и не защищаемся пассивно — ставим ладью на линию атаки против короля белых.',
            uk: 'Білі штовхнули 10. g4. Не захищайся пасивно — став туру на лінію атаки проти короля білих.',
            en: 'White pushes 10. g4 to start the storm. Answer with counterplay: put your rook directly opposite White’s king.',
          },
        },
        21: {
          tag: { ru: 'Форпост для коня', uk: 'Форпост для коня', en: 'Knight Outpost' },
          explanation: {
            ru: 'Прыгаем конём в центр с идеей занять c4 и присматриваться к ослабленной пешке f3 — в гонке атак темпы решают всё.',
            uk: 'Стрибаємо конем у центр з ідеєю зайняти c4 і тиснути на ослабленого пішака f3.',
            en: 'Centralize the knight towards the c4 outpost while eyeing White’s weakened f3-pawn.',
          },
        },
        23: {
          tag: { ru: 'Подключение ферзя', uk: 'Підключення ферзя', en: 'Activate Queen' },
          explanation: {
            ru: 'Белые дошли до h5. Не трать время на пассивную оборону — выводи ферзя на фланг, усиливая связку по линии c и прицел на a2.',
            uk: 'Білі дійшли до h5. Виводь ферзя на фланг, посилюючи тиск на c3 і приціл на a2.',
            en: 'White reaches h5. Bring your queen into the attack on the queenside, pressuring c3 and a2.',
          },
        },
        25: {
          tag: { ru: 'Вскрытие линии f', uk: 'Розкриття лінії f', en: 'Open F-File' },
          explanation: {
            ru: 'Ключевой нюанс Дракона! Забирай пешку именно пешкой f, а не h — так твоя ладья на f8 мгновенно включается в игру по линии f и защищает второй ряд.',
            uk: 'Ключовий нюанс Дракона! Бий саме пішаком f, а не h — тоді тура на f8 миттєво оживає по лінії f.',
            en: 'Crucial Dragon nuance: recapture with the f-pawn, NOT the h-pawn! That immediately activates your f8-rook along the f-file.',
          },
        },
        27: {
          tag: { ru: 'Отвлечение ферзя', uk: 'Відволікання ферзя', en: 'Deflect the Queen' },
          explanation: {
            ru: 'Не жалей слона Дракона: бей на h6! Это заманивает белого ферзя на край доски, отрывая его от защиты коня c3.',
            uk: 'Не шкодуй слона Дракона: бий на h6! Це заманює білого ферзя на край дошки, відриваючи його від захисту коня c3.',
            en: 'Trade on h6 gladly! Capturing lures White’s queen away from defending the critical c3-knight.',
          },
        },
        29: {
          tag: { ru: 'Жертва качества!!', uk: 'Жертва якості!!', en: 'Exchange Sacrifice!!' },
          explanation: {
            ru: 'Фирменный удар Варианта дракона! Ферзь белых ушёл на h6 — круши щит короля жертвой ладьи за коня c3.',
            uk: 'Фірмовий удар Варіанта дракона! Ферзь білих пішов на h6 — розбивай щит короля жертвою тури на c3.',
            en: 'The signature Dragon blow! With White’s queen stranded on h6, smash open the king shelter by sacrificing the rook on c3.',
          },
        },
        31: {
          tag: { ru: 'Вторжение ферзя', uk: 'Вторгнення ферзя', en: 'Queen Invasion' },
          explanation: {
            ru: 'Врываемся ферзём в образовавшуюся брешь — угрожаем матовой атакой и шахом на a1.',
            uk: 'Вриваємось ферзем у пролом — загрожуємо атакою на короля та вторгненням на a1.',
            en: 'Invade the broken queenside with your queen, keeping White’s king under immediate fire.',
          },
        },
        33: {
          tag: { ru: 'Добивание по линии c', uk: 'Добивання по лінії c', en: 'Double Pressure' },
          explanation: {
            ru: 'Белые прикрылись конём на b3. Перебрасывай последнюю резервную фигуру на вертикаль c — пешка c2 трещит, а конь с e5 готов ударить по f3.',
            uk: 'Білі прикрилися конем на b3. Підключай останню резервну туру на вертикаль c — позиція білих сиплеться.',
            en: 'White covers a1 with Nb3. Swing your last reserve rook onto the c-file — c2 is collapsing and Nxf3 looms.',
          },
        },
      },
    },

    // =========================================================================
    // LINE 2: YUGOSLAV 9. O-O-O + 12. Kb1 (FORK & TACTICAL ENDGAME BREAKTHROUGH)
    // =========================================================================
    {
      id: 'dragon-b-yugoslav-9-ooo-kb1',
      title: {
        ru: 'Югославская без слона — ответ на отход короля',
        uk: 'Югославська без слона — відповідь на відхід короля',
        en: 'Yugoslav 9.O-O-O — Punishing 12.Kb1',
      },
      summary: {
        ru: 'Вместо прямого 12. h5 белые делают профилактику 12. Kb1 и прыгают 13. Nd5 — мы меняем ферзей и забираем пешку в тактическом эндшпиле.',
        uk: 'Замість прямого 12. h5 білі грають 12. Kb1 і стрибають 13. Nd5 — ми міняємо ферзів і забираємо пішака в тактичному ендшпілі.',
        en: 'White slows down with 12.Kb1 and tries the 13.Nd5 fork — Black trades queens and turns the tactics against White’s e3-bishop and f3-pawn.',
      },
      forkPly: 22,
      forkReplacedSan: 'h5',
      forkReason: {
        ru: 'Развилка на 12-м ходе: вместо острого 12. h5 белые убирают короля 12. Kb1, чтобы уйти от линии c и подготовить вилку 13. Nd5. План меняется: мы используем открытые линии для тактического перехода в лучший эндшпиль.',
        uk: 'Розвилка на 12-му ході: замість 12. h5 білі грають 12. Kb1, готуючи 13. Nd5. План змінюється: переходимо в тактичний ендшпіль із виграшем матеріалу.',
        en: 'Branch on move 12: instead of 12.h5, White plays prophylactic 12.Kb1 preparing 13.Nd5. Instead of a wild mate race, we punish the tactic and emerge on top in the endgame.',
      },
      completionSummary: {
        ru: 'Чистая тактика: после 13...Qxd2 и 15...Rce8 конь белых на d5 провис, а удар 17...Nxf3! вскрыл диагональ и принёс слона e3 с решающим перевесом.',
        uk: 'Чиста тактика: після 13...Qxd2 і 15...Rce8 білий кінь провис, а удар 17...Nxf3! приніс слона e3 з вирішальною перевагою.',
        en: 'Clean calculation: 13...Qxd2 and 15...Rce8 turned White’s Nd5 raid inside out, and 17...Nxf3! won the e3-bishop with a winning endgame.',
      },
      sans: [
        'e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'g6',
        'Be3', 'Bg7', 'f3', 'O-O', 'Qd2', 'Nc6', 'O-O-O', 'Bd7', 'g4', 'Rc8',
        'h4', 'Ne5', 'Kb1', 'Qa5', 'Nd5', 'Qxd2', 'Nxe7+', 'Kh8', 'Rxd2', 'Rce8',
        'Nd5', 'Nxd5', 'exd5', 'Nxf3', 'Nxf3', 'Rxe3',
      ],
      moveNotes: {
        23: {
          tag: { ru: 'Развилка: ход 12', uk: 'Розвилка: хід 12', en: 'Fork: Move 12' },
          opponentContext: {
            ru: 'Белые притормозили с 12. h5 и ушли королём на b1, готовя прыжок 13. Nd5.',
            uk: 'Білі не пішли 12. h5, а відвели короля на b1, готуючи 13. Nd5.',
            en: 'White skipped 12.h5 for 12.Kb1, stepping off the c-file and threatening 13.Nd5.',
          },
          explanation: {
            ru: 'Всё равно активизируем ферзя на ферзевый фланг — мы не боимся 13. Nd5, потому что у нас есть чёткий тактический ответ с разменом ферзей!',
            uk: 'Усе одно виводимо ферзя на ферзевий фланг — ми не боїмося 13. Nd5, бо маємо чітке тактичне спростування!',
            en: 'Still launch your queen to the queenside — don’t fear 13.Nd5, because Black has a concrete tactical refutation.',
          },
        },
        25: {
          tag: { ru: 'Хладнокровный размен', uk: 'Холоднокровний розмін', en: 'Cool Queen Trade' },
          explanation: {
            ru: 'Белые напали на ферзя и пешку e7. Не отступай пассивно — забирай ферзя белых! После 14. Nxe7+ их конь окажется в ловушке.',
            uk: 'Білі напали на ферзя й e7. Не відступай — забирай білого ферзя! Після 14. Nxe7+ їхній кінь опиниться під ударом.',
            en: 'White forks your queen and e7. Don’t retreat — trade queens right away; White’s knight on e7 will soon be exposed.',
          },
        },
        27: {
          tag: { ru: 'Уход из-под шаха', uk: 'Відхід від шаху', en: 'Step Out of Check' },
          explanation: {
            ru: 'Единственное правильное поле для короля — в угол, подальше от диагональных шахов.',
            uk: 'Єдине правильне поле для короля — у куток, подалі від шахів.',
            en: 'Tuck your king cleanly into the corner, keeping f8 free and avoiding any discovered checks.',
          },
        },
        29: {
          tag: { ru: 'Окружение коня', uk: 'Оточення коня', en: 'Trap the Knight' },
          explanation: {
            ru: 'Теперь контратакуем застрявшего коня e7 и одновременно берем на прицел слона e3 — переводи ладью с линии c на линию e!',
            uk: 'Тепер атакуємо коня e7 і беремо під приціл слона e3 — переводь туру з лінії c на лінію e!',
            en: 'Counterattack the stranded e7-knight while X-raying the e3-bishop along the e-file!',
          },
        },
        31: {
          tag: { ru: 'Уничтожение опоры', uk: 'Знищення опори', en: 'Remove Defender' },
          explanation: {
            ru: 'Конь белых вернулся на d5, перекрывая защиту и держа e3. Меняем его конём с f6, вскрывая диагональ слону g7 и линию e!',
            uk: 'Білий кінь повернувся на d5. Міняй його конем із f6 — це відкриває лінію e для удару по слону!',
            en: 'White’s knight retreats to d5. Trade it off with the f6-knight to open lines against White’s loose kingside.',
          },
        },
        33: {
          tag: { ru: 'Тактический удар!', uk: 'Тактичний удар!', en: 'Tactical Shot!' },
          explanation: {
            ru: 'Слон на e3 остался без пешки-защитницы, а конь d4 перегружен. Бей пешку f3 с нападением на ладью d2 — после взятия коня повиснет слон e3!',
            uk: 'Слон на e3 втратив підтримку, а кінь d4 перевантажений. Бий на f3 з вилкою на туру d2 — після взяття повиснуть фігури по лінії e!',
            en: 'Now strike! Capture the f3-pawn with a fork on the d2-rook — deflecting White’s knight so the e3-bishop drops.',
          },
        },
        35: {
          tag: { ru: 'Сбор урожая', uk: 'Збір урожаю', en: 'Cash In' },
          explanation: {
            ru: 'Забираем беззащитного слона на e3. Ты остался с лишней фигурой/пешечным разгромом и доминирующим слоном Дракона!',
            uk: 'Забираємо беззахисного слона на e3 з вирішальною перевагою в ендшпілі!',
            en: 'Pick off the undefended e3-bishop. You emerge ahead in material with the Dragon bishop ruling the board.',
          },
        },
      },
    },

    // =========================================================================
    // LINE 3: YUGOSLAV 9. Bc4 — QUEENSIDE PAWN STORM + Rc4 / Nxe4 TACTIC
    // =========================================================================
    {
      id: 'dragon-b-yugoslav-9-bc4-queenside',
      title: {
        ru: 'Югославская со слоном на c4 — штурм ферзевого фланга',
        uk: 'Югославська зі слоном на c4 — штурм ферзевого флангу',
        en: 'Yugoslav 9.Bc4 — Queenside Storm & Rc4',
      },
      summary: {
        ru: 'Классическая Югославская с 9. Bc4: размениваем центрального коня на d4, катим пешки b5-a5 и наказываем 14. a4 тактическим ударом Rc4 и Nxe4!',
        uk: 'Класична Югославська з 9. Bc4: міняємо коня на d4, штовхаємо b5-a5 і караємо 14. a4 ударами Rc4 та Nxe4!',
        en: 'Against the classical 9.Bc4 Yugoslav: trade White’s centralized knight on d4, storm with b5-a5, and punish 14.a4 with the Rc4 + Nxe4! tactic.',
      },
      forkPly: 16,
      forkReplacedSan: 'O-O-O',
      forkReason: {
        ru: 'Развилка на 9-м ходе: вместо 9. O-O-O белые выводят слона 9. Bc4, чтобы взять под контроль поле d5 и прицелиться к f7. Отличие для нас: этот слон попадает под темпы по линии c — мы разменяем коня на d4 и снесём фланг пешками b5-a5.',
        uk: 'Розвилка на 9-му ході: замість 9. O-O-O білі грають 9. Bc4, беручи під контроль d5. Цей слон стає мішенню по лінії c — ми розміняємо коня на d4 і підемо в штурм b5-a5.',
        en: 'Branch on move 9: instead of 9.O-O-O, White develops 9.Bc4 to clamp down on d5. That bishop becomes a target along the c-file — we trade on d4 and launch a b5-a5 pawn storm.',
      },
      completionSummary: {
        ru: 'Идеальное наказание: двойной удар 16...Rc4! и промежуточное 17...Nxe4! выиграли центральную пешку и развалили координацию белых.',
        uk: 'Ідеальне покарання: подвійний удар 16...Rc4! та проміжне 17...Nxe4! виграли центрального пішака і зруйнували координацію білих.',
        en: 'Textbook punishment: 16...Rc4! forked both bishops, and the intermediate 17...Nxe4! won a clean central pawn with total domination.',
      },
      sans: [
        'e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'g6',
        'Be3', 'Bg7', 'f3', 'O-O', 'Qd2', 'Nc6', 'Bc4', 'Bd7', 'O-O-O', 'Rc8',
        'Bb3', 'Nxd4', 'Bxd4', 'b5', 'Kb1', 'a5', 'a4', 'bxa4', 'Nxa4', 'Bxa4',
        'Bxa4', 'Rc4', 'Bb3', 'Nxe4', 'fxe4', 'Rxd4',
      ],
      moveNotes: {
        17: {
          tag: { ru: 'Развилка: ход 9', uk: 'Розвилка: хід 9', en: 'Fork: Move 9' },
          opponentContext: {
            ru: 'Белые поставили слона на c4 (вместо 9. O-O-O), запрещая нам подрыв d5.',
            uk: 'Білі поставили слона на c4 (замість 9. O-O-O), блокуючи підрив d5.',
            en: 'White played 9.Bc4 (instead of 9.O-O-O) to stop your ...d5 break.',
          },
          explanation: {
            ru: 'Спокойно развиваем белопольного слона — открываем дорогу ладье на c8, чтобы сразу создать рентген против слона на c4.',
            uk: 'Спокійно виводимо слона, відкриваючи дорогу турі на c8 під рентген слона на c4.',
            en: 'Develop your bishop to d7 — preparing ...Rc8 to X-ray White’s exposed c4-bishop.',
          },
        },
        19: {
          tag: { ru: 'Рентген слона c4', uk: 'Рентген слона c4', en: 'X-Ray the Bishop' },
          explanation: {
            ru: 'Белые рокировали в длинную — ставим ладью напротив их короля и слона c4. Теперь белые обязаны тратить темп на отход слона 11. Bb3!',
            uk: 'Білі рокірували — став туру навпроти їхнього короля й слона c4. Тепер вони змушені витратити темп на 11. Bb3!',
            en: 'White castled queenside. Swing your rook onto the c-file, forcing White to spend a tempo retreating 11.Bb3.',
          },
        },
        21: {
          tag: { ru: 'Размен центрального коня', uk: 'Розмін центрального коня', en: 'Trade Central Knight' },
          explanation: {
            ru: 'Белые пока не двинули h4 — у нас есть время перейти в прямой пешечный штурм! Сначала размениваем сильного центрального коня d4, вскрывая ладью на c8.',
            uk: 'Білі ще не штовхнули h4 — саме час почати пішаковий штурм! Спочатку міняємо сильного коня на d4.',
            en: 'White hasn’t pushed h4 yet, so seize the initiative on the queenside: first trade off White’s centralized d4-knight.',
          },
        },
        23: {
          tag: { ru: 'Штурм ферзевого фланга', uk: 'Штурм ферзевого флангу', en: 'Queenside Storm' },
          explanation: {
            ru: 'Толкаем пешку b вперёд! Угрожаем b4 с прогоном коня c3 и захватом пространства прямо перед белым королём.',
            uk: 'Штовхаємо пішака b уперед — загрожуємо прогнати коня c3 та розкрити білого короля.',
            en: 'Launch your queenside pawns! Pushing b5 threatens b4 to kick the c3-knight and rip open White’s shelter.',
          },
        },
        25: {
          tag: { ru: 'Накат второй волны', uk: 'Накат другої хвилі', en: 'Second Wave' },
          explanation: {
            ru: 'Белые убрали короля на b1. Поддерживаем атаку второй пешкой — угрожаем запереть слона b3 ходом a4!',
            uk: 'Білі відвели короля на b1. Продовжуй штурм другою пішаком — загрожуємо a4!',
            en: 'White tucks the king on b1. Keep rolling with the a-pawn, threatening to trap or drive back the b3-bishop.',
          },
        },
        27: {
          tag: { ru: 'Вскрытие линий', uk: 'Розкриття ліній', en: 'Open Lines' },
          explanation: {
            ru: 'Белые пытаются затормозить штурм ходом 14. a4. Забираем пешку — теперь поле c4 и фланг белых ослаблены.',
            uk: 'Білі намагаються зупинити штурм ходом 14. a4. Забирай пішака — лінії навколо білого короля розкриваються.',
            en: 'White tries to halt your storm with 14.a4. Capture immediately to crack open the queenside.',
          },
        },
        29: {
          tag: { ru: 'Размен защитника', uk: 'Розмін захисника', en: 'Eliminate Defender' },
          explanation: {
            ru: 'Уничтожаем коня на a4 — после ответного взятия слоном оба слона белых (a4 и d4) встанут под смертельную вилку по 4-й горизонтали!',
            uk: 'Знищуємо коня на a4 — після взяття слоном обидва слони білих стануть під вилку по 4-й горизонталі!',
            en: 'Trade off the a4-knight — when White’s bishop recaptures on a4, both White bishops line up on the 4th rank!',
          },
        },
        31: {
          tag: { ru: 'Двойной удар!', uk: 'Подвійний удар!', en: 'Double Attack!' },
          explanation: {
            ru: 'Вторгаемся ладьёй на четвёртую горизонталь! Оба слона белых (a4 и d4) одновременно под боем.',
            uk: 'Вриваємось турою на 4-ту горизонталь — обидва слони білих (a4 і d4) під ударом одночасно!',
            en: 'Slide your rook to the 4th rank, forking both White bishops on a4 and d4 at once!',
          },
        },
        33: {
          tag: { ru: 'Промежуточный удар!!', uk: 'Проміжний удар!!', en: 'Intermediate Shot!!' },
          explanation: {
            ru: 'Белые отступили 17. Bb3, атакуя твою ладью. НЕ уводи ладью! Бей центральную пешку конём — ты нападаешь на ферзя и открываешь слона g7 на d4!',
            uk: 'Білі напали на туру ходом 17. Bb3. НЕ відводь туру! Бий центрального пішака конем — ти атакуєш ферзя й відкриваєш слона g7 на d4!',
            en: 'Your rook is attacked, but DO NOT move it! Play the stunning intermediate capture on e4 — hitting White’s queen and unleashing your g7-bishop onto d4!',
          },
        },
        35: {
          tag: { ru: 'Забираем слона', uk: 'Забираємо слона', en: 'Win the Bishop' },
          explanation: {
            ru: 'Конь освободил диагональ слону Дракона — теперь на слона d4 два нападения. Забираем его ладьёй с лишней пешкой и доминирующей позицией!',
            uk: 'Кінь відкрив діагональ слону Дракона — тепер слон d4 падає! Забирай його турою з зайвим пішаком і перевагою.',
            en: 'With the diagonal open, your bishop and rook double-team d4. Capture with the rook to come out a clean pawn up with total control!',
          },
        },
      },
    },

    // =========================================================================
    // LINE 4: YUGOSLAV 9. Bc4 + 11. Kb1? TRAP (OVERLOADING WHITE'S QUEEN)
    // =========================================================================
    {
      id: 'dragon-b-yugoslav-11-kb1-trap',
      title: {
        ru: 'Ловушка после раннего отхода короля — перегрузка ферзя',
        uk: 'Пастка після раннього відходу короля — перевантаження ферзя',
        en: 'Punishing 11.Kb1? — Queen Overload Trap',
      },
      summary: {
        ru: 'Самая частая ошибка белых на уровне 1500–2000: забыть отступить слоном на b3 и сыграть 11. Kb1?. Наказываем разменом на d4 и прыжком Ng4!',
        uk: 'Найчастіша помилка білих на 1500–2000: зіграти 11. Kb1? замість 11. Bb3. Караємо розміном на d4 і стрибком Ng4!',
        en: 'A classic 1500–2000 blunder: White plays 11.Kb1? instead of 11.Bb3. Black punishes it immediately with Nxd4 and the Ng4! deflection.',
      },
      forkPly: 20,
      forkReplacedSan: 'Bb3',
      forkReason: {
        ru: 'Развилка на 11-м ходе: вместо обязательной профилактики 11. Bb3 белые ошибочно играют 11. Kb1?, оставляя слона на c4 под рентгеном нашей ладьи. Это сразу проигрывает фигуру!',
        uk: 'Розвилка на 11-му ході: замість обов’язкового 11. Bb3 білі грають 11. Kb1?, залишаючи слона c4 під рентгеном тури. Це одразу програє фігуру!',
        en: 'Branch on move 11: instead of the mandatory 11.Bb3, White blunders with 11.Kb1?, leaving the c4-bishop exposed on the c-file. Black wins a piece on the spot!',
      },
      completionSummary: {
        ru: 'Чистая лишняя фигура уже к 14-му ходу! Перегрузка белого ферзя между защитой слона e3 и слона c4 — главная тактика, которую нужно помнить против 9. Bc4.',
        uk: 'Чиста зайва фігура вже до 14-го ходу! Перевантаження білого ферзя між захистом e3 і c4 — ключова тактика проти 9. Bc4.',
        en: 'A clean extra piece by move 14! Overloading White’s queen between the e3 and c4 bishops is the #1 tactical weapon against 9.Bc4.',
      },
      sans: [
        'e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'g6',
        'Be3', 'Bg7', 'f3', 'O-O', 'Qd2', 'Nc6', 'Bc4', 'Bd7', 'O-O-O', 'Rc8',
        'Kb1', 'Nxd4', 'Qxd4', 'Ng4', 'Qd3', 'Nxe3', 'Qxe3', 'Rxc4',
      ],
      moveNotes: {
        21: {
          tag: { ru: 'Развилка: зевок 11. Kb1?', uk: 'Розвилка: зівок 11. Kb1?', en: 'Fork: 11.Kb1? Blunder' },
          opponentContext: {
            ru: 'Белые забыли увести слона с c4 и сыграли 11. Kb1? — слон на c4 держится только на ферзе.',
            uk: 'Білі забули відвести слона з c4 і зіграли 11. Kb1? — слон на c4 тримається лише на ферзі.',
            en: 'White forgot to retreat Bb3 and played 11.Kb1?, leaving the c4-bishop hanging on the c-file.',
          },
          explanation: {
            ru: 'Наказываем мгновенно! Бей коня на d4 — если белые заберут слоном, слон c4 просто упадёт, поэтому им придётся брать ферзём.',
            uk: 'Караємо миттєво! Бий коня на d4 — слоном брати не можна через втрату c4, тож білі мусять бити ферзем.',
            en: 'Punish immediately! Capture on d4 — White can’t recapture with the bishop because c4 hangs, so the queen is forced to d4.',
          },
        },
        23: {
          tag: { ru: 'Вскрытое нападение!', uk: 'Відкритий напад!', en: 'Discovered Attack!' },
          explanation: {
            ru: 'Белый ферзь перегружен защитой c4. Делай вскрытый удар конём: атакуем одновременно ферзя на d4 и слона на e3, открывая слона g7!',
            uk: 'Білий ферзь перевантажений захистом c4. Роби відкритий удар конем — атакуєш ферзя й слона e3, відкриваючи слона g7!',
            en: 'White’s queen is tied down to c4. Jump the f6-knight forward to attack both the queen and e3 while unleashing your g7-bishop!',
          },
        },
        25: {
          tag: { ru: 'Отвлечение ферзя', uk: 'Відволікання ферзя', en: 'Deflect the Queen' },
          explanation: {
            ru: 'Белый ферзь отступил на d3, пытаясь удержать слона c4. Забирай слона на e3 — ты силой отрываешь ферзя от защиты c4!',
            uk: 'Ферзь відступив на d3, намагаючись утримати c4. Забирай слона e3 — змусиш ферзя покинути лінію захисту!',
            en: 'White’s queen tries to cling to c4 from d3. Capture the e3-bishop to force the queen off c4’s defense!',
          },
        },
        27: {
          tag: { ru: 'Выигрыш фигуры!', uk: 'Виграш фігури!', en: 'Win the Piece!' },
          explanation: {
            ru: 'Ферзь отвлёкся на e3 — забираем беззащитного слона на c4! Чистая лишняя фигура и разгром.',
            uk: 'Ферзь відволікся на e3 — забирай беззахисного слона на c4! Чиста зайва фігура.',
            en: 'The queen was deflected to e3 — scoop up the undefended c4-bishop for a clean extra piece!',
          },
        },
      },
    },

    // =========================================================================
    // LINE 5: YUGOSLAV 9. Bc4 + EARLY 10. h4 — SOLTIS BLOCKADE 12...h5!
    // =========================================================================
    {
      id: 'dragon-b-yugoslav-10-h4-soltis',
      title: {
        ru: 'Раннее h4 со слоном — блокада Солтиса',
        uk: 'Раннє h4 зі слоном — блокада Солтіса',
        en: 'Early 10.h4 — The Soltis Blockade',
      },
      summary: {
        ru: 'Когда белые торопятся с 10. h4 до рокировки, контригра b5-a5 слишком медленная — переходим в классическую блокаду Солтиса с Ne5 и 12...h5!',
        uk: 'Коли білі поспішають з 10. h4 до рокіровки, переводимо коня на e5 і ставимо залізну блокаду Солтіса 12...h5!',
        en: 'When White rushes 10.h4 before castling, Black meets the attack head-on with the Soltis system: Ne5, 12...h5!, Nc4, and a decisive queenside counterattack.',
      },
      forkPly: 18,
      forkReplacedSan: 'O-O-O',
      forkReason: {
        ru: 'Развилка на 10-м ходе: вместо 10. O-O-O белые сразу швыряют 10. h4. План меняется: раз пешка h уже на h4, мы НЕ размениваем коня на d4, а ведём его на e5 и наглухо тормозим атаку ходом 12...h5! (вариант Солтиса).',
        uk: 'Розвилка на 10-му ході: замість 10. O-O-O білі одразу грають 10. h4. Тепер замість розміну на d4 ми ведемо коня на e5 і ставимо блокаду 12...h5! (варіант Солтіса).',
        en: 'Branch on move 10: instead of 10.O-O-O, White launches an immediate 10.h4. Because the h-pawn is already rolling, skip ...Nxd4 and switch to the Soltis setup: ...Ne5 and 12...h5!.',
      },
      completionSummary: {
        ru: 'Атака белых полностью захлебнулась на h5, а твои пешки b5-b4 и ладья на c4 разрывают ферзевый фланг белых быстрее, чем белый ферзь успеет вернуться с h6.',
        uk: 'Атака білих захлинулася на h5, а твої пішаки b5-b4 та тура на c4 розривають ферзевий фланг швидше, ніж ферзь повернеться з h6.',
        en: 'White’s kingside storm is frozen on h5, while your c4-rook and b5-b4 push tear open the queenside before White’s queen can get back from h6.',
      },
      sans: [
        'e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'g6',
        'Be3', 'Bg7', 'f3', 'O-O', 'Qd2', 'Nc6', 'Bc4', 'Bd7', 'h4', 'Rc8',
        'Bb3', 'Ne5', 'O-O-O', 'h5', 'Kb1', 'Nc4', 'Bxc4', 'Rxc4', 'Nde2', 'b5',
        'Bh6', 'Bxh6', 'Qxh6', 'b4',
      ],
      moveNotes: {
        19: {
          tag: { ru: 'Развилка: раннее 10. h4', uk: 'Розвилка: раннє 10. h4', en: 'Fork: Early 10.h4' },
          opponentContext: {
            ru: 'Белые рванули 10. h4 до рокировки, пытаясь вскрыть линию h на темп быстрее.',
            uk: 'Білі рвонули 10. h4 до рокіровки, намагаючись розкрити лінію h швидше.',
            en: 'White pushed 10.h4 before castling to accelerate the kingside attack.',
          },
          explanation: {
            ru: 'Ставим ладью на c8 — как и прежде, заставляем слона c4 отступить на b3, чтобы выиграть критический темп.',
            uk: 'Ставимо туру на c8 — змушуємо слона c4 відступити на b3, виграючи критичний темп.',
            en: 'Put your rook on c8 first to force 11.Bb3 and claim the c-file.',
          },
        },
        21: {
          tag: { ru: 'Маршрут Солтиса', uk: 'Маршрут Солтіса', en: 'Soltis Knight Route' },
          explanation: {
            ru: 'Раз белые уже сыграли h4, НЕ меняйся на d4 — веди коня в центр с идеей прыгнуть на c4 и прикрыть фланг!',
            uk: 'Раз білі вже пішли h4, не міняйся на d4 — веди коня в центр з ідеєю c4!',
            en: 'Since h4 is already on the board, skip Nxd4 — jump your knight to e5 heading for c4.',
          },
        },
        23: {
          tag: { ru: 'Блокада Солтиса!', uk: 'Блокада Солтіса!', en: 'Soltis Blockade!' },
          explanation: {
            ru: 'Главный приём варианта Солтиса! Останови белую пешку h4 прямо лоб в лоб — без вскрытия линии h вся атака белых упирается в стену.',
            uk: 'Головний прийом варіанта Солтіса! Зупини білого пішака h4 лоб у лоб — атака білих упирається в стіну.',
            en: 'The signature Soltis move! Meet h4 head-on with ...h5 — without an open h-file, White’s attack stalls out.',
          },
        },
        25: {
          tag: { ru: 'Вторжение на c4', uk: 'Вторгнення на c4', en: 'C4 Outpost' },
          explanation: {
            ru: 'Занимаем идеальный форпост на c4! Белые вынуждены отдать своего сильного слона b3, и наша ладья с темпом ворвётся на 4-ю горизонталь.',
            uk: 'Займаємо ідеальний форпост на c4! Білі змушені віддати слона b3, і наша тура вривається на c4.',
            en: 'Land on the c4 outpost! White is forced to trade off the b3-bishop, handing your rook a dominant square on c4.',
          },
        },
        27: {
          tag: { ru: 'Активная ладья', uk: 'Активна тура', en: 'Dominant Rook' },
          explanation: {
            ru: 'Забираем ладьёй! Она контролирует всю 4-ю горизонталь, давит на c2 и c3 и полностью держит центр.',
            uk: 'Забирай турою! Вона контролює 4-ту горизонталь і тисне на позицію білого короля.',
            en: 'Recapture with the rook — dominating the c-file and the 4th rank at the same time.',
          },
        },
        29: {
          tag: { ru: 'Пешечный таран', uk: 'Пішаковий таран', en: 'Pawn Battering Ram' },
          explanation: {
            ru: 'Король белых под прицелом, а наша блокада на h5 держится. Запускаем таран на ферзевом фланге с идеей прогнать коня c3!',
            uk: 'Блокада на h5 тримається. Запускаємо таран на ферзевому фланзі з ідеєю прогнати коня c3!',
            en: 'Your kingside is locked solid. Launch the b-pawn to kick the c3-knight and open lines around White’s king.',
          },
        },
        31: {
          tag: { ru: 'Отвод ферзя', uk: 'Відведення ферзя', en: 'Sideline the Queen' },
          explanation: {
            ru: 'Спокойно меняем слонов на h6 — мата на g7 без открытой линии h нет, а ферзь белых застрянет на краю доски.',
            uk: 'Спокійно міняємо слонів на h6 — мату без відкритої лінії h немає, а ферзь застрягне на краю.',
            en: 'Trade bishops calmly on h6 — with the h-file closed, White has no mate and their queen gets stranded offside.',
          },
        },
        33: {
          tag: { ru: 'Перехват инициативы', uk: 'Перехоплення ініціативи', en: 'Seize the Initiative' },
          explanation: {
            ru: 'Сбиваем защитника с c3! Пока белый ферзь гуляет на h6, мы захватываем центр и проламываем ферзевый фланг.',
            uk: 'Збиваємо коня з c3! Поки білий ферзь на h6, ми проламуємо ферзевий фланг.',
            en: 'Kick the c3-knight away! While White’s queen is stranded on h6, your queenside attack arrives first.',
          },
        },
      },
    },

    // =========================================================================
    // LINE 6: LEVENFISH ATTACK 6. f4 — PRECISION 6...Nc6! & CENTRAL BREAK d5!
    // =========================================================================
    {
      id: 'dragon-b-levenfish-6-f4',
      title: {
        ru: 'Атака Левенфиша — контрудар в центре',
        uk: 'Атака Левенфіша — контрудар у центрі',
        en: 'Levenfish Attack (6.f4) — Central Counter',
      },
      summary: {
        ru: 'Белые пытаются напугать ранним 6. f4 и грозят 7. e5. Шаблонное 6...Bg7? попадает под разгром — играем 6...Nc6!, перехватываем центр и бьём d5!',
        uk: 'Білі намагаються налякати раннім 6. f4 з загрозою 7. e5. Шаблонне 6...Bg7? помилкове — граємо 6...Nc6! і перехоплюємо центр ходом d5!',
        en: 'White tries to rush with 6.f4 threatening 7.e5. Auto-piloting 6...Bg7? walks into trouble — counter with 6...Nc6!, regroup cleanly, and seize the center with ...d5!.',
      },
      forkPly: 10,
      forkReplacedSan: 'Be3',
      forkReason: {
        ru: 'Развилка на 6-м ходе: вместо 6. Be3 белые резко бросают 6. f4 (атака Левенфиша), угрожая сбить твоего коня ходом 7. e5!. Автопилотное 6...Bg7? здесь ОШИБКА — порядок ходов кардинально меняется.',
        uk: 'Розвилка на 6-му ході: замість 6. Be3 білі кидають 6. f4 (атака Левенфіша) з загрозою 7. e5!. Автоматичне 6...Bg7? тут ПОМИЛКА — спочатку беремо під контроль e5.',
        en: 'Branch on move 6: instead of 6.Be3, White plays the sharp 6.f4 (Levenfish), threatening 7.e5!. Auto-piloting 6...Bg7? is a mistake — you must fight for e5 first!',
      },
      completionSummary: {
        ru: 'Агрессия белых полностью обезврежена: после 11...d5! у чёрных мощный пешечный центр, свободные слоны и более безопасный король, чем у белых.',
        uk: 'Агресію білих повністю знешкоджено: після 11...d5! у чорних потужний центр, вільні слони і безпечніший король.',
        en: 'White’s rush attack backfired: after 11...d5!, Black enjoys a powerful central pawn mass, active bishops, and a safer king.',
      },
      sans: [
        'e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'g6',
        'f4', 'Nc6', 'Nxc6', 'bxc6', 'e5', 'Nd7', 'exd6', 'exd6', 'Be3', 'Be7',
        'Qd2', 'd5', 'O-O-O', 'O-O',
      ],
      moveNotes: {
        11: {
          tag: { ru: 'Развилка: ход 6 (Левенфиш)', uk: 'Розвилка: хід 6 (Левенфіш)', en: 'Fork: 6.f4 Levenfish' },
          opponentContext: {
            ru: 'Белые сыграли 6. f4 вместо 6. Be3 и прямо сейчас грозят 7. e5!',
            uk: 'Білі зіграли 6. f4 замість 6. Be3 і прямо зараз загрожують 7. e5!',
            en: 'White played 6.f4 instead of 6.Be3, threatening an immediate 7.e5!.',
          },
          explanation: {
            ru: 'СТОП — НЕ играй автоматически 6...Bg7! После 7. e5 твой конь f6 потеряет пространство. Сначала возьми поле e5 под контроль вторым конём!',
            uk: 'СТОП — НЕ грай автоматично 6...Bg7! Спочатку візьми поле e5 під контроль другим конем!',
            en: 'STOP — don’t play 6...Bg7 on autopilot! Defend the e5 square first with your queenside knight.',
          },
        },
        13: {
          tag: { ru: 'Усиление центра', uk: 'Посилення центру', en: 'Reinforce Center' },
          explanation: {
            ru: 'Забираем к центру! В подарок получаем открытую линию b против будущего длинного короля и поддержку для хода d5.',
            uk: 'Забираємо до центру — отримуємо відкриту лінію b і підтримку для майбутнього d5.',
            en: 'Recapture towards the center! You gain a half-open b-file and extra support for a future ...d5 push.',
          },
        },
        15: {
          tag: { ru: 'Гибкий отход', uk: 'Гнучкий відхід', en: 'Flexible Retreat' },
          explanation: {
            ru: 'Белые рванули 8. e5. Не бей на e5 — не давай их ферзю и слонам бесплатные линии. Отступи конём назад, сохраняя давление на центр.',
            uk: 'Белые штовхнули 8. e5. Не бий на e5 — відведи коня на d7, зберігаючи контроль центру.',
            en: 'White pushes 8.e5. Don’t trade on e5 and open lines for White — tuck the knight back to d7 instead.',
          },
        },
        17: {
          tag: { ru: 'Целый центр', uk: 'Цілий центр', en: 'Keep Pawn Mass' },
          explanation: {
            ru: 'Отбиваем пешкой e — открываем слона f8 и оставляем в центре крепкую пару пешек c6 + d6.',
            uk: 'Відбиваємо пішаком e — відкриваємо слона f8 і тримаємо міцний центр.',
            en: 'Recapture with the e-pawn to free your dark-squared bishop and maintain a solid central pawn mass.',
          },
        },
        19: {
          tag: { ru: 'Важная точность!', uk: 'Важлива точність!', en: 'Key Precision!' },
          explanation: {
            ru: 'Внимание: НЕ ставь слона на g7 — тогда повиснет пешка d6 (и d4 после Qd4)! Развивай слона скромнее, но надёжно — на e7, защищая центр и готовя рокировку.',
            uk: 'Увага: НЕ став слона на g7, бо повиснуть пішаки d6 і центр! Виводь слона на e7, готуючи рокіровку.',
            en: 'Careful: do NOT put the bishop on g7 here or your d6-pawn drops! Develop cleanly to e7 instead.',
          },
        },
        21: {
          tag: { ru: 'Захват центра!', uk: 'Захоплення центру!', en: 'Seize the Center!' },
          explanation: {
            ru: 'Сделай один важный ход перед рокировкой: толкни центральную пешку вперёд! Так ты снимаешь с неё слабость и берёшь под контроль поле c4.',
            uk: 'Перед рокіровкою штовхни центрального пішака вперед — знімаєш слабкість d6 і перехоплюєш центр!',
            en: 'Before castling, push your d-pawn forward! It frees your bishop from babysitting d6 and claims the center.',
          },
        },
        23: {
          tag: { ru: 'Безопасный король', uk: 'Безпечний король', en: 'Safe King' },
          explanation: {
            ru: 'Теперь спокойно рокируем. Белые рискнули ранним f4, ослабили короля, а у нас отличный центр и открытая линия b для атаки на их короля!',
            uk: 'Тепер спокійно рокіруємо — ривок білих не вдався, а в нас відкрита лінія b проти їхнього короля!',
            en: 'Now castle safely. White’s premature rush fizzled out, leaving you with a strong center and an open b-file against their king.',
          },
        },
      },
    },

    // =========================================================================
    // LINE 7: CLASSICAL DRAGON 6. Be2 — CENTRAL BREAK 9...d5!
    // =========================================================================
    {
      id: 'dragon-b-classical-6-be2',
      title: {
        ru: 'Классический Дракон — прорыв по центру',
        uk: 'Класичний Дракон — прорив по центру',
        en: 'Classical Dragon (6.Be2) — Central Break',
      },
      summary: {
        ru: 'Когда белые вместо Югославской играют спокойное 6. Be2 и медлят с рокировкой, мы не сидим в обороне — сразу взрываем центр ходом 9...d5!',
        uk: 'Коли білі грають спокійне 6. Be2 й зволікають із рокіровкою, ми самі вибухаємо центр ходом 9...d5!',
        en: 'When White chooses the quieter 6.Be2 and delays castling, Black punishes the slow play by blasting open the center with 9...d5!.',
      },
      forkPly: 10,
      forkReplacedSan: 'Be3',
      forkReason: {
        ru: 'Развилка на 6-м ходе: вместо агрессивной Югославской 6. Be3 белые выбирают классическое 6. Be2. Атаки на мат здесь нет, а раз белые медлят с рокировкой — мы перехватываем инициативу ударом 9...d5! в самом центре.',
        uk: 'Розвилка на 6-му ході: замість 6. Be3 білі грають спокійне 6. Be2. Атаки на мат немає, тож ми перехоплюємо ініціативу центральним проривом 9...d5!.',
        en: 'Branch on move 6: instead of the sharp 6.Be3 Yugoslav, White plays the Classical 6.Be2. Since White delays castling, Black seizes the initiative with the 9...d5! central break.',
      },
      completionSummary: {
        ru: 'Прорыв 9...d5! полностью решил все дебютные проблемы: твой король уже в безопасности, фигуры гармоничны, а слон g7 безраздельно правит большой диагональю.',
        uk: 'Прорив 9...d5! повністю вирішив дебютні завдання: твій король у безпеці, а слон g7 править великою діагоналлю.',
        en: 'The 9...d5! break solved every opening issue in one stroke: your king is tucked away, pieces harmonize, and the g7-bishop dominates the board.',
      },
      sans: [
        'e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'g6',
        'Be2', 'Bg7', 'Be3', 'O-O', 'Qd2', 'Nc6', 'f3', 'd5', 'exd5', 'Nxd5',
        'Nxd5', 'Qxd5', 'Nxc6', 'Qxc6',
      ],
      moveNotes: {
        11: {
          tag: { ru: 'Развилка: 6. Be2', uk: 'Розвилка: 6. Be2', en: 'Fork: 6.Be2 Classical' },
          opponentContext: {
            ru: 'Белые развили слона скромно на e2 вместо Югославской 6. Be3.',
            uk: 'Білі вивели слона на e2 замість 6. Be3.',
            en: 'White played the quieter Classical 6.Be2 instead of 6.Be3.',
          },
          explanation: {
            ru: '6. Be2 не создаёт мгновенных угроз — спокойно завершаем фианкетто слоном Дракона.',
            uk: '6. Be2 не створює миттєвих загроз — спокійно виводимо слона Дракона.',
            en: '6.Be2 poses no immediate threat — complete your Dragon fianchetto cleanly.',
          },
        },
        13: {
          tag: { ru: 'Опережаем в развитии', uk: 'Випереджаємо у розвитку', en: 'Lead in Development' },
          explanation: {
            ru: 'Уводим короля в рокировку — мы уже готовы к бою, пока белый король всё ещё торчит в центре!',
            uk: 'Рокіруємо — наш король уже в безпеці, поки білий король ще застряг у центрі!',
            en: 'Castle right away — your king is safe while White’s king is still stuck in the center.',
          },
        },
        15: {
          tag: { ru: 'Подготовка прорыва d5', uk: 'Підготовка прориву d5', en: 'Prepare ...d5' },
          explanation: {
            ru: 'Подключаем ферзевого коня: берём под контроль d4 и e5, подготавливая освобождающий удар в центре.',
            uk: 'Виводимо ферзевого коня, готуючи визвольний удар по центру.',
            en: 'Develop your knight to c6, intensifying central control and preparing the thematic central break.',
          },
        },
        17: {
          tag: { ru: 'Удар по центру!!', uk: 'Удар по центру!!', en: 'Central Break!!' },
          explanation: {
            ru: 'Белые потеряли темп на Be2 + f3 и до сих пор НЕ рокировали! Наказывай за медлительность — взрывай центр освобождающим прорывом пешки d!',
            uk: 'Білі втратили темп на Be2 + f3 і досі не рокірували! Караємо за повільність проривом у центрі!',
            en: 'White spent extra tempos on Be2 + f3 and STILL hasn’t castled! Punish the slow move order by blasting open the center with ...d5!.',
          },
        },
        19: {
          tag: { ru: 'Активация фигур', uk: 'Активація фігур', en: 'Activate Pieces' },
          explanation: {
            ru: 'Забираем конём — вскрываем диагональ слону g7 и заставляем белых размениваться на наших условиях.',
            uk: 'Забирай конем — відкриваєш діагональ слону g7 і диктуєш гру в центрі.',
            en: 'Recapture with the knight, opening your Dragon bishop’s diagonal and seizing central activity.',
          },
        },
        21: {
          tag: { ru: 'Централизация ферзя', uk: 'Централізація ферзя', en: 'Centralize Queen' },
          explanation: {
            ru: 'Забираем ферзём в центр! У белых нет коня на c3, чтобы прогнать ферзя с темпом — он стоит идеально.',
            uk: 'Забираємо ферзем у центр — білі вже не можуть прогнати його з темпом.',
            en: 'Recapture with the queen right into the center — White’s c3-knight is gone so your queen sits unchallenged.',
          },
        },
        23: {
          tag: { ru: 'Доминирование по диагонали', uk: 'Домінування по діагоналі', en: 'Long Diagonal Control' },
          explanation: {
            ru: 'Отбиваем ферзём на c6 (не пешкой!). Пешечная структура остаётся чистой, слон g7 давит на b2, а чёрные уже минимум уравняли с отличной игрой.',
            uk: 'Відбиваємо ферзем на c6 (не пішаком!) — структура ідеальна, слон g7 тисне на b2.',
            en: 'Recapture with the queen to keep your pawn structure spotless while pressuring b2 along the long diagonal.',
          },
        },
      },
    },
  ],

  // ===========================================================================
  // WHITE REPERTOIRE: YUGOSLAV ATTACK AGAINST THE SICILIAN DRAGON
  // ===========================================================================
  'sicilian-defense::dragon-variation::white': [
    {
      id: 'dragon-w-yugoslav-main-h5',
      title: {
        ru: 'Югославская атака — вскрытие линии h',
        uk: 'Югославська атака — розкриття лінії h',
        en: 'Yugoslav Attack — Ripping Open the H-File',
      },
      summary: {
        ru: 'Классическая схема белых против Дракона: 9. Bc4, длинная рокировка, 11. Bb3 и беспощадный таран h4-h5 с разменом защитника на h6.',
        uk: 'Класична схема білих проти Дракона: 9. Bc4, довга рокіровка, 11. Bb3 і таран h4-h5 із розміном захисника на h6.',
        en: 'White’s flagship recipe against the Dragon: 9.Bc4, O-O-O, 11.Bb3, and the relentless h4-h5 pawn storm culminating in Bh6.',
      },
      forkPly: 0,
      completionSummary: {
        ru: 'Ты провёл эталонную Югославскую атаку: вскрыл линию h ходом 14. h5!, оттеснил коня ходом 15. g4 и выменял главного защитника ходом 16. Bh6.',
        uk: 'Ти провів еталонну Югославську атаку: розкрив лінію h ходом 14. h5!, прогнав коня 15. g4 і розміняв головного захисника 16. Bh6.',
        en: 'Textbook Yugoslav Attack: 14.h5! pried open the h-file, 15.g4 kicked the knight, and 16.Bh6 eliminated Black’s only true defender.',
      },
      sans: [
        'e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'g6',
        'Be3', 'Bg7', 'f3', 'O-O', 'Qd2', 'Nc6', 'Bc4', 'Bd7', 'O-O-O', 'Rc8',
        'Bb3', 'Ne5', 'h4', 'Nc4', 'Bxc4', 'Rxc4', 'h5', 'Nxh5', 'g4', 'Nf6',
        'Bh6',
      ],
      moveNotes: {
        10: {
          tag: { ru: 'Старт Югославской', uk: 'Старт Югославської', en: 'Start Yugoslav' },
          explanation: {
            ru: 'Начинаем Югославскую атаку: ставим слона на активную диагональ, чтобы поддержать центр и подготовить батарею с ферзём.',
            uk: 'Починаємо Югославську атаку: ставимо слона на активну діагональ для батареї з ферзем.',
            en: 'Launch the Yugoslav Attack: develop the dark-squared bishop to support the center and prepare the queen battery.',
          },
        },
        12: {
          tag: { ru: 'Укрепление центра', uk: 'Зміцнення центру', en: 'Clamp Center' },
          explanation: {
            ru: 'Бетонируем пешку e4 и отбираем у чёрного коня поле g4 — теперь ферзь спокойно встанет на d2.',
            uk: 'Бетонуємо пішака e4 й забираємо в чорного коня поле g4.',
            en: 'Solidify e4 and take away ...Ng4 so your queen can safely step to d2.',
          },
        },
        14: {
          tag: { ru: 'Батарея на h6', uk: 'Батарея на h6', en: 'Queen Battery' },
          explanation: {
            ru: 'Строим батарею ферзь + слон, освобождая первую горизонталь для длинной рокировки.',
            uk: 'Будуємо батарею ферзь + слон і готуємо довгу рокіровку.',
            en: 'Form the queen-bishop battery aimed at h6 while clearing the back rank for queenside castling.',
          },
        },
        16: {
          tag: { ru: 'Блокируем d5', uk: 'Блокуємо d5', en: 'Stop ...d5' },
          explanation: {
            ru: 'Обязательная точность перед рокировкой: выведи белопольного слона, чтобы запретить чёрным контрудар 9...d5!.',
            uk: 'Обов’язкова точність перед рокіровкою: виведи слона на c4, забороняючи чорним прорив 9...d5!.',
            en: 'Crucial precision before castling: put your bishop on c4 to clamp down on Black’s freeing ...d5! break.',
          },
        },
        18: {
          tag: { ru: 'Длинная рокировка', uk: 'Довга рокіровка', en: 'Castle Queenside' },
          explanation: {
            ru: 'Уводим короля на противоположный фланг — теперь все пешки королевского фланга свободны для атаки!',
            uk: 'Рокіруємо в довгу — тепер пішаки королівського флангу вільні для штурму!',
            en: 'Castle to the opposite wing — now your g- and h-pawns are completely free to storm Black’s king.',
          },
        },
        20: {
          tag: { ru: 'Профилактика слона!', uk: 'Профілактика слона!', en: 'Retreat the Bishop!' },
          explanation: {
            ru: 'Обязательно убери слона из-под рентгена ладьи c8! Если забыть и сыграть 11. Kb1?, чёрные выиграют фигуру ударом Nxd4 + Ng4.',
            uk: 'Обов’язково прибери слона з-під рентгена тури c8 — інакше потрапиш у пастку Nxd4 + Ng4.',
            en: 'Always tuck the bishop safely to b3 off the c-file — skipping it with 11.Kb1? loses a piece to ...Nxd4 and ...Ng4.',
          },
        },
        22: {
          tag: { ru: 'Старт штурма', uk: 'Старт штурму', en: 'Launch the Storm' },
          explanation: {
            ru: 'Бросаем пешку h в бой! Наша цель проста: дойти до h5, вскрыть линию h и поставить мат.',
            uk: 'Кидаємо пішака h у бій — наша мета вскрити лінію h і поставити мат.',
            en: 'Push the h-pawn! Your plan is direct: ram it to h5 to rip open the h-file for your rook.',
          },
        },
        24: {
          tag: { ru: 'Размен коня c4', uk: 'Розмін коня c4', en: 'Trade the C4 Knight' },
          explanation: {
            ru: 'Забираем назойливого коня, не давая ему выменять нашего чернопольного слона e3 — именно слон e3 нужен для удара на h6!',
            uk: 'Забираємо коня, щоб зберегти нашого чорнопольного слона e3 для розміну на h6!',
            en: 'Eliminate the c4-knight immediately so your dark-squared bishop stays alive for Bh6!',
          },
        },
        26: {
          tag: { ru: 'Вскрытие линии h!!', uk: 'Розкриття лінії h!!', en: 'Open the H-File!!' },
          explanation: {
            ru: 'Жертвуй пешку h ради вскрытия вертикали! После 14...Nxh5 белая ладья на h1 оживает с убийственной силой.',
            uk: 'Жертвуй пішака h заради розкриття вертикалі для тури h1!',
            en: 'Sacrifice the h-pawn to crack open the h-file! Your h1-rook is about to become a monster.',
          },
        },
        28: {
          tag: { ru: 'Прогоняем защитника', uk: 'Проганяємо захисника', en: 'Kick the Defender' },
          explanation: {
            ru: 'С темпом сбиваем чёрного коня с h5, открывая доступ к полю h6 и расширяя атаку.',
            uk: 'З темпом збиваємо коня з h5, відкриваючи дорогу до h6.',
            en: 'Drive the h5-knight back with tempo while gaining even more kingside space.',
          },
        },
        30: {
          tag: { ru: 'Удар по Дракону!', uk: 'Удар по Дракону!', en: 'Eliminate the Dragon!' },
          explanation: {
            ru: 'Ключевой момент атаки: вымениваем слона g7 — без него чёрные поля вокруг короля чёрных превращаются в решето!',
            uk: 'Ключовий удар атаки: розмінюємо слона g7 — без нього чорні поля навколо короля беззахисні!',
            en: 'The critical strike: trade off the Dragon bishop so the dark squares around Black’s king collapse.',
          },
        },
      },
    },

    {
      id: 'dragon-w-vs-soltis-bg5',
      title: {
        ru: 'Против блокады Солтиса — перевод слона и таран g4',
        uk: 'Проти блокади Солтіса — переведення слона й таран g4',
        en: 'Cracking the Soltis (12...h5) — Bg5 & g4',
      },
      summary: {
        ru: 'Чёрные затормозили пешку ходом 12...h5. Не ломимся в стену: переводим слона на g5, убираем короля на b1 и подрываем зацеп ходом g4!',
        uk: 'Чорні зупинили пішака ходом 12...h5. Переводимо слона на g5, ховаємо короля на b1 і підриваємо зачіп ходом g4!',
        en: 'Black blocks with 12...h5. Pivot cleanly: pin/press with 13.Bg5, tuck the king on b1, and smash the h5 hook with g4 and f4!',
      },
      forkPly: 23,
      forkReplacedSan: 'Nc4',
      forkReason: {
        ru: 'Развилка на 12-м ходе: вместо 12...Nc4 чёрные ставят жёсткую блокаду 12...h5 (вариант Солтиса). В лоб h5 уже не пройти — используем пешку h5 как зацеп для подрыва 15. g4!.',
        uk: 'Розвилка на 12-му ході: замість 12...Nc4 чорні грають блокаду 12...h5 (Солтіс). Використовуємо її як зачіп для підриву 15. g4!.',
        en: 'Branch on move 12: instead of 12...Nc4, Black locks the h-file with 12...h5 (Soltis). Switch gears: use the h5-pawn as a hook for g4!.',
      },
      completionSummary: {
        ru: 'Блокада Солтиса вскрыта: связка 13. Bg5 сковала чёрных, а двойной удар пешками 15. g4 и 16. f4 открыл все линии для атаки на короля.',
        uk: 'Блокаду Солтіса розкрито: 13. Bg5 скувало чорних, а підрив 15. g4 і 16. f4 відкрив лінії на короля.',
        en: 'The Soltis wall is cracked: 13.Bg5 tied Black down, and the g4 + f4 thrust ripped the kingside open.',
      },
      sans: [
        'e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'g6',
        'Be3', 'Bg7', 'f3', 'O-O', 'Qd2', 'Nc6', 'Bc4', 'Bd7', 'O-O-O', 'Rc8',
        'Bb3', 'Ne5', 'h4', 'h5', 'Bg5', 'Rc5', 'Kb1', 'b5', 'g4', 'hxg4',
        'f4', 'Nc4', 'Qe2',
      ],
      moveNotes: {
        24: {
          tag: { ru: 'Развилка: 12...h5 Солтис', uk: 'Розвилка: 12...h5 Солтіс', en: 'Fork: 12...h5 Soltis' },
          opponentContext: {
            ru: 'Чёрные заблокировали линию h ходом 12...h5 вместо 12...Nc4.',
            uk: 'Чорні заблокували лінію h ходом 12...h5 замість 12...Nc4.',
            en: 'Black met 12.h4 head-on with 12...h5 (the Soltis Variation).',
          },
          explanation: {
            ru: 'Раз чёрные сыграли h5, поле g5 ослабло! Ставим туда слона — это сковывает коня f6 и готовит подрыв g4.',
            uk: 'Після 12...h5 ослабло поле g5 — став туди слона, сковуючи коня f6 і готуючи g4.',
            en: 'Pushing 12...h5 weakened g5! Place your bishop on g5 to pressure f6 and prepare the g4 break.',
          },
        },
        26: {
          tag: { ru: 'Профилактика короля', uk: 'Профілактика короля', en: 'King Prophylaxis' },
          explanation: {
            ru: 'Прежде чем вскрывать королевский фланг, уводим короля в безопасный угол с линии c.',
            uk: 'Перед розкриттям королівського флангу прибери короля з лінії c у безпеку.',
            en: 'Tuck your king safely off the c-file before ripping open the kingside.',
          },
        },
        28: {
          tag: { ru: 'Подрыв зацепа!', uk: 'Підрив зачепу!', en: 'Smash the Hook!' },
          explanation: {
            ru: 'Теперь бьём по пешке h5 сбоку! Именно для этого нам и нужен был зацеп — линия h или g всё равно вскроется.',
            uk: 'Тепер підриваємо пішака h5 збоку — королівський фланг чорних розкривається!',
            en: 'Strike at the h5 hook from the side! Whether Black takes or not, lines to their king are flying open.',
          },
        },
        30: {
          tag: { ru: 'Прогон коня с темпом', uk: 'Прогін коня з темпом', en: 'Drive the Knight' },
          explanation: {
            ru: 'Не трать время на отыгрыш пешки g4 — толкай пешку f вперёд, сбивая центрального коня e5 и усиливая давление на центр!',
            uk: 'Не витрачай час на g4 — штовхай пішака f, збиваючи коня e5 і відкриваючи центр!',
            en: 'Ignore the g4-pawn for now — push f4 with tempo to kick the e5-knight and seize the center.',
          },
        },
        32: {
          tag: { ru: 'Перегруппировка ферзя', uk: 'Перегрупування ферзя', en: 'Queen Regroup' },
          explanation: {
            ru: 'Уходим ферзём из-под коня c4, сохраняя защиту пешки e4 и оставляя слона b3 готовым забрать на c4 в нужный момент.',
            uk: 'Відводимо ферзя з-під удару коня c4, утримуючи центр і готуючи вирішальний штурм.',
            en: 'Sidestep the knight with Qe2, guarding e4 while keeping full attacking momentum on the kingside.',
          },
        },
      },
    },

    {
      id: 'dragon-w-vs-10-qa5',
      title: {
        ru: 'Против раннего выхода ферзя — конь на b3 и h5',
        uk: 'Проти раннього виходу ферзя — кінь на b3 та h5',
        en: 'Against Early 10...Qa5 — Nb3 & h5',
      },
      summary: {
        ru: 'Чёрные выводят ферзя 10...Qa5 раньше ладьи на c8. Уходим королём на b1, отбрасываем ферзя ходом 15. Nb3! и первыми прорываемся на h5.',
        uk: 'Чорні виводять ферзя 10...Qa5 раніше за туру. Робимо Kb1, відкидаємо ферзя ходом 15. Nb3! і першими прориваємось на h5.',
        en: 'Black plays 10...Qa5 before ...Rc8. White tucks the king with Kb1, kicks the queen with 15.Nb3!, and lands 16.h5 first.',
      },
      forkPly: 19,
      forkReplacedSan: 'Rc8',
      forkReason: {
        ru: 'Развилка на 10-м ходе: вместо 10...Rc8 чёрные сразу выводят ферзя 10...Qa5, чтобы перевести на c8 королевскую ладью. Наш план: спокойно укрепиться на b1, разменять на c4 и отбросить ферзя ходом Nb3!.',
        uk: 'Розвилка на 10-му ході: замість 10...Rc8 чорні грають 10...Qa5. Спокійно робимо Kb1, міняємо коня на c4 і відкидаємо ферзя ходом Nb3!.',
        en: 'Branch on move 10: instead of 10...Rc8, Black puts the queen on a5 early so the f8-rook can swing to c8. Play Kb1, trade on c4, and tempo the queen with Nb3!.',
      },
      completionSummary: {
        ru: 'Отличная профилактика: ход 15. Nb3! отбросил чёрного ферзя на край доски, и твой прорыв 16. h5 приходит без всяких помех.',
        uk: 'Чудова профілактика: хід 15. Nb3! відкинув чорного ферзя на край, і прорив 16. h5 проходить без перешкод.',
        en: 'Smooth prophylaxis: 15.Nb3! kicked Black’s queen to the rim, letting your 16.h5 breakthrough arrive uncontested.',
      },
      sans: [
        'e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'g6',
        'Be3', 'Bg7', 'f3', 'O-O', 'Qd2', 'Nc6', 'Bc4', 'Bd7', 'O-O-O', 'Qa5',
        'Bb3', 'Rfc8', 'Kb1', 'Ne5', 'h4', 'Nc4', 'Bxc4', 'Rxc4', 'Nb3', 'Qa6',
        'h5',
      ],
      moveNotes: {
        20: {
          tag: { ru: 'Развилка: 10...Qa5', uk: 'Розвилка: 10...Qa5', en: 'Fork: 10...Qa5' },
          opponentContext: {
            ru: 'Чёрные вывели ферзя на a5 раньше ладьи — готовят Rfc8 и Ne5.',
            uk: 'Чорні вивели ферзя на a5 — готують Rfc8 і Ne5.',
            en: 'Black developed 10...Qa5 early, clearing f8 for ...Rfc8.',
          },
          explanation: {
            ru: 'Как и в главной линии, заранее убираем слона на b3, защищая фланг и готовясь к приходу чёрной ладьи на c8.',
            uk: 'Заздалегідь відводимо слона на b3, прикриваючи фланг перед приходом чорної тури на c8.',
            en: 'Tuck your bishop to b3 right away before Black’s rook arrives on c8.',
          },
        },
        22: {
          tag: { ru: 'Профилактика', uk: 'Профілактика', en: 'Prophylaxis' },
          explanation: {
            ru: 'Убираем короля с линии c — защищаем пешку a2 от ферзя a5 и лишаем чёрных тактики по вертикали c.',
            uk: 'Прибираємо короля з лінії c, захищаючи a2 від ферзя a5.',
            en: 'Step off the c-file to guard a2 from the a5-queen and neutralize c-file tactics.',
          },
        },
        24: {
          tag: { ru: 'Атака на короля', uk: 'Атака на короля', en: 'Kingside Push' },
          explanation: {
            ru: 'Король в безопасности — запускаем пешечный штурм по вертикали h!',
            uk: 'Король у безпеці — запускаємо штурм по вертикалі h!',
            en: 'Your king is safe — launch the h-pawn storm!',
          },
        },
        26: {
          tag: { ru: 'Бережём слона e3', uk: 'Бережемо слона e3', en: 'Keep the E3 Bishop' },
          explanation: {
            ru: 'Меняем вторгшегося коня слоном b3, оставляя слона e3 для атаки на короля.',
            uk: 'Міняємо коня слоном b3, зберігаючи слона e3 для атаки.',
            en: 'Trade off the c4-knight with your light-squared bishop to preserve the dark-squared attacker on e3.',
          },
        },
        28: {
          tag: { ru: 'Темп по ферзю!', uk: 'Темп по ферзю!', en: 'Tempo on the Queen!' },
          explanation: {
            ru: 'Отличный позиционный манёвр: отводим коня с d4 на b3 с нападением на ферзя! Ты прикрываешь c5 и выигрываешь темп для атаки.',
            uk: 'Чудовий маневр: відводимо коня на b3 з темпом по ферзю, прикриваючи фланг!',
            en: 'Great prophylactic tempo: retreat Nd4 to b3 attacking the queen, solidifying your queenside before striking on h5!',
          },
        },
        30: {
          tag: { ru: 'Решающий прорыв', uk: 'Вирішальний прорив', en: 'Decisive Break' },
          explanation: {
            ru: 'Ферзь чёрных оттеснён на край доски — вскрываем линию h!',
            uk: 'Чорного ферзя відкинуто на край дошки — розкриваємо лінію h!',
            en: 'With Black’s queen pushed to the rim, smash through with h5!',
          },
        },
      },
    },

    {
      id: 'dragon-w-punish-6-ng4',
      title: {
        ru: 'Наказание за ранний прыжок коня на g4',
        uk: 'Покарання за ранній стрибок коня на g4',
        en: 'Punishing 6...Ng4?? — The 7.Bb5+ Trap',
      },
      summary: {
        ru: 'Самый частый зевок чёрных в Драконе: 6...Ng4?? с попыткой сразу съесть слона e3. Шах 7. Bb5+! с вскрытым нападением выигрывает чистую фигуру.',
        uk: 'Найчастіший зівок чорних у Драконі: 6...Ng4??. Шах 7. Bb5+! з відкритим нападом виграє чисту фігуру.',
        en: 'Black’s most common Dragon blunder: 6...Ng4?? hunting the e3-bishop. 7.Bb5+! wins a clean piece via discovered attack.',
      },
      forkPly: 11,
      forkReplacedSan: 'Bg7',
      forkReason: {
        ru: 'Развилка на 6-м ходе: вместо 6...Bg7 чёрные жадно прыгают 6...Ng4??, охотясь за твоим слоном e3. Белые наказывают немедленным вскрытым шахом — этот приём нужно знать на автомате!',
        uk: 'Розвилка на 6-му ході: замість 6...Bg7 чорні жадібно стрибають 6...Ng4??. Білі миттєво карають шахом 7. Bb5+!.',
        en: 'Branch on move 6: instead of 6...Bg7, Black greedily leaps 6...Ng4?? hunting your e3-bishop. Punish it immediately with the classic discovered attack!',
      },
      completionSummary: {
        ru: 'Лёгкая победа в 9 ходов: шах 7. Bb5+! и вскрытое нападение ферзём d1 принесли чистую лишнюю фигуру.',
        uk: 'Легка перемога за 9 ходів: шах 7. Bb5+! і відкритий напад ферзем принесли чисту зайву фігуру.',
        en: 'A clean extra piece by move 9: 7.Bb5+! opened the d1-queen’s diagonal onto g4 for an effortless knockout.',
      },
      sans: [
        'e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'g6',
        'Be3', 'Ng4', 'Bb5+', 'Bd7', 'Qxg4', 'Bxb5', 'Ndxb5',
      ],
      moveNotes: {
        12: {
          tag: { ru: 'Развилка: зевок 6...Ng4??', uk: 'Розвилка: зівок 6...Ng4??', en: 'Fork: 6...Ng4?? Blunder' },
          opponentContext: {
            ru: 'Чёрные жадно напали на слона e3 ходом 6...Ng4?? вместо 6...Bg7.',
            uk: 'Чорні жадібно напали на слона e3 ходом 6...Ng4??.',
            en: 'Black greedily played 6...Ng4?? instead of 6...Bg7.',
          },
          explanation: {
            ru: 'Ловушка захлопнулась! НЕ убегай слоном e3 — дай шах белопольным слоном, одновременно открывая ферзя d1 на висячего коня g4!',
            uk: 'Пастка спрацювала! НЕ тікай слоном e3 — давай шах білопольним слоном, відкриваючи ферзя на коня g4!',
            en: 'Spring the trap! Don’t retreat the e3-bishop — give check with your light-squared bishop, uncovering your queen onto the g4-knight!',
          },
        },
        14: {
          tag: { ru: 'Выигрыш коня!', uk: 'Виграш коня!', en: 'Win the Knight!' },
          explanation: {
            ru: 'Чёрные закрылись слоном d7 — теперь их конь g4 без защиты. Забирай его ферзём!',
            uk: 'Чорні закрилися слоном d7 — забирай беззахисного коня g4 ферзем!',
            en: 'Black blocked with 7...Bd7, leaving the g4-knight completely undefended — take it with your queen!',
          },
        },
        16: {
          tag: { ru: 'Чистая лишняя фигура', uk: 'Чиста зайва фігура', en: 'Clean Extra Piece' },
          explanation: {
            ru: 'Забираем слона на b5 любым конём (лучше с d4, чтобы c3 остался прикрывать e4). У белых чистая лишняя фигура уже на 9-м ходе!',
            uk: 'Забираємо слона на b5 конем d4 — у білих чиста зайва фігура вже на 9-му ході!',
            en: 'Recapture on b5 with the d4-knight — White is a full piece ahead on move 9!',
          },
        },
      },
    },
  ],
};

const COMPILED_CACHE = new Map<string, TrainingLine[]>();

export function getCuratedRepertoireLines(
  familyId: string,
  variationId: string,
  side: Side,
): TrainingLine[] | null {
  const key = `${familyId}::${variationId}::${side}`;
  const specs = CURATED_SPECS[key];
  if (!specs || !specs.length) return null;

  const cached = COMPILED_CACHE.get(key);
  if (cached) return cached;

  const compiled = specs.map(compileCuratedLine);
  COMPILED_CACHE.set(key, compiled);
  return compiled;
}

export function getAllCuratedRepertoireKeys(): string[] {
  return Object.keys(CURATED_SPECS);
}
