import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Chess } from 'chess.js';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronDown,
  Lightbulb,
  Play,
  RotateCcw,
  Undo2,
  X,
} from 'lucide-react';
import { ChessBoard, type BoardArrow } from '../chess/ChessBoard';
import {
  getMovePreviewArrowColor,
  MoveTokenBadge,
  normalizeSanForLookup,
  RichChessText,
  type InteractiveMoveRef,
} from '../chess/RichChessText';
import { CoachAvatar, type CoachMood } from '../coach/CoachAvatar';
import { getCoachMeta, getCoachName, getCoachWrongLessonMove } from '../../data/coaches';
import { getOpeningDifficultyMeta, type OpeningDifficultyMeta } from '../../data/openingDifficulty';
import { useAppStore } from '../../store/useAppStore';
import type { LessonAnimStep, ResolvedOpeningBriefing } from '../../data/openingBriefings';
import type { Lang, MoveRating } from '../../types/chess';
import {
  clearLessonCheckpoint,
  loadLessonCheckpoint,
  saveLessonCheckpoint,
} from '../../utils/lessonProgress';
import { playErrorSound, playMoveSound, playSuccessSound } from '../../utils/sound';

interface BriefingSessionProps {
  briefing: ResolvedOpeningBriefing;
  openingTitle: string;
  sideOverride?: 'white' | 'black';
  lang: Lang;
  /** Optional opening difficulty color theme to sync progress bar, CTA, and chrome */
  theme?: OpeningDifficultyMeta;
  /** Persistent key so closing or reloading mid-lesson resumes at the exact step */
  resumeKey?: string;
  onComplete: (quizScore: number, quizTotal: number, goToNextStage?: boolean) => void;
  onClose: () => void;
  /** Optional label for the final CTA button (e.g. "К основным линиям" or "К ответам соперника") */
  finalCtaLabel?: string;
}

export function BriefingSession({
  briefing,
  openingTitle,
  sideOverride,
  lang,
  theme,
  resumeKey,
  onComplete,
  onClose,
  finalCtaLabel,
}: BriefingSessionProps) {
  const { coachId } = useAppStore();
  const activeTheme = theme ?? getOpeningDifficultyMeta(1, lang);
  const initialCheckpoint = useMemo(() => {
    const saved = loadLessonCheckpoint(resumeKey);
    if (!saved || briefing.steps.length === 0) return null;
    if (saved.stepIdx <= 0 && saved.maxStepIdx <= 0) return null;
    const lastIdx = briefing.steps.length - 1;
    const clampedStep = Math.min(lastIdx, Math.max(0, saved.stepIdx));
    const clampedMax = Math.min(lastIdx, Math.max(clampedStep, saved.maxStepIdx));
    return {
      ...saved,
      stepIdx: clampedStep,
      maxStepIdx: clampedMax,
    };
  }, [briefing.steps.length, resumeKey]);

  const [stepIdx, setStepIdx] = useState(() => initialCheckpoint?.stepIdx ?? 0);
  const [maxStepIdx, setMaxStepIdx] = useState(() =>
    Math.min(briefing.steps.length - 1, initialCheckpoint?.maxStepIdx ?? initialCheckpoint?.stepIdx ?? 0),
  );

  // Interactive move challenge state
  const [challengeSolved, setChallengeSolved] = useState(false);
  const [solvedMoveInfo, setSolvedMoveInfo] = useState<{
    from: string;
    to: string;
    san: string;
    uci: string;
  } | null>(null);
  const [challengeFenOverride, setChallengeFenOverride] = useState<string | null>(null);
  const [challengeLastMove, setChallengeLastMove] = useState<{ from: string; to: string } | null>(null);
  const [challengeBadge, setChallengeBadge] = useState<{ square: string; rating: MoveRating } | null>(null);
  const [challengeWrongSan, setChallengeWrongSan] = useState<string | null>(null);
  const [challengeAltBookSan, setChallengeAltBookSan] = useState<string | null>(null);
  const [challengeWrongIdx, setChallengeWrongIdx] = useState(0);
  const [challengeHintLevel, setChallengeHintLevel] = useState<0 | 1 | 2>(0);
  const [challengeCleanCount, setChallengeCleanCount] = useState(() => initialCheckpoint?.cleanCount ?? 0);
  const [stepDirty, setStepDirty] = useState(false);
  const wrongAttemptCounterRef = useRef(0);

  // Continuous animation & side-line tactical proof state
  const [animFen, setAnimFen] = useState<string | null>(null);
  const [animLastMove, setAnimLastMove] = useState<{ from: string; to: string } | null>(null);
  const [isAnimating, setIsAnimating] = useState(false);
  const [proofActive, setProofActive] = useState(false);
  const [proofDone, setProofDone] = useState(false);
  const [openDeepDiveIdx, setOpenDeepDiveIdx] = useState<number | null>(null);

  // Interactive move-badge hover / click board inspection
  const [hoverMoveRef, setHoverMoveRef] = useState<InteractiveMoveRef | null>(null);
  const [pinnedMoveRef, setPinnedMoveRef] = useState<InteractiveMoveRef | null>(null);

  // Quiz state (kept for legacy Top-20 / auto briefings)
  const [selectedQuizIdx, setSelectedQuizIdx] = useState<number | null>(null);
  const [quizCorrectCount, setQuizCorrectCount] = useState(() => initialCheckpoint?.quizCount ?? 0);

  const timersRef = useRef<number[]>([]);
  const animEpochRef = useRef(0);
  const pendingSeamlessMoveRef = useRef<{ from: string; to: string; promotion?: string } | null>(null);

  const clearTimers = useCallback(() => {
    for (const id of timersRef.current) {
      window.clearTimeout(id);
    }
    timersRef.current = [];
  }, []);

  useEffect(() => {
    return () => clearTimers();
  }, [clearTimers]);

  const step = briefing.steps[stepIdx];
  const totalSteps = briefing.steps.length;
  const isLastStep = stepIdx + 1 >= totalSteps;

  // Keep furthest reached step synced & continuously persist progress so reload/close resumes cleanly
  useEffect(() => {
    setMaxStepIdx((prev) => Math.max(prev, stepIdx));
  }, [stepIdx]);

  useEffect(() => {
    if (!resumeKey || totalSteps <= 0) return;
    const resolvedStep =
      (challengeSolved || selectedQuizIdx !== null) && stepIdx + 1 < totalSteps
        ? stepIdx + 1
        : stepIdx;
    const furthest = Math.max(maxStepIdx, resolvedStep);
    if (furthest > 0) {
      saveLessonCheckpoint(resumeKey, {
        stepIdx: resolvedStep,
        maxStepIdx: furthest,
        totalSteps,
        cleanCount: challengeCleanCount,
        quizCount: quizCorrectCount,
      });
    }
  }, [
    challengeCleanCount,
    challengeSolved,
    maxStepIdx,
    quizCorrectCount,
    resumeKey,
    selectedQuizIdx,
    stepIdx,
    totalSteps,
  ]);

  const coachMeta = getCoachMeta(coachId);
  const coachName = getCoachName(coachId, lang);

  const runSequenceAnimation = useCallback(
    (
      startFen: string,
      startLastMove: { from: string; to: string } | null,
      moves: LessonAnimStep[],
      opts?: { stepMs?: number; onFinish?: () => void },
    ) => {
      clearTimers();
      animEpochRef.current += 1;
      const epoch = animEpochRef.current;
      const stepMs = opts?.stepMs ?? 420;

      setIsAnimating(true);
      setAnimFen(startFen);
      setAnimLastMove(startLastMove);

      if (moves.length === 0) {
        setIsAnimating(false);
        opts?.onFinish?.();
        return;
      }

      moves.forEach((mv, idx) => {
        const id = window.setTimeout(() => {
          if (epoch !== animEpochRef.current) return;
          playMoveSound(mv.san.includes('x'));
          setAnimFen(mv.fen);
          setAnimLastMove({ from: mv.from, to: mv.to });
          if (idx === moves.length - 1) {
            const doneId = window.setTimeout(() => {
              if (epoch !== animEpochRef.current) return;
              setIsAnimating(false);
              opts?.onFinish?.();
            }, 180);
            timersRef.current.push(doneId);
          }
        }, (idx + 1) * stepMs);
        timersRef.current.push(id);
      });
    },
    [clearTimers],
  );

  const resetStepInteraction = useCallback(() => {
    clearTimers();
    setChallengeSolved(false);
    setSolvedMoveInfo(null);
    setChallengeFenOverride(null);
    setChallengeLastMove(null);
    setChallengeBadge(null);
    setChallengeWrongSan(null);
    setChallengeAltBookSan(null);
    setChallengeHintLevel(0);
    setStepDirty(false);
    setSelectedQuizIdx(null);
    setProofActive(false);
    setProofDone(false);
    setOpenDeepDiveIdx(null);
    setAnimFen(null);
    setAnimLastMove(null);
    setIsAnimating(false);
    setHoverMoveRef(null);
    setPinnedMoveRef(null);
  }, [clearTimers]);

  const executeChallengeMove = useCallback(
    (
      targetStep: ResolvedOpeningBriefing['steps'][number],
      targetIdx: number,
      from: string,
      to: string,
      promotion: string | undefined,
      isDirty: boolean,
    ): boolean => {
      if (targetStep.kind !== 'move_challenge') return false;
      const chess = new Chess(targetStep.fen);
      const move = chess.move({ from, to, promotion: promotion || 'q' });
      if (!move) return false;

      const uci = `${move.from}${move.to}${move.promotion ?? ''}`;
      if (targetStep.acceptedUcis?.includes(uci)) {
        playSuccessSound();
        const postUserFen = chess.fen();
        setSolvedMoveInfo({ from: move.from, to: move.to, san: move.san, uci });
        setChallengeFenOverride(postUserFen);
        setChallengeLastMove({ from, to });
        setChallengeBadge({ square: to, rating: targetStep.solvedRating ?? 'best' });
        setChallengeWrongSan(null);
        setChallengeAltBookSan(null);
        setChallengeHintLevel(0);
        setChallengeSolved(true);
        if (!isDirty) {
          setChallengeCleanCount((c) => c + 1);
        }

        const shouldAutoAdvance =
          Boolean(targetStep.autoAdvance) && targetIdx + 1 < briefing.steps.length;

        // Validate follow-up moves against postUserFen so an alternate accepted move can NEVER teleport pieces
        let followUps: LessonAnimStep[] = [];
        if (targetStep.afterSolveMoves && targetStep.afterSolveMoves.length > 0) {
          if (uci === targetStep.acceptedUcis[0]) {
            followUps = targetStep.afterSolveMoves;
          } else {
            const replayChess = new Chess(postUserFen);
            for (const fm of targetStep.afterSolveMoves) {
              try {
                const applied = replayChess.move({ from: fm.from, to: fm.to });
                if (!applied) break;
                followUps.push({
                  ply: fm.ply,
                  san: applied.san,
                  from: applied.from,
                  to: applied.to,
                  fen: replayChess.fen(),
                });
              } catch {
                break;
              }
            }
          }
        }

        // Smoothly play opponent's / line's concrete follow-up moves right after the user solves!
        if (followUps.length > 0) {
          const startId = window.setTimeout(() => {
            runSequenceAnimation(postUserFen, { from, to }, followUps, {
              stepMs: followUps.length > 4 ? 460 : 520,
              onFinish: () => {
                const last = followUps[followUps.length - 1];
                setChallengeFenOverride(last.fen);
                setChallengeLastMove({ from: last.from, to: last.to });
                setAnimFen(null);
                setAnimLastMove(null);
                if (shouldAutoAdvance) {
                  const advId = window.setTimeout(() => {
                    resetStepInteraction();
                    setStepIdx(targetIdx + 1);
                  }, 520);
                  timersRef.current.push(advId);
                }
              },
            });
          }, 340);
          timersRef.current.push(startId);
        } else if (shouldAutoAdvance) {
          const advId = window.setTimeout(() => {
            resetStepInteraction();
            setStepIdx(targetIdx + 1);
          }, 480);
          timersRef.current.push(advId);
        }
        return true;
      }

      if (targetStep.altBookUcis?.includes(uci)) {
        playMoveSound(false);
        setChallengeWrongSan(null);
        setChallengeAltBookSan(move.san);
        return false;
      }

      playErrorSound();
      setStepDirty(true);
      const nextWrongIdx = wrongAttemptCounterRef.current;
      wrongAttemptCounterRef.current += 1;
      setChallengeWrongIdx(nextWrongIdx);
      setChallengeAltBookSan(null);
      setChallengeWrongSan(move.san);
      return false;
    },
    [briefing.steps.length, resetStepInteraction, runSequenceAnimation],
  );

  // Auto-play smooth move-by-move entrance animation OR execute a seamless play-through move
  useEffect(() => {
    clearTimers();
    setProofActive(false);
    setProofDone(false);
    setOpenDeepDiveIdx(null);
    setAnimFen(null);
    setAnimLastMove(null);
    setIsAnimating(false);
    setHoverMoveRef(null);
    setPinnedMoveRef(null);

    if (pendingSeamlessMoveRef.current && step?.kind === 'move_challenge') {
      const pending = pendingSeamlessMoveRef.current;
      pendingSeamlessMoveRef.current = null;
      executeChallengeMove(step, stepIdx, pending.from, pending.to, pending.promotion, false);
      return () => clearTimers();
    }
    pendingSeamlessMoveRef.current = null;

    if (step?.animStartFen && step.animMoves && step.animMoves.length > 0) {
      const animStepMs =
        step.animMoves.length >= 12
          ? 270
          : step.animMoves.length >= 8
            ? 310
            : step.animMoves.length > 5
              ? 420
              : 520;
      runSequenceAnimation(step.animStartFen, step.animStartLastMove ?? null, step.animMoves, {
        stepMs: animStepMs,
        onFinish: () => {
          setAnimFen(null);
          setAnimLastMove(null);
        },
      });
    }
    return () => clearTimers();
  }, [clearTimers, executeChallengeMove, runSequenceAnimation, step, stepIdx]);

  const handleToggleProof = () => {
    if (!step?.proofDemo) return;
    if (proofActive) {
      clearTimers();
      setProofActive(false);
      setProofDone(false);
      setOpenDeepDiveIdx(null);
      setAnimFen(null);
      setAnimLastMove(null);
      setIsAnimating(false);
      setHoverMoveRef(null);
      setPinnedMoveRef(null);
      return;
    }
    setOpenDeepDiveIdx(null);
    setHoverMoveRef(null);
    setPinnedMoveRef(null);
    setProofActive(true);
    setProofDone(false);
    runSequenceAnimation(
      step.proofDemo.startFen,
      step.proofDemo.startLastMove,
      step.proofDemo.moves,
      {
        stepMs: 540,
        onFinish: () => {
          setProofDone(true);
        },
      },
    );
  };

  const handleToggleDeepDive = (idx: number) => {
    const dd = step?.deepDives?.[idx];
    if (!dd) return;
    clearTimers();
    setHoverMoveRef(null);
    setPinnedMoveRef(null);

    if (openDeepDiveIdx === idx) {
      setOpenDeepDiveIdx(null);
      setProofActive(false);
      setProofDone(false);
      setAnimFen(null);
      setAnimLastMove(null);
      setIsAnimating(false);
      return;
    }

    setOpenDeepDiveIdx(idx);
    if (dd.proofDemo) {
      setProofActive(true);
      setProofDone(false);
      runSequenceAnimation(
        dd.proofDemo.startFen,
        dd.proofDemo.startLastMove,
        dd.proofDemo.moves,
        {
          stepMs: 540,
          onFinish: () => {
            setProofDone(true);
          },
        },
      );
    } else {
      setProofActive(false);
      setProofDone(false);
      setAnimFen(null);
      setAnimLastMove(null);
      setIsAnimating(false);
    }
  };

  const handleReplayBeat = () => {
    if (!step) return;
    setHoverMoveRef(null);
    setPinnedMoveRef(null);
    setProofActive(false);
    setProofDone(false);
    setOpenDeepDiveIdx(null);
    if (step.kind === 'move_challenge' && challengeSolved && step.afterSolveMoves?.length) {
      const c = new Chess(step.fen);
      const uci = solvedMoveInfo?.uci ?? step.acceptedUcis?.[0];
      if (uci) {
        const m = c.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
        if (m) {
          const startFen = c.fen();
          let followUps: LessonAnimStep[] = [];
          if (uci === step.acceptedUcis?.[0]) {
            followUps = step.afterSolveMoves;
          } else {
            const rc = new Chess(startFen);
            for (const fm of step.afterSolveMoves) {
              try {
                const applied = rc.move({ from: fm.from, to: fm.to });
                if (!applied) break;
                followUps.push({
                  ply: fm.ply,
                  san: applied.san,
                  from: applied.from,
                  to: applied.to,
                  fen: rc.fen(),
                });
              } catch {
                break;
              }
            }
          }
          if (followUps.length > 0) {
            runSequenceAnimation(startFen, { from: m.from, to: m.to }, followUps, {
              stepMs: 460,
              onFinish: () => {
                const last = followUps[followUps.length - 1];
                setChallengeFenOverride(last.fen);
                setChallengeLastMove({ from: last.from, to: last.to });
                setAnimFen(null);
                setAnimLastMove(null);
              },
            });
          }
        }
      }
      return;
    }
    if (step.animStartFen && step.animMoves && step.animMoves.length > 0) {
      const replayStepMs = step.animMoves.length >= 12 ? 260 : step.animMoves.length >= 8 ? 300 : 380;
      runSequenceAnimation(step.animStartFen, step.animStartLastMove ?? null, step.animMoves, {
        stepMs: replayStepMs,
        onFinish: () => {
          setAnimFen(null);
          setAnimLastMove(null);
        },
      });
    }
  };

  const handleSelectQuizOption = (idx: number) => {
    if (!step || step.kind !== 'quiz' || selectedQuizIdx !== null) return;
    setSelectedQuizIdx(idx);
    const ok = idx === step.correctIndex;
    if (ok) {
      setQuizCorrectCount((c) => c + 1);
      playSuccessSound();
    } else {
      playErrorSound();
    }
  };

  const finishLesson = (goToNextStage: boolean) => {
    clearTimers();
    clearLessonCheckpoint(resumeKey);
    const quizTotal = briefing.steps.filter((s) => s.kind === 'move_challenge' || s.kind === 'quiz').length;
    const score = challengeCleanCount + quizCorrectCount;
    onComplete(Math.min(quizTotal, score), Math.max(1, quizTotal), goToNextStage);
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

  const activeDeepDive =
    openDeepDiveIdx !== null ? step?.deepDives?.[openDeepDiveIdx] ?? null : null;
  const activeProofDemo = proofActive
    ? activeDeepDive?.proofDemo ?? step?.proofDemo ?? null
    : null;

  const interactiveMoves: InteractiveMoveRef[] = useMemo(() => {
    if (!step) return [];
    const list: InteractiveMoveRef[] = [];
    const pushSteps = (moves?: LessonAnimStep[]) => {
      if (!moves) return;
      for (const m of moves) {
        list.push({
          san: m.san,
          from: m.from,
          to: m.to,
          fen: m.fen,
          ply: m.ply,
          side: m.ply % 2 === 1 ? 'white' : 'black',
        });
      }
    };

    if (activeProofDemo) {
      pushSteps(activeProofDemo.moves);
    }

    if (challengeSolved && step.kind === 'move_challenge') {
      const playedUci = solvedMoveInfo?.uci ?? step.acceptedUcis?.[0];
      if (playedUci) {
        try {
          const c = new Chess(step.fen);
          const m = c.move({ from: playedUci.slice(0, 2), to: playedUci.slice(2, 4), promotion: playedUci[4] });
          if (m) {
            list.push({
              san: m.san,
              from: m.from,
              to: m.to,
              fen: c.fen(),
              side: m.color === 'w' ? 'white' : 'black',
            });
          }
        } catch {
          /* ignore */
        }
      }
      if (!solvedMoveInfo || solvedMoveInfo.uci === step.acceptedUcis?.[0]) {
        pushSteps(step.afterSolveMoves);
      }
    }

    // ALWAYS include the step's tactical proof & deep-dive side-lines so hovering chips like
    // "6...Ng4??" and "7. Bb5+" previews them immediately even BEFORE clicking the proof toggle!
    pushSteps(step.proofDemo?.moves);
    if (step.deepDives) {
      for (const dd of step.deepDives) {
        pushSteps(dd.proofDemo?.moves);
      }
    }

    pushSteps(step.timelineMoves);
    pushSteps(step.animMoves);

    // Also include prior steps' timeline moves so backward references (e.g. "3...cxd4") stay hoverable
    for (let i = stepIdx - 1; i >= 0; i--) {
      pushSteps(briefing.steps[i]?.timelineMoves);
    }
    return list;
  }, [activeProofDemo, briefing.steps, challengeSolved, solvedMoveInfo, step, stepIdx]);

  const inspectedMove = !isAnimating ? hoverMoveRef ?? pinnedMoveRef : null;

  const activeArrows: BoardArrow[] = useMemo(() => {
    if (!step) return [];
    if (inspectedMove) {
      return [{ from: inspectedMove.from, to: inspectedMove.to, color: getMovePreviewArrowColor(inspectedMove) }];
    }
    if (proofActive && activeProofDemo) {
      return proofDone ? activeProofDemo.arrows ?? [] : [];
    }
    if (isAnimating) return [];
    if (step.kind === 'move_challenge') {
      if (challengeSolved) {
        if (solvedMoveInfo && solvedMoveInfo.uci !== step.acceptedUcis?.[0]) {
          return [{ from: solvedMoveInfo.from, to: solvedMoveInfo.to, color: 'rgba(129, 182, 76, 0.9)' }];
        }
        return step.solvedArrows ?? [];
      }
      if (challengeHintLevel === 2 && step.acceptedUcis?.[0]) {
        const uci = step.acceptedUcis[0];
        return [{ from: uci.slice(0, 2), to: uci.slice(2, 4), color: 'rgba(129, 182, 76, 0.92)' }];
      }
      // Show non-spoiler threat / structural target arrows so the player visually sees WHY the move matters
      return step.arrows;
    }
    return step.arrows;
  }, [activeProofDemo, challengeHintLevel, challengeSolved, inspectedMove, isAnimating, proofActive, proofDone, solvedMoveInfo, step]);

  const hintSquare = useMemo(() => {
    if (
      !step ||
      step.kind !== 'move_challenge' ||
      challengeSolved ||
      isAnimating ||
      proofActive ||
      challengeHintLevel !== 1
    ) {
      return null;
    }
    const uci = step.acceptedUcis?.[0];
    return uci && uci.length >= 2 ? uci.slice(0, 2) : null;
  }, [challengeHintLevel, challengeSolved, isAnimating, proofActive, step]);

  if (!step) return null;

  const hideManualNext =
    step.kind === 'move_challenge' && Boolean(step.autoAdvance) && !isLastStep;

  const canAdvance =
    !isAnimating &&
    !proofActive &&
    !hideManualNext &&
    (step.kind === 'intro' ||
      step.kind === 'idea' ||
      step.kind === 'plan' ||
      step.kind === 'warning' ||
      (step.kind === 'move_challenge' && challengeSolved) ||
      (step.kind === 'quiz' && selectedQuizIdx !== null));

  // Determine reactive facial expression of active coach
  let coachMood: CoachMood = step.mood ?? 'neutral';
  if (proofActive) {
    coachMood = 'thinking';
  } else if (step.kind === 'move_challenge') {
    if (challengeSolved) coachMood = 'happy';
    else if (challengeWrongSan || challengeHintLevel > 0) coachMood = 'thinking';
    else coachMood = 'neutral';
  } else if (step.kind === 'quiz') {
    if (selectedQuizIdx !== null) coachMood = selectedQuizIdx === step.correctIndex ? 'happy' : 'thinking';
    else coachMood = 'thinking';
  }

  // Spoken text tailored to active coach persona + current state (NEVER overwritten by wrong-move reactions!)
  let bubbleText = '';
  if (proofActive && activeProofDemo) {
    bubbleText = activeProofDemo.caption;
  } else if (step.kind === 'move_challenge') {
    if (challengeSolved) {
      bubbleText = step.solvedVoiceByCoach?.[coachId] ?? step.explanation ?? '';
    } else {
      bubbleText = step.voiceByCoach?.[coachId] ?? step.prompt ?? '';
    }
  } else if (step.kind === 'quiz') {
    if (selectedQuizIdx !== null && step.explanation) {
      bubbleText = step.explanation;
    } else {
      bubbleText = step.question ?? '';
    }
  } else {
    bubbleText =
      step.voiceByCoach?.[coachId] ??
      step.narratorText ??
      (stepIdx === 0 ? briefing.tagline : step.bullets?.join(' ') ?? briefing.tagline);
  }

  const wrongReactionText =
    step.kind === 'move_challenge' && !challengeSolved && !proofActive && challengeWrongSan
      ? getCoachWrongLessonMove(coachId, challengeWrongSan, lang, challengeWrongIdx)
      : null;

  const altBookReactionText =
    step.kind === 'move_challenge' && !challengeSolved && !proofActive && challengeAltBookSan
      ? lang === 'ru'
        ? `${challengeAltBookSan} — тоже хороший ход по теории! Но в этой ветке мы изучаем другой порядок — попробуй найти ход по плану урока.`
        : lang === 'uk'
          ? `${challengeAltBookSan} — теж хороший хід за теорією! Але в цій гілці вивчаємо інший порядок — спробуй знайти хід за планом уроку.`
          : `${challengeAltBookSan} is also a sound book move! In this lesson we study a different move order — try finding the planned move.`
      : null;

  const displayedSolvedSan = solvedMoveInfo?.san ?? step.canonicalSan;

  const baseBoardFen =
    animFen ??
    (step.kind === 'move_challenge' && challengeFenOverride ? challengeFenOverride : step.fen);
  const displayedFen = inspectedMove?.fen ?? baseBoardFen;
  const displayedLastMove =
    (inspectedMove ? { from: inspectedMove.from, to: inspectedMove.to } : null) ??
    animLastMove ??
    (step.kind === 'move_challenge' && challengeLastMove ? challengeLastMove : step.lastMove);
  const displayedBadge =
    !inspectedMove && !proofActive && !animFen && step.kind === 'move_challenge' ? challengeBadge : null;

  const nextStep = !isLastStep ? briefing.steps[stepIdx + 1] : null;
  const canPlayThroughNext =
    Boolean(nextStep) &&
    nextStep?.kind === 'move_challenge' &&
    !isAnimating &&
    !proofActive &&
    !inspectedMove &&
    (step.kind === 'intro' ||
      (step.kind === 'move_challenge' && challengeSolved && !step.autoAdvance)) &&
    nextStep.fen === displayedFen;

  const isBoardInteractive =
    (step.kind === 'move_challenge' &&
      !challengeSolved &&
      !isAnimating &&
      !proofActive &&
      !inspectedMove) ||
    canPlayThroughNext;

  const handleBoardMove = (from: string, to: string, promotion?: string): boolean => {
    if (canPlayThroughNext && nextStep) {
      try {
        const testChess = new Chess(nextStep.fen);
        const legal = testChess.move({ from, to, promotion: promotion || 'q' });
        if (!legal) return false;
      } catch {
        return false;
      }
      pendingSeamlessMoveRef.current = { from, to, promotion };
      resetStepInteraction();
      setStepIdx(stepIdx + 1);
      return true;
    }

    if (
      !step ||
      step.kind !== 'move_challenge' ||
      challengeSolved ||
      isAnimating ||
      proofActive ||
      inspectedMove
    ) {
      return false;
    }
    return executeChallengeMove(step, stepIdx, from, to, promotion, stepDirty);
  };

  const handleTogglePinMove = (ref: InteractiveMoveRef) => {
    setPinnedMoveRef((prev) =>
      prev && prev.san === ref.san && prev.from === ref.from && prev.to === ref.to ? null : ref,
    );
  };

  const canReplay =
    !proofActive &&
    ((step.animMoves && step.animMoves.length > 0) ||
      (step.kind === 'move_challenge' && challengeSolved && Boolean(step.afterSolveMoves?.length)));

  const showProofBtn =
    Boolean(step.proofDemo) &&
    (step.kind !== 'move_challenge' || challengeSolved || proofActive);

  const primaryNextLabel =
    (isLastStep && finalCtaLabel) ||
    step.ctaLabel ||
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

  // Show bullets ONLY for legacy Top-20 briefings that don't have narratorText (never on new storyboards!)
  const showLegacyBullets =
    !proofActive &&
    !step.narratorText &&
    !step.voiceByCoach &&
    Boolean(step.bullets && step.bullets.length > 0);

  return (
    <div className="mx-auto flex w-full max-w-[1480px] flex-col gap-4 px-3 py-3 sm:px-5 sm:py-4 lg:h-screen lg:flex-row lg:items-center lg:justify-center lg:gap-6 lg:overflow-hidden">
      {/* LEFT: Segmented Duolingo Progress Bar + Live Animated Chessboard */}
      <div className="flex w-full shrink-0 flex-col items-center gap-3 lg:w-auto">
        <div className="w-full max-w-[600px] lg:w-[min(calc(100vh-132px),calc(100vw-650px),740px)] lg:max-w-none">
          <div className="mb-2.5 flex items-center gap-3">
            <button
              type="button"
              onClick={onClose}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#242934] text-[#98a4b8] transition hover:bg-[#2e3442] hover:text-white"
              aria-label="Close"
            >
              <X className="h-5 w-5" />
            </button>

            <div
              className={`grid flex-1 ${totalSteps > 16 ? 'gap-1' : 'gap-1.5'}`}
              style={{ gridTemplateColumns: `repeat(${totalSteps}, minmax(0, 1fr))` }}
            >
              {briefing.steps.map((_, idx) => {
                const isCurrent = idx === stepIdx;
                const isReached = idx <= maxStepIdx;
                const isDone = idx < stepIdx || (idx <= maxStepIdx && !isCurrent);
                const canJump = isReached && !isCurrent;
                return (
                  <button
                    key={idx}
                    type="button"
                    disabled={!canJump}
                    onClick={() => {
                      if (canJump) {
                        resetStepInteraction();
                        setStepIdx(idx);
                      }
                    }}
                    aria-label={`Step ${idx + 1}`}
                    style={
                      isCurrent
                        ? { backgroundColor: activeTheme.stepLightHex }
                        : isDone
                          ? { backgroundColor: activeTheme.hex }
                          : undefined
                    }
                    className={`h-2.5 rounded-full transition-[opacity,background-color] ${
                      isCurrent
                        ? 'cursor-default'
                        : isDone
                          ? 'cursor-pointer hover:brightness-110'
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
            interactive={isBoardInteractive}
            lastMove={displayedLastMove}
            moveRating={displayedBadge}
            arrows={activeArrows}
            hintSquare={hintSquare}
            onMove={handleBoardMove}
          />
        </div>
      </div>

      {/* RIGHT: Focused Coach Storyboard Panel synced to Opening Color */}
      <div
        style={{ backgroundImage: activeTheme.panelWash }}
        className="flex min-w-0 flex-1 flex-col justify-between gap-4 rounded-2xl bg-[#242934] p-5 shadow-[0_8px_24px_rgba(0,0,0,0.35)] lg:h-[min(calc(100vh-36px),800px)] lg:min-w-[400px] lg:max-w-[530px]"
      >
        <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto pr-0.5">
          {/* Clean Header (Chapter label when in multi-chapter storyboard, zero subtitle bloat!) */}
          <div className="flex items-center justify-between gap-2 border-b border-white/8 pb-3">
            <h1 className="truncate text-base font-black text-white">
              {step.chapter || openingTitle}
            </h1>
            {canReplay && (
              <button
                type="button"
                onClick={handleReplayBeat}
                disabled={isAnimating}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-[#1b1f27] px-2.5 py-1.5 text-xs font-black text-[#dce4f0] transition hover:bg-[#2e3442] disabled:opacity-45"
              >
                <RotateCcw className="h-3.5 w-3.5" style={{ color: activeTheme.textColor }} />
                <span>{lang === 'ru' ? 'Повторить' : lang === 'uk' ? 'Повторити' : 'Replay'}</span>
              </button>
            )}
          </div>

          {/* Active Coach + White Speech Bubble (ONE calm focal card — solved status & takeaway folded cleanly inside) */}
          <div className="flex items-start gap-3.5">
            <CoachAvatar mood={coachMood} size="lg" alt={coachName} interactive />

            <div className="relative min-w-0 flex-1 rounded-2xl bg-white px-4 py-3.5 text-[#1b1f27] shadow-[0_4px_0_rgba(0,0,0,0.25)]">
              <span
                className="pointer-events-none absolute top-6 -left-1.5 h-3.5 w-3.5 rotate-45 rounded-[2px] bg-white"
                aria-hidden="true"
              />
              <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-extrabold" style={{ color: coachMeta.accentColor }}>
                  {coachName}
                </span>
                {step.kind === 'move_challenge' && challengeSolved && !proofActive && (
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#2f6e1c]">
                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[#5ea129]" />
                    <span>
                      {step.solvedRating === 'brilliant'
                        ? lang === 'ru'
                          ? 'Бриллиант'
                          : lang === 'uk'
                            ? 'Діамант'
                            : 'Brilliant'
                        : step.solvedRating === 'great'
                          ? lang === 'ru'
                            ? 'Сильный ход'
                            : lang === 'uk'
                              ? 'Сильний хід'
                              : 'Great'
                          : lang === 'ru'
                            ? 'Верно'
                            : lang === 'uk'
                              ? 'Вірно'
                              : 'Correct'}
                    </span>
                    {displayedSolvedSan && (
                      <MoveTokenBadge
                        san={
                          step.solvedRating === 'brilliant'
                            ? `${displayedSolvedSan}!!`
                            : step.solvedRating === 'great'
                              ? `${displayedSolvedSan}!`
                              : displayedSolvedSan
                        }
                        side={sideOverride ?? briefing.side}
                        theme="light"
                        interactiveRef={
                          interactiveMoves.find(
                            (m) =>
                              normalizeSanForLookup(m.san) ===
                              normalizeSanForLookup(displayedSolvedSan),
                          ) ?? interactiveMoves[0]
                        }
                        onHoverMove={setHoverMoveRef}
                        onClickMove={handleTogglePinMove}
                      />
                    )}
                  </span>
                )}
              </div>

              <h2 className="mb-1.5 text-[16.5px] font-extrabold leading-snug text-[#151a22]">
                <RichChessText
                  text={step.title}
                  theme="light"
                  boardFen={baseBoardFen}
                  interactiveMoves={interactiveMoves}
                  onHoverMove={setHoverMoveRef}
                  onClickMove={handleTogglePinMove}
                />
              </h2>

              {altBookReactionText && (
                <div className="mb-2.5 flex items-start justify-between gap-2 rounded-xl bg-[#e9f3ff] px-3 py-2 text-[13px] font-medium leading-snug text-[#17487d]">
                  <span>
                    <RichChessText
                      text={altBookReactionText}
                      theme="light"
                      boardFen={baseBoardFen}
                      interactiveMoves={interactiveMoves}
                      onHoverMove={setHoverMoveRef}
                      onClickMove={handleTogglePinMove}
                    />
                  </span>
                  <button
                    type="button"
                    onClick={() => setChallengeAltBookSan(null)}
                    className="mt-0.5 shrink-0 rounded-md p-0.5 text-[#17487d]/65 hover:bg-[#d8eaff] hover:text-[#17487d]"
                    aria-label="Dismiss"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}

              {wrongReactionText && (
                <div className="mb-2.5 flex items-start justify-between gap-2 rounded-xl bg-[#fbeeed] px-3 py-2 text-[13px] font-medium leading-snug text-[#84241a]">
                  <span>
                    <RichChessText
                      text={wrongReactionText}
                      theme="light"
                      boardFen={baseBoardFen}
                      interactiveMoves={interactiveMoves}
                      onHoverMove={setHoverMoveRef}
                      onClickMove={handleTogglePinMove}
                    />
                  </span>
                  <button
                    type="button"
                    onClick={() => setChallengeWrongSan(null)}
                    className="mt-0.5 shrink-0 rounded-md p-0.5 text-[#84241a]/65 hover:bg-[#f5dfdd] hover:text-[#84241a]"
                    aria-label="Dismiss"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}

              <p className="text-[14.5px] font-medium leading-[1.62] text-[#2e3748]">
                <RichChessText
                  text={bubbleText}
                  theme="light"
                  boardFen={baseBoardFen}
                  interactiveMoves={interactiveMoves}
                  onHoverMove={setHoverMoveRef}
                  onClickMove={handleTogglePinMove}
                />
              </p>

              {/* Subtle integrated memory anchor (zero extra colored card!) */}
              {challengeSolved && !proofActive && !isAnimating && step.takeaway && (
                <div className="mt-3 border-t border-[#e8edf3] pt-2.5">
                  <div className="mb-0.5 text-[11px] font-bold uppercase tracking-wider text-[#6b7688]">
                    {lang === 'ru' ? 'Главное' : lang === 'uk' ? 'Головне' : 'Key idea'}
                  </div>
                  <p className="text-[13.5px] font-medium leading-[1.58] text-[#3a4557]">
                    <RichChessText
                      text={step.takeaway}
                      theme="light"
                      boardFen={baseBoardFen}
                      interactiveMoves={interactiveMoves}
                      onHoverMove={setHoverMoveRef}
                      onClickMove={handleTogglePinMove}
                    />
                  </p>
                </div>
              )}
            </div>
          </div>

          {/* Quiet Interactive Deep-Dive Q&A & Live Side-Line Proofs (single calm neutral slate tone) */}
          {step.deepDives && step.deepDives.length > 0 && (challengeSolved || stepIdx === 0) && (!isAnimating || proofActive) && (
            <div className="flex flex-col gap-1.5">
              <div className="px-1 text-[11px] font-bold uppercase tracking-wider text-[#8591a6]">
                {lang === 'ru'
                  ? 'Разобрать глубже'
                  : lang === 'uk'
                    ? 'Розібрати глибше'
                    : 'Dive deeper'}
              </div>
              {step.deepDives.map((dd, idx) => {
                // Before solving Step 0, hide any deep-dive that has a spoiler proofDemo
                if (!challengeSolved && dd.proofDemo) return null;
                const isOpen = openDeepDiveIdx === idx;
                const hasProof = Boolean(dd.proofDemo);
                return (
                  <div key={idx} className="overflow-hidden rounded-xl bg-[#1c212b]">
                    <button
                      type="button"
                      onClick={() => handleToggleDeepDive(idx)}
                      className={`flex w-full items-center justify-between gap-2.5 px-3.5 py-2.5 text-left text-[13.5px] font-semibold transition-colors ${
                        isOpen
                          ? 'bg-[#28303f] text-white'
                          : 'text-[#cfd8e6] hover:bg-[#232936] hover:text-white'
                      }`}
                    >
                      <span className="flex min-w-0 items-center gap-2.5">
                        {hasProof ? (
                          isOpen ? (
                            <Undo2 className="h-3.5 w-3.5 shrink-0 text-[#9aa6ba]" />
                          ) : (
                            <Play
                              className="h-3.5 w-3.5 shrink-0 fill-current"
                              style={{ color: activeTheme.hex }}
                            />
                          )
                        ) : (
                          <Lightbulb className="h-3.5 w-3.5 shrink-0 text-[#9aa6ba]" />
                        )}
                        <span className="leading-snug">
                          {isOpen && hasProof ? (
                            lang === 'ru'
                              ? 'Вернуться к главной линии'
                              : lang === 'uk'
                                ? 'Повернутись до головної лінії'
                                : 'Return to main line'
                          ) : (
                            <RichChessText
                              text={dd.question}
                              theme="dark"
                              boardFen={baseBoardFen}
                              interactiveMoves={interactiveMoves}
                              onHoverMove={setHoverMoveRef}
                            />
                          )}
                        </span>
                      </span>
                      {!hasProof && (
                        <ChevronDown
                          className={`h-4 w-4 shrink-0 text-[#7d889c] transition-transform ${
                            isOpen ? 'rotate-180 text-[#cbd5e1]' : ''
                          }`}
                        />
                      )}
                    </button>

                    {isOpen && (
                      <div className="flex flex-col gap-2.5 border-t border-white/6 bg-[#181c25] px-4 py-3">
                        <p className="text-[13.5px] font-medium leading-[1.6] text-[#cbd5e1]">
                          <RichChessText
                            text={dd.answer}
                            theme="dark"
                            boardFen={baseBoardFen}
                            interactiveMoves={interactiveMoves}
                            onHoverMove={setHoverMoveRef}
                            onClickMove={handleTogglePinMove}
                          />
                        </p>

                        {dd.proofDemo && !isAnimating && dd.proofDemo.moves.length > 0 && (
                          <div className="flex flex-wrap items-center gap-1.5 border-t border-white/6 pt-2">
                            {dd.proofDemo.moves.map((pm) => {
                              const moveNum =
                                pm.ply % 2 === 1
                                  ? `${Math.ceil(pm.ply / 2)}. `
                                  : `${Math.ceil(pm.ply / 2)}...`;
                              const ref: InteractiveMoveRef = {
                                san: pm.san,
                                from: pm.from,
                                to: pm.to,
                                fen: pm.fen,
                                ply: pm.ply,
                                side: pm.ply % 2 === 1 ? 'white' : 'black',
                              };
                              const isPinned =
                                pinnedMoveRef?.san === pm.san &&
                                pinnedMoveRef?.from === pm.from &&
                                pinnedMoveRef?.to === pm.to;
                              return (
                                <MoveTokenBadge
                                  key={`${pm.ply}-${pm.san}`}
                                  san={`${moveNum}${pm.san}`}
                                  side={ref.side}
                                  theme="dark"
                                  interactiveRef={ref}
                                  onHoverMove={setHoverMoveRef}
                                  onClickMove={handleTogglePinMove}
                                  className={isPinned ? 'ring-1 ring-[#81b64c]' : ''}
                                />
                              );
                            })}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {/* Concrete Side-Line Tactical Proof Toggle (Stage 3 Traps & legacy steps) */}
          {showProofBtn && step.proofDemo && (
            <div className="overflow-hidden rounded-xl bg-[#1c212b]">
              <button
                type="button"
                onClick={handleToggleProof}
                className={`flex w-full items-center justify-center gap-2 px-4 py-2.5 text-[13.5px] font-semibold transition-colors ${
                  proofActive
                    ? 'bg-[#28303f] text-white'
                    : 'text-[#cfd8e6] hover:bg-[#232936] hover:text-white'
                }`}
              >
                {proofActive ? (
                  <>
                    <Undo2 className="h-4 w-4 shrink-0 text-[#9aa6ba]" />
                    <span>
                      {lang === 'ru'
                        ? 'Вернуться к главной линии'
                        : lang === 'uk'
                          ? 'Повернутись до головної лінії'
                          : 'Return to main line'}
                    </span>
                  </>
                ) : (
                  <>
                    <Play
                      className="h-3.5 w-3.5 shrink-0 fill-current"
                      style={{ color: activeTheme.hex }}
                    />
                    <span className="truncate">{step.proofDemo.label}</span>
                  </>
                )}
              </button>

              {proofActive && !isAnimating && step.proofDemo.moves.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5 border-t border-white/6 bg-[#181c25] px-3.5 py-2.5">
                  {step.proofDemo.moves.map((pm) => {
                    const moveNum =
                      pm.ply % 2 === 1
                        ? `${Math.ceil(pm.ply / 2)}. `
                        : `${Math.ceil(pm.ply / 2)}...`;
                    const ref: InteractiveMoveRef = {
                      san: pm.san,
                      from: pm.from,
                      to: pm.to,
                      fen: pm.fen,
                      ply: pm.ply,
                      side: pm.ply % 2 === 1 ? 'white' : 'black',
                    };
                    const isPinned =
                      pinnedMoveRef?.san === pm.san &&
                      pinnedMoveRef?.from === pm.from &&
                      pinnedMoveRef?.to === pm.to;
                    return (
                      <MoveTokenBadge
                        key={`${pm.ply}-${pm.san}`}
                        san={`${moveNum}${pm.san}`}
                        side={ref.side}
                        theme="dark"
                        interactiveRef={ref}
                        onHoverMove={setHoverMoveRef}
                        onClickMove={handleTogglePinMove}
                        className={isPinned ? 'ring-1 ring-[#81b64c]' : ''}
                      />
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* Post-Lesson 3-Rule Recap (ONE calm container instead of 3 stacked boxes) */}
          {challengeSolved && !proofActive && !isAnimating && step.recapRules && step.recapRules.length > 0 && (
            <div className="rounded-xl bg-[#1c212b] px-4 py-3">
              <div className="mb-2 text-[11px] font-bold uppercase tracking-wider text-[#8591a6]">
                {lang === 'ru'
                  ? '3 главных правила, которые ты закрепил'
                  : lang === 'uk'
                    ? '3 головні правила, які ти закріпив'
                    : '3 core ideas you just played'}
              </div>
              <ol className="flex flex-col gap-2">
                {step.recapRules.map((rule, i) => (
                  <li
                    key={i}
                    className="flex items-start gap-2.5 text-[13.5px] font-medium leading-[1.55] text-[#cbd5e1]"
                  >
                    <span
                      className="mt-0.5 shrink-0 font-mono text-xs font-bold"
                      style={{ color: activeTheme.textColor }}
                    >
                      {i + 1}.
                    </span>
                    <span>
                      <RichChessText
                        text={rule}
                        theme="dark"
                        boardFen={baseBoardFen}
                        interactiveMoves={interactiveMoves}
                        onHoverMove={setHoverMoveRef}
                        onClickMove={handleTogglePinMove}
                      />
                    </span>
                  </li>
                ))}
              </ol>
            </div>
          )}

          {/* Move Challenge Action Bar (shown ONLY while waiting for user's move; solved state lives in the coach bubble!) */}
          {step.kind === 'move_challenge' && !proofActive && !challengeSolved && (
            <div className="flex items-center justify-between gap-3 rounded-xl bg-[#1c212b] px-4 py-2.5">
              <span className="text-[13.5px] font-medium text-[#9aa6ba]">
                {isAnimating
                  ? (step.animMoves?.length ?? 0) >= 6
                    ? lang === 'ru'
                      ? 'Перематываем к началу ловушки...'
                      : lang === 'uk'
                        ? 'Перемотуємо до початку пастки...'
                        : 'Fast-forwarding to the trap...'
                    : lang === 'ru'
                      ? 'Смотри на доску...'
                      : lang === 'uk'
                        ? 'Дивись на дошку...'
                        : 'Watch the moves...'
                  : lang === 'ru'
                    ? 'Твой ход прямо на доске'
                    : lang === 'uk'
                      ? 'Твій хід просто на дошці'
                      : 'Play your move on the board'}
              </span>
              <button
                type="button"
                onClick={() => {
                  setChallengeAltBookSan(null);
                  setChallengeHintLevel((lvl) => (lvl === 0 ? 1 : 2));
                }}
                disabled={challengeHintLevel === 2 || isAnimating}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-[#28303f] px-3 py-1.5 text-xs font-bold text-[#dce4f0] transition-colors hover:bg-[#323c4e] hover:text-white disabled:opacity-45"
              >
                <Lightbulb className="h-3.5 w-3.5 text-[#f7c631]" />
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

          {step.kind === 'move_challenge' && !proofActive && challengeSolved && canPlayThroughNext && (
            <p className="px-1 text-center text-xs font-medium text-[#8591a6]">
              {lang === 'ru'
                ? 'Можешь сразу сделать следующий ход на доске или нажать «Далее»'
                : lang === 'uk'
                  ? 'Можеш одразу зробити наступний хід на дошці або натиснути «Далі»'
                  : 'Play the next move right on the board or click Continue'}
            </p>
          )}

          {/* Legacy bullets (only shown for older non-storyboard Top-20/auto briefings) */}
          {showLegacyBullets && step.bullets && (
            <ul className="flex flex-col gap-2.5">
              {step.bullets.map((line, i) => (
                <li
                  key={i}
                  className="flex items-start gap-3 rounded-xl bg-[#1b1f27] px-4 py-3.5 text-[14px] font-bold leading-snug text-[#e2e8f0]"
                >
                  <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-[#2c3342] font-mono text-xs font-black text-white">
                    {i + 1}
                  </span>
                  <span>
                    <RichChessText
                      text={line}
                      theme="dark"
                      boardFen={baseBoardFen}
                      interactiveMoves={interactiveMoves}
                      onHoverMove={setHoverMoveRef}
                      onClickMove={handleTogglePinMove}
                    />
                  </span>
                </li>
              ))}
            </ul>
          )}

          {/* Principle Quiz (legacy auto-briefings) */}
          {step.kind === 'quiz' && step.options && (
            <div className="flex flex-col gap-2">
              {step.options.map((opt, idx) => {
                const answered = selectedQuizIdx !== null;
                const isPicked = selectedQuizIdx === idx;
                const isCorrectOpt = idx === step.correctIndex;
                let cls = 'bg-[#1b1f27] text-[#dce4f0] hover:bg-[#2a3140]';
                if (answered) {
                  if (isCorrectOpt) {
                    cls = 'bg-[#223225] text-[#c7f29d] ring-inset ring-2 ring-[#81b64c]';
                  } else if (isPicked) {
                    cls = 'bg-[#362226] text-[#ffb3aa] ring-inset ring-2 ring-[#fa412d]';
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
                    <span>
                      <RichChessText
                        text={opt}
                        theme="dark"
                        boardFen={baseBoardFen}
                        interactiveMoves={interactiveMoves}
                        onHoverMove={setHoverMoveRef}
                      />
                    </span>
                    {answered && isCorrectOpt && (
                      <Check className="h-4.5 w-4.5 shrink-0 text-[#81b64c]" strokeWidth={3} />
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Bottom Step Controls (omits redundant Next button on seamless auto-advance beats!) */}
        {(stepIdx > 0 || !hideManualNext) && (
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
            {!hideManualNext && (
              <button
                type="button"
                disabled={!canAdvance}
                onClick={handleNext}
                className={`btn-tactile ${activeTheme.btnClass} flex flex-1 items-center justify-center gap-2 rounded-xl py-3.5 text-base font-black disabled:opacity-40`}
              >
                <span className="truncate">{primaryNextLabel}</span>
                <ArrowRight className="h-5 w-5 shrink-0" strokeWidth={2.8} />
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
