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

  // ===========================================================================
  // ANTI-SICILIAN 1: CLOSED SICILIAN (2. Nc3) & GRAND PRIX (3. f4) — BLACK
  // Unified Dragon-style shell (2...Nc6 + ...g6 + ...Bg7 + ...d6 + ...e6 + ...Nge7)
  // ===========================================================================
  'sicilian-defense::closed::black': [
    {
      id: 'closed-b-main-fianchetto',
      title: {
        ru: 'Закрытая Сицилианка — Драконовский панцирь',
        uk: 'Закрита Сицилійська — панцир Дракона',
        en: 'Closed Sicilian — Dragon Shell Setup',
      },
      summary: {
        ru: 'Белые уходят от открытого Дракона ходом 2. Nc3. Не паникуем — строим знакомый фианкетто-панцирь g6 + Bg7 + d6 + Nge7 и бьём по центру ходом Nd4!',
        uk: 'Білі уникають відкритого Дракона ходом 2. Nc3. Будуємо знайомий фіанкетто-панцир g6 + Bg7 + d6 + Nge7 і вриваємося конем на d4!',
        en: 'White dodges the Open Sicilian with 2.Nc3. Meet it with a rock-solid Dragon shell (g6, Bg7, d6, e6, Nge7) and seize the d4-outpost!',
      },
      forkPly: 0,
      completionSummary: {
        ru: 'Отличный панцирь против Закрытой: конь на d4 давит на c2 и e2, слон g7 стреляет по диагонали, а дальше чёрные наваливаются на ферзевом фланге (Rb8 + b5).',
        uk: 'Чудова схема проти Закритої: кінь d4 тисне на c2 і e2, слон g7 працює по діагоналі, далі штурмуємо ферзевий фланг (Rb8 + b5).',
        en: 'Textbook setup against the Closed Sicilian: your d4-knight dominates, g7 controls the long diagonal, and ...Rb8 + ...b5 launches your queenside attack.',
      },
      sans: [
        'e4', 'c5', 'Nc3', 'Nc6', 'g3', 'g6', 'Bg2', 'Bg7', 'd3', 'd6',
        'f4', 'e6', 'Nf3', 'Nge7', 'O-O', 'O-O', 'Be3', 'Nd4',
      ],
      moveNotes: {
        1: {
          tag: { ru: 'Старт Сицилианки', uk: 'Старт Сицилійської', en: 'Sicilian Start' },
          explanation: {
            ru: 'На 1. e4 отвечаем нашим главным оружием — асимметрично боремся за поле d4 пешкой c.',
            uk: 'На 1. e4 відповідаємо головною зброєю — боремося за поле d4 пішаком c.',
            en: 'Meet 1.e4 with the Sicilian — fighting asymmetrically for the d4 square.',
          },
        },
        3: {
          tag: { ru: 'Ответ на 2. Nc3', uk: 'Відповідь на 2. Nc3', en: 'Meeting 2.Nc3' },
          opponentContext: {
            ru: 'Белые отклонились от 2. Nf3 и сыграли 2. Nc3 — это Закрытая Сицилианка (или подготовка Атаки Гран-При).',
            uk: 'Білі відхилилися від 2. Nf3 і зіграли 2. Nc3 — це Закрита Сицилійська.',
            en: 'White skipped 2.Nf3 and chose 2.Nc3 (Closed Sicilian / Grand Prix setup).',
          },
          explanation: {
            ru: 'Белые не идут на d4 — значит, твой конь b8 спокойно встаёт на c6, сразу забирая под контроль поле d4 и не раскрывая раньше времени судьбу пешки d.',
            uk: 'Білі не вскривають центр — виводь коня на c6, беручи поле d4 під жорсткий контроль.',
            en: 'Since White didn’t challenge the center with 2.Nf3, develop your queenside knight to c6 and clamp down on d4.',
          },
        },
        5: {
          tag: { ru: 'Знакомый Дракон', uk: 'Знайомий Дракон', en: 'Familiar Dragon' },
          explanation: {
            ru: 'Белые готовят Bg2. Играем знакомое фианкетто Дракона — наш слон с g7 будет намертво контролировать всю диагональ и поле d4!',
            uk: 'Білі готують Bg2. Граємо знайоме фіанкетто Дракона — наш слон g7 контролюватиме поле d4!',
            en: 'White prepares Bg2. Launch your familiar Dragon fianchetto so your bishop dominates the long diagonal and d4.',
          },
        },
        7: {
          tag: { ru: 'Батарея по чёрным полям', uk: 'Батарея по чорних полях', en: 'Dark-Square Power' },
          explanation: {
            ru: 'Завершаем фианкетто слоном на большую диагональ — связка Nc6 + Bg7 уже крепко держит d4.',
            uk: 'Завершуємо фіанкетто — зв’язка Nc6 + Bg7 уже міцно тримає d4.',
            en: 'Complete the fianchetto — Nc6 + Bg7 already lock down the d4 square.',
          },
        },
        9: {
          tag: { ru: 'Прочный центр', uk: 'Міцний центр', en: 'Solid Center' },
          explanation: {
            ru: 'Ставим пешку на d6 — укрепляем c5, открываем белопольного слона и закрываем белым любые наскоки по линии e.',
            uk: 'Ставимо пішака на d6 — зміцнюємо c5 і відкриваємо білопольного слона.',
            en: 'Play d6 to solidify c5, free your light-squared bishop, and prevent any e5 ideas.',
          },
        },
        11: {
          tag: { ru: 'Защита от f4–f5', uk: 'Захист від f4–f5', en: 'Blunt f4–f5' },
          opponentContext: {
            ru: 'Белые пошли 6. f4 — хотят накатить f5 и атаковать твоего короля.',
            uk: 'Білі зіграли 6. f4 — готують штурм f5 на королівському фланзі.',
            en: 'White played 6.f4, preparing a kingside f5 push.',
          },
          explanation: {
            ru: 'Важный нюанс против Закрытой: ставим пешку на e6! Она открывает дорогу коню на e7 (не перекрывая слона g7!) и готовит подрыв d5 или защиту поля f5.',
            uk: 'Важливий нюанс проти Закритої: грай e6! Відкриваєш поле e7 для коня (не перекриваючи слона g7) і тримаєш f5.',
            en: 'Key Closed Sicilian finesse: play e6! It clears e7 for your knight (keeping g7 wide open!) and blunts White’s f5 push.',
          },
        },
        13: {
          tag: { ru: 'Гибкий конь на e7', uk: 'Гнучкий кінь на e7', en: 'Flexible Knight' },
          explanation: {
            ru: 'Выводим коня именно на e7, а НЕ на f6: так наш слон Дракона на g7 остаётся открытым на всю диагональ, а король готов к рокировке!',
            uk: 'Виводь коня саме на e7, а не на f6 — так слон Дракона залишається повністю відкритим!',
            en: 'Develop the knight to e7 (NOT f6!) so your g7-bishop stays unobstructed down the entire diagonal.',
          },
        },
        15: {
          tag: { ru: 'Безопасный король', uk: 'Безпечний король', en: 'King Safety' },
          explanation: {
            ru: 'Уводим короля в короткую рокировку — наш щит g6 + Bg7 + e6 + Nge7 абсолютно непробиваем.',
            uk: 'Рокіруємо — наш щит g6 + Bg7 + e6 + Nge7 абсолютно надійний.',
            en: 'Castle kingside — your g6/Bg7/e6/Nge7 fortress is completely rock-solid.',
          },
        },
        17: {
          tag: { ru: 'Захват форпоста d4!', uk: 'Захоплення форпосту d4!', en: 'Claim the d4 Outpost!' },
          explanation: {
            ru: 'Вторгаемся конём прямо в центр на ключевой форпост d4! Если белые разменяют его — пешка c5 станет мощным клином на d4, открывая линию c.',
            uk: 'Вривайся конем прямо в центр на форпост d4! Після розміну пішак c5 стане потужним клином.',
            en: 'Plant your knight right onto the d4 outpost! Trading it gives you a crushing central wedge and an open c-file.',
          },
        },
      },
    },
    {
      id: 'closed-b-early-bh6-counter',
      title: {
        ru: 'Закрытая · выпад 6. Be3 и 8. Bh6',
        uk: 'Закрита · випад 6. Be3 і 8. Bh6',
        en: 'Closed · Early 6.Be3 & 8.Bh6 Plan',
      },
      summary: {
        ru: 'Когда белые вместо 6. f4 пытаются быстро выменять твоего слона Дракона связкой Be3 + Qd2 + Bh6, меняемся спокойно и перехватываем центр ударом Nd4!',
        uk: 'Коли білі замість 6. f4 намагаються розміняти слона Дракона через Be3 + Qd2 + Bh6, спокійно міняємося й перехоплюємо центр ходом Nd4!',
        en: 'When White skips 6.f4 to trade off your Dragon bishop via Be3 + Qd2 + Bh6, accept calmly and seize the initiative with ...Nd4!.',
      },
      forkPly: 10,
      forkReplacedSan: 'f4',
      forkReason: {
        ru: 'На 6-м ходе белые вместо 6. f4 сразу играют 6. Be3 с идеей Qd2 + Bh6 выменять слона Дракона. Наш порядок ходов остаётся прежним — e6, Nge7, размен на h6 и мощный прыжок Nd4! с нападением на c2.',
        uk: 'На 6-му ході білі грають 6. Be3 з ідеєю Qd2 + Bh6. Наш порядок ходів не змінюється — e6, Nge7, розмін і сильний удар Nd4! на c2.',
        en: 'On move 6 White chooses 6.Be3 aiming for Qd2 + Bh6. Keep the exact same e6 + Nge7 shell, trade on h6, and punish White with ...Nd4! hitting c2.',
      },
      completionSummary: {
        ru: 'Белые потратили 3 темпа на размен слона, а их ферзь застрял на h6! Твой конь на d4 атакует c2, король белых ещё в центре, и инициатива полностью у чёрных.',
        uk: 'Білі витратили 3 темпи на розмін слона, а ферзь застряг на h6! Твій кінь на d4 атакує c2, ініціатива повністю в чорних.',
        en: 'White burned three tempos trading bishops and stranded their queen on h6 while your knight crashes into d4 threatening c2!',
      },
      sans: [
        'e4', 'c5', 'Nc3', 'Nc6', 'g3', 'g6', 'Bg2', 'Bg7', 'd3', 'd6',
        'Be3', 'e6', 'Qd2', 'Nge7', 'Bh6', 'Bxh6', 'Qxh6', 'Nd4',
      ],
      moveNotes: {
        1: {
          tag: { ru: 'Старт Сицилианки', uk: 'Старт Сицилійської', en: 'Sicilian Start' },
          explanation: {
            ru: 'Отвечаем асимметрично пешкой c — берём под контроль центр.',
            uk: 'Відповідаємо асиметрично пішаком c — беремо центр під контроль.',
            en: 'Reply with the Sicilian pawn to fight for d4.',
          },
        },
        3: {
          tag: { ru: 'Ответ на 2. Nc3', uk: 'Відповідь на 2. Nc3', en: 'Meeting 2.Nc3' },
          explanation: {
            ru: 'Белые ушли в Закрытую — выводим ферзевого коня на c6, фиксируя контроль над d4.',
            uk: 'Білі пішли в Закриту — виводимо коня на c6 під контроль d4.',
            en: 'Against 2.Nc3 develop your knight to c6 and control d4.',
          },
        },
        5: {
          tag: { ru: 'Знакомый Дракон', uk: 'Знайомий Дракон', en: 'Dragon Setup' },
          explanation: {
            ru: 'Готовим фианкетто Дракона — эта схема работает против всех расстановок Закрытой.',
            uk: 'Готуємо фіанкетто Дракона — ця схема працює проти всіх ліній Закритої.',
            en: 'Prepare the Dragon fianchetto — the same reliable shell against every Closed setup.',
          },
        },
        7: {
          tag: { ru: 'Слон на диагонали', uk: 'Слон на діагоналі', en: 'Dragon Bishop' },
          explanation: {
            ru: 'Завершаем фианкетто слоном на большую диагональ.',
            uk: 'Завершуємо фіанкетто слоном на велику діагональ.',
            en: 'Place your bishop on the long diagonal.',
          },
        },
        9: {
          tag: { ru: 'Прочный центр', uk: 'Міцний центр', en: 'Solid Center' },
          explanation: {
            ru: 'Укрепляем центр и пешку c5 ходом d6.',
            uk: 'Зміцнюємо центр і c5 ходом d6.',
            en: 'Play d6 to reinforce c5 and prepare flexible development.',
          },
        },
        11: {
          tag: { ru: 'Та же надёжная схема', uk: 'Та сама надійна схема', en: 'Same Solid Shell' },
          opponentContext: {
            ru: 'Белые сыграли 6. Be3 вместо 6. f4 — явно готовят Qd2 + Bh6.',
            uk: 'Білі зіграли 6. Be3 замість 6. f4 — готують Qd2 + Bh6.',
            en: 'White played 6.Be3 instead of 6.f4, preparing Qd2 + Bh6.',
          },
          explanation: {
            ru: 'Не мечись — играй тот же надёжный e6! Готовим коня на e7 и держим центр под контролем.',
            uk: 'Граємо той самий надійний e6 — готуємо коня на e7 і тримаємо центр.',
            en: 'Stay consistent with e6, clearing e7 for your knight while holding the center.',
          },
        },
        13: {
          tag: { ru: 'Конь на e7', uk: 'Кінь на e7', en: 'Knight to e7' },
          explanation: {
            ru: 'Развиваем коня на e7 — не боимся Bh6, потому что у белых ещё не рокирован король!',
            uk: 'Виводимо коня на e7 — не боїмося Bh6, бо білий король ще в центрі!',
            en: 'Develop the knight to e7 — don’t fear Bh6 while White’s king is still uncastled!',
          },
        },
        15: {
          tag: { ru: 'Спокойный размен', uk: 'Спокійний розмін', en: 'Calm Trade' },
          explanation: {
            ru: 'Не трать темп на отступление — просто забери слона на h6, заманивая белого ферзя на край доски!',
            uk: 'Не витрачай темп — просто забери слона на h6, заманюючи білого ферзя на край!',
            en: 'Don’t waste a tempo retreating — trade on h6 and lure White’s queen to the edge of the board!',
          },
        },
        17: {
          tag: { ru: 'Контрудар на c2!', uk: 'Контрудар на c2!', en: 'Counterstrike on c2!' },
          explanation: {
            ru: 'Пока белый ферзь ушёл на h6, бросаем коня в центр на d4 — белым приходится срочно защищать вилку на c2 вместо атаки!',
            uk: 'Поки білий ферзь на h6, стрибай конем на d4 із загрозою вилки на c2!',
            en: 'While White’s queen is offside on h6, jump your knight into d4 threatening a fork on c2!',
          },
        },
      },
    },
    {
      id: 'closed-b-grand-prix-3-f4',
      title: {
        ru: 'Атака Гран-При (3. f4) — удар 5...Nd4!',
        uk: 'Атака Гран-Прі (3. f4) — удар 5...Nd4!',
        en: 'Grand Prix Attack (3.f4) — 5...Nd4! Counter',
      },
      summary: {
        ru: 'Любимое агрессивное оружие клубных игроков — 2. Nc3 Nc6 3. f4. Гасим всю атаку на корню знакомым g6 + Bg7 и резким ударом 5...Nd4! с подрывом центра 7...d5!',
        uk: 'Улюблена агресивна зброя в бліці — 2. Nc3 Nc6 3. f4. Гасимо атаку через g6 + Bg7, 5...Nd4! і прорив центру 7...d5!',
        en: 'The #1 club blitz weapon against the Sicilian: 2.Nc3 Nc6 3.f4. Neutralize it immediately with g6 + Bg7, 5...Nd4!, and the central counter 7...d5!.',
      },
      forkPly: 4,
      forkReplacedSan: 'g3',
      forkReason: {
        ru: 'Уже на 3-м ходе вместо спокойного 3. g3 белые рвут вперёд 3. f4 — Атака Гран-При! Они хотят вывести слона на b5 или c4 и задавить короля. Мы отвечаем тем же панцирем g6 + Bg7, а на 5. Bb5 мгновенно меняем опасного слона ходом 5...Nd4!.',
        uk: 'Вже на 3-му ході замість 3. g3 білі кидають 3. f4 (Атака Гран-Прі). Ми ставимо g6 + Bg7, а на 5. Bb5 миттєво знімаємо слона ходом 5...Nd4!.',
        en: 'Already on move 3 White skips 3.g3 for the aggressive 3.f4 Grand Prix Attack. Keep the exact same g6 + Bg7 setup and immediately neutralize 5.Bb5 with 5...Nd4!.',
      },
      completionSummary: {
        ru: 'Атака Гран-При полностью обезврежена: опасного белопольного слона белых уже нет на доске, у тебя пара слонов, и после ...Nxd5 ты перехватываешь инициативу!',
        uk: 'Атаку Гран-Прі повністю знешкоджено: у тебе пара слонів, а після ...Nxd5 чорні перехоплюють ініціативу!',
        en: 'The Grand Prix attack is completely defanged: White lost their key light-squared bishop, you have the bishop pair, and ...Nxd5 leaves Black better.',
      },
      sans: [
        'e4', 'c5', 'Nc3', 'Nc6', 'f4', 'g6', 'Nf3', 'Bg7', 'Bb5', 'Nd4',
        'O-O', 'Nxb5', 'Nxb5', 'd5', 'exd5', 'a6', 'Nc3', 'Nf6',
      ],
      moveNotes: {
        1: {
          tag: { ru: 'Старт Сицилианки', uk: 'Старт Сицилійської', en: 'Sicilian Start' },
          explanation: {
            ru: 'Начинаем нашу Сицилианскую — сразу берём поле d4 под прицел.',
            uk: 'Починаємо Сицилійську — беремо поле d4 під приціл.',
            en: 'Start the Sicilian and fight for d4.',
          },
        },
        3: {
          tag: { ru: 'Ответ на 2. Nc3', uk: 'Відповідь на 2. Nc3', en: 'Meeting 2.Nc3' },
          explanation: {
            ru: 'Против 2. Nc3 всегда одинаково выводим ферзевого коня на c6 — порядок ходов единый!',
            uk: 'Проти 2. Nc3 завжди стабільно виводимо коня на c6 — єдиний порядок ходів!',
            en: 'Against 2.Nc3 always play the same consistent Nc6.',
          },
        },
        5: {
          tag: { ru: 'Против 3. f4 Гран-При', uk: 'Проти 3. f4 Гран-Прі', en: 'Countering 3.f4' },
          opponentContext: {
            ru: 'Белые резко бросили 3. f4 — это Атака Гран-При!',
            uk: 'Білі різко кинули 3. f4 — Атака Гран-Прі!',
            en: 'White lashed out with 3.f4 — the Grand Prix Attack!',
          },
          explanation: {
            ru: 'Не пугайся раннего f4! Ставим тот же Драконовский панцирь g6 — он тупит белую атаку и берёт под контроль длинную диагональ.',
            uk: 'Не лякайся 3. f4! Став той самий панцир Дракона g6 — він гасить атаку на короля.',
            en: 'Don’t flinch at 3.f4! Meet it with the exact same g6 Dragon fianchetto to blunt White’s attack.',
          },
        },
        7: {
          tag: { ru: 'Слон Дракона', uk: 'Слон Дракона', en: 'Dragon Bishop' },
          explanation: {
            ru: 'Выводим слона на g7 — центр уже под нашим рентгеном.',
            uk: 'Виводимо слона на g7 — центр уже під нашим рентгеном.',
            en: 'Put your bishop on g7 to X-ray the center.',
          },
        },
        9: {
          tag: { ru: 'Удар по слону b5!', uk: 'Удар по слону b5!', en: 'Hit the b5-Bishop!' },
          opponentContext: {
            ru: 'Белые сыграли 5. Bb5 — хотят сдвоить нам пешки на c6.',
            uk: 'Білі зіграли 5. Bb5 — хочуть здвоїти нам пішаки на c6.',
            en: 'White played 5.Bb5 hoping to double your c-pawns.',
          },
          explanation: {
            ru: 'Идеальный приём против 5. Bb5: прыгай конём в центр на d4! Уходишь из-под связки и тут же атакуешь белого слона b5!',
            uk: 'Ідеальний прийом проти 5. Bb5: стрибай конем на d4 — виходиш зі зв’язки й одразу атакуєш слона b5!',
            en: 'The textbook refutation of 5.Bb5: leap into d4, sidestepping doubled pawns while attacking the b5-bishop!',
          },
        },
        11: {
          tag: { ru: 'Забираем пару слонов', uk: 'Забираємо пару слонів', en: 'Win the Bishop Pair' },
          explanation: {
            ru: 'Снимай белого слона b5! В Гран-При этот слон — главная атакующая фигура белых, а мы получаем преимущество двух слонов.',
            uk: 'Знімай білого слона на b5 — ти отримуєш пару слонів, а атака білих втрачає зуби!',
            en: 'Chop off the b5-bishop! You secure the bishop pair and strip White’s attack of its best piece.',
          },
        },
        13: {
          tag: { ru: 'Контрудар по центру!', uk: 'Контрудар по центру!', en: 'Central Counterstrike!' },
          explanation: {
            ru: 'Классика: на фланговую агрессию отвечаем ударом по центру! Бей пешкой d на два поля, разрушая пешечный центр белых.',
            uk: 'Класика: на флангову атаку відповідай ударом по центру пешкою d на два поля!',
            en: 'Counter a flank attack in the center! Strike with ...d5 to shatter White’s pawn chain.',
          },
        },
        15: {
          tag: { ru: 'Точность против вилки!', uk: 'Точність проти вилки!', en: 'Dodge the c7 Fork!' },
          explanation: {
            ru: 'ВНИМАНИЕ: НЕ бей 8...Qxd5?? — получишь вилку 9. Nc7+! Сначала прогони белого коня пешкой a6, чтобы защитить поле c7.',
            uk: 'УВАГА: НЕ бий 8...Qxd5?? через вилку 9. Nc7+! Спочатку віджени коня ходом a6.',
            en: 'Watch out: do NOT take 8...Qxd5?? because of 9.Nc7+! Kick the b5-knight away with a6 first.',
          },
        },
        17: {
          tag: { ru: 'Отыгрыш пешки', uk: 'Відіграш пішака', en: 'Reclaim the Pawn' },
          explanation: {
            ru: 'Конь ушёл — выводим второго коня на f6 и спокойно отыгрываем пешку d5 с перевесом двух слонов!',
            uk: 'Кінь відійшов — виводь коня на f6 і спокійно відігравай пішака d5 із парою слонів!',
            en: 'Now develop your knight to f6 — you’ll smoothly recapture on d5 with the bishop pair and total control.',
          },
        },
      },
    },
  ],

  // ===========================================================================
  // ANTI-SICILIAN 2: SMITH-MORRA GAMBIT (2. d4 cxd4 3. c3) — BLACK
  // Accept cleanly & build the impenetrable Scheveningen/Siberian fortress!
  // ===========================================================================
  'sicilian-defense::smith-morra-gambit-accepted::black': [
    {
      id: 'morra-b-main-rd1-qc7',
      title: {
        ru: 'Смит–Морра · крепость против 9. Rd1',
        uk: 'Сміт–Морра · фортеця проти 9. Rd1',
        en: 'Smith-Morra · Fortress vs 9.Rd1',
      },
      summary: {
        ru: 'Принимаем лишнюю пешку 3...dxc3 и строим железобетонную крепость d6 + e6 + Nf6 + a6 + Qc7. Вся атака белых разбивается о стену, а пешка остаётся у тебя!',
        uk: 'Приймаємо зайвого пішака 3...dxc3 і будуємо залізобетонну фортецю d6 + e6 + Nf6 + a6 + Qc7. Атака білих розбивається, а пішак залишається!',
        en: 'Take the free pawn (3...dxc3) and build an airtight Scheveningen fortress (d6, e6, Nf6, a6, Qc7) that shuts down every gambit trick.',
      },
      forkPly: 0,
      completionSummary: {
        ru: 'Гамбит полностью обезврежен: ты погасил диагональ c4, убрал ферзя с линии d, перекрыл центр ходом 10...Ne5! и остался с чистой лишней пешкой.',
        uk: 'Гамбіт повністю знешкоджено: ти загасив діагональ c4, прибрав ферзя з лінії d і зберіг чистого зайвого пішака.',
        en: 'Gambit neutralized: you blunted Bc4, dodged the d-file X-ray, blockaded with 10...Ne5!, and kept a clean extra pawn.',
      },
      sans: [
        'e4', 'c5', 'd4', 'cxd4', 'c3', 'dxc3', 'Nxc3', 'Nc6', 'Nf3', 'd6',
        'Bc4', 'e6', 'O-O', 'Nf6', 'Qe2', 'a6', 'Rd1', 'Qc7', 'Bf4', 'Ne5',
      ],
      moveNotes: {
        1: {
          tag: { ru: 'Старт Сицилианки', uk: 'Старт Сицилійської', en: 'Sicilian Start' },
          explanation: {
            ru: 'Отвечаем Сицилианкой — навязываем борьбу за центр с первого хода.',
            uk: 'Відповідаємо Сицилійською — боремося за центр із першого ходу.',
            en: 'Open with the Sicilian pawn to fight for the center.',
          },
        },
        3: {
          tag: { ru: 'Забираем центр', uk: 'Забираємо центр', en: 'Take in the Center' },
          opponentContext: {
            ru: 'Белые сразу двинули 2. d4 без подготовки 2. Nf3 — это заявка на Гамбит Смита–Морры!',
            uk: 'Білі одразу штовхнули 2. d4 — готують Гамбіт Сміта–Морри!',
            en: 'White pushed 2.d4 immediately, signaling the Smith-Morra Gambit.',
          },
          explanation: {
            ru: 'Всегда забирай на d4! Мы меняем фланговую пешку c на центральную пешку d белых.',
            uk: 'Завжди забирай на d4 — міняємо флангового пішака на центрального!',
            en: 'Always capture on d4 — trading your flank pawn for White’s center pawn.',
          },
        },
        5: {
          tag: { ru: 'Принимаем гамбит!', uk: 'Приймаємо гамбіт!', en: 'Accept the Gambit!' },
          opponentContext: {
            ru: 'Белые жертвуют пешку ходом 3. c3 ради быстрого развития.',
            uk: 'Білі жертвують пішака 3. c3 заради швидкого розвитку.',
            en: 'White sacrifices a pawn with 3.c3 for rapid development.',
          },
          explanation: {
            ru: 'Забираем бесплатную пешку на c3! Главное против Морры — не бояться брать материал, а потом аккуратно прикрыть поля f7 и d5.',
            uk: 'Забирай безкоштовного пішака на c3 — далі ми легко загасимо ініціативу білих!',
            en: 'Accept the free pawn! The secret against the Morra is to take the pawn and then shut down White’s diagonals cleanly.',
          },
        },
        7: {
          tag: { ru: 'Контроль центра', uk: 'Контроль центру', en: 'Control Center' },
          explanation: {
            ru: 'Выводим ферзевого коня на c6 — контролируем e5 и d4, не отставая в развитии.',
            uk: 'Виводимо ферзевого коня на c6 — тримаємо поля e5 і d4.',
            en: 'Develop your knight to c6 to keep up in development and control e5 and d4.',
          },
        },
        9: {
          tag: { ru: 'Основа крепости', uk: 'Основа фортеці', en: 'Fortress Base' },
          explanation: {
            ru: 'Ставим d6 — берём поле e5 под железный контроль (никаких ранних 6. e5!) и открываем белопольного слона.',
            uk: 'Ставимо d6 — беремо поле e5 під контроль і відкриваємо білопольного слона.',
            en: 'Play d6 to stop any e5 push and free your light-squared bishop.',
          },
        },
        11: {
          tag: { ru: 'Тупим слона c4!', uk: 'Тупимо слона c4!', en: 'Blunt the c4-Bishop!' },
          opponentContext: {
            ru: 'Белые нацелили слона 6. Bc4 прямо на твою слабую точку f7.',
            uk: 'Білі націлили слона 6. Bc4 прямо на пункт f7.',
            en: 'White aimed 6.Bc4 straight at your f7 square.',
          },
          explanation: {
            ru: 'Ключевой ход против Морры: e6! Он одним движением наглухо перекрывает опаснейшего слона c4 и отнимает у белых поле d5.',
            uk: 'Ключовий хід проти Морри: e6! Ти наглухо перекриваєш слона c4 і поле d5.',
            en: 'The #1 anti-Morra move: e6! It slams the door shut on White’s c4-bishop and covers d5.',
          },
        },
        13: {
          tag: { ru: 'Развитие королевского фланга', uk: 'Розвиток королівського флангу', en: 'Develop Kingside' },
          explanation: {
            ru: 'Выводим второго коня на f6 — атакуем центр e4 и готовим Be7 + рокировку.',
            uk: 'Виводимо коня на f6 — готуємо Be7 і рокіровку.',
            en: 'Develop your kingside knight to f6, pressuring e4 and preparing to castle.',
          },
        },
        15: {
          tag: { ru: 'Профилактика a6!', uk: 'Профілактика a6!', en: 'Prophylaxis a6!' },
          explanation: {
            ru: 'Обязательная профилактика в Морре: a6! Навсегда отбираешь у белых поле b5 (никаких Nb5 или Bb5+) и готовишь место для ферзя на c7.',
            uk: 'Обов’язкова профілактика: a6! Забираєш поле b5 у фігур білих і готуєш Qc7.',
            en: 'Essential anti-Morra prophylaxis: a6 stops Nb5/Bb5+ forever and prepares a safe home for your queen on c7.',
          },
        },
        17: {
          tag: { ru: 'Уходим из-под рентгена!', uk: 'Йдемо з-під рентгену!', en: 'Dodge the d-File X-Ray!' },
          opponentContext: {
            ru: 'Белые поставили ладью 9. Rd1 — рентген прямо на твоего ферзя d8!',
            uk: 'Білі поставили туру 9. Rd1 — рентген на твого ферзя d8!',
            en: 'White played 9.Rd1, X-raying your queen down the d-file!',
          },
          explanation: {
            ru: 'Сразу убирай ферзя с опасной линии d на идеальную стоянку c7 — прикрываешь e5 и снимаешь все тактические удары на d6!',
            uk: 'Одразу прибирай ферзя з лінії d на c7 — знімаєш рентген і прикриваєш e5!',
            en: 'Step your queen off the dangerous d-file to c7 — eliminating all d6 tactics while supporting e5!',
          },
        },
        19: {
          tag: { ru: 'Блокада 10...Ne5!', uk: 'Блокада 10...Ne5!', en: 'Blockade 10...Ne5!' },
          explanation: {
            ru: 'Финальный замок на атаку белых: прыгаем конём на e5! Заодно нападаем на слона c4, меняем атакующие фигуры и остаёмся с чистой лишней пешкой.',
            uk: 'Фінальний замок: стрибай конем на e5! Нападаєш на слона c4, гасиш атаку і залишаєшся із зайвим пішаком.',
            en: 'Slam the door shut with 10...Ne5! You attack the c4-bishop, force trades, and keep your clean extra pawn.',
          },
        },
      },
    },
    {
      id: 'morra-b-bf4-be7',
      title: {
        ru: 'Смит–Морра · против раннего 9. Bf4',
        uk: 'Сміт–Морра · проти раннього 9. Bf4',
        en: 'Smith-Morra · vs Early 9.Bf4',
      },
      summary: {
        ru: 'Если белые вместо 9. Rd1 сразу играют 9. Bf4, сохраняем тот же порядок ходов 1–8, спокойно развиваем Be7, уходим ферзём Qc7 от линии d и рокируем с лишней пешкой!',
        uk: 'Якщо білі замість 9. Rd1 грають 9. Bf4, тримаємо той самий порядок ходів 1–8, граємо Be7, Qc7 і рокіруємо із зайвим пішаком!',
        en: 'If White plays 9.Bf4 instead of 9.Rd1, keep the exact same moves 1–8, play Be7 + Qc7 to dodge the d-file, and castle cleanly a pawn up.',
      },
      forkPly: 16,
      forkReplacedSan: 'Rd1',
      forkReason: {
        ru: 'На 9-м ходе белые вместо 9. Rd1 сначала выводят слона 9. Bf4 (целясь в d6). Здесь не торопимся с Qc7 — сначала развиваем 9...Be7, а как только белая ладья встаёт на d1, убираем ферзя на c7 и спокойно рокируем!',
        uk: 'На 9-му ході білі грають 9. Bf4 замість 9. Rd1. Спочатку розвиваємо 9...Be7, а після 10. Rfd1 прибираємо ферзя на c7 і рокіруємо!',
        en: 'On move 9 White plays 9.Bf4 before Rd1. Develop 9...Be7 first, step off the d-file with 10...Qc7 once Rfd1 arrives, and castle into safety.',
      },
      completionSummary: {
        ru: 'Король в полной безопасности, все фигуры выведены, рентгена по линии d нет, а лишняя пешка уже даёт чёрным комфортный перевес в миттельшпиле.',
        uk: 'Король у безпеці, фігури виведені, а зайвий пішак дає чорним комфортну перевагу.',
        en: 'King safe, pieces coordinated, zero d-file tactics, and a clean extra pawn heading into the middlegame.',
      },
      sans: [
        'e4', 'c5', 'd4', 'cxd4', 'c3', 'dxc3', 'Nxc3', 'Nc6', 'Nf3', 'd6',
        'Bc4', 'e6', 'O-O', 'Nf6', 'Qe2', 'a6', 'Bf4', 'Be7', 'Rfd1', 'Qc7',
        'Rac1', 'O-O',
      ],
      moveNotes: {
        1: {
          tag: { ru: 'Старт Сицилианки', uk: 'Старт Сицилійської', en: 'Sicilian Start' },
          explanation: {
            ru: 'Начинаем Сицилианскую, беря центр под контроль.',
            uk: 'Починаємо Сицилійську, контролюючи центр.',
            en: 'Start the Sicilian fighting for d4.',
          },
        },
        3: {
          tag: { ru: 'Забираем центр', uk: 'Забираємо центр', en: 'Capture d4' },
          explanation: {
            ru: 'Сразу забираем пешку d4 — классический размен фланговой на центральную.',
            uk: 'Забираємо пішака d4 — стандартний розмін.',
            en: 'Capture White’s central pawn right away.',
          },
        },
        5: {
          tag: { ru: 'Принимаем гамбит', uk: 'Приймаємо гамбіт', en: 'Accept Gambit' },
          explanation: {
            ru: 'Смело берём вторую пешку на c3 — наш порядок ходов надёжно держит все угрозы.',
            uk: 'Беремо другого пішака на c3 — наша схема легко гасить атаку.',
            en: 'Take the gambit pawn on c3 — your fortress handles all threats cleanly.',
          },
        },
        7: {
          tag: { ru: 'Конь на c6', uk: 'Кінь на c6', en: 'Develop Nc6' },
          explanation: {
            ru: 'Выводим коня c6 для борьбы за центр.',
            uk: 'Виводимо коня c6 для контролю центру.',
            en: 'Develop your knight to c6.',
          },
        },
        9: {
          tag: { ru: 'Стена d6', uk: 'Стіна d6', en: 'Solid d6' },
          explanation: {
            ru: 'Ходом d6 закрываем белым прорыв e5 и готовим развитие.',
            uk: 'Ходом d6 зупиняємо e5 і відкриваємо слона.',
            en: 'Play d6 to prevent e5 and open lines.',
          },
        },
        11: {
          tag: { ru: 'Тупим слона c4', uk: 'Тупимо слона c4', en: 'Blunt Bc4' },
          explanation: {
            ru: 'Снова e6 — запираем слона c4 и контролируем поле d5.',
            uk: 'Знову e6 — перекриваємо слона c4 і тримаємо d5.',
            en: 'Play e6 to shut down White’s c4-bishop and cover d5.',
          },
        },
        13: {
          tag: { ru: 'Конь на f6', uk: 'Кінь на f6', en: 'Knight to f6' },
          explanation: {
            ru: 'Подключаем королевского коня к борьбе за центр.',
            uk: 'Виводимо королівського коня в центр.',
            en: 'Develop your kingside knight to f6.',
          },
        },
        15: {
          tag: { ru: 'Профилактика a6', uk: 'Профілактика a6', en: 'Prophylaxis a6' },
          explanation: {
            ru: 'Забираем поле b5 профилактическим a6 — тот же безошибочный порядок ходов!',
            uk: 'Забираємо поле b5 ходом a6 — той самий надійний порядок ходів!',
            en: 'Keep the exact same move order: a6 shuts down Nb5 forever.',
          },
        },
        17: {
          tag: { ru: 'Развиваем слона к рокировке', uk: 'Розвиваємо слона до рокіровки', en: 'Prepare Castling' },
          opponentContext: {
            ru: 'Белые вывели 9. Bf4 вместо 9. Rd1 — пока рентгена по линии d нет.',
            uk: 'Білі зіграли 9. Bf4 замість 9. Rd1 — поки рентгену на d8 немає.',
            en: 'White chose 9.Bf4 before Rd1.',
          },
          explanation: {
            ru: 'Развиваем чернопольного слона на e7 — прикрываем d6 и уже через ход готовы спрятать короля в рокировку!',
            uk: 'Виводь слона на e7 — захищаєш d6 і готуєш рокіровку!',
            en: 'Develop your bishop to e7, reinforcing d6 and preparing to castle.',
          },
        },
        19: {
          tag: { ru: 'Уходим из-под рентгена!', uk: 'Йдемо з-під рентгену!', en: 'Dodge Rfd1!' },
          explanation: {
            ru: 'Белые поставили ладью на d1 — ВНИМАНИЕ: НЕ играй здесь 10...e5? (пешка d6 связана!). Спокойно уводи ферзя на c7 из-под рентгена.',
            uk: 'Білі поставили туру на d1 — прибирай ферзя на c7 з-під рентгену (не грай e5 під зв’язку)!',
            en: 'Now Rfd1 hits the d-file — do NOT push 10...e5? into the pin! Step your queen cleanly to c7.',
          },
        },
        21: {
          tag: { ru: 'Завершаем развитие', uk: 'Завершуємо розвиток', en: 'Castle Safely' },
          explanation: {
            ru: 'Короткая рокировка! Крепость достроена, лишняя пешка осталась у нас — позиция чёрных просто лучше.',
            uk: 'Коротка рокіровка! Фортеця готова, зайвий пішак у тебе.',
            en: 'Castle kingside! Your fortress is complete and you stand comfortably better with an extra pawn.',
          },
        },
      },
    },
  ],

  // ===========================================================================
  // ANTI-SICILIAN 3: ALAPIN VARIATION (2. c3) — BLACK
  // Sharpest & clearest Dragon-player weapon: 2...Nf6! (immediate counterattack!)
  // ===========================================================================
  'sicilian-defense::alapin-variation::black': [
    {
      id: 'alapin-b-main-5-nf3',
      title: {
        ru: 'Алапин · главная линия (2...Nf6! 5. Nf3)',
        uk: 'Алапін · головна лінія (2...Nf6! 5. Nf3)',
        en: 'Alapin · Main Line (2...Nf6! 5.Nf3)',
      },
      summary: {
        ru: 'Против 2. c3 не отдаём центр даром — сразу бьём по пешке e4 ходом 2...Nf6!, ставим коня в центр на d5, а затем подрываем опору e5 ходом 6...d6!',
        uk: 'Проти 2. c3 одразу атакуємо e4 ходом 2...Nf6!, закріплюємо коня на d5 і підриваємо центр ходом 6...d6!',
        en: 'Never let 2.c3 build a free center: strike immediately with 2...Nf6!, centralize on d5, and undermine e5 with 6...d6!.',
      },
      forkPly: 0,
      completionSummary: {
        ru: 'Белый центр полностью разрушен, все фигуры чёрных развиты идеально, а против слона b5 у нас крепкая позиция с отличными шансами на перехват.',
        uk: 'Центр білих зруйновано, фігури чорних розвинені гармонійно — рівна й дуже активна гра!',
        en: 'White’s pawn center is dismantled and your pieces flow naturally into active squares.',
      },
      sans: [
        'e4', 'c5', 'c3', 'Nf6', 'e5', 'Nd5', 'd4', 'cxd4', 'Nf3', 'Nc6',
        'cxd4', 'd6', 'Bc4', 'Nb6', 'Bb5', 'dxe5', 'Nxe5', 'Bd7',
      ],
      moveNotes: {
        1: {
          tag: { ru: 'Старт Сицилианки', uk: 'Старт Сицилійської', en: 'Sicilian Start' },
          explanation: {
            ru: 'Начинаем нашу Сицилианку — берём поле d4 под контроль.',
            uk: 'Починаємо Сицилійську — тримаємо поле d4.',
            en: 'Open with 1...c5 fighting for d4.',
          },
        },
        3: {
          tag: { ru: 'Контратака 2...Nf6!', uk: 'Контратака 2...Nf6!', en: 'Counterattack 2...Nf6!' },
          opponentContext: {
            ru: 'Белые сыграли 2. c3 (Вариант Алапина) — хотят поставить мощный центр 3. d4.',
            uk: 'Білі зіграли 2. c3 (Варіант Алапіна) — готують 3. d4.',
            en: 'White played 2.c3 (Alapin), preparing a big d4 center.',
          },
          explanation: {
            ru: 'Самый принципиальный ответ против Алапина: сразу атакуй пешку e4 конём! Так как белые заняли поле c3 пешкой, они НЕ могут защитить e4 ходом Nc3.',
            uk: 'Найпринциповіша відповідь проти Алапіна: одразу атакуй пішака e4 конем! Поле c3 зайняте пішаком, тож Nc3 неможливе.',
            en: 'The sharpest answer to 2.c3: attack e4 immediately! Because White’s pawn occupies c3, they cannot defend e4 with Nc3.',
          },
        },
        5: {
          tag: { ru: 'Централизация коня', uk: 'Централізація коня', en: 'Centralize the Knight' },
          explanation: {
            ru: 'Белые толкнули 3. e5 — прыгаем конём прямо в центр на d5! Прогнать его ходом c4 белые пока не могут без потери темпа.',
            uk: 'Білі штовхнули 3. e5 — стрибай конем у центр на d5!',
            en: 'White pushed 3.e5 — hop your knight right into the central outpost on d5!',
          },
        },
        7: {
          tag: { ru: 'Вскрываем центр', uk: 'Вскриваємо центр', en: 'Trade in the Center' },
          explanation: {
            ru: 'Обязательно бей на d4 — не давай белым удержать монолитный пешечный центр.',
            uk: 'Обов’язково бий на d4 — руйнуй пішаковий центр білих.',
            en: 'Capture on d4 right away to break up White’s central pawn mass.',
          },
        },
        9: {
          tag: { ru: 'Давление на центр', uk: 'Тиск на центр', en: 'Pressure the Center' },
          explanation: {
            ru: 'Белые сначала развились 5. Nf3 — не трать время на защиту пешки d4 (она всё равно отыгрывается), выводи коня на c6 с давлением на d4 и e5!',
            uk: 'Виводь коня на c6 із тиском на d4 та e5 — розвиток важливіший за пішака d4!',
            en: 'Develop your knight to c6 immediately, piling pressure onto d4 and e5.',
          },
        },
        11: {
          tag: { ru: 'Подрыв e5!', uk: 'Підрив e5!', en: 'Undermine e5!' },
          explanation: {
            ru: 'Классический подрыв в Алапине: 6...d6! Заставляем белых решать проблему передовой пешки e5 и открываем своего слона c8.',
            uk: 'Класичний підрив: 6...d6! Атакуємо передового пішака e5 й відкриваємо слона c8.',
            en: 'Strike at the head of White’s chain with 6...d6!, forcing tension on e5 and freeing your c8-bishop.',
          },
        },
        13: {
          tag: { ru: 'Отскок с темпом!', uk: 'Відскок із темпом!', en: 'Retreat with Tempo!' },
          explanation: {
            ru: 'Белые напали 7. Bc4 — уводи коня на b6 с контратакой на их слона! Заставляешь слона тратить ещё один ход.',
            uk: 'На 7. Bc4 відводь коня на b6 з темпом, атакуючи їхнього слона!',
            en: 'Jump the knight to b6 with tempo, immediately attacking White’s c4-bishop!',
          },
        },
        15: {
          tag: { ru: 'Разрушаем центр', uk: 'Руйнуємо центр', en: 'Dismantle the Center' },
          explanation: {
            ru: 'Забирай на e5! Белым придётся тратить время на отыгрыш, а их изолированная пешка d4 станет твоей главной мишенью.',
            uk: 'Бий на e5 — переводиш гру на атаку ізольованого пішака d4!',
            en: 'Capture on e5! White’s d4-pawn turns into an isolated target for the rest of the game.',
          },
        },
        17: {
          tag: { ru: 'Снимаем связку', uk: 'Знімаємо зв’язку', en: 'Break the Pin' },
          explanation: {
            ru: 'Спокойно закрывайся слоном на d7 — снимаешь связку на c6, разгружаешь позицию и готовишь спокойное развитие королевского фланга и рокировку.',
            uk: 'Спокійно закривайся слоном на d7 — знімаєш зв’язку й готуєш спокійний розвиток королівського флангу та рокіровку.',
            en: 'Calmly block with Bd7 to break the pin and prepare smooth kingside development and castling.',
          },
        },
      },
    },
    {
      id: 'alapin-b-5-qxd4',
      title: {
        ru: 'Алапин · взятие ферзём (5. Qxd4)',
        uk: 'Алапін · взяття ферзем (5. Qxd4)',
        en: 'Alapin · Queen Recapture (5.Qxd4)',
      },
      summary: {
        ru: 'Когда белые бьют 5. Qxd4 вместо 5. Nf3, укрепляем коня d5 ходом 5...e6, выигрываем темп на ферзя ходом 6...Nc6! и разрушаем центр через 7...d6.',
        uk: 'Коли білі б’ють 5. Qxd4, зміцнюємо коня d5 ходом 5...e6, виграємо темп на ферзя ходом 6...Nc6! і б’ємо центр 7...d6.',
        en: 'Against 5.Qxd4, anchor your d5-knight with 5...e6, kick White’s queen with tempo via 6...Nc6!, and challenge e5 with 7...d6.',
      },
      forkPly: 8,
      forkReplacedSan: 'Nf3',
      forkReason: {
        ru: 'На 5-м ходе белые вместо 5. Nf3 сразу отбивают ферзём 5. Qxd4, атакуя твоего коня d5. Здесь нельзя сразу 5...Nc6?? (ферзь заберёт коня d5!) — сначала укрепляем центр ходом 5...e6, а уже на 6-м ходе гоняем ферзя ходом 6...Nc6!.',
        uk: 'На 5-му ході білі відбивають ферзем 5. Qxd4, атакуючи коня d5. Спочатку захищаємо коня ходом 5...e6, а потім б’ємо по ферзю ходом 6...Nc6!.',
        en: 'On move 5 White takes 5.Qxd4 hitting your d5-knight. Don’t play 5...Nc6?? immediately (d5 hangs!) — reinforce d5 with 5...e6 first, then gain tempo with 6...Nc6!.',
      },
      completionSummary: {
        ru: 'Слон вышел на d6 с темпом, пешка e5 исчезла с доски, у тебя отличное развитие и безопасный король — чёрные полностью уравняли и перехватили игру!',
        uk: 'Слон вийшов на d6, пешка e5 зникла, фігури чорних активні — повне зрівняння!',
        en: 'Your bishop activates to d6, White’s e5 wedge is gone, and Black has effortless, active development.',
      },
      sans: [
        'e4', 'c5', 'c3', 'Nf6', 'e5', 'Nd5', 'd4', 'cxd4', 'Qxd4', 'e6',
        'Nf3', 'Nc6', 'Qe4', 'd6', 'Bb5', 'Bd7', 'exd6', 'Bxd6',
      ],
      moveNotes: {
        1: {
          tag: { ru: 'Старт Сицилианки', uk: 'Старт Сицилійської', en: 'Sicilian Start' },
          explanation: {
            ru: 'Начинаем Сицилианскую, беря центр под контроль.',
            uk: 'Починаємо Сицилійську.',
            en: 'Open with the Sicilian pawn.',
          },
        },
        3: {
          tag: { ru: 'Контратака 2...Nf6!', uk: 'Контратака 2...Nf6!', en: 'Counterattack 2...Nf6!' },
          explanation: {
            ru: 'Против 2. c3 всегда мгновенно атакуем пешку e4 конём — единый репертуар против всего Алапина!',
            uk: 'Проти 2. c3 завжди атакуємо e4 конем — єдина відповідь на весь Алапін!',
            en: 'Always meet 2.c3 with 2...Nf6! attacking e4 immediately.',
          },
        },
        5: {
          tag: { ru: 'Конь в центр', uk: 'Кінь у центр', en: 'Central Knight' },
          explanation: {
            ru: 'Занимаем центральное поле d5 конём.',
            uk: 'Ставимо коня в центр на d5.',
            en: 'Centralize the knight on d5.',
          },
        },
        7: {
          tag: { ru: 'Вскрываем центр', uk: 'Вскриваємо центр', en: 'Capture d4' },
          explanation: {
            ru: 'Забираем на d4, не давая белым удержать пешечную пару в центре.',
            uk: 'Забираємо на d4, розбиваючи центр білих.',
            en: 'Trade on d4 to dismantle White’s center.',
          },
        },
        9: {
          tag: { ru: 'Защита d5!', uk: 'Захист d5!', en: 'Anchor d5!' },
          opponentContext: {
            ru: 'Белые побили ферзём 5. Qxd4 — твой конь d5 под боем!',
            uk: 'Білі побили ферзем 5. Qxd4 — твій кінь d5 під боєм!',
            en: 'White recaptured 5.Qxd4, attacking your d5-knight!',
          },
          explanation: {
            ru: 'Сначала обязательно укрепи коня d5 ходом e6! (Нельзя сразу 5...Nc6?? — зевнёшь коня d5.) Заодно открываешь дорогу слону f8.',
            uk: 'Спочатку укріпи коня d5 ходом e6 — заодно відкриєш слона f8!',
            en: 'Anchor your d5-knight with e6 first (5...Nc6?? drops d5!) while opening your f8-bishop’s diagonal.',
          },
        },
        11: {
          tag: { ru: 'Развитие с темпом!', uk: 'Розвиток із темпом!', en: 'Develop with Tempo!' },
          explanation: {
            ru: 'Вот ТЕПЕРЬ выводим коня на c6 с нападением на белого ферзя — выигрываем бесплатный темп на развитие!',
            uk: 'Ось ТЕПЕР виводь коня на c6 із нападом на ферзя — безкоштовний темп!',
            en: 'NOW develop your knight to c6, hitting White’s queen and gaining a free developing tempo!',
          },
        },
        13: {
          tag: { ru: 'Подрыв e5!', uk: 'Підрив e5!', en: 'Challenge e5!' },
          explanation: {
            ru: 'Ферзь отступил на e4 — бьём по передовой пешке e5 ходом d6, вскрывая позицию для наших слонов.',
            uk: 'Ферзь відійшов — підривай передового пішака e5 ходом d6!',
            en: 'Challenge White’s e5-pawn with d6 to open lines for your bishops.',
          },
        },
        15: {
          tag: { ru: 'Снимаем связку', uk: 'Знімаємо зв’язку', en: 'Unpin Cleanly' },
          explanation: {
            ru: 'Спокойно закрываем связку слоном на d7 — защита коня c6 и гармоничное развитие.',
            uk: 'Закриваємо зв’язку слоном на d7 — повна гармонія.',
            en: 'Break the pin cleanly with Bd7.',
          },
        },
        17: {
          tag: { ru: 'Активный слон', uk: 'Активний слон', en: 'Active Bishop' },
          explanation: {
            ru: 'Отбиваем слоном на d6 — выходим на атакующую диагональ, и следующим ходом король уходит в безопасную рокировку!',
            uk: 'Відбиваємо слоном на d6 — виходимо на активну діагональ і готуємо рокіровку!',
            en: 'Recapture with your bishop onto d6 — activating a piece and readying kingside castling.',
          },
        },
      },
    },
    {
      id: 'alapin-b-4-bc4-c4',
      title: {
        ru: 'Алапин · ранний выпад 4. Bc4 и зажим 5...c4!',
        uk: 'Алапін · ранній випад 4. Bc4 і затиск 5...c4!',
        en: 'Alapin · Early 4.Bc4 & 5...c4! Clamp',
      },
      summary: {
        ru: 'Клубные игроки часто спешат 4. Bc4 вместо 4. d4. Отскакиваем 4...Nb6! с темпом, а затем ходом 5...c4! наглухо запираем белого слона и перехватываем инициативу!',
        uk: 'У бліці часто поспішають 4. Bc4 замість 4. d4. Відскакуємо 4...Nb6! із темпом і ходом 5...c4! замикаємо білого слона!',
        en: 'Online players love rushing 4.Bc4. Bounce back with 4...Nb6! and slam the door with 5...c4!, burying White’s bishop and seizing the initiative.',
      },
      forkPly: 6,
      forkReplacedSan: 'd4',
      forkReason: {
        ru: 'На 4-м ходе белые вместо 4. d4 сразу выскочили слоном 4. Bc4, нападая на d5. Не боимся: отходим 4...Nb6 с темпом, а после 5. Bb3 запираем слона наглухо ходом 5...c4!.',
        uk: 'На 4-му ході білі вискочили 4. Bc4 замість 4. d4. Відходимо 4...Nb6 із темпом і після 5. Bb3 замикаємо слона ходом 5...c4!.',
        en: 'On move 4 White rushed 4.Bc4 instead of 4.d4. Punish it immediately with 4...Nb6! and 5...c4!, shutting the bishop out of the game.',
      },
      completionSummary: {
        ru: 'Слон белых замурован на c2, пешка e5 уничтожена, ферзь и слон g4 давят на королевский фланг — чёрные уже стоят лучше с дебюта!',
        uk: 'Слон білих замурований на c2, пішака e5 немає, фігури чорних домінують!',
        en: 'White’s bishop is entombed on c2, e5 is gone, and your pieces dominate with a clear opening advantage.',
      },
      sans: [
        'e4', 'c5', 'c3', 'Nf6', 'e5', 'Nd5', 'Bc4', 'Nb6', 'Bb3', 'c4',
        'Bc2', 'Nc6', 'Nf3', 'd6', 'exd6', 'Qxd6', 'O-O', 'Bg4',
      ],
      moveNotes: {
        1: {
          tag: { ru: 'Старт Сицилианки', uk: 'Старт Сицилійської', en: 'Sicilian Start' },
          explanation: {
            ru: 'Начинаем Сицилианскую, беря d4 под контроль.',
            uk: 'Починаємо Сицилійську.',
            en: 'Open with the Sicilian pawn.',
          },
        },
        3: {
          tag: { ru: 'Контратака 2...Nf6!', uk: 'Контратака 2...Nf6!', en: 'Counterattack 2...Nf6!' },
          explanation: {
            ru: 'Сразу бьём по пешке e4 конём — не даём белым бесплатно поставить центр.',
            uk: 'Одразу атакуємо пішака e4 конем.',
            en: 'Strike at e4 right away against 2.c3.',
          },
        },
        5: {
          tag: { ru: 'Конь в центр', uk: 'Кінь у центр', en: 'Central Knight' },
          explanation: {
            ru: 'Занимаем центральную стоянку d5 конём.',
            uk: 'Ставимо коня на d5.',
            en: 'Centralize the knight on d5.',
          },
        },
        7: {
          tag: { ru: 'Отскок с темпом!', uk: 'Відскок із темпом!', en: 'Hit the Bishop!' },
          opponentContext: {
            ru: 'Белые выскочили 4. Bc4 вместо 4. d4, атакуя коня d5.',
            uk: 'Білі вискочили 4. Bc4 замість 4. d4, атакують коня d5.',
            en: 'White rushed 4.Bc4 instead of 4.d4, hitting your d5-knight.',
          },
          explanation: {
            ru: 'Уводим коня на b6 с мгновенным контрнападением на слона c4!',
            uk: 'Відводимо коня на b6 із контрнападом на слона c4!',
            en: 'Retreat to b6, immediately attacking White’s c4-bishop!',
          },
        },
        9: {
          tag: { ru: 'Зажим 5...c4!!', uk: 'Затиск 5...c4!!', en: 'The 5...c4! Clamp' },
          explanation: {
            ru: 'Идеальный захват пространства: толкай пешку на c4! Ты отрезаешь белым ход d4, гонишь слона в угол c2 и забираешь весь ферзевый фланг.',
            uk: 'Ідеальне захоплення простору: штовхай c4! Відрізаєш білим d4 і замикаєш їхнього слона на c2.',
            en: 'Clamp down with 5...c4! You kill White’s d4 break, banish the bishop to c2, and grab huge queenside space.',
          },
        },
        11: {
          tag: { ru: 'Давление на e5', uk: 'Тиск на e5', en: 'Hit e5' },
          explanation: {
            ru: 'Выводим коня c6 с нападением на передовую пешку e5 — белым приходится её защищать.',
            uk: 'Виводимо коня c6 із нападом на пешку e5.',
            en: 'Develop your knight to c6, putting immediate pressure on e5.',
          },
        },
        13: {
          tag: { ru: 'Подрыв центра', uk: 'Підрив центру', en: 'Undermine e5' },
          explanation: {
            ru: 'Подрываем e5 ходом d6 — разрушаем последнюю опору белых в центре и открываем своего слона c8.',
            uk: 'Підриваємо e5 ходом d6 — руйнуємо опору білих у центрі.',
            en: 'Undermine e5 with d6, dismantling White’s central wedge and freeing your c8-bishop.',
          },
        },
        15: {
          tag: { ru: 'Активный ферзь', uk: 'Активний ферзь', en: 'Active Queen' },
          explanation: {
            ru: 'Отбиваем ферзём на d6 — держим все центральные поля и готовим быстрый вывод слона на g4.',
            uk: 'Відбиваємо ферзем на d6 — контролюємо центр і готуємо Bg4.',
            en: 'Recapture with the queen, seizing central control and preparing Bg4.',
          },
        },
        17: {
          tag: { ru: 'Неприятная связка!', uk: 'Неприємна зв’язка!', en: 'Pin the Knight!' },
          explanation: {
            ru: 'Выводим слона на g4 со связкой коня f3! У чёрных больше пространства, активнее фигуры и свободная игра.',
            uk: 'Виводимо слона на g4 зі зв’язкою коня f3 — перевага вже в чорних!',
            en: 'Pin the f3-knight with Bg4! Black enjoys more space, freer pieces, and the better position.',
          },
        },
      },
    },
  ],

  // ===========================================================================
  // ANTI-SICILIAN 4: MOSCOW VARIATION (2. Nf3 d6 3. Bb5+) — BLACK
  // Cleanest Dragon-friendly answer: 3...Bd7! trading off White's active bishop
  // ===========================================================================
  'sicilian-defense::moscow-variation::black': [
    {
      id: 'moscow-b-main-bd7-d5',
      title: {
        ru: 'Московский вариант · размен 3...Bd7! и прорыв d5',
        uk: 'Московський варіант · розмін 3...Bd7! і прорив d5',
        en: 'Moscow Variation · 3...Bd7! & ...d5 Break',
      },
      summary: {
        ru: 'Когда белые уклоняются от Дракона шахом 3. Bb5+, не мучаемся под связкой — спокойно предлагаем размен 3...Bd7!, развиваем фигуры и уравниваем прорывом 9...d5!.',
        uk: 'На 3. Bb5+ спокійно міняємо білопольного слона ходом 3...Bd7!, розвиваємося й повністю зрівнюємо проривом 9...d5!.',
        en: 'When White dodges the Dragon with 3.Bb5+, trade off their active bishop cleanly with 3...Bd7!, develop smoothly, and equalize with 9...d5!.',
      },
      forkPly: 0,
      completionSummary: {
        ru: 'Отличная игра против Московского: после 9...d5! и 10...Ne4 чёрные полностью решили проблемы с пространством и получили активного коня в центре.',
        uk: 'Чудова гра проти Московського: після 9...d5! і 10...Ne4 у чорних активний кінь у центрі й повне зрівняння.',
        en: 'Clean neutralization of the Moscow: 9...d5! and 10...Ne4 give Black a rock-solid central outpost and effortless equality.',
      },
      sans: [
        'e4', 'c5', 'Nf3', 'd6', 'Bb5+', 'Bd7', 'Bxd7+', 'Qxd7', 'O-O', 'Nc6',
        'c3', 'Nf6', 'Re1', 'e6', 'd4', 'cxd4', 'cxd4', 'd5', 'e5', 'Ne4',
      ],
      moveNotes: {
        1: {
          tag: { ru: 'Старт Сицилианки', uk: 'Старт Сицилійської', en: 'Sicilian Start' },
          explanation: {
            ru: 'Начинаем Сицилианскую, беря поле d4 под контроль.',
            uk: 'Починаємо Сицилійську.',
            en: 'Open with the Sicilian pawn.',
          },
        },
        3: {
          tag: { ru: 'Наш ход Дракона', uk: 'Наш хід Дракона', en: 'Your Dragon Move' },
          explanation: {
            ru: 'Играем наш стандартный 2...d6 — держим e5 и готовим Вариант Дракона.',
            uk: 'Граємо стандартний 2...d6 — готуємо Варіант Дракона.',
            en: 'Play your standard 2...d6 aiming for the Dragon.',
          },
        },
        5: {
          tag: { ru: 'Чистый размен 3...Bd7!', uk: 'Чистий розмін 3...Bd7!', en: 'Clean Trade 3...Bd7!' },
          opponentContext: {
            ru: 'Белые ушли от 3. d4 и дали шах 3. Bb5+ — это Московский вариант.',
            uk: 'Білі відхилилися від 3. d4 шахом 3. Bb5+ — Московський варіант.',
            en: 'White skipped 3.d4 with the 3.Bb5+ Moscow check.',
          },
          explanation: {
            ru: 'Самый практичный и надёжный ответ: закрываемся слоном на d7! Снимаешь связку и вымениваешь активного слона белых.',
            uk: 'Найпрактичніша відповідь: закривайся слоном на d7 і міняй активного слона білих!',
            en: 'The cleanest answer: block with Bd7, neutralizing the pin and trading off White’s active bishop.',
          },
        },
        7: {
          tag: { ru: 'Отбиваем ферзём', uk: 'Відбиваємо ферзем', en: 'Recapture with Queen' },
          explanation: {
            ru: 'Забираем именно ферзём — оставляем коню поле c6 для борьбы за центр d4.',
            uk: 'Забирай ферзем — залишаєш коню поле c6 для контролю центру.',
            en: 'Recapture with the queen so c6 stays free for your knight.',
          },
        },
        9: {
          tag: { ru: 'Контроль d4', uk: 'Контроль d4', en: 'Control d4' },
          explanation: {
            ru: 'Выводим коня на c6 — давим на центр и мешаем белым спокойно построить d4.',
            uk: 'Виводимо коня на c6, контролюючи d4.',
            en: 'Develop your knight to c6 to contest the d4 square.',
          },
        },
        11: {
          tag: { ru: 'Атака на e4', uk: 'Атака на e4', en: 'Attack e4' },
          explanation: {
            ru: 'Развиваем второго коня на f6 — сразу нападаем на центральную пешку e4.',
            uk: 'Виводимо коня на f6 із нападом на e4.',
            en: 'Develop your kingside knight to f6, attacking White’s e4-pawn.',
          },
        },
        13: {
          tag: { ru: 'Готовим прорыв d5', uk: 'Готуємо прорив d5', en: 'Prepare ...d5' },
          explanation: {
            ru: 'Ставим e6 — открываем слона f8 и подготавливаем освобождающий удар d5 в центре!',
            uk: 'Ставимо e6 — відкриваємо слона f8 і готуємо удар d5!',
            en: 'Play e6 to free your f8-bishop and prepare the liberating ...d5 break.',
          },
        },
        15: {
          tag: { ru: 'Вскрываем центр', uk: 'Вскриваємо центр', en: 'Trade on d4' },
          explanation: {
            ru: 'Меняем пешку c на центральную пешку d белых.',
            uk: 'Міняємо пішака c на центрального пішака d.',
            en: 'Capture on d4 to eliminate White’s central tension.',
          },
        },
        17: {
          tag: { ru: 'Удар по центру 9...d5!', uk: 'Удар по центру 9...d5!', en: 'Central Break 9...d5!' },
          explanation: {
            ru: 'Точный удар: толкаем d5! Белым придётся либо закрыть центр ходом e5 (отдавая нам шикарное поле e4!), либо разменяться с полным равенством.',
            uk: 'Точний удар 9...d5! Білі або віддадуть нам форпост e4 після e5, або повністю зрівняють гру.',
            en: 'Strike in the center with ...d5! If White pushes e5, your knight leaps into a dream outpost on e4.',
          },
        },
        19: {
          tag: { ru: 'Форпост e4!', uk: 'Форпост e4!', en: 'Outpost e4!' },
          explanation: {
            ru: 'Прыгаем конём на идеальное поле e4! Конь стоит как влитой, дальше выводим Be7 и спокойно рокируем.',
            uk: 'Стрибаємо конем на ідеальне поле e4 — далі Be7 і спокійна рокіровка!',
            en: 'Leap into the dream e4-outpost! Next come Be7 and O-O with a rock-solid position.',
          },
        },
      },
    },
    {
      id: 'moscow-b-maroczy-dragon',
      title: {
        ru: 'Московский · зажим 5. c4 (возврат в Дракон)',
        uk: 'Московський · затиск 5. c4 (повернення в Дракон)',
        en: 'Moscow · 5.c4 Maroczy (Back to Dragon)',
      },
      summary: {
        ru: 'Если белые после размена слонов играют 5. c4 (структура Мароци), спокойно переходим обратно в любимую расстановку Дракона с g6 и Bg7!',
        uk: 'Якщо білі грають 5. c4 (затиск Мароці), спокійно повертаємося до улюбленої схеми Дракона з g6 і Bg7!',
        en: 'When White chooses 5.c4 (Maroczy Bind), smoothly transition right back into your favorite Dragon structure with ...g6 and ...Bg7!',
      },
      forkPly: 8,
      forkReplacedSan: 'O-O',
      forkReason: {
        ru: 'На 5-м ходе белые вместо 5. O-O играют 5. c4, беря под контроль поле d5. Размениваем пешку d4 и возвращаемся в родной Дракон с фианкетто g6 + Bg7 — без белопольного слона белым очень трудно атаковать нашего короля!',
        uk: 'На 5-му ході білі грають 5. c4 замість 5. O-O. Спокійно переходимо в рідний Дракон через g6 + Bg7!',
        en: 'On move 5 White chooses 5.c4 instead of 5.O-O. Trade on d4 and steer right back into a comfortable Dragon with g6 + Bg7.',
      },
      completionSummary: {
        ru: 'Слон Дракона снова правит большой диагональю, а без своего белопольного слона белые не могут создать никакой атаки на твоего короля!',
        uk: 'Слон Дракона знову на великій діагоналі, а без білопольного слона атака білих беззуба!',
        en: 'Your Dragon bishop rules the long diagonal again, and with light-squared bishops traded, your king is completely safe.',
      },
      sans: [
        'e4', 'c5', 'Nf3', 'd6', 'Bb5+', 'Bd7', 'Bxd7+', 'Qxd7', 'c4', 'Nc6',
        'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'g6', 'O-O', 'Bg7',
      ],
      moveNotes: {
        1: {
          tag: { ru: 'Старт Сицилианки', uk: 'Старт Сицилійської', en: 'Sicilian Start' },
          explanation: {
            ru: 'Начинаем Сицилианскую.',
            uk: 'Починаємо Сицилійську.',
            en: 'Open with the Sicilian pawn.',
          },
        },
        3: {
          tag: { ru: 'Наш ход Дракона', uk: 'Наш хід Дракона', en: 'Dragon Setup' },
          explanation: {
            ru: 'Играем наш стандартный 2...d6.',
            uk: 'Граємо стандартний 2...d6.',
            en: 'Play your standard 2...d6.',
          },
        },
        5: {
          tag: { ru: 'Размен 3...Bd7!', uk: 'Розмін 3...Bd7!', en: 'Trade 3...Bd7!' },
          explanation: {
            ru: 'Закрываем шах слоном на d7, снимая связку и предлагая выгодный размен.',
            uk: 'Закриваємо шах слоном на d7.',
            en: 'Block the check with Bd7.',
          },
        },
        7: {
          tag: { ru: 'Отбиваем ферзём', uk: 'Відбиваємо ферзем', en: 'Recapture with Queen' },
          explanation: {
            ru: 'Бьём ферзём — поле c6 свободно для нашего коня.',
            uk: 'Б’ємо ферзем — поле c6 вільне для коня.',
            en: 'Recapture with the queen to leave c6 open for your knight.',
          },
        },
        9: {
          tag: { ru: 'Контроль d4', uk: 'Контроль d4', en: 'Control d4' },
          opponentContext: {
            ru: 'Белые сыграли 5. c4 вместо 5. O-O — строят зажим Мароци.',
            uk: 'Білі зіграли 5. c4 замість 5. O-O — будують затиск Мароці.',
            en: 'White chose 5.c4 instead of 5.O-O, aiming for a Maroczy Bind.',
          },
          explanation: {
            ru: 'Спокойно выводим коня на c6 — берём под контроль d4 и готовим родной Дракон.',
            uk: 'Виводимо коня на c6, готуючи повернення в Дракон.',
            en: 'Develop your knight to c6, controlling d4 and preparing your Dragon shell.',
          },
        },
        11: {
          tag: { ru: 'Размен в центре', uk: 'Розмін у центрі', en: 'Trade on d4' },
          explanation: {
            ru: 'Забираем на d4 — открываем линию c и убираем напряжение.',
            uk: 'Забираємо на d4 — відкриваємо лінію c.',
            en: 'Capture on d4 to open the c-file.',
          },
        },
        13: {
          tag: { ru: 'Развитие коня', uk: 'Розвиток коня', en: 'Develop Knight' },
          explanation: {
            ru: 'Выводим королевского коня на f6, атакуя центр e4.',
            uk: 'Виводимо коня на f6 з тиском на e4.',
            en: 'Develop your kingside knight to f6, pressuring e4.',
          },
        },
        15: {
          tag: { ru: 'Возврат в Дракон!', uk: 'Повернення в Дракон!', en: 'Back to Dragon!' },
          explanation: {
            ru: 'Готовим любимое фианкетто Дракона! Пешка c4 белых делает нашу диагональ g7–a1 ещё сильнее.',
            uk: 'Готуємо улюблене фіанкетто Дракона — наш слон на g7 буде монстром!',
            en: 'Prepare your favorite Dragon fianchetto — your g7-bishop will slice straight into d4 and b2.',
          },
        },
        17: {
          tag: { ru: 'Слон Дракона на месте', uk: 'Слон Дракона на місці', en: 'Dragon Bishop Active' },
          explanation: {
            ru: 'Завершаем фианкетто! Дальше рокировка и спокойное давление по большой диагонали и линии c.',
            uk: 'Завершуємо фіанкетто — далі рокіровка і сильний тиск по діагоналі!',
            en: 'Complete the fianchetto! Castle next and enjoy smooth pressure along the long diagonal and c-file.',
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

  const mainSpec = specs[0];
  const compiled = specs.map((spec, idx) => {
    const line = compileCuratedLine(spec);
    if (idx > 0 && mainSpec) {
      const mergedNotes: Record<number, TrainingMoveNote> = { ...line.moveNotes };
      for (let i = 0; i < Math.min(spec.sans.length, mainSpec.sans.length); i++) {
        if (spec.sans[i] !== mainSpec.sans[i]) break;
        if (!mergedNotes[i] && mainSpec.moveNotes[i]) {
          mergedNotes[i] = mainSpec.moveNotes[i];
        }
      }
      return { ...line, moveNotes: mergedNotes };
    }
    return line;
  });
  COMPILED_CACHE.set(key, compiled);
  return compiled;
}

export function getAllCuratedRepertoireKeys(): string[] {
  return Object.keys(CURATED_SPECS);
}
