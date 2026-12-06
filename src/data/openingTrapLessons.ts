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
  /** Number of distinct traps taught in this lesson (each trap may span 2–4 chained live moves) */
  trapCount: number;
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
 * Handcrafted coach-guided Trap & Tactic lessons (1800+ Elo authentic multi-move opening traps).
 * Each trap plays out end-to-end on one live board via seamless move chaining — you dodge the trap
 * AND execute every single winning blow yourself!
 */
export const HANDCRAFTED_TRAP_LESSONS: Record<string, TrapLessonSpec> = {
  'sicilian-defense::dragon-variation::black': {
    idPrefix: 'dragon-black-trap',
    familyId: 'sicilian-defense',
    variationId: 'dragon-variation',
    side: 'black',
    trapCount: 5,
    tagline: {
      en: '5 real Sicilian Dragon traps — full multi-move sequences you play out yourself',
      uk: '5 реальних пасток Варіанта дракона — повні комбінації, які ти дограєш сам',
      ru: '5 реальных ловушек Варианта дракона — полные комбинации, которые ты доводишь сам',
    },
    traps: [
      // =========================================================================
      // TRAP 1 (3 chained moves): 6...Bg7 (dodge 6...Ng4??) -> White blunders 7. Qd2? -> 7...Ng4! -> 8. Bb5+ -> 8...Bd7!
      // =========================================================================
      {
        kind: 'move_challenge',
        chapter: {
          en: 'Trap 1 of 5 · The e3 Bait & g4 Counter-Trap',
          uk: 'Пастка 1 з 5 · Приманка на e3 і контрпастка на g4',
          ru: 'Ловушка 1 из 5 · Приманка на e3 и контрловушка на g4',
        },
        title: {
          en: 'Step 1: Dodge the premature jump',
          uk: 'Крок 1: Не клюй на приманку e3',
          ru: 'Шаг 1: Не клюй на приманку e3',
        },
        prompt: {
          en: 'White just played 6. Be3. Jumping 6...Ng4?? right now walks straight into 7. Bb5+! winning your knight. Develop the Dragon bishop first — if White then forgets 7. f3, your knight jump becomes lethal!',
          uk: 'Білі щойно зіграли 6. Сe3. Стрибок 6...Кg4?? одразу програє фігуру після 7. Сb5+!. Спочатку виведи слона Дракона — і якщо білі забудуть 7. f3, стрибок коня стане смертельним!',
          ru: 'Белые только что сыграли 6. Сe3. Прыгнуть 6...Кg4?? прямо сейчас — грубый зевок под 7. Сb5+! с потерей коня. Сначала выведи слона Дракона — и посмотрим, что будет, если белые забудут 7. f3!',
        },
        voiceByCoach: {
          borg: {
            en: 'Careful! 6...Ng4?? right now loses horse to 7. Bb5+! Put Dragon bishop on g7 first — then watch White blunder!',
            uk: 'Обережно! 6...Кg4?? зараз програє коня під 7. Сb5+! Спочатку слон на g7 — і дивись, як білі самі підставляться!',
            ru: 'Осторожно! 6...Кg4?? сейчас теряет коня под 7. Сb5+! Сначала ставь слона на g7 — и смотри, как белые сами попадутся!',
          },
          lera: {
            en: 'Hold on! 6...Ng4?? looks tempting, right? Trap — 7. Bb5+ wins your knight! Put the bishop on g7 first so the threat becomes real.',
            uk: 'Стій! 6...Кg4?? — це пастка під 7. Сb5+! Спочатку постав слона на g7, щоб загроза стала справжньою.',
            ru: 'Стой! 6...Кg4?? — это подстава под 7. Сb5+! Сначала поставь слона на g7 — и угроза станет реальной.',
          },
          flencher: {
            en: 'Amateurs snap 6...Ng4?? here and lose on move 7 to 7. Bb5+. Put the bishop on g7 first — then spring the trap properly.',
            uk: 'Любителі шльопають 6...Кg4?? і програють на 7-му ході під 7. Сb5+. Спочатку виведи слона — потім покажемо справжню пастку.',
            ru: 'Любители здесь шлёпают 6...Кg4?? и проигрывают на 7-м ходу под 7. Сb5+. Сначала выведи слона — а потом сам захлопнешь капкан.',
          },
        },
        moves: ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'g6', 'Be3'],
        animateFromPly: 9,
        acceptedSans: ['Bg7'],
        afterSolveSans: ['Qd2'],
        solvedArrows: [{ from: 'g7', to: 'b2', tone: 'green' }],
        proof: {
          label: {
            en: 'Show why jumping to g4 early loses a piece',
            uk: 'Показати, чому ранній стрибок на g4 програє фігуру',
            ru: 'Показать, почему ранний прыжок на g4 теряет фигуру',
          },
          baseMoves: ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'g6', 'Be3'],
          demoMoves: ['Ng4', 'Bb5+', 'Bd7', 'Qxg4'],
          arrows: [
            { from: 'b5', to: 'd7', tone: 'orange' },
            { from: 'g4', to: 'd7', tone: 'orange' },
          ],
          caption: {
            en: 'Without ...Bg7, White checks 7. Bb5+!, pinning Bd7 to the king — and the d1-queen simply scoops up your knight on g4 for free!',
            uk: 'Без 6...Сg7 білі дають шах 7. Сb5+!, зв’язуючи слона d7, і ферзь d1 просто забирає коня на g4 даром!',
            ru: 'Без 6...Сg7 белые дают шах 7. Сb5+!, связывая слона на d7, и ферзь с d1 спокойно забирает коня на g4 бесплатно!',
          },
        },
        explanation: {
          en: 'Aha! You dodged the trap — and White immediately got careless with 7. Qd2?, skipping 7. f3! NOW the spring is loaded: punish White right on the board with the knight!',
          uk: 'Ага! Ти не попався — і білі одразу помилилися ходом 7. Фd2?, забувши 7. f3! Ось ТЕПЕР час стрибати конем прямо на дошці!',
          ru: 'Вот оно! Ты не попался — а белые тут же поспешили и зевнули 7. Фd2?, забыв защитить поле g4 ходом 7. f3! Вот ТЕПЕРЬ пружина сработала — прыгай конём прямо на доске!',
        },
      },
      {
        kind: 'move_challenge',
        chapter: {
          en: 'Trap 1 of 5 · The e3 Bait & g4 Counter-Trap',
          uk: 'Пастка 1 з 5 · Приманка на e3 і контрпастка на g4',
          ru: 'Ловушка 1 из 5 · Приманка на e3 и контрловушка на g4',
        },
        title: {
          en: 'Step 2: Spring the g4 knight jump!',
          uk: 'Крок 2: Стрибок коня на g4!',
          ru: 'Шаг 2: Вот теперь конь прыгает на g4!',
        },
        prompt: {
          en: 'White just blundered 7. Qd2? without guarding g4. Now jump your knight to harass the dark-squared bishop — this time 8. Bb5+ won’t save White!',
          uk: 'Білі щойно зівнули 7. Фd2? без захисту g4. Тепер стрибай конем на слона e3 — цього разу 8. Сb5+ білих не врятує!',
          ru: 'Белые только что зевнули 7. Фd2?, не прикрыв поле g4. Теперь прыгай конём на слона e3 — на этот раз 8. Сb5+ их не спасёт!',
        },
        voiceByCoach: {
          borg: {
            en: 'NOW jump knight g4! White forgot f3 — go hunt that e3 bishop!',
            uk: 'ТЕПЕР стрибай конем на g4! Білі забули f3 — полюй на слона e3!',
            ru: 'ВОТ ТЕПЕРЬ прыгай конём на g4! Белые забыли f3 — сноси слона e3!',
          },
          lera: {
            en: 'White left g4 wide open with 7. Qd2?! Leap in with the knight right now!',
            uk: 'Білі кинули поле g4 ходом 7. Фd2?! Стрибай конем прямо зараз!',
            ru: 'Белые бросили g4 ходом 7. Фd2?! Прыгай конём прямо сейчас!',
          },
          flencher: {
            en: 'White skipped 7. f3 and rushed 7. Qd2?. Jump to g4 and make them pay.',
            uk: 'Білі забули 7. f3 і шльопнули 7. Фd2?. Стрибай на g4 і карай.',
            ru: 'Белые пропустили 7. f3 и шлёпнули 7. Фd2?. Прыгай на g4 — наказывай!',
          },
        },
        moves: ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'g6', 'Be3', 'Bg7', 'Qd2'],
        animateFromPly: 13,
        acceptedSans: ['Ng4'],
        afterSolveSans: ['Bb5+'],
        solvedRating: 'great',
        solvedArrows: [{ from: 'g4', to: 'e3', tone: 'green' }],
        explanation: {
          en: '7...Ng4! White desperately tries the SAME 8. Bb5+ check — but notice White’s queen is on d2 now, NOT d1! Block cleanly on the board and finish the tactic.',
          uk: '7...Кg4! Білі у відчаї пробують той самий шах 8. Сb5+ — але їхній ферзь уже на d2, а не d1! Закривайся слоном і доводь тактику до кінця.',
          ru: '7...Кg4! Белые в панике пробуют тот же шах 8. Сb5+ — но их ферзь уже ушёл с d1 на d2 и НЕ бьёт коня g4! Закрывайся слоном прямо на доске.',
        },
      },
      {
        kind: 'move_challenge',
        chapter: {
          en: 'Trap 1 of 5 · The e3 Bait & g4 Counter-Trap',
          uk: 'Пастка 1 з 5 · Приманка на e3 і контрпастка на g4',
          ru: 'Ловушка 1 из 5 · Приманка на e3 и контрловушка на g4',
        },
        title: {
          en: 'Step 3: Neutralize the check and win the bishop pair',
          uk: 'Крок 3: Нейтралізуй шах і забери слона e3',
          ru: 'Шаг 3: Закройся от шаха и выиграй слона e3',
        },
        prompt: {
          en: 'Block the 8. Bb5+ check! After the bishop trade, your queen recaptures on d7 defending g4 — leaving White’s critical e3-bishop completely doomed.',
          uk: 'Закрийся від шаху 8. Сb5+! Після розміну слонів твій ферзь візьме на d7, захищаючи коня g4 — і головний слон білих на e3 приречений.',
          ru: 'Закройся от шаха 8. Сb5+! После размена твой ферзь встанет на d7, прикроет коня g4 — и главный атакующий слон белых на e3 неизбежно падёт.',
        },
        moves: ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'g6', 'Be3', 'Bg7', 'Qd2', 'Ng4', 'Bb5+'],
        animateFromPly: 15,
        acceptedSans: ['Bd7'],
        afterSolveSans: ['Bxd7+', 'Qxd7'],
        solvedArrows: [
          { from: 'g4', to: 'e3', tone: 'green' },
          { from: 'd7', to: 'g4', tone: 'blue' },
        ],
        explanation: {
          en: 'BOOM! Now you feel the exact difference: on move 6, White’s queen on d1 punished 6...Ng4?? after 7. Bb5+. On move 7, White’s queen left d1 for d2, so 7...Ng4! 8. Bb5+ Bd7 9. Bxd7+ Qxd7 wins the dark-squared bishop and ruins White’s Yugoslav Attack!',
          uk: 'ОСЬ У ЧОМУ РІЗНИЦЯ! На 6-му ході білий ферзь із d1 бив коня на g4. А після 7. Фd2? ферзь покинув лінію — і 7...Кg4! 8. Сb5+ Сd7 9. Сxd7+ Фxd7 гарантовано знімає головного слона e3!',
          ru: 'Вот вся механика на ладони! На 6-м ходу ферзь белых с d1 бесплатно забирал коня g4 после 7. Сb5+. А на 7-м ходу после 7. Фd2? ферзь ушёл с d1 — твоё 7...Кg4! и 8...Сd7 гарантированно срубают главного слона e3 и убивают Югославскую атаку!',
        },
        takeaway: {
          en: 'Never jump 6...Ng4?? while White’s queen still guards g4 from d1. Play 6...Bg7 first — and IMMEDIATELY punish 7. Qd2? with 7...Ng4!.',
          uk: 'Ніколи не стрибай 6...Кg4??, поки білий ферзь стоїть на d1. Спочатку 6...Сg7 — і миттєво карай 7. Фd2? ходом 7...Кg4!.',
          ru: 'Запомни геометрию: пока белый ферзь стоит на d1 — 6...Кg4?? зевок под 7. Сb5+. Как только он ушёл на d2 без 7. f3 — 7...Кg4! сразу выигрывает слона e3.',
        },
      },

      // =========================================================================
      // TRAP 2 (2 chained moves): 11. h4? -> 11...Nxd4! -> 12. Bxd4 -> 12...Rxc4!
      // =========================================================================
      {
        kind: 'move_challenge',
        chapter: {
          en: 'Trap 2 of 5 · C-File X-Ray on c4',
          uk: 'Пастка 2 з 5 · Рентген лінії c на слона c4',
          ru: 'Ловушка 2 из 5 · Рентген линии c на слона c4',
        },
        title: {
          en: 'Step 1: Remove the defender of c4',
          uk: 'Крок 1: Знищ захисника слона c4',
          ru: 'Шаг 1: Сними защитника слона c4',
        },
        prompt: {
          en: 'Classic 1800-level blunder! Your c8-rook X-rays c4, and White rushed 11. h4? instead of retreating 11. Bb3. Start the combination to win a clean piece!',
          uk: 'Класичний зевок навіть на 1800 Elo! Твоя тура з c8 тримає рентген на c4, а білі полізли 11. h4? замість 11. Сb3. Починай комбінацію на виграш фігури!',
          ru: 'Классический клубный зевок даже на 1800 Elo! Твоя ладья с c8 просвечивает слона c4, а белые увлеклись атакой 11. h4?, забыв 11. Сb3. Начинай комбинацию на выигрыш фигуры!',
        },
        voiceByCoach: {
          borg: {
            en: 'White forgot hide bishop c4! Smash d4 horse FIRST — then watch c4 drop!',
            uk: 'Білі забули сховати слона c4! Спершу рубай коня на d4!',
            ru: 'Белые забыли спрятать слона c4! Сначала руби коня на d4 — и слон повиснет!',
          },
          lera: {
            en: 'Free bishop alert! White forgot 11. Bb3 — remove the d4-knight first to expose c4!',
            uk: 'Оп, безкоштовний слон! Знімай коня d4, щоб оголити c4!',
            ru: 'Оп, бесплатный слон! Белые забыли 11. Сb3 — сними коня d4, чтобы открыть ладью на c4!',
          },
          flencher: {
            en: 'White forgot 11. Bb3 and blundered a full piece to your c8-rook X-ray. Start with d4.',
            uk: 'Білі забули 11. Сb3 і зівнули фігуру під рентген. Починай із d4.',
            ru: 'Белые забыли 11. Сb3 и подставили слона под рентген с c8. Снимай защитника на d4.',
          },
        },
        moves: ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'g6', 'Be3', 'Bg7', 'f3', 'O-O', 'Qd2', 'Nc6', 'Bc4', 'Bd7', 'O-O-O', 'Rc8', 'h4'],
        animateFromPly: 19,
        acceptedSans: ['Nxd4'],
        afterSolveSans: ['Bxd4'],
        solvedRating: 'great',
        solvedArrows: [{ from: 'c8', to: 'c4', tone: 'green' }],
        explanation: {
          en: '11...Nxd4! White recaptured 12. Bxd4, blocking their own queen from defending c4. Now finish it yourself on the board!',
          uk: '11...Кxd4! Білі побили 12. Сxd4, перекривши власного ферзя. Забирай фігуру сам прямо на дошці!',
          ru: '11...Кxd4! Белые отбили 12. Сxd4 и сами перекрыли своего ферзя — теперь слон c4 вообще без защиты. Добивай прямо на доске!',
        },
      },
      {
        kind: 'move_challenge',
        chapter: {
          en: 'Trap 2 of 5 · C-File X-Ray on c4',
          uk: 'Пастка 2 з 5 · Рентген лінії c на слона c4',
          ru: 'Ловушка 2 из 5 · Рентген линии c на слона c4',
        },
        title: {
          en: 'Step 2: Scoop up the hanging bishop!',
          uk: 'Крок 2: Забери висячого слона!',
          ru: 'Шаг 2: Забери висячего слона!',
        },
        prompt: {
          en: 'White’s bishop on d4 just cut off the queen’s defense of c4. Take the free piece!',
          uk: 'Слон на d4 перекрив ферзя — забирай беззахисного слона на c4!',
          ru: 'Слон на d4 перекрыл защиту ферзя — забирай бесплатного слона на c4!',
        },
        moves: ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'g6', 'Be3', 'Bg7', 'f3', 'O-O', 'Qd2', 'Nc6', 'Bc4', 'Bd7', 'O-O-O', 'Rc8', 'h4', 'Nxd4', 'Bxd4'],
        animateFromPly: 23,
        acceptedSans: ['Rxc4'],
        solvedRating: 'brilliant',
        solvedArrows: [{ from: 'c4', to: 'd4', tone: 'green' }],
        explanation: {
          en: '12...Rxc4! A clean extra piece on move 12. That is why White is FORCED to spend move 11 retreating 11. Bb3 against your ...Rc8!',
          uk: '12...Тxc4! Чиста зайва фігура на 12-му ході. Саме тому 11. Сb3 для білих обов’язкове!',
          ru: '12...Лxc4! Чистая лишняя фигура уже на 12-м ходу. Вот почему твой ход 10...Лc8 заставляет белых тратить целый темп на 11. Сb3!',
        },
        takeaway: {
          en: 'Any time White plays 9. Bc4 and leaves the bishop on c4 after 10...Rc8 (pushing 11. h4? or 11. g4?), 11...Nxd4! 12. Bxd4 Rxc4! wins a piece on the spot.',
          uk: 'Щоразу, коли білі після 10...Тc8 забувають 11. Сb3 — бий 11...Кxd4! і 12...Тxc4!.',
          ru: 'Каждый раз, когда белые после 10...Лc8 забывают 11. Сb3 и рвутся 11. h4? или 11. g4? — сразу руби 11...Кxd4! и 12...Лxc4!.',
        },
      },

      // =========================================================================
      // TRAP 3 (4 chained moves): 11. Kb1? -> 11...Nxd4! -> 12. Qxd4 -> 12...Ng4! -> 13. Qd3 -> 13...Nxe3! -> 14. Qxe3 -> 14...Rxc4!
      // =========================================================================
      {
        kind: 'move_challenge',
        chapter: {
          en: 'Trap 3 of 5 · Queen Overload on the C-File',
          uk: 'Пастка 3 з 5 · Перевантаження ферзя на лінії c',
          ru: 'Ловушка 3 из 5 · Перегрузка ферзя на линии c',
        },
        title: {
          en: 'Step 1: Force White’s queen to d4',
          uk: 'Крок 1: Замани білого ферзя на d4',
          ru: 'Шаг 1: Замани белого ферзя на d4',
        },
        prompt: {
          en: 'Now suppose White realizes 12. Bxd4 loses c4, so after 11. Kb1? they plan to recapture with the QUEEN (12. Qxd4) to stay defending c4. Trade on d4 anyway — you have a killer follow-up!',
          uk: 'Тепер білі зіграли 11. Крb1?, плануючи на 11...Кxd4 побити ФЕРЗЕМ (12. Фxd4) і втримати слона c4. Усе одно бий на d4 — у тебе є убивче продовження!',
          ru: 'А если белые сыграли 11. Крb1?, рассчитывая на 11...Кxd4 ответить ФЕРЗЁМ (12. Фxd4), чтобы удержать слона c4? Всё равно бей на d4 — сейчас увидишь перегрузку ферзя!',
        },
        voiceByCoach: {
          borg: {
            en: 'White think queen can guard c4! Smash d4 horse anyway — queen gets overloaded!',
            uk: 'Білі думають, що ферзь утримає c4! Бий на d4 — зараз перевантажимо ферзя!',
            ru: 'Белые думают, что ферзь удержит c4! Бей на d4 — сейчас его перегрузим!',
          },
          lera: {
            en: '11. Kb1? is the #1 club blunder against Dragon! Take on d4 first — forcing the queen out into the open!',
            uk: '11. Крb1? — головна помилка на 1500–2000! Бий на d4 і витягуй ферзя в центр!',
            ru: '11. Крb1? — любимый зевок на 1500–2000! Бей на d4 и вытаскивай ферзя под вскрытый удар!',
          },
          flencher: {
            en: 'White thought 11. Kb1? was clever because 12. Qxd4 holds c4. Take on d4 and expose that delusion.',
            uk: 'Білі подумали, що 12. Фxd4 тримає c4. Бий на d4 і зруйнуй цю ілюзію.',
            ru: 'Белые решили, что 12. Фxd4 удержит c4. Бей на d4 — сейчас сломаем эту иллюзию.',
          },
        },
        moves: ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'g6', 'Be3', 'Bg7', 'f3', 'O-O', 'Qd2', 'Nc6', 'Bc4', 'Bd7', 'O-O-O', 'Rc8', 'Kb1'],
        animateFromPly: 19,
        acceptedSans: ['Nxd4'],
        afterSolveSans: ['Qxd4'],
        solvedArrows: [{ from: 'g7', to: 'd4', tone: 'blue' }],
        explanation: {
          en: 'White took 12. Qxd4 to stay guarding c4. Look at your f6-knight + g7-bishop battery: unleash the discovered attack right on the board!',
          uk: 'Білі побили 12. Фxd4, тримаючи c4. Дивись на батарею f6 + g7 — роби відкритий удар прямо на дошці!',
          ru: 'Белые побили 12. Фxd4, чтобы держать c4. Посмотри на батарею коня f6 и слона g7 — делай вскрытый удар прямо на доске!',
        },
      },
      {
        kind: 'move_challenge',
        chapter: {
          en: 'Trap 3 of 5 · Queen Overload on the C-File',
          uk: 'Пастка 3 з 5 · Перевантаження ферзя на лінії c',
          ru: 'Ловушка 3 из 5 · Перегрузка ферзя на линии c',
        },
        title: {
          en: 'Step 2: Discovered attack with the knight!',
          uk: 'Крок 2: Відкритий удар конем!',
          ru: 'Шаг 2: Вскрытый удар конём!',
        },
        prompt: {
          en: 'White’s queen is tied to c4. Jump your f6-knight to attack the queen AND the e3-bishop while uncovering your Dragon bishop onto d4!',
          uk: 'Ферзь білих прив’язаний до c4. Стрибай конем із f6, атакуючи слона e3 і відкриваючи слона g7 на ферзя d4!',
          ru: 'Белый ферзь привязан к c4. Прыгай конём с f6, атакуя слона e3 и одновременно открывая слона g7 прямо на ферзя d4!',
        },
        moves: ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'g6', 'Be3', 'Bg7', 'f3', 'O-O', 'Qd2', 'Nc6', 'Bc4', 'Bd7', 'O-O-O', 'Rc8', 'Kb1', 'Nxd4', 'Qxd4'],
        animateFromPly: 23,
        acceptedSans: ['Ng4'],
        afterSolveSans: ['Qd3'],
        solvedRating: 'brilliant',
        solvedArrows: [
          { from: 'g4', to: 'e3', tone: 'green' },
          { from: 'g7', to: 'd4', tone: 'orange' },
        ],
        explanation: {
          en: '12...Ng4!! White retreated 13. Qd3 desperately clinging to c4 — now DEFLECT the queen off the c4-bishop!',
          uk: '12...Кg4!! Білі відступили 13. Фd3, чіпляючись за c4 — тепер відволікай ферзя!',
          ru: '12...Кg4!! Ферзь отступил на d3, из последних сил держа слона c4 — теперь отвлеки его!',
        },
      },
      {
        kind: 'move_challenge',
        chapter: {
          en: 'Trap 3 of 5 · Queen Overload on the C-File',
          uk: 'Пастка 3 з 5 · Перевантаження ферзя на лінії c',
          ru: 'Ловушка 3 из 5 · Перегрузка ферзя на линии c',
        },
        title: {
          en: 'Step 3: Deflect the overloaded queen!',
          uk: 'Крок 3: Відволікай перевантаженого ферзя!',
          ru: 'Шаг 3: Отвлеки перегруженного ферзя!',
        },
        prompt: {
          en: 'Capture on e3! White’s queen is forced to recapture, abandoning the c4-bishop.',
          uk: 'Бий на e3! Білий ферзь змушений забрати коня і кинути слона c4.',
          ru: 'Бей слона на e3! Белый ферзь вынужден брать коня, бросая слона c4.',
        },
        moves: ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'g6', 'Be3', 'Bg7', 'f3', 'O-O', 'Qd2', 'Nc6', 'Bc4', 'Bd7', 'O-O-O', 'Rc8', 'Kb1', 'Nxd4', 'Qxd4', 'Ng4', 'Qd3'],
        animateFromPly: 25,
        acceptedSans: ['Nxe3'],
        afterSolveSans: ['Qxe3'],
        solvedArrows: [{ from: 'c8', to: 'c4', tone: 'green' }],
        explanation: {
          en: '13...Nxe3! The queen was dragged off c4 — scoop up your prize on the board!',
          uk: '13...Кxe3! Ферзя зірвано з захисту c4 — забирай приз!',
          ru: '13...Кxe3! Ферзь оторван от c4 — забирай фигуру!',
        },
      },
      {
        kind: 'move_challenge',
        chapter: {
          en: 'Trap 3 of 5 · Queen Overload on the C-File',
          uk: 'Пастка 3 з 5 · Перевантаження ферзя на лінії c',
          ru: 'Ловушка 3 из 5 · Перегрузка ферзя на линии c',
        },
        title: {
          en: 'Step 4: Collect the extra bishop!',
          uk: 'Крок 4: Забери зайвого слона!',
          ru: 'Шаг 4: Забери лишнего слона!',
        },
        prompt: {
          en: 'Finish the combination — capture the undefended bishop on c4!',
          uk: 'Заверши комбінацію — забери беззахисного слона на c4!',
          ru: 'Заверши комбинацию — забери беззащитного слона на c4!',
        },
        moves: ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'g6', 'Be3', 'Bg7', 'f3', 'O-O', 'Qd2', 'Nc6', 'Bc4', 'Bd7', 'O-O-O', 'Rc8', 'Kb1', 'Nxd4', 'Qxd4', 'Ng4', 'Qd3', 'Nxe3', 'Qxe3'],
        animateFromPly: 27,
        acceptedSans: ['Rxc4'],
        solvedRating: 'brilliant',
        solvedArrows: [{ from: 'c4', to: 'c3', tone: 'green' }],
        explanation: {
          en: '14...Rxc4! Four surgical moves in a row and you are a clean piece up by move 14! You will win dozens of real games with this exact overload.',
          uk: '14...Тxc4! Чотири точні ходи поспіль — і в тебе чиста зайва фігура до 14-го ходу!',
          ru: '14...Лxc4! Четыре точных удара подряд — и на 14-м ходу ты с чистой лишней фигурой. Этим приёмом ты выиграешь десятки реальных партий!',
        },
        takeaway: {
          en: 'Against 11. Kb1? (when White forgets 11. Bb3), remember the 4-move overload: 11...Nxd4! 12. Qxd4 Ng4! 13. Qd3 Nxe3! 14. Qxe3 Rxc4!.',
          uk: 'Проти 11. Крb1? пам’ятай 4-ходову комбінацію: 11...Кxd4! 12. Фxd4 Кg4! 13. Фd3 Кxe3! 14. Фxe3 Тxc4!.',
          ru: 'Против 11. Крb1? помни 4-ходовую перегрузку ферзя: 11...Кxd4! 12. Фxd4 Кg4! 13. Фd3 Кxe3! 14. Фxe3 Лxc4!.',
        },
      },

      // =========================================================================
      // TRAP 4 (2 chained moves): Set the bait 13...Qc7! -> White falls for 14. Qxa8? -> 14...Bf5!!
      // =========================================================================
      {
        kind: 'move_challenge',
        chapter: {
          en: 'Trap 4 of 5 · The Poisoned Corner Rook',
          uk: 'Пастка 4 з 5 · Отруєна тура в кутку',
          ru: 'Ловушка 4 из 5 · Отравленная ладья в углу',
        },
        title: {
          en: 'Step 1: Set the poisoned-rook bait!',
          uk: 'Крок 1: Постав приманку отруєної тури!',
          ru: 'Шаг 1: Подставь отравленную ладью!',
        },
        prompt: {
          en: 'White skipped 9. Bc4, you smashed the center with 9...d5!, and now White grabbed 13. Qxd5 attacking your rook on a8. DO NOT passively save the rook — aim your queen at c2 to bait 14. Qxa8?!',
          uk: 'Білі пропустили 9. Сc4, ти пробив центр 9...d5!, і білі побили 13. Фxd5, атакувавши туру a8. НЕ рятуй туру пасивно — постав ферзя на лінію c із прицілом на c2, заманюючи 14. Фxa8?!',
          ru: 'Белые пропустили 9. Сc4, ты вскрыл центр 9...d5!, и сейчас 13. Фxd5 атакует твою ладью a8. НЕ спасай ладью пассивно — поставь ферзя на вертикаль c с прицелом на c2, заманивая белых на 14. Фxa8?!',
        },
        voiceByCoach: {
          borg: {
            en: 'Don’t hide rook! Put Black queen on c7 aiming at c2 — bait greedy White queen into a8 trap!',
            uk: 'Не ховай туру! Став ферзя на c7 з прицілом на c2 — заманюй жадібного ферзя на a8!',
            ru: 'Не прячь башню! Ставь ферзя на c7 с прицелом на c2 — пусть жадный белый ферзь клюнет на a8!',
          },
          lera: {
            en: 'White attacks your a8-rook — let them take it! Slide your queen to c7 eyeing c2 to set the famous trap!',
            uk: 'Білі напали на туру a8 — віддай її! Став ферзя на c7 під приціл c2 — ставимо знамениту пастку!',
            ru: 'Белые напали на ладью a8 — подставь её! Ставь ферзя на c7 с прицелом на c2 — ставим знаменитый капкан!',
          },
          flencher: {
            en: 'Leave the a8-rook hanging on purpose. Put your queen on c7 eyeing c2 — let’s see if White is greedy enough to take it.',
            uk: 'Залиш туру a8 висіти навмисно. Ферзя на c7 — перевіримо жадібність білих.',
            ru: 'Оставь ладью a8 висеть специально. Ставь ферзя на c7 с прицелом на c2 — проверим белых на жадность.',
          },
        },
        moves: ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'g6', 'Be3', 'Bg7', 'f3', 'O-O', 'Qd2', 'Nc6', 'O-O-O', 'd5', 'Nxc6', 'bxc6', 'exd5', 'Nxd5', 'Nxd5', 'cxd5', 'Qxd5'],
        animateFromPly: 23,
        acceptedSans: ['Qc7'],
        afterSolveSans: ['Qxa8'],
        solvedRating: 'great',
        solvedArrows: [{ from: 'c7', to: 'c2', tone: 'blue' }],
        explanation: {
          en: 'HOOK, LINE, AND SINKER! White greedily snapped 14. Qxa8?, abandoning their king on c1! Snap the trap shut right now on the board!',
          uk: 'КЛЮНУЛИ! Білі жадібно забрали 14. Фxa8?, кинувши короля! Захлопуй капкан прямо на дошці!',
          ru: 'КЛЮНУЛИ! Белые жадно схватили 14. Фxa8?, бросив своего короля на c1! Захлопывай капкан прямо на доске!',
        },
      },
      {
        kind: 'move_challenge',
        chapter: {
          en: 'Trap 4 of 5 · The Poisoned Corner Rook',
          uk: 'Пастка 4 з 5 · Отруєна тура в кутку',
          ru: 'Ловушка 4 из 5 · Отравленная ладья в углу',
        },
        title: {
          en: 'Step 2: Threaten unstoppable mate on c2!',
          uk: 'Крок 2: Неотразима загроза мату на c2!',
          ru: 'Шаг 2: Неотразимая угроза мата на c2!',
        },
        prompt: {
          en: 'White’s queen is stranded on a8! Develop your light-squared bishop to create an unstoppable mate threat on c2 — winning White’s queen!',
          uk: 'Ферзь білих застряг на a8! Виведи білопольного слона з невідворотною загрозою мату на c2 — білі змушені віддати ферзя!',
          ru: 'Ферзь белых заперт на a8! Выведи белопольного слона с неотразимым матом на c2 — белым придётся сразу отдать ферзя!',
        },
        moves: ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'g6', 'Be3', 'Bg7', 'f3', 'O-O', 'Qd2', 'Nc6', 'O-O-O', 'd5', 'Nxc6', 'bxc6', 'exd5', 'Nxd5', 'Nxd5', 'cxd5', 'Qxd5', 'Qc7', 'Qxa8'],
        animateFromPly: 27,
        acceptedSans: ['Bf5'],
        afterSolveSans: ['Qxf8+', 'Kxf8'],
        solvedRating: 'brilliant',
        solvedArrows: [
          { from: 'f5', to: 'c2', tone: 'green' },
          { from: 'c7', to: 'c2', tone: 'orange' },
        ],
        proof: {
          label: {
            en: 'What if White tries to block c2 with the bishop?',
            uk: 'А якщо білі спробують перекрити c2 слоном?',
            ru: 'А если белые попробуют перекрыть c2 слоном?',
          },
          baseMoves: ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'g6', 'Be3', 'Bg7', 'f3', 'O-O', 'Qd2', 'Nc6', 'O-O-O', 'd5', 'Nxc6', 'bxc6', 'exd5', 'Nxd5', 'Nxd5', 'cxd5', 'Qxd5', 'Qc7', 'Qxa8', 'Bf5'],
          demoMoves: ['Bc4', 'Qxc4', 'Rd2', 'Rxa8'],
          arrows: [
            { from: 'c4', to: 'c2', tone: 'orange' },
            { from: 'a8', to: 'a1', tone: 'green' },
          ],
          caption: {
            en: 'If White tries 15. Bc4 to cover c2, 15...Qxc4 still threatens mate on c2 AND traps White’s queen on a8 — after 16. Rd2 Rxa8 Black is a full queen ahead!',
            uk: 'На 15. Сc4 чорні б’ють 15...Фxc4 — мат на c2 усе одно загрожує, а ферзь на a8 у пастці після 16. Тd2 Тxa8!',
            ru: 'На 15. Сc4 чёрные бьют 15...Фxc4 — мат на c2 всё равно висит, белые вынуждены 16. Лd2, и 16...Лxa8 оставляет их без ферзя!',
          },
        },
        explanation: {
          en: '14...Bf5!! Threatening mate on c2 while trapping White’s queen on a8! White’s only move to survive is giving up their queen with 15. Qxf8+ Kxf8 — one of the nastiest traps in Sicilian history.',
          uk: '14...Сf5!! Мат на c2 + поїмка ферзя на a8! Єдиний спосіб вижити — одразу віддати ферзя 15. Фxf8+ Крxf8.',
          ru: '14...Сf5!! Неотразимый мат на c2 плюс поимка ферзя на a8! Единственный способ не получить мат — сразу отдать ферзя 15. Фxf8+ Крxf8. Классика Сицилианки!',
        },
        takeaway: {
          en: 'After 9. O-O-O d5! and 13. Qxd5, never panic about the a8-rook: 13...Qc7! baits 14. Qxa8? Bf5!! winning White’s queen.',
          uk: 'Після 9. 0-0-0 d5! і 13. Фxd5 не рятуй туру a8 — 13...Фc7! заманює у смертельну пастку 14. Фxa8? Сf5!!.',
          ru: 'После 9. 0-0-0 d5! и 13. Фxd5 не спасаем ладью: 13...Фc7! заманивает белых на 14. Фxa8? Сf5!! с выигрышем ферзя.',
        },
      },

      // =========================================================================
      // TRAP 5 (4 chained moves): Levenfish 6. f4 -> 6...Nc6! -> 7. Nxc6 bxc6 8. e5 -> 8...Nd7! -> 9. exd6 exd6 10. Be3 -> 10...Be7! -> 11. Qd2 -> 11...d5!
      // =========================================================================
      {
        kind: 'move_challenge',
        chapter: {
          en: 'Trap 5 of 5 · Double Trap in the Levenfish Attack',
          uk: 'Пастка 5 з 5 · Подвійна пастка в Атаці Левенфіша',
          ru: 'Ловушка 5 из 5 · Двойная ловушка в Атаке Левенфиша',
        },
        title: {
          en: 'Step 1: Stop the central breakthrough first',
          uk: 'Крок 1: Зупини прорив у центрі замість автопілоту',
          ru: 'Шаг 1: Останови прорыв по центру вместо автопилота',
        },
        prompt: {
          en: 'White surprised you with 6. f4 (Levenfish Attack)! Playing 6...Bg7? on autopilot gets smashed by 7. e5 dxe5 8. fxe5 Ng4 9. Bb5+ Kf8 10. Ne6+!! (royal fork). Fight for e5 FIRST!',
          uk: 'Білі здивували 6. f4 (Атака Левенфіша)! Автопілот 6...Сg7? розвалюється після 7. e5 dxe5 8. fxe5 Кg4 9. Сb5+ Крf8 10. Кe6+!!. Спочатку візьми під контроль e5!',
          ru: 'Белые удивили ходом 6. f4 (Атака Левенфиша)! Если на автопилоте пойти 6...Сg7?, получишь разгром 7. e5 dxe5 8. fxe5 Кg4 9. Сb5+ Крf8 10. Кe6+!! (вилка на короля и ферзя). Сначала возьми под контроль e5!',
        },
        voiceByCoach: {
          borg: {
            en: 'WATCH OUT! 6. f4 wants smash center! Don’t autopilot 6...Bg7? — bring c6-knight fight e5 right now!',
            uk: 'ОБЕРЕЖНО! 6. f4 хоче пробити центр! Не грай 6...Сg7? — виводь коня на c6!',
            ru: 'ОСТОРОЖНО! 6. f4 готовит таран e5! Не играй на автопилоте 6...Сg7? — бери e5 под контроль конём!',
          },
          lera: {
            en: 'Whoa, Levenfish 6. f4! Skip 6...Bg7? or you walk into a brutal e5 tactic. Develop the knight to lock down e5!',
            uk: 'Ого, Левенфіш 6. f4! Не став 6...Сg7?, інакше e5 рознесе центр — виводь коня на c6!',
            ru: 'Ого, Атака Левенфиша 6. f4! Не ставь 6...Сg7?, иначе e5 снесёт центр — сначала конь на c6!',
          },
          flencher: {
            en: '6. f4 — the autopilot detector. Snap 6...Bg7? and you get blown off the board by 10. Ne6+!!. Clamp down on e5!',
            uk: '6. f4 — тест на автопілот. Зіграєш 6...Сg7? — отримаєш 10. Кe6+!!. Бери e5 під контроль!',
            ru: '6. f4 — проверка на автопилот. Шлёпнешь 6...Сg7? — получишь 10. Кe6+!!. Включай мозг и бери под контроль e5!',
          },
        },
        moves: ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'g6', 'f4'],
        animateFromPly: 9,
        acceptedSans: ['Nc6'],
        afterSolveSans: ['Nxc6', 'bxc6', 'e5'],
        solvedArrows: [{ from: 'c6', to: 'e5', tone: 'green' }],
        proof: {
          label: {
            en: 'Show the royal fork if you autopilot the bishop',
            uk: 'Показати вилку, якщо зіграти слоном на автопілоті',
            ru: 'Показать вилку на короля и ферзя при игре на автопилоте',
          },
          baseMoves: ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'g6', 'f4'],
          demoMoves: ['Bg7', 'e5', 'dxe5', 'fxe5', 'Ng4', 'Bb5+', 'Kf8', 'Ne6+'],
          arrows: [
            { from: 'e6', to: 'd8', tone: 'orange' },
            { from: 'e6', to: 'f8', tone: 'orange' },
          ],
          caption: {
            en: 'After 6...Bg7? White blasts open the center and lands 10. Ne6+!! — a devastating fork with a discovered attack on your queen!',
            uk: 'Після 6...Сg7? білі розривають центр і ставлять 10. Кe6+!! — смертельну вилку з відкритим нападом на ферзя!',
            ru: 'После 6...Сg7? белые вскрывают центр и добивают ударом 10. Кe6+!! — вилкой с вскрытым нападением на ферзя!',
          },
        },
        explanation: {
          en: '6...Nc6! White traded 7. Nxc6 bxc6 and STILL pushed 8. e5. Don’t open lines for White by taking on e5 — retreat your knight cleanly right on the board!',
          uk: '6...Кc6! Білі помінялись 7. Кxc6 bxc6 і все одно штовхнули 8. e5. Не бий на e5 — відступи конем прямо на дошці!',
          ru: '6...Кc6! Белые разменялись 7. Кxc6 bxc6 и всё равно двинули 8. e5. Не вскрывай центр взятием — аккуратно отведи коня прямо на доске!',
        },
      },
      {
        kind: 'move_challenge',
        chapter: {
          en: 'Trap 5 of 5 · Double Trap in the Levenfish Attack',
          uk: 'Пастка 5 з 5 · Подвійна пастка в Атаці Левенфіша',
          ru: 'Ловушка 5 из 5 · Двойная ловушка в Атаке Левенфиша',
        },
        title: {
          en: 'Step 2: Keep the center intact',
          uk: 'Крок 2: Збережи центр цілим',
          ru: 'Шаг 2: Сохрани центр целым',
        },
        prompt: {
          en: 'Drop your f6-knight back to d7 (do NOT play 8...dxe5? which opens the d-file for White’s queen!).',
          uk: 'Відведи коня з f6 на d7 (НЕ бий 8...dxe5?, щоб не відкривати лінію d білому ферзю!).',
          ru: 'Отведи коня с f6 на d7 (не бей 8...dxe5?, чтобы не дарить белому ферзю открытую линию d!).',
        },
        moves: ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'g6', 'f4', 'Nc6', 'Nxc6', 'bxc6', 'e5'],
        animateFromPly: 15,
        acceptedSans: ['Nd7'],
        afterSolveSans: ['exd6', 'exd6', 'Be3'],
        explanation: {
          en: '8...Nd7! After 9. exd6 exd6 10. Be3 comes the SECOND Levenfish trap! Putting your bishop on g7 now hangs d6 — choose the safer square on the board!',
          uk: '8...Кd7! Після 9. exd6 exd6 10. Сe3 чекає ДРУГА пастка: 10...Сg7? зараз зіває пішака d6 — виведи слона надійніше!',
          ru: '8...Кd7! После 9. exd6 exd6 10. Сe3 ждёт ВТОРАЯ ловушка: если сейчас по привычке поставить слона на g7, белые с темпом нападут на d6 (Фd4)! Выбери надёжное поле для слона.',
        },
      },
      {
        kind: 'move_challenge',
        chapter: {
          en: 'Trap 5 of 5 · Double Trap in the Levenfish Attack',
          uk: 'Пастка 5 з 5 · Подвійна пастка в Атаці Левенфіша',
          ru: 'Ловушка 5 из 5 · Двойная ловушка в Атаке Левенфиша',
        },
        title: {
          en: 'Step 3: Dodge the second trap — don’t fianchetto yet!',
          uk: 'Крок 3: Обійди другу пастку — не став слона на g7!',
          ru: 'Шаг 3: Обойди вторую ловушку — не ставь слона на g7!',
        },
        prompt: {
          en: 'Watch out! 10...Bg7? lets White invade Qd4 hitting both g7 and d6. Develop the dark-squared bishop calmly to e7 instead!',
          uk: 'Обережно! 10...Сg7? пропускає Фd4 з подвійним ударом на g7 і d6. Розвинь слона на e7!',
          ru: 'Осторожно! 10...Сg7? нарывается на Фd4 с двойным ударом по g7 и d6. Поставь слона скромно и надёжно — на e7!',
        },
        moves: ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'g6', 'f4', 'Nc6', 'Nxc6', 'bxc6', 'e5', 'Nd7', 'exd6', 'exd6', 'Be3'],
        animateFromPly: 19,
        acceptedSans: ['Be7'],
        afterSolveSans: ['Qd2'],
        explanation: {
          en: '10...Be7! White played 11. Qd2 eyeing long castling — now take over the entire center with one bold pawn push!',
          uk: '10...Сe7! Білі зіграли 11. Фd2 — тепер перехоплюй центр рішучим просуванням пішака!',
          ru: '10...Сe7! Белые сыграли 11. Фd2 — теперь захватывай весь центр одним сильным ходом пешки!',
        },
      },
      {
        kind: 'move_challenge',
        chapter: {
          en: 'Trap 5 of 5 · Double Trap in the Levenfish Attack',
          uk: 'Пастка 5 з 5 · Подвійна пастка в Атаці Левенфіша',
          ru: 'Ловушка 5 из 5 · Двойная ловушка в Атаке Левенфиша',
        },
        title: {
          en: 'Step 4: Seize the center!',
          uk: 'Крок 4: Захопи центр!',
          ru: 'Шаг 4: Захвати центр!',
        },
        prompt: {
          en: 'Push your d-pawn forward before castling — freeing your bishop and claiming a dominant central presence!',
          uk: 'Штовхни пішака d вперед перед рокіровкою — звільняєш слона й забираєш центр!',
          ru: 'Толкни пешку d вперёд перед рокировкой — ты снимаешь слабость d6 и полностью перехватываешь центр!',
        },
        moves: ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'g6', 'f4', 'Nc6', 'Nxc6', 'bxc6', 'e5', 'Nd7', 'exd6', 'exd6', 'Be3', 'Be7', 'Qd2'],
        animateFromPly: 21,
        acceptedSans: ['d5'],
        solvedRating: 'great',
        solvedArrows: [
          { from: 'd5', to: 'c4', tone: 'green' },
          { from: 'b8', to: 'b2', tone: 'blue' },
        ],
        explanation: {
          en: '11...d5! Both Levenfish traps completely neutralized: next move you castle 12...O-O with a rock-solid center and an open b-file against White’s king. All 5 Dragon traps mastered!',
          uk: '11...d5! Обидві пастки Левенфіша знешкоджено: далі 12...0-0 із потужним центром і відкритою лінією b. Усі 5 пасток Дракона пройдено!',
          ru: '11...d5! Обе ловушки Левенфиша обезврежены: дальше 12...0-0 с мощным центром и открытой линией b против длинной рокировки белых. Все 5 ловушек Дракона пройдены!',
        },
        takeaway: {
          en: 'Against 6. f4 never autopilot 6...Bg7? — play 6...Nc6! 8...Nd7! 10...Be7! 11...d5! to turn White’s rush attack into a weakness.',
          uk: 'Проти 6. f4 ніколи не грай на автопілоті 6...Сg7? — точна схема 6...Кc6! 8...Кd7! 10...Сe7! 11...d5!.',
          ru: 'Против 6. f4 забудь автопилот 6...Сg7? — точный маршрут 6...Кc6! → 8...Кd7! → 10...Сe7! → 11...d5! превращает наскок белых в их же слабость.',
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
  return Array.from({ length: spec.trapCount }, (_, idx) => `${spec.idPrefix}::${idx + 1}`);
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
    const timelineMoves = trap.moves.length > 0 ? buildAnimSegment(trap.moves, 0).steps : [];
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
      chapter: trap.chapter?.[lang],
      title: trap.title[lang],
      voiceByCoach: resolveVoice(trap.voiceByCoach, lang),
      solvedVoiceByCoach: resolveVoice(trap.solvedVoiceByCoach, lang),
      ctaLabel: trap.ctaLabel?.[lang],
      takeaway: trap.takeaway?.[lang],
      fen: anim.endFen,
      lastMove: anim.endLastMove,
      timelineMoves,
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
