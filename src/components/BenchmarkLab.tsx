import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Download } from 'lucide-react';
import { DrawingCanvas, type DrawingCanvasHandle } from './DrawingCanvas';
import { buildCandidatePool, LOOKALIKE_CLUSTERS } from '../data/categories';
import type { DifficultyTier, RankedGuess } from '../types/game';

interface BenchmarkLabProps {
  models: string[];
  onBack: () => void;
}

interface BenchmarkAttempt {
  requestedModel: string;
  model: string;
  trial: number;
  warmup: boolean;
  rankings: RankedGuess[];
  validResponse: boolean;
  correct: boolean;
  latencyMs: number | null;
  clientElapsedMs: number;
  inputTokens: number | null;
  outputTokens: number | null;
  error?: string;
}

interface BenchmarkSession {
  schemaVersion: 1;
  startedAt: string;
  finishedAt?: string;
  status: 'running' | 'completed' | 'stopped';
  target: string;
  candidates: string[];
  difficulty: DifficultyTier;
  imageDataUrl: string;
  models: string[];
  trialsPerModel: number;
  warmupPerModel: boolean;
  results: BenchmarkAttempt[];
}

function parseCandidates(text: string, target: string): { candidates: string[]; error: string | null } {
  const candidates = text.split(/[,\n]+/).map((part) => part.trim()).filter(Boolean);
  const normalized = candidates.map((label) => label.toLowerCase());
  let error: string | null = null;
  if (candidates.length < 2 || candidates.length > 30) {
    error = 'Enter 2–30 candidates.';
  } else if (candidates.some((label) => label.length > 60)) {
    error = 'Each candidate must have at most 60 characters.';
  } else if (new Set(normalized).size !== normalized.length) {
    error = 'Remove duplicate candidates.';
  } else if (!normalized.includes(target.toLowerCase())) {
    error = 'Include the drawing target among the candidates.';
  }
  return { candidates, error };
}

function nonnegativeNumber(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : null;
}

function readRankings(value: unknown): RankedGuess[] {
  if (!Array.isArray(value)) return [];
  return value.filter((guess): guess is RankedGuess =>
    Boolean(guess) && typeof guess.category === 'string' &&
    typeof guess.confidence === 'number' && Number.isFinite(guess.confidence)
  );
}

function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? (sorted[middle - 1] + sorted[middle]) / 2 : sorted[middle];
}

function displayMs(value: number | null): string {
  return value === null ? '—' : `${(value / 1000).toFixed(2)} s`;
}

function saveSession(session: BenchmarkSession) {
  // The explicitly downloaded fixture includes a copy of the user's drawing; never the token.
  const blob = new Blob([JSON.stringify(session, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `skogsketch-benchmark-${session.startedAt.replace(/[:.]/g, '-')}.json`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const fieldClass = 'mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-700 focus:outline-none focus:ring-1 focus:ring-blue-700 disabled:bg-slate-50 disabled:text-slate-500';

export function BenchmarkLab({ models, onBack }: BenchmarkLabProps) {
  const canvasRef = useRef<DrawingCanvasHandle | null>(null);
  const controllerRef = useRef<AbortController | null>(null);
  const stopRequestedRef = useRef(false);

  const [target, setTarget] = useState('bicycle');
  const [difficulty, setDifficulty] = useState<DifficultyTier>('medium');
  const [candidateText, setCandidateText] = useState(() => buildCandidatePool('bicycle', 'medium').join(', '));
  const [selectedModels, setSelectedModels] = useState(models.slice(0, 2));
  const [trialsPerModel, setTrialsPerModel] = useState(3);
  const [includeWarmup, setIncludeWarmup] = useState(true);
  const [token, setToken] = useState('');
  const [hasDrawn, setHasDrawn] = useState(false);
  const [session, setSession] = useState<BenchmarkSession | null>(null);
  const [running, setRunning] = useState(false);
  const [stopping, setStopping] = useState(false);
  const [activeTrial, setActiveTrial] = useState('');
  const [message, setMessage] = useState('');

  useEffect(() => () => controllerRef.current?.abort(), []);

  const availableSelectedModels = models.filter((model) => selectedModels.includes(model));
  const { candidates, error: candidateError } = parseCandidates(candidateText, target);
  const totalTrials = availableSelectedModels.length * (trialsPerModel + Number(includeWarmup));
  const canRun = !running && hasDrawn && !candidateError && totalTrials > 0 && token.trim().length > 0;

  const selectTarget = (value: string) => {
    setTarget(value);
    setCandidateText(buildCandidatePool(value, difficulty).join(', '));
  };

  const selectDifficulty = (value: DifficultyTier) => {
    setDifficulty(value);
    setCandidateText(buildCandidatePool(target, value).join(', '));
  };

  const toggleModel = (model: string) => {
    setSelectedModels((current) => current.includes(model)
      ? current.filter((entry) => entry !== model)
      : [...current, model]);
  };

  const runBenchmark = async () => {
    if (!canRun || controllerRef.current || !canvasRef.current || canvasRef.current.getStrokeCount() === 0) return;
    const imageDataUrl = canvasRef.current.captureSnapshot(256);
    if (!imageDataUrl) return;

    // Freeze the sketch and configuration once. Every model sees these exact bytes and labels.
    const snapshot: BenchmarkSession = {
      schemaVersion: 1,
      startedAt: new Date().toISOString(),
      status: 'running',
      target,
      candidates: [...candidates],
      difficulty,
      imageDataUrl,
      models: [...availableSelectedModels],
      trialsPerModel,
      warmupPerModel: includeWarmup,
      results: [],
    };
    const controller = new AbortController();
    controllerRef.current = controller;
    stopRequestedRef.current = false;
    setSession(snapshot);
    setRunning(true);
    setStopping(false);
    setMessage('');
    const attempts: BenchmarkAttempt[] = [];

    try {
      // Group trials by model to avoid repeatedly evicting and loading models on small GPUs.
      for (const model of snapshot.models) {
        for (let trial = snapshot.warmupPerModel ? 0 : 1; trial <= snapshot.trialsPerModel; trial++) {
          if (controller.signal.aborted || stopRequestedRef.current) break;
          const warmup = trial === 0;
          setActiveTrial(warmup ? `${model} · warm-up` : `${model} · trial ${trial}/${snapshot.trialsPerModel}`);

          const startedAt = performance.now();
          const attempt: BenchmarkAttempt = {
            requestedModel: model,
            model,
            trial,
            warmup,
            rankings: [],
            validResponse: false,
            correct: false,
            latencyMs: null,
            clientElapsedMs: 0,
            inputTokens: null,
            outputTokens: null,
          };

          try {
            const response = await fetch('/api/benchmark/judge', {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                'X-Benchmark-Token': token.trim(),
              },
              body: JSON.stringify({
                model,
                imageDataUrl: snapshot.imageDataUrl,
                candidates: snapshot.candidates,
                difficulty: snapshot.difficulty,
              }),
              signal: controller.signal,
            });

            if (!response.ok) {
              // Don't expose raw upstream error bodies, which may contain model/provider details.
              attempt.error = `HTTP ${response.status}`;
              stopRequestedRef.current = true;
              setMessage(response.status === 401 || response.status === 403
                ? 'Benchmark access denied. Check the benchmark token.'
                : `Benchmark stopped after HTTP ${response.status}.`);
            } else {
              const data = await response.json();
              attempt.model = typeof data?.model === 'string' ? data.model : model;
              attempt.rankings = readRankings(data?.rankings);
              attempt.validResponse = data?.validResponse === true && attempt.rankings.length > 0;
              attempt.correct = attempt.rankings.length > 0 &&
                attempt.rankings[0].category.trim().toLowerCase() === snapshot.target.toLowerCase();
              attempt.latencyMs = nonnegativeNumber(data?.latencyMs);
              attempt.inputTokens = nonnegativeNumber(data?.inputTokens);
              attempt.outputTokens = nonnegativeNumber(data?.outputTokens);
            }
          } catch {
            if (controller.signal.aborted) return;
            attempt.error = 'Request failed';
            stopRequestedRef.current = true;
            setMessage('Benchmark stopped after a failed request.');
          }

          if (controller.signal.aborted) return;
          attempt.clientElapsedMs = Math.round(performance.now() - startedAt);
          attempts.push(attempt);
          setSession({ ...snapshot, results: [...attempts] });
        }
        if (controller.signal.aborted || stopRequestedRef.current) break;
      }
    } finally {
      if (controllerRef.current === controller) controllerRef.current = null;
      if (!controller.signal.aborted) {
        setSession({
          ...snapshot,
          status: attempts.length === snapshot.models.length * (snapshot.trialsPerModel + Number(snapshot.warmupPerModel)) && !attempts.some((attempt) => attempt.error)
            ? 'completed'
            : 'stopped',
          finishedAt: new Date().toISOString(),
          results: [...attempts],
        });
        setRunning(false);
        setStopping(false);
        setActiveTrial('');
      }
    }
  };

  const stopAfterCurrentTrial = () => {
    stopRequestedRef.current = true;
    setStopping(true);
  };

  const leaveLab = () => {
    if (controllerRef.current) return;
    onBack();
  };

  const sessionTotal = session ? session.models.length * (session.trialsPerModel + Number(session.warmupPerModel)) : 0;

  return (
    <div className="drafting-surface min-h-screen">
      <header className="border-b border-slate-200/80 bg-white/90">
        <div className="mx-auto flex h-16 max-w-[1240px] items-center justify-between gap-4 px-6">
          <button type="button" disabled={running} onClick={leaveLab} className="inline-flex items-center gap-2 text-sm font-medium text-slate-700 hover:text-slate-900 disabled:opacity-40 cursor-pointer">
            <ArrowLeft className="w-4 h-4" />
            Back to game
          </button>
          <span className="font-display text-xl font-bold tracking-tight text-slate-900">InkSprint</span>
        </div>
      </header>

      <main className="mx-auto max-w-[1240px] px-4 sm:px-6 py-6 md:py-8 space-y-6">
        <div>
          <h1 className="font-display text-3xl font-bold tracking-tight text-slate-900">Benchmark Lab</h1>
          <p className="mt-1 text-sm text-slate-600">Draw once, compare selected models sequentially on the same frozen sketch.</p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <section className="lg:col-span-7 space-y-4">
            <div className="paper-sheet rounded-xl border border-slate-200 p-4 flex flex-wrap items-end justify-between gap-3">
              <label className="min-w-[180px] flex-1 text-xs font-semibold text-slate-700">
                Drawing target
                <select value={target} disabled={running} onChange={(event) => selectTarget(event.target.value)} className={fieldClass}>
                  {LOOKALIKE_CLUSTERS.map((cluster) => (
                    <optgroup key={cluster.id} label={cluster.name}>
                      {cluster.items.map((item) => <option key={item} value={item}>{item}</option>)}
                    </optgroup>
                  ))}
                </select>
              </label>
              <span className="text-xs text-slate-500 pb-2">Untimed sketch · 256 × 192 input</span>
            </div>
            <DrawingCanvas
              ref={canvasRef}
              disabled={running}
              roundKey={0}
              onStrokeActivity={(count) => setHasDrawn(count > 0)}
              onClear={() => setHasDrawn(false)}
            />
          </section>

          <section className="lg:col-span-5 paper-sheet rounded-xl border border-slate-200 p-5 space-y-4">
            <h2 className="text-sm font-semibold text-slate-900">Test configuration</h2>

            <label className="block text-xs font-semibold text-slate-700">
              Difficulty
              <select value={difficulty} disabled={running} onChange={(event) => selectDifficulty(event.target.value as DifficultyTier)} className={fieldClass}>
                <option value="easy">Easy</option>
                <option value="medium">Medium</option>
                <option value="hard">Hard</option>
              </select>
            </label>
            <div>
              <div className="flex items-center justify-between gap-2">
                <label htmlFor="benchmark-candidates" className="text-xs font-semibold text-slate-700">Candidates</label>
                <button type="button" disabled={running} onClick={() => setCandidateText(buildCandidatePool(target, difficulty).join(', '))} className="text-xs font-medium text-blue-700 hover:underline disabled:opacity-50 cursor-pointer">
                  Regenerate pool
                </button>
              </div>
              <textarea
                id="benchmark-candidates"
                value={candidateText}
                disabled={running}
                onChange={(event) => setCandidateText(event.target.value)}
                rows={4}
                aria-invalid={Boolean(candidateError)}
                aria-describedby="benchmark-candidates-help"
                className={fieldClass + ' resize-y'}
              />
              <p id="benchmark-candidates-help" className={`mt-1 text-xs ${candidateError ? 'text-rose-700' : 'text-slate-500'}`}>
                {candidateError || `${candidates.length} comma-separated labels · target is included but not revealed to the model`}
              </p>
            </div>

            <fieldset disabled={running} className="space-y-2 border-t border-slate-100 pt-4">
              <legend className="text-xs font-semibold text-slate-700">Models</legend>
              {models.map((model) => (
                <label key={model} className="flex items-start gap-2 rounded-lg border border-slate-200 px-3 py-2.5 text-xs text-slate-700 cursor-pointer">
                  <input type="checkbox" checked={selectedModels.includes(model)} onChange={() => toggleModel(model)} className="mt-0.5 accent-blue-700 shrink-0" />
                  <span className="font-mono-tabular break-all">{model}</span>
                </label>
              ))}
            </fieldset>

            <label className="block text-xs font-semibold text-slate-700">
              Measured trials per model
              <select value={trialsPerModel} disabled={running} onChange={(event) => setTrialsPerModel(Number(event.target.value))} className={fieldClass}>
                {[1, 2, 3].map((n) => <option key={n} value={n}>{n}</option>)}
              </select>
            </label>

            <label className="flex items-center gap-2 text-xs font-medium text-slate-700">
              <input type="checkbox" checked={includeWarmup} disabled={running} onChange={(event) => setIncludeWarmup(event.target.checked)} className="accent-blue-700" />
              One unscored warm-up per model
            </label>

            <label className="block text-xs font-semibold text-slate-700">
              Benchmark token
              <input type="password" autoComplete="off" spellCheck={false} value={token} disabled={running} onChange={(event) => setToken(event.target.value)} className={fieldClass} />
            </label>
            <p className="text-xs text-slate-500">The token stays in this session and is never exported.</p>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
              <span className="text-xs text-slate-500">{totalTrials} requests · grouped by model</span>
              {running ? (
                <button type="button" disabled={stopping} onClick={stopAfterCurrentTrial} className="rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 cursor-pointer">
                  {stopping ? 'Finishing current trial…' : 'Stop after current'}
                </button>
              ) : (
                <button type="button" disabled={!canRun} onClick={() => void runBenchmark()} className="rounded-lg bg-blue-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-40 cursor-pointer">
                  Run benchmark
                </button>
              )}
            </div>
            {running && <p role="status" className="text-xs break-all text-slate-600">Running {activeTrial}</p>}
            {message && <p role="alert" className="text-xs text-rose-700">{message}</p>}
          </section>
        </div>

        {session && (
          <section className="paper-sheet rounded-xl border border-slate-200 p-5 space-y-4">
            <div className="flex items-start justify-between gap-3 flex-wrap">
              <div className="flex items-start gap-3 min-w-0">
                <img src={session.imageDataUrl} alt={`Frozen drawing of ${session.target}`} className="w-24 rounded-md border border-slate-200 shrink-0" />
                <div>
                  <h2 className="text-base font-semibold text-slate-900">Results · {session.target}</h2>
                  <p className="mt-1 text-xs text-slate-600" aria-live="polite">
                    {session.results.length}/{sessionTotal} attempts · {session.status} · {session.candidates.length} candidates
                  </p>
                </div>
              </div>
              <button type="button" disabled={running} onClick={() => saveSession(session)} className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40 cursor-pointer">
                <Download className="w-4 h-4" />
                Export JSON + sketch
              </button>
            </div>

            {session.results.length > 0 && (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {session.models.map((model) => {
                    const rows = session.results.filter((attempt) => attempt.requestedModel === model && !attempt.warmup);
                    const valid = rows.filter((attempt) => attempt.validResponse).length;
                    const correct = rows.filter((attempt) => attempt.correct).length;
                    const validCorrect = rows.filter((attempt) => attempt.validResponse && attempt.correct).length;
                    const measuredLatencies = rows
                      .filter((attempt) => attempt.latencyMs !== null)
                      .map((attempt) => attempt.latencyMs as number);
                    return (
                      <div key={model} className="rounded-lg border border-slate-200 bg-slate-50/60 p-3">
                        <p className="font-mono-tabular text-xs break-all text-slate-800">{model}</p>
                        <div className="mt-3 grid grid-cols-3 gap-3">
                          <div>
                            <p className="text-xs text-slate-500">Correct</p>
                            <p className="font-mono-tabular text-sm font-semibold text-slate-900">{correct}/{rows.length}</p>
                          </div>
                          <div>
                            <p className="text-xs text-slate-500">Valid</p>
                            <p className="font-mono-tabular text-sm font-semibold text-slate-900">{valid}/{rows.length}</p>
                          </div>
                          <div>
                            <p className="text-xs text-slate-500">Both</p>
                            <p className="font-mono-tabular text-sm font-semibold text-slate-900">{validCorrect}/{rows.length}</p>
                          </div>
                        </div>
                        <p className="mt-2 text-xs text-slate-500">Measured median: <strong className="text-slate-700">{displayMs(median(measuredLatencies))}</strong></p>
                      </div>
                    );
                  })}
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="text-slate-500 border-b border-slate-200">
                      <tr>
                        {['Model', 'Trial', 'Top guess', 'Valid', 'Correct', 'Server time', 'Input / output tokens'].map((heading) => (
                          <th key={heading} scope="col" className="px-3 py-3 font-semibold whitespace-nowrap">{heading}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="text-slate-700">
                      {session.results.map((attempt) => (
                        <tr key={`${attempt.requestedModel}:${attempt.trial}`} className="border-b border-slate-100 last:border-0">
                          <td className="px-3 py-3 font-mono-tabular max-w-[240px] break-all">
                            {attempt.requestedModel}
                            {attempt.model !== attempt.requestedModel && <span className="block mt-1 text-slate-500">→ {attempt.model}</span>}
                          </td>
                          <td className="px-3 py-3 whitespace-nowrap">{attempt.warmup ? 'Warm-up' : attempt.trial}</td>
                          <td className="px-3 py-3">{attempt.error || attempt.rankings[0]?.category || '—'}</td>
                          <td className={`px-3 py-3 ${attempt.validResponse ? 'text-emerald-700' : 'text-rose-700'}`}>{attempt.validResponse ? 'Yes' : 'No'}</td>
                          <td className={`px-3 py-3 ${attempt.correct ? 'text-emerald-700' : 'text-slate-500'}`}>{attempt.correct ? 'Yes' : 'No'}</td>
                          <td className="px-3 py-3 whitespace-nowrap font-mono-tabular">{displayMs(attempt.latencyMs)}</td>
                          <td className="px-3 py-3 whitespace-nowrap font-mono-tabular">{attempt.inputTokens ?? '—'} / {attempt.outputTokens ?? '—'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </section>
        )}
      </main>
    </div>
  );
}
