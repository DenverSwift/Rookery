import { useCallback, useEffect, useMemo, useState } from 'react';
import { Chess } from 'chess.js';
import { ArrowRight, CheckCircle2, Lightbulb, Puzzle, Trash2 } from 'lucide-react';
import { CURATED_OPENING_PUZZLES } from '../data/curatedPuzzles';
import { db, recordActivity } from '../db/database';
import { ChessBoard, type BoardArrow } from '../components/chess/ChessBoard';
import { MoveRatingBadge } from '../components/chess/MoveRatingBadge';
import { CustomSelect } from '../components/ui/CustomSelect';
import { useT } from '../i18n/useT';
import { getAllOpeningNameAliases, localizeOpeningName, localizePuzzleTitle } from '../i18n/openingNames';
import { useAppStore } from '../store/useAppStore';
import { playErrorSound, playSuccessSound } from '../utils/sound';
import type { CustomPuzzle, MoveRating } from '../types/chess';

type PuzzleTab = 'curated' | 'saved';

export function PuzzlesPage() {
  const t = useT();
  const lang = useAppStore((s) => s.lang);
  const [tab, setTab] = useState<PuzzleTab>('curated');
  const [savedPuzzles, setSavedPuzzles] = useState<CustomPuzzle[]>([]);
  const [familyFilter, setFamilyFilter] = useState<string>('all');
  const [idx, setIdx] = useState(0);

  const [state, setState] = useState<'solving' | 'solved' | 'wrong'>('solving');
  const [showHint, setShowHint] = useState(false);
  const [solvedFen, setSolvedFen] = useState<string | null>(null);
  const [lastMove, setLastMove] = useState<{ from: string; to: string } | null>(null);
  const [ratingBadge, setRatingBadge] = useState<{ square: string; rating: MoveRating } | null>(null);

  useEffect(() => {
    void db.puzzles.orderBy('createdAt').reverse().toArray().then(setSavedPuzzles);
  }, []);

  const pool = tab === 'curated' ? CURATED_OPENING_PUZZLES : savedPuzzles;

  const uniqueFamilies = useMemo(() => {
    const map = new Map<string, string>();
    for (const p of pool) {
      map.set(p.familyId, p.familyName);
    }
    return Array.from(map.entries());
  }, [pool]);

  const filtered = useMemo(() => {
    if (familyFilter === 'all') return pool;
    return pool.filter((p) => p.familyId === familyFilter);
  }, [familyFilter, pool]);

  const current = filtered[idx % Math.max(1, filtered.length)] ?? null;

  const resetPuzzleView = () => {
    setState('solving');
    setShowHint(false);
    setSolvedFen(null);
    setLastMove(null);
    setRatingBadge(null);
  };

  const handleMove = useCallback(
    (from: string, to: string, promotion?: string) => {
      if (!current || state === 'solved') return false;
      const chess = new Chess(current.fen);
      const move = chess.move({ from, to, promotion: promotion || 'q' });
      if (!move) return false;

      const uci = `${move.from}${move.to}${move.promotion ?? ''}`;
      if (uci === current.solutionUci) {
        playSuccessSound();
        setState('solved');
        setShowHint(false);
        setSolvedFen(chess.fen());
        setLastMove({ from, to });
        setRatingBadge({ square: to, rating: 'brilliant' });
        void recordActivity('puzzle');
        if (current.source === 'explorer') {
          void db.puzzles.update(current.id, {
            solvedCount: current.solvedCount + 1,
            attempts: current.attempts + 1,
          });
        }
        return true;
      }

      playErrorSound();
      setState('wrong');
      setRatingBadge({ square: to, rating: 'mistake' });
      return false;
    },
    [current, state],
  );

  const handleNext = () => {
    setIdx((prev) => (prev + 1) % Math.max(1, filtered.length));
    resetPuzzleView();
  };

  const handleDeleteSaved = async (id: string) => {
    await db.puzzles.delete(id);
    setSavedPuzzles((prev) => prev.filter((p) => p.id !== id));
    setIdx(0);
    resetPuzzleView();
  };

  const arrows: BoardArrow[] = useMemo(() => {
    if (!showHint || !current || current.solutionUci.length < 4) return [];
    return [
      {
        from: current.solutionUci.slice(0, 2),
        to: current.solutionUci.slice(2, 4),
        color: 'rgba(247, 198, 49, 0.9)',
      },
    ];
  }, [current, showHint]);

  return (
    <div className="mx-auto flex w-full max-w-[1480px] flex-col gap-4 px-3 py-3 sm:px-5 sm:py-4 lg:h-screen lg:flex-row lg:items-center lg:justify-center lg:gap-6 lg:overflow-hidden">
      {!current ? (
        <div className="flex w-full max-w-2xl flex-col items-center justify-center gap-4 rounded-2xl bg-[#242934] px-6 py-20 text-center">
          <div className="inline-flex rounded-xl bg-[#181b22] p-1">
            <button
              type="button"
              onClick={() => {
                setTab('curated');
                setFamilyFilter('all');
                setIdx(0);
                resetPuzzleView();
              }}
              className="rounded-lg px-4 py-2 text-sm font-black text-[#98a4b8] hover:text-white"
            >
              {t.puzzles.curated} ({CURATED_OPENING_PUZZLES.length})
            </button>
            <button
              type="button"
              onClick={() => setTab('saved')}
              className="rounded-lg bg-[#4aa3ff] px-4 py-2 text-sm font-black text-white"
            >
              {t.puzzles.saved} ({savedPuzzles.length})
            </button>
          </div>
          <Puzzle className="h-14 w-14 text-[#4aa3ff]/50" />
          <p className="max-w-sm text-base font-extrabold text-[#98a4b8]">{t.puzzles.emptySaved}</p>
        </div>
      ) : (
        <>
          {/* LEFT: Full-Scale Chess.com Board */}
          <div className="flex w-full shrink-0 justify-center lg:w-auto">
            <div className="w-full max-w-[600px] lg:w-[min(calc(100vh-36px),calc(100vw-650px),780px)] lg:max-w-none">
              <ChessBoard
                fen={solvedFen ?? current.fen}
                orientation={current.side}
                lastMove={lastMove}
                moveRating={ratingBadge}
                arrows={arrows}
                hintSquare={showHint ? current.solutionUci.slice(0, 2) : null}
                onMove={handleMove}
              />
            </div>
          </div>

          {/* RIGHT: Tall Puzzle Inspector Panel */}
          <div className="flex min-w-0 flex-1 flex-col gap-4 rounded-2xl bg-[#242934] p-5 shadow-[0_8px_24px_rgba(0,0,0,0.35)] lg:h-[min(calc(100vh-36px),780px)] lg:min-w-[380px] lg:max-w-[520px]">
            {/* Top Header inside Panel */}
            <div className="flex items-center justify-between gap-2 border-b border-white/8 pb-3.5">
              <div className="flex items-center gap-2.5">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#4aa3ff] shadow-[0_3px_0_#2573c4]">
                  <Puzzle className="h-5 w-5 text-white" strokeWidth={2.5} />
                </span>
                <h1 className="text-xl font-black tracking-tight text-white">{t.puzzles.title}</h1>
              </div>

              <div className="inline-flex rounded-xl bg-[#181b22] p-1">
                <button
                  type="button"
                  onClick={() => {
                    setTab('curated');
                    setFamilyFilter('all');
                    setIdx(0);
                    resetPuzzleView();
                  }}
                  className={`rounded-lg px-3 py-1.5 text-xs font-black transition ${
                    tab === 'curated' ? 'bg-[#4aa3ff] text-white' : 'text-[#98a4b8] hover:text-white'
                  }`}
                >
                  {t.puzzles.curated} ({CURATED_OPENING_PUZZLES.length})
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setTab('saved');
                    setFamilyFilter('all');
                    setIdx(0);
                    resetPuzzleView();
                  }}
                  className={`rounded-lg px-3 py-1.5 text-xs font-black transition ${
                    tab === 'saved' ? 'bg-[#4aa3ff] text-white' : 'text-[#98a4b8] hover:text-white'
                  }`}
                >
                  {t.puzzles.saved} ({savedPuzzles.length})
                </button>
              </div>
            </div>

            {uniqueFamilies.length > 1 && (
              <CustomSelect
                value={familyFilter}
                onChange={(val) => {
                  setFamilyFilter(val);
                  setIdx(0);
                  resetPuzzleView();
                }}
                ariaLabel={t.puzzles.filterAll}
                accent="blue"
                searchable={false}
                options={[
                  { value: 'all', label: t.puzzles.filterAll },
                  ...uniqueFamilies.map(([id, name]) => ({
                    value: id,
                    label: localizeOpeningName(id, name, lang),
                    searchText: getAllOpeningNameAliases(id, name),
                  })),
                ]}
              />
            )}

            <div className="flex items-start justify-between gap-2">
              <div>
                <span className="inline-flex items-center gap-1.5 rounded-lg bg-[#1b1f27] px-3 py-1 text-xs font-black text-[#b0ec74]">
                  <img
                    src={current.side === 'white' ? '/pieces/wK.svg?v=maestro' : '/pieces/bK.svg?v=maestro'}
                    alt=""
                    className="h-4.5 w-4.5"
                  />
                  <span>{localizeOpeningName(current.familyId, current.familyName, lang)}</span>
                </span>
                <h2 className="mt-2 text-2xl font-black leading-snug text-white">
                  {localizePuzzleTitle(current.id, current.title, lang)}
                </h2>
              </div>

              {current.source === 'explorer' && (
                <button
                  type="button"
                  onClick={() => void handleDeleteSaved(current.id)}
                  className="rounded-xl bg-[#2e3442] p-2.5 text-[#98a4b8] hover:bg-[#fa412d]/20 hover:text-[#fa412d]"
                  title={t.puzzles.deletePuzzle}
                >
                  <Trash2 className="h-4.5 w-4.5" />
                </button>
              )}
            </div>

            <div className="flex flex-1 flex-col items-center justify-center gap-3 rounded-2xl bg-[#1b1f27] p-6 text-center">
              {state === 'solved' ? (
                <>
                  <span className="flex h-16 w-16 items-center justify-center rounded-full bg-[#26c2a3] shadow-[0_4px_0_#188c75]">
                    <CheckCircle2 className="h-9 w-9 text-white" />
                  </span>
                  <p className="text-2xl font-black text-[#58ebd0]">{t.puzzles.solved}</p>
                  <span className="rounded-xl bg-[#81b64c]/20 px-4 py-1.5 font-mono text-lg font-black text-[#b0ec74]">
                    {current.solutionSan}!
                  </span>
                </>
              ) : state === 'wrong' ? (
                <>
                  <MoveRatingBadge rating="mistake" size="lg" />
                  <p className="text-xl font-black text-[#ffb777]">{t.puzzles.wrongMove}</p>
                </>
              ) : (
                <>
                  <span className="flex h-16 w-16 items-center justify-center rounded-2xl bg-[#4aa3ff] shadow-[0_4px_0_#2573c4]">
                    <Puzzle className="h-8 w-8 text-white" />
                  </span>
                  <p className="text-2xl font-black text-white">{t.puzzles.solvePrompt}</p>
                </>
              )}
            </div>

            <div className="flex gap-2.5">
              {state === 'solved' ? (
                <button
                  type="button"
                  onClick={handleNext}
                  className="btn-tactile btn-green flex flex-1 items-center justify-center gap-2 rounded-xl py-4 text-base font-black"
                >
                  <span>{t.puzzles.nextPuzzle}</span>
                  <ArrowRight className="h-5 w-5" strokeWidth={2.8} />
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => setShowHint(true)}
                    className="btn-tactile btn-slate flex flex-1 items-center justify-center gap-2 rounded-xl py-3.5 text-base font-black"
                  >
                    <Lightbulb className="h-5 w-5 text-[#f7c631]" />
                    <span>
                      {t.puzzles.showHint} {showHint ? `(${current.solutionSan})` : ''}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={handleNext}
                    className="btn-tactile btn-slate flex items-center justify-center rounded-xl px-5 py-3.5 text-base font-black"
                    title={t.puzzles.nextPuzzle}
                  >
                    <ArrowRight className="h-5 w-5" />
                  </button>
                </>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
