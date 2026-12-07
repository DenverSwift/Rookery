import type { BriefingMoveChallengeStep, TriText } from './openingBriefings';
import type { Side } from '../types/chess';

export interface ClassicTrapChapterSpec {
  id: string;
  familyId: string;
  side: Side;
  /** Short chapter title without numbering ("Слоновая ловушка") — prefixed dynamically with "Ловушка N из 5 · " */
  name: TriText;
  steps: BriefingMoveChallengeStep[];
}

/**
 * Curated classical opening traps (100% chess.js-verified, every player move played by hand,
 * max 1 opponent reply in afterSolveSans, zero spoilers, interactive proof demos).
 * Used as opening chapters in Stage 3 ("Traps & Tactics") alongside live thematic tactics from Lichess CC0.
 */
export const FAMILY_CLASSIC_TRAPS: Record<string, ClassicTrapChapterSpec[]> = {
  // =========================================================================
  // QUEEN'S GAMBIT — WHITE
  // =========================================================================
  'queens-gambit::white': [
    {
      id: 'qgd-white-elephant-trap',
      familyId: 'queens-gambit',
      side: 'white',
      name: {
        en: 'The Elephant Trap',
        uk: 'Слонова пастка',
        ru: 'Слоновая ловушка',
      },
      steps: [
        {
          kind: 'move_challenge',
          title: {
            en: 'Step 1: Refuse the poisoned central pawn',
            uk: 'Крок 1: Не бери отруєного пішака в центрі',
            ru: 'Шаг 1: Не бери отравленную пешку в центре',
          },
          prompt: {
            en: 'After 5...exd5 the d5-pawn looks undefended because of the pin on f6. Do NOT fall for 6. Nxd5?? — it loses a piece to a famous counter-trap! Support your center calmly instead.',
            uk: 'Після 5...exd5 пішак d5 здається беззахисним через зв’язку на f6. НЕ клюй на 6. Кxd5?? — це відома пастка з втратою фігури! Спокійно зміцни центр.',
            ru: 'После 5...exd5 пешка d5 кажется бесплатной из-за связки по линии d8. НЕ клюй на 6. Кxd5?? — попадёшь в знаменитую ловушку и потеряешь фигуру! Спокойно укрепи центр.',
          },
          voiceByCoach: {
            borg: {
              en: 'TRAP ALERT! Pawn on d5 is poison! Taking 6. Nxd5?? loses piece! Push small center pawn and keep solid!',
              uk: 'ПАСТКА! Пішак d5 отруєний! 6. Кxd5?? програє фігуру! Спокійно підтримай центр пішаком!',
              ru: 'ЛОВУШКА! Пешка d5 отравлена! На 6. Кxd5?? потеряешь фигуру! Спокойно укрепи центр пешкой!',
            },
            lera: {
              en: 'Wait — that d5-pawn is bait! If you snap 6. Nxd5??, Black springs the Elephant Trap and wins a piece. Open a path for your bishop instead!',
              uk: 'Стій — пішак d5 це приманка! На 6. Кxd5?? чорні виграють фігуру. Краще спокійно відкрий дорогу слону!',
              ru: 'Стой — пешка d5 это приманка! На 6. Кxd5?? чёрные захлопнут Слоновую ловушку. Спокойно открой дорогу своему слону!',
            },
            flencher: {
              en: 'Thousands blunder 6. Nxd5?? right here and resign on move 9. Show discipline — support d4 and open your kingside bishop.',
              uk: 'Тисячі гравців зівнули тут 6. Кxd5?? і здалися на 9-му ході. Тримай дисципліну — зміцни d4 й відкрий слона.',
              ru: 'Тысячи игроков здесь хватают 6. Кxd5?? и сдаются к 9-му ходу. Держи дисциплину — укрепи центр и открой слона.',
            },
          },
          moves: ['d4', 'd5', 'c4', 'e6', 'Nc3', 'Nf6', 'Bg5', 'Nbd7', 'cxd5', 'exd5'],
          animateFromPly: 8,
          acceptedSans: ['e3'],
          afterSolveSans: ['c6'],
          solvedRating: 'great',
          solvedArrows: [{ from: 'f1', to: 'd3', tone: 'green' }],
          proof: {
            label: {
              en: 'Show why taking on d5 loses a piece',
              uk: 'Показати, чому взяття на d5 програє фігуру',
              ru: 'Показать, почему взятие на d5 теряет фигуру',
            },
            baseMoves: ['d4', 'd5', 'c4', 'e6', 'Nc3', 'Nf6', 'Bg5', 'Nbd7', 'cxd5', 'exd5'],
            demoMoves: ['Nxd5', 'Nxd5', 'Bxd8', 'Bb4+', 'Qd2', 'Bxd2+', 'Kxd2', 'Kxd8'],
            arrows: [
              { from: 'b4', to: 'e1', tone: 'orange' },
              { from: 'd8', to: 'e8', tone: 'orange' },
            ],
            caption: {
              en: 'After 6. Nxd5 Nxd5! 7. Bxd8 Bb4+! White must block with 8. Qd2 Bxd2+ 9. Kxd2 Kxd8 — Black emerges a clean piece ahead!',
              uk: 'Після 6. Кxd5 Кxd5! 7. Сxd8 Сb4+! білі змушені 8. Фd2 Сxd2+ 9. Крxd2 Крxd8 — у чорних чиста зайва фігура!',
              ru: 'После 6. Кxd5 Кxd5! 7. Сxd8 Сb4+! белые вынуждены 8. Фd2 Сxd2+ 9. Крxd2 Крxd8 — чёрные остаются с чистой лишней фигурой!',
            },
          },
          explanation: {
            en: '6. e3! You dodged the Elephant Trap and opened your light-squared bishop. After 6...c6, develop your bishop to its strongest attacking diagonal!',
            uk: '6. e3! Ти обійшов Слонову пастку й відкрив білопольного слона. Після 6...c6 виведи слона на найкращу атакуючу діагональ!',
            ru: '6. e3! Ты спокойно обошёл Слоновую ловушку и открыл белопольного слона. После 6...c6 выводи его на главную диагональ!',
          },
        },
        {
          kind: 'move_challenge',
          title: {
            en: 'Step 2: Aim your bishop at the kingside',
            uk: 'Крок 2: Націль слона на королівський фланг',
            ru: 'Шаг 2: Нацель слона на королевский фланг',
          },
          prompt: {
            en: 'Place your light-squared bishop on its ideal Carlsbad diagonal targeting h7 and controlling e4.',
            uk: 'Постав білопольного слона на ідеальну діагональ із прицілом на h7 і контролем e4.',
            ru: 'Поставь белопольного слона на идеальную диагональ с прицелом на h7 и контролем поля e4.',
          },
          moves: ['d4', 'd5', 'c4', 'e6', 'Nc3', 'Nf6', 'Bg5', 'Nbd7', 'cxd5', 'exd5', 'e3', 'c6'],
          animateFromPly: 12,
          acceptedSans: ['Bd3'],
          afterSolveSans: ['Be7'],
          solvedRating: 'best',
          solvedArrows: [{ from: 'd3', to: 'h7', tone: 'green' }],
          explanation: {
            en: '7. Bd3! After 7...Be7, bring your queen into play to reinforce the battery toward h7 and control e4.',
            uk: '7. Сd3! Після 7...Сe7 підключай ферзя, підсилюючи батарею на h7 і контроль e4.',
            ru: '7. Сd3! После 7...Сe7 подключай ферзя, выстраивая батарею на h7 и беря под контроль поле e4.',
          },
        },
        {
          kind: 'move_challenge',
          title: {
            en: 'Step 3: Build the queen-bishop battery',
            uk: 'Крок 3: Створи батарею ферзя й слона',
            ru: 'Шаг 3: Построй батарею ферзя и слона',
          },
          prompt: {
            en: 'Connect your queen with your d3-bishop to eye h7 and prepare the classic queenside minority attack.',
            uk: 'Поєднай ферзя зі слоном d3, прицілюючись до h7 і готуючи атаку меншості.',
            ru: 'Соедини ферзя со слоном d3 — так ты нацелишься на h7 и подготовишь классический план Карлсбада.',
          },
          moves: ['d4', 'd5', 'c4', 'e6', 'Nc3', 'Nf6', 'Bg5', 'Nbd7', 'cxd5', 'exd5', 'e3', 'c6', 'Bd3', 'Be7'],
          animateFromPly: 14,
          acceptedSans: ['Qc2'],
          solvedRating: 'best',
          solvedArrows: [{ from: 'c2', to: 'h7', tone: 'green' }],
          explanation: {
            en: '8. Qc2! Clean, disciplined Queen’s Gambit setup with zero tricks allowed and a lasting structural edge.',
            uk: '8. Фc2! Чиста, дисциплінована гра в Ферзевому гамбіті без жодних шансів для пасток суперника.',
            ru: '8. Фc2! Чистая и дисциплинированная расстановка в Ферзевом гамбите — ловушка обезврежена, а инициатива у тебя.',
          },
          takeaway: {
            en: 'After 5...exd5 never grab 6. Nxd5?? — play 6. e3, 7. Bd3, 8. Qc2 for a safe, commanding position.',
            uk: 'Після 5...exd5 ніколи не бий 6. Кxd5?? — грай 6. e3, 7. Сd3, 8. Фc2.',
            ru: 'После 5...exd5 никогда не бери 6. Кxd5?? — играй 6. e3, 7. Сd3 и 8. Фc2.',
          },
        },
      ],
    },
    {
      id: 'qga-white-rook-trap',
      familyId: 'queens-gambit',
      side: 'white',
      name: {
        en: 'Punishing Greed in the Accepted',
        uk: 'Покарання за жадібність у Прийнятому',
        ru: 'Капкан в Принятом ферзевом гамбите',
      },
      steps: [
        {
          kind: 'move_challenge',
          title: {
            en: 'Step 1: Undermine the greedy pawn chain',
            uk: 'Крок 1: Підірви жадібний пішаковий ланцюг',
            ru: 'Шаг 1: Подорви жадную пешечную цепь',
          },
          prompt: {
            en: 'Black tried to cling to the gambit pawn with 3...b5?! — a classic mistake in the Queen’s Gambit Accepted. Strike their queenside immediately!',
            uk: 'Чорні спробували втримати гамбітного пішака ходом 3...b5?! — класична помилка. Негайно підривай їхній ферзевий фланг!',
            ru: 'Чёрные жадно вцепились в пешку c4 ходом 3...b5?! — классическая ошибка. Немедленно подрывай их ферзевый фланг!',
          },
          voiceByCoach: {
            borg: {
              en: 'Aha! Black greedy with 3...b5?! Smash that b5 pawn from the edge right now!',
              uk: 'Ага! Чорні пожадібніли з 3...b5?! Бий по пішаку b5 крайнім пішаком просто зараз!',
              ru: 'Ага! Чёрные пожадничали с 3...b5?! Бей по их флангу крайней пешкой прямо сейчас!',
            },
            lera: {
              en: 'Black is trying to keep the extra pawn with 3...b5?! — never let them! Challenge b5 with your rook pawn!',
              uk: 'Чорні хочуть втримати зайвого пішака ходом 3...b5?! — не дозволяй! Підривай b5 крайнім пішаком!',
              ru: 'Чёрные пытаются удержать лишнюю пешку ходом 3...b5?! — не позволяй! Подрывай b5 крайней пешкой!',
            },
            flencher: {
              en: 'Amateur greed: 3...b5?! begs to be punished. Undermine the pawn chain immediately.',
              uk: 'Типова жадібність: 3...b5?! просить покарання. Підривай їхній ланцюг одразу.',
              ru: 'Любительская жадность: 3...b5?! прямо просит наказания. Подрывай их цепь немедленно.',
            },
          },
          moves: ['d4', 'd5', 'c4', 'dxc4', 'e3', 'b5'],
          animateFromPly: 4,
          acceptedSans: ['a4'],
          afterSolveSans: ['c6'],
          solvedRating: 'great',
          solvedArrows: [{ from: 'a4', to: 'b5', tone: 'green' }],
          explanation: {
            en: '4. a4! Black stubbornly defends with 4...c6? — now crack open the diagonal toward their corner rook!',
            uk: '4. a4! Чорні вперто захищають 4...c6? — тепер розкривай діагональ на їхню кутову туру!',
            ru: '4. a4! Чёрные упрямо защищаются ходом 4...c6? — теперь вскрывай большую диагональ к их угловой ладье!',
          },
        },
        {
          kind: 'move_challenge',
          title: {
            en: 'Step 2: Crack open the long diagonal',
            uk: 'Крок 2: Відкрий велику діагональ',
            ru: 'Шаг 2: Вскрой большую диагональ',
          },
          prompt: {
            en: 'Capture on b5 to lure the c6-pawn away and expose the a8-rook along the h1-a8 diagonal!',
            uk: 'Бий на b5, щоб відволікти пішака c6 й оголити туру a8 по великій діагоналі!',
            ru: 'Бей на b5, чтобы отвлечь пешку c6 и полностью оголить ладью a8 по большой диагонали!',
          },
          moves: ['d4', 'd5', 'c4', 'dxc4', 'e3', 'b5', 'a4', 'c6'],
          animateFromPly: 8,
          acceptedSans: ['axb5'],
          afterSolveSans: ['cxb5'],
          solvedRating: 'best',
          explanation: {
            en: 'Black walked straight into it with 5...cxb5??! Now drop your queen onto the open long diagonal and trap their rook!',
            uk: 'Чорні потрапили в капкан ходом 5...cxb5??! Тепер став ферзя на відкриту велику діагональ і лови туру!',
            ru: 'Чёрные попались на 5...cxb5??! Теперь выводи ферзя на открытую большую диагональ и лови их ладью!',
          },
        },
        {
          kind: 'move_challenge',
          title: {
            en: 'Step 3: Trap the corner rook',
            uk: 'Крок 3: Впіймай кутову туру',
            ru: 'Шаг 3: Поймай угловую ладью',
          },
          prompt: {
            en: 'Attack the unprotected a8-rook directly with your queen — Black has no clean way to save both the rook and their knight!',
            uk: 'Атакуй незахищену туру a8 ферзем — у чорних немає нормального захисту!',
            ru: 'Атакуй незащищённую ладью a8 ферзём — у чёрных нет спасения без потери фигуры!',
          },
          moves: ['d4', 'd5', 'c4', 'dxc4', 'e3', 'b5', 'a4', 'c6', 'axb5', 'cxb5'],
          animateFromPly: 10,
          acceptedSans: ['Qf3'],
          afterSolveSans: ['Nc6'],
          solvedRating: 'great',
          solvedArrows: [{ from: 'f3', to: 'a8', tone: 'green' }],
          explanation: {
            en: '6. Qf3! Black had to sacrifice their knight with 6...Nc6 to save the rook. Scoop it up with check!',
            uk: '6. Фf3! Чорні змушені віддати коня 6...Кc6, щоб врятувати туру. Забирай його з шахом!',
            ru: '6. Фf3! Чёрные вынуждены перекрыться конём 6...Кc6, спасая ладью. Забирай коня с шахом!',
          },
        },
        {
          kind: 'move_challenge',
          title: {
            en: 'Step 4: Win the knight with check',
            uk: 'Крок 4: Забери коня з шахом',
            ru: 'Шаг 4: Забери коня с шахом',
          },
          prompt: {
            en: 'Capture the undefended knight with check and keep full control of the board!',
            uk: 'Забирай беззахисного коня з шахом!',
            ru: 'Забирай незащищённого коня с шахом!',
          },
          moves: ['d4', 'd5', 'c4', 'dxc4', 'e3', 'b5', 'a4', 'c6', 'axb5', 'cxb5', 'Qf3', 'Nc6'],
          animateFromPly: 12,
          acceptedSans: ['Qxc6+'],
          afterSolveSans: ['Bd7'],
          solvedRating: 'best',
          explanation: {
            en: '7. Qxc6+! After 7...Bd7, retreat your queen safely and enjoy your clean extra piece!',
            uk: '7. Фxc6+! Після 7...Сd7 спокійно відведи ферзя з чистою зайвою фігурою!',
            ru: '7. Фxc6+! После 7...Сd7 спокойно отводи ферзя — ты уже с чистой лишней фигурой!',
          },
        },
        {
          kind: 'move_challenge',
          title: {
            en: 'Step 5: Retreat safely with an extra piece',
            uk: 'Крок 5: Відведи ферзя із зайвою фігурою',
            ru: 'Шаг 5: Уведи ферзя с лишней фигурой',
          },
          prompt: {
            en: 'Step your queen back to safety on the long diagonal — keeping pressure on Black’s ruined queenside.',
            uk: 'Поверни ферзя в безпеку на велику діагональ — у тебе чиста зайва фігура і розбитий фланг суперника.',
            ru: 'Уведи ферзя в безопасность обратно на большую диагональ — лишняя фигура и полная победа!',
          },
          moves: ['d4', 'd5', 'c4', 'dxc4', 'e3', 'b5', 'a4', 'c6', 'axb5', 'cxb5', 'Qf3', 'Nc6', 'Qxc6+', 'Bd7'],
          animateFromPly: 14,
          acceptedSans: ['Qf3'],
          solvedRating: 'best',
          solvedArrows: [{ from: 'f3', to: 'a8', tone: 'green' }],
          explanation: {
            en: '8. Qf3! You punished 3...b5?! cleanly from start to finish and emerged a full piece ahead on move 8.',
            uk: '8. Фf3! Ти покарав 3...b5?! від початку до кінця й уже на 8-му ході маєш зайву фігуру.',
            ru: '8. Фf3! Ты идеально наказал жадное 3...b5?! и уже на 8-м ходу играешь с чистой лишней фигурой.',
          },
          takeaway: {
            en: 'Against 3...b5?! in the QGA, always strike 4. a4! c6? 5. axb5 cxb5?? 6. Qf3! winning the rook or a piece.',
            uk: 'Проти 3...b5?! у Прийнятому ферзевому гамбіті завжди грай 4. a4! c6? 5. axb5 cxb5?? 6. Фf3!.',
            ru: 'Против жадного 3...b5?! всегда играй 4. a4! c6? 5. axb5 cxb5?? 6. Фf3! с выигрышем фигуры или ладьи.',
          },
        },
      ],
    },
  ],

  // =========================================================================
  // QUEEN'S GAMBIT — BLACK
  // =========================================================================
  'queens-gambit::black': [
    {
      id: 'qgd-black-elephant-trap',
      familyId: 'queens-gambit',
      side: 'black',
      name: {
        en: 'Springing the Elephant Trap',
        uk: 'Слонова пастка за чорних',
        ru: 'Слоновая ловушка за чёрных',
      },
      steps: [
        {
          kind: 'move_challenge',
          title: {
            en: 'Step 1: Sacrifice your queen to spring the trap',
            uk: 'Крок 1: Підстав ферзя, щоб захлопнути пастку',
            ru: 'Шаг 1: Оставь ферзя под боем и захлопни капкан',
          },
          prompt: {
            en: 'White fell for 6. Nxd5?? thinking your f6-knight is pinned to your queen! Break the pin boldly — recapture the knight!',
            uk: 'Білі клюнули на 6. Кxd5??, думаючи, що кінь f6 зв’язаний! Сміливо ламай зв’язку й забирай коня!',
            ru: 'Белые попались и сыграли 6. Кxd5??, думая, что твой конь f6 связан! Смело нарушай связку и забирай коня!',
          },
          voiceByCoach: {
            borg: {
              en: 'YES! White took 6. Nxd5??! Forget queen pin — CHOMP that knight on d5 right now!',
              uk: 'ТАК! Білі клюнули на 6. Кxd5??! Забудь про зв’язку — забирай коня d5 просто зараз!',
              ru: 'ДА! Белые клюнули на 6. Кxd5??! Забудь про связку — руби коня на d5 прямо сейчас!',
            },
            lera: {
              en: 'Oh, White just walked right into the Elephant Trap with 6. Nxd5??! Recapture on d5 — your queen is totally safe tactically!',
              uk: 'Ого, білі самі зайшли в Слонову пастку ходом 6. Кxd5??! Бий на d5 — тактика на твоєму боці!',
              ru: 'Ого, белые сами шагнули в Слоновую ловушку ходом 6. Кxd5??! Бей на d5 — тактика полностью за тебя!',
            },
            flencher: {
              en: '6. Nxd5?? — textbook greed. Take the knight and punish the pin with an intermediate check.',
              uk: '6. Кxd5?? — хрестоматійна жадібність. Бий коня й каратимеш проміжним шахом.',
              ru: '6. Кxd5?? — классическая жадность. Бей коня — дальше сработает промежуточный шах.',
            },
          },
          moves: ['d4', 'd5', 'c4', 'e6', 'Nc3', 'Nf6', 'Bg5', 'Nbd7', 'cxd5', 'exd5', 'Nxd5'],
          animateFromPly: 8,
          acceptedSans: ['Nxd5'],
          afterSolveSans: ['Bxd8'],
          solvedRating: 'great',
          explanation: {
            en: '6...Nxd5! White happily took your queen 7. Bxd8 — now unleash the devastating check that wins it right back plus a piece!',
            uk: '6...Кxd5! Білі радісно забрали ферзя 7. Сxd8 — тепер давай нищівний шах, який поверне ферзя із зайвою фігурою!',
            ru: '6...Кxd5! Белые радостно забрали ферзя 7. Сxd8 — теперь наноси сокрушительный шах и выигрывай фигуру!',
          },
        },
        {
          kind: 'move_challenge',
          title: {
            en: 'Step 2: Deliver the decisive bishop check',
            uk: 'Крок 2: Дай вирішальний шах слоном',
            ru: 'Шаг 2: Дай решающий шах слоном',
          },
          prompt: {
            en: 'Check White’s exposed king with your dark-squared bishop — White’s ONLY legal defense is giving up the queen!',
            uk: 'Дай шах білому королю чорнопольним слоном — єдиний захист білих змусить їх віддати ферзя!',
            ru: 'Дай шах белому королю чернопольным слоном — единственная защита белых заставит их подставить ферзя!',
          },
          moves: ['d4', 'd5', 'c4', 'e6', 'Nc3', 'Nf6', 'Bg5', 'Nbd7', 'cxd5', 'exd5', 'Nxd5', 'Nxd5', 'Bxd8'],
          animateFromPly: 13,
          acceptedSans: ['Bb4+'],
          afterSolveSans: ['Qd2'],
          solvedRating: 'great',
          solvedArrows: [{ from: 'b4', to: 'e1', tone: 'green' }],
          explanation: {
            en: '7...Bb4+! White was forced to block with 8. Qd2 — trade it off!',
            uk: '7...Сb4+! Білі змушені закритися 8. Фd2 — забирай ферзя!',
            ru: '7...Сb4+! Белые вынуждены закрыться ферзём 8. Фd2 — забирай его!',
          },
        },
        {
          kind: 'move_challenge',
          title: {
            en: 'Step 3: Capture the White queen',
            uk: 'Крок 3: Забери білого ферзя',
            ru: 'Шаг 3: Забери белого ферзя',
          },
          prompt: {
            en: 'Win White’s queen with check before collecting their trapped bishop on d8!',
            uk: 'Забирай білого ферзя з шахом перед тим, як зняти слона на d8!',
            ru: 'Забирай белого ферзя с шахом, а затем спокойно снимешь их слона на d8!',
          },
          moves: ['d4', 'd5', 'c4', 'e6', 'Nc3', 'Nf6', 'Bg5', 'Nbd7', 'cxd5', 'exd5', 'Nxd5', 'Nxd5', 'Bxd8', 'Bb4+', 'Qd2'],
          animateFromPly: 15,
          acceptedSans: ['Bxd2+'],
          afterSolveSans: ['Kxd2'],
          solvedRating: 'best',
          explanation: {
            en: '8...Bxd2+! White recaptured 9. Kxd2 — now finish the trap by capturing on d8!',
            uk: '8...Сxd2+! Білі побили 9. Крxd2 — тепер забирай слона на d8!',
            ru: '8...Сxd2+! Белые отбили 9. Крxd2 — теперь завершай комбинацию взятием на d8!',
          },
        },
        {
          kind: 'move_challenge',
          title: {
            en: 'Step 4: Collect the trapped bishop',
            uk: 'Крок 4: Забери застряглого слона',
            ru: 'Шаг 4: Забери застрявшего слона',
          },
          prompt: {
            en: 'Recapture the bishop on d8 with your king and come out a full knight ahead!',
            uk: 'Забирай слона на d8 королем — і ти з чистим зайвим конем!',
            ru: 'Забирай слона на d8 королём — и остаёшься с чистым лишним конём!',
          },
          moves: ['d4', 'd5', 'c4', 'e6', 'Nc3', 'Nf6', 'Bg5', 'Nbd7', 'cxd5', 'exd5', 'Nxd5', 'Nxd5', 'Bxd8', 'Bb4+', 'Qd2', 'Bxd2+', 'Kxd2'],
          animateFromPly: 17,
          acceptedSans: ['Kxd8'],
          solvedRating: 'best',
          explanation: {
            en: '9...Kxd8! The Elephant Trap complete — you won a full piece in 9 moves!',
            uk: '9...Крxd8! Слонова пастка проведена ідеально — чиста зайва фігура на 9-му ході!',
            ru: '9...Крxd8! Слоновая ловушка проведена идеально — чистая лишняя фигура уже к 9-му ходу!',
          },
          takeaway: {
            en: 'When White grabs 6. Nxd5??, punish with 6...Nxd5! 7. Bxd8 Bb4+! 8. Qd2 Bxd2+ 9. Kxd2 Kxd8.',
            uk: 'Якщо білі клюнули на 6. Кxd5?? — карай 6...Кxd5! 7. Сxd8 Сb4+! 8. Фd2 Сxd2+ 9. Крxd2 Крxd8.',
            ru: 'Если белые клюнули на 6. Кxd5?? — наказывай 6...Кxd5! 7. Сxd8 Сb4+! 8. Фd2 Сxd2+ 9. Крxd2 Крxd8.',
          },
        },
      ],
    },
    {
      id: 'qgd-black-lasker-trap',
      familyId: 'queens-gambit',
      side: 'black',
      name: {
        en: 'The Lasker Underpromotion Trap',
        uk: 'Пастка Ласкера з конем',
        ru: 'Ловушка Ласкера в Контргамбите Альбина',
      },
      steps: [
        {
          kind: 'move_challenge',
          title: {
            en: 'Step 1: Strike f2 with check',
            uk: 'Крок 1: Удар по f2 з шахом',
            ru: 'Шаг 1: Бей на f2 с шахом',
          },
          prompt: {
            en: 'In the Albin Countergambit, White greedily grabbed your bishop with 6. Bxb4??! Capture on f2 with check — White cannot even take back because of their hanging queen!',
            uk: 'У Контргамбіті Альбіна білі жадібно забрали слона 6. Сxb4??! Бий на f2 з шахом — білі не зможуть побити через висячого ферзя!',
            ru: 'В Контргамбите Альбина белые пожадничали и сыграли 6. Сxb4??! Бей на f2 с шахом — король не сможет взять пешку из-за висячего ферзя!',
          },
          moves: ['d4', 'd5', 'c4', 'e5', 'dxe5', 'd4', 'e3', 'Bb4+', 'Bd2', 'dxe3', 'Bxb4'],
          animateFromPly: 7,
          acceptedSans: ['exf2+'],
          afterSolveSans: ['Ke2'],
          solvedRating: 'great',
          proof: {
            label: {
              en: 'Show what happens if White takes the pawn',
              uk: 'Показати, що буде, якщо білі поб’ють пішака',
              ru: 'Показать, что будет, если белые побьют пешку',
            },
            baseMoves: ['d4', 'd5', 'c4', 'e5', 'dxe5', 'd4', 'e3', 'Bb4+', 'Bd2', 'dxe3', 'Bxb4', 'exf2+'],
            demoMoves: ['Kxf2', 'Qxd1'],
            arrows: [{ from: 'd8', to: 'd1', tone: 'green' }],
            caption: {
              en: 'If 7. Kxf2?, your queen simply captures White’s undefended queen with 7...Qxd1!',
              uk: 'На 7. Крxf2? чорний ферзь просто забирає білого ферзя ходом 7...Фxd1!',
              ru: 'На 7. Крxf2? чёрный ферзь просто бесплатно забирает белого ферзя ходом 7...Фxd1!',
            },
          },
          explanation: {
            en: '6...exf2+! White stepped aside with 7. Ke2. Now comes the most famous underpromotion in chess history!',
            uk: '6...exf2+! Білі відступили 7. Крe2. А тепер — найвідоміше перетворення на коня в історії шахів!',
            ru: '6...exf2+! Белые отступили 7. Крe2. А теперь — самое знаменитое превращение в коня в истории шахмат!',
          },
        },
        {
          kind: 'move_challenge',
          title: {
            en: 'Step 2: Underpromote to a knight with check',
            uk: 'Крок 2: Перетвори пішака на коня з шахом',
            ru: 'Шаг 2: Преврати пешку в коня с шахом',
          },
          prompt: {
            en: 'Capture on g1 and promote to a KNIGHT (not a queen!) to deliver a lethal check that drags White’s rook away!',
            uk: 'Бий на g1 і перетворюй пішака на КОНЯ (не ферзя!) — шах змусить білих відволікти туру!',
            ru: 'Бей на g1 и выбирай КОНЯ (не ферзя!) — шах заставит белых отвлечь ладью, после чего король попадёт под разгром!',
          },
          moves: ['d4', 'd5', 'c4', 'e5', 'dxe5', 'd4', 'e3', 'Bb4+', 'Bd2', 'dxe3', 'Bxb4', 'exf2+', 'Ke2'],
          animateFromPly: 13,
          acceptedSans: ['fxg1=N+'],
          afterSolveSans: ['Rxg1'],
          solvedRating: 'great',
          solvedArrows: [{ from: 'g1', to: 'e2', tone: 'green' }],
          explanation: {
            en: '7...fxg1=N+! White had to capture 8. Rxg1 — now pin and win White’s queen with a bishop check!',
            uk: '7...fxg1=К+! Білі змушені побити 8. Лxg1 — тепер давай смертельний шах слоном зі зв’язкою ферзя!',
            ru: '7...fxg1=К+! Белые вынуждены побить 8. Лxg1 — теперь наноси решающий удар слоном с шахом!',
          },
        },
        {
          kind: 'move_challenge',
          title: {
            en: 'Step 3: Skewer king and queen',
            uk: 'Крок 3: Сквозний удар по королю й ферзю',
            ru: 'Шаг 3: Сквозной удар по королю и ферзю',
          },
          prompt: {
            en: 'Develop your light-squared bishop with check — attacking the king and skewering the White queen behind it!',
            uk: 'Виведи білопольного слона з шахом — він одночасно б’є короля і зв’язує білого ферзя!',
            ru: 'Выводи белопольного слона с шахом — он бьёт короля и сквозь него атакует белого ферзя!',
          },
          moves: ['d4', 'd5', 'c4', 'e5', 'dxe5', 'd4', 'e3', 'Bb4+', 'Bd2', 'dxe3', 'Bxb4', 'exf2+', 'Ke2', 'fxg1=N+', 'Rxg1'],
          animateFromPly: 15,
          acceptedSans: ['Bg4+'],
          solvedRating: 'great',
          solvedArrows: [{ from: 'g4', to: 'd1', tone: 'green' }],
          proof: {
            label: {
              en: 'Show White losing the queen on the next move',
              uk: 'Показати, як білі втрачають ферзя наступним ходом',
              ru: 'Показать, как белые теряют ферзя следующим ходом',
            },
            baseMoves: ['d4', 'd5', 'c4', 'e5', 'dxe5', 'd4', 'e3', 'Bb4+', 'Bd2', 'dxe3', 'Bxb4', 'exf2+', 'Ke2', 'fxg1=N+', 'Rxg1', 'Bg4+'],
            demoMoves: ['Ke1', 'Qxd1+'],
            arrows: [{ from: 'd8', to: 'd1', tone: 'green' }],
            caption: {
              en: 'White’s king must flee with 9. Ke1, and your queen immediately scoops up White’s queen with 9...Qxd1+!',
              uk: 'Білий король змушений відступити 9. Крe1, і чорний ферзь одразу забирає білого ферзя ходом 9...Фxd1+!',
              ru: 'Белый король вынужден отступить 9. Крe1, и чёрный ферзь мгновенно забирает белого ферзя ходом 9...Фxd1+!',
            },
          },
          explanation: {
            en: '8...Bg4+! White must step away with 9. Ke1 and loses their queen to 9...Qxd1+ — the immortal Lasker Trap mastered!',
            uk: '8...Сg4+! Білі змушені відійти 9. Крe1 і втрачають ферзя після 9...Фxd1+ — легендарна Пастка Ласкера пройдена!',
            ru: '8...Сg4+! Белые вынуждены уйти 9. Крe1 и теряют ферзя после 9...Фxd1+ — легендарная Ловушка Ласкера пройдена!',
          },
          takeaway: {
            en: 'In the Albin Countergambit after 6. Bxb4??: 6...exf2+! 7. Ke2 fxg1=N+! 8. Rxg1 Bg4+ wins the queen.',
            uk: 'У Контргамбіті Альбіна після 6. Сxb4??: 6...exf2+! 7. Крe2 fxg1=К+! 8. Лxg1 Сg4+ виграє ферзя.',
            ru: 'В Контргамбите Альбина после 6. Сxb4??: 6...exf2+! 7. Крe2 fxg1=К+! 8. Лxg1 Сg4+ выигрывает ферзя.',
          },
        },
      ],
    },
  ],

  // =========================================================================
  // ITALIAN GAME — WHITE
  // =========================================================================
  'italian-game::white': [
    {
      id: 'italian-white-fried-liver',
      familyId: 'italian-game',
      side: 'white',
      name: {
        en: 'The Fried Liver Attack',
        uk: 'Атака смаженої печінки',
        ru: 'Атака жареной печёнки',
      },
      steps: [
        {
          kind: 'move_challenge',
          title: {
            en: 'Step 1: Sacrifice the knight on the weak square',
            uk: 'Крок 1: Пожертвуй коня на слабкому полі',
            ru: 'Шаг 1: Пожертвуй коня на слабом пункте',
          },
          prompt: {
            en: 'Black blundered by recapturing 5...Nxd5?! Unleash the legendary Fried Liver sacrifice against their king’s weakest point!',
            uk: 'Чорні помилилися ходом 5...Кxd5? — тепер запускай легендарну жертву коня на найслабше поле короля!',
            ru: 'Чёрные ошиблись ходом 5...Кxd5? — запускай легендарную жертву коня в самое слабое место их короля!',
          },
          moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Nf6', 'Ng5', 'd5', 'exd5', 'Nxd5'],
          animateFromPly: 6,
          acceptedSans: ['Nxf7'],
          afterSolveSans: ['Kxf7'],
          solvedRating: 'great',
          solvedArrows: [{ from: 'f7', to: 'd8', tone: 'green' }],
          explanation: {
            en: '6. Nxf7! Black must take 6...Kxf7 — now drag their king into the middle of the board with a double attack!',
            uk: '6. Кxf7! Чорні змушені 6...Крxf7 — тепер витягуй короля в центр подвійним ударом ферзя!',
            ru: '6. Кxf7! Чёрные вынуждены 6...Крxf7 — теперь вытаскивай короля в центр двойным ударом ферзя!',
          },
        },
        {
          kind: 'move_challenge',
          title: {
            en: 'Step 2: Fork the king and pinned knight',
            uk: 'Крок 2: Подвійний удар по королю і коню',
            ru: 'Шаг 2: Двойной удар по королю и коню',
          },
          prompt: {
            en: 'Bring your queen out with check, simultaneously attacking the exposed king and piling pressure on the pinned d5-knight!',
            uk: 'Виводь ферзя з шахом, одночасно атакуючи короля і зв’язаного коня d5!',
            ru: 'Выводи ферзя с шахом — одновременно атакуешь короля и наваливаешься на связанного коня d5!',
          },
          moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Nf6', 'Ng5', 'd5', 'exd5', 'Nxd5', 'Nxf7', 'Kxf7'],
          animateFromPly: 12,
          acceptedSans: ['Qf3+'],
          afterSolveSans: ['Ke6'],
          solvedRating: 'great',
          solvedArrows: [{ from: 'f3', to: 'd5', tone: 'green' }],
          explanation: {
            en: '7. Qf3+! Black had to march their king to 7...Ke6 to guard d5 — now bring another piece into the attack on the pinned knight!',
            uk: '7. Фf3+! Чорні змушені вийти королем 7...Крe6 — тепер підключай нову фігуру до атаки на зв’язаного коня!',
            ru: '7. Фf3+! Чёрные вынуждены выйти королём 7...Крe6 — теперь подключай новую фигуру к давлению на связанного коня!',
          },
        },
        {
          kind: 'move_challenge',
          title: {
            en: 'Step 3: Pile onto the pinned knight',
            uk: 'Крок 3: Посиль натиск на зв’язаного коня',
            ru: 'Шаг 3: Усиль давление на связанного коня',
          },
          prompt: {
            en: 'Develop your queenside knight to add a third attacker to d5 — Black’s king is stranded in the center!',
            uk: 'Виведи ферзевого коня, додаючи третій удар по d5 — чорний король у смертельній небезпеці!',
            ru: 'Выведи ферзевого коня, добавляя третьего атакующего на d5 — чёрный король в смертельной опасности!',
          },
          moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Nf6', 'Ng5', 'd5', 'exd5', 'Nxd5', 'Nxf7', 'Kxf7', 'Qf3+', 'Ke6'],
          animateFromPly: 14,
          acceptedSans: ['Nc3'],
          solvedRating: 'best',
          solvedArrows: [{ from: 'c3', to: 'd5', tone: 'green' }],
          explanation: {
            en: '8. Nc3! With three attackers on the pinned knight and Black’s king stuck on e6, White has a crushing Fried Liver attack.',
            uk: '8. Кc3! Три фігури б’ють по зв’язаному коню, а чорний король застряг на e6 — нищівна атака!',
            ru: '8. Кc3! Три фигуры давят на связанного коня, а король застрял на e6 — сокрушительная Атака жареной печёнки!',
          },
          takeaway: {
            en: 'Punish 5...Nxd5? with 6. Nxf7! Kxf7 7. Qf3+! Ke6 8. Nc3! piling onto the pinned knight.',
            uk: 'Карай 5...Кxd5? комбінацією 6. Кxf7! Крxf7 7. Фf3+! Крe6 8. Кc3!.',
            ru: 'Наказывай 5...Кxd5? комбинацией 6. Кxf7! Крxf7 7. Фf3+! Крe6 8. Кc3!.',
          },
        },
      ],
    },
    {
      id: 'italian-white-refute-blackburne',
      familyId: 'italian-game',
      side: 'white',
      name: {
        en: 'Refuting the Blackburne Bait',
        uk: 'Спростування пастки Блекберна',
        ru: 'Опровержение ловушки Блэкбёрна',
      },
      steps: [
        {
          kind: 'move_challenge',
          title: {
            en: 'Step 1: Dodge the poisoned pawn bait',
            uk: 'Крок 1: Не клюй на отруєного пішака',
            ru: 'Шаг 1: Не клюй на отравленную пешку',
          },
          prompt: {
            en: 'Black just tried the sneaky 3...Nd4?! baiting 4. Nxe5?? Qg5!. Do NOT grab e5 — trade off their cheeky knight cleanly!',
            uk: 'Чорні поставили хитру пастку 3...Кd4?! проти жадібного 4. Кxe5??. НЕ бери на e5 — просто розміняй нахабного коня!',
            ru: 'Чёрные поставили хитрую приманку 3...Кd4?! в расчёте на 4. Кxe5??. НЕ бери на e5 — просто разменяй их наглого коня!',
          },
          moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Nd4'],
          animateFromPly: 4,
          acceptedSans: ['Nxd4'],
          afterSolveSans: ['exd4'],
          solvedRating: 'great',
          proof: {
            label: {
              en: 'Show the mate if White takes on e5',
              uk: 'Показати мат, якщо побити на e5',
              ru: 'Показать мат, если забрать пешку на e5',
            },
            baseMoves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Nd4'],
            demoMoves: ['Nxe5', 'Qg5', 'Nxf7', 'Qxg2', 'Rf1', 'Qxe4+', 'Be2', 'Nf3#'],
            arrows: [{ from: 'f3', to: 'e1', tone: 'orange' }],
            caption: {
              en: 'Taking 4. Nxe5?? walks straight into 4...Qg5! 5. Nxf7 Qxg2 6. Rf1 Qxe4+ 7. Be2 Nf3# — instant smothered checkmate!',
              uk: 'Взяття 4. Кxe5?? веде прямо під 4...Фg5! 5. Кxf7 Фxg2 6. Лf1 Фxe4+ 7. Сe2 Кf3# — спертий мат!',
              ru: 'Взятие 4. Кxe5?? ведёт прямо в капкан: 4...Фg5! 5. Кxf7 Фxg2 6. Лf1 Фxe4+ 7. Сe2 Кf3# — спёртый мат!',
            },
          },
          explanation: {
            en: '4. Nxd4! After 4...exd4, Black ruined their own structure and wasted two tempos. Castle safely right away!',
            uk: '4. Кxd4! Після 4...exd4 чорні зіпсували собі пішаки й втратили темпи. Спокійно рокіруй!',
            ru: '4. Кxd4! После 4...exd4 чёрные испортили пешки и потеряли два темпа. Спокойно прячь короля в рокировку!',
          },
        },
        {
          kind: 'move_challenge',
          title: {
            en: 'Step 2: Castle with a huge lead in development',
            uk: 'Крок 2: Рокіруй із величезною перевагою в розвитку',
            ru: 'Шаг 2: Рокируй с большим перевесом в развитии',
          },
          prompt: {
            en: 'Tuck your king away safely before dismantling Black’s overextended d4-pawn.',
            uk: 'Сховай короля в коротку рокіровку, перш ніж розбити їхній центр.',
            ru: 'Сделай короткую рокировку — затем сразу подорвёшь их выдвинутую пешку d4.',
          },
          moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Nd4', 'Nxd4', 'exd4'],
          animateFromPly: 8,
          acceptedSans: ['O-O'],
          afterSolveSans: ['d6'],
          solvedRating: 'best',
          explanation: {
            en: '5. O-O! Now after 5...d6, undermine their weak d4-pawn immediately!',
            uk: '5. 0-0! Тепер після 5...d6 одразу підривай слабкого пішака d4!',
            ru: '5. 0-0! Теперь после 5...d6 сразу подрывай их слабую пешку d4!',
          },
        },
        {
          kind: 'move_challenge',
          title: {
            en: 'Step 3: Undermine the overextended pawn',
            uk: 'Крок 3: Підірви висунутого пішака',
            ru: 'Шаг 3: Подорви выдвинутую пешку',
          },
          prompt: {
            en: 'Challenge the d4-pawn with your c-pawn to seize the whole center!',
            uk: 'Атакуй пішака d4 пішаком c, щоб захопити весь центр!',
            ru: 'Атакуй пешку d4 пешкой c, чтобы полностью захватить центр!',
          },
          moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Nd4', 'Nxd4', 'exd4', 'O-O', 'd6'],
          animateFromPly: 10,
          acceptedSans: ['c3'],
          solvedRating: 'best',
          solvedArrows: [{ from: 'c3', to: 'd4', tone: 'green' }],
          explanation: {
            en: '6. c3! Black’s cheap trick completely backfired — White owns the center and leads comfortably in development.',
            uk: '6. c3! Дешева пастка чорних повністю провалилася — у білих центр і величезна перевага в розвитку.',
            ru: '6. c3! Дешёвая ловушка чёрных полностью провалилась — у тебя мощный центр и перевес в развитии.',
          },
          takeaway: {
            en: 'Against 3...Nd4?! never grab 4. Nxe5?? — play 4. Nxd4! exd4 5. O-O d6 6. c3!.',
            uk: 'Проти 3...Кd4?! не бери 4. Кxe5?? — грай 4. Кxd4! exd4 5. 0-0 d6 6. c3!.',
            ru: 'Против 3...Кd4?! не бери 4. Кxe5?? — играй 4. Кxd4! exd4 5. 0-0 d6 6. c3!.',
          },
        },
      ],
    },
  ],

  // =========================================================================
  // ITALIAN GAME — BLACK
  // =========================================================================
  'italian-game::black': [
    {
      id: 'italian-black-blackburne-trap',
      familyId: 'italian-game',
      side: 'black',
      name: {
        en: 'The Blackburne-Shilling Mate',
        uk: 'Мат Блекберна-Шиллінга',
        ru: 'Ловушка Блэкбёрна-Шиллинга',
      },
      steps: [
        {
          kind: 'move_challenge',
          title: {
            en: 'Step 1: Launch the queen double attack',
            uk: 'Крок 1: Завдай подвійного удару ферзем',
            ru: 'Шаг 1: Нанеси двойной удар ферзём',
          },
          prompt: {
            en: 'White greedily snapped 4. Nxe5??! Swing your queen out to attack both their knight and their unprotected g2-pawn!',
            uk: 'Білі жадібно клюнули на 4. Кxe5??! Виводь ферзя з подвійним ударом на коня e5 і пішака g2!',
            ru: 'Белые жадно клюнули на 4. Кxe5??! Выводи ферзя с двойным ударом на их коня e5 и пешку g2!',
          },
          moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Nd4', 'Nxe5'],
          animateFromPly: 4,
          acceptedSans: ['Qg5'],
          afterSolveSans: ['Nxf7'],
          solvedRating: 'great',
          solvedArrows: [{ from: 'g5', to: 'g2', tone: 'green' }],
          explanation: {
            en: '4...Qg5! White got even greedier with 5. Nxf7 thinking they fork your queen and rook — crash straight into g2!',
            uk: '4...Фg5! Білі ще жадібніше зіграли 5. Кxf7 — вривайся на g2!',
            ru: '4...Фg5! Белые сыграли ещё жаднее — 5. Кxf7, рассчитывая на вилку! Врывайся на g2!',
          },
        },
        {
          kind: 'move_challenge',
          title: {
            en: 'Step 2: Smash into the kingside',
            uk: 'Крок 2: Увірвись на королівський фланг',
            ru: 'Шаг 2: Ворвись на королевский фланг',
          },
          prompt: {
            en: 'Capture the g2-pawn with your queen, attacking White’s h1-rook!',
            uk: 'Бий пішака g2 ферзем із нападом на туру h1!',
            ru: 'Забирай пешку g2 ферзём с нападением на ладью h1!',
          },
          moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Nd4', 'Nxe5', 'Qg5', 'Nxf7'],
          animateFromPly: 9,
          acceptedSans: ['Qxg2'],
          afterSolveSans: ['Rf1'],
          solvedRating: 'best',
          explanation: {
            en: '5...Qxg2! White saved the rook with 6. Rf1 — now scoop up the e4-pawn with check!',
            uk: '5...Фxg2! Білі врятували туру ходом 6. Лf1 — тепер бий на e4 з шахом!',
            ru: '5...Фxg2! Белые спасли ладью ходом 6. Лf1 — теперь забирай на e4 с шахом!',
          },
        },
        {
          kind: 'move_challenge',
          title: {
            en: 'Step 3: Check in the center',
            uk: 'Крок 3: Шах у центрі',
            ru: 'Шаг 3: Шах в центре',
          },
          prompt: {
            en: 'Take the central e4-pawn with check — White’s bishop will be forced to block, sealing their own king in!',
            uk: 'Забирай центрального пішака e4 з шахом — білий слон закриє власного короля!',
            ru: 'Забирай центральную пешку e4 с шахом — белым придётся запереть собственного короля!',
          },
          moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Nd4', 'Nxe5', 'Qg5', 'Nxf7', 'Qxg2', 'Rf1'],
          animateFromPly: 11,
          acceptedSans: ['Qxe4+'],
          afterSolveSans: ['Be2'],
          solvedRating: 'best',
          explanation: {
            en: '6...Qxe4+! White blocked with 7. Be2 — deliver an unforgettable smothered checkmate in one!',
            uk: '6...Фxe4+! Білі закрились 7. Сe2 — став незабутній спертий мат в один хід!',
            ru: '6...Фxe4+! Белые закрылись 7. Сe2 — ставь незабываемый спёртый мат в один ход!',
          },
        },
        {
          kind: 'move_challenge',
          title: {
            en: 'Step 4: Deliver the smothered mate',
            uk: 'Крок 4: Постав спертий мат',
            ru: 'Шаг 4: Поставь спёртый мат',
          },
          prompt: {
            en: 'White’s bishop on e2 is pinned to the king by your queen — leap in with your knight for instant checkmate!',
            uk: 'Білий слон e2 зв’язаний твоїм ферзем — стрибай конем і став миттєвий мат!',
            ru: 'Белый слон на e2 связан твоим ферзём — прыгай конём и ставь мгновенный мат!',
          },
          moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Nd4', 'Nxe5', 'Qg5', 'Nxf7', 'Qxg2', 'Rf1', 'Qxe4+', 'Be2'],
          animateFromPly: 13,
          acceptedSans: ['Nf3#'],
          solvedRating: 'great',
          solvedArrows: [{ from: 'f3', to: 'e1', tone: 'green' }],
          explanation: {
            en: '7...Nf3# CHECKMATE! The e2-bishop is pinned by your queen — classic 7-move smothered mate!',
            uk: '7...Кf3# МАТ! Слон e2 зв’язаний — класичний спертий мат у 7 ходів!',
            ru: '7...Кf3# МАТ! Слон e2 связан ферзём — классический спёртый мат в 7 ходов!',
          },
          takeaway: {
            en: 'If White grabs 4. Nxe5??: 4...Qg5! 5. Nxf7 Qxg2 6. Rf1 Qxe4+ 7. Be2 Nf3#.',
            uk: 'Якщо білі побили 4. Кxe5??: 4...Фg5! 5. Кxf7 Фxg2 6. Лf1 Фxe4+ 7. Сe2 Кf3#.',
            ru: 'Если белые клюнули на 4. Кxe5??: 4...Фg5! 5. Кxf7 Фxg2 6. Лf1 Фxe4+ 7. Сe2 Кf3#.',
          },
        },
      ],
    },
  ],

  // =========================================================================
  // FRENCH DEFENSE — WHITE
  // =========================================================================
  'french-defense::white': [
    {
      id: 'french-white-milner-barry-trap',
      familyId: 'french-defense',
      side: 'white',
      name: {
        en: 'The Advance Queen Trap',
        uk: 'Пастка ферзя в Закритому варіанті',
        ru: 'Ловушка на ферзя в Закрытом варианте',
      },
      steps: [
        {
          kind: 'move_challenge',
          title: {
            en: 'Step 1: Trade knights to lure the queen',
            uk: 'Крок 1: Розміняй конів і замани ферзя',
            ru: 'Шаг 1: Разменяй коней и замани ферзя',
          },
          prompt: {
            en: 'Black greedily took the d4-pawn with 7...Nxd4? thinking it’s safe! Recapture on d4 — if Black recaptures with their queen, a discovered check wins it on the spot!',
            uk: 'Чорні жадібно забрали пішака d4 ходом 7...Кxd4?! Бий коня — якщо чорні відб’ють ферзем, відкритий шах виграє його миттєво!',
            ru: 'Чёрные жадно забрали пешку d4 ходом 7...Кxd4?! Бей коня — если они отыграют ферзём, вскрытый шах сразу его выиграет!',
          },
          moves: ['e4', 'e6', 'd4', 'd5', 'e5', 'c5', 'c3', 'Nc6', 'Nf3', 'Qb6', 'Bd3', 'cxd4', 'cxd4', 'Nxd4'],
          animateFromPly: 10,
          acceptedSans: ['Nxd4'],
          afterSolveSans: ['Qxd4'],
          solvedRating: 'best',
          explanation: {
            en: '8. Nxd4! Black fell right into it with 8...Qxd4??! Spring the famous discovered attack on their queen!',
            uk: '8. Кxd4! Чорні потрапили в капкан ходом 8...Фxd4??! Завдай знаменитого відкритого шаху!',
            ru: '8. Кxd4! Чёрные попались — 8...Фxd4??! Наноси знаменитый вскрытый удар с шахом!',
          },
        },
        {
          kind: 'move_challenge',
          title: {
            en: 'Step 2: Unleash the discovered check',
            uk: 'Крок 2: Завдай відкритого шаху',
            ru: 'Шаг 2: Нанеси вскрытый шах слоном',
          },
          prompt: {
            en: 'Move your d3-bishop with check, unveiling your queen’s direct attack on Black’s undefended queen on d4!',
            uk: 'Відведи слона d3 із шахом, відкриваючи прямий удар свого ферзя по чорному ферзю d4!',
            ru: 'Уведи слона d3 с шахом, открывая прямой удар своего ферзя по беззащитному чёрному ферзю на d4!',
          },
          moves: ['e4', 'e6', 'd4', 'd5', 'e5', 'c5', 'c3', 'Nc6', 'Nf3', 'Qb6', 'Bd3', 'cxd4', 'cxd4', 'Nxd4', 'Nxd4', 'Qxd4'],
          animateFromPly: 16,
          acceptedSans: ['Bb5+'],
          afterSolveSans: ['Bd7'],
          solvedRating: 'great',
          solvedArrows: [
            { from: 'b5', to: 'e8', tone: 'green' },
            { from: 'd1', to: 'd4', tone: 'orange' },
          ],
          explanation: {
            en: '9. Bb5+! Black blocked with 9...Bd7 — trade bishops with check first so your queen can scoop up d4!',
            uk: '9. Сb5+! Чорні закрилися 9...Сd7 — спочатку розміняй слонів із шахом!',
            ru: '9. Сb5+! Чёрные закрылись 9...Сd7 — сначала пробей на d7 с шахом!',
          },
        },
        {
          kind: 'move_challenge',
          title: {
            en: 'Step 3: Eliminate the blocker with check',
            uk: 'Крок 3: Зніми захисника з шахом',
            ru: 'Шаг 3: Сними защитника с шахом',
          },
          prompt: {
            en: 'Capture on d7 with check — keeping Black’s king busy so their d4-queen remains doomed!',
            uk: 'Бий на d7 із шахом — чорний ферзь на d4 приречений!',
            ru: 'Бей на d7 с шахом — чёрный ферзь на d4 всё равно обречён!',
          },
          moves: ['e4', 'e6', 'd4', 'd5', 'e5', 'c5', 'c3', 'Nc6', 'Nf3', 'Qb6', 'Bd3', 'cxd4', 'cxd4', 'Nxd4', 'Nxd4', 'Qxd4', 'Bb5+', 'Bd7'],
          animateFromPly: 18,
          acceptedSans: ['Bxd7+'],
          afterSolveSans: ['Kxd7'],
          solvedRating: 'best',
          explanation: {
            en: '10. Bxd7+! After 10...Kxd7, collect the free Black queen!',
            uk: '10. Сxd7+! Після 10...Крxd7 забирай чорного ферзя!',
            ru: '10. Сxd7+! После 10...Крxd7 спокойно забирай вражеского ферзя!',
          },
        },
        {
          kind: 'move_challenge',
          title: {
            en: 'Step 4: Capture the trapped queen',
            uk: 'Крок 4: Забери ферзя',
            ru: 'Шаг 4: Забери ферзя',
          },
          prompt: {
            en: 'Finish the classic French Advance trap by taking the queen on d4!',
            uk: 'Заверши класичну пастку Французького захисту взяттям ферзя на d4!',
            ru: 'Заверши классическую ловушку Французской защиты взятием ферзя на d4!',
          },
          moves: ['e4', 'e6', 'd4', 'd5', 'e5', 'c5', 'c3', 'Nc6', 'Nf3', 'Qb6', 'Bd3', 'cxd4', 'cxd4', 'Nxd4', 'Nxd4', 'Qxd4', 'Bb5+', 'Bd7', 'Bxd7+', 'Kxd7'],
          animateFromPly: 20,
          acceptedSans: ['Qxd4'],
          solvedRating: 'great',
          explanation: {
            en: '11. Qxd4! You won Black’s queen cleanly — the #1 tactical trap every French Defense player must know!',
            uk: '11. Фxd4! Чистий виграш ферзя — головна пастка Закритого варіанта Французького захисту!',
            ru: '11. Фxd4! Чистый выигрыш ферзя — главная ловушка Закрытого варианта Французской защиты!',
          },
          takeaway: {
            en: 'Never fear 7...Nxd4? in the French Advance: 8. Nxd4 Qxd4?? 9. Bb5+! Bd7 10. Bxd7+ Kxd7 11. Qxd4 wins the queen.',
            uk: 'У Закритій Французькій на 7...Кxd4? відповідай 8. Кxd4 Фxd4?? 9. Сb5+! Сd7 10. Сxd7+ Крxd7 11. Фxd4.',
            ru: 'В Закрытой Французской на 7...Кxd4? отвечай 8. Кxd4 Фxd4?? 9. Сb5+! Сd7 10. Сxd7+ Крxd7 11. Фxd4.',
          },
        },
      ],
    },
  ],

  // =========================================================================
  // RUY LOPEZ — BLACK
  // =========================================================================
  'ruy-lopez::black': [
    {
      id: 'ruy-lopez-black-noahs-ark',
      familyId: 'ruy-lopez',
      side: 'black',
      name: {
        en: 'Noah’s Ark Trap',
        uk: 'Пастка Ноєвого ковчега',
        ru: 'Ловушка Ноева ковчега',
      },
      steps: [
        {
          kind: 'move_challenge',
          title: {
            en: 'Step 1: Kick the queen and launch the pawn wave',
            uk: 'Крок 1: Прожени ферзя й почни наступ пішаків',
            ru: 'Шаг 1: Прогони ферзя и запусти пешечную волну',
          },
          prompt: {
            en: 'White carelessly recaptured with 8. Qxd4? instead of c3! Drive their queen away with a pawn move and start closing the net around their b3-bishop!',
            uk: 'Білі необережно побили 8. Фxd4?! Жени ферзя пішаком і починай закривати капкан на білого слона b3!',
            ru: 'Белые неосторожно побили 8. Фxd4?! Прогоняй ферзя пешкой и начинай захлопывать капкан вокруг слона b3!',
          },
          moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6', 'Ba4', 'd6', 'd4', 'b5', 'Bb3', 'Nxd4', 'Nxd4', 'exd4', 'Qxd4'],
          animateFromPly: 10,
          acceptedSans: ['c5'],
          afterSolveSans: ['Qd5'],
          solvedRating: 'great',
          solvedArrows: [{ from: 'c5', to: 'd4', tone: 'green' }],
          explanation: {
            en: '8...c5! White counter-attacked 9. Qd5 threatening mate on f7 AND your a8-rook — defend BOTH with one calm developing move!',
            uk: '8...c5! Білі контратакували 9. Фd5 із загрозою мату на f7 і тури a8 — захисти ОБИДВА поля одним ходом!',
            ru: '8...c5! Белые контратаковали 9. Фd5 с угрозой мата на f7 и ударом на ладью a8 — защити ОБА пункта одним ходом!',
          },
        },
        {
          kind: 'move_challenge',
          title: {
            en: 'Step 2: Defend both threats with tempo',
            uk: 'Крок 2: Захисти обидві загрози з темпом',
            ru: 'Шаг 2: Защити обе угрозы с темпом',
          },
          prompt: {
            en: 'Develop your light-squared bishop to block the attack on f7 and attack White’s queen at the same time!',
            uk: 'Виведи білопольного слона, одночасно перекриваючи f7 і нападаючи на білого ферзя!',
            ru: 'Выведи белопольного слона, одновременно прикрывая f7 и атакуя белого ферзя!',
          },
          moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6', 'Ba4', 'd6', 'd4', 'b5', 'Bb3', 'Nxd4', 'Nxd4', 'exd4', 'Qxd4', 'c5', 'Qd5'],
          animateFromPly: 17,
          acceptedSans: ['Be6'],
          afterSolveSans: ['Qc6+'],
          solvedRating: 'great',
          explanation: {
            en: '9...Be6! White tries a desperate check 10. Qc6+ — step your bishop back to defend cleanly!',
            uk: '9...Сe6! Білі пробують шах 10. Фc6+ — прикривай короля з темпом!',
            ru: '9...Сe6! Белые дают отчаянный шах 10. Фc6+ — закрывайся слоном с нападением на ферзя!',
          },
        },
        {
          kind: 'move_challenge',
          title: {
            en: 'Step 3: Block the check with tempo',
            uk: 'Крок 3: Закрийся від шаху з темпом',
            ru: 'Шаг 3: Закройся от шаха с темпом',
          },
          prompt: {
            en: 'Interpose your bishop to block the check and hit White’s queen again!',
            uk: 'Закрийся слоном від шаху, знову атакувавши білого ферзя!',
            ru: 'Закройся слоном от шаха, снова прогоняя белого ферзя!',
          },
          moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6', 'Ba4', 'd6', 'd4', 'b5', 'Bb3', 'Nxd4', 'Nxd4', 'exd4', 'Qxd4', 'c5', 'Qd5', 'Be6', 'Qc6+'],
          animateFromPly: 19,
          acceptedSans: ['Bd7'],
          afterSolveSans: ['Qd5'],
          solvedRating: 'best',
          explanation: {
            en: '10...Bd7! White retreated 11. Qd5 — now slam the trap shut on their b3-bishop!',
            uk: '10...Сd7! Білі відступили 11. Фd5 — тепер наглухо закривай капкан на слона b3!',
            ru: '10...Сd7! Белые отступили 11. Фd5 — теперь наглухо захлопывай капкан на слона b3!',
          },
        },
        {
          kind: 'move_challenge',
          title: {
            en: 'Step 4: Slam Noah’s Ark shut',
            uk: 'Крок 4: Захлопни Ноїв ковчег',
            ru: 'Шаг 4: Захлопни Ноев ковчег',
          },
          prompt: {
            en: 'Push your c-pawn forward — blocking the f7 threat AND trapping White’s bishop completely!',
            uk: 'Штовхай пішака c вперед — перекриваєш f7 і наглухо ловиш білого слона b3!',
            ru: 'Толкай пешку c вперёд — ты одновременно перекрываешь f7 и намертво ловишь слона b3!',
          },
          moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6', 'Ba4', 'd6', 'd4', 'b5', 'Bb3', 'Nxd4', 'Nxd4', 'exd4', 'Qxd4', 'c5', 'Qd5', 'Be6', 'Qc6+', 'Bd7', 'Qd5'],
          animateFromPly: 21,
          acceptedSans: ['c4'],
          solvedRating: 'great',
          solvedArrows: [{ from: 'c4', to: 'b3', tone: 'green' }],
          explanation: {
            en: '11...c4! White’s Spanish bishop has zero escape squares — Noah’s Ark Trap wins a clean piece!',
            uk: '11...c4! Іспанському слону нікуди тікати — Пастка Ноєвого ковчега виграє чисту фігуру!',
            ru: '11...c4! Испанскому слону больше некуда бежать — Ловушка Ноева ковчега выигрывает чистую фигуру!',
          },
          takeaway: {
            en: 'When White plays 8. Qxd4? in the Ruy Lopez: 8...c5! 9. Qd5 Be6! 10. Qc6+ Bd7 11. Qd5 c4! traps the bishop.',
            uk: 'Після 8. Фxd4? в Іспанській партії: 8...c5! 9. Фd5 Сe6! 10. Фc6+ Сd7 11. Фd5 c4! ловить слона.',
            ru: 'После 8. Фxd4? в Испанской партии: 8...c5! 9. Фd5 Сe6! 10. Фc6+ Сd7 11. Фd5 c4! ловит слона.',
          },
        },
      ],
    },
  ],

  // =========================================================================
  // CARO-KANN DEFENSE — WHITE
  // =========================================================================
  'caro-kann-defense::white': [
    {
      id: 'caro-kann-white-smothered-mate',
      familyId: 'caro-kann-defense',
      side: 'white',
      name: {
        en: 'The 6-Move Smothered Mate',
        uk: 'Спертий мат у 6 ходів',
        ru: 'Спёртый мат в 6 ходов',
      },
      steps: [
        {
          kind: 'move_challenge',
          title: {
            en: 'Step 1: Punish Black’s autopilot knight move',
            uk: 'Крок 1: Покарай автопілотний вихід коня',
            ru: 'Шаг 1: Накажи шаблонный выход коня',
          },
          prompt: {
            en: 'After 5. Qe2, Black played 5...Ngf6?? on autopilot, forgetting their e7-pawn is pinned to the king! Deliver instant checkmate in one!',
            uk: 'Після 5. Фe2 чорні на автопілоті зіграли 5...Кgf6??, забувши про зв’язку пішака e7! Став миттєвий мат в один хід!',
            ru: 'После 5. Фe2 чёрные на автопилоте сыграли 5...Кgf6??, забыв, что пешка e7 связана по вертикали e! Ставь мат в один ход!',
          },
          moves: ['e4', 'c6', 'd4', 'd5', 'Nc3', 'dxe4', 'Nxe4', 'Nd7', 'Qe2', 'Ngf6'],
          animateFromPly: 6,
          acceptedSans: ['Nd6#'],
          solvedRating: 'great',
          solvedArrows: [
            { from: 'd6', to: 'e8', tone: 'green' },
            { from: 'e2', to: 'e8', tone: 'orange' },
          ],
          explanation: {
            en: '6. Nd6# CHECKMATE! The e7-pawn is pinned by your e2-queen, and Black’s own pieces suffocate their king!',
            uk: '6. Кd6# МАТ! Пішак e7 зв’язаний твоїм ферзем e2 — класичний спертий мат Каро-Канна!',
            ru: '6. Кd6# МАТ! Пешка e7 связана белым ферзём e2, а собственные фигуры заперли чёрного короля!',
          },
          takeaway: {
            en: 'In the Caro-Kann after 4...Nd7 5. Qe2, if Black plays 5...Ngf6?? punish immediately with 6. Nd6#.',
            uk: 'У Каро-Канні після 4...Кd7 5. Фe2 миттєвий удар 6. Кd6# карає автопілотне 5...Кgf6??.',
            ru: 'В Каро-Канне после 4...Кd7 5. Фe2 автопилотное 5...Кgf6?? мгновенно получает мат 6. Кd6#.',
          },
        },
      ],
    },
  ],

  // =========================================================================
  // PETROV'S DEFENSE — WHITE
  // =========================================================================
  'petrovs-defense::white': [
    {
      id: 'petrov-white-e-file-trap',
      familyId: 'petrovs-defense',
      side: 'white',
      name: {
        en: 'The Copycat Queen Trap',
        uk: 'Пастка на лінії e',
        ru: 'Ловушка по линии e',
      },
      steps: [
        {
          kind: 'move_challenge',
          title: {
            en: 'Step 1: Attack the knight along the open file',
            uk: 'Крок 1: Атакуй коня по відкритій лінії',
            ru: 'Шаг 1: Атакуй коня по открытой линии',
          },
          prompt: {
            en: 'Black copied your move with 3...Nxe4? instead of kicking your knight first! Attack their knight along the open e-file!',
            uk: 'Чорні скопіювали хід 3...Кxe4?, забувши спочатку прогнати твого коня! Зв’яжи їхнього коня по лінії e!',
            ru: 'Чёрные скопировали взятие ходом 3...Кxe4?, забыв сначала прогнать твоего коня! Атакуй их коня по вертикали e!',
          },
          moves: ['e4', 'e5', 'Nf3', 'Nf6', 'Nxe5', 'Nxe4'],
          animateFromPly: 4,
          acceptedSans: ['Qe2'],
          afterSolveSans: ['Nf6'],
          solvedRating: 'great',
          solvedArrows: [{ from: 'e2', to: 'e8', tone: 'green' }],
          explanation: {
            en: '4. Qe2! Black panicked and retreated 4...Nf6?? — now unleash a devastating discovered check that wins their queen!',
            uk: '4. Фe2! Чорні злякалися й відвели коня 4...Кf6?? — тепер завдай нищівного відкритого шаху з виграшем ферзя!',
            ru: '4. Фe2! Чёрные запаниковали и увели коня 4...Кf6?? — теперь наноси вскрытый шах с выигрышем ферзя!',
          },
        },
        {
          kind: 'move_challenge',
          title: {
            en: 'Step 2: Unleash the discovered check on the queen',
            uk: 'Крок 2: Відкритий шах із нападом на ферзя',
            ru: 'Шаг 2: Вскрытый шах с нападением на ферзя',
          },
          prompt: {
            en: 'Jump your e5-knight to attack Black’s queen while uncovering a check from your e2-queen!',
            uk: 'Стрибай конем e5 із нападом на чорного ферзя, відкриваючи шах від свого ферзя e2!',
            ru: 'Прыгай конём e5 с нападением на чёрного ферзя, одновременно открывая шах от своего ферзя e2!',
          },
          moves: ['e4', 'e5', 'Nf3', 'Nf6', 'Nxe5', 'Nxe4', 'Qe2', 'Nf6'],
          animateFromPly: 8,
          acceptedSans: ['Nc6+'],
          afterSolveSans: ['Be7'],
          solvedRating: 'great',
          solvedArrows: [
            { from: 'c6', to: 'd8', tone: 'green' },
            { from: 'e2', to: 'e8', tone: 'orange' },
          ],
          explanation: {
            en: '5. Nc6+! Black had to block the check with 5...Be7 — scoop up their queen!',
            uk: '5. Кc6+! Чорні змушені закритись 5...Сe7 — забирай їхнього ферзя!',
            ru: '5. Кc6+! Чёрные вынуждены закрыться 5...Сe7 — забирай их ферзя!',
          },
        },
        {
          kind: 'move_challenge',
          title: {
            en: 'Step 3: Capture Black’s queen',
            uk: 'Крок 3: Забери чорного ферзя',
            ru: 'Шаг 3: Забери чёрного ферзя',
          },
          prompt: {
            en: 'Finish the trap cleanly by taking the undefended queen on d8!',
            uk: 'Заверши пастку взяттям ферзя на d8!',
            ru: 'Заверши ловушку чистым взятием ферзя на d8!',
          },
          moves: ['e4', 'e5', 'Nf3', 'Nf6', 'Nxe5', 'Nxe4', 'Qe2', 'Nf6', 'Nc6+', 'Be7'],
          animateFromPly: 10,
          acceptedSans: ['Nxd8'],
          solvedRating: 'best',
          explanation: {
            en: '6. Nxd8! A queen up on move 6 — the most famous opening trap in Petrov’s Defense!',
            uk: '6. Кxd8! Зайвий ферзь на 6-му ході — найвідоміша пастка Російської партії!',
            ru: '6. Кxd8! Лишний ферзь на 6-м ходу — самая знаменитая ловушка Русской партии!',
          },
          takeaway: {
            en: 'Punish copycat 3...Nxe4? in Petrov’s Defense with 4. Qe2! Nf6?? 5. Nc6+! Be7 6. Nxd8.',
            uk: 'Карай 3...Кxe4? у Російській партії ходами 4. Фe2! Кf6?? 5. Кc6+! Сe7 6. Кxd8.',
            ru: 'Наказывай 3...Кxe4? в Русской партии ходами 4. Фe2! Кf6?? 5. Кc6+! Сe7 6. Кxd8.',
          },
        },
      ],
    },
  ],
};
