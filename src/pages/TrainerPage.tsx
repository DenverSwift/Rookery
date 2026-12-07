import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Chess } from 'chess.js';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  BookOpen,
  BookmarkPlus,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Eye,
  FastForward,
  Flame,
  GitBranch,
  Lightbulb,
  Lock,
  Network,
  Play,
  RefreshCw,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  Square as StopIcon,
  Swords,
  Trophy,
} from 'lucide-react';
import { loadFamilyTree, loadOpeningsIndex } from '../data/openingsLoader';
import { getOpeningDifficulty, getOpeningDifficultyMeta } from '../data/openingDifficulty';
import {
  db,
  makeTrackKey,
  normalizeFenKey,
  recordActivity,
  recordTrackDeviationCompleted,
  saveSparringResult,
} from '../db/database';
import { getOpponentDeviationsForTrack, pickNextIncompleteDeviationId } from '../engine/trackMastery';
import {
  creditLearnedSrsCard,
  ensureSrsCardsForVariation,
  extractLineMatchingBranch,
  extractTrainingLines,
  gradeSrsCard,
} from '../engine/srsEngine';
import type { TrainingLine } from '../data/repertoireLines';
import { stockfish } from '../engine/stockfishClient';
import { classifyMove } from '../engine/moveClassifier';
import { buildRuleCoachFeedback } from '../engine/ruleCoach';
import { buildMoveIdeaHint } from '../engine/moveHints';
import {
  findBookAlternativeInFamily,
  judgeUnexpectedMove,
  pickSparringOpponentMove,
  type SparringStyle,
  type UnexpectedMoveVerdict,
} from '../engine/trainerJudge';
import { ChessBoard, type BoardArrow } from '../components/chess/ChessBoard';
import { CoachAvatar, type CoachMood } from '../components/coach/CoachAvatar';
import { InlineMovePill } from '../components/chess/MoveChipCard';
import { MoveRatingBadge } from '../components/chess/MoveRatingBadge';
import {
  getMovePreviewArrowColor,
  MoveTokenBadge,
  RichChessText,
  type InteractiveMoveRef,
} from '../components/chess/RichChessText';
import { SideIcon } from '../components/chess/SideIcon';
import { OpeningGraphTree, type GraphTreeNode } from '../components/explorer/OpeningGraphTree';
import { CustomSelect } from '../components/ui/CustomSelect';
import { getCoachMeta, getCoachName, getCoachTrainerSpeech } from '../data/coaches';
import { useT } from '../i18n/useT';
import { getAllOpeningNameAliases, localizeOpeningName, localizeVariationName } from '../i18n/openingNames';
import { formatEvalLabel, INITIAL_FEN, uciToSan } from '../utils/chessHelpers';
import {
  clearTrainerCheckpoint,
  loadTrainerCheckpoint,
  makeTrainerCheckpointKey,
  saveTrainerCheckpoint,
} from '../utils/lessonProgress';
import { formatPlySan } from '../utils/treeHelpers';
import { playErrorSound, playMoveSound, playSuccessSound } from '../utils/sound';
import { useAppStore } from '../store/useAppStore';
import type {
  MoveRating,
  OpeningFamilySummary,
  OpeningFamilyTree,
  Side,
  SrsCard,
} from '../types/chess';

type TrainMode = 'learn' | 'practice' | 'sparring';
type DrillStatus = 'turn' | 'checking' | 'reviewing_mistake' | 'correct' | 'complete';

interface SparringMoveRecord {
  ply: number;
  san: string;
  uci: string;
  fen: string;
  mover: Side;
  rating?: MoveRating;
  isOpponentMistake?: boolean;
}

const SPARRING_PLAYER_MOVES_TARGET = 8;

export function TrainerPage() {
  const t = useT();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { lang, coachId, lastFamilyId, setLastFamilyId } = useAppStore();
  const coachMeta = getCoachMeta(coachId);
  const coachName = getCoachName(coachId, lang);

  const initialOpening = searchParams.get('opening') || lastFamilyId || 'sicilian-defense';
  const initialVariation = searchParams.get('variation') || '';
  const initialSideParam = searchParams.get('side');
  const stageParam = searchParams.get('stage') || '';
  const isDeviationsStage = stageParam === 'deviations';
  const trackVarParam = searchParams.get('trackVar') || initialVariation;
  const fromCourse = searchParams.get('fromCourse') === '1';
  const rawMode = searchParams.get('mode');
  const initialMode: TrainMode =
    rawMode === 'practice' || rawMode === 'learn' ? rawMode : 'learn';

  const [families, setFamilies] = useState<OpeningFamilySummary[]>([]);
  const [family, setFamily] = useState<OpeningFamilyTree | null>(null);
  const [selectedFamilyId, setSelectedFamilyId] = useState(initialOpening);
  const [selectedVarId, setSelectedVarId] = useState(initialVariation);
  const [playSide, setPlaySide] = useState<Side>(
    initialSideParam === 'white' || initialSideParam === 'black' ? initialSideParam : 'white',
  );
  const [mode, setMode] = useState<TrainMode>(initialMode);
  const initialVarRef = useRef(initialVariation);
  const userPickedSideRef = useRef(initialSideParam === 'white' || initialSideParam === 'black');

  useEffect(() => {
    if (rawMode === 'learn' || rawMode === 'practice') {
      setMode(rawMode);
    } else if (rawMode === 'sparring') {
      setMode('learn');
    }
  }, [rawMode]);

  // Learn mode state (ChessReps-grade canonical branches + 3-tier scaffolding + recall)
  const [trainingLines, setTrainingLines] = useState<TrainingLine[]>([]);
  const [lineIdx, setLineIdx] = useState(0);
  const [stepIdx, setStepIdx] = useState(0);
  const [hintLevel, setHintLevel] = useState<0 | 1 | 2>(0);
  const [recallPass, setRecallPass] = useState(false);
  const [lineUsedFullHintOrError, setLineUsedFullHintOrError] = useState(false);
  const [branchMenuOpen, setBranchMenuOpen] = useState(false);
  const [completedLineIds, setCompletedLineIds] = useState<Set<string>>(() => new Set());
  const [completedDeviationIds, setCompletedDeviationIds] = useState<Set<string>>(() => new Set());
  const branchMenuRef = useRef<HTMLDivElement | null>(null);
  const hydratedResumeKeyRef = useRef<string | null>(null);

  // Practice SRS state
  const [srsCards, setSrsCards] = useState<SrsCard[]>([]);
  const [cardIdx, setCardIdx] = useState(0);
  const [cardHadError, setCardHadError] = useState(false);

  // Sparring state (Live non-linear opponent + realistic club mistakes)
  const [sparringStyle, setSparringStyle] = useState<SparringStyle>('club');
  const [sparringFen, setSparringFen] = useState<string>(INITIAL_FEN);
  const [sparringHistory, setSparringHistory] = useState<SparringMoveRecord[]>([]);
  const [sparringOpponentThinking, setSparringOpponentThinking] = useState(false);
  const [sparringOpponentSlipped, setSparringOpponentSlipped] = useState(false);
  const [sparringAlreadyBlundered, setSparringAlreadyBlundered] = useState(false);
  const [sparringEvalText, setSparringEvalText] = useState<string>('0.0');
  const [sparringBanner, setSparringBanner] = useState<{
    tone: 'neutral' | 'good' | 'alert';
    title: string;
    detail?: string;
  } | null>(null);
  const [sparringScores, setSparringScores] = useState<number[]>([]);
  const [sparringPunishedCount, setSparringPunishedCount] = useState(0);
  const sparringSavedRef = useRef(false);

  // Shared interactive board & refutation state
  const [status, setStatus] = useState<DrillStatus>('turn');
  const [lastMove, setLastMove] = useState<{ from: string; to: string } | null>(null);
  const [ratingBadge, setRatingBadge] = useState<{ square: string; rating: MoveRating } | null>(null);
  const [streakDays, setStreakDays] = useState(0);

  // Unexpected move / Chess.com refutation animation state
  const [overrideFen, setOverrideFen] = useState<string | null>(null);
  const [verdict, setVerdict] = useState<UnexpectedMoveVerdict | null>(null);
  const [refutationShown, setRefutationShown] = useState(false);
  const [refutationArrow, setRefutationArrow] = useState<BoardArrow | null>(null);
  const [hoverArrow, setHoverArrow] = useState<BoardArrow | null>(null);
  const [hoverMoveRef, setHoverMoveRef] = useState<InteractiveMoveRef | null>(null);
  const [pinnedArrow, setPinnedArrow] = useState<BoardArrow | null>(null);
  const [previewBaseBoard, setPreviewBaseBoard] = useState(false);
  const [reviewIdx, setReviewIdx] = useState<number | null>(null);
  const moveTapeRef = useRef<HTMLDivElement | null>(null);
  const suppressHoverRef = useRef(false);
  const [puzzleSaved, setPuzzleSaved] = useState(false);
  const [showBranchMap, setShowBranchMap] = useState(false);
  const [mobileSetupOpen, setMobileSetupOpen] = useState(false);
  const [demoPlaying, setDemoPlaying] = useState(false);
  const [demoCaption, setDemoCaption] = useState<string>('');
  const [demoStep, setDemoStep] = useState<{ fenBefore: string; uci: string } | null>(null);
  const pendingBranchRef = useRef<{ uci: string; atStep: number; prefixUcis: string[] } | null>(null);
  const demoTimersRef = useRef<number[]>([]);

  // Guard stale async callbacks & timers
  const actionEpochRef = useRef(0);
  const refutationTimerRef = useRef<number | null>(null);
  const opponentTimerRef = useRef<number | null>(null);

  const clearPendingTimers = useCallback(() => {
    if (refutationTimerRef.current !== null) {
      window.clearTimeout(refutationTimerRef.current);
      refutationTimerRef.current = null;
    }
    if (opponentTimerRef.current !== null) {
      window.clearTimeout(opponentTimerRef.current);
      opponentTimerRef.current = null;
    }
    for (const id of demoTimersRef.current) {
      window.clearTimeout(id);
    }
    demoTimersRef.current = [];
    setDemoPlaying(false);
    setDemoCaption('');
    setDemoStep(null);
  }, []);

  const clearFeedbackOverlays = useCallback(() => {
    clearPendingTimers();
    setOverrideFen(null);
    setVerdict(null);
    setRefutationShown(false);
    setRefutationArrow(null);
    setHoverArrow(null);
    setHoverMoveRef(null);
    setPinnedArrow(null);
    setPreviewBaseBoard(false);
    setReviewIdx(null);
    suppressHoverRef.current = false;
    setPuzzleSaved(false);
  }, [clearPendingTimers]);

  // Load opening list and streak
  useEffect(() => {
    void loadOpeningsIndex().then((idx) => setFamilies(idx.families));
    void db.userStats.get('global').then((st) => {
      if (st) setStreakDays(st.streakDays);
    });
    return () => {
      clearPendingTimers();
      stockfish.stop();
    };
  }, [clearPendingTimers]);

  // Load selected opening family tree (ONLY when selectedFamilyId changes — never reset side on variation change!)
  useEffect(() => {
    let alive = true;
    setLastFamilyId(selectedFamilyId);
    loadFamilyTree(selectedFamilyId).then((data) => {
      if (!alive) return;
      setFamily(data);
      if (!userPickedSideRef.current) {
        setPlaySide(data.side);
      }
      const preferredVar = initialVarRef.current;
      initialVarRef.current = '';
      const validVar =
        (preferredVar && data.variations.find((v) => v.id === preferredVar)?.id) ||
        data.variations[0]?.id ||
        '';
      setSelectedVarId(validVar);
    });
    return () => {
      alive = false;
    };
  }, [selectedFamilyId, setLastFamilyId]);

  const activeVariation = useMemo(() => {
    if (!family) return null;
    return family.variations.find((v) => v.id === selectedVarId) ?? family.variations[0] ?? null;
  }, [family, selectedVarId]);

  // Close named branch popover on outside click
  useEffect(() => {
    if (!branchMenuOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (branchMenuRef.current && !branchMenuRef.current.contains(e.target as Node)) {
        setBranchMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    return () => document.removeEventListener('mousedown', onPointerDown);
  }, [branchMenuOpen]);

  const trainerResumeKey =
    family && activeVariation
      ? makeTrainerCheckpointKey(stageParam || 'learn', family.id, activeVariation.id, playSide)
      : undefined;

  // Reset & initialize Learn/Practice data when opening/variation/side changes
  useEffect(() => {
    if (!family || !activeVariation) return;
    let alive = true;
    actionEpochRef.current += 1;
    clearFeedbackOverlays();
    setBranchMenuOpen(false);

    const extracted = [...extractTrainingLines(family, activeVariation, playSide)];

    // If we just switched variation via "Switch to this branch", jump straight to that exact line & ply!
    const pending = pendingBranchRef.current;
    pendingBranchRef.current = null;
    let initialLineIdx = 0;
    let initialStepIdx = 0;
    let initialRecallPass = false;
    if (pending) {
      let matchIdx = extracted.findIndex(
        (ln) =>
          ln.steps[pending.atStep]?.uci === pending.uci &&
          pending.prefixUcis.every((u, i) => ln.steps[i]?.uci === u),
      );
      if (matchIdx < 0) {
        const customBranch = extractLineMatchingBranch(
          family,
          activeVariation,
          pending.prefixUcis,
          pending.uci,
        );
        if (customBranch) {
          const totalMoves = Math.ceil(customBranch.length / 2);
          extracted.push({
            id: `${activeVariation.id}::custom-${Date.now()}`,
            title: {
              ru: `${localizeVariationName(activeVariation.name, 'ru')} · своя ветка`,
              uk: `${localizeVariationName(activeVariation.name, 'uk')} · своя гілка`,
              en: `${activeVariation.name} · Custom Branch`,
            },
            summary: {
              ru: `Выбранное продолжение (${totalMoves} ходов).`,
              uk: `Обране продовження (${totalMoves} ходів).`,
              en: `Selected continuation (${totalMoves} moves).`,
            },
            forkPly: pending.atStep,
            forkMoveSan: customBranch[pending.atStep]?.san,
            forkMoveSide:
              customBranch[pending.atStep] && customBranch[pending.atStep].ply % 2 === 1
                ? 'white'
                : 'black',
            completionSummary: {
              ru: 'Выбранная ветка пройдена до конца.',
              uk: 'Обрану гілку пройдено до кінця.',
              en: 'Selected branch completed.',
            },
            steps: customBranch,
            moveNotes: {},
            isCurated: false,
          });
          matchIdx = extracted.length - 1;
        }
      }
      if (matchIdx >= 0) {
        initialLineIdx = matchIdx;
        initialStepIdx = Math.min(extracted[matchIdx].steps.length, pending.atStep + 1);
      }
    } else if (trainerResumeKey) {
      const saved = loadTrainerCheckpoint(trainerResumeKey);
      if (saved) {
        const savedIdx = extracted.findIndex((ln) => ln.id === saved.lineId);
        if (savedIdx >= 0) {
          const targetLine = extracted[savedIdx];
          if ((saved.stepIdx > 0 || savedIdx > 0) && saved.stepIdx < targetLine.steps.length) {
            initialLineIdx = savedIdx;
            initialStepIdx = saved.stepIdx;
            initialRecallPass = saved.recallPass;
          } else if (saved.stepIdx >= targetLine.steps.length && extracted.length > 1) {
            const nextIdx = (savedIdx + 1) % extracted.length;
            const nextLn = extracted[nextIdx];
            initialLineIdx = nextIdx;
            initialStepIdx =
              !isDeviationsStage && nextLn.forkPly > 0 && nextLn.forkPly < nextLn.steps.length
                ? nextLn.forkPly
                : 0;
          }
        }
      }
    }

    hydratedResumeKeyRef.current = trainerResumeKey ?? null;
    setTrainingLines(extracted);

    setLineIdx(initialLineIdx);
    setStepIdx(initialStepIdx);
    setHintLevel(0);
    setRecallPass(initialRecallPass);
    setLineUsedFullHintOrError(false);
    setStatus(initialStepIdx >= (extracted[initialLineIdx]?.steps.length ?? 1) ? 'complete' : 'turn');
    const lastApplied =
      initialStepIdx > 0 ? extracted[initialLineIdx]?.steps[initialStepIdx - 1] : null;
    setLastMove(
      lastApplied ? { from: lastApplied.uci.slice(0, 2), to: lastApplied.uci.slice(2, 4) } : null,
    );
    setRatingBadge(lastApplied ? { square: lastApplied.uci.slice(2, 4), rating: 'book' } : null);
    setCardHadError(false);

    void ensureSrsCardsForVariation(family, activeVariation, playSide).then((cards) => {
      if (!alive) return;
      setSrsCards(cards);
      setCardIdx(0);
      // Mark lines whose post-fork player positions already have reps >= 1 as completed!
      const learnedFenSet = new Set(cards.filter((c) => c.reps >= 1).map((c) => normalizeFenKey(c.fen)));
      const doneIds = new Set<string>();
      for (const ln of extracted) {
        let prevFen = INITIAL_FEN;
        let playerMovesAfterFork = 0;
        let learnedAfterFork = 0;
        for (let i = 0; i < ln.steps.length; i++) {
          const st = ln.steps[i];
          const turnSide: Side = st.ply % 2 === 1 ? 'white' : 'black';
          if (i >= ln.forkPly && turnSide === playSide) {
            playerMovesAfterFork += 1;
            if (learnedFenSet.has(normalizeFenKey(prevFen))) {
              learnedAfterFork += 1;
            }
          }
          prevFen = st.fen;
        }
        if (playerMovesAfterFork > 0 && learnedAfterFork >= playerMovesAfterFork) {
          doneIds.add(ln.id);
        }
      }
      setCompletedLineIds(doneIds);
    });

    return () => {
      alive = false;
    };
  }, [activeVariation, clearFeedbackOverlays, family, isDeviationsStage, playSide, trainerResumeKey]);

  // Initialize a fresh Sparring session (starts directly in the selected variation when chosen!)
  const startSparringGame = useCallback(
    (fam: OpeningFamilyTree | null = family, side: Side = playSide) => {
      if (!fam) return;
      actionEpochRef.current += 1;
      clearFeedbackOverlays();
      stockfish.stop();

      const startSteps =
        activeVariation && activeVariation.baseMoves.length > 0
          ? activeVariation.baseMoves
          : fam.rootMoves;
      const startFen =
        activeVariation && activeVariation.baseMoves.length > 0
          ? activeVariation.fen
          : fam.rootFen;

      const rootMoves: SparringMoveRecord[] = startSteps.map((m) => ({
        ply: m.ply,
        san: m.san,
        uci: m.uci,
        fen: m.fen,
        mover: m.ply % 2 === 1 ? 'white' : 'black',
        rating: 'book',
      }));
      const lastRoot = startSteps[startSteps.length - 1];

      setSparringFen(startFen);
      setSparringHistory(rootMoves);
      setSparringOpponentThinking(false);
      setSparringOpponentSlipped(false);
      setSparringAlreadyBlundered(false);
      setSparringEvalText('0.0');
      setSparringScores([]);
      setSparringPunishedCount(0);
      sparringSavedRef.current = false;
      setSparringBanner({
        tone: 'neutral',
        title: activeVariation
          ? `${localizeOpeningName(fam.id, fam.name, lang)} · ${localizeVariationName(activeVariation.name, lang)}`
          : localizeOpeningName(fam.id, fam.name, lang),
        detail: t.trainer.sparringIntro,
      });
      setStatus('turn');
      setLastMove(
        lastRoot?.uci && lastRoot.uci.length >= 4
          ? { from: lastRoot.uci.slice(0, 2), to: lastRoot.uci.slice(2, 4) }
          : null,
      );
      setRatingBadge(null);

      // Keep side cleanly referenced
      void side;
    },
    [activeVariation, clearFeedbackOverlays, family, lang, playSide, t.trainer.sparringIntro],
  );

  // Auto-init Sparring when entering sparring mode or changing opening/side/style
  useEffect(() => {
    if (mode !== 'sparring' || !family) return;
    startSparringGame(family, playSide);
  }, [family, mode, playSide, sparringStyle, startSparringGame]);

  // Sparring: trigger live opponent move whenever it's opponent's turn
  useEffect(() => {
    if (mode !== 'sparring' || !family || status !== 'turn' || sparringOpponentThinking) return;
    const chess = new Chess(sparringFen);
    if (chess.isGameOver()) {
      setStatus('complete');
      return;
    }

    const turnSide: Side = chess.turn() === 'w' ? 'white' : 'black';
    if (turnSide === playSide) return;

    const epoch = actionEpochRef.current;
    setSparringOpponentThinking(true);

    opponentTimerRef.current = window.setTimeout(() => {
      void (async () => {
        try {
          const choice = await pickSparringOpponentMove({
            family,
            fen: sparringFen,
            style: sparringStyle,
            plyCount: sparringHistory.length,
            alreadyBlundered: sparringAlreadyBlundered,
          });
          if (epoch !== actionEpochRef.current) return;
          if (!choice) {
            setSparringOpponentThinking(false);
            setStatus('complete');
            return;
          }

          playMoveSound(choice.san.includes('x'));
          setSparringFen(choice.fenAfter);
          setLastMove({ from: choice.uci.slice(0, 2), to: choice.uci.slice(2, 4) });
          setRatingBadge(
            choice.isMistake
              ? { square: choice.uci.slice(2, 4), rating: 'mistake' }
              : choice.isBook
                ? { square: choice.uci.slice(2, 4), rating: 'book' }
                : null,
          );

          const oppSide: Side = playSide === 'white' ? 'black' : 'white';
          setSparringHistory((prev) => [
            ...prev,
            {
              ply: prev.length + 1,
              san: choice.san,
              uci: choice.uci,
              fen: choice.fenAfter,
              mover: oppSide,
              rating: choice.isMistake ? 'mistake' : choice.isBook ? 'book' : undefined,
              isOpponentMistake: choice.isMistake,
            },
          ]);

          if (choice.isMistake) {
            setSparringOpponentSlipped(true);
            setSparringAlreadyBlundered(true);
            setSparringBanner({
              tone: 'alert',
              title: t.trainer.sparringBlunderAlert,
              detail: `${choice.san}?`,
            });
          } else {
            setSparringOpponentSlipped(false);
            const branchTxt = choice.branchLabel ? localizeVariationName(choice.branchLabel, lang) : '';
            setSparringBanner({
              tone: 'neutral',
              title: `${t.trainer.opponentReplies}: ${choice.san}`,
              detail: branchTxt || undefined,
            });
          }
        } catch {
          /* cancelled */
        } finally {
          if (epoch === actionEpochRef.current) {
            setSparringOpponentThinking(false);
          }
        }
      })();
    }, 420);

    return () => {
      if (opponentTimerRef.current !== null) {
        window.clearTimeout(opponentTimerRef.current);
        opponentTimerRef.current = null;
      }
    };
  }, [
    family,
    lang,
    mode,
    playSide,
    sparringAlreadyBlundered,
    sparringFen,
    sparringHistory.length,
    sparringOpponentThinking,
    sparringStyle,
    status,
    t.trainer.opponentReplies,
    t.trainer.sparringBlunderAlert,
  ]);

  // Derived active state for Learn & Practice
  const activeTrainingLine = trainingLines[lineIdx] ?? null;
  const currentLine = activeTrainingLine?.steps ?? [];
  const currentStep = currentLine[stepIdx] ?? null;
  const currentCard = srsCards[cardIdx] ?? null;
  const activeMoveNote =
    mode === 'learn' && activeTrainingLine ? (activeTrainingLine.moveNotes[stepIdx] ?? null) : null;
  const nextTrainingLine =
    trainingLines.length > 1 ? trainingLines[(lineIdx + 1) % trainingLines.length] : null;

  const baseFen = useMemo(() => {
    if (mode === 'sparring') return sparringFen;
    if (mode === 'practice') return currentCard?.fen ?? family?.rootFen ?? INITIAL_FEN;
    if (stepIdx === 0) return INITIAL_FEN;
    return currentLine[stepIdx - 1]?.fen ?? INITIAL_FEN;
  }, [currentCard?.fen, currentLine, family?.rootFen, mode, sparringFen, stepIdx]);

  const reviewHistory = useMemo(() => {
    if (mode === 'learn') {
      return currentLine.slice(0, stepIdx).map((s) => ({
        ply: s.ply,
        san: s.san,
        uci: s.uci,
        fen: s.fen,
        side: (s.ply % 2 === 1 ? 'white' : 'black') as Side,
        tone: 'normal' as const,
      }));
    }
    if (mode === 'sparring') {
      return sparringHistory.map((m) => ({
        ply: m.ply,
        san: m.isOpponentMistake ? `${m.san}?` : m.san,
        uci: m.uci,
        fen: m.fen,
        side: m.mover,
        tone: (m.isOpponentMistake ? 'danger' : 'normal') as 'danger' | 'normal',
      }));
    }
    if (mode === 'practice' && currentCard) {
      const moves = status === 'complete' ? currentCard.lineMoves : currentCard.lineMoves.slice(0, -1);
      return moves.map((m) => ({
        ply: m.ply,
        san: m.san,
        uci: m.uci,
        fen: m.fen,
        side: (m.ply % 2 === 1 ? 'white' : 'black') as Side,
        tone: 'normal' as const,
      }));
    }
    return [];
  }, [currentCard, currentLine, mode, sparringHistory, status, stepIdx]);

  // Snap back to live position whenever active move/branch/mode changes
  useEffect(() => {
    setReviewIdx(null);
  }, [activeVariation?.id, cardIdx, demoPlaying, lineIdx, mode, sparringHistory.length, status, stepIdx]);

  const activeHistoryIdx =
    reviewIdx === null ? reviewHistory.length : Math.max(0, Math.min(reviewIdx, reviewHistory.length));
  const isReviewingHistory = reviewIdx !== null && activeHistoryIdx < reviewHistory.length;
  const canStepHistoryBack = activeHistoryIdx > 0 && !demoPlaying;
  const canStepHistoryForward = isReviewingHistory && !demoPlaying;

  const handleHistoryStepBack = useCallback(() => {
    if (!canStepHistoryBack) return;
    setHoverMoveRef(null);
    setReviewIdx(activeHistoryIdx - 1);
    playMoveSound(false);
  }, [activeHistoryIdx, canStepHistoryBack]);

  const handleHistoryStepForward = useCallback(() => {
    if (!canStepHistoryForward) return;
    const next = activeHistoryIdx + 1;
    setHoverMoveRef(null);
    if (next >= reviewHistory.length) {
      setReviewIdx(null);
    } else {
      setReviewIdx(next);
    }
    const mv = reviewHistory[next - 1];
    playMoveSound(Boolean(mv?.san.includes('x')));
  }, [activeHistoryIdx, canStepHistoryForward, reviewHistory]);

  const handleHistoryJumpTo = useCallback(
    (targetIdx: number) => {
      if (demoPlaying) return;
      setHoverMoveRef(null);
      if (targetIdx >= reviewHistory.length) {
        setReviewIdx(null);
      } else {
        setReviewIdx(Math.max(0, targetIdx));
      }
      playMoveSound(false);
    },
    [demoPlaying, reviewHistory.length],
  );

  // Keyboard ArrowLeft / ArrowRight / Escape scrubbing through played moves
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.altKey || e.metaKey) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.key === 'ArrowLeft' && canStepHistoryBack) {
        e.preventDefault();
        handleHistoryStepBack();
      } else if (e.key === 'ArrowRight' && canStepHistoryForward) {
        e.preventDefault();
        handleHistoryStepForward();
      } else if (e.key === 'Escape' && isReviewingHistory) {
        e.preventDefault();
        setReviewIdx(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [canStepHistoryBack, canStepHistoryForward, handleHistoryStepBack, handleHistoryStepForward, isReviewingHistory]);

  // Keep active move chip scrolled into view inside the move tape
  useEffect(() => {
    const container = moveTapeRef.current;
    if (!container) return;
    const activeEl = container.querySelector<HTMLElement>('[data-active-history="true"]');
    if (activeEl) {
      activeEl.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    }
  }, [activeHistoryIdx, reviewHistory.length]);

  const reviewedFen = useMemo(() => {
    if (!isReviewingHistory) return null;
    if (activeHistoryIdx === 0) return INITIAL_FEN;
    return reviewHistory[activeHistoryIdx - 1]?.fen ?? null;
  }, [activeHistoryIdx, isReviewingHistory, reviewHistory]);

  const reviewedLastMove = useMemo(() => {
    if (!isReviewingHistory || activeHistoryIdx === 0) return null;
    const mv = reviewHistory[activeHistoryIdx - 1];
    if (!mv?.uci || mv.uci.length < 4) return null;
    return { from: mv.uci.slice(0, 2), to: mv.uci.slice(2, 4) };
  }, [activeHistoryIdx, isReviewingHistory, reviewHistory]);

  const stableBoardFen = overrideFen ?? baseFen;
  const displayedFen = previewBaseBoard
    ? baseFen
    : (hoverMoveRef?.fen ?? reviewedFen ?? stableBoardFen);
  const displayedLastMove = hoverMoveRef
    ? { from: hoverMoveRef.from, to: hoverMoveRef.to }
    : isReviewingHistory
      ? reviewedLastMove
      : lastMove;

  // Interactive move catalog so EVERY move chip in TrainerPage previews live on the board on hover!
  const trainerInteractiveMoves = useMemo<InteractiveMoveRef[]>(() => {
    const list: InteractiveMoveRef[] = [];
    if (mode === 'sparring') {
      for (const m of sparringHistory) {
        if (m.uci.length >= 4) {
          list.push({
            san: m.san,
            from: m.uci.slice(0, 2),
            to: m.uci.slice(2, 4),
            fen: m.fen,
            ply: m.ply,
            side: m.mover,
            tone: m.isOpponentMistake ? 'danger' : 'normal',
          });
        }
      }
    } else if (mode === 'practice' && currentCard) {
      for (const m of currentCard.lineMoves) {
        if (m.uci.length >= 4) {
          list.push({
            san: m.san,
            from: m.uci.slice(0, 2),
            to: m.uci.slice(2, 4),
            fen: m.fen,
            ply: m.ply,
            side: m.ply % 2 === 1 ? 'white' : 'black',
          });
        }
      }
    } else {
      for (const s of currentLine) {
        if (s.uci.length >= 4) {
          list.push({
            san: s.san,
            from: s.uci.slice(0, 2),
            to: s.uci.slice(2, 4),
            fen: s.fen,
            ply: s.ply,
            side: s.ply % 2 === 1 ? 'white' : 'black',
          });
        }
      }
      // Include sibling line's replaced fork move (e.g. "вместо 9. O-O-O")
      if (activeTrainingLine && activeTrainingLine.forkPly > 0) {
        for (const sibling of trainingLines) {
          const rep = sibling.steps[activeTrainingLine.forkPly];
          if (rep && rep.san === activeTrainingLine.forkReplacedSan && rep.uci.length >= 4) {
            list.push({
              san: rep.san,
              from: rep.uci.slice(0, 2),
              to: rep.uci.slice(2, 4),
              fen: rep.fen,
              ply: rep.ply,
              side: rep.ply % 2 === 1 ? 'white' : 'black',
            });
            break;
          }
        }
      }
    }

    if (verdict) {
      if (verdict.playedUci && verdict.playedUci.length >= 4) {
        list.push({
          san: verdict.playedSan,
          from: verdict.playedUci.slice(0, 2),
          to: verdict.playedUci.slice(2, 4),
          fen: verdict.fenAfter,
          side: playSide,
          tone: verdict.kind === 'mistake_refuted' ? 'danger' : 'normal',
        });
      }
      if (
        verdict.kind === 'mistake_refuted' &&
        verdict.refutationUci &&
        verdict.refutationUci.length >= 4 &&
        verdict.refutationSan
      ) {
        list.push({
          san: verdict.refutationSan,
          from: verdict.refutationUci.slice(0, 2),
          to: verdict.refutationUci.slice(2, 4),
          fen: verdict.fenAfterRefutation ?? undefined,
          side: playSide === 'white' ? 'black' : 'white',
          tone: 'danger',
        });
      }
    }
    return list;
  }, [activeTrainingLine, currentCard, currentLine, mode, playSide, sparringHistory, trainingLines, verdict]);

  const richMoveProps = useMemo(
    () => ({
      boardFen: stableBoardFen,
      interactiveMoves: trainerInteractiveMoves,
      onHoverMove: setHoverMoveRef,
    }),
    [stableBoardFen, trainerInteractiveMoves],
  );

  const expectedUci = useMemo(() => {
    if (mode === 'sparring') return '';
    if (mode === 'practice') return currentCard?.expectedUci ?? '';
    return currentStep?.uci ?? '';
  }, [currentCard?.expectedUci, currentStep?.uci, mode]);

  const expectedSan = useMemo(() => {
    if (mode === 'sparring') return '';
    if (mode === 'practice') return currentCard?.expectedSan ?? '';
    return currentStep?.san ?? '';
  }, [currentCard?.expectedSan, currentStep?.san, mode]);

  const entryPlyCount = useMemo(() => {
    if (!family || !activeVariation) return 0;
    // baseMoves already includes family.rootMoves from ply 1 through the variation's defining move
    return activeVariation.baseMoves.length > 0
      ? activeVariation.baseMoves.length
      : family.rootMoves.length;
  }, [activeVariation, family]);

  const prevOpponentSan = useMemo(() => {
    if (mode === 'learn' && stepIdx > 0) return currentLine[stepIdx - 1]?.san;
    if (mode === 'practice' && currentCard && currentCard.lineMoves.length >= 2) {
      return currentCard.lineMoves[currentCard.lineMoves.length - 2]?.san;
    }
    return undefined;
  }, [currentCard, currentLine, mode, stepIdx]);

  const isOpponentLearnTurn =
    mode === 'learn' &&
    currentStep !== null &&
    (currentStep.ply % 2 === 1 ? 'white' : 'black') !== playSide;

  // Position-aware strategic idea hint for Learn mode (teaches entry setup & defends concrete threats!)
  const ideaHint = useMemo(() => {
    if (mode !== 'learn' || !expectedUci || status === 'complete' || isOpponentLearnTurn) return null;
    const isEntryStep = !recallPass && stepIdx < entryPlyCount;
    const variationLabel = activeVariation ? localizeVariationName(activeVariation.name, lang) : undefined;
    return buildMoveIdeaHint(baseFen, expectedUci, lang, {
      isEntryStep,
      variationLabel,
      prevOpponentSan,
    });
  }, [
    activeVariation,
    baseFen,
    entryPlyCount,
    expectedUci,
    isOpponentLearnTurn,
    lang,
    mode,
    prevOpponentSan,
    recallPass,
    status,
    stepIdx,
  ]);

  // Learn mode: smoothly animate opponent's reply on opponent's turn
  useEffect(() => {
    if (
      mode !== 'learn' ||
      demoPlaying ||
      status === 'complete' ||
      status === 'reviewing_mistake' ||
      status === 'checking'
    ) {
      return;
    }
    if (!currentStep) return;

    const turnSide: Side = currentStep.ply % 2 === 1 ? 'white' : 'black';
    if (turnSide !== playSide) {
      opponentTimerRef.current = window.setTimeout(() => {
        playMoveSound(currentStep.san.includes('x'));
        setLastMove({ from: currentStep.uci.slice(0, 2), to: currentStep.uci.slice(2, 4) });
        setRatingBadge({ square: currentStep.uci.slice(2, 4), rating: 'book' });
        setHintLevel(0);
        setHoverArrow(null);
        setHoverMoveRef(null);
        setPinnedArrow(null);
        setPreviewBaseBoard(false);
        if (stepIdx + 1 >= currentLine.length) {
          setStepIdx(currentLine.length);
          setStatus('complete');
          if (activeTrainingLine) {
            setCompletedLineIds((prev) => new Set(prev).add(activeTrainingLine.id));
          }
          void recordActivity('drill').then((st) => setStreakDays(st.streakDays));
        } else {
          setStepIdx((s) => s + 1);
          setStatus('turn');
        }
      }, 390);
      return () => {
        if (opponentTimerRef.current !== null) {
          window.clearTimeout(opponentTimerRef.current);
          opponentTimerRef.current = null;
        }
      };
    }
  }, [activeTrainingLine, currentLine.length, currentStep, demoPlaying, mode, playSide, status, stepIdx]);

  // Progress bar across all 3 modes
  const progressPct = useMemo(() => {
    if (mode === 'sparring') {
      const played = sparringScores.length;
      return Math.min(100, Math.round((played / SPARRING_PLAYER_MOVES_TARGET) * 100));
    }
    if (mode === 'practice') {
      if (!srsCards.length) return 0;
      const done = status === 'complete' ? srsCards.length : cardIdx;
      return Math.round((done / srsCards.length) * 100);
    }
    if (!currentLine.length) return 0;
    const forkBase =
      !isDeviationsStage &&
      activeTrainingLine &&
      activeTrainingLine.forkPly > 0 &&
      stepIdx >= activeTrainingLine.forkPly
        ? activeTrainingLine.forkPly
        : 0;
    const span = Math.max(1, currentLine.length - forkBase);
    return Math.min(100, Math.max(0, Math.round(((stepIdx - forkBase) / span) * 100)));
  }, [activeTrainingLine, cardIdx, currentLine.length, isDeviationsStage, mode, sparringScores.length, srsCards.length, status, stepIdx]);

  // Board arrows: hovered move chip > hover pill arrow > click-pinned arrow > refutation arrow > Level 2 hint arrow
  const arrows: BoardArrow[] = useMemo(() => {
    if (hoverMoveRef) {
      return [
        {
          from: hoverMoveRef.from,
          to: hoverMoveRef.to,
          color: getMovePreviewArrowColor(hoverMoveRef),
        },
      ];
    }
    if (hoverArrow) return [hoverArrow];
    if (pinnedArrow) return [pinnedArrow];
    if (refutationArrow) return [refutationArrow];
    if (mode === 'sparring') return [];
    if (status === 'turn' && hintLevel === 2 && expectedUci.length >= 4) {
      return [
        {
          from: expectedUci.slice(0, 2),
          to: expectedUci.slice(2, 4),
          color: 'rgba(129, 182, 76, 0.92)',
        },
      ];
    }
    return [];
  }, [expectedUci, hintLevel, hoverArrow, hoverMoveRef, mode, pinnedArrow, refutationArrow, status]);

  const handlePillHover = useCallback(
    (
      move: { from: string; to: string } | null,
      color = 'rgba(129, 182, 76, 0.92)',
      useBaseBoard = false,
    ) => {
      if (!move) {
        suppressHoverRef.current = false;
        setHoverArrow(null);
        if (useBaseBoard && !pinnedArrow) {
          setPreviewBaseBoard(false);
        }
        return;
      }
      if (suppressHoverRef.current) return;
      setHoverArrow({ from: move.from, to: move.to, color });
      if (useBaseBoard) {
        setPreviewBaseBoard(true);
      }
    },
    [pinnedArrow],
  );

  const handlePillTogglePin = useCallback(
    (from: string, to: string, color = 'rgba(129, 182, 76, 0.92)', useBaseBoard = false) => {
      setPinnedArrow((prev) => {
        const isSame = prev && prev.from === from && prev.to === to && prev.color === color;
        if (isSame) {
          // Immediately hide arrow on second click even while cursor is still hovering
          suppressHoverRef.current = true;
          setHoverArrow(null);
          if (useBaseBoard) setPreviewBaseBoard(false);
          return null;
        }
        suppressHoverRef.current = false;
        if (useBaseBoard) setPreviewBaseBoard(true);
        return { from, to, color };
      });
    },
    [],
  );

  // Level 1 piece highlight square (ChessReps Piece Nudge!)
  const hintSquare = useMemo(() => {
    if (mode === 'sparring' || status !== 'turn') return null;
    if (hintLevel === 1 && expectedUci.length >= 2) {
      return expectedUci.slice(0, 2);
    }
    return null;
  }, [expectedUci, hintLevel, mode, status]);

  const advanceNextCard = useCallback(() => {
    clearPendingTimers();
    setVerdict(null);
    setRefutationShown(false);
    setRefutationArrow(null);
    setPuzzleSaved(false);
    setHintLevel(0);
    setRatingBadge(null);
    setCardHadError(false);

    if (cardIdx + 1 < srsCards.length) {
      const nextCard = srsCards[cardIdx + 1];
      const prevOpp =
        nextCard && nextCard.lineMoves.length >= 2
          ? nextCard.lineMoves[nextCard.lineMoves.length - 2]
          : null;
      setOverrideFen(null);
      setCardIdx((c) => c + 1);
      setLastMove(prevOpp ? { from: prevOpp.uci.slice(0, 2), to: prevOpp.uci.slice(2, 4) } : null);
      if (prevOpp) {
        playMoveSound(prevOpp.san.includes('x'));
      }
      setStatus('turn');
    } else {
      // Keep overrideFen on the final card so the player's winning move stays on the board!
      setStatus('complete');
      playSuccessSound();
    }
  }, [cardIdx, clearPendingTimers, srsCards]);

  const handleRetryAfterMistake = useCallback(() => {
    actionEpochRef.current += 1;
    clearFeedbackOverlays();
    setRatingBadge(null);
    setStatus('turn');
    if (mode === 'learn' && stepIdx > 0) {
      const prev = currentLine[stepIdx - 1];
      setLastMove(prev ? { from: prev.uci.slice(0, 2), to: prev.uci.slice(2, 4) } : null);
    } else if (mode === 'sparring') {
      const prev = sparringHistory[sparringHistory.length - 1];
      setLastMove(prev ? { from: prev.uci.slice(0, 2), to: prev.uci.slice(2, 4) } : null);
    } else {
      setLastMove(null);
    }
  }, [clearFeedbackOverlays, currentLine, mode, sparringHistory, stepIdx]);

  const handleShowAnswerAfterMistake = useCallback(() => {
    handleRetryAfterMistake();
    setHintLevel(2);
    setLineUsedFullHintOrError(true);
  }, [handleRetryAfterMistake]);

  const handleContinueSparringAfterMistake = useCallback(() => {
    if (!verdict || mode !== 'sparring') return;
    const fenAfterPlayer = verdict.fenAfter;
    const playedUci = verdict.playedUci;
    const playedSan = verdict.playedSan;
    const rating = verdict.rating;

    actionEpochRef.current += 1;
    clearFeedbackOverlays();
    setSparringFen(fenAfterPlayer);
    setLastMove({ from: playedUci.slice(0, 2), to: playedUci.slice(2, 4) });
    setRatingBadge({ square: playedUci.slice(2, 4), rating });
    setSparringHistory((prev) => [
      ...prev,
      {
        ply: prev.length + 1,
        san: playedSan,
        uci: playedUci,
        fen: fenAfterPlayer,
        mover: playSide,
        rating,
      },
    ]);
    const score = rating === 'inaccuracy' ? 65 : rating === 'mistake' ? 35 : 10;
    const nextCount = sparringScores.length + 1;
    setSparringScores((prev) => [...prev, score]);
    setSparringOpponentSlipped(false);
    setStatus(nextCount >= SPARRING_PLAYER_MOVES_TARGET ? 'complete' : 'turn');
  }, [clearFeedbackOverlays, mode, playSide, sparringScores.length, verdict]);

  const handleSaveMistakeToPuzzles = useCallback(async () => {
    if (!family) return;
    const puzzleFen = baseFen;
    let solutionUci = expectedUci;
    if (!solutionUci) {
      const ev = await stockfish.evaluate(puzzleFen, { depth: 10 });
      solutionUci = ev.bestMoveUci;
    }
    const solutionSan = solutionUci ? uciToSan(puzzleFen, solutionUci) ?? solutionUci : '';
    if (!solutionUci || !solutionSan) return;

    const famDisplay = localizeOpeningName(family.id, family.name, lang);
    const varDisplay = activeVariation ? localizeVariationName(activeVariation.name, lang) : '';
    await db.puzzles.put({
      id: `trainer-${Date.now()}`,
      title: varDisplay ? `${famDisplay}: ${varDisplay}` : famDisplay,
      familyId: family.id,
      familyName: family.name,
      side: playSide,
      fen: puzzleFen,
      solutionUci,
      solutionSan,
      source: 'explorer',
      solvedCount: 0,
      attempts: 0,
      createdAt: Date.now(),
    });
    setPuzzleSaved(true);
  }, [activeVariation, baseFen, expectedUci, family, lang, playSide]);

  // Handle user moves across all 3 modes!
  const handleBoardMove = useCallback(
    (from: string, to: string, promotion?: string) => {
      if (status !== 'turn' || sparringOpponentThinking || demoPlaying) return false;
      const chess = new Chess(baseFen);
      const turnSide: Side = chess.turn() === 'w' ? 'white' : 'black';
      if (turnSide !== playSide) return false;

      const move = chess.move({ from, to, promotion: promotion || 'q' });
      if (!move) return false;

      const playedUci = `${move.from}${move.to}${move.promotion ?? ''}`;
      const fenAfter = chess.fen();

      // === MODE 3: SPARRING (Any strong move counts; punish opponent mistakes!) ===
      if (mode === 'sparring') {
        playMoveSound(Boolean(move.captured));
        const epoch = ++actionEpochRef.current;

        // Instant book check first (if opponent didn't just blunder)
        const bookMatch = !sparringOpponentSlipped
          ? findBookAlternativeInFamily(family, baseFen, playedUci)
          : null;

        if (bookMatch) {
          setSparringFen(fenAfter);
          setLastMove({ from, to });
          setRatingBadge({ square: to, rating: 'book' });
          setSparringHistory((prev) => [
            ...prev,
            { ply: prev.length + 1, san: move.san, uci: playedUci, fen: fenAfter, mover: playSide, rating: 'book' },
          ]);
          const nextCount = sparringScores.length + 1;
          setSparringScores((prev) => [...prev, 100]);
          setSparringBanner({
            tone: 'good',
            title: `${move.san} — ${t.ratings.book}`,
            detail: localizeVariationName(bookMatch.variationName, lang),
          });
          if (nextCount >= SPARRING_PLAYER_MOVES_TARGET || chess.isGameOver()) {
            setStatus('complete');
            playSuccessSound();
            void recordActivity('drill').then((st) => setStreakDays(st.streakDays));
          }
          return true;
        }

        // Live Stockfish 19 check for Sparring move
        setOverrideFen(fenAfter);
        setLastMove({ from, to });
        setStatus('checking');

        void (async () => {
          try {
            const beforeEv = await stockfish.evaluate(baseFen, { depth: 10 });
            if (epoch !== actionEpochRef.current) return;
            const afterEv = await stockfish.evaluate(fenAfter, { depth: 11 });
            if (epoch !== actionEpochRef.current) return;

            const rating = classifyMove({
              mover: playSide,
              playedUci,
              beforeEval: beforeEv,
              afterEval: afterEv,
              fenBefore: baseFen,
              isBookMove: false,
            });
            const evalTxt = formatEvalLabel(afterEv.cp, afterEv.mate);
            setSparringEvalText(evalTxt);

            if (rating === 'brilliant' || rating === 'great' || rating === 'best' || rating === 'good') {
              playSuccessSound();
              setOverrideFen(null);
              setSparringFen(fenAfter);
              setRatingBadge({ square: to, rating });
              setSparringHistory((prev) => [
                ...prev,
                { ply: prev.length + 1, san: move.san, uci: playedUci, fen: fenAfter, mover: playSide, rating },
              ]);
              const score = rating === 'good' ? 88 : 100;
              const nextCount = sparringScores.length + 1;
              setSparringScores((prev) => [...prev, score]);

              const punished = sparringOpponentSlipped;
              if (punished) {
                setSparringPunishedCount((c) => c + 1);
              }
              setSparringOpponentSlipped(false);
              setSparringBanner({
                tone: 'good',
                title: punished ? t.trainer.sparringPunished : `${move.san} — ${t.ratings[rating]}`,
                detail: `${evalTxt}`,
              });

              if (nextCount >= SPARRING_PLAYER_MOVES_TARGET || chess.isGameOver()) {
                setStatus('complete');
                void recordActivity('drill').then((st) => setStreakDays(st.streakDays));
              } else {
                setStatus('turn');
              }
              return;
            }

            // Real inaccuracy / mistake / blunder in Sparring -> Chess.com refutation flow!
            playErrorSound();
            const refUci = afterEv.bestMoveUci || null;
            let refSan: string | null = null;
            let fenAfterRef: string | null = null;
            if (refUci && refUci.length >= 4) {
              const rc = new Chess(fenAfter);
              const rm = rc.move({
                from: refUci.slice(0, 2),
                to: refUci.slice(2, 4),
                promotion: refUci.length >= 5 ? refUci[4] : undefined,
              });
              if (rm) {
                refSan = rm.san;
                fenAfterRef = rc.fen();
              }
            }
            const fb = buildRuleCoachFeedback({
              lang,
              rating,
              fenBefore: baseFen,
              fenAfter,
              playedSan: move.san,
              playedUci,
              beforeEval: beforeEv,
              afterEval: afterEv,
            });
            setRatingBadge({ square: to, rating });
            setVerdict({
              kind: 'mistake_refuted',
              rating,
              playedSan: move.san,
              playedUci,
              fenAfter,
              evalText: evalTxt,
              headline: fb.headline,
              message: fb.message,
              refutationUci: refUci,
              refutationSan: refSan,
              fenAfterRefutation: fenAfterRef,
            });
            setStatus('reviewing_mistake');

            if (refUci && fenAfterRef) {
              setRefutationArrow({
                from: refUci.slice(0, 2),
                to: refUci.slice(2, 4),
                color: 'rgba(250, 65, 45, 0.92)',
              });
              refutationTimerRef.current = window.setTimeout(() => {
                if (epoch !== actionEpochRef.current) return;
                playMoveSound(Boolean(refSan?.includes('x')));
                setOverrideFen(fenAfterRef);
                setLastMove({ from: refUci.slice(0, 2), to: refUci.slice(2, 4) });
                setRatingBadge({ square: refUci.slice(2, 4), rating: 'best' });
                setRefutationShown(true);
              }, 700);
            }
          } catch {
            if (epoch === actionEpochRef.current) {
              setOverrideFen(null);
              setStatus('turn');
            }
          }
        })();

        return true;
      }

      // === MODES 1 & 2: LEARN & PRACTICE (SRS) ===
      if (playedUci === expectedUci) {
        playSuccessSound();
        clearFeedbackOverlays();
        setLastMove({ from, to });
        setRatingBadge({ square: to, rating: hintLevel === 2 ? 'good' : 'best' });
        if (hintLevel === 2) {
          setLineUsedFullHintOrError(true);
        }
        setHintLevel(0);

        if (mode === 'practice' && currentCard) {
          // Immediately place/animate the player's piece onto the target square BEFORE advancing to opponent's reply!
          setOverrideFen(fenAfter);
          setStatus('correct');
          void gradeSrsCard(currentCard, !cardHadError).then((updated) => {
            setSrsCards((prev) => prev.map((c) => (c.id === updated.id ? updated : c)));
          });
          void recordActivity('drill').then((st) => setStreakDays(st.streakDays));
          opponentTimerRef.current = window.setTimeout(advanceNextCard, 520);
        } else {
          // Learn mode step advance + live SRS credit when played cleanly without full reveal!
          if (hintLevel < 2 && srsCards.length > 0) {
            const fenKey = normalizeFenKey(baseFen);
            const matchingCard = srsCards.find((c) => normalizeFenKey(c.fen) === fenKey);
            if (matchingCard) {
              void creditLearnedSrsCard(matchingCard, recallPass).then((updated) => {
                if (updated !== matchingCard) {
                  setSrsCards((prev) => prev.map((c) => (c.id === updated.id ? updated : c)));
                }
              });
            }
          }
          if (stepIdx + 1 >= currentLine.length) {
            setStepIdx(currentLine.length);
            setStatus('complete');
            if (activeTrainingLine) {
              setCompletedLineIds((prev) => new Set(prev).add(activeTrainingLine.id));
            }
            void recordActivity('drill').then((st) => setStreakDays(st.streakDays));
          } else {
            setStatus('turn');
            setStepIdx((s) => s + 1);
          }
        }
        return true;
      }

      // Unexpected move in Learn or Practice -> Animate it & run 3-tier ChessReps × Chess.com judge!
      playMoveSound(Boolean(move.captured));
      const epoch = ++actionEpochRef.current;
      setOverrideFen(fenAfter);
      setLastMove({ from, to });
      setStatus('checking');
      setVerdict(null);
      setRefutationShown(false);
      setRefutationArrow(null);

      void (async () => {
        try {
          const result = await judgeUnexpectedMove({
            family,
            fenBefore: baseFen,
            playedUci,
            playedSan: move.san,
            fenAfter,
            mover: playSide,
            lang,
            expectedUci,
            expectedSan,
            prevOpponentSan,
            revealExpectedInAlternative: mode === 'learn' && !recallPass,
          });
          if (epoch !== actionEpochRef.current) return;

          setVerdict(result);
          setRatingBadge({ square: to, rating: result.rating });
          setStatus('reviewing_mistake');

          if (result.kind === 'mistake_refuted') {
            playErrorSound();
            setCardHadError(true);
            setLineUsedFullHintOrError(true);

            // Auto-animate the opponent's refutation move so user SEES why the move fails!
            if (result.refutationUci && result.fenAfterRefutation) {
              const refUci = result.refutationUci;
              const refFen = result.fenAfterRefutation;
              const refSan = result.refutationSan;
              setRefutationArrow({
                from: refUci.slice(0, 2),
                to: refUci.slice(2, 4),
                color: 'rgba(250, 65, 45, 0.92)',
              });
              refutationTimerRef.current = window.setTimeout(() => {
                if (epoch !== actionEpochRef.current) return;
                playMoveSound(Boolean(refSan?.includes('x')));
                setOverrideFen(refFen);
                setLastMove({ from: refUci.slice(0, 2), to: refUci.slice(2, 4) });
                setRatingBadge({ square: refUci.slice(2, 4), rating: 'best' });
                setRefutationShown(true);
              }, 720);
            }
          }
          // Note: alternative_book & alternative_playable do NOT penalize SRS or set cardHadError!
        } catch {
          if (epoch === actionEpochRef.current) {
            setOverrideFen(null);
            setStatus('turn');
          }
        }
      })();

      return true;
    },
    [
      activeTrainingLine,
      advanceNextCard,
      baseFen,
      cardHadError,
      clearFeedbackOverlays,
      currentCard,
      currentLine.length,
      demoPlaying,
      expectedSan,
      expectedUci,
      family,
      hintLevel,
      lang,
      mode,
      playSide,
      prevOpponentSan,
      recallPass,
      sparringOpponentSlipped,
      sparringOpponentThinking,
      sparringScores.length,
      srsCards,
      status,
      stepIdx,
      t.ratings,
      t.trainer.sparringPunished,
    ],
  );

  const dueCount = useMemo(() => srsCards.filter((c) => c.dueAt <= Date.now()).length, [srsCards]);
  const masteredCount = useMemo(() => srsCards.filter((c) => c.reps >= 2).length, [srsCards]);
  const learnedCount = useMemo(() => srsCards.filter((c) => c.reps >= 1).length, [srsCards]);

  const selectLearnLine = useCallback(
    (targetIdx: number, startAtFork = !isDeviationsStage) => {
      if (!trainingLines.length) return;
      const safeIdx = ((targetIdx % trainingLines.length) + trainingLines.length) % trainingLines.length;
      const target = trainingLines[safeIdx];
      actionEpochRef.current += 1;
      clearFeedbackOverlays();
      setBranchMenuOpen(false);
      setLineIdx(safeIdx);
      const allowForkJump = startAtFork && !isDeviationsStage;
      const startStep =
        allowForkJump && target && target.forkPly > 0 && target.forkPly < target.steps.length
          ? target.forkPly
          : 0;
      setStepIdx(startStep);
      setHintLevel(0);
      setRecallPass(false);
      setLineUsedFullHintOrError(false);
      setStatus('turn');
      const prev = startStep > 0 ? target.steps[startStep - 1] : null;
      setLastMove(prev ? { from: prev.uci.slice(0, 2), to: prev.uci.slice(2, 4) } : null);
      setRatingBadge(prev ? { square: prev.uci.slice(2, 4), rating: 'book' } : null);
    },
    [clearFeedbackOverlays, isDeviationsStage, trainingLines],
  );

  const restartSession = (asRecall = false, fromMoveOne = false) => {
    actionEpochRef.current += 1;
    clearFeedbackOverlays();
    setStatus('turn');
    setHintLevel(0);
    setCardHadError(false);

    if (mode === 'sparring') {
      setLastMove(null);
      setRatingBadge(null);
      startSparringGame(family, playSide);
    } else if (mode === 'practice') {
      setLastMove(null);
      setRatingBadge(null);
      setCardIdx(0);
    } else {
      const startStep =
        !fromMoveOne &&
        !isDeviationsStage &&
        activeTrainingLine &&
        activeTrainingLine.forkPly > 0 &&
        activeTrainingLine.forkPly < activeTrainingLine.steps.length
          ? activeTrainingLine.forkPly
          : 0;
      setStepIdx(startStep);
      setRecallPass(asRecall);
      setLineUsedFullHintOrError(false);
      const prev = startStep > 0 ? currentLine[startStep - 1] : null;
      setLastMove(prev ? { from: prev.uci.slice(0, 2), to: prev.uci.slice(2, 4) } : null);
      setRatingBadge(prev ? { square: prev.uci.slice(2, 4), rating: 'book' } : null);
    }
  };

  const switchLearnLine = (delta: number) => {
    if (!trainingLines.length) return;
    selectLearnLine(lineIdx + delta, !isDeviationsStage);
  };

  const handleProgressiveHint = () => {
    setReviewIdx(null);
    setHintLevel((prev) => {
      if (prev === 0) return 1;
      setLineUsedFullHintOrError(true);
      return 2;
    });
  };

  const handleSwitchToAlternativeBranch = (varId: string, playedUci: string) => {
    actionEpochRef.current += 1;
    clearFeedbackOverlays();

    const activePrefix =
      mode === 'learn'
        ? currentLine.slice(0, stepIdx).map((s) => s.uci)
        : (currentCard?.lineMoves.slice(0, -1).map((s) => s.uci) ?? []);
    const atStep = activePrefix.length;

    // Case 1: Alternative branch is inside the SAME variation (e.g., 4. Nf3 vs 4. c3 inside French Advance!)
    if (family && activeVariation && varId === activeVariation.id) {
      if (mode !== 'learn') setMode('learn');
      let targetIdx = trainingLines.findIndex(
        (ln) =>
          ln.steps.length > atStep &&
          ln.steps[atStep].uci === playedUci &&
          activePrefix.every((u, i) => ln.steps[i]?.uci === u),
      );
      let targetSteps = targetIdx >= 0 ? trainingLines[targetIdx].steps : null;

      if (!targetSteps) {
        const customBranch = extractLineMatchingBranch(family, activeVariation, activePrefix, playedUci);
        if (customBranch) {
          targetSteps = customBranch;
          targetIdx = trainingLines.length;
          const totalMoves = Math.ceil(customBranch.length / 2);
          const customLine: TrainingLine = {
            id: `${activeVariation.id}::custom-${Date.now()}`,
            title: {
              ru: `${localizeVariationName(activeVariation.name, 'ru')} · альтернатива`,
              uk: `${localizeVariationName(activeVariation.name, 'uk')} · альтернатива`,
              en: `${activeVariation.name} · Alternative`,
            },
            summary: {
              ru: `Альтернативное книжное продолжение (${totalMoves} ходов).`,
              uk: `Альтернативне книжкове продовження (${totalMoves} ходів).`,
              en: `Alternative book continuation (${totalMoves} moves).`,
            },
            forkPly: atStep,
            forkMoveSan: customBranch[atStep]?.san,
            forkMoveSide: customBranch[atStep] && customBranch[atStep].ply % 2 === 1 ? 'white' : 'black',
            completionSummary: {
              ru: 'Альтернативная ветка пройдена до конца.',
              uk: 'Альтернативну гілку пройдено до кінця.',
              en: 'Alternative branch completed.',
            },
            steps: customBranch,
            moveNotes: {},
            isCurated: false,
          };
          setTrainingLines((prev) => [...prev, customLine]);
        }
      }

      if (targetSteps && targetIdx >= 0) {
        const nextStep = atStep + 1;
        setLineIdx(targetIdx);
        setStepIdx(nextStep);
        setHintLevel(0);
        setLastMove({ from: playedUci.slice(0, 2), to: playedUci.slice(2, 4) });
        setRatingBadge({ square: playedUci.slice(2, 4), rating: 'book' });
        setStatus(nextStep >= targetSteps.length ? 'complete' : 'turn');
        return;
      }
    }

    // Case 2: Alternative belongs to a sibling variation -> switch variation and land right on that branch!
    if (mode !== 'learn') setMode('learn');
    pendingBranchRef.current = { uci: playedUci, atStep, prefixUcis: activePrefix };
    setSelectedVarId(varId);
    setSearchParams({ opening: selectedFamilyId, variation: varId });
  };

  // Watch animated step-by-step Demo of the active branch (starting right at the fork for secondary branches!)
  const handleToggleDemo = () => {
    if (demoPlaying) {
      actionEpochRef.current += 1;
      clearPendingTimers();
      setStatus('turn');
      return;
    }
    if (!currentLine.length) return;
    actionEpochRef.current += 1;
    const epoch = actionEpochRef.current;
    clearFeedbackOverlays();
    setDemoPlaying(true);

    const demoStartIdx =
      !isDeviationsStage &&
      activeTrainingLine &&
      activeTrainingLine.forkPly > 0 &&
      activeTrainingLine.forkPly < currentLine.length
        ? activeTrainingLine.forkPly
        : 0;

    setStepIdx(demoStartIdx);
    setStatus('turn');
    const prevDemo = demoStartIdx > 0 ? currentLine[demoStartIdx - 1] : null;
    setLastMove(prevDemo ? { from: prevDemo.uci.slice(0, 2), to: prevDemo.uci.slice(2, 4) } : null);
    setRatingBadge(null);

    const slice = currentLine.slice(demoStartIdx);
    slice.forEach((step, offset) => {
      const idx = demoStartIdx + offset;
      const id = window.setTimeout(() => {
        if (epoch !== actionEpochRef.current) return;
        const fenBeforeStep = idx === 0 ? INITIAL_FEN : currentLine[idx - 1].fen;
        const prevSan = idx > 0 ? currentLine[idx - 1].san : undefined;
        const curatedNote = activeTrainingLine?.moveNotes[idx]?.explanation[lang];
        const forkNote =
          idx === activeTrainingLine?.forkPly ? activeTrainingLine.forkReason?.[lang] : undefined;
        const fallbackHint = buildMoveIdeaHint(fenBeforeStep, step.uci, lang, {
          isEntryStep: idx < entryPlyCount,
          variationLabel: activeVariation ? localizeVariationName(activeVariation.name, lang) : undefined,
          prevOpponentSan: prevSan,
        });
        playMoveSound(step.san.includes('x'));
        setStepIdx(idx + 1);
        setLastMove({ from: step.uci.slice(0, 2), to: step.uci.slice(2, 4) });
        setRatingBadge({ square: step.uci.slice(2, 4), rating: 'book' });
        setDemoStep({ fenBefore: fenBeforeStep, uci: step.uci });
        setDemoCaption(curatedNote || forkNote || fallbackHint.idea);

        if (idx === currentLine.length - 1) {
          const endId = window.setTimeout(() => {
            if (epoch !== actionEpochRef.current) return;
            setDemoPlaying(false);
            setDemoCaption('');
            setDemoStep(null);
            // Reset cleanly to Move 1 in Deviations, or to the branch fork in Main Lines
            const targetStep = isDeviationsStage
              ? 0
              : activeTrainingLine && activeTrainingLine.forkPly > 0
                ? activeTrainingLine.forkPly
                : Math.min(Math.max(0, entryPlyCount), Math.max(0, currentLine.length - 1));
            setStepIdx(targetStep);
            const prevStep = targetStep > 0 ? currentLine[targetStep - 1] : null;
            setLastMove(prevStep ? { from: prevStep.uci.slice(0, 2), to: prevStep.uci.slice(2, 4) } : null);
            setRatingBadge(null);
          }, 1400);
          demoTimersRef.current.push(endId);
        }
      }, offset * 1050 + 240);
      demoTimersRef.current.push(id);
    });
  };

  // Skip entry setup moves straight to the active branch's decision fork!
  const handleSkipToVariationFork = () => {
    if (!currentLine.length) return;
    actionEpochRef.current += 1;
    clearFeedbackOverlays();
    const forkTarget =
      activeTrainingLine && activeTrainingLine.forkPly > 0
        ? activeTrainingLine.forkPly
        : entryPlyCount;
    const targetStep = Math.min(forkTarget, Math.max(0, currentLine.length - 1));
    setStepIdx(targetStep);
    setHintLevel(0);
    setStatus('turn');
    const prev = targetStep > 0 ? currentLine[targetStep - 1] : null;
    setLastMove(prev ? { from: prev.uci.slice(0, 2), to: prev.uci.slice(2, 4) } : null);
    setRatingBadge(prev ? { square: prev.uci.slice(2, 4), rating: 'book' } : null);
    playMoveSound(false);
  };

  const sparringAccuracy = useMemo(() => {
    if (!sparringScores.length) return 100;
    const sum = sparringScores.reduce((a, b) => a + b, 0);
    return Math.round(sum / sparringScores.length);
  }, [sparringScores]);

  // Persist completed Sparring sessions into IndexedDB for Track Mastery (Stage 5)
  useEffect(() => {
    if (
      mode !== 'sparring' ||
      status !== 'complete' ||
      !family ||
      sparringScores.length === 0 ||
      sparringSavedRef.current
    ) {
      return;
    }
    sparringSavedRef.current = true;
    void saveSparringResult({
      familyId: family.id,
      variationId: activeVariation?.id,
      side: playSide,
      style: sparringStyle,
      accuracy: sparringAccuracy,
      movesPlayed: sparringScores.length,
      punishedBlunders: sparringPunishedCount,
    });
  }, [
    activeVariation?.id,
    family,
    mode,
    playSide,
    sparringAccuracy,
    sparringPunishedCount,
    sparringScores.length,
    sparringStyle,
    status,
  ]);

  const deviationVariations = useMemo(() => {
    if (stageParam !== 'deviations' || !family || !activeVariation) return [];
    const baseVar = family.variations.find((v) => v.id === trackVarParam) ?? activeVariation;
    return getOpponentDeviationsForTrack(family, baseVar, playSide);
  }, [activeVariation, family, playSide, stageParam, trackVarParam]);

  // Load persisted Stage 4 completed deviations (trackProgress + already-practiced SRS)
  useEffect(() => {
    if (!isDeviationsStage || !family || !activeVariation) return;
    let alive = true;
    const trackVarId = trackVarParam || activeVariation.id;
    const key = makeTrackKey(family.id, playSide, trackVarId);
    void Promise.all([
      db.trackProgress.get(key),
      db.srsCards.where('familyId').equals(family.id).toArray(),
    ]).then(([tp, cards]) => {
      if (!alive) return;
      const done = new Set<string>(tp?.completedDeviationIds ?? []);
      for (const dev of deviationVariations) {
        if (cards.some((c) => c.variationId === dev.id && c.side === playSide && c.reps >= 1)) {
          done.add(dev.id);
        }
      }
      setCompletedDeviationIds(done);
    });
    return () => {
      alive = false;
    };
  }, [activeVariation, deviationVariations, family, isDeviationsStage, playSide, trackVarParam]);

  // Persist completed Opponent Deviation line for Track Mastery (Stage 4)
  useEffect(() => {
    if (stageParam !== 'deviations' || status !== 'complete' || !family || !activeVariation) return;
    setCompletedDeviationIds((prev) => {
      if (prev.has(activeVariation.id)) return prev;
      const next = new Set(prev);
      next.add(activeVariation.id);
      return next;
    });
    void recordTrackDeviationCompleted({
      familyId: family.id,
      side: playSide,
      variationId: trackVarParam || activeVariation.id,
      deviationVarId: activeVariation.id,
    });
  }, [activeVariation, family, playSide, stageParam, status, trackVarParam]);

  const effectiveCompletedDeviations = useMemo(() => {
    const next = new Set(completedDeviationIds);
    if (isDeviationsStage && status === 'complete' && activeVariation) {
      next.add(activeVariation.id);
    }
    return next;
  }, [activeVariation, completedDeviationIds, isDeviationsStage, status]);

  const nextDeviationVar = useMemo(() => {
    if (!isDeviationsStage || deviationVariations.length === 0) return null;
    const nextId = pickNextIncompleteDeviationId(
      deviationVariations.map((d) => d.id),
      activeVariation?.id,
      effectiveCompletedDeviations,
    );
    return nextId ? (deviationVariations.find((d) => d.id === nextId) ?? null) : null;
  }, [activeVariation?.id, deviationVariations, effectiveCompletedDeviations, isDeviationsStage]);

  const allLearnLinesCompleted = useMemo(() => {
    if (mode !== 'learn' || trainingLines.length === 0) return false;
    const done = new Set(completedLineIds);
    if (status === 'complete' && activeTrainingLine) {
      done.add(activeTrainingLine.id);
    }
    return trainingLines.every((ln) => done.has(ln.id));
  }, [activeTrainingLine, completedLineIds, mode, status, trainingLines]);

  // Continuously save Learn-mode branch & step checkpoint so closing/reloading resumes where user left off
  useEffect(() => {
    if (
      mode !== 'learn' ||
      demoPlaying ||
      !trainerResumeKey ||
      hydratedResumeKeyRef.current !== trainerResumeKey ||
      !activeTrainingLine
    ) {
      return;
    }
    if (status === 'complete' && allLearnLinesCompleted) {
      clearTrainerCheckpoint(trainerResumeKey);
      return;
    }
    if (stepIdx > 0 || lineIdx > 0) {
      saveTrainerCheckpoint(trainerResumeKey, {
        lineId: activeTrainingLine.id,
        stepIdx,
        recallPass,
      });
    } else {
      clearTrainerCheckpoint(trainerResumeKey);
    }
  }, [
    activeTrainingLine,
    allLearnLinesCompleted,
    demoPlaying,
    lineIdx,
    mode,
    recallPass,
    status,
    stepIdx,
    trainerResumeKey,
  ]);

  const activeVariationTitle = activeVariation
    ? localizeVariationName(activeVariation.name, lang)
    : family
      ? localizeOpeningName(family.id, family.name, lang)
      : '';

  const courseStageTitle = useMemo(() => {
    if (stageParam === 'deviations') {
      return lang === 'ru'
        ? 'Ответы соперника'
        : lang === 'uk'
          ? 'Відповіді суперника'
          : 'Opponent Deviations';
    }
    if (stageParam === 'sparring' || mode === 'sparring') {
      return lang === 'ru'
        ? 'Игра против бота'
        : lang === 'uk'
          ? 'Гра проти бота'
          : 'Bot Sparring';
    }
    return activeVariationTitle || t.trainer.title;
  }, [activeVariationTitle, lang, mode, stageParam, t.trainer.title]);

  const courseCoachMood: CoachMood = useMemo(() => {
    if (status === 'correct' || status === 'complete') return 'happy';
    if (status === 'checking' || status === 'reviewing_mistake') return 'thinking';
    if (mode === 'sparring') {
      if (sparringOpponentSlipped || sparringOpponentThinking) return 'thinking';
      if (sparringBanner?.tone === 'good') return 'happy';
    }
    return 'neutral';
  }, [mode, sparringBanner?.tone, sparringOpponentSlipped, sparringOpponentThinking, status]);

  const courseBackUrl = `/opening/${encodeURIComponent(selectedFamilyId)}?side=${playSide}${
    trackVarParam || activeVariation?.id
      ? `&variation=${encodeURIComponent(trackVarParam || activeVariation?.id || '')}`
      : ''
  }`;

  const playedStepsInLearn = useMemo(
    () => (mode === 'learn' ? currentLine.slice(0, stepIdx) : []),
    [currentLine, mode, stepIdx],
  );

  // Build non-spoiler vertical top-down graph of moves played so far in Learn / Review / Sparring
  const { trainerGraphRoot, trainerGraphActiveId, trainerGraphPathIds } = useMemo(() => {
    const start: GraphTreeNode = {
      id: 'tr-start',
      san: 'Start',
      fen: INITIAL_FEN,
      ply: 0,
      label: t.explorer.startPosition,
      isMainLine: true,
      children: [],
    };
    const pathIds = new Set<string>(['tr-start']);
    let cursor = start;

    if (mode === 'sparring') {
      for (const m of sparringHistory) {
        const id = `tr-sp-${m.ply}-${m.uci}`;
        const node: GraphTreeNode = {
          id,
          san: m.san,
          uci: m.uci,
          fen: m.fen,
          ply: m.ply,
          rating: m.rating,
          isTemp: m.isOpponentMistake,
          isMainLine: m.rating === 'book',
          isCompleted: !m.isOpponentMistake,
          children: [],
        };
        cursor.children = [node];
        pathIds.add(id);
        cursor = node;
      }
    } else {
      const steps =
        mode === 'learn' ? playedStepsInLearn : (currentCard ? currentCard.lineMoves.slice(0, -1) : []);
      for (const s of steps) {
        const id = `tr-st-${s.ply}-${s.uci}`;
        const node: GraphTreeNode = {
          id,
          san: s.san,
          uci: s.uci,
          fen: s.fen,
          ply: s.ply,
          rating: 'book',
          isMainLine: true,
          isCompleted: true,
          children: [],
        };
        cursor.children = [node];
        pathIds.add(id);
        cursor = node;
      }
    }

    return {
      trainerGraphRoot: start,
      trainerGraphActiveId: cursor.id,
      trainerGraphPathIds: pathIds,
    };
  }, [currentCard?.lineMoves, mode, playedStepsInLearn, sparringHistory, t.explorer.startPosition]);

  if (!fromCourse) {
    return (
      <div className="mx-auto flex min-h-[75vh] max-w-xl flex-col items-center justify-center px-5 py-12 text-center">
        <div className="flex w-full flex-col items-center gap-4 rounded-2xl bg-[#242934] p-8 shadow-[0_12px_32px_rgba(0,0,0,0.4)]">
          <div className="relative flex h-16 w-16 items-center justify-center rounded-2xl bg-[#1b1f27]">
            <Flame className="h-8 w-8 text-[#ffa459]" />
            <span className="absolute -right-1.5 -bottom-1.5 flex h-7 w-7 items-center justify-center rounded-full bg-[#2e3442] ring-2 ring-[#242934]">
              <Lock className="h-3.5 w-3.5 text-[#98a4b8]" />
            </span>
          </div>

          <span className="rounded-full bg-[#1b1f27] px-3 py-1 text-xs font-extrabold tracking-wide text-[#9fd0ff] uppercase">
            {lang === 'ru' ? 'Будет сделано позже' : lang === 'uk' ? 'Буде зроблено пізніше' : 'Coming soon'}
          </span>

          <h1 className="text-2xl font-black tracking-tight text-white">
            {lang === 'ru'
              ? 'Тренировка с ИИ-тренером'
              : lang === 'uk'
                ? 'Тренування з ШІ-тренером'
                : 'AI Coach Practice'}
          </h1>

          <p className="max-w-md text-sm font-medium leading-relaxed text-[#a9b4c7]">
            {lang === 'ru'
              ? 'Интерактивная игра с тренером и живым ИИ-чатом прямо во время партии будет доступна позже. Пока все тренировки дебютов, линии, ловушки и ответы соперника доступны внутри раздела «Дебюты».'
              : lang === 'uk'
                ? 'Інтерактивна гра з тренером і живим ШІ-чатом під час партії буде доступна пізніше. Поки всі тренування дебютів, лінії, пастки й відповіді суперника доступні в розділі «Дебюти».'
                : 'Interactive coach games with live AI chat during the game are coming later. Meanwhile all opening drills, main lines, traps, and opponent deviations are ready inside Openings.'}
          </p>

          <button
            type="button"
            onClick={() => navigate('/')}
            className="btn-tactile btn-green mt-2 inline-flex items-center gap-2 rounded-xl px-5 py-3 text-sm font-black"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>
              {lang === 'ru' ? 'Перейти к дебютам' : lang === 'uk' ? 'Перейти до дебютів' : 'Go to Openings'}
            </span>
          </button>
        </div>
      </div>
    );
  }

  const diffMeta = getOpeningDifficultyMeta(
    getOpeningDifficulty(family ?? { id: selectedFamilyId }),
    lang,
  );

  return (
    <div className="mx-auto flex w-full max-w-[1480px] flex-col gap-4 px-3 py-3 sm:px-5 sm:py-4 lg:h-screen lg:flex-row lg:items-center lg:justify-center lg:gap-6 lg:overflow-hidden">
      {/* LEFT: Full-Scale Chess.com Animated Board + Duolingo Progress Bar */}
      <div className="flex w-full shrink-0 flex-col items-center gap-3 lg:w-auto">
        <div className="w-full max-w-[600px] lg:w-[min(calc(100vh-112px),calc(100vw-650px),740px)] lg:max-w-none">
          <div className="mb-2.5 h-3.5 w-full overflow-hidden rounded-full bg-[#242934] shadow-inner">
            <div
              className="h-full rounded-full transition-[width] duration-300"
              style={{ width: `${Math.max(4, progressPct)}%`, backgroundColor: diffMeta.hex }}
            />
          </div>

          <ChessBoard
            fen={displayedFen}
            orientation={playSide}
            interactive={status === 'turn' && !sparringOpponentThinking && !demoPlaying && !isReviewingHistory}
            lastMove={displayedLastMove}
            moveRating={hoverMoveRef || isReviewingHistory ? null : ratingBadge}
            arrows={isReviewingHistory && !hoverMoveRef ? [] : arrows}
            hintSquare={isReviewingHistory ? null : hintSquare}
            onMove={handleBoardMove}
          />
        </div>
      </div>

      {/* RIGHT: Tall Trainer Panel matching Board Height */}
      <div
        style={{ backgroundImage: diffMeta.panelWash }}
        className="flex min-w-0 flex-1 flex-col gap-3.5 rounded-2xl bg-[#242934] p-5 shadow-[0_8px_24px_rgba(0,0,0,0.35)] lg:h-[min(calc(100vh-36px),800px)] lg:min-w-[390px] lg:max-w-[530px]"
      >
        {/* Header + Controls: Split Clean Course Mode (fromCourse=1) vs Full Standalone Workbench (/train) */}
        {fromCourse ? (
          <>
            <div className="flex flex-col gap-2.5 border-b border-white/8 pb-3">
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => navigate(courseBackUrl)}
                  className="inline-flex h-8 items-center gap-1.5 rounded-xl bg-[#1b1f27] px-3 text-xs font-black text-[#dce4f0] transition hover:bg-[#2e3442] hover:text-white"
                >
                  <ArrowLeft className="h-3.5 w-3.5" style={{ color: diffMeta.textColor }} />
                  <span>{lang === 'ru' ? 'К курсу' : lang === 'uk' ? 'До курсу' : 'Course'}</span>
                </button>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setShowBranchMap((prev) => !prev)}
                    className={`inline-flex h-8 items-center gap-1.5 rounded-xl px-2.5 text-xs font-black transition ${
                      showBranchMap
                        ? 'bg-[#26c2a3] text-white'
                        : 'bg-[#1b1f27] text-[#98a4b8] hover:text-white'
                    }`}
                    title={t.explorer.branchMap}
                  >
                    <Network className="h-4 w-4" />
                    <span className="hidden sm:inline">{t.explorer.branchMap}</span>
                  </button>
                  {mode === 'sparring' ? (
                    <span className="inline-flex h-8 items-center gap-1 rounded-xl bg-[#1b1f27] px-2.5 text-xs font-black text-[#b0ec74]">
                      <Swords className="h-3.5 w-3.5 text-[#26c2a3]" />
                      <span>
                        {sparringScores.length}/{SPARRING_PLAYER_MOVES_TARGET}
                      </span>
                    </span>
                  ) : (
                    <span
                      className="inline-flex h-8 items-center gap-1 rounded-xl bg-[#1b1f27] px-2.5 text-xs font-black text-[#dce4f0]"
                      title={
                        mode === 'learn'
                          ? lang === 'ru'
                            ? 'Изучено позиций в этой вариации'
                            : lang === 'uk'
                              ? 'Вивчено позицій у цій варіації'
                              : 'Learned positions in this variation'
                          : lang === 'ru'
                            ? 'Освоено ходов в этой вариации'
                            : lang === 'uk'
                              ? 'Освоєно ходів у цій варіації'
                              : 'Mastered moves in this variation'
                      }
                    >
                      <Trophy className="h-3.5 w-3.5 text-[#f7c631]" />
                      <span>
                        {mode === 'learn' ? learnedCount : masteredCount}/{srsCards.length}
                      </span>
                    </span>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-2">
                <SideIcon side={playSide} size="sm" />
                <h1 className="truncate text-lg font-black tracking-tight text-white">
                  {courseStageTitle}
                </h1>
              </div>
            </div>

            {/* Stage 4: Compact sibling opponent-deviation switcher (ONLY relevant sidelines + done checkmarks!) */}
            {stageParam === 'deviations' && deviationVariations.length > 1 && (
              <div className="flex flex-wrap gap-1.5">
                {deviationVariations.map((dev) => {
                  const isSelected = activeVariation?.id === dev.id;
                  const isDone = effectiveCompletedDeviations.has(dev.id);
                  return (
                    <button
                      key={dev.id}
                      type="button"
                      onClick={() => {
                        setSelectedVarId(dev.id);
                        setSearchParams({
                          opening: selectedFamilyId,
                          variation: dev.id,
                          side: playSide,
                          mode: 'learn',
                          stage: 'deviations',
                          trackVar: trackVarParam,
                          fromCourse: '1',
                        });
                      }}
                      style={
                        isSelected
                          ? {
                              backgroundColor: diffMeta.btnBg,
                              color: diffMeta.btnTextColor,
                              boxShadow: `0 2px 0 ${diffMeta.btnLip}`,
                            }
                          : undefined
                      }
                      className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-black transition ${
                        isSelected
                          ? ''
                          : isDone
                            ? 'bg-[#223225] text-[#b0ec74] hover:bg-[#2a3f2d] hover:text-white'
                            : 'bg-[#1b1f27] text-[#98a4b8] hover:bg-[#2e3442] hover:text-white'
                      }`}
                    >
                      {isDone && (
                        <Check
                          className="h-3.5 w-3.5 shrink-0"
                          style={{ color: isSelected ? diffMeta.btnTextColor : '#81b64c' }}
                          strokeWidth={3}
                        />
                      )}
                      <span>{localizeVariationName(dev.name, lang)}</span>
                    </button>
                  );
                })}
              </div>
            )}

            {/* Stage 5: Compact Bot Style Selector */}
            {mode === 'sparring' && (
              <div className="grid grid-cols-3 gap-1.5 rounded-xl bg-[#181b22] p-1">
                {(
                  [
                    { id: 'club', label: t.trainer.sparringClub },
                    { id: 'traps', label: t.trainer.sparringTraps },
                    { id: 'master', label: t.trainer.sparringMaster },
                  ] as const
                ).map((st) => (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => setSparringStyle(st.id)}
                    className={`rounded-lg py-1.5 text-xs font-black transition ${
                      sparringStyle === st.id
                        ? 'bg-[#26c2a3] text-white'
                        : 'text-[#98a4b8] hover:text-white'
                    }`}
                  >
                    {st.label}
                  </button>
                ))}
              </div>
            )}
          </>
        ) : (
          <>
            {/* Standalone Full Workbench Header + Streak + Mastery */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/8 pb-3">
              <div className="flex items-center gap-2.5">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#ffa459] shadow-[0_3px_0_#c46c22]">
                  <Flame className="h-5 w-5 fill-white text-white" />
                </span>
                <h1 className="text-xl font-black tracking-tight text-white">{t.trainer.title}</h1>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => navigate(courseBackUrl)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#1b1f27] px-2.5 py-1.5 text-xs font-black text-[#dce4f0] transition hover:bg-[#2e3442] hover:text-white"
                  title={lang === 'ru' ? 'Перейти к курсу' : lang === 'uk' ? 'Перейти до курсу' : 'Open Course'}
                >
                  <BookOpen className="h-4 w-4 text-[#81b64c]" />
                  <span className="hidden sm:inline">
                    {lang === 'ru' ? 'К курсу' : lang === 'uk' ? 'До курсу' : 'Course'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowBranchMap((prev) => !prev)}
                  className={`inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-black transition ${
                    showBranchMap
                      ? 'bg-[#26c2a3] text-white'
                      : 'bg-[#1b1f27] text-[#98a4b8] hover:text-white'
                  }`}
                  title={t.explorer.branchMap}
                >
                  <Network className="h-4 w-4" />
                  <span className="hidden sm:inline">{t.explorer.branchMap}</span>
                </button>
                <span
                  className="inline-flex items-center gap-1 rounded-xl bg-[#1b1f27] px-2.5 py-1.5 text-sm font-black text-[#ffa459]"
                  title={lang === 'ru' ? 'Дней подряд' : lang === 'uk' ? 'Днів поспіль' : 'Day streak'}
                >
                  <Flame className="h-4 w-4 fill-current" />
                  <span>{streakDays}</span>
                </span>
                <span
                  className="inline-flex items-center gap-1 rounded-xl bg-[#1b1f27] px-2.5 py-1.5 text-sm font-black text-[#dce4f0]"
                  title={
                    mode === 'learn'
                      ? lang === 'ru'
                        ? 'Изучено позиций в этой вариации'
                        : lang === 'uk'
                          ? 'Вивчено позицій у цій варіації'
                          : 'Learned positions in this variation'
                      : lang === 'ru'
                        ? 'Освоено карточек в этой вариации'
                        : lang === 'uk'
                          ? 'Освоєно карток у цій варіації'
                          : 'Mastered cards in this variation'
                  }
                >
                  <Trophy className="h-4 w-4 text-[#f7c631]" />
                  <span>
                    {mode === 'learn' ? learnedCount : masteredCount}/{srsCards.length}
                  </span>
                </span>
              </div>
            </div>

            {/* 3-Mode Switcher: Learn | Review (SRS) | Sparring (Coming Soon) */}
            <div className="grid grid-cols-3 gap-1 rounded-xl bg-[#181b22] p-1">
              {(
                [
                  { id: 'learn', label: t.trainer.learn, locked: false },
                  { id: 'practice', label: t.trainer.practice, locked: false },
                  { id: 'sparring', label: t.trainer.sparring, locked: true },
                ] as const
              ).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  disabled={m.locked}
                  title={
                    m.locked
                      ? lang === 'ru'
                        ? 'Будет сделано позже'
                        : lang === 'uk'
                          ? 'Буде зроблено пізніше'
                          : 'Coming soon'
                      : undefined
                  }
                  onClick={() => {
                    if (m.locked) return;
                    actionEpochRef.current += 1;
                    clearFeedbackOverlays();
                    setMode(m.id);
                    setStatus('turn');
                    setHintLevel(0);
                    setLastMove(null);
                    setRatingBadge(null);
                    setStepIdx(0);
                    setCardIdx(0);
                    setRecallPass(false);
                    setLineUsedFullHintOrError(false);
                  }}
                  className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-[13.5px] font-black transition ${
                    m.locked
                      ? 'text-[#6c768a] opacity-55'
                      : mode === m.id
                        ? 'bg-[#81b64c] text-white shadow-xs'
                        : 'text-[#98a4b8] hover:text-white'
                  }`}
                >
                  {m.locked && <Lock className="h-3.5 w-3.5 shrink-0" />}
                  <span className="truncate">{m.label}</span>
                </button>
              ))}
            </div>

            {/* Mobile Compact Setup Summary Toggle (< lg) so coach feedback & controls stay above the fold */}
            <button
              type="button"
              onClick={() => setMobileSetupOpen((prev) => !prev)}
              className="flex items-center justify-between gap-2 rounded-xl bg-[#181b22] px-3 py-2 text-left text-xs font-extrabold text-[#cbd5e1] lg:hidden"
            >
              <span className="flex min-w-0 items-center gap-1.5">
                <SideIcon side={playSide} size="sm" />
                <span className="truncate font-black text-white">
                  {family ? localizeOpeningName(family.id, family.name, lang) : selectedFamilyId}
                </span>
                {mode !== 'sparring' && activeVariation && (
                  <span className="truncate text-[#8d99ae]">
                    · {localizeVariationName(activeVariation.name, lang)}
                  </span>
                )}
              </span>
              <span className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-[#262c38] px-2 py-1 text-[11px] font-black text-white">
                <SlidersHorizontal className="h-3.5 w-3.5" />
                <span>
                  {mobileSetupOpen
                    ? lang === 'ru'
                      ? 'Скрыть'
                      : lang === 'uk'
                        ? 'Сховати'
                        : 'Hide'
                    : lang === 'ru'
                      ? 'Выбрать'
                      : lang === 'uk'
                        ? 'Обрати'
                        : 'Setup'}
                </span>
              </span>
            </button>

            {/* Opening, Variation / Style Pickers & Side Switcher (collapsible on mobile, always visible on desktop) */}
            <div className={`${mobileSetupOpen ? 'flex' : 'hidden'} flex-col gap-2.5 lg:flex`}>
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

                {mode !== 'sparring' ? (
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
                ) : (
                  <div className="grid grid-cols-3 gap-1.5 rounded-xl bg-[#181b22] p-1">
                    {(
                      [
                        { id: 'club', label: t.trainer.sparringClub },
                        { id: 'traps', label: t.trainer.sparringTraps },
                        { id: 'master', label: t.trainer.sparringMaster },
                      ] as const
                    ).map((st) => (
                      <button
                        key={st.id}
                        type="button"
                        onClick={() => setSparringStyle(st.id)}
                        className={`rounded-lg py-1.5 text-xs font-black transition ${
                          sparringStyle === st.id
                            ? 'bg-[#26c2a3] text-white'
                            : 'text-[#98a4b8] hover:text-white'
                        }`}
                      >
                        {st.label}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Side switcher */}
              <div className="grid grid-cols-2 gap-2.5">
                {(['white', 'black'] as const).map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => {
                      userPickedSideRef.current = true;
                      setPlaySide(s);
                    }}
                    className={`flex items-center justify-center gap-2 rounded-xl border-2 py-2 text-sm font-black transition ${
                      playSide === s
                        ? 'border-[#81b64c] bg-[#81b64c]/18 text-white'
                        : 'border-transparent bg-[#2e3442] text-[#98a4b8] hover:text-white'
                    }`}
                  >
                    <SideIcon side={s} size="md" />
                    <span>{s === 'white' ? t.trainer.playForWhite : t.trainer.playForBlack}</span>
                  </button>
                ))}
              </div>
            </div>
          </>
        )}

        {/* Learn Mode ChessReps-Style Named Branch Selector + Fork Jump + Watch Demo */}
        {mode === 'learn' && currentLine.length > 0 && activeTrainingLine && (
          <div ref={branchMenuRef} className="relative flex flex-col gap-1.5">
            <div className="flex items-center justify-between gap-1.5 rounded-xl bg-[#1b1f27] px-2 py-1.5">
              <div className="flex min-w-0 flex-1 items-center gap-0.5">
                {trainingLines.length > 1 && (
                  <button
                    type="button"
                    onClick={() => switchLearnLine(-1)}
                    className="shrink-0 rounded-lg p-1 text-[#98a4b8] hover:bg-[#2e3442] hover:text-white"
                    title={lang === 'ru' ? 'Предыдущая ветка' : lang === 'uk' ? 'Попередня гілка' : 'Previous line'}
                  >
                    <ChevronLeft className="h-4.5 w-4.5" />
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => trainingLines.length > 1 && setBranchMenuOpen((o) => !o)}
                  className={`flex min-w-0 flex-1 items-center gap-1.5 rounded-lg px-2 py-1 text-left transition ${
                    trainingLines.length > 1 ? 'hover:bg-[#262c38]' : 'cursor-default'
                  }`}
                >
                  <span
                    style={{ color: diffMeta.textColor }}
                    className="inline-flex h-5 shrink-0 items-center justify-center rounded-md bg-[#262c38] px-1.5 font-mono text-[11px] font-black"
                  >
                    {lineIdx + 1}/{trainingLines.length}
                  </span>
                  <span className="truncate text-xs font-black text-white">
                    {activeTrainingLine.title[lang]}
                  </span>
                  {trainingLines.length > 1 && (
                    <ChevronDown
                      className={`h-3.5 w-3.5 shrink-0 text-[#98a4b8] transition-transform ${
                        branchMenuOpen ? 'rotate-180 text-white' : ''
                      }`}
                    />
                  )}
                </button>

                {trainingLines.length > 1 && (
                  <button
                    type="button"
                    onClick={() => switchLearnLine(1)}
                    className="shrink-0 rounded-lg p-1 text-[#98a4b8] hover:bg-[#2e3442] hover:text-white"
                    title={lang === 'ru' ? 'Следующая ветка' : lang === 'uk' ? 'Наступна гілка' : 'Next line'}
                  >
                    <ChevronRight className="h-4.5 w-4.5" />
                  </button>
                )}
              </div>

              <div className="flex shrink-0 items-center gap-1">
                {!demoPlaying &&
                  !isDeviationsStage &&
                  (activeTrainingLine.forkPly > 0 && stepIdx >= activeTrainingLine.forkPly ? (
                    <button
                      type="button"
                      onClick={() => restartSession(false, true)}
                      className="inline-flex items-center gap-1 rounded-lg bg-[#262c38] px-2 py-1 text-[11px] font-black text-[#cbd5e1] hover:bg-[#323a4b] hover:text-white"
                      title={
                        lang === 'ru'
                          ? 'Пройти эту ветку целиком с 1-го хода'
                          : lang === 'uk'
                            ? 'Пройти цю гілку повністю з 1-го ходу'
                            : 'Play full branch from move 1'
                      }
                    >
                      <RotateCcw className="h-3 w-3" />
                      <span className="hidden sm:inline">
                        {lang === 'ru' ? 'С 1-го' : lang === 'uk' ? 'З 1-го' : 'From 1'}
                      </span>
                    </button>
                  ) : stepIdx < Math.max(entryPlyCount, activeTrainingLine.forkPly) &&
                    currentLine.length > Math.max(entryPlyCount, activeTrainingLine.forkPly) ? (
                    <button
                      type="button"
                      onClick={handleSkipToVariationFork}
                      className="inline-flex items-center gap-1 rounded-lg bg-[#2e3442] px-2 py-1 text-[11px] font-black text-[#b0ec74] hover:bg-[#384052]"
                      title={t.trainer.skipToVariation}
                    >
                      <FastForward className="h-3.5 w-3.5" />
                      <span className="hidden sm:inline">{t.trainer.skipToVariation}</span>
                    </button>
                  ) : null)}
                <button
                  type="button"
                  onClick={handleToggleDemo}
                  className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-black transition ${
                    demoPlaying
                      ? 'bg-[#fa412d]/20 text-[#ff9f94] hover:bg-[#fa412d]/30'
                      : 'bg-[#26c2a3]/20 text-[#58ebd0] hover:bg-[#26c2a3]/30'
                  }`}
                >
                  {demoPlaying ? <StopIcon className="h-3 w-3 fill-current" /> : <Play className="h-3 w-3 fill-current" />}
                  <span>{demoPlaying ? t.trainer.demoStop : t.trainer.demoWatch}</span>
                </button>
              </div>
            </div>

            {/* ChessReps-style Named Branch Dropdown List */}
            {branchMenuOpen && trainingLines.length > 1 && (
              <div className="absolute top-full right-0 left-0 z-30 mt-1 max-h-72 overflow-y-auto rounded-2xl bg-[#181b22] p-1.5 shadow-[0_14px_32px_rgba(0,0,0,0.58)]">
                <div className="flex flex-col gap-1">
                  {trainingLines.map((ln, idx) => {
                    const isActive = idx === lineIdx;
                    const isDone = completedLineIds.has(ln.id);
                    const totalMoves = Math.ceil(ln.steps.length / 2);
                    return (
                      <button
                        key={ln.id}
                        type="button"
                        onClick={() => selectLearnLine(idx, !isDeviationsStage)}
                        style={
                          isActive
                            ? {
                                backgroundColor: diffMeta.activeRowBg,
                                boxShadow: `inset 0 0 0 2px ${diffMeta.hex}`,
                              }
                            : undefined
                        }
                        className={`flex items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-left transition ${
                          isActive
                            ? 'text-white'
                            : 'text-[#cbd5e1] hover:bg-[#242934] hover:text-white'
                        }`}
                      >
                        <div className="flex min-w-0 items-center gap-2">
                          <span
                            style={
                              isDone || isActive
                                ? {
                                    backgroundColor: diffMeta.btnBg,
                                    color: diffMeta.btnTextColor,
                                  }
                                : undefined
                            }
                            className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-lg text-[11px] font-black ${
                              isDone || isActive ? '' : 'bg-[#242934] text-[#98a4b8]'
                            }`}
                          >
                            {isDone ? <Check className="h-3.5 w-3.5" strokeWidth={3} /> : idx + 1}
                          </span>
                          <div className="min-w-0">
                            <p className="truncate text-xs font-black">{ln.title[lang]}</p>
                          </div>
                        </div>

                        <div className="flex shrink-0 items-center gap-1.5">
                          {ln.forkMoveSan && ln.forkPly > 0 && (
                            <MoveTokenBadge
                              san={formatPlySan(ln.forkPly + 1, ln.forkMoveSan)}
                              side={ln.forkMoveSide}
                              theme="dark"
                            />
                          )}
                          <span className="rounded-md bg-[#242934] px-1.5 py-0.5 font-mono text-[10.5px] font-bold text-[#98a4b8]">
                            {totalMoves} {lang === 'ru' ? 'х.' : lang === 'uk' ? 'х.' : 'mv'}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Main Interactive Coach / Status Card OR Vertical Branch Map Graph */}
        {showBranchMap && status === 'turn' && !demoPlaying ? (
          <div className="min-h-0 flex-1">
            <OpeningGraphTree
              root={trainerGraphRoot}
              activeNodeId={trainerGraphActiveId}
              activePathIds={trainerGraphPathIds}
              perspective={playSide}
              compact
              onSelectNode={() => {
                /* Visual map inside trainer keeps active drill intact */
              }}
            />
          </div>
        ) : fromCourse ? (
          /* === COURSE GUIDED STAGE: ONE FOCAL COACH SPEECH BUBBLE (Zero duplicate cards!) === */
          <div className="flex min-h-0 flex-1 flex-col gap-3.5 overflow-y-auto pt-1">
            {(() => {
              const isOnBranchFork =
                mode === 'learn' &&
                status === 'turn' &&
                !recallPass &&
                !demoPlaying &&
                Boolean(activeTrainingLine?.forkMoveSan) &&
                activeTrainingLine !== null &&
                stepIdx >= activeTrainingLine.forkPly &&
                stepIdx <= activeTrainingLine.forkPly + 1;

              return (
            <div className="flex items-start gap-3.5">
              <CoachAvatar mood={courseCoachMood} size="lg" alt={coachName} interactive />

              <div className="relative min-w-0 flex-1 rounded-2xl bg-white px-4 py-3.5 text-[#1b1f27] shadow-[0_4px_0_rgba(0,0,0,0.28)]">
                <span
                  className="pointer-events-none absolute top-6 -left-1.5 h-3.5 w-3.5 rotate-45 rounded-[2px] bg-white"
                  aria-hidden="true"
                />
                <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-black" style={{ color: coachMeta.accentColor }}>
                    {coachName}
                  </span>
                  {status === 'reviewing_mistake' && verdict && 'evalText' in verdict ? (
                    <span className="shrink-0 rounded-md bg-[#eef2f7] px-2 py-0.5 font-mono text-[11px] font-black text-[#1b1f27]">
                      {verdict.evalText}
                    </span>
                  ) : isOnBranchFork && activeTrainingLine?.forkMoveSan ? (
                    <span className="inline-flex flex-wrap items-center gap-1 text-[11px] font-semibold text-[#64748b]">
                      <MoveTokenBadge
                        san={formatPlySan(activeTrainingLine.forkPly + 1, activeTrainingLine.forkMoveSan)}
                        side={activeTrainingLine.forkMoveSide}
                        theme="light"
                        interactiveRef={
                          currentLine[activeTrainingLine.forkPly]
                            ? {
                                san: currentLine[activeTrainingLine.forkPly].san,
                                from: currentLine[activeTrainingLine.forkPly].uci.slice(0, 2),
                                to: currentLine[activeTrainingLine.forkPly].uci.slice(2, 4),
                                fen: currentLine[activeTrainingLine.forkPly].fen,
                                ply: currentLine[activeTrainingLine.forkPly].ply,
                                side: activeTrainingLine.forkMoveSide,
                              }
                            : undefined
                        }
                        onHoverMove={setHoverMoveRef}
                      />
                      {activeTrainingLine.forkReplacedSan && (
                        <>
                          <span>{lang === 'ru' ? 'вместо' : lang === 'uk' ? 'замість' : 'vs'}</span>
                          <MoveTokenBadge
                            san={formatPlySan(
                              activeTrainingLine.forkPly + 1,
                              activeTrainingLine.forkReplacedSan,
                            )}
                            side={activeTrainingLine.forkMoveSide}
                            theme="light"
                            interactiveRef={trainerInteractiveMoves.find(
                              (m) =>
                                m.ply === activeTrainingLine.forkPly + 1 &&
                                m.san === activeTrainingLine.forkReplacedSan,
                            )}
                            onHoverMove={setHoverMoveRef}
                          />
                        </>
                      )}
                    </span>
                  ) : mode === 'learn' &&
                    status === 'turn' &&
                    !recallPass &&
                    !demoPlaying &&
                    activeMoveNote?.tag ? (
                    <span className="shrink-0 rounded-md bg-[#eef2f6] px-2 py-0.5 text-[11px] font-bold text-[#4b5563]">
                      <RichChessText text={activeMoveNote.tag[lang]} theme="light" {...richMoveProps} />
                    </span>
                  ) : null}
                </div>

                {status === 'checking' ? (
                  <div className="flex items-center gap-2.5 py-1">
                    <span className="h-4 w-4 shrink-0 animate-spin rounded-full border-2 border-[#81b64c]/30 border-t-[#81b64c]" />
                    <p className="text-[14.5px] font-medium leading-[1.6] text-[#2e3748]">
                      {getCoachTrainerSpeech(coachId, 'checking', lang)}
                    </p>
                  </div>
                ) : status === 'reviewing_mistake' && verdict ? (
                  <div>
                    <div className="mb-1.5 flex items-center gap-2">
                      <MoveRatingBadge rating={verdict.rating} size="sm" />
                      <h3 className="text-[15.5px] font-extrabold leading-snug text-[#151a22]">
                        <RichChessText text={verdict.headline} theme="light" {...richMoveProps} />
                      </h3>
                    </div>
                    <p className="text-[14.5px] font-medium leading-[1.6] text-[#2e3748]">
                      <RichChessText text={verdict.message} theme="light" {...richMoveProps} />
                      {(verdict.kind === 'alternative_book' || verdict.kind === 'alternative_playable') &&
                        mode === 'learn' &&
                        !recallPass &&
                        expectedUci && (
                          <>
                            {' '}
                            <InlineMovePill
                              fen={baseFen}
                              uci={expectedUci}
                              lang={lang}
                              pinned={
                                pinnedArrow?.from === expectedUci.slice(0, 2) &&
                                pinnedArrow?.to === expectedUci.slice(2, 4)
                              }
                              onHoverMove={(m) => handlePillHover(m, 'rgba(129, 182, 76, 0.92)', true)}
                              onTogglePin={(from, to) =>
                                handlePillTogglePin(from, to, 'rgba(129, 182, 76, 0.92)', true)
                              }
                            />
                          </>
                        )}
                    </p>
                  </div>
                ) : status === 'complete' ? (
                  <div className="flex flex-col gap-1.5">
                    <h3 className="text-[16px] font-extrabold leading-snug text-[#151a22]">
                      {mode === 'sparring'
                        ? t.trainer.sparringDone
                        : !lineUsedFullHintOrError && recallPass
                          ? t.trainer.recallClean
                          : activeTrainingLine
                            ? activeTrainingLine.title[lang]
                            : t.trainer.lineComplete}
                    </h3>
                    <p className="text-[14.5px] font-medium leading-[1.6] text-[#2e3748]">
                      {mode === 'sparring' ? (
                        getCoachTrainerSpeech(coachId, 'complete_sparring', lang, {
                          accuracy: sparringAccuracy,
                          evalText: sparringEvalText,
                        })
                      ) : activeTrainingLine ? (
                        <RichChessText text={activeTrainingLine.completionSummary[lang]} theme="light" {...richMoveProps} />
                      ) : !lineUsedFullHintOrError && recallPass ? (
                        getCoachTrainerSpeech(coachId, 'complete_clean', lang)
                      ) : (
                        getCoachTrainerSpeech(coachId, 'complete_line', lang)
                      )}
                    </p>
                    {mode === 'learn' && lineUsedFullHintOrError && !recallPass && (
                      <p className="text-[13px] font-medium text-[#64748b]">
                        {getCoachTrainerSpeech(coachId, 'complete_line', lang)}
                      </p>
                    )}
                  </div>
                ) : status === 'correct' ? (
                  <div className="flex items-center gap-2.5">
                    <MoveRatingBadge rating="best" size="sm" />
                    <p className="text-[15px] font-bold text-[#2f6e1c]">
                      {getCoachTrainerSpeech(coachId, 'correct', lang)}
                    </p>
                  </div>
                ) : mode === 'sparring' ? (
                  <div>
                    <h3 className="mb-1 text-[15.5px] font-extrabold leading-snug text-[#151a22]">
                      <RichChessText
                        text={
                          sparringOpponentThinking
                            ? t.trainer.opponentTurn
                            : sparringOpponentSlipped
                              ? lang === 'ru'
                                ? 'Соперник ошибся!'
                                : lang === 'uk'
                                  ? 'Суперник помилився!'
                                  : 'Opponent slipped!'
                              : (sparringBanner?.title ?? t.trainer.yourTurn)
                        }
                        theme="light"
                        {...richMoveProps}
                      />
                    </h3>
                    <p className="text-[14.5px] font-medium leading-[1.6] text-[#2e3748]">
                      <RichChessText
                        text={
                          sparringOpponentThinking
                            ? getCoachTrainerSpeech(coachId, 'sparring_think', lang)
                            : sparringOpponentSlipped
                              ? getCoachTrainerSpeech(coachId, 'sparring_slip', lang)
                              : (sparringBanner?.detail ??
                                (lang === 'ru'
                                  ? `Играй по плану «${activeVariationTitle}» — я слежу за каждым ходом и подскажу, если соперник зевнёт.`
                                  : lang === 'uk'
                                    ? `Грай за планом «${activeVariationTitle}» — я стежу за кожним ходом.`
                                    : `Play your "${activeVariationTitle}" plan — I’m watching every move.`))
                        }
                        theme="light"
                        {...richMoveProps}
                      />
                    </p>
                  </div>
                ) : demoPlaying ? (
                  <p className="text-[14.5px] font-medium leading-[1.6] text-[#2e3748]">
                    {demoStep && (
                      <>
                        <InlineMovePill fen={demoStep.fenBefore} uci={demoStep.uci} lang={lang} />{' '}
                      </>
                    )}
                    <RichChessText text={demoCaption || t.trainer.opponentTurn} theme="light" {...richMoveProps} />
                  </p>
                ) : isOpponentLearnTurn ? (
                  <p className="text-[14.5px] font-medium leading-[1.6] text-[#64748b]">
                    {t.trainer.opponentTurn}
                  </p>
                ) : mode === 'learn' && (activeMoveNote || ideaHint) ? (
                  <div className="flex flex-col gap-1.5">
                    {!recallPass && (activeMoveNote?.opponentContext || (isOnBranchFork && activeTrainingLine?.forkReason)) && (
                      <p className="text-[13px] font-medium leading-snug text-[#64748b]">
                        <RichChessText
                          text={
                            activeMoveNote?.opponentContext
                              ? activeMoveNote.opponentContext[lang]
                              : activeTrainingLine!.forkReason![lang]
                          }
                          theme="light"
                          {...richMoveProps}
                        />
                      </p>
                    )}
                    <p className="text-[14.5px] font-medium leading-[1.6] text-[#2e3748]">
                      <RichChessText
                        text={
                          recallPass && hintLevel === 0
                            ? getCoachTrainerSpeech(coachId, 'recall_turn', lang)
                            : activeMoveNote
                              ? activeMoveNote.explanation[lang]
                              : (ideaHint?.idea ?? t.trainer.yourTurn)
                        }
                        theme="light"
                        {...richMoveProps}
                      />
                    </p>
                    {hintLevel >= 1 && (
                      <div className="mt-1 flex flex-wrap items-center gap-1.5 rounded-xl bg-[#f1f5f9] px-3 py-1.5 text-[13px] font-medium text-[#2e3748]">
                        <Lightbulb className="h-3.5 w-3.5 shrink-0 text-[#c97a16]" />
                        <span>{ideaHint?.pieceNudge ?? t.trainer.yourTurn}</span>
                        {hintLevel === 2 && expectedUci && (
                          <InlineMovePill
                            fen={baseFen}
                            uci={expectedUci}
                            lang={lang}
                            pinned={
                              (pinnedArrow?.from === expectedUci.slice(0, 2) &&
                                pinnedArrow?.to === expectedUci.slice(2, 4)) ||
                              hintLevel === 2
                            }
                            onHoverMove={(m) => handlePillHover(m, 'rgba(129, 182, 76, 0.92)', false)}
                            onTogglePin={(from, to) =>
                              handlePillTogglePin(from, to, 'rgba(129, 182, 76, 0.92)', false)
                            }
                          />
                        )}
                      </div>
                    )}
                  </div>
                ) : (
                  <p className="text-[14.5px] font-bold leading-relaxed text-[#1b1f27]">
                    {t.trainer.yourTurn}
                  </p>
                )}
              </div>
            </div>
              );
            })()}

            {/* Refutation Alert + Action Buttons on Mistake / Alternative */}
            {status === 'reviewing_mistake' && verdict && (
              <div className="flex flex-col gap-2.5">
                {verdict.kind === 'mistake_refuted' && verdict.refutationUci && (
                  <div
                    className={`flex items-center justify-between gap-2 rounded-xl px-3.5 py-2.5 text-sm font-black transition ${
                      refutationShown ? 'bg-[#362226] text-[#ffb3aa]' : 'bg-[#1b1f27] text-[#98a4b8]'
                    }`}
                  >
                    <span className="flex items-center gap-2">
                      <AlertTriangle className="h-4 w-4 shrink-0 text-[#fa412d]" />
                      <span>{t.trainer.opponentReplies}:</span>
                    </span>
                    <InlineMovePill
                      fen={verdict.fenAfter}
                      uci={verdict.refutationUci}
                      lang={lang}
                      tone="danger"
                      pinned={
                        pinnedArrow?.from === verdict.refutationUci.slice(0, 2) &&
                        pinnedArrow?.to === verdict.refutationUci.slice(2, 4)
                      }
                      onHoverMove={(m) => handlePillHover(m, 'rgba(250, 65, 45, 0.92)', false)}
                      onTogglePin={(from, to) =>
                        handlePillTogglePin(from, to, 'rgba(250, 65, 45, 0.92)', false)
                      }
                    />
                  </div>
                )}

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={handleRetryAfterMistake}
                    className="btn-tactile btn-green flex flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl px-3.5 py-2.5 text-sm font-black"
                  >
                    <RotateCcw className="h-4 w-4 shrink-0" strokeWidth={2.6} />
                    <span>{t.trainer.retryMove}</span>
                  </button>

                  {verdict.kind === 'mistake_refuted' && mode !== 'sparring' && (
                    <button
                      type="button"
                      onClick={handleShowAnswerAfterMistake}
                      className="btn-tactile btn-slate flex items-center justify-center gap-1.5 whitespace-nowrap rounded-xl px-3.5 py-2.5 text-sm font-black"
                    >
                      <Eye className="h-4 w-4 shrink-0 text-[#f7c631]" />
                      <span>{t.trainer.showAnswer}</span>
                    </button>
                  )}

                  {verdict.kind === 'mistake_refuted' && mode === 'sparring' && (
                    <button
                      type="button"
                      onClick={handleContinueSparringAfterMistake}
                      className="btn-tactile btn-slate flex items-center justify-center gap-1.5 whitespace-nowrap rounded-xl px-3.5 py-2.5 text-sm font-black"
                    >
                      <ArrowRight className="h-4 w-4 shrink-0" />
                      <span>{t.trainer.sparringContinue}</span>
                    </button>
                  )}

                  {verdict.kind === 'mistake_refuted' && (
                    <button
                      type="button"
                      onClick={() => void handleSaveMistakeToPuzzles()}
                      className={`btn-tactile flex items-center justify-center gap-1.5 whitespace-nowrap rounded-xl px-3 py-2.5 text-xs font-black ${
                        puzzleSaved ? 'btn-green' : 'btn-slate'
                      }`}
                      title={puzzleSaved ? t.explorer.savedPuzzle : t.explorer.savePuzzle}
                    >
                      {puzzleSaved ? (
                        <Check className="h-4 w-4 shrink-0 text-white" strokeWidth={2.8} />
                      ) : (
                        <BookmarkPlus className="h-4 w-4 shrink-0 text-[#ffa459]" strokeWidth={2.5} />
                      )}
                      <span>
                        {puzzleSaved
                          ? lang === 'ru'
                            ? 'В моих'
                            : lang === 'uk'
                              ? 'У моїх'
                              : 'Saved'
                          : lang === 'ru'
                            ? 'В мои'
                            : lang === 'uk'
                              ? 'У мої'
                              : 'Save'}
                      </span>
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* Sparring Completion Badges */}
            {status === 'complete' && mode === 'sparring' && (
              <div className="flex items-center gap-2">
                <span className="rounded-xl bg-[#1b1f27] px-3.5 py-2 text-sm font-black text-[#b0ec74]">
                  {t.trainer.sparringAccuracy}: {sparringAccuracy}%
                </span>
                <span className="rounded-xl bg-[#1b1f27] px-3.5 py-2 font-mono text-sm font-black text-white">
                  {sparringEvalText}
                </span>
              </div>
            )}
          </div>
        ) : (
        <div className="flex min-h-0 flex-1 flex-col justify-center gap-3 overflow-y-auto rounded-2xl bg-[#1b1f27] p-5">
          {status === 'checking' ? (
            <div className="flex flex-col items-center gap-3 py-4 text-center">
              <span className="h-10 w-10 animate-spin rounded-full border-4 border-[#81b64c]/25 border-t-[#81b64c]" />
              <p className="text-base font-black text-[#c8d2e3]">{t.trainer.checkingMove}</p>
            </div>
          ) : status === 'reviewing_mistake' && verdict ? (
            /* === CHESS.COM × CHESSREPS SMART FEEDBACK CARD === */
            <div className="flex flex-col gap-3">
              <div className="flex items-start gap-3">
                <MoveRatingBadge rating={verdict.rating} size="lg" />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="truncate text-[16px] font-black text-white">
                      <RichChessText text={verdict.headline} theme="dark" {...richMoveProps} />
                    </h3>
                    {'evalText' in verdict && (
                      <span className="shrink-0 rounded-md bg-[#2e3442] px-2 py-0.5 font-mono text-xs font-black text-white">
                        {verdict.evalText}
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-[14px] font-bold leading-relaxed text-[#cbd5e1]">
                    <RichChessText text={verdict.message} theme="dark" {...richMoveProps} />
                    {(verdict.kind === 'alternative_book' || verdict.kind === 'alternative_playable') &&
                      mode === 'learn' &&
                      !recallPass &&
                      expectedUci && (
                        <>
                          {' '}
                          <InlineMovePill
                            fen={baseFen}
                            uci={expectedUci}
                            lang={lang}
                            pinned={
                              pinnedArrow?.from === expectedUci.slice(0, 2) &&
                              pinnedArrow?.to === expectedUci.slice(2, 4)
                            }
                            onHoverMove={(m) => handlePillHover(m, 'rgba(129, 182, 76, 0.92)', true)}
                            onTogglePin={(from, to) =>
                              handlePillTogglePin(from, to, 'rgba(129, 182, 76, 0.92)', true)
                            }
                          />
                        </>
                      )}
                  </p>
                </div>
              </div>

              {verdict.kind === 'mistake_refuted' && verdict.refutationUci && (
                <div
                  className={`flex items-center justify-between gap-2 rounded-xl px-3.5 py-2 text-sm font-black transition ${
                    refutationShown ? 'bg-[#362226] text-[#ffb3aa]' : 'bg-[#242934] text-[#98a4b8]'
                  }`}
                >
                  <span className="flex items-center gap-2">
                    <AlertTriangle className="h-4 w-4 shrink-0 text-[#fa412d]" />
                    <span>{t.trainer.opponentReplies}:</span>
                  </span>
                  <InlineMovePill
                    fen={verdict.fenAfter}
                    uci={verdict.refutationUci}
                    lang={lang}
                    tone="danger"
                    pinned={
                      pinnedArrow?.from === verdict.refutationUci.slice(0, 2) &&
                      pinnedArrow?.to === verdict.refutationUci.slice(2, 4)
                    }
                    onHoverMove={(m) => handlePillHover(m, 'rgba(250, 65, 45, 0.92)', false)}
                    onTogglePin={(from, to) =>
                      handlePillTogglePin(from, to, 'rgba(250, 65, 45, 0.92)', false)
                    }
                  />
                </div>
              )}

              {/* Contextual Action Buttons */}
              <div className="mt-1 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={handleRetryAfterMistake}
                  className="btn-tactile btn-green flex flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl px-3.5 py-2.5 text-sm font-black"
                >
                  <RotateCcw className="h-4 w-4 shrink-0" strokeWidth={2.6} />
                  <span>{t.trainer.retryMove}</span>
                </button>

                {verdict.kind === 'alternative_book' && mode !== 'sparring' && (
                  <button
                    type="button"
                    onClick={() =>
                      handleSwitchToAlternativeBranch(verdict.alternativeVariationId, verdict.playedUci)
                    }
                    className="btn-tactile btn-teal flex items-center justify-center gap-1.5 whitespace-nowrap rounded-xl px-3.5 py-2.5 text-sm font-black"
                  >
                    <GitBranch className="h-4 w-4 shrink-0" />
                    <span>{t.trainer.switchToBranch}</span>
                  </button>
                )}

                {verdict.kind === 'mistake_refuted' && mode !== 'sparring' && (
                  <button
                    type="button"
                    onClick={handleShowAnswerAfterMistake}
                    className="btn-tactile btn-slate flex items-center justify-center gap-1.5 whitespace-nowrap rounded-xl px-3.5 py-2.5 text-sm font-black"
                  >
                    <Eye className="h-4 w-4 shrink-0 text-[#f7c631]" />
                    <span>{t.trainer.showAnswer}</span>
                  </button>
                )}

                {verdict.kind === 'mistake_refuted' && mode === 'sparring' && (
                  <button
                    type="button"
                    onClick={handleContinueSparringAfterMistake}
                    className="btn-tactile btn-slate flex items-center justify-center gap-1.5 whitespace-nowrap rounded-xl px-3.5 py-2.5 text-sm font-black"
                  >
                    <ArrowRight className="h-4 w-4 shrink-0" />
                    <span>{t.trainer.sparringContinue}</span>
                  </button>
                )}

                {verdict.kind === 'mistake_refuted' && (
                  <button
                    type="button"
                    onClick={() => void handleSaveMistakeToPuzzles()}
                    className={`btn-tactile flex items-center justify-center gap-1.5 whitespace-nowrap rounded-xl px-3 py-2.5 text-xs font-black ${
                      puzzleSaved ? 'btn-green' : 'btn-slate'
                    }`}
                    title={puzzleSaved ? t.explorer.savedPuzzle : t.explorer.savePuzzle}
                  >
                    {puzzleSaved ? (
                      <Check className="h-4 w-4 shrink-0 text-white" strokeWidth={2.8} />
                    ) : (
                      <BookmarkPlus className="h-4 w-4 shrink-0 text-[#ffa459]" strokeWidth={2.5} />
                    )}
                    <span>
                      {puzzleSaved
                        ? lang === 'ru'
                          ? 'В моих'
                          : lang === 'uk'
                            ? 'У моїх'
                            : 'Saved'
                        : lang === 'ru'
                          ? 'В мои'
                          : lang === 'uk'
                            ? 'У мої'
                            : 'Save'}
                    </span>
                  </button>
                )}
              </div>
            </div>
          ) : status === 'complete' ? (
            /* === COMPLETION CARD === */
            <div className="flex flex-col items-center gap-3 text-center">
              <span className="flex h-16 w-16 items-center justify-center rounded-full bg-[#81b64c] shadow-[0_4px_0_#5c8a31]">
                <CheckCircle2 className="h-9 w-9 text-white" />
              </span>
              <p className="text-xl font-black text-white">
                {mode === 'sparring'
                  ? t.trainer.sparringDone
                  : mode === 'practice'
                    ? t.trainer.allCaughtUp
                    : !lineUsedFullHintOrError && recallPass
                      ? t.trainer.recallClean
                      : activeTrainingLine
                        ? activeTrainingLine.title[lang]
                        : t.trainer.lineComplete}
              </p>
              {mode === 'learn' && activeTrainingLine && (
                <p className="max-w-md text-[13.5px] font-bold leading-relaxed text-[#cbd5e1]">
                  <RichChessText text={activeTrainingLine.completionSummary[lang]} theme="dark" {...richMoveProps} />
                </p>
              )}
              {mode === 'sparring' && (
                <div className="flex items-center gap-3">
                  <span className="rounded-xl bg-[#242934] px-3.5 py-1.5 text-sm font-black text-[#b0ec74]">
                    {t.trainer.sparringAccuracy}: {sparringAccuracy}%
                  </span>
                  <span className="rounded-xl bg-[#242934] px-3.5 py-1.5 font-mono text-sm font-black text-white">
                    {sparringEvalText}
                  </span>
                </div>
              )}
            </div>
          ) : status === 'correct' ? (
            <div className="flex flex-col items-center gap-3 text-center">
              <MoveRatingBadge rating="best" size="lg" />
              <p className="text-2xl font-black text-[#a8e66d]">{t.trainer.correct}</p>
            </div>
          ) : mode === 'sparring' ? (
            /* === SPARRING LIVE STATUS === */
            <div className="flex flex-col items-center gap-3 text-center">
              <span
                className={`flex h-14 w-14 items-center justify-center rounded-2xl shadow-[0_4px_0_rgba(0,0,0,0.3)] ${
                  sparringOpponentSlipped
                    ? 'bg-[#ffa459]'
                    : sparringBanner?.tone === 'good'
                      ? 'bg-[#81b64c]'
                      : 'bg-[#26c2a3]'
                }`}
              >
                {sparringOpponentSlipped ? (
                  <AlertTriangle className="h-7 w-7 text-white" />
                ) : (
                  <Swords className="h-7 w-7 text-white" />
                )}
              </span>

              <p className="text-lg font-black text-white">
                <RichChessText
                  text={
                    sparringOpponentThinking
                      ? t.trainer.opponentTurn
                      : (sparringBanner?.title ?? t.trainer.yourTurn)
                  }
                  theme="dark"
                  {...richMoveProps}
                />
              </p>

              {sparringBanner?.detail && !sparringOpponentThinking && (
                <p className="max-w-sm text-[13.5px] font-bold leading-snug text-[#98a4b8]">
                  <RichChessText text={sparringBanner.detail} theme="dark" {...richMoveProps} />
                </p>
              )}
            </div>
          ) : demoPlaying ? (
            /* === LIVE ANIMATED DEMO OF CURRENT BRANCH === */
            <div className="flex flex-col gap-3">
              <div className="flex items-center gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-lg bg-[#1d3330] px-2.5 py-1 text-xs font-black text-[#58ebd0]">
                  <Play className="h-3.5 w-3.5 fill-current" />
                  <span>{t.trainer.demoWatch}</span>
                </span>
              </div>
              <p className="text-[15px] font-bold leading-relaxed text-[#dce4f0]">
                {demoStep && (
                  <>
                    <InlineMovePill fen={demoStep.fenBefore} uci={demoStep.uci} lang={lang} />{' '}
                  </>
                )}
                <RichChessText text={demoCaption || t.trainer.opponentTurn} theme="dark" {...richMoveProps} />
              </p>
            </div>
          ) : isOpponentLearnTurn ? (
            <div className="flex flex-col items-center gap-2 py-4 text-center">
              <p className="text-base font-black text-[#98a4b8]">{t.trainer.opponentTurn}</p>
            </div>
          ) : mode === 'learn' && (activeMoveNote || ideaHint) ? (
            /* === LEARN MODE: SINGLE FOCAL IDEA CARD (Zero duplicate fork box!) === */
            (() => {
              const isOnStandaloneFork =
                !recallPass &&
                Boolean(activeTrainingLine?.forkMoveSan) &&
                activeTrainingLine !== null &&
                stepIdx >= activeTrainingLine.forkPly &&
                stepIdx <= activeTrainingLine.forkPly + 1;

              return (
            <div className="flex flex-col gap-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-lg bg-[#242a37] px-2.5 py-1 text-xs font-bold text-[#9aa6ba]">
                  <Lightbulb className="h-3.5 w-3.5 text-[#81b64c]" />
                  <span>
                    {recallPass
                      ? t.trainer.yourTurn
                      : activeMoveNote?.tag
                        ? activeMoveNote.tag[lang]
                        : ideaHint?.isEntryMove
                          ? t.trainer.entryMovesTag
                          : t.trainer.ideaTag}
                  </span>
                </span>
                {isOnStandaloneFork && activeTrainingLine?.forkMoveSan && (
                  <span className="inline-flex flex-wrap items-center gap-1 text-[11px] font-semibold text-[#8591a6]">
                    <MoveTokenBadge
                      san={formatPlySan(activeTrainingLine.forkPly + 1, activeTrainingLine.forkMoveSan)}
                      side={activeTrainingLine.forkMoveSide}
                      theme="dark"
                      interactiveRef={
                        currentLine[activeTrainingLine.forkPly]
                          ? {
                              san: currentLine[activeTrainingLine.forkPly].san,
                              from: currentLine[activeTrainingLine.forkPly].uci.slice(0, 2),
                              to: currentLine[activeTrainingLine.forkPly].uci.slice(2, 4),
                              fen: currentLine[activeTrainingLine.forkPly].fen,
                              ply: currentLine[activeTrainingLine.forkPly].ply,
                              side: activeTrainingLine.forkMoveSide,
                            }
                          : undefined
                      }
                      onHoverMove={setHoverMoveRef}
                    />
                    {activeTrainingLine.forkReplacedSan && (
                      <>
                        <span>{lang === 'ru' ? 'вместо' : lang === 'uk' ? 'замість' : 'vs'}</span>
                        <MoveTokenBadge
                          san={formatPlySan(
                            activeTrainingLine.forkPly + 1,
                            activeTrainingLine.forkReplacedSan,
                          )}
                          side={activeTrainingLine.forkMoveSide}
                          theme="dark"
                          interactiveRef={trainerInteractiveMoves.find(
                            (m) =>
                              m.ply === activeTrainingLine.forkPly + 1 &&
                              m.san === activeTrainingLine.forkReplacedSan,
                          )}
                          onHoverMove={setHoverMoveRef}
                        />
                      </>
                    )}
                  </span>
                )}
              </div>

              {!recallPass && (activeMoveNote?.opponentContext || (isOnStandaloneFork && activeTrainingLine?.forkReason)) && (
                <p className="text-[13px] font-medium leading-snug text-[#9aa6ba]">
                  <RichChessText
                    text={
                      activeMoveNote?.opponentContext
                        ? activeMoveNote.opponentContext[lang]
                        : activeTrainingLine!.forkReason![lang]
                    }
                    theme="dark"
                    {...richMoveProps}
                  />
                </p>
              )}

              <p className="text-[15px] font-medium leading-[1.6] text-[#eef2f8]">
                <RichChessText
                  text={
                    recallPass && hintLevel === 0
                      ? t.trainer.yourTurn
                      : activeMoveNote
                        ? activeMoveNote.explanation[lang]
                        : (ideaHint?.idea ?? t.trainer.yourTurn)
                  }
                  theme="dark"
                  {...richMoveProps}
                />
              </p>
              {hintLevel >= 1 && (
                <div className="flex flex-wrap items-center gap-1.5 rounded-xl bg-[#242934] px-3 py-2 text-[13px] font-medium text-[#dce4f0]">
                  <Lightbulb className="h-3.5 w-3.5 shrink-0 text-[#f7c631]" />
                  <span>{ideaHint?.pieceNudge ?? t.trainer.yourTurn}</span>
                  {hintLevel === 2 && expectedUci && (
                    <InlineMovePill
                      fen={baseFen}
                      uci={expectedUci}
                      lang={lang}
                      pinned={
                        (pinnedArrow?.from === expectedUci.slice(0, 2) &&
                          pinnedArrow?.to === expectedUci.slice(2, 4)) ||
                        hintLevel === 2
                      }
                      onHoverMove={(m) => handlePillHover(m, 'rgba(129, 182, 76, 0.92)', false)}
                      onTogglePin={(from, to) =>
                        handlePillTogglePin(from, to, 'rgba(129, 182, 76, 0.92)', false)
                      }
                    />
                  )}
                </div>
              )}
            </div>
              );
            })()
          ) : (
            /* === PRACTICE SRS PURE ACTIVE RECALL === */
            <div className="flex flex-col items-center gap-3 text-center">
              <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[#26c2a3] shadow-[0_4px_0_#188c75]">
                <Sparkles className="h-7 w-7 text-white" />
              </span>
              <p className="text-xl font-black text-white">{t.trainer.yourTurn}</p>

              {hintLevel === 1 && currentCard && (
                <p className="text-sm font-bold text-[#f7c631]">
                  {buildMoveIdeaHint(baseFen, currentCard.expectedUci, lang).pieceNudge}
                </p>
              )}
            </div>
          )}
        </div>
        )}

        {/* Unified Interactive Move History Tape + Back/Forward Stepper (← / →) */}
        {!showBranchMap && reviewHistory.length > 0 && (
          <div className="flex shrink-0 flex-col gap-2 rounded-xl bg-[#1b1f27] p-2.5">
            <div
              ref={moveTapeRef}
              className="flex max-h-20 flex-wrap gap-1.5 overflow-y-auto pr-0.5"
            >
              {reviewHistory.map((m, idx) => {
                const isCurrentViewed = activeHistoryIdx === idx + 1;
                return (
                  <span
                    key={`${m.ply}-${m.uci}-${idx}`}
                    data-active-history={isCurrentViewed ? 'true' : undefined}
                  >
                    <MoveTokenBadge
                      san={formatPlySan(m.ply, m.san)}
                      side={m.side}
                      theme="dark"
                      className={
                        isCurrentViewed
                          ? '!bg-[#1f2e42] !text-white ring-2 ring-[#4aa3ff]'
                          : ''
                      }
                      interactiveRef={{
                        san: m.san.replace(/\?$/, ''),
                        from: m.uci.slice(0, 2),
                        to: m.uci.slice(2, 4),
                        fen: m.fen,
                        ply: m.ply,
                        side: m.side,
                        tone: m.tone,
                      }}
                      onHoverMove={setHoverMoveRef}
                      onClickMove={() => handleHistoryJumpTo(idx + 1)}
                    />
                  </span>
                );
              })}
            </div>

            <div className="flex items-center justify-between gap-2 border-t border-white/6 pt-2">
              <div className="flex min-w-0 items-center gap-2">
                <span className="truncate font-mono text-[11px] font-bold text-[#8d99ae]">
                  {activeHistoryIdx === 0
                    ? lang === 'ru'
                      ? 'Старт'
                      : lang === 'uk'
                        ? 'Старт'
                        : 'Start'
                    : `${activeHistoryIdx} / ${reviewHistory.length}`}
                </span>
                {isReviewingHistory && (
                  <button
                    type="button"
                    onClick={() => handleHistoryJumpTo(reviewHistory.length)}
                    className="inline-flex items-center gap-1 rounded-md bg-[#1f2e42] px-2 py-0.5 text-[11px] font-bold text-[#9fd0ff] transition hover:bg-[#273a54] hover:text-white"
                  >
                    <span>
                      {lang === 'ru'
                        ? 'К текущему'
                        : lang === 'uk'
                          ? 'До поточного'
                          : 'Back to live'}
                    </span>
                    <ChevronRight className="h-3 w-3 shrink-0" />
                  </button>
                )}
              </div>

              <div className="flex shrink-0 items-center gap-1">
                <button
                  type="button"
                  onClick={handleHistoryStepBack}
                  disabled={!canStepHistoryBack}
                  className="flex h-7 w-8 items-center justify-center rounded-lg bg-[#252b38] text-[#cbd5e1] transition hover:bg-[#31394a] hover:text-white disabled:opacity-35"
                  title={
                    lang === 'ru'
                      ? 'Ход назад (←)'
                      : lang === 'uk'
                        ? 'Хід назад (←)'
                        : 'Previous move (←)'
                  }
                  aria-label={
                    lang === 'ru'
                      ? 'Ход назад'
                      : lang === 'uk'
                        ? 'Хід назад'
                        : 'Previous move'
                  }
                >
                  <ChevronLeft className="h-4 w-4" strokeWidth={2.6} />
                </button>
                <button
                  type="button"
                  onClick={handleHistoryStepForward}
                  disabled={!canStepHistoryForward}
                  className="flex h-7 w-8 items-center justify-center rounded-lg bg-[#252b38] text-[#cbd5e1] transition hover:bg-[#31394a] hover:text-white disabled:opacity-35"
                  title={
                    lang === 'ru'
                      ? 'Ход вперёд (→)'
                      : lang === 'uk'
                        ? 'Хід уперед (→)'
                        : 'Next move (→)'
                  }
                  aria-label={
                    lang === 'ru'
                      ? 'Ход вперёд'
                      : lang === 'uk'
                        ? 'Хід уперед'
                        : 'Next move'
                  }
                >
                  <ChevronRight className="h-4 w-4" strokeWidth={2.6} />
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Bottom Action Buttons */}
        {status === 'complete' && mode === 'learn' ? (
          <div className="flex flex-col gap-2">
            {/* Primary full-width next step CTA — full branch title fits cleanly with zero squashing */}
            {stageParam === 'deviations' ? (
              nextDeviationVar ? (
                <button
                  type="button"
                  onClick={() => {
                    setSelectedVarId(nextDeviationVar.id);
                    setSearchParams({
                      opening: selectedFamilyId,
                      variation: nextDeviationVar.id,
                      side: playSide,
                      mode: 'learn',
                      stage: 'deviations',
                      trackVar: trackVarParam,
                      fromCourse: '1',
                    });
                  }}
                  className={`btn-tactile ${diffMeta.btnClass} flex w-full min-w-0 items-center justify-center gap-2 rounded-xl px-4 py-3.5 text-sm font-black`}
                >
                  <span className="truncate">
                    {lang === 'ru'
                      ? `Далее: ${localizeVariationName(nextDeviationVar.name, 'ru')}`
                      : lang === 'uk'
                        ? `Далі: ${localizeVariationName(nextDeviationVar.name, 'uk')}`
                        : `Next: ${nextDeviationVar.name}`}
                  </span>
                  <ArrowRight className="h-4.5 w-4.5 shrink-0" strokeWidth={2.8} />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => navigate(courseBackUrl)}
                  className={`btn-tactile ${diffMeta.btnClass} flex w-full min-w-0 items-center justify-center gap-2 rounded-xl px-4 py-3.5 text-sm font-black`}
                >
                  <BookOpen className="h-4.5 w-4.5 shrink-0" />
                  <span className="truncate">
                    {lang === 'ru'
                      ? 'Этап пройден · К курсу'
                      : lang === 'uk'
                        ? 'Етап пройдено · До курсу'
                        : 'Stage complete · Back to Course'}
                  </span>
                  <ArrowRight className="h-4.5 w-4.5 shrink-0" strokeWidth={2.8} />
                </button>
              )
            ) : stageParam === 'lines' && fromCourse && allLearnLinesCompleted ? (
              <button
                type="button"
                onClick={() => navigate(`${courseBackUrl}&launch=traps`)}
                className={`btn-tactile ${diffMeta.btnClass} flex w-full min-w-0 items-center justify-center gap-2 rounded-xl px-4 py-3.5 text-sm font-black`}
              >
                <span className="truncate">
                  {lang === 'ru'
                    ? 'К ловушкам и тактике'
                    : lang === 'uk'
                      ? 'До пасток і тактики'
                      : 'Next: Traps & Tactics'}
                </span>
                <ArrowRight className="h-4.5 w-4.5 shrink-0" strokeWidth={2.8} />
              </button>
            ) : (
              <button
                type="button"
                onClick={() => switchLearnLine(1)}
                className={`btn-tactile ${diffMeta.btnClass} flex w-full min-w-0 items-center justify-center gap-2 rounded-xl px-4 py-3.5 text-sm font-black`}
                title={nextTrainingLine ? nextTrainingLine.title[lang] : t.trainer.nextLine}
              >
                <span className="truncate">
                  {nextTrainingLine
                    ? `${lang === 'ru' ? 'Далее' : lang === 'uk' ? 'Далі' : 'Next'}: ${nextTrainingLine.title[lang]}`
                    : t.trainer.nextLine}
                </span>
                <ArrowRight className="h-4.5 w-4.5 shrink-0" strokeWidth={2.8} />
              </button>
            )}

            {/* Secondary calm utility row (Recall from memory / Back to course) */}
            {((lineUsedFullHintOrError && !recallPass && stageParam !== 'deviations' && !(stageParam === 'lines' && fromCourse && allLearnLinesCompleted)) || fromCourse) && (
              <div className="flex gap-2">
                {lineUsedFullHintOrError &&
                  !recallPass &&
                  stageParam !== 'deviations' &&
                  !(stageParam === 'lines' && fromCourse && allLearnLinesCompleted) && (
                    <button
                      type="button"
                      onClick={() => restartSession(true)}
                      className="btn-tactile btn-slate flex flex-1 items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-black whitespace-nowrap"
                    >
                      <Sparkles className="h-4 w-4 shrink-0 text-[#4aa3ff]" />
                      <span>{t.trainer.recallNow}</span>
                    </button>
                  )}
                {fromCourse && (
                  <button
                    type="button"
                    onClick={() => navigate(courseBackUrl)}
                    className={`btn-tactile btn-slate flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-black whitespace-nowrap ${
                      lineUsedFullHintOrError &&
                      !recallPass &&
                      stageParam !== 'deviations' &&
                      !(stageParam === 'lines' && fromCourse && allLearnLinesCompleted)
                        ? 'shrink-0'
                        : 'flex-1'
                    }`}
                  >
                    <BookOpen className="h-4 w-4 shrink-0" style={{ color: diffMeta.textColor }} />
                    <span>{lang === 'ru' ? 'К курсу' : lang === 'uk' ? 'До курсу' : 'Course'}</span>
                  </button>
                )}
              </div>
            )}
          </div>
        ) : (
        <div className="flex gap-2.5">
          {status === 'complete' ? (
            mode === 'sparring' ? (
              <>
                {fromCourse && (
                  <button
                    type="button"
                    onClick={() => navigate(courseBackUrl)}
                    className="btn-tactile btn-slate flex shrink-0 items-center justify-center gap-1.5 rounded-xl px-4 py-3.5 text-sm font-black whitespace-nowrap"
                  >
                    <BookOpen className="h-4 w-4 shrink-0" style={{ color: diffMeta.textColor }} />
                    <span>{lang === 'ru' ? 'К курсу' : lang === 'uk' ? 'До курсу' : 'Course'}</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => startSparringGame(family, playSide)}
                  className={`btn-tactile ${diffMeta.btnClass} flex min-w-0 flex-1 items-center justify-center gap-2 rounded-xl px-4 py-3.5 text-sm font-black`}
                >
                  <Swords className="h-4.5 w-4.5 shrink-0" />
                  <span className="truncate">{t.trainer.sparringNewGame}</span>
                </button>
              </>
            ) : (
              <>
                {fromCourse && (
                  <button
                    type="button"
                    onClick={() => navigate(courseBackUrl)}
                    className={`btn-tactile ${diffMeta.btnClass} flex min-w-0 flex-1 items-center justify-center gap-2 rounded-xl px-4 py-3.5 text-sm font-black`}
                  >
                    <BookOpen className="h-4.5 w-4.5 shrink-0" />
                    <span className="truncate">
                      {lang === 'ru' ? 'Вернуться к курсу' : lang === 'uk' ? 'Повернутись до курсу' : 'Back to Course'}
                    </span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => restartSession(false)}
                  className={`btn-tactile ${fromCourse ? 'btn-slate shrink-0 px-4' : `${diffMeta.btnClass} flex-1 px-4`} flex items-center justify-center gap-2 rounded-xl py-3.5 text-sm font-black whitespace-nowrap`}
                >
                  <RefreshCw className="h-4.5 w-4.5 shrink-0" />
                  <span>{t.trainer.restart}</span>
                </button>
              </>
            )
          ) : (
            <>
              {mode !== 'sparring' && (
                <button
                  type="button"
                  disabled={status !== 'turn' || hintLevel === 2 || demoPlaying}
                  onClick={handleProgressiveHint}
                  className="btn-tactile btn-slate flex min-w-0 flex-1 items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-black disabled:opacity-45"
                >
                  <Lightbulb className="h-4.5 w-4.5 shrink-0 text-[#f7c631]" />
                  <span className="inline-flex items-center gap-1.5 truncate">
                    {hintLevel === 0 ? (
                      t.trainer.hintPiece
                    ) : hintLevel === 1 ? (
                      t.trainer.hintMove
                    ) : (
                      <>
                        <span>{t.trainer.hint}:</span>
                        {expectedSan && (
                          <MoveTokenBadge san={expectedSan} side={playSide} theme="dark" />
                        )}
                      </>
                    )}
                  </span>
                </button>
              )}

              {mode === 'sparring' && (
                <button
                  type="button"
                  onClick={() => startSparringGame(family, playSide)}
                  className="btn-tactile btn-slate flex min-w-0 flex-1 items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-black"
                >
                  <RefreshCw className="h-4.5 w-4.5 shrink-0 text-[#26c2a3]" />
                  <span className="truncate">{t.trainer.sparringNewGame}</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => restartSession(false)}
                className="btn-tactile btn-slate flex h-12 w-12 shrink-0 items-center justify-center rounded-xl"
                title={t.trainer.restart}
              >
                <RefreshCw className="h-4.5 w-4.5" />
              </button>
            </>
          )}
        </div>
        )}

        {/* Footer stats */}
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
        {mode === 'sparring' && (
          <div className="flex items-center justify-between text-xs font-extrabold text-[#98a4b8]">
            <span>
              {t.trainer.sparringAccuracy}: {sparringAccuracy}%
            </span>
            <span>
              {sparringScores.length} / {SPARRING_PLAYER_MOVES_TARGET}
            </span>
          </div>
        )}
      </div>
    </div>
  );
}
