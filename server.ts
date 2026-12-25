import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DEFAULT_BASE_URL = 'https://ai.skogai.se';
const DEFAULT_MODEL = 'ollama/qwen3.5:4b';
const MAX_IMAGE_BYTES = 600_000;

interface RankedGuess {
  category: string;
  confidence: number;
}

function getSafeBaseUrl(): string {
  const raw = (process.env.LITELLM_BASE_URL || DEFAULT_BASE_URL).trim().replace(/\/+$/, '');
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return DEFAULT_BASE_URL;
    }
    return parsed.origin;
  } catch {
    return DEFAULT_BASE_URL;
  }
}

function parseModelRankings(rawContent: string, candidates: string[]): { rankings: RankedGuess[]; note: string } {
  const candidateLookup = new Map<string, string>();
  for (const c of candidates) {
    candidateLookup.set(c.toLowerCase(), c);
  }

  let cleaned = rawContent
    .replace(/```json\s*/gi, '')
    .replace(/```\s*/g, '')
    .trim();

  // Attempt to repair truncated JSON object if closing brace is missing
  const firstBrace = cleaned.indexOf('{');
  if (firstBrace !== -1) {
    cleaned = cleaned.slice(firstBrace);
    const openBraces = (cleaned.match(/\{/g) || []).length;
    const closeBraces = (cleaned.match(/\}/g) || []).length;
    const openBrackets = (cleaned.match(/\[/g) || []).length;
    const closeBrackets = (cleaned.match(/\]/g) || []).length;
    if (openBrackets > closeBrackets) {
      cleaned += ']'.repeat(openBrackets - closeBrackets);
    }
    if (openBraces > closeBraces) {
      cleaned += '}'.repeat(openBraces - closeBraces);
    }
  }

  const parsedResults: RankedGuess[] = [];
  const seen = new Set<string>();
  let note = '';

  const pushMatch = (rawLabel: unknown, rawScore: unknown) => {
    if (typeof rawLabel !== 'string') return;
    const normalized = rawLabel.trim().toLowerCase();
    let matched = candidateLookup.get(normalized);
    if (!matched) {
      // Fuzzy substring fallback for minor plural/spacing quirks
      for (const [lower, canonical] of candidateLookup.entries()) {
        if (normalized === lower || normalized.replace(/[-_]/g, ' ') === lower.replace(/[-_]/g, ' ')) {
          matched = canonical;
          break;
        }
      }
    }
    if (!matched || seen.has(matched)) return;

    const num = typeof rawScore === 'number' ? rawScore : Number(rawScore);
    const clamped = Number.isFinite(num)
      ? Math.max(1, Math.min(99, Math.round(num <= 1 && num > 0 ? num * 100 : num)))
      : 50;

    seen.add(matched);
    parsedResults.push({ category: matched, confidence: clamped });
  };

  try {
    const obj = JSON.parse(cleaned) as {
      rankings?: Array<{ label?: unknown; category?: unknown; score?: unknown; confidence?: unknown }>;
      guesses?: Array<{ label?: unknown; category?: unknown; score?: unknown; confidence?: unknown }>;
      observation?: unknown;
      note?: unknown;
    };
    if (typeof obj.observation === 'string') note = obj.observation.trim().slice(0, 120);
    else if (typeof obj.note === 'string') note = obj.note.trim().slice(0, 120);

    const list = Array.isArray(obj.rankings)
      ? obj.rankings
      : Array.isArray(obj.guesses)
        ? obj.guesses
        : [];
    for (const item of list) {
      if (item && typeof item === 'object') {
        pushMatch(item.label ?? item.category, item.score ?? item.confidence);
      }
    }
  } catch {
    // Regex fallback for partial JSON streams
    const pairRegex = /"(?:label|category)"\s*:\s*"([^"]+)"[^}]*?"(?:score|confidence)"\s*:\s*(\d+(?:\.\d+)?)/gi;
    let m: RegExpExecArray | null;
    while ((m = pairRegex.exec(cleaned)) !== null) {
      pushMatch(m[1], Number(m[2]));
    }
  }

  parsedResults.sort((a, b) => b.confidence - a.confidence);
  return {
    rankings: parsedResults.slice(0, 6),
    note,
  };
}

async function callLiteLLM(params: {
  baseUrl: string;
  apiKey: string;
  model: string;
  imageDataUrl: string;
  candidates: string[];
  difficulty: string;
}): Promise<{ rankings: RankedGuess[]; note: string; model: string }> {
  const { baseUrl, apiKey, model, imageDataUrl, candidates, difficulty } = params;

  const systemPrompt =
    'You are a fast sketch-recognition judge. Examine the black-ink line drawing on white paper and rank the best matching categories ONLY from the provided Candidates list. Never invent labels outside the list. Respond with raw JSON only.';

  const userPrompt = `Difficulty tier: ${difficulty}
Candidates: ${candidates.join(', ')}

Rank the top 5 most plausible matches from Candidates with integer confidence 0-99 based strictly on the visual strokes. Add a short 6-word visual observation.
JSON format: {"observation":"short visual cue","rankings":[{"label":"apple","score":86},{"label":"tomato","score":41}]}`;

  const buildPayload = (includeReasoningEffort: boolean) => {
    const payload: Record<string, unknown> = {
      model,
      messages: [
        { role: 'system', content: systemPrompt },
        {
          role: 'user',
          content: [
            { type: 'text', text: userPrompt },
            { type: 'image_url', image_url: { url: imageDataUrl } },
          ],
        },
      ],
      max_tokens: 220,
      temperature: 0.1,
    };
    if (includeReasoningEffort && model.toLowerCase().includes('qwen')) {
      payload.reasoning_effort = 'none';
    }
    return payload;
  };

  const doFetch = async (includeReasoningEffort: boolean) => {
    return fetch(`${baseUrl}/v1/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify(buildPayload(includeReasoningEffort)),
      signal: AbortSignal.timeout(14000),
    });
  };

  let response = await doFetch(true);
  if (response.status === 400) {
    const errText = await response.text();
    if (errText.toLowerCase().includes('reasoning_effort')) {
      response = await doFetch(false);
    } else {
      throw new Error(`Gateway returned 400: ${errText.slice(0, 200)}`);
    }
  }

  if (!response.ok) {
    const errText = await response.text().catch(() => '');
    throw new Error(`Gateway returned ${response.status}: ${errText.slice(0, 200)}`);
  }

  const data = (await response.json()) as {
    model?: string;
    choices?: Array<{ message?: { content?: string } }>;
  };
  const content = data?.choices?.[0]?.message?.content || '';
  const { rankings, note } = parseModelRankings(content, candidates);

  return {
    rankings,
    note,
    model: data.model || model,
  };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '750kb' }));

  app.get('/api/status', (_req, res) => {
    const apiKey = (process.env.LITELLM_API_KEY || '').trim();
    const baseUrl = getSafeBaseUrl();
    const model = (process.env.LITELLM_MODEL || DEFAULT_MODEL).trim();
    res.json({
      configured: apiKey.length > 0,
      model,
      gatewayHost: new URL(baseUrl).host,
    });
  });

  app.post('/api/judge', async (req, res) => {
    const apiKey = (process.env.LITELLM_API_KEY || '').trim();
    if (!apiKey) {
      res.status(503).json({
        code: 'MISSING_API_KEY',
        error: 'LITELLM_API_KEY is not configured on the server. Add it in Settings -> Secrets.',
      });
      return;
    }

    const body = req.body as {
      imageDataUrl?: unknown;
      candidates?: unknown;
      difficulty?: unknown;
    };

    if (typeof body?.imageDataUrl !== 'string') {
      res.status(400).json({ error: 'imageDataUrl must be a string.' });
      return;
    }
    const isValidImage =
      body.imageDataUrl.startsWith('data:image/png;base64,') ||
      body.imageDataUrl.startsWith('data:image/jpeg;base64,');
    if (!isValidImage || body.imageDataUrl.length > MAX_IMAGE_BYTES) {
      res.status(400).json({ error: 'Invalid or oversized canvas snapshot.' });
      return;
    }

    if (!Array.isArray(body?.candidates) || body.candidates.length < 2 || body.candidates.length > 30) {
      res.status(400).json({ error: 'candidates must contain 2 to 30 category labels.' });
      return;
    }

    const candidates: string[] = [];
    for (const item of body.candidates) {
      if (typeof item !== 'string') {
        res.status(400).json({ error: 'Every candidate must be a string.' });
        return;
      }
      const trimmed = item.trim();
      if (!trimmed || trimmed.length > 60) {
        res.status(400).json({ error: 'Invalid candidate label.' });
        return;
      }
      candidates.push(trimmed);
    }

    const difficulty =
      body.difficulty === 'easy' || body.difficulty === 'medium' || body.difficulty === 'hard'
        ? body.difficulty
        : 'medium';

    const baseUrl = getSafeBaseUrl();
    const model = (process.env.LITELLM_MODEL || DEFAULT_MODEL).trim();

    const startedAt = Date.now();
    try {
      const result = await callLiteLLM({
        baseUrl,
        apiKey,
        model,
        imageDataUrl: body.imageDataUrl,
        candidates,
        difficulty,
      });

      res.json({
        rankings: result.rankings,
        note: result.note,
        model: result.model,
        latencyMs: Date.now() - startedAt,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Sketch evaluation failed.';
      res.status(502).json({
        code: 'GATEWAY_ERROR',
        error: message,
      });
    }
  });

  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexHtml = path.join(distDir, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  }

  const PORT = isProd && process.env.PORT ? Number(process.env.PORT) : 3000;
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`InkSprint server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start InkSprint server:', err);
  process.exit(1);
});
