import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Chess } from 'chess.js';
import { CheckCircle2, Flame, Lightbulb, RefreshCw, Sparkles, Trophy } from 'lucide-react';
import { loadFamilyTree, loadOpeningsIndex } from '../data/openingsLoader';
import { db, recordActivity } from '../db/database';
import { ensureSrsCardsForVariation, extractVariationLines, gradeSrsCard } from '../engine/srsEngine';
import { ChessBoard, type BoardArrow } from '../components/chess/ChessBoard';
import { MoveRatingBadge } from '../components/chess/MoveRatingBadge';
import { CustomSelect } from '../components/ui/CustomSelect';
import { useT } from '../i18n/useT';
import { getAllOpeningNameAliases, localizeOpeningName, localizeVariationName } from '../i18n/openingNames';
import { useAppStore } from '../store/useAppStore';
import { INITIAL_FEN } from '../utils/chessHelpers';
import { formatPlySan } from '../utils/treeHelpers';
import { playErrorSound, playMoveSound, playSuccessSound } from '../utils/sound';
import type {
  MoveRating,
  OpeningFamilySummary,
  OpeningFamilyTree,
  OpeningStep,
  Side,
  SrsCard,
} from '../types/chess';

type TrainMode = 'learn' | 'practice';

export function TrainerPage() {
  const t = useT();
  const [searchParams, setSearchParams] = useSearchParams();
  const { lang, lastFamilyId, setLastFamilyId } = useAppStore();

  const initialOpening = searchParams.get('opening') || lastFamilyId || 'kings-gambit';
  const initialVariation = searchParams.get('variation') || '';

  const [families, setFamilies] = useState<OpeningFamilySummary[]>([]);
  const [family, setFamily] = useState<OpeningFamilyTree | null>(null);
  const [selectedFamilyId, setSelectedFamilyId] = useState(initialOpening);
  const [selectedVarId, setSelectedVarId] = useState(initialVariation);
  const [playSide, setPlaySide] = useState<Side>('white');
  const [mode, setMode] = useState<TrainMode>('practice');

  // Learn mode line state
  const [lines, setLines] = useState<OpeningStep[][]>([]);
  const [lineIdx, setLineIdx] = useState(0);
  const [stepIdx, setStepIdx] = useState(0);

  // Practice SRS state
  const [srsCards, setSrsCards] = useState<SrsCard[]>([]);
  const [cardIdx, setCardIdx] = useState(0);
  const [cardHadError, setCardHadError] = useState(false);

  // Shared board feedback
  const [status, setStatus] = useState<'turn' | 'correct' | 'wrong' | 'complete'>('turn');
  const [showHint, setShowHint] = useState(false);
  const [lastMove, setLastMove] = useState<{ from: string; to: string } | null>(null);
  const [ratingBadge, setRatingBadge] = useState<{ square: string; rating: MoveRating } | null>(null);
  const [streakDays, setStreakDays] = useState(0);

  useEffect(() => {
    void loadOpeningsIndex().then((idx) => setFamilies(idx.families));
    void db.userStats.get('global').then((st) => {
      if (st) setStreakDays(st.streakDays);
    });
  }, []);

  // Load family tree & reset trainer session
  useEffect(() => {
    let alive = true;
    setLastFamilyId(selectedFamilyId);
    loadFamilyTree(selectedFamilyId)
      .then((data) => {
        if (!alive) return;
        setFamily(data);
        setPlaySide(data.side);
        const matchedVar =
          data.variations.find((v) => v.id === selectedVarId) ?? data.variations[0] ?? null;
        if (matchedVar) {
          setSelectedVarId(matchedVar.id);
        }
      })
      .catch(() => {
        if (alive) setFamily(null);
      });
    return () => {
      alive = false;
    };
  }, [selectedFamilyId, selectedVarId, setLastFamilyId]);

  const activeVariation = useMemo(() => {
    if (!family) return null;
    return family.variations.find((v) => v.id === selectedVarId) ?? family.variations[0] ?? null;
  }, [family, selectedVarId]);

  // Build Learn lines & SRS cards whenever variation or playSide changes
  useEffect(() => {
    if (!family || !activeVariation) return;
    let alive = true;

    const extracted = extractVariationLines(family, activeVariation, 8);
    setLines(extracted);
    setLineIdx(0);
    setStepIdx(0);
    setStatus('turn');
    setShowHint(false);
    setLastMove(null);
    setRatingBadge(null);

    void ensureSrsCardsForVariation(family, activeVariation, playSide).then((cards) => {
      if (!alive) return;
      // Sort due cards first
      const sorted = [...cards].sort((a, b) => a.dueAt - b.dueAt);
      setSrsCards(sorted);
      setCardIdx(0);
      setCardHadError(false);
    });

    return () => {
      alive = false;
    };
  }, [activeVariation, family, playSide]);

  const currentLine = lines[lineIdx] ?? [];
  const currentCard = srsCards[cardIdx] ?? null;

  // Auto-play opponent moves in Learn mode
  useEffect(() => {
    if (mode !== 'learn' || status === 'complete') return;
    if (!currentLine.length || stepIdx >= currentLine.length) return;

    const step = currentLine[stepIdx];
    const mover: Side = step.ply % 2 === 1 ? 'white' : 'black';
    if (mover !== playSide) {
      const timer = window.setTimeout(() => {
        playMoveSound(step.san.includes('x'));
        setLastMove({ from: step.uci.slice(0, 2), to: step.uci.slice(2, 4) });
        setRatingBadge({ square: step.uci.slice(2, 4), rating: 'book' });
        if (stepIdx + 1 >= currentLine.length) {
          setStatus('complete');
          playSuccessSound();
        } else {
          setStepIdx((s) => s + 1);
        }
      }, 360);
      return () => window.clearTimeout(timer);
    }
  }, [currentLine, mode, playSide, status, stepIdx]);

  // Compute current FEN & expected UCI for either mode
  const { currentFen, expectedUci, expectedSan, progressPct } = useMemo(() => {
    if (mode === 'practice') {
      if (!currentCard) {
        return { currentFen: family?.rootFen ?? INITIAL_FEN, expectedUci: '', expectedSan: '', progressPct: 100 };
      }
      const solvedFen = status === 'correct'
        ? currentCard.lineMoves[currentCard.lineMoves.length - 1]?.fen ?? currentCard.fen
        : currentCard.fen;
      const pct = srsCards.length ? Math.round(((cardIdx + (status === 'correct' ? 1 : 0)) / srsCards.length) * 100) : 0;
      return {
        currentFen: solvedFen,
        expectedUci: currentCard.expectedUci,
        expectedSan: currentCard.expectedSan,
        progressPct: pct,
      };
    }

    // Learn mode
    const fen = stepIdx > 0 ? currentLine[stepIdx - 1]?.fen ?? INITIAL_FEN : INITIAL_FEN;
    const step = currentLine[stepIdx];
    const pct = currentLine.length ? Math.round((stepIdx / currentLine.length) * 100) : 0;
    return {
      currentFen: fen,
      expectedUci: step?.uci ?? '',
      expectedSan: step?.san ?? '',
      progressPct: pct,
    };
  }, [cardIdx, currentCard, currentLine, family, mode, srsCards.length, status, stepIdx]);

  const arrows: BoardArrow[] = useMemo(() => {
    const shouldGuide = (mode === 'learn' && status === 'turn') || showHint;
    if (!shouldGuide || !expectedUci || expectedUci.length < 4) return [];
    return [
      {
        from: expectedUci.slice(0, 2),
        to: expectedUci.slice(2, 4),
        color: mode === 'learn' ? 'rgba(38, 194, 163, 0.85)' : 'rgba(247, 198, 49, 0.9)',
      },
    ];
  }, [expectedUci, mode, showHint, status]);

  const advanceNextCard = useCallback(() => {
    setShowHint(false);
    setRatingBadge(null);
    setLastMove(null);
    setCardHadError(false);

    if (cardIdx + 1 < srsCards.length) {
      setCardIdx((c) => c + 1);
      setStatus('turn');
    } else {
      setStatus('complete');
      playSuccessSound();
    }
  }, [cardIdx, srsCards.length]);

  const handleBoardMove = useCallback(
    (from: string, to: string, promotion?: string) => {
      if (status === 'complete' || (mode === 'practice' && status === 'correct')) return false;
      const chess = new Chess(currentFen);
      const move = chess.move({ from, to, promotion: promotion || 'q' });
      if (!move) return false;

      const playedUci = `${move.from}${move.to}${move.promotion ?? ''}`;
      if (playedUci === expectedUci) {
        playSuccessSound();
        setShowHint(false);
        setLastMove({ from, to });
        setRatingBadge({ square: to, rating: 'best' });

        if (mode === 'practice' && currentCard) {
          setStatus('correct');
          void gradeSrsCard(currentCard, !cardHadError).then((updated) => {
            setSrsCards((prev) => prev.map((c) => (c.id === updated.id ? updated : c)));
          });
          void recordActivity('drill').then((st) => setStreakDays(st.streakDays));
          window.setTimeout(advanceNextCard, 650);
        } else {
          // Learn mode
          if (stepIdx + 1 >= currentLine.length) {
            setStepIdx(currentLine.length);
            setStatus('complete');
            void recordActivity('drill').then((st) => setStreakDays(st.streakDays));
          } else {
            setStatus('turn');
            setStepIdx((s) => s + 1);
          }
        }
        return true;
      }

      // Wrong move
      playErrorSound();
      setStatus('wrong');
      setCardHadError(true);
      setRatingBadge({ square: to, rating: 'mistake' });
      return false;
    },
    [advanceNextCard, cardHadError, currentCard, currentFen, currentLine.length, expectedUci, mode, status, stepIdx],
  );

  const dueCount = useMemo(() => srsCards.filter((c) => c.dueAt <= Date.now()).length, [srsCards]);
  const masteredCount = useMemo(() => srsCards.filter((c) => c.reps >= 2).length, [srsCards]);

  const restartSession = () => {
    setStatus('turn');
    setShowHint(false);
    setLastMove(null);
    setRatingBadge(null);
    setCardHadError(false);
    if (mode === 'practice') {
      setCardIdx(0);
    } else {
      setStepIdx(0);
    }
  };

  const nextLearnLine = () => {
    setLineIdx((idx) => (idx + 1) % Math.max(1, lines.length));
    setStepIdx(0);
    setStatus('turn');
    setShowHint(false);
    setLastMove(null);
    setRatingBadge(null);
  };

  return (
    <div className="mx-auto flex w-full max-w-[1480px] flex-col gap-4 px-3 py-3 sm:px-5 sm:py-4 lg:h-screen lg:flex-row lg:items-center lg:justify-center lg:gap-6 lg:overflow-hidden">
      {/* LEFT: Full-Scale Chess.com Board + Duolingo Progress Bar */}
      <div className="flex w-full shrink-0 flex-col items-center gap-3 lg:w-auto">
        <div className="w-full max-w-[600px] lg:w-[min(calc(100vh-56px),calc(100vw-650px),780px)] lg:max-w-none">
          <div className="mb-2.5 h-3.5 w-full overflow-hidden rounded-full bg-[#242934] shadow-inner">
            <div
              className="h-full rounded-full bg-[#81b64c] transition-[width] duration-300"
              style={{ width: `${Math.max(4, progressPct)}%` }}
            />
          </div>

          <ChessBoard
            fen={currentFen}
            orientation={playSide}
            lastMove={lastMove}
            moveRating={ratingBadge}
            arrows={arrows}
            hintSquare={showHint && expectedUci ? expectedUci.slice(0, 2) : null}
            onMove={handleBoardMove}
          />
        </div>
      </div>

      {/* RIGHT: Tall Trainer Panel matching Board Height */}
      <div className="flex min-w-0 flex-1 flex-col gap-4 rounded-2xl bg-[#242934] p-5 shadow-[0_8px_24px_rgba(0,0,0,0.35)] lg:h-[min(calc(100vh-36px),800px)] lg:min-w-[380px] lg:max-w-[520px]">
        {/* Header + Streak + Mode Toggle */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/8 pb-3.5">
          <div className="flex items-center gap-2.5">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#ffa459] shadow-[0_3px_0_#c46c22]">
              <Flame className="h-5 w-5 fill-white text-white" />
            </span>
            <h1 className="text-xl font-black tracking-tight text-white">{t.trainer.title}</h1>
          </div>

          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-xl bg-[#1b1f27] px-3 py-1.5 text-sm font-black text-[#ffa459]">
              <Flame className="h-4 w-4 fill-current" />
              <span>{streakDays}</span>
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-xl bg-[#1b1f27] px-3 py-1.5 text-sm font-black text-[#81b64c]">
              <Trophy className="h-4 w-4" />
              <span>
                {masteredCount}/{srsCards.length}
              </span>
            </span>
          </div>
        </div>

        {/* Learn / Practice Mode Toggle */}
        <div className="grid grid-cols-2 gap-1 rounded-xl bg-[#181b22] p-1">
          {(['learn', 'practice'] as const).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => {
                setMode(m);
                setStatus('turn');
                setShowHint(false);
                setLastMove(null);
                setRatingBadge(null);
                setStepIdx(0);
                setCardIdx(0);
              }}
              className={`rounded-lg py-2 text-sm font-black transition ${
                mode === m ? 'bg-[#81b64c] text-white' : 'text-[#98a4b8] hover:text-white'
              }`}
            >
              {m === 'learn' ? t.trainer.learn : t.trainer.practice}
            </button>
          ))}
        </div>

        {/* Opening & Variation Pickers */}
        <div className="grid grid-cols-1 gap-2.5">
          <CustomSelect
            value={selectedFamilyId}
            onChange={(val) => {
              setSelectedFamilyId(val);
              setSelectedVarId('');
              setSearchParams({ opening: val });
            }}
            ariaLabel={t.trainer.pickOpening}
            searchPlaceholder={t.library.searchPlaceholder}
            options={families.map((f) => ({
              value: f.id,
              label: localizeOpeningName(f.id, f.name, lang),
              badge: f.rootPgn,
              searchText: `${getAllOpeningNameAliases(f.id, f.name)} ${f.ecoRange}`,
            }))}
          />

          <CustomSelect
            value={activeVariation?.id ?? ''}
            onChange={(val) => {
              setSelectedVarId(val);
              setSearchParams({ opening: selectedFamilyId, variation: val });
            }}
            ariaLabel="Variation"
            searchable={(family?.variations.length ?? 0) > 8}
            searchPlaceholder={t.library.searchPlaceholder}
            options={(family?.variations ?? []).map((v) => ({
              value: v.id,
              label: localizeVariationName(v.name, lang),
              badge: v.trigger,
              searchText: v.name,
            }))}
          />
        </div>

        {/* Side switcher */}
        <div className="grid grid-cols-2 gap-2.5">
          {(['white', 'black'] as const).map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setPlaySide(s)}
              className={`flex items-center justify-center gap-2 rounded-xl border-2 py-2.5 text-sm font-black transition ${
                playSide === s
                  ? 'border-[#81b64c] bg-[#81b64c]/18 text-white'
                  : 'border-transparent bg-[#2e3442] text-[#98a4b8] hover:text-white'
              }`}
            >
              <img src={s === 'white' ? '/pieces/wK.svg?v=maestro' : '/pieces/bK.svg?v=maestro'} alt="" className="h-6 w-6" />
              <span>{s === 'white' ? t.trainer.playForWhite : t.trainer.playForBlack}</span>
            </button>
          ))}
        </div>

        {/* Vibrant Status Card */}
        <div className="flex flex-1 flex-col items-center justify-center gap-3 rounded-2xl bg-[#1b1f27] p-6 text-center">
            {status === 'complete' ? (
              <>
                <span className="flex h-16 w-16 items-center justify-center rounded-full bg-[#81b64c] shadow-[0_4px_0_#5c8a31]">
                  <CheckCircle2 className="h-9 w-9 text-white" />
                </span>
                <p className="text-xl font-black text-white">
                  {mode === 'practice' ? t.trainer.allCaughtUp : t.trainer.lineComplete}
                </p>
              </>
            ) : status === 'correct' ? (
              <>
                <MoveRatingBadge rating="best" size="lg" />
                <p className="text-xl font-black text-[#a8e66d]">{t.trainer.correct}</p>
              </>
            ) : status === 'wrong' ? (
              <>
                <MoveRatingBadge rating="mistake" size="lg" />
                <p className="text-lg font-black text-[#ffb777]">{t.trainer.tryAgain}</p>
              </>
            ) : (
              <>
                <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[#26c2a3] shadow-[0_4px_0_#188c75]">
                  <Sparkles className="h-7 w-7 text-white" />
                </span>
                <p className="text-xl font-black text-white">{t.trainer.yourTurn}</p>
                {mode === 'learn' && expectedSan && (
                  <span className="rounded-xl bg-[#26c2a3]/20 px-3.5 py-1.5 font-mono text-base font-black text-[#58ebd0]">
                    {expectedSan}
                  </span>
                )}
              </>
            )}

            {/* Compact line preview chips */}
            {mode === 'practice' && currentCard && currentCard.lineMoves.length > 1 && (
              <div className="mt-2 flex flex-wrap justify-center gap-1.5">
                {currentCard.lineMoves.slice(0, -1).map((m) => (
                  <span
                    key={m.ply}
                    className="rounded-lg bg-[#2e3442] px-2 py-0.5 font-mono text-xs font-bold text-[#c4cedf]"
                  >
                    {formatPlySan(m.ply, m.san)}
                  </span>
                ))}
              </div>
            )}
          </div>

          {/* Bottom Tactile Actions */}
          <div className="flex gap-2.5">
            {status === 'complete' ? (
              <>
                <button
                  type="button"
                  onClick={restartSession}
                  className="btn-tactile btn-slate flex flex-1 items-center justify-center gap-2 rounded-xl py-3 text-sm font-black"
                >
                  <RefreshCw className="h-4 w-4" />
                  <span>{t.trainer.restart}</span>
                </button>
                {mode === 'learn' && lines.length > 1 && (
                  <button
                    type="button"
                    onClick={nextLearnLine}
                    className="btn-tactile btn-green flex flex-1 items-center justify-center gap-2 rounded-xl py-3 text-sm font-black"
                  >
                    <span>{t.trainer.nextLine}</span>
                  </button>
                )}
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => setShowHint(true)}
                  className="btn-tactile btn-slate flex flex-1 items-center justify-center gap-2 rounded-xl py-3 text-sm font-black"
                >
                  <Lightbulb className="h-4.5 w-4.5 text-[#f7c631]" />
                  <span>
                    {t.trainer.hint} {showHint && expectedSan ? `(${expectedSan})` : ''}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={restartSession}
                  className="btn-tactile btn-slate flex h-12 w-12 items-center justify-center rounded-xl"
                  title={t.trainer.restart}
                >
                  <RefreshCw className="h-4.5 w-4.5" />
                </button>
              </>
            )}
          </div>

          {/* Due counter footer */}
          {mode === 'practice' && (
            <div className="flex items-center justify-between text-xs font-extrabold text-[#98a4b8]">
              <span>
                {t.trainer.dueNow}: {dueCount}
              </span>
              <span>
                {Math.min(cardIdx + 1, srsCards.length)} / {srsCards.length}
              </span>
            </div>
          )}
      </div>
    </div>
  );
}
