import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowRight, CheckCircle2, Clock, SkipForward, Volume2, VolumeX } from 'lucide-react';
import { DrawingCanvas, type DrawingCanvasHandle } from './components/DrawingCanvas';
import { BenchmarkLab } from './components/BenchmarkLab';
import { RankedReadoutPanel } from './components/RankedReadoutPanel';
import { TitleMenu } from './components/TitleMenu';
import { SummaryScreen } from './components/SummaryScreen';
import { CategoriesModal } from './components/CategoriesModal';
import { RulesModal } from './components/RulesModal';
import {
  buildCandidatePool,
  DIFFICULTY_CONFIGS,
  selectRoundTargets,
  type CategoryEntry,
} from './data/categories';
import type {
  DifficultyTier,
  GamePhase,
  RankedGuess,
  RoundResult,
  StoredStats,
} from './types/game';
import { soundFX } from './utils/sound';

const TOTAL_ROUNDS = 5;
const STATS_STORAGE_KEY = 'inksprint_stats_v1';
const DEBOUNCE_MS = 450;
const VICTORY_HOLD_MS = 2200;
const TIMEOUT_HOLD_MS = 1800;

const DEFAULT_STATS: StoredStats = {
  bestScore: 0,
  gamesPlayed: 0,
  totalSolved: 0,
  fastestSolveSeconds: null,
  soundEnabled: true,
};

function loadStats(): StoredStats {
  try {
    const raw = localStorage.getItem(STATS_STORAGE_KEY);
    if (!raw) return DEFAULT_STATS;
    const parsed = JSON.parse(raw) as Partial<StoredStats>;
    return {
      bestScore: typeof parsed.bestScore === 'number' ? parsed.bestScore : 0,
      gamesPlayed: typeof parsed.gamesPlayed === 'number' ? parsed.gamesPlayed : 0,
      totalSolved: typeof parsed.totalSolved === 'number' ? parsed.totalSolved : 0,
      fastestSolveSeconds:
        typeof parsed.fastestSolveSeconds === 'number' ? parsed.fastestSolveSeconds : null,
      soundEnabled: typeof parsed.soundEnabled === 'boolean' ? parsed.soundEnabled : true,
    };
  } catch {
    return DEFAULT_STATS;
  }
}

function saveStats(stats: StoredStats) {
  try {
    localStorage.setItem(STATS_STORAGE_KEY, JSON.stringify(stats));
  } catch {
    // Ignore storage quota errors
  }
}

export default function App() {
  const [phase, setPhase] = useState<GamePhase>('TITLE_MENU');
  const [difficulty, setDifficulty] = useState<DifficultyTier>('medium');
  const [stats, setStats] = useState<StoredStats>(() => {
    const loaded = loadStats();
    soundFX.setEnabled(loaded.soundEnabled);
    return loaded;
  });

  const [gatewayStatus, setGatewayStatus] = useState<{
    configured: boolean;
    model: string;
    gatewayHost: string;
  } | null>(null);

  const [showCategoriesModal, setShowCategoriesModal] = useState(false);
  const [showRulesModal, setShowRulesModal] = useState(false);
  const [benchmarkModels, setBenchmarkModels] = useState<string[]>([]);
  const [showBenchmark, setShowBenchmark] = useState(false);

  // Match state
  const [targets, setTargets] = useState<CategoryEntry[]>([]);
  const [roundIndex, setRoundIndex] = useState(0);
  const [candidatePool, setCandidatePool] = useState<string[]>([]);
  const [results, setResults] = useState<RoundResult[]>([]);
  const [isNewBest, setIsNewBest] = useState(false);

  // Active round state
  const [timeRemaining, setTimeRemaining] = useState(20);
  const [rankings, setRankings] = useState<RankedGuess[]>([]);
  const [observation, setObservation] = useState('');
  const [isJudging, setIsJudging] = useState(false);
  const [hasDrawn, setHasDrawn] = useState(false);
  const [judgeError, setJudgeError] = useState<string | null>(null);
  const [lastLatencyMs, setLastLatencyMs] = useState<number | null>(null);
  const [holdOutcome, setHoldOutcome] = useState<RoundResult | null>(null);

  // Refs for race-free timers & debounced snapshot judging
  const canvasRef = useRef<DrawingCanvasHandle | null>(null);
  const phaseRef = useRef<GamePhase>(phase);
  phaseRef.current = phase;

  const roundTokenRef = useRef(0);
  const roundStartMsRef = useRef(0);
  const debounceTimerRef = useRef<number | null>(null);
  const holdTimerRef = useRef<number | null>(null);
  const inFlightRef = useRef(false);
  const pendingSnapshotRef = useRef<string | null>(null);
  const latestRankingsRef = useRef<RankedGuess[]>([]);
  const peakTargetConfidenceRef = useRef(0);
  const lastUrgentBeepSecRef = useRef<number | null>(null);

  // Fetch server gateway readiness on mount
  useEffect(() => {
    let active = true;
    fetch('/api/status')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (active && data) {
          setGatewayStatus(data);
        }
      })
      .catch(() => {
        // Ignore network check failures on mount
      });
    fetch('/api/benchmark/status')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (active && data?.enabled === true && Array.isArray(data.models)) {
          const models = data.models.filter((model: unknown): model is string =>
            typeof model === 'string' && model.length > 0
          );
          setBenchmarkModels([...new Set<string>(models)]);
        }
      })
      .catch(() => {
        // Benchmark mode remains hidden when the opt-in endpoint is unavailable.
      });
    return () => {
      active = false;
    };
  }, []);

  const clearPendingTimers = useCallback(() => {
    if (debounceTimerRef.current !== null) {
      window.clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }
    if (holdTimerRef.current !== null) {
      window.clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
    pendingSnapshotRef.current = null;
  }, []);

  useEffect(() => {
    return () => clearPendingTimers();
  }, [clearPendingTimers]);

  const toggleSound = () => {
    setStats((prev) => {
      const next = { ...prev, soundEnabled: !prev.soundEnabled };
      soundFX.setEnabled(next.soundEnabled);
      saveStats(next);
      return next;
    });
  };

  const finalizeMatch = useCallback(
    (finalResults: RoundResult[]) => {
      const totalScore = finalResults.reduce((acc, r) => acc + r.scoreEarned, 0);
      const solvedList = finalResults.filter((r) => r.solved);
      const bestRunTime = solvedList.reduce<number | null>((best, r) => {
        if (r.solveTimeSeconds === null) return best;
        return best === null ? r.solveTimeSeconds : Math.min(best, r.solveTimeSeconds);
      }, null);

      setStats((prev) => {
        const beatBest = totalScore > 0 && totalScore > prev.bestScore;
        setIsNewBest(beatBest);
        const next: StoredStats = {
          ...prev,
          bestScore: Math.max(prev.bestScore, totalScore),
          gamesPlayed: prev.gamesPlayed + 1,
          totalSolved: prev.totalSolved + solvedList.length,
          fastestSolveSeconds:
            bestRunTime === null
              ? prev.fastestSolveSeconds
              : prev.fastestSolveSeconds === null
                ? bestRunTime
                : Math.min(prev.fastestSolveSeconds, bestRunTime),
        };
        saveStats(next);
        return next;
      });
      setPhase('GAME_OVER');
    },
    []
  );

  const setupRound = useCallback(
    (
      roundIdx: number,
      targetList: CategoryEntry[],
      tier: DifficultyTier
    ) => {
      clearPendingTimers();
      roundTokenRef.current += 1;
      inFlightRef.current = false;
      latestRankingsRef.current = [];
      peakTargetConfidenceRef.current = 0;
      lastUrgentBeepSecRef.current = null;

      const targetEntry = targetList[roundIdx];
      const pool = buildCandidatePool(targetEntry.label, tier);
      const cfg = DIFFICULTY_CONFIGS[tier];

      setRoundIndex(roundIdx);
      setCandidatePool(pool);
      setTimeRemaining(cfg.roundSeconds);
      setRankings([]);
      setObservation('');
      setIsJudging(false);
      setHasDrawn(false);
      setJudgeError(null);
      setLastLatencyMs(null);
      setHoldOutcome(null);
      roundStartMsRef.current = performance.now();
      setPhase('PLAYING');
      soundFX.playRoundStart();
    },
    [clearPendingTimers]
  );

  const startNewGame = useCallback(
    (overrideTier?: DifficultyTier) => {
      const chosenTier = overrideTier ?? difficulty;
      if (overrideTier) {
        setDifficulty(overrideTier);
      }
      const pickedTargets = selectRoundTargets(TOTAL_ROUNDS);
      setTargets(pickedTargets);
      setResults([]);
      setIsNewBest(false);
      setupRound(0, pickedTargets, chosenTier);
    },
    [difficulty, setupRound]
  );

  const advanceAfterHold = useCallback(
    (nextResults: RoundResult[], currentRoundIdx: number) => {
      if (holdTimerRef.current !== null) {
        window.clearTimeout(holdTimerRef.current);
        holdTimerRef.current = null;
      }
      if (currentRoundIdx + 1 >= TOTAL_ROUNDS) {
        finalizeMatch(nextResults);
      } else {
        setupRound(currentRoundIdx + 1, targets, difficulty);
      }
    },
    [difficulty, finalizeMatch, setupRound, targets]
  );

  const concludeRound = useCallback(
    (params: {
      solved: boolean;
      solveTimeSeconds: number | null;
      confidence: number;
      topGuess: RankedGuess | null;
    }) => {
      if (phaseRef.current !== 'PLAYING') return;

      clearPendingTimers();
      roundTokenRef.current += 1; // Cancel any in-flight responses
      phaseRef.current = 'ROUND_HOLD';
      setPhase('ROUND_HOLD');
      setIsJudging(false);

      const targetEntry = targets[roundIndex];
      const cfg = DIFFICULTY_CONFIGS[difficulty];
      const remainingAtSolve =
        params.solveTimeSeconds !== null
          ? Math.max(0, cfg.roundSeconds - params.solveTimeSeconds)
          : 0;

      const scoreEarned = params.solved
        ? Math.round(
            (500 + remainingAtSolve * 28 + params.confidence * 2) * cfg.scoreMultiplier
          )
        : 0;

      const thumbnailDataUrl = canvasRef.current?.captureSnapshot(320) || '';
      const roundRecord: RoundResult = {
        roundNumber: roundIndex + 1,
        target: targetEntry.label,
        clusterName: targetEntry.clusterName,
        solved: params.solved,
        solveTimeSeconds: params.solveTimeSeconds,
        peakConfidence: Math.max(peakTargetConfidenceRef.current, params.confidence),
        topAiGuess: params.topGuess?.category ?? null,
        topAiConfidence: params.topGuess?.confidence ?? 0,
        scoreEarned,
        thumbnailDataUrl,
        candidatePool,
      };

      const updatedResults = [...results, roundRecord];
      setResults(updatedResults);
      setHoldOutcome(roundRecord);

      if (params.solved) {
        soundFX.playVictoryChime();
      } else {
        soundFX.playTimeUp();
      }

      const holdMs = params.solved ? VICTORY_HOLD_MS : TIMEOUT_HOLD_MS;
      holdTimerRef.current = window.setTimeout(() => {
        advanceAfterHold(updatedResults, roundIndex);
      }, holdMs);
    },
    [
      advanceAfterHold,
      candidatePool,
      clearPendingTimers,
      difficulty,
      results,
      roundIndex,
      targets,
    ]
  );

  // Smooth countdown timer during active play
  useEffect(() => {
    if (phase !== 'PLAYING') return;

    const cfg = DIFFICULTY_CONFIGS[difficulty];
    let frameId = 0;

    const tick = () => {
      if (phaseRef.current !== 'PLAYING') return;
      const elapsedSec = (performance.now() - roundStartMsRef.current) / 1000;
      const left = Math.max(0, cfg.roundSeconds - elapsedSec);
      setTimeRemaining(left);

      const ceilSec = Math.ceil(left);
      if (ceilSec > 0 && ceilSec <= 3 && lastUrgentBeepSecRef.current !== ceilSec) {
        lastUrgentBeepSecRef.current = ceilSec;
        soundFX.playTickUrgent();
      }

      if (left <= 0) {
        concludeRound({
          solved: false,
          solveTimeSeconds: null,
          confidence: 0,
          topGuess: latestRankingsRef.current[0] ?? null,
        });
        return;
      }

      frameId = window.requestAnimationFrame(tick);
    };

    frameId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(frameId);
  }, [concludeRound, difficulty, phase, roundIndex]);

  // Execute snapshot judgment against /api/judge
  const evaluateSnapshot = useCallback(
    async (imageDataUrl: string) => {
      if (phaseRef.current !== 'PLAYING' || !imageDataUrl) return;
      const activeTarget = targets[roundIndex];
      if (!activeTarget) return;

      if (inFlightRef.current) {
        pendingSnapshotRef.current = imageDataUrl;
        return;
      }

      const token = roundTokenRef.current;
      inFlightRef.current = true;
      setIsJudging(true);

      try {
        const res = await fetch('/api/judge', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            imageDataUrl,
            candidates: candidatePool,
            difficulty,
          }),
        });

        const data = (await res.json()) as {
          rankings?: RankedGuess[];
          note?: string;
          latencyMs?: number;
          error?: string;
        };

        if (roundTokenRef.current !== token || phaseRef.current !== 'PLAYING') {
          return;
        }

        if (!res.ok) {
          setJudgeError(data.error || 'Could not reach judging gateway.');
          return;
        }

        setJudgeError(null);
        const nextRankings = Array.isArray(data.rankings) ? data.rankings : [];
        latestRankingsRef.current = nextRankings;
        setRankings(nextRankings);
        setObservation(data.note || '');
        if (typeof data.latencyMs === 'number') {
          setLastLatencyMs(data.latencyMs);
        }

        const targetMatch = nextRankings.find(
          (r) => r.category.toLowerCase() === activeTarget.label.toLowerCase()
        );
        if (targetMatch) {
          peakTargetConfidenceRef.current = Math.max(
            peakTargetConfidenceRef.current,
            targetMatch.confidence
          );
        }

        const cfg = DIFFICULTY_CONFIGS[difficulty];
        const top = nextRankings[0];
        if (
          top &&
          top.category.toLowerCase() === activeTarget.label.toLowerCase() &&
          top.confidence >= cfg.winThreshold
        ) {
          const solveTime = Math.min(
            cfg.roundSeconds,
            Math.max(0.4, (performance.now() - roundStartMsRef.current) / 1000)
          );
          concludeRound({
            solved: true,
            solveTimeSeconds: solveTime,
            confidence: top.confidence,
            topGuess: top,
          });
          return;
        }
      } catch {
        if (roundTokenRef.current === token && phaseRef.current === 'PLAYING') {
          setJudgeError('Network delay contacting AI gateway.');
        }
      } finally {
        inFlightRef.current = false;
        if (roundTokenRef.current === token && phaseRef.current === 'PLAYING') {
          setIsJudging(false);
          const queued = pendingSnapshotRef.current;
          if (queued) {
            pendingSnapshotRef.current = null;
            void evaluateSnapshot(queued);
          }
        }
      }
    },
    [candidatePool, concludeRound, difficulty, roundIndex, targets]
  );

  const handleStrokeActivity = useCallback(
    (_strokeCount: number, snapshotDataUrl: string) => {
      if (phaseRef.current !== 'PLAYING') return;
      setHasDrawn(true);
      pendingSnapshotRef.current = snapshotDataUrl;

      if (debounceTimerRef.current !== null) {
        window.clearTimeout(debounceTimerRef.current);
      }

      debounceTimerRef.current = window.setTimeout(() => {
        debounceTimerRef.current = null;
        const snap = pendingSnapshotRef.current;
        if (snap && !inFlightRef.current) {
          pendingSnapshotRef.current = null;
          void evaluateSnapshot(snap);
        }
      }, DEBOUNCE_MS);
    },
    [evaluateSnapshot]
  );

  const handleCanvasClear = useCallback(() => {
    setHasDrawn(false);
    setRankings([]);
    setObservation('');
    latestRankingsRef.current = [];
    pendingSnapshotRef.current = null;
    if (debounceTimerRef.current !== null) {
      window.clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }
  }, []);

  const handleQuitToMenu = () => {
    clearPendingTimers();
    roundTokenRef.current += 1;
    inFlightRef.current = false;
    setPhase('TITLE_MENU');
  };

  const currentTarget = targets[roundIndex];
  const cfg = DIFFICULTY_CONFIGS[difficulty];
  const timerRatio = Math.max(0, Math.min(1, timeRemaining / cfg.roundSeconds));
  const isLowTime = timeRemaining <= 5;
  const totalRunningScore = results.reduce((sum, r) => sum + r.scoreEarned, 0);

  if (showBenchmark && benchmarkModels.length > 0) {
    return <BenchmarkLab models={benchmarkModels} onBack={() => setShowBenchmark(false)} />;
  }

  return (
    <div className="drafting-surface min-h-screen flex flex-col">
      {/* 3-Zone Top Bar Contract */}
      <header className="border-b border-slate-200/80 bg-white/90 backdrop-blur-xs">
        <div className="mx-auto flex h-16 max-w-[1240px] items-center justify-between gap-8 px-6">
          {/* Zone 1: Brand Wordmark */}
          <button
            type="button"
            onClick={handleQuitToMenu}
            className="font-display text-xl font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 cursor-pointer"
          >
            InkSprint
          </button>

          {/* Zone 2: Clean Text Nav Links */}
          <nav className="hidden sm:flex items-center gap-6 text-sm font-medium text-slate-600">
            <button
              type="button"
              onClick={() => setShowRulesModal(true)}
              className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              How to Play
            </button>
            <button
              type="button"
              onClick={() => setShowCategoriesModal(true)}
              className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              255 Categories
            </button>
            <button
              type="button"
              onClick={toggleSound}
              className="inline-flex items-center gap-1.5 hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {stats.soundEnabled ? (
                <>
                  <Volume2 className="w-3.5 h-3.5" />
                  <span>Sound On</span>
                </>
              ) : (
                <>
                  <VolumeX className="w-3.5 h-3.5" />
                  <span>Muted</span>
                </>
              )}
            </button>
          </nav>

          {/* Zone 3: Single Primary Action */}
          <div className="flex items-center gap-3 shrink-0">
            {phase === 'TITLE_MENU' ? (
              <button
                type="button"
                onClick={() => startNewGame()}
                className="px-4 py-2 rounded-lg bg-slate-900 text-xs font-semibold text-white hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Start Match
              </button>
            ) : phase === 'GAME_OVER' ? (
              <button
                type="button"
                onClick={() => startNewGame()}
                className="px-4 py-2 rounded-lg bg-blue-700 text-xs font-semibold text-white hover:bg-blue-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Play Again
              </button>
            ) : (
              <button
                type="button"
                onClick={handleQuitToMenu}
                className="px-4 py-2 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 hover:text-slate-900 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                End Match
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1">
        {phase === 'TITLE_MENU' && (
          <>
            <TitleMenu
              difficulty={difficulty}
              onSelectDifficulty={setDifficulty}
              onStartGame={() => startNewGame()}
              onOpenCategories={() => setShowCategoriesModal(true)}
              stats={stats}
              gatewayStatus={gatewayStatus}
            />
            {benchmarkModels.length > 0 && (
              <div className="mx-auto max-w-[1240px] px-6 pb-8 flex justify-end">
                <button
                  type="button"
                  onClick={() => setShowBenchmark(true)}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-slate-200 bg-white text-sm font-semibold text-slate-700 hover:bg-slate-50 hover:text-slate-900 cursor-pointer"
                >
                  Benchmark Lab
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            )}
          </>
        )}

        {(phase === 'PLAYING' || phase === 'ROUND_HOLD') && currentTarget && (
          <div className="mx-auto max-w-[1240px] px-6 py-6 space-y-5">
            {/* Prompt & Clock HUD Strip */}
            <section className="paper-sheet rounded-xl border border-slate-200 px-5 py-4">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2 text-xs text-slate-500">
                    <span className="font-mono-tabular font-semibold text-slate-700">
                      Round {roundIndex + 1} / {TOTAL_ROUNDS}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{cfg.label} Tier</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono-tabular">{totalRunningScore} pts</span>
                  </div>
                  <div className="mt-1 flex items-baseline gap-2.5">
                    <span className="text-sm font-medium text-slate-500">Draw:</span>
                    <h1 className="font-display text-2xl md:text-3xl font-bold capitalize tracking-tight text-slate-900">
                      {currentTarget.label}
                    </h1>
                  </div>
                </div>

                {/* Right HUD: Countdown & Skip */}
                <div className="flex items-center gap-4">
                  <div className="text-right">
                    <div
                      className={`font-mono-tabular flex items-center justify-end gap-1.5 text-2xl font-semibold ${
                        phase === 'ROUND_HOLD'
                          ? 'text-slate-500'
                          : isLowTime
                            ? 'text-amber-700'
                            : 'text-slate-900'
                      }`}
                    >
                      <Clock className="w-4 h-4" />
                      <span>{timeRemaining.toFixed(1)}s</span>
                    </div>
                    <p className="text-[11px] font-medium text-slate-500">
                      {phase === 'ROUND_HOLD'
                        ? holdOutcome?.solved
                          ? 'Clock stopped'
                          : 'Round complete'
                        : isLowTime
                          ? 'Hurry — finish key detail'
                          : `${cfg.winThreshold}% at #1 wins`}
                    </p>
                  </div>

                  {phase === 'PLAYING' && (
                    <button
                      type="button"
                      onClick={() => {
                        soundFX.playActionClick();
                        concludeRound({
                          solved: false,
                          solveTimeSeconds: null,
                          confidence: 0,
                          topGuess: latestRankingsRef.current[0] ?? null,
                        });
                      }}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50 hover:text-slate-900 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <SkipForward className="w-3.5 h-3.5" />
                      <span>Skip</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Clean Progress Bar */}
              <div className="mt-3 h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                <div
                  className={`h-full transition-all duration-100 ${
                    isLowTime ? 'bg-amber-600' : 'bg-blue-700'
                  }`}
                  style={{ width: `${timerRatio * 100}%` }}
                />
              </div>
            </section>

            {/* 2-Column Workspace: Paper Canvas (Left) + Ranked Confidence Readout (Right) */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              <div className="lg:col-span-7">
                <DrawingCanvas
                  ref={canvasRef}
                  disabled={phase !== 'PLAYING'}
                  roundKey={roundIndex}
                  onStrokeActivity={handleStrokeActivity}
                  onClear={handleCanvasClear}
                  overlay={
                    phase === 'ROUND_HOLD' && holdOutcome ? (
                      <div className="absolute inset-0 z-30 flex flex-col items-center justify-center bg-white/75 backdrop-blur-[1px] p-6 text-center">
                        <div
                          className={`animate-stamp rounded-xl border-2 px-6 py-4 shadow-sm bg-white ${
                            holdOutcome.solved
                              ? 'border-emerald-600 text-emerald-900'
                              : 'border-slate-400 text-slate-800'
                          }`}
                        >
                          <div className="flex items-center justify-center gap-2 text-xs font-semibold tracking-wide">
                            {holdOutcome.solved ? (
                              <>
                                <CheckCircle2 className="w-4 h-4 text-emerald-700" />
                                <span className="text-emerald-700">Recognized</span>
                              </>
                            ) : (
                              <span className="text-slate-600">Time Up</span>
                            )}
                          </div>

                          <p className="font-display mt-1 text-2xl font-bold capitalize">
                            {holdOutcome.target}
                          </p>

                          <p className="font-mono-tabular mt-1 text-xs text-slate-600">
                            {holdOutcome.solved && holdOutcome.solveTimeSeconds !== null
                              ? `+${holdOutcome.scoreEarned} pts · ${holdOutcome.solveTimeSeconds.toFixed(1)}s · ${holdOutcome.peakConfidence}%`
                              : holdOutcome.topAiGuess
                                ? `Closest read: ${holdOutcome.topAiGuess} (${holdOutcome.topAiConfidence}%)`
                                : 'No strokes recorded'}
                          </p>
                        </div>

                        <button
                          type="button"
                          onClick={() => advanceAfterHold(results, roundIndex)}
                          className="mt-5 inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-slate-900 text-xs font-semibold text-white hover:bg-slate-800 transition-colors cursor-pointer"
                        >
                          <span>
                            {roundIndex + 1 >= TOTAL_ROUNDS ? 'View 5-Round Summary' : 'Next Round'}
                          </span>
                          <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ) : null
                  }
                />
              </div>

              <div className="lg:col-span-5">
                <RankedReadoutPanel
                  target={currentTarget.label}
                  difficulty={difficulty}
                  candidatePool={candidatePool}
                  rankings={rankings}
                  observation={observation}
                  isJudging={isJudging}
                  hasDrawn={hasDrawn}
                  solved={Boolean(holdOutcome?.solved)}
                  errorMessage={judgeError}
                  lastLatencyMs={lastLatencyMs}
                />
              </div>
            </div>
          </div>
        )}

        {phase === 'GAME_OVER' && (
          <SummaryScreen
            difficulty={difficulty}
            results={results}
            totalScore={totalRunningScore}
            isNewBest={isNewBest}
            stats={stats}
            onPlayAgain={(tier) => startNewGame(tier)}
            onBackToMenu={handleQuitToMenu}
          />
        )}
      </main>

      <CategoriesModal
        open={showCategoriesModal}
        onClose={() => setShowCategoriesModal(false)}
      />
      <RulesModal
        open={showRulesModal}
        onClose={() => setShowRulesModal(false)}
      />
    </div>
  );
}
