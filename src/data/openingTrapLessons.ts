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
          en: 'Trap 1: The Bait Bishop on e3',
          uk: 'Пастка 1: Приманка на e3',
          ru: 'Ловушка 1: Приманка на e3',
        },
        prompt: {
          en: 'White just played 6. Be3. It looks super tempting to jump 6...Ng4 right now to harass the bishop — DON’T! That walks straight into a check on b5 winning your knight. Play the safe developing move first.',
          uk: 'Білі щойно зіграли 6. Сe3. Дуже хочеться одразу стрибнути 6...Кg4 — НЕ РОБИ ЦЬОГО! Це потрапляє під шах на b5 із втратою коня. Зіграй точний розвиваючий хід.',
          ru: 'Белые только что сыграли 6. Сe3. Рука сама тянется прыгнуть 6...Кg4 и сбить слона — НЕ ДЕЛАЙ ЭТОГО! После шаха 7. Сb5+ ты просто теряешь фигуру. Сыграй точно.',
        },
        voiceByCoach: {
          borg: {
            en: 'Careful! White bishop on e3 is sneaky bait! Jump 6...Ng4 now = lose horse to check! Put bishop in g7 cave first!',
            uk: 'Обережно! Слон e3 — хитра приманка! Стрибнеш 6...Кg4 — втратиш коня під шах! Спочатку став слона на g7!',
            ru: 'Осторожно! Слон на e3 — приманка! Прыгнешь 6...Кg4 — потеряешь коня под шах! Сначала ставь слона в пещеру g7!',
          },
          lera: {
            en: 'Wait! Jumping 6...Ng4 looks free, right? Total trap — White checks with 7. Bb5+ and wins your knight! Just develop your bishop first.',
            uk: 'Стій! 6...Кg4 здається безкоштовним, але це пастка — білі дають шах 7. Сb5+ і забирають коня! Став слона на g7.',
            ru: 'Стой! Ход 6...Кg4 кажется халявой, но это подстава — белые дают шах 7. Сb5+ и срубают коня! Сначала выведи слона на g7.',
          },
          flencher: {
            en: 'Amateurs snap 6...Ng4?? here and lose on move 7 to 7. Bb5+. Don’t be an amateur. Play the real move.',
            uk: 'Любителі тут грають 6...Кg4?? і програють на 7-му ході під 7. Сb5+. Не будь любителем. Грай правильно.',
            ru: 'Любители здесь шлёпают 6...Кg4?? и проигрывают на 7-м ходу под 7. Сb5+. Не позорься — сыграй правильно.',
          },
        },
        moves: ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'g6', 'Be3'],
        animateFromPly: 9,
        acceptedSans: ['Bg7'],
        solvedArrows: [{ from: 'g7', to: 'b2', tone: 'green' }],
        proof: {
          label: {
            en: 'Show why jumping to g4 loses immediately',
            uk: 'Показати, чому стрибок на g4 програє одразу',
            ru: 'Показать, почему прыжок на g4 проигрывает сразу',
          },
          baseMoves: ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'g6', 'Be3'],
          demoMoves: ['Ng4', 'Bb5+', 'Bd7', 'Qxg4'],
          arrows: [
            { from: 'b5', to: 'd7', tone: 'orange' },
            { from: 'g4', to: 'd7', tone: 'orange' },
          ],
          caption: {
            en: 'After 7. Bb5+! your bishop is pinned on d7 and White’s queen simply scoops up the knight on g4 for free.',
            uk: 'Після 7. Сb5+! слон на d7 зв’язаний із королем, і білий ферзь безкоштовно забирає коня на g4.',
            ru: 'После 7. Сb5+! твой слон на d7 связан с королём — и белый ферзь спокойно забирает коня на g4 даром.',
          },
        },
        explanation: {
          en: 'Exact! Now your king is ready to castle and 7...Ng4 becomes a REAL threat if White forgets to defend g4. Tap below to see the trap play out on the board.',
          uk: 'Точно! Тепер 7...Кg4 стане реальною загрозою, якщо білі забудуть захистити g4. Глянь нижче, як карається передчасний стрибок.',
          ru: 'Точно! Теперь ты готов к рокировке, а 7...Кg4 станет настоящей угрозой, если белые забудут защитить g4. Нажми ниже, чтобы увидеть саму ловушку на доске.',
        },
      },
      {
        kind: 'move_challenge',
        title: {
          en: 'Trap 2: White Skipped Defending g4',
          uk: 'Пастка 2: Білі забули захистити g4',
          ru: 'Ловушка 2: Белые забыли защитить g4',
        },
        prompt: {
          en: 'Now your bishop IS on g7, and White greedily rushed 7. Qd2? without guarding g4! Punish them immediately — this time a check on b5 won’t save their bishop.',
          uk: 'Тепер слон уже на g7, а білі поспішили 7. Фd2? без захисту g4! Покарай їх одразу — цього разу шах на b5 не рятує слона.',
          ru: 'Теперь твой слон уже на g7, а белые поспешили 7. Фd2?, забыв защитить g4! Накажи их прямо сейчас — на этот раз шах на b5 их не спасёт.',
        },
        voiceByCoach: {
          borg: {
            en: 'AHA! White forgot guard g4! NOW jump knight safe! Go eat white bishop e3!',
            uk: 'АГА! Білі забули захистити g4! ТЕПЕР стрибок коня працює! З’їдай слона e3!',
            ru: 'АГА! Белые забыли защитить g4! ТЕПЕРЬ прыжок коня работает! Сноси слона e3!',
          },
          lera: {
            en: 'Haha, White got impatient and left g4 wide open! NOW that knight jump actually works — punish them!',
            uk: 'Ха, білі забули прикрити g4! Тепер стрибок коня реально працює — карай!',
            ru: 'Ха, белые поторопились и бросили поле g4! Вот ТЕПЕРЬ тот самый прыжок коня работает — наказывай!',
          },
          flencher: {
            en: 'White skipped 7. f3 and rushed 7. Qd2? like a careless amateur. Make them pay right now.',
            uk: 'Білі пропустили 7. f3 і зіграли 7. Фd2?. Змусь їх заплатити прямо зараз.',
            ru: 'Белые забыли 7. f3 и шлёпнули 7. Фd2?. Накажи эту бездарность немедленно.',
          },
        },
        moves: ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'g6', 'Be3', 'Bg7', 'Qd2'],
        animateFromPly: 11,
        acceptedSans: ['Ng4'],
        afterSolveSans: ['Bb5+', 'Bd7', 'Bxd7+', 'Qxd7'],
        solvedArrows: [{ from: 'g4', to: 'e3', tone: 'green' }],
        explanation: {
          en: '7...Ng4! Even after White checks and trades bishops, your queen recaptures on d7 defending g4 — so White loses their crucial dark-squared bishop on e3.',
          uk: '7...Кg4! Навіть після шаха й розміну слонів твій ферзь бере на d7 і захищає коня — білі неминуче втрачають головного слона e3.',
          ru: '7...Кg4! Даже после шаха и размена слонов твой ферзь забирает на d7, прикрывая коня — и белые неизбежно теряют главного чернопольного слона e3.',
        },
      },
      {
        kind: 'move_challenge',
        title: {
          en: 'Trap 3: Premature Flank Attack',
          uk: 'Пастка 3: Передчасний штурм флангу',
          ru: 'Ловушка 3: Преждевременный штурм фланга',
        },
        prompt: {
          en: 'Classic 1800-level club blunder! Your rook X-rays c4, and White tunnel-visioned on attack with 11. h4? instead of retreating their bishop. Win a clean piece!',
          uk: 'Класичний зевок навіть на 1800 Elo! Твоя тура дає рентген на c4, а білі полізли в атаку 11. h4? замість відступу слоном. Виграй чисту фігуру!',
          ru: 'Классический клубный зевок даже на 1800 Elo! Твоя ладья держит под рентгеном c4, а белые увлеклись атакой 11. h4?, забыв увести слона. Выиграй чистую фигуру!',
        },
        voiceByCoach: {
          borg: {
            en: 'White forgot hide bishop c4! Smash d4 horse first, then tower on c8 eat c4 bishop for FREE!',
            uk: 'Білі забули сховати слона c4! Бий коня d4, і твоя башта з’їсть слона на c4 безкоштовно!',
            ru: 'Белые забыли спрятать слона c4! Сначала руби коня на d4 — и твоя башня с c8 заберёт слона бесплатно!',
          },
          lera: {
            en: 'Ooh, free bishop alert! White forgot to retreat — remove the d4-knight first and watch your c8-rook scoop up c4!',
            uk: 'О, безкоштовний слон! Забери коня на d4, і твоя тура з c8 забере слона c4!',
            ru: 'Оп, бесплатный слон! Белые забыли убрать слона — сними коня на d4, и твоя ладья с c8 заберёт фигуру!',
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
          en: '11...Nxd4! removes the ONLY defender of White’s c4-bishop, and 12...Rxc4! scoops up a clean piece right on move 12.',
          uk: '11...Кxd4! знищує єдиного захисника слона c4, і 12...Тxc4! приносить чисту зайву фігуру вже на 12-му ході.',
          ru: '11...Кxd4! уничтожает единственного защитника слона c4, и 12...Лxc4! даёт чистую лишнюю фигуру на 12-м ходу.',
        },
      },
      {
        kind: 'move_challenge',
        title: {
          en: 'Trap 4: The Poisoned Corner Rook',
          uk: 'Пастка 4: Отруєна тура в кутку',
          ru: 'Ловушка 4: Отравленная ладья в углу',
        },
        prompt: {
          en: 'After mass trades in the center, White got greedy and snatched your corner rook with 14. Qxa8?, abandoning their king on c1. Find the killer move threatening mate on c2 and trapping the queen!',
          uk: 'Після розмінів у центрі білі пожадливіли й забрали туру 14. Фxa8?, кинувши свого короля. Знайди убивчий хід із погрозою мату на c2 і поїмкою ферзя!',
          ru: 'После разменов в центре белые позарились на ладью 14. Фxa8?, бросив своего короля. Найди убийственный ход с угрозой мата на c2 и поимкой ферзя!',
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
          en: '14...Bf5!! threatens unstoppable mate on c2! White’s only way to survive is giving up their queen right away — one of the most famous traps in Sicilian history.',
          uk: '14...Сf5!! загрожує невідворотним матом на c2! Єдиний спосіб вижити — одразу віддати ферзя. Одна з найвідоміших пасток у шахах!',
          ru: '14...Сf5!! создаёт неотразимую угрозу мата на c2! Единственный способ не получить мат — сразу отдать ферзя. Одна из самых знаменитых ловушек в истории Сицилианки!',
        },
      },
      {
        kind: 'move_challenge',
        title: {
          en: 'Trap 5: Surviving the Levenfish Attack',
          uk: 'Пастка 5: Атака Левенфіша по центру',
          ru: 'Ловушка 5: Атака Левенфиша по центру',
        },
        prompt: {
          en: 'White surprised you with the tricky 6. f4! Playing the bishop on autopilot walks straight into a crushing central push on e5. Stop that breakthrough right now!',
          uk: 'Білі здивували хитрим 6. f4! Автопілот слоном на g7 потрапляє під розгромний прорив по центру. Зупини цей удар прямо зараз!',
          ru: 'Белые удивили коварным ходом 6. f4! Если на автопилоте вывести слона на g7, сразу прилетит прорыв по центру с разгромом. Останови этот удар прямо сейчас!',
        },
        voiceByCoach: {
          borg: {
            en: 'WATCH OUT! White push 6. f4 want smash center! DO NOT autopilot g7 — bring knight c6 fight e5 right now!',
            uk: 'ОБЕРЕЖНО! 6. f4 готує прорив у центрі! НЕ грай автоматично g7 — виводь коня на c6!',
            ru: 'ОСТОРОЖНО! 6. f4 готовит таран в центре! НЕ играй на автопилоте g7 — бери e5 под контроль конём!',
          },
          lera: {
            en: 'Whoa, Levenfish 6. f4! Don’t autopilot the bishop or White rips the center wide open! Develop your knight to lock down e5.',
            uk: 'Ого, Левенфіш 6. f4! Не грай на автопілоті — виводь коня на c6, щоб заблокувати e5!',
            ru: 'Ого, Атака Левенфиша 6. f4! Не выводи слона на автопилоте — бери поле e5 под контроль конём!',
          },
          flencher: {
            en: '6. f4 — the Levenfish test. Autopilot 6...Bg7? and you get blown off the board. Stop sleeping and clamp down on e5!',
            uk: '6. f4 — тест Левенфіша. Автопілот 6...Сg7? — і тебе знесуть. Контролюй e5!',
            ru: '6. f4 — проверка на автопилот. Шлёпнешь 6...Сg7? — получишь развал в центре. Включай мозг и бери под контроль e5!',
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
            en: 'Show how autopilot gets crushed in the center',
            uk: 'Показати, як автопілот розвалюється в центрі',
            ru: 'Показать, как автопилот разваливается в центре',
          },
          baseMoves: ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'g6', 'f4'],
          demoMoves: ['Bg7', 'e5', 'dxe5', 'fxe5', 'Ng4', 'Bb5+', 'Kf8', 'Ne6+'],
          arrows: [
            { from: 'e6', to: 'd8', tone: 'orange' },
            { from: 'e6', to: 'f8', tone: 'orange' },
          ],
          caption: {
            en: 'White rips open the e-file and finishes with 10. Ne6+!! — a deadly royal fork with a discovered attack on your queen! Playing 6...Nc6! stops the whole attack cold.',
            uk: 'Білі розкривають центр і добивають ходом 10. Кe6+!! — смертельною вилкою з відкритим нападом на ферзя! А точне 6...Кc6! повністю гасить атаку.',
            ru: 'Белые вскрывают центр и добивают ударом 10. Кe6+!! — вилкой с вскрытым нападением на ферзя! А точный ход 6...Кc6! полностью обезвреживает всю атаку.',
          },
        },
        explanation: {
          en: '6...Nc6! locks down e5 and pressures d4 — now White’s central push fails and you finish developing smoothly next move. All 5 Dragon traps mastered!',
          uk: '6...Кc6! бере e5 під повний контроль і тисне на d4 — прорив білих не проходить, і далі ти спокійно виводиш слона. Усі 5 пасток Дракона пройдено!',
          ru: '6...Кc6! берёт поле e5 под жёсткий контроль и давит на d4 — прорыв белых не работает, и следующим ходом спокойно выводишь слона. Все 5 ловушек Дракона пройдены!',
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
      title: trap.title[lang],
      voiceByCoach: resolveVoice(trap.voiceByCoach, lang),
      solvedVoiceByCoach: resolveVoice(trap.solvedVoiceByCoach, lang),
      ctaLabel: trap.ctaLabel?.[lang],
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
