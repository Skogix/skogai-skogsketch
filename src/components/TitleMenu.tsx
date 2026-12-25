import { ArrowRight, BookOpen, Check, Clock, Layers } from 'lucide-react';
import type { DifficultyTier, StoredStats } from '../types/game';
import {
  DIFFICULTY_CONFIGS,
  LOOKALIKE_CLUSTERS,
  TOTAL_CATEGORY_COUNT,
} from '../data/categories';

interface TitleMenuProps {
  difficulty: DifficultyTier;
  onSelectDifficulty: (tier: DifficultyTier) => void;
  onStartGame: () => void;
  onOpenCategories: () => void;
  stats: StoredStats;
  gatewayStatus: {
    configured: boolean;
    model: string;
    gatewayHost: string;
  } | null;
}

export function TitleMenu({
  difficulty,
  onSelectDifficulty,
  onStartGame,
  onOpenCategories,
  stats,
  gatewayStatus,
}: TitleMenuProps) {
  const sampleCluster = LOOKALIKE_CLUSTERS[1]; // Cups, Bowls & Vessels

  return (
    <div className="mx-auto max-w-[1240px] px-6 py-8 md:py-12">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
        {/* Left Dominant Action & Rules Card */}
        <section className="lg:col-span-7 paper-sheet rounded-xl border border-slate-200 p-6 md:p-8 flex flex-col justify-between gap-8">
          <div>
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
              <span>5 Rounds</span>
              <span aria-hidden="true">·</span>
              <span>{TOTAL_CATEGORY_COUNT} Lookalike Categories</span>
              <span aria-hidden="true">·</span>
              <span>Live AI Stroke Judging</span>
            </div>

            <h1 className="font-display mt-3 text-4xl md:text-5xl font-bold tracking-tight text-slate-900 leading-[1.08] max-w-xl [text-wrap:balance]">
              Beat the clock before the lookalikes fool the eye.
            </h1>

            <p className="mt-4 text-base text-slate-600 leading-relaxed max-w-xl">
              Sketch five prompts in crisp black ink while the vision model evaluates your strokes in real time. Higher tiers tighten the candidate pool to near-identical silhouettes so every defining detail counts.
            </p>

            {/* Difficulty Segmented Tier Picker */}
            <div className="mt-8">
              <div className="flex items-center justify-between gap-2 mb-2.5">
                <label className="text-xs font-semibold text-slate-700">
                  Select Difficulty Tier
                </label>
                <span className="text-xs text-slate-500">
                  Tightens visual lookalike pool &amp; clock
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                {(['easy', 'medium', 'hard'] as const).map((tier) => {
                  const cfg = DIFFICULTY_CONFIGS[tier];
                  const active = difficulty === tier;
                  return (
                    <button
                      key={tier}
                      type="button"
                      onClick={() => onSelectDifficulty(tier)}
                      className={`text-left rounded-lg border p-3.5 transition-colors cursor-pointer ${
                        active
                          ? 'border-blue-700 bg-blue-50/60'
                          : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/70'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`text-sm font-semibold ${
                            active ? 'text-blue-900' : 'text-slate-900'
                          }`}
                        >
                          {cfg.label}
                        </span>
                        {active && <Check className="w-4 h-4 text-blue-700 shrink-0" />}
                      </div>
                      <p className="font-mono-tabular mt-1.5 text-xs text-slate-600">
                        {cfg.roundSeconds}s · {cfg.winThreshold}% goal
                      </p>
                      <p className="mt-1 text-xs text-slate-500">
                        {cfg.sameClusterCount} close lookalikes
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Primary Start Action */}
          <div className="flex flex-wrap items-center justify-between gap-4 border-t border-slate-100 pt-6">
            <div className="text-xs text-slate-500">
              {gatewayStatus && !gatewayStatus.configured ? (
                <span className="text-amber-800 font-medium">
                  Server missing LITELLM_API_KEY in Secrets — configure before playing live.
                </span>
              ) : (
                <span>{DIFFICULTY_CONFIGS[difficulty].description}</span>
              )}
            </div>

            <button
              type="button"
              onClick={onStartGame}
              className="inline-flex items-center gap-2 px-6 py-3 rounded-lg bg-blue-700 text-sm font-semibold text-white hover:bg-blue-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span>Start 5-Round Match</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </section>

        {/* Right Dossier: Personal Records + Lookalike Mechanic Preview */}
        <aside className="lg:col-span-5 flex flex-col gap-6">
          {/* Personal Best Stats */}
          <div className="paper-sheet rounded-xl border border-slate-200 p-6">
            <h2 className="text-sm font-semibold text-slate-900">Your Studio Record</h2>
            <div className="mt-4 grid grid-cols-3 gap-4 border-t border-slate-100 pt-4">
              <div>
                <p className="text-xs text-slate-500">Best Score</p>
                <p className="font-mono-tabular mt-1 text-xl font-semibold text-slate-900">
                  {stats.bestScore > 0 ? stats.bestScore.toLocaleString() : '—'}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Fastest Solve</p>
                <p className="font-mono-tabular mt-1 text-xl font-semibold text-slate-900">
                  {stats.fastestSolveSeconds !== null
                    ? `${stats.fastestSolveSeconds.toFixed(1)}s`
                    : '—'}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Matches</p>
                <p className="font-mono-tabular mt-1 text-xl font-semibold text-slate-900">
                  {stats.gamesPlayed}
                </p>
              </div>
            </div>
          </div>

          {/* Lookalike Cluster Illustration */}
          <div className="paper-sheet rounded-xl border border-slate-200 p-6 flex-1 flex flex-col justify-between gap-4">
            <div>
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
                  <Layers className="w-4 h-4 text-slate-500" />
                  <span>Why Lookalikes Matter</span>
                </h2>
                <span className="font-mono-tabular text-xs text-slate-500">
                  {LOOKALIKE_CLUSTERS.length} families
                </span>
              </div>
              <p className="mt-2 text-xs text-slate-600 leading-relaxed">
                On Hard, a prompt like <strong className="text-slate-900">Wine Glass</strong> competes directly against its silhouette neighbors:
              </p>
              <p className="mt-3 rounded-lg bg-slate-50 border border-slate-100 p-3 text-xs leading-relaxed text-slate-700">
                {sampleCluster.items.join(' · ')}
              </p>
            </div>

            <div className="flex items-center justify-between gap-3 border-t border-slate-100 pt-4 text-xs">
              <span className="text-slate-500 flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5" />
                <span>Speed + confidence earn bonus points</span>
              </span>
              <button
                type="button"
                onClick={onOpenCategories}
                className="inline-flex items-center gap-1.5 font-semibold text-blue-700 hover:text-blue-800 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <BookOpen className="w-3.5 h-3.5" />
                <span>Browse 255</span>
              </button>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
