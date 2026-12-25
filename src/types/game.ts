export type DifficultyTier = 'easy' | 'medium' | 'hard';

export type GamePhase = 'TITLE_MENU' | 'PLAYING' | 'ROUND_HOLD' | 'GAME_OVER';

export interface RankedGuess {
  category: string;
  confidence: number;
}

export interface DifficultyConfig {
  id: DifficultyTier;
  label: string;
  roundSeconds: number;
  poolSize: number;
  sameClusterCount: number;
  winThreshold: number;
  scoreMultiplier: number;
  description: string;
}

export interface RoundResult {
  roundNumber: number;
  target: string;
  clusterName: string;
  solved: boolean;
  solveTimeSeconds: number | null;
  peakConfidence: number;
  topAiGuess: string | null;
  topAiConfidence: number;
  scoreEarned: number;
  thumbnailDataUrl: string;
  candidatePool: string[];
}

export interface StoredStats {
  bestScore: number;
  gamesPlayed: number;
  totalSolved: number;
  fastestSolveSeconds: number | null;
  soundEnabled: boolean;
}
