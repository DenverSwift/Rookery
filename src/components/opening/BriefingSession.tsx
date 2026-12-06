import { useCallback, useMemo, useState } from 'react';
import { Chess } from 'chess.js';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  CheckCircle2,
  Lightbulb,
  Sparkles,
  Target,
  X,
} from 'lucide-react';
import { ChessBoard, type BoardArrow } from '../chess/ChessBoard';
import type { ResolvedOpeningBriefing } from '../../data/openingBriefings';
import type { Lang, MoveRating } from '../../types/chess';
import { playErrorSound, playMoveSound, playSuccessSound } from '../../utils/sound';

interface BriefingSessionProps {
  briefing: ResolvedOpeningBriefing;
  openingTitle: string;
  sideOverride?: 'white' | 'black';
  lang: Lang;
  onComplete: (quizScore: number, quizTotal: number) => void;
  onClose: () => void;
}

export function BriefingSession({
  briefing,
  openingTitle,
  sideOverride,
  lang,
  onComplete,
  onClose,
}: BriefingSessionProps) {
  const [stepIdx, setStepIdx] = useState(0);
  const [challengeSolved, setChallengeSolved] = useState(false);
  const [challengeFenOverride, setChallengeFenOverride] = useState<string | null>(null);
  const [challengeLastMove, setChallengeLastMove] = useState<{ from: string; to: string } | null>(null);
  const [challengeBadge, setChallengeBadge] = useState<{ square: string; rating: MoveRating } | null>(null);
  const [challengeWrongSan, setChallengeWrongSan] = useState<string | null>(null);
  const [challengeHintLevel, setChallengeHintLevel] = useState<0 | 1 | 2>(0);
  const [challengeClean, setChallengeClean] = useState(true);

  const [selectedQuizIdx, setSelectedQuizIdx] = useState<number | null>(null);
  const [quizCorrect, setQuizCorrect] = useState(false);

  const step = briefing.steps[stepIdx];
  const totalSteps = briefing.steps.length;
  const progressPct = Math.round(((stepIdx + 1) / Math.max(1, totalSteps)) * 100);

  const resetStepInteraction = useCallback(() => {
    setChallengeSolved(false);
    setChallengeFenOverride(null);
    setChallengeLastMove(null);
    setChallengeBadge(null);
    setChallengeWrongSan(null);
    setChallengeHintLevel(0);
    setSelectedQuizIdx(null);
  }, []);

  const handleBoardMove = useCallback(
    (from: string, to: string, promotion?: string) => {
      if (!step || step.kind !== 'move_challenge' || challengeSolved) return false;
      const chess = new Chess(step.fen);
      const move = chess.move({ from, to, promotion: promotion || 'q' });
      if (!move) return false;

      const uci = `${move.from}${move.to}${move.promotion ?? ''}`;
      if (step.acceptedUcis?.includes(uci)) {
        playSuccessSound();
        setChallengeFenOverride(chess.fen());
        setChallengeLastMove({ from, to });
        setChallengeBadge({ square: to, rating: 'best' });
        setChallengeWrongSan(null);
        setChallengeHintLevel(0);
        setChallengeSolved(true);
        return true;
      }

      playErrorSound();
      setChallengeClean(false);
      setChallengeWrongSan(move.san);
      return false;
    },
    [challengeSolved, step],
  );

  const handleSelectQuizOption = (idx: number) => {
    if (!step || step.kind !== 'quiz' || selectedQuizIdx !== null) return;
    setSelectedQuizIdx(idx);
    const ok = idx === step.correctIndex;
    setQuizCorrect(ok);
    if (ok) {
      playSuccessSound();
    } else {
      playErrorSound();
    }
  };

  const handleNext = () => {
    if (stepIdx + 1 < totalSteps) {
      playMoveSound(false);
      resetStepInteraction();
      setStepIdx((i) => i + 1);
      return;
    }
    const quizTotal = briefing.steps.filter((s) => s.kind === 'move_challenge' || s.kind === 'quiz').length;
    const score = (challengeClean ? 1 : 0) + (quizCorrect ? 1 : 0);
    onComplete(Math.min(quizTotal, score), Math.max(1, quizTotal));
  };

  const handlePrev = () => {
    if (stepIdx <= 0) return;
    resetStepInteraction();
    setStepIdx((i) => i - 1);
  };

  const activeArrows: BoardArrow[] = useMemo(() => {
    if (!step) return [];
    if (step.kind === 'move_challenge' && !challengeSolved) {
      if (challengeHintLevel === 2 && step.acceptedUcis?.[0]) {
        const uci = step.acceptedUcis[0];
        return [{ from: uci.slice(0, 2), to: uci.slice(2, 4), color: 'rgba(129, 182, 76, 0.92)' }];
      }
      return [];
    }
    return step.arrows;
  }, [challengeHintLevel, challengeSolved, step]);

  const hintSquare = useMemo(() => {
    if (!step || step.kind !== 'move_challenge' || challengeSolved || challengeHintLevel !== 1) return null;
    const uci = step.acceptedUcis?.[0];
    return uci && uci.length >= 2 ? uci.slice(0, 2) : null;
  }, [challengeHintLevel, challengeSolved, step]);

  if (!step) return null;

  const canAdvance =
    step.kind === 'idea' ||
    step.kind === 'plan' ||
    (step.kind === 'move_challenge' && challengeSolved) ||
    (step.kind === 'quiz' && selectedQuizIdx !== null);

  const kindLabel =
    step.kind === 'idea'
      ? lang === 'ru'
        ? 'Главная идея'
        : lang === 'uk'
          ? 'Головна ідея'
          : 'Core Idea'
      : step.kind === 'plan'
        ? lang === 'ru'
          ? 'План игры'
          : lang === 'uk'
            ? 'План гри'
            : 'Middlegame Plan'
        : step.kind === 'move_challenge'
          ? lang === 'ru'
            ? 'Ход на доске'
            : lang === 'uk'
              ? 'Хід на дошці'
              : 'Board Check'
          : lang === 'ru'
            ? 'Проверка принципа'
            : lang === 'uk'
              ? 'Перевірка принципу'
              : 'Principle Quiz';

  const displayedFen =
    step.kind === 'move_challenge' && challengeFenOverride ? challengeFenOverride : step.fen;
  const displayedLastMove =
    step.kind === 'move_challenge' && challengeLastMove ? challengeLastMove : step.lastMove;
  const displayedBadge = step.kind === 'move_challenge' ? challengeBadge : null;

  return (
    <div className="mx-auto flex w-full max-w-[1280px] flex-col gap-4 px-3 py-4 sm:px-6 sm:py-6">
      {/* Top Progress Header */}
      <div className="flex items-center gap-3 rounded-2xl bg-[#242934] px-4 py-3 shadow-[0_6px_18px_rgba(0,0,0,0.28)]">
        <button
          type="button"
          onClick={onClose}
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#1b1f27] text-[#98a4b8] transition hover:bg-[#2e3442] hover:text-white"
          aria-label="Close"
        >
          <X className="h-5 w-5" />
        </button>

        <div className="min-w-0 flex-1">
          <div className="mb-1.5 flex items-center justify-between gap-2 text-xs font-black">
            <span className="truncate text-white">
              {openingTitle} ·{' '}
              <span className="text-[#98a4b8]">
                {lang === 'ru' ? 'Идея и план' : lang === 'uk' ? 'Ідея та план' : 'Idea & Plan'}
              </span>
            </span>
            <span className="shrink-0 font-mono text-[#cbd5e1]">
              {stepIdx + 1} / {totalSteps}
            </span>
          </div>
          <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#181b22]">
            <div
              className="h-full rounded-full bg-[#81b64c] transition-[width] duration-300"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </div>
      </div>

      {/* Main 2-Column Interactive Lesson Body */}
      <div className="flex flex-col items-center gap-5 lg:flex-row lg:items-stretch lg:justify-center">
        {/* Left: Board */}
        <div className="w-full max-w-[540px] shrink-0">
          <ChessBoard
            fen={displayedFen}
            orientation={sideOverride ?? briefing.side}
            interactive={step.kind === 'move_challenge' && !challengeSolved}
            lastMove={displayedLastMove}
            moveRating={displayedBadge}
            arrows={activeArrows}
            hintSquare={hintSquare}
            onMove={handleBoardMove}
          />
        </div>

        {/* Right: Focused Lesson Card */}
        <div className="flex w-full max-w-[540px] flex-1 flex-col justify-between gap-4 rounded-2xl bg-[#242934] p-5 shadow-[0_8px_24px_rgba(0,0,0,0.32)] sm:p-6">
          <div className="flex flex-col gap-4">
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-lg bg-[#1b1f27] px-3 py-1 text-xs font-black text-[#dce4f0]">
                {step.kind === 'move_challenge' ? (
                  <Target className="h-3.5 w-3.5 text-[#ffa459]" />
                ) : step.kind === 'quiz' ? (
                  <Sparkles className="h-3.5 w-3.5 text-[#4aa3ff]" />
                ) : (
                  <BookOpen className="h-3.5 w-3.5 text-[#26c2a3]" />
                )}
                <span>{kindLabel}</span>
              </span>
            </div>

            <h2 className="text-2xl font-black tracking-tight text-white">{step.title}</h2>

            {/* SLIDE: Idea or Plan */}
            {(step.kind === 'idea' || step.kind === 'plan') && step.bullets && (
              <ul className="flex flex-col gap-3">
                {step.bullets.map((line, i) => (
                  <li
                    key={i}
                    className="flex items-start gap-3 rounded-xl bg-[#1b1f27] p-4 text-[15px] font-bold leading-snug text-[#e2e8f0]"
                  >
                    <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-[#2b3240] font-mono text-xs font-black text-white">
                      {i + 1}
                    </span>
                    <span>{line}</span>
                  </li>
                ))}
              </ul>
            )}

            {/* INTERACTIVE ON-BOARD MOVE CHALLENGE */}
            {step.kind === 'move_challenge' && (
              <div className="flex flex-col gap-3">
                <p className="rounded-xl bg-[#1b1f27] p-4 text-[15.5px] font-extrabold leading-snug text-white">
                  {step.prompt}
                </p>

                {challengeSolved ? (
                  <div className="flex items-start gap-3 rounded-xl bg-[#223225] p-4">
                    <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-[#81b64c]" />
                    <div className="text-sm font-bold leading-snug text-[#d7f5ba]">
                      {step.explanation}
                    </div>
                  </div>
                ) : (
                  <>
                    {challengeWrongSan && (
                      <div className="rounded-xl bg-[#362226] px-4 py-3 text-sm font-extrabold text-[#ffb3aa]">
                        {lang === 'ru'
                          ? `${challengeWrongSan} — не тот ключевой ход. Попробуй снова!`
                          : lang === 'uk'
                            ? `${challengeWrongSan} — не той ключовий хід. Спробуй ще!`
                            : `${challengeWrongSan} isn't the key thematic move here — try again!`}
                      </div>
                    )}
                    <button
                      type="button"
                      onClick={() => setChallengeHintLevel((lvl) => (lvl === 0 ? 1 : 2))}
                      disabled={challengeHintLevel === 2}
                      className="btn-tactile btn-slate inline-flex items-center justify-center gap-2 self-start rounded-xl px-4 py-2.5 text-sm font-black disabled:opacity-45"
                    >
                      <Lightbulb className="h-4 w-4 text-[#f7c631]" />
                      <span>
                        {challengeHintLevel === 0
                          ? lang === 'ru'
                            ? 'Подсказать фигуру'
                            : lang === 'uk'
                              ? 'Підказати фігуру'
                              : 'Highlight piece'
                          : lang === 'ru'
                            ? 'Показать стрелку'
                            : lang === 'uk'
                              ? 'Показати стрілку'
                              : 'Show arrow'}
                      </span>
                    </button>
                  </>
                )}
              </div>
            )}

            {/* PRINCIPLE QUIZ */}
            {step.kind === 'quiz' && step.options && (
              <div className="flex flex-col gap-3">
                <p className="text-[15.5px] font-extrabold leading-snug text-[#e2e8f0]">{step.question}</p>

                <div className="flex flex-col gap-2">
                  {step.options.map((opt, idx) => {
                    const answered = selectedQuizIdx !== null;
                    const isPicked = selectedQuizIdx === idx;
                    const isCorrectOpt = idx === step.correctIndex;
                    let cls = 'bg-[#1b1f27] text-[#dce4f0] hover:bg-[#2a3140]';
                    if (answered) {
                      if (isCorrectOpt) {
                        cls = 'bg-[#223225] text-[#c7f29d] ring-2 ring-[#81b64c]';
                      } else if (isPicked) {
                        cls = 'bg-[#362226] text-[#ffb3aa] ring-2 ring-[#fa412d]';
                      } else {
                        cls = 'bg-[#1b1f27] text-[#7c879b] opacity-65';
                      }
                    }

                    return (
                      <button
                        key={idx}
                        type="button"
                        disabled={answered}
                        onClick={() => handleSelectQuizOption(idx)}
                        className={`flex items-center justify-between gap-3 rounded-xl px-4 py-3 text-left text-sm font-extrabold transition ${cls}`}
                      >
                        <span>{opt}</span>
                        {answered && isCorrectOpt && (
                          <Check className="h-4.5 w-4.5 shrink-0 text-[#81b64c]" strokeWidth={3} />
                        )}
                      </button>
                    );
                  })}
                </div>

                {selectedQuizIdx !== null && step.explanation && (
                  <div className="rounded-xl bg-[#1b1f27] p-3.5 text-[13.5px] font-bold leading-snug text-[#cbd5e1]">
                    {step.explanation}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Bottom Step Controls */}
          <div className="flex items-center gap-2.5 pt-2">
            {stepIdx > 0 && (
              <button
                type="button"
                onClick={handlePrev}
                className="btn-tactile btn-slate flex h-12 w-12 shrink-0 items-center justify-center rounded-xl"
                aria-label="Back"
              >
                <ArrowLeft className="h-5 w-5" />
              </button>
            )}
            <button
              type="button"
              disabled={!canAdvance}
              onClick={handleNext}
              className="btn-tactile btn-green flex flex-1 items-center justify-center gap-2 rounded-xl py-3.5 text-base font-black disabled:opacity-40"
            >
              <span>
                {stepIdx + 1 < totalSteps
                  ? lang === 'ru'
                    ? 'Далее'
                    : lang === 'uk'
                      ? 'Далі'
                      : 'Continue'
                  : lang === 'ru'
                    ? 'Завершить урок'
                    : lang === 'uk'
                      ? 'Завершити урок'
                      : 'Complete Lesson'}
              </span>
              <ArrowRight className="h-5 w-5" strokeWidth={2.8} />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
