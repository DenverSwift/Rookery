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
  /** Number of distinct traps taught in this lesson (each trap spans 4–7 hands-on player moves) */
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
 * IRONCLAD RULES:
 *  1. Every single move of the player's side is played by the USER'S OWN HANDS (afterSolveSans holds AT MOST 1 opponent reply).
 *  2. Honest Chess.com ratings only: `brilliant` (!!) is reserved strictly for genuine piece sacrifices (`14...Bf5!!`, `16...Bxc3!!`);
 *     ordinary captures & tactical shots use `best` or `great` (!).
 *  3. Every trap continues deep enough to show real consolidation or checkmate.
 */
export const HANDCRAFTED_TRAP_LESSONS: Record<string, TrapLessonSpec> = {
  'sicilian-defense::dragon-variation::black': {
    idPrefix: 'dragon-black-trap',
    familyId: 'sicilian-defense',
    variationId: 'dragon-variation',
    side: 'black',
    trapCount: 5,
    tagline: {
      en: '5 real Sicilian Dragon traps — play every winning & consolidating move yourself',
      uk: '5 реальних пасток Варіанта дракона — кожен виграшний хід робиш власними руками',
      ru: '5 реальных ловушек Варианта дракона — каждый ход комбинации и реализации делаешь сам',
    },
    traps: [
      // =========================================================================
      // TRAP 1 (5 hands-on Black moves): 6...Bg7 -> 7. Qd2? -> 7...Ng4! -> 8. Bb5+ -> 8...Bd7 -> 9. Bxd7+ -> 9...Qxd7 -> 10. O-O-O -> 10...Nxe3! -> 11. Qxe3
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
        solvedRating: 'best',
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
          en: 'Aha! You dodged the trap — and White immediately got careless with 7. Qd2?, skipping 7. f3! NOW the spring is loaded: jump your knight to g4 right on the board!',
          uk: 'Ага! Ти не попався — і білі одразу помилилися ходом 7. Фd2?, забувши 7. f3! Ось ТЕПЕР стрибай конем прямо на дошці!',
          ru: 'Вот оно! Ты не попался — а белые тут же зевнули 7. Фd2?, забыв защитить g4 ходом 7. f3! Вот ТЕПЕРЬ пружина сработала — прыгай конём прямо на доске!',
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
        moves: ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'g6', 'Be3', 'Bg7', 'Qd2'],
        animateFromPly: 13,
        acceptedSans: ['Ng4'],
        afterSolveSans: ['Bb5+'],
        solvedRating: 'great',
        solvedArrows: [{ from: 'g4', to: 'e3', tone: 'green' }],
        explanation: {
          en: '7...Ng4! White desperately tries the SAME 8. Bb5+ check — but notice White’s queen left d1 for d2! Block cleanly on the board.',
          uk: '7...Кg4! Білі пробують той самий шах 8. Сb5+ — але їхній ферзь уже пішов із d1 на d2! Закривайся слоном прямо на дошці.',
          ru: '7...Кg4! Белые пробуют тот же шах 8. Сb5+ — но их ферзь уже ушёл с d1 на d2 и НЕ бьёт коня! Закрывайся слоном прямо на доске.',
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
          en: 'Step 3: Block the check',
          uk: 'Крок 3: Закрийся від шаху',
          ru: 'Шаг 3: Закройся от шаха',
        },
        prompt: {
          en: 'Block the 8. Bb5+ check with your bishop — preparing to recapture with the queen so g4 stays guarded.',
          uk: 'Закрийся від шаху 8. Сb5+ слоном, щоб далі побити ферзем і прикрити g4.',
          ru: 'Закройся от шаха 8. Сb5+ слоном — после размена ферзь прикроет твоего коня g4.',
        },
        moves: ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'g6', 'Be3', 'Bg7', 'Qd2', 'Ng4', 'Bb5+'],
        animateFromPly: 15,
        acceptedSans: ['Bd7'],
        afterSolveSans: ['Bxd7+'],
        solvedRating: 'best',
        explanation: {
          en: 'White traded 9. Bxd7+ — recapture with the piece that guards your g4-knight!',
          uk: 'Білі побили 9. Сxd7+ — відбивай фігурою, яка одразу захистить коня g4!',
          ru: 'Белые побили 9. Сxd7+ — отбивай именно той фигурой, которая сразу прикроет коня на g4!',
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
          en: 'Step 4: Recapture defending g4',
          uk: 'Крок 4: Забери на d7 із захистом g4',
          ru: 'Шаг 4: Забери на d7 с защитой g4',
        },
        prompt: {
          en: 'Recapture on d7 with your queen (NOT the knight!) so your knight on g4 stays rock-solid while hunting the e3-bishop.',
          uk: 'Забери на d7 ферзем (НЕ конем!), щоб кінь g4 був під надійним захистом!',
          ru: 'Отбивай ферзём (не конём!) — ферзь держит коня g4, а белый слон e3 обречён.',
        },
        moves: ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'g6', 'Be3', 'Bg7', 'Qd2', 'Ng4', 'Bb5+', 'Bd7', 'Bxd7+'],
        animateFromPly: 17,
        acceptedSans: ['Qxd7'],
        afterSolveSans: ['O-O-O'],
        solvedRating: 'best',
        solvedArrows: [{ from: 'd7', to: 'g4', tone: 'blue' }],
        explanation: {
          en: 'White castled 10. O-O-O giving up on saving the bishop — now finish the hunt and chop off the e3-bishop yourself!',
          uk: 'Білі рокірували 10. 0-0-0 — тепер сам знімай головного чорнопольного слона на e3!',
          ru: 'Белые рокировали 10. 0-0-0, не в силах спасти слона — срубай главного атакующего слона на e3 своими руками!',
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
          en: 'Step 5: Eliminate the dark-squared bishop!',
          uk: 'Крок 5: Зніми чорнопольного слона!',
          ru: 'Шаг 5: Забери чернопольного слона!',
        },
        prompt: {
          en: 'Take on e3! Without their dark-squared bishop, White has ZERO kingside attack while your g7 Dragon bishop rules the entire board.',
          uk: 'Забирай на e3! Без чорнопольного слона в білих немає жодної атаки, а твій слон g7 домінує на дошці.',
          ru: 'Бей на e3! Без чернопольного слона вся Югославская атака белых мертва, а твой слон g7 безраздельно правит всей доской.',
        },
        moves: ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'g6', 'Be3', 'Bg7', 'Qd2', 'Ng4', 'Bb5+', 'Bd7', 'Bxd7+', 'Qxd7', 'O-O-O'],
        animateFromPly: 19,
        acceptedSans: ['Nxe3'],
        afterSolveSans: ['Qxe3'],
        solvedRating: 'great',
        solvedArrows: [{ from: 'g7', to: 'b2', tone: 'green' }],
        explanation: {
          en: '10...Nxe3! You played the entire 5-move sequence yourself: dodged 6...Ng4??, punished 7. Qd2? with 7...Ng4!, neutralized 8. Bb5+ with 8...Bd7 and 9...Qxd7, and removed White’s key attacker on e3.',
          uk: '10...Кxe3! Ти сам провів усі 5 ходів: обійшов 6...Кg4??, покарав 7. Фd2?, відбив 8. Сb5+ і зняв ключового слона білих на e3.',
          ru: '10...Кxe3! Ты сам довёл всю 5-ходовую идею до конца: не клюнул на 6...Кg4??, наказал 7. Фd2?, отбил 8. Сb5+ и снял главного атакующего слона на e3 — дальше рокируем и сносим ферзевый фланг.',
        },
        takeaway: {
          en: 'Never jump 6...Ng4?? while White’s queen still guards g4 from d1. Play 6...Bg7 first — and IMMEDIATELY punish 7. Qd2? with 7...Ng4! → 8...Bd7 → 9...Qxd7 → 10...Nxe3!.',
          uk: 'Ніколи не стрибай 6...Кg4??, поки білий ферзь на d1. Спочатку 6...Сg7 — і миттєво карай 7. Фd2? серією 7...Кg4! → 8...Сd7 → 9...Фxd7 → 10...Кxe3!.',
          ru: 'Геометрия на всю жизнь: пока ферзь на d1 — 6...Кg4?? зевок. Ушёл на d2 без 7. f3 — сразу 7...Кg4! → 8...Сd7 → 9...Фxd7 → 10...Кxe3!.',
        },
      },

      // =========================================================================
      // TRAP 2 (5 hands-on Black moves): 11. h4? -> 11...Nxd4! -> 12. Bxd4 -> 12...Rxc4 -> 13. Nd5 -> 13...Nxd5 -> 14. Bxg7 -> 14...Kxg7 -> 15. exd5 -> 15...Rc8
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
          en: '11...Nxd4! White recaptured 12. Bxd4, blocking their own queen from defending c4. Take the hanging bishop yourself!',
          uk: '11...Кxd4! Білі побили 12. Сxd4, перекривши власного ферзя. Забирай фігуру сам!',
          ru: '11...Кxd4! Белые отбили 12. Сxd4 и сами перекрыли своего ферзя — теперь слон c4 без защиты. Забирай своими руками!',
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
          en: 'Step 2: Scoop up the hanging bishop',
          uk: 'Крок 2: Забери висячого слона',
          ru: 'Шаг 2: Забери висячего слона',
        },
        prompt: {
          en: 'White’s bishop on d4 blocked the queen’s defense of c4. Capture the free bishop — and stay sharp for White’s counterplay!',
          uk: 'Слон d4 перекрив ферзя — забирай безкоштовного слона й будь готовий загасити контргру білих!',
          ru: 'Слон d4 перекрыл ферзя — забирай бесплатного слона на c4 и будь готов погасить контригру белых!',
        },
        moves: ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'g6', 'Be3', 'Bg7', 'f3', 'O-O', 'Qd2', 'Nc6', 'Bc4', 'Bd7', 'O-O-O', 'Rc8', 'h4', 'Nxd4', 'Bxd4'],
        animateFromPly: 23,
        acceptedSans: ['Rxc4'],
        afterSolveSans: ['Nd5'],
        solvedRating: 'best',
        explanation: {
          en: '12...Rxc4! Now White tries to muddy the waters with 13. Nd5, hitting f6 and e7. When you are a full piece up, trade off their active pieces cleanly!',
          uk: '12...Тxc4! Білі намагаються замутити воду ходом 13. Кd5, атакуючи f6 і e7. Із зайвою фігурою просто розміняй активного коня!',
          ru: '12...Лxc4! Теперь белые пытаются замутить воду ходом 13. Кd5 с угрозами на f6 и e7. Когда ты с лишней фигурой — хладнокровно выменивай их самые активные фигуры!',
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
          en: 'Step 3: Trade off White’s active knight',
          uk: 'Крок 3: Розміняй активного коня білих',
          ru: 'Шаг 3: Разменяй опасного коня на d5',
        },
        prompt: {
          en: 'Eliminate the annoying knight on d5! Simplifying kills all of White’s kingside counterplay.',
          uk: 'Забери настирливого коня на d5 — спрощення повністю гасять контргру білих.',
          ru: 'Сними назойливого коня на d5! Размены с лишней фигурой мгновенно обнуляют всю контригру белых.',
        },
        moves: ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'g6', 'Be3', 'Bg7', 'f3', 'O-O', 'Qd2', 'Nc6', 'Bc4', 'Bd7', 'O-O-O', 'Rc8', 'h4', 'Nxd4', 'Bxd4', 'Rxc4', 'Nd5'],
        animateFromPly: 25,
        acceptedSans: ['Nxd5'],
        afterSolveSans: ['Bxg7'],
        solvedRating: 'best',
        explanation: {
          en: 'White inserted 14. Bxg7 hoping to spook your king. Stay calm — recapture the bishop cleanly!',
          uk: 'Білі встигли побити 14. Сxg7. Спокійно забирай слона королем!',
          ru: 'Белые в отчаянии вставили 14. Сxg7, пытаясь испугать короля. Спокойно забирай слона!',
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
          en: 'Step 4: Recapture on g7',
          uk: 'Крок 4: Забери слона на g7',
          ru: 'Шаг 4: Забери слона на g7',
        },
        prompt: {
          en: 'Recapture the bishop on g7 — White’s queen and rook can’t generate any real mate with almost no minor pieces left.',
          uk: 'Забирай слона на g7 — без легких фігур атака білих беззуба.',
          ru: 'Забирай слона на g7 — без лёгких фигур никакой матовой атаки у белых нет.',
        },
        moves: ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'g6', 'Be3', 'Bg7', 'f3', 'O-O', 'Qd2', 'Nc6', 'Bc4', 'Bd7', 'O-O-O', 'Rc8', 'h4', 'Nxd4', 'Bxd4', 'Rxc4', 'Nd5', 'Nxd5', 'Bxg7'],
        animateFromPly: 27,
        acceptedSans: ['Kxg7'],
        afterSolveSans: ['exd5'],
        solvedRating: 'best',
        explanation: {
          en: 'White recaptured 15. exd5. Now double rooks on the c-file to keep White completely pinned down!',
          uk: 'Білі побили 15. exd5. Тепер здвоюй тури по лінії c, щоб білі навіть не дихнули!',
          ru: 'Белые отбили 15. exd5. Последний штрих реализации: сдвой ладьи по линии c, чтобы белые вообще не смогли высунуться!',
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
          en: 'Step 5: Double rooks and lock the win',
          uk: 'Крок 5: Здвой тури на лінії c',
          ru: 'Шаг 5: Сдвой ладьи по линии c',
        },
        prompt: {
          en: 'Bring your f8-rook to c8! Now c2 is under brutal fire and White’s h4-h5 push is way too slow.',
          uk: 'Став туру з f8 на c8 — тиск на c2 вирішує партію, а h4-h5 білих запізнилось!',
          ru: 'Перебрось вторую ладью на c8! Давление на c2 и c1 мгновенно гасит любые попытки на фланге.',
        },
        moves: ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'g6', 'Be3', 'Bg7', 'f3', 'O-O', 'Qd2', 'Nc6', 'Bc4', 'Bd7', 'O-O-O', 'Rc8', 'h4', 'Nxd4', 'Bxd4', 'Rxc4', 'Nd5', 'Nxd5', 'Bxg7', 'Kxg7', 'exd5'],
        animateFromPly: 29,
        acceptedSans: ['Rc8'],
        solvedRating: 'best',
        solvedArrows: [{ from: 'c8', to: 'c2', tone: 'green' }],
        explanation: {
          en: '15...Rc8! Clean extra piece, doubled rooks aimed directly at White’s king, and zero counterplay for White. That’s how you convert a trap at 1800+ Elo!',
          uk: '15...Тc8! Чиста зайва фігура, здвоєні тури на короля білих і нуль контргри. Ось як реалізовують пастку на 1800+!',
          ru: '15...Лc8! Чистая лишняя фигура, сдвоенные ладьи прямо на белого короля и ноль контригры. Именно так выигрывают после ловушки на 1800+ Elo!',
        },
        takeaway: {
          en: 'Winning the bishop with 11...Nxd4! 12. Bxd4 Rxc4 is step one — always consolidate by trading White’s active pieces (13...Nxd5!) and doubling on the c-file.',
          uk: 'Виграти слона 11...Кxd4! 12. Сxd4 Тxc4 — це пів справи. Завжди закріплюй перевагу розміном активного коня (13...Кxd5!) і здвоєнням тур по лінії c.',
          ru: 'Срубить слона 11...Кxd4! 12. Сxd4 Лxc4 — только полдела. Всегда гаси контригру разменом активных фигур (13...Кxd5!) и сдвоением по линии c.',
        },
      },

      // =========================================================================
      // TRAP 3 (6 hands-on Black moves): 11. Kb1? -> 11...Nxd4! -> 12. Qxd4 -> 12...Ng4! -> 13. Qd3 -> 13...Nxe3! -> 14. Qxe3 -> 14...Rxc4 -> 15. Nd5 -> 15...Re8 -> 16. b3 -> 16...Rc5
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
          en: 'Now suppose White avoids 11. h4? and plays 11. Kb1?, planning to recapture with the QUEEN (12. Qxd4) so c4 stays guarded. Trade on d4 anyway — you have a killer overload!',
          uk: 'Тепер білі зіграли 11. Крb1?, плануючи на 11...Кxd4 побити ФЕРЗЕМ (12. Фxd4) і втримати c4. Усе одно бий на d4 — зараз перевантажимо ферзя!',
          ru: 'А если белые сыграли 11. Крb1?, рассчитывая на 11...Кxd4 ответить ФЕРЗЁМ (12. Фxd4), чтобы удержать c4? Всё равно бей на d4 — сейчас перегрузим их ферзя!',
        },
        voiceByCoach: {
          borg: {
            en: 'White think queen can guard c4! Smash d4 horse anyway — queen gets overloaded!',
            uk: 'Білі думають, що ферзь утримає c4! Бий на d4 — зараз перевантажимо ферзя!',
            ru: 'Белые думают, что ферзь удержит c4! Бей на d4 — сейчас его перегрузим!',
          },
          lera: {
            en: '11. Kb1? is the #1 club blunder against Dragon! Take on d4 first — pulling the queen into the open!',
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
        solvedRating: 'great',
        solvedArrows: [{ from: 'g7', to: 'd4', tone: 'blue' }],
        explanation: {
          en: 'White took 12. Qxd4 to stay guarding c4. Unleash the discovered attack with your f6-knight right on the board!',
          uk: 'Білі побили 12. Фxd4, тримаючи c4. Роби відкритий удар конем із f6 прямо на дошці!',
          ru: 'Белые побили 12. Фxd4, чтобы держать c4. Делай вскрытый удар конём с f6 прямо на доске!',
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
          en: 'White’s queen is tied to c4. Jump your f6-knight forward to attack e3 while uncovering your Dragon bishop onto the queen on d4!',
          uk: 'Ферзь білих прив’язаний до c4. Стрибай конем із f6, атакуючи e3 і відкриваючи слона g7 прямо на ферзя d4!',
          ru: 'Белый ферзь привязан к c4. Прыгай конём с f6, атакуя e3 и одновременно открывая слона g7 прямо на ферзя d4!',
        },
        moves: ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'g6', 'Be3', 'Bg7', 'f3', 'O-O', 'Qd2', 'Nc6', 'Bc4', 'Bd7', 'O-O-O', 'Rc8', 'Kb1', 'Nxd4', 'Qxd4'],
        animateFromPly: 23,
        acceptedSans: ['Ng4'],
        afterSolveSans: ['Qd3'],
        solvedRating: 'great',
        solvedArrows: [
          { from: 'g4', to: 'e3', tone: 'green' },
          { from: 'g7', to: 'd4', tone: 'orange' },
        ],
        explanation: {
          en: '12...Ng4! White retreated 13. Qd3 clinging to c4 — now DEFLECT the overloaded queen!',
          uk: '12...Кg4! Білі відступили 13. Фd3, чіпляючись за c4 — тепер відволікай перевантаженого ферзя!',
          ru: '12...Кg4! Ферзь отступил на d3, из последних сил держа c4 — теперь отвлеки его!',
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
          en: 'Capture on e3! White’s queen is forced off the defense of c4.',
          uk: 'Бий на e3! Білий ферзь змушений забрати коня і кинути слона c4.',
          ru: 'Бей слона на e3! Белый ферзь вынужден брать коня, бросая слона c4.',
        },
        moves: ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'g6', 'Be3', 'Bg7', 'f3', 'O-O', 'Qd2', 'Nc6', 'Bc4', 'Bd7', 'O-O-O', 'Rc8', 'Kb1', 'Nxd4', 'Qxd4', 'Ng4', 'Qd3'],
        animateFromPly: 25,
        acceptedSans: ['Nxe3'],
        afterSolveSans: ['Qxe3'],
        solvedRating: 'great',
        solvedArrows: [{ from: 'c8', to: 'c4', tone: 'green' }],
        explanation: {
          en: '13...Nxe3! The queen was dragged off c4 — scoop up the free bishop yourself!',
          uk: '13...Кxe3! Ферзя зірвано з захисту c4 — забирай слона!',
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
          en: 'Step 4: Collect the extra bishop',
          uk: 'Крок 4: Забери зайвого слона',
          ru: 'Шаг 4: Забери лишнего слона',
        },
        prompt: {
          en: 'Take the undefended bishop on c4! Then we’ll shut down White’s last desperate trick.',
          uk: 'Забирай беззахисного слона на c4! А потім загасимо останній шанс білих.',
          ru: 'Забирай беззащитного слона на c4! А затем спокойно погасим последний трюк белых.',
        },
        moves: ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'g6', 'Be3', 'Bg7', 'f3', 'O-O', 'Qd2', 'Nc6', 'Bc4', 'Bd7', 'O-O-O', 'Rc8', 'Kb1', 'Nxd4', 'Qxd4', 'Ng4', 'Qd3', 'Nxe3', 'Qxe3'],
        animateFromPly: 27,
        acceptedSans: ['Rxc4'],
        afterSolveSans: ['Nd5'],
        solvedRating: 'best',
        explanation: {
          en: '14...Rxc4! White immediately tries 15. Nd5 attacking e7 — defend e7 cleanly with your rook without weakening your pawns!',
          uk: '14...Тxc4! Білі одразу пробують 15. Кd5 із нападом на e7 — захисти e7 турою, не ослаблюючи пішаків!',
          ru: '14...Лxc4! Белые сразу цепляются к e7 ходом 15. Кd5 — защити пешку ладьёй, не ослабляя пешечную структуру!',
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
          en: 'Step 5: Calmly defend e7',
          uk: 'Крок 5: Спокійно захисти e7',
          ru: 'Шаг 5: Спокойно защити e7',
        },
        prompt: {
          en: 'Swing your f8-rook to e8 — defending e7 while keeping your bishop pair and pawns completely intact.',
          uk: 'Переведи туру f8 на e8 — тримаєш e7 і зберігаєш обидвох слонів.',
          ru: 'Переведи ладью f8 на e8 — защищаешь e7 и включаешь вторую ладью в игру.',
        },
        moves: ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'g6', 'Be3', 'Bg7', 'f3', 'O-O', 'Qd2', 'Nc6', 'Bc4', 'Bd7', 'O-O-O', 'Rc8', 'Kb1', 'Nxd4', 'Qxd4', 'Ng4', 'Qd3', 'Nxe3', 'Qxe3', 'Rxc4', 'Nd5'],
        animateFromPly: 29,
        acceptedSans: ['Re8'],
        afterSolveSans: ['b3'],
        solvedRating: 'best',
        explanation: {
          en: 'White kicked your rook with 16. b3 — step back to an active square on the 5th rank hitting the d5-knight!',
          uk: 'Білі проганяють туру ходом 16. b3 — відступи на активне поле 5-ї горизонталі з контрнападом на коня d5!',
          ru: 'Белые прогоняют ладью ходом 16. b3 — отступи на 5-ю горизонталь с контратакой на коня d5!',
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
          en: 'Step 6: Counterattack the d5-knight',
          uk: 'Крок 6: Контратака на коня d5',
          ru: 'Шаг 6: Контратака на коня d5',
        },
        prompt: {
          en: 'Retreat your rook to c5 — stepping out of danger while pressuring White’s d5-knight and keeping your clean extra bishop.',
          uk: 'Відводь туру на c5 — виходиш з-під бою й одразу тисне на коня d5 із чистою зайвою фігурою.',
          ru: 'Отведи ладью на c5 — уходишь из-под боя и сразу давишь на коня d5, полностью закрепляя лишнего слона.',
        },
        moves: ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'g6', 'Be3', 'Bg7', 'f3', 'O-O', 'Qd2', 'Nc6', 'Bc4', 'Bd7', 'O-O-O', 'Rc8', 'Kb1', 'Nxd4', 'Qxd4', 'Ng4', 'Qd3', 'Nxe3', 'Qxe3', 'Rxc4', 'Nd5', 'Re8', 'b3'],
        animateFromPly: 31,
        acceptedSans: ['Rc5'],
        solvedRating: 'best',
        solvedArrows: [{ from: 'c5', to: 'd5', tone: 'green' }],
        explanation: {
          en: '16...Rc5! You executed the 4-move queen overload AND consolidated cleanly against 15. Nd5. Full extra bishop with a completely winning position!',
          uk: '16...Тc5! Ти сам провів 4-ходове перевантаження ферзя і спокійно закріпив зайвого слона проти 15. Кd5.',
          ru: '16...Лc5! Ты сам провёл всю 4-ходовую перегрузку ферзя и чётко погасил контригру после 15. Кd5. Чистый лишний слон и абсолютно выигранная позиция!',
        },
        takeaway: {
          en: 'Against 11. Kb1?: 11...Nxd4! 12. Qxd4 Ng4! 13. Qd3 Nxe3! 14. Qxe3 Rxc4 — then calmly defend e7 with 15...Re8 and counterattack 16...Rc5.',
          uk: 'Проти 11. Крb1?: 11...Кxd4! 12. Фxd4 Кg4! 13. Фd3 Кxe3! 14. Фxe3 Тxc4 — а далі спокійно 15...Тe8 і 16...Тc5.',
          ru: 'Против 11. Крb1?: 11...Кxd4! 12. Фxd4 Кg4! 13. Фd3 Кxe3! 14. Фxe3 Лxc4 — а затем хладнокровно 15...Лe8 и 16...Лc5.',
        },
      },

      // =========================================================================
      // TRAP 4 (5 hands-on Black moves): 13...Qc7! -> 14. Qxa8? -> 14...Bf5!! -> 15. Qxf8+ -> 15...Kxf8 -> 16. c3 -> 16...Bxc3!! -> 17. bxc3 -> 17...Qxc3#
      // =========================================================================
      {
        kind: 'move_challenge',
        chapter: {
          en: 'Trap 4 of 5 · The Poisoned Corner Rook & Mate',
          uk: 'Пастка 4 з 5 · Отруєна тура в кутку і мат',
          ru: 'Ловушка 4 из 5 · Отравленная ладья в углу и мат',
        },
        title: {
          en: 'Step 1: Set the poisoned-rook bait!',
          uk: 'Крок 1: Постав приманку отруєної тури!',
          ru: 'Шаг 1: Подставь отравленную ладью!',
        },
        prompt: {
          en: 'White skipped 9. Bc4, you smashed the center with 9...d5!, and now 13. Qxd5 attacks your rook on a8. DO NOT save the rook — aim your queen at c2 to bait 14. Qxa8?!',
          uk: 'Білі пропустили 9. Сc4, ти пробив центр 9...d5!, і 13. Фxd5 атакує туру a8. НЕ рятуй туру — постав ферзя на лінію c із прицілом на c2, заманюючи 14. Фxa8?!',
          ru: 'Белые пропустили 9. Сc4, ты вскрыл центр 9...d5!, и сейчас 13. Фxd5 атакует твою ладью a8. НЕ спасай ладью — поставь ферзя на вертикаль c с прицелом на c2, заманивая на 14. Фxa8?!',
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
          en: 'HOOK, LINE, AND SINKER! White greedily snapped 14. Qxa8?, abandoning their king on c1! Snap the trap shut right now!',
          uk: 'КЛЮНУЛИ! Білі жадібно забрали 14. Фxa8?, кинувши короля! Захлопуй капкан прямо зараз!',
          ru: 'КЛЮНУЛИ! Белые жадно схватили 14. Фxa8?, бросив своего короля на c1! Захлопывай капкан прямо на доске!',
        },
      },
      {
        kind: 'move_challenge',
        chapter: {
          en: 'Trap 4 of 5 · The Poisoned Corner Rook & Mate',
          uk: 'Пастка 4 з 5 · Отруєна тура в кутку і мат',
          ru: 'Ловушка 4 из 5 · Отравленная ладья в углу и мат',
        },
        title: {
          en: 'Step 2: Sacrifice the rook for unstoppable mate!',
          uk: 'Крок 2: Жертва тури заради невідворотного мату!',
          ru: 'Шаг 2: Жертва ладьи ради неотразимого мата!',
        },
        prompt: {
          en: 'White’s queen is stranded on a8! Develop your light-squared bishop to threaten mate on c2 — THIS is a genuine brilliant sacrifice!',
          uk: 'Ферзь білих застряг на a8! Виводь білопольного слона з невідворотною загрозою мату на c2 — справжня жертва!',
          ru: 'Ферзь белых заперт на a8! Выводи белопольного слона с неотразимой угрозой мата на c2 — вот это настоящая жертва!',
        },
        moves: ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'g6', 'Be3', 'Bg7', 'f3', 'O-O', 'Qd2', 'Nc6', 'O-O-O', 'd5', 'Nxc6', 'bxc6', 'exd5', 'Nxd5', 'Nxd5', 'cxd5', 'Qxd5', 'Qc7', 'Qxa8'],
        animateFromPly: 27,
        acceptedSans: ['Bf5'],
        afterSolveSans: ['Qxf8+'],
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
          en: '14...Bf5!! White had to give up their queen immediately with 15. Qxf8+! Take the queen yourself!',
          uk: '14...Сf5!! Білі змушені одразу віддати ферзя 15. Фxf8+! Забирай ферзя сам!',
          ru: '14...Сf5!! Белые в панике отдали ферзя 15. Фxf8+! Забирай ферзя своими руками!',
        },
      },
      {
        kind: 'move_challenge',
        chapter: {
          en: 'Trap 4 of 5 · The Poisoned Corner Rook & Mate',
          uk: 'Пастка 4 з 5 · Отруєна тура в кутку і мат',
          ru: 'Ловушка 4 из 5 · Отравленная ладья в углу и мат',
        },
        title: {
          en: 'Step 3: Capture White’s queen',
          uk: 'Крок 3: Забери білого ферзя',
          ru: 'Шаг 3: Забери белого ферзя',
        },
        prompt: {
          en: 'Take the queen on f8 with your king — and notice White’s king is STILL in a mating net!',
          uk: 'Забирай ферзя королем на f8 — атака на білого короля ще навіть не закінчилась!',
          ru: 'Забирай ферзя на f8 королём — и присмотрись: белый король всё ещё в матовой сети!',
        },
        moves: ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'g6', 'Be3', 'Bg7', 'f3', 'O-O', 'Qd2', 'Nc6', 'O-O-O', 'd5', 'Nxc6', 'bxc6', 'exd5', 'Nxd5', 'Nxd5', 'cxd5', 'Qxd5', 'Qc7', 'Qxa8', 'Bf5', 'Qxf8+'],
        animateFromPly: 29,
        acceptedSans: ['Kxf8'],
        afterSolveSans: ['c3'],
        solvedRating: 'best',
        explanation: {
          en: 'White pushed 16. c3 trying to block the c2 mate! Look at your g7-bishop — smash open c3 with a second sacrifice for forced checkmate in 2!',
          uk: 'Білі закрились 16. c3 від мату на c2! Подивись на слона g7 — розбивай c3 жертвою слона заради мату у 2 ходи!',
          ru: 'Белые прикрыли поле c2 ходом 16. c3! Посмотри на своего слона g7 — проломи c3 второй жертвой ради форсированного мата в 2 хода!',
        },
      },
      {
        kind: 'move_challenge',
        chapter: {
          en: 'Trap 4 of 5 · The Poisoned Corner Rook & Mate',
          uk: 'Пастка 4 з 5 · Отруєна тура в кутку і мат',
          ru: 'Ловушка 4 из 5 · Отравленная ладья в углу и мат',
        },
        title: {
          en: 'Step 4: Smash c3 with the Dragon bishop!',
          uk: 'Крок 4: Пробий c3 слоном Дракона!',
          ru: 'Шаг 4: Пробей c3 слоном Дракона!',
        },
        prompt: {
          en: 'Sacrifice your Dragon bishop on c3 — whether White takes or not, checkmate is forced next move!',
          uk: 'Жертвуй слона Дракона на c3 — наступним ходом форсований мат!',
          ru: 'Жертвуй слона Дракона на c3 — после взятия король белых получает чистый мат!',
        },
        moves: ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'g6', 'Be3', 'Bg7', 'f3', 'O-O', 'Qd2', 'Nc6', 'O-O-O', 'd5', 'Nxc6', 'bxc6', 'exd5', 'Nxd5', 'Nxd5', 'cxd5', 'Qxd5', 'Qc7', 'Qxa8', 'Bf5', 'Qxf8+', 'Kxf8', 'c3'],
        animateFromPly: 31,
        acceptedSans: ['Bxc3'],
        afterSolveSans: ['bxc3'],
        solvedRating: 'brilliant',
        solvedArrows: [{ from: 'c7', to: 'c3', tone: 'green' }],
        explanation: {
          en: '16...Bxc3!! White took 17. bxc3 — deliver checkmate yourself!',
          uk: '16...Сxc3!! Білі побили 17. bxc3 — став мат на дошці!',
          ru: '16...Сxc3!! Белые побили 17. bxc3 — ставь мат своими руками!',
        },
      },
      {
        kind: 'move_challenge',
        chapter: {
          en: 'Trap 4 of 5 · The Poisoned Corner Rook & Mate',
          uk: 'Пастка 4 з 5 · Отруєна тура в кутку і мат',
          ru: 'Ловушка 4 из 5 · Отравленная ладья в углу и мат',
        },
        title: {
          en: 'Step 5: Deliver checkmate!',
          uk: 'Крок 5: Постав мат!',
          ru: 'Шаг 5: Поставь мат!',
        },
        prompt: {
          en: 'Your f5-bishop seals b1 and c2 — finish the game with checkmate on c3!',
          uk: 'Слон f5 відрізав поля b1 і c2 — став мат на c3!',
          ru: 'Слон f5 отрезал поля b1 и c2 — заканчивай партию матом на c3!',
        },
        moves: ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'g6', 'Be3', 'Bg7', 'f3', 'O-O', 'Qd2', 'Nc6', 'O-O-O', 'd5', 'Nxc6', 'bxc6', 'exd5', 'Nxd5', 'Nxd5', 'cxd5', 'Qxd5', 'Qc7', 'Qxa8', 'Bf5', 'Qxf8+', 'Kxf8', 'c3', 'Bxc3', 'bxc3'],
        animateFromPly: 33,
        acceptedSans: ['Qxc3'],
        solvedRating: 'best',
        solvedArrows: [
          { from: 'c3', to: 'c1', tone: 'green' },
          { from: 'f5', to: 'b1', tone: 'orange' },
        ],
        explanation: {
          en: '17...Qxc3# CHECKMATE! From baiting 13...Qc7! to sacrificing on 14...Bf5!! and 16...Bxc3!! — you played out the entire masterpiece yourself.',
          uk: '17...Фxc3# МАТ! Від приманки 13...Фc7! до двох жертв 14...Сf5!! і 16...Сxc3!! — ти сам довів усю атаку до мату!',
          ru: '17...Фxc3# МАТ! От приманки 13...Фc7! до двух настоящих жертв 14...Сf5!! и 16...Сxc3!! — ты сам довёл ловушку до чистого мата.',
        },
        takeaway: {
          en: 'After 9. O-O-O d5! and 13. Qxd5, leave the a8-rook hanging: 13...Qc7! baits 14. Qxa8? Bf5!! — and even after White gives up the queen, your bishops weave a lethal mating net.',
          uk: 'Після 9. 0-0-0 d5! і 13. Фxd5 підставляй туру a8: 13...Фc7! → 14. Фxa8? Сf5!! — виграш ферзя або чистий мат.',
          ru: 'После 9. 0-0-0 d5! и 13. Фxd5 подставляем ладью a8: 13...Фc7! → 14. Фxa8? Сf5!! — либо потеря ферзя, либо прямой мат по чёрным полям.',
        },
      },

      // =========================================================================
      // TRAP 5 (7 hands-on Black moves): Levenfish 6. f4 -> 6...Nc6! -> 7. Nxc6 -> 7...bxc6 -> 8. e5 -> 8...Nd7! -> 9. exd6 -> 9...exd6 -> 10. Be3 -> 10...Be7! -> 11. Qd2 -> 11...d5! -> 12. O-O-O -> 12...O-O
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
        afterSolveSans: ['Nxc6'],
        solvedRating: 'great',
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
          en: '6...Nc6! White traded 7. Nxc6 — recapture towards the center to build a rock-solid pawn mass and open the b-file!',
          uk: '6...Кc6! Білі побили 7. Кxc6 — забирай до центру, зміцнюючи центр і відкриваючи лінію b!',
          ru: '6...Кc6! Белые побили 7. Кxc6 — бей к центру, укрепляя поле d5 и открывая линию b!',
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
          en: 'Step 2: Recapture towards the center',
          uk: 'Крок 2: Бий пішаком до центру',
          ru: 'Шаг 2: Бей пешкой к центру',
        },
        prompt: {
          en: 'Recapture on c6 with your b-pawn — reinforcing a future d5 break while opening the b-file.',
          uk: 'Забирай на c6 пішаком b — готуєш майбутній прорив d5 й відкриваєш лінію b.',
          ru: 'Забирай пешкой b — готовишь будущий прорыв d5 и получаешь полуоткрытую линию b.',
        },
        moves: ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'g6', 'f4', 'Nc6', 'Nxc6'],
        animateFromPly: 13,
        acceptedSans: ['bxc6'],
        afterSolveSans: ['e5'],
        solvedRating: 'best',
        explanation: {
          en: 'White STILL pushed 8. e5! Do NOT trade 8...dxe5? (opening the d-file for White’s queen) — retreat your knight cleanly!',
          uk: 'Білі все одно штовхнули 8. e5! НЕ бий 8...dxe5? — відведи коня на d7!',
          ru: 'Белые всё равно двинули 8. e5! Не вскрывай им линию d взятием 8...dxe5? — спокойно отведи коня!',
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
          en: 'Step 3: Keep the center closed',
          uk: 'Крок 3: Збережи центр цілим',
          ru: 'Шаг 3: Сохрани центр целым',
        },
        prompt: {
          en: 'Drop your f6-knight back to d7 so White gets zero free open files against your uncastled king.',
          uk: 'Відведи коня з f6 на d7, не даючи білим безкоштовних відкритих ліній.',
          ru: 'Отведи коня с f6 на d7, не отдавая белым открытых линий против короля в центре.',
        },
        moves: ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'g6', 'f4', 'Nc6', 'Nxc6', 'bxc6', 'e5'],
        animateFromPly: 15,
        acceptedSans: ['Nd7'],
        afterSolveSans: ['exd6'],
        solvedRating: 'great',
        explanation: {
          en: 'White traded 9. exd6 — recapture with your e-pawn to open lines for your dark-squared bishop!',
          uk: 'Білі побили 9. exd6 — відбивай пішаком e, відкриваючи дорогу слону f8!',
          ru: 'Белые побили 9. exd6 — отбивай пешкой e, открывая дорогу своему слону f8!',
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
          en: 'Step 4: Recapture with the e-pawn',
          uk: 'Крок 4: Забери пішаком e',
          ru: 'Шаг 4: Забери пешкой e',
        },
        prompt: {
          en: 'Recapture 9...exd6 keeping a sturdy central pawn duo (c6 + d6).',
          uk: 'Забирай 9...exd6, зберігаючи міцну пару пішаків c6 + d6.',
          ru: 'Забирай 9...exd6, сохраняя крепкую пару пешек c6 + d6.',
        },
        moves: ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'g6', 'f4', 'Nc6', 'Nxc6', 'bxc6', 'e5', 'Nd7', 'exd6'],
        animateFromPly: 17,
        acceptedSans: ['exd6'],
        afterSolveSans: ['Be3'],
        solvedRating: 'best',
        explanation: {
          en: 'After 10. Be3 comes the SECOND Levenfish trap! Putting your bishop on g7 now walks into Qd4 hitting g7 and d6 — choose the safer square!',
          uk: 'Після 10. Сe3 чекає ДРУГА пастка: 10...Сg7? зараз наривається на Фd4 із подвійним ударом на g7 і d6 — вибери надійніше поле!',
          ru: 'После 10. Сe3 ждёт ВТОРАЯ ловушка: если сейчас по привычке поставить слона на g7, прилетит Фd4 с двойным ударом по g7 и d6! Выбери надёжное поле.',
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
          en: 'Step 5: Dodge the second trap — don’t fianchetto yet!',
          uk: 'Крок 5: Обійди другу пастку — не став слона на g7!',
          ru: 'Шаг 5: Обойди вторую ловушку — не ставь слона на g7!',
        },
        prompt: {
          en: 'Develop your dark-squared bishop calmly to e7 instead of g7, guarding d6 and preparing to castle!',
          uk: 'Постав чорнопольного слона на e7 замість g7 — надійно тримаєш d6 і готуєш рокіровку!',
          ru: 'Поставь чернопольного слона скромно и надёжно на e7 вместо g7 — защищаешь d6 и готовишь рокировку!',
        },
        moves: ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'g6', 'f4', 'Nc6', 'Nxc6', 'bxc6', 'e5', 'Nd7', 'exd6', 'exd6', 'Be3'],
        animateFromPly: 19,
        acceptedSans: ['Be7'],
        afterSolveSans: ['Qd2'],
        solvedRating: 'great',
        explanation: {
          en: '10...Be7! White played 11. Qd2 eyeing long castling — now take over the entire center with one bold pawn push!',
          uk: '10...Сe7! Білі зіграли 11. Фd2 — тепер перехоплюй центр рішучим ходом пішака!',
          ru: '10...Сe7! Белые сыграли 11. Фd2 — теперь захватывай центр одним сильным ходом пешки!',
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
          en: 'Step 6: Seize the center!',
          uk: 'Крок 6: Захопи центр!',
          ru: 'Шаг 6: Захвати центр!',
        },
        prompt: {
          en: 'Push your d-pawn forward before castling — freeing your bishop and claiming a dominant center!',
          uk: 'Штовхни пішака d вперед перед рокіровкою — звільняєш слона й забираєш центр!',
          ru: 'Толкни пешку d вперёд перед рокировкой — снимаешь слабость d6 и полностью перехватываешь центр!',
        },
        moves: ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'g6', 'f4', 'Nc6', 'Nxc6', 'bxc6', 'e5', 'Nd7', 'exd6', 'exd6', 'Be3', 'Be7', 'Qd2'],
        animateFromPly: 21,
        acceptedSans: ['d5'],
        afterSolveSans: ['O-O-O'],
        solvedRating: 'great',
        solvedArrows: [{ from: 'd5', to: 'c4', tone: 'green' }],
        explanation: {
          en: '11...d5! White castled queenside 12. O-O-O — finish the job by castling safely and preparing to attack down the open b-file!',
          uk: '11...d5! Білі рокірували в довгу 12. 0-0-0 — заверши розвиток рокіровкою і готуй атаку по лінії b!',
          ru: '11...d5! Белые ушли в длинную 12. 0-0-0 — завершай развитие рокировкой, а дальше твоя ладья с открытой линии b разнесёт их короля!',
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
          en: 'Step 7: Castle to safety',
          uk: 'Крок 7: Рокіруй у безпеку',
          ru: 'Шаг 7: Спрячь короля в рокировку',
        },
        prompt: {
          en: 'Castle kingside! White’s premature f4 attack left their own king exposed on the b-file while your center dominates.',
          uk: 'Зроби коротку рокіровку — передчасне f4 білих обернулося проти них самих!',
          ru: 'Сделай короткую рокировку — преждевременный наскок белых f4 полностью провалился, а у тебя мощный центр и открытая линия b!',
        },
        moves: ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'g6', 'f4', 'Nc6', 'Nxc6', 'bxc6', 'e5', 'Nd7', 'exd6', 'exd6', 'Be3', 'Be7', 'Qd2', 'd5', 'O-O-O'],
        animateFromPly: 23,
        acceptedSans: ['O-O'],
        solvedRating: 'best',
        solvedArrows: [{ from: 'a8', to: 'b8', tone: 'blue' }],
        explanation: {
          en: '12...O-O! All 7 moves of the Levenfish refutation played by your own hands — and all 5 Dragon traps mastered end-to-end!',
          uk: '12...0-0! Усі 7 ходів проти Левенфіша ти провів власними руками — усі 5 пасток Дракона пройдено!',
          ru: '12...0-0! Все 7 ходов против Атаки Левенфиша ты провёл своими руками, без единой поблажки — все 5 ловушек Дракона пройдены!',
        },
        takeaway: {
          en: 'Against 6. f4 never autopilot 6...Bg7? — play 6...Nc6! 7...bxc6 8...Nd7! 9...exd6 10...Be7! 11...d5! 12...O-O.',
          uk: 'Проти 6. f4 точна послідовність: 6...Кc6! 7...bxc6 8...Кd7! 9...exd6 10...Сe7! 11...d5! 12...0-0.',
          ru: 'Против 6. f4 точная цепочка: 6...Кc6! → 7...bxc6 → 8...Кd7! → 9...exd6 → 10...Сe7! → 11...d5! → 12...0-0.',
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
