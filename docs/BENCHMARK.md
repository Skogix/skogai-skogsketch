# SkogSketch benchmark

**Goal:** find the smallest self-hosted judge that can recognize imperfect sketches quickly enough to play. Keep the existing game and gateway; benchmark one model request at a time, without the round timer.

## Setup

In the server's environment (or existing local ignored `.env`), keep `LITELLM_BASE_URL`, `LITELLM_API_KEY` and `LITELLM_MODEL` as they are for gameplay. Add:

```dotenv
LITELLM_BENCHMARK_MODELS=ollama/qwen3.5:4b,ollama/smolvlm2:2.2b
LITELLM_BENCHMARK_TOKEN=<separate-random-benchmark-secret>
```

The comma-separated entries must be exact **LiteLLM model-group names** authorized for the existing gateway key, not guessed Ollama tags. Confirm these names in the gateway before starting. Generate a separate high-entropy benchmark token (e.g. `openssl rand -hex 32`); do not reuse the gateway key. Never commit either secret, include it in exported results, or put it in `VITE_*` variables. Keep benchmark mode disabled on the publicly deployed game unless the operator deliberately opts in and trusts the access path; use HTTPS for remote testing.

Run the existing dev server (`npm run dev`, with dependencies already installed). The normal game uses its existing configured model; the laboratory has an independent server-side allowlist.

## Candidate models

| Requested LiteLLM model | Observed provider model / status |
| --- | --- |
| `ollama/qwen3.5:4b` | `ollama_chat/qwen3.5:4b` — working in the game |
| `ollama/smolvlm2:2.2b` | `ollama_chat/hf.co/ggml-org/SmolVLM2-2.2B-Instruct-GGUF:f16` — working gateway route, response validity not yet established |
| A 256M SmolVLM Q8 alias | Candidate only; verify vision projection, serving support and gateway registration first. Example model repository: `ggml-org/SmolVLM-256M-Instruct-GGUF` |
| A tiny sketch CNN / TFLite classifier | Later experiment; compare only on the intersection of supported labels, restricting its ranked results to the same candidate set. No language-model JSON compliance test for this classifier; its adapter must supply the common ranking contract. |

Use the first two models before adding more. Do not switch production routing to a candidate while testing it.

## One controlled experiment

1. Open the benchmark laboratory, enter the separate token, choose a target and difficulty, draw a sketch, then select the model(s).
2. Freeze the 256×192 canvas snapshot and **ordered** candidate list. The expected target is an answer key used by the benchmark, not additional information for the model. The same image, candidates, difficulty, and judge prompt must go to every model. Never regenerate distractors between models or repeats.
3. For each model, first send one unscored warm-up request. Run three measured requests sequentially while it remains loaded. If model switching causes reloads, group consecutive runs by model. Confirm residency separately from the inference logs (e.g. `ollama ps` on the host); do not call a run warm merely because it was not the first HTTP request.
4. Label first-load runs separately. If a timeout occurs, stop and check that upstream work has finished before starting another run; aborting the HTTP client does not guarantee Ollama cancelled generation. Do not play the normal game or use the same GPU for other jobs during a controlled run.
5. Export the results locally and retain the image/candidates with their corresponding run records. Do not put real user images or tokens in public commits. Keep the game commit, hardware, quantization, model configuration, and whether the model was cold/warm alongside each batch.

The existing game debounces stroke evaluation (450 ms), uses an image snapshot (256 px wide), and has a 14 s request deadline. The laboratory uses a bounded longer timeout rather than changing the timed game. For benchmarks, the elapsed time reported by the judge includes gateway and provider work; it is **not** pure token generation time. If desired, collect Ollama's native timing fields independently for load, prompt evaluation and decoding.

## Small corpus

Start with two manually drawn sketches: **bicycle** and **wine glass**. Test an early partial sketch and a recognizable finished sketch for each. This is a smoke test, not a statistically meaningful accuracy estimate.

For a comparison worth keeping, use six targets from different families: bicycle, wine glass, house, cat, saxophone, and umbrella. Freeze early and finished versions (12 fixtures), with a fixed ordered medium candidate list for each. Add a hard lookalike subset later, using the same ordered list across models. The game pools contain 14 (easy), 16 (medium), or 18 (hard) candidates; do not compare a model on a smaller/easier list against one on a harder list. Randomize a list once, not once per request.

Measure three warm repetitions per fixture/model, ideally rotating the order of whole model blocks between batches. Repeats of one fixture are not independent unique sketches; report the number of unique fixtures alongside the number of calls. If the time or GPU budget is tight, do the smoke test first and collect further examples later. Include one intentionally poor/blank sketch as a separate behavior check, not as a positively labeled accuracy fixture.

## Report

For each model and cold/warm group, report:

- **Valid response rate:** valid raw JSON matching the recognition schema (1–5 unique ranked candidate labels, integer scores 0–99) / all measured attempts. Recovered partial or malformed output may be shown as usable game output but is not strict validity.
- **Top-1 recognition:** first ranked label matches target (case-insensitive), divided by all measured attempts, with no-result/error counted as wrong. Also count valid-and-correct runs separately, so a permissive parser cannot hide malformed output. Break out early versus finished snapshots.
- **Latency:** median, maximum and sample count for completed calls; count timeouts/errors separately. Do not discard slower calls silently or infer a cold/warm speed-up from overlapping or differently sized requests.
- Prompt/completion token counts where present; unknown is not zero. Keep returned scores as model self-reported ranks, not calibrated probabilities. Game threshold pass can be a secondary metric, but score alone is not model accuracy.

Example summary (no values until measured):

| Model | Unique fixtures / attempts | Valid % | Top-1 early / finished % | Warm median / max | Timeout count |
| --- | --- | --- | --- | --- | --- |
| Qwen 3.5 4B | — | — | — | — | — |
| SmolVLM2 2.2B F16 | — | — | — | — | — |
| SmolVLM 256M Q8 | — | — | — | — | — |

**Initial engineering target (not a measured benchmark):** at least 95% valid responses on the held corpus, finished-sketch top-1 close to the stronger baseline, and median warm response below 1 s if possible. Prefer the smallest model that meets the chosen accuracy/latency trade-off; revise thresholds after seeing the pilot data.

## Verification checklist

- Default unconfigured app: normal game works, laboratory disabled; no new allowed models for `/api/judge`.
- Configured app: `/api/benchmark/status` returns configured allowlisted model names, never a secret; judge rejects missing/invalid `X-Benchmark-Token`, unlisted models and invalid/oversized snapshots before inference.
- Benchmark two models with one frozen sketch: selected names, guesses, validity, latency and available token counts are displayed; model choice never controls the gateway origin. Inspect LiteLLM logs for one non-overlapping request at a time. If a gateway cannot guarantee cancellation after suite timeout, end the batch before retrying.
- Malformed/empty/model-error responses remain distinguishable from ordinary incorrect guesses; errors do not look like 0 ms successes. JSON export contains experiment metadata and results only, never benchmark or gateway authentication material.
- Exit laboratory; original five-round timer, drawing flow and scoring remain unchanged.

### Why this matters

The existing gateway traces include two SmolVLM2 F16 calls: 20.329 s with 341 input / 89 output tokens, and 7.254 s with 341 input / 6 output tokens. The second began almost exactly 14 s after the first started, so they overlapped. A game-side timeout and continued upstream work are plausible, but neither a cold/warm speed claim nor a recognition/JSON correctness claim is justified by those logs alone. The gateway reports success, not whether the answer matched the game target.
