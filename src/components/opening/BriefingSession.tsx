import { useCallback, useMemo, useState } from 'react';
import { Chess } from 'chess.js';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Lightbulb,
  X,
} from 'lucide-react';
import { ChessBoard, type BoardArrow } from '../chess/ChessBoard';
import { CoachAvatar, type CoachMood } from '../coach/CoachAvatar';
import type { ResolvedOpeningBriefing } from '../../data/openingBriefings';
import type { Lang, MoveRating } from '../../types/chess';
import { playErrorSound, playMoveSound, playSuccessSound } from '../../utils/sound';

interface BriefingSessionProps {
  briefing: ResolvedOpeningBriefing;
  openingTitle: string;
  sideOverride?: 'white' | 'black';
  lang: Lang;
  onComplete: (quizScore: number, quizTotal: number, goToMainLines?: boolean) => void;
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
  const isLastStep = stepIdx + 1 >= totalSteps;

  const coachName = lang === 'ru' ? 'Михаил' : lang === 'uk' ? 'Михайло' : 'Mikhail';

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

  const finishLesson = (goToMainLines: boolean) => {
    const quizTotal = briefing.steps.filter((s) => s.kind === 'move_challenge' || s.kind === 'quiz').length;
    const score = (challengeClean ? 1 : 0) + (quizCorrect ? 1 : 0);
    onComplete(Math.min(quizTotal, score), Math.max(1, quizTotal), goToMainLines);
  };

  const handleNext = () => {
    if (!isLastStep) {
      playMoveSound(false);
      resetStepInteraction();
      setStepIdx((i) => i + 1);
      return;
    }
    finishLesson(true);
  };

  const handlePrev = () => {
    if (stepIdx <= 0) return;
    resetStepInteraction();
    setStepIdx((i) => i - 1);
  };

  const activeArrows: BoardArrow[] = useMemo(() => {
    if (!step) return [];
    if (step.kind === 'move_challenge') {
      if (challengeSolved) {
        return step.solvedArrows ?? [];
      }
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
    step.kind === 'intro' ||
    step.kind === 'idea' ||
    step.kind === 'plan' ||
    step.kind === 'warning' ||
    (step.kind === 'move_challenge' && challengeSolved) ||
    (step.kind === 'quiz' && selectedQuizIdx !== null);

  // Determine Mikhail's reactive facial expression
  let coachMood: CoachMood = step.mood ?? 'neutral';
  if (step.kind === 'move_challenge') {
    if (challengeSolved) coachMood = 'happy';
    else if (challengeWrongSan || challengeHintLevel > 0) coachMood = 'thinking';
    else coachMood = 'neutral';
  } else if (step.kind === 'quiz') {
    if (selectedQuizIdx !== null) coachMood = quizCorrect ? 'happy' : 'thinking';
    else coachMood = 'thinking';
  }

  // Synthesize natural narrator speech for every step (handcrafted narratorText OR friendly default)
  let bubbleText = step.narratorText ?? '';
  if (step.kind === 'move_challenge') {
    if (challengeSolved) {
      bubbleText = step.explanation ?? '';
    } else if (challengeWrongSan) {
      bubbleText =
        lang === 'ru'
          ? `Ход ${challengeWrongSan} здесь не главный — подумай, какой ход запускает идею этой ветки. Если нужно, нажми подсказку!`
          : lang === 'uk'
            ? `Хід ${challengeWrongSan} тут не головний — подумай, який хід запускає ідею цієї гілки. За потреби натисни підказку!`
            : `${challengeWrongSan} isn’t the key move here — think which move launches our main idea, or tap a hint!`;
    } else {
      bubbleText = step.prompt ?? '';
    }
  } else if (step.kind === 'quiz') {
    if (selectedQuizIdx !== null && step.explanation) {
      bubbleText = step.explanation;
    } else {
      bubbleText = step.question ?? '';
    }
  } else if (!bubbleText) {
    if (stepIdx === 0) {
      bubbleText = briefing.tagline;
    } else if (step.kind === 'plan') {
      bubbleText =
        lang === 'ru'
          ? 'Вот на что опирайся в миттельшпиле — держи в голове эти ключевые ориентиры:'
          : lang === 'uk'
            ? 'Ось на що спирайся в мітельшпілі — тримай у голові ці ключові орієнтири:'
            : 'Keep these middlegame signposts in mind as you play the position:';
    } else {
      bubbleText = briefing.tagline;
    }
  }

  const displayedFen =
    step.kind === 'move_challenge' && challengeFenOverride ? challengeFenOverride : step.fen;
  const displayedLastMove =
    step.kind === 'move_challenge' && challengeLastMove ? challengeLastMove : step.lastMove;
  const displayedBadge = step.kind === 'move_challenge' ? challengeBadge : null;

  const primaryNextLabel =
    step.ctaLabel ??
    (!isLastStep
      ? lang === 'ru'
        ? 'Далее'
        : lang === 'uk'
          ? 'Далі'
          : 'Continue'
      : lang === 'ru'
        ? 'К основным линиям'
        : lang === 'uk'
          ? 'До основних ліній'
          : 'Start Main Lines');

  return (
    <div className="mx-auto flex w-full max-w-[1480px] flex-col gap-4 px-3 py-3 sm:px-5 sm:py-4 lg:h-screen lg:flex-row lg:items-center lg:justify-center lg:gap-6 lg:overflow-hidden">
      {/* LEFT: Segmented Duolingo Lesson Bar + Full-Scale Interactive Board */}
      <div className="flex w-full shrink-0 flex-col items-center gap-3 lg:w-auto">
        <div className="w-full max-w-[600px] lg:w-[min(calc(100vh-76px),calc(100vw-650px),740px)] lg:max-w-none">
          <div className="mb-2.5 flex items-center gap-3">
            <button
              type="button"
              onClick={onClose}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#242934] text-[#98a4b8] transition hover:bg-[#2e3442] hover:text-white"
              aria-label="Close"
            >
              <X className="h-5 w-5" />
            </button>

            {/* Segmented Step Progress Bar */}
            <div className="grid flex-1 gap-1.5" style={{ gridTemplateColumns: `repeat(${totalSteps}, minmax(0, 1fr))` }}>
              {briefing.steps.map((_, idx) => {
                const isDone = idx < stepIdx;
                const isCurrent = idx === stepIdx;
                return (
                  <button
                    key={idx}
                    type="button"
                    disabled={idx > stepIdx}
                    onClick={() => {
                      if (idx < stepIdx) {
                        resetStepInteraction();
                        setStepIdx(idx);
                      }
                    }}
                    aria-label={`Step ${idx + 1}`}
                    className={`h-2.5 rounded-full transition-colors ${
                      isDone
                        ? 'cursor-pointer bg-[#81b64c]'
                        : isCurrent
                          ? 'bg-[#a6d973]'
                          : 'cursor-default bg-[#242934]'
                    }`}
                  />
                );
              })}
            </div>

            <span className="shrink-0 font-mono text-xs font-black text-[#aeb9cc]">
              {stepIdx + 1} / {totalSteps}
            </span>
          </div>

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
      </div>

      {/* RIGHT: Coach Mikhail Narrator Lesson Panel */}
      <div className="flex min-w-0 flex-1 flex-col justify-between gap-4 rounded-2xl bg-[#242934] p-5 shadow-[0_8px_24px_rgba(0,0,0,0.35)] lg:h-[min(calc(100vh-36px),800px)] lg:min-w-[400px] lg:max-w-[530px]">
        <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto pr-0.5">
          {/* Clean Header Strip */}
          <div className="flex items-center justify-between gap-2 border-b border-white/8 pb-3">
            <h1 className="truncate text-base font-black text-white">{openingTitle}</h1>
            <span className="shrink-0 rounded-lg bg-[#1b1f27] px-2.5 py-1 text-xs font-black text-[#98a4b8]">
              {lang === 'ru' ? 'Идея и план' : lang === 'uk' ? 'Ідея та план' : 'Idea & Plan'}
            </span>
          </div>

          {/* Coach Mikhail + White Duolingo Speech Bubble */}
          <div className="flex items-start gap-3.5">
            <CoachAvatar mood={coachMood} size="lg" alt={coachName} />

            <div className="relative min-w-0 flex-1 rounded-2xl bg-white px-4 py-3.5 text-[#1b1f27] shadow-[0_4px_0_rgba(0,0,0,0.28)]">
              <span
                className="pointer-events-none absolute top-6 -left-1.5 h-3.5 w-3.5 rotate-45 rounded-[2px] bg-white"
                aria-hidden="true"
              />
              <div className="mb-0.5 text-xs font-black text-[#58852c]">{coachName}</div>
              <h2 className="mb-1.5 text-[17px] font-black leading-snug text-[#1b1f27]">
                {step.title}
              </h2>
              <p className="text-[14px] font-bold leading-relaxed text-[#394253]">{bubbleText}</p>
            </div>
          </div>

          {/* SLIDE TAKEAWAYS (2–3 crisp points, only when present) */}
          {(step.kind === 'intro' ||
            step.kind === 'idea' ||
            step.kind === 'plan' ||
            step.kind === 'warning') &&
            step.bullets &&
            step.bullets.length > 0 && (
              <ul className="flex flex-col gap-2.5">
                {step.bullets.map((line, i) => (
                  <li
                    key={i}
                    className="flex items-start gap-3 rounded-xl bg-[#1b1f27] px-4 py-3.5 text-[14.5px] font-bold leading-snug text-[#e2e8f0]"
                  >
                    <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-[#2c3342] font-mono text-xs font-black text-white">
                      {i + 1}
                    </span>
                    <span>{line}</span>
                  </li>
                ))}
              </ul>
            )}

          {/* INTERACTIVE BOARD MOVE CONTROLS */}
          {step.kind === 'move_challenge' && (
            <div className="flex flex-col gap-3">
              {challengeSolved ? (
                <div className="flex items-center gap-3 rounded-xl bg-[#223225] px-4 py-3.5">
                  <CheckCircle2 className="h-5 w-5 shrink-0 text-[#81b64c]" />
                  <span className="text-sm font-black text-[#d7f5ba]">
                    {lang === 'ru'
                      ? `Отлично! Сыгран ход ${step.canonicalSan}`
                      : lang === 'uk'
                        ? `Чудово! Зіграно хід ${step.canonicalSan}`
                        : `Great move! Played ${step.canonicalSan}`}
                  </span>
                </div>
              ) : (
                <div className="flex items-center justify-between gap-3 rounded-xl bg-[#1b1f27] px-4 py-3">
                  <span className="text-sm font-bold text-[#aeb9cc]">
                    {lang === 'ru'
                      ? 'Сделай ход прямо на доске'
                      : lang === 'uk'
                        ? 'Зроби хід просто на дошці'
                        : 'Play the move directly on the board'}
                  </span>
                  <button
                    type="button"
                    onClick={() => setChallengeHintLevel((lvl) => (lvl === 0 ? 1 : 2))}
                    disabled={challengeHintLevel === 2}
                    className="btn-tactile btn-slate inline-flex shrink-0 items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-black disabled:opacity-45"
                  >
                    <Lightbulb className="h-4 w-4 text-[#f7c631]" />
                    <span>
                      {challengeHintLevel === 0
                        ? lang === 'ru'
                          ? 'Подсказка'
                          : lang === 'uk'
                            ? 'Підказка'
                            : 'Hint'
                        : lang === 'ru'
                          ? 'Стрелка'
                          : lang === 'uk'
                            ? 'Стрілка'
                            : 'Arrow'}
                    </span>
                  </button>
                </div>
              )}
            </div>
          )}

          {/* PRINCIPLE QUIZ */}
          {step.kind === 'quiz' && step.options && (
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
          )}
        </div>

        {/* Bottom Step Controls */}
        <div className="flex items-center gap-2.5 pt-1">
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
          {isLastStep && (
            <button
              type="button"
              onClick={() => finishLesson(false)}
              className="btn-tactile btn-slate shrink-0 rounded-xl px-4 py-3.5 text-sm font-black"
            >
              {lang === 'ru' ? 'К курсу' : lang === 'uk' ? 'До курсу' : 'Course'}
            </button>
          )}
          <button
            type="button"
            disabled={!canAdvance}
            onClick={handleNext}
            className="btn-tactile btn-green flex flex-1 items-center justify-center gap-2 rounded-xl py-3.5 text-base font-black disabled:opacity-40"
          >
            <span className="truncate">{primaryNextLabel}</span>
            <ArrowRight className="h-5 w-5 shrink-0" strokeWidth={2.8} />
          </button>
        </div>
      </div>
    </div>
  );
}
