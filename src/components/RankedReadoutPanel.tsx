import { CheckCircle2, AlertTriangle, Eye } from 'lucide-react';
import type { DifficultyTier, RankedGuess } from '../types/game';
import { DIFFICULTY_CONFIGS } from '../data/categories';

interface RankedReadoutPanelProps {
  target: string;
  difficulty: DifficultyTier;
  candidatePool: string[];
  rankings: RankedGuess[];
  observation: string;
  isJudging: boolean;
  hasDrawn: boolean;
  solved: boolean;
  errorMessage: string | null;
  lastLatencyMs: number | null;
}

export function RankedReadoutPanel({
  target,
  difficulty,
  candidatePool,
  rankings,
  observation,
  isJudging,
  hasDrawn,
  solved,
  errorMessage,
  lastLatencyMs,
}: RankedReadoutPanelProps) {
  const cfg = DIFFICULTY_CONFIGS[difficulty];
  const topGuess = rankings[0] ?? null;

  return (
    <div className="paper-sheet flex flex-col gap-5 rounded-xl border border-slate-200 p-5 h-full">
      {/* Header status */}
      <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-4">
        <div>
          <h2 className="text-sm font-semibold text-slate-900">Live AI Confidence</h2>
          <p className="mt-1 text-xs text-slate-500">
            {solved
              ? 'Target locked in above threshold'
              : isJudging
                ? 'Evaluating latest ink snapshot...'
                : hasDrawn
                  ? observation || 'Ranking closest visual lookalikes'
                  : 'Start sketching to trigger live judging'}
          </p>
        </div>

        <div className="flex items-center gap-1.5 text-xs font-medium text-slate-500 whitespace-nowrap shrink-0">
          {solved ? (
            <span className="inline-flex items-center gap-1 text-emerald-700 font-semibold">
              <CheckCircle2 className="w-3.5 h-3.5" />
              Matched
            </span>
          ) : isJudging ? (
            <span className="inline-flex items-center gap-1 text-blue-700">
              <Eye className="w-3.5 h-3.5" />
              Reading
            </span>
          ) : lastLatencyMs !== null ? (
            <span className="font-mono-tabular text-slate-400">{(lastLatencyMs / 1000).toFixed(1)}s</span>
          ) : (
            <span className="font-mono-tabular text-slate-400">{cfg.winThreshold}% goal</span>
          )}
        </div>
      </div>

      {/* Error notice if server key is missing or gateway fails */}
      {errorMessage && (
        <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900 flex items-start gap-2">
          <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
          <span>{errorMessage}</span>
        </div>
      )}

      {/* Ranked confidence bars */}
      <div className="flex flex-col gap-2.5 flex-1">
        {rankings.length === 0 ? (
          <div className="flex flex-col justify-center items-center text-center py-8 px-4 rounded-lg bg-slate-50 border border-dashed border-slate-200">
            <p className="text-sm font-medium text-slate-600">
              {hasDrawn ? 'Waiting for first readout...' : 'No strokes yet'}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Draw clearly to beat the {cfg.winThreshold}% threshold at rank #1.
            </p>
          </div>
        ) : (
          rankings.map((item, idx) => {
            const isTarget = item.category.toLowerCase() === target.toLowerCase();
            const isWinner = isTarget && idx === 0 && item.confidence >= cfg.winThreshold;

            return (
              <div
                key={item.category}
                className={`rounded-lg border px-3 py-2.5 transition-colors ${
                  isWinner
                    ? 'border-emerald-300 bg-emerald-50/70'
                    : isTarget
                      ? 'border-blue-200 bg-blue-50/50'
                      : 'border-slate-100 bg-slate-50/60'
                }`}
              >
                <div className="flex items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="font-mono-tabular font-semibold text-slate-400 w-5 shrink-0">
                      #{idx + 1}
                    </span>
                    <span
                      className={`font-semibold capitalize truncate ${
                        isWinner
                          ? 'text-emerald-900'
                          : isTarget
                            ? 'text-blue-900'
                            : 'text-slate-800'
                      }`}
                    >
                      {item.category}
                    </span>
                    {isTarget && (
                      <span
                        className={`text-[11px] font-medium whitespace-nowrap shrink-0 ${
                          isWinner ? 'text-emerald-700' : 'text-blue-700'
                        }`}
                      >
                        · Target
                      </span>
                    )}
                  </div>

                  <span
                    className={`font-mono-tabular font-semibold shrink-0 ${
                      isWinner
                        ? 'text-emerald-700'
                        : isTarget
                          ? 'text-blue-700'
                          : 'text-slate-700'
                    }`}
                  >
                    {item.confidence}%
                  </span>
                </div>

                {/* Confidence bar */}
                <div className="mt-2 h-1.5 w-full rounded-full bg-slate-200/80 overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-200 ${
                      isWinner
                        ? 'bg-emerald-600'
                        : isTarget
                          ? 'bg-blue-600'
                          : idx === 0
                            ? 'bg-slate-700'
                            : 'bg-slate-400'
                    }`}
                    style={{ width: `${Math.max(4, Math.min(100, item.confidence))}%` }}
                  />
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Candidate Lookalike Pool reference */}
      <div className="border-t border-slate-100 pt-4">
        <div className="flex items-center justify-between gap-2 text-xs text-slate-500 mb-2">
          <span className="font-medium text-slate-700">
            Active Lookalike Pool ({candidatePool.length})
          </span>
          <span>
            {cfg.label} · {cfg.winThreshold}% to win
          </span>
        </div>
        <p className="text-xs leading-relaxed text-slate-500">
          {candidatePool.map((item, i) => {
            const isTop = topGuess?.category === item;
            return (
              <span key={item}>
                {i > 0 && <span className="text-slate-300"> · </span>}
                <span className={isTop ? 'font-semibold text-slate-800' : undefined}>{item}</span>
              </span>
            );
          })}
        </p>
      </div>
    </div>
  );
}
