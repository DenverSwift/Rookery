import { Chess } from 'chess.js';
import type { BoardArrow } from '../components/chess/ChessBoard';
import type {
  BriefingMoveChallengeStep,
  LessonAnimStep,
  LessonProofSpec,
  ResolvedBriefingStep,
  ResolvedOpeningBriefing,
  ResolvedProofDemo,
  TriText,
} from './openingBriefings';
import type { CoachId, Lang, Side } from '../types/chess';

interface TrapLessonSpec {
  idPrefix: string;
  familyId: string;
  variationId: string;
  side: Side;
  tagline: TriText;
  traps: BriefingMoveChallengeStep[];
}

function toneToColor(tone: 'green' | 'blue' | 'orange'): string {
  if (tone === 'blue') return 'rgba(74, 163, 255, 0.88)';
  if (tone === 'orange') return 'rgba(255, 164, 89, 0.9)';
  return 'rgba(129, 182, 76, 0.9)';
}

function buildAnimSegment(moves: string[], fromPly: number): {
  startFen: string;
  startLastMove: { from: string; to: string } | null;
  endFen: string;
  endLastMove: { from: string; to: string } | null;
  steps: LessonAnimStep[];
} {
  const chess = new Chess();
  const safeFrom = Math.max(0, Math.min(fromPly, moves.length));
  let startLastMove: { from: string; to: string } | null = null;
  for (let i = 0; i < safeFrom; i++) {
    const m = chess.move(moves[i]);
    if (!m) throw new Error(`Invalid trap prefix move "${moves[i]}"`);
    startLastMove = { from: m.from, to: m.to };
  }
  const startFen = chess.fen();
  const steps: LessonAnimStep[] = [];
  let endLastMove = startLastMove;
  for (let i = safeFrom; i < moves.length; i++) {
    const m = chess.move(moves[i]);
    if (!m) throw new Error(`Invalid trap move "${moves[i]}"`);
    endLastMove = { from: m.from, to: m.to };
    steps.push({ ply: i + 1, san: m.san, from: m.from, to: m.to, fen: chess.fen() });
  }
  return { startFen, startLastMove, endFen: chess.fen(), endLastMove, steps };
}

function resolveProof(proof: LessonProofSpec | undefined, lang: Lang): ResolvedProofDemo | undefined {
  if (!proof) return undefined;
  const seg = buildAnimSegment([...proof.baseMoves, ...proof.demoMoves], proof.baseMoves.length);
  return {
    label: proof.label[lang],
    startFen: seg.startFen,
    startLastMove: seg.startLastMove,
    moves: seg.steps,
    arrows: proof.arrows.map((a) => ({ from: a.from, to: a.to, color: toneToColor(a.tone) })),
    caption: proof.caption[lang],
  };
}

function resolveVoice(
  map: Partial<Record<CoachId, TriText>> | undefined,
  lang: Lang,
): Partial<Record<CoachId, string>> | undefined {
  if (!map) return undefined;
  const out: Partial<Record<CoachId, string>> = {};
  for (const [k, v] of Object.entries(map) as Array<[CoachId, TriText | undefined]>) {
    if (v) out[k] = v[lang];
  }
  return out;
}

/**
 * Handcrafted coach-guided Trap & Tactic lessons (1800+ Elo authentic opening traps,
 * NOT generic unrelated puzzle pack dumps!). Every single move sequence is verified by chess.js.
 */
export const HANDCRAFTED_TRAP_LESSONS: Record<string, TrapLessonSpec> = {
  'sicilian-defense::dragon-variation::black': {
    idPrefix: 'dragon-black-trap',
    familyId: 'sicilian-defense',
    variationId: 'dragon-variation',
    side: 'black',
    tagline: {
      en: '5 real Sicilian Dragon traps — punish greedy play and dodge deadly blunders',
      uk: '5 реальних пасток Варіанта дракона — карай помилки й не попадайся сам',
      ru: '5 реальных ловушек Варианта дракона — наказывай белых и не попадайся сам',
    },
    traps: [
      {
        kind: 'move_challenge',
        title: {
          en: 'Trap 1: Don’t Fall for 6...Ng4??',
          uk: 'Пастка 1: Не попадись на 6...Кg4??',
          ru: 'Ловушка 1: Не попадись на 6...Кg4??',
        },
        prompt: {
          en: 'White just played 6. Be3. It looks super tempting to jump 6...Ng4 right now to harass the bishop — DON’T! That walks into 7. Bb5+ winning the knight. Play the safe developing move first.',
          uk: 'Білі щойно зіграли 6. Сe3. Дуже хочеться одразу стрибнути 6...Кg4 — НЕ РОБИ ЦЬОГО! Це потрапляє під 7. Сb5+ з втратою коня. Зіграй точний розвиваючий хід.',
          ru: 'Белые только что сыграли 6. Сe3. Рука сама тянется прыгнуть 6...Кg4 и сбить слона — НЕ ДЕЛАЙ ЭТОГО! Это главная ловушка против чёрных: после 7. Сb5+ ты теряешь фигуру. Сыграй точно.',
        },
        voiceByCoach: {
          borg: {
            en: 'Careful! White bishop on e3 is sneaky bait! Jump horse g4 now = lose horse to check! Put bishop in g7 cave first!',
            uk: 'Обережно! Слон e3 — хитра приманка! Стрибнеш на g4 — втратиш коня! Став слона на g7!',
            ru: 'Осторожно! Слон на e3 — приманка! Прыгнешь 6...Кg4 — потеряешь коня под шах! Сначала ставь слона в пещеру g7!',
          },
          lera: {
            en: 'Wait! Jumping 6...Ng4 looks free, right? Total trap — White checks on b5 and wins your knight! Just develop your g7 bishop first.',
            uk: 'Стій! 6...Кg4 здається безкоштовним, але це пастка — білі дають шах Сb5+ і забирають коня! Став слона на g7.',
            ru: 'Стой! Ход 6...Кg4 кажется халявой, но это подстава — белые дают шах Сb5+ и срубают коня! Сначала выведи слона на g7.',
          },
          flencher: {
            en: 'Amateurs snap 6...Ng4?? here and lose on move 7 to 7. Bb5+. Don’t be an amateur. Play the real move.',
            uk: 'Любителі тут грають 6...Кg4?? і програють на 7-му ході. Не будь любителем. Грай правильно.',
            ru: 'Любители здесь шлёпают 6...Кg4?? и проигрывают на 7-м ходу под 7. Сb5+. Не позорься — сыграй правильно.',
          },
        },
        moves: ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'g6', 'Be3'],
        animateFromPly: 9,
        acceptedSans: ['Bg7'],
        solvedArrows: [{ from: 'g7', to: 'b2', tone: 'green' }],
        proof: {
          label: {
            en: 'Why does 6...Ng4?? lose immediately?',
            uk: 'Чому 6...Кg4?? програє одразу?',
            ru: 'Почему 6...Кg4?? проигрывает сразу?',
          },
          baseMoves: ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'g6', 'Be3'],
          demoMoves: ['Ng4', 'Bb5+', 'Bd7', 'Qxg4'],
          arrows: [
            { from: 'b5', to: 'd7', tone: 'orange' },
            { from: 'g4', to: 'd7', tone: 'orange' },
          ],
          caption: {
            en: 'After 6...Ng4?? 7. Bb5+! Bd7 (forced) 8. Qxg4! the d7-bishop is pinned to your king and your knight just vanished for nothing.',
            uk: 'Після 6...Кg4?? 7. Сb5+! Сd7 8. Фxg4! слон на d7 зв’язаний, а твій кінь просто зник безкоштовно.',
            ru: 'После 6...Кg4?? 7. Сb5+! Сd7 (вынужденно) 8. Фxg4! слон d7 связан с королём — ты просто остался без коня на 8-м ходу.',
          },
        },
        explanation: {
          en: '6...Bg7! Now your king is ready to castle and 7...Ng4 is a REAL threat if White forgets 7. f3. Tap the proof below to see the 6...Ng4?? disaster.',
          uk: '6...Сg7! Тепер 7...Кg4 стане реальною загрозою, якщо білі забудуть 7. f3. Глянь нижче, як карається 6...Кg4??.',
          ru: '6...Сg7! Теперь ты готов к рокировке, а 7...Кg4 станет настоящей угрозой, если белые забудут 7. f3. Можешь посмотреть ниже, как наказывается 6...Кg4??.',
        },
      },
      {
        kind: 'move_challenge',
        title: {
          en: 'Trap 2: Punish White Skipping f3 (7. Qd2?)',
          uk: 'Пастка 2: Покарай білих за пропущене f3 (7. Фd2?)',
          ru: 'Ловушка 2: Накажи белых за забытое f3 (7. Фd2?)',
        },
        prompt: {
          en: 'Now you HAVE played 6...Bg7, and White greedily rushed 7. Qd2? without playing 7. f3! Punish them immediately — this time 8. Bb5+ won’t save the bishop.',
          uk: 'Тепер 6...Сg7 уже зіграно, а білі поспішили 7. Фd2? без 7. f3! Покарай їх одразу — цього разу 8. Сb5+ не рятує слона.',
          ru: 'Теперь 6...Сg7 уже на доске, а белые поспешили 7. Фd2?, забыв про 7. f3! Накажи их прямо сейчас — на этот раз 8. Сb5+ их не спасёт.',
        },
        voiceByCoach: {
          borg: {
            en: 'AHA! White forgot push f3! NOW horse jump g4 SAFE! Go eat white bishop e3!',
            uk: 'АГА! Білі забули f3! ТЕПЕР кінь на g4 безпечний! З’їдай слона e3!',
            ru: 'АГА! Белые забыли f3! ТЕПЕРЬ прыжок коня на g4 работает! Сноси слона e3!',
          },
          lera: {
            en: 'Haha, White got impatient and skipped 7. f3! NOW that knight jump actually works — punish them!',
            uk: 'Ха, білі забули 7. f3! Тепер стрибок коня реально працює — карай!',
            ru: 'Ха, белые поторопились и забыли 7. f3! Вот ТЕПЕРЬ тот самый прыжок коня работает — наказывай!',
          },
          flencher: {
            en: 'White skipped 7. f3 and rushed 7. Qd2? like a careless amateur. Make them pay right now.',
            uk: 'Білі пропустили 7. f3. Змусь їх заплатити прямо зараз.',
            ru: 'Белые забыли 7. f3 и шлёпнули 7. Фd2?. Накажи эту бездарность немедленно.',
          },
        },
        moves: ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'g6', 'Be3', 'Bg7', 'Qd2'],
        animateFromPly: 11,
        acceptedSans: ['Ng4'],
        afterSolveSans: ['Bb5+', 'Bd7', 'Bxd7+', 'Qxd7'],
        solvedArrows: [{ from: 'g4', to: 'e3', tone: 'green' }],
        explanation: {
          en: '7...Ng4! Even after 8. Bb5+ Bd7 9. Bxd7+ Qxd7, the White queen on d2 can’t capture g4 (your d7-queen defends it!), so White loses their crucial dark-squared bishop on e3.',
          uk: '7...Кg4! Навіть після 8. Сb5+ Сd7 9. Сxd7+ Фxd7 ферзь на d2 вже не б’є g4 (його захищає Фd7!), і білі втрачають головного слона e3.',
          ru: '7...Кg4! Даже после 8. Сb5+ Сd7 9. Сxd7+ Фxd7 белый ферзь с d2 не может взять g4 — и белые неизбежно теряют главного чернопольного слона e3.',
        },
      },
      {
        kind: 'move_challenge',
        title: {
          en: 'Trap 3: White Forgets 11. Bb3 (11. h4?)',
          uk: 'Пастка 3: Білі забули 11. Сb3 (11. h4?)',
          ru: 'Ловушка 3: Белые забыли 11. Сb3 (11. h4?)',
        },
        prompt: {
          en: 'Classic 1800-level club blunder! You played 10...Rc8 X-raying c4, and White tunnel-visioned on attack with 11. h4? instead of retreating 11. Bb3. Win a clean piece!',
          uk: 'Класичний зевок на 1800 Elo! Ти зіграв 10...Тc8 з рентгеном на c4, а білі полізли в атаку 11. h4? замість 11. Сb3. Виграй чисту фігуру!',
          ru: 'Классический клубный зевок даже на 1800 Elo! Ты сыграл 10...Лc8 с рентгеном на c4, а белые увлеклись атакой 11. h4?, забыв отступить Сb3. Выиграй чистую фигуру!',
        },
        voiceByCoach: {
          borg: {
            en: 'White forgot hide bishop c4! Smash d4 horse first, then tower on c8 eat c4 bishop for FREE!',
            uk: 'Білі забули сховати слона c4! Бий коня d4, і твоя башта з’їсть слона на c4 безкоштовно!',
            ru: 'Белые забыли спрятать слона c4! Сначала руби коня на d4 — и твоя башня с c8 заберёт слона c4 бесплатно!',
          },
          lera: {
            en: 'Ooh, free bishop alert! White forgot 11. Bb3 — remove the d4-knight first and watch your c8-rook scoop up c4!',
            uk: 'О, безкоштовний слон! Забери коня на d4, і твоя тура з c8 забере слона c4!',
            ru: 'Оп, бесплатный слон! Белые забыли Сb3 — сними коня на d4, и твоя ладья с c8 заберёт слона c4!',
          },
          flencher: {
            en: 'White forgot 11. Bb3 and blundered a full piece to your c8-rook X-ray. Take it.',
            uk: 'Білі забули 11. Сb3 і зівнули цілу фігуру під рентген. Забирай.',
            ru: 'Белые забыли 11. Сb3 и зевнули чистую фигуру под твой рентген с c8. Забирай.',
          },
        },
        moves: ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'g6', 'Be3', 'Bg7', 'f3', 'O-O', 'Qd2', 'Nc6', 'Bc4', 'Bd7', 'O-O-O', 'Rc8', 'h4'],
        animateFromPly: 19,
        acceptedSans: ['Nxd4'],
        afterSolveSans: ['Bxd4', 'Rxc4'],
        solvedRating: 'brilliant',
        solvedArrows: [{ from: 'c4', to: 'd4', tone: 'green' }],
        explanation: {
          en: '11...Nxd4! 12. Bxd4 Rxc4! Because the d4-knight was the ONLY defender of Bc4, removing it wins a whole bishop immediately.',
          uk: '11...Кxd4! 12. Сxd4 Тxc4! Кінь d4 був єдиним захисником слона c4 — знищуємо захисника і забираємо фігуру!',
          ru: '11...Кxd4! 12. Сxd4 Лxc4! Конь d4 был единственным защитником слона c4 — уничтожение защитника даёт чистую лишнюю фигуру на 12-м ходу.',
        },
      },
      {
        kind: 'move_challenge',
        title: {
          en: 'Trap 4: The Legendary 14. Qxa8? Poisoned Rook!',
          uk: 'Пастка 4: Легендарна отруєна тура 14. Фxa8?!',
          ru: 'Ловушка 4: Легендарная отравленная ладья 14. Фxa8?!',
        },
        prompt: {
          en: 'After Black’s central break 9...d5 and mass trades, White got greedy and grabbed your rook with 14. Qxa8? leaving their c1-king helpless. Find the killer quiet move that threatens mate on c2 and traps the White queen!',
          uk: 'Після прориву 9...d5 білі пожадливіли й забрали туру 14. Фxa8?. Знайди убивчий тихий хід, що загрожує матом на c2 і ловить білого ферзя!',
          ru: 'После подрыва 9...d5 и разменов в центре белые позарились на ладью 14. Фxa8?, бросив короля c1. Найди убийственный ход — угроза мата на c2 и поимка белого ферзя!',
        },
        voiceByCoach: {
          borg: {
            en: 'Greedy white queen ate your tower! Trap white king now — put bishop on f5 aim straight at c2!',
            uk: 'Жадібний ферзь з’їв туру! Став слона на f5 — мат на c2 невідворотний!',
            ru: 'Жадный белый ферзь съел башню! Запри белого короля — ставь слона на f5 с матом на c2!',
          },
          lera: {
            en: 'White took the bait on a8! Bring your light-squared bishop out to threaten unstoppable mate on c2 — White’s queen is toast!',
            uk: 'Білі клюнули на туру a8! Виводь білопольного слона з погрозою мату на c2!',
            ru: 'Белые клюнули на ладью a8! Выводи белопольного слона с неотразимым матом на c2 — ферзь белых в капкане!',
          },
          flencher: {
            en: 'White got greedy with 14. Qxa8? — punish that filth right now. Threaten mate on c2 and trap the queen.',
            uk: 'Білі пожадливіли 14. Фxa8? — покарай це зараз. Погроза мату на c2!',
            ru: 'Белые позарились на 14. Фxa8?. Накажи эту жадность — удар по полю c2 с поимкой ферзя!',
          },
        },
        moves: ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'g6', 'Be3', 'Bg7', 'f3', 'O-O', 'Qd2', 'Nc6', 'O-O-O', 'd5', 'Nxc6', 'bxc6', 'exd5', 'Nxd5', 'Nxd5', 'cxd5', 'Qxd5', 'Qc7', 'Qxa8'],
        animateFromPly: 24,
        acceptedSans: ['Bf5'],
        afterSolveSans: ['Qxf8+', 'Kxf8'],
        solvedRating: 'brilliant',
        solvedArrows: [
          { from: 'f5', to: 'c2', tone: 'green' },
          { from: 'c7', to: 'c2', tone: 'orange' },
        ],
        explanation: {
          en: '14...Bf5!! Threatening 15...Qxc2# mate! White’s only way to survive is giving up the queen with 15. Qxf8+ Kxf8 — one of the most famous traps in Sicilian history.',
          uk: '14...Сf5!! Загрожує мат 15...Фxc2#! Єдиний спосіб вижити — віддати ферзя 15. Фxf8+ Крxf8. Одна з найвідоміших пасток у шахах!',
          ru: '14...Сf5!! Грозит мат 15...Фxc2#! Единственный способ не получить мат — отдать ферзя ходом 15. Фxf8+ Крxf8. Одна из самых знаменитых ловушек в истории Сицилианки!',
        },
      },
      {
        kind: 'move_challenge',
        title: {
          en: 'Trap 5: Surviving the Levenfish Attack (6. f4!)',
          uk: 'Пастка 5: Вижити в Атаці Левенфіша (6. f4!)',
          ru: 'Ловушка 5: Выжить против Атаки Левенфиша (6. f4!)',
        },
        prompt: {
          en: 'White surprised you with the tricky Levenfish Attack 6. f4! Autopilot 6...Bg7? runs straight into 7. e5! breaking open your position (and 8...Ng4?? loses your queen!). Stop e5 right now.',
          uk: 'Білі здивували хитрою Атакою Левенфіша 6. f4! Автопілот 6...Сg7? потрапляє під 7. e5! Зупини прорив e5 прямо зараз.',
          ru: 'Белые удивили коварной Атакой Левенфиша 6. f4! Если на автопилоте сыграть 6...Сg7?, сразу прилетит 7. e5! с разгромом (нажми ниже, чтобы увидеть потерю ферзя!). Останови e5 прямо сейчас.',
        },
        voiceByCoach: {
          borg: {
            en: 'WATCH OUT! White push f4 want push e5 smash you! DO NOT autopilot g7 — bring knight c6 fight e5 right now!',
            uk: 'ОБЕРЕЖНО! 6. f4 готує e5! НЕ грай автоматично g7 — виводь коня на c6!',
            ru: 'ОСТОРОЖНО! 6. f4 готовит таран e5! НЕ играй на автопилоте g7 — бери e5 под контроль конём c6!',
          },
          lera: {
            en: 'Whoa, Levenfish 6. f4! Don’t autopilot 6...Bg7? or 7. e5 wrecks you! Develop your knight to control e5 instead.',
            uk: 'Ого, Левенфіш 6. f4! Не грай на автопілоті 6...Сg7? — виводь коня на c6, щоб тримати e5!',
            ru: 'Ого, Атака Левенфиша 6. f4! Не нажимай на автопилоте 6...Сg7?, иначе 7. e5 всё разнесёт — бери e5 под контроль конём!',
          },
          flencher: {
            en: '6. f4 — the Levenfish test. Autopilot 6...Bg7? and you get blown off the board by 7. e5. Stop sleeping and control e5!',
            uk: '6. f4 — тест Левенфіша. Автопілот 6...Сg7? — і тебе знесуть ходом 7. e5. Контролюй e5!',
            ru: '6. f4 — проверка на автопилот. Шлёпнешь 6...Сg7? — получишь 7. e5 и развал. Включай мозг и бери под контроль e5!',
          },
        },
        moves: ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'g6', 'f4'],
        animateFromPly: 9,
        acceptedSans: ['Nc6'],
        solvedArrows: [
          { from: 'c6', to: 'e5', tone: 'green' },
          { from: 'c6', to: 'd4', tone: 'blue' },
        ],
        proof: {
          label: {
            en: 'Why does autopilot 6...Bg7? get crushed?',
            uk: 'Чому автопілот 6...Сg7? розвалюється?',
            ru: 'Почему автопилот 6...Сg7? получает разгром?',
          },
          baseMoves: ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'g6', 'f4'],
          demoMoves: ['Bg7', 'e5', 'dxe5', 'fxe5', 'Ng4', 'Bb5+', 'Kf8', 'Ne6+'],
          arrows: [
            { from: 'e6', to: 'd8', tone: 'orange' },
            { from: 'e6', to: 'f8', tone: 'orange' },
          ],
          caption: {
            en: 'After 6...Bg7? 7. e5! dxe5 8. fxe5 Ng4? 9. Bb5+ Kf8 10. Ne6+!! White forks king and queen (and wins the d8-queen by discovered attack)! 6...Nc6! completely neutralizes 6. f4.',
            uk: 'Після 6...Сg7? 7. e5! dxe5 8. fxe5 Кg4? 9. Сb5+ Крf8 10. Кe6+!! білі вилкою виграють ферзя! Хід 6...Кc6! повністю нейтралізує 6. f4.',
            ru: 'После 6...Сg7? 7. e5! dxe5 8. fxe5 Кg4? 9. Сb5+ Крf8 10. Кe6+!! — вилка с вскрытым ударом на ферзя d8! Точный ход 6...Кc6! полностью обезвреживает Атаку Левенфиша.',
          },
        },
        explanation: {
          en: '6...Nc6! Directly clamping down on e5 (and threatening ...Nxd4) — now 7. e5? fails and you smoothly complete ...Bg7 next move. All 5 Dragon traps mastered!',
          uk: '6...Кc6! Береш e5 під повний контроль — тепер 7. e5? не проходить, і ти спокійно виводиш слона на g7. Усі 5 пасток Дракона пройдено!',
          ru: '6...Кc6! Берёшь поле e5 под жёсткий контроль и давишь на d4 — теперь 7. e5? не работает, и следующим ходом спокойно ставишь слона на g7. Все 5 ловушек Дракона пройдены!',
        },
        ctaLabel: {
          en: 'Next: Opponent Deviations',
          uk: 'Далі: Відповіді суперника',
          ru: 'К ответам соперника',
        },
      },
    ],
  },
};

export function getTrapLessonIds(familyId: string, variationId: string, side: Side): string[] {
  const key = `${familyId}::${variationId}::${side}`;
  const spec = HANDCRAFTED_TRAP_LESSONS[key];
  if (!spec) return [];
  return spec.traps.map((_, idx) => `${spec.idPrefix}::${idx + 1}`);
}

export function buildOpeningTrapLesson(
  familyId: string,
  variationId: string,
  side: Side,
  lang: Lang,
): ResolvedOpeningBriefing | null {
  const key = `${familyId}::${variationId}::${side}`;
  const spec = HANDCRAFTED_TRAP_LESSONS[key];
  if (!spec) return null;

  const steps: ResolvedBriefingStep[] = spec.traps.map((trap) => {
    const anim = buildAnimSegment(trap.moves, trap.animateFromPly ?? Math.max(0, trap.moves.length - 2));
    const ucis: string[] = [];
    let canonicalSan = trap.acceptedSans[0] ?? '';
    for (let i = 0; i < trap.acceptedSans.length; i++) {
      const c = new Chess(anim.endFen);
      const m = c.move(trap.acceptedSans[i]);
      if (!m) throw new Error(`Invalid trap solution "${trap.acceptedSans[i]}" in ${key}`);
      if (i === 0) canonicalSan = m.san;
      ucis.push(`${m.from}${m.to}${m.promotion ?? ''}`);
    }

    let afterSolveMoves: LessonAnimStep[] | undefined;
    if (trap.afterSolveSans && trap.afterSolveSans.length > 0) {
      const fullAfter = [...trap.moves, trap.acceptedSans[0], ...trap.afterSolveSans];
      afterSolveMoves = buildAnimSegment(fullAfter, trap.moves.length + 1).steps;
    }

    const solvedArrows: BoardArrow[] = (trap.solvedArrows ?? []).map((a) => ({
      from: a.from,
      to: a.to,
      color: toneToColor(a.tone),
    }));

    return {
      kind: 'move_challenge',
      title: trap.title[lang],
      voiceByCoach: resolveVoice(trap.voiceByCoach, lang),
      solvedVoiceByCoach: resolveVoice(trap.solvedVoiceByCoach, lang),
      ctaLabel: trap.ctaLabel?.[lang],
      fen: anim.endFen,
      lastMove: anim.endLastMove,
      animStartFen: anim.startFen,
      animStartLastMove: anim.startLastMove,
      animMoves: anim.steps,
      afterSolveMoves,
      solvedRating: trap.solvedRating ?? 'best',
      proofDemo: resolveProof(trap.proof, lang),
      arrows: [],
      solvedArrows,
      prompt: trap.prompt[lang],
      acceptedUcis: ucis,
      canonicalSan,
      explanation: trap.explanation[lang],
    };
  });

  return {
    familyId: spec.familyId,
    side: spec.side,
    handcrafted: true,
    tagline: spec.tagline[lang],
    steps,
  };
}
