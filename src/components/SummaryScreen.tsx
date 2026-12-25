import { RotateCcw, Trophy, Clock, Target } from 'lucide-react';
import type { DifficultyTier, RoundResult, StoredStats } from '../types/game';
import { DIFFICULTY_CONFIGS } from '../data/categories';

interface SummaryScreenProps {
  difficulty: DifficultyTier;
  results: RoundResult[];
  totalScore: number;
  isNewBest: boolean;
  stats: StoredStats;
  onPlayAgain: (tier: DifficultyTier) => void;
  onBackToMenu: () => void;
}

export function SummaryScreen({
  difficulty,
  results,
  totalScore,
  isNewBest,
  stats,
  onPlayAgain,
  onBackToMenu,
}: SummaryScreenProps) {
  const solvedRounds = results.filter((r) => r.solved);
  const avgSolveTime =
    solvedRounds.length > 0
      ? solvedRounds.reduce((sum, r) => sum + (r.solveTimeSeconds ?? 0), 0) / solvedRounds.length
      : null;
  const cfg = DIFFICULTY_CONFIGS[difficulty];

  return (
    <div className="mx-auto max-w-[1240px] px-6 py-8 space-y-8">
      {/* Top Scoreboard Card */}
      <section className="paper-sheet rounded-xl border border-slate-200 p-6 md:p-8">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
          <div>
            <div className="flex items-center gap-2 text-xs font-medium text-slate-500">
              <span>Five-Round Match Complete</span>
              <span aria-hidden="true">·</span>
              <span>{cfg.label} Tier</span>
              {isNewBest && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-semibold text-emerald-700">New Personal Best</span>
                </>
              )}
            </div>
            <h1 className="font-display mt-2 text-3xl md:text-4xl font-bold tracking-tight text-slate-900">
              {solvedRounds.length === 5
                ? 'Clean sweep across all five sketches'
                : solvedRounds.length >= 3
                  ? 'Sharp ink under pressure'
                  : 'Tough lookalike pool — run it back'}
            </h1>
          </div>

          {/* Primary Actions */}
          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={onBackToMenu}
              className="px-4 py-2.5 rounded-lg border border-slate-200 bg-white text-sm font-medium text-slate-700 hover:bg-slate-50 hover:text-slate-900 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Change Settings
            </button>
            <button
              type="button"
              onClick={() => onPlayAgain(difficulty)}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-blue-700 text-sm font-semibold text-white hover:bg-blue-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              <span>Play Again</span>
            </button>
          </div>
        </div>

        {/* 4-Metric KPI Strip */}
        <div className="mt-6 grid grid-cols-2 lg:grid-cols-4 gap-4 border-t border-slate-100 pt-6">
          <div>
            <p className="text-xs text-slate-500 flex items-center gap-1.5">
              <Trophy className="w-3.5 h-3.5 text-slate-400" />
              <span>Total Score</span>
            </p>
            <p className="font-mono-tabular mt-1 text-2xl font-semibold text-slate-900">
              {totalScore.toLocaleString()} pts
            </p>
          </div>

          <div>
            <p className="text-xs text-slate-500 flex items-center gap-1.5">
              <Target className="w-3.5 h-3.5 text-slate-400" />
              <span>Sketches Recognized</span>
            </p>
            <p className="font-mono-tabular mt-1 text-2xl font-semibold text-slate-900">
              {solvedRounds.length} / {results.length}
            </p>
          </div>

          <div>
            <p className="text-xs text-slate-500 flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 text-slate-400" />
              <span>Avg Solve Time</span>
            </p>
            <p className="font-mono-tabular mt-1 text-2xl font-semibold text-slate-900">
              {avgSolveTime !== null ? `${avgSolveTime.toFixed(1)}s` : '—'}
            </p>
          </div>

          <div>
            <p className="text-xs text-slate-500">All-Time Best</p>
            <p className="font-mono-tabular mt-1 text-2xl font-semibold text-slate-900">
              {stats.bestScore.toLocaleString()} pts
            </p>
          </div>
        </div>
      </section>

      {/* Five-Round Sketch Gallery */}
      <section>
        <div className="flex flex-wrap items-baseline justify-between gap-2 mb-4">
          <h2 className="font-display text-xl font-bold text-slate-900">
            Round-by-Round Sketch Sheet
          </h2>
          <p className="text-xs text-slate-500">
            Jump straight into another tier:
            {(['easy', 'medium', 'hard'] as const).map((tier, idx) => (
              <span key={tier}>
                {idx === 0 ? ' ' : ' · '}
                <button
                  type="button"
                  onClick={() => onPlayAgain(tier)}
                  className={`font-medium hover:underline cursor-pointer ${
                    tier === difficulty ? 'text-blue-700 font-semibold' : 'text-slate-700'
                  }`}
                >
                  {DIFFICULTY_CONFIGS[tier].label}
                </button>
              </span>
            ))}
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
          {results.map((round) => (
            <article
              key={round.roundNumber}
              className="paper-sheet flex flex-col rounded-xl border border-slate-200 overflow-hidden"
            >
              {/* Ink Thumbnail */}
              <div className="relative aspect-[4/3] w-full bg-white border-b border-slate-100">
                {round.thumbnailDataUrl ? (
                  <img
                    src={round.thumbnailDataUrl}
                    alt={`Round ${round.roundNumber} sketch of ${round.target}`}
                    className="h-full w-full object-contain"
                  />
                ) : (
                  <div className="flex h-full w-full items-center justify-center text-xs text-slate-400">
                    Blank sheet
                  </div>
                )}
              </div>

              {/* Card Body */}
              <div className="flex flex-1 flex-col justify-between p-4 gap-3">
                <div>
                  <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                    <span className="font-mono-tabular">R{round.roundNumber}</span>
                    <span
                      className={`font-semibold ${
                        round.solved ? 'text-emerald-700' : 'text-slate-500'
                      }`}
                    >
                      {round.solved ? `+${round.scoreEarned} pts` : 'Time up'}
                    </span>
                  </div>
                  <h3 className="font-display mt-1 text-lg font-bold capitalize text-slate-900">
                    {round.target}
                  </h3>
                  <p className="text-xs text-slate-500 truncate">{round.clusterName}</p>
                </div>

                <div className="border-t border-slate-100 pt-2.5 text-xs text-slate-600 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-500">
                      {round.solved ? 'Solved in' : 'AI top read'}
                    </span>
                    <span className="font-mono-tabular font-medium text-slate-800">
                      {round.solved && round.solveTimeSeconds !== null
                        ? `${round.solveTimeSeconds.toFixed(1)}s`
                        : round.topAiGuess
                          ? `${round.topAiGuess} (${round.topAiConfidence}%)`
                          : 'No strokes'}
                    </span>
                  </div>
                  {round.solved && (
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-slate-500">Confidence</span>
                      <span className="font-mono-tabular font-medium text-emerald-700">
                        {round.peakConfidence}%
                      </span>
                    </div>
                  )}
                </div>
              </div>
            </article>
          ))}
        </div>
      </section>
    </div>
  );
}
